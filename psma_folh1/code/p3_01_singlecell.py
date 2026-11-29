"""Phase 3, step 1 — single-cell validation of the bulk conclusions.

GSE143791 (Kfoury et al.): prostate cancer bone metastases, tumour fraction, 9 patients.
Each bulk conclusion is restated as a falsifiable single-cell prediction:

  P1  EMT / inflammation / hypoxia are NOT elevated in malignant PSMA-low cells
      (bulk says they are artefacts of biopsy composition)
  P2  PLAUR expression is concentrated in myeloid cells, not malignant cells
  P3  CD276 is expressed by malignant cells and retained when FOLH1 is low
  P4  proliferation up / AR-axis down ARE present in malignant cells

Outputs per-cell type assignments, malignant-cell programme scores, and a cell-type
reference profile used for deconvolution in step 2.
"""
import gzip
import json
import os

import numpy as np
import pandas as pd
from scipy import stats as st

from common import DATA, OUT

SC = f"{DATA}/sc143791"
PATIENTS = ["BMET1", "BMET2", "BMET3", "BMET5", "BMET6", "BMET7", "BMET8", "BMET10", "BMET11"]

# ------------------------------------------------------------------ cell-type markers
MARKERS = {
    "malignant_epithelial": ["EPCAM", "KRT8", "KRT18", "KRT19", "KLK3", "KLK2", "NKX3-1",
                             "AR", "FOLH1", "TMPRSS2", "CDH1", "MSMB", "ACPP"],
    "myeloid": ["LYZ", "CD68", "CD14", "AIF1", "ITGAM", "FCN1", "S100A8", "S100A9",
                "CSF1R", "MNDA", "FCGR3A", "TYROBP", "CST3"],
    "T_NK": ["CD3D", "CD3E", "CD2", "IL7R", "TRAC", "NKG7", "GNLY", "KLRD1", "CCL5"],
    "B_plasma": ["MS4A1", "CD79A", "CD79B", "MZB1", "IGKC", "IGHM", "JCHAIN"],
    "erythroid": ["HBB", "HBA1", "HBA2", "ALAS2", "AHSP", "GYPA"],
    "fibroblast_MSC": ["COL1A1", "COL1A2", "COL3A1", "DCN", "LUM", "POSTN", "SPARC"],
    "endothelial": ["PECAM1", "VWF", "CDH5", "CLDN5", "EGFL7"],
    "osteoclast": ["ACP5", "CTSK", "MMP9", "SPP1"],
    "progenitor": ["CD34", "MPO", "ELANE", "PRTN3", "AZU1"],
}

# ------------------------------------------------------------------ programme signatures
PROGRAMMES = {
    "EMT": ["VIM", "FN1", "CDH2", "SNAI1", "SNAI2", "ZEB1", "ZEB2", "TWIST1", "SPARC",
            "TAGLN", "COL1A1", "MMP2", "TIMP1", "SERPINE1"],
    "inflammation": ["IL6", "CXCL8", "TNF", "IL1B", "NFKB1", "CCL2", "CXCL1", "CXCL2",
                     "SOD2", "ICAM1", "PTGS2"],
    "hypoxia": ["VEGFA", "SLC2A1", "LDHA", "PGK1", "CA9", "ADM", "ENO1", "ALDOA",
                "P4HA1", "NDRG1"],
    "proliferation": ["MKI67", "TOP2A", "CCNB1", "CDK1", "PCNA", "TYMS", "RRM2", "BIRC5",
                      "UBE2C", "AURKA"],
    "AR_axis": ["KLK3", "KLK2", "TMPRSS2", "NKX3-1", "FKBP5", "PMEPA1", "STEAP4", "ABCC4"],
    "NE": ["CHGA", "CHGB", "SYP", "ENO2", "NCAM1", "INSM1", "ASCL1"],
}
TARGETS = ["FOLH1", "CD276", "STEAP1", "STEAP2", "TACSTD2", "PLAUR", "SLC16A3", "SLC7A5",
           "GPC2", "MUC1", "CEACAM5", "DLL3", "SSTR2", "PSCA", "EPCAM", "CD46", "MRC2",
           "ATP2B4", "SLC12A4", "ERBB2", "VCAN", "ADAM19"]


def load_patient(p):
    f = f"{SC}/{p}.csv.gz"
    df = pd.read_csv(f, index_col=0)
    df = df[~df.index.duplicated(keep="first")]
    return df


def score(logmat, genes):
    """Mean z-scored expression over available genes (cells x genes orientation: genes x cells)."""
    gs = [g for g in genes if g in logmat.index]
    if not gs:
        return pd.Series(np.nan, index=logmat.columns), 0
    sub = logmat.loc[gs]
    m, s = sub.mean(axis=1), sub.std(axis=1).replace(0, np.nan)
    z = sub.sub(m, axis=0).div(s, axis=0)
    return z.mean(axis=0, skipna=True), len(gs)


cells_all, ref_sums, ref_counts = [], {}, {}
for p in PATIENTS:
    raw = load_patient(p)
    n_genes_per_cell = (raw > 0).sum(axis=0)
    total = raw.sum(axis=0)
    mito = raw.loc[[g for g in raw.index if g.startswith("MT-")]].sum(axis=0) / total.replace(0, np.nan)
    keep = (n_genes_per_cell >= 200) & (total >= 500) & (mito.fillna(1) < 0.20)
    raw = raw.loc[:, keep]
    cpm = raw.div(raw.sum(axis=0), axis=1) * 1e4
    log = np.log1p(cpm)

    ct_scores = pd.DataFrame({k: score(log, v)[0] for k, v in MARKERS.items()})
    ctype = ct_scores.idxmax(axis=1)
    conf = ct_scores.max(axis=1) - ct_scores.apply(lambda r: r.nlargest(2).iloc[-1], axis=1)

    rec = pd.DataFrame({"patient": p, "cell_type": ctype, "margin": conf,
                        "n_genes": n_genes_per_cell[keep], "total_umi": total[keep]})
    for k, v in PROGRAMMES.items():
        rec[f"prog_{k}"] = score(log, v)[0]
    for g in TARGETS:
        rec[f"expr_{g}"] = log.loc[g] if g in log.index else np.nan
    cells_all.append(rec)

    # accumulate a cell-type reference profile (mean CP10K per cell type)
    for ct in ct_scores.columns:
        sel = (ctype == ct).values
        if sel.sum() < 10:
            continue
        s = cpm.loc[:, sel].sum(axis=1)
        ref_sums[ct] = ref_sums.get(ct, 0) + s
        ref_counts[ct] = ref_counts.get(ct, 0) + int(sel.sum())
    print(f"  {p}: {raw.shape[1]} cells pass QC | "
          + ", ".join(f"{k}={int((ctype==k).sum())}" for k in ct_scores.columns
                      if (ctype == k).sum() > 0), flush=True)

cells = pd.concat(cells_all)
cells.to_csv(f"{OUT}/p3_cells.csv.gz", compression="gzip")
ref = pd.DataFrame({k: ref_sums[k] / ref_counts[k] for k in ref_sums})
ref.to_csv(f"{OUT}/p3_celltype_reference.csv")
print(f"\ntotal cells: {len(cells)} from {cells['patient'].nunique()} patients")
print(cells["cell_type"].value_counts().to_string())
print("\nreference profile:", ref.shape, "| cells per type:", ref_counts)
json.dump({"n_cells": int(len(cells)), "n_patients": int(cells["patient"].nunique()),
           "cell_type_counts": {k: int(v) for k, v in cells["cell_type"].value_counts().items()},
           "ref_counts": {k: int(v) for k, v in ref_counts.items()}},
          open(f"{OUT}/p3_01_results.json", "w"), indent=1)
print("\nsaved p3 step 1")
