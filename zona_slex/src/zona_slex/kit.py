"""
Stage 8: laboratory prototype specification -- the kit.

Converts the Stage 7 density targets into something that can be ordered, coated, measured
and washed. Four pieces of arithmetic, each kept separate because each has a different
failure mode:

  1. COATING SERIES. How much ligand goes into each coating solution.
  2. ASSAY FEASIBILITY. Whether the resulting surface carries enough sialic acid to be
     measurable at all. This is the step that decides whether the low-density arms of the
     experiment are real or imaginary.
  3. FLOW CONVERSION. Target wall shear stress -> pump flow rate, using the fixture
     manufacturer's own channel factor rather than a textbook slot formula.
  4. DONOR-PILOT PROPAGATION. How a retention difference between two populations shows up
     as a change in measured DNA fragmentation.

The central design decision: the plate's biotin binding capacity is NOT used as an input.
SCHOTT publishes no numeric capacity for the NEXTERION streptavidin (HS) coating -- the
datasheet says only "very high binding capacity" -- and residual streptavidin valency after
surface immobilisation is substrate-dependent anyway. So the capacity is MEASURED on a
sacrificial saturated floor and the series is set as a fraction of that measurement. This
turns an unobtainable catalogue number into a calibration step, and it is why nothing here
reports a nominal mixing ratio as if it were a surface density.
"""
from __future__ import annotations

import math
from dataclasses import dataclass

AVOGADRO = 6.02214076e23


# ---------------------------------------------------------------------------
# 1. Coating series
# ---------------------------------------------------------------------------
@dataclass(frozen=True)
class CoatingLevel:
    level: int
    target_per_um2: float
    ligand_mole_fraction: float
    ligand_nM: float
    filler_nM: float
    ligand_volume_uL_per_mL: float
    filler_volume_uL_per_mL: float
    buffer_volume_uL_per_mL: float


def coating_series(targets: list[float], saturated_density_per_um2: float,
                   *, total_biotin_nM: float = 1000.0,
                   stock_uM: float = 10.0, final_volume_mL: float = 1.0
                   ) -> list[CoatingLevel]:
    """
    Build the coating series at FIXED TOTAL biotin concentration, varying only the
    SLeX:filler ratio.

    Holding total biotin constant matters: it keeps total streptavidin occupancy and
    therefore surface charge, wettability and non-specific binding approximately constant
    across the series, so that the only deliberate variable between arms is the fraction of
    occupied sites that carry SLeX. A series that varied total biotin instead would confound
    ligand density with surface chemistry.

    `saturated_density_per_um2` is the MEASURED density of a sacrificial floor coated with
    100% SLeX-biotin at saturating concentration -- not a catalogue capacity.
    """
    out: list[CoatingLevel] = []
    total_pmol = total_biotin_nM * 1e-9 * final_volume_mL * 1e-3 * 1e12  # pmol in the well
    stock_nM = stock_uM * 1000.0
    for i, t in enumerate(targets):
        f = t / saturated_density_per_um2
        if f > 1.0:
            raise ValueError(f"level {i+1}: target {t:,.0f}/um2 exceeds the measured "
                             f"saturated density {saturated_density_per_um2:,.0f}/um2")
        lig_nM = total_biotin_nM * f
        fil_nM = total_biotin_nM * (1.0 - f)
        # volumes of 10 uM stocks needed to reach those concentrations in final_volume
        v_lig = lig_nM / stock_nM * final_volume_mL * 1000.0
        v_fil = fil_nM / stock_nM * final_volume_mL * 1000.0
        out.append(CoatingLevel(
            level=i + 1, target_per_um2=t, ligand_mole_fraction=f,
            ligand_nM=lig_nM, filler_nM=fil_nM,
            ligand_volume_uL_per_mL=v_lig, filler_volume_uL_per_mL=v_fil,
            buffer_volume_uL_per_mL=final_volume_mL * 1000.0 - v_lig - v_fil,
        ))
    _ = total_pmol
    return out


# ---------------------------------------------------------------------------
# 2. Assay feasibility
# ---------------------------------------------------------------------------
def sialic_acid_fmol(density_per_um2: float, area_cm2: float,
                     neu5ac_per_motif: int = 1) -> float:
    """
    Sialic acid released from a coated area, in femtomoles.

    Each SLeX motif carries exactly one Neu5Ac, so releasing and quantifying Neu5Ac counts
    motifs directly. 1 cm2 = 1e8 um2.
    """
    molecules = density_per_um2 * area_cm2 * 1e8 * neu5ac_per_motif
    return molecules / AVOGADRO * 1e15


def assay_feasibility(density_per_um2: float, area_cm2: float, *,
                      lod_fmol: float, recovery: float = 0.5,
                      injected_fraction: float = 1.0) -> dict:
    """
    Is a given coating density measurable by sialic-acid release?

    `recovery` is the fraction surviving hydrolysis, derivatisation and clean-up;
    `injected_fraction` the share of the extract actually put on column. Both default to
    values that are optimistic-but-not-absurd, and both are reported so the margin is
    visible rather than buried.
    """
    on_surface = sialic_acid_fmol(density_per_um2, area_cm2)
    on_column = on_surface * recovery * injected_fraction
    return {
        "density_per_um2": density_per_um2,
        "area_cm2": area_cm2,
        "fmol_on_surface": on_surface,
        "fmol_on_column": on_column,
        "lod_fmol": lod_fmol,
        "margin_over_lod": on_column / lod_fmol if lod_fmol > 0 else math.inf,
        "measurable": on_column >= lod_fmol,
    }


def area_needed_cm2(density_per_um2: float, *, lod_fmol: float,
                    margin: float = 10.0, recovery: float = 0.5,
                    injected_fraction: float = 1.0) -> float:
    """Coated area required to put `margin` x LOD on column at a given density."""
    per_cm2 = sialic_acid_fmol(density_per_um2, 1.0) * recovery * injected_fraction
    return (lod_fmol * margin) / per_cm2 if per_cm2 > 0 else math.inf


# ---------------------------------------------------------------------------
# 3. Flow conversion
# ---------------------------------------------------------------------------
# ibidi channel factors: tau [dyn/cm2] = eta [dyn s/cm2] * factor * Phi [mL/min].
# The sticky-Slide and the mu-Slide of the same nominal height have DIFFERENT factors
# because the adhesive tape adds channel height; using the mu-Slide factor on a
# sticky-Slide overstates shear by ~55%.
IBIDI_FACTORS = {
    "sticky-Slide I 0.2 Luer": 330.4,
    "mu-Slide I 0.2 Luer": 512.9,
}
VISCOSITY_DYN_S_CM2 = {
    "water 22 C": 0.01,
    "medium 37 C": 0.0072,
}


def flow_for_shear(tau_dyn_cm2: float, *, fixture: str = "sticky-Slide I 0.2 Luer",
                   medium: str = "medium 37 C") -> dict:
    """Pump flow rate needed to reach a target wall shear stress in a named fixture."""
    factor = IBIDI_FACTORS[fixture]
    eta = VISCOSITY_DYN_S_CM2[medium]
    phi_ml_min = tau_dyn_cm2 / (eta * factor)
    return {
        "tau_dyn_cm2": tau_dyn_cm2, "fixture": fixture, "factor": factor,
        "medium": medium, "viscosity_dyn_s_cm2": eta,
        "flow_mL_min": phi_ml_min, "flow_uL_min": phi_ml_min * 1000.0,
        "formula": "tau = eta * factor * Phi  (manufacturer channel factor)",
    }


# ---------------------------------------------------------------------------
# 4. Donor-pilot propagation
# ---------------------------------------------------------------------------
def recovered_fragmentation(frag_low_pct: float, frag_high_pct: float,
                            retention_low: float, retention_high: float,
                            *, fraction_high: float = 0.5) -> dict:
    """
    DNA fragmentation of the RECOVERED population, given each sub-population's
    fragmentation and the surface's retention of each.

    This is the step that decides whether the whole design does anything useful, and it is
    where a retention difference can quietly produce no fragmentation change at all. If the
    two sub-populations happen to have the same fragmentation, perfect sorting by receptor
    density moves the readout not at all. The experiment therefore tests the ASSUMED link
    between receptor density and DNA integrity, not merely the surface.
    """
    f_hi = fraction_high
    f_lo = 1.0 - fraction_high
    n_hi = f_hi * retention_high
    n_lo = f_lo * retention_low
    total = n_hi + n_lo
    if total <= 0:
        return {"recovered_fragmentation_pct": float("nan"), "total_retained": 0.0}
    rec = (n_hi * frag_high_pct + n_lo * frag_low_pct) / total
    input_frag = f_hi * frag_high_pct + f_lo * frag_low_pct
    return {
        "input_fragmentation_pct": input_frag,
        "recovered_fragmentation_pct": rec,
        "change_pct_points": rec - input_frag,
        "retained_fraction_of_input": total,
        "enrichment_high_capacity": (n_hi / total) / f_hi if f_hi > 0 else float("nan"),
    }
