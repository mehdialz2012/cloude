#!/usr/bin/env python3
"""
Stage 2: build the egg-coat filament from PDB 8BQU by propagating crystallographic
symmetry, verify the rise against the cell constant, and measure the filament diameter.

GATE 1(c) filament-diameter check is answered here from coordinates rather than from the
brief's quoted range.
"""
import json, sys, time
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from zona_slex.filament import (load_structure, find_axial_screw, minimal_rise_screw,
                                build_filament, filament_radius)

REPO = Path(__file__).resolve().parents[1]
CIF = REPO / "data" / "external" / "structures" / "8bqu.cif"

st = load_structure(str(CIF))
print(f"PDB 8BQU  space group {st.spacegroup_hm}")
print(f"  cell: a={st.cell.a} b={st.cell.b} c={st.cell.c} "
      f"alpha={st.cell.alpha} beta={st.cell.beta} gamma={st.cell.gamma}")
chains = [(ch.name, len(ch)) for ch in st[0]]
print(f"  asymmetric unit chains: {chains}")

ops = find_axial_screw(st)
print(f"\nAxial screw operations about c ({len(ops)} found):")
for o in ops:
    print(f"  {o.triplet:22s} fold={o.fold}  t_c={o.frac_translation:.4f}  "
          f"rise={o.rise_A:.3f} A  twist={o.twist_deg:+.1f} deg  {o.handedness}-handed")

gen = minimal_rise_screw(ops)
predicted = st.cell.c / gen.fold
print(f"\nGenerator (smallest positive rise): {gen.triplet}")
print(f"  rise from cell        : c/{gen.fold} = {st.cell.c}/{gen.fold} = {predicted:.3f} A")
print(f"  twist                 : {gen.twist_deg:+.1f} deg ({gen.handedness}-handed)")

fil = build_filament(st, n_repeats=3)
print(f"\nBuilt filament: {fil['n_subunits']} asymmetric units "
      f"(indices {fil['subunit_indices']}), {fil['coords'].shape[0]} atoms")
print(f"  axial steps between consecutive subunit centroids (A):")
print(f"    {np.round(fil['axial_steps_A'], 3).tolist()}")
print(f"  mean realised rise    : {fil['mean_axial_step_A']:.3f} A")
delta = abs(fil['mean_axial_step_A'] - predicted)
print(f"  |realised - predicted|: {delta:.4f} A  -> "
      f"{'CONSISTENT' if delta < 0.01 else 'MISMATCH'}")

rad = filament_radius(fil["coords"])
print(f"\nFilament radial extent about the screw axis (x=y=0):")
for k in ("r_median_A", "r_p95_A", "r_p99_A", "r_max_A"):
    print(f"  {k:14s} {rad[k]:7.2f} A")
print(f"  diameter (p95)  : {rad['diameter_p95_A']/10:.2f} nm")
print(f"  diameter (p99)  : {rad['diameter_p99_A']/10:.2f} nm")
print(f"  diameter (max)  : {rad['diameter_max_A']/10:.2f} nm   <- single outermost atom")

brief_lo, brief_hi = 10.0, 14.0
d95, d99 = rad['diameter_p95_A']/10, rad['diameter_p99_A']/10
inside = brief_lo <= d95 <= brief_hi or brief_lo <= d99 <= brief_hi
print(f"\nGATE 1(c) filament diameter: brief states {brief_lo}-{brief_hi} nm")
print(f"  measured {d95:.2f} nm (p95) / {d99:.2f} nm (p99) -> "
      f"{'WITHIN the quoted range' if inside else 'OUTSIDE the quoted range'}")

# ---------------------------------------------------------------------------
# The deposited N-glycan. 8BQU resolves a 7-sugar N-glycan (chain D) on fZP3 N184,
# which the paper reports as contributing to filament architecture and as protected
# from digestion in the native complex. Measuring where it actually sits tests a
# premise Stage 3 depends on: that an occupied sequon presents its epitope outward.
# ---------------------------------------------------------------------------
prot_xyz, gly_xyz, gly_names = [], [], []
for ch in st[0]:
    for r in ch:
        for a in r:
            p = [a.pos.x, a.pos.y, a.pos.z]
            if ch.name == "D":
                gly_xyz.append(p)
            else:
                prot_xyz.append(p)
    if ch.name == "D":
        gly_names = [r.name for r in ch]

glycan_block = None
if gly_xyz:
    prot_xyz = np.asarray(prot_xyz)
    gly_xyz = np.asarray(gly_xyz)
    rp = filament_radius(prot_xyz)
    rg = filament_radius(gly_xyz)
    beyond_p95 = rg["r_max_A"] - rp["r_p95_A"]
    beyond_max = rg["r_max_A"] - rp["r_max_A"]
    print(f"\nDeposited N-glycan (chain D): {gly_names}")
    print(f"  {'':20s} {'median':>8s} {'p95':>8s} {'p99':>8s} {'max':>8s}")
    print(f"  {'protein radius (A)':20s} {rp['r_median_A']:8.2f} {rp['r_p95_A']:8.2f} "
          f"{rp['r_p99_A']:8.2f} {rp['r_max_A']:8.2f}")
    print(f"  {'glycan radius (A)':20s} {rg['r_median_A']:8.2f} {rg['r_p95_A']:8.2f} "
          f"{rg['r_p99_A']:8.2f} {rg['r_max_A']:8.2f}")
    print(f"  glycan tip vs protein p95 surface : {beyond_p95:+.2f} A")
    print(f"  glycan tip vs outermost protein atom: {beyond_max:+.2f} A")
    verdict = ("BURIED -- the glycan does not reach the filament's outer surface"
               if beyond_max < 0 else "SURFACE-PRESENTED")
    print(f"  -> {verdict}")
    print(f"  glycan axial span: {gly_xyz[:, 2].min():.1f} to {gly_xyz[:, 2].max():.1f} A "
          f"(span {np.ptp(gly_xyz[:, 2]):.1f} A)")
    glycan_block = {
        "chain": "D", "residues": gly_names, "n_atoms": int(gly_xyz.shape[0]),
        "protein_radius_A": {k: rp[k] for k in
                             ("r_median_A", "r_p95_A", "r_p99_A", "r_max_A")},
        "glycan_radius_A": {k: rg[k] for k in
                            ("r_median_A", "r_p95_A", "r_p99_A", "r_max_A")},
        "glycan_tip_minus_protein_p95_A": beyond_p95,
        "glycan_tip_minus_protein_max_A": beyond_max,
        "surface_presented": bool(beyond_max >= 0),
        "verdict": verdict,
        "axial_span_A": float(np.ptp(gly_xyz[:, 2])),
    }

out = {
    "generated_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    "deposited_n_glycan": glycan_block,
    "pdb_id": "8BQU", "space_group": st.spacegroup_hm,
    "cell": {"a": st.cell.a, "b": st.cell.b, "c": st.cell.c,
             "alpha": st.cell.alpha, "beta": st.cell.beta, "gamma": st.cell.gamma},
    "asu_chains": chains,
    "axial_screw_operations": [
        {"triplet": o.triplet, "fold": o.fold, "frac_translation": o.frac_translation,
         "rise_A": o.rise_A, "twist_deg": o.twist_deg, "handedness": o.handedness}
        for o in ops],
    "generator": {"triplet": gen.triplet, "fold": gen.fold, "rise_A": gen.rise_A,
                  "twist_deg": gen.twist_deg, "handedness": gen.handedness},
    "rise_predicted_from_cell_A": predicted,
    "rise_realised_in_built_coords_A": fil["mean_axial_step_A"],
    "rise_axial_steps_A": [float(x) for x in fil["axial_steps_A"]],
    "rise_consistent": bool(delta < 0.01),
    "n_subunits_built": fil["n_subunits"],
    "n_atoms_built": int(fil["coords"].shape[0]),
    "radial": {k: v for k, v in rad.items() if k != "radii_A"},
    "gate1c_filament_diameter": {
        "brief_range_nm": [brief_lo, brief_hi],
        "measured_p95_nm": d95, "measured_p99_nm": d99,
        "measured_max_nm": rad['diameter_max_A']/10,
        "within_brief_range": bool(inside),
    },
}
(REPO / "results").mkdir(exist_ok=True)
(REPO / "results" / "filament_geometry_8bqu.json").write_text(json.dumps(out, indent=2))
np.save(REPO / "data" / "derived" / "filament_8bqu_coords.npy", fil["coords"])
print(f"\nWrote results/filament_geometry_8bqu.json and "
      f"data/derived/filament_8bqu_coords.npy")
