# Response to review — PSMA/FOLH1 manuscript

Dear Joe,

Thank you — and please thank Uta too. You were right on all three counts, and on two of them the
data turned out to be worse than your review implied. We took the manuscript apart, had the whole
analysis independently replicated from the raw data by someone who had not written the original
code, and then rebuilt it along the five-step structure you proposed. The short version: the
computational work was sound and fully reproducible, but the inferences were not supported, and
the paper is now a different paper.

Below: what we checked, what we found, and what the manuscript now says. The restructured draft is
attached as `manuscript_v2`, and everything is reproducible from the code and tables we have
included.

---

## 0. First, we checked whether the original results were even reproducible

Before changing anything we re-downloaded every cohort from its primary source and re-implemented
every analysis from the Methods section, without using any file from the original package. Of 78
numerical claims, **75 reproduce exactly** — usually to three decimal places, including the
external R²=0.662, the 1,002-gene differential-expression set, the Beltran AUC of 0.82, the
survival nulls, and the DepMap ranks 1/2/4/15 of 17,293. All 31 reference DOIs resolve correctly.

Two corrections came out of it, which we have made regardless of everything else:

- The Hallmark GSEA p-values were not reproducible as p<1e-3. With 10,000 permutations the correct
  values are p≈0.01 (FDR≈0.02). The enrichment scores themselves replicate exactly.
- The TCGA "primary tumours, n=550" cohort included 52 normal-prostate samples and one metastasis.
  The tumour-only FOLH1–AR correlation is 0.262, not 0.332.

So this is not a reproducibility problem. It is an inference problem, which is what you said.

---

## 1. "RNA-derived TF activities to predict RNA expression… does not establish independent regulatory mechanisms or clinically useful predictive performance"

Correct, and worse than that: the model was partly reading FOLH1 off itself.

**FOLH1 is a member of the CollecTRI regulons of ELF5, ELF3, AR and VDR.** ELF5's regulon contains
11 genes, one of which is FOLH1, so FOLH1 contributes about 9% of ELF5's inferred activity
directly — and ELF5 was the model's dominant positive weight (+0.655, next-largest coefficient
−0.118) and the strongest single TF–FOLH1 association in mCRPC (ρ=+0.67).

Removing FOLH1 from every regulon and rerunning the identical pipeline:

| | published | FOLH1 removed from regulons |
|---|---|---|
| external R² | 0.662 | **0.561** |
| ELF5 model weight | +0.655 | **+0.040** |
| ELF5–FOLH1 ρ (TCGA) | +0.267 | **−0.043** (sign reverses) |

We then asked what the remaining 0.561 means. Twelve sets of **size-matched random gene sets** used
as pseudo-regulons, run through the identical pipeline, reach a mean external R² of 0.466 (max
0.574). The expression of **766 randomly chosen genes** reaches 0.509. In other words, once the
leak is removed, the model performs about as well as knowing nothing about transcriptional
regulation at all.

On clinical utility you were also right, and we now say so explicitly: the model predicts FOLH1
RNA from transcription-factor activities inferred *from the same RNA sample*. Anyone who can
compute the predictors has already measured the outcome. Its 95% prediction interval for an
individual tumour spans about 72-fold in FPKM, and absolute calibration does not transport across
platforms (raw-space R² = −12).

**What we did.** The transcription-factor model is removed from the manuscript. If a reviewer asks
for it, we will supply the de-leaked version as a supplementary, descriptive observation about
regulatory co-variation — not as a predictor, and not as evidence of regulatory architecture.

---

## 2. "Tumor composition, protein expression, and lesion-level PSMA targetability are not adequately addressed. The external validation largely confirms known lineage differences"

Correct on every clause. Three things we found:

**(a) The external validation was weaker than a standard marker panel.** In Beltran, a routine
12-gene neuroendocrine score separates NEPC from CRPC-adenocarcinoma with AUC 0.929; our 100-gene
"externally validated PSMA-low signature" managed 0.820, and FOLH1 alone managed 0.782. The
signature was a worse NE classifier than the markers it was implicitly competing with.

**(b) The GSE126078 validation was close to uninformative as posed.** A signature derived from the
quartiles of *any* gene anti-correlates with that gene in another cohort. Repeating our whole
pipeline for 15 random anchor genes gives |ρ| between 0.38 and 0.85 (median 0.65) in GSE126078; our
published 0.824 sits inside that null. (The Beltran AUC did exceed the random-anchor null, so the
signature does carry real lineage information — it simply adds nothing to markers that already
exist.)

**(c) Tumour composition was doing a great deal of the work.** We rebuilt the analysis with FOLH1
as a continuous variable and explicit adjustment for biopsy site, immune/stromal/hepatocyte/
osteoblast content (PanglaoDB compartments) and neuroendocrine score. Of 6,438 genes associated
with FOLH1 in crude analysis, **2,140 are explained by composition or site and 2,893 more by
neuroendocrine differentiation, leaving 1,405; with 152 that appear only after adjustment, the
fully adjusted model holds 1,557.** Of those, 251 reproduce in GSE126078 at sample level, 161
also at patient level, and 114 also in Beltran adenocarcinoma.

The programme-level consequence is specific and, we think, genuinely interesting:
epithelial-mesenchymal transition **reverses sign** on adjustment (NES +1.7 → −1.2), as do
inflammatory response (+1.4 → −1.3) and hypoxia (+1.5 → −1.0). The EMT-high, inflamed PSMA-low
phenotype we described was a property of the biopsy, not of the tumour cells. What survives is
narrow: proliferation up, androgen response and oxidative phosphorylation down.

**On your clinical-construct point.** Using the published molecular-phenotype calls in GSE126078,
PSMA-low is overwhelmingly AR-low or AR-negative disease: **only 6 of 60 AR-positive,
non-neuroendocrine metastases fall in the cohort's bottom FOLH1 quartile**, and within that
subgroup only 15 genes are associated with FOLH1. We no longer claim a distinct AR-intact PSMA-low
biology — the data do not support one at this sample size, and saying so is more useful than the
alternative.

**We then tested the composition argument directly.** Rather than leave it resting on
marker-score proxies, we took single-cell RNA-seq from nine prostate cancer bone metastases
(GSE143791) and asked the question again in 810 malignant cells. None of the three programmes is
elevated in malignant cells from PSMA-low patients (rank-biserial EMT −0.13, inflammation −0.22,
hypoxia −0.32). Section 5 below gives the detail; the short version is that your composition
objection was right, and we can now show it in cells rather than infer it.

**On the quartile cut-off.** We took your advice and moved to a continuous model throughout. For
what it is worth, this was the one methodological criticism that did not bite: quartile, tercile,
median and decile contrasts all agree with the continuous model at ρ 0.91–0.94. We report the
continuous model anyway.

---

## 3. "The proposed alternative targets and TXNRD1 dependencies are based on computational associations without sufficient protein-level or functional validation"

Correct, and here the data point the other way from our conclusions.

**On the targets.** We rebuilt the surfaceome analysis around therapeutic suitability rather than
differential expression, with four pre-specified criteria: abundance in PSMA-low tumours,
tumour-to-normal contrast benchmarked against PSMA's own, tumour-cell specificity from HPA
single-cell data, and protein-level immunohistochemistry. The result:

- **uPAR (PLAUR) does not survive at all.** It loses significance once composition is adjusted for
  (FDR 0.38), draws 40% of its single-cell expression from immune and stromal cells (top cell
  types: neutrophils and monocytes), sits 8 log2 units below PSMA on tumour-to-normal contrast,
  and is undetectable by immunohistochemistry in 9 of 9 prostate cancers. It was a myeloid
  infiltration signal — and in metastatic tissue itself (section 5) only **1.0%** of its
  expression comes from malignant cells against **71.8%** from myeloid cells.
- **LAT1 and GPC2 do not reproduce in any independent cohort**; GPC2 is above threshold in fewer
  than a third of PSMA-low tumours. **MCT4** reproduces in one cohort but is 3.6 log2 units below
  PSMA on contrast with 21% non-tumour-cell expression.
- **The luminal antigens are reduced, not absent.** TROP2 (median 5.45, 87% of PSMA-low tumours
  positive), B7-H3 (4.46, 93%) and STEAP1 (4.14, 78%) are each more abundant in PSMA-low tumours
  than any of our nominated candidates — and more abundant than FOLH1 itself there (1.96, 49%).
  "Significantly down-regulated" was not the same as "unavailable", and we drew the wrong
  conclusion from a rank-biserial correlation.
- **B7-H3 (CD276) is the only antigen that meets all four criteria**: retained in 92.5% of PSMA-low
  tumours, tumour-to-normal contrast within 1.2 log2 units of PSMA's own, 14% non-tumour-cell
  expression, positive by IHC in all 32 prostate cancers tested, every one at medium-to-high intensity with an
  "Enhanced"-reliability antibody — and with clinical agents already in trials.

So the target-switching conclusion is inverted: the paper now argues that alternatives should be
sought among antigens that are **retained**, not among antigens that are **enriched**, because
enrichment in a compartment defined by loss of a luminal marker selects for whatever is high in
non-luminal cells — which in a bulk biopsy means stroma and infiltrate.

**On TXNRD1.** This one does not survive either, and we are dropping it. Three independent checks:

1. Lineage alone explains 30–38% of the signature score's variance across DepMap; prostate is the
   lowest-scoring of 23 lineages. That a haematopoietic-restricted gene (NCKAP1L) appeared among
   the top hits should have warned us.
2. Demeaning within lineage, the "axis" collapses to TXNRD1 alone (SEPSECS falls from rank 1 to 9,
   PSTK from 15 to 265, GPX4 from 13 to 602), and GAPDH — a housekeeping benchmark — outranks three
   of its four members.
3. Rescoring DepMap with the **cross-cohort-validated** programme instead of the discovery-only
   signature, the axis disappears entirely: TXNRD1 falls to rank 1,709 of 17,293, SEPSECS to 6,267.
   What appears instead is nucleotide biosynthesis and p53 status — proliferation, not a selective
   vulnerability.

And the decisive test: correlated **directly against FOLH1 expression**, TXNRD1 dependency gives
ρ = −0.09, i.e. the *wrong sign* — FOLH1-high lines are marginally the more dependent ones. In
prostate lines (n=10), ρ=+0.16, p=0.66.

The therapeutic dependency section is removed.

---

## 4. The AlphaGenome section

You did not raise this, but we checked it while we were at it. Everything in Figure 5 reproduces
exactly — the strongest predicted prostate DNase element (chr11:49,177,981–49,178,322), the
variant effects, the 86-position tiling scan (−0.23 at the core), the absence of enhancer–promoter
contact. Two things changed:

- **The "CpG disruption" result is not about CpGs.** At the interrogated cytosine, C>T gives
  +0.288 but C>G gives +0.086 and C>A +0.006 — all three abolish the CpG. AlphaGenome takes DNA
  sequence as input and has no methylation channel, so the "directional concordance with the
  negative methylation–expression correlation" was a coincidence. The claim is restated without
  the methylation framing.
- **In our favour, for once:** the nominated enhancer survives a control the original analysis
  lacked. The same 4-bp scan over a matched peak-free gene-body region gives SD 0.007 and maximum
  effect 0.029, versus 0.053 and 0.233 for the element (7.1-fold dispersion, Levene p=2.3e-8).
  That control is now in the paper.

The section is reduced to a short, clearly exploratory subsection.

---

## 5. Single-cell validation, and whether the rule predicts anything

Two things we added on our own initiative, because your first and second points both turn on
whether a bulk measurement means what we said it means.

**(a) We restated every bulk conclusion as a falsifiable prediction and tested it in single cells.**
GSE143791, nine prostate cancer bone metastases, 16,890 cells passing QC, 810 of them malignant
epithelial. The verdicts below are the *revised* ones, after the corrections in section 6; where a
verdict changed, that is flagged.

| prediction | result |
|---|---|
| uPAR is a myeloid signal, not a tumour antigen | **confirmed decisively** — 1.0% of its expression is malignant, 71.8% myeloid; unchanged at 0.6% / 63.7% in the copy-number-validated subset. The most robust result we have |
| EMT / inflammation / hypoxia are composition artefacts | **confirmed for hypoxia** (p=0.029 at patient level); for EMT and inflammation a null result in four patients against four |
| FOLH1 positivity collapses in PSMA-low tumour cells | **confirmed** — 25.4 points lower after standardising for sequencing depth (p=0.029), the gap widest in the best-sequenced cells (2.0% vs 48.5%) |
| B7-H3 and STEAP1 are retained on PSMA-low tumour cells | **withdrawn** (§6) — per patient every antigen declines, none significantly, intervals 55–110 points wide. The bulk retention argument is unaffected |
| proliferation is up in PSMA-low tumour cells | **unresolvable** (§6) — not refuted, as we previously said, and not confirmed |

One incidental finding is worth your attention. The AR–FOLH1 coupling is **ρ = +0.36 within
malignant cells after depth adjustment and −0.03 in the all-cell view**, a clean demonstration that
bulk both adds spurious signal and dilutes real signal.

**(b) The problem this created for us.** Only **13.7% of CD276 expression in these metastases comes
from malignant cells; 59.4% comes from stroma and endothelium.** Our tumour-cell-specificity
criterion used HPA single-cell data from *normal* tissues, where B7-H3 looked clean. In actual
metastatic tissue it does not. B7-H3 is still the only antigen passing all four criteria and still,
we think, the right thing to test next, but the manuscript now states this caveat in the Results,
the Discussion and the Conclusions, says in the abstract which tissue each criterion was measured
in, and no longer calls it a target "available" in PSMA-low disease without that qualification. We
would rather hand you this than have you find it — and the new paper in section 6 reports B7-H3
falling alongside PSMA in glycolytic and cycling tumour populations, which points the same way.

**(c) What failed.** We tried to replace the marker-based composition proxies with proper
deconvolution of all 266 SU2C samples using the single-cell reference. It does not work: 86% of
samples are assigned a malignant fraction of exactly 1.00, with mean immune and stromal fractions
of 0.003 and 0.008, and using those fractions as covariates *increases* the number of significant
genes (3,854 versus 1,557) because the model is adjusting for almost nothing. Bone marrow
aspirates are a poor reference for liver and lymph-node metastases, and 810 tumour cells are too
few. This is in the Limitations as a negative result; the marker-based adjustment stays.

**(d) Does our proposed rule predict clinical activity?** We labelled sixteen targets from
published prostate-cancer trial read-outs (every label and its justification is in Supplementary
Table S19, so you can disagree with any of them); eight have an informative read-out. FOLH1 is
excluded from the comparison because its activity is in PSMA-**high** disease.

| criterion | AUC |
|---|---|
| tumour-to-normal contrast | **1.00** (p=0.036) |
| abundance in PSMA-low tumours | 0.63 |
| composite retention score | 0.60 |
| enrichment in PSMA-low | **0.47** |
| tumour-cell specificity | 0.00 |

Enrichment — the basis of version 1.1 — is at chance. Contrast separates the clinically active
targets perfectly, though with 3 active and 5 inactive targets there are only 56 possible
arrangements, so perfect separation carries an exact two-sided p of 2/56 = 0.036 — suggestive at
best. It holds up to dropping any single target (AUC 1.00 in all eight leave-one-out analyses,
against 0.30–0.70 for enrichment) but not to putting FOLH1 back in, where it falls to 0.80 with
p=0.15. We report that too (Supplementary Table S19b); it is the expected consequence of scoring
PSMA's contrast in the one disease state where PSMA fails. We also report that the composite score is **no better than
its best component** and that tumour-cell specificity is inverted in this set, so the paper leads
with contrast rather than presenting a validated four-part composite.

---

## 6. A new paper that looks like a contradiction, and six corrections it prompted

Two things arrived after the package was built. A new paper was flagged to us — Weng et al.,
*Nat Commun* 2026;17:7727 — which reports, in 34 rapid-autopsy lesions and over 150,000 malignant
cells, that "the Inflammation and Glycolysis signatures were associated with lower FOLH1 levels",
the opposite of our section 5 result. And we were given a list of six objections to the single-cell
work. All six were right, and checking them turned up two more that nobody had raised. Details are
in `phase4_natcomms_and_criticisms.md`; the short version follows.

**The new paper agrees with us more than it disagrees.** It confirms that FOLH1 is tumour-intrinsic
("FOLH1 expression in microenvironmental cells ... is rare") and that the locus does not set
expression ("genetic changes in the gene body of FOLH1 have a limited association with FOLH1
expression"). Those are the two premises our analysis rests on, now independently supported in a
far larger malignant compartment.

**Where it disagrees, we can show why, which is better than arguing.** They publish their archetype
signatures, so we scored them in our own 810 malignant cells. Their result appears when cells are
grouped by their highest-scoring archetype and FOLH1 is compared between groups; ours appears when
the correlation is taken within cells. Same cells, same signatures, two designs, two answers. The
grouping is the cause: assigning each cell to a single module makes the groups mutually exclusive,
so an "inflammation cell" is largely a cell that is not AR-dominant, and the androgen axis is the
strongest positive correlate of FOLH1 there is. Their own Figure 7i legend reports the within-cell
version — "the Inflammation Module correlated positively only in AR− cells; Glycolysis showed no
consistent correlation" — and contradicts their Figure 7h text, so the instability is visible
inside the paper.

**One thing we would not have spotted had we not made the same mistake ourselves.** FOLH1 is one of
the 25 genes in their AR module signature, and cells are assigned to archetypes by which module
scores highest, so a FOLH1-high cell is more likely to be called an AR-archetype cell *because of*
its FOLH1. In our cells this inflates the FOLH1–AR-module correlation from ρ=0.43 to ρ=0.50. It is
the same leakage that made the version 1.1 transcription-factor analysis uninterpretable — which
is precisely why we recognised it.

**Their target recommendation is a genuine disagreement, not a methodological one.** They prefer
ROR1 for being evenly expressed across tumour cell states. ROR1 never entered our screen: its
median in SU2C is 0.81 FPKM, below the abundance prefilter we set before modelling. Scored post
hoc it meets 1 of 4 criteria and reaches a targetable level in 8.6% of metastases against 98.1%
for B7-H3. Both positions seem defensible to us and they answer different questions — evenness
matters for a T-cell engager, absolute density for a radioligand, where delivered dose scales with
antigen present. The paper now says that explicitly. We would value your view on whether that is
the right way to handle it or whether it reads as special pleading.

Now the corrections, in order of what they cost us.

**The retention claim does not survive, and we have withdrawn it.** We argued that B7-H3, STEAP1
and STEAP2 are retained on PSMA-low tumour cells because the difference was not significant. That
was absence of evidence dressed as evidence of absence, and it was wrong twice over. Recomputed
per patient rather than per cell — one patient contributes 310 of the 810 malignant cells and sits
in the PSMA-high group, so the pooled comparison was largely that patient against the rest — every
antigen declines on the point estimate: B7-H3 by 9.7 percentage points, STEAP1 by 24.6, STEAP2 by
19.8. None is significant, and the 95% intervals, from inverting an exact permutation test over all
70 label assignments, are 55 to 110 percentage points wide. Four patients against four cannot
resolve anything below about 30 points. So the single-cell data say nothing about retention in
either direction. The bulk argument — 92.5% of PSMA-low tumours positive, positive fraction 1.00
in GSE126078 — is separate, far better powered and untouched; but it is now doing all the work,
and the paper says so.

**There is a sequencing-depth confounder we had missed.** The four PSMA-low patients are sequenced
more shallowly than the four PSMA-high patients — median 1,114 against 1,689 genes per malignant
cell — and detection of any gene scales with depth. Three of the four PSMA-low patients show 0%
positivity for FOLH1, CD276 and STEAP1 simultaneously, which is a detection signature, not a
biological one. Everything is now standardised within depth strata. The FOLH1 result survives
cleanly: 25.4 points lower, p=0.029, with the gap *widest* in the best-sequenced cells, 2.0%
against 48.5%. Depth works against that finding rather than creating it. The retention claim does
not survive.

**We validated the malignant-cell calls, and two patients fail.** Cell types had been assigned by
marker panel, which one objection rightly questioned; GEO deposits no author annotations for this
series, so we validated against copy number inferred from expression instead. Pooled, the calls
hold: malignant cells carry the strongest signal of all nine compartments and 8q gain comes top of
38 chromosome arms without having been sought. Per patient, four separate cleanly, three weakly
and two not at all. The important point is that **the compartment result is unaffected** —
restricted to the four validated patients, uPAR is 0.6% malignant and 63.7% myeloid, and FOLH1 is
76.6% malignant. That is the result that converts your composition argument from inference into
direct observation, it is robust to everything we have thrown at it, and it is now what we lead
with.

**The arithmetic was wrong.** 1,353 + 152 does not equal 1,557. Fifty-two genes are significant in
the crude and fully adjusted models but not in the composition-adjusted one, and an earlier pass
counted them in the composition bucket *and* excluded them from the survivors — subtracting them
twice. The correct decomposition is 2,140 + 2,893 + 1,405 = 6,438, and 1,405 + 152 = 1,557. We are
not pleased that this reached you.

**The abstract contradicted itself on B7-H3**, giving 14% non-tumour expression and 13.7% malignant
expression ten lines apart without saying that the first comes from normal tissue and the second
from metastases. Fixed, in both places.

**And "proliferative" is out of the Conclusions** — though the honest position is weaker than the
objection assumed. We had reported the proliferation signal as refuted at single-cell level. With
properly control-corrected module scores the within-cell correlation in fact agrees with the bulk
result, the patient-level comparison is flat, and the sign reverses between scoring methods. So it
is unresolvable in 810 cells rather than refuted, and the earlier "refuted" was itself an artefact
of pseudo-replication and an uncorrected score.

## 7. AlphaGenome 2, which settles one thing and corroborates another

A correction first: the sequence analysis in section 4 used **AlphaGenome 1**. We had believed it
was version 2 — the client library is versioned 2.0.0, which is a package number, not a model
number. Version 2 was released on 11 November 2026, about ten days before that run, so it was
available and we did not use it. We have now re-run the locus with it, using the same coordinates
and the same scoring function. The same API key works unchanged.

**The methylation interpretation we withdrew is now settled by measurement.** You will recall we
withdrew it for a specific reason: version 1 takes DNA sequence as input and has no methylation
channel, so the concordance we had reported was coincidental. Version 2 predicts methylation
directly. The answer is that the cg25346915 variant changes predicted methylation by **0.0000** in
prostate gland, +0.0002 in luminal epithelium and −0.0004 in prostate epithelial cell, and the
whole region is predicted 1–3% methylated in every prostate condition. So the withdrawal was
right, and we can now say so on the basis of a direct negative rather than an absence of
measurement. The allele-specificity result replicates; version 1's +0.288 expression effect does
not (−0.011 in prostate gland), surviving only in one cultured-primary-cell condition — which
weakens that variant further.

**The element gains a cell type, which version 1 could not give it.** Ranking every 341-bp window
across the 128-kb locus, the nominated element is rank **2 of 383** in both prostate gland and
luminal epithelium, and **11 of 383** in macrophage; accessibility 0.164 against 0.021. Predicted
FOLH1 expression is 17,864 in luminal epithelium and 232 in macrophage. It is a luminal-epithelial
element, not a feature of the surrounding tissue — which is the distinction the whole paper turns
on. One honest difference: under version 2 the promoter ranks first and the element second, the
reverse of version 1's order.

**The result we did not expect, and the one we would most like your view on.** Version 2 is
conditional on cell type, so the compartment question — your second point, and the thing this
paper now leads with — can be put to a predictor whose only inputs are DNA sequence and a
cell-type label. It has seen none of our data and nothing from GSE143791. Across six targets its
predicted luminal-over-macrophage preference tracks the malignant-over-myeloid shares we measured
in single cells at **ρ=+0.89**, agreeing in direction for five of six, uPAR included (predicted
−3.75, observed −6.49). We think that is the strongest support the compartment argument has: it no
longer depends on this cohort, on marker-based cell typing, or on single-cell RNA at all.

**It also tells against our own candidate, and against ROR1.** On the contrast the B7-H3 caveat is
actually about — tumour epithelium versus fibroblast — exactly three of seven targets fall on the
fibroblast side: **uPAR (−1.05), B7-H3 (−0.54) and ROR1 (−0.37)**. FOLH1 is the most
epithelium-specific of the seven at +4.47. So the antigen we refute as stromal, the antigen we
nominate, and the antigen Weng et al. nominate are picked out as a group by sequence alone. This is
the second independent line of evidence against B7-H3's tumour-cell specificity and the first
against ROR1's, and it is part of why we are putting the B7-H3 question to you rather than
asserting it.

**And one null result we want on the record.** Version 2 can be conditioned on raw single-cell
counts, which raises an obvious question: is a patient's FOLH1 level recoverable from the rest of
their tumour's transcriptome? Run with FOLH1 removed from the conditioning profile — so the model
is never shown the gene it is asked about — predicted FOLH1 correlates with observed at ρ=+0.78
across nine patients. We are not reporting that as a result. It correlates with the copy-number
validation score more strongly (**ρ=+0.85**), and with the number of conditioning cells (+0.58)
and sequencing depth (+0.49) substantially, while observed FOLH1 is only weakly related to depth
(+0.28). Restricted to the four validated patients it falls to +0.40 on four observations; drop
the three patients whose malignant cells detect nothing and it is +0.31, exactly equal to its
correlation with depth. The apparent signal is sample quality. Reporting it otherwise would have
been the fourth time in this project that we were fooled by precisely the artefact we have spent
the project removing, so it is in the Results as inconclusive.

We also declined one analysis that was suggested: a genome-wide screen of the AlphaGenome Atlas.
The Atlas is built on version 1, so agreement with version 2 is not independent validation; and
both our data and Weng et al. show that locus genetics is not what sets FOLH1 — their sentence is
"genetic changes in the gene body of FOLH1 have a limited association with FOLH1 expression". A
catalogue of hypothetical variants at a locus where real variation is not the driver seemed to us
effort pointed away from the question.

## 8. We withdrew the B7-H3 nomination, and the paper is better for it

This is the part of the letter we expect you to care about most, because it concedes your third
point in full rather than in part.

You wrote that the proposed alternative targets rested on computational associations without
sufficient protein-level or functional validation. We answered that in section 3 by tightening the
criteria and keeping one nomination, B7-H3, which passed all four. **That nomination is now
withdrawn.** Not qualified — withdrawn.

What changed is that we stopped trusting one of our own criteria. Tumour-cell specificity was
scored against Human Protein Atlas single-cell data from normal tissue, because that is the
reference the field uses. B7-H3 passed it at a non-tumour fraction of 0.14 and then failed badly
when we measured the same quantity in metastatic tissue, at 0.83. We had reported that as a caveat
on B7-H3. The obvious next question was whether B7-H3 was one unlucky gene or the criterion was
wrong, and we had not asked it.

We asked it, with the analysis pre-registered and committed to the repository before it was run.
Every cell in GSE143791 is one of nine types and the eight non-malignant ones are all immune or
stromal, so the identical construct is available in metastatic tissue. Applying the published
threshold of 0.25 unchanged to both tissues, so that only the tissue differs:

| | normal tissue | metastatic tissue |
|---|---|---|
| genes passing | **471 of 597** | **24 of 597** |
| median non-tumour fraction | 0.142 | 0.925 |

**447 genes pass in normal tissue and fail in metastatic tissue. Not one goes the other way.** The
median shift is +0.736 and the two measurements still correlate at ρ=0.79, so the criterion is not
noisy — it ranks genes sensibly against a baseline that does not exist in the tissue a drug would
enter. Collagen I passes it: COL1A1 has a non-tumour fraction of 0.139 in normal tissue and a
malignant share of 0.003 in metastatic tissue.

So B7-H3 was not an unlucky gene. It was one of the 447.

We then rescreened the surfaceome with the criterion corrected, again pre-registered. Of 597
scoreable genes, 540 pass abundance, 22 also pass selectivity, and **none** also passes
tumour-cell specificity in metastatic tissue. The candidates split into two groups that do not
overlap:

| | contrast vs PSMA's own | non-tumour fraction (metastatic) |
|---|---|---|
| B7-H3 | **−1.24**, the best of any candidate | **0.828** |
| STEAP1 | −2.12 | **0.134** |
| STEAP2 | −2.54 | **0.077** |

And the distinction is not semantic. An antigen that is not on tumour cells cannot be rescued by a
better binder or a different payload. An antigen with insufficient contrast against a
dose-limiting organ is a dosing and engineering problem. B7-H3 is in the first group; STEAP1 and
STEAP2 are in the second — and STEAP1 already has a T-cell engager in mCRPC trials.

We also tried to give the paper a constructive second half and failed, which we would rather tell
you than omit. If no replacement antigen exists, the obvious move is to raise the antigen already
present, and our own data point at the androgen axis. We pre-registered the test — one of AR,
FOXA1 or HOXB13 in the top 5% of transcription factors at the FOLH1 element — and it failed, with
FOXA1 at rank 105 of 778 and AR and HOXB13 absent from the factor panel entirely. We report it as
unsupported. A proposal to build that half on AI perturbation models was dropped for a checkable
reason: CellGemma's drug-perturbation data contain no prostate cell lines at all, and the one
dataset that does contain them cannot report FOLH1.

The paper is now titled for what it actually shows, and its contribution is the method rather than
a target. We think this is the version you were asking for in your third point, and we would
rather arrive at it ourselves than have a reviewer arrive at it for us.

## 9. A correction to section 8, and what the paper's contribution actually is

Section 8 as we first wrote it overstated the case, and two objections caught it. We are leaving
section 8 in place and correcting it here rather than editing it silently, because the correction
is instructive.

We had written that measuring tumour-cell specificity in metastatic rather than normal tissue
"reverses the verdict on 447 of 471 genes". That comparison was not like for like. The atlas
measure divides a gene's expression over 21 immune and stromal cell types by its expression over
all 155 cell types the atlas contains, so its uniform-expression baseline is 0.1355. Our
metastatic measure divides over 8 non-malignant types of 9, baseline 0.889. Rescaling one to the
other to put them on a common footing produces a threshold of 1.640 — which any fraction bounded
by 1 passes automatically. **The claim was uninformative and we withdraw it.**

We had also written that no antigen passes the screen. Across 420 combinations of the three
thresholds, only a quarter give that answer; the median is three survivors. STEAP1 misses the
contrast threshold by 0.13 log2, about 9% in linear expression. **"No target exists" is not a
finding and we no longer state it.**

What survives is better, and it is what the paper now argues:

- **The specificity criterion is permissive on its own terms**, with no cross-tissue comparison
  needed. Its uniform baseline sits below its own threshold, it admits 1,075 of 1,425 surfaceome
  genes, and collagen I passes it.
- **A reference-free enrichment measure** — fold enrichment in malignant cells, null value 1
  whatever the panel — puts the luminal antigens near eightfold and B7-H3 at 1.55. We tested it
  against every objection we could construct: weighting, cell-type grouping, removing cell-type
  structure entirely, log space, detection rates, per patient, and the copy-number-validated
  subset. Pairwise rank correlations run 0.79 to 0.98 and leave-one-patient-out gives 0.987.
  **The B7-H3 conclusion rests on this, not on the withdrawn comparison.**
- **The criteria are a ranking, not a gate.** A cut that a clinically active target misses by 9%
  is not measuring biology. We report where genes rank and how stably, and we say explicitly that
  the frequency with which a gene survives threshold variation is not a probability that it would
  work.
- **A fifth criterion that none of the published four tests:** can a binder reach the antigen?
  As we first wrote this bullet we answered that question from topology — six transmembrane passes,
  short extracellular loops, an endosomal annotation — and concluded that STEAP1, STEAP2 and CLDN3
  were unreachable. **That reasoning was wrong and section 10 withdraws it.** What survives is the
  question itself, answered from binding data rather than from topology.

So the paper does not end by swapping B7-H3 for STEAP1. It ends with a selection rule: rank rather
than gate, measure specificity against a reference-free null, and ask what is known about reaching
the antigen before anything else.

We would rather hand you a paper that corrects itself twice than one that was confident once.

## 10. A correction to section 9: topology is not targetability

The fifth criterion as section 9 stated it was scientifically wrong, and this is the correction we
are least comfortable about, because the error was not a subtle one. We inferred that a protein
could not be targeted from the number of times its chain crosses the membrane and from the length
of its extracellular loops. Neither quantity determines whether an antibody can bind. The
published record refutes the inference directly, for each of the three proteins we rejected:

- **STEAP1** is a six-transmembrane protein. It has been imaged in 19 mCRPC patients with
  ⁸⁹Zr-DFO-MSTP2109A: 16 of 17 biopsied lesions were positive, median SUVmax 20.6 in bone and 16.8
  in soft tissue, with no significant toxicity (O'Donoghue 2019, *J Nucl Med* 60:1517). It is
  currently in trials as a T-cell engager and a CAR-T construct.
- **STEAP2** is also six-pass. Its binding epitope has been mapped — to ECD2, explicitly described
  as the longest of the three extracellular loops — at 20.2 nM, and the resulting CAR-T produced
  complete responses in a C4-2 model and dose-dependent regression across six PDX models
  (Zanvit 2023, *J Clin Invest* 133:e169655).
- **CLDN3** has a conformational human IgG1, h4G3, raised by phage display against ECL2,
  residues 144–159 — a loop of sixteen amino acids (Yang 2019, *Biomolecules* 10:51).

We also had the annotation itself wrong. UniProt places STEAP1 and STEAP2 at the **cell membrane
as well as** the endosome membrane, both with experimental evidence codes. We had read only the
first clause of a truncated field and reported an intracellular protein.

We have rebuilt the criterion on documented evidence rather than on structure predicted from
sequence (Table S39). Each candidate now carries an evidence level: is there a binder, has the
epitope been mapped, has the antigen been imaged in humans, and has targeting it produced a
clinical benefit. Four of the nine candidates we had been discussing have no reported binder at
all — PTPRF, PODXL2, SYT7, MARVELD2. For those we now say that their accessibility is **unknown**,
which is the honest statement, rather than that they are inaccessible, which is a claim we had no
evidence for.

The correction cost us a conclusion and gave us a better one. Separating the three bars — is there
a binder, does it image, does it help — shows that they are not the same bar, and that the gap
between them is where this field is actually losing:

> STEAP1 images beautifully. Sixteen of seventeen lesions, SUVmax 20.6. The antibody–drug
> conjugate built on that same antibody, DSTP3086S, produced only minor responses, and SUVmax did
> not correlate with outcome. CLDN3 has a mapped epitope and a conformational antibody against it;
> in vivo anti-tumour efficacy was not observed, and the authors note that earlier anti-CLDN3
> antibodies failed the same way.

That is the point the paper now rests on, and it is sharper than the one we lost. **Every
criterion in this literature, including all five of ours, is built on expression. Expression
predicts imaging. Imaging does not predict benefit.** A transcriptome cannot take the step that
decides therapeutic value, and a screen that reports a ranked list as though it had taken that
step is overstating what it did — which is, in substance, your third criticism, arrived at from a
different direction.

## 11. What the paper now says

Following your five-step outline, with the frame changed since we last wrote:

1. **Discovery (SU2C, n=266)** — FOLH1 continuous, adjusted for site, composition and NE. Of
   6,438 genes associated in crude analysis, 2,140 are explained by composition or biopsy site and
   2,893 more by neuroendocrine differentiation, leaving 1,405. Three quarters of the crude
   programme is confounding; what remains is proliferative and AR-axis-low.
2. **Validation (GSE126078 patient-level; Beltran for the NE question)** — 251 of 715 testable
   genes reproduce; programme-level agreement ρ=0.61. PSMA-low is, in the main, AR-low disease:
   only 6 of 60 AR-positive non-neuroendocrine metastases fall in the bottom FOLH1 quartile.
3. **Surfaceome prioritisation** — still the centrepiece, but it is now a critique of the
   selection rule rather than a nomination. The four published criteria admit B7-H3 and only
   B7-H3; we then show that two of the four do not measure what they are taken to measure. The
   specificity criterion is permissive by construction — uniform expression scores 0.1355 against
   a 0.25 threshold, and it admits 1,075 of 1,425 surfaceome genes, collagen I included. The
   thresholds are a ranking, not a gate: across 420 combinations only a quarter give no survivors,
   and STEAP1 misses the contrast cut by 0.13 log2. Replacing the atlas measure with a
   reference-free one — fold enrichment in malignant cells, null value 1 — puts the luminal
   antigens near eightfold and B7-H3 at 1.55, which is why B7-H3 no longer stands, on evidence
   independent of anything we withdrew.
4. **DepMap** — exploratory, and negative: no selective vulnerability of the PSMA-low state.
5. **TCGA** — secondary context: 98% of programme genes keep their direction in treatment-naive
   primary tumours, so the programme is a property of low-PSMA prostate cancer rather than of
   treatment resistance.

Two things have been added since your review that are not in that outline. The first is uPAR,
which we had nominated and now report as a negative result: in 16,890 cells from nine bone
metastases it draws 1.0% of its expression from malignant cells and 71.8% from myeloid cells,
against 79.6% malignant for FOLH1 — unchanged in the four patients whose malignant calls we
confirmed by inferred copy number, and independently reproduced by a sequence model conditioned
only on cell type that had seen none of these data (ρ=+0.89 across six targets). The second is the
accessibility evidence of section 10, which is where the paper now ends.

The title is now *"Beyond PSMA replacement: why surface-antigen screens misrank targets in
metastatic prostate cancer"*.

We nominate no replacement antigen. That is a smaller claim than the one we sent you, and we think
it is the right one: the screens in this literature, ours included, rank candidates by expression,
and expression predicts whether a lesion lights up rather than whether treating it helps. We
propose instead that target selection be reported as a ranking, with structural and clinical
evidence stated separately and explicitly, and we say plainly that the frequency with which a gene
survives threshold variation is not a probability that it would work.

**On your suggestion B:** yes, please. A fresh reader from Uta's class would be very welcome, and
we would specifically ask them to attack the surfaceome critique, since that is where the weight
of the paper now sits — in particular the enrichment measure, which we have tested against seven
computational variants (pairwise rank correlation 0.79–0.98) and leave-one-patient-out (0.987) but
which is still a single measure on nine patients. The criteria and thresholds are pre-specified,
every script was committed to version control before it was run, and the code is available, so it
should be an easy thing to break if it is breakable.

Two things we would value your view on:

- Whether a methodological critique that ends without a nominated target is publishable as it
  stands, or whether it needs a constructive half we do not currently have. Our own view is that
  the negative result is the contribution, but we are aware that is a convenient thing for us to
  believe.
- Whether the AR-low framing is the right one, or whether we should go further and simply say that
  "PSMA-low" in bulk transcriptomes is largely a restatement of AR-indifferent disease, and that
  the clinically distinct entity — AR-intact, PSMA-PET-negative — cannot be studied without
  imaging-anchored sampling. We lean towards saying that plainly.

With thanks for a review that was more useful than a favourable one would have been,

Mehdi
