"""
Regression tests for the whole pipeline (Stages 1-7).

These lock down the two places where a silent arithmetic or rule error would corrupt every
downstream density number: the crystallographic screw-axis geometry, and the sequon rule.

Run:  python -m pytest tests/ -q      (or: python tests/test_pipeline.py)
"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
sys.path.insert(0, str(ROOT / "scripts"))

from zona_slex.sequons import find_sequons, annotate_sequons  # noqa: E402
from zona_slex.parameters import ALL_PARAMS, CONFIDENCE_LEVELS, blocking  # noqa: E402
from verify_accessions import screw_along_c  # noqa: E402


# --------------------------------------------------------------------------
# Filament geometry
# --------------------------------------------------------------------------
def test_8bqu_screw_rise_is_158_angstrom():
    """PDB 8BQU: P 3(2) 2 1, c = 473.919 A -> 157.973 A rise, left-handed, -120 deg."""
    g = screw_along_c("P 32 2 1", {"length_c": 473.919})
    assert g["screw_order"] == 3
    assert g["screw_subscript"] == 2
    assert abs(g["screw_rise_A"] - 157.973) < 1e-3
    assert g["screw_handedness"] == "left"
    assert abs(g["screw_twist_deg"] - (-120.0)) < 1e-9
    # and it reproduces the figure the paper states
    assert round(g["screw_rise_A"]) == 158


def test_3_1_screw_is_right_handed():
    """PDB 8RKI: P 3(1) 2 1 -- opposite hand to 8BQU. Guards the handedness rule."""
    g = screw_along_c("P 31 2 1", {"length_c": 255.07})
    assert g["screw_handedness"] == "right"
    assert g["screw_twist_deg"] > 0
    assert abs(g["screw_rise_A"] - 85.023) < 1e-3


def test_no_screw_axis_returns_none_not_a_guess():
    """A space group with no screw in the primary position must not invent a rise."""
    g = screw_along_c("P 3 2 1", {"length_c": 400.0})
    assert g["screw_rise_A"] is None
    assert g["screw_handedness"] is None


def test_non_trigonal_lattice_is_not_asserted():
    """For lattices where the first symbol is not c, no axis claim is made."""
    g = screw_along_c("P 21 21 21", {"length_c": 100.0})
    assert g["screw_rise_A"] is None
    assert "not asserted" in g["screw_note"]


def test_missing_cell_returns_none():
    assert screw_along_c("P 32 2 1", None)["screw_rise_A"] is None
    assert screw_along_c(None, {"length_c": 473.919})["screw_rise_A"] is None


# --------------------------------------------------------------------------
# Sequon rule
# --------------------------------------------------------------------------
def test_canonical_sequon_found():
    s = find_sequons("AAANLSAAA")
    assert len(s) == 1
    assert s[0].position == 4 and s[0].motif == "NLS"


def test_proline_at_x_blocks_sequon():
    """N-P-S/T is not a sequon -- the single most important exclusion."""
    assert find_sequons("AAANPSAAA") == []
    assert find_sequons("AAANPTAAA") == []


def test_n_x_c_is_not_counted():
    """Non-canonical N-X-C is deliberately excluded (occupancy not quantifiable)."""
    assert find_sequons("AAANLCAAA") == []


def test_sequon_needs_two_following_residues():
    """A terminal Asn cannot form a sequon; guards an off-by-one at the C terminus."""
    assert find_sequons("AAAN") == []
    assert find_sequons("AAANL") == []
    assert len(find_sequons("AAANLT")) == 1


def test_overlapping_sequons_both_found():
    """NNSS contains N-N-S at 1 and N-S-S at 2; both are real sequons."""
    assert [x.position for x in find_sequons("NNSS")] == [1, 2]


def test_human_zp3_sequon_positions():
    """Locks the ZP3 result: 4 sequons at the known positions."""
    import json
    cache = ROOT / "data" / "external" / "accession_cache" / "uniprot_P21754.json"
    if not cache.exists():
        return  # cache not populated; network tests are not run here
    seq = json.loads(cache.read_text())["sequence"]["value"]
    assert [x.position for x in find_sequons(seq)] == [125, 147, 226, 272]


def test_propeptide_sequon_excluded_from_mature_chain():
    """A sequon inside a removed propeptide must not count as presentable."""
    seq = "M" * 10 + "NLS" + "A" * 10 + "NVT" + "A" * 5
    features = [
        {"type": "Chain", "location": {"start": {"value": 1}, "end": {"value": 23}}},
        {"type": "Propeptide", "location": {"start": {"value": 24}, "end": {"value": 31}},
         "description": "Removed in mature form"},
    ]
    sqs = annotate_sequons(seq, features)
    by_pos = {s.position: s for s in sqs}
    assert by_pos[11].in_mature_chain is True
    assert by_pos[11].removed_before_secretion is False
    assert by_pos[24].removed_before_secretion is True
    assert by_pos[24].confidence == "excluded_not_in_mature_protein"


def test_evidence_tier_grading():
    """An experimental ECO code must outrank a by-similarity one at the same site."""
    seq = "A" * 5 + "NLS" + "A" * 5
    feats = [
        {"type": "Chain", "location": {"start": {"value": 1}, "end": {"value": 13}}},
        {"type": "Glycosylation",
         "location": {"start": {"value": 6}, "end": {"value": 6}},
         "description": "N-linked (GlcNAc...) asparagine",
         "evidences": [{"evidenceCode": "ECO:0000250"},
                       {"evidenceCode": "ECO:0000269", "source": "PubMed", "id": "1"}]},
    ]
    s = annotate_sequons(seq, feats)[0]
    assert s.annotated_glycosylated is True
    assert s.evidence_tier == "high"
    assert s.confidence == "occupied_high_confidence"


# --------------------------------------------------------------------------
# Parameter table integrity
# --------------------------------------------------------------------------
def test_every_parameter_has_a_source_and_valid_confidence():
    for p in ALL_PARAMS:
        assert p.confidence in CONFIDENCE_LEVELS, p.param_id
        assert p.source, f"{p.param_id} has no source"
        assert p.unit, f"{p.param_id} has no unit"


def test_not_found_parameters_carry_no_value():
    """The core project rule: a missing number is never silently filled in."""
    for p in ALL_PARAMS:
        if p.confidence == "NOT_FOUND":
            assert p.value is None, f"{p.param_id} claims NOT_FOUND but has a value"


def test_derived_parameters_state_their_derivation():
    for p in ALL_PARAMS:
        if p.confidence == "derived":
            assert p.derivation, f"{p.param_id} is derived but has no derivation"


def test_param_ids_unique():
    ids = [p.param_id for p in ALL_PARAMS]
    assert len(ids) == len(set(ids))


def test_blocking_parameters_declare_what_they_block():
    for p in blocking():
        assert p.blocks or p.notes, f"{p.param_id} blocks something but does not say what"


# --------------------------------------------------------------------------
# Stage 2 filament construction (needs the cached 8BQU coordinates)
# --------------------------------------------------------------------------
def _cif():
    p = ROOT / "data" / "external" / "structures" / "8bqu.cif"
    return p if p.exists() else None


def test_8bqu_minimal_rise_screw_is_the_left_handed_one():
    """
    Two axial screws exist in P 3(2) 2 1 (+1/3 c and +2/3 c). The generator must be the
    minimal-rise one; picking the other would double the rise and halve every areal
    density computed downstream.
    """
    if _cif() is None:
        return
    from zona_slex.filament import load_structure, find_axial_screw, minimal_rise_screw
    st = load_structure(str(_cif()))
    ops = find_axial_screw(st)
    assert len(ops) == 2
    gen = minimal_rise_screw(ops)
    assert gen.fold == 3
    assert gen.handedness == "left"
    assert abs(gen.twist_deg - (-120.0)) < 1e-6
    assert abs(gen.rise_A - st.cell.c / 3) < 1e-3


def test_built_filament_rise_matches_cell_constant():
    """The rise realised in the built coordinates must equal c/3 to sub-milliangstrom."""
    if _cif() is None:
        return
    from zona_slex.filament import load_structure, build_filament
    st = load_structure(str(_cif()))
    fil = build_filament(st, n_repeats=1)
    assert fil["n_subunits"] == 3
    predicted = st.cell.c / 3
    assert abs(fil["mean_axial_step_A"] - predicted) < 1e-3
    # every step must be equal, not just the mean
    import numpy as np
    assert np.allclose(fil["axial_steps_A"], predicted, atol=1e-3)


def test_filament_radius_is_physically_plausible():
    """Measured diameter must land in the nanometre range expected of a ZP filament."""
    if _cif() is None:
        return
    from zona_slex.filament import load_structure, build_filament, filament_radius
    st = load_structure(str(_cif()))
    fil = build_filament(st, n_repeats=1)
    rad = filament_radius(fil["coords"])
    d_nm = rad["diameter_p99_A"] / 10.0
    assert 5.0 < d_nm < 25.0, f"implausible filament diameter {d_nm} nm"


def test_filament_rise_parameter_matches_the_arithmetic():
    """The stored 158 A parameter must equal c/3 computed from the stored cell constant."""
    by_id = {p.param_id: p for p in ALL_PARAMS}
    c = by_id["fil.8bqu.cell_c"].value
    rise = by_id["fil.helical_rise"].value
    assert abs(rise - c / 3) < 1e-3





# --------------------------------------------------------------------------
# Stages 2-7 model regressions
# --------------------------------------------------------------------------
def test_zona_shell_volume_and_area():
    """Shell volume must match the closed form, and shrink as the zona thins."""
    from zona_slex.zona_mesh import ZonaShell
    import math
    s = ZonaShell(outer_diameter_um=80.0, thickness_um=6.2)
    expect = (4 / 3) * math.pi * (40.0 ** 3 - 33.8 ** 3)
    assert abs(s.volume_um3 - expect) < 1e-6
    assert s.outer_area_um2 == 4 * math.pi * 40.0 ** 2
    thinner = ZonaShell(outer_diameter_um=80.0, thickness_um=3.0)
    assert thinner.volume_um3 < s.volume_um3


def test_ogston_pore_is_smaller_than_fibre_spacing():
    """
    Guards the formula error that was caught during development: the available-space
    DIAMETER must be smaller than the axis-to-axis fibre spacing, because the spacing
    ignores the fibre's own thickness. Using sqrt(pi/phi) instead of 1/sqrt(phi) inverts
    this and inflates the modelled pore by sqrt(pi).
    """
    from zona_slex.zona_mesh import mesh_sizes_nm
    for phi in (0.02, 0.06, 0.12):
        m = mesh_sizes_nm(5.47, phi)
        assert m["ogston_available_diameter_nm"] < m["fibre_spacing_nm"], phi
        assert m["ogston_available_radius_nm"] > 0


def test_ogston_pore_shrinks_as_density_rises():
    from zona_slex.zona_mesh import mesh_sizes_nm
    a = mesh_sizes_nm(5.47, 0.03)["ogston_available_diameter_nm"]
    b = mesh_sizes_nm(5.47, 0.12)["ogston_available_diameter_nm"]
    assert b < a


def test_zp3_copy_number_order_of_magnitude():
    """17% of 3.5 ng at 83 kDa must land in the few-times-1e9 range."""
    from zona_slex.zona_mesh import type_i_copy_number
    n = type_i_copy_number(3.5, 0.17, 83_000)
    assert 1e9 < n < 1e10


def test_accessible_layer_scales_with_depth():
    """Doubling the contact depth must roughly double the areal density."""
    from zona_slex.zona_mesh import build_model
    m = build_model(total_protein_ng=3.5, type_i_mass_fraction=0.17,
                    type_i_apparent_mw_da=83_000, outer_diameter_um=80.0,
                    thickness_um=6.2, rise_A=157.973, filament_radius_nm=5.47)
    a = m.accessible_layer(25.0)["subunits_per_um2"]
    b = m.accessible_layer(50.0)["subunits_per_um2"]
    assert 1.9 < b / a < 2.1


def test_density_product_is_exactly_the_product():
    from zona_slex.epitope_density import DensityInputs
    d = DensityInputs(500.0, 8.0, 0.5, 2.0, 0.25)
    assert abs(d.epitopes_per_um2 - 500.0 * 8 * 0.5 * 2 * 0.25) < 1e-9


def test_nn_spacing_orders_and_scaling():
    """Random packing gives the smallest spacing; spacing scales as 1/sqrt(density)."""
    from zona_slex.epitope_density import nn_spacing_nm
    n = 2000.0
    hexs, sq, rnd = (nn_spacing_nm(n, k) for k in ("hex", "square", "random"))
    assert rnd < sq < hexs
    assert abs(nn_spacing_nm(4 * n, "hex") - hexs / 2) < 1e-6


def test_contact_area_is_far_below_projected_area():
    """
    The whole point of Stage 5: a rigid plate touches a gently convex head over a cap,
    not over its plan-view area. Using the projected area would overstate
    epitopes-per-contact several-fold.
    """
    from zona_slex.contact_patch import SpermHead
    h = SpermHead(4.2, 2.85, 0.75, 0.55)
    assert h.contact_area_um2(25.0) < h.projected_area_um2 / 3
    assert h.face_radius_of_curvature_um > h.width_um


def test_contact_area_capped_at_acrosomal_area():
    from zona_slex.contact_patch import SpermHead
    h = SpermHead(4.2, 2.85, 0.75, 0.55)
    assert h.contact_area_um2(1e6) == h.acrosomal_projected_area_um2


def test_steric_ceiling_falls_with_longer_tether():
    """A longer tether sweeps a bigger disc, so fewer fit: ceiling ~ 1/tether^2."""
    from zona_slex.adhesion import steric_saturation_density_per_um2
    a = steric_saturation_density_per_um2(1.5)
    b = steric_saturation_density_per_um2(3.0)
    assert b < a
    assert abs(a / b - 4.0) < 0.01


def test_steric_available_fraction_bounds():
    from zona_slex.adhesion import (steric_available_fraction,
                                    steric_saturation_density_per_um2)
    ceil = steric_saturation_density_per_um2(2.7)
    assert steric_available_fraction(1.0, 2.7) > 0.99
    assert steric_available_fraction(ceil * 2, 2.7) == 0.0
    assert 0.0 < steric_available_fraction(ceil / 2, 2.7) < 1.0


def test_occupancy_is_monotonic_and_bounded():
    from zona_slex.adhesion import bond_occupancy
    lo = bond_occupancy(100.0, 1.2e-4, 5.0)
    hi = bond_occupancy(10000.0, 1.2e-4, 5.0)
    assert 0.0 < lo < hi < 1.0


def test_koff_slip_rises_and_catch_dips():
    """Slip bonds weaken monotonically with load; a catch bond must first strengthen."""
    import numpy as np
    from zona_slex.adhesion import koff_bell, koff_catch_slip
    f = np.linspace(0, 60, 61)
    slip = koff_bell(f, 1.0, 0.35)
    assert np.all(np.diff(slip) > 0)
    # genuine catch behaviour requires x_catch > x_slip
    catch = koff_catch_slip(f, 1.0, 0.10, 0.04)
    assert abs(catch[0] - 1.0) < 1e-12
    assert catch.min() < catch[0]           # lifetime rises with load somewhere
    assert catch[-1] > catch[0]             # and falls again at high load
    # and the dip must sit where the analytic peak says it does
    from zona_slex.adhesion import catch_bond_peak_force_pN
    f_star = catch_bond_peak_force_pN(0.10, 0.04)
    assert 10.0 < f_star < 40.0, f_star
    assert abs(f[int(np.argmin(catch))] - f_star) < 2.0
    # x_catch <= x_slip is NOT a catch bond: monotonically increasing, no peak
    import math
    assert math.isnan(catch_bond_peak_force_pN(0.04, 0.10))
    not_catch = koff_catch_slip(f, 1.0, 0.10, 0.35)
    assert np.all(np.diff(not_catch) > 0)


def test_retention_falls_with_shear():
    from zona_slex.adhesion import AdhesionParams, simulate_retention
    p = AdhesionParams(n_sperm=400, seed=1)
    lo = simulate_retention(5000.0, 3000.0, 0.5, p)["retention"]
    hi = simulate_retention(5000.0, 3000.0, 100.0, p)["retention"]
    assert hi < lo


def test_higher_receptor_density_retains_better():
    """The entire discrimination premise: more receptors must mean better retention."""
    from zona_slex.adhesion import AdhesionParams, simulate_retention
    p = AdhesionParams(n_sperm=600, seed=2)
    lo = simulate_retention(5000.0, 800.0, 8.0, p)["retention"]
    hi = simulate_retention(5000.0, 3200.0, 8.0, p)["retention"]
    assert hi > lo


def test_mixing_ratio_round_trips():
    from zona_slex.fabrication import (mixing_ratio, pmol_per_cm2_to_sites_per_um2,
                                       sites_per_um2_to_pmol_per_cm2)
    assert abs(pmol_per_cm2_to_sites_per_um2(1.0) - 6022.14) < 1.0
    assert abs(sites_per_um2_to_pmol_per_cm2(6022.14) - 1.0) < 1e-3
    r = mixing_ratio(3011.0, 1.0)      # half of a 6022 sites/um2 plate
    assert abs(r.biotin_slex_mole_fraction - 0.5) < 1e-3
    assert abs(r.ratio_slex_to_free_biotin - 1.0) < 1e-2
    assert r.feasible


def test_mixing_ratio_flags_infeasible_target():
    from zona_slex.fabrication import mixing_ratio
    r = mixing_ratio(1e6, 1.0)
    assert not r.feasible
    assert "NOT ACHIEVABLE" in r.note


def test_six_densities_span_requested_decades():
    from zona_slex.fabrication import log_spaced_densities
    import math
    d = log_spaced_densities(7000.0, n=6, decades=2.5)
    assert len(d) == 6
    assert abs(math.log10(d[-1] / d[0]) - 2.5) < 1e-9
    assert all(b > a for a, b in zip(d, d[1:]))


def test_rinse_flow_rate_scales_with_shear():
    from zona_slex.fabrication import rinse_protocol
    a = rinse_protocol(1.0)["flow_rate_ul_min"]
    b = rinse_protocol(10.0)["flow_rate_ul_min"]
    assert abs(b / a - 10.0) < 1e-6



# --------------------------------------------------------------------------
# Stage 8 kit specification
# --------------------------------------------------------------------------
def test_coating_series_holds_total_biotin_constant():
    """Only the SLeX:filler ratio may vary; total biotin must stay fixed."""
    from zona_slex.kit import coating_series
    lv = coating_series([76.0, 740.0, 7249.0], 60_000.0, total_biotin_nM=1000.0)
    for x in lv:
        assert abs((x.ligand_nM + x.filler_nM) - 1000.0) < 1e-6
        assert abs((x.ligand_volume_uL_per_mL + x.filler_volume_uL_per_mL) - 100.0) < 1e-6


def test_coating_fraction_is_target_over_saturation():
    from zona_slex.kit import coating_series
    lv = coating_series([6000.0], 60_000.0)[0]
    assert abs(lv.ligand_mole_fraction - 0.1) < 1e-9


def test_coating_rejects_target_above_saturation():
    """A target the surface cannot hold must raise, not silently clip to 100%."""
    from zona_slex.kit import coating_series
    try:
        coating_series([70_000.0], 60_000.0)
    except ValueError as e:
        assert "exceeds" in str(e)
    else:
        raise AssertionError("expected ValueError for an unachievable target")


def test_sialic_acid_amount_scales_with_density_and_area():
    from zona_slex.kit import sialic_acid_fmol
    a = sialic_acid_fmol(1000.0, 1.0)
    assert abs(sialic_acid_fmol(2000.0, 1.0) - 2 * a) < 1e-9
    assert abs(sialic_acid_fmol(1000.0, 3.0) - 3 * a) < 1e-9
    # 1000/um2 over 1 cm2 = 1e11 molecules = 0.166 pmol = 166 fmol
    assert abs(a - 166.1) < 1.0


def test_low_density_is_below_commercial_kit_lod_in_one_well():
    """
    The binding constraint on the whole experiment: the lowest arms are not
    measurable in a single well with a commercial-kit assay.
    """
    from zona_slex.kit import assay_feasibility
    f = assay_feasibility(76.0, 0.24, lod_fmol=57.0)
    assert not f["measurable"]
    g = assay_feasibility(76.0, 18.0, lod_fmol=0.32)
    assert g["measurable"] and g["margin_over_lod"] > 100


def test_area_needed_falls_as_density_rises():
    from zona_slex.kit import area_needed_cm2
    a = area_needed_cm2(76.0, lod_fmol=57.0)
    b = area_needed_cm2(7249.0, lod_fmol=57.0)
    assert b < a
    assert abs(a / b - 7249.0 / 76.0) < 1e-6


def test_flow_uses_the_sticky_slide_factor_not_the_mu_slide_one():
    """Confusing the two factors overstates shear by ~55%."""
    from zona_slex.kit import flow_for_shear, IBIDI_FACTORS
    assert IBIDI_FACTORS["sticky-Slide I 0.2 Luer"] == 330.4
    assert IBIDI_FACTORS["mu-Slide I 0.2 Luer"] == 512.9
    s = flow_for_shear(5.41, fixture="sticky-Slide I 0.2 Luer")
    m = flow_for_shear(5.41, fixture="mu-Slide I 0.2 Luer")
    assert s["flow_mL_min"] > m["flow_mL_min"]
    # tau = eta * factor * Phi
    assert abs(s["tau_dyn_cm2"]
               - s["viscosity_dyn_s_cm2"] * s["factor"] * s["flow_mL_min"]) < 1e-9


def test_flow_scales_linearly_with_shear():
    from zona_slex.kit import flow_for_shear
    a = flow_for_shear(1.0)["flow_mL_min"]
    b = flow_for_shear(10.0)["flow_mL_min"]
    assert abs(b / a - 10.0) < 1e-9


def test_no_capacity_difference_means_no_fragmentation_change():
    """
    The control that decides the project: if receptor capacity and DNA integrity are
    unrelated, perfect sorting by capacity must move the readout by exactly zero.
    """
    from zona_slex.kit import recovered_fragmentation
    r = recovered_fragmentation(16.0, 16.0, 0.129, 0.872)
    assert abs(r["change_pct_points"]) < 1e-9


def test_fragmentation_moves_in_the_expected_direction():
    from zona_slex.kit import recovered_fragmentation
    good = recovered_fragmentation(24.0, 8.0, 0.129, 0.872)
    bad = recovered_fragmentation(8.0, 24.0, 0.129, 0.872)
    assert good["change_pct_points"] < 0      # recovered population is cleaner
    assert bad["change_pct_points"] > 0       # and dirtier in the adverse case
    assert abs(good["change_pct_points"] + bad["change_pct_points"]) < 1e-9


def test_equal_retention_cannot_enrich():
    from zona_slex.kit import recovered_fragmentation
    r = recovered_fragmentation(24.0, 8.0, 0.5, 0.5)
    assert abs(r["change_pct_points"]) < 1e-9
    assert abs(r["enrichment_high_capacity"] - 1.0) < 1e-9


if __name__ == "__main__":
    fns = [v for k, v in sorted(globals().items()) if k.startswith("test_") and callable(v)]
    failed = 0
    for fn in fns:
        try:
            fn()
            print(f"  PASS  {fn.__name__}")
        except AssertionError as e:
            failed += 1
            print(f"  FAIL  {fn.__name__}: {e}")
        except Exception as e:  # noqa: BLE001
            failed += 1
            print(f"  ERROR {fn.__name__}: {type(e).__name__}: {e}")
    print(f"\n{len(fns) - failed}/{len(fns)} passed")
    raise SystemExit(1 if failed else 0)
