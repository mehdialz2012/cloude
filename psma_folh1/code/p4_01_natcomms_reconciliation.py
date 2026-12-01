"""
p4_01 -- Reconciliation with Weng et al., Nat Commun 2026;17:7727 (doi 10.1038/s41467-026-74334-z)

Weng et al. report, in 164,726 tumour cells from 9 rapid-autopsy mCRPC patients, that
"the Inflammation and Glycolysis signatures were associated with lower FOLH1 levels"
(Wilcoxon p < 2.2e-16, their Fig. 7h), which appears to contradict our Phase 3 finding that
inflammation and hypoxia are NOT elevated in malignant cells of PSMA-low metastases.

Their primary data is controlled-access (EGA EGAS50000001312, requires human ethics approval),
so we cannot reanalyse it. Instead we test WHY the results differ, by running BOTH study designs
on the same cells (GSE143791, 810 malignant cells, 9 patients) and asking which design choice
flips the sign.

Their Fig. 7h design  : group tumour cells by dominant archetype module, compare FOLH1 BETWEEN groups.
Our Phase 3 design    : correlate FOLH1 with the programme score WITHIN tumour cells.
Their own Fig. 7i     : within-cell correlation under different AR contexts -- the legend reports
                        "the Inflammation Module correlated positively only in AR- cells;
                        Glycolysis showed no consistent correlation", i.e. their own within-cell
                        analysis does not reproduce their between-group claim.

Hypothesis tested here: the between-group design is confounded by the androgen axis, because the
AR module is by far the largest population (83,883 / 164,726 cells in their data) and AR is the
strongest positive correlate of FOLH1 (their rho = 0.48 for AR, 0.58-0.60 for the AR module).

Standard library + numpy/pandas only (no scipy): all statistics are implemented here so the
script runs in a bare environment.
"""
import json
import numpy as np
import pandas as pd

OUT = "results"
RNG = np.random.default_rng(20261201)
NPERM = 10000

# --------------------------------------------------------------------- statistics
def rankdata(x):
    """Average-tie ranks (scipy.stats.rankdata equivalent)."""
    x = np.asarray(x, float)
    order = np.argsort(x, kind="mergesort")
    r = np.empty(len(x), float)
    sx = x[order]
    i = 0
    while i < len(x):
        j = i
        while j + 1 < len(x) and sx[j + 1] == sx[i]:
            j += 1
        r[order[i:j + 1]] = 0.5 * (i + j) + 1.0
        i = j + 1
    return r


def pearson(a, b):
    a = np.asarray(a, float); b = np.asarray(b, float)
    a = a - a.mean(); b = b - b.mean()
    d = np.sqrt((a * a).sum() * (b * b).sum())
    return float((a * b).sum() / d) if d > 0 else np.nan


def spearman(a, b):
    return pearson(rankdata(a), rankdata(b))


def partial_spearman(a, b, c):
    """Spearman of a vs b controlling for c: Pearson of the residual ranks."""
    ra, rb, rc = rankdata(a), rankdata(b), rankdata(c)
    X = np.column_stack([np.ones(len(rc)), rc])
    res = lambda y: y - X @ np.linalg.lstsq(X, y, rcond=None)[0]
    return pearson(res(ra), res(rb))


def auc(a, b):
    """P(a > b) with ties at half == Mann-Whitney U / (n*m)."""
    a = np.asarray(a, float); b = np.asarray(b, float)
    r = rankdata(np.concatenate([a, b]))
    return float((r[:len(a)].sum() - len(a) * (len(a) + 1) / 2) / (len(a) * len(b)))


def mean_within_patient(y, x, pid, min_cells=20):
    """
    Mean within-patient Spearman rho. This isolates the question Weng et al.'s Fig. 7i asks
    -- does the programme score track FOLH1 inside a tumour -- from between-patient
    differences, which are the real unit of replication in a nine-patient cohort.
    """
    vals = []
    for q in np.unique(pid):
        sel = pid == q
        if sel.sum() >= min_cells and np.ptp(y[sel]) > 0 and np.ptp(x[sel]) > 0:
            vals.append(spearman(y[sel], x[sel]))
    return (float(np.mean(vals)) if vals else np.nan), vals


def perm_p_within_patient(y, x, pid, nperm=NPERM, min_cells=20):
    """
    Two-sided permutation p for the mean within-patient Spearman rho, shuffling y WITHIN
    patient. The null preserves every between-patient difference, so the test speaks only to
    the within-tumour association and cannot be inflated by patient-level structure.
    """
    obs, vals = mean_within_patient(y, x, pid, min_cells)
    if np.isnan(obs):
        return obs, np.nan, vals
    idx_by_p = [np.where(pid == q)[0] for q in np.unique(pid)]
    cnt = 0
    for _ in range(nperm):
        yp = y.copy()
        for ix in idx_by_p:
            yp[ix] = RNG.permutation(yp[ix])
        s, _ = mean_within_patient(yp, x, pid, min_cells)
        if not np.isnan(s) and abs(s) >= abs(obs) - 1e-12:
            cnt += 1
    return obs, (cnt + 1) / (nperm + 1), vals


# --------------------------------------------------------------------- data
d = pd.read_csv(f"{OUT}/p3_cells.csv.gz", index_col=0)
mal = d[d.cell_type == "malignant_epithelial"].copy()
print(f"[0] {len(d)} cells, {len(mal)} malignant, {mal.patient.nunique()} patients")

# Weng et al.'s six archetype modules mapped onto the programme scores we already compute.
# Their Inflammation module is "enriched for TNFa/NF-kB, hypoxia, IFN-gamma, IL2-STAT5" and their
# Glycolysis module "includes mTORC1 and HIF-a/hypoxia genes", so hypoxia is the closest
# available proxy for the glycolysis/hypoxia axis and is labelled as such throughout.
MODULES = {"AR": "prog_AR_axis", "Inflammation": "prog_inflammation",
           "Glycolysis/hypoxia": "prog_hypoxia", "Cycling": "prog_proliferation",
           "NE": "prog_NE", "EMT": "prog_EMT"}
res = {"source": "GSE143791 (Kfoury) malignant cells",
       "compared_with": "Weng et al. Nat Commun 2026;17:7727",
       "n_cells_total": int(len(d)), "n_malignant": int(len(mal)),
       "n_patients": int(mal.patient.nunique()),
       "module_mapping": MODULES}

Z = pd.DataFrame({k: (mal[v] - mal[v].mean()) / mal[v].std() for k, v in MODULES.items()},
                 index=mal.index)
folh1 = mal["expr_FOLH1"].values
pid = mal["patient"].values

# ===================================================================== R1
# Their Fig. 7h design: assign each cell to its dominant archetype, compare FOLH1 between groups.
print("\n=== R1  Weng Fig.7h design: FOLH1 BETWEEN dominant-archetype populations ===")
dom = Z.idxmax(axis=1).values
rows = []
for m in MODULES:
    sel = dom == m
    if sel.sum() < 10:
        continue
    rest = ~sel
    rows.append(dict(module=m, n_cells=int(sel.sum()),
                     mean_FOLH1=float(folh1[sel].mean()),
                     pct_FOLH1_pos=float((folh1[sel] > 0).mean()),
                     auc_vs_other_modules=auc(folh1[sel], folh1[rest])))
R1 = pd.DataFrame(rows).sort_values("mean_FOLH1", ascending=False).set_index("module")
print(R1.round(4).to_string())
res["R1_archetype_populations"] = R1.round(5).to_dict("index")

ar_auc = R1.loc["AR", "auc_vs_other_modules"] if "AR" in R1.index else np.nan
print(f"\n[R1] ordering by mean FOLH1: {' > '.join(R1.index)}")
print(f"[R1] AR-module cells vs all other modules: AUC = {ar_auc:.3f}")
res["R1_ordering"] = list(R1.index)

# Weng's own assignment rule (top 50% of module score, cells may belong to several modules)
print("\n[R1b] Weng's top-50% assignment rule (cells can belong to >1 module):")
rows = []
for m in MODULES:
    sel = (Z[m] >= Z[m].median()).values
    rows.append(dict(module=m, n_cells=int(sel.sum()),
                     mean_FOLH1=float(folh1[sel].mean()),
                     auc_vs_rest=auc(folh1[sel], folh1[~sel])))
R1b = pd.DataFrame(rows).sort_values("mean_FOLH1", ascending=False).set_index("module")
print(R1b.round(4).to_string())
res["R1b_top50_assignment"] = R1b.round(5).to_dict("index")

# ===================================================================== R2
# Our Phase 3 design, and their Fig. 7i design: correlation WITHIN cells.
print("\n=== R2  within-cell correlation of FOLH1 with each programme (our design = their Fig.7i) ===")
rows = []
for m, col in MODULES.items():
    x = mal[col].values
    mw, p, wp = perm_p_within_patient(folh1.copy(), x, pid)
    rows.append(dict(module=m, rho_pooled_cells=spearman(folh1, x),
                     mean_within_patient_rho=mw, p_perm_within_patient=p,
                     n_patients_evaluable=len(wp),
                     n_patients_rho_negative=int(sum(1 for v in wp if v < 0))))
R2 = pd.DataFrame(rows).set_index("module")
print(R2.round(4).to_string())
res["R2_within_cell_correlation"] = R2.round(5).to_dict("index")

# ===================================================================== R3
# Is the between-group result explained by the androgen axis?
print("\n=== R3  does adjusting for the AR axis explain the between-group result? ===")
ar = mal["prog_AR_axis"].values
rows = []
for m, col in MODULES.items():
    if m == "AR":
        continue
    x = mal[col].values
    rows.append(dict(module=m,
                     rho_crude=spearman(folh1, x),
                     rho_partial_given_AR=partial_spearman(folh1, x, ar),
                     rho_module_vs_AR=spearman(x, ar)))
R3 = pd.DataFrame(rows).set_index("module")
print(R3.round(4).to_string())
res["R3_partial_correlation"] = R3.round(5).to_dict("index")
res["rho_FOLH1_vs_AR_axis_malignant"] = float(spearman(folh1, ar))
print(f"\n[R3] rho(FOLH1, AR axis) in malignant cells = {spearman(folh1, ar):+.3f}")

# their Fig. 7i stratification: AR-positive vs AR-negative cells
print("\n[R3b] stratified by AR context (their Fig.7i): AR-axis above vs below the median")
hi = ar >= np.median(ar)
rows = []
for m, col in MODULES.items():
    if m == "AR":
        continue
    x = mal[col].values
    rows.append(dict(module=m, rho_AR_high=spearman(folh1[hi], x[hi]),
                     rho_AR_low=spearman(folh1[~hi], x[~hi])))
R3b = pd.DataFrame(rows).set_index("module")
print(R3b.round(4).to_string())
res["R3b_by_AR_context"] = R3b.round(5).to_dict("index")

# ===================================================================== R4
# Is the between-group contrast just the AR module's position?
print("\n=== R4  between-group contrast after removing the AR module ===")
keep = dom != "AR"
rows = []
for m in MODULES:
    if m == "AR":
        continue
    sel = (dom == m) & keep
    rest = keep & (dom != m)
    if sel.sum() < 10 or rest.sum() < 10:
        continue
    rows.append(dict(module=m, n_cells=int(sel.sum()), mean_FOLH1=float(folh1[sel].mean()),
                     auc_vs_other_nonAR=auc(folh1[sel], folh1[rest])))
R4 = pd.DataFrame(rows).sort_values("mean_FOLH1", ascending=False).set_index("module")
print(R4.round(4).to_string())
res["R4_excluding_AR_module"] = R4.round(5).to_dict("index")

infl_auc = R1.loc["Inflammation", "auc_vs_other_modules"] if "Inflammation" in R1.index else np.nan
infl_auc4 = R4.loc["Inflammation", "auc_vs_other_nonAR"] if "Inflammation" in R4.index else np.nan
print(f"\n[R4] Inflammation vs rest: AUC {infl_auc:.3f} with the AR module in, "
      f"{infl_auc4:.3f} with it out")

# ===================================================================== R5
# Weng et al. also report that CD276 and STEAP1/2 fall with FOLH1 in Glycolysis/Cycling
# populations, which bears directly on our retention claim. Test that here.
print("\n=== R5  Weng's target claim: are CD276/STEAP1/STEAP2 lower in Glycolysis/Cycling cells? ===")
gc = np.isin(dom, ["Glycolysis/hypoxia", "Cycling"])
rows = []
for g in ["FOLH1", "CD276", "STEAP1", "STEAP2", "TACSTD2"]:
    col = f"expr_{g}"
    if col not in mal:
        continue
    y = mal[col].values
    wpr = perm_p_within_patient(y.copy(), gc.astype(float), pid)
    rows.append(dict(gene=g, n_glyc_cycling=int(gc.sum()), n_other=int((~gc).sum()),
                     pct_pos_glyc_cycling=float((y[gc] > 0).mean()),
                     pct_pos_other=float((y[~gc] > 0).mean()),
                     auc_glyc_vs_other=auc(y[gc], y[~gc]),
                     mean_within_patient_rho=wpr[0], p_perm=wpr[1]))
R5 = pd.DataFrame(rows).set_index("gene")
print(R5.round(4).to_string())
res["R5_target_expression_in_glycolysis_cycling"] = R5.round(5).to_dict("index")

# --------------------------------------------------------------------- save
R1.to_csv(f"{OUT}/p4_archetype_populations.csv")
R2.to_csv(f"{OUT}/p4_within_cell_correlation.csv")
R3.to_csv(f"{OUT}/p4_partial_correlation.csv")
R5.to_csv(f"{OUT}/p4_targets_glycolysis_cycling.csv")
json.dump(res, open(f"{OUT}/p4_01_results.json", "w"), indent=1)
print("\nsaved p4 step 1")
