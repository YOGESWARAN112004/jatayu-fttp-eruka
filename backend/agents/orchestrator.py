"""
Orchestrator Agent
Coordinates all sub-agents, handles LLM via Groq API for natural language,
stores conversation history, and provides quote memory.
"""
import os
import json
import re
import random
import hashlib
import datetime
import requests as http_req

from sqlalchemy.orm import Session
from models import Ticket, ConversationMessage, AuditLog, User
from agents import distance_agent, cost_agent, policy_agent
import geocoder as geo_module

# ── Load Groq Key ────────────────────────────────────────────────────────────
try:
    from dotenv import load_dotenv
    load_dotenv()
except Exception:
    pass

GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")
GROQ_URL     = "https://api.groq.com/openai/v1/chat/completions"
GROQ_MODEL   = "llama-3.3-70b-versatile"


# ── LLM helper ───────────────────────────────────────────────────────────────
def _call_groq(messages: list) -> str | None:
    if not GROQ_API_KEY:
        return None
    try:
        r = http_req.post(
            GROQ_URL,
            headers={"Authorization": f"Bearer {GROQ_API_KEY}", "Content-Type": "application/json"},
            json={"model": GROQ_MODEL, "messages": messages, "temperature": 0.15, "max_tokens": 800},
            timeout=25,
        )
        return r.json()["choices"][0]["message"]["content"]
    except Exception:
        return None


def _extract_json(text: str) -> dict | None:
    try:
        return json.loads(text)
    except Exception:
        m = re.search(r"\{.*\}", text, re.DOTALL)
        if m:
            try:
                return json.loads(m.group())
            except Exception:
                pass
    return None


# ── Rule-based intent parser (fallback when no Groq key) ─────────────────────
def _rule_parse(message: str) -> dict:
    msg_lo = message.lower()
    city_m = re.search(r"\b(chennai|madurai|salem|coimbatore|trichy)\b", msg_lo)
    lat_m  = re.search(r"lat[:\s]*([-\d.]+)", msg_lo)
    lon_m  = re.search(r"lon[:\s]*([-\d.]+)", msg_lo)

    urgency = "standard"
    if any(w in msg_lo for w in ["emergency", "asap", "immediately"]):
        urgency = "emergency"
    elif any(w in msg_lo for w in ["urgent", "fast"]):
        urgency = "urgent"
    elif any(w in msg_lo for w in ["priority", "soon"]):
        urgency = "priority"

    estimate_words = ["estimate", "cost", "quote", "calculate", "fttp", "deploy", "install", "route"]
    query_words    = ["previous", "last", "history", "status", "show", "list", "what was"]

    is_estimate = any(w in msg_lo for w in estimate_words)
    # Also treat plain location mentions as estimate requests
    if not is_estimate and city_m and len(message.split()) >= 2:
        is_estimate = True

    if is_estimate and city_m:
        city = city_m.group(1)
        hub  = distance_agent.CITY_SUBSTATIONS[city][0]

        if lat_m and lon_m:
            t_lat = float(lat_m.group(1))
            t_lon = float(lon_m.group(1))
            display = f"{t_lat:.4f}, {t_lon:.4f}"
        else:
            # Try geocoding the full message
            geo = geo_module.geocode(message)
            if geo:
                t_lat, t_lon = geo["lat"], geo["lon"]
                display = geo["display_name"]
            else:
                t_lat = hub["lat"] + random.uniform(-0.025, 0.025)
                t_lon = hub["lon"] + random.uniform(-0.025, 0.025)
                display = message

        return {
            "action": "estimate",
            "params": {"city": city, "target_lat": t_lat, "target_lon": t_lon,
                       "urgency": urgency, "property_type": "residential",
                       "display_name": display},
            "response": f"Geocoded: {display[:60]}. Calculating FTTP estimate from nearest {city.title()} hub...",
        }

    if any(w in msg_lo for w in query_words):
        return {"action": "query", "response": None}

    return {"action": "conversation",
            "response": "I can estimate FTTP costs. Try: 'OMR Sathyabama Chennai' or 'estimate for Madurai Meenakshi temple area'."}


def _build_system_prompt(user: User, recent_quotes: list) -> str:
    hubs_txt = json.dumps(
        {city: [{"id": s["id"], "name": s["name"], "lat": s["lat"], "lon": s["lon"]}
                for s in subs]
         for city, subs in distance_agent.CITY_SUBSTATIONS.items()},
        indent=2
    )
    quotes_txt = json.dumps(recent_quotes, indent=2)

    return f"""You are an FTTP Cost Estimation Orchestrator for a UK telecoms provider operating in Tamil Nadu, India.

Available Network Hubs:
{hubs_txt}

Current User: {user.username} | Role: {user.role} | Region: {user.region}

User's Recent Quotes (last 5):
{quotes_txt}

INSTRUCTIONS:
Respond ONLY with a JSON object (no markdown, no prose outside the JSON).
Schema:
{{
  "action": "estimate" | "query" | "conversation",
  "response": "<natural language message to show the user>",
  "params": {{          // only when action = "estimate"
    "city": "chennai|madurai|salem|coimbatore|trichy",
    "target_lat": <float>,
    "target_lon": <float>,
    "urgency": "standard|priority|urgent|emergency",
    "property_type": "residential|commercial|multi_dwelling_unit"
  }}
}}

Rules:
- action = "estimate" when user asks for a quote/cost/estimate.
- action = "query" when user asks about previous quotes/status. Answer from the Recent Quotes above.
- action = "conversation" for all other messages.
- If no exact coordinates given, pick a realistic point near the hub (offset by 0.01–0.04°).
- Respond in a professional, concise tone.
"""


# ── Main orchestrate function ─────────────────────────────────────────────────
def process_chat(message: str, user: User, db: Session) -> dict:
    # Load recent conversation (last 8 messages for context)
    history = (
        db.query(ConversationMessage)
        .filter(ConversationMessage.user_id == user.id)
        .order_by(ConversationMessage.created_at.desc())
        .limit(8)
        .all()
    )

    # Load recent tickets (quote memory)
    tickets = (
        db.query(Ticket)
        .filter(Ticket.user_id == user.id)
        .order_by(Ticket.created_at.desc())
        .limit(5)
        .all()
    )
    recent_quotes = [
        {"ticket_id": t.id, "address": t.address, "total_cost_gbp": t.total_cost,
         "status": t.status, "created_at": t.created_at.strftime("%Y-%m-%d %H:%M"),
         "confidence": t.confidence_score}
        for t in tickets
    ]

    # Save user message
    db.add(ConversationMessage(user_id=user.id, role="user", content=message))
    db.commit()

    # Parse intent via LLM or fallback
    intent = None
    if GROQ_API_KEY:
        llm_messages = [
            {"role": "system", "content": _build_system_prompt(user, recent_quotes)},
            *[{"role": m.role if m.role != "assistant" else "assistant",
               "content": m.content} for m in reversed(history[:5])],
            {"role": "user", "content": message},
        ]
        raw = _call_groq(llm_messages)
        if raw:
            intent = _extract_json(raw)

    if not intent:
        intent = _rule_parse(message)

    # ── Execute action ─────────────────────────────────────────────────────
    if intent["action"] == "estimate":
        result = _run_pipeline(intent.get("params", {}), user, db, message)
        agent_text = intent.get("response", "Estimation pipeline complete.")
        db.add(ConversationMessage(user_id=user.id, role="assistant",
                                   content=agent_text, ticket_id=result.get("ticket_id")))
        db.commit()
        return {**result, "agent_message": agent_text}

    elif intent["action"] == "query":
        resp = intent.get("response") or _format_quote_list(recent_quotes)
        db.add(ConversationMessage(user_id=user.id, role="assistant", content=resp))
        db.commit()
        return {"action": "query", "agent_message": resp, "recent_quotes": recent_quotes}

    else:
        resp = intent.get("response", "How can I help you with an FTTP estimate today?")
        db.add(ConversationMessage(user_id=user.id, role="assistant", content=resp))
        db.commit()
        return {"action": "conversation", "agent_message": resp}


def _format_quote_list(quotes: list) -> str:
    if not quotes:
        return "You have no previous quotes. Ask me to estimate for any city!"
    lines = [f"You have {len(quotes)} recorded estimate(s):"]
    for q in quotes:
        lines.append(f"  • {q['ticket_id']} — £{q['total_cost_gbp']:.2f} — {q['status']} ({q['created_at']})")
    return "\n".join(lines)


def _run_pipeline(params: dict, user: User, db: Session, raw_message: str) -> dict:
    """Execute the 8-step agent pipeline and persist results."""
    city          = params.get("city", "chennai")
    target_lat    = float(params.get("target_lat", 13.08))
    target_lon    = float(params.get("target_lon", 80.27))
    urgency       = params.get("urgency", "standard")
    property_type = params.get("property_type", "residential")
    display_name  = params.get("display_name", f"{target_lat:.4f}, {target_lon:.4f}")

    t0   = datetime.datetime.utcnow()
    logs = []

    # Step 1 — Auth (user already authenticated)
    logs.append({"step": 1, "agent": "authorization_agent", "status": "PASSED",
                 "user": user.username, "role": user.role,
                 "timestamp": t0.isoformat()})

    # Step 2 — Data / nearest substation
    nearest_sub, straight_m = distance_agent.find_nearest_substation(city, target_lat, target_lon)
    logs.append({"step": 2, "agent": "data_retrieval_agent",
                 "nearest_hub": nearest_sub["id"], "straight_line_m": round(straight_m, 1)})

    # Step 3 — Distance calculation (single optimal) + all route options
    dist_data  = distance_agent.calculate_distance(nearest_sub, target_lat, target_lon, straight_m)
    all_routes = distance_agent.compute_all_routes(nearest_sub, target_lat, target_lon, straight_m)
    logs.append({"step": 3, "agent": "distance_calculation_agent",
                 "route_m": dist_data["actual_route_distance_m"],
                 "route_options": len(all_routes),
                 "segments": {k: v for k, v in dist_data.items()
                              if k.endswith("_distance_m")}})

    # Step 4 — Cost calculation
    site_data = {"region": nearest_sub["region"], "property_type": property_type,
                 "complexity": "medium", "conservation_area": False}
    cost_data = cost_agent.calculate_full_cost(site_data, dist_data, "standard", urgency)
    cost_val  = cost_data["TOTAL_ESTIMATED_COST"]["value"]
    cost_validation = cost_agent.validate_cost(cost_data, dist_data)
    logs.append({"step": 4, "agent": "cost_calculation_agent",
                 "total_cost_gbp": cost_val, "guardrails": cost_validation})

    # Step 5 — Schedule
    schedule = cost_agent.calculate_schedule(dist_data, urgency,
                                             start_date=datetime.date.today().strftime("%Y-%m-%d"))
    logs.append({"step": 5, "agent": "resource_planning_agent",
                 "completion_date": schedule["estimated_completion_date"],
                 "working_days": schedule["total_working_days"]})

    # Step 6 — Policy (RAG)
    policy_result = policy_agent.validate(cost_data, site_data, user.role, db)
    logs.append({"step": 6, "agent": "policy_validation_agent",
                 "compliance_status": policy_result["compliance_status"],
                 "approvals_needed": len(policy_result["required_approvals"])})

    # Step 7 — Confidence score
    conf_score = _compute_confidence(dist_data, cost_validation, policy_result)
    logs.append({"step": 7, "agent": "confidence_scoring_agent",
                 "score": conf_score["overall_confidence_score"],
                 "level": conf_score["confidence_level"]})

    # Step 8 — Audit log
    ticket_id = f"TKT-{random.randint(10000, 99999)}"
    audit_id  = f"AUD-{datetime.datetime.now().strftime('%Y%m%d-%H%M%S')}-{random.randint(1000, 9999)}"
    
    # Correct logic: if ANY approval is required beyond "auto_approved", status is pending.
    manual_approvals = [a for a in policy_result["required_approvals"] if a["type"] != "auto_approved"]
    status    = "pending_approval" if manual_approvals else "approved"

    exec_ms   = int((datetime.datetime.utcnow() - t0).total_seconds() * 1000)

    audit_body = {
        "audit_id": audit_id, "ticket_id": ticket_id,
        "user_id": user.id, "user_role": user.role,
        "query": raw_message, "agents": logs,
        "total_cost_gbp": cost_val,
        "compliance_status": policy_result["compliance_status"],
        "confidence": conf_score["overall_confidence_score"],
        "execution_ms": exec_ms,
    }
    audit_hash = hashlib.sha256(json.dumps(audit_body, sort_keys=True).encode()).hexdigest()

    # Persist Ticket
    ticket = Ticket(
        id=ticket_id, user_id=user.id, status=status,
        address=display_name[:200] if len(display_name) < 200 else f"Near {nearest_sub['name']} → ({target_lat:.4f}, {target_lon:.4f})",
        region=nearest_sub["region"], priority=urgency, property_type=property_type,
        hub_id=nearest_sub["id"], target_lat=target_lat, target_lon=target_lon,
        straight_line_dist=round(straight_m, 1),
        route_dist=dist_data["actual_route_distance_m"],
        total_cost=cost_val,
        confidence_score=conf_score["overall_confidence_score"],
        cost_breakdown=json.dumps(cost_data["TOTAL_ESTIMATED_COST"]["breakdown_summary"]),
        schedule_data=json.dumps(schedule),
        policy_data=json.dumps(policy_result),
        distance_data=json.dumps(dist_data),
        agent_logs=json.dumps(logs),
        audit_id=audit_id,
    )
    db.add(ticket)

    audit = AuditLog(
        id=audit_id, ticket_id=ticket_id, user_id=user.id,
        action="COST_ESTIMATION_COMPLETE", agent="orchestrator",
        details=json.dumps(audit_body), audit_hash=audit_hash,
    )
    db.add(audit)
    db.commit()

    return {
        "action":          "estimate",
        "ticket_id":       ticket_id,
        "audit_id":        audit_id,
        "status":          status,
        "total_cost":      cost_val,
        "confidence":      conf_score,
        "distance_data":   dist_data,
        "all_routes":      all_routes,
        "cost_breakdown":  cost_data["TOTAL_ESTIMATED_COST"]["breakdown_summary"],
        "cost_per_meter":  cost_data["TOTAL_ESTIMATED_COST"]["cost_per_meter"],
        "schedule":        schedule,
        "policy":          policy_result,
        "hub":             nearest_sub,
        "target":          {"lat": target_lat, "lon": target_lon, "display_name": display_name},
        "execution_ms":    exec_ms,
        "agent_logs":      logs,
    }


def _compute_confidence(dist_data: dict, cost_validation: dict, policy_result: dict) -> dict:
    score = 100.0
    score -= len(cost_validation.get("warnings", [])) * 5
    score -= len(cost_validation.get("failures", [])) * 20
    if len(policy_result.get("warnings", [])) > 0: score -= 5
    if dist_data.get("actual_route_distance_m", 0) > 1000: score -= 10
    score = max(0, min(100, score))

    level = "HIGH" if score >= 80 else ("MEDIUM" if score >= 60 else "LOW")
    rec   = {"HIGH": "Auto-approve if within authority",
             "MEDIUM": "Senior planner review recommended",
             "LOW": "Site survey required before proceeding"}[level]

    return {"overall_confidence_score": round(score, 1),
            "confidence_level": level, "recommendation": rec}
