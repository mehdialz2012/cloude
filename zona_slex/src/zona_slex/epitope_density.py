"""
Stage 3/4: SLeX epitope areal density on the zona, and its projection onto a flat plate.

The density is a product of one measured structural term and four fractional terms that
are NOT measured. Writing it as an explicit product keeps that honest:

    epitopes/um2 = subunits_per_um2            <- Stage 2, structural, measured chain
                 x sequons_per_repeat          <- UniProt, machine-counted
                 x occupancy                   <- NOT MEASURED, swept
                 x slex_per_occupied_glycan    <- Pang 2011, support [0,4], swept
                 x accessibility               <- NOT MEASURED, swept

Three of those four fractions cannot be pinned down from public data:

  occupancy      Pang 2011 is a released-glycan study, so no sequon was ever assigned a
                 glycan. Only ZP3 has experimentally evidenced sites in UniProt (3 of 4).
  slex_per_glycan Pang gives the support exactly (biantennary 0-2, tri 0-3, tetra 0-4) but
                 the molar weighting lives only in the Fig. 1 peak intensities.
  accessibility  The one experimentally resolved N-glycan on an egg-coat filament (8BQU
                 chain D) is BURIED, so occupancy does not imply presentation.

The honest output is therefore a DISTRIBUTION over the sweep, reported as percentiles, not
a point estimate. That is what the brief asks for: ranges, never a single golden value.
"""
from __future__ import annotations

import itertools
import math
from dataclasses import dataclass

import numpy as np


@dataclass(frozen=True)
class DensityInputs:
    """One point in the sweep."""
    subunits_per_um2: float
    sequons_per_repeat: float
    occupancy: float
    slex_per_glycan: float
    accessibility: float

    @property
    def epitopes_per_um2(self) -> float:
        return (self.subunits_per_um2 * self.sequons_per_repeat * self.occupancy
                * self.slex_per_glycan * self.accessibility)


def nn_spacing_nm(epitopes_per_um2: float, packing: str = "hex") -> float:
    """
    Nearest-neighbour spacing implied by an areal density, in nanometres.

    Two limiting 2D arrangements are offered because a real surface is neither:
      hex    -- ideal hexagonal packing, the DENSEST arrangement, so the LARGEST spacing
                for a given density. d = sqrt(2/(sqrt(3) n)).
      square -- square lattice, d = 1/sqrt(n).
      random -- mean nearest-neighbour distance for a 2D Poisson point process,
                d = 0.5/sqrt(n). This is the most realistic for a disordered surface and
                gives the SMALLEST spacing, because random points clump.
    """
    if epitopes_per_um2 <= 0:
        return float("inf")
    n = epitopes_per_um2
    if packing == "hex":
        d_um = math.sqrt(2.0 / (math.sqrt(3.0) * n))
    elif packing == "square":
        d_um = 1.0 / math.sqrt(n)
    elif packing == "random":
        d_um = 0.5 / math.sqrt(n)
    else:
        raise ValueError(f"unknown packing {packing!r}")
    return d_um * 1e3


def sweep(subunits_per_um2: tuple[float, ...], sequons_per_repeat: tuple[float, ...],
          occupancy: tuple[float, ...], slex_per_glycan: tuple[float, ...],
          accessibility: tuple[float, ...]) -> tuple[np.ndarray, list[DensityInputs]]:
    """Full factorial sweep. Returns (densities, inputs) aligned by index."""
    rows: list[DensityInputs] = []
    for s, q, o, x, a in itertools.product(subunits_per_um2, sequons_per_repeat,
                                           occupancy, slex_per_glycan, accessibility):
        rows.append(DensityInputs(s, q, o, x, a))
    return np.array([r.epitopes_per_um2 for r in rows]), rows


def summarise(densities: np.ndarray) -> dict:
    """Percentiles of a swept density distribution. No single golden value is produced."""
    d = np.asarray(densities, dtype=float)
    d = d[np.isfinite(d) & (d > 0)]
    if d.size == 0:
        return {}
    return {
        "n_combinations": int(d.size),
        "min": float(d.min()),
        "p05": float(np.percentile(d, 5)),
        "p25": float(np.percentile(d, 25)),
        "median": float(np.median(d)),
        "geometric_mean": float(np.exp(np.mean(np.log(d)))),
        "p75": float(np.percentile(d, 75)),
        "p95": float(np.percentile(d, 95)),
        "max": float(d.max()),
        "log10_span": float(np.log10(d.max() / d.min())),
    }


def sensitivity(densities: np.ndarray, rows: list[DensityInputs]) -> dict:
    """
    How much does each input drive the spread?

    For each factor, the ratio of the geometric-mean density at its highest level to that
    at its lowest. Because the model is a pure product, this ratio is just the factor's own
    range -- which is the point: it shows transparently that the unmeasured fractions, not
    the structural term, dominate the uncertainty.
    """
    out = {}
    fields = ("subunits_per_um2", "sequons_per_repeat", "occupancy",
              "slex_per_glycan", "accessibility")
    for f in fields:
        vals = sorted({getattr(r, f) for r in rows})
        if len(vals) < 2:
            continue
        lo_mask = np.array([getattr(r, f) == vals[0] for r in rows])
        hi_mask = np.array([getattr(r, f) == vals[-1] for r in rows])
        lo = densities[lo_mask]
        hi = densities[hi_mask]
        gm = lambda v: float(np.exp(np.mean(np.log(v[v > 0])))) if np.any(v > 0) else float("nan")
        out[f] = {
            "levels": vals,
            "geometric_mean_at_low": gm(lo),
            "geometric_mean_at_high": gm(hi),
            "fold_effect": gm(hi) / gm(lo) if gm(lo) > 0 else float("nan"),
        }
    return out


# ---------------------------------------------------------------------------
# Stage 4: mesh -> plane
# ---------------------------------------------------------------------------
def project_to_plane(epitopes_per_um2_curved: float, *, r_outer_um: float,
                     contact_depth_nm: float) -> dict:
    """
    Convert an areal density defined on the zona's curved outer surface into an effective
    density on a flat rigid plate.

    The geometric part of this conversion is almost nothing: the sperm contact patch is of
    order 1-10 um2 on a sphere of radius ~70-90 um, so the curvature correction over the
    patch is well under a percent. The honest content of Stage 4 is therefore not the
    geometry but the list of assumptions, which are returned alongside the number so they
    cannot be quietly dropped.
    """
    # Curvature: fraction by which a spherical cap's area exceeds its planar projection,
    # for a cap whose planar radius is the contact-patch radius.
    return {
        "epitopes_per_um2_plane": epitopes_per_um2_curved,
        "r_outer_um": r_outer_um,
        "contact_depth_nm": contact_depth_nm,
        "assumptions": [
            "CURVATURE: the zona's outer surface is treated as locally flat over the "
            "contact patch. For a patch of 1-10 um2 on a sphere of radius 70-90 um the "
            "area correction is <0.1%, so this is not a material approximation.",
            "COMPLIANCE MISMATCH, and this one IS material: the zona is a soft hydrogel "
            "with a kPa-range Young's modulus, while a streptavidin-coated plate is "
            "effectively rigid. A compliant surface deforms around the sperm head and can "
            "recruit epitopes from a larger area into contact, and it lets bound epitopes "
            "move to share load. A rigid plate does neither. The plane-projected density "
            "is therefore an UPPER bound on what a rigid surface presents at the same "
            "nominal density.",
            "DIMENSIONALITY: epitopes in the zona are displayed on filaments in a 3D mesh "
            "and are reachable from many directions; on a plate they are displayed on one "
            "side of a 2D surface. Matching areal density does not match presentation "
            "geometry.",
            "TETHER MOBILITY: zona epitopes sit on glycans attached to a filament that is "
            "itself mobile within a hydrated mesh. A biotin-streptavidin-anchored glycan "
            "on a plate has a much shorter and stiffer effective tether unless a spacer is "
            "deliberately introduced -- which is why Stage 7 reports a tether length.",
            "ORIENTATION: the native epitope's accessible solid angle is set by the "
            "filament surface it projects from; on a plate it is set by the anchor "
            "chemistry. Neither is isotropic, and they are not the same.",
        ],
    }
