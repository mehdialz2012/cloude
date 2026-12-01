# Phase 4 — the Weng et al. single-cell paper, and six criticisms tested

Two things arrived after the Phase 3 package was built: a new single-cell paper that looks at
first sight as though it contradicts us, and a list of six criticisms of the Phase 3 work. Both
were checked against source rather than taken on trust. All six criticisms are real. The paper is
real, says what it was reported to say, and the apparent contradiction resolves into a design
difference that we can demonstrate. Checking the criticisms also turned up two problems that
nobody on the list had raised, one of which removes a claim from our own abstract.

---

## 1. The paper

**Weng S. et al. Recurrent intra-tumour heterogeneity is a hallmark of metastatic prostate
cancer. Nature Communications 2026;17:7727. doi:10.1038/s41467-026-74334-z** (PMC13434311).

Verified from the full text, not from a summary: 34 metastatic lesions from **9 patients** by
rapid autopsy (CASCADE programme, Peter MacCallum), 177,907 cells after QC, **164,726 tumour
cells**, 10x multiome (snRNA + snATAC) for seven patients and 5′ snRNA-seq for two, with 60×
tumour and 30× germline whole-genome sequencing. Six archetype modules were inferred by Pareto
task inference: AR, Inflammation, NE1, NE2, Cycling, Glycolysis.

### What it says about FOLH1

> "Importantly, the Inflammation and Glycolysis signatures were associated with lower FOLH1
> levels (Wilcoxon p value < 2.2 × 10⁻¹⁶)" — Results, Fig. 7h

So the report we were given is accurate. The paper does link FOLH1 downregulation to inflammatory
and glycolytic programmes in tumour cells, which is the opposite of our Phase 3 finding.

Three other things the paper says matter as much, and were not in the report:

> "FOLH1 expression in microenvironmental cells (n = 36,108 cells; n = 33 samples; n = 9 patients)
> is rare, with limited expression in epithelial and endothelial cells" — Fig. 7c legend

That **agrees** with us: FOLH1 is tumour-intrinsic (we measure 79.6% of its expression in
malignant cells).

> "Overall, genetic changes in the gene body of FOLH1 have a limited association with FOLH1
> expression." — Results

That **agrees** with our locus work: FOLH1 level is not set by mutation or copy number at the
locus, which is why we looked at regulation instead.

> "While FOLH1, STEAP1/2 and CD276 showed lower expression in the Glycolysis and Cycling Module
> high populations, ROR1 showed medium levels of expression in these cell populations and in NE2
> cells, suggesting that targeting of ROR1 would be more effective across a broader range of
> tumours." — Results

That **disagrees** with our target conclusions, and it is the more serious challenge of the two.
It is an independent group, in 164,726 tumour cells, reporting that B7-H3 falls along with PSMA.

### The paper disagrees with itself

The text and the figure legend give different answers for the inflammation association, in both
direction and subgroup:

| | Inflammation vs FOLH1 | Glycolysis vs FOLH1 |
|---|---|---|
| Results text (Fig. 7h) | "associated with lower FOLH1" | "associated with lower FOLH1" |
| Results text (Fig. 7i) | association "primarily in AR high cells" | "downregulation effect ... most in cells without AR" |
| Fig. 7i legend | "correlated **positively** only in AR− cells" | "showed **no consistent correlation**" |

A claim whose sign flips between a paper's text and its own figure legend is not a settled result.
This is not a rhetorical point: the two statements come from two different analyses, and which one
you believe determines whether the paper conflicts with us at all.

### Their data cannot be reanalysed

> "available from the European Genome-phenome Archive under accession number EGAS50000001312 ...
> Since the data includes patient genetic information, researchers who wish to apply for access
> require human ethics approval. The average response time to the access request is 14 business
> days."

The new snRNA-seq, snATAC-seq and WGS are **controlled access** and need an institutional ethics
approval to request, so a direct reanalysis is not something we can do now. It is worth applying
for — see §6. What is public, and what we did use: the full text, Supplementary Data 1–12, and the
code (github.com/TrigosTeam/Recurrent-Tumour-Single-Cell; Zenodo 10.5281/zenodo.20019864, which
despite being cited as the Source Data DOI contains the code archive).

---

## 2. Finding the cause of the difference

Their Supplementary Data 8 publishes the six archetype signatures. That let us run **their
analysis on our cells**, which is the closest thing to a reanalysis available without their data.

### The design difference

Their Fig. 7h groups tumour cells by **which archetype scores highest** and compares FOLH1
between groups. Our Phase 3 asks whether the programme score **tracks** FOLH1 within tumour
cells. These are different questions, and they give different answers in the same 810 malignant
cells:

Using our own programme signatures as proxies for their modules (`p4_01`):

| design | Inflammation vs FOLH1 | Glycolysis / hypoxia vs FOLH1 |
|---|---|---|
| A. group by dominant archetype (their Fig. 7h) | **lowest FOLH1 of six modules**, AUC 0.43 | AUC 0.50 — no effect |
| B. their own top-50% rule, cells may belong to several modules | AUC 0.50 — **no effect** | AUC 0.57 |
| C. correlation within cells (their Fig. 7i, our Phase 3) | ρ = −0.05, p = 0.31 — **no effect** | ρ = **+0.11**, p = 0.027 |

Row A reproduces their inflammation claim in our data. Row B, which is the assignment rule their
own Methods describe, does not. Row C, the within-cell question, does not — and for glycolysis the
correlation runs the other way.

The reason is that assigning each cell to its single highest-scoring module makes the groups
mutually exclusive by construction. "An Inflammation-archetype cell" is largely a statement that
the cell is *not* AR-dominant, and AR is the strongest positive correlate of FOLH1 there is. So
grouping manufactures a gradient where no dose-response exists. Adjusting the within-cell
correlation for the AR axis changes the inflammation coefficient from −0.056 to −0.019: there is
nothing there to explain.

A caveat on our own method here. Module scores computed as a plain mean of z-scored expression
rise with the number of genes a cell detects, so they correlate with any detected gene including
FOLH1. Scored that way, *every* one of their six modules correlated positively with FOLH1, which
is a detection artefact rather than a result. The numbers above and below use Seurat's
`AddModuleScore` construction instead — the module's mean minus the mean of expression-bin-matched
control genes — which removes it, and are additionally reported as partial correlations given the
cell's detected-gene count. This is the same correction that Phase 3's own programme scores lack
(§4.3).

With their signatures properly scored in our 810 malignant cells:

| their module | ρ within cells | ρ given depth | mean within-patient ρ | p |
|---|---|---|---|---|
| AR | +0.50 | +0.46 | +0.32 | 0.0005 |
| AR, FOLH1 removed | +0.43 | +0.38 | +0.27 | 0.0005 |
| Inflammation | **+0.19** | +0.17 | **+0.14** | 0.002 |
| Glycolysis | +0.08 | **−0.03** | +0.12 | 0.008 |
| Cycling | **−0.28** | −0.26 | **−0.18** | 0.0005 |
| NE3 / NE4 | +0.29 / +0.21 | +0.35 / +0.22 | +0.20 / +0.19 | 0.0005 |

Inflammation correlates **positively** with FOLH1 inside tumour cells, not negatively. Glycolysis
has no association once depth is accounted for. Both agree with their Fig. 7i legend and
disagree with their Fig. 7h text. Under their archetype-assignment design on the same cells, the
Inflammation archetype attracts too few malignant cells to compare at all (<10 of 810), while the
AR archetype takes 512 — a further sign that the between-group contrast is carried by the AR
population rather than by inflammation.

### Target leakage in their AR module

**FOLH1 is one of the 25 genes in their AR module signature** (Supplementary Data 8, Module1,
alongside AR, KLK2 and KLK3). Cells are assigned to an archetype by which module scores highest,
so a FOLH1-high cell is more likely to be called an AR-archetype cell *because of its FOLH1*, and
their reported correlation between FOLH1 and the AR module score (ρ = 0.58–0.60) is inflated by
the gene being inside the signature it is correlated against.

This is the same error we found and removed in Phase 1, where FOLH1 sits inside the ELF5, ELF3, AR
and VDR regulons and leaks into any TF-activity model built on them. We are not in a position to
be smug about it; we are in a good position to recognise it.

Quantified in our cells, the leakage is real but not decisive: ρ(FOLH1, AR module) is +0.50 as
published and +0.43 with FOLH1 taken out, and the AR archetype's separation from the other
archetypes falls from AUC 0.630 to 0.602. So roughly an eighth of their reported correlation is
the gene correlating with itself. Their qualitative claim that FOLH1 is highest in AR-archetype
cells survives the correction; the effect size they report does not.

CD276, STEAP1, STEAP2 and TACSTD2 are **not** in any of their six signatures, so their target
claim is not circular in this way.

### Their target claim does not reproduce in our cells

Taking their own grouping (Glycolysis and Cycling archetype cells versus the rest):

| gene | positivity, Glyc/Cycling | positivity, other | AUC | p |
|---|---|---|---|---|
| FOLH1 | 15.5% | 19.2% | 0.479 | 0.12 |
| CD276 | 15.9% | 13.6% | 0.510 | 0.50 |
| STEAP1 | 45.7% | 27.9% | 0.592 | **0.047** |
| STEAP2 | 32.2% | 27.7% | 0.510 | 0.22 |
| TACSTD2 | 17.8% | 17.4% | 0.501 | 0.67 |

Nothing falls. STEAP1 rises, opposite to their claim. With 810 malignant cells against their
164,726 this does not overturn them, and it is not presented as doing so.

---

## 3. The six criticisms

All six hold. Two are now fixed, three change what the paper may claim, one cannot be done.

### 3.1 Nine patients — real, and understated

16,890 cells is not 16,890 independent observations. The binding numbers are **810 malignant
cells from 9 patients**, and for the within-cell correlations only **6 patients** have enough
malignant cells to evaluate. Worse, the malignant cells are distributed very unevenly: BMET5
alone contributes 310 of 810, or **38%**. Any cell-level test is close to a test of BMET5 against
the rest. This was disclosed in the Methods but not where the claims are made.

### 3.2 inferCNV and the original annotations — one half impossible, one half done

GSE143791 deposits **count matrices only**; the Kfoury cell-type annotations are not in GEO, so
checking our calls against theirs is not possible with the deposited data. (Worth noting that
Weng et al. are in the same position by choice: "The tumour cell identities were later verified
using InferCNV, although the InferCNV plots were not included.")

The CNV half we did do, in `p4_04`. Within each sample, haematopoietic cells are the diploid
reference; expression is centred on them, ordered along the genome and smoothed, giving each cell
a copy-number profile.

Pooled, the result supports the calls:

- cells called malignant carry the **strongest CNV signal of all nine cell types** (median RMS
  0.072 vs 0.056–0.058 for everything else), AUC **0.756** against the haematopoietic reference
- **8q gain is the most deviated of 38 chromosome arms** (+0.076, rank 1/38). 8q gain is the
  canonical aberration of metastatic prostate cancer. We did not go looking for it; it came top.

Per patient, it does not:

| patient | CNV AUC | verdict | malignant cells | genes/cell | FOLH1 positivity |
|---|---|---|---|---|---|
| BMET10 | 0.954 | pass | 100 | 3,100 | 2.0% |
| BMET5 | 0.892 | pass | 310 | 914 | 15.2% |
| BMET1 | 0.885 | pass | 60 | 1,772 | 3.3% |
| BMET2 | 0.885 | pass | 92 | 1,607 | 55.4% |
| BMET11 | 0.581 | weak | 98 | 1,800 | 43.9% |
| BMET6 | 0.551 | weak | 32 | 1,036 | 0.0% |
| BMET3 | 0.537 | weak | 31 | 677 | 3.2% |
| BMET7 | **0.395** | **fail** | 46 | 914 | 0.0% |
| BMET8 | **0.343** | **fail** | 41 | 1,191 | 0.0% |

In BMET7 and BMET8 the cells we called malignant carry *less* copy-number signal than the
reference cells. Those calls are not supported.

### 3.3 B7-H3's "all four criteria" versus its stromal expression — real

The abstract still said B7-H3 "satisfied all four suitability criteria ... 14% of single-cell
expression in non-tumour cells" and, ten lines later, that it "drew only 13.7% of its expression
from malignant cells". Both are true of different datasets — 14% non-tumour in normal tissue,
86% non-malignant in metastatic tissue — but printed together without explanation they read as a
contradiction. Fixed: the criterion is now reported as having been measured in normal tissue and
failed in metastatic tissue, in the abstract as well as the Results.

### 3.4 Proliferation in the Conclusions — real, and the correction is larger than asked

The abstract said, eight lines apart, that "the proliferation signal was not reproduced in tumour
cells" and that PSMA-low disease has "a proliferative, AR-axis-low transcriptional programme".

The new within-patient analysis makes this worse rather than better. The pooled correlation across
malignant cells is ρ = −0.09, which points the same way as the bulk claim; but pooling is the
problem. Computed **within** patients and averaged, proliferation correlates **positively** with
FOLH1 (mean ρ = **+0.11**, p = 0.029) — the opposite direction to the bulk result, meaning
PSMA-low malignant cells are if anything *less* proliferative. The word "proliferative" has been
removed from the Conclusions.

### 3.5 Non-significance is not retention — real, and this one removes a claim

This was the most productive criticism. Phase 3 argued that CD276, STEAP1 and STEAP2 are retained
because the difference was not significant. Redone with the patient as the unit of analysis, and
with confidence intervals obtained by inverting an exact permutation test over all C(8,4) = 70
label assignments (`p4_02`):

| gene | positivity, PSMA-low | PSMA-high | change | exact p | 95% CI on the change |
|---|---|---|---|---|---|
| FOLH1 | 0.5% | 29.5% | **−29.0 pp** | **0.029** | −55.4 to −1.4 pp |
| CD276 | 9.8% | 19.5% | −9.7 pp | 0.314 | −30.4 to +24.6 pp |
| STEAP1 | 17.0% | 41.6% | −24.6 pp | 0.229 | −63.2 to +36.2 pp |
| STEAP2 | 17.8% | 37.6% | −19.8 pp | 0.314 | −55.4 to +54.8 pp |
| TACSTD2 | 11.8% | 21.7% | −9.9 pp | 0.429 | −32.6 to +34.8 pp |
| PLAUR | 11.5% | 9.5% | +1.9 pp | 0.800 | −29.4 to +20.2 pp |

Every tumour antigen declines on the point estimate. None reaches significance, and the intervals
are 50–100 percentage points wide, because 4 patients against 4 cannot resolve anything smaller
than about 30 points — the smallest two-sided p attainable with 70 arrangements is 0.029, which
FOLH1 hits exactly and nothing else approaches.

So the single-cell data do not support retention. They do not refute it either. **The claim has
been withdrawn from the single-cell section**, which now reports the bound instead. The bulk
retention evidence — 92.5% of PSMA-low tumours positive, and 1.00 positivity in GSE126078 — is a
different and much better-powered argument, and it stands.

Why the original analysis said the opposite: pooling cells. BMET5 contributes 310 of 810 malignant
cells, sits in the PSMA-high group, and has unusually low CD276 (8.4%), which dragged the
PSMA-high pool down to 14.5% and made it look as though CD276 was flat. Per patient it is not.

### 3.6 The arithmetic — real, and fixed

1,353 + 152 = 1,505, not 1,557. The exact cross-tabulation of the three nested models:

| significant in M1 | in M2 | in M3 | genes |
|---|---|---|---|
| ✓ | ✓ | ✓ | 1,353 |
| ✓ | ✓ | ✗ | 2,893 |
| ✓ | ✗ | ✓ | **52** |
| ✓ | ✗ | ✗ | 2,140 |
| ✗ | ✓ | ✓ | 68 |
| ✗ | ✗ | ✓ | 84 |

The 52 genes in the third row were the bug: an earlier pass counted them in the composition
bucket (2,140 + 52 = 2,192) *and* excluded them from the survivors (1,353), subtracting them
twice. The correct decomposition is **2,140 + 2,893 + 1,405 = 6,438** and **1,405 + 152 = 1,557**,
both exact. Corrected in all seven places it appeared.

---

## 4. Two problems nobody raised

### 4.1 The PSMA-low and PSMA-high patient groups differ in sequencing depth

The four PSMA-low patients are sequenced more shallowly than the four PSMA-high patients: median
**1,114 versus 1,689 genes per malignant cell**. Detection of any gene scales with depth
(cell-level ρ = 0.74 between genes detected and targets detected; patient-level ρ = 0.86 between
median depth and overall target detection). Lower measured positivity in the PSMA-low group is
therefore expected for *every* gene, biology or not. Three of the four PSMA-low patients show 0%
positivity for FOLH1, CD276 **and** STEAP1 simultaneously, which is a detection signature, not a
biological one.

This is a confounder of the entire Phase 3 PSMA-low/high comparison and was not noticed before.

**The FOLH1 result survives it.** Standardising positivity inside depth strata and recombining
with common weights (`p4_03`) gives −25.4 pp, p = 0.029 — essentially unchanged. And within each
depth stratum separately:

| depth stratum | genes/cell | PSMA-low | PSMA-high |
|---|---|---|---|
| 0 | 278–942 | 0.0% | 10.9% |
| 1 | 943–1,724 | 0.0% | 20.4% |
| 2 | 1,726–6,721 | 2.0% | **48.5%** |

The gap is *largest* in the best-sequenced cells, so depth works against the finding rather than
creating it. The deepest patient in the cohort, BMET10 at 3,100 genes per cell, is a PSMA-low
patient with 2.0% FOLH1 positivity.

**The retention claim does not survive it**, as above: after depth standardisation CD276 is
−9.2 pp (p = 0.257) and STEAP1 −21.0 pp (p = 0.229), still all pointing down, still all
indistinguishable from no change.

### 4.2 The headline "0.9%" was driven by the patients that fail CNV validation

Restricting to the four patients whose malignant calls pass CNV validation (`p4_06`):

- FOLH1 positivity among them ranges **2.0% to 55.4%**, a 28-fold spread across patients of
  comparable quality and discordant depth, so the between-patient heterogeneity of PSMA is real
- but the "0.9%" figure in the abstract came mostly from BMET6, BMET7 and BMET8, which contribute
  119 of the 219 PSMA-low malignant cells and are the three patients that detect nothing and fail
  or barely pass the CNV check

The abstract's "FOLH1 positivity collapsed from 25.5% to 0.9%" has been replaced with the
depth-standardised, patient-level figure and its interval.

**What is unaffected.** The compartment result — the one that matters most, because it is what
converts the composition argument from inference into observation — is robust to all of this.
Restricting to the four CNV-validated patients:

| gene | malignant share, all 9 | malignant share, 4 validated | myeloid share, 4 validated |
|---|---|---|---|
| PLAUR (uPAR) | 1.0% | **0.6%** | **63.7%** |
| VCAN | 0.8% | 0.4% | 56.1% |
| SLC16A3 (MCT4) | 1.4% | 1.9% | 38.3% |
| SLC7A5 (LAT1) | 2.7% | 3.9% | 22.4% |
| FOLH1 | 79.6% | **76.6%** | 1.3% |
| STEAP2 | 82.2% | 81.8% | 0.6% |
| TACSTD2 | 71.6% | 77.3% | 7.7% |
| STEAP1 | 71.8% | 72.5% | 1.3% |
| CD276 | 13.7% | **14.5%** | 3.3% |

uPAR is a myeloid gene whichever patients you use. So is VCAN, MCT4 and LAT1. The luminal
antigens are tumour-intrinsic whichever patients you use. And B7-H3 is ~14% malignant whichever
patients you use, so the caveat against our own lead nomination is not an artefact either.

---

## 4bis. ROR1: the target they nominate and we never scored

Weng et al. prefer ROR1 to PSMA, B7-H3 and STEAP1/2 because it is expressed at medium levels
across their Glycolysis, Cycling and NE2 archetypes — more uniform across tumour cell states —
"suggesting that targeting of ROR1 would be more effective across a broader range of tumours".

ROR1 is in our 3,702-gene surfaceome universe, and on all three sources (SURFY, CSPA
high-confidence, UniProt curated membrane with a transmembrane helix). It never reached the
screen because of the abundance prefilter applied before any modelling: median FPKM ≥ 1 across
SU2C. ROR1's median is **0.806**.

Scored post hoc on the same four criteria (`p4_08`), against PSMA and B7-H3 as reference points:

| | ROR1 | FOLH1 | CD276 |
|---|---|---|---|
| median FPKM, SU2C | **0.81** | 158.05 | 33.03 |
| fraction of metastases ≥3 FPKM | **8.6%** | 87.2% | 98.1% |
| positive in PSMA-low tumours | **14.9%** | 49.3% | 92.5% |
| tumour-to-normal contrast vs PSMA's own | **−4.74** | −7.22 | −1.24 |
| non-tumour share, single cell | 7.5% | 0.7% | 13.9% |
| prostate-cancer IHC available | **none** | 18/18 positive | 32/32 positive |
| criteria met | **1 of 4** | 2 of 4 | 4 of 4 |

ROR1 fails abundance and selectivity decisively. Our exclusion of it was correct by our own
criteria, and the disagreement with Weng et al. is substantive rather than an oversight: they are
optimising **uniformity across tumour cell states**, we are optimising **absolute antigen density
and tumour-to-normal contrast**. For radioligand therapy the second matters, because dose
delivered scales with antigen present; a target at under 1 FPKM median, two orders of magnitude
below PSMA, will not deliver a therapeutic dose however evenly it is distributed. For a T-cell
engager or a CAR, where occupancy rather than density governs the effect, their argument is
stronger than ours. This is worth saying in the paper, because it makes explicit what the
prioritisation rule is for.

---

## 5. What changed in the manuscript

1. Attrition arithmetic corrected: 2,140 / 2,893 / **1,405** / 152 → 1,557 (seven places).
2. New Results subsection reconciling with Weng et al., with the design comparison and the
   target-leakage finding.
3. B7-H3: the "all four criteria" statement now says in the abstract which criterion was measured
   in which tissue, and that it fails in metastatic tissue.
4. "Proliferative" removed from the Conclusions; the within-patient result (+0.11, p = 0.029)
   reported in place of the pooled −0.19.
5. Single-cell retention claim withdrawn and replaced with confidence bounds.
6. FOLH1 single-cell result restated as depth-standardised, with the CNV validation and the
   per-patient quality table in the Methods and Limitations.
7. Limitations: 810 malignant cells, 6 evaluable patients, BMET5 at 38% of cells, the depth
   imbalance, and the two patients failing CNV validation.
8. ROR1 acknowledged as a gap in our screen (§6).

## 6. What should happen next

1. **Apply to EGA for EGAS50000001312.** Their 164,726 tumour cells are the right data for this
   question and the application needs an institutional ethics approval, which is a PI action.
   With it, the design comparison in §2 could be run on the data that produced the original claim
   rather than on 810 cells.
3. **Ask the authors about the Fig. 7h/7i discrepancy** and about FOLH1 being inside the AR
   module. Both are fair questions and neither is hostile.
4. **Reconsider the single-cell cohort.** GSE143791 also deposits "Involved" and "Distal" marrow
   samples per patient and seven benign bone-marrow donors that we did not use. The benign donors
   in particular would give an external diploid reference for the CNV validation instead of a
   within-sample one.
