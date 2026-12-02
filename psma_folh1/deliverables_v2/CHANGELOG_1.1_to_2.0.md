# What changed between version 1.1 and version 3.2

**v3.2 corrects a scientific error in v3.1's fifth criterion.** v3.1 inferred ligand accessibility
from transmembrane-domain count and ectodomain length and declared STEAP1, STEAP2 and CLDN3
unreachable. Published experiment refutes this: STEAP1 has human PET imaging (19 patients, 16/17
biopsied lesions positive, median SUVmax 20.6, no significant toxicity); STEAP2's epitope is
mapped to ECD2 at 20.2 nM with CAR-T complete responses in vivo; CLDN3 has a conformational IgG1
against a 16-residue ECL2. A compounding error: UniProt annotates STEAP1 and STEAP2 at the cell
membrane as well as the endosome, both with experimental evidence codes, and v3.1 read only the
first clause of a truncated string.

The criterion is rebuilt on documented evidence (Supplementary Table S39) and split into three
separately reported questions: is there a binder, does it image, does it help. Topology is
retained as a difficulty annotation, not a gate.

The correction exposed a stronger point than the claim it replaced. STEAP1 clears targetability
and imaging decisively and has not cleared therapy — the ADC built on the imaging antibody gave
only minor responses, with SUVmax not correlating with outcome. Every criterion in this paper and
in the literature it examines is built on expression, and expression predicts imaging rather than
benefit. The abstract, Discussion and Conclusions are rewritten around that, and the paper
nominates no replacement antigen.

The reviewer letter (`response_to_review.md`) is corrected in the same way: section 10 is new and
withdraws the topology-based rejection that section 9 had stated, and section 11 ("What the paper
now says") is rewritten, having still described the v2.x paper with B7-H3 as the leading candidate
and carrying the superseded title. Two stale framings in the manuscript are also repaired: a
Limitations paragraph that called B7-H3 "the central positive claim", and a section opening on the
withdrawn premise that no replacement antigen exists.

**v3.1 withdraws two claims made in v3.0 and replaces them with analyses that survive scrutiny.**

Withdrawn:
- *"447 of 471 genes reverse when specificity is measured in metastatic tissue."* The comparison
  conflated a baseline difference with a tissue effect. The atlas measure divides over 21 of 155
  cell types (uniform baseline 0.1355); the metastatic measure over 8 of 9 (baseline 0.889).
  Rescaling one to the other gives a threshold of 1.640, which a fraction bounded by 1 passes by
  arithmetic. The statement carried no information.
- *"No surface antigen passes."* Only 25% of 420 threshold combinations give zero survivors;
  median 3, maximum 46. STEAP1 misses the pre-registered contrast cut by 0.13 log2, about 9%.

Retained and strengthened:
- The published specificity criterion is permissive **on its own terms**: uniform-expression
  baseline 0.1355 against a 0.25 threshold, admitting 1,075 of 1,425 surfaceome genes, collagen I
  among them.
- A **reference-free** enrichment measure (null value 1 whatever the panel) puts PSCA 8.9,
  CLDN3 8.5, STEAP2 8.1, FOLH1 7.9, STEAP1 7.5 against B7-H3 1.55, uPAR 0.24, collagen I 0.03. It
  is stable across seven variants (rank correlation 0.79–0.98), across cell-type grouping (0.97
  with no cell-type structure at all), across patients (leave-one-out 0.987) and in the
  copy-number-validated subset (0.98).
- The criteria are reported as a **ranking, not a gate**, and grid frequency is explicitly not a
  probability of therapeutic success.
- A **fifth criterion** is added that the published four omit: membrane topology and ectodomain
  accessibility. STEAP1 and STEAP2 are six-pass endosomal metalloreductases; CLDN3 is a four-pass
  claudin with 49- and 22-residue loops and no accessible glycosylation site. PTPRF alone has an
  ectodomain larger and more accessible than PSMA's own, and fails on liver and salivary
  expression.
- Supplementary Tables S36–S38 and scripts p8_01–p8_03, p9_01–p9_02 added.

**v3.0 reframes the paper and withdraws its nomination.** Two pre-registered analyses, both
committed to the repository before they were run:

- **The specificity criterion is miscalibrated.** Applying the published threshold of 0.25
  unchanged to the identical construct in both tissues, 471 of 597 scoreable surfaceome genes pass
  in normal tissue and 24 in metastatic tissue. 447 pass in normal and fail in metastatic tissue;
  none goes the other way. Median non-tumour fraction 0.142 to 0.925, median shift +0.736, 594 of
  597 genes moving the same way, with the two measurements still correlated at Spearman +0.79.
  Collagen I passes the published criterion.
- **Rescreening leaves nothing.** 597 scoreable genes, 540 pass abundance, 22 also pass
  selectivity, 0 also pass tumour-cell specificity in metastatic tissue.
- **B7-H3 is withdrawn as the lead nomination.** It was one of the 447, not an unlucky exception.
  The candidates split into two non-overlapping groups: usable contrast but not tumour-derived
  (B7-H3, −1.24 and 0.828) versus tumour-intrinsic but insufficient contrast (STEAP1 −2.12 and
  0.134; STEAP2 −2.54 and 0.077).
- **A mechanistic hypothesis was tested and failed.** The pre-registered androgen-axis test
  required one of AR, FOXA1 or HOXB13 in the top 5% of transcription factors at the FOLH1 element;
  FOXA1 ranked 105 of 778 and AR and HOXB13 have no tracks. Reported as unsupported. The element
  itself is confirmed luminal-specific by a third independent measurement.
- Title, abstract, Discussion, Conclusions and Limitations rewritten; Supplementary Tables S34-S35
  and scripts p6_00-p6_02, p7_01 added.

**v2.3 (editorial only).** The abstract's Results section was compressed from 643 to 302 words,
removing detail that is fully stated in the Results proper: the Hallmark enrichment scores, the
per-cohort validation breakdown, the surfaceome state counts, the four B7-H3 criterion values and
the DepMap and TCGA exploratory sentences. No number, result or conclusion changed. Two
references, Fosbøl et al. (uPAR PET/MRI) and Raychaudhuri et al. (genomic correlates of PSMA
expression), were listed but had lost their in-text citations during the Phase 3-5 revisions and
are now cited where they belong. All 37 references are now both cited and listed.

*Sections 1–5 below cover 1.1 → 2.0. The two Phase 4 sections near the end cover 2.0 → 2.1, which
corrects an arithmetic error, withdraws the single-cell retention claim, and adds the
reconciliation with Weng et al.*

Version 2.0 is a restructuring, not a revision. The analysis was re-run from the primary data with
an independent implementation, the inferential framework was rebuilt around the reviewer's
five-step outline, and two of the three headline claims of version 1.1 did not survive.

## Removed from the main narrative

| Version 1.1 | Why it was removed |
|---|---|
| The transcription-factor model of FOLH1 (Model A/B, external R²=0.662) | FOLH1 is a member of the CollecTRI regulons of ELF5, ELF3, AR and VDR. Removing it drops the external R² to 0.561 and the dominant ELF5 weight from +0.655 to +0.040. Size-matched random gene sets reach R²=0.466 and 766 random genes reach 0.509, so the de-leaked model performs close to its own null. The model also predicts FOLH1 RNA from activities inferred from the same RNA sample, so it has no clinical use case. |
| The TXNRD1 / selenocysteine-axis dependency | Lineage explains 30–38% of the signature score across DepMap. Within lineage the axis collapses to TXNRD1 alone, below a GAPDH benchmark for three of its four members. Rescored with the cross-cohort-validated programme the axis disappears (TXNRD1 rank 2 → 1,709 of 17,293). Tested directly against FOLH1 mRNA the correlation is of the wrong sign. |
| uPAR, MCT4, LAT1 and GPC2 as nominated targets | uPAR loses significance after adjustment for tumour composition, draws 40% of its single-cell expression from immune and stromal cells and is undetectable in 9 of 9 prostate cancers by immunohistochemistry. LAT1 and GPC2 reproduce in no independent cohort. MCT4 reproduces in one but is 3.6 log2 units below PSMA on tumour-to-normal contrast. |
| The "EMT-high, inflamed" characterisation of the PSMA-low state | EMT, inflammatory response and hypoxia all reverse sign once biopsy composition is adjusted for. |
| The overall-survival analysis | The null replicates exactly, but it was underpowered (n=81, 47 events) and is not informative enough to carry a section. The signature itself is equally null (HR 1.03 per SD, p=0.84). |
| AlphaGenome as a results section | Reduced to a short exploratory subsection. The "CpG disruption" interpretation is withdrawn: at the same cytosine C>T gives +0.288, C>G +0.086 and C>A +0.006, and the model has no methylation input channel. |

## Added

- A continuous, covariate-adjusted model of FOLH1 with nested adjustment for biopsy site, tumour
  composition and neuroendocrine differentiation, so each association is labelled by what explains
  it.
- Cut-off sensitivity analysis (quartile, tercile, median, decile versus continuous).
- Patient-level validation in GSE126078 and use of its published molecular-phenotype calls.
- A surfaceome analysis organised around retention rather than enrichment, with four pre-specified
  suitability criteria including tumour-to-normal contrast benchmarked against PSMA's own and
  tumour-cell specificity from single-cell data.
- Protein-level immunohistochemistry evidence for every prioritised target, with antibody
  reliability flags.
- An explicit plasma-membrane confidence criterion, which excludes intracellular-membrane and
  matrix proteins that the surfaceome union admits (calnexin, TMED9, α-actinin-1, versican).
- A background-control region for the AlphaGenome tiling scan, which the element passes
  (7.1-fold dispersion, Levene p=2.3e-8).
- A claim-by-claim replication record of version 1.1 (Supplementary Table S18).
- Single-cell validation in prostate cancer bone metastases (GSE143791): every bulk conclusion
  restated as a falsifiable prediction and tested in malignant cells only (Figure 5, S20–S23).
- A test of whether the prioritisation rule predicts clinical activity among targets that have
  been tried in prostate cancer (Figure 5d, S19).

## Corrected

- Hallmark GSEA p-values: reported as p<1e-3 in version 1.1; the reproducible values are p≈0.01
  with FDR≈0.02 at 10,000 permutations. The enrichment scores themselves replicate exactly.
- The TCGA cohort: version 1.1 described 550 "primary tumours", which included 52 normal-prostate
  samples and one metastasis. Version 2.0 uses the 497 tumours.
- GSE126078: version 1.1 pooled 43 patient-derived xenografts and 12 siRNA-perturbation cell-line
  samples into the validation correlation. Version 2.0 uses the 98 patient metastases only, and
  accounts for their origin in 55 patients.
- The ChIP-Atlas binding claim: those target lists contain 10,961 (AR) to 17,578 (EZH2) genes, so
  membership is close to uninformative; the claim is removed with the TF section.
- A live AlphaGenome API key was hard-coded in cell 41 of the version 1.1 notebook, which was
  circulated outside the group. No key appears anywhere in this package, and the key reads from
  `ALPHAGENOME_KEY_FILE` instead — but the exposed key itself has not been revoked and should be,
  since we do not own the account (`execution_trace/README.md`).

## Qualified by the single-cell data

- B7-H3 remains the only target meeting all four criteria, but only 13.7% of its expression in
  metastatic tissue comes from malignant cells (59.4% is stromal and endothelial). The
  tumour-cell-specificity criterion used normal-tissue single-cell data and was too generous. The
  nomination is retained but explicitly downgraded to a prioritisation for testing.
- The proliferation programme is not reproduced in malignant cells, so of the two programmes that
  survived adjustment in bulk only the androgen axis is confirmed at single-cell resolution.
- Deconvolving the bulk cohorts with the single-cell reference failed (86% of samples assigned a
  malignant fraction of exactly 1.00) and is reported as a negative; the marker-based adjustment
  is retained.

## Corrected after the Phase 4 audit

- **The attrition arithmetic was wrong.** The decomposition read 2,192 + 2,893 + 1,353, with the
  52 genes that are significant in the crude and fully adjusted models but not the
  composition-adjusted one counted in the composition bucket *and* excluded from the survivors —
  subtracted twice, so 1,353 + 152 did not equal 1,557. The correct figures are
  **2,140 + 2,893 + 1,405 = 6,438** and **1,405 + 152 = 1,557**, both exact. Corrected in all
  seven places it appeared.
- **The single-cell retention claim is withdrawn.** It was inferred from a non-significant
  cell-level difference. Recomputed per patient, with confidence intervals from inverting an
  exact permutation test, every antigen declines on the point estimate (B7-H3 −9.7 points,
  STEAP1 −24.6, STEAP2 −19.8) with intervals 55–110 points wide and none significant. The design
  cannot resolve a change smaller than about 30 points. The bulk retention argument is separate,
  far better powered, and unaffected.
- **A sequencing-depth confounder was found and corrected for.** The PSMA-low patients are
  sequenced more shallowly than the PSMA-high patients (median 1,114 against 1,689 genes per
  malignant cell), so lower measured positivity was expected for every gene irrespective of
  biology. All comparisons are now standardised within depth strata. The FOLH1 result survives
  (−25.4 points, p=0.029, and the gap is *widest* in the deepest cells); the retention claim does
  not.
- **Programme scores are now control-corrected.** A plain mean of z-scored expression rises with
  the number of genes a cell detects, so it correlates with any detected gene. Scores now subtract
  expression-bin-matched control genes, after Tirosh et al.
- **The malignant-cell calls are now validated against copy number.** Pooled they hold (AUC 0.76;
  8q gain the most deviated of 38 arms), but per patient four are clean, three weak and two fail.
  Results are reported with and without the unsupported samples.
- **"Proliferative" removed from the Conclusions**, and the proliferation signal reclassified from
  refuted to unresolvable: the within-cell correlation agrees with the bulk result after depth
  adjustment, the patient-level comparison is flat, and the sign reverses between scoring methods.
- **The B7-H3 criteria statement now says which tissue each criterion was measured in**, since the
  abstract previously reported 14% non-tumour expression and 13.7% malignant expression ten lines
  apart without explaining that these come from normal and metastatic tissue respectively.

## Added in Phase 4

- **Reconciliation with Weng et al.** (*Nat Commun* 2026;17:7727), who report inflammation and
  glycolysis associated with lower FOLH1 in over 150,000 malignant cells. Their published archetype
  signatures were scored in our cells, reproducing their result under their between-group design
  and ours under the within-cell design. Their own Figure 7i legend agrees with the within-cell
  reading and disagrees with their Figure 7h text.
- **Target leakage identified in their AR module**: FOLH1 is one of its 25 genes, which inflates
  the FOLH1–AR-module correlation from ρ=0.43 to ρ=0.50 in our cells. This is the same error we
  removed from our own Phase 1 transcription-factor analysis.
- **ROR1 scored post hoc** (Supplementary Table S28). It was excluded by the abundance prefilter
  (median 0.81 FPKM) and meets 1 of 4 criteria. The disagreement with Weng et al. is about whether
  to optimise uniformity across cell states or absolute antigen density.
- Supplementary Tables **S24–S28** and scripts **p4_01–p4_08**.

## Added in Phase 5 — AlphaGenome 2

The earlier AlphaGenome analysis used **AlphaGenome 1** (`alphagenome.models.v1`); the "2" came
from the client library's package version, not the model. AlphaGenome 2 was released on 11 November
2026, before that run. The existing API key authenticates against it unchanged.

- **The withdrawn methylation claim is now settled, not merely unsupported.** v1 had no methylation
  channel, which was the stated reason for withdrawing it. v2 predicts WGBS directly: the
  cg25346915 variant changes predicted methylation by 0.0000 in prostate gland, +0.0002 in luminal
  epithelium, −0.0004 in prostate epithelial cell, and the region is predicted 1–3% methylated
  throughout. Withdrawing it was right.
- **v1's +0.288 log2 expression effect at that variant does not replicate** (−0.011 prostate gland,
  −0.027 luminal epithelium); it survives only in one cultured-primary-cell condition. The
  allele-specificity finding does replicate.
- **The nominated element is epithelium-specific**, which v1 could not show: rank 2 of 383 windows
  in luminal epithelium, 11 of 383 in macrophage, accessibility 0.164 against 0.021. Under v2 the
  promoter ranks first and the element second, the reverse of v1.
- **The compartment result is reproduced from sequence alone** (ρ=+0.89 across six targets against
  the measured single-cell shares), and the same analysis places uPAR, B7-H3 and ROR1 — and no
  other target — on the fibroblast side of the tumour-epithelium contrast, corroborating the B7-H3
  caveat and extending it to ROR1.
- **Expression conditioning is reported as a null result.** With FOLH1 withheld it appears to
  recover FOLH1 (ρ=+0.78) but tracks the copy-number validation score more strongly (ρ=+0.85), and
  the signal vanishes when the three patients whose malignant cells detect nothing are removed.
- A fixed-threshold peak caller fails on v2's output and was replaced by a threshold-free window
  ranking; the failure is flagged in the code and its outputs are not used.
- The AlphaGenome Atlas screen was **declined**: the Atlas is built on AlphaGenome 1, so agreement
  with v2 is not independent, and both this work and Weng et al. show locus genetics does not drive
  FOLH1.
- Supplementary Tables **S29–S33** and scripts **p5_01–p5_03**.

## Unchanged and confirmed

Independent replication reproduced 75 of 78 numerical claims from version 1.1 exactly, including
the external R², the 1,002-gene differential-expression set, the Beltran AUC, the survival nulls,
the DepMap ranks and every AlphaGenome value. All 31 reference DOIs resolved correctly. The
problems with version 1.1 were inferential, not computational.
