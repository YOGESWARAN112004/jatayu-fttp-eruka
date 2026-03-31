"""
Cost Calculation Agent
Implements the full FTTP build cost model with:
- Civil works (duct pull, footpath, road crossing, private land)
- Materials (fiber cable, ducting, connectors)
- Equipment (ONT, installation kit, network connection)
- Labor (survey, installation, testing)
- PM overhead, urgency premium, regional adjustment, contingency
- Holiday-aware project schedule
"""
import datetime
import random

# ── Regional Rates (Tamil Nadu / South India Urban) ────────────────────────
REGIONAL_RATES = {
    "south_india_urban": {
        "footpath_trenching":   60,   # £/m
        "road_crossing":       220,   # £/m
        "private_land":         35,   # £/m
        "duct_pull":            15,   # £/m
        "labor_surveyor":       45,   # £/h
        "labor_install_eng":    35,   # £/h
        "labor_test_eng":       40,   # £/h
        "regional_multiplier":  0.92,
    }
}

URGENCY_MULTIPLIERS = {
    "standard":  1.00,
    "priority":  1.15,
    "urgent":    1.30,
    "emergency": 1.50,
}

# India public/company holidays (approximated for scheduling)
INDIA_HOLIDAYS_2026 = [
    datetime.date(2026, 1, 1),  datetime.date(2026, 1, 14),
    datetime.date(2026, 1, 26), datetime.date(2026, 3, 30),
    datetime.date(2026, 4, 10), datetime.date(2026, 4, 14),
    datetime.date(2026, 8, 15), datetime.date(2026, 10, 2),
    datetime.date(2026, 11, 1), datetime.date(2026, 12, 25),
]


def _get_rates(region: str) -> dict:
    return REGIONAL_RATES.get(region, REGIONAL_RATES["south_india_urban"])


def is_working_day(d: datetime.date) -> bool:
    if d.weekday() in (5, 6):   # Sat, Sun
        return False
    return d not in INDIA_HOLIDAYS_2026


def add_working_days(start: datetime.date, n: int) -> datetime.date:
    cur, added = start, 0
    while added < max(1, int(n)):
        cur += datetime.timedelta(days=1)
        if is_working_day(cur):
            added += 1
    return cur


def calculate_full_cost(site_data: dict, distance_data: dict, _request_priority: str, urgency_level: str) -> dict:
    """
    Full FTTP cost engine from the orchestrator prompt.
    Returns cost_breakdown dict including TOTAL_ESTIMATED_COST.
    """
    rates = _get_rates(site_data.get("region", "south_india_urban"))
    cost_breakdown: dict = {}

    # ── 1. CIVIL WORKS ─────────────────────────────────────────────────────
    civil: dict = {}
    duct_m   = distance_data.get("duct_pull_distance_m", 0)
    foot_m   = distance_data.get("footpath_distance_m", 0)
    road_m   = distance_data.get("road_crossing_distance_m", 0)
    priv_m   = distance_data.get("private_land_distance_m", 0)

    if duct_m > 0:
        civil["duct_pull"] = {"distance_m": duct_m, "rate_per_m": rates["duct_pull"],
                               "subtotal": round(duct_m * rates["duct_pull"], 2)}
    if foot_m > 0:
        civil["footpath_trenching"] = {"distance_m": foot_m, "rate_per_m": rates["footpath_trenching"],
                                        "subtotal": round(foot_m * rates["footpath_trenching"], 2)}
    if road_m > 0:
        civil["road_crossing"] = {"distance_m": road_m, "rate_per_m": rates["road_crossing"],
                                   "permit_cost": 500, "traffic_management": 800,
                                   "subtotal": round(road_m * rates["road_crossing"] + 1300, 2)}
    if priv_m > 0:
        civil["private_land"] = {"distance_m": priv_m, "rate_per_m": rates["private_land"],
                                  "wayleave_cost": 200,
                                  "subtotal": round(priv_m * rates["private_land"] + 200, 2)}

    civil["reinstatement"] = {"footpath_area_sqm": round(foot_m * 0.3, 2), "rate_per_sqm": 25,
                               "subtotal": round(foot_m * 0.3 * 25, 2)}

    conflicts = distance_data.get("conflicts", [])
    if conflicts:
        civil["utility_conflicts"] = {"count": len(conflicts), "cost_per_conflict": 500,
                                       "subtotal": len(conflicts) * 500}

    cost_breakdown["civil_works"] = {"components": civil,
                                      "total": round(sum(v["subtotal"] for v in civil.values()), 2)}

    # ── 2. MATERIALS ────────────────────────────────────────────────────────
    mats: dict = {}
    total_route_m = distance_data["actual_route_distance_m"]
    fiber_type = "24_core_single_mode" if total_route_m < 500 else "48_core_single_mode"
    fiber_rate = 4 if fiber_type == "24_core_single_mode" else 6

    mats["fiber_cable"] = {"type": fiber_type, "distance_m": total_route_m,
                            "rate_per_m": fiber_rate, "wastage_factor": 1.05,
                            "subtotal": round(total_route_m * fiber_rate * 1.05, 2)}
    mats["drop_cable"] = {"distance_m": 15, "rate_per_m": 3, "subtotal": 45}

    new_duct_m = foot_m + priv_m
    if new_duct_m > 0:
        mats["ducting"] = {"distance_m": new_duct_m, "duct_type": "50mm_hdpe",
                            "rate_per_m": 8, "subtotal": round(new_duct_m * 8, 2)}

    splice_count = max(2, int(total_route_m // 500))
    mats["connectors_splices"] = {"splice_enclosures": splice_count, "connectors": 4,
                                   "subtotal": round(splice_count * 75 + 4 * 25, 2)}

    if site_data.get("property_type") == "multi_dwelling_unit":
        mats["optical_splitters"] = {"type": "1x8_splitter", "quantity": 1, "subtotal": 150}

    cost_breakdown["materials"] = {"components": mats,
                                    "total": round(sum(v["subtotal"] for v in mats.values()), 2)}

    # ── 3. EQUIPMENT ────────────────────────────────────────────────────────
    equip = {
        "ont_unit":             {"model": "ONT-GF-2500",  "quantity": 1, "subtotal": 120},
        "installation_kit":     {"includes": "wall_socket, mounting_bracket, cables", "subtotal": 50},
        "network_connection":   {"cabinet_port": 1, "subtotal": 200},
    }
    cost_breakdown["equipment"] = {"components": equip,
                                    "total": round(sum(v["subtotal"] for v in equip.values()), 2)}

    # ── 4. LABOR ────────────────────────────────────────────────────────────
    install_hours = max(4, round(total_route_m / 50))
    labor = {
        "survey_planning":      {"hours": 2, "rate_per_hour": rates["labor_surveyor"],
                                  "subtotal": round(2 * rates["labor_surveyor"], 2)},
        "installation_crew":    {"engineers": 2, "hours": install_hours,
                                  "rate_per_hour": rates["labor_install_eng"],
                                  "subtotal": round(2 * install_hours * rates["labor_install_eng"], 2)},
        "testing_commissioning":{"hours": 1, "rate_per_hour": rates["labor_test_eng"],
                                  "subtotal": round(rates["labor_test_eng"], 2)},
    }
    if site_data.get("difficult_access"):
        labor["specialist_access"] = {"type": "rope_access", "hours": 4, "rate_per_hour": 90, "subtotal": 360}

    cost_breakdown["labor"] = {"components": labor,
                                "total": round(sum(v["subtotal"] for v in labor.values()), 2)}

    # ── 5. PM OVERHEAD (10%) ─────────────────────────────────────────────────
    direct = sum(cost_breakdown[k]["total"] for k in ["civil_works", "materials", "equipment", "labor"])
    cost_breakdown["project_management"] = {"rate": 0.10, "base_costs": direct,
                                             "total": round(direct * 0.10, 2)}

    # ── 6. URGENCY PREMIUM ──────────────────────────────────────────────────
    urg_mult = URGENCY_MULTIPLIERS.get(urgency_level, 1.0)
    if urg_mult > 1.0:
        labor_premium = round(cost_breakdown["labor"]["total"] * (urg_mult - 1.0), 2)
        cost_breakdown["urgency_premium"] = {
            "urgency_level": urgency_level, "multiplier": urg_mult,
            "reasons": ["Overtime rates", "Weekend/evening work", "Expedited permits"],
            "total": labor_premium
        }

    # ── 7. REGIONAL ADJUSTMENT ──────────────────────────────────────────────
    reg_mult = rates["regional_multiplier"]
    reg_adj = round((cost_breakdown["labor"]["total"] + cost_breakdown["civil_works"]["total"]) * (reg_mult - 1.0), 2)
    cost_breakdown["regional_adjustment"] = {"region": site_data.get("region"), "multiplier": reg_mult, "total": reg_adj}

    # ── 8. SPECIAL CIRCUMSTANCES ─────────────────────────────────────────────
    special: dict = {}
    if site_data.get("conservation_area"):
        special["conservation_area"] = {"heritage_approval_fee": 300, "specialist_reinstatement": 500, "subtotal": 800}
    if site_data.get("rock_ground"):
        special["rock_breaking"] = {"distance_m": 20, "rate_per_m": 80, "subtotal": 1600}
    if special:
        cost_breakdown["special_circumstances"] = {"components": special,
                                                    "total": sum(v["subtotal"] for v in special.values())}

    # ── 9. CONTINGENCY ───────────────────────────────────────────────────────
    base_cont = 0.10
    if site_data.get("complexity") == "high": base_cont += 0.03
    if conflicts:                              base_cont += 0.02
    if urgency_level in ("urgent", "emergency"): base_cont += 0.02
    contingency_rate = min(0.15, base_cont)

    subtotal = sum(item.get("total", 0) for item in cost_breakdown.values())
    cost_breakdown["contingency"] = {"rate": contingency_rate, "base_costs": subtotal,
                                      "total": round(subtotal * contingency_rate, 2)}

    # ── 10. TOTAL ────────────────────────────────────────────────────────────
    total_cost = sum(item.get("total", 0) for item in cost_breakdown.values())

    breakdown_summary = {
        "civil_works":          cost_breakdown["civil_works"]["total"],
        "materials":            cost_breakdown["materials"]["total"],
        "equipment":            cost_breakdown["equipment"]["total"],
        "labor":                cost_breakdown["labor"]["total"],
        "pm_overhead":          cost_breakdown["project_management"]["total"],
        "urgency_premium":      cost_breakdown.get("urgency_premium", {}).get("total", 0),
        "regional_adjustment":  cost_breakdown["regional_adjustment"]["total"],
        "special_circumstances":cost_breakdown.get("special_circumstances", {}).get("total", 0),
        "contingency":          cost_breakdown["contingency"]["total"],
    }

    cost_breakdown["TOTAL_ESTIMATED_COST"] = {
        "value":             round(total_cost, 2),
        "currency":          "GBP",
        "breakdown_summary": breakdown_summary,
        "cost_per_meter":    round(total_cost / max(1, distance_data["actual_route_distance_m"]), 2),
    }
    return cost_breakdown


def validate_cost(cost_breakdown: dict, distance_data: dict) -> dict:
    """Cost sanity guardrails."""
    total = cost_breakdown["TOTAL_ESTIMATED_COST"]["value"]
    dist  = distance_data["actual_route_distance_m"]
    passed, warnings, failures = [], [], []

    if total < 5000:
        failures.append({"rule": "MINIMUM_COST", "message": f"£{total} unusually low", "severity": "high"})
    else:
        passed.append("MINIMUM_COST")

    cpm = total / max(1, dist)
    if cpm < 30:
        warnings.append({"rule": "LOW_COST_PER_M", "message": f"£{cpm:.1f}/m is low", "severity": "low"})
    elif cpm > 250:
        warnings.append({"rule": "HIGH_COST_PER_M", "message": f"£{cpm:.1f}/m is very high", "severity": "medium"})
    else:
        passed.append("COST_PER_METER")

    return {"passed": passed, "warnings": warnings, "failures": failures,
            "require_review": bool(failures) or cpm > 250}


def calculate_schedule(distance_data: dict, urgency_level: str, start_date: str) -> dict:
    """Holiday-aware project schedule with realistic engineering rates."""
    cur = datetime.datetime.strptime(start_date, "%Y-%m-%d").date()
    
    # Realistic Engineering Rates (m/day)
    EXCAVATION_ROAD_MPD     = 15
    EXCAVATION_FOOTPATH_MPD = 40
    DUCT_PULL_MPD           = 250
    FIBER_PULL_MPD          = 500
    
    # Surface Distances
    road_m = distance_data.get("road_crossing_distance_m", 0)
    foot_m = distance_data.get("footpath_distance_m", 0) + distance_data.get("private_land_distance_m", 0)
    duct_m = distance_data.get("duct_pull_distance_m", 0)
    total_m = distance_data["actual_route_distance_m"]

    # Calculate phased days
    mobilization_days = 2
    perm_days  = {"standard": 10 if road_m > 0 else 5, "priority": 5, "urgent": 3, "emergency": 1}.get(urgency_level, 5)
    
    # Excavation time (Civil)
    civil_days = max(1, int((road_m / EXCAVATION_ROAD_MPD) + (foot_m / EXCAVATION_FOOTPATH_MPD) + (duct_m / DUCT_PULL_MPD)))
    # Cabling time
    fiber_days = max(1, int(total_m / FIBER_PULL_MPD + 0.5))

    phases = [
        {"phase": "mobilization_survey",  "description": "Site survey, sub-surface scanning", "days": mobilization_days, "resources": {"surveyor": 1}},
        {"phase": "permits_approvals",    "description": "Statutory permits & wayleaves",     "days": perm_days,         "resources": {}},
        {"phase": "civil_works",          "description": "Excavation, ducting & reinstatement","days": civil_days,        "resources": {"excavation_crew": 1}},
        {"phase": "fiber_installation",   "description": "Fiber blowing, splicing & OTDR",    "days": fiber_days,        "resources": {"fiber_crew": 1}},
        {"phase": "premises_connection",  "description": "ONT installation & drop cable",     "days": 1,                 "resources": {"install_engineer": 1}},
        {"phase": "testing_commissioning","description": "Service activation & sign-off",      "days": 1,                 "resources": {"test_engineer": 1}},
    ]

    schedule, milestones = [], {}
    for ph in phases:
        end = add_working_days(cur, ph["days"])
        schedule.append({
            "phase":           ph["phase"],
            "description":     ph["description"],
            "start_date":      cur.strftime("%Y-%m-%d"),
            "end_date":        end.strftime("%Y-%m-%d"),
            "working_days":    ph["days"],
            "calendar_days":   (end - cur).days + 1,
            "resources":       ph["resources"],
        })
        milestones[ph["phase"]] = end.strftime("%Y-%m-%d")
        cur = end + datetime.timedelta(days=1)
        while not is_working_day(cur):
            cur += datetime.timedelta(days=1)


    project_start = datetime.datetime.strptime(schedule[0]["start_date"], "%Y-%m-%d").date()
    project_end   = datetime.datetime.strptime(schedule[-1]["end_date"],   "%Y-%m-%d").date()

    return {
        "start_date":                project_start.strftime("%Y-%m-%d"),
        "estimated_completion_date": project_end.strftime("%Y-%m-%d"),
        "total_calendar_days":       (project_end - project_start).days,
        "total_working_days":        sum(p["working_days"] for p in schedule),
        "urgency_level":             urgency_level,
        "schedule_phases":           schedule,
        "milestones":                milestones,
        "people_required": {
            "surveyors":        1,
            "excavation_crews": 1,
            "fiber_crews":      1,
            "install_engineers":1,
            "test_engineers":   1,
        }
    }
