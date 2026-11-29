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

The `s01`–`s08` scripts implement the independent replication of version 1.1 of this work and
produce Supplementary Table S18. The `p3_*` scripts are the single-cell validation and the rule
test; `p3_04b_rule_sensitivity.py` uses only the standard library and can be run directly on
`../supplementary/S19_clinical_labels_and_rule_test.csv`.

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
