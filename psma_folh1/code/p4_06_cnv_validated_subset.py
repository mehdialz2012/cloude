"""
p4_06 -- do the Phase 3 single-cell conclusions survive in the patients whose malignant-cell
         calls are confirmed by copy number?

p4_04 scored every cell for large-scale copy-number aberration against a within-sample
haematopoietic reference. Pooled, cells called malignant carry the strongest signal of any cell
type and 8q gain -- the canonical aberration of metastatic prostate cancer -- is the most
deviated of 38 arms. Per patient, however, the picture is uneven: four patients separate cleanly
(AUC 0.89-0.95), three weakly (0.54-0.58) and two not at all (BMET7 0.39, BMET8 0.34).

This script repeats the Phase 3 conclusions using only the patients that pass, so the reader can
see which results depend on the weakly supported samples. The threshold (AUC >= 0.70) is stated
here rather than chosen after seeing the answers.

Standard library + numpy/pandas only.
"""
import json

import numpy as np
import pandas as pd

OUT = "results"
AUC_MIN = 0.70
IMMUNE = ["T_NK", "myeloid", "B_plasma", "erythroid", "progenitor", "osteoclast"]
STROMAL = ["fibroblast_MSC", "endothelial"]

cnv = pd.read_csv(f"{OUT}/p4_cnv_scores.csv")


def auc(a, b):
    r = pd.Series(np.concatenate([a, b])).rank().values
    return float((r[:len(a)].sum() - len(a) * (len(a) + 1) / 2) / (len(a) * len(b)))


per = {}
for pat, g in cnv.groupby("patient"):
    m = g[g.cell_type == "malignant_epithelial"]["cnv_rms"].values
    r = g[g.cell_type.isin(["T_NK", "myeloid", "B_plasma", "erythroid"])]["cnv_rms"].values
    if len(m) >= 5 and len(r) >= 30:
        per[pat] = auc(m, r)
PASS = sorted([p for p, a in per.items() if a >= AUC_MIN])
FAIL = sorted([p for p, a in per.items() if a < AUC_MIN])
print(f"[0] CNV validation of malignant calls (AUC vs haematopoietic reference):")
for p in sorted(per, key=lambda x: -per[x]):
    print(f"    {p:8s} {per[p]:.3f}  {'PASS' if per[p] >= AUC_MIN else 'fail'}")
print(f"\n    pass: {PASS}\n    fail: {FAIL}")

d = pd.read_csv(f"{OUT}/p3_cells.csv.gz", index_col=0)
TARGETS = ["FOLH1", "PLAUR", "CD276", "STEAP1", "STEAP2", "TACSTD2", "SLC16A3", "SLC7A5",
           "MRC2", "VCAN", "EPCAM"]


def compartments(sub, label):
    rows = []
    for g in TARGETS:
        col = f"expr_{g}"
        if col not in sub:
            continue
        tot = sub[col].sum()
        if tot <= 0:
            continue
        mal = sub.loc[sub.cell_type == "malignant_epithelial", col].sum() / tot
        imm = sub.loc[sub.cell_type.isin(IMMUNE), col].sum() / tot
        myl = sub.loc[sub.cell_type == "myeloid", col].sum() / tot
        strm = sub.loc[sub.cell_type.isin(STROMAL), col].sum() / tot
        rows.append(dict(gene=g, subset=label, frac_malignant=mal, frac_myeloid=myl,
                         frac_immune=imm, frac_stromal=strm))
    return pd.DataFrame(rows)


print("\n=== A  share of each target's expression by compartment ===")
A = pd.concat([compartments(d, "all 9 patients"),
               compartments(d[d.patient.isin(PASS)], f"{len(PASS)} CNV-validated")])
piv = A.pivot(index="gene", columns="subset", values="frac_malignant")
piv.columns = [f"malignant share, {c}" for c in piv.columns]
pm = A.pivot(index="gene", columns="subset", values="frac_myeloid")
piv[f"myeloid share, {len(PASS)} CNV-validated"] = pm[f"{len(PASS)} CNV-validated"]
print(piv.round(4).to_string())

print("\n=== B  FOLH1 positivity among malignant cells, CNV-validated patients only ===")
mal = d[d.cell_type == "malignant_epithelial"]
pbf = mal.groupby("patient")["expr_FOLH1"].mean().sort_values()
rows = []
for p in sorted(per, key=lambda x: pbf.get(x, np.nan)):
    sub = mal[mal.patient == p]
    rows.append(dict(patient=p, cnv_auc=per[p], n_malignant=len(sub),
                     median_n_genes=float(sub["n_genes"].median()),
                     FOLH1_pseudobulk=float(sub["expr_FOLH1"].mean()),
                     pct_FOLH1_pos=float((sub["expr_FOLH1"] > 0).mean()),
                     cnv_validated=per[p] >= AUC_MIN))
B = pd.DataFrame(rows).set_index("patient")
print(B.round(4).to_string())

bp = B[B.cnv_validated]
print(f"\n  among CNV-validated patients only, FOLH1 positivity ranges "
      f"{100*bp['pct_FOLH1_pos'].min():.1f}% to {100*bp['pct_FOLH1_pos'].max():.1f}%")
lowest = bp["FOLH1_pseudobulk"].idxmin()
print(f"  lowest-FOLH1 validated patient: {lowest} "
      f"(CNV AUC {per[lowest]:.3f}, {B.loc[lowest,'median_n_genes']:.0f} genes/cell, "
      f"FOLH1 positivity {100*B.loc[lowest,'pct_FOLH1_pos']:.1f}%)")
print(f"  versus the other validated patients: "
      f"{100*bp.drop(lowest)['pct_FOLH1_pos'].mean():.1f}% mean positivity")
print("\n  NOTE: with only one CNV-validated PSMA-low patient, the FOLH1 contrast inside the")
print("  validated subset rests on a single patient and is reported as such.")

res = {"auc_min": AUC_MIN, "cnv_auc_by_patient": {k: round(v, 4) for k, v in per.items()},
       "passing_patients": PASS, "failing_patients": FAIL,
       "compartment_shares": A.round(5).to_dict("records"),
       "folh1_by_patient": B.round(5).to_dict("index")}
A.to_csv(f"{OUT}/p4_compartments_cnv_subset.csv", index=False)
B.to_csv(f"{OUT}/p4_folh1_by_patient_cnv.csv")
json.dump(res, open(f"{OUT}/p4_06_results.json", "w"), indent=1)
print("\nsaved p4 step 6")
