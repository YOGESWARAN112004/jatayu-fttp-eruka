"""
Distance Calculation Agent
Real Haversine distance computation from Tamil Nadu FTTP network substations
to a target location, with realistic route segment generation and multi-route options.
"""
import math
import random

# ── Seeded Network Substations ──────────────────────────────────────────────
CITY_SUBSTATIONS = {
    "chennai": [
        {"id": "CHN-01", "name": "Chennai Central Hub",   "city": "chennai",    "lat": 13.0827, "lon": 80.2707, "capacity": "high",   "duct_coverage_pct": 0.60, "region": "south_india_urban", "coverage_radius_km": 8},
        {"id": "CHN-02", "name": "Chennai South Hub",     "city": "chennai",    "lat": 12.9716, "lon": 80.2250, "capacity": "medium", "duct_coverage_pct": 0.40, "region": "south_india_urban", "coverage_radius_km": 6},
        {"id": "CHN-03", "name": "Chennai North Hub",     "city": "chennai",    "lat": 13.1407, "lon": 80.2880, "capacity": "medium", "duct_coverage_pct": 0.50, "region": "south_india_urban", "coverage_radius_km": 6},
    ],
    "madurai": [
        {"id": "MDU-01", "name": "Madurai Central Hub",   "city": "madurai",    "lat":  9.9252, "lon": 78.1198, "capacity": "medium", "duct_coverage_pct": 0.30, "region": "south_india_urban", "coverage_radius_km": 5},
        {"id": "MDU-02", "name": "Madurai South Hub",     "city": "madurai",    "lat":  9.8979, "lon": 78.1400, "capacity": "low",    "duct_coverage_pct": 0.20, "region": "south_india_urban", "coverage_radius_km": 4},
    ],
    "salem": [
        {"id": "SLM-01", "name": "Salem Central Hub",     "city": "salem",      "lat": 11.6643, "lon": 78.1460, "capacity": "medium", "duct_coverage_pct": 0.35, "region": "south_india_urban", "coverage_radius_km": 5},
        {"id": "SLM-02", "name": "Salem East Hub",        "city": "salem",      "lat": 11.6543, "lon": 78.2230, "capacity": "low",    "duct_coverage_pct": 0.20, "region": "south_india_urban", "coverage_radius_km": 4},
    ],
    "coimbatore": [
        {"id": "CBE-01", "name": "Coimbatore Central Hub","city": "coimbatore", "lat": 11.0168, "lon": 76.9558, "capacity": "high",   "duct_coverage_pct": 0.55, "region": "south_india_urban", "coverage_radius_km": 7},
        {"id": "CBE-02", "name": "Coimbatore East Hub",   "city": "coimbatore", "lat": 11.0243, "lon": 77.0350, "capacity": "medium", "duct_coverage_pct": 0.40, "region": "south_india_urban", "coverage_radius_km": 5},
    ],
    "trichy": [
        {"id": "TRY-01", "name": "Trichy Central Hub",    "city": "trichy",     "lat": 10.7905, "lon": 78.7047, "capacity": "medium", "duct_coverage_pct": 0.30, "region": "south_india_urban", "coverage_radius_km": 5},
        {"id": "TRY-02", "name": "Trichy South Hub",      "city": "trichy",     "lat": 10.7580, "lon": 78.7380, "capacity": "low",    "duct_coverage_pct": 0.25, "region": "south_india_urban", "coverage_radius_km": 4},
    ],
}

ALL_SUBSTATIONS = {sub["id"]: sub for subs in CITY_SUBSTATIONS.values() for sub in subs}


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Returns distance in meters between two lat/lon coordinates."""
    R = 6_371_000
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def find_nearest_substation(city: str, target_lat: float, target_lon: float):
    """Find the nearest substation to the target location within a city (or all cities)."""
    subs = CITY_SUBSTATIONS.get(city.lower(), [])
    if not subs:
        subs = [s for ss in CITY_SUBSTATIONS.values() for s in ss]

    best, best_dist = None, float("inf")
    for s in subs:
        d = haversine_m(s["lat"], s["lon"], target_lat, target_lon)
        if d < best_dist:
            best_dist = d
            best = s
    return best, best_dist


def generate_route_segments(straight_line_m: float, substation: dict) -> tuple:
    """
    Simulate route segments based on distance and duct infrastructure coverage.
    Returns (segments_dict, actual_route_m).
    """
    duct_cov = substation["duct_coverage_pct"]
    d = straight_line_m

    if d < 300:
        duct_pull_m = d * random.uniform(duct_cov * 0.7, duct_cov)
        remaining   = d - duct_pull_m
        road_m      = min(remaining * 0.15, random.uniform(10, 40))
        private_m   = remaining * 0.25
        footpath_m  = remaining - road_m - private_m
    elif d < 800:
        duct_pull_m = d * random.uniform(duct_cov * 0.5, duct_cov * 0.8)
        remaining   = d - duct_pull_m
        road_m      = min(remaining * 0.20, random.uniform(20, 70))
        private_m   = remaining * 0.30
        footpath_m  = remaining - road_m - private_m
    else:
        duct_pull_m = d * random.uniform(duct_cov * 0.3, duct_cov * 0.6)
        remaining   = d - duct_pull_m
        road_m      = min(remaining * 0.12, random.uniform(30, 100))
        private_m   = remaining * 0.40
        footpath_m  = remaining - road_m - private_m

    duct_pull_m = max(0, duct_pull_m)
    road_m      = max(0, road_m)
    private_m   = max(0, private_m)
    footpath_m  = max(0, footpath_m)

    route_factor   = random.uniform(1.10, 1.25)
    actual_route_m = straight_line_m * route_factor

    raw_total = duct_pull_m + road_m + private_m + footpath_m
    scale     = actual_route_m / raw_total if raw_total > 0 else 1.0

    segments = {
        "duct_pull_distance_m":     round(duct_pull_m * scale, 1),
        "footpath_distance_m":      round(footpath_m  * scale, 1),
        "road_crossing_distance_m": round(road_m      * scale, 1),
        "private_land_distance_m":  round(private_m   * scale, 1),
    }
    return segments, round(actual_route_m, 1)


def detect_utility_conflicts(route_m: float) -> list:
    conflicts = []
    expected  = max(0, int(route_m / 150) - 1)
    types     = ["gas_main", "water_main", "power_cable", "telecom_duct"]
    for _ in range(random.randint(0, expected)):
        conflicts.append({"type": random.choice(types), "additional_cost": 500, "additional_duration_days": 0.5})
    return conflicts


def calculate_distance(substation: dict, target_lat: float, target_lon: float, straight_line_m: float) -> dict:
    """Full distance breakdown used by cost agent."""
    segments, actual_route_m = generate_route_segments(straight_line_m, substation)
    conflicts = detect_utility_conflicts(actual_route_m)

    guardrail = {"valid": True}
    if actual_route_m > straight_line_m * 3:
        guardrail = {"valid": False, "error": "ROUTE_TOO_LONG", "require_manual_review": True}
    elif actual_route_m < 10:
        guardrail = {"valid": False, "error": "DISTANCE_TOO_SHORT"}
    elif actual_route_m > 2000:
        guardrail["warning"] = "LONG_DISTANCE"

    return {
        "straight_line_distance_m": round(straight_line_m, 1),
        "actual_route_distance_m":  actual_route_m,
        "route_efficiency":          round(straight_line_m / actual_route_m, 3),
        **segments,
        "conflicts":      conflicts,
        "guardrail":      guardrail,
        "substation_id":  substation["id"],
        "substation_name":substation["name"],
    }


ROAD_BEND_FACTOR = 1.35


def compute_all_routes(substation: dict, target_lat: float, target_lon: float, straight_line_m: float) -> list:
    """
    Return 3 named route options with synthetic waypoints following a road-like grid.
    Uses ROAD_BEND_FACTOR to calculate realistic distances.
    """
    hub_lat, hub_lon = substation["lat"], substation["lon"]
    
    # Simulate a "Manhattan" or "grid-based" road distance
    road_dist_m = straight_line_m * ROAD_BEND_FACTOR

    # Midpoints for 'L-shaped' or 'zigzag' paths
    mid_lat = (hub_lat + target_lat) / 2
    mid_lon = (hub_lon + target_lon) / 2
    
    duct_cov = substation["duct_coverage_pct"]

    # ── Route A: Optimal (Zigzag) ─────────────────────────────────────
    dist_a = road_dist_m * random.uniform(1.0, 1.05)
    cost_a = dist_a * (15 * duct_cov + 60 * (1 - duct_cov))
    # Route A path: hub -> (target_lat, hub_lon) -> target_lat, target_lon (L-shape)
    route_a = {
        "id": "route_a", "name": "Route A — Optimal (Duct Grid)", "color": "#3fb950",
        "description": f"{duct_cov*100:.0f}% existing duct, grid-optimized",
        "waypoints": [[hub_lat, hub_lon], [target_lat, hub_lon], [target_lat, target_lon]],
        "distance_m": round(dist_a, 1), "cost_per_m": round(15 * duct_cov + 60 * (1 - duct_cov), 2),
        "estimated_cost": round(cost_a, 2), "permit_required": False,
    }

    # ── Route B: Footpath (Alternative Grid) ──────────────────────────
    dist_b = road_dist_m * random.uniform(1.10, 1.20)
    cost_b = dist_b * 60
    # Route B path: hub -> (hub_lat, target_lon) -> target_lat, target_lon (other L-shape)
    route_b = {
        "id": "route_b", "name": "Route B — Footpath Alternate", "color": "#d29922",
        "description": "Standard footpath trenching, follows street grid",
        "waypoints": [[hub_lat, hub_lon], [hub_lat, target_lon], [target_lat, target_lon]],
        "distance_m": round(dist_b, 1), "cost_per_m": 60,
        "estimated_cost": round(cost_b, 2), "permit_required": True,
    }

    # ── Route C: Road Crossing (Zigzag Offset) ────────────────────────
    dist_c = road_dist_m * random.uniform(1.20, 1.35)
    road_m = min(50, dist_c * 0.15)
    cost_c = (dist_c - road_m) * 60 + road_m * 220 + 1300
    wp_c1 = [mid_lat, hub_lon]
    wp_c2 = [mid_lat, target_lon]
    route_c = {
        "id": "route_c", "name": "Route C — Complex Road Route", "color": "#f85149",
        "description": f"Includes road crossings and traffic management",
        "waypoints": [[hub_lat, hub_lon], wp_c1, wp_c2, [target_lat, target_lon]],
        "distance_m": round(dist_c, 1), "cost_per_m": round(cost_c / dist_c, 2),
        "estimated_cost": round(cost_c, 2), "permit_required": True,
    }

    routes = [route_a, route_b, route_c]
    best   = min(routes, key=lambda r: r["estimated_cost"] * 0.6 + r["distance_m"] * 0.4)
    for r in routes:
        r["is_optimal"] = (r["id"] == best["id"])
    return routes

