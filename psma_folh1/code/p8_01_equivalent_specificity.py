"""
p8_01 -- Is the normal-versus-metastatic specificity gap real, or an artefact of how the two
         quantities were computed?

The Phase 6 comparison was not like for like, and the objection that prompted this script is
correct. Two differences, and the second is larger than the first:

  1  WEIGHTING. The published measure uses Human Protein Atlas nCPM, which is one normalised
     value per CELL TYPE, so cell types are weighted equally. p6 summed RAW UMI COUNTS over
     CELLS in the metastatic data, so cell types are weighted by how many cells were captured.
     Malignant cells are 4.8% of GSE143791, so that alone pushes the malignant share down.

  2  BASELINE. The published measure divides a sum over 21 immune and stromal cell types by a sum
     over 155 cell types drawn from every tissue. A gene expressed uniformly in all 155 therefore
     scores 21/155 = 0.135, against a published pass threshold of 0.25. The metastatic measure
     divides over 8 non-malignant types of 9. The two have completely different null points, so
     the same numeric threshold means different things in each.

This script recomputes the metastatic quantity several ways and reports all of them, including
the one that reproduces p6, so the contribution of each choice is visible:

  A  count share            raw UMI counts over cells            (what p6 did)
  B  cell-type equal        mean CP10K per cell type, equal weight (matches HPA's weighting)
  C  patient-level          B computed per patient, then averaged across patients
  D  intrinsic specificity  mean CP10K in malignant / mean across the 9 cell-type means --
                            a fold-enrichment that does not depend on tissue composition at all
  E  baseline-normalised    each measure divided by its own uniform-expression null, so the two
                            datasets can be compared on a common scale

Nothing is assumed about the outcome. If the Phase 6 conclusion does not survive B, C and E, that
is the finding and the manuscript will be corrected to match.

Standard library + numpy/pandas only.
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

# ------------------------------------------------------------------ HPA baseline
hpa = pd.read_csv(f"{DATA}/rna_single_cell_type.tsv", sep="\t")
hpa.columns = ["gid", "gene", "cell_type", "ncpm"]
IMM = ['macrophage', 'monocyte', 'granulocyte', 'neutrophil', 't-cell', 'b-cell', 'nk-',
       'dendritic', 'kupffer', 'microglial', 'langerhans', 'plasma cell', 'erythroid',
       'hofbauer', 'mast']
STR = ['fibroblast', 'endothelial', 'smooth muscle', 'peritubular', 'mesenchy', 'pericyte',
       'adipocyte']
hpa["ct"] = hpa["cell_type"].str.lower()
hpa["nt"] = (hpa["ct"].str.contains("|".join(IMM)) | hpa["ct"].str.contains("|".join(STR)))
types = hpa[["cell_type", "nt"]].drop_duplicates()
n_nt, n_all = int(types["nt"].sum()), len(types)
HPA_BASE = n_nt / n_all
print(f"[0] HPA: {n_all} cell types, {n_nt} immune/stromal")
print(f"[0] a uniformly expressed gene scores {HPA_BASE:.4f} on the published measure, "
      f"against a pass threshold of 0.25")
print(f"[0] i.e. the published criterion passes anything below "
      f"{0.25/HPA_BASE:.2f}x the uniform baseline")

# ------------------------------------------------------------------ metastatic, several ways
cells = pd.read_csv(f"{OUT}/p3_cells.csv.gz", index_col=0)
surf = pd.read_csv(f"{OUT}/p2_surfaceome_full.csv", index_col=0)
feas = pd.read_csv(f"{OUT}/p6_screen_feasibility.csv", index_col=0)
ctypes = sorted(cells["cell_type"].unique())
MET_BASE = (len(ctypes) - 1) / len(ctypes)
print(f"[0] metastatic: {len(ctypes)} cell types; uniform baseline for the non-malignant share "
      f"= {MET_BASE:.4f}")
print(f"[0] cells: {len(cells)}, malignant {(cells.cell_type==MAL).sum()} "
      f"({100*(cells.cell_type==MAL).mean():.1f}%)")

# accumulate per (gene, cell_type): summed CP10K and cell count, pooled and per patient
pool_sum, pool_n = {}, {}
pat_sum, pat_n = {}, {}
raw_mal, raw_all = {}, {}

for pat, grp in cells.groupby("patient"):
    f = f"{SC}/{pat}.csv.gz"
    if not os.path.exists(f):
        continue
    X = pd.read_csv(f, index_col=0)
    X = X.loc[:, X.columns.intersection(grp.index)]
    X = X[~X.index.duplicated(keep="first")]
    ct = grp.loc[X.columns, "cell_type"].values
    V = X.values.astype(np.float64)
    tot = V.sum(axis=0); tot[tot == 0] = np.nan
    C = V / tot * 1e4                       # CP10K per cell
    genes = list(X.index)
    for t in np.unique(ct):
        m = ct == t
        s = np.nan_to_num(C[:, m]).sum(axis=1); k = int(m.sum())
        for arr, key in ((pool_sum, (t,)), (pat_sum, (pat, t))):
            d = arr.setdefault(key, {})
            for i, g in enumerate(genes):
                d[g] = d.get(g, 0.0) + s[i]
        (pool_n if len(( t,))==1 else None)
        pool_n[t] = pool_n.get(t, 0) + k
        pat_n[(pat, t)] = pat_n.get((pat, t), 0) + k
    ism = ct == MAL
    sm = V[:, ism].sum(axis=1); sa = V.sum(axis=1)
    for i, g in enumerate(genes):
        raw_mal[g] = raw_mal.get(g, 0.0) + sm[i]
        raw_all[g] = raw_all.get(g, 0.0) + sa[i]
    print(f"[1] {pat}: {X.shape[1]} cells")

all_genes = sorted(set().union(*[set(d) for d in pool_sum.values()]))
idx = [g for g in all_genes if g in surf.index]
print(f"\n[2] {len(idx)} modelled surfaceome genes present")

# mean CP10K per cell type (pooled)
M = pd.DataFrame({t: pd.Series(pool_sum[(t,)]).reindex(idx) / max(pool_n[t], 1) for t in ctypes})
rowsum = M.sum(axis=1)
B_nontumour = 1 - (M[MAL] / rowsum.replace(0, np.nan))        # cell-type equal weighting
D_intrinsic = M[MAL] / (rowsum / len(ctypes)).replace(0, np.nan)   # fold over the mean cell type
A_nontumour = 1 - pd.Series(raw_mal).reindex(idx) / pd.Series(raw_all).reindex(idx).replace(0, np.nan)

# patient-level version of B
pat_frames = []
for pat in sorted(cells["patient"].unique()):
    cols = {}
    for t in ctypes:
        k = pat_n.get((pat, t), 0)
        if k >= 5:
            cols[t] = pd.Series(pat_sum[(pat, t)]).reindex(idx) / k
    if MAL in cols and len(cols) >= 5:
        Mp = pd.DataFrame(cols); rs = Mp.sum(axis=1)
        pat_frames.append((1 - Mp[MAL] / rs.replace(0, np.nan)).rename(pat))
C_nontumour = pd.concat(pat_frames, axis=1).mean(axis=1) if pat_frames else pd.Series(np.nan, index=idx)
print(f"[2] patient-level estimate from {len(pat_frames)} patients")

R = pd.DataFrame({
    "A_count_share_nontumour": A_nontumour,
    "B_celltype_equal_nontumour": B_nontumour,
    "C_patient_level_nontumour": C_nontumour,
    "D_intrinsic_fold_malignant": D_intrinsic,
    "hpa_nontumour": surf["frac_nontumour_sc"].reindex(idx),
    "scoreable": feas["scoreable"].reindex(idx).fillna(False).astype(bool),
})
R["A_over_baseline"] = R["A_count_share_nontumour"] / MET_BASE
R["B_over_baseline"] = R["B_celltype_equal_nontumour"] / MET_BASE
R["hpa_over_baseline"] = R["hpa_nontumour"] / HPA_BASE
R.to_csv(f"{OUT}/p8_equivalent_specificity.csv")

e = R[R["scoreable"]].dropna(subset=["hpa_nontumour", "B_celltype_equal_nontumour"])
print(f"\n=== {len(e)} scoreable genes with all measures ===")
print(e[["hpa_nontumour", "A_count_share_nontumour", "B_celltype_equal_nontumour",
         "C_patient_level_nontumour", "D_intrinsic_fold_malignant"]].median().round(4).to_string())

print("\n=== how many pass, by measure and threshold ===")
print(f"{'measure':34s} {'thr 0.25':>9} {'thr 0.50':>9} {'thr 0.75':>9}")
for lab, col in [("HPA (published)", "hpa_nontumour"),
                 ("A  count share (Phase 6)", "A_count_share_nontumour"),
                 ("B  cell-type equal", "B_celltype_equal_nontumour"),
                 ("C  patient-level", "C_patient_level_nontumour")]:
    v = e[col].dropna()
    print(f"{lab:34s} {int((v<0.25).sum()):>9} {int((v<0.50).sum()):>9} {int((v<0.75).sum()):>9}")

print("\n=== on a common scale: each measure divided by its own uniform baseline ===")
print(f"  published criterion = pass below {0.25/HPA_BASE:.2f}x baseline")
for lab, col, base in [("HPA", "hpa_over_baseline", HPA_BASE),
                       ("A count share", "A_over_baseline", MET_BASE),
                       ("B cell-type equal", "B_over_baseline", MET_BASE)]:
    v = e[col].dropna()
    print(f"  {lab:20s} median {v.median():.3f}x baseline; "
          f"{int((v < 0.25/HPA_BASE).sum())} of {len(v)} below the published multiple")

print("\n=== key genes, every measure ===")
KEY = ["FOLH1", "STEAP1", "STEAP2", "CD276", "TACSTD2", "PSCA", "PLAUR", "COL1A1", "MARVELD2"]
print(e.reindex([g for g in KEY if g in e.index])[
    ["hpa_nontumour", "A_count_share_nontumour", "B_celltype_equal_nontumour",
     "C_patient_level_nontumour", "D_intrinsic_fold_malignant"]].round(3).to_string())

json.dump({"hpa_cell_types": n_all, "hpa_nontumour_types": n_nt, "hpa_uniform_baseline": HPA_BASE,
           "published_threshold_as_multiple_of_baseline": 0.25 / HPA_BASE,
           "met_cell_types": len(ctypes), "met_uniform_baseline": MET_BASE,
           "n_scoreable_with_all_measures": int(len(e)),
           "medians": e[["hpa_nontumour", "A_count_share_nontumour",
                         "B_celltype_equal_nontumour", "C_patient_level_nontumour",
                         "D_intrinsic_fold_malignant"]].median().round(5).to_dict(),
           "pass_counts": {lab: {str(t): int((e[col].dropna() < t).sum()) for t in (.25, .5, .75)}
                           for lab, col in [("hpa", "hpa_nontumour"),
                                            ("A_count_share", "A_count_share_nontumour"),
                                            ("B_celltype_equal", "B_celltype_equal_nontumour"),
                                            ("C_patient_level", "C_patient_level_nontumour")]}},
          open(f"{OUT}/p8_01_results.json", "w"), indent=1)
print("\nsaved p8 step 1")
