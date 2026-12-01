"""
p8_02 -- How much of "no target passes" is biology, and how much is where the thresholds sit?

The Phase 6 screen reported zero survivors at its pre-registered thresholds. Zero is a strong
claim and it is worth knowing how far it is from one. STEAP1's tumour-to-normal contrast is
-2.125 against a pass threshold of -2.0: it misses by 0.13 log2 units, about 9% in linear
expression. That is close enough that the headline deserves a stability analysis rather than a
single number.

This script does not change the pre-registered thresholds. It varies all three over a grid and
reports how the survivor count and its membership move, so that the result can be stated as
"stable" or "threshold-dependent" on evidence.

The specificity measure is a parameter, because p8_01 shows the Phase 6 measure was not computed
equivalently to the published one. Every available measure is run.

Standard library + numpy/pandas only.
"""
import itertools
import json
import os

import numpy as np
import pandas as pd

OUT = os.environ.get("PSMA_OUT", "results")

T = pd.read_csv(f"{OUT}/p6_rescreen_full.csv", index_col=0)
P8 = pd.read_csv(f"{OUT}/p8_equivalent_specificity.csv", index_col=0)
T = T.join(P8[[c for c in P8.columns if c not in T.columns]], how="left")
e = T[T["scoreable"].fillna(False).astype(bool)].copy()
print(f"[0] {len(e)} scoreable genes")

ABUND = [0.30, 0.40, 0.50, 0.60, 0.70]
SELECT = [-1.5, -2.0, -2.125, -2.5, -3.0, -3.5, -4.0]
SPEC_COLS = {"A count share (Phase 6)": "A_count_share_nontumour",
             "B cell-type equal": "B_celltype_equal_nontumour",
             "C patient-level": "C_patient_level_nontumour"}
SPEC_THR = [0.25, 0.50, 0.75]
# D is the baseline-free measure: fold enrichment of a gene in malignant cells over the mean
# cell type. It does not depend on tissue composition or on how many cell types a reference
# happens to contain, which is what made A, B and the published measure incomparable. Its
# thresholds are expressed as a fraction of FOLH1's own value, exactly as the contrast criterion
# is benchmarked against PSMA's own contrast.
D_COL = "D_intrinsic_fold_malignant"
D_FRACTIONS = [0.25, 0.50, 0.75]
PRE = {"abundance": 0.50, "selectivity": -2.0, "specificity_nontumour": 0.50}

rows, membership = [], {}
for sname, scol in SPEC_COLS.items():
    if scol not in e:
        continue
    for a, sel, sp in itertools.product(ABUND, SELECT, SPEC_THR):
        m = ((e["su2c_low_pos_frac"] >= a) & (e["contrast_vs_PSMA_benchmark"] > sel)
             & (e[scol] < sp))
        g = sorted(e.index[m.fillna(False)])
        rows.append(dict(specificity_measure=sname, abundance=a, selectivity=sel,
                         specificity_thr=sp, n_pass=len(g),
                         is_prespecified=(a == PRE["abundance"] and sel == PRE["selectivity"]
                                          and sp == PRE["specificity_nontumour"]),
                         genes=";".join(g)))
        for x in g:
            membership[x] = membership.get(x, 0) + 1

# the baseline-free measure, benchmarked against FOLH1
if D_COL in e and "FOLH1" in e.index and np.isfinite(e.loc["FOLH1", D_COL]):
    folh1_d = float(e.loc["FOLH1", D_COL])
    print(f"\n[0] FOLH1's intrinsic malignant enrichment = {folh1_d:.2f}x the mean cell type")
    for a_, sel, fr in itertools.product(ABUND, SELECT, D_FRACTIONS):
        thr = fr * folh1_d
        m = ((e["su2c_low_pos_frac"] >= a_) & (e["contrast_vs_PSMA_benchmark"] > sel)
             & (e[D_COL] >= thr))
        g = sorted(e.index[m.fillna(False)])
        rows.append(dict(specificity_measure=f"D intrinsic (>= {fr:.0%} of FOLH1)",
                         abundance=a_, selectivity=sel, specificity_thr=round(thr, 3),
                         n_pass=len(g), is_prespecified=False, genes=";".join(g)))
        for x in g:
            membership[x] = membership.get(x, 0) + 1

G = pd.DataFrame(rows)
G.to_csv(f"{OUT}/p8_threshold_grid.csv", index=False)
n_cells = len(G)
print(f"\n=== {n_cells} threshold combinations ({len(SPEC_COLS)} measures x {len(ABUND)} x "
      f"{len(SELECT)} x {len(SPEC_THR)}) ===")
print(f"  combinations yielding ZERO survivors: {int((G.n_pass==0).sum())} "
      f"({100*(G.n_pass==0).mean():.1f}%)")
print(f"  median survivors: {G.n_pass.median():.0f}; max {G.n_pass.max()}")

print("\n=== survivor count by specificity measure, at the pre-registered abundance and "
      "selectivity (0.50, -2.0) ===")
sub = G[(G.abundance == 0.50) & (G.selectivity == -2.0)]
print(sub.pivot_table(index="specificity_measure", columns="specificity_thr",
                      values="n_pass").to_string())

print("\n=== sensitivity to the selectivity threshold alone (abundance 0.50) ===")
for sname in SPEC_COLS:
    s2 = G[(G.specificity_measure == sname) & (G.abundance == 0.50)]
    if s2.empty:
        continue
    print(f"\n  {sname}")
    print("   " + s2.pivot_table(index="selectivity", columns="specificity_thr",
                                 values="n_pass").to_string().replace("\n", "\n   "))

print("\n=== genes appearing most often across the whole grid ===")
mm = pd.Series(membership).sort_values(ascending=False)
if len(mm):
    top = mm.head(20).to_frame("n_combinations")
    top["pct_of_grid"] = (100 * top["n_combinations"] / n_cells).round(1)
    for c in ["su2c_low_pos_frac", "contrast_vs_PSMA_benchmark",
              "A_count_share_nontumour", "B_celltype_equal_nontumour"]:
        if c in e:
            top[c] = e[c].reindex(top.index).round(3)
    print(top.to_string())
else:
    print("  none")

print("\n=== how close is the pre-registered result to non-zero? ===")
base = e[(e["su2c_low_pos_frac"] >= 0.50) & (e["A_count_share_nontumour"] < 0.50)]
if len(base):
    near = base.nlargest(8, "contrast_vs_PSMA_benchmark")[
        ["contrast_vs_PSMA_benchmark", "su2c_low_pos_frac", "A_count_share_nontumour"]]
    near["misses_by"] = (-2.0 - near["contrast_vs_PSMA_benchmark"]).round(3)
    print("  genes passing abundance and specificity, ranked by contrast:")
    print(near.round(3).to_string())

json.dump({"n_combinations": int(n_cells),
           "pct_zero": float(100 * (G.n_pass == 0).mean()),
           "median_survivors": float(G.n_pass.median()),
           "max_survivors": int(G.n_pass.max()),
           "prespecified": PRE,
           "gene_frequency": {k: int(v) for k, v in mm.items()} if len(mm) else {}},
          open(f"{OUT}/p8_02_results.json", "w"), indent=1)
print("\nsaved p8 step 2")
