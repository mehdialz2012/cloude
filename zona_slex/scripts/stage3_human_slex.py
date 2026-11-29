#!/usr/bin/env python3
"""
Stage 3 (+ Stage 4): human SLeX epitope density, nearest-neighbour spacing, and the
vertical envelope swept by the terminal epitope.

Three outputs the brief asks for:
  1. SLeX epitope areal density  -- as a swept distribution, with percentiles
  2. nearest-neighbour spacing   -- under three packing conventions
  3. the vertical envelope       -- measured from MD conformer ensembles, which maps onto
                                    the required tether length on a synthetic surface

Usage:
    python scripts/stage3_human_slex.py
"""
from __future__ import annotations

import csv
import json
import sys
import time
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from zona_slex.glycan_geometry import parse_ensemble, epitope_geometry  # noqa: E402
from zona_slex.epitope_density import (sweep, summarise, sensitivity,  # noqa: E402
                                       nn_spacing_nm, project_to_plane)

REPO = Path(__file__).resolve().parents[1]
ENS_DIR = REPO / "data" / "external" / "glycoshape" / "ensembles"
MIRROR = REPO / "data" / "external" / "glycoshape" / "GLYCOSHAPE_mirror.json"

# Glycans chosen to match what Pang 2011 actually reports on human ZP.
GLYCANS = {
    "G16476DW": ("GS00024", "multiantennary, CORE-FUCOSYLATED, SLeX-capped -- the closest "
                            "match to Pang's three genuine ZP N-glycan families"),
    "G28600QE": ("GS00026", "same architecture without core fucose"),
    "G33278DK": ("GS00215", "CORE-2 O-glycan carrying one SLeX -- Pang's O-glycan finding"),
    "G45526DW": ("GS00206", "SLeX on a single antenna arm"),
    "G33772BZ": ("GS00018", "core-2 O-glycan, two sialic acids"),
    "G87205VF": ("GS00014", "standalone SLeX tetrasaccharide (reference)"),
}

# ---- Stage 2 outputs: subunits per um2 in the accessible layer (human sweep) ----
# Read from results/stage2_mesh_gate1.json so the two stages cannot drift apart.
STAGE2 = REPO / "results" / "stage2_mesh_gate1.json"

# ---- the four fractional terms, all swept ----
# sequons per filament repeat = ZP3 (4 mature) + one type-II partner (ZP1 2, ZP4 4, ZP2 6)
SEQUONS_PER_REPEAT = (6.0, 8.0, 10.0)
OCCUPANCY = (0.25, 0.5, 0.75, 1.0)          # NOT measured
SLEX_PER_GLYCAN = (1.0, 2.0, 3.0, 4.0)      # Pang support is [0,4]; 0 contributes nothing
ACCESSIBILITY = (0.1, 0.25, 0.5, 1.0)       # NOT measured; 8BQU chain D is buried


def banner(t: str) -> None:
    print("\n" + "=" * 88)
    print(t)
    print("=" * 88)


def main() -> int:
    out: dict = {"generated_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}

    # ------------------------------------------------ vertical envelope
    banner("STAGE 3a -- VERTICAL ENVELOPE SWEPT BY THE TERMINAL SLeX EPITOPE")
    print("Measured from GlycoShape MD conformer ensembles (GLYCAM_06j / GROMACS, 300 K,")
    print("1 bar, 150 mM salt), population-weighted by cluster occupancy. No structure")
    print("predictor is used for glycan geometry, per the brief.\n")
    mirror = json.loads(MIRROR.read_text())
    geo_rows = []
    print(f"{'GS id':9s} {'GTC id':10s} {'n_conf':>6s} {'n_SIA':>5s} "
          f"{'tether mean':>12s} {'tether range':>16s} {'envelope':>9s} {'extent':>8s}")
    for gtc, (gsid, note) in GLYCANS.items():
        p = ENS_DIR / f"{gtc}.pdb"
        if not p.exists():
            print(f"  {gsid}: ensemble not downloaded, skipping")
            continue
        meta = mirror.get(gtc, {})
        ens = parse_ensemble(p, glytoucan_id=gtc, glycoshape_id=gsid,
                             iupac=meta.get("iupac"),
                             cluster_populations_pct=meta.get("clusters") or {})
        g = epitope_geometry(ens)
        g["note"] = note
        geo_rows.append(g)
        print(f"{gsid:9s} {gtc:10s} {g['n_conformers']:6d} {g['n_sialic_per_glycan']:5d} "
              f"{g['tether_weighted_mean_A']:9.1f} A  "
              f"{g['tether_min_A']:6.1f}-{g['tether_max_A']:6.1f} A "
              f"{g['tether_span_A']:7.1f} A {g['extent_max_A']:7.1f} A")

    # the design-relevant glycan is the core-fucosylated multiantennary one
    primary = next((g for g in geo_rows if g["glycoshape_id"] == "GS00024"), None)
    if primary:
        print(f"\nPrimary design reference: GS00024 "
              f"({GLYCANS['G16476DW'][1]})")
        print(f"  IUPAC: {primary['iupac']}")
        print(f"  anchor -> SLeX carboxylate, population-weighted: "
              f"{primary['tether_weighted_mean_A']:.1f} +/- "
              f"{primary['tether_weighted_sd_A']:.1f} A")
        print(f"  across conformers: {primary['tether_min_A']:.1f} - "
              f"{primary['tether_max_A']:.1f} A  "
              f"(envelope {primary['tether_span_A']:.1f} A swept by conformational "
              f"freedom alone)")
        print(f"  furthest heavy atom from the anchor: {primary['extent_max_A']:.1f} A")
        print(f"\n  -> REQUIRED TETHER LENGTH on a synthetic surface: "
              f"{primary['tether_min_A']/10:.1f} - {primary['tether_max_A']/10:.1f} nm")
        print(f"     to reproduce the native stand-off of the epitope. A shorter tether")
        print(f"     buries the epitope against the surface; a much longer one adds")
        print(f"     entropic cost without adding reach.")

    all_t = [g["tether_weighted_mean_A"] for g in geo_rows]
    print(f"\nAcross all {len(geo_rows)} SLeX-bearing glycans measured: weighted-mean "
          f"tether {min(all_t):.1f} - {max(all_t):.1f} A")

    # ------------------------------------------------ epitope density
    banner("STAGE 3b -- SLeX EPITOPE AREAL DENSITY (swept)")
    s2 = json.loads(STAGE2.read_text())
    depths = s2["inputs"]["accessible_depths_nm"]
    human = s2["human_sweep"]

    print("epitopes/um2 = subunits/um2 x sequons/repeat x occupancy x SLeX/glycan "
          "x accessibility")
    print("\nOnly the first term is measured. The other three are swept because they are")
    print("not measured anywhere in the public literature:")
    print(f"  sequons/repeat : {SEQUONS_PER_REPEAT}  (ZP3 4 mature + type-II partner 2/4/6)")
    print(f"  occupancy      : {OCCUPANCY}  <- NOT MEASURED")
    print(f"  SLeX/glycan    : {SLEX_PER_GLYCAN}  <- Pang 2011 support [0,4]")
    print(f"  accessibility  : {ACCESSIBILITY}  <- NOT MEASURED; 8BQU chain D is buried")

    density_by_depth = {}
    print(f"\n{'depth':>6s} {'subunits/um2':>20s} {'epitopes/um2 (p05-p95)':>28s} "
          f"{'median':>10s} {'log10 span':>11s}")
    for d in depths:
        key = f"subunits_per_um2_at_{int(d)}nm"
        sub = tuple(sorted({r[key] for r in human}))
        # thin the subunit levels to the extremes and median to keep the sweep tractable
        sub_levels = (min(sub), float(np.median(sub)), max(sub))
        dens, rows = sweep(sub_levels, SEQUONS_PER_REPEAT, OCCUPANCY,
                           SLEX_PER_GLYCAN, ACCESSIBILITY)
        st = summarise(dens)
        density_by_depth[int(d)] = {
            "subunit_levels_per_um2": list(sub_levels),
            "summary": st,
            "sensitivity": sensitivity(dens, rows),
            "nn_spacing_nm_at_median": {
                pk: nn_spacing_nm(st["median"], pk) for pk in ("hex", "square", "random")
            },
        }
        print(f"{d:6.0f} {sub_levels[0]:9,.0f}-{sub_levels[2]:,.0f} "
              f"{st['p05']:14,.0f}-{st['p95']:,.0f} {st['median']:10,.0f} "
              f"{st['log10_span']:11.2f}")

    # headline: use a contact depth of one filament diameter as the conservative default
    ref_depth = 11
    ref = density_by_depth[ref_depth]
    banner(f"HEADLINE -- SLeX epitope density at a {ref_depth} nm contact depth "
           f"(one filament diameter)")
    st = ref["summary"]
    print(f"  {st['n_combinations']} input combinations")
    print(f"  min      {st['min']:12,.0f} epitopes/um2")
    print(f"  p05      {st['p05']:12,.0f}")
    print(f"  p25      {st['p25']:12,.0f}")
    print(f"  MEDIAN   {st['median']:12,.0f}")
    print(f"  geo mean {st['geometric_mean']:12,.0f}")
    print(f"  p75      {st['p75']:12,.0f}")
    print(f"  p95      {st['p95']:12,.0f}")
    print(f"  max      {st['max']:12,.0f}")
    print(f"  spread   {st['log10_span']:.2f} orders of magnitude")
    print(f"\n  nearest-neighbour spacing at the median density:")
    for pk, v in ref["nn_spacing_nm_at_median"].items():
        print(f"    {pk:7s} {v:7.1f} nm")

    print(f"\n  what drives the spread (fold effect of each factor, low -> high level):")
    for f, s in sorted(ref["sensitivity"].items(),
                       key=lambda kv: -kv[1]["fold_effect"]):
        print(f"    {f:22s} {s['levels'][0]:>8.4g} -> {s['levels'][-1]:<8.4g} "
              f"= {s['fold_effect']:5.1f}x")

    # ------------------------------------------------ Stage 4
    banner("STAGE 4 -- MESH-TO-PLANE CONVERSION")
    proj = project_to_plane(st["median"], r_outer_um=78.5, contact_depth_nm=ref_depth)
    print(f"  plane-projected effective density (median): "
          f"{proj['epitopes_per_um2_plane']:,.0f} epitopes/um2")
    print(f"\n  The geometric conversion is negligible. The assumptions are the content:\n")
    for i, a in enumerate(proj["assumptions"], 1):
        head, _, rest = a.partition(":")
        print(f"  {i}. {head}:")
        for line in _wrap(rest.strip(), 78):
            print(f"       {line}")

    # ------------------------------------------------ write
    out.update({
        "glycan_geometry": geo_rows,
        "primary_design_glycan": primary,
        "density_sweep_inputs": {
            "sequons_per_repeat": list(SEQUONS_PER_REPEAT),
            "occupancy": list(OCCUPANCY),
            "slex_per_glycan": list(SLEX_PER_GLYCAN),
            "accessibility": list(ACCESSIBILITY),
        },
        "density_by_contact_depth_nm": density_by_depth,
        "headline_depth_nm": ref_depth,
        "stage4_projection": proj,
    })
    (REPO / "results" / "stage3_human_slex.json").write_text(json.dumps(out, indent=2))

    with (REPO / "params" / "stage3_glycan_geometry.csv").open("w", newline="") as fh:
        cols = ["glycoshape_id", "glytoucan_id", "n_conformers", "n_sialic_per_glycan",
                "tether_min_A", "tether_max_A", "tether_weighted_mean_A",
                "tether_weighted_sd_A", "tether_span_A", "extent_max_A", "iupac", "note"]
        w = csv.DictWriter(fh, fieldnames=cols, extrasaction="ignore")
        w.writeheader(); w.writerows(geo_rows)

    with (REPO / "params" / "stage3_density_by_depth.csv").open("w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["contact_depth_nm", "subunits_per_um2_min", "subunits_per_um2_max",
                    "epitopes_min", "epitopes_p05", "epitopes_p25", "epitopes_median",
                    "epitopes_geomean", "epitopes_p75", "epitopes_p95", "epitopes_max",
                    "log10_span", "nn_hex_nm", "nn_square_nm", "nn_random_nm"])
        for d, v in density_by_depth.items():
            s = v["summary"]; nn = v["nn_spacing_nm_at_median"]
            w.writerow([d, v["subunit_levels_per_um2"][0], v["subunit_levels_per_um2"][2],
                        s["min"], s["p05"], s["p25"], s["median"], s["geometric_mean"],
                        s["p75"], s["p95"], s["max"], s["log10_span"],
                        nn["hex"], nn["square"], nn["random"]])

    print("\nWrote results/stage3_human_slex.json, params/stage3_glycan_geometry.csv, "
          "params/stage3_density_by_depth.csv")
    return 0


def _wrap(s: str, w: int) -> list[str]:
    words, lines, cur = s.split(), [], ""
    for word in words:
        if len(cur) + len(word) + 1 > w:
            lines.append(cur); cur = word
        else:
            cur = (cur + " " + word).strip()
    if cur:
        lines.append(cur)
    return lines


if __name__ == "__main__":
    raise SystemExit(main())
