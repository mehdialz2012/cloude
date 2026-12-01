"""
p6_02 -- is the normal-tissue criterion permissive because of the TISSUE, or because of the
         DEFINITION?

p6_01 compared two things that are not quite the same quantity. The published criterion is
"less than 25% of the gene's single-cell expression comes from immune or stromal cells", measured
in Human Protein Atlas NORMAL tissue. The new criterion is "at least 50% of expression comes from
malignant cells", measured in metastatic tissue. Those differ both in the tissue and in how the
denominator is drawn, so the 471-to-48 drop in p6_01 could be partly definitional.

In GSE143791 every cell is one of nine types, and the eight non-malignant ones are all immune or
stromal, so the identical construct is available in metastatic tissue:

    fraction from immune or stromal cells  =  1 - malignant share

Applying the PUBLISHED threshold of 0.25 to that quantity gives an apples-to-apples comparison:
same construct, same threshold, only the tissue differs. If the drop survives, the problem is the
tissue; if it mostly disappears, the problem was the definition and p6_01 overstates it.

The pre-registered screen in p6_01 is not changed by this; its 0.50 threshold stands as
registered. This script only tests the secondary methodological claim.

Standard library + numpy/pandas only.
"""
import json
import os

import numpy as np
import pandas as pd

OUT = os.environ.get("PSMA_OUT", "results")
THR = 0.25   # the published threshold, applied unchanged to both tissues

T = pd.read_csv(f"{OUT}/p6_rescreen_full.csv", index_col=0)
e = T[T["scoreable"].fillna(False).astype(bool)].dropna(
    subset=["frac_nontumour_sc", "malignant_share_of_expression"]).copy()

e["nontumour_normal"] = e["frac_nontumour_sc"]                              # published, normal
e["nontumour_metastatic"] = 1 - e["malignant_share_of_expression"]          # same construct, mets
a = e["nontumour_normal"] < THR
b = e["nontumour_metastatic"] < THR

print(f"[0] {len(e)} scoreable genes with both measurements; threshold {THR} applied to both")
print(f"\n=== SAME CONSTRUCT, SAME THRESHOLD, ONLY THE TISSUE DIFFERS ===")
print(f"  pass in NORMAL tissue (published)        {int(a.sum()):5d}  ({100*a.mean():.1f}%)")
print(f"  pass in METASTATIC tissue               {int(b.sum()):5d}  ({100*b.mean():.1f}%)")
print(f"  pass normal but FAIL metastatic         {int((a & ~b).sum()):5d}")
print(f"  fail normal but PASS metastatic         {int((~a & b).sum()):5d}")
print(f"\n  median non-tumour fraction, normal tissue     {e['nontumour_normal'].median():.3f}")
print(f"  median non-tumour fraction, metastatic tissue {e['nontumour_metastatic'].median():.3f}")
print(f"  genes where the metastatic value is HIGHER    "
      f"{int((e['nontumour_metastatic'] > e['nontumour_normal']).sum())} of {len(e)}")


def spearman(x, y):
    rx = pd.Series(x).rank().values.astype(float); ry = pd.Series(y).rank().values.astype(float)
    rx -= rx.mean(); ry -= ry.mean()
    d = np.sqrt((rx * rx).sum() * (ry * ry).sum())
    return float((rx * ry).sum() / d) if d > 0 else np.nan


rho = spearman(e["nontumour_normal"].values, e["nontumour_metastatic"].values)
print(f"\n  Spearman between the two measurements = {rho:+.3f}")
print("  (a high correlation with a large shift means the two agree on ranking but the normal-")
print("   tissue version is systematically permissive -- the signal is real, the calibration is not)")

# how much of the gap is a simple shift?
d = (e["nontumour_metastatic"] - e["nontumour_normal"])
print(f"\n  median shift (metastatic minus normal) = {d.median():+.3f}; "
      f"IQR {d.quantile(.25):+.3f} to {d.quantile(.75):+.3f}")

print("\n=== the published 36-gene shortlist, same construct ===")
short = pd.read_csv(f"{OUT}/p2_target_prioritisation.csv", index_col=0)
sh = e.loc[e.index.intersection(short.index)].copy()
sh["pass_normal"] = sh["nontumour_normal"] < THR
sh["pass_metastatic"] = sh["nontumour_metastatic"] < THR
print(f"  of {len(sh)} scoreable shortlisted genes: {int(sh['pass_normal'].sum())} pass in normal "
      f"tissue, {int(sh['pass_metastatic'].sum())} in metastatic")
print(sh[["nontumour_normal", "nontumour_metastatic", "pass_normal", "pass_metastatic"]]
      .sort_values("nontumour_metastatic").round(3).to_string())

res = {"threshold": THR, "n_genes": int(len(e)),
       "pass_normal": int(a.sum()), "pass_metastatic": int(b.sum()),
       "pass_normal_fail_metastatic": int((a & ~b).sum()),
       "fail_normal_pass_metastatic": int((~a & b).sum()),
       "median_nontumour_normal": float(e["nontumour_normal"].median()),
       "median_nontumour_metastatic": float(e["nontumour_metastatic"].median()),
       "spearman_between_tissues": rho, "median_shift": float(d.median())}
e[["nontumour_normal", "nontumour_metastatic", "malignant_share_of_expression",
   "se_malignant_share"]].to_csv(f"{OUT}/p6_same_construct.csv")
json.dump(res, open(f"{OUT}/p6_02_results.json", "w"), indent=1)
print("\nsaved p6 step 2")
