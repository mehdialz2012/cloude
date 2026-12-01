"""
p9_01 -- how robust is the malignant-cell enrichment measure, and how stable is the ranking it
         produces?

The baseline-free measure used in p8 is D = mean CP10K in malignant cells divided by the mean of
the nine cell-type means. Three objections apply to it and are tested here rather than argued.

  (a) It depends on how many cell types the denominator contains, and on how they are grouped.
      Nine types is an annotation choice, not a fact about the tissue.
  (b) It was computed on cells pooled across patients, so a single patient could drive it.
  (c) It depends on the normalisation.

Variants computed, all on the same cells:

  D1  mean CP10K in malignant / mean of the 9 cell-type means          (as used in p8)
  D2  same, with non-malignant cells collapsed to 2 groups, immune and stromal (3 means)
  D3  mean CP10K in malignant / mean CP10K in all non-malignant cells pooled (no cell types)
  D4  log space: mean log1p(CP10K) in malignant minus the mean of the 9 cell-type means
  D5  detection based: fraction of malignant cells detecting / fraction of non-malignant detecting
  D6  D1 computed per patient, then averaged across patients
  D7  D1 restricted to the four copy-number-validated patients

Ranking stability is then assessed by leave-one-patient-out on D1 and by rank correlation between
every pair of variants. A measure whose ranking survives all of this is usable; one that does not
should not carry a conclusion.

No outcome is assumed. Standard library + numpy/pandas only.
"""
import json
import os

import numpy as np
import pandas as pd

OUT = os.environ.get("PSMA_OUT", "results")
DATA = os.environ.get("PSMA_DATA",
                      "/tmp/claude-0/-home-user-cloude/"
                      "a7bfcead-6f81-5243-ba6f-8839a5b9ecee/scratchpad/repl/data")
SC = f"{DATA}/sc143791"
MAL = "malignant_epithelial"
IMMUNE = ["T_NK", "myeloid", "B_plasma", "erythroid", "progenitor", "osteoclast"]
STROMAL = ["fibroblast_MSC", "endothelial"]

cells = pd.read_csv(f"{OUT}/p3_cells.csv.gz", index_col=0)
surf = pd.read_csv(f"{OUT}/p2_surfaceome_full.csv", index_col=0)
feas = pd.read_csv(f"{OUT}/p6_screen_feasibility.csv", index_col=0)
cnv = json.load(open(f"{OUT}/p4_06_results.json"))
VALID = set(cnv["passing_patients"])
ctypes = sorted(cells["cell_type"].unique())
pats = sorted(cells["patient"].unique())
print(f"[0] {len(ctypes)} cell types, {len(pats)} patients, validated {sorted(VALID)}")

genes = None
S = {}   # (patient, celltype) -> dict of arrays
for pat in pats:
    f = f"{SC}/{pat}.csv.gz"
    if not os.path.exists(f):
        continue
    X = pd.read_csv(f, index_col=0)
    X = X.loc[:, X.columns.intersection(cells.index[cells.patient == pat])]
    X = X[~X.index.duplicated(keep="first")]
    if genes is None:
        genes = list(X.index)
        gi = {g: i for i, g in enumerate(genes)}
    V = X.reindex(genes).fillna(0).values.astype(np.float64)
    tot = V.sum(axis=0); tot[tot == 0] = np.nan
    C = np.nan_to_num(V / tot * 1e4)
    L = np.log1p(C)
    ct = cells.loc[X.columns, "cell_type"].values
    for t in np.unique(ct):
        m = ct == t
        S[(pat, t)] = dict(n=int(m.sum()), sum_c=C[:, m].sum(axis=1),
                           sum_l=L[:, m].sum(axis=1), n_det=(C[:, m] > 0).sum(axis=1))
    print(f"[1] {pat}: {X.shape[1]} cells")

idx = [g for g in genes if g in surf.index]
pos = np.array([gi[g] for g in idx])
print(f"\n[2] {len(idx)} modelled surfaceome genes")


def means(subset_pats, types):
    """mean CP10K / mean log1p / detection rate per cell type over the given patients."""
    out = {}
    for t in types:
        n = sum(S[(p, t)]["n"] for p in subset_pats if (p, t) in S)
        if n == 0:
            continue
        sc = sum(S[(p, t)]["sum_c"] for p in subset_pats if (p, t) in S)
        sl = sum(S[(p, t)]["sum_l"] for p in subset_pats if (p, t) in S)
        nd = sum(S[(p, t)]["n_det"] for p in subset_pats if (p, t) in S)
        out[t] = dict(n=n, c=sc[pos] / n, l=sl[pos] / n, d=nd[pos] / n)
    return out


def D_variants(subset_pats):
    M = means(subset_pats, ctypes)
    if MAL not in M:
        return {}
    cm = np.vstack([M[t]["c"] for t in M])           # cell types x genes
    lm = np.vstack([M[t]["l"] for t in M])
    keys = list(M)
    mi = keys.index(MAL)
    eps = 1e-9
    d1 = cm[mi] / (cm.mean(axis=0) + eps)
    # D2: collapse non-malignant into immune and stromal
    gi_imm = [i for i, t in enumerate(keys) if t in IMMUNE]
    gi_str = [i for i, t in enumerate(keys) if t in STROMAL]
    grp = [cm[mi]]
    if gi_imm: grp.append(cm[gi_imm].mean(axis=0))
    if gi_str: grp.append(cm[gi_str].mean(axis=0))
    d2 = cm[mi] / (np.vstack(grp).mean(axis=0) + eps)
    # D3: pooled non-malignant cells, no cell-type structure
    nm_n = sum(M[t]["n"] for t in keys if t != MAL)
    nm_c = sum(M[t]["c"] * M[t]["n"] for t in keys if t != MAL) / max(nm_n, 1)
    d3 = cm[mi] / (nm_c + eps)
    d4 = lm[mi] - lm.mean(axis=0)
    dm = np.vstack([M[t]["d"] for t in keys])
    nm_d = sum(M[t]["d"] * M[t]["n"] for t in keys if t != MAL) / max(nm_n, 1)
    d5 = dm[mi] / (nm_d + eps)
    return dict(D1=d1, D2=d2, D3=d3, D4=d4, D5=d5)

base = D_variants(pats)
val = D_variants([p for p in pats if p in VALID])
per_pat = {p: D_variants([p]) for p in pats}
d6 = np.nanmean(np.vstack([v["D1"] for v in per_pat.values() if "D1" in v]), axis=0)

R = pd.DataFrame({k: v for k, v in base.items()}, index=idx)
R["D6_per_patient_mean"] = d6
R["D7_cnv_validated"] = val.get("D1", np.nan)
R["scoreable"] = feas["scoreable"].reindex(idx).fillna(False).astype(bool).values
R.to_csv(f"{OUT}/p9_enrichment_variants.csv")

e = R[R["scoreable"]]
cols = ["D1", "D2", "D3", "D4", "D5", "D6_per_patient_mean", "D7_cnv_validated"]
print(f"\n=== {len(e)} scoreable genes; how much does the measure depend on these choices? ===")


def sp(a, b):
    a = pd.Series(a).rank(); b = pd.Series(b).rank()
    a = a - a.mean(); b = b - b.mean()
    d = np.sqrt((a * a).sum() * (b * b).sum())
    return float((a * b).sum() / d) if d > 0 else np.nan


M = pd.DataFrame(index=cols, columns=cols, dtype=float)
for i in cols:
    for j in cols:
        M.loc[i, j] = sp(e[i], e[j])
print("rank correlation between variants:")
print(M.round(3).to_string())

print("\n=== key genes under every variant (rank of 597, 1 = most malignant-enriched) ===")
rk = e[cols].rank(ascending=False)
KEY = ["FOLH1", "STEAP1", "STEAP2", "CLDN3", "SYT7", "PODXL2", "PTPRF", "MARVELD2",
       "CD276", "PLAUR", "COL1A1"]
show = rk.reindex([g for g in KEY if g in rk.index]).astype(float)
show.insert(0, "D1_value", e["D1"].reindex(show.index).round(2))
print(show.round(0).to_string())

# ---- leave-one-patient-out on D1
print("\n=== leave-one-patient-out stability of the D1 ranking ===")
loo = {}
for p in pats:
    v = D_variants([q for q in pats if q != p])
    if "D1" in v:
        loo[f"minus_{p}"] = pd.Series(v["D1"], index=idx)
L = pd.DataFrame(loo).loc[e.index]
Lr = L.rank(ascending=False)
full = e["D1"].rank(ascending=False)
print(f"  rank correlation with the full-cohort ranking: "
      f"{np.mean([sp(full, Lr[c]) for c in Lr]):.3f} (mean over {len(Lr.columns)} folds)")
stab = pd.DataFrame({"full_rank": full, "worst_rank": Lr.max(axis=1),
                     "best_rank": Lr.min(axis=1)})
stab["rank_range"] = stab["worst_rank"] - stab["best_rank"]
print("\n  the key genes, rank range across leave-one-out folds:")
print(stab.reindex([g for g in KEY if g in stab.index]).round(0).to_string())
L.to_csv(f"{OUT}/p9_loo_enrichment.csv")

json.dump({"variant_rank_correlations": M.round(4).to_dict(),
           "n_scoreable": int(len(e)),
           "loo_mean_rank_correlation": float(np.mean([sp(full, Lr[c]) for c in Lr])),
           "key_gene_ranks": show.round(3).to_dict("index")},
          open(f"{OUT}/p9_01_results.json", "w"), indent=1)
print("\nsaved p9 step 1")
