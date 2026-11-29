"""
Stage 7: from a target epitope density to a fabricable plate, and the predicted curve.

Contains the biotin mixing arithmetic, which is deliberately kept separate from the
density model, because the conversion from a target surface density to a pipetting recipe
introduces an error the brief warns about explicitly: a NOMINAL MIXING RATIO IS NOT A
MEASURED SURFACE DENSITY. Biotinylated-SLeX and free biotin do not partition onto
streptavidin in the ratio they were mixed in -- they differ in size, diffusivity, steric
footprint and effective affinity, and the plate's capacity is itself a nominal figure from
a spec sheet. Every function here therefore returns the nominal recipe together with the
statement that the achieved density must be measured independently.
"""
from __future__ import annotations

import math
from dataclasses import dataclass

AVOGADRO = 6.02214076e23


def pmol_per_cm2_to_sites_per_um2(capacity_pmol_cm2: float) -> float:
    """
    1 pmol/cm2 = 1e-12 mol/cm2 * 6.022e23 /mol = 6.022e11 sites/cm2, and 1 cm2 = 1e8 um2,
    so 1 pmol/cm2 = 6022 sites/um2.
    """
    return capacity_pmol_cm2 * 1e-12 * AVOGADRO / 1e8


def sites_per_um2_to_pmol_per_cm2(sites_per_um2: float) -> float:
    return sites_per_um2 * 1e8 / AVOGADRO / 1e-12


@dataclass(frozen=True)
class MixRecipe:
    target_epitopes_per_um2: float
    plate_capacity_pmol_cm2: float
    plate_sites_per_um2: float
    biotin_slex_mole_fraction: float
    ratio_slex_to_free_biotin: float
    feasible: bool
    note: str


def mixing_ratio(target_epitopes_per_um2: float, plate_capacity_pmol_cm2: float,
                 *, coupling_efficiency: float = 1.0) -> MixRecipe:
    """
    Nominal mole fraction of biotinylated-SLeX in a biotinylated-SLeX / free-biotin mix
    needed to occupy `target` streptavidin sites per square micrometre.

    `coupling_efficiency` folds in everything that makes the achieved surface fraction
    differ from the mixed fraction. It defaults to 1.0 only so that the pure geometry is
    visible; any real use should set it from a measured calibration, and the returned note
    says so.
    """
    s = pmol_per_cm2_to_sites_per_um2(plate_capacity_pmol_cm2)
    if s <= 0:
        raise ValueError("plate capacity must be positive")
    f_needed = target_epitopes_per_um2 / (s * max(coupling_efficiency, 1e-12))
    feasible = f_needed <= 1.0
    f = min(f_needed, 1.0)
    ratio = (f / (1.0 - f)) if f < 1.0 else math.inf
    if not feasible:
        note = (f"NOT ACHIEVABLE on this plate: the target needs "
                f"{f_needed:.2f} of all streptavidin sites, i.e. more than the plate has. "
                f"Use a higher-capacity plate or lower the target.")
    else:
        note = ("NOMINAL recipe only. The achieved epitope density must be measured "
                "independently (e.g. by radiolabel, fluorescent-SLeX titration or SPR on "
                "a witness surface) before it is reported as a density.")
    return MixRecipe(
        target_epitopes_per_um2=target_epitopes_per_um2,
        plate_capacity_pmol_cm2=plate_capacity_pmol_cm2,
        plate_sites_per_um2=s,
        biotin_slex_mole_fraction=f_needed,
        ratio_slex_to_free_biotin=ratio,
        feasible=feasible, note=note,
    )


def log_spaced_densities(centre: float, n: int = 6, decades: float = 2.5
                         ) -> list[float]:
    """
    n densities, log-spaced, centred on `centre` and spanning `decades` orders of
    magnitude. The brief asks for six spanning 2-3 decades across and around the window,
    so the default straddles the centre symmetrically in log space.
    """
    lo = math.log10(centre) - decades / 2.0
    hi = math.log10(centre) + decades / 2.0
    return [10 ** (lo + (hi - lo) * i / (n - 1)) for i in range(n)]


def rinse_protocol(tau_dyn_cm2: float, *, channel_height_um: float = 100.0,
                   channel_width_mm: float = 1.0,
                   viscosity_pa_s: float = 1.0e-3) -> dict:
    """
    Convert a target wall shear stress into a flow rate for a rectangular channel.

    For a wide rectangular channel (width >> height) in laminar flow,
        tau_wall = 6 * mu * Q / (w * h^2)
    so
        Q = tau_wall * w * h^2 / (6 * mu).

    Returned in microlitres per minute, which is the unit a syringe pump takes.
    """
    tau_pa = tau_dyn_cm2 * 0.1
    w_m = channel_width_mm * 1e-3
    h_m = channel_height_um * 1e-6
    q_m3_s = tau_pa * w_m * h_m ** 2 / (6.0 * viscosity_pa_s)
    q_ul_min = q_m3_s * 1e9 * 60.0
    shear_rate = tau_pa / viscosity_pa_s
    return {
        "target_tau_dyn_cm2": tau_dyn_cm2,
        "channel_height_um": channel_height_um,
        "channel_width_mm": channel_width_mm,
        "viscosity_pa_s": viscosity_pa_s,
        "wall_shear_rate_s-1": shear_rate,
        "flow_rate_ul_min": q_ul_min,
        "formula": "Q = tau * w * h^2 / (6 mu)  [wide rectangular channel, laminar]",
        "caveats": [
            "Assumes a wide channel (w >> h) and fully developed laminar flow; correct "
            "for the aspect ratio if w/h is below about 10.",
            "Viscosity is that of the actual wash medium at the actual temperature, not "
            "water at 20 C. Sperm media with protein supplements are measurably more "
            "viscous, and the shear stress scales linearly with viscosity.",
            "Sperm are motile and self-propelled, so the force on an adherent cell is not "
            "purely hydrodynamic. The model's force term does not include flagellar "
            "thrust, which for a vigorously motile cell is of the same order as the drag "
            "at these shear stresses and acts in a direction the flow does not control.",
        ],
    }
