#!/usr/bin/env python3
from __future__ import annotations
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = json.loads((ROOT / "web" / "data" / "study.json").read_text(encoding="utf-8"))
assert len(DATA["communities"]) == 16
assert DATA["drivebc_snapshot"]["total_records_parsed"] > 500
for c in DATA["communities"]:
    assert c["primary_km"] > 20 and c["pop_2021"] > 200
    assert c["paved_exits"] >= 1
print("OK: 16 BC communities, OSRM routes & DriveBC archive verified")
