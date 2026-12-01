# Phase 3 — single-cell validation and a test of the prioritisation rule

> **Partly superseded — read `phase4_natcomms_and_criticisms.md` alongside this.** Two verdicts
> below did not survive the Phase 4 audit. **P3 (B7-H3/STEAP1/STEAP2 retention) is withdrawn**: it
> was inferred from a non-significant cell-level difference, and recomputed per patient every
> antigen declines on the point estimate with confidence intervals 55–110 percentage points wide.
> **P4 (proliferation) is reclassified from refuted to unresolvable.** The PSMA-low and PSMA-high
> patient groups also differ in sequencing depth, which is not accounted for in the numbers below;
> the FOLH1 result survives that correction and the retention claim does not. The compartment
> result (uPAR myeloid, luminal antigens tumour-intrinsic) is unaffected and was additionally
> confirmed in the copy-number-validated patient subset.

Two additions aimed at novelty and robustness: validating the bulk conclusions in real
single-cell data from metastatic prostate cancer, and asking whether the prioritisation rule
the manuscript proposes actually predicts clinical activity.

**Headline: three of four predictions confirmed, one refuted, and one new problem with the lead
target.** A planned third analysis — deconvolving the full bulk cohorts with the single-cell
reference — failed and is reported as a negative.

---

## 1. Data

GSE143791 (Kfoury et al.), prostate cancer **bone metastases**, tumour fraction: 9 patients,
16,890 cells passing QC, of which **810 are malignant epithelial**. Cell types were assigned by
marker-panel scoring (nine compartments). FOLH1 is detected in 18.0% of malignant cells versus
0.4% of all other cells, which is a useful internal check that the malignant call is working.

Patients were split by pseudobulk FOLH1 in their malignant cells: PSMA-low = BMET6, 7, 8, 10;
PSMA-high = BMET1, 5, 11, 2.

**Limitation stated up front:** 810 tumour cells across 9 patients is a small sample. Cell-level
p-values are inflated by pseudo-replication (cells within a patient are not independent), so
patient-level tests are reported alongside and are the ones to trust. Bone marrow aspirates are
also dominated by haematopoietic cells, so this cohort under-samples tumour relative to a
soft-tissue biopsy.

---

## 2. The four predictions

### P2 — "uPAR is a myeloid signal, not a tumour antigen" → **confirmed, decisively**

Share of each gene's total expression contributed by each compartment:

| gene | malignant | myeloid | stromal | lymphoid | mean in malignant | mean in myeloid |
|---|---|---|---|---|---|---|
| **FOLH1** | **79.6%** | 1.1% | 15.5% | 2.5% | 0.263 | 0.001 |
| **STEAP1** | **71.8%** | 1.5% | 17.6% | 1.0% | 0.491 | 0.002 |
| **TACSTD2** (TROP2) | **71.6%** | 12.8% | 9.2% | 4.4% | 0.172 | 0.006 |
| CD276 (B7-H3) | 13.7% | 4.9% | **59.4%** | 7.5% | 0.116 | 0.008 |
| SLC7A5 (LAT1) | 2.7% | 31.0% | 8.1% | **43.7%** | 0.053 | 0.123 |
| SLC16A3 (MCT4) | 1.4% | **50.9%** | 11.4% | 19.4% | 0.059 | 0.417 |
| VCAN | 0.8% | **71.6%** | 13.6% | 3.4% | 0.094 | 1.721 |
| **PLAUR (uPAR)** | **1.0%** | **71.8%** | 6.5% | 8.0% | 0.110 | **1.542** |
| MRC2 (uPARAP) | 0.8% | 2.2% | **81.5%** | 4.0% | 0.005 | 0.003 |

uPAR is a myeloid gene: 1% of its expression comes from tumour cells and 72% from myeloid cells,
with a 14-fold higher mean in myeloid than in malignant cells. MCT4, LAT1, VCAN and MRC2 are
likewise non-tumour. The luminal antigens the manuscript argues for — PSMA, STEAP1, TROP2 — are
genuinely tumour-cell genes at 72–80%.

This is the strongest result of the phase. It converts an inference drawn from bulk deconvolution
proxies into a direct observation.

### P1 — "EMT, inflammation and hypoxia are composition artefacts" → **confirmed**

Rank-biserial correlation, PSMA-low versus PSMA-high (positive = higher in PSMA-low):

| programme | all cells (bulk-like) | malignant cells only | patient-level p |
|---|---|---|---|
| EMT | +0.025 | **−0.129** | 0.89 |
| inflammation | +0.036 | **−0.216** | 0.34 |
| hypoxia | −0.002 | **−0.315** | 0.029 |
| proliferation | +0.118 | −0.071 | 0.89 |
| AR axis | +0.164 | −0.086 | 0.34 |

None of the three programmes is elevated in malignant PSMA-low cells; all three are if anything
lower. The bulk conclusion holds.

### P3 — "B7-H3 is retained on PSMA-low tumour cells" → **retention confirmed, but a new problem**

B7-H3 is retained: 16.0% of malignant cells positive in PSMA-low patients versus 14.5% in
PSMA-high (p=0.98), against FOLH1 collapsing from 25.5% to 0.9% (p<1e-4). STEAP1 (31.1% vs 36.4%)
and STEAP2 (32.4% vs 29.1%) are likewise retained.

**But only 13.7% of CD276 expression in these metastases comes from malignant cells; 59.4% comes
from stroma and endothelium.** The manuscript's tumour-cell-specificity criterion, which used HPA
single-cell data from *normal* tissues, gave B7-H3 a non-tumour fraction of 0.14 and therefore
passed it. In actual metastases the figure is far worse. This materially weakens the lead
nomination and must be stated in the paper.

### P4 — "proliferation up, AR axis down in tumour cells" → **AR partly confirmed, proliferation not**

Across the 9 patients, correlation between malignant-cell FOLH1 and each programme:

| programme | malignant cells only | all cells (bulk-like) |
|---|---|---|
| AR axis | **ρ = +0.63** (p=0.07) | ρ = −0.03 (p=0.93) |
| proliferation | ρ = −0.19 (p=0.63) | ρ = −0.19 (p=0.63) |

The AR–FOLH1 coupling that the bulk analysis reports is visible **only** in malignant cells and
disappears in the all-cell view — a nice demonstration that bulk dilutes genuine tumour signal as
well as adding spurious signal. The proliferation claim is **not supported** in malignant cells
in this cohort. The manuscript currently presents proliferation as one of two surviving
programmes; that should be softened.

---

## 3. What failed: deconvolution of the bulk cohorts

The plan was to build a cell-type reference from the single-cell data and use it to estimate the
true malignant fraction in all 266 SU2C samples, replacing the marker-score proxies. **It does not
work.** With NNLS on marker genes, 86% of SU2C samples are assigned a malignant fraction of
exactly 1.00 (mean 0.906, IQR 1.000–1.000) and mean immune and stromal fractions of 0.003 and
0.008 — degenerate estimates. CIBERSORT-style per-gene standardisation made no difference. Using
those fractions as covariates *increases* the number of significant genes (3,854 versus 1,557),
i.e. the model is adjusting for almost nothing.

The likely reasons: the reference comes from bone marrow aspirates whose non-tumour compartments
(erythroid, progenitor, osteoclast) do not match a liver or lymph-node metastasis, and it rests on
only 810 tumour cells. The deconvolved malignant fraction does correlate with the marker-based
immune score (ρ=−0.43), so there is signal in the ordering, but the point estimates are not
usable.

**Conclusion: the marker-based composition adjustment in the manuscript remains the defensible
approach.** This is reported as a negative result rather than quietly dropped.

---

## 4. Does the rule predict clinical activity?

The manuscript proposes prioritising on retention and tumour-to-normal contrast rather than
enrichment. Sixteen targets were labelled from published prostate-cancer trial read-outs
(`results/p3_rule_test.csv` lists every label and its justification); eight have an informative
read-out.

FOLH1 was excluded from the comparison: its clinical activity is in PSMA-**high** disease, so
scoring it on PSMA-low measurements and calling it "active" is a category error. Results are
reported with and without it.

| criterion | AUC (FOLH1 excluded) | AUC (FOLH1 included) |
|---|---|---|
| **tumour-to-normal contrast** | **1.00** (p=0.036) | 0.80 |
| abundance in PSMA-low tumours | 0.63 | 0.50 |
| composite retention score | 0.60 | 0.45 |
| **enrichment in PSMA-low** | **0.47** | 0.35 |
| tumour-cell specificity | 0.00 | 0.05 |

Two findings:

1. **Enrichment does not predict clinical activity** (AUC 0.47, i.e. chance). This supports the
   manuscript's central methodological argument directly.
2. **Tumour-to-normal contrast separates the clinically active targets perfectly** in this set
   (STEAP1, CD276, CD46 above the threshold; TACSTD2, SLC44A4, PSCA, ERBB2, EPCAM below). With
   3 active and 5 inactive targets there are only C(8,3)=56 possible arrangements, so perfect
   separation has an exact one-sided probability of 1/56 = 0.018 and a two-sided probability of
   2/56 = 0.036; we report the two-sided value — suggestive, not established.

Also honest: **the composite score is no better than its best component**, and tumour-cell
specificity is *inverted* in this set (AUC 0.00) because the clinically inactive targets here
happen to be the most epithelial-restricted ones. The paper should therefore lead with contrast
rather than present a four-part composite as validated.

Sensitivity (`code/p3_04b_rule_sensitivity.py`, Supplementary Table S19b):

| scenario | contrast AUC | enrichment AUC |
|---|---|---|
| FOLH1 excluded (primary) | 1.00 (p=0.036) | 0.47 |
| FOLH1 included | 0.80 (p=0.15) | 0.35 |
| FOLH1 excluded, PLAUR counted as inactive | 1.00 (p=0.024) | 0.39 |
| leave-one-out, worst case over 8 targets | 1.00 | 0.30–0.70 |

The contrast result survives dropping any single target but not including FOLH1 — which is what
one would expect, since PSMA's own contrast is measured in the disease state where PSMA fails.

---

## 5. What this changes in the manuscript

| change | reason |
|---|---|
| Add a single-cell validation section and Figure 5 | three bulk conclusions confirmed in real tumour cells |
| State that B7-H3 is 59% stromal in metastases | new, material caveat on the lead nomination |
| Soften the proliferation claim | not supported in malignant cells |
| Note that AR–FOLH1 coupling is tumour-intrinsic and bulk-diluted | strengthens the AR finding |
| Lead the prioritisation with contrast; present the composite as exploratory | contrast predicts activity, the composite does not |
| Add the failed deconvolution to Limitations | honest negative, and it justifies the marker-based approach |

Code: `code/p3_01_singlecell.py` … `p3_05_figure.py`, plus `p3_04b_rule_sensitivity.py`.
Outputs: `results/p3_*`; supplementary tables S19–S23.
