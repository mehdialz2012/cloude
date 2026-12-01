# PSMA-low metastatic prostate cancer — deliverables v2.3

Restructured after peer review. Version 1.1 asked what predicts PSMA expression; this version asks
what distinguishes PSMA-low disease and which cell-surface targets remain available in it.

**v2.3 is v2.2 with an editorial pass only — no result, number or conclusion has changed.** The
abstract's Results section was cut by half (643 to 302 words), and two references that had lost
their in-text citations during revision were re-cited. If you have read v2.2, you do not need to
re-read the paper; the science is identical.

**v2.2 superseded v2.1 and v2.0.** v2.2 added the AlphaGenome 2 work described in the Headline
below. v2.1 corrected an arithmetic error in the attrition figures, **withdrew the
single-cell retention claim** for B7-H3, STEAP1 and STEAP2 (it rested on a non-significant
cell-level difference and does not survive patient-level analysis), accounted for a
sequencing-depth confounder found in the single-cell comparison, validated the malignant-cell
calls against inferred copy number, and reconciled the work with Weng et al. (*Nat Commun* 2026).
If you hold a copy labelled v2.0 or v2.1, discard it. See `CHANGELOG_1.1_to_2.0.md`,
`phase4_natcomms_and_criticisms.md` and `phase5_alphagenome2.md`.

| | |
|---|---|
| `manuscript/` | the manuscript (`.docx` and `.md`) |
| `figures/` | Figures 1–6 (PNG and SVG), also embedded in the manuscript |
| `supplementary/` | Supplementary Tables S1–S33 (56 files) |
| `code/` | the complete analysis, runnable from primary data |
| `execution_trace/` | how to run it, and the environment |
| `CHANGELOG_1.1_to_2.0.md` | what changed, what was removed, and why |
| `response_to_review.md` | point-by-point response to the review |
| `phase3_singlecell_and_rule.md` | the single-cell validation and the rule test, including what failed |
| `phase4_natcomms_and_criticisms.md` | reconciliation with Weng et al. (*Nat Commun* 2026), and six criticisms tested |
| `phase5_alphagenome2.md` | the FOLH1 locus re-run under AlphaGenome 2, and what it settled |

## Headline

- Of 6,438 genes associated with FOLH1 in crude analysis, 2,140 are explained by tumour
  composition or biopsy site and 2,893 more by neuroendocrine differentiation, leaving 1,405;
  with 152 associations that emerge only after adjustment, **the adjusted model contains 1,557**,
  of which **251 reproduce** in an independent patient cohort.
- EMT, inflammatory response and hypoxia **reverse sign** after adjustment — they are properties of
  the biopsy, not of the tumour cells. Confirmed at single-cell level for hypoxia (p=0.029); for
  EMT and inflammation this is a null result in four patients against four.
- PSMA-low disease is overwhelmingly AR-low or AR-negative: only **6 of 60** AR-positive,
  non-neuroendocrine metastases fall in the bottom FOLH1 quartile.
- Most surface antigens are **retained**, not lost: 782 of 1,184 unchanged and 146 of 186 reduced
  surface genes remain expressed in at least half of PSMA-low tumours.
- Of 36 targets assessed against four pre-specified suitability criteria, **only B7-H3 (CD276)
  satisfies all four** — by being retained rather than enriched, and with the stromal caveat
  below.
- The TXNRD1 dependency does not survive validation and has been withdrawn.
- **Single-cell validation** in 16,890 cells from nine bone metastases confirms the composition
  argument directly, and it survives restriction to the four patients whose malignant calls are
  confirmed by inferred copy number: uPAR draws 1.0% of its expression from malignant cells and
  71.8% from myeloid cells (0.6% and 63.7% in the validated subset), against 79.6% malignant for
  FOLH1. This is the most robust result in the package.
- FOLH1 positivity among malignant cells is **25.4 points lower** in PSMA-low patients after
  standardising for sequencing depth (p=0.029), and the gap is widest in the best-sequenced cells
  (2.0% against 48.5%), so depth works against the finding rather than creating it.
- Three findings qualify the bulk analysis: B7-H3 is **59% stromal** in metastatic tissue, so the
  specificity criterion it meets in normal tissue fails there; **retention of B7-H3, STEAP1 and
  STEAP2 cannot be established** from these data, all three declining on the point estimate with
  confidence intervals 55–110 points wide; and the proliferation signal is **not resolvable**.
- **Reconciliation with Weng et al.** (*Nat Commun* 2026, over 150,000 malignant cells), who report
  inflammation and glycolysis associated with *lower* FOLH1. Scoring their own published
  signatures in our cells reproduces their result under their between-group design and ours under
  the within-cell design, locating the discrepancy in how tumour cells are grouped rather than in
  the biology. FOLH1 is itself one of the 25 genes in their AR module, the same target leakage we
  removed from our own Phase 1 analysis.
- Among eight targets with prostate-cancer trial read-outs, **tumour-to-normal contrast predicts
  clinical activity (AUC 1.00) and enrichment does not (AUC 0.47)**.

- **AlphaGenome 2** (released 11 November 2026; the earlier work used AlphaGenome 1). The
  withdrawn methylation claim is now **settled by direct measurement**: predicted methylation at
  the FOLH1 promoter is 1–3% in every prostate condition and the cg25346915 variant changes it by
  0.0000. The nominated regulatory element is **epithelium-specific** — rank 2 of 383 windows in
  luminal epithelium against 11 of 383 in macrophage — which version 1 could not show.
- **The compartment result is reproduced from DNA sequence alone.** A model conditioned only on
  cell type, having seen none of our data, predicts luminal-over-macrophage preference across six
  targets that tracks our measured malignant-over-myeloid shares at **ρ=+0.89**, five of six in
  direction. On the tumour-epithelium-versus-fibroblast contrast it places **uPAR, B7-H3 and ROR1,
  and no other target**, on the fibroblast side — corroborating our own B7-H3 caveat and
  extending it to ROR1.
- Expression conditioning on our single-cell data is reported as a **null result**: with FOLH1
  withheld it appears to recover FOLH1 (ρ=+0.78) but tracks sample quality more strongly
  (ρ=+0.85 with the copy-number validation score), and the apparent signal disappears when the
  three failing patients are removed.

ROR1, which Weng et al. nominate over PSMA and B7-H3, was excluded from our screen by the
abundance prefilter (median 0.81 FPKM in SU2C). Scored post hoc it meets **1 of 4** criteria and
reaches a targetable level in 8.6% of metastases against 98.1% for B7-H3; the disagreement is
about whether to optimise uniformity across tumour cell states or absolute antigen density.

No API key is stored anywhere in this package. **The key that was hard-coded in the v1.1 notebook
is still live and should be revoked** — see `execution_trace/README.md`.
