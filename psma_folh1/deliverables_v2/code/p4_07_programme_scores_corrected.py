"""
p4_07 -- does the Phase 3 programme result survive a properly controlled module score?

Phase 3 scored programmes as the mean z-scored expression of their genes (p3_01.score). That has
no control-gene subtraction, so a cell that detects more genes scores higher on EVERY programme.
Because the PSMA-high patients are sequenced more deeply than the PSMA-low patients (median 1,689
vs 1,114 genes per malignant cell, p4_03), this artefact pushes programme scores UP in the
PSMA-high group -- which is the same direction as the Phase 3 conclusion that EMT, inflammation
and hypoxia are not elevated in PSMA-low cells. The headline result could therefore be an
artefact of depth rather than a refutation of the bulk claim.

This script re-scores the same programmes three ways and compares:
  raw        -- as Phase 3 did it (mean z-score, no control)
  corrected  -- Seurat AddModuleScore with expression-bin-matched control genes
  + depth    -- corrected scores, partial correlation given the cell's detected-gene count

If the Phase 3 conclusion holds under all three, it is safe. If it only holds raw, it is not.

Standard library + numpy/pandas only.
"""
import json
import os

import numpy as np
import pandas as pd

OUT = "results"
DATA = os.environ.get("PSMA_DATA",
                      "/tmp/claude-0/-home-user-cloude/"
                      "a7bfcead-6f81-5243-ba6f-8839a5b9ecee/scratchpad/repl/data")
SC = f"{DATA}/sc143791"
RNG = np.random.default_rng(20261201)
NPERM = 2000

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


def rankdata(x):
    x = np.asarray(x, float); o = np.argsort(x, kind="mergesort")
    r = np.empty(len(x)); s = x[o]; i = 0
    while i < len(x):
        j = i
        while j + 1 < len(x) and s[j + 1] == s[i]:
            j += 1
        r[o[i:j + 1]] = 0.5 * (i + j) + 1.0
        i = j + 1
    return r


def pearson(a, b):
    a = np.asarray(a, float) - np.mean(a); b = np.asarray(b, float) - np.mean(b)
    d = np.sqrt((a * a).sum() * (b * b).sum())
    return float((a * b).sum() / d) if d > 0 else np.nan


def spearman(a, b):
    return pearson(rankdata(a), rankdata(b))


def partial_spearman(a, b, c):
    ra, rb, rc = rankdata(a), rankdata(b), rankdata(c)
    X = np.column_stack([np.ones(len(rc)), rc])
    res = lambda y: y - X @ np.linalg.lstsq(X, y, rcond=None)[0]
    return pearson(res(ra), res(rb))


def raw_score(L, genes):
    g = [x for x in dict.fromkeys(genes) if x in L.index]
    if not g:
        return pd.Series(np.nan, index=L.columns)
    sub = L.loc[g]
    z = sub.sub(sub.mean(axis=1), axis=0).div(sub.std(axis=1).replace(0, np.nan), axis=0)
    return z.mean(axis=0, skipna=True)


def ctrl_score(L, genes, nbin=24, nctrl=100, rng=None):
    rng = rng or np.random.default_rng(0)
    names = np.asarray(L.index)
    bins = pd.qcut(pd.Series(L.mean(axis=1).to_numpy()).rank(method="first"),
                   nbin, labels=False).to_numpy()
    want = set(genes)
    gpos = np.array([i for i, n in enumerate(names) if n in want], dtype=int)
    if gpos.size == 0:
        return pd.Series(np.nan, index=L.columns)
    by_bin = {b: np.where(bins == b)[0] for b in np.unique(bins)}
    ctrl = []
    for i in gpos:
        pool = by_bin[bins[i]]
        pool = pool[pool != i]
        if pool.size:
            ctrl.append(rng.choice(pool, size=min(nctrl, pool.size), replace=False))
    sc = L.iloc[gpos].mean(axis=0)
    if ctrl:
        sc = sc - L.iloc[np.unique(np.concatenate(ctrl))].mean(axis=0)
    return sc


def mean_within_patient(y, x, pid, min_cells=20):
    v = []
    for q in np.unique(pid):
        s = pid == q
        if s.sum() >= min_cells and np.ptp(y[s]) > 0 and np.ptp(x[s]) > 0:
            v.append(spearman(y[s], x[s]))
    return (float(np.mean(v)) if v else np.nan), v


def perm_p(y, x, pid, nperm=NPERM):
    obs, _ = mean_within_patient(y, x, pid)
    if np.isnan(obs):
        return obs, np.nan
    ix = [np.where(pid == q)[0] for q in np.unique(pid)]
    c = 0
    for _ in range(nperm):
        yp = y.copy()
        for k in ix:
            yp[k] = RNG.permutation(yp[k])
        s, _ = mean_within_patient(yp, x, pid)
        if not np.isnan(s) and abs(s) >= abs(obs) - 1e-12:
            c += 1
    return obs, (c + 1) / (nperm + 1)


cells = pd.read_csv(f"{OUT}/p3_cells.csv.gz", index_col=0)
mal_idx = cells.index[cells.cell_type == "malignant_epithelial"]
frames = []
for pat, grp in cells.groupby("patient"):
    f = f"{SC}/{pat}.csv.gz"
    if not os.path.exists(f):
        continue
    X = pd.read_csv(f, index_col=0)
    X = X.loc[:, X.columns.intersection(grp.index)]
    X = X[~X.index.duplicated(keep="first")]
    L = np.log1p(X / X.sum(axis=0).replace(0, np.nan) * 1e4).fillna(0.0)
    rng = np.random.default_rng(11)
    out = pd.DataFrame(index=L.columns)
    for p, genes in PROGRAMMES.items():
        out[f"raw_{p}"] = raw_score(L, genes)
        out[f"ctrl_{p}"] = ctrl_score(L, genes, rng=rng)
    out["expr_FOLH1"] = L.loc["FOLH1"] if "FOLH1" in L.index else 0.0
    out["n_genes"] = (X > 0).sum(axis=0).reindex(L.columns)
    out["patient"] = pat
    frames.append(out)
    print(f"[1] {pat}: {X.shape[1]} cells scored")

S = pd.concat(frames)
mal = S.loc[S.index.intersection(mal_idx)].copy()
pid = mal["patient"].values
folh1 = mal["expr_FOLH1"].values
ng = mal["n_genes"].values.astype(float)
print(f"\n[2] {len(mal)} malignant cells\n")

# does the raw score track depth more than the corrected one?
print("=== A  correlation of each programme score with the cell's detected-gene count ===")
rows = []
for p in PROGRAMMES:
    rows.append(dict(programme=p, raw_vs_depth=spearman(mal[f"raw_{p}"].values, ng),
                     corrected_vs_depth=spearman(mal[f"ctrl_{p}"].values, ng)))
D = pd.DataFrame(rows).set_index("programme")
print(D.round(3).to_string())

print("\n=== B  within-cell correlation with FOLH1: raw vs corrected vs depth-adjusted ===")
rows = []
for p in PROGRAMMES:
    xr, xc = mal[f"raw_{p}"].values, mal[f"ctrl_{p}"].values
    mwr, pr = perm_p(folh1.copy(), xr, pid)
    mwc, pc = perm_p(folh1.copy(), xc, pid)
    rows.append(dict(programme=p,
                     raw_within_patient_rho=mwr, raw_p=pr,
                     corrected_within_patient_rho=mwc, corrected_p=pc,
                     corrected_partial_depth=partial_spearman(folh1, xc, ng)))
B = pd.DataFrame(rows).set_index("programme")
print(B.round(4).to_string())

print("\n=== C  the Phase 3 comparison: PSMA-low vs PSMA-high patients, corrected scores ===")
pbf = mal.groupby("patient")["expr_FOLH1"].mean().sort_values()
lo, hi = pbf.index[:4].tolist(), pbf.index[-4:].tolist()
import itertools
ASSIGN = list(itertools.combinations(range(8), 4))
rows = []
for p in PROGRAMMES:
    for kind in ["raw", "ctrl"]:
        pb = mal.groupby("patient")[f"{kind}_{p}"].mean()
        a, b = pb.loc[lo].values, pb.loc[hi].values
        pool = np.concatenate([a, b]); obs = a.mean() - b.mean()
        pv = sum(1 for c in ASSIGN
                 if abs(pool[np.isin(np.arange(8), c)].mean()
                        - pool[~np.isin(np.arange(8), c)].mean()) >= abs(obs) - 1e-12) / len(ASSIGN)
        rows.append(dict(programme=p, score=kind, psma_low=float(a.mean()),
                         psma_high=float(b.mean()), difference=float(obs), exact_p=pv))
C = pd.DataFrame(rows).set_index(["programme", "score"])
print(C.round(4).to_string())

res = {"score_vs_depth": D.round(5).to_dict("index"),
       "within_cell": B.round(5).to_dict("index"),
       "psma_low_vs_high": C.round(5).reset_index().to_dict("records"),
       "psma_low_patients": lo, "psma_high_patients": hi}
D.to_csv(f"{OUT}/p4_score_vs_depth.csv")
B.to_csv(f"{OUT}/p4_programme_within_cell_corrected.csv")
C.to_csv(f"{OUT}/p4_programme_lowhigh_corrected.csv")
json.dump(res, open(f"{OUT}/p4_07_results.json", "w"), indent=1)
print("\nsaved p4 step 7")
