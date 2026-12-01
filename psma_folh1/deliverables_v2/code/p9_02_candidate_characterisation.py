"""
p9_02 -- characterise the candidates that recur across the threshold grid, on the properties that
         decide whether a radioligand can actually be built against them.

p8_02 found that "no target passes" is threshold-dependent and that several genes recur:
STEAP1 (65% of threshold combinations), SYT7 and PTPRF (43%), MARVELD2 (42%), STEAP2 (31%),
CLDN3, CDH1, CXADR, PODXL2 and others at lower frequency. Recurring in a screen is not the same
as being targetable. This script assembles, for each, the properties a radioligand programme
would need before taking any of them seriously:

  * membrane topology and the number of transmembrane domains -- a single-pass type I protein
    presents a large extracellular domain; a four-pass claudin or MARVEL protein presents short
    loops that are hard to raise a binder against
  * accessible non-cytoplasmic sites (SURFY): glycosylation and aromatic residues predicted to be
    reachable from outside the cell, a direct proxy for whether there is anything to bind
  * direct surface-proteomics evidence (CSPA peptide counts)
  * abundance and detection in PSMA-LOW malignant cells specifically, not malignant cells overall
  * protein-level immunohistochemistry in prostate cancer
  * expression in the organs that limit radioligand dosing
  * whether any approved drug already targets it

Nothing here is a nomination. The point is to see which of the recurring genes survive contact
with the requirements, and to report those that do not.

Standard library + numpy/pandas + pyreadr.
"""
import json
import os

import numpy as np
import pandas as pd
import pyreadr

OUT = os.environ.get("PSMA_OUT", "results")
DATA = os.environ.get("PSMA_DATA",
                      "/tmp/claude-0/-home-user-cloude/"
                      "a7bfcead-6f81-5243-ba6f-8839a5b9ecee/scratchpad/repl/data")

CAND = ["STEAP1", "STEAP2", "CLDN3", "SYT7", "PODXL2", "PTPRF", "MARVELD2",
        "CDH1", "CXADR", "MAL2", "PRSS8", "TLCD1", "SLC29A2", "SLC44A4", "ERBB3",
        "FOLH1", "CD276"]          # FOLH1 and CD276 as reference points

surfy = pyreadr.read_r(f"{DATA}/surfy_gene.rda")["surfy_gene"]
key = "UniProt gene" if "UniProt gene" in surfy.columns else "GENE"
surfy = surfy.dropna(subset=[key]).drop_duplicates(key).set_index(key)

T = pd.read_csv(f"{OUT}/p6_rescreen_full.csv", index_col=0)
D = pd.read_csv(f"{OUT}/p8_equivalent_specificity.csv", index_col=0)
P = pd.read_csv(f"{OUT}/p8_protein_for_survivors.csv", index_col=0)
full = pd.read_csv(f"{OUT}/p2_surfaceome_full.csv", index_col=0)
cells = pd.read_csv(f"{OUT}/p3_cells.csv.gz", index_col=0)
grid = pd.read_csv(f"{OUT}/p8_threshold_grid.csv")

freq = {}
for g in grid["genes"].dropna():
    for x in str(g).split(";"):
        if x:
            freq[x] = freq.get(x, 0) + 1
n_cells_grid = len(grid)

# detection in malignant cells of PSMA-low patients specifically
mal = cells[cells.cell_type == "malignant_epithelial"]
pbf = mal.groupby("patient")["expr_FOLH1"].mean().sort_values()
lo = pbf.index[:4]
mal_lo = mal[mal.patient.isin(lo)]

rows = []
for g in CAND:
    r = {"gene": g,
         "grid_frequency_pct": round(100 * freq.get(g, 0) / n_cells_grid, 1)}
    if g in T.index:
        r["abundance_psma_low"] = T.loc[g, "su2c_low_pos_frac"]
        r["contrast_vs_PSMA"] = T.loc[g, "contrast_vs_PSMA_benchmark"]
    if g in D.index:
        r["malignant_enrichment_D1"] = D.loc[g, "D_intrinsic_fold_malignant"]
        r["nontumour_share_met"] = D.loc[g, "A_count_share_nontumour"]
    if g in full.index:
        r["max_vital_nTPM"] = full.loc[g, "max_vital_nTPM"]
        r["worst_organ"] = full.loc[g, "worst_organ"]
        r["salivary_nTPM"] = full.loc[g, "salivary_nTPM"]
        r["kidney_nTPM"] = full.loc[g, "kidney_nTPM"]
    col = f"expr_{g}"
    if col in mal:
        r["pct_psma_low_malignant_cells_detecting"] = float((mal_lo[col] > 0).mean())
    if g in surfy.index:
        s = surfy.loc[g]
        r["tm_domains"] = s.get("TM domains")
        r["topology"] = s.get("topology")
        r["almen_class"] = s.get("Membranome Almen main-class")
        r["accessible_nxst"] = s.get("peps with accessible noncyt. nxst")
        r["accessible_trp"] = s.get("peps with accessible noncyt. Trp")
        r["accessible_tyr"] = s.get("peps with accessible noncyt. Tyr")
        r["cspa_category"] = s.get("CSPA category")
        r["cspa_peptides"] = s.get("CSPA peptide count")
        r["drugbank_approved"] = s.get("DrugBank approved drug IDs")
    if g in P.index:
        r["ihc_n"] = P.loc[g, "ihc_prostate_cancer_n"]
        r["ihc_pct_positive"] = P.loc[g, "ihc_pca_frac_positive"]
        r["ihc_reliability"] = P.loc[g, "ihc_reliability"]
        r["ihc_dose_limiting_max"] = P.loc[g, "ihc_dose_limiting_max"]
    rows.append(r)

R = pd.DataFrame(rows).set_index("gene")
R.to_csv(f"{OUT}/p9_candidate_characterisation.csv")

pd.set_option("display.width", 250)
print("=== recurrence and the two bulk criteria ===")
print(R[["grid_frequency_pct", "abundance_psma_low", "contrast_vs_PSMA",
         "malignant_enrichment_D1", "pct_psma_low_malignant_cells_detecting"]].round(3).to_string())

print("\n=== can a binder actually reach it? ===")
print(R[["tm_domains", "topology", "almen_class", "accessible_nxst", "accessible_trp",
         "accessible_tyr", "cspa_peptides"]].to_string())

print("\n=== protein evidence and dose-limiting organs ===")
print(R[["ihc_n", "ihc_pct_positive", "ihc_reliability", "ihc_dose_limiting_max",
         "max_vital_nTPM", "worst_organ", "salivary_nTPM", "kidney_nTPM"]].round(2).to_string())

# a flag, not a score: does the topology permit a conventional binder?
def topo_ok(r):
    tm = r.get("tm_domains")
    try:
        tm = float(tm)
    except (TypeError, ValueError):
        return None
    return bool(tm <= 1)


R["single_pass_or_anchored"] = R.apply(topo_ok, axis=1)
print("\n=== topology verdict ===")
for g, r in R.iterrows():
    v = r["single_pass_or_anchored"]
    tag = {True: "single-pass / anchored", False: "MULTI-PASS, short external loops",
           None: "topology unknown"}[v if v in (True, False) else None]
    print(f"  {g:10s} TM={str(r.get('tm_domains')):>5}  {tag}")

json.dump(R.round(4).to_dict("index"), open(f"{OUT}/p9_02_results.json", "w"),
          indent=1, default=str)
print("\nsaved p9 step 2")
