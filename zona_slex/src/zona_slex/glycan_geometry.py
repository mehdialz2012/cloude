"""
Stage 3: geometry of the SLeX epitope on a glycan, from MD conformer ensembles.

This answers "how far from its attachment point does the SLeX epitope actually sit, and
over what range does it sweep?" -- which is what sets the required tether length on a
synthetic surface (Stage 7) and the vertical envelope of the accessible layer.

Why conformer ensembles rather than a structure predictor: the brief forbids using a
general predictor for glycan geometry, and AlphaFold3 is documented to distort glycosidic
geometry and stereochemistry with no metric penalising those errors. GlycoShape entries are
explicit MD ensembles (GLYCAM_06j / GROMACS, 300 K, 1 bar, 150 mM salt) clustered into
populated conformers, so the spread is a sampled distribution rather than a guess.

File convention: GlycoShape serves one PDB per glycan with one MODEL per conformer cluster,
named in GLYCAM convention -- ROH is the reducing-end cap (the Asn or Ser/Thr attachment
point), SIA is N-acetylneuraminic acid, FUC fucose, GAL galactose, NAG/NDG GlcNAc, BMA/MAN
mannose. In SIA, C1 is the CARBOXYLATE carbon; that carboxylate is the group that
coordinates Ca2+ in the selectin site, so it is the natural reference point for "where the
epitope is".
"""
from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

# GLYCAM residue names
ANCHOR_RESNAMES = {"ROH"}          # reducing-end cap = attachment point
SIALIC = {"SIA"}                   # N-acetylneuraminic acid
FUCOSE = {"FUC"}
HEAVY_EXCLUDE_PREFIX = "H"         # hydrogens


@dataclass
class Conformer:
    model: int
    resnames: list[str]
    resids: list[int]
    atom_names: list[str]
    coords: np.ndarray             # (n_atoms, 3)
    heavy_mask: np.ndarray

    def residue_atoms(self, resid: int) -> np.ndarray:
        m = np.array([r == resid for r in self.resids])
        return self.coords[m]

    def atom(self, resid: int, name: str) -> np.ndarray | None:
        for i, (r, a) in enumerate(zip(self.resids, self.atom_names)):
            if r == resid and a == name:
                return self.coords[i]
        return None


@dataclass
class GlycanEnsemble:
    glytoucan_id: str
    glycoshape_id: str | None
    iupac: str | None
    conformers: list[Conformer] = field(default_factory=list)
    cluster_populations_pct: dict[str, float] = field(default_factory=dict)

    @property
    def weights(self) -> np.ndarray:
        """
        Population weights, one per conformer, normalised.

        GlycoShape reports cluster occupancies, so the ensemble is weighted rather than
        treated as uniform. Treating five clusters as equally likely would misstate the
        envelope whenever one conformer dominates -- for the standalone SLeX the top
        cluster is ~35% and the smallest ~3%.
        """
        n = len(self.conformers)
        if not self.cluster_populations_pct:
            return np.full(n, 1.0 / n)
        vals = []
        for i in range(n):
            key = f"Cluster {i}"
            vals.append(float(self.cluster_populations_pct.get(key, 0.0)))
        w = np.asarray(vals, dtype=float)
        if w.sum() <= 0:
            return np.full(n, 1.0 / n)
        return w / w.sum()


def parse_ensemble(path: str | Path, *, glytoucan_id: str = "",
                   glycoshape_id: str | None = None, iupac: str | None = None,
                   cluster_populations_pct: dict | None = None) -> GlycanEnsemble:
    """Parse a multi-MODEL GlycoShape PDB into a weighted conformer ensemble."""
    ens = GlycanEnsemble(glytoucan_id=glytoucan_id, glycoshape_id=glycoshape_id,
                         iupac=iupac,
                         cluster_populations_pct=cluster_populations_pct or {})
    cur: dict | None = None
    model_no = 0
    for line in Path(path).read_text(errors="replace").splitlines():
        if line.startswith("MODEL"):
            model_no += 1
            cur = {"resnames": [], "resids": [], "atom_names": [], "xyz": []}
        elif line.startswith("ENDMDL") and cur is not None:
            xyz = np.asarray(cur["xyz"], dtype=float)
            heavy = np.array([not a.startswith(HEAVY_EXCLUDE_PREFIX)
                              for a in cur["atom_names"]])
            ens.conformers.append(Conformer(
                model=model_no, resnames=cur["resnames"], resids=cur["resids"],
                atom_names=cur["atom_names"], coords=xyz, heavy_mask=heavy))
            cur = None
        elif line.startswith(("ATOM", "HETATM")) and cur is not None:
            # GlycoShape writes standard-column PDB
            cur["atom_names"].append(line[12:16].strip())
            cur["resnames"].append(line[17:20].strip())
            cur["resids"].append(int(line[22:26]))
            cur["xyz"].append([float(line[30:38]), float(line[38:46]),
                               float(line[46:54])])
    return ens


def _anchor_point(c: Conformer) -> np.ndarray:
    """
    The attachment point: the reducing-end cap oxygen (ROH O1) where the glycosidic bond
    to Asn/Ser/Thr would be. Falls back to the first residue's C1, then its centroid.
    """
    for resid, rn in zip(c.resids, c.resnames):
        if rn in ANCHOR_RESNAMES:
            p = c.atom(resid, "O1")
            if p is not None:
                return p
            return c.residue_atoms(resid).mean(axis=0)
    first = min(c.resids)
    p = c.atom(first, "C1")
    return p if p is not None else c.residue_atoms(first).mean(axis=0)


def _sia_resids(c: Conformer) -> list[int]:
    out = []
    for resid, rn in zip(c.resids, c.resnames):
        if rn in SIALIC and resid not in out:
            out.append(resid)
    return out


def epitope_geometry(ens: GlycanEnsemble) -> dict:
    """
    Distance from the attachment point to each sialic-acid carboxylate, per conformer,
    plus the population-weighted distribution over the whole ensemble.

    Returned quantities
      tether_* : anchor -> SIA carboxylate carbon (C1) distance. This is the quantity that
                 maps onto required tether length on a synthetic surface: it is how far the
                 epitope's recognition group sits from its anchor in the native display.
      extent_* : anchor -> furthest heavy atom. The outer bound of the swept envelope.
      span_*   : spread of the tether distance across conformers = the VERTICAL ENVELOPE
                 the epitope sweeps by conformational freedom alone, at fixed anchor.
    """
    per_conf = []
    w = ens.weights
    for c, wi in zip(ens.conformers, w):
        anchor = _anchor_point(c)
        heavy = c.coords[c.heavy_mask]
        extent = float(np.linalg.norm(heavy - anchor, axis=1).max())
        sias = []
        for rid in _sia_resids(c):
            cx = c.atom(rid, "C1")
            if cx is None:
                cx = c.residue_atoms(rid).mean(axis=0)
            sias.append({"resid": rid,
                         "tether_A": float(np.linalg.norm(cx - anchor))})
        per_conf.append({"model": c.model, "weight": float(wi),
                         "extent_A": extent, "sialic_acids": sias,
                         "n_sialic": len(sias)})

    # population-weighted stats over every (conformer, sialic acid) pair
    tethers, weights = [], []
    for pc in per_conf:
        for s in pc["sialic_acids"]:
            tethers.append(s["tether_A"])
            weights.append(pc["weight"] / max(1, pc["n_sialic"]))
    tethers = np.asarray(tethers, dtype=float)
    weights = np.asarray(weights, dtype=float)
    if weights.sum() > 0:
        weights = weights / weights.sum()

    extents = np.array([pc["extent_A"] for pc in per_conf])
    ext_w = np.array([pc["weight"] for pc in per_conf])

    def wmean(v, ww):
        return float(np.sum(v * ww)) if len(v) else float("nan")

    def wstd(v, ww):
        if not len(v):
            return float("nan")
        m = wmean(v, ww)
        return float(np.sqrt(np.sum(ww * (v - m) ** 2)))

    return {
        "glytoucan_id": ens.glytoucan_id,
        "glycoshape_id": ens.glycoshape_id,
        "iupac": ens.iupac,
        "n_conformers": len(ens.conformers),
        "n_sialic_per_glycan": per_conf[0]["n_sialic"] if per_conf else 0,
        "per_conformer": per_conf,
        "tether_min_A": float(tethers.min()) if len(tethers) else float("nan"),
        "tether_max_A": float(tethers.max()) if len(tethers) else float("nan"),
        "tether_weighted_mean_A": wmean(tethers, weights),
        "tether_weighted_sd_A": wstd(tethers, weights),
        "tether_span_A": float(tethers.max() - tethers.min()) if len(tethers) else float("nan"),
        "extent_min_A": float(extents.min()),
        "extent_max_A": float(extents.max()),
        "extent_weighted_mean_A": wmean(extents, ext_w),
    }
