# Execution trace

The analysis in this package is reproduced by the scripts in `../code/`, run in this order:

| script | what it does |
|---|---|
| `common.py`, `p2_common.py` | cohort loaders, composition model, multi-gene OLS |
| `s00_meth_extract.py` | extracts the FOLH1-locus HM450 probes from the TCGA matrix |
| `p2_01_discovery.py` | step 1 — SU2C discovery with nested models M1/M2/M3 |
| `p2_02_validation.py` | step 2 — GSE126078 sample- and patient-level validation, cross-cohort concordance |
| `p2_02b_beltran.py` | step 2b — Beltran, neuroendocrine comparison |
| `p2_02c_beltran_consistency.py` | step 2c — recomputes every Beltran number from the stable within-adenocarcinoma model |
| `p2_03_surfaceome.py` | step 3 — surfaceome states, abundance, contrast, specificity |
| `p2_03b_protein.py` | step 3b — HPA immunohistochemistry and the final tiering |
| `p2_04_depmap_tcga.py` | steps 4 and 5 — exploratory dependencies and primary-vs-metastatic |
| `p2_05_figures.py` | Figures 1–4 |
| `s09_alphagenome.py` | AlphaGenome replication and the allele-specificity and background-control tests |
| `s10_figure_ag.py` | Figure 6 |
| `p3_01_singlecell.py` | GSE143791 loading, QC, normalisation and marker-based cell typing |
| `p3_02_tests.py` | the four single-cell falsification tests (S20–S23) |
| `p3_03_deconvolution.py` | attempted NNLS deconvolution of the bulk cohorts — reported as a negative result |
| `p3_04_rule_test.py` | curated clinical labels and the criterion comparison (S19) |
| `p3_04b_rule_sensitivity.py` | label scenarios and leave-one-out sensitivity for the rule test (S19b) |
| `p3_05_figure.py` | Figure 5 |
| `p4_01_natcomms_reconciliation.py` | both study designs run on the same cells, with our programme signatures as module proxies (S27a–c, S27g) |
| `p4_02_retention_bounds.py` | patient-level antigen positivity with exact-permutation confidence intervals (S26) |
| `p4_03_depth_confound.py` | the sequencing-depth imbalance and depth-standardised positivity (S25) |
| `p4_04_cnv_validation.py` | validates the marker-based cell types against inferred copy number (S24a–b) |
| `p4_05_weng_modules_in_our_cells.py` | scores Weng et al.'s published archetype signatures here, with the FOLH1-removed leakage control (S27d–f) |
| `p4_06_cnv_validated_subset.py` | repeats the conclusions in the copy-number-validated patients only (S24c–d) |
| `p4_07_programme_scores_corrected.py` | re-scores our programmes with control-gene matching and tests the depth confounder (S27h–j) |
| `p4_08_ror1.py` | scores ROR1 against the four suitability criteria (S28) |
| `p5_01_alphagenome2_locus.py` | the FOLH1 locus under AlphaGenome 2: by cell type, element window ranks, CpG methylation and expression effects (S29–S31) |
| `p5_02_target_architecture.py` | cell-type preference for seven targets predicted from sequence, against the observed single-cell shares (S32) |
| `p5_03_expression_conditioning.py` | per-patient expression conditioning with FOLH1 withheld, and the quality covariates that explain it (S33) |

The `s01`–`s08` scripts implement the independent replication of version 1.1 of this work and
produce Supplementary Table S18. The `p3_*` scripts are the single-cell validation and the rule
test; `p3_04b_rule_sensitivity.py` uses only the standard library and can be run directly on
`../supplementary/S19_clinical_labels_and_rule_test.csv`.

The `p4_*` scripts are the Phase 4 audit and the reconciliation with Weng et al. They use only
numpy and pandas — no scipy, scikit-learn, scanpy or statsmodels — so every statistic they report
(Spearman and partial Spearman correlations, Mann-Whitney AUCs, exact and Monte-Carlo permutation
tests, control-gene-matched module scores, the copy-number smoothing) is implemented in the
scripts themselves and can be run in a bare environment. `p4_04`, `p4_05` and `p4_07` re-read the
GSE143791 count matrices and take a few minutes each; `p4_01`, `p4_02`, `p4_03` and `p4_06` run
from `../supplementary/` and `results/` alone.

`p4_05` additionally needs Weng et al.'s archetype module signatures, taken from Supplementary
Data 8 of doi:10.1038/s41467-026-74334-z (open access, CC BY) and read from a JSON file whose
path is given by the `WENG_MODULES` environment variable. The primary sequencing data of that
study are under controlled access at EGA (EGAS50000001312) and are not used anywhere here.

The `p5_*` scripts use **AlphaGenome 2** (`alphagenome.models.v2`), which is conditional on a
tissue or cell type and adds a DNA methylation output. They need the `alphagenome` package plus
numpy, pandas, anndata and scipy, and they read the API key from the file named by
`ALPHAGENOME_KEY_FILE`. No key is stored in this package. Note that the earlier `s09_alphagenome.py`
uses **AlphaGenome 1** (`alphagenome.models.v1`) deliberately, because part A of that script
reproduces the original notebook's recipe and must use the model the notebook used.

## API keys

`s09_alphagenome.py` reads an AlphaGenome API key from a file whose path is given by the
`ALPHAGENOME_KEY_FILE` environment variable. No key is stored anywhere in this package.

**Action required.** Version 1.1 of this work carried a live AlphaGenome API key hard-coded in
cell 41 of the notebook, and that version was circulated to external collaborators. That key
should be revoked and replaced at https://deepmind.google.com/science/alphagenome before this
package is distributed further. We have not revoked it ourselves because we do not own the
account.

## Environment

Python 3.13 with numpy, scipy, pandas, scikit-learn, statsmodels, lifelines, decoupler, pyreadr,
matplotlib and alphagenome. The single-cell step additionally needs scanpy and anndata. Data are
downloaded from the primary sources listed in `common.py` (and, for the single-cell step, from GEO
accession GSE143791); nothing from version 1.1 of the deliverables is used as input.
