#!/usr/bin/env python3
"""Emit the Pang 2011 ZP glycan extraction as a provenance-tracked CSV."""
import csv, json, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from zona_slex import pang2011 as P

REPO = Path(__file__).resolve().parents[1]
rows = P.species_table()
out = REPO / "params" / "pang2011_zp_n_glycans.csv"
with out.open("w", newline="") as fh:
    w = csv.DictWriter(fh, fieldnames=list(rows[0].keys())); w.writeheader(); w.writerows(rows)

(REPO / "results" / "pang2011_extraction.json").write_text(json.dumps({
    "generated_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    "citation": P.CITATION, "doi": P.DOI, "pmid": P.PMID,
    "n_glycan_species": rows,
    "extended_antenna_iupac": P.EXTENDED_ANTENNA_IUPAC,
    "extended_antenna_adds_epitope": P.EXTENDED_ANTENNA_ADDS_EPITOPE,
    "statements": P.STATEMENTS, "inhibition": P.INHIBITION,
    "slex_per_glycan_bounds": P.slex_per_glycan_bounds(),
    "unweighted_mean_slex_per_glycan": P.unweighted_mean_slex_per_glycan(),
}, indent=2))

b = P.slex_per_glycan_bounds()
print(f"Wrote {out.relative_to(REPO)}  ({len(rows)} assigned N-glycan species)\n")
print("SLeX epitopes per ZP N-glycan (verbatim from p.1762 col.1):")
print(f"  overall support      : {b['min']} - {b['max']}")
print(f"  biantennary   max    : {b['max_biantennary']}")
print(f"  triantennary  max    : {b['max_triantennary']}")
print(f"  tetraantennary max   : {b['max_tetraantennary']}")
print(f"  unweighted mean      : {P.unweighted_mean_slex_per_glycan():.2f}  "
      "<- NOT the true mean; molar abundances are not published")
print(f"\nSpecies carrying the extended SLeX-Lewis-x antenna: "
      f"{sum(1 for r in rows if r['carries_extended_slex_lex_antenna'])}/{len(rows)}")
print(f"  extended antenna adds an epitope? {P.EXTENDED_ANTENNA_ADDS_EPITOPE} "
      "(lengthens tether only)")
