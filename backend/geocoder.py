"""
Geocoding helper using Nominatim (OpenStreetMap) — no API key required.
Resolves location strings like "OMR Sathyabama" or "Velachery Chennai"
to (lat, lon, display_name) with Tamil Nadu/India bias.
"""
import requests
import time

NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
HEADERS       = {"User-Agent": "FTTP-Orchestrator/2.4.1 (telnet@fttp.local)"}

# Bias search to Tamil Nadu bounding box
TN_VIEWBOX = "76.0,8.0,80.5,13.5"

# Cache to avoid hammering the API (simple in-memory)
_cache: dict = {}


def geocode(query: str) -> dict | None:
    """
    Geocode a free-text location query.
    Returns {"lat": float, "lon": float, "display_name": str} or None.
    """
    key = query.strip().lower()
    if key in _cache:
        return _cache[key]

    try:
        # Try with Tamil Nadu viewbox first
        params = {
            "q":              query + ", Tamil Nadu, India",
            "format":         "json",
            "limit":          1,
            "viewbox":        TN_VIEWBOX,
            "bounded":        0,   # allow fall-through if not in box
            "addressdetails": 1,
        }
        r = requests.get(NOMINATIM_URL, params=params, headers=HEADERS, timeout=8)
        results = r.json()

        if not results:
            # Fallback: drop the region hint
            params["q"] = query
            r = requests.get(NOMINATIM_URL, params=params, headers=HEADERS, timeout=8)
            results = r.json()

        if results:
            best = results[0]
            result = {
                "lat":          float(best["lat"]),
                "lon":          float(best["lon"]),
                "display_name": best.get("display_name", query),
            }
            _cache[key] = result
            return result

    except Exception as e:
        print(f"[geocoder] Error: {e}")

    return None
