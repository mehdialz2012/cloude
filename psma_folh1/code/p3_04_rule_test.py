"""Phase 3, step 4 — does the retention+contrast rule rank clinically active targets
above clinically inactive ones better than enrichment does?

This is a sanity check on a small, literature-curated set, not a formal benchmark. The
clinical labels are assigned from published prostate-cancer trial outcomes and are listed
in full so a reader can disagree with any of them.

Labels
  active    : objective responses reported in prostate cancer with an agent against this target
  inactive  : tested in prostate cancer without meaningful activity, or development stopped
  untested  : no prostate-cancer clinical data (excluded from the comparison)
"""
import json
import numpy as np
import pandas as pd
from scipy import stats as st
from sklearn.metrics import roc_auc_score

from common import OUT

CLINICAL = {
    # target : (label, evidence)
    "FOLH1":   ("active",   "177Lu-PSMA-617: VISION, TheraP, PSMAfore"),
    "STEAP1":  ("active",   "xaluritamig (STEAP1xCD3): responses in phase 1 mCRPC"),
    "CD276":   ("active",   "ifinatamab deruxtecan: responses in advanced solid tumours incl. prostate"),
    "DLL3":    ("active",   "tarlatamab / DLL3 agents: activity in neuroendocrine prostate cancer"),
    "CD46":    ("active",   "FOR46 ADC: responses reported in phase 1 mCRPC"),
    "TACSTD2": ("inactive", "sacituzumab govitecan in mCRPC: limited activity"),
    "SLC44A4": ("inactive", "ASG-5ME ADC in mCRPC: development discontinued"),
    "PSCA":    ("inactive", "PSCA CAR-T / ADC in mCRPC: limited activity to date"),
    "ERBB2":   ("inactive", "HER2-directed agents in prostate cancer: negative trials"),
    "EPCAM":   ("inactive", "catumaxomab withdrawn; not pursued in prostate"),
    "PLAUR":   ("untested", "uPAR-PET imaging only; no therapeutic trial in prostate"),
    "SLC16A3": ("untested", "no clinical agent"),
    "SLC7A5":  ("untested", "JPH203 phase 1, not in prostate"),
    "GPC2":    ("untested", "preclinical only"),
    "SSTR2":   ("untested", "approved in NET, not tested in prostate"),
    "MUC1":    ("untested", "no prostate-specific readout"),
}

P = pd.read_csv(f"{OUT}/p2_target_prioritisation.csv", index_col=0)
rows = []
for g, (lab, ev) in CLINICAL.items():
    if g not in P.index:
        continue
    r = P.loc[g]
    rows.append(dict(
        gene=g, label=lab, evidence=ev,
        # the rule the manuscript proposes
        abundance=r["su2c_low_pos_frac"],
        contrast=r["contrast_vs_PSMA_benchmark"],
        tumour_specificity=1 - r["frac_nontumour_sc"],
        n_core=r["n_core"],
        # the rule the previous version used
        enrichment=-r["su2c_beta"],          # positive = higher in PSMA-low
        enriched_flag=1.0 if r["state"] == "enriched" else 0.0))
T = pd.DataFrame(rows).set_index("gene")
T["retention_score"] = (T["abundance"].rank(pct=True)
                        + T["contrast"].rank(pct=True)
                        + T["tumour_specificity"].rank(pct=True)) / 3
print("=== curated target set ===")
print(T[["label", "abundance", "contrast", "tumour_specificity", "enrichment",
         "retention_score"]].round(3).to_string())

sub = T[T["label"].isin(["active", "inactive"])].copy()
y = (sub["label"] == "active").astype(int)
print(f"\n=== discrimination of clinically active vs inactive targets (n={len(sub)}: "
      f"{int(y.sum())} active, {int((1-y).sum())} inactive) ===")
res = {"n_active": int(y.sum()), "n_inactive": int((1 - y).sum())}
for metric, direction in [("retention_score", 1), ("abundance", 1), ("contrast", 1),
                          ("tumour_specificity", 1), ("n_core", 1),
                          ("enrichment", 1), ("enriched_flag", 1)]:
    v = sub[metric] * direction
    if v.nunique() < 2:
        continue
    auc = roc_auc_score(y, v)
    u = st.mannwhitneyu(v[y == 1], v[y == 0])
    print(f"   {metric:20s} AUC={auc:.2f}  (median active {v[y==1].median():+.2f} vs "
          f"inactive {v[y==0].median():+.2f}, p={u.pvalue:.3f})")
    res[f"auc_{metric}"] = float(auc)
print("\n   AUC>0.5 means the metric ranks clinically active targets higher.")
print("   With 5 active and 5 inactive targets this is a sanity check, not a benchmark:")
print("   the 95% CI on any AUC here spans most of the range.")
T.to_csv(f"{OUT}/p3_rule_test.csv")
json.dump(res, open(f"{OUT}/p3_04_results.json", "w"), indent=1)
print("\nsaved p3 step 4")
