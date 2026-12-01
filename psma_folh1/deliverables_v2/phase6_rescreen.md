# Phase 6 — the specificity criterion, and what happens when you fix it

This phase began as a suggestion to widen the screen: instead of 36 known candidates, screen the
whole surfaceome against single-cell data. Half of that was already in the paper — the screen runs
over 3,702 surfaceome genes and the 36 were its *output*, not its input. But the suggestion landed
on a real defect, and the defect turned out to be the paper's most important finding.

## The defect

The paper's third criterion is tumour-cell specificity:

```python
T["pass_specificity"] = T["frac_nontumour_sc"] < 0.25
```

`frac_nontumour_sc` comes from Human Protein Atlas single-cell data of **normal tissue**. That is
the criterion B7-H3 passed at 0.14 and then failed when the same quantity was measured in
metastatic tissue, where 86% of its expression is not malignant. Our own metastatic data was only
ever used as a check on the 36 shortlisted genes, after the fact.

So: is B7-H3 one unlucky gene, or is the criterion wrong?

## Feasibility first

Whether the question could be answered at all depended on how many surfaceome genes are detected
often enough in 810 malignant cells. Thresholds fixed before running:

```
1,425  modelled surfaceome genes
1,387  present in the single-cell matrices
  597  SCOREABLE (>=5% of malignant cells, >=20 cells overall)
  327  well-powered (>=10% of malignant cells)
```

Median standard error on the malignant share: **0.025**. The screen was possible. That was not
obvious beforehand and the honest prior was that it would not be.

## The answer: the criterion

Every cell in GSE143791 is one of nine types and the eight non-malignant ones are all immune or
stromal, so the construct the published criterion uses is directly available in metastatic tissue.
Applying the published threshold of **0.25 unchanged to both tissues**, so that only the tissue
differs:

| | normal tissue (published) | metastatic tissue |
|---|---|---|
| genes passing | **471 of 597 (79%)** | **24 of 597 (4%)** |
| median non-tumour fraction | 0.142 | 0.925 |

- **447 genes pass in normal tissue and fail in metastatic tissue. Zero go the other way.**
- Median shift **+0.736**; 594 of 597 genes move in that direction
- The two measurements correlate at Spearman **+0.79**

That last number matters most. The criterion is not noisy — it ranks genes sensibly. It is
**miscalibrated**, and always in the same direction.

The clearest case is collagen. COL1A1 has a non-tumour fraction of 0.139 in normal tissue and a
malignant share of 0.003 in metastatic tissue. COL1A2, COL3A1, THY1, HLA-A, HSPG2 and CTSD behave
the same way. Normal tissue has no desmoplastic stroma and no infiltrate at tumour density.

**The floor is not the explanation.** Malignant cells are 4.8% of this dataset, so a uniformly
expressed gene would sit near 0.048. FOLH1 reaches 0.862 and STEAP2 0.923 — eighteen- and
nineteen-fold above that floor. The measure discriminates; what it discriminates against is genes
whose expression is mostly somewhere else.

## Rescreening leaves nothing

Pre-registered, with every threshold unchanged from the published pipeline except the new one,
which was set a priori as "more than half of the gene's expression in metastatic tissue comes from
malignant cells":

```
597  scoreable
540  pass abundance in PSMA-low tumours
 22  also pass selectivity against dose-limiting organs
  0  also pass tumour-cell specificity in metastatic tissue
```

The best non-tumour fraction among the 22 is 0.573.

Of the 22 scoreable genes on the published shortlist, 20 pass the criterion in normal tissue and 7
in metastatic tissue: PSCA, CLDN4, CLDN3, STEAP2, STEAP1, FOLH1, TACSTD2 — every one a prostate
luminal antigen.

## And the shape of the failure is the useful part

| | contrast vs PSMA's own | non-tumour fraction (metastatic) |
|---|---|---|
| **B7-H3 (CD276)** | **−1.24** (best of any candidate) | **0.828** |
| STEAP1 | −2.12 | **0.134** |
| STEAP2 | −2.54 | **0.077** |
| *FOLH1 (PSMA itself)* | *−7.22* | *0.138* |
| PSCA | −10.92 | 0.013 |

Two groups, no overlap. And the distinction is practical, not semantic:

> **An antigen that is not on tumour cells cannot be fixed by a better binder or a different
> payload. An antigen with insufficient contrast against a dose-limiting organ is a dosing and
> engineering problem.**

B7-H3 is in the first group. STEAP1 and STEAP2 are in the second.

**B7-H3 was not an unlucky exception. It was one of the 447.**

## The mechanistic hypothesis, tested and failed

If no replacement antigen exists, the obvious move is to raise the antigen already there. The
paper's own results point at the androgen axis: PSMA-low is overwhelmingly AR-low (6 of 60), AR is
the strongest single-cell correlate of FOLH1 in malignant cells, and the FOLH1 element is
luminal-specific.

Pre-registered test: at least one of AR, FOXA1, HOXB13 in the top 5% of transcription factors by
predicted binding at the element in prostate luminal epithelium. Failure condition stated in
advance.

**It failed.** FOXA1 ranked **105 of 778** against a threshold of 39. AR and HOXB13 have no tracks
among the factors served, so only one of the three could be examined — which makes this closer to
"not testable as designed" than "tested and refuted", and that qualification is in the paper.

Two things from it are worth keeping:

- **The controls passed and carry their own result.** Element-over-locus binding for the leading
  factor is **3.58 in luminal epithelium against 1.41 in macrophage**, and the matched no-peak
  region sits at ~1.0 for every factor. The element is confirmed as a genuine luminal-specific
  regulatory element by a **third** independent measurement, after DNase and ATAC.
- FOXA1 binding at the element is itself luminal-specific (2.07 vs 1.06) without FOXA1 leading.
  The factors that do lead — POU2F2, HNF4A, EBF1, RXRA, RARA — are a hypothesis for someone with
  the means to test them, not a result.

These tracks are imputed rather than measured for these cell types. All of it is prediction.

## Why "AI-guided PSMA restoration" is not in this paper

It was proposed as the constructive half, using AlphaGenome 2, AlphaGenome Atlas and CellGemma.
Each was checked:

- **CellGemma cannot do it.** Tahoe-100M, its main drug-perturbation dataset (50 lines, 1,100
  drugs), contains **zero prostate cell lines** across 15 organs. LINCS L1000 has LNCaP, VCaP and
  PC3, but **FOLH1 is absent from all 12,328 of its genes** — not landmark, not even inferred. The
  intersection of "has prostate" and "can report FOLH1" is empty.
- **AlphaGenome 2 has no compound input.** Its conditions are tissue and cell-type ontology terms
  or single-cell profiles. It can say what FOLH1 regulation looks like in a cell state; it cannot
  say which drug produces that state. The chain CellGemma→AlphaGenome breaks at the first link.
- **The Atlas is built on AlphaGenome 1**, and both this work and Weng et al. show locus genetics
  does not set FOLH1 expression.

And then our own pre-registered mechanistic test failed. Putting an unvalidated therapeutic claim
in the title would have repeated precisely the error the reviewer identified in version 1.1.

## What this phase cost and what it bought

It withdrew the paper's only positive nomination. In exchange the paper gained a finding that
generalises past prostate cancer and past PSMA: **a tumour-cell-specificity criterion calibrated
on normal tissue misranks most of the surfaceome, and every error runs the same way.** Any screen
that nominates a surface target using a normal-tissue single-cell reference is exposed to it.

## Scripts

| script | what it does |
|---|---|
| `p6_00_screen_feasibility.py` | can the surfaceome be scored in 810 malignant cells? (S34c) |
| `p6_01_rescreen_metastatic_specificity.py` | the pre-registered rescreen (S34a) |
| `p6_02_same_construct_check.py` | same construct, same threshold, only the tissue differs (S34b) |
| `p7_01_tf_at_folh1_element.py` | the pre-registered androgen-axis test (S35) |

`p6_01` and `p7_01` were committed to the repository **before** they were run, so their thresholds
and their pre-commitments carry timestamps rather than assertions.
