"""
p6_01 -- PRE-REGISTERED. Rescreen the surfaceome using malignant-cell specificity measured in
         METASTATIC tissue, instead of in normal tissue.

WHY. The paper screens 3,702 surfaceome genes on four criteria, of which the third is
tumour-cell specificity computed from Human Protein Atlas single-cell data of NORMAL tissue
(p2_03_surfaceome.py: pass_specificity = frac_nontumour_sc < 0.25). B7-H3 passed that criterion
at 0.14 and then failed when the same quantity was measured in metastatic tissue, where 86% of
its expression is not malignant. The metastatic measurement was only ever applied to the 36-gene
shortlist, as a check after the fact. This script moves it to the front and applies it to the
whole surfaceome.

FEASIBILITY (p6_00, already run): of 1,425 modelled surfaceome genes, 597 are scoreable in the
810 malignant cells at a median standard error of 0.025 on the malignant share. The screen is
therefore possible; it was not obvious in advance that it would be.

THRESHOLDS. Every threshold is taken unchanged from the published pipeline except the new one,
which is set a priori rather than tuned:

  abundance             su2c_low_pos_frac >= 0.50            (unchanged, p2_03)
  selectivity           contrast_vs_PSMA_benchmark > -2.0    (unchanged, p2_03b)
  metastatic specificity  malignant share >= 0.50            (NEW -- "more than half of the gene's
                          expression in metastatic tissue must come from malignant cells". This is
                          an a priori statement, not a value chosen to separate any particular
                          gene.)
  scoreability          >=5% of malignant cells, >=20 cells  (unchanged, p6_00)
  protein               ihc_pca_frac_positive >= 0.50        (unchanged, p2_03b; stage 2 only)

TWO STAGES, cheap criteria first, as in the published pipeline: stage 1 applies abundance,
selectivity and metastatic specificity to every scoreable gene; stage 2 fetches Human Protein
Atlas immunohistochemistry only for the survivors.

PRE-COMMITMENT, recorded before the script was run. The result of this screen is whatever number
of genes passes, including zero. No threshold will be adjusted after seeing the output, and a
null result will be reported as the finding rather than rerun with looser criteria. The secondary
analysis -- how many genes change status between the normal-tissue and metastatic-tissue
specificity criteria -- is reported whichever way it comes out.

Standard library + numpy/pandas only.
"""
import json
import os

import numpy as np
import pandas as pd

OUT = os.environ.get("PSMA_OUT", "results")

ABUNDANCE = 0.50
SELECTIVITY_VS_PSMA = -2.0
MET_SPECIFICITY = 0.50
OLD_SPECIFICITY = 0.25        # frac_nontumour_sc < 0.25, the published criterion

full = pd.read_csv(f"{OUT}/p2_surfaceome_full.csv", index_col=0)
feas = pd.read_csv(f"{OUT}/p6_screen_feasibility.csv", index_col=0)
short = pd.read_csv(f"{OUT}/p2_target_prioritisation.csv", index_col=0)

T = full.join(feas[["frac_mal_cells_detected", "malignant_share_of_expression",
                    "se_malignant_share", "n_det_mal", "scoreable", "well_powered"]], how="left")

bench = float(full.loc["FOLH1", "su2c_high_median"] - np.log2(full.loc["FOLH1", "max_vital_nTPM"] + 1))
T["contrast_vs_PSMA_benchmark"] = T["contrast_low"] - bench
print(f"[0] {len(T)} modelled surfaceome genes; PSMA's own contrast benchmark {bench:+.2f} log2")
print(f"[0] scoreable in metastatic single cell: {int(T['scoreable'].fillna(False).sum())}")

T["pass_abundance"] = T["su2c_low_pos_frac"] >= ABUNDANCE
T["pass_selectivity"] = T["contrast_vs_PSMA_benchmark"] > SELECTIVITY_VS_PSMA
T["pass_specificity_normal"] = T["frac_nontumour_sc"] < OLD_SPECIFICITY          # published
T["pass_specificity_metastatic"] = T["malignant_share_of_expression"] >= MET_SPECIFICITY  # new
T["scoreable"] = T["scoreable"].fillna(False).astype(bool)

# ---------------------------------------------------------------- stage 1
elig = T[T["scoreable"]]
s1 = elig[elig["pass_abundance"] & elig["pass_selectivity"] & elig["pass_specificity_metastatic"]]
print("\n=== STAGE 1 (abundance, selectivity, metastatic specificity) ===")
for lab, n in [("scoreable genes", len(elig)),
               ("pass abundance", int(elig['pass_abundance'].sum())),
               ("+ pass selectivity", int((elig['pass_abundance'] & elig['pass_selectivity']).sum())),
               ("+ pass metastatic specificity", len(s1))]:
    print(f"  {lab:34s} {n:5d}")

if len(s1):
    cols = ["su2c_low_pos_frac", "contrast_low", "contrast_vs_PSMA_benchmark",
            "malignant_share_of_expression", "se_malignant_share", "frac_mal_cells_detected",
            "frac_nontumour_sc", "state", "n_cohorts_reproduced"]
    out = s1[[c for c in cols if c in s1]].sort_values("contrast_vs_PSMA_benchmark", ascending=False)
    print(f"\n  {len(out)} genes pass stage 1:")
    print(out.round(3).to_string())
else:
    print("\n  NO GENE passes stage 1.")

# ---------------------------------------------------------------- the methodological comparison
print("\n=== does the tissue the specificity criterion is measured in change the answer? ===")
both = elig.dropna(subset=["frac_nontumour_sc", "malignant_share_of_expression"])
a = both["pass_specificity_normal"]; b = both["pass_specificity_metastatic"]
print(f"  genes with both measurements           {len(both):5d}")
print(f"  pass on NORMAL tissue (published)      {int(a.sum()):5d}")
print(f"  pass on METASTATIC tissue (this work)  {int(b.sum()):5d}")
print(f"  pass normal but FAIL metastatic        {int((a & ~b).sum()):5d}")
print(f"  fail normal but PASS metastatic        {int((~a & b).sum()):5d}")
print(f"  agree                                  {int((a == b).sum()):5d}")
def _spearman(x, y):
    """Implemented here so the script needs no scipy, as elsewhere in this project."""
    rx = pd.Series(x).rank().values.astype(float); ry = pd.Series(y).rank().values.astype(float)
    rx -= rx.mean(); ry -= ry.mean()
    d = np.sqrt((rx * rx).sum() * (ry * ry).sum())
    return float((rx * ry).sum() / d) if d > 0 else np.nan


if len(both):
    rho = _spearman(both["frac_nontumour_sc"].values,
                    1 - both["malignant_share_of_expression"].values)
    print(f"  Spearman(non-tumour fraction in NORMAL tissue, "
          f"non-malignant fraction in METASTATIC tissue) = {rho:+.3f}")

flip = both[a & ~b].sort_values("malignant_share_of_expression")
if len(flip):
    print(f"\n  genes the published criterion accepts and the metastatic one rejects "
          f"(worst 15 of {len(flip)}):")
    print(flip[["frac_nontumour_sc", "malignant_share_of_expression", "se_malignant_share",
                "su2c_low_pos_frac"]].head(15).round(3).to_string())

# where the published shortlist lands
print("\n=== the published 36-gene shortlist under the metastatic criterion ===")
sh = T.loc[T.index.intersection(short.index)]
shs = sh[sh["scoreable"]]
print(f"  scoreable: {len(shs)} of {len(sh)}")
print(f"  passed published specificity: {int(shs['pass_specificity_normal'].sum())}; "
      f"pass metastatic: {int(shs['pass_specificity_metastatic'].sum())}")
print(shs[["frac_nontumour_sc", "malignant_share_of_expression", "se_malignant_share",
           "pass_specificity_normal", "pass_specificity_metastatic"]]
      .sort_values("malignant_share_of_expression", ascending=False).round(3).to_string())

res = {"thresholds": {"abundance": ABUNDANCE, "selectivity_vs_psma": SELECTIVITY_VS_PSMA,
                      "metastatic_specificity": MET_SPECIFICITY,
                      "published_normal_specificity": OLD_SPECIFICITY},
       "psma_contrast_benchmark": bench,
       "n_modelled": int(len(T)), "n_scoreable": int(len(elig)),
       "n_stage1_pass": int(len(s1)), "stage1_genes": sorted(s1.index.tolist()),
       "normal_vs_metastatic": {"n_both": int(len(both)), "pass_normal": int(a.sum()),
                                "pass_metastatic": int(b.sum()),
                                "pass_normal_fail_metastatic": int((a & ~b).sum()),
                                "fail_normal_pass_metastatic": int((~a & b).sum())}}
T.to_csv(f"{OUT}/p6_rescreen_full.csv")
s1.to_csv(f"{OUT}/p6_rescreen_stage1_survivors.csv")
json.dump(res, open(f"{OUT}/p6_01_results.json", "w"), indent=1, default=str)
print("\nsaved p6 step 1")
