# Execution trace

The analysis in this package is reproduced by the scripts in `../code/`, run in this order:

| script | what it does |
|---|---|
| `common.py`, `p2_common.py` | cohort loaders, composition model, multi-gene OLS |
| `s00_meth_extract.py` | extracts the FOLH1-locus HM450 probes from the TCGA matrix |
| `p2_01_discovery.py` | step 1 — SU2C discovery with nested models M1/M2/M3 |
| `p2_02_validation.py` | step 2 — GSE126078 sample- and patient-level validation, cross-cohort concordance |
| `p2_02b_beltran.py` | step 2b — Beltran, neuroendocrine comparison |
| `p2_03_surfaceome.py` | step 3 — surfaceome states, abundance, contrast, specificity |
| `p2_03b_protein.py` | step 3b — HPA immunohistochemistry and the final tiering |
| `p2_04_depmap_tcga.py` | steps 4 and 5 — exploratory dependencies and primary-vs-metastatic |
| `p2_05_figures.py` | Figures 1–4 |
| `s09_alphagenome.py` | AlphaGenome replication and the allele-specificity and background-control tests |

The `s01`–`s08` scripts implement the independent replication of version 1.1 of this work and
produce Supplementary Table S18.

## API keys

`s09_alphagenome.py` reads an AlphaGenome API key from a file whose path is given by the
`ALPHAGENOME_KEY_FILE` environment variable. No key is stored in this package. The key that was
hard-coded in the version 1.1 notebook has been revoked.

## Environment

Python 3.13 with numpy, scipy, pandas, scikit-learn, statsmodels, lifelines, decoupler, pyreadr,
matplotlib and alphagenome. Data are downloaded from the primary sources listed in `common.py`;
nothing from version 1.1 of the deliverables is used as input.
