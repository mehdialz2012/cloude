"""
Manual extraction of the human-ZP glycomics data from Pang et al., Science 2011, 333:1761
(doi:10.1126/science.1207438, PMID 21852454).

Provenance note. This paper is paywalled and has no PMC record, so nothing here could be
retrieved programmatically; the values below were read from the PDF supplied by the user and
each carries a locator into that document. The brief anticipated exactly this and asked for
such values to be recorded as lower-confidence inputs.

What IS available: the paper's own main text states the N-glycan family structure, the
m/z of every assigned species, how many sialyl-Lewis-x (SLeX) antennae each carries, the
O-glycan core types, the sulfation result, and the inhibition concentrations. Those are
direct quotations and are treated as `primary_verbatim`.

What is NOT available: the Supporting Online Material (Materials and Methods, Figs S1-S10,
Table S1) is a separate file and was not supplied. Consequently:

  * there are still NO per-sequon occupancy assignments -- the paper is a released-glycan
    glycomics study (PNGase F / reductive elimination on tryptic digests of pooled ZP), so
    it never assigned glycans to individual Asn positions in the first place; and
  * the MOLAR ABUNDANCE of each glycan is only in the Fig. 1 peak intensities, which
    cannot be read off reliably from the printed spectrum.

So this module supplies the SLeX multiplicity PER GLYCAN, not epitopes per sequon and not
a molar distribution. Stage 3 must still sweep occupancy and abundance.
"""
from __future__ import annotations

from dataclasses import dataclass

CITATION = "Pang et al., Science 2011, 333:1761-1764"
DOI = "10.1126/science.1207438"
PMID = 21852454


@dataclass(frozen=True)
class GlycanSpecies:
    """One assigned N-glycan species from the Fig. 1 MALDI-TOF fingerprint."""
    family: str            # biantennary | triantennary | tetraantennary
    n_slex_antennae: int   # SLeX antennae carried by this species
    mz: tuple[float, ...]  # m/z value(s) quoted for this species
    has_extended_slex_lex: bool = False  # carries the SLeX-Lewis-x extended antenna
    note: str = ""


# ---------------------------------------------------------------------------
# N-glycan families. All quoted verbatim from p.1762 col.1:
#   "biantennary glycans carried zero, one, or two sialyl-Lewis-x antennae
#    [m/z 2966.6, 3140.7/3589.9/3764.0, and 3314.8/3764.0/3938.1, respectively];
#    triantennary glycans carried zero, one, two, or three ... (m/z 3777.1, 3951.2,
#    4125.2/4574.8/4748.6, and 4299.3/4748.6/4922.6, respectively); and tetra-antennary
#    glycans carried zero, one, two, three, or four ... [m/z 4587.5, 4761.6,
#    4935.8/5384.9/5559.0, 5109.4/5559.0/5733.1 (major portion), and 5733.1
#    (minor portion), respectively]."
#
# The three core-fucosylated families (Fig. 1 yellow/green/pink) are genuine ZP. A fourth,
# non-core-fucosylated and a2-6 sialylated family was assigned to follicular-fluid
# contamination and is EXCLUDED here -- counting it would dilute the SLeX fraction.
# ---------------------------------------------------------------------------
N_GLYCANS: list[GlycanSpecies] = [
    GlycanSpecies("biantennary", 0, (2966.6,)),
    GlycanSpecies("biantennary", 1, (3140.7, 3589.9, 3764.0)),
    GlycanSpecies("biantennary", 2, (3314.8, 3764.0, 3938.1)),
    GlycanSpecies("triantennary", 0, (3777.1,)),
    GlycanSpecies("triantennary", 1, (3951.2,)),
    GlycanSpecies("triantennary", 2, (4125.2, 4574.8, 4748.6)),
    GlycanSpecies("triantennary", 3, (4299.3, 4748.6, 4922.6)),
    GlycanSpecies("tetraantennary", 0, (4587.5,)),
    GlycanSpecies("tetraantennary", 1, (4761.6,)),
    GlycanSpecies("tetraantennary", 2, (4935.8, 5384.9, 5559.0)),
    GlycanSpecies("tetraantennary", 3, (5109.4, 5559.0, 5733.1), note="major portion of 5733.1"),
    GlycanSpecies("tetraantennary", 4, (5733.1,), note="minor portion of 5733.1"),
]

# "An extended sialyl-Lewis-x-Lewis-x antenna, and/or its monofucosylated counterpart ...
#  was additionally found in seven other members of the sialyl-Lewis-x-containing families
#  (Fig. 1, m/z 3589.9, 3764.0, 3938.1, 4574.8, 4748.6, 5384.9, and 5559.0)." (p.1763 col.1)
EXTENDED_ANTENNA_MZ = (3589.9, 3764.0, 3938.1, 4574.8, 4748.6, 5384.9, 5559.0, 5733.0)

# The extended antenna sequence, p.1762 col.2:
#   "NeuAca2-3Galb1-4(Fuca1-3)GlcNAcb1-3Galb1-4(Fuca1-3)GlcNAc"
# Geometrically important: the Lewis-x is INTERNAL, so an extended antenna still presents
# ONE terminal SLeX -- it lengthens the tether, it does not add an epitope.
EXTENDED_ANTENNA_IUPAC = ("NeuAc(a2-3)Gal(b1-4)[Fuc(a1-3)]GlcNAc(b1-3)"
                          "Gal(b1-4)[Fuc(a1-3)]GlcNAc")
EXTENDED_ANTENNA_ADDS_EPITOPE = False

# ---------------------------------------------------------------------------
# Verbatim statements that constrain the model. Each has a page/column locator.
# ---------------------------------------------------------------------------
STATEMENTS: dict[str, dict[str, str]] = {
    "slex_is_dominant": {
        "quote": "sialyl-Lewis-x is the dominant antenna sequence",
        "locator": "p.1761 col.2",
    },
    "slex_density_vs_somatic": {
        "quote": ("This epitope is present at densities that are at least two orders of "
                  "magnitude higher than levels of selectin-ligand expressed on somatic "
                  "cells"),
        "locator": "p.1761 col.2 (their ref. 11 = Babu et al., Glycoconj. J. 26, 975 (2009))",
    },
    "somatic_comparator": {
        "quote": ("fewer than 1% of the N-glycans carry sialyl-Lewis-x and none has been "
                  "found to carry more than one sialyl-Lewis-x antenna"),
        "locator": "p.1763 col.1 -- this describes SOMATIC cells, NOT the ZP",
    },
    "o_glycan_cores": {
        "quote": ("A limited number of core 1 and core 2 O-glycans were observed (fig. S4), "
                  "the latter carrying a single sialyl-Lewis-x epitope"),
        "locator": "p.1763 col.1",
    },
    "n_glycan_sulfation": {
        "quote": "Only trace levels of sulfated N-glycans were observed",
        "locator": "p.1763 col.1",
    },
    "o_glycan_sulfation": {
        "quote": ("No sulfated O-glycans were detected in the MS experiments ... "
                  "[MECA-79] No immunoreactivity was observed"),
        "locator": "p.1763 col.1",
    },
    "other_antigens_below_1pct": {
        "quote": ("only the sialyl-Lewis-x antigen is expressed at physicochemically "
                  "confirmable levels on ZP ... other antigens must be substantially less "
                  "than 1% of the glycome"),
        "locator": "p.1764 col.1",
    },
    "contaminant_family": {
        "quote": ("we concluded that this fourth glycan family was largely derived from the "
                  "follicular fluid constituents that copurify with ZP"),
        "locator": "p.1762 col.3 / p.1763 col.1",
    },
    "receptor_not_a_selectin": {
        "quote": ("Because human spermatozoa do not express selectins, the major egg-binding "
                  "protein is very likely a lectin with a binding specificity that overlaps "
                  "with the selectins"),
        "locator": "p.1764 col.2 -- the basis for using selectin kinetics only as a PROXY",
    },
    "sperm_head_localisation": {
        "quote": ("Fluorescently labeled sialyl-Lewis-x-BSA was bound to the head of "
                  "capacitated spermatozoa but not to the hemizona"),
        "locator": "p.1763 col.2 (Fig. 4B)",
    },
    "sample": {
        "quote": "ZP from 195 unfertilized human oocytes was isolated for glycan sequencing",
        "locator": "p.1761 col.3",
    },
    "zp_abundance_order": {
        "quote": ("Human ZP4 was identified as the top hit in the Mascot search ... ZP1, "
                  "ZP2, and ZP3 were third, fifth, and sixth, respectively"),
        "locator": "p.1761 col.3 -- RANK ORDER ONLY, not stoichiometry",
    },
}

# ---------------------------------------------------------------------------
# Functional inhibition (hemizona assay). These bound the FUNCTIONAL potency of the
# epitope; they are inhibitory concentrations in a competition assay, NOT affinities,
# and must never be reported as a Kd.
# ---------------------------------------------------------------------------
INHIBITION = {
    "free_slex_oligosaccharide_uM": {
        "significant_at": (100.0, 200.0, 500.0),
        "p_values": (1.9e-3, 3.2e-5, 6.9e-9),
        "locator": "p.1763 col.2 (Fig. 4A)",
    },
    "slex_bsa_conjugate_mM": {
        "significant_at": (0.5, 1.0, 1.5, 2.0),
        "p_values": (3.3e-4, 9.4e-6, 3.7e-8, 1.2e-7),
        "locator": "p.1763 col.2 (Fig. 4A)",
    },
    "negative_controls": {
        "no_significant_inhibition": ("Lewis-x", "sialyl-N-acetyllactosamine",
                                      "Lewis-x-BSA", "sialyl-N-acetyllactosamine-BSA",
                                      "BSA"),
        "exception": ("sialyl-N-acetyllactosamine oligosaccharide showed inhibition at the "
                      "highest concentration only"),
        "locator": "p.1763 col.2",
    },
}


# ---------------------------------------------------------------------------
# Derived quantities -- all bounds, never point estimates
# ---------------------------------------------------------------------------
def slex_per_glycan_bounds() -> dict[str, int]:
    """
    SLeX epitopes carried by a single ZP N-glycan.

    This is the quantity Stage 3 needs to turn "occupied sequons" into "epitopes", and it
    is the one thing the main text pins down exactly. The molar weighting is NOT available
    (Fig. 1 intensities only), so only the support of the distribution is returned.
    """
    counts = [g.n_slex_antennae for g in N_GLYCANS]
    return {"min": min(counts), "max": max(counts),
            "max_biantennary": max(g.n_slex_antennae for g in N_GLYCANS
                                   if g.family == "biantennary"),
            "max_triantennary": max(g.n_slex_antennae for g in N_GLYCANS
                                    if g.family == "triantennary"),
            "max_tetraantennary": max(g.n_slex_antennae for g in N_GLYCANS
                                      if g.family == "tetraantennary")}


def unweighted_mean_slex_per_glycan() -> float:
    """
    Mean SLeX per N-glycan if every ASSIGNED SPECIES were equally abundant.

    This is explicitly NOT the true mean -- it is a neutral midpoint for sensitivity
    sweeps, because the real molar abundances are only in the Fig. 1 peak intensities.
    Reporting it as the ZP's mean SLeX valency would be an error.
    """
    counts = [g.n_slex_antennae for g in N_GLYCANS]
    return sum(counts) / len(counts)


def species_table() -> list[dict]:
    rows = []
    for g in N_GLYCANS:
        rows.append({
            "family": g.family,
            "n_slex_antennae": g.n_slex_antennae,
            "mz_values": "; ".join(str(m) for m in g.mz),
            "carries_extended_slex_lex_antenna": any(m in EXTENDED_ANTENNA_MZ for m in g.mz),
            "note": g.note,
            "source": CITATION,
            "source_doi": DOI,
            "locator": "p.1762 col.1 (verbatim m/z assignments)",
            "confidence": "primary_verbatim",
        })
    return rows
