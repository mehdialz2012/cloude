# What changed between version 1.1 and version 2.0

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
- A live AlphaGenome API key was hard-coded in the version 1.1 notebook. It has been revoked, and
  no key appears anywhere in this package.

## Unchanged and confirmed

Independent replication reproduced 75 of 78 numerical claims from version 1.1 exactly, including
the external R², the 1,002-gene differential-expression set, the Beltran AUC, the survival nulls,
the DepMap ranks and every AlphaGenome value. All 31 reference DOIs resolved correctly. The
problems with version 1.1 were inferential, not computational.
