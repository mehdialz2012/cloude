#!/usr/bin/env python3
"""
Stage 5: human sperm contact patch, epitopes per contact event, and the dual-ligand
AND-gate feasibility decision.

Usage:
    python scripts/stage5_contact_patch.py
"""
from __future__ import annotations

import csv
import json
import sys
import time
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from zona_slex.contact_patch import (SpermHead, sweep_contact, receptor_areal_density,  # noqa: E402
                                     epitopes_per_contact, dual_ligand_feasibility)

REPO = Path(__file__).resolve().parents[1]
STAGE3 = REPO / "results" / "stage3_human_slex.json"

# WHO reference morphometry (params/parameters.csv: sperm.head_*)
LENGTHS = (3.7, 4.2, 4.7)
WIDTHS = (2.5, 2.85, 3.2)
THICKNESSES = (0.25, 0.75, 1.5)      # apical ~250 nm, whole-head mean ~1.5 um
ACROSOME_FRACTIONS = (0.40, 0.55, 0.70)
APPROACHES_NM = (10.0, 25.0, 50.0, 100.0)

# Kerr et al. 2002 (params: rec.*) and Thaler & Cardullo 1996
RECEPTOR_COUNTS = {
    "ZP3 (Kerr 2002)": (185_000.0, 0.20),
    "ZP2 (Kerr 2002)": (500_000.0, 0.0),     # postacrosomal ONLY -> 0% on the cap
    "ZP3 (Thaler 1996)": (30_000.0, 0.20),
}


def banner(t: str) -> None:
    print("\n" + "=" * 88)
    print(t)
    print("=" * 88)


def main() -> int:
    out: dict = {"generated_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
    s3 = json.loads(STAGE3.read_text())
    depth = s3["headline_depth_nm"]
    dens = s3["density_by_contact_depth_nm"][str(depth)]["summary"]

    banner("STAGE 5a -- SPERM HEAD GEOMETRY AND CONTACT AREA")
    print("Human sperm head modelled as a flattened ellipsoid from WHO reference")
    print("morphometry. Contact against a RIGID plate is a spherical cap set by the face's")
    print("radius of curvature and the approach distance -- not the projected area.\n")

    ref = SpermHead(4.2, 2.85, 0.75, 0.55)
    print(f"Reference head: L={ref.length_um} W={ref.width_um} T={ref.thickness_um} um, "
          f"acrosome {ref.acrosome_fraction:.0%}")
    print(f"  projected (plan-view) area  : {ref.projected_area_um2:6.2f} um2")
    print(f"  acrosomal projected area    : {ref.acrosomal_projected_area_um2:6.2f} um2")
    print(f"  total head surface area     : {ref.surface_area_um2:6.2f} um2")
    print(f"  face radius of curvature    : {ref.face_radius_of_curvature_um:6.2f} um "
          f"(the face is far flatter than the head is wide)")
    print(f"\n  contact area vs approach distance:")
    for d in APPROACHES_NM:
        a = ref.contact_area_um2(d)
        cap = " (CAPPED at acrosomal area)" if a >= ref.acrosomal_projected_area_um2 - 1e-9 \
            else ""
        print(f"    {d:5.0f} nm -> {a:6.3f} um2{cap}")

    rows = sweep_contact(LENGTHS, WIDTHS, THICKNESSES, ACROSOME_FRACTIONS, APPROACHES_NM)
    ca = np.array([r["contact_area_um2"] for r in rows])
    print(f"\nSweep over {len(rows)} morphometry x approach combinations:")
    print(f"  contact area : {ca.min():.3f} - {ca.max():.3f} um2 "
          f"(median {np.median(ca):.3f})")
    pa = np.array([r["projected_area_um2"] for r in rows])
    print(f"  projected area: {pa.min():.2f} - {pa.max():.2f} um2 -- note the contact patch "
          f"is {np.median(pa)/np.median(ca):.0f}x smaller than")
    print(f"  the plan-view area at the median, which is why using projected area as the")
    print(f"  contact area would overstate epitopes-per-contact by about that factor.")

    banner("STAGE 5b -- EPITOPES PER CONTACT EVENT")
    print(f"Ligand density from Stage 3 at a {depth} nm contact depth "
          f"(median {dens['median']:,.0f}/um2, p05-p95 {dens['p05']:,.0f}-{dens['p95']:,.0f}).\n")
    print(f"{'approach':>9s} {'contact um2':>12s} {'epitopes @p05':>14s} "
          f"{'@median':>10s} {'@p95':>12s}")
    epc_rows = []
    for d in APPROACHES_NM:
        a = ref.contact_area_um2(d)
        r = {"approach_nm": d, "contact_area_um2": a,
             "epitopes_p05": dens["p05"] * a, "epitopes_median": dens["median"] * a,
             "epitopes_p95": dens["p95"] * a}
        epc_rows.append(r)
        print(f"{d:9.0f} {a:12.3f} {r['epitopes_p05']:14,.0f} "
              f"{r['epitopes_median']:10,.0f} {r['epitopes_p95']:12,.0f}")

    banner("STAGE 5c -- RECEPTOR SIDE: is the ligand or the receptor limiting?")
    print("Receptor counts are MOUSE measurements (Kerr 2002, Thaler 1996) applied to")
    print("human head morphometry -- an explicit species transfer, flagged as such.\n")
    print(f"{'receptor':22s} {'sites/sperm':>12s} {'mean /um2':>11s} "
          f"{'acrosomal /um2':>15s}")
    rec_rows = []
    for name, (n, frac) in RECEPTOR_COUNTS.items():
        rd = receptor_areal_density(n, ref, acrosomal_fraction_of_sites=frac)
        rd["receptor"] = name
        rec_rows.append(rd)
        acro = rd.get("acrosomal_density_per_um2", 0.0)
        print(f"{name:22s} {n:12,.0f} {rd['mean_density_per_um2']:11,.0f} "
              f"{acro:15,.0f}")

    lig = dens["median"]
    zp3 = next(r for r in rec_rows if r["receptor"].startswith("ZP3 (Kerr"))
    print(f"\n  ligand (SLeX) density, median            : {lig:,.0f} /um2")
    print(f"  receptor density on the acrosomal cap    : "
          f"{zp3['acrosomal_density_per_um2']:,.0f} /um2 (ZP3, Kerr)")
    ratio = zp3["acrosomal_density_per_um2"] / lig
    print(f"  receptor : ligand ratio                  : {ratio:.1f}")
    limiting = "LIGAND" if ratio > 1 else "RECEPTOR"
    print(f"  -> {limiting}-limited at the median ligand density.")
    print(f"\n  Across the Stage 3 p05-p95 ligand range ({dens['p05']:,.0f}-"
          f"{dens['p95']:,.0f}/um2) the ratio runs")
    print(f"  {zp3['acrosomal_density_per_um2']/dens['p95']:.2f} to "
          f"{zp3['acrosomal_density_per_um2']/dens['p05']:.1f}, so which side limits "
          f"depends on the")
    print(f"  unmeasured occupancy and accessibility fractions -- it is not settled.")

    banner("STAGE 5d -- DUAL-LIGAND AND-GATE: FEASIBLE OR ABANDON?")
    a_ref = ref.contact_area_um2(25.0)
    dl = dual_ligand_feasibility(contact_area_um2=a_ref, total_density_per_um2=lig,
                                 n_ligand_types=2)
    print("Question 1 -- LIGAND AVAILABILITY in one patch:")
    print(f"  {dl['ligand_availability_note']}")
    print(f"  per-type nearest-neighbour spacing: "
          f"{dl['per_type_nn_spacing_random_nm']:.1f} nm (random packing)")
    print(f"  -> ligand availability: "
          f"{'FEASIBLE' if dl['ligand_availability_feasible'] else 'NOT FEASIBLE'}")

    print("\nQuestion 2 -- RECEPTOR CO-LOCALISATION, which is the binding constraint:")
    print("  Kerr et al. 2002 measured where the receptors actually are on the head:")
    print("    ZP3 binding sites : ~20% over the acrosomal cap, ~80% postacrosomal")
    print("    ZP2 binding sites : postacrosomal ONLY -- none over the acrosomal cap")
    print("  The two receptor populations are SPATIALLY SEGREGATED on the sperm head.")
    print(f"\n  A rigid plate contacting the apical/acrosomal face forms a patch of")
    print(f"  ~{a_ref:.2f} um2 ({ca.min():.3f}-{ca.max():.3f} um2 across the sweep) on the")
    print(f"  acrosomal cap. That patch can engage ZP3-type receptors. It cannot")
    print(f"  simultaneously reach a receptor population that is confined to the")
    print(f"  postacrosomal region, because that region is not in contact.")
    print("\n  -> VERDICT: a spatially co-displayed dual-ligand AND-gate should be")
    print("     ABANDONED in favour of SERIAL TWO-STEP SELECTION, if and only if the two")
    print("     ligands target receptor populations with this kind of segregated")
    print("     topography. Ligand availability is not the obstacle; receptor")
    print("     topography is.")
    print("\n  CAVEATS, which matter because this is a design decision:")
    print("   - The topography is MOUSE ZP3/ZP2. The human SLeX receptor is unidentified")
    print("     (Pang 2011), so its distribution is unknown. If both intended ligands")
    print("     bind receptors that ARE co-localised on the apical face, the geometric")
    print("     objection disappears and the AND-gate becomes feasible.")
    print("   - Pang 2011 localised SLeX-BSA binding to the sperm HEAD without resolving")
    print("     acrosomal vs postacrosomal, so even the SLeX receptor's own position")
    print("     within the head is not established.")
    print("   - Serial two-step selection also sidesteps the compliance and tether")
    print("     mismatches of Stage 4, since each step can be optimised independently.")

    out.update({
        "reference_head": {
            "length_um": ref.length_um, "width_um": ref.width_um,
            "thickness_um": ref.thickness_um, "acrosome_fraction": ref.acrosome_fraction,
            "projected_area_um2": ref.projected_area_um2,
            "acrosomal_projected_area_um2": ref.acrosomal_projected_area_um2,
            "surface_area_um2": ref.surface_area_um2,
            "face_radius_of_curvature_um": ref.face_radius_of_curvature_um,
        },
        "contact_sweep": rows,
        "contact_area_summary_um2": {
            "min": float(ca.min()), "median": float(np.median(ca)), "max": float(ca.max()),
        },
        "epitopes_per_contact": epc_rows,
        "receptor_densities": rec_rows,
        "limiting_side_at_median": limiting,
        "receptor_to_ligand_ratio_at_median": ratio,
        "dual_ligand": {
            **dl,
            "receptor_colocalisation_verdict": (
                "ABANDON spatially co-displayed dual-ligand AND-gate in favour of serial "
                "two-step selection, conditional on the two ligands targeting segregated "
                "receptor populations as mouse ZP3/ZP2 are (Kerr 2002). Ligand "
                "availability is not limiting; receptor topography is."),
            "caveats": [
                "Topography is mouse ZP3/ZP2; the human SLeX receptor is unidentified.",
                "Pang 2011 localised SLeX-BSA to the head but not within it.",
                "If both ligands' receptors are co-localised apically, the AND-gate is "
                "geometrically feasible after all.",
            ],
        },
    })
    (REPO / "results" / "stage5_contact_patch.json").write_text(json.dumps(out, indent=2))
    with (REPO / "params" / "stage5_contact_sweep.csv").open("w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
        w.writeheader(); w.writerows(rows)
    print("\nWrote results/stage5_contact_patch.json, params/stage5_contact_sweep.csv")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
