"""
Policy Validation Agent — RAG-Enhanced
Queries ChromaDB for relevant policy documents and validates cost estimate.
"""
from rag import retrieve_relevant_policies

RBAC_PERMISSIONS = {
    "front_desk":      {"can_submit": True,  "can_approve": False, "approval_limit": 0},
    "network_planner": {"can_submit": True,  "can_approve": False, "approval_limit": 0},
    "senior_planner":  {"can_submit": True,  "can_approve": False, "approval_limit": 0, "can_override": True},
    "area_manager":    {"can_submit": True,  "can_approve": True,  "approval_limit": 50000,  "approval_minimum": 20000},
    "finance_manager": {"can_submit": True,  "can_approve": True,  "approval_limit": 999999, "approval_minimum": 50000},
    "system_admin":    {"can_submit": True,  "can_approve": True,  "approval_limit": 999999, "can_access_audit": True},
}


def validate(cost_breakdown: dict, site_data: dict, user_role: str, db=None) -> dict:
    total_cost = cost_breakdown["TOTAL_ESTIMATED_COST"]["value"]
    region     = site_data.get("region", "south_india_urban")

    # Build RAG query context
    query = (
        f"Cost estimate £{total_cost:.0f} for FTTP deployment in {region}. "
        f"Property type: {site_data.get('property_type', 'residential')}. "
        f"Urgency: {site_data.get('urgency', 'standard')}. "
        f"Road crossing: {'yes' if site_data.get('road_crossing') else 'no'}."
    )
    policies = retrieve_relevant_policies(query, top_k=4)

    result = {
        "compliance_status":   "compliant",
        "policies_checked":    [],
        "required_approvals":  [],
        "warnings":            [],
        "blocking_issues":     [],
        "retrieved_policies":  policies,
    }

    for p in policies:
        result["policies_checked"].append({
            "document": p["document"],
            "section":  p.get("section", ""),
        })

    # Approval threshold (from Cost Approval Matrix)
    if total_cost < 20_000:
        result["required_approvals"].append({"type": "auto_approved", "approver": "system", "threshold": "£0–£20,000"})
    elif total_cost < 50_000:
        result["required_approvals"].append({
            "type": "manager_approval", "approver": "area_manager",
            "threshold": "£20,000–£50,000", "reason": "Exceeds auto-approval limit",
            "policy_reference": "Cost Approval Matrix v2.0 §3.2",
        })
        result["compliance_status"] = "requires_approval"
    else:
        result["required_approvals"].append({
            "type": "senior_approval", "approver": "finance_manager",
            "threshold": ">£50,000", "reason": "High-value estimate requires Finance",
            "policy_reference": "Cost Approval Matrix v2.0 §3.2",
        })
        result["compliance_status"] = "requires_approval"

    # Conservation area
    if site_data.get("conservation_area"):
        result["required_approvals"].append({
            "type": "heritage_approval", "approver": "local_planning_authority",
            "estimated_timeline": "10-15 working days",
        })
        result["warnings"].append({"type": "extended_timeline",
                                    "message": "Heritage approval extends timeline ~2 weeks"})

    # Long-route EIA
    route_m = cost_breakdown.get("route_distance_m", 0)
    if route_m > 1000:
        result["required_approvals"].append({
            "type": "environmental_assessment", "approver": "environmental_team",
            "reason": "Route >1 km — EIA required",
        })

    # User permissions check
    perms = RBAC_PERMISSIONS.get(user_role, {})
    if result["required_approvals"]:
        first_approver = result["required_approvals"][0].get("approver")
        if first_approver != "system" and not perms.get("can_approve"):
            result["warnings"].append({
                "type": "approval_routing",
                "message": f"Requires {first_approver} approval — will be auto-routed.",
            })

    if result["blocking_issues"]:
        result["compliance_status"] = "non_compliant"
        result["can_proceed"] = False
    else:
        result["can_proceed"] = True

    return result
