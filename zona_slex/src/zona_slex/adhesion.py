"""
Stage 6: stochastic multivalent adhesion under wash shear, and the discrimination map.

What this model is for: to find whether there is a ligand-density window at which sperm
differing in RECEPTOR DENSITY are maximally separated by a wash. That is the project's
novelty claim -- density versus quality discrimination, not density versus capture yield.

What it is NOT: a prediction of absolute retention. The human sperm SLeX receptor is not
established (Pang 2011: "human spermatozoa do not express selectins ... the major
egg-binding protein is very likely a lectin with a binding specificity that overlaps with
the selectins"), so selectin-SLeX kinetics are used as an EXPLICIT PROXY and every absolute
output is labelled uncertain. Only the SHAPE of the response in density and shear, and the
LOCATION of the discrimination ridge, are offered as findings.

Model structure
---------------
1. Pairing. A contact patch of area A sees ligands at density L and receptors at density R.
   The number of receptor-ligand pairs that can physically reach each other is
   A * min(L, R), the smaller side limiting.

2. Bond occupancy. A tethered epitope explores a thin reaction slab of height h, so a 2D
   ligand density maps to an effective local concentration c_eff = L / h (converted to
   molar). Occupancy is then the usual Langmuir form c_eff/(c_eff + Kd). This is where the
   weak monovalent affinity enters: it is weak, but c_eff at native density is high, so
   occupancy is not negligible.

3. Loading. Wall shear stress tau exerts a force on the cell, taken as F = C_d * tau * a^2
   with a the effective hydrodynamic radius (Goldman-type scaling, C_d ~ 32 for a sphere on
   a wall and larger for a flagellated cell, so C_d is swept). The load is shared equally
   among bonds -- an assumption that FLATTERS retention, because real sharing concentrates
   load on the trailing bonds.

4. Rupture. Bell model k_off(F) = k0 * exp(F * x_beta / kT), with an optional, switchable
   CATCH-BOND term, since selectins are known to show catch behaviour (bond lifetime rising
   with load before falling).

5. Retention. Forward Euler Monte Carlo over the wash: bonds break and re-form each step; a
   sperm is retained if it still has at least one bond at the end.

Two populations differ ONLY in receptor density. That single-difference design is itself an
ASSUMPTION, not a measurement: it is assumed that sperm with high DNA fragmentation present
fewer functional SLeX receptors. Nothing in the literature assembled here establishes that
link, and the whole discrimination claim rests on it.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

import numpy as np

KT_PN_NM = 4.141947  # kB*T at 300 K, in pN*nm
AVOGADRO = 6.02214076e23


def effective_concentration_M(ligand_per_um2: float, reaction_height_nm: float) -> float:
    """
    Convert a 2D ligand areal density into the effective molar concentration experienced by
    a receptor whose tether lets it explore a slab of the given height.

    density [1/um2] / height [um] = number per um3; 1 um3 = 1e-15 L.
    """
    h_um = reaction_height_nm * 1e-3
    per_um3 = ligand_per_um2 / h_um
    per_litre = per_um3 / 1e-15
    return per_litre / AVOGADRO


def bond_occupancy(ligand_per_um2: float, kd_M: float, reaction_height_nm: float) -> float:
    c = effective_concentration_M(ligand_per_um2, reaction_height_nm)
    return c / (c + kd_M)


def steric_saturation_density_per_um2(tether_nm: float,
                                      jamming_coverage: float = 0.547) -> float:
    """
    Hard geometric ceiling on the areal density of TETHERED epitopes.

    A tethered epitope is not a point. It sweeps a disc of radius equal to its tether
    length, and two epitopes whose swept discs overlap substantially cannot both be
    presented to a receptor. The ceiling is therefore set by disc packing, not by the
    epitope's own molecular footprint:

        A_swept = pi * tether^2
        L_max   = jamming_coverage / A_swept

    `jamming_coverage` defaults to 0.547, the random sequential adsorption jamming limit
    for discs on a plane -- the right limit for a surface built by random coupling rather
    than by ordered assembly (ordered hexagonal packing would allow 0.907).

    For the measured native tether of ~2.7 nm this gives a ceiling of order 2e4
    epitopes/um2, which turns out to be close to the adhesion model's discrimination
    optimum. That coincidence matters: it means the upper edge of the usable density window
    is set by GEOMETRY, not by adhesion physics, and no amount of surface chemistry gets
    past it.
    """
    a_swept_nm2 = math.pi * tether_nm ** 2
    a_swept_um2 = a_swept_nm2 * 1e-6
    return jamming_coverage / a_swept_um2


def steric_available_fraction(ligand_per_um2: float, tether_nm: float,
                              jamming_coverage: float = 0.547) -> float:
    """
    Fraction of nominal ligands that remain sterically accessible at a given density.

    Linear exclusion up to the jamming ceiling, zero beyond it. Deliberately simple: the
    purpose is to stop the model from rewarding physically impossible densities, not to
    model crowding in detail. Without it the adhesion model predicts that discrimination
    plateaus and never falls, because receptor-limited pairing saturates -- so the
    "optimal density window" the project is looking for would have no upper edge, which is
    an artefact of ignoring that ligands occupy space.
    """
    l_max = steric_saturation_density_per_um2(tether_nm, jamming_coverage)
    if ligand_per_um2 <= 0:
        return 1.0
    return max(0.0, 1.0 - ligand_per_um2 / l_max)


def shear_force_pN(tau_dyn_cm2: float, k_force_pN_per_dyn: float) -> float:
    """
    Hydrodynamic force on an adherent spermatozoon at wall shear stress tau.

    Expressed as a single proportionality constant rather than a sphere formula, because a
    sperm is not a sphere and its drag is dominated by the flagellum, not the head.

    Order-of-magnitude basis for the default. At tau = 0.7 dyn/cm2 (0.07 Pa) in water
    (eta = 1e-3 Pa s) the shear rate is ~70 /s, so the flow speed one micrometre from the
    wall is ~70 um/s. Slender-body drag on a 50 um flagellum of ~0.2 um radius at that
    speed is F ~ 4*pi*eta*L*v / (ln(2L/a) + 0.5) ~ 7 pN, with the head adding a few more.
    That gives roughly 10 pN per dyn/cm2, which is the default. It is swept widely because
    the flagellum's height above the wall, its waveform and its orientation all matter and
    none is pinned down here.

    Using Goldman's sphere-on-wall result for the head alone (C_d = 32.1, a = 1.5 um) gives
    only ~5 pN at 0.7 dyn/cm2 and ignores the flagellum entirely, which understates the
    load by roughly the ratio of flagellar to head drag.
    """
    return k_force_pN_per_dyn * tau_dyn_cm2


def koff_bell(force_pN: np.ndarray | float, k0_s: float, x_beta_nm: float) -> np.ndarray:
    """Slip bond: lifetime falls monotonically with load."""
    return k0_s * np.exp(np.asarray(force_pN) * x_beta_nm / KT_PN_NM)


def koff_catch_slip(force_pN: np.ndarray | float, k0_s: float, x_catch_nm: float,
                    x_slip_nm: float) -> np.ndarray:
    """
    Two-pathway catch-slip bond, normalised so that k_off(0) = k0.

        k_off(F) = k0/2 * [ exp(-F x_catch / kT) + exp(+F x_slip / kT) ]

    Lifetime rises with load while the catch pathway dominates, then falls once the slip
    pathway takes over -- the behaviour reported for selectins. Switchable: Stage 6 runs
    the model with and without it so the effect on the discrimination ridge is visible
    rather than baked in.

    REQUIRES x_catch > x_slip. If x_catch <= x_slip the derivative at F = 0 is
    (x_slip - x_catch)/2kT >= 0 and the function is monotonically increasing: it is then
    an ordinary slip bond with reduced force sensitivity, NOT a catch bond. An earlier
    version of this model defaulted to x_catch = 0.10 nm against a slip compliance of
    0.35 nm and therefore never produced catch behaviour anywhere, while still being
    labelled "catch" in the output -- a regression test now asserts the dip exists.
    """
    f = np.asarray(force_pN, dtype=float)
    return k0_s * 0.5 * (np.exp(-f * x_catch_nm / KT_PN_NM)
                         + np.exp(f * x_slip_nm / KT_PN_NM))


def catch_bond_peak_force_pN(x_catch_nm: float, x_slip_nm: float) -> float:
    """
    Load at which a catch-slip bond's lifetime is longest, i.e. where k_off is minimal.

    Setting dk_off/dF = 0 gives  F* = kT * ln(x_catch / x_slip) / (x_catch + x_slip).

    Returns NaN when x_catch <= x_slip, because there is then no catch regime. Reported so
    that the chosen compliances can be checked against the ~10-30 pN catch maxima measured
    for selectins rather than being accepted blindly.
    """
    if x_catch_nm <= x_slip_nm:
        return float("nan")
    return KT_PN_NM * math.log(x_catch_nm / x_slip_nm) / (x_catch_nm + x_slip_nm)


@dataclass
class AdhesionParams:
    """Stage 6 parameters. Defaults are the selectin proxy; all are swept in the script."""
    kd_M: float = 1.2e-4                 # monovalent SLeX-E-selectin, fluorescence value
    k_off0_s: float = 1.0                # selectin-like unstressed off-rate
    k_on_eff_s: float = 1.0              # effective rebinding rate per free pair
    x_beta_nm: float = 0.35              # slip reactive compliance (slip-only model)
    # Catch-slip model compliances. x_catch MUST exceed x_slip_catch or there is no catch
    # regime at all (see koff_catch_slip). These defaults put the lifetime maximum near
    # 27 pN, inside the ~10-30 pN range measured for selectins.
    x_catch_nm: float = 0.10
    x_slip_catch_nm: float = 0.04
    catch_bond: bool = False             # switchable, per the brief
    reaction_height_nm: float = 5.0      # tether reach (Stage 3: epitope at 1.5-2.8 nm)
    contact_area_um2: float = 1.25       # Stage 5 reference patch
    conformality: float = 0.01           # see note below
    k_force_pN_per_dyn: float = 10.0     # flagellum-dominated drag, see shear_force_pN
    # Per-sperm heterogeneity, as coefficients of variation of log-normal distributions.
    # Without these the model treats a population as a delta function in receptor density,
    # every cell behaves identically, and retention becomes a step function of shear -- so
    # the "discrimination ridge" collapses onto a knife edge at which one population is
    # fully retained and the other fully washed. That is an artefact of zero variance. Real
    # ejaculates are heterogeneous and the two populations OVERLAP, which is precisely why
    # separating them is non-trivial, so the variance is the physics, not a nuisance.
    cv_receptor: float = 0.4             # cell-to-cell spread in receptor density
    cv_contact: float = 0.3              # spread in apposed contact area per cell
    tether_nm: float = 2.7               # Stage 3 measured epitope tether (GS00024)
    steric_crowding: bool = True         # apply the tethered-disc packing ceiling
    wash_seconds: float = 10.0
    dt_s: float = 0.05
    n_sperm: int = 2000
    seed: int = 0

    def koff(self, force_pN):
        if self.catch_bond:
            return koff_catch_slip(force_pN, self.k_off0_s, self.x_catch_nm,
                                   self.x_slip_catch_nm)
        return koff_bell(force_pN, self.k_off0_s, self.x_beta_nm)

    @property
    def catch_peak_force_pN(self) -> float:
        return catch_bond_peak_force_pN(self.x_catch_nm, self.x_slip_catch_nm)


def simulate_retention(ligand_per_um2: float, receptor_per_um2: float,
                       tau_dyn_cm2: float, p: AdhesionParams) -> dict:
    """
    Monte Carlo retention probability for one (ligand density, receptor density, shear).

    Vectorised over sperm: each time step updates all sperm at once, so the whole
    density x shear grid runs on a CPU in seconds.
    """
    rng = np.random.default_rng(p.seed)

    # CONFORMALITY. The geometric contact patch is not molecularly apposed everywhere.
    # A rigid plate and a sperm plasma membrane come within a glycan tether length of each
    # other over only a small fraction of the nominal patch, because of membrane
    # topography, the sperm glycocalyx, and the residual curvature of the head face.
    # Without this factor the model puts ~1000 bonds in the patch, the load per bond falls
    # below a piconewton, k_off becomes insensitive to shear, and the wash loses all
    # leverage -- which is a modelling artefact, not a physical prediction.
    #
    # Per-sperm heterogeneity: receptor density and apposed area both vary cell to cell,
    # drawn log-normal about the population median so the two populations overlap.
    def _lognorm(median: float, cv: float, n: int) -> np.ndarray:
        if cv <= 0:
            return np.full(n, median)
        sigma = np.sqrt(np.log1p(cv ** 2))
        return median * rng.lognormal(mean=0.0, sigma=sigma, size=n)

    r_cell = _lognorm(receptor_per_um2, p.cv_receptor, p.n_sperm)
    a_cell = _lognorm(p.contact_area_um2 * p.conformality, p.cv_contact, p.n_sperm)

    # STERIC CROWDING. Tethered epitopes sweep discs and cannot be packed arbitrarily
    # densely; beyond the jamming ceiling, added ligand is not presentable.
    if p.steric_crowding:
        frac = steric_available_fraction(ligand_per_um2, p.tether_nm)
        ligand_eff = ligand_per_um2 * frac
    else:
        frac = 1.0
        ligand_eff = ligand_per_um2

    n_pairs_cell = np.maximum(1, np.rint(a_cell * np.minimum(ligand_eff, r_cell))
                              ).astype(np.int64)
    occ = bond_occupancy(ligand_eff, p.kd_M, p.reaction_height_nm)

    # initial bonds: each available pair is independently bound
    bonds = rng.binomial(n_pairs_cell, occ).astype(np.int64)
    if ligand_eff <= 0:
        return {"ligand_per_um2": ligand_per_um2, "receptor_per_um2": receptor_per_um2,
                "tau_dyn_cm2": tau_dyn_cm2, "n_pairs_median": 0.0,
                "n_pairs_p05_p95": [0.0, 0.0], "bond_occupancy": 0.0,
                "steric_available_fraction": frac, "ligand_effective_per_um2": 0.0,
                "force_total_pN": shear_force_pN(tau_dyn_cm2, p.k_force_pN_per_dyn),
                "retention": 0.0, "mean_final_bonds": 0.0}

    f_total = shear_force_pN(tau_dyn_cm2, p.k_force_pN_per_dyn)
    n_steps = int(round(p.wash_seconds / p.dt_s))
    alive = bonds > 0
    p_form = (1.0 - np.exp(-p.k_on_eff_s * p.dt_s)) * occ

    for _ in range(n_steps):
        if not np.any(alive):
            break
        nb = np.maximum(bonds, 1)
        f_per_bond = np.where(alive, f_total / nb, 0.0)
        k_off = p.koff(f_per_bond)
        p_break = np.clip(1.0 - np.exp(-k_off * p.dt_s), 0.0, 1.0)
        broken = rng.binomial(np.maximum(bonds, 0), p_break)
        free = np.maximum(n_pairs_cell - bonds, 0)
        formed = rng.binomial(free, min(max(p_form, 0.0), 1.0))
        bonds = np.clip(bonds - broken + formed, 0, n_pairs_cell)
        alive = alive & (bonds > 0)
        bonds = np.where(alive, bonds, 0)

    return {
        "ligand_per_um2": ligand_per_um2,
        "receptor_per_um2": receptor_per_um2,
        "tau_dyn_cm2": tau_dyn_cm2,
        "n_pairs_median": float(np.median(n_pairs_cell)),
        "n_pairs_p05_p95": [float(np.percentile(n_pairs_cell, 5)),
                            float(np.percentile(n_pairs_cell, 95))],
        "bond_occupancy": occ,
        "steric_available_fraction": frac,
        "ligand_effective_per_um2": ligand_eff,
        "force_total_pN": f_total,
        "retention": float(np.mean(alive)),
        "mean_final_bonds": float(np.mean(bonds)),
    }


@dataclass
class DiscriminationMap:
    densities: np.ndarray
    shears: np.ndarray
    retention_high: np.ndarray = field(default=None)
    retention_low: np.ndarray = field(default=None)
    n_sperm: int = 2000

    @property
    def retention_floor(self) -> float:
        """
        Smallest retention a Monte Carlo of n_sperm can resolve: one sperm in n.

        A measured retention of exactly zero means "below resolution", not "zero", so the
        ratio is censored at this floor rather than being allowed to diverge.
        """
        return 1.0 / self.n_sperm

    @property
    def ratio(self) -> np.ndarray:
        """
        Retention ratio, high-receptor over low-receptor, censored at the MC resolution.

        Two degenerate corners are handled explicitly rather than left to produce NaN or
        infinity, both of which would create spurious "ridges" in the map:
          both populations washed off  -> ratio 1 (an empty plate is not discrimination)
          only the low population off  -> ratio computed against the resolution floor,
                                          which is a lower bound on the true ratio
        """
        hi, lo = self.retention_high, self.retention_low
        floor = self.retention_floor
        out = np.ones_like(hi, dtype=float)
        both_dead = (hi <= 0) & (lo <= 0)
        lo_censored = np.where(lo > 0, lo, floor)
        with np.errstate(divide="ignore", invalid="ignore"):
            out = np.where(hi > 0, hi / lo_censored, 1.0)
        out[both_dead] = 1.0
        return out

    def difference(self) -> np.ndarray:
        """
        Retention DIFFERENCE, high minus low.

        Reported alongside the ratio because the ratio is misleading at low absolute
        retention: a 10x ratio between 1% and 0.1% separates almost no cells, whereas a
        0.4 difference between 60% and 20% is a usable sort. An experimenter cares about
        the difference; the ridge is identified on both.
        """
        return self.retention_high - self.retention_low
