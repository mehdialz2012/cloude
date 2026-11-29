"""
Stage 1 regression tests.

These lock down the two places where a silent arithmetic or rule error would corrupt every
downstream density number: the crystallographic screw-axis geometry, and the sequon rule.

Run:  python -m pytest tests/ -q      (or: python tests/test_stage1.py)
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
