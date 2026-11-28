# PSMA-low metastatic prostate cancer — deliverables v2.0

Restructured after peer review. Version 1.1 asked what predicts PSMA expression; this version asks
what distinguishes PSMA-low disease and which cell-surface targets remain available in it.

| | |
|---|---|
| `manuscript/` | the manuscript (`.docx` and `.md`) |
| `figures/` | Figures 1–5 (PNG and SVG), also embedded in the manuscript |
| `supplementary/` | Supplementary Tables S1–S18 (24 files) |
| `code/` | the complete analysis, runnable from primary data |
| `execution_trace/` | how to run it, and the environment |
| `CHANGELOG_1.1_to_2.0.md` | what changed, what was removed, and why |
| `response_to_review.md` | point-by-point response to the review |

## Headline

- Of 6,438 genes associated with FOLH1 in crude analysis, 2,140 are explained by tumour
  composition or biopsy site and 3,232 more by neuroendocrine differentiation; **1,557 remain**,
  and **251 reproduce** in an independent patient cohort.
- EMT, inflammatory response and hypoxia **reverse sign** after adjustment — they are properties of
  the biopsy, not of the tumour cells.
- PSMA-low disease is overwhelmingly AR-low or AR-negative: only **6 of 60** AR-positive,
  non-neuroendocrine metastases fall in the bottom FOLH1 quartile.
- Most surface antigens are **retained**, not lost: 782 of 1,184 unchanged and 146 of 186 reduced
  surface genes remain expressed in at least half of PSMA-low tumours.
- Of 36 targets assessed against four pre-specified suitability criteria, **only B7-H3 (CD276)
  satisfies all four** — by being retained rather than enriched.
- The TXNRD1 dependency does not survive validation and has been withdrawn.

No API key is stored in this package; the key hard-coded in the v1.1 notebook has been revoked.
