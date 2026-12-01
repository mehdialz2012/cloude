"""
p4_03 -- is the Phase 3 single-cell comparison confounded by sequencing depth?

The four PSMA-low patients in GSE143791 are sequenced more shallowly than the four PSMA-high
patients (median 1,114 vs 1,689 genes per malignant cell). Detection of ANY gene scales with
depth (cell-level Spearman rho = 0.74 between genes detected and targets detected), so a lower
measured positivity in the PSMA-low group is expected for every gene regardless of biology.

This script re-runs the key comparisons with depth held fixed, by direct standardisation:
positivity is computed inside depth strata and recombined with weights common to all patients,
so each patient is scored as if its cells had the same depth distribution. Inference is the same
exact permutation test over C(8,4) = 70 patient-label assignments used in p4_02.

Two questions:
  Q1  does the FOLH1 collapse survive depth adjustment?     (our headline single-cell result)
  Q2  can anything be said about CD276/STEAP1/STEAP2 once depth is held fixed?

Standard library + numpy/pandas only.
"""
import itertools
import json

import numpy as np
import pandas as pd

OUT = "results"
GENES = ["FOLH1", "CD276", "STEAP1", "STEAP2", "TACSTD2", "PLAUR", "EPCAM"]
NSTRATA = 3
ASSIGN = list(itertools.combinations(range(8), 4))

d = pd.read_csv(f"{OUT}/p3_cells.csv.gz", index_col=0)
mal = d[d.cell_type == "malignant_epithelial"].copy()
ex = [c for c in mal.columns if c.startswith("expr_")]

pbf = mal.groupby("patient")["expr_FOLH1"].mean().sort_values()
lo, hi = pbf.index[:4].tolist(), pbf.index[-4:].tolist()

# ------------------------------------------------------------------ depth imbalance
mal["n_targets_detected"] = (mal[ex] > 0).sum(axis=1)
dep = pd.DataFrame({"n_cells": mal.groupby("patient").size(),
                    "median_n_genes": mal.groupby("patient")["n_genes"].median(),
                    "median_total_umi": mal.groupby("patient")["total_umi"].median(),
                    "mean_targets_detected":
                        mal.groupby("patient")["n_targets_detected"].mean()}).loc[pbf.index]
dep["group"] = ["PSMA-low" if p in lo else ("PSMA-high" if p in hi else "middle")
                for p in dep.index]
print("depth by patient (malignant cells only)")
print(dep.round(3).to_string())
print(f"\nmedian genes/cell: PSMA-low {dep.loc[lo,'median_n_genes'].median():.0f}  "
      f"PSMA-high {dep.loc[hi,'median_n_genes'].median():.0f}")

# ------------------------------------------------------------------ depth strata
mal["stratum"] = pd.qcut(mal["n_genes"], NSTRATA, labels=False, duplicates="drop")
W = mal["stratum"].value_counts(normalize=True).sort_index()   # common weights
print(f"\ndepth strata (genes/cell) and weights:")
for s in sorted(mal["stratum"].unique()):
    sub = mal[mal["stratum"] == s]
    print(f"  stratum {s}: {sub['n_genes'].min():.0f}-{sub['n_genes'].max():.0f} genes, "
          f"n={len(sub)}, weight={W[s]:.3f}")
print("\ncells per patient per stratum:")
print(pd.crosstab(mal["patient"], mal["stratum"]).loc[pbf.index].to_string())


def std_positivity(gene, min_cells=3):
    """Depth-standardised positivity per patient: within-stratum rates recombined with W."""
    col = f"expr_{gene}"
    out = {}
    for p, g in mal.groupby("patient"):
        num = den = 0.0
        for s, w in W.items():
            cs = g[g["stratum"] == s]
            if len(cs) >= min_cells:
                num += w * float((cs[col] > 0).mean())
                den += w
        out[p] = num / den if den > 0 else np.nan
    return pd.Series(out)


def exact_p(a, b, delta=0.0):
    a = np.asarray(a, float) + delta
    pool = np.concatenate([a, b])
    obs = a.mean() - b.mean()
    return sum(1 for c in ASSIGN
               if abs(pool[np.isin(np.arange(8), c)].mean()
                      - pool[~np.isin(np.arange(8), c)].mean()) >= abs(obs) - 1e-12) / len(ASSIGN)


def invert_ci(a, b, alpha=0.05):
    keep = [g for g in np.arange(-1.0, 1.0001, 0.002) if exact_p(a, b, g) > alpha]
    return (float(min(keep)), float(max(keep))) if keep else (np.nan, np.nan)


print("\n=== depth-standardised positivity, PSMA-low vs PSMA-high ===")
rows = []
for g in GENES:
    sp = std_positivity(g)
    a, b = sp.loc[lo].values, sp.loc[hi].values
    if np.isnan(a).any() or np.isnan(b).any():
        print(f"  {g}: not evaluable in every patient")
        continue
    p = exact_p(a, b)
    ci = invert_ci(a, b)
    rows.append(dict(gene=g, std_pos_PSMAlow=float(a.mean()), std_pos_PSMAhigh=float(b.mean()),
                     std_change=float(a.mean() - b.mean()), exact_p=p,
                     ci95_change_lo=-ci[1], ci95_change_hi=-ci[0]))
S = pd.DataFrame(rows).set_index("gene")
print(S.round(4).to_string())

# ------------------------------------------------------------------ FOLH1, cell-level, depth-matched
print("\n=== Q1  FOLH1 within each depth stratum (cell-level, both groups present) ===")
rows = []
for s in sorted(mal["stratum"].unique()):
    sub = mal[mal["stratum"] == s]
    a = sub[sub.patient.isin(lo)]["expr_FOLH1"]
    b = sub[sub.patient.isin(hi)]["expr_FOLH1"]
    if len(a) >= 10 and len(b) >= 10:
        rows.append(dict(stratum=int(s), genes_range=f"{sub['n_genes'].min():.0f}-{sub['n_genes'].max():.0f}",
                         n_low=len(a), n_high=len(b),
                         pct_pos_low=float((a > 0).mean()), pct_pos_high=float((b > 0).mean())))
F = pd.DataFrame(rows).set_index("stratum")
print(F.round(4).to_string())

res = {"depth_by_patient": dep.drop(columns="group").round(3).to_dict(),
       "psma_low_patients": lo, "psma_high_patients": hi,
       "median_genes_low": float(dep.loc[lo, "median_n_genes"].median()),
       "median_genes_high": float(dep.loc[hi, "median_n_genes"].median()),
       "depth_standardised": S.round(5).to_dict("index"),
       "folh1_by_stratum": F.round(5).to_dict("index")}
S.to_csv(f"{OUT}/p4_depth_standardised.csv")
dep.to_csv(f"{OUT}/p4_depth_by_patient.csv")
F.to_csv(f"{OUT}/p4_folh1_by_depth_stratum.csv")
json.dump(res, open(f"{OUT}/p4_03_results.json", "w"), indent=1)
print("\nsaved p4 step 3")
