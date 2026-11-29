"""Phase 3, step 2 — the four falsifiable tests, in malignant cells only."""
import json
import numpy as np
import pandas as pd
from scipy import stats as st
from common import OUT

res = {}
c = pd.read_csv(f"{OUT}/p3_cells.csv.gz", index_col=0)
mal = c[c["cell_type"] == "malignant_epithelial"].copy()
print(f"malignant cells: {len(mal)} from {mal['patient'].nunique()} patients")
print("per patient:", mal.groupby("patient").size().to_dict())
print(f"FOLH1 detected in {100*(mal['expr_FOLH1']>0).mean():.1f}% of malignant cells "
      f"vs {100*(c.loc[c.cell_type!='malignant_epithelial','expr_FOLH1']>0).mean():.1f}% of others")
res["n_malignant"] = int(len(mal))
res["folh1_detect_malignant"] = float((mal["expr_FOLH1"] > 0).mean())

# ---------------------------------------------------------------- P2 (best powered first)
print("\n=== P2: is PLAUR a myeloid gene rather than a tumour-cell gene? ===")
rows = []
for g in ["PLAUR", "CD276", "FOLH1", "STEAP1", "TACSTD2", "SLC16A3", "SLC7A5", "MRC2",
          "VCAN", "ADAM19", "EPCAM"]:
    col = f"expr_{g}"
    if col not in c:
        continue
    tot = c.groupby("cell_type")[col].sum()
    frac = tot / tot.sum()
    rows.append(dict(gene=g,
                     frac_malignant=frac.get("malignant_epithelial", 0),
                     frac_myeloid=frac.get("myeloid", 0),
                     frac_stromal=frac.get("fibroblast_MSC", 0) + frac.get("endothelial", 0),
                     frac_lymphoid=frac.get("T_NK", 0) + frac.get("B_plasma", 0),
                     pct_malignant_cells_pos=float((mal[col] > 0).mean()),
                     mean_malignant=float(mal[col].mean()),
                     mean_myeloid=float(c.loc[c.cell_type == "myeloid", col].mean())))
ct = pd.DataFrame(rows).set_index("gene")
print(ct.round(3).to_string())
res["celltype_fractions"] = ct.round(4).to_dict("index")
ct.to_csv(f"{OUT}/p3_target_celltype_fractions.csv")

# ---------------------------------------------------------------- patient stratification
pb_mal = mal.groupby("patient")[[cc for cc in mal.columns if cc.startswith(("expr_", "prog_"))]].mean()
pb_all = c.groupby("patient")[[cc for cc in c.columns if cc.startswith(("expr_", "prog_"))]].mean()
pb_mal["n_cells"] = mal.groupby("patient").size()
order = pb_mal["expr_FOLH1"].sort_values()
print("\n=== patient-level FOLH1 in malignant cells (pseudobulk) ===")
print(pd.DataFrame({"FOLH1_malignant": order.round(3),
                    "n_malignant_cells": pb_mal.loc[order.index, "n_cells"]}).to_string())
lo = order.index[:4].tolist()
hi = order.index[-4:].tolist()
print(f"PSMA-low patients: {lo}\nPSMA-high patients: {hi}")
res["patient_folh1"] = order.round(4).to_dict()
res["psma_low_patients"], res["psma_high_patients"] = lo, hi

# ---------------------------------------------------------------- P1 and P4
print("\n=== P1/P4: programmes in MALIGNANT cells, PSMA-low vs PSMA-high patients ===")
print("    (bulk predicts: EMT/inflammation/hypoxia NOT different; proliferation up, AR down)")
rows = []
for prog in ["EMT", "inflammation", "hypoxia", "proliferation", "AR_axis", "NE"]:
    col = f"prog_{prog}"
    a = mal.loc[mal.patient.isin(lo), col].dropna()
    b = mal.loc[mal.patient.isin(hi), col].dropna()
    u = st.mannwhitneyu(a, b)
    rbc = 2 * u.statistic / (len(a) * len(b)) - 1
    pa, pb_ = pb_mal.loc[lo, col], pb_mal.loc[hi, col]
    tp = st.mannwhitneyu(pa, pb_)
    # the same contrast computed on ALL cells (the bulk-like view)
    aa = c.loc[c.patient.isin(lo), col].dropna()
    bb = c.loc[c.patient.isin(hi), col].dropna()
    ua = st.mannwhitneyu(aa, bb)
    rows.append(dict(programme=prog,
                     malignant_rbc=rbc, malignant_p=u.pvalue,
                     patient_level_p=tp.pvalue,
                     allcell_rbc=2 * ua.statistic / (len(aa) * len(bb)) - 1,
                     mean_low=a.mean(), mean_high=b.mean()))
P = pd.DataFrame(rows).set_index("programme")
print(P.round(4).to_string())
print("\n  rbc > 0 = higher in PSMA-low. 'allcell' is the bulk-like comparison including")
print("  stroma and infiltrate; 'malignant' restricts to tumour cells.")
res["programmes"] = P.round(4).to_dict("index")
P.to_csv(f"{OUT}/p3_programme_tests.csv")

# correlation across patients, malignant-only vs all-cell
print("\n=== programme vs FOLH1 across patients (Spearman) ===")
rows = []
for prog in ["EMT", "inflammation", "hypoxia", "proliferation", "AR_axis", "NE"]:
    rm = st.spearmanr(pb_mal["expr_FOLH1"], pb_mal[f"prog_{prog}"])
    ra = st.spearmanr(pb_mal["expr_FOLH1"], pb_all.loc[pb_mal.index, f"prog_{prog}"])
    rows.append(dict(programme=prog, rho_malignant_only=rm[0], p_mal=rm[1],
                     rho_all_cells=ra[0], p_all=ra[1]))
C = pd.DataFrame(rows).set_index("programme")
print(C.round(3).to_string())
res["programme_correlations"] = C.round(4).to_dict("index")

# ---------------------------------------------------------------- P3
print("\n=== P3: is CD276 retained on malignant cells when FOLH1 is low? ===")
rows = []
for g in ["FOLH1", "CD276", "STEAP1", "STEAP2", "TACSTD2", "SLC7A5", "SLC16A3", "PLAUR",
          "GPC2", "EPCAM"]:
    col = f"expr_{g}"
    if col not in mal:
        continue
    a, b = mal.loc[mal.patient.isin(lo), col], mal.loc[mal.patient.isin(hi), col]
    rows.append(dict(gene=g,
                     pct_pos_all_malignant=float((mal[col] > 0).mean()),
                     pct_pos_PSMAlow=float((a > 0).mean()),
                     pct_pos_PSMAhigh=float((b > 0).mean()),
                     mean_PSMAlow=float(a.mean()), mean_PSMAhigh=float(b.mean()),
                     p=float(st.mannwhitneyu(a, b).pvalue)))
R = pd.DataFrame(rows).set_index("gene")
print(R.round(4).to_string())
res["retention"] = R.round(4).to_dict("index")
R.to_csv(f"{OUT}/p3_retention_malignant.csv")
pb_mal.to_csv(f"{OUT}/p3_pseudobulk_malignant.csv")
pb_all.to_csv(f"{OUT}/p3_pseudobulk_allcells.csv")
json.dump(res, open(f"{OUT}/p3_02_results.json", "w"), indent=1)
print("\nsaved p3 step 2")
