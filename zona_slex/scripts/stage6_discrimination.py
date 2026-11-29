#!/usr/bin/env python3
"""
Stage 6: multivalent adhesion model and the DISCRIMINATION MAP.

Produces retention probability for two sperm populations differing ONLY in receptor
density, over the ligand-density x wash-shear plane, and locates the ridge of maximum
discrimination. Runs the model with and without the catch-bond term, since the brief asks
for it as a switchable term rather than an assumption.

Usage:
    python scripts/stage6_discrimination.py [--quick]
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
from zona_slex.adhesion import (AdhesionParams, DiscriminationMap, simulate_retention,  # noqa: E402
                                bond_occupancy, effective_concentration_M,
                                shear_force_pN, koff_bell, koff_catch_slip)

REPO = Path(__file__).resolve().parents[1]
STAGE3 = REPO / "results" / "stage3_human_slex.json"
STAGE5 = REPO / "results" / "stage5_contact_patch.json"

# Receptor densities for the two populations. ASSUMPTION, flagged everywhere:
# the two populations are assumed to differ only in functional receptor surface density,
# with the low-receptor population standing in for high DNA fragmentation. Nothing in the
# assembled literature establishes that link.
RECEPTOR_HIGH = 3197.0    # Stage 5: Kerr 2002 ZP3 acrosomal-cap density
RECEPTOR_RATIO = 3.0      # high : low; swept below


def banner(t: str) -> None:
    print("\n" + "=" * 88)
    print(t)
    print("=" * 88)


def run_map(densities, shears, p: AdhesionParams, r_high, r_low) -> DiscriminationMap:
    hi = np.zeros((len(densities), len(shears)))
    lo = np.zeros_like(hi)
    for i, L in enumerate(densities):
        for j, tau in enumerate(shears):
            hi[i, j] = simulate_retention(L, r_high, tau, p)["retention"]
            lo[i, j] = simulate_retention(L, r_low, tau, p)["retention"]
    return DiscriminationMap(densities=np.asarray(densities), shears=np.asarray(shears),
                             retention_high=hi, retention_low=lo, n_sperm=p.n_sperm)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--quick", action="store_true", help="coarser grid, fewer sperm")
    args = ap.parse_args()

    s3 = json.loads(STAGE3.read_text())
    s5 = json.loads(STAGE5.read_text())
    depth = s3["headline_depth_nm"]
    dens_sum = s3["density_by_contact_depth_nm"][str(depth)]["summary"]
    contact_area = s5["reference_head"] and 1.25

    out: dict = {"generated_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}

    # ---------------------------------------------------------------- setup
    banner("STAGE 6 -- MODEL SETUP AND PROXY DECLARATION")
    print("PROXY WARNING, carried into every absolute number below:")
    print("  The human sperm SLeX receptor is NOT established. Pang 2011: 'human")
    print("  spermatozoa do not express selectins ... the major egg-binding protein is")
    print("  very likely a lectin with a binding specificity that overlaps with the")
    print("  selectins.' Selectin-SLeX kinetics are therefore an explicit proxy. Only the")
    print("  SHAPE of the response and the LOCATION of the ridge are offered as findings.")
    print("\nASSUMPTION the whole discrimination claim rests on:")
    print("  the two populations differ ONLY in functional receptor surface density, with")
    print("  the low-receptor population standing in for high DNA fragmentation. Nothing")
    print("  in the assembled literature establishes that link. It is an assumption, not")
    print("  a measurement.")

    n_sperm = 400 if args.quick else 2000
    p_slip = AdhesionParams(contact_area_um2=contact_area, n_sperm=n_sperm,
                            catch_bond=False)
    p_catch = AdhesionParams(contact_area_um2=contact_area, n_sperm=n_sperm,
                             catch_bond=True)

    print(f"\nContact patch        : {p_slip.contact_area_um2} um2 (Stage 5 reference)")
    print(f"Monovalent Kd        : {p_slip.kd_M*1e6:.0f} uM "
          f"(fluorescence-polarisation value; NMR gives 1.1-2.0 mM)")
    print(f"Reaction slab height : {p_slip.reaction_height_nm} nm "
          f"(Stage 3 epitope tether 1.5-2.8 nm)")
    print(f"Unstressed k_off     : {p_slip.k_off0_s} /s (selectin-like)")
    print(f"Conformality         : {p_slip.conformality} of the geometric patch is")
    print(f"                       molecularly apposed (see adhesion.py; swept)")
    print(f"Drag                 : {p_slip.k_force_pN_per_dyn} pN per dyn/cm2 "
          f"(flagellum-dominated)")
    print(f"Wash                 : {p_slip.wash_seconds} s, dt {p_slip.dt_s} s, "
          f"{n_sperm} sperm per cell")
    print(f"Receptor densities   : high {RECEPTOR_HIGH:,.0f}/um2, "
          f"low {RECEPTOR_HIGH/RECEPTOR_RATIO:,.0f}/um2 (ratio {RECEPTOR_RATIO:.0f})")

    # sanity: occupancy and force across the range
    print(f"\nBond occupancy and loading across the density/shear range:")
    print(f"{'L /um2':>10s} {'c_eff (mM)':>11s} {'occupancy':>10s}")
    for L in (100.0, 1000.0, 1707.0, 10000.0):
        c = effective_concentration_M(L, p_slip.reaction_height_nm)
        print(f"{L:10,.0f} {c*1e3:11.3f} {bond_occupancy(L, p_slip.kd_M, p_slip.reaction_height_nm):10.3f}")
    n_bonds_ref = max(1, int(round(p_slip.contact_area_um2 * p_slip.conformality
                                   * min(1707.0, RECEPTOR_HIGH))))
    print(f"\nAt the median native density the patch holds ~{n_bonds_ref} reachable pairs")
    print(f"(contact {p_slip.contact_area_um2} um2 x conformality {p_slip.conformality}).")
    print(f"\n{'tau dyn/cm2':>12s} {'F_total pN':>11s} {'F/bond':>9s} "
          f"{'koff slip':>11s} {'koff catch':>11s}")
    for tau in (0.1, 0.4, 0.7, 1.2, 4.0, 10.0, 50.0, 200.0):
        f = shear_force_pN(tau, p_slip.k_force_pN_per_dyn)
        fb = f / n_bonds_ref
        print(f"{tau:12.2f} {f:11.2f} {fb:9.2f} "
              f"{float(koff_bell(fb, p_slip.k_off0_s, p_slip.x_beta_nm)):11.4f} "
              f"{float(koff_catch_slip(fb, p_slip.k_off0_s, p_slip.x_catch_nm, p_slip.x_beta_nm)):11.4f}")

    # ---------------------------------------------------------------- grid
    n_d = 12 if args.quick else 22
    n_s = 8 if args.quick else 14
    densities = np.logspace(np.log10(20), np.log10(60000), n_d)
    shears = np.logspace(np.log10(0.05), np.log10(300.0), n_s)

    banner("DISCRIMINATION MAP -- slip bond (catch term OFF)")
    t0 = time.time()
    m_slip = run_map(densities, shears, p_slip, RECEPTOR_HIGH,
                     RECEPTOR_HIGH / RECEPTOR_RATIO)
    print(f"  computed {n_d}x{n_s} grid in {time.time()-t0:.1f} s")

    banner("DISCRIMINATION MAP -- catch-slip bond (catch term ON)")
    t0 = time.time()
    m_catch = run_map(densities, shears, p_catch, RECEPTOR_HIGH,
                      RECEPTOR_HIGH / RECEPTOR_RATIO)
    print(f"  computed {n_d}x{n_s} grid in {time.time()-t0:.1f} s")

    def report(m: DiscriminationMap, label: str) -> dict:
        diff = m.difference()
        ratio = m.ratio
        i_d, j_d = np.unravel_index(np.argmax(diff), diff.shape)
        # ridge on the DIFFERENCE, which is what an experimenter can act on
        print(f"\n{label}: ridge of maximum retention DIFFERENCE")
        print(f"  ligand density : {m.densities[i_d]:,.0f} epitopes/um2")
        print(f"  wash shear     : {m.shears[j_d]:.2f} dyn/cm2")
        print(f"  retention      : high {m.retention_high[i_d, j_d]:.3f}, "
              f"low {m.retention_low[i_d, j_d]:.3f}")
        print(f"  difference     : {diff[i_d, j_d]:.3f}   ratio {ratio[i_d, j_d]:.2f}")

        # for each shear, the density that maximises the difference
        print(f"\n  optimal density at each wash shear:")
        print(f"  {'tau':>7s} {'best L /um2':>12s} {'hi':>6s} {'lo':>6s} "
              f"{'diff':>6s} {'ratio':>7s}")
        per_shear = []
        for j, tau in enumerate(m.shears):
            i = int(np.argmax(diff[:, j]))
            per_shear.append({
                "tau_dyn_cm2": float(tau), "best_density": float(m.densities[i]),
                "retention_high": float(m.retention_high[i, j]),
                "retention_low": float(m.retention_low[i, j]),
                "difference": float(diff[i, j]), "ratio": float(ratio[i, j]),
            })
            print(f"  {tau:7.2f} {m.densities[i]:12,.0f} "
                  f"{m.retention_high[i,j]:6.3f} {m.retention_low[i,j]:6.3f} "
                  f"{diff[i,j]:6.3f} {ratio[i,j]:7.2f}")
        return {
            "ridge_difference": {
                "density": float(m.densities[i_d]), "shear": float(m.shears[j_d]),
                "retention_high": float(m.retention_high[i_d, j_d]),
                "retention_low": float(m.retention_low[i_d, j_d]),
                "difference": float(diff[i_d, j_d]), "ratio": float(ratio[i_d, j_d]),
            },
            "per_shear_optimum": per_shear,
            "retention_high": m.retention_high.tolist(),
            "retention_low": m.retention_low.tolist(),
            "difference": diff.tolist(),
            "ratio": ratio.tolist(),
        }

    rep_slip = report(m_slip, "SLIP BOND")
    rep_catch = report(m_catch, "CATCH-SLIP BOND")

    banner("EFFECT OF THE CATCH-BOND TERM")
    rs, rc = rep_slip["ridge_difference"], rep_catch["ridge_difference"]
    print(f"  slip  : ridge at L={rs['density']:,.0f}/um2, tau={rs['shear']:.2f} dyn/cm2, "
          f"diff={rs['difference']:.3f}")
    print(f"  catch : ridge at L={rc['density']:,.0f}/um2, tau={rc['shear']:.2f} dyn/cm2, "
          f"diff={rc['difference']:.3f}")
    shift = (rc["density"] / rs["density"]) if rs["density"] else float("nan")
    print(f"  -> enabling the catch term shifts the optimal density by {shift:.2f}x and")
    print(f"     the optimal shear by {rc['shear']/rs['shear']:.2f}x.")
    print("  The catch term is reported as switchable precisely because it moves the")
    print("  recommendation; it is a model choice, not an established property of the")
    print("  unidentified human receptor.")

    # ---- comparison against the native zona density and the selectin anchors
    banner("WHERE THE RIDGE SITS RELATIVE TO THE NATIVE ZONA")
    print(f"  native zona SLeX density (Stage 3, {depth} nm depth):")
    print(f"    median {dens_sum['median']:,.0f}/um2, p05-p95 "
          f"{dens_sum['p05']:,.0f}-{dens_sum['p95']:,.0f}/um2")
    print(f"  discrimination ridge (slip) : {rs['density']:,.0f}/um2")
    print(f"  ratio ridge : native median  = {rs['density']/dens_sum['median']:.2f}")
    print(f"\n  selectin literature anchors, for orientation:")
    print(f"    shear-threshold effect maximal at   800 sites/um2 (Greenberg 2000)")
    print(f"    effect reportedly vanishes at 1500-2000 sites/um2 (brief; unverified)")
    print(f"    rolling-flux maximum at 0.7-1.2 dyn/cm2")
    print(f"    stable rolling needs >~0.4 dyn/cm2")

    out.update({
        "proxy_warning": ("Human sperm SLeX receptor not established (Pang 2011); "
                          "selectin-SLeX kinetics used as explicit proxy. Absolute "
                          "retention values are uncertain; shape and ridge location are "
                          "the findings."),
        "population_assumption": ("The two populations are assumed to differ ONLY in "
                                  "functional receptor surface density, with low receptor "
                                  "density standing in for high DNA fragmentation. This is "
                                  "an assumption, not a measurement."),
        "params_slip": p_slip.__dict__, "params_catch": p_catch.__dict__,
        "receptor_high_per_um2": RECEPTOR_HIGH,
        "receptor_low_per_um2": RECEPTOR_HIGH / RECEPTOR_RATIO,
        "receptor_ratio": RECEPTOR_RATIO,
        "densities": densities.tolist(), "shears": shears.tolist(),
        "slip": rep_slip, "catch_slip": rep_catch,
        "native_density_reference": dens_sum,
    })
    (REPO / "results" / "stage6_discrimination.json").write_text(json.dumps(out, indent=2))

    with (REPO / "params" / "stage6_discrimination_map.csv").open("w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["bond_model", "ligand_per_um2", "tau_dyn_cm2", "retention_high",
                    "retention_low", "difference", "ratio"])
        for label, rep in (("slip", rep_slip), ("catch_slip", rep_catch)):
            hi = np.array(rep["retention_high"]); lo = np.array(rep["retention_low"])
            df = np.array(rep["difference"]); rt = np.array(rep["ratio"])
            for i, L in enumerate(densities):
                for j, tau in enumerate(shears):
                    w.writerow([label, f"{L:.4f}", f"{tau:.4f}", hi[i, j], lo[i, j],
                                df[i, j], rt[i, j]])

    print("\nWrote results/stage6_discrimination.json, "
          "params/stage6_discrimination_map.csv")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
