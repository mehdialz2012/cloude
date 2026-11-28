"""
N-glycosylation sequon enumeration and UniProt feature mapping for ZP glycoproteins.

Two things are kept rigorously separate here, because conflating them is the single
easiest way to inflate a ligand-density estimate:

  1. A SEQUON is a sequence motif (N-X-S/T, X != Pro). It is a *capacity* for an
     N-glycan. Enumerating sequons is pure sequence arithmetic and is fully reliable.

  2. OCCUPANCY is whether a given sequon actually carries a glycan on the mature
     protein in vivo. This is an experimental measurement. UniProt's own
     "Glycosylation" features carry evidence codes that distinguish experimental
     observation from inference-by-similarity and from pure prediction.

A sequon lying in the signal peptide or in a propeptide that is removed before
secretion can never present a glycan on the zona surface, so each sequon is also
assigned to a mature/removed region. Every downstream density calculation must use
the mature-chain, occupied subset -- not the raw sequon count.
"""
from __future__ import annotations

from dataclasses import dataclass, field

# UniProt / ECO evidence tiers, strongest first.
# https://www.uniprot.org/help/evidences
EVIDENCE_TIERS = {
    "ECO:0000269": ("experimental", "high"),       # manually curated, experimental
    "ECO:0007744": ("experimental_combinatorial", "high"),  # combinatorial w/ experimental
    "ECO:0000305": ("curator_inference", "medium"),
    "ECO:0000250": ("by_similarity", "low"),
    "ECO:0000256": ("automatic_annotation", "low"),
    "ECO:0000255": ("sequence_model", "low"),
    "ECO:0000213": ("combinatorial", "medium"),
    "ECO:0007829": ("combinatorial_predicted", "low"),
}

# Regions that are physically absent from the secreted, polymerised protein.
REMOVED_REGION_TYPES = {"Signal", "Propeptide", "Transmembrane"}


@dataclass
class Sequon:
    """One N-X-S/T motif in a protein sequence (1-based UniProt numbering)."""
    position: int                 # position of the Asn
    motif: str                    # the three residues N-X-S/T
    context: str                  # +/- 5 residues, lowercase outside the motif
    x_residue: str
    hydroxy_residue: str          # S or T
    # placement
    regions: list[str] = field(default_factory=list)   # UniProt features covering the Asn
    in_mature_chain: bool | None = None
    removed_before_secretion: bool | None = None
    domain: str | None = None
    # occupancy evidence (from UniProt feature annotation, NOT from sequence)
    annotated_glycosylated: bool = False
    annotation_description: str | None = None
    evidence_codes: list[str] = field(default_factory=list)
    evidence_tier: str = "none"      # high | medium | low | none
    evidence_label: str = "not_annotated"
    evidence_sources: list[str] = field(default_factory=list)

    @property
    def confidence(self) -> str:
        """Confidence that this sequon bears a glycan on the mature zona protein."""
        if self.removed_before_secretion:
            return "excluded_not_in_mature_protein"
        if not self.annotated_glycosylated:
            return "capacity_only_occupancy_unknown"
        return f"occupied_{self.evidence_tier}_confidence"


def find_sequons(seq: str) -> list[Sequon]:
    """
    Enumerate canonical N-glycosylation sequons: Asn-Xaa-Ser/Thr with Xaa != Pro.

    Deliberately restricted to the canonical motif. Non-canonical sequons (N-X-C,
    N-G, N-X-V) are documented in the literature but occupied at much lower and
    poorly quantified rates; including them would add capacity that cannot be
    assigned a defensible occupancy, which is exactly the failure mode this
    pipeline is meant to avoid.
    """
    out: list[Sequon] = []
    n = len(seq)
    for i, aa in enumerate(seq):
        if aa != "N" or i + 2 >= n:
            continue
        x, h = seq[i + 1], seq[i + 2]
        if x == "P" or h not in ("S", "T"):
            continue
        lo, hi = max(0, i - 5), min(n, i + 8)
        ctx = (seq[lo:i].lower() + seq[i:i + 3] + seq[i + 3:hi].lower())
        out.append(Sequon(position=i + 1, motif=seq[i:i + 3], context=ctx,
                          x_residue=x, hydroxy_residue=h))
    return out


def _covering_features(features: list[dict], pos: int) -> list[dict]:
    hits = []
    for f in features:
        loc = f.get("location", {})
        s = (loc.get("start") or {}).get("value")
        e = (loc.get("end") or {}).get("value")
        if s is None:
            continue
        if e is None:
            e = s
        if s <= pos <= e:
            hits.append(f)
    return hits


def _grade_evidence(evidences: list[dict]) -> tuple[str, str, list[str], list[str]]:
    """Return (tier, label, codes, sources) taking the strongest evidence present."""
    codes = [e.get("evidenceCode", "") for e in evidences or []]
    sources = [f"{e.get('source', '')}:{e.get('id', '')}" for e in evidences or []
               if e.get("source")]
    best_tier, best_label = "none", "not_annotated"
    rank = {"high": 3, "medium": 2, "low": 1, "none": 0}
    for c in codes:
        label, tier = EVIDENCE_TIERS.get(c, ("unknown_code", "low"))
        if rank[tier] > rank[best_tier]:
            best_tier, best_label = tier, label
    return best_tier, best_label, codes, sources


def annotate_sequons(seq: str, features: list[dict]) -> list[Sequon]:
    """
    Enumerate sequons and overlay UniProt feature annotation: which are in the mature
    chain, which domain they fall in, and which are annotated as actually glycosylated
    (with the evidence tier behind that annotation).
    """
    sequons = annotate = find_sequons(seq)

    glyco = [f for f in features if f.get("type") == "Glycosylation"]
    chains = [f for f in features if f.get("type") == "Chain"]
    domains = [f for f in features if f.get("type") == "Domain"]

    for sq in sequons:
        covering = _covering_features(features, sq.position)
        sq.regions = sorted({f.get("type", "?") for f in covering})

        removed = [f for f in covering if f.get("type") in REMOVED_REGION_TYPES]
        sq.removed_before_secretion = bool(removed)

        in_chain = [f for f in chains if _covering_features([f], sq.position)]
        # A Chain feature with an open end (end.value None) still covers downstream
        # positions; _covering_features treats a missing end as a point, so check
        # open-ended chains explicitly.
        if not in_chain:
            for f in chains:
                loc = f.get("location", {})
                s = (loc.get("start") or {}).get("value")
                e = (loc.get("end") or {}).get("value")
                if s is not None and e is None and sq.position >= s:
                    in_chain.append(f)
        sq.in_mature_chain = bool(in_chain) and not sq.removed_before_secretion

        dom = [f for f in domains if _covering_features([f], sq.position)]
        if dom:
            sq.domain = dom[0].get("description") or "domain"

        hit = next((f for f in glyco
                    if (f.get("location", {}).get("start") or {}).get("value") == sq.position),
                   None)
        if hit is not None:
            desc = hit.get("description", "") or ""
            # Only N-linked annotations count as occupancy evidence for a sequon.
            if "N-linked" in desc:
                sq.annotated_glycosylated = True
                sq.annotation_description = desc
                tier, label, codes, sources = _grade_evidence(hit.get("evidences", []))
                sq.evidence_tier, sq.evidence_label = tier, label
                sq.evidence_codes, sq.evidence_sources = codes, sources
    return annotate


def o_glycosites(features: list[dict]) -> list[dict]:
    """
    UniProt-annotated O-glycosylation sites. Reported separately because O-glycan
    core type decides whether a site can carry terminal SLeX at all: core-1 cannot,
    core-2 can. Core type is NOT in UniProt and must come from glycomics.
    """
    out = []
    for f in features:
        if f.get("type") != "Glycosylation":
            continue
        desc = f.get("description", "") or ""
        if "O-linked" not in desc:
            continue
        pos = (f.get("location", {}).get("start") or {}).get("value")
        tier, label, codes, sources = _grade_evidence(f.get("evidences", []))
        out.append({"position": pos, "description": desc, "evidence_tier": tier,
                    "evidence_label": label, "evidence_codes": codes,
                    "evidence_sources": sources})
    return out
