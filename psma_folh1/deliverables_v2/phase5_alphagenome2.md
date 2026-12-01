# Phase 5 — the FOLH1 locus under AlphaGenome 2

The AlphaGenome work in versions 1.1 and 2.x used **AlphaGenome 1**. The code imports
`alphagenome.models.v1` explicitly. The confusion that this was version 2 came from the *client
library* being versioned `2.0.0`, which is a package number, not a model number.

AlphaGenome 2 was released on **11 November 2026** (preprint posted 17 November), about ten days
before that analysis was run. So it was available and was not used. For the replication half of
the analysis that was correct — reproducing the original notebook's recipe requires the model the
notebook used — but not going on to run version 2 was an omission.

**The existing API key authenticates against AlphaGenome 2 unchanged.** No new credential was
needed. 2,799 conditions are available, including 15 prostate conditions resolved by cell type.

Reference: Gayoso A, Mottram A, Karollus A, et al. *AlphaGenome 2 predicts regulatory activity and
variant effects across cell states.* bioRxiv 2026;2026.11.11.765857. doi:10.64898/2026.11.11.765857

---

## What was decided, and why

A proposal arrived suggesting four analyses. Three were done, one was declined, and one of the
three was redesigned first.

| proposal | decision |
|---|---|
| Methylation mechanism | **done first** — it settles a claim already written in the paper |
| Compare architecture across the seven targets | **done**, and it produced the best result |
| Expression conditioning on our single-cell data | **done, redesigned** — the obvious version is circular |
| AlphaGenome Atlas variant screen | **declined**, for two reasons |

**Why methylation came first.** The manuscript already contains a specific withdrawn claim — the
cg25346915 methylation interpretation — and the stated reason for withdrawing it was that the
model "takes DNA sequence as input and has no methylation channel". Version 2 has that channel. So
this was not a new hypothesis to go looking for; it was a question already on the record that the
old tool could not answer and the new one can, in either direction. Nothing else on the list had
that property.

**Why the conditioning analysis had to be redesigned.** The natural version is: split cells into
PSMA-high and PSMA-low by FOLH1, hand the profiles to the model, and compare its predictions. That
is circular, and fatally rather than cosmetically so — the model is given FOLH1 as part of the cell
state and then asked about FOLH1. It is the same error identified in Weng et al.'s AR module, where
FOLH1 sits inside the signature used to group the cells, and the same error that made the version
1.1 transcription-factor analysis uninterpretable. Here FOLH1 is removed from the conditioning
profile, the unit is the patient, and donors are not pooled into groups.

**Why the Atlas screen was declined.** The Atlas is built on AlphaGenome 1, so Atlas-versus-v2
agreement is not independent validation. More importantly it answers a question that is not the
bottleneck: this work and Weng et al. independently show that genetic variation at the locus does
not drive FOLH1 — their words, "genetic changes in the gene body of FOLH1 have a limited
association with FOLH1 expression"; ours, most samples diploid at the locus with no consistent
copy-number-to-expression relationship. Cataloguing hypothetical single-nucleotide effects at a
locus where real variation demonstrably is not the driver points effort away from the answer.
Version 2's own in-silico mutagenesis answers the same question without the version 1 dependency,
and remains available if a dense scan of the element is wanted.

---

## 1. The withdrawn methylation claim is now settled

Predicted methylation at the FOLH1 promoter region is **1–3% in every prostate condition**, and
the cg25346915 variant changes it by:

| condition | Δ predicted methylation (C>T) |
|---|---|
| prostate gland | **0.0000** |
| luminal epithelium | **+0.0002** |
| prostate epithelial cell | **−0.0004** |

There is no methylation effect to interpret. Withdrawing the claim was right, and the grounds are
now a direct negative measurement rather than an absence of measurement.

Two further things came out of the same test:

- **The allele-specificity result replicates.** C>T +0.392 against C>G −0.161 and C>A −0.035 in
  prostate epithelial cell. Our second version-1 conclusion stands.
- **Version 1's headline expression effect does not.** The +0.288 log2 becomes **−0.011** in
  prostate gland and **−0.027** in luminal epithelium; it survives only in the one
  cultured-primary-cell condition (+0.392). That weakens this variant further as a candidate
  mechanism for FOLH1 loss.

## 2. The nominated element is epithelium-specific

Version 1 had no cell types, so it could not ask this. Ranking every 341-bp window (the element's
own width) across the 128-kb locus:

| condition | element rank | promoter rank | element accessibility |
|---|---|---|---|
| prostate gland | **2 / 383** | 1 | 0.222 |
| luminal epithelium | **2 / 383** | 1 | **0.164** |
| macrophage | 11 / 383 | 1 | **0.021** |

Predicted FOLH1 expression follows: luminal epithelium 17,864, neuroendocrine 3,464, fibroblast
803, **macrophage 232**.

So the element is a luminal-epithelial regulatory element, not a feature of the surrounding
tissue — which is exactly the distinction the paper spends its length drawing, supported here by a
model that sees only DNA sequence and a cell-type label.

One ordering differs between model versions: under version 2 the **promoter ranks first and the
gene-body element second**, the reverse of version 1. Reported as a difference rather than
resolved.

## 3. The paper's central finding is reproduced from sequence alone

This is the strongest result of the round, and it was not among the four proposals.

The paper's most robust claim is a compartment claim: the previously nominated targets are
stromal and myeloid genes, not tumour antigens. That came from single-cell RNA in nine patients.
Version 2 is conditional on cell type, so the same question can be put to a predictor whose only
inputs are DNA sequence and a cell-type label — none of our data, nothing from GSE143791.

| gene | **predicted** log2 luminal/macrophage | **observed** log2 malignant/myeloid |
|---|---|---|
| FOLH1 | +6.26 | +5.81 |
| STEAP2 | +5.21 | +6.98 |
| TACSTD2 | +4.55 | +3.31 |
| STEAP1 | +4.06 | +5.75 |
| CD276 | −0.14 | +2.10 |
| PLAUR (uPAR) | **−3.75** | **−6.49** |

**Spearman ρ = +0.886 over six genes; direction agrees for five of six.**

The compartment conclusion therefore does not depend on this cohort, on marker-based cell typing,
or on single-cell RNA at all.

## 4. It corroborates the B7-H3 caveat, and extends it to ROR1

The B7-H3 problem is stromal expression (59% stroma and endothelium in metastatic tissue), so the
relevant contrast is tumour epithelium versus fibroblast, not macrophage:

| gene | log2 luminal / fibroblast |
|---|---|
| PLAUR (uPAR) | **−1.05** |
| CD276 (B7-H3) | **−0.54** |
| ROR1 | **−0.37** |
| STEAP2 | +0.52 |
| STEAP1 | +1.37 |
| TACSTD2 | +2.95 |
| FOLH1 | **+4.47** |

Exactly three of seven targets fall on the fibroblast side: the antigen we refute as stromal, the
antigen we nominate, and the antigen Weng et al. nominate. FOLH1 is the most epithelium-specific of
the seven.

Two consequences. The single most important caveat in this work now has support from sequence-based
prediction as well as from single-cell RNA, which makes it harder to argue away and should temper
how strongly B7-H3 is pitched. And **ROR1 has the same stromal liability**, on top of failing the
abundance criterion at 0.81 FPKM — a second, independent ground for declining that
recommendation.

## 5. Expression conditioning: a null result, and why it is reported as one

Conditioned on each patient's malignant cells with **FOLH1 removed from the profile**, predicted
FOLH1 correlates with observed pseudobulk FOLH1 at **ρ = +0.78** across nine patients.

That number is not usable, and the checks that show why matter more than the number:

| predicted FOLH1 correlates with | ρ |
|---|---|
| **copy-number validation score** | **+0.85** |
| observed FOLH1 | +0.78 |
| number of conditioning cells | +0.58 |
| sequencing depth | +0.49 |
| *(observed FOLH1 vs depth, for comparison)* | *+0.28* |

The prediction tracks **sample quality more strongly than it tracks the thing it is meant to
predict**. Restricted to the four copy-number-validated patients it falls to +0.40 on four
observations; with the three patients whose malignant cells detect nothing removed it is +0.31 —
exactly equal to its correlation with depth. The three patients driving the correlation are the
ones that fail copy-number validation, are shallowly sequenced, and detect nothing.

Had this been reported as "the model recovers FOLH1 from cell state with FOLH1 withheld", it would
have been the fourth result in this project driven by precisely the artefact the project has spent
its time removing.

**What does survive** is the compartment contrast: conditioning on myeloid cells from the same
patients predicts a median FOLH1 of 0.27 against 2.28 for malignant cells, an eight-fold
separation consistent with §3. The per-patient gradient is reported as inconclusive.

---

## What failed

A fixed-threshold peak caller was the first approach to element prominence and does not work on
version 2's accessibility output, which is on a different scale from version 1's and does not form
contiguous plateaus at base resolution: mean+3sd and 99th-percentile cuts both called zero peaks.
Replaced by the threshold-free window ranking in §2. The failure is flagged in `p5_02`, whose
`n_peaks` columns are therefore not interpretable and are not used — which also leaves the
mechanistic question of §4 open: whether FOLH1's regulatory architecture is more concentrated than
the retained antigens' was not answered, and extending the window ranking across all seven genes
is the way to answer it.

## Scripts

| script | what it does |
|---|---|
| `p5_01_alphagenome2_locus.py` | the locus by cell type, element window ranks, and the CpG methylation and expression variant effects (S29–S31) |
| `p5_02_target_architecture.py` | cell-type preference for the seven targets, predicted from sequence, against the observed single-cell shares (S32) |
| `p5_03_expression_conditioning.py` | per-patient expression conditioning with FOLH1 withheld, and the quality covariates that explain it (S33) |

All three read the API key from the file named by `ALPHAGENOME_KEY_FILE`; no key is written
anywhere. They need the `alphagenome` package (v2 namespace), numpy, pandas, anndata and scipy.
