"""
p4_05 -- score Weng et al.'s own archetype signatures in our cells, and test for target leakage.

Weng et al. (Nat Commun 2026;17:7727) publish their six archetype module signatures as
Supplementary Data 8 (CC BY). Scoring those exact signatures in GSE143791 removes the main
weakness of p4_01, which had to approximate their modules with our own programme signatures.

It also exposes a problem. FOLH1 is itself one of the 25 genes in their AR module. Cells are
assigned to an archetype by which module scores highest, so a FOLH1-high cell is more likely to
be called an AR-archetype cell BECAUSE of its FOLH1. Their Fig. 7h finding -- that FOLH1 is
highest in AR-archetype cells and falls across the other archetypes -- is therefore partly
circular, and their reported correlation between FOLH1 and the AR module score (rho = 0.58-0.60)
is inflated by the same leakage. This is the error we removed from our own pipeline in Phase 1,
where FOLH1 sits inside the ELF5, ELF3, AR and VDR regulons.

The test: repeat their analysis with their signatures as published, then with FOLH1 removed from
the AR module, and report how much of the effect was leakage.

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
SIG = os.environ.get("WENG_MODULES",
                     "/tmp/claude-0/-home-user-cloude/"
                     "a7bfcead-6f81-5243-ba6f-8839a5b9ecee/scratchpad/natcomms/sx/"
                     "weng_modules.json")
RNG = np.random.default_rng(20261201)
NPERM = 2000


def rankdata(x):
    x = np.asarray(x, float)
    o = np.argsort(x, kind="mergesort")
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


def auc(a, b):
    r = rankdata(np.concatenate([np.asarray(a, float), np.asarray(b, float)]))
    na = len(a)
    return float((r[:na].sum() - na * (na + 1) / 2) / (na * len(b)))


def partial_spearman(a, b, c):
    """Spearman of a vs b controlling for c, via Pearson on residual ranks."""
    ra, rb, rc = rankdata(a), rankdata(b), rankdata(c)
    X = np.column_stack([np.ones(len(rc)), rc])
    res = lambda y: y - X @ np.linalg.lstsq(X, y, rcond=None)[0]
    return pearson(res(ra), res(rb))


def module_score(L, genes, nbin=24, nctrl=100, rng=None):
    """
    Seurat AddModuleScore: mean expression of the module's genes minus the mean of control genes
    matched on expression bin. The control subtraction is what removes the per-cell detection
    effect -- a cell that detects more genes scores higher on EVERY gene set without it, which
    would manufacture a positive correlation with any detected gene, FOLH1 included.
    """
    rng = rng or np.random.default_rng(0)
    names = np.asarray(L.index)
    mu = L.mean(axis=1).to_numpy()
    bins = pd.qcut(pd.Series(mu).rank(method="first"), nbin, labels=False).to_numpy()
    want = set(genes)
    gpos = np.array([i for i, n in enumerate(names) if n in want], dtype=int)
    if gpos.size == 0:
        return pd.Series(np.nan, index=L.columns), 0
    by_bin = {b: np.where(bins == b)[0] for b in np.unique(bins)}
    ctrl = []
    for i in gpos:
        pool = by_bin[bins[i]]
        pool = pool[pool != i]
        if pool.size:
            ctrl.append(rng.choice(pool, size=min(nctrl, pool.size), replace=False))
    sc = L.iloc[gpos].mean(axis=0)
    if ctrl:
        cpos = np.unique(np.concatenate(ctrl))
        sc = sc - L.iloc[cpos].mean(axis=0)
    return sc, int(gpos.size)


def mean_within_patient(y, x, pid, min_cells=20):
    v = []
    for q in np.unique(pid):
        s = pid == q
        if s.sum() >= min_cells and np.ptp(y[s]) > 0 and np.ptp(x[s]) > 0:
            v.append(spearman(y[s], x[s]))
    return (float(np.mean(v)) if v else np.nan), v


def perm_p(y, x, pid, nperm=NPERM):
    obs, v = mean_within_patient(y, x, pid)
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


sig = {k: list(dict.fromkeys(v)) for k, v in json.load(open(SIG)).items()}
print("[0] Weng et al. Supplementary Data 8 signatures:")
for k, v in sig.items():
    print(f"    {k:14s} {len(v):4d} genes" + ("   <-- contains FOLH1" if "FOLH1" in v else ""))

cells = pd.read_csv(f"{OUT}/p3_cells.csv.gz", index_col=0)
mal_idx = cells.index[cells.cell_type == "malignant_epithelial"]

# ------------------------------------------------------------------ score their modules
frames = []
for pat, grp in cells.groupby("patient"):
    f = f"{SC}/{pat}.csv.gz"
    if not os.path.exists(f):
        continue
    X = pd.read_csv(f, index_col=0)
    X = X.loc[:, X.columns.intersection(grp.index)]
    X = X[~X.index.duplicated(keep="first")]
    L = np.log1p(X / X.sum(axis=0).replace(0, np.nan) * 1e4).fillna(0.0)
    rng = np.random.default_rng(7)
    rec = {"patient": pat}
    out = pd.DataFrame(index=L.columns)
    for m, genes in sig.items():
        out[f"W_{m}"], rec[f"n_{m}"] = module_score(L, genes, rng=rng)
    # AR module with FOLH1 removed -- the leakage control
    out["W_AR_noFOLH1"], _ = module_score(L, [x for x in sig["AR"] if x != "FOLH1"], rng=rng)
    out["expr_FOLH1"] = L.loc["FOLH1"] if "FOLH1" in L.index else 0.0
    out["n_genes"] = (X > 0).sum(axis=0).reindex(L.columns)
    out["patient"] = pat
    out["cell_type"] = grp.loc[out.index, "cell_type"]
    frames.append(out)
    print(f"[1] {pat}: scored {X.shape[1]} cells; genes found per module "
          f"{ {k: v for k, v in rec.items() if k.startswith('n_')} }")

S = pd.concat(frames)
mal = S.loc[S.index.intersection(mal_idx)].copy()
print(f"\n[2] {len(mal)} malignant cells scored on Weng's signatures")
pid = mal["patient"].values
folh1 = mal["expr_FOLH1"].values
MODS = [c for c in mal.columns if c.startswith("W_") and c != "W_AR_noFOLH1"]

# ------------------------------------------------------------------ their Fig.7h, their signatures
print("\n=== A  Weng Fig.7h design with Weng's signatures: FOLH1 by dominant archetype ===")
for label, cols in [("as published (AR module contains FOLH1)", MODS),
                    ("FOLH1 removed from the AR module",
                     [c for c in MODS if c != "W_AR"] + ["W_AR_noFOLH1"])]:
    Zm = mal[cols]
    dom = Zm.idxmax(axis=1).str.replace("W_", "", regex=False).str.replace("_noFOLH1", "",
                                                                          regex=False).values
    rows = []
    for m in sorted(set(dom)):
        s = dom == m
        if s.sum() < 10:
            continue
        rows.append(dict(module=m, n_cells=int(s.sum()), mean_FOLH1=float(folh1[s].mean()),
                         pct_pos=float((folh1[s] > 0).mean()),
                         auc_vs_rest=auc(folh1[s], folh1[~s])))
    T = pd.DataFrame(rows).sort_values("mean_FOLH1", ascending=False).set_index("module")
    print(f"\n  -- {label}")
    print("  " + T.round(4).to_string().replace("\n", "\n  "))
    print(f"  ordering: {' > '.join(T.index)}")
    key = "published" if "published" in label else "FOLH1_removed"
    globals()[f"T_{key}"] = T

# ------------------------------------------------------------------ leakage in the correlation
print("\n=== B  how much of the FOLH1-AR module correlation is FOLH1 itself? ===")
r_with = spearman(folh1, mal["W_AR"].values)
r_without = spearman(folh1, mal["W_AR_noFOLH1"].values)
print(f"  rho(FOLH1, AR module as published)   = {r_with:+.3f}")
print(f"  rho(FOLH1, AR module without FOLH1)  = {r_without:+.3f}")
print(f"  inflation attributable to leakage    = {r_with - r_without:+.3f}")
print(f"  (Weng et al. report rho = 0.58-0.60 for this correlation)")

# ------------------------------------------------------------------ within-cell correlations
print("\n=== C  within-cell correlation of FOLH1 with each Weng module ===")
rows = []
ng = mal["n_genes"].values.astype(float)
for c in MODS + ["W_AR_noFOLH1"]:
    x = mal[c].values
    mw, p = perm_p(folh1.copy(), x, pid)
    rows.append(dict(module=c.replace("W_", ""), rho_pooled=spearman(folh1, x),
                     rho_partial_given_depth=partial_spearman(folh1, x, ng),
                     mean_within_patient_rho=mw, p_perm=p))
C = pd.DataFrame(rows).set_index("module")
print(C.round(4).to_string())

res = {"signature_sizes": {k: len(v) for k, v in sig.items()},
       "FOLH1_in_AR_module": "FOLH1" in sig["AR"],
       "ROR1_in_Inflammation_module": "ROR1" in sig.get("Inflammation", []),
       "targets_in_any_module": {g: [k for k, v in sig.items() if g in v]
                                 for g in ["CD276", "STEAP1", "STEAP2", "TACSTD2", "PLAUR"]},
       "n_malignant_scored": int(len(mal)),
       "fig7h_as_published": T_published.round(5).to_dict("index"),
       "fig7h_FOLH1_removed": T_FOLH1_removed.round(5).to_dict("index"),
       "rho_FOLH1_AR_module_published": r_with,
       "rho_FOLH1_AR_module_without_FOLH1": r_without,
       "leakage_inflation": r_with - r_without,
       "within_cell": C.round(5).to_dict("index"),
       "scoring": "Seurat AddModuleScore with expression-bin-matched control genes"}
T_published.to_csv(f"{OUT}/p4_weng_fig7h_published.csv")
T_FOLH1_removed.to_csv(f"{OUT}/p4_weng_fig7h_noFOLH1.csv")
C.to_csv(f"{OUT}/p4_weng_within_cell.csv")
mal[["patient", "cell_type", "expr_FOLH1", "n_genes"] + MODS + ["W_AR_noFOLH1"]].to_csv(
    f"{OUT}/p4_weng_module_scores.csv.gz")
json.dump(res, open(f"{OUT}/p4_05_results.json", "w"), indent=1)
print("\nsaved p4 step 5")
