#!/usr/bin/env python3
"""
Stage 1: verify the ZP UniProt accessions named in the brief, enumerate N-X-S/T sequons
for human ZP1-4 (plus mouse and the fish filament-template subunits), and inventory every
PDB entry that maps to each accession.

Outputs
  params/uniprot_entries_verified.csv   one row per protein: accession, length, chain bounds
  params/sequons_human_zp.csv           one row per sequon, with region + occupancy evidence
  params/o_glycosites_zp.csv            UniProt-annotated O-glycosites
  params/zp_structure_inventory.csv     every PDB entry per accession
  results/uniprot_sequons.json          full machine-readable record

Usage:
    python scripts/verify_uniprot_sequons.py [--refresh]
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from zona_slex.fetch import (fetch_json, UNIPROT_ENTRY, RCSB_SEARCH, RCSB_ENTRY,  # noqa: E402
                             dig)
from zona_slex.sequons import annotate_sequons, o_glycosites  # noqa: E402

REPO = Path(__file__).resolve().parents[1]

# Accessions named in the brief are marked asserted=True so a wrong one is visible as such.
TARGETS = [
    # (accession, label, species, role, asserted_in_brief)
    ("P60852", "ZP1", "Homo sapiens", "human zona subunit (type II)", True),
    ("Q05996", "ZP2", "Homo sapiens", "human zona subunit (type II)", True),
    ("P21754", "ZP3", "Homo sapiens", "human zona subunit (type I)", False),
    ("Q12836", "ZP4", "Homo sapiens", "human zona subunit (type II)", False),
    # Mouse: Stage 2 validation-gate model
    ("Q62005", "ZP1", "Mus musculus", "mouse zona subunit (type II)", False),
    ("P20239", "ZP2", "Mus musculus", "mouse zona subunit (type II)", False),
    ("P10761", "ZP3", "Mus musculus", "mouse zona subunit (type I)", False),
    # Fish: the ONLY experimentally determined egg-coat filament (PDB 8BQU, crystal form II)
    ("Q91184", "ZP3/fZP3", "Oryzias latipes", "filament template subunit (type I)", False),
    ("P79817", "ChgH/fZP1", "Oryzias latipes", "filament template subunit (type II)", False),
    # Chicken ZPD: the only cryo-EM egg-coat filament (PDB 28YJ / EMD-56971).
    # Accession taken from the SIFTS mapping of PDB 28YJ entity 1, not from memory --
    # note the deposition describes that entity as "Uromodulin", which is misleading.
    ("A0A8V0ZX78", "ZPD", "Gallus gallus", "cryo-EM filament template (homopolymer)", False),
    # Uromodulin: ZP-module filament comparator
    ("P07911", "UMOD", "Homo sapiens", "ZP-module filament comparator", False),
]

RCSB_UNIPROT_ATTR = ("rcsb_polymer_entity_container_identifiers."
                     "reference_sequence_identifiers.database_accession")


def pdb_entries_for_uniprot(acc: str, refresh: bool) -> list[str]:
    q = {
        "query": {"type": "terminal", "service": "text",
                  "parameters": {"attribute": RCSB_UNIPROT_ATTR,
                                 "operator": "exact_match", "value": acc}},
        "return_type": "entry",
        "request_options": {"paginate": {"start": 0, "rows": 200},
                            "results_verbosity": "compact"},
    }
    d = fetch_json(RCSB_SEARCH, cache_key=f"rcsb_uniprot_{acc}", refresh=refresh, post=q)
    return sorted(d.get("result_set", [])) if d else []


def pdb_brief(pdb_id: str, refresh: bool) -> dict:
    d = fetch_json(RCSB_ENTRY.format(pdb_id=pdb_id), cache_key=f"rcsb_entry_{pdb_id}",
                   refresh=refresh)
    if not d:
        return {"pdb_id": pdb_id, "title": None}
    res = dig(d, "rcsb_entry_info", "resolution_combined")
    cits = d.get("citation", []) or []
    prim = next((c for c in cits if c.get("rcsb_is_primary") == "Y"), cits[0] if cits else {})
    return {
        "pdb_id": pdb_id,
        "title": dig(d, "struct", "title"),
        "method": "; ".join(m.get("method", "") for m in d.get("exptl", []) or []),
        "resolution_A": res[0] if isinstance(res, list) and res else None,
        "year": prim.get("year"),
        "first_author": (prim.get("rcsb_authors") or [None])[0],
        "doi": prim.get("pdbx_database_id_DOI"),
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--refresh", action="store_true")
    args = ap.parse_args()

    proteins, all_sequons, all_oglyc, inventory = [], [], [], []

    print("Verifying UniProt entries...\n")
    for acc, label, species, role, asserted in TARGETS:
        d = fetch_json(UNIPROT_ENTRY.format(acc=acc), cache_key=f"uniprot_{acc}",
                       refresh=args.refresh)
        if d is None:
            print(f"  {acc:8s} {label:9s} NOT FOUND")
            proteins.append({"accession": acc, "asserted_label": label, "exists": False,
                             "verdict": "NOT_FOUND", "asserted_in_brief": asserted})
            continue

        seq = dig(d, "sequence", "value", default="") or ""
        feats = d.get("features", []) or []
        genes = [dig(g, "geneName", "value") for g in d.get("genes", []) or []]
        rec_name = dig(d, "proteinDescription", "recommendedName", "fullName", "value")
        org = dig(d, "organism", "scientificName")
        uid = d.get("uniProtkbId")

        chain = next((f for f in feats if f.get("type") == "Chain"), None)
        signal = next((f for f in feats if f.get("type") == "Signal"), None)
        propep = next((f for f in feats if f.get("type") == "Propeptide"), None)
        tm = next((f for f in feats if f.get("type") == "Transmembrane"), None)

        def bounds(f):
            if not f:
                return (None, None)
            loc = f.get("location", {})
            return ((loc.get("start") or {}).get("value"), (loc.get("end") or {}).get("value"))

        ch_s, ch_e = bounds(chain)
        sg_s, sg_e = bounds(signal)
        pp_s, pp_e = bounds(propep)
        tm_s, tm_e = bounds(tm)

        sequons = annotate_sequons(seq, feats)
        ogl = o_glycosites(feats)

        name_ok = any(label.split("/")[0].upper() == (g or "").upper() for g in genes) or \
            label.split("/")[0].upper() in (uid or "").upper()
        species_ok = (org == species)
        verdict = "CONFIRMED" if (name_ok and species_ok) else "EXISTS_CHECK_IDENTITY"

        mature = [s for s in sequons if not s.removed_before_secretion]
        occupied = [s for s in mature if s.annotated_glycosylated]
        occ_high = [s for s in occupied if s.evidence_tier == "high"]

        proteins.append({
            "accession": acc, "uniprot_id": uid, "asserted_label": label,
            "genes": genes, "recommended_name": rec_name, "organism": org,
            "role": role, "asserted_in_brief": asserted, "exists": True,
            "verdict": verdict, "length": len(seq),
            "signal_start": sg_s, "signal_end": sg_e,
            "chain_start": ch_s, "chain_end": ch_e,
            "propeptide_start": pp_s, "propeptide_end": pp_e,
            "transmembrane_start": tm_s, "transmembrane_end": tm_e,
            "n_sequons_total": len(sequons),
            "n_sequons_mature": len(mature),
            "n_sequons_annotated_occupied": len(occupied),
            "n_sequons_occupied_high_evidence": len(occ_high),
            "n_o_glycosites_annotated": len(ogl),
            "sequence_sha": __import__("hashlib").sha256(seq.encode()).hexdigest()[:16],
        })

        print(f"  {acc:8s} {uid or '':12s} {str(org):18s} len={len(seq):4d}  "
              f"sequons: {len(sequons):2d} total / {len(mature):2d} mature / "
              f"{len(occupied):2d} annotated-occupied ({len(occ_high)} experimental)  [{verdict}]")

        for s in sequons:
            all_sequons.append({
                "accession": acc, "protein": label, "organism": org,
                "asn_position": s.position, "motif": s.motif, "context": s.context,
                "x_residue": s.x_residue, "hydroxy_residue": s.hydroxy_residue,
                "domain": s.domain, "regions": "; ".join(s.regions),
                "in_mature_chain": s.in_mature_chain,
                "removed_before_secretion": s.removed_before_secretion,
                "annotated_glycosylated": s.annotated_glycosylated,
                "annotation_description": s.annotation_description,
                "evidence_tier": s.evidence_tier, "evidence_label": s.evidence_label,
                "evidence_codes": "; ".join(s.evidence_codes),
                "evidence_sources": "; ".join(s.evidence_sources),
                "confidence": s.confidence,
            })
        for o in ogl:
            all_oglyc.append({"accession": acc, "protein": label, "organism": org, **o,
                              "evidence_codes": "; ".join(o["evidence_codes"]),
                              "evidence_sources": "; ".join(o["evidence_sources"]),
                              "can_carry_terminal_slex": "UNKNOWN_core_type_not_in_uniprot"})

        for pid in pdb_entries_for_uniprot(acc, args.refresh):
            inventory.append({"accession": acc, "protein": label, "organism": org,
                              **pdb_brief(pid, args.refresh)})

    # ---- write outputs ----
    def write_csv(path: Path, rows: list[dict]) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        if not rows:
            path.write_text("")
            return
        cols: list[str] = []
        for r in rows:
            for k in r:
                if k not in cols:
                    cols.append(k)
        with path.open("w", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=cols)
            w.writeheader()
            for r in rows:
                w.writerow({k: ("; ".join(v) if isinstance(v, list) else v)
                            for k, v in r.items()})

    write_csv(REPO / "params" / "uniprot_entries_verified.csv", proteins)
    write_csv(REPO / "params" / "sequons_zp.csv", all_sequons)
    write_csv(REPO / "params" / "o_glycosites_zp.csv", all_oglyc)
    write_csv(REPO / "params" / "zp_structure_inventory.csv", inventory)
    (REPO / "results").mkdir(parents=True, exist_ok=True)
    (REPO / "results" / "uniprot_sequons.json").write_text(json.dumps({
        "generated_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "proteins": proteins, "sequons": all_sequons,
        "o_glycosites": all_oglyc, "structure_inventory": inventory}, indent=2))

    # ---- human summary ----
    print("\n" + "=" * 94)
    print("HUMAN ZP1-4: SEQUON CAPACITY vs ANNOTATED OCCUPANCY")
    print("=" * 94)
    print(f"{'protein':9s} {'acc':9s} {'len':>4s} {'sequons':>8s} {'mature':>7s} "
          f"{'occupied':>9s} {'experimental':>13s}  {'O-sites':>8s}")
    tot = {"s": 0, "m": 0, "o": 0, "h": 0}
    for p in proteins:
        if p.get("organism") != "Homo sapiens" or p.get("asserted_label") == "UMOD":
            continue
        print(f"{p['asserted_label']:9s} {p['accession']:9s} {p['length']:4d} "
              f"{p['n_sequons_total']:8d} {p['n_sequons_mature']:7d} "
              f"{p['n_sequons_annotated_occupied']:9d} "
              f"{p['n_sequons_occupied_high_evidence']:13d}  "
              f"{p['n_o_glycosites_annotated']:8d}")
        tot["s"] += p["n_sequons_total"]; tot["m"] += p["n_sequons_mature"]
        tot["o"] += p["n_sequons_annotated_occupied"]
        tot["h"] += p["n_sequons_occupied_high_evidence"]
    print("-" * 94)
    print(f"{'TOTAL':9s} {'':9s} {'':4s} {tot['s']:8d} {tot['m']:7d} {tot['o']:9d} "
          f"{tot['h']:13d}")
    print("\nNOTE: 'sequons' is glycan CAPACITY, not occupancy. Only the occupied, "
          "mature-chain,\n      accessible-layer subset may enter a ligand-density "
          "calculation.")
    print(f"\nWrote params/*.csv and results/uniprot_sequons.json")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
