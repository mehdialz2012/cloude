#!/usr/bin/env python3
"""
Stage 1 supplement: sweep EMDB for EVERY egg-coat / ZP-module filament reconstruction.

The brief named four PDB entries and two EMDB maps as "egg-coat filament structures".
Verification showed none of them is a helical filament reconstruction. This script finds
what filament structures actually exist, because Stage 2 ("propagate by helical symmetry,
do NOT free-fold") cannot start without a real filament template and its helical parameters.

Searches EMDB full-text for egg-coat / ZP vocabulary across species, then reports the
aggregation state and applied symmetry (including helical rise and twist) of every hit.

Usage:
    python scripts/sweep_filament_structures.py [--refresh]
"""
from __future__ import annotations

import argparse
import csv
import json
import time
from pathlib import Path

import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from zona_slex.fetch import fetch_json, EMDB_ENTRY, EMDB_SEARCH, dig  # noqa: E402

REPO = Path(__file__).resolve().parents[1]
OUT_CSV = REPO / "params" / "filament_structures_sweep.csv"
OUT_JSON = REPO / "results" / "filament_sweep.json"

# Vocabulary sweep. Egg-coat filament literature spans several naming conventions
# (zona pellucida in mammals, vitelline envelope in amphibians, chorion in fish,
# perivitelline membrane in birds) plus the ZP-module paralogues.
QUERIES = [
    'title:"egg coat"',
    'title:"egg coat filament"',
    'title:"zona pellucida"',
    'title:"vitelline envelope"',
    'title:"chorion"',
    'title:"ZPD"',
    'title:"ZP3"',
    'title:"ZP2"',
    'title:"ZP1"',
    'title:"ZP4"',
    'title:"ZPB"',
    'title:"ZPC"',
    'title:"ZPAX"',
    'title:"VERL"',
    'title:"uromodulin"',
    'title:"Tamm-Horsfall"',
    'title:"glycoprotein 2"',
    'title:"ZP module"',
    'title:"ZP-N"',
    'title:"ZP-C"',
    'author:"Jovine L"',
    'author:"Nishio S"',
    'author:"Stsiapanava A"',
]


def summarise(emdb_id: str, refresh: bool) -> dict | None:
    d = fetch_json(EMDB_ENTRY.format(emdb_id=emdb_id), cache_key=f"emdb_entry_{emdb_id}",
                   refresh=refresh)
    if not d:
        return None

    sd_list = dig(d, "structure_determination_list", "structure_determination", default=[]) or []
    sd = sd_list[0] if sd_list else {}
    ip_list = sd.get("image_processing", []) or []
    ip = ip_list[0] if ip_list else {}
    fr = ip.get("final_reconstruction", {}) or {}
    sym = fr.get("applied_symmetry", {}) or {}
    hp = sym.get("helical_parameters") or {}

    res = dig(fr, "resolution", "valueOf_")
    try:
        res = float(res) if res is not None else None
    except (TypeError, ValueError):
        res = None

    def _f(x):
        try:
            return float(x) if x is not None else None
        except (TypeError, ValueError):
            return None

    # organisms: supramolecule_list.supramolecule may be a dict or a list
    organisms: list[str] = []
    sup = dig(d, "sample", "supramolecule_list", "supramolecule", default=[]) or []
    if isinstance(sup, dict):
        sup = [sup]
    for sc in sup:
        if not isinstance(sc, dict):
            continue
        ns = sc.get("natural_source")
        if isinstance(ns, dict):
            ns = [ns]
        for n in ns or []:
            if not isinstance(n, dict):
                continue
            org = n.get("organism")
            nm = org.get("valueOf_") if isinstance(org, dict) else org
            if nm and nm not in organisms:
                organisms.append(nm)

    pc = dig(d, "crossreferences", "citation_list", "primary_citation", "citation_type",
             default={}) or {}
    t = pc.get("title")
    ctitle = t.get("valueOf_") if isinstance(t, dict) else t
    ja = pc.get("journal_abbreviation")
    journal = ja.get("valueOf_") if isinstance(ja, dict) else (ja or pc.get("journal"))
    doi = pubmed = None
    for ref in pc.get("external_references", []) or []:
        ty = (ref.get("type_") or "").upper()
        v = ref.get("valueOf_")
        if ty == "DOI" and v:
            doi = v.replace("doi:", "")
        elif ty == "PUBMED" and v:
            pubmed = v
    authors = [a.get("valueOf_") for a in (pc.get("author") or []) if isinstance(a, dict)]

    pdbs = []
    for ref in dig(d, "crossreferences", "pdb_list", "pdb_reference", default=[]) or []:
        if isinstance(ref, dict) and ref.get("pdb_id"):
            pdbs.append(ref["pdb_id"].upper())

    return {
        "emdb_id": emdb_id,
        "title": dig(d, "admin", "title"),
        "sample": dig(d, "sample", "name", "valueOf_"),
        "organisms": organisms,
        "aggregation_state": sd.get("aggregation_state"),
        "resolution_A": res,
        "point_group": sym.get("point_group"),
        "has_helical_params": bool(hp),
        "helical_rise_A": _f(dig(hp, "delta_z", "valueOf_")),
        "helical_twist_deg": _f(dig(hp, "delta_phi", "valueOf_")),
        "helical_axial_symmetry": hp.get("axial_symmetry"),
        "fitted_pdb": pdbs,
        "citation_title": ctitle,
        "citation_journal": journal,
        "citation_year": pc.get("year"),
        "citation_doi": doi,
        "citation_pubmed": pubmed,
        "first_author": authors[0] if authors else None,
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--refresh", action="store_true")
    args = ap.parse_args()

    found: dict[str, list[str]] = {}
    print("Sweeping EMDB...\n")
    for q in QUERIES:
        import urllib.parse
        d = fetch_json(EMDB_SEARCH.format(query=urllib.parse.quote(q, safe=":")),
                       cache_key=f"emdb_search_{q}", refresh=args.refresh)
        ids = []
        if isinstance(d, list):
            ids = [e.get("emdb_id") for e in d if isinstance(e, dict) and e.get("emdb_id")]
        print(f"  {q:34s} -> {len(ids)} hit(s)")
        for i in ids:
            found.setdefault(i, []).append(q)

    print(f"\n{len(found)} unique EMDB entries. Fetching metadata...\n")
    rows = []
    for eid in sorted(found):
        s = summarise(eid, args.refresh)
        if s:
            s["matched_queries"] = "; ".join(found[eid])
            rows.append(s)

    # Rank: real filaments first, then by whether helical symmetry was applied
    rows.sort(key=lambda r: (r["aggregation_state"] != "filament",
                             not r["has_helical_params"],
                             r["resolution_A"] or 99))

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(
        {"generated_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "entries": rows},
        indent=2))

    cols = ["emdb_id", "title", "sample", "organisms", "aggregation_state", "resolution_A",
            "point_group", "has_helical_params", "helical_rise_A", "helical_twist_deg",
            "helical_axial_symmetry", "fitted_pdb", "citation_title", "citation_journal",
            "citation_year", "citation_doi", "citation_pubmed", "first_author",
            "matched_queries"]
    OUT_CSV.parent.mkdir(parents=True, exist_ok=True)
    with OUT_CSV.open("w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(cols)
        for r in rows:
            w.writerow(["; ".join(r[c]) if isinstance(r[c], list) else r[c] for c in cols])

    print("=" * 100)
    print("FILAMENT-STATE ENTRIES (candidate Stage-2 templates)")
    print("=" * 100)
    for r in rows:
        if r["aggregation_state"] != "filament":
            continue
        hel = (f"rise={r['helical_rise_A']} A twist={r['helical_twist_deg']} deg "
               f"axial={r['helical_axial_symmetry']}") if r["has_helical_params"] \
            else "NO helical params deposited"
        print(f"\n{r['emdb_id']:12s} {r['resolution_A']} A  pg={r['point_group']}")
        print(f"  {(r['title'] or '')[:94]}")
        print(f"  organism: {', '.join(r['organisms']) or '?'}  | fitted PDB: "
              f"{', '.join(r['fitted_pdb']) or 'none'}")
        print(f"  {hel}")
        print(f"  cite: {r['first_author']} {r['citation_year']} {r['citation_journal']} "
              f"doi={r['citation_doi']}")

    print("\n" + "=" * 100)
    print("NON-FILAMENT ENTRIES (not usable as filament templates)")
    print("=" * 100)
    for r in rows:
        if r["aggregation_state"] == "filament":
            continue
        print(f"  {r['emdb_id']:12s} {str(r['aggregation_state']):14s} pg={str(r['point_group']):6s} "
              f"{(r['title'] or '')[:62]}")

    print(f"\nWrote {OUT_CSV.relative_to(REPO)} and {OUT_JSON.relative_to(REPO)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
