"""Phase 2, step 2c — make every Beltran-based number come from the stable analysis.

The Methods state that the NE-adjusted Beltran fit is unstable (suppression in a
49-sample, 31%-NEPC cohort) and that Beltran is used only for composition-adjusted and
within-adenocarcinoma analyses. The cross-cohort reproduction counts and the programme
concordance were originally computed from the NE-adjusted fit; they are recomputed here
from the within-adenocarcinoma model, which removes the NE axis by design.
"""
import json
import numpy as np
import pandas as pd
from scipy import stats as st
import decoupler as dc
from common import OUT

X = pd.read_csv(f"{OUT}/p2_crosscohort_genes.csv", index_col=0)
ad = pd.read_csv(f"{OUT}/p2_beltran_adeno.csv", index_col=0)
X["beltran_adeno_beta"] = ad["beta"].reindex(X.index)
X["beltran_adeno_p"] = ad["p"].reindex(X.index)
sig = X["su2c_fdr_M3"] < .05
rg = X["reproducible"]
rp = (np.sign(X["su2c_M3"]) == np.sign(X["gse_patient_M3"])) & (X["gse_patient_p_M3"] < .05)
rb = (np.sign(X["su2c_M3"]) == np.sign(X["beltran_adeno_beta"])) & (X["beltran_adeno_p"] < .05)
X["reproducible_beltran_adeno"] = sig & rb
res = dict(
    n_robust=int(sig.sum()), n_rep_gse=int((sig & rg).sum()),
    n_rep_gse_patient=int((sig & rg & rp).sum()),
    n_rep_gse_beltran=int((sig & rg & rb).sum()),
    n_rep_all=int((sig & rg & rp & rb).sum()),
    rho_effect_beltran_adeno=float(st.spearmanr(X["su2c_M3"], X["beltran_adeno_beta"],
                                                nan_policy="omit")[0]))
print(json.dumps(res, indent=1))
X.to_csv(f"{OUT}/p2_crosscohort_genes.csv")

hm = dc.op.hallmark(organism="human")
r = (-ad["beta"]).dropna().sort_values(ascending=False)
s, p = dc.mt.gsea(data=r.to_frame("x").T, net=hm, times=10000, seed=1, verbose=False)
N = pd.read_csv(f"{OUT}/p2_programme_concordance.csv", index_col=0)
N["Beltran_adeno"] = s.T.iloc[:, 0]
res["nes_rho_beltran_adeno"] = float(st.spearmanr(N["SU2C"], N["Beltran_adeno"])[0])
print("NES SU2C vs Beltran (within adenocarcinoma):", round(res["nes_rho_beltran_adeno"], 3))
print(N.loc[["E2F_TARGETS", "G2M_CHECKPOINT", "ANDROGEN_RESPONSE", "OXIDATIVE_PHOSPHORYLATION",
             "PROTEIN_SECRETION", "EPITHELIAL_MESENCHYMAL_TRANSITION"],
            ["SU2C", "GSE126078", "Beltran_adeno", "TCGA_primary"]].round(2).to_string())
N.to_csv(f"{OUT}/p2_programme_concordance.csv")
json.dump(res, open(f"{OUT}/p2_02c_results.json", "w"), indent=1)
