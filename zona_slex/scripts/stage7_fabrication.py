#!/usr/bin/env python3
"""
Stage 7: the fabrication deliverable.

  1. target density window (epitopes/um2)
  2. six log-spaced densities spanning 2-3 decades across and around the window
  3. biotinylated-SLeX : free-biotin mixing formula + lookup table over plate capacity
  4. recommended wash shear and rinse protocol
  5. recommended tether length
  6. a falsifiable PREDICTED CURVE with uncertainty bands

The uncertainty bands come from re-running the adhesion model over draws of the parameters
that are not measured, so the band is a propagated-ignorance band, not a sampling error.

Usage:
    python scripts/stage7_fabrication.py [--draws N]
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
import time
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from zona_slex.adhesion import (AdhesionParams, simulate_retention,  # noqa: E402
                                steric_saturation_density_per_um2,
                                steric_available_fraction)
from zona_slex.fabrication import (mixing_ratio, log_spaced_densities,  # noqa: E402
                                   rinse_protocol, pmol_per_cm2_to_sites_per_um2)

REPO = Path(__file__).resolve().parents[1]
STAGE3 = REPO / "results" / "stage3_human_slex.json"
STAGE5 = REPO / "results" / "stage5_contact_patch.json"
STAGE6 = REPO / "results" / "stage6_discrimination.json"

# Plate capacities to tabulate. Commercial streptavidin microplates and slides span roughly
# this range; the user's actual figure replaces the table.
PLATE_CAPACITIES_PMOL_CM2 = (1.0, 2.5, 5.0, 10.0, 25.0, 50.0, 125.0)

# Parameters that are NOT measured, drawn for the uncertainty band.
UNCERTAIN = {
    "kd_M": (1.07e-4, 2.0e-3),        # fluorescence polarisation -> NMR
    "k_off0_s": (0.1, 10.0),          # selectin-like, order of magnitude either way
    "conformality": (0.002, 0.05),    # apposed fraction of the contact patch
    "k_force_pN_per_dyn": (3.0, 30.0),  # flagellum-dominated drag
    "x_beta_nm": (0.04, 0.5),         # selectin reactive compliance
    "cv_receptor": (0.25, 0.6),       # population heterogeneity
}


def banner(t: str) -> None:
    print("\n" + "=" * 88)
    print(t)
    print("=" * 88)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--draws", type=int, default=40)
    args = ap.parse_args()

    s3 = json.loads(STAGE3.read_text())
    s5 = json.loads(STAGE5.read_text())
    s6 = json.loads(STAGE6.read_text())

    depth = s3["headline_depth_nm"]
    native = s3["density_by_contact_depth_nm"][str(depth)]["summary"]
    primary_glycan = s3["primary_design_glycan"]
    ridge_slip = s6["slip"]["ridge_difference"]
    ridge_catch = s6["catch_slip"]["ridge_difference"]
    r_high = s6["receptor_high_per_um2"]
    r_low = s6["receptor_low_per_um2"]
    contact = 1.25

    out: dict = {"generated_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}

    # ------------------------------------------------ 1. target window
    banner("1. TARGET DENSITY WINDOW")
    print("Defined as the density range over which the retention DIFFERENCE between the")
    print("two populations stays within 50% of its maximum, at the recommended shear.")
    print("The difference, not the ratio, because a large ratio between two tiny retentions")
    print("separates almost no cells.\n")

    tau_rec = ridge_slip["shear"]
    base = AdhesionParams(contact_area_um2=contact, n_sperm=2000, catch_bond=False)

    # HARD GEOMETRIC CEILING. A tethered epitope sweeps a disc of radius equal to its
    # tether, so the areal density cannot exceed the disc-jamming limit however good the
    # surface chemistry is. This bounds the window from ABOVE; without it the adhesion
    # model predicts a plateau with no upper edge, because receptor-limited pairing
    # saturates once ligands outnumber receptors.
    ceiling = steric_saturation_density_per_um2(base.tether_nm)
    print(f"  STERIC CEILING at the measured {base.tether_nm} nm tether: "
          f"{ceiling:,.0f} epitopes/um2")
    print(f"    swept disc area {np.pi * base.tether_nm**2:.1f} nm2, "
          f"RSA disc jamming coverage 0.547")
    print(f"    this is a GEOMETRIC bound, not an adhesion one -- no surface chemistry")
    print(f"    gets past it, and it is what gives the window an upper edge at all.\n")
    fine = np.logspace(np.log10(50), np.log10(ceiling * 0.999), 40)
    diff = np.zeros(len(fine))
    for i, L in enumerate(fine):
        hi = simulate_retention(L, r_high, tau_rec, base)["retention"]
        lo = simulate_retention(L, r_low, tau_rec, base)["retention"]
        diff[i] = hi - lo
    dmax = diff.max()
    inwin = fine[diff >= 0.5 * dmax]
    win_lo, win_hi = float(inwin.min()), float(inwin.max())
    centre = float(np.sqrt(win_lo * win_hi))

    print(f"  recommended wash shear            : {tau_rec:.2f} dyn/cm2")
    print(f"  maximum retention difference      : {dmax:.3f}")
    print(f"  TARGET WINDOW (>=50% of max diff) : {win_lo:,.0f} - {win_hi:,.0f} "
          f"epitopes/um2")
    print(f"  geometric centre of the window    : {centre:,.0f} epitopes/um2")
    print(f"\n  for comparison:")
    print(f"    native zona median (Stage 3)    : {native['median']:,.0f} epitopes/um2")
    print(f"    native zona p05-p95             : {native['p05']:,.0f} - "
          f"{native['p95']:,.0f}")
    print(f"    slip-bond ridge (Stage 6)       : {ridge_slip['density']:,.0f}")
    print(f"    catch-bond ridge (Stage 6)      : {ridge_catch['density']:,.0f}")
    print(f"  window centre / native median     : {centre/native['median']:.1f}x")
    print(f"  steric ceiling                    : {ceiling:,.0f} epitopes/um2")
    print(f"  window upper edge / ceiling        : {win_hi/ceiling:.2f}")
    print(f"\n  READING: the window sits ABOVE the native zona density. If that survives")
    print(f"  the uncertainty, it is the project's most actionable prediction -- the best")
    print(f"  discriminating surface is not the one that copies the zona, because the")
    print(f"  zona is not optimised for sorting sperm by DNA integrity.")

    # ------------------------------------------------ 2. six densities
    banner("2. SIX DENSITIES TO FABRICATE")
    # Span 2.5 decades but do not place any surface above the geometric ceiling: a
    # density that cannot be fabricated is not a useful experimental arm.
    decades = 2.5
    six = log_spaced_densities(centre, n=6, decades=decades)
    if six[-1] > ceiling:
        six = [10 ** x for x in np.linspace(np.log10(ceiling) - decades,
                                            np.log10(ceiling * 0.95), 6)]
        print(f"  top of the symmetric span exceeded the steric ceiling, so the six")
        print(f"  densities are anchored at the ceiling and run {decades} decades down.")
    print(f"  log-spaced, {decades} decades, top at or below the "
          f"{ceiling:,.0f}/um2 ceiling:\n")
    print(f"  {'#':>2s} {'epitopes/um2':>14s} {'NN spacing (nm, random)':>24s} "
          f"{'relative to window':>20s}   {'crowding':>12s}")
    for i, d in enumerate(six, 1):
        nn = (0.5 / np.sqrt(d)) * 1e3
        where = ("below window" if d < win_lo else
                 "IN WINDOW" if d <= win_hi else "above window")
        frac = steric_available_fraction(d, base.tether_nm)
        print(f"  {i:2d} {d:14,.0f} {nn:24.1f} {where:>20s}   "
              f"steric avail {frac:.2f}")

    # ------------------------------------------------ 3. mixing ratios
    banner("3. BIOTINYLATED-SLeX : FREE-BIOTIN MIXING RATIO")
    print("  REQUIRED USER INPUT, still outstanding: the plate's streptavidin site density")
    print("  / biotin binding capacity from the manufacturer spec sheet.\n")
    print("  FORMULA")
    print("    sites/um2      S = C[pmol/cm2] x 6.022e23 / 1e8  =  C x 6022")
    print("    mole fraction  f = target_density / (S x coupling_efficiency)")
    print("    mix ratio      biotin-SLeX : free biotin = f : (1 - f)")
    print("\n  coupling_efficiency captures everything that makes the achieved surface")
    print("  fraction differ from the mixed fraction. It must be CALIBRATED, not assumed;")
    print("  the table below uses 1.0 so the pure geometry is visible.\n")
    print(f"  LOOKUP TABLE -- mole fraction of biotinylated-SLeX required")
    hdr = "  cap(pmol/cm2)  sites/um2  " + "".join(f"{f'D{i}':>11s}" for i in range(1, 7))
    print(hdr)
    table = []
    for cap in PLATE_CAPACITIES_PMOL_CM2:
        s = pmol_per_cm2_to_sites_per_um2(cap)
        cells, row = [], {"capacity_pmol_cm2": cap, "sites_per_um2": s}
        for i, d in enumerate(six, 1):
            r = mixing_ratio(d, cap)
            row[f"D{i}_mole_fraction"] = r.biotin_slex_mole_fraction
            row[f"D{i}_feasible"] = bool(r.feasible)
            cells.append(f"{r.biotin_slex_mole_fraction:.3g}" if r.feasible else "n/a")
        table.append(row)
        print(f"  {cap:13.1f} {s:10,.0f}  " + "".join(f"{c:>11s}" for c in cells))
    print("\n  'n/a' = the target exceeds the plate's total capacity; use a higher-capacity")
    print("  plate or a lower target.")
    print("\n  ⚠ A NOMINAL MIXING RATIO IS NOT A MEASURED SURFACE DENSITY. Every density")
    print("  reported from these recipes must be verified on a witness surface before it")
    print("  enters a result.")

    # ------------------------------------------------ 4. rinse protocol
    banner("4. RECOMMENDED WASH SHEAR AND RINSE PROTOCOL")
    print(f"  recommended wall shear stress : {tau_rec:.2f} dyn/cm2 (slip-bond model)")
    print(f"  if the catch term is active   : {ridge_catch['shear']:.2f} dyn/cm2")
    print(f"  -> run the wash at BOTH, since the catch term is a model choice and it moves")
    print(f"     the optimum by {ridge_catch['shear']/tau_rec:.1f}x in shear.\n")
    print("  Literature anchors, for orientation -- note the recommendation sits ABOVE them:")
    print("    rolling-flux maximum        0.7-1.2 dyn/cm2 (Greenberg 2000 / Langmuir 2002)")
    print("    stable rolling needs        > ~0.4 dyn/cm2")
    print(f"    recommended here           {tau_rec:.2f} dyn/cm2 "
          f"= {tau_rec/0.7:.0f}x the rolling-flux maximum")
    print("  The selectin rolling literature optimises for ROLLING, which requires bonds to")
    print("  break and re-form continuously. Sorting by receptor density wants the opposite:")
    print("  a shear high enough that the low-receptor population cannot hold on at all.\n")
    rp = rinse_protocol(tau_rec)
    print(f"  flow rate for a {rp['channel_height_um']:.0f} um x "
          f"{rp['channel_width_mm']:.1f} mm channel:")
    print(f"    {rp['formula']}")
    print(f"    wall shear rate : {rp['wall_shear_rate_s-1']:,.0f} /s")
    print(f"    FLOW RATE       : {rp['flow_rate_ul_min']:,.1f} uL/min")
    print(f"\n  protocol:")
    print(f"    1. incubate sperm on the surface under no flow to allow attachment")
    print(f"    2. ramp flow to the target shear over several seconds rather than stepping,")
    print(f"       so that detachment reflects bond strength rather than a pressure transient")
    print(f"    3. wash at constant shear for the model's wash duration "
          f"({base.wash_seconds:.0f} s)")
    print(f"    4. count retained cells IN SITU; do not collect and re-count, because the")
    print(f"       collection step applies its own uncontrolled shear")
    print(f"    5. run every density in the same session with the same sperm sample; the")
    print(f"       between-donor variance is larger than the effect being measured")
    for c in rp["caveats"]:
        print(f"    ! {c}")

    # ------------------------------------------------ 5. tether
    banner("5. RECOMMENDED TETHER LENGTH")
    t_min = primary_glycan["tether_min_A"] / 10
    t_max = primary_glycan["tether_max_A"] / 10
    t_mean = primary_glycan["tether_weighted_mean_A"] / 10
    ext = primary_glycan["extent_max_A"] / 10
    print(f"  measured on the native display (GlycoShape {primary_glycan['glycoshape_id']},")
    print(f"  the core-fucosylated multiantennary SLeX N-glycan):")
    print(f"    anchor -> SLeX carboxylate : {t_mean:.1f} nm "
          f"(population-weighted mean)")
    print(f"    across conformers          : {t_min:.1f} - {t_max:.1f} nm")
    print(f"    furthest heavy atom        : {ext:.1f} nm")
    print(f"\n  RECOMMENDATION: a spacer giving {t_mean:.1f}-{ext:.1f} nm of stand-off")
    print(f"  between the streptavidin surface and the SLeX reducing end.")
    print(f"  Rationale: the native epitope sits {t_mean:.1f} nm from its protein anchor, so")
    print(f"  a biotin coupled directly to the SLeX reducing end would hold the epitope")
    print(f"  against the streptavidin surface, where a receptor cannot reach it. In")
    print(f"  practice that is a PEG spacer; PEG contour length is ~0.35 nm per ethylene")
    print(f"  oxide unit, so {t_mean:.1f}-{ext:.1f} nm corresponds to roughly")
    print(f"  {t_mean/0.35:.0f}-{ext/0.35:.0f} EO units if fully extended, and more if the")
    print(f"  spacer is treated as a random coil -- so specify by measured stand-off, not")
    print(f"  by EO count.")

    # ------------------------------------------------ 6. predicted curve
    banner("6. FALSIFIABLE PREDICTED CURVE (with uncertainty bands)")
    print(f"  {args.draws} parameter draws over the unmeasured parameters:")
    for k, (lo, hi) in UNCERTAIN.items():
        print(f"    {k:22s} {lo:>10.4g} - {hi:<10.4g}")
    print(f"\n  Absolute retention is NOT predictable from these inputs: the unmeasured")
    print(f"  parameters move the optimal shear by two orders of magnitude, so at any one")
    print(f"  fixed shear most draws are either fully stuck or fully washed.\n")

    rng = np.random.default_rng(12345)
    shear_grid = np.logspace(np.log10(0.3), np.log10(60.0), 9)

    # For each parameter draw the OPTIMAL SHEAR moves, so holding shear fixed while
    # sweeping the unmeasured parameters produces bands that run from 0 to 1 and say
    # nothing: most draws end up either fully stuck or fully washed. The prediction that
    # survives the ignorance is about SHAPE and the LOCATION of the optimum, so each draw
    # is evaluated at ITS OWN best shear and the difference curve is reported normalised.
    # That is also how an experimenter would actually proceed: tune the shear until the
    # population is roughly half retained, then scan density.
    norm_curves, best_densities, best_shears, abs_diffs = [], [], [], []
    for _ in range(args.draws):
        kw = {}
        for k, (lo, hi) in UNCERTAIN.items():
            kw[k] = float(np.exp(rng.uniform(np.log(lo), np.log(hi))))
        p_draw = AdhesionParams(contact_area_um2=contact, n_sperm=500, catch_bond=False,
                                seed=int(rng.integers(1e9)), **kw)
        best = None
        for tau in shear_grid:
            d_vec = []
            for d in six:
                hi_r = simulate_retention(d, r_high, tau, p_draw)["retention"]
                lo_r = simulate_retention(d, r_low, tau, p_draw)["retention"]
                d_vec.append(hi_r - lo_r)
            d_vec = np.array(d_vec)
            if best is None or d_vec.max() > best[1].max():
                best = (tau, d_vec)
        tau_b, dv = best
        if dv.max() <= 0:
            continue
        norm_curves.append(dv / dv.max())
        best_densities.append(six[int(np.argmax(dv))])
        best_shears.append(float(tau_b))
        abs_diffs.append(float(dv.max()))

    norm = np.array(norm_curves)
    print(f"  {len(norm)} of {args.draws} draws produced any separation at all.\n")
    print(f"  Each draw evaluated at its own optimal shear; curve normalised to that")
    print(f"  draw's maximum, so the band is a prediction about SHAPE, not absolutes.\n")
    print(f"  {'#':>2s} {'epitopes/um2':>13s} {'normalised discrimination':>28s} "
          f"{'fraction of draws':>18s}")
    print(f"  {'':2s} {'':13s} {'median (p16-p84)':>28s} {'optimal here':>18s}")
    curve_rows = []
    for i, d in enumerate(six, 1):
        col = norm[:, i - 1]
        frac_best = float(np.mean([abs(b - d) < 1e-9 for b in best_densities]))
        row = {
            "index": i, "epitopes_per_um2": d,
            "norm_discrimination_median": float(np.median(col)),
            "norm_discrimination_p16": float(np.percentile(col, 16)),
            "norm_discrimination_p84": float(np.percentile(col, 84)),
            "fraction_of_draws_optimal": frac_best,
        }
        curve_rows.append(row)
        band = (f"{row['norm_discrimination_median']:.2f} "
                f"({row['norm_discrimination_p16']:.2f}-"
                f"{row['norm_discrimination_p84']:.2f})")
        print(f"  {i:2d} {d:13,.0f} {band:>28s} {frac_best:17.0%}")

    bs = np.array(best_shears); ad = np.array(abs_diffs)
    print(f"\n  optimal shear across draws   : median {np.median(bs):.1f} dyn/cm2 "
          f"(p16-p84 {np.percentile(bs,16):.1f}-{np.percentile(bs,84):.1f})")
    print(f"  achievable difference at it   : median {np.median(ad):.2f} "
          f"(p16-p84 {np.percentile(ad,16):.2f}-{np.percentile(ad,84):.2f})")
    mode_d = max(curve_rows, key=lambda r: r["fraction_of_draws_optimal"])
    print(f"\n  MOST ROBUST OPTIMUM: density #{mode_d['index']} "
          f"({mode_d['epitopes_per_um2']:,.0f} epitopes/um2), optimal in "
          f"{mode_d['fraction_of_draws_optimal']:.0%} of draws")

    best = max(curve_rows, key=lambda r: r["norm_discrimination_median"])
    print(f"\n  PREDICTION: normalised discrimination peaks at density #{best['index']} "
          f"({best['epitopes_per_um2']:,.0f} epitopes/um2),")
    print(f"  median {best['norm_discrimination_median']:.2f} of each draw's own maximum "
          f"(p16-p84 {best['norm_discrimination_p16']:.2f}-"
          f"{best['norm_discrimination_p84']:.2f}).")
    print(f"\n  FALSIFIED IF:")
    print(f"   - retention is flat in density across all six surfaces (no optimum exists);")
    print(f"   - the difference peaks at the lowest or highest density, i.e. the optimum")
    print(f"     lies outside the 2.5-decade span rather than inside it;")
    print(f"   - the high- and low-fragmentation populations are not separated at ANY")
    print(f"     density, which would falsify the receptor-density assumption that the")
    print(f"     whole discrimination claim rests on;")
    print(f"   - retention rises monotonically with density with no fall-off, which would")
    print(f"     indicate that yield and not discrimination is being measured.")

    out.update({
        "steric_ceiling_per_um2": float(ceiling),
        "target_window": {"low": win_lo, "high": win_hi, "centre": centre,
                          "criterion": ">=50% of maximum retention difference",
                          "recommended_shear_dyn_cm2": tau_rec,
                          "max_difference": float(dmax),
                          "window_over_native_median": centre / native["median"]},
        "six_densities": six,
        "mixing_lookup": table,
        "mixing_formula": "f = target / (C_pmol_cm2 * 6022 * coupling_efficiency)",
        "rinse_protocol": rp,
        "tether_recommendation_nm": {"mean": t_mean, "min": t_min, "max": t_max,
                                     "extent": ext,
                                     "recommended_standoff_nm": [t_mean, ext]},
        "predicted_curve": curve_rows,
        "optimal_shear_across_draws": {
            "median": float(np.median(bs)), "p16": float(np.percentile(bs, 16)),
            "p84": float(np.percentile(bs, 84))},
        "achievable_difference_across_draws": {
            "median": float(np.median(ad)), "p16": float(np.percentile(ad, 16)),
            "p84": float(np.percentile(ad, 84))},
        "most_robust_optimum": mode_d,
        "n_draws_with_separation": int(len(norm)),
        "uncertain_parameters": {k: list(v) for k, v in UNCERTAIN.items()},
        "n_draws": args.draws,
        "native_reference": native,
        "ridge_slip": ridge_slip, "ridge_catch": ridge_catch,
    })
    (REPO / "results" / "stage7_fabrication.json").write_text(json.dumps(out, indent=2))

    with (REPO / "params" / "stage7_six_densities.csv").open("w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(curve_rows[0].keys()))
        w.writeheader(); w.writerows(curve_rows)
    with (REPO / "params" / "stage7_mixing_lookup.csv").open("w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(table[0].keys()))
        w.writeheader(); w.writerows(table)

    print("\nWrote results/stage7_fabrication.json, params/stage7_six_densities.csv, "
          "params/stage7_mixing_lookup.csv")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
