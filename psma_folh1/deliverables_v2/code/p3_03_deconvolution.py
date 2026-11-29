"""Phase 3, step 3 — deconvolve the bulk cohorts with the single-cell reference, then
re-run the discovery model using the estimated malignant fraction instead of the
marker-based composition scores.

This replaces a statistical proxy for tumour content with an estimate derived from
actual cells, while keeping the sample size of the bulk cohorts.
"""
import json
import numpy as np
import pandas as pd
from scipy import stats as st
from scipy.optimize import nnls

from common import OUT, load_su2c, load_gse126078
from p2_common import composition_scores, ols_beta, design, fdr

res = {}
ref = pd.read_csv(f"{OUT}/p3_celltype_reference.csv", index_col=0)
ref = ref[~ref.index.duplicated(keep="first")]
print(f"reference: {ref.shape[0]} genes x {ref.shape[1]} cell types")


def marker_genes(ref, n=150):
    """Genes most specific to each cell type (log fold change vs the mean of the rest)."""
    lr = np.log1p(ref)
    keep = set()
    for ct in lr.columns:
        others = lr.drop(columns=ct).mean(axis=1)
        spec = (lr[ct] - others).sort_values(ascending=False)
        keep |= set(spec.head(n).index)
    return sorted(keep)


def deconvolve(bulk_log, ref, label):
    """NNLS in linear space on shared marker genes; returns cell-type proportions."""
    genes = [g for g in marker_genes(ref) if g in bulk_log.index]
    R = ref.loc[genes].values
    R = R / (R.sum(axis=0, keepdims=True) + 1e-9)       # per-cell-type profiles
    B = (np.expm1(bulk_log.loc[genes])).clip(lower=0).values
    out = []
    for j in range(B.shape[1]):
        b = B[:, j]
        b = b / (b.sum() + 1e-9)
        w, _ = nnls(R, b)
        out.append(w / (w.sum() + 1e-9))
    P = pd.DataFrame(out, index=bulk_log.columns, columns=ref.columns)
    print(f"[{label}] deconvolved {P.shape[0]} samples on {len(genes)} marker genes; "
          f"mean malignant fraction {P['malignant_epithelial'].mean():.3f} "
          f"(IQR {P['malignant_epithelial'].quantile(.25):.3f}-"
          f"{P['malignant_epithelial'].quantile(.75):.3f})")
    return P


su2c, cs, cp = load_su2c()
f = su2c.loc["FOLH1"]
P = deconvolve(su2c, ref, "SU2C")
P.to_csv(f"{OUT}/p3_su2c_deconvolution.csv")

comp = pd.read_csv(f"{OUT}/p2_su2c_covariates.csv", index_col=0)
print("\n=== does the deconvolved tumour fraction agree with the marker-based proxies? ===")
for k in ["immune", "stromal", "hepatocyte", "osteoblast", "NE", "AR"]:
    r = st.spearmanr(P["malignant_epithelial"], comp[k])
    print(f"   malignant fraction vs {k:11s} rho={r[0]:+.3f} (p={r[1]:.1e})")
    res[f"malfrac_vs_{k}"] = float(r[0])
r_f = st.spearmanr(P["malignant_epithelial"], f)
print(f"   malignant fraction vs FOLH1      rho={r_f[0]:+.3f} (p={r_f[1]:.1e})")
res["malfrac_vs_folh1"] = float(r_f[0])
print(f"   mean immune fraction {P['myeloid'].mean()+P['T_NK'].mean()+P['B_plasma'].mean():.3f}, "
      f"stromal {P['fibroblast_MSC'].mean()+P['endothelial'].mean():.3f}")

# ---------------------------------------------------------------- re-run discovery
print("\n=== discovery model with the deconvolved composition ===")
expressed = su2c.index[su2c.median(axis=1) >= 1.0]
Y = su2c.loc[expressed, comp.index].values
d = comp.copy()
for cc in P.columns:
    d[f"dc_{cc}"] = P[cc].reindex(d.index)
site = cs["TISSUE_SITE"].reindex(d.index).fillna("Unknown")
dc_cov = [f"dc_{x}" for x in ["myeloid", "T_NK", "B_plasma", "fibroblast_MSC",
                              "endothelial", "erythroid", "osteoclast", "progenitor"]]
models = {
    "M1 crude": (["FOLH1_z"], None),
    "M2 marker-based composition + site": (["FOLH1_z", "immune", "stromal", "hepatocyte",
                                            "osteoblast"], {"site": site}),
    "M2d deconvolved composition + site": (["FOLH1_z"] + dc_cov, {"site": site}),
    "M3 marker-based + NE": (["FOLH1_z", "immune", "stromal", "hepatocyte", "osteoblast",
                              "NE"], {"site": site}),
    "M3d deconvolved + NE": (["FOLH1_z"] + dc_cov + ["NE"], {"site": site}),
}
counts = {}
betas = {}
for name, (cols, dum) in models.items():
    X = design(d, cols, dummies=dum)
    b, se, t, p = ols_beta(Y, X.values, coef=1)
    q = fdr(p)
    counts[name] = int((q < .05).sum())
    betas[name] = pd.Series(b, index=expressed)
    print(f"   {name:36s} {counts[name]:5d} genes at FDR<0.05")
res["model_counts"] = counts
B = pd.DataFrame(betas)
print(f"\n   effect-size agreement, marker-based vs deconvolved (M3): "
      f"rho={st.spearmanr(B['M3 marker-based + NE'], B['M3d deconvolved + NE'])[0]:.3f}")
res["m3_agreement"] = float(st.spearmanr(B["M3 marker-based + NE"],
                                         B["M3d deconvolved + NE"])[0])
crude = fdr(ols_beta(Y, design(d, ["FOLH1_z"]).values, coef=1)[3]) < .05
Xd = design(d, ["FOLH1_z"] + dc_cov + ["NE"], dummies={"site": site})
qd = fdr(ols_beta(Y, Xd.values, coef=1)[3]) < .05
print(f"   of {int(crude.sum())} crude associations, {int((crude & qd).sum())} survive the "
      f"deconvolved model ({100*(crude & qd).sum()/crude.sum():.0f}%)")
res["crude"] = int(crude.sum())
res["survive_deconvolved"] = int((crude & qd).sum())
B.to_csv(f"{OUT}/p3_model_betas.csv")

# ---------------------------------------------------------------- surface targets
print("\n=== nominated targets under the deconvolved model ===")
rows = []
for g in ["FOLH1", "CD276", "STEAP1", "STEAP2", "TACSTD2", "PLAUR", "SLC16A3", "SLC7A5",
          "GPC2", "MRC2", "VCAN", "ATP2B4", "MUC1"]:
    if g not in B.index:
        continue
    rows.append(dict(gene=g, beta_M3_marker=B.loc[g, "M3 marker-based + NE"],
                     beta_M3_deconvolved=B.loc[g, "M3d deconvolved + NE"],
                     beta_crude=B.loc[g, "M1 crude"]))
T = pd.DataFrame(rows).set_index("gene")
T["shrink_vs_crude_pct"] = 100 * (1 - T["beta_M3_deconvolved"].abs() / T["beta_crude"].abs())
print(T.round(3).to_string())
res["targets"] = T.round(4).to_dict("index")
T.to_csv(f"{OUT}/p3_targets_deconvolved.csv")
json.dump(res, open(f"{OUT}/p3_03_results.json", "w"), indent=1)
print("\nsaved p3 step 3")
