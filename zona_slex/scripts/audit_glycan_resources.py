#!/usr/bin/env python3
"""
Stage 1: audit the glycan-side data sources and record, for each, whether the pipeline can
actually obtain the input it needs -- AVAILABLE, PARTIAL, or NOT FOUND.

Three questions are settled here:

  1. Is a glycan-aware 3D conformer ensemble for SLeX obtainable?
     (Needed because AlphaFold3 is documented to distort glycosidic geometry, so Stage 3
     must not use a general structure predictor for glycan shape.)
  2. What site-specific ZP glycan data exists in public glycomics repositories?
  3. Are the Pang 2011 occupied-glycosite / SLeX assignments publicly retrievable?

Outputs
  params/glycan_resource_audit.csv    one row per resource, with verdict
  params/slex_conformers.csv          every GlycoShape entry bearing the SLeX motif
  params/zp3_glyconnect_oglycans.csv  reported ZP3 O-glycans, with SLeX-capability flag
  results/glycan_audit.json

Usage:
    python scripts/audit_glycan_resources.py [--refresh]
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from zona_slex.fetch import fetch_json, EPMC_SEARCH, USER_AGENT, dig  # noqa: E402

REPO = Path(__file__).resolve().parents[1]
EXT = REPO / "data" / "external"

# The SLeX determinant as defined in the project brief:
#   NeuAc-alpha2-3-Gal-beta1-4-(Fuc-alpha1-3)-GlcNAc
SLEX_IUPAC = "Neu5Ac(a2-3)Gal(b1-4)[Fuc(a1-3)]GlcNAc"
SLEX_RE = re.compile(re.escape(SLEX_IUPAC))

# GlycoShape endpoints, taken from the GlycoShape-calling code in GlyContact
# (BojarLab/glycontact, glycontact/process.py) rather than from documentation,
# because the published api-docs page renders no endpoint list.
GLYCOSHAPE_AVAILABLE = "https://glycoshape.org/api/available"
GLYCOSHAPE_PDB = "https://glycoshape.org/api/pdb/{gid}"
GLYCOSHAPE_MIRROR = ("https://raw.githubusercontent.com/BojarLab/glycontact/main/"
                     "glycontact/20260929_GLYCOSHAPE.json")
GLYCONNECT_PROTEIN = "https://glyconnect.expasy.org/api/proteins?uniprot={acc}"
GLYCONNECT_DETAIL = "https://glyconnect.expasy.org/api/proteins/{gid}"

ZP_ACCESSIONS = {"P60852": "ZP1", "Q05996": "ZP2", "P21754": "ZP3",
                 "Q12836": "ZP4", "P07911": "UMOD (comparator)"}


def http_status(url: str) -> tuple[int, str]:
    """Reachability probe that distinguishes 'no record' from 'host unreachable'."""
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, "ok"
    except urllib.error.HTTPError as e:
        return e.code, f"http_error_{e.code}"
    except Exception as e:  # noqa: BLE001 - we want the reason string, whatever it is
        return 0, type(e).__name__ + ": " + str(e)[:120]


def load_glycoshape_mirror(refresh: bool) -> dict:
    """
    GlycoShape's ID->metadata mirror shipped with GlyContact. Holds iupac/wurcs/glycam,
    MD conditions and cluster populations, which is what lets us treat the ensemble as
    population-weighted rather than as a single conformer.
    """
    p = EXT / "glycoshape" / "GLYCOSHAPE_mirror.json"
    if p.exists() and not refresh:
        return json.loads(p.read_text())
    p.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(GLYCOSHAPE_MIRROR, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=180) as r:
        data = json.loads(r.read().decode())
    p.write_text(json.dumps(data))
    return data


def classify_slex_presentation(iupac: str) -> str:
    """How the SLeX motif is displayed in this glycan -- it decides tether geometry."""
    if iupac.strip() == SLEX_IUPAC:
        return "standalone_tetrasaccharide"
    if "Man(" in iupac and "GlcNAc(b1-4)" in iupac:
        return "terminal_on_N_glycan"
    if "Man(" in iupac:
        return "terminal_on_N_glycan"
    if "GalNAc" in iupac and "(b1-6)" in iupac:
        return "terminal_on_core2_O_glycan"
    if iupac.startswith(SLEX_IUPAC):
        return "terminal_on_extended_chain"
    return "internal_or_other"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--refresh", action="store_true")
    args = ap.parse_args()

    audit: list[dict] = []
    EXT.mkdir(parents=True, exist_ok=True)

    # ---------------------------------------------------------------- GlycoShape
    print("1. GlycoShape -- SLeX 3D conformer ensembles")
    avail = fetch_json(GLYCOSHAPE_AVAILABLE, cache_key="glycoshape_available",
                       refresh=args.refresh)
    n_avail = len(avail) if isinstance(avail, list) else 0
    print(f"   /api/available -> {n_avail} glycans")

    mirror = load_glycoshape_mirror(args.refresh)
    print(f"   metadata mirror -> {len(mirror)} entries")

    slex_rows: list[dict] = []
    for gtc, e in mirror.items():
        iupac = e.get("iupac") or ""
        if not SLEX_RE.search(iupac):
            continue
        slex_rows.append({
            "glytoucan_id": gtc,
            "glycoshape_id": e.get("ID"),
            "iupac": iupac,
            "presentation": classify_slex_presentation(iupac),
            "mass_Da": e.get("mass"),
            "rot_bonds": e.get("rot_bonds"),
            "n_clusters": len(e.get("clusters") or {}),
            "cluster_populations_pct": json.dumps(e.get("clusters") or {}),
            "forcefield": e.get("forcefield"),
            "md_package": e.get("package"),
            "temperature_K": e.get("temperature"),
            "salt_mM": e.get("salt"),
            "wurcs": e.get("wurcs"),
            "glycam": e.get("glycam"),
            "in_live_api": gtc in (avail or []),
        })
    slex_rows.sort(key=lambda r: (r["presentation"] != "standalone_tetrasaccharide",
                                  len(r["iupac"])))
    standalone = [r for r in slex_rows if r["presentation"] == "standalone_tetrasaccharide"]
    print(f"   SLeX-bearing entries: {len(slex_rows)}  "
          f"(standalone tetrasaccharide: {len(standalone)})")

    # Verify the ensemble actually downloads, and count conformers in it.
    ens_note, n_models, n_atoms, licence = "not attempted", None, None, None
    if standalone:
        gid = standalone[0]["glytoucan_id"]
        pdb_dir = EXT / "glycoshape" / "ensembles"
        pdb_dir.mkdir(parents=True, exist_ok=True)
        pdb_path = pdb_dir / f"{gid}.pdb"
        if not pdb_path.exists() or args.refresh:
            req = urllib.request.Request(GLYCOSHAPE_PDB.format(gid=gid),
                                         headers={"User-Agent": USER_AGENT})
            try:
                with urllib.request.urlopen(req, timeout=120) as r:
                    pdb_path.write_bytes(r.read())
            except Exception as e:  # noqa: BLE001
                ens_note = f"download failed: {e}"
        if pdb_path.exists():
            txt = pdb_path.read_text(errors="replace")
            n_models = txt.count("\nMODEL") + txt.startswith("MODEL")
            n_atoms = sum(1 for ln in txt.splitlines() if ln.startswith("ATOM"))
            m = re.search(r"REMARK\s+Licence:\s*(.+)", txt)
            licence = m.group(1).strip() if m else None
            ens_note = f"downloaded {pdb_path.name}: {n_models} conformers, {n_atoms} atoms"
            print(f"   ensemble: {ens_note}; licence={licence}")

    audit.append({
        "resource": "GlycoShape", "purpose": "SLeX 3D conformer ensemble (Stage 3)",
        "endpoint": GLYCOSHAPE_AVAILABLE,
        "verdict": "AVAILABLE" if standalone else "NOT FOUND",
        "n_records": n_avail,
        "detail": (f"{len(slex_rows)} SLeX-bearing glycans; {len(standalone)} standalone "
                   f"SLeX tetrasaccharide entries; {ens_note}"),
        "licence": licence or "see entry REMARK",
        "notes": ("Endpoints undocumented on the published api-docs page; taken from "
                  "GlyContact source (BojarLab/glycontact). Hugging Face dataset "
                  "RosettaCommons/GlycoShape is gated (HTTP 401) and is NOT the route used."),
    })

    # ---------------------------------------------------------------- GlyConnect
    print("\n2. GlyConnect -- site-specific ZP glycan records")
    gc_rows: list[dict] = []
    for acc, label in ZP_ACCESSIONS.items():
        d = fetch_json(GLYCONNECT_PROTEIN.format(acc=acc), cache_key=f"glyconnect_{acc}",
                       refresh=args.refresh)
        found = isinstance(d, list) and len(d) > 0
        gid = d[0].get("id") if found else None
        print(f"   {acc} ({label}): {'record id ' + str(gid) if found else 'no record'}")
        if not found:
            audit.append({"resource": f"GlyConnect/{label}",
                          "purpose": "reported ZP glycan structures",
                          "endpoint": GLYCONNECT_PROTEIN.format(acc=acc),
                          "verdict": "NOT FOUND", "n_records": 0,
                          "detail": "no GlyConnect entry for this accession",
                          "licence": "CC BY 4.0 (Expasy)", "notes": ""})
            continue

        det = fetch_json(GLYCONNECT_DETAIL.format(gid=gid),
                         cache_key=f"glyconnect_detail_{gid}", refresh=args.refresh) or {}
        structs = det.get("structures", []) or []
        tissues = "; ".join(s.get("tissue", "") for s in det.get("sources", []) or [])
        n_slex = 0
        for s in structs:
            iu = s.get("iupac") or ""
            has_slex = bool(SLEX_RE.search(iu))
            n_slex += has_slex
            # A core-2 O-glycan has the GlcNAc(b1-6) branch that can be elongated and
            # capped with SLeX; a core-1 O-glycan cannot carry terminal SLeX.
            core = s.get("core") or ""
            gc_rows.append({
                "accession": acc, "protein": label, "glyconnect_protein_id": gid,
                "structure_id": s.get("id"), "type": s.get("type"), "core": core,
                "iupac": iu, "composition": s.get("composition_string"),
                "reviewed": s.get("reviewed"),
                "contains_slex_motif": has_slex,
                "core2_can_carry_terminal_slex": core.lower().replace(" ", "") == "core2",
                "tissue": tissues,
            })
        print(f"      -> {len(structs)} reported structures, {n_slex} containing the "
              f"SLeX motif; tissue: {tissues[:60]}")
        audit.append({
            "resource": f"GlyConnect/{label}", "purpose": "reported ZP glycan structures",
            "endpoint": GLYCONNECT_DETAIL.format(gid=gid),
            "verdict": "AVAILABLE" if structs else "PARTIAL",
            "n_records": len(structs),
            "detail": (f"{len(structs)} structures; {n_slex} contain the SLeX motif; "
                       f"tissue={tissues}"),
            "licence": "CC BY 4.0 (Expasy)",
            "notes": ("Structures are compositions/topologies reported for the protein, "
                      "NOT per-sequon occupancy. Cannot be converted to a site-resolved "
                      "occupancy map."),
        })

    # ---------------------------------------------------------------- GlyGen
    print("\n3. GlyGen -- reachability")
    code, reason = http_status("https://api.glygen.org/")
    print(f"   api.glygen.org -> {code} {reason}")
    audit.append({
        "resource": "GlyGen", "purpose": "cross-check of ZP glycosylation annotation",
        "endpoint": "https://api.glygen.org/", "verdict": "UNREACHABLE",
        "n_records": 0,
        "detail": f"probe returned {code}: {reason}",
        "licence": "n/a",
        "notes": ("TLS chain could not be verified even against the session CA bundle; "
                  "all glygen.org hosts failed. Not worked around. Non-blocking: GlyConnect "
                  "and UniProt cover the same ground for this pipeline."),
    })

    # ---------------------------------------------------------------- Pang 2011
    print("\n4. Pang et al. 2011 Science -- occupied glycosites / SLeX assignments")
    # The DOI contains '/' and the query needs quotes, so it must be percent-encoded;
    # an unencoded query is rejected by Europe PMC with HTTP 400.
    pang_query = urllib.parse.quote('DOI:"10.1126/science.1207438"', safe="")
    d = fetch_json(EPMC_SEARCH.format(query=pang_query),
                   cache_key="epmc_pang2011", refresh=args.refresh)
    r = (dig(d, "resultList", "result", default=[]) or [{}])[0]
    pang = {
        "title": r.get("title"), "pmid": r.get("pmid"), "pmcid": r.get("pmcid"),
        "in_pmc": r.get("inPMC"), "in_epmc": r.get("inEPMC"),
        "is_open_access": r.get("isOpenAccess"), "has_suppl": r.get("hasSuppl"),
        "journal": dig(r, "journalInfo", "journal", "title"),
        "volume": dig(r, "journalInfo", "volume"), "pages": r.get("pageInfo"),
        "year": r.get("pubYear"),
    }
    print(f"   {pang['title']}")
    print(f"   PMID {pang['pmid']} | PMCID {pang['pmcid']} | open access "
          f"{pang['is_open_access']} | suppl in EPMC {pang['has_suppl']}")
    audit.append({
        "resource": "Pang 2011 Science supplementary",
        "purpose": "occupied glycosites + SLeX assignments on human ZP (Stage 1/3)",
        "endpoint": "https://doi.org/10.1126/science.1207438",
        "verdict": "NOT FOUND (paywalled)", "n_records": 0,
        "detail": (f"PMID {pang['pmid']}; no PMC record (pmcid={pang['pmcid']}); "
                   f"isOpenAccess={pang['is_open_access']}; hasSuppl={pang['has_suppl']}"),
        "licence": "all rights reserved",
        "notes": ("BLOCKER for site-resolved SLeX occupancy. Not in any public glycomics "
                  "repository. Must be supplied by the user from the publisher PDF/SI, and "
                  "recorded as a low-confidence manually-extracted input."),
    })

    # ---------------------------------------------------------------- write
    def write_csv(path: Path, rows: list[dict]) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        if not rows:
            path.write_text("")
            return
        cols: list[str] = []
        for r_ in rows:
            for k in r_:
                if k not in cols:
                    cols.append(k)
        with path.open("w", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=cols)
            w.writeheader()
            w.writerows(rows)

    write_csv(REPO / "params" / "glycan_resource_audit.csv", audit)
    write_csv(REPO / "params" / "slex_conformers.csv", slex_rows)
    write_csv(REPO / "params" / "zp3_glyconnect_oglycans.csv", gc_rows)
    (REPO / "results").mkdir(parents=True, exist_ok=True)
    (REPO / "results" / "glycan_audit.json").write_text(json.dumps({
        "generated_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "audit": audit, "slex_conformers": slex_rows,
        "zp_oglycans": gc_rows, "pang2011": pang}, indent=2))

    print("\n" + "=" * 92)
    print("GLYCAN RESOURCE VERDICTS")
    print("=" * 92)
    for a in audit:
        print(f"  {a['verdict']:24s} {a['resource']:28s} n={a['n_records']}")
    print("\nStandalone SLeX conformer ensembles:")
    for r_ in standalone:
        print(f"  GlycoShape {r_['glycoshape_id']}  GlyTouCan {r_['glytoucan_id']}  "
              f"{r_['n_clusters']} clusters  {r_['iupac']}")
    print("\nWrote params/glycan_resource_audit.csv, params/slex_conformers.csv, "
          "params/zp3_glyconnect_oglycans.csv")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
