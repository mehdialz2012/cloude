#!/usr/bin/env python3
"""Emit the provenance-tracked parameter table and report what is still blocking."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from zona_slex.parameters import ALL_PARAMS, to_csv, blocking, summary

REPO = Path(__file__).resolve().parents[1]
out = to_csv(REPO / "params" / "parameters.csv")
print(f"Wrote {out.relative_to(REPO)}  ({len(ALL_PARAMS)} parameters)\n")
print("Confidence distribution:")
for k, v in sorted(summary().items(), key=lambda kv: -kv[1]):
    print(f"  {k:18s} {v:3d}")
blk = blocking()
print(f"\n{len(blk)} parameter(s) BLOCK a headline number:\n")
for p in blk:
    rng = ""
    if p.value_low is not None:
        rng = f" (brief range {p.value_low}-{p.value_high} {p.unit})"
    print(f"  [{p.confidence}] {p.param_id}")
    print(f"      {p.name}{rng}")
    print(f"      blocks: {p.blocks or '-'}")
