#!/usr/bin/env python3
"""
Stage 8: the kit -- hardware, coating series, calibration feasibility, flow settings and
donor-pilot propagation. Emits the tables used by the final report.

Usage:
    python scripts/stage8_kit_spec.py
"""
from __future__ import annotations

import csv
import json
import sys
import time
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from zona_slex.kit import (coating_series, assay_feasibility, area_needed_cm2,  # noqa: E402
                           flow_for_shear, recovered_fragmentation,
                           sialic_acid_fmol, IBIDI_FACTORS, VISCOSITY_DYN_S_CM2)

REPO = Path(__file__).resolve().parents[1]
STAGE7 = REPO / "results" / "stage7_fabrication.json"

# Assumed saturated density of a 100% SLeX-biotin sacrificial floor. NOT a catalogue
# number -- SCHOTT publishes none -- so the series is expressed as a fraction of whatever
# this measurement returns, and this value is only a planning placeholder.
ASSUMED_SATURATED_PER_UM2 = 60_000.0

# Coated areas available in the two candidate formats.
# Areas from verified product geometry. ProPlate 16-well wells are listed as 7 x 7 mm by
# Sigma (GBL204860) and 7.5 x 7.5 mm by Fisher (NC1625772) for what is nominally the same
# format; the smaller, more conservative figure is used.
AREAS_CM2 = {
    "one ProPlate well (7 x 7 mm)": 0.49,
    "pooled 8 wells": 0.49 * 8,
    "ibidi channel floor (50 x 5 mm)": 2.5,
    "whole slide active area (~18 cm2)": 18.0,
}

# DMB sialic-acid assay limits of detection.
LOD_FMOL = {
    "DMB-FLD, commercial kit (57 fmol)": 57.0,
    "DMB-FLD, research method (0.32 fmol)": 0.32,
    "DMB-MS, research method (32 fmol)": 32.0,
}


def banner(t: str) -> None:
    print("\n" + "=" * 88)
    print(t)
    print("=" * 88)


def main() -> int:
    s7 = json.loads(STAGE7.read_text())
    six = s7["six_densities"]
    out: dict = {"generated_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}

    # ------------------------------------------------------------ coating
    banner("COATING SERIES -- fixed total biotin, varying SLeX fraction")
    print("Total biotin is held constant at 1,000 nM so that streptavidin occupancy,")
    print("surface charge and wettability stay approximately constant across the series.")
    print("Only the SLeX:filler ratio changes, so ligand density is the sole deliberate")
    print("variable between arms.\n")
    print(f"Saturated density placeholder: {ASSUMED_SATURATED_PER_UM2:,.0f}/um2")
    print("This is MEASURED on a sacrificial 100% SLeX floor, not taken from a catalogue:")
    print("SCHOTT publishes no numeric biotin capacity for the NEXTERION streptavidin")
    print("coating, and residual valency after immobilisation is substrate-dependent.\n")
    levels = coating_series(six, ASSUMED_SATURATED_PER_UM2)
    print(f"{'lvl':>3s} {'target /um2':>12s} {'SLeX fraction':>14s} {'SLeX nM':>9s} "
          f"{'filler nM':>10s} {'SLeX uL':>9s} {'filler uL':>10s} {'PBS uL':>8s}")
    rows_coat = []
    for lv in levels:
        print(f"{lv.level:3d} {lv.target_per_um2:12,.0f} {lv.ligand_mole_fraction:14.5f} "
              f"{lv.ligand_nM:9.3f} {lv.filler_nM:10.3f} "
              f"{lv.ligand_volume_uL_per_mL:9.3f} {lv.filler_volume_uL_per_mL:10.3f} "
              f"{lv.buffer_volume_uL_per_mL:8.1f}")
        rows_coat.append(lv.__dict__)
    print("\nVolumes are per 1 mL of coating solution from 10 uM stocks.")
    print("Level 0 (filler only, 0 SLeX) is the blank and is coated alongside every run.")

    # ------------------------------------------------------- feasibility
    banner("CALIBRATION FEASIBILITY -- can each density be measured at all?")
    print("Each SLeX motif carries exactly one Neu5Ac, so releasing and quantifying")
    print("sialic acid counts motifs directly. Assumes 50% recovery through hydrolysis,")
    print("derivatisation and clean-up, with the whole extract injected.\n")
    lod_label, lod = "DMB-FLD, commercial kit (57 fmol)", LOD_FMOL["DMB-FLD, commercial kit (57 fmol)"]
    print(f"Against {lod_label}:\n")
    print(f"{'target /um2':>12s} " + "".join(f"{k.split('(')[0].strip()[:22]:>24s}"
                                             for k in AREAS_CM2))
    feas_rows = []
    for t in six:
        cells = []
        for name, a in AREAS_CM2.items():
            f = assay_feasibility(t, a, lod_fmol=lod)
            feas_rows.append({"target_per_um2": t, "format": name, "area_cm2": a,
                              "fmol_on_column": f["fmol_on_column"],
                              "margin_over_lod": f["margin_over_lod"],
                              "measurable": f["measurable"], "lod_fmol": lod,
                              "lod_label": lod_label})
            cells.append(f"{f['fmol_on_column']:,.1f} fmol "
                         f"({'OK' if f['margin_over_lod'] >= 10 else
                            'marginal' if f['measurable'] else 'BELOW LOD'})")
        print(f"{t:12,.0f} " + "".join(f"{c:>24s}" for c in cells))

    print("\nArea needed for a 10x margin over LOD, by assay:")
    print(f"{'target /um2':>12s} " + "".join(f"{k.split(',')[0]:>26s}" for k in LOD_FMOL))
    area_rows = []
    for t in six:
        cells = []
        for k, v in LOD_FMOL.items():
            a = area_needed_cm2(t, lod_fmol=v)
            area_rows.append({"target_per_um2": t, "assay": k, "lod_fmol": v,
                              "area_needed_cm2": a})
            cells.append(f"{a:,.2f} cm2" if a < 1e4 else "impractical")
        print(f"{t:12,.0f} " + "".join(f"{c:>26s}" for c in cells))

    print("\n  READING: the two lowest arms are the binding constraint, not the chemistry.")
    print("  A commercial-kit DMB assay cannot see them in a single well; they need either")
    print("  pooled wells, a whole-slide sacrificial floor, or the research-grade")
    print("  fluorescence method. Plan the sacrificial area BEFORE coating, because a")
    print("  density that cannot be measured is a nominal ratio, not a result.")

    # -------------------------------------------------------------- flow
    banner("FLOW SETTINGS -- target shear to pump flow rate")
    print("Uses the fixture manufacturer's own channel factor. The sticky-Slide and the")
    print("mu-Slide of the same nominal height have DIFFERENT factors because the adhesive")
    print("adds channel height; using the mu-Slide factor on a sticky-Slide overstates")
    print("shear by about 55%.\n")
    for k, v in IBIDI_FACTORS.items():
        print(f"  {k:28s} factor {v}")
    for k, v in VISCOSITY_DYN_S_CM2.items():
        print(f"  viscosity {k:18s} {v} dyn s/cm2")
    tau_slip = s7["ridge_slip"]["shear"]
    tau_catch = s7["ridge_catch"]["shear"]
    print(f"\n{'target tau':>11s} {'fixture':>26s} {'medium':>13s} {'flow mL/min':>12s}")
    flow_rows = []
    for tau, lbl in ((0.4, "stable-rolling floor"), (1.2, "rolling-flux max"),
                     (tau_slip, "slip-bond ridge"), (20.0, "mid scan"),
                     (tau_catch, "catch-bond ridge")):
        for fx in IBIDI_FACTORS:
            f = flow_for_shear(tau, fixture=fx)
            f["label"] = lbl
            flow_rows.append(f)
            if fx.startswith("sticky"):
                print(f"{tau:11.2f} {fx:>26s} {'medium 37 C':>13s} "
                      f"{f['flow_mL_min']:12.3f}   {lbl}")
    f_slip = flow_for_shear(tau_slip)
    f_catch = flow_for_shear(tau_catch)
    print(f"\n  slip-bond ridge  {tau_slip:.2f} dyn/cm2 -> "
          f"{f_slip['flow_mL_min']:.2f} mL/min   (practical)")
    print(f"  catch-bond ridge {tau_catch:.2f} dyn/cm2 -> "
          f"{f_catch['flow_mL_min']:.1f} mL/min   (near or beyond the practical ceiling")
    print(f"                   for this channel; use a shallower channel or accept that")
    print(f"                   the scan stops at the pump limit)")

    # ------------------------------------------------------ donor pilot
    banner("DONOR PILOT -- how retention maps onto measured DNA fragmentation")
    ret_hi = s7["ridge_slip"]["retention_high"]
    ret_lo = s7["ridge_slip"]["retention_low"]
    print(f"Using the slip-bond ridge retentions: high {ret_hi:.3f}, low {ret_lo:.3f},")
    print(f"with the input split 50:50 between the two sub-populations.\n")
    print(f"{'scenario':>42s} {'low frag%':>10s} {'high frag%':>11s} "
          f"{'input%':>8s} {'recovered%':>11s} {'change pp':>10s}")
    pilot_rows = []
    scenarios = [
        ("high-capacity sperm have LOWER fragmentation", 24.0, 8.0),
        ("no association between capacity and fragmentation", 16.0, 16.0),
        ("high-capacity sperm have HIGHER fragmentation", 8.0, 24.0),
    ]
    for name, f_lo, f_hi in scenarios:
        r = recovered_fragmentation(f_lo, f_hi, ret_lo, ret_hi)
        r["scenario"] = name
        r["frag_low_pct"], r["frag_high_pct"] = f_lo, f_hi
        pilot_rows.append(r)
        print(f"{name:>42s} {f_lo:10.1f} {f_hi:11.1f} "
              f"{r['input_fragmentation_pct']:8.2f} "
              f"{r['recovered_fragmentation_pct']:11.2f} "
              f"{r['change_pct_points']:+10.2f}")
    mid = pilot_rows[1]
    print(f"\n  The middle row is the control that matters: if receptor capacity and DNA")
    print(f"  integrity are unrelated, a surface that sorts perfectly by capacity moves the")
    print(f"  fragmentation readout by {mid['change_pct_points']:+.2f} percentage points --")
    print(f"  that is, not at all. The pilot therefore tests the ASSUMED LINK, not the")
    print(f"  surface. A null result falsifies the assumption, not the fabrication.")
    print(f"\n  Enrichment of the high-capacity sub-population at the ridge: "
          f"{pilot_rows[0]['enrichment_high_capacity']:.2f}x")
    print(f"  Fraction of input retained: "
          f"{pilot_rows[0]['retained_fraction_of_input']:.3f}")

    # ------------------------------------------------------------- write
    out.update({
        "assumed_saturated_per_um2": ASSUMED_SATURATED_PER_UM2,
        "coating_levels": rows_coat,
        "assay_feasibility": feas_rows,
        "area_needed": area_rows,
        "lod_options_fmol": LOD_FMOL,
        "flow_settings": flow_rows,
        "flow_slip": f_slip, "flow_catch": f_catch,
        "donor_pilot": pilot_rows,
    })
    (REPO / "results" / "stage8_kit_spec.json").write_text(json.dumps(out, indent=2))

    def wcsv(name, rows):
        if not rows:
            return
        with (REPO / "params" / name).open("w", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
            w.writeheader(); w.writerows(rows)

    wcsv("stage8_coating_series.csv", rows_coat)
    wcsv("stage8_assay_feasibility.csv", feas_rows)
    wcsv("stage8_flow_settings.csv", flow_rows)
    wcsv("stage8_donor_pilot.csv", pilot_rows)
    print("\nWrote results/stage8_kit_spec.json and params/stage8_*.csv")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
