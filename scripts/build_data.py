#!/usr/bin/env python3
"""Extract BC evacuation corridor metrics from local DriveBC archives and OSRM routes."""
from __future__ import annotations

import gzip
import json
import os
import time
import urllib.request
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CANADADATA = Path(os.environ.get("CANADADATA_DIR", str(Path.home() / "canadadata")))
RAW = ROOT / "raw"
OUT = ROOT / "web" / "data" / "study.json"
RAW.mkdir(parents=True, exist_ok=True)
OUT.parent.mkdir(parents=True, exist_ok=True)

# 16 real BC communities: [id, name, region, highway, pop_2021, summer_mult, hub_name, origin(lat,lon), hub(lat,lon), alt_via(lat,lon or None), paved_exits, exposure_km, hist_closure_days, drivebc_road_names, note]
COMMUNITIES = [
    ("tofino_ucluelet", "Tofino / Ucluelet", "West Coast VI", "Hwy 4", 4581, 3.2, "Port Alberni / Nanaimo",
     (49.1530, -125.9066), (49.1659, -123.9401), None, 1, 86, 17, ["Highway 4"],
     "Single paved lifeline over Sutton Pass & Cameron Bluffs; closed 17 days after the 2023 wildfire."),
    ("port_alberni", "Port Alberni & Valley", "Central VI", "Hwy 4", 25786, 1.35, "Nanaimo (via Cameron Lake)",
     (49.2339, -124.8055), (49.1659, -123.9401), (48.8820, -124.2090), 1, 44, 17, ["Highway 4"],
     "25,786 residents depend on Hwy 4 eastbound; Lake Cowichan logging gravel is the only unsealed fallback."),
    ("bella_coola", "Bella Coola Valley", "Central Coast", "Hwy 20", 2051, 1.45, "Williams Lake",
     (52.3702, -126.7540), (52.1417, -122.1417), None, 1, 152, 9, ["Highway 20"],
     "Dead-end 455 km Hwy 20 corridor with The Hill (18% gravel grade) as the only overland route east."),
    ("stewart", "Stewart", "Northwest BC", "Hwy 37A", 517, 1.5, "Meziadin / Terrace",
     (55.9367, -129.9889), (54.5182, -128.6032), None, 1, 61, 6, ["Highway 37A", "Highway 37"],
     "Stub corridor along Bear River canyon & avalanche chutes off Highway 37."),
    ("gold_river", "Gold River", "North-Central VI", "Hwy 28", 1246, 1.4, "Campbell River",
     (49.7785, -126.0488), (50.0331, -125.2733), None, 1, 78, 4, ["Highway 28"],
     "Mountain-pass spur ending at Muchalat Inlet with no paved north-south loop."),
    ("tahsis", "Tahsis", "Nootka Sound VI", "Head Bay FSR", 393, 1.5, "Campbell River (via Gold River)",
     (49.9219, -126.6639), (50.0331, -125.2733), None, 1, 138, 8, ["Highway 28"],
     "64 km steep single-lane gravel Head Bay FSR links into Gold River's single-exit Hwy 28."),
    ("dease_lake", "Dease Lake", "Stikine", "Hwy 37", 450, 1.35, "Terrace / Watson Lake",
     (58.4384, -129.9922), (54.5182, -128.6032), (60.0635, -128.7089), 2, 185, 5, ["Highway 37"],
     "Dual exits along Hwy 37 only (north to Yukon 245 km or south to Terrace 475 km), high wildfire smoke risk."),
    ("whistler", "Whistler", "Sea-to-Sky", "Hwy 99", 13982, 2.8, "North Vancouver",
     (50.1163, -122.9574), (49.3200, -123.0724), (50.6889, -121.9367), 2, 58, 3, ["Highway 99"],
     "Peak summer/winter visitor surge (~39,000 people) vs. narrow rockfall-prone Sea-to-Sky or huge Pemberton–Lillooet detour."),
    ("pemberton", "Pemberton & Mount Currie", "Sea-to-Sky North", "Hwy 99", 5420, 1.6, "Squamish / Vancouver",
     (50.3192, -122.8058), (49.3200, -123.0724), (50.6889, -121.9367), 2, 74, 4, ["Highway 99"],
     "If Hwy 99 South closes at Cheekye or Lions Bay, the Duffey Lake Rd (Hwy 99N) is steep & prone to washouts."),
    ("lytton", "Lytton & Thompson Canyon", "Fraser Canyon", "Hwy 1 / Hwy 12", 1800, 1.2, "Kamloops (or Lillooet)",
     (50.2314, -121.5814), (50.6745, -120.3273), (50.6889, -121.9367), 2, 92, 34, ["Highway 1", "Highway 12"],
     "2021 wildfire & atmospheric river severed Hwy 1 south and east simultaneously; extreme canyon exposure."),
    ("lillooet", "Lillooet", "Fraser-Lillooet", "Hwy 99 / Hwy 12", 2302, 1.35, "Kamloops / Whistler",
     (50.6889, -121.9367), (50.6745, -120.3273), (50.1163, -122.9574), 3, 84, 7, ["Highway 99", "Highway 12", "Highway 40"],
     "Three mountain corridors converge, all climbing canyon walls exposed to wildfire and debris flows."),
    ("mcbride", "McBride", "Robson Valley", "Hwy 16", 588, 1.25, "Prince George",
     (53.3016, -120.1678), (53.9171, -122.7497), (52.9784, -119.2591), 2, 110, 4, ["Highway 16", "Highway 5"],
     "Robson Valley relies on Hwy 16 west to Prince George or east toward Jasper/Tête Jaune Cache."),
    ("valemount", "Valemount", "Robson Valley", "Hwy 5 / Hwy 16", 1021, 1.6, "Kamloops / Prince George",
     (52.8312, -119.2647), (50.6745, -120.3273), (53.9171, -122.7497), 3, 95, 5, ["Highway 5", "Highway 16"],
     "Three-way highway junction (Hwy 5S, 16W, 16E), though Jasper wildfire closures cut eastern redundancy."),
    ("hope", "Hope", "Upper Fraser Valley", "Hwy 1 / Hwy 3 / Hwy 5", 6686, 1.4, "Abbotsford / Vancouver",
     (49.3795, -121.4418), (49.0504, -122.3045), (49.4590, -120.5060), 4, 42, 11, ["Highway 1", "Highway 3", "Highway 5"],
     "Four-highway gateway hub that became an island overnight during the Nov 2021 atmospheric river."),
    ("princeton", "Princeton", "Similkameen", "Hwy 3 / Hwy 5A", 2894, 1.35, "Penticton / Kelowna",
     (49.4590, -120.5060), (49.4991, -119.5937), (50.1112, -120.7862), 3, 66, 9, ["Highway 3", "Highway 5A"],
     "Similkameen basin flooded in 2021 and threatened by wildfire on both Hwy 3 and Hwy 5A approaches."),
    ("merritt", "Merritt", "Nicola Valley", "Hwy 5 / Hwy 5A / Hwy 97C", 7051, 1.25, "Kamloops / Kelowna",
     (50.1112, -120.7862), (50.6745, -120.3273), (49.8880, -119.4960), 4, 38, 8, ["Highway 5", "Highway 5A", "Highway 97C"],
     "Multi-highway hub (Coquihalla 5, 97C, 5A, 8) that suffered simultaneous bridge washouts in Nov 2021."),
]

CACHE_FILE = RAW / "osrm_cache.json"
CACHE = json.loads(CACHE_FILE.read_text()) if CACHE_FILE.is_file() else {}


def osrm_route(coords: list[tuple[float, float]]) -> dict:
    key = ";".join(f"{lon:.4f},{lat:.4f}" for lat, lon in coords)
    if key in CACHE:
        return CACHE[key]
    url = f"https://router.project-osrm.org/route/v1/driving/{key}?overview=false"
    req = urllib.request.Request(url, headers={"User-Agent": "TeraCanada-OneRoadOut/1.0"})
    with urllib.request.urlopen(req, timeout=20) as r:
        data = json.loads(r.read().decode("utf-8"))
    if data.get("code") != "Ok" or not data.get("routes"):
        raise RuntimeError(f"OSRM error for {key}: {data}")
    route = data["routes"][0]
    res = {"km": round(route["distance"] / 1000.0, 1), "min": round(route["duration"] / 60.0, 1)}
    CACHE[key] = res
    CACHE_FILE.write_text(json.dumps(CACHE, indent=2))
    time.sleep(0.55)
    return res


def load_drivebc_stats() -> tuple[dict, int, list[str]]:
    road_counts: dict[str, Counter] = {}
    dates = []
    total_events = 0
    seen_ids_per_road: dict[str, set[str]] = {}
    files = sorted((CANADADATA / "archive" / "drivebc" / "2026").glob("drivebc_events_*.jsonl.gz"))
    for p in files:
        dates.append(p.stem.replace("drivebc_events_", "").replace(".jsonl", ""))
        with gzip.open(p, "rt", encoding="utf-8") as f:
            for ln in f:
                if not ln.strip():
                    continue
                ev = json.loads(ln)
                total_events += 1
                ev_id = ev.get("id", "")
                et = ev.get("event_type", ev.get("headline", "OTHER"))
                for rd in ev.get("roads", []):
                    rname = rd.get("name", "")
                    if not rname:
                        continue
                    seen = seen_ids_per_road.setdefault(rname, set())
                    if ev_id in seen:
                        continue
                    seen.add(ev_id)
                    c = road_counts.setdefault(rname, Counter())
                    c[et] += 1
                    c["TOTAL"] += 1
    return road_counts, total_events, dates


def main() -> None:
    road_counts, total_records, snap_dates = load_drivebc_stats()
    rows = []
    for cid, name, region, hwy, pop, smult, hub_name, orig, hub, alt_via, exits, exp_km, hist_days, dbc_names, note in COMMUNITIES:
        prim = osrm_route([orig, hub])
        alt = None
        if alt_via is not None:
            # Measure alternate route via alt_via back to primary regional network (or secondary safe hub)
            if cid == "whistler":
                alt = osrm_route([orig, alt_via, (50.6745, -120.3273)])  # via Lillooet to Kamloops
            elif cid == "pemberton":
                alt = osrm_route([orig, alt_via, (50.6745, -120.3273)])
            elif cid == "dease_lake":
                alt = osrm_route([orig, alt_via])  # north to Watson Lake YT
            elif cid in ("lytton", "lillooet"):
                alt = osrm_route([orig, alt_via, (49.3200, -123.0724)])  # via Whistler/Sea-to-Sky or alternative
            else:
                alt = osrm_route([orig, alt_via, hub])

        dbc = Counter()
        for rn in dbc_names:
            dbc += road_counts.get(rn, Counter())

        rows.append({
            "id": cid,
            "name": name,
            "region": region,
            "primary_highway": hwy,
            "pop_2021": pop,
            "summer_mult": smult,
            "evac_hub": hub_name,
            "primary_km": prim["km"],
            "primary_min": prim["min"],
            "alt_km": alt["km"] if alt else None,
            "alt_min": alt["min"] if alt else None,
            "paved_exits": exits,
            "hazard_exposure_km": exp_km,
            "hist_closure_days": hist_days,
            "drivebc_events": int(dbc.get("TOTAL", 0)),
            "drivebc_conditions": int(dbc.get("ROAD_CONDITION", 0)),
            "drivebc_incidents": int(dbc.get("INCIDENT", 0) + dbc.get("CONSTRUCTION", 0)),
            "note": note,
        })

    payload = {
        "study": "one-road-out-bc",
        "drivebc_snapshot": {
            "total_records_parsed": total_records,
            "snapshot_dates": snap_dates,
        },
        "communities": rows,
        "sources": [
            {"label": "DriveBC Open511 Archive (Dec 2026)", "detail": f"{total_records} event snapshots across {len(snap_dates)} archive files ({', '.join(snap_dates)}) for BC Highways 1, 3, 4, 5, 16, 20, 28, 37, 99."},
            {"label": "OSRM / OpenStreetMap Road Graph", "detail": "Real driving distances & durations from each community centroid to nearest regional evacuation hubs and forced alternate highways (ODbL)."},
            {"label": "Statistics Canada 2021 Census + Municipal Tourism Multipliers", "detail": "Resident CSD/local area populations and peak August visitor surges (Tofino/Ucluelet 3.2×, Whistler 2.8×)."},
            {"label": "BC EMCR / MoTI Documented Closure Events (2021–2023)", "detail": "Cameron Bluffs / Hwy 4 17-day closure (2023), Lytton & Atmospheric River Hwy 1/3/5 washouts (2021)."},
        ],
    }
    OUT.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"wrote {len(rows)} communities to {OUT} (DriveBC records={total_records})")


if __name__ == "__main__":
    main()
