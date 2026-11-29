"""
Stage 5: the sperm-head contact patch, and whether a dual-ligand AND-gate is geometrically
feasible.

The key modelling choice: the contact area between a sperm head and a RIGID plate is not
the head's projected area. The head is a flattened spatula whose face is gently convex, so
it touches a plane over a cap whose size is set by the face's local radius of curvature and
by how far the two surfaces approach.

That approach distance is the SAME contact depth that defines the accessible layer in
Stage 2, which makes the two stages consistent rather than independently assumed:

    A_contact(delta) = 2 * pi * R * delta        (spherical-cap contact, capped at the
                                                  acrosomal projected area)

with R the mean radius of curvature of the head face. For an ellipsoid with semi-axes
a >= b >> c, the principal radii at the pole of the c-axis are a^2/c and b^2/c, so the
geometric-mean radius is R = a*b/c. For a human sperm head that puts R at several
micrometres: the face is far flatter than the head is wide, which is why a modest approach
distance still produces a sub-micron-squared contact.

This is a geometric contact model, not a mechanical one. No Hertzian elasticity is claimed:
the zona's kPa-range modulus and the sperm head's own compliance would both enlarge the
real contact area, so these values are LOWER bounds for a rigid plate.
"""
from __future__ import annotations

import itertools
import math
from dataclasses import dataclass


@dataclass(frozen=True)
class SpermHead:
    """Human sperm head as a flattened ellipsoid. Dimensions in micrometres."""
    length_um: float
    width_um: float
    thickness_um: float
    acrosome_fraction: float

    @property
    def semi_a_um(self) -> float:
        return self.length_um / 2.0

    @property
    def semi_b_um(self) -> float:
        return self.width_um / 2.0

    @property
    def semi_c_um(self) -> float:
        return self.thickness_um / 2.0

    @property
    def projected_area_um2(self) -> float:
        """Plan-view area of the flat face: an ellipse."""
        return math.pi * self.semi_a_um * self.semi_b_um

    @property
    def acrosomal_projected_area_um2(self) -> float:
        return self.projected_area_um2 * self.acrosome_fraction

    @property
    def face_radius_of_curvature_um(self) -> float:
        """Geometric mean of the two principal radii at the pole of the flattened axis."""
        return self.semi_a_um * self.semi_b_um / self.semi_c_um

    def contact_area_um2(self, approach_nm: float) -> float:
        """
        Contact area against a rigid plane at the given approach distance, capped at the
        acrosomal projected area (the head cannot present more than its acrosomal face).
        """
        delta_um = approach_nm * 1e-3
        cap = 2.0 * math.pi * self.face_radius_of_curvature_um * delta_um
        return min(cap, self.acrosomal_projected_area_um2)

    @property
    def surface_area_um2(self) -> float:
        """
        Total head surface area, Thomsen's approximation for a general ellipsoid
        (p = 1.6075), accurate to better than ~1% for these axis ratios.
        """
        p = 1.6075
        a, b, c = self.semi_a_um, self.semi_b_um, self.semi_c_um
        return 4.0 * math.pi * (((a * b) ** p + (a * c) ** p + (b * c) ** p) / 3.0) ** (1 / p)


def receptor_areal_density(sites_per_sperm: float, head: SpermHead, *,
                           acrosomal_fraction_of_sites: float | None = None) -> dict:
    """
    Convert a per-sperm receptor count into an areal density on the head.

    If `acrosomal_fraction_of_sites` is given, the acrosomal-cap density is computed
    separately -- which matters, because Kerr et al. 2002 found only ~20% of mouse ZP3
    sites over the acrosomal cap, with ZP2 sites exclusively postacrosomal. A contact
    patch on the apical face therefore does not see all of Bmax.
    """
    total_area = head.surface_area_um2
    out = {
        "sites_per_sperm": sites_per_sperm,
        "head_surface_area_um2": total_area,
        "mean_density_per_um2": sites_per_sperm / total_area,
    }
    if acrosomal_fraction_of_sites is not None:
        # acrosomal cap area: the acrosomal fraction of the whole head surface
        cap_area = total_area * head.acrosome_fraction
        out.update({
            "acrosomal_fraction_of_sites": acrosomal_fraction_of_sites,
            "acrosomal_cap_area_um2": cap_area,
            "acrosomal_density_per_um2": (sites_per_sperm * acrosomal_fraction_of_sites
                                          / cap_area),
        })
    return out


def epitopes_per_contact(ligand_density_per_um2: float, head: SpermHead,
                         approach_nm: float) -> dict:
    """Ligand epitopes inside one contact patch."""
    a = head.contact_area_um2(approach_nm)
    return {
        "approach_nm": approach_nm,
        "contact_area_um2": a,
        "contact_area_is_capped": a >= head.acrosomal_projected_area_um2 - 1e-12,
        "ligand_density_per_um2": ligand_density_per_um2,
        "epitopes_in_contact": ligand_density_per_um2 * a,
    }


def sweep_contact(lengths: tuple[float, ...], widths: tuple[float, ...],
                  thicknesses: tuple[float, ...], acrosome_fractions: tuple[float, ...],
                  approaches_nm: tuple[float, ...]) -> list[dict]:
    rows = []
    for L, W, T, f, d in itertools.product(lengths, widths, thicknesses,
                                           acrosome_fractions, approaches_nm):
        h = SpermHead(L, W, T, f)
        rows.append({
            "length_um": L, "width_um": W, "thickness_um": T, "acrosome_fraction": f,
            "approach_nm": d,
            "projected_area_um2": h.projected_area_um2,
            "acrosomal_projected_area_um2": h.acrosomal_projected_area_um2,
            "face_R_um": h.face_radius_of_curvature_um,
            "surface_area_um2": h.surface_area_um2,
            "contact_area_um2": h.contact_area_um2(d),
        })
    return rows


def dual_ligand_feasibility(*, contact_area_um2: float, total_density_per_um2: float,
                            n_ligand_types: int = 2) -> dict:
    """
    Is a spatially co-displayed dual-ligand AND-gate geometrically feasible in one contact
    patch?

    Two separate questions, and they have different answers:

      LIGAND AVAILABILITY -- can both ligand types be present, in numbers, inside one
          patch? Splitting a given total density between n types divides each type's
          density by n and multiplies its nearest-neighbour spacing by sqrt(n).

      RECEPTOR CO-LOCALISATION -- are the receptors for both ligands present in the SAME
          patch? This is the binding constraint, and it is answered by the sperm's own
          receptor topography rather than by the surface design.
    """
    per_type_density = total_density_per_um2 / n_ligand_types
    per_type_count = per_type_density * contact_area_um2
    spacing_random_nm = (0.5 / math.sqrt(per_type_density)) * 1e3 if per_type_density > 0 \
        else float("inf")
    return {
        "n_ligand_types": n_ligand_types,
        "contact_area_um2": contact_area_um2,
        "total_density_per_um2": total_density_per_um2,
        "per_type_density_per_um2": per_type_density,
        "per_type_count_in_contact": per_type_count,
        "per_type_nn_spacing_random_nm": spacing_random_nm,
        "ligand_availability_feasible": bool(per_type_count >= 10),
        "ligand_availability_note": (
            f"{per_type_count:,.0f} copies of each of {n_ligand_types} ligand types fit in "
            f"a {contact_area_um2:.2f} um2 patch at {per_type_density:,.0f}/um2 each. "
            "Ligand availability is not the limiting factor."),
    }
