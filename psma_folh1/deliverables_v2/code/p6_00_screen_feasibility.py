"""
p6_00 -- FEASIBILITY ONLY. Can the surfaceome be rescreened on malignant-cell specificity
         measured in METASTATIC tissue, with the 810 malignant cells available?

This is the gating question for a proposed rescreen, and it is not the rescreen. The paper's
tumour-cell-specificity criterion is currently computed from Human Protein Atlas single-cell data
of NORMAL tissue (p2_03_surfaceome.py: pass_specificity = frac_nontumour_sc < 0.25). That is the
criterion B7-H3 passed at 0.14 and then failed when re-measured in metastatic tissue, where 86% of
its expression is not malignant. Moving that measurement into metastatic tissue, and applying it
across the whole surfaceome rather than to a shortlist, is the proposal.

Whether it can be done at all depends on how many surfaceome genes are detected often enough in
810 malignant cells for a malignant-fraction estimate to mean anything. If the answer is a few
hundred, the rescreen is not a screen.

THRESHOLDS ARE FIXED HERE, BEFORE THE RESULT IS SEEN:
  scoreable       -- detected in >= 5% of malignant cells AND in >= 20 cells overall
  well-powered    -- detected in >= 10% of malignant cells
  precision       -- binomial standard error on the malignant share, reported per gene so the
                     attrition can be judged on precision rather than on a detection count alone

Nothing here scores, ranks or nominates a target. Standard library + numpy/pandas only.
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

MIN_FRAC_MALIG = 0.05      # fixed before running
MIN_CELLS_ANY = 20         # fixed before running
WELL_POWERED = 0.10        # fixed before running

surf = pd.read_csv(f"{OUT}/p2_surfaceome_full.csv", index_col=0)
universe = pd.read_csv(f"{OUT}/p2_surfaceome_sources.csv", index_col=0)
cells = pd.read_csv(f"{OUT}/p3_cells.csv.gz", index_col=0)
cnv = json.load(open(f"{OUT}/p4_06_results.json"))
validated = set(cnv["passing_patients"])
print(f"[0] surfaceome universe {len(universe)}, expressed+modelled {len(surf)}")
print(f"[0] cells {len(cells)}, malignant {(cells.cell_type=='malignant_epithelial').sum()}, "
      f"CNV-validated patients {sorted(validated)}")

MAL = "malignant_epithelial"
acc = {}          # gene -> [n_cells_detected, n_malig_detected, sum_all, sum_malig,
                  #          n_mal_det_validated, n_malig_validated_cells]
n_mal = n_all = n_mal_val = 0

for pat, grp in cells.groupby("patient"):
    f = f"{SC}/{pat}.csv.gz"
    if not os.path.exists(f):
        print(f"[!] {pat}: matrix missing")
        continue
    X = pd.read_csv(f, index_col=0)
    X = X.loc[:, X.columns.intersection(grp.index)]
    X = X[~X.index.duplicated(keep="first")]
    ct = grp.loc[X.columns, "cell_type"]
    ism = (ct == MAL).values
    isval = ism & (pat in validated)
    n_mal += int(ism.sum()); n_all += X.shape[1]; n_mal_val += int(np.sum(isval))
    V = X.values
    det = V > 0
    rows = dict(n_det_all=det.sum(axis=1), n_det_mal=det[:, ism].sum(axis=1),
                sum_all=V.sum(axis=1), sum_mal=V[:, ism].sum(axis=1),
                n_det_mal_val=det[:, isval].sum(axis=1) if isval.any()
                else np.zeros(V.shape[0], int))
    for i, g in enumerate(X.index):
        a = acc.setdefault(g, np.zeros(5, float))
        a[0] += rows["n_det_all"][i]; a[1] += rows["n_det_mal"][i]
        a[2] += rows["sum_all"][i];   a[3] += rows["sum_mal"][i]
        a[4] += rows["n_det_mal_val"][i]
    print(f"[1] {pat}: {X.shape[1]} cells ({int(ism.sum())} malignant)")

T = pd.DataFrame.from_dict(acc, orient="index",
                           columns=["n_det_all", "n_det_mal", "sum_all", "sum_mal",
                                    "n_det_mal_validated"])
T["frac_mal_cells_detected"] = T["n_det_mal"] / n_mal
T["malignant_share_of_expression"] = np.where(T["sum_all"] > 0, T["sum_mal"] / T["sum_all"], np.nan)
# binomial SE on the malignant share, using detected malignant cells as the effective n
p = T["malignant_share_of_expression"].clip(0, 1)
T["se_malignant_share"] = np.sqrt(p * (1 - p) / T["n_det_mal"].clip(lower=1))
T.loc[T["n_det_mal"] < 1, "se_malignant_share"] = np.nan

print(f"\n[2] totals: {n_all} cells, {n_mal} malignant, {n_mal_val} malignant in validated patients")

in_univ = T.index.intersection(universe.index)
in_surf = T.index.intersection(surf.index)
print(f"[2] surfaceome genes present in the single-cell matrices: "
      f"{len(in_univ)} of {len(universe)} universe, {len(in_surf)} of {len(surf)} modelled")

S = T.loc[in_surf].copy()
S["scoreable"] = (S["frac_mal_cells_detected"] >= MIN_FRAC_MALIG) & (S["n_det_all"] >= MIN_CELLS_ANY)
S["well_powered"] = S["frac_mal_cells_detected"] >= WELL_POWERED

print("\n=== ATTRITION (criteria fixed before running) ===")
print(f"  modelled surfaceome genes                       {len(surf):5d}")
print(f"  present in the single-cell matrices             {len(in_surf):5d}")
print(f"  detected in >=1 malignant cell                  {int((S['n_det_mal']>0).sum()):5d}")
print(f"  SCOREABLE (>={MIN_FRAC_MALIG:.0%} malignant cells, >={MIN_CELLS_ANY} cells overall)"
      f"       {int(S['scoreable'].sum()):5d}")
print(f"  WELL-POWERED (>={WELL_POWERED:.0%} of malignant cells)            "
      f"{int(S['well_powered'].sum()):5d}")

sc = S[S["scoreable"]]
if len(sc):
    print(f"\n  among scoreable genes, precision of the malignant share:")
    print(f"    median SE {sc['se_malignant_share'].median():.3f}; "
          f"{int((sc['se_malignant_share']<0.05).sum())} genes with SE < 0.05, "
          f"{int((sc['se_malignant_share']<0.10).sum())} with SE < 0.10")
    print(f"    median malignant cells detecting the gene: "
          f"{sc['n_det_mal'].median():.0f} of {n_mal}")

# where do the current shortlist and B7-H3 fall?
short = pd.read_csv(f"{OUT}/p2_target_prioritisation.csv", index_col=0)
print(f"\n=== the current 36-gene shortlist ===")
inS = S.index.intersection(short.index)
print(f"  present in single cell: {len(inS)} of {len(short)}; "
      f"scoreable: {int(S.loc[inS,'scoreable'].sum())}; "
      f"well-powered: {int(S.loc[inS,'well_powered'].sum())}")
for g in ["FOLH1", "CD276", "STEAP1", "STEAP2", "TACSTD2", "PLAUR"]:
    if g in S.index:
        r = S.loc[g]
        print(f"    {g:8s} detected in {r['frac_mal_cells_detected']:6.1%} of malignant cells, "
              f"malignant share {r['malignant_share_of_expression']:.3f} "
              f"(SE {r['se_malignant_share']:.3f})  {'scoreable' if r['scoreable'] else 'NOT scoreable'}")

S.sort_values("frac_mal_cells_detected", ascending=False).to_csv(f"{OUT}/p6_screen_feasibility.csv")
json.dump({"n_cells": n_all, "n_malignant": n_mal, "n_malignant_validated": n_mal_val,
           "thresholds": {"min_frac_malignant_cells": MIN_FRAC_MALIG,
                          "min_cells_any": MIN_CELLS_ANY, "well_powered": WELL_POWERED},
           "n_modelled_surfaceome": int(len(surf)),
           "n_present_single_cell": int(len(in_surf)),
           "n_scoreable": int(S["scoreable"].sum()),
           "n_well_powered": int(S["well_powered"].sum()),
           "median_se_scoreable": float(sc["se_malignant_share"].median()) if len(sc) else None},
          open(f"{OUT}/p6_00_results.json", "w"), indent=1)
print("\nsaved p6 feasibility")
