"""
Stage 2: the zona as a filament mesh, and the ACCESSIBLE LAYER.

This turns the single filament built in `filament.py` into a zona-scale model, and it is
where the brief's VALIDATION GATE 1 is actually tested. The chain of reasoning is kept
deliberately short so that every number can be traced:

    measured zona protein mass
      -> ZP3 (type I) copy number, via the measured ZP3 mass fraction
      -> number of filament repeats (one type-I subunit per repeat)
      -> total filament length, via the 157.973 A rise from PDB 8BQU
      -> filament volume fraction, via the measured filament radius
      -> mesh / pore size, via a random-fibre-network model
      -> subunits per unit volume, and hence per unit AREA in the accessible layer

Three choices in that chain are assumptions rather than measurements, and each is swept:

  1. ONE type-I (ZP3) SUBUNIT PER REPEAT. ZP3 is treated as the limiting component, with
     excess ZP1/ZP2 doing crosslinking rather than extending filaments. This is forced:
     the measured mass fractions (36:47:17) correspond to a type-II : type-I molar ratio
     of roughly 3-4 : 1, which cannot all be accommodated in a 1:1 heteropolymer, so
     total mass would overcount repeats while ZP3 mass does not.
  2. THE MESH-SIZE CONVENTION. Three are computed, not one; they differ by ~2x and the
     GATE comparison states which is used.
  3. THE ACCESSIBLE-LAYER DEPTH. Swept over a range, because "one sperm-head contact
     depth" is not a measured quantity.

Nothing here is species-mixed silently: mouse mass data build the mouse model, and only
the dimensionless VOLUME FRACTION is carried to human, because no per-zona protein mass
exists for human oocytes.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

AVOGADRO = 6.02214076e23
DA_TO_G = 1.0 / AVOGADRO  # grams per dalton


# ---------------------------------------------------------------------------
# Geometry of the zona as a spherical shell
# ---------------------------------------------------------------------------
@dataclass(frozen=True)
class ZonaShell:
    """The zona as a spherical shell. Dimensions in micrometres."""
    outer_diameter_um: float     # oocyte diameter INCLUDING the zona
    thickness_um: float

    @property
    def r_outer_um(self) -> float:
        return self.outer_diameter_um / 2.0

    @property
    def r_inner_um(self) -> float:
        return self.r_outer_um - self.thickness_um

    @property
    def volume_um3(self) -> float:
        return (4.0 / 3.0) * math.pi * (self.r_outer_um ** 3 - self.r_inner_um ** 3)

    @property
    def outer_area_um2(self) -> float:
        return 4.0 * math.pi * self.r_outer_um ** 2

    def shell_volume_to_depth_um3(self, depth_um: float) -> float:
        """Volume of the outermost shell of the given depth -- the accessible layer."""
        r_in = max(self.r_inner_um, self.r_outer_um - depth_um)
        return (4.0 / 3.0) * math.pi * (self.r_outer_um ** 3 - r_in ** 3)


# ---------------------------------------------------------------------------
# Copy number and filament length
# ---------------------------------------------------------------------------
def type_i_copy_number(total_protein_ng: float, type_i_mass_fraction: float,
                       type_i_apparent_mw_da: float) -> float:
    """
    Copies of the type-I subunit (ZP3) per zona, from the measured mass.

    Uses the APPARENT (glycosylated) molecular weight, because the measured mass is total
    glycoprotein mass -- using the polypeptide-only mass would overcount copies by roughly
    the glycan fraction, which for ZP3 is large.
    """
    mass_g = total_protein_ng * 1e-9 * type_i_mass_fraction
    return mass_g / (type_i_apparent_mw_da * DA_TO_G)


def filament_length_um(n_repeats: float, rise_A: float) -> float:
    """Total filament length: one repeat advances the filament by the helical rise."""
    return n_repeats * (rise_A * 1e-4)  # angstrom -> micrometre


# ---------------------------------------------------------------------------
# Volume fraction and mesh size
# ---------------------------------------------------------------------------
def volume_fraction(total_length_um: float, radius_nm: float, shell_volume_um3: float
                    ) -> float:
    """Fraction of the zona volume occupied by filament, modelled as a solid cylinder."""
    a_um = radius_nm * 1e-3
    return (math.pi * a_um ** 2 * total_length_um) / shell_volume_um3


def mesh_sizes_nm(radius_nm: float, phi: float) -> dict[str, float]:
    """
    Characteristic mesh dimensions of a random fibre network at volume fraction phi.

    Two conventions, because the literature is not consistent about what "pore size" means
    and they differ by about 2x:

      ogston_available_radius -- from Ogston (1958), "The spaces in a uniform random
          suspension of fibres", Trans. Faraday Soc. 54:1754. The fraction of space
          available to a spherical probe of radius r_s among fibres of radius a at volume
          fraction phi is

              f = exp[ -phi (1 + r_s/a)^2 ]

          Setting f = 1/e gives the characteristic available-space radius

              r_s = a (1/sqrt(phi) - 1)

          This is the right quantity for a particle-exclusion question. NOTE the 1/sqrt(phi):
          an earlier version of this function used sqrt(pi/phi), which inflates the pore by
          ~sqrt(pi) and wrongly pushed GATE 1(b) out of its passing band.
      ogston_available_diameter -- twice the above: the largest probe DIAMETER that fits
          locally, which is what a nanosphere-exclusion experiment reports.
      fibre_spacing -- a*sqrt(pi/phi), equivalently 1/sqrt(L_v) for fibre length density
          L_v = phi/(pi a^2). Centre-to-centre spacing of neighbouring fibre axes. It is
          larger than the available-space diameter, as it must be, since it measures
          axis-to-axis distance and ignores the fibre's own thickness.

    Caveat that matters for GATE 1(b): these are LOCAL mean values. A particle must find a
    connected path, and percolation through a random network is limited by the narrowest
    constriction along it, so the diameter a particle can actually traverse is smaller
    than the local mean. These values are therefore upper bounds on permeability.
    """
    if phi <= 0:
        return {k: float("inf") for k in
                ("ogston_available_radius_nm", "ogston_available_diameter_nm",
                 "fibre_spacing_nm")}
    r_avail = radius_nm * (1.0 / math.sqrt(phi) - 1.0)
    return {
        "ogston_available_radius_nm": r_avail,
        "ogston_available_diameter_nm": 2.0 * r_avail,
        "fibre_spacing_nm": radius_nm * math.sqrt(math.pi / phi),
    }


# ---------------------------------------------------------------------------
# The accessible layer
# ---------------------------------------------------------------------------
@dataclass
class ZonaModel:
    """A complete zona-scale model instance, with everything derived on construction."""
    shell: ZonaShell
    n_type_i_copies: float
    rise_A: float
    filament_radius_nm: float
    species: str = ""
    phi: float = field(init=False)
    total_filament_length_um: float = field(init=False)
    subunits_per_um3: float = field(init=False)
    mesh: dict[str, float] = field(init=False)

    def __post_init__(self) -> None:
        self.total_filament_length_um = filament_length_um(self.n_type_i_copies, self.rise_A)
        self.phi = volume_fraction(self.total_filament_length_um,
                                   self.filament_radius_nm, self.shell.volume_um3)
        self.subunits_per_um3 = self.n_type_i_copies / self.shell.volume_um3
        self.mesh = mesh_sizes_nm(self.filament_radius_nm, self.phi)

    def accessible_layer(self, depth_nm: float) -> dict[str, float]:
        """
        Subunits in the outermost layer of the given depth, expressed per unit of OUTER
        SURFACE AREA. This is the structural areal density the brief asks for, and it is
        the quantity that later gets projected onto a plane in Stage 4.

        Only the outer shell is counted: epitopes deeper than one contact depth are inside
        the 3D mesh and cannot be reached by a sperm head, so counting them would inflate
        the density -- explicitly forbidden by the brief.
        """
        depth_um = depth_nm * 1e-3
        vol = self.shell.shell_volume_to_depth_um3(depth_um)
        n = self.subunits_per_um3 * vol
        per_area = n / self.shell.outer_area_um2
        # Equivalent nearest-neighbour spacing for that areal density, assuming the two
        # limiting 2D packings. Real spacing lies between them.
        sq = 1.0 / math.sqrt(per_area) * 1e3 if per_area > 0 else float("inf")
        hexp = math.sqrt(2.0 / (math.sqrt(3.0) * per_area)) * 1e3 if per_area > 0 else float("inf")
        return {
            "depth_nm": depth_nm,
            "layer_volume_um3": vol,
            "n_subunits_in_layer": n,
            "subunits_per_um2": per_area,
            "nn_spacing_square_nm": sq,
            "nn_spacing_hex_nm": hexp,
        }


def build_model(*, total_protein_ng: float, type_i_mass_fraction: float,
                type_i_apparent_mw_da: float, outer_diameter_um: float,
                thickness_um: float, rise_A: float, filament_radius_nm: float,
                species: str = "") -> ZonaModel:
    shell = ZonaShell(outer_diameter_um=outer_diameter_um, thickness_um=thickness_um)
    n = type_i_copy_number(total_protein_ng, type_i_mass_fraction, type_i_apparent_mw_da)
    return ZonaModel(shell=shell, n_type_i_copies=n, rise_A=rise_A,
                     filament_radius_nm=filament_radius_nm, species=species)


def build_model_from_volume_fraction(*, phi: float, outer_diameter_um: float,
                                     thickness_um: float, rise_A: float,
                                     filament_radius_nm: float, species: str = ""
                                     ) -> ZonaModel:
    """
    Build a model from a TRANSFERRED volume fraction rather than from a measured mass.

    Needed for human, where no per-zona protein mass exists. The volume fraction is
    dimensionless and is the only quantity in this chain that can be carried across
    species with a straight face; absolute mass and copy number cannot.
    """
    shell = ZonaShell(outer_diameter_um=outer_diameter_um, thickness_um=thickness_um)
    a_um = filament_radius_nm * 1e-3
    total_length_um = phi * shell.volume_um3 / (math.pi * a_um ** 2)
    n_repeats = total_length_um / (rise_A * 1e-4)
    return ZonaModel(shell=shell, n_type_i_copies=n_repeats, rise_A=rise_A,
                     filament_radius_nm=filament_radius_nm, species=species)
