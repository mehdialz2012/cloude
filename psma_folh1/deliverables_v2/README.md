# PSMA-low metastatic prostate cancer — deliverables v2.0

Restructured after peer review. Version 1.1 asked what predicts PSMA expression; this version asks
what distinguishes PSMA-low disease and which cell-surface targets remain available in it.

| | |
|---|---|
| `manuscript/` | the manuscript (`.docx` and `.md`) |
| `figures/` | Figures 1–6 (PNG and SVG), also embedded in the manuscript |
| `supplementary/` | Supplementary Tables S1–S23 (30 files) |
| `code/` | the complete analysis, runnable from primary data |
| `execution_trace/` | how to run it, and the environment |
| `CHANGELOG_1.1_to_2.0.md` | what changed, what was removed, and why |
| `response_to_review.md` | point-by-point response to the review |
| `phase3_singlecell_and_rule.md` | the single-cell validation and the rule test, including what failed |

## Headline

- Of 6,438 genes associated with FOLH1 in crude analysis, 2,192 are explained by tumour
  composition or biopsy site and 2,893 more by neuroendocrine differentiation, leaving 1,353;
  with 152 associations that emerge only after adjustment, **the adjusted model contains 1,557**,
  of which **251 reproduce** in an independent patient cohort.
- EMT, inflammatory response and hypoxia **reverse sign** after adjustment — they are properties of
  the biopsy, not of the tumour cells.
- PSMA-low disease is overwhelmingly AR-low or AR-negative: only **6 of 60** AR-positive,
  non-neuroendocrine metastases fall in the bottom FOLH1 quartile.
- Most surface antigens are **retained**, not lost: 782 of 1,184 unchanged and 146 of 186 reduced
  surface genes remain expressed in at least half of PSMA-low tumours.
- Of 36 targets assessed against four pre-specified suitability criteria, **only B7-H3 (CD276)
  satisfies all four** — by being retained rather than enriched, and with the stromal caveat
  below.
- The TXNRD1 dependency does not survive validation and has been withdrawn.
- **Single-cell validation** in 16,890 cells from nine bone metastases confirms the composition
  argument directly: uPAR draws 1.0% of its expression from malignant cells and 71.8% from
  myeloid cells, and no programme is elevated in malignant PSMA-low cells. Two findings qualify
  the bulk analysis — B7-H3 is 59% stromal in metastatic tissue, and the proliferation signal is
  not reproduced in tumour cells.
- Among eight targets with prostate-cancer trial read-outs, **tumour-to-normal contrast predicts
  clinical activity (AUC 1.00) and enrichment does not (AUC 0.47)**.

No API key is stored anywhere in this package. **The key that was hard-coded in the v1.1 notebook
is still live and should be revoked** — see `execution_trace/README.md`.
