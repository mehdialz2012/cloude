"""
p5_03 -- can AlphaGenome 2 infer a patient's FOLH1 level from the rest of their tumour's
         transcriptome, with FOLH1 itself withheld?

AlphaGenome 2's new capability is expression conditioning: predictions can be conditioned on raw
single-cell counts from our own cohort, so the model predicts regulation for the cell state those
cells are in.

The obvious version of this analysis is circular, and the circularity is fatal rather than
cosmetic. If cells are split into PSMA-high and PSMA-low groups BY FOLH1, and FOLH1 counts are
then included in the profile handed to the model, the model has been told the answer and will
return it. That is exactly the error we identified in Weng et al.'s AR module -- FOLH1 sits inside
the signature used to group the cells -- and the same error that made the version 1.1
transcription-factor analysis uninterpretable. Three appearances in one project is enough.

So the design here:

  * FOLH1 IS REMOVED from the conditioning matrix. The model never sees it.
  * The unit is the PATIENT, not the cell. One conditioning profile per patient, built from that
    patient's malignant cells only.
  * The test is whether predicted FOLH1 expression across patients tracks their OBSERVED
    pseudobulk FOLH1. Nothing about the observed value enters the input.
  * Donors are not pooled across groups. The AlphaGenome 2 single-cell encoder does not correct
    batch effects (its own documentation says to stratify by donor when comparing conditions),
    and in this cohort only one copy-number-validated patient is PSMA-low, so a group contrast
    would confound group with donor entirely. A per-patient correlation avoids that.
  * Myeloid cells from the same patients are run as a negative control: conditioning on a
    non-epithelial compartment should not predict high FOLH1.

A positive correlation would mean the tumour cell state encodes FOLH1 regulation recoverably from
sequence plus the rest of the transcriptome -- a mechanistic result the bulk analysis cannot
reach. A null result at n=9 patients is weak evidence either way and is reported as such.

The API key is read from the file named by ALPHAGENOME_KEY_FILE and is never written anywhere.
"""
import json
import os

import anndata
import numpy as np
import pandas as pd
import scipy.sparse as sp

from alphagenome.data import genome
from alphagenome.models.v2 import dna_client as c2

OUT = os.environ.get("PSMA_OUT", "results")
DATA = os.environ.get("PSMA_DATA",
                      "/tmp/claude-0/-home-user-cloude/"
                      "a7bfcead-6f81-5243-ba6f-8839a5b9ecee/scratchpad/repl/data")
SC = f"{DATA}/sc143791"
KEY = open(os.environ["ALPHAGENOME_KEY_FILE"]).read().strip()
RNG = np.random.default_rng(20261201)

GENE_S, GENE_E = 49_145_092, 49_208_641
ENH_S, ENH_E = 49_177_981, 49_178_322
WIN = c2.SEQUENCE_LENGTH_500KB
MID = (GENE_S + GENE_E) // 2
IV = genome.Interval("chr11", MID - WIN // 2, MID + WIN // 2)
NCELL = c2.MAX_CONDITIONING_CELLS          # 256
HOLDOUT = ["FOLH1"]                         # never shown to the model

model = c2.create(api_key=KEY)

# symbol -> Ensembl, from the HPA download already used elsewhere in this project
hpa = pd.read_csv(f"{DATA}/proteinatlas.tsv", sep="\t", low_memory=False)[["Gene", "Ensembl"]]
hpa = hpa.dropna().drop_duplicates("Gene")
sym2ens = dict(zip(hpa["Gene"], hpa["Ensembl"]))
print(f"[0] symbol->Ensembl map: {len(sym2ens)} genes")

cells = pd.read_csv(f"{OUT}/p3_cells.csv.gz", index_col=0)
mal = cells[cells.cell_type == "malignant_epithelial"]
obs_folh1 = mal.groupby("patient")["expr_FOLH1"].mean()
cnv = json.load(open(f"{OUT}/p4_06_results.json"))
validated = set(cnv["passing_patients"])
print(f"[0] observed malignant FOLH1 pseudobulk:\n{obs_folh1.round(4).to_string()}")
print(f"[0] copy-number-validated patients: {sorted(validated)}")


def build(patient, cell_type):
    """AnnData of raw integer UMI counts, Ensembl ids, FOLH1 removed."""
    f = f"{SC}/{patient}.csv.gz"
    if not os.path.exists(f):
        return None, 0
    want = cells.index[(cells.patient == patient) & (cells.cell_type == cell_type)]
    X = pd.read_csv(f, index_col=0)
    keep = X.columns.intersection(want)
    if len(keep) < 20:
        return None, len(keep)
    if len(keep) > NCELL:
        keep = pd.Index(RNG.choice(np.asarray(keep), size=NCELL, replace=False))
    X = X[keep]
    X = X[~X.index.duplicated(keep="first")]
    X = X.drop(index=[g for g in HOLDOUT if g in X.index], errors="ignore")
    X = X[X.index.isin(sym2ens)]
    ens = [sym2ens[g] for g in X.index]
    A = anndata.AnnData(X=sp.csr_matrix(X.T.values.astype(np.int32)))
    A.var_names = ens
    A.obs_names = list(X.columns)
    A.var_names_make_unique()
    return A, len(keep)


def folh1_from(out, label):
    """
    SC_GENE_EXPRESSION_DENOISED returns gene-level values (GeneExpressionData), not a
    base-resolution track, so FOLH1 is read directly by gene name from gene_metadata rather
    than summed over the gene body. Values are CPM, one channel per strand.
    """
    tr = getattr(out, "sc_gene_expression_denoised", None)
    if tr is None:
        return np.nan
    gm = tr.gene_metadata
    col = "gene_name" if "gene_name" in gm.columns else gm.columns[0]
    hit = np.where(gm[col].astype(str).values == "FOLH1")[0]
    if len(hit) == 0:
        return np.nan
    return float(np.nansum(tr.values[hit[0], :]))


rows = []
for patient in sorted(obs_folh1.index):
    for ct in ["malignant_epithelial", "myeloid"]:
        A, n = build(patient, ct)
        if A is None:
            print(f"  {patient} {ct:22s} skipped ({n} cells)")
            continue
        try:
            # `condition` and `cell_conditioning` are mutually exclusive: when cells are
            # supplied they ARE the condition, so no ontology term is passed.
            o = model.predict_interval(
                interval=IV,
                requested_outputs=[c2.OutputType.SC_GENE_EXPRESSION_DENOISED,
                                   c2.OutputType.DNASE],
                cell_conditioning=A, cell_condition_name=f"{patient}_{ct}")
        except Exception as e:
            print(f"  {patient} {ct:22s} FAILED {type(e).__name__}: {str(e)[:110]}")
            continue
        r = {"patient": patient, "cell_type": ct, "n_cells": int(A.n_obs),
             "n_genes_in_profile": int(A.n_vars),
             "predicted_folh1": folh1_from(o, patient),
             "observed_folh1_pseudobulk": float(obs_folh1[patient]),
             "cnv_validated": patient in validated}
        if o.dnase is not None:
            v = o.dnase.values.mean(axis=1)
            a = ENH_S - IV.start; b = ENH_E - IV.start
            r["dnase_element"] = float(np.nanmean(v[a:b]))
        rows.append(r)
        print(f"  {patient} {ct:22s} n={A.n_obs:3d} genes={A.n_vars:5d} "
              f"predicted_FOLH1={r['predicted_folh1']:.4g}")

T = pd.DataFrame(rows)
if T.empty:
    raise SystemExit("no conditioned predictions succeeded")
T.to_csv(f"{OUT}/p5_expression_conditioning.csv", index=False)


def spearman(a, b):
    a = pd.Series(a).rank().values.astype(float); b = pd.Series(b).rank().values.astype(float)
    a -= a.mean(); b -= b.mean()
    d = np.sqrt((a * a).sum() * (b * b).sum())
    return float((a * b).sum() / d) if d > 0 else np.nan


res = {"holdout": HOLDOUT, "n_cells_max": NCELL}
print("\n=== conditioned on each patient's MALIGNANT cells (FOLH1 withheld) ===")
m = T[T.cell_type == "malignant_epithelial"]
print(m[["patient", "n_cells", "observed_folh1_pseudobulk", "predicted_folh1",
         "dnase_element", "cnv_validated"]].round(4).to_string(index=False))
if len(m) >= 4:
    rho = spearman(m["observed_folh1_pseudobulk"], m["predicted_folh1"])
    print(f"\n  Spearman(observed pseudobulk FOLH1, predicted FOLH1) = {rho:+.3f}  "
          f"over {len(m)} patients")
    res["rho_all_patients"] = rho
    mv = m[m.cnv_validated]
    if len(mv) >= 3:
        rv = spearman(mv["observed_folh1_pseudobulk"], mv["predicted_folh1"])
        print(f"  restricted to the {len(mv)} copy-number-validated patients = {rv:+.3f}")
        res["rho_validated_patients"] = rv
        res["n_validated"] = int(len(mv))

y = T[T.cell_type == "myeloid"]
if not y.empty:
    print("\n=== negative control: conditioned on MYELOID cells ===")
    print(y[["patient", "n_cells", "predicted_folh1", "dnase_element"]].round(4).to_string(index=False))
    if not m.empty:
        print(f"\n  median predicted FOLH1: malignant {m['predicted_folh1'].median():.4g} "
              f"vs myeloid {y['predicted_folh1'].median():.4g}")
        res["median_predicted_malignant"] = float(m["predicted_folh1"].median())
        res["median_predicted_myeloid"] = float(y["predicted_folh1"].median())

res["table"] = T.round(6).to_dict("records")
json.dump(res, open(f"{OUT}/p5_03_results.json", "w"), indent=1, default=str)
print("\nsaved p5 step 3")
