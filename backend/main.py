"""
FastAPI Main Application — FTTP Cost Estimation Orchestrator
Full backend with real agents, real DB seeding, and auth.
"""
import os, json, hashlib, datetime, random
from typing import Optional

from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy.orm import Session

try:
    from dotenv import load_dotenv
    load_dotenv()
except Exception:
    pass

import database, models, rag
from models import User, NetworkSubstation, Ticket, ConversationMessage, AuditLog
from agents import distance_agent
from agents.orchestrator import process_chat
import geocoder as _geocoder

app = FastAPI(title="FTTP Cost Estimation Orchestrator", version="2.4.1")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Seed Data ────────────────────────────────────────────────────────────────
SEED_USERS = [
    {"username": "admin",          "password": "Admin@1234",   "full_name": "System Administrator", "email": "admin@fttp.local",          "role": "system_admin",   "region": "all"},
    {"username": "finance",        "password": "Finance@1234", "full_name": "Finance Manager",      "email": "finance@fttp.local",        "role": "finance_manager","region": "all"},
    {"username": "area_mgr",       "password": "Manager@1234", "full_name": "Area Manager South",   "email": "area_mgr@fttp.local",       "role": "area_manager",   "region": "south_india_urban"},
    {"username": "senior_planner", "password": "Senior@1234",  "full_name": "Senior Network Planner","email": "senior@fttp.local",         "role": "senior_planner", "region": "south_india_urban"},
    {"username": "planner1",       "password": "Planner@1234", "full_name": "Network Planner 1",    "email": "planner1@fttp.local",       "role": "network_planner","region": "south_india_urban"},
    {"username": "planner2",       "password": "Planner@1234", "full_name": "Network Planner 2",    "email": "planner2@fttp.local",       "role": "network_planner","region": "south_india_urban"},
]


def _seed_db():
    models.Base.metadata.create_all(bind=database.engine)
    db = database.SessionLocal()

    # Users
    if db.query(User).count() == 0:
        for u in SEED_USERS:
            db.add(User(
                username=u["username"],
                password_hash=models.hash_password(u["password"]),
                full_name=u["full_name"],
                email=u["email"],
                role=u["role"],
                region=u["region"],
            ))
        db.commit()
        print(f"✅ Seeded {len(SEED_USERS)} users.")

    # Network substations
    if db.query(NetworkSubstation).count() == 0:
        for city, subs in distance_agent.CITY_SUBSTATIONS.items():
            for s in subs:
                db.add(NetworkSubstation(
                    id=s["id"], name=s["name"], city=s["city"],
                    lat=s["lat"], lon=s["lon"],
                    capacity=s["capacity"],
                    duct_coverage_pct=s["duct_coverage_pct"],
                    region=s["region"],
                    coverage_radius_km=s["coverage_radius_km"],
                ))
        db.commit()
        print(f"✅ Seeded {db.query(NetworkSubstation).count()} network substations.")
    db.close()


@app.on_event("startup")
def startup():
    _seed_db()
    rag.seed_policies()


def _ticket_summary(t: Ticket) -> dict:
    """Convert SQLAlchemy ticket to a dictionary for JSON/PDF serialization."""
    return {
        "id":               t.id,
        "user_id":          t.user_id,
        "status":           t.status,
        "address":          t.address,
        "region":           t.region,
        "priority":         t.priority,
        "property_type":    t.property_type,
        "hub_id":           t.hub_id,
        "target_lat":       t.target_lat,
        "target_lon":       t.target_lon,
        "straight_line_dist": t.straight_line_dist,
        "route_dist":       t.route_dist,
        "total_cost":       t.total_cost,
        "confidence_score": t.confidence_score,
        "created_at":       t.created_at.isoformat() if t.created_at else None,
        "updated_at":       t.updated_at.isoformat() if t.updated_at else None,
        "audit_id":         t.audit_id,
    }


# ─── Auth ─────────────────────────────────────────────────────────────────────
class LoginRequest(BaseModel):
    username: str
    password: str


@app.post("/auth/login")
def login(req: LoginRequest, db: Session = Depends(database.get_db)):
    user = db.query(User).filter(User.username == req.username).first()
    if not user or not models.verify_password(req.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")
    return {
        "id": user.id, "username": user.username, "full_name": user.full_name,
        "role": user.role, "region": user.region, "email": user.email,
    }


@app.get("/users")
def get_users(db: Session = Depends(database.get_db)):
    return [{"id": u.id, "username": u.username, "full_name": u.full_name,
             "role": u.role, "region": u.region} for u in db.query(User).all()]


# ─── Substations ──────────────────────────────────────────────────────────────
@app.get("/substations")
def get_substations(db: Session = Depends(database.get_db)):
    return [{"id": s.id, "name": s.name, "city": s.city, "lat": s.lat, "lon": s.lon,
             "capacity": s.capacity, "duct_coverage_pct": s.duct_coverage_pct,
             "coverage_radius_km": s.coverage_radius_km}
            for s in db.query(NetworkSubstation).filter(NetworkSubstation.is_active == True).all()]


# ─── Geocoding ────────────────────────────────────────────────────────────────
@app.get("/geocode")
def geocode_location(q: str):
    """Resolve a location string to lat/lon using Nominatim."""
    result = _geocoder.geocode(q)
    if not result:
        raise HTTPException(status_code=404, detail=f"Could not geocode: {q}")
    return result


# ─── Chat / Agentic Interface ─────────────────────────────────────────────────
class ChatRequest(BaseModel):
    user_id: int
    message: str


@app.post("/chat")
def chat(req: ChatRequest, db: Session = Depends(database.get_db)):
    user = db.query(User).filter(User.id == req.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.role not in ["network_planner","senior_planner","area_manager","finance_manager","system_admin"]:
        raise HTTPException(status_code=403, detail="Role not permitted to use orchestrator")
    result = process_chat(req.message, user, db)
    return result


@app.get("/conversations/{user_id}")
def get_conversations(user_id: int, limit: int = 50, db: Session = Depends(database.get_db)):
    msgs = (db.query(ConversationMessage)
            .filter(ConversationMessage.user_id == user_id)
            .order_by(ConversationMessage.created_at.asc())
            .limit(limit).all())
    return [{"id": m.id, "role": m.role, "content": m.content,
             "ticket_id": m.ticket_id, "created_at": m.created_at.isoformat()} for m in msgs]


# ─── Tickets ──────────────────────────────────────────────────────────────────
@app.get("/tickets")
def get_tickets(user_id: int, db: Session = Depends(database.get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    query = db.query(Ticket)
    if user.role not in ["system_admin", "finance_manager"]:
        query = query.filter(Ticket.user_id == user_id)

    tickets = query.order_by(Ticket.created_at.desc()).limit(100).all()
    return [_ticket_summary(t) for t in tickets]


@app.get("/tickets/{ticket_id}")
def get_ticket(ticket_id: str, db: Session = Depends(database.get_db)):
    t = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not t:
        raise HTTPException(status_code=404, detail="Ticket not found")
    result = _ticket_summary(t)
    result["cost_breakdown"]  = json.loads(t.cost_breakdown)  if t.cost_breakdown  else {}
    result["schedule"]        = json.loads(t.schedule_data)   if t.schedule_data   else {}
    result["policy"]          = json.loads(t.policy_data)     if t.policy_data     else {}
    result["distance_data"]   = json.loads(t.distance_data)   if t.distance_data   else {}
    result["agent_logs"]      = json.loads(t.agent_logs)      if t.agent_logs      else []
    return result


def _ticket_summary(t: Ticket) -> dict:
    return {
        "id": t.id, "status": t.status, "priority": t.priority,
        "address": t.address, "region": t.region,
        "total_cost": t.total_cost, "confidence_score": t.confidence_score,
        "straight_line_dist": t.straight_line_dist, "route_dist": t.route_dist,
        "hub_id": t.hub_id, "target_lat": t.target_lat, "target_lon": t.target_lon,
        "created_at": t.created_at.isoformat(), "audit_id": t.audit_id,
        "user_id": t.user_id,
    }


# ─── Audit Logs (admin only) ──────────────────────────────────────────────────
@app.get("/audit_logs")
def get_audit_logs(user_id: int, db: Session = Depends(database.get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user or user.role not in ["system_admin", "finance_manager"]:
        raise HTTPException(status_code=403, detail="Admin access required")

    logs = db.query(AuditLog).order_by(AuditLog.timestamp.desc()).limit(100).all()
    return [{"id": l.id, "ticket_id": l.ticket_id, "action": l.action,
             "agent": l.agent, "audit_hash": l.audit_hash,
             "timestamp": l.timestamp.isoformat()} for l in logs]


# ─── Dashboard Stats ──────────────────────────────────────────────────────────
@app.get("/dashboard/stats")
def dashboard_stats(user_id: int, db: Session = Depends(database.get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(404, "User not found")

    if user.role in ["system_admin", "finance_manager"]:
        tickets = db.query(Ticket).all()
    else:
        tickets = db.query(Ticket).filter(Ticket.user_id == user_id).all()

    total_cost = sum(t.total_cost for t in tickets if t.total_cost)
    pending    = [t for t in tickets if t.status == "pending_approval"]
    approved   = [t for t in tickets if t.status == "approved"]
    avg_conf   = (sum(t.confidence_score for t in tickets if t.confidence_score) / max(1, len(tickets)))

    return {
        "total_tickets":   len(tickets),
        "total_cost_gbp":  round(total_cost, 2),
        "pending_approval": len(pending),
        "approved":         len(approved),
        "avg_confidence":   round(avg_conf, 1),
    }


# ─── Approval Workflow ────────────────────────────────────────────────────────
APPROVER_ROLES = {"area_manager", "finance_manager", "system_admin"}

class ApprovalAction(BaseModel):
    user_id: int
    reason: Optional[str] = ""

class OverrideRequest(BaseModel):
    user_id: int
    override_reason: str
    cost_adjustments: dict  # e.g. {"civil_works": 12000.0}

@app.get("/approvals/pending")
def get_pending_approvals(user_id: int, db: Session = Depends(database.get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user or user.role not in APPROVER_ROLES:
        raise HTTPException(status_code=403, detail="Approver access required")
    query = db.query(Ticket).filter(Ticket.status == "pending_approval")
    if user.role == "area_manager" and user.region != "all":
        query = query.filter(Ticket.region == user.region)
    tickets = query.order_by(Ticket.created_at.desc()).all()
    results = []
    for t in tickets:
        s = _ticket_summary(t)
        s["cost_breakdown"] = json.loads(t.cost_breakdown) if t.cost_breakdown else {}
        s["policy"]         = json.loads(t.policy_data)   if t.policy_data   else {}
        s["distance_data"]  = json.loads(t.distance_data) if t.distance_data else {}
        s["schedule"]       = json.loads(t.schedule_data) if t.schedule_data else {}
        submitter = db.query(User).filter(User.id == t.user_id).first()
        s["submitted_by"]      = submitter.full_name if submitter else "—"
        s["submitted_by_role"] = submitter.role      if submitter else "—"
        results.append(s)
    return results

@app.post("/tickets/{ticket_id}/approve")
def approve_ticket(ticket_id: str, req: ApprovalAction, db: Session = Depends(database.get_db)):
    user   = db.query(User).filter(User.id == req.user_id).first()
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not user or user.role not in APPROVER_ROLES:
        raise HTTPException(403, "Not authorised to approve")
    if not ticket:
        raise HTTPException(404, "Ticket not found")
    limit = {"area_manager": 50000, "finance_manager": 999999, "system_admin": 999999}.get(user.role, 0)
    if ticket.total_cost and ticket.total_cost > limit:
        raise HTTPException(403, f"Cost £{ticket.total_cost:,.0f} exceeds your approval limit £{limit:,.0f}")
    ticket.status = "approved"
    ticket.updated_at = datetime.datetime.utcnow()
    audit_id = f"AUD-{datetime.datetime.now().strftime('%Y%m%d-%H%M%S')}-APV"
    body = {"action": "APPROVED", "by": user.username, "role": user.role,
            "reason": req.reason, "ticket_id": ticket_id, "cost": ticket.total_cost}
    db.add(AuditLog(id=audit_id, ticket_id=ticket_id, user_id=user.id,
                     action="TICKET_APPROVED", agent="approval_agent",
                     details=json.dumps(body),
                     audit_hash=hashlib.sha256(json.dumps(body, sort_keys=True).encode()).hexdigest()))
    db.commit()
    return {"status": "approved", "ticket_id": ticket_id, "approved_by": user.username}

@app.post("/tickets/{ticket_id}/reject")
def reject_ticket(ticket_id: str, req: ApprovalAction, db: Session = Depends(database.get_db)):
    user   = db.query(User).filter(User.id == req.user_id).first()
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not user or user.role not in APPROVER_ROLES:
        raise HTTPException(403, "Not authorised to reject")
    if not ticket:
        raise HTTPException(404, "Ticket not found")
    ticket.status = "rejected"
    ticket.updated_at = datetime.datetime.utcnow()
    audit_id = f"AUD-{datetime.datetime.now().strftime('%Y%m%d-%H%M%S')}-REJ"
    body = {"action": "REJECTED", "by": user.username, "reason": req.reason, "ticket_id": ticket_id}
    db.add(AuditLog(id=audit_id, ticket_id=ticket_id, user_id=user.id,
                     action="TICKET_REJECTED", agent="approval_agent",
                     details=json.dumps(body),
                     audit_hash=hashlib.sha256(json.dumps(body, sort_keys=True).encode()).hexdigest()))
    db.commit()
    return {"status": "rejected", "ticket_id": ticket_id}

@app.patch("/tickets/{ticket_id}/override")
def override_ticket_cost(ticket_id: str, req: OverrideRequest, db: Session = Depends(database.get_db)):
    user   = db.query(User).filter(User.id == req.user_id).first()
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    allowed = {"senior_planner", "area_manager", "finance_manager", "system_admin"}
    if not user or user.role not in allowed:
        raise HTTPException(403, "Override permission required")
    if not ticket:
        raise HTTPException(404, "Ticket not found")
    if not req.override_reason:
        raise HTTPException(400, "Override reason is mandatory")
    breakdown = json.loads(ticket.cost_breakdown) if ticket.cost_breakdown else {}
    for k, v in req.cost_adjustments.items():
        breakdown[k] = float(v)
    new_total = round(sum(breakdown.values()), 2)
    ticket.cost_breakdown = json.dumps(breakdown)
    ticket.total_cost     = new_total
    ticket.updated_at     = datetime.datetime.utcnow()
    audit_id = f"AUD-{datetime.datetime.now().strftime('%Y%m%d-%H%M%S')}-OVR"
    body = {"action": "COST_OVERRIDE", "by": user.username, "reason": req.override_reason,
            "adjustments": req.cost_adjustments, "new_total": new_total, "ticket_id": ticket_id}
    db.add(AuditLog(id=audit_id, ticket_id=ticket_id, user_id=user.id,
                     action="COST_OVERRIDE", agent="approval_agent",
                     details=json.dumps(body),
                     audit_hash=hashlib.sha256(json.dumps(body, sort_keys=True).encode()).hexdigest()))
    db.commit()
    return {"status": "overridden", "new_total_cost": new_total, "breakdown": breakdown}


# ─── Access Control ───────────────────────────────────────────────────────────
class UserRoleUpdate(BaseModel):
    admin_user_id: int
    new_role: str
    new_region: Optional[str] = None
    is_active: Optional[bool] = None

VALID_ROLES = {"front_desk","network_planner","senior_planner","area_manager","finance_manager","system_admin"}

@app.patch("/users/{target_user_id}/role")
def update_user_role(target_user_id: int, req: UserRoleUpdate, db: Session = Depends(database.get_db)):
    admin  = db.query(User).filter(User.id == req.admin_user_id).first()
    target = db.query(User).filter(User.id == target_user_id).first()
    if not admin or admin.role != "system_admin":
        raise HTTPException(403, "Only system_admin can update roles")
    if not target:
        raise HTTPException(404, "Target user not found")
    if req.new_role not in VALID_ROLES:
        raise HTTPException(400, f"Invalid role: {req.new_role}")
    old_role = target.role
    target.role = req.new_role
    if req.new_region:
        target.region = req.new_region
    if req.is_active is not None:
        target.is_active = req.is_active
    audit_id = f"AUD-{datetime.datetime.now().strftime('%Y%m%d-%H%M%S')}-ACL"
    body = {"action": "ROLE_UPDATE", "by": admin.username, "target": target.username,
            "old_role": old_role, "new_role": req.new_role}
    db.add(AuditLog(id=audit_id, ticket_id=None, user_id=admin.id,
                     action="USER_ROLE_UPDATED", agent="access_control",
                     details=json.dumps(body),
                     audit_hash=hashlib.sha256(json.dumps(body, sort_keys=True).encode()).hexdigest()))
    db.commit()
    return {"status": "updated", "user": target.username, "new_role": req.new_role}


# ─── PDF Downloads ────────────────────────────────────────────────────────────
from fastapi.responses import StreamingResponse
import io as _io
from pdf_generator import generate_quotation_pdf, generate_compliance_report_pdf

@app.get("/tickets/{ticket_id}/download/quotation")
def download_quotation(ticket_id: str, user_id: int, db: Session = Depends(database.get_db)):
    user   = db.query(User).filter(User.id == user_id).first()
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(404, "Ticket not found")
    td = _ticket_summary(ticket)
    td["cost_breakdown"] = json.loads(ticket.cost_breakdown) if ticket.cost_breakdown else {}
    td["schedule"]       = json.loads(ticket.schedule_data)  if ticket.schedule_data  else {}
    td["policy"]         = json.loads(ticket.policy_data)    if ticket.policy_data    else {}
    td["distance_data"]  = json.loads(ticket.distance_data)  if ticket.distance_data  else {}
    ud = {"username": user.username, "full_name": user.full_name, "role": user.role} if user else {}
    pdf = generate_quotation_pdf(td, ud)
    return StreamingResponse(_io.BytesIO(pdf), media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{ticket_id}_quotation.pdf"'})

@app.get("/compliance/report/download")
def download_compliance(user_id: int, db: Session = Depends(database.get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user or user.role not in {"system_admin", "finance_manager"}:
        raise HTTPException(403, "Admin access required")
    tickets = db.query(Ticket).order_by(Ticket.created_at.desc()).limit(200).all()
    logs    = db.query(AuditLog).order_by(AuditLog.timestamp.desc()).limit(200).all()
    tl = [_ticket_summary(t) for t in tickets]
    ll = [{"id": l.id, "ticket_id": l.ticket_id, "action": l.action,
            "agent": l.agent, "timestamp": l.timestamp.isoformat()} for l in logs]
    ud = {"username": user.username, "full_name": user.full_name, "role": user.role}
    pdf = generate_compliance_report_pdf(tl, ll, ud)
    fname = f"compliance_{datetime.datetime.now().strftime('%Y%m%d')}.pdf"
    return StreamingResponse(_io.BytesIO(pdf), media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{fname}"'})
