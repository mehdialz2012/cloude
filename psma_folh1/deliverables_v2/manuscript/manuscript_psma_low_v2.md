# Beyond PSMA replacement: why surface-antigen screens misrank targets in metastatic prostate cancer

**Running title:** Measuring tumour-cell specificity in the tissue that matters

---

## Abstract

**Background.** PSMA-targeted radioligand therapy is standard of care in metastatic
castration-resistant prostate cancer (mCRPC), but 10–20% of patients are PSMA-PET-negative at
baseline and most patients harbour at least one PSMA-negative metastasis. Several alternative
surface antigens have been proposed for this compartment, nominated from differential expression
in bulk tumours and screened for tumour-cell specificity against single-cell atlases of normal
tissue. We asked whether those two steps survive scrutiny, and what is left of the candidate list
when they do not.

**Methods.** FOLH1 was analysed as a continuous variable in the SU2C/PCF mCRPC cohort (n=266
samples from 262 patients) using nested linear models that adjust successively for biopsy site,
tumour composition (immune, stromal, hepatocyte and osteoblast compartment scores derived from
PanglaoDB cell-type markers) and neuroendocrine differentiation, so that every association is
labelled by the confounder that explains it. Findings were validated in GSE126078 (98 metastases
from 55 patients, carrying published molecular-phenotype calls) at sample and patient level, and
in the Beltran CRPC/NEPC cohort for the neuroendocrine question. A curated plasma-membrane
surfaceome (3,702 genes; SURFY ∪ CSPA high-confidence ∪ UniProt-reviewed cell-membrane proteins
with a transmembrane helix or GPI anchor) was screened against four pre-specified suitability
criteria: abundance in PSMA-low tumours, tumour-to-normal contrast benchmarked against PSMA's own,
tumour-cell specificity from single-cell data, and protein-level immunohistochemistry. DepMap
24Q4 was used for exploratory hypothesis generation and TCGA-PRAD (497 tumours) to compare primary
with metastatic disease.

**Results.** Of 6,438 genes associated with FOLH1 in crude analysis, 2,140 were explained by
tumour composition or biopsy site and 2,893 more by neuroendocrine differentiation, leaving 1,405;
251 of 715 testable genes reproduced in GSE126078. PSMA-low disease was overwhelmingly AR-low:
only 6 of 60 AR-positive, non-neuroendocrine metastases fell in the cohort's bottom FOLH1
quartile. Screening the surfaceome on four pre-specified criteria, only B7-H3 (CD276) met all
four, while uPAR lost significance entirely after adjustment. In 16,890 single cells from nine
bone metastases, 810 of them malignant, uPAR drew 1.0% of its expression from malignant cells and
71.8% from myeloid cells against 79.6% malignant for FOLH1 — unchanged in the four patients whose
malignant calls were confirmed by inferred copy number — and a sequence model conditioned only on
cell type, which had seen none of these data, reproduced that result (ρ=+0.89 across six targets).
B7-H3, however, drew only 14% of its expression from malignant cells in
metastatic tissue against 59% from stroma. The published specificity criterion proved permissive
by construction: it divides expression over 21 immune and stromal cell types by expression over
all 155 in the atlas, so a uniformly expressed gene scores 0.1355 against a 0.25 pass threshold,
and it admits 1,075 of 1,425 surfaceome genes. A reference-free alternative — fold enrichment in
malignant cells, null value 1 — separated the luminal antigens (PSCA 8.9, CLDN3 8.5, STEAP2 8.1,
FOLH1 7.9, STEAP1 7.5) from B7-H3 (1.55), uPAR (0.24) and collagen I (0.03), and was stable across
seven computational variants (pairwise rank correlation 0.79–0.98) and leave-one-patient-out
(0.987). Pass-or-fail thresholds were not: STEAP1 misses the pre-registered contrast cut by 0.13
log2, and across 420 threshold combinations only 25% yield no survivors. The criteria are
therefore reported as a ranking rather than a gate. Ranking leaves a recurring set — STEAP1 in
65% of combinations, SYT7 and PTPRF in 43%, MARVELD2 42%, STEAP2 31%. A fifth requirement no
published criterion tests — whether a binder exists, whether it images and whether it helps —
separates these three bars, which published evidence shows are not the same bar: STEAP1, a
six-transmembrane protein, images in 16 of 17 biopsied lesions at median SUVmax 20.6, yet the
antibody–drug conjugate built on that same antibody gave only minor responses and SUVmax did not
correlate with outcome. CLDN3 has a binder mapped to a 16-residue extracellular loop and no
demonstrated in vivo efficacy. Across eight
targets with prostate-cancer trial read-outs, tumour-to-normal contrast separated clinically
active from inactive targets (AUC 1.00, p=0.036) whereas enrichment did not (AUC 0.47).

**Conclusions.** Surface-target screens in this setting fail at the selection rule rather than
at any single candidate. Differential expression in bulk metastatic biopsies is dominated by
biopsy composition; tumour-cell specificity scored against a normal-tissue atlas is permissive by
construction, admitting three quarters of the surfaceome; and pass-or-fail thresholds are unstable
enough that a target with an active clinical programme misses one by 9%. Replacing the gate with a
ranking and the atlas measure with a reference-free one removes B7-H3 on evidence that does not
depend on either. But the deeper limit is shared by every criterion here and in the literature we
criticise: all of them are built on expression, and expression predicts imaging rather than
benefit. STEAP1 images in 16 of 17 lesions and its antibody–drug conjugate produced only minor
responses, with no correlation between uptake and outcome. We therefore nominate no replacement
antigen, and propose instead that target selection be reported as a ranking with its structural
and clinical evidence stated separately, since the step that actually decides therapeutic value
is not one a transcriptome can take.

**Keywords:** PSMA; FOLH1; prostate cancer; radioligand therapy; target discovery; surfaceome;
B7-H3; tumour composition

---

## Introduction

Prostate-specific membrane antigen (PSMA, encoded by *FOLH1*) anchors modern prostate-cancer
theranostics. PSMA-PET governs patient selection, and ¹⁷⁷Lu-PSMA-617 prolongs overall survival in
mCRPC (VISION), outperforms cabazitaxel on response and tolerability (TheraP) and extends
radiographic progression-free survival in taxane-naive disease (PSMAfore) [1–4].

The clinical problem that follows is not what regulates PSMA but what to offer the patients whose
tumours do not express enough of it. That compartment is substantial and growing: 10–20% of
patients are PSMA-PET-negative at baseline, rapid-autopsy series show that most patients harbour
at least one PSMA-negative metastasis, and androgen-receptor signalling inhibition selects for
AR-indifferent and neuroendocrine states in which PSMA is characteristically suppressed [5–8].
Low tumoral PSMA tracks with liver-metastatic biopsy sites and adverse clinical features [9], and
high *FOLH1* RNA associates with more favourable outcomes in large profiling cohorts [10].

Several groups have proposed alternative antigens for this compartment, generally by identifying
genes differentially expressed in PSMA-low tumours or prevalent in advanced disease [11–13]. Two
problems limit that approach. First, a metastatic biopsy is a mixture: liver, bone and lymph-node
sites contribute hepatocyte, osteoblast and lymphoid transcripts, and the PSMA-low compartment is
enriched for exactly the sites and lineages in which that mixture differs most. Differential
expression in such a comparison does not distinguish a tumour-cell antigen from an infiltrate.
Second, the property that determines whether an antigen can carry a radioligand or an
antibody–drug conjugate is not a group difference but the combination of absolute abundance on
tumour cells and contrast against the normal organs that limit dosing. A gene can be
significantly enriched in PSMA-low tumours and still be a worse target than one that is
significantly reduced.

We therefore asked three questions in order. What is the PSMA-low transcriptional state once
biopsy site, tumour composition and neuroendocrine differentiation are accounted for? Which part
of it reproduces in independent patient cohorts? And which cell-surface antigens are actually
retained in PSMA-low tumours at levels and contrast that could support targeting? We then asked,
exploratorily, whether the state carries a functional vulnerability, and whether it is specific to
advanced disease.

---

## Methods

### Cohorts

**Discovery.** SU2C/PCF `prad_su2c_2019` [14], polyA RNA-seq FPKM, 266 samples from 262 patients,
with biopsy site, neuroendocrine-feature annotation and ARSI exposure status.

**Validation.** GSE126078 [15] contributes 98 patient metastases from 55 patients with
tumour-site annotation and the published molecular-phenotype calls (ARpos/ARlow/ARneg ×
NEpos/NEneg). The 43 LuCaP patient-derived xenografts and 12 siRNA-perturbation cell-line samples
in that series were excluded from validation, since the latter are deliberate
neuroendocrine-differentiation experiments rather than independent tumours.

**Neuroendocrine comparison.** Beltran `nepc_wcm_2016` [6], 49 samples (34 CRPC-adenocarcinoma,
15 NEPC). The expression matrix carries a negative floor in 59% of entries; values were clipped at
zero before log2(x+1), and the headline comparisons were confirmed to be insensitive to this
choice (AUC 0.814–0.833 across four alternative handlings).

**Primary disease.** TCGA-PRAD [16] via UCSC Xena, restricted to the 497 primary tumours; the 52
normal-prostate samples and one metastasis present in the matrix were excluded.

**Reference resources.** DepMap 24Q4 CRISPR Chronos gene effect and expression (1,103 models with
both) [17]; Human Protein Atlas consensus tissue nTPM, single-cell consensus nCPM and
immunohistochemistry [18,19]; PanglaoDB cell-type markers [20]; SURFY [21], CSPA [22] and UniProt
[23] for the surfaceome; CollecTRI/decoupleR [24,25] and Hallmark gene sets for programme-level
inference.

### Statistical model

FOLH1 was used as a continuous, within-cohort z-scored variable; genes with median
log2(FPKM+1) ≥ 1 were tested. For each gene three nested ordinary-least-squares models were fitted:

| Model | Covariates |
|---|---|
| M1 | FOLH1 |
| M2 | M1 + immune, stromal, hepatocyte and osteoblast compartment scores + biopsy site (fixed effects) |
| M3 | M2 + neuroendocrine score |

Compartment scores are gene-wise z-scored means over PanglaoDB human markers for the constituent
cell types. Each gene was labelled by the model in which its association ceased to be significant,
so that confounding is reported rather than silently removed. Benjamini–Hochberg FDR was applied
within each model. Quartile, tercile, median-split and decile contrasts were computed as
sensitivity analyses. Programme-level inference used Hallmark GSEA with 10,000 permutations.

### Validation criteria

A gene was counted as reproduced when it was significant in SU2C M3 (FDR<0.05) and had the same
sign at nominal p<0.05 in the validation cohort. GSE126078 was analysed at sample level and, to
guard against pseudo-replication, after aggregating to one observation per patient. In Beltran,
FOLH1 and the neuroendocrine score are collinear (r=−0.46) and conditioning on the latter acts as
a suppressor in a 49-sample cohort (median |t| for the FOLH1 term rises from 1.38 to 2.68); the
NE-adjusted fit is therefore reported as unstable and Beltran is used for composition-adjusted and
within-adenocarcinoma analyses only.

### Surfaceome definition and suitability criteria

The surfaceome is the union of SURFY, CSPA high-confidence proteins and UniProt-reviewed
cell-membrane proteins carrying at least one transmembrane helix or a GPI anchor (3,702 genes).
Plasma-membrane confidence required UniProt curation or agreement between SURFY and CSPA; genes
meeting neither (for example calnexin, TMED9, α-actinin-1, versican) were excluded from
prioritisation as annotations of intracellular or extracellular-matrix compartments.

Four criteria were specified before scoring:

1. **Abundance** — expressed at log2(FPKM+1) ≥ 2 in at least 50% of PSMA-low tumours.
2. **Selectivity** — tumour-to-normal contrast, defined as median tumour expression minus log2 of
   the highest nTPM across a panel of vital organs (HPA consensus), within 2 log2 units of PSMA's own contrast in
   PSMA-high tumours (+1.21). Platform offsets between FPKM and nTPM cancel in this relative
   comparison; absolute contrast values are not interpretable across platforms and are not used.
3. **Tumour-cell specificity** — less than 25% of a gene's single-cell consensus expression in
   immune or stromal cell types.
4. **Protein evidence** — detected by immunohistochemistry in at least 50% of prostate cancers in
   the Human Protein Atlas, reported with the antibody-reliability flag.

Protein evidence is carried as supporting rather than decisive: STEAP1 and PSCA, both validated
clinical targets, score 1 of 9 and 0 of 12 positive with antibodies flagged "Uncertain" and
"Approved" respectively, so a negative immunohistochemical result obtained with an unreliable
antibody is not treated as evidence of absence.

### Exploratory analyses

DepMap dependencies were correlated (Spearman) with a programme score built from the
cross-cohort-validated genes, reported pan-lineage and after demeaning both score and gene effect
within lineage (22 lineages with ≥15 screened models). Common essentials (Chronos < −1 in ≥90% of
models) were excluded from ranking. TCGA was used only to compare effect directions between
primary and metastatic disease.

**Single-cell validation.** GSE143791 [34] (prostate cancer bone metastases, tumour fraction,
9 patients) was processed per patient: cells with ≥200 genes, ≥500 UMI and <20% mitochondrial
reads were retained, counts normalised to 10,000 and log-transformed, and cell types assigned by
marker-panel scoring across nine compartments. Patients were split by pseudobulk FOLH1 in their
malignant cells. Each bulk conclusion was restated as a falsifiable single-cell prediction and
tested in malignant cells only, with patient-level tests reported alongside cell-level ones
because cells within a patient are not independent. Programme scores are computed as the mean
normalised expression of a programme's genes minus the mean of control genes matched on bin (24
bins, up to 100 control genes per programme gene) — the construction Seurat's `AddModuleScore`
uses, after Tirosh et al. [36] — because a plain mean of z-scored expression rises with the
number of genes a cell detects and therefore correlates with any detected gene, FOLH1 included.
Programme–FOLH1 relationships are reported three ways: as the mean of within-patient Spearman correlations, with a two-sided
p-value from permutations of FOLH1 *within* patient so that between-patient structure is preserved
and cannot be read as a within-cell effect; as a partial Spearman correlation given the cell's
detected-gene count; and as a comparison of patient means. A cell was called positive for a gene
if its normalised expression exceeded zero.

Antigen positivity is compared at the patient level — the four lowest-FOLH1 patients against the
four highest — with exact two-sided p-values enumerated over all C(8,4)=70 label assignments, and
95% confidence intervals obtained by inverting that exact test, that is as the set of shifts it
does not reject, which requires no distributional assumption at four observations per group. The
smallest two-sided p attainable in this design is 2/70 = 0.029. Because the two groups differ in
sequencing depth (median 1,114 against 1,689 detected genes per malignant cell), positivity is
also computed by direct standardisation within depth tertiles, recombined with weights common to
all patients.

Marker-panel cell-type assignments were validated against copy number inferred from
expression, following Tirosh et al. [36]. Within each
sample, genes detected in at least 5% of cells were ordered by genomic position, centred on the
mean of that sample's haematopoietic cells, clipped at ±3 and smoothed in a 101-gene sliding
window along each chromosome; each cell's profile was centred on its own median, so that depth
cannot inflate the score, and summarised as the root-mean-square deviation. A patient's malignant
calls were taken as supported if its malignant cells separated from its haematopoietic cells with
AUC ≥ 0.70, a threshold fixed before the per-patient results were examined. Chromosome arms were
assigned from GRCh38 centromere positions.

**Surfaceome rescreen on metastatic tumour-cell specificity.** Every cell in GSE143791 belongs to
one of nine annotated types and the eight non-malignant ones are all immune or stromal, so the
construct the published criterion uses — the fraction of a gene's expression contributed by immune
and stromal cells — is directly available in metastatic tissue as one minus the malignant share of
summed counts. A gene was treated as scoreable if it was detected in at least 5% of the 810
malignant cells and in at least 20 cells overall; the binomial standard error on the malignant
share is reported per gene. The comparison between tissues applies the published threshold of 0.25
unchanged to both, so that only the tissue differs. The rescreen itself applies the published
abundance and selectivity thresholds unchanged and one new criterion set a priori, that more than
half of a gene's expression in metastatic tissue comes from malignant cells; expensive
protein-level criteria are reserved for survivors, as in §2.4. Thresholds, controls and a
commitment to report a null result were committed to the version-controlled repository before the
analysis was run.

**Transcription factors at the FOLH1 element.** AlphaGenome 2 serves 911 imputed TF ChIP-seq
tracks for prostate conditions at 128-bp resolution; tracks were averaged per factor, giving 778
distinct factors. Binding was summarised as the mean predicted signal over the element divided by
the mean over the 128-kb locus, with the promoter as a positive control region and the matched
no-peak gene-body region from §2.6 as a negative one, in prostate luminal epithelium, prostate
gland and macrophage. The hypothesis, failure condition and controls were pre-registered: at least
one of AR, FOXA1 or HOXB13 was to rank in the top 5% of factors in luminal epithelium, failing
which the androgen-axis mechanism would be reported as unsupported. These tracks carry
imputation_mode "imputed_exploratory" and are therefore predictions of binding rather than
measurements of it.

**Comparison with Weng et al. [35].** Their six archetype module signatures were taken from their
Supplementary Data 8 and scored in our malignant cells by the same control-matched construction.
Two designs were then compared on the same cells: their between-group design, which assigns each
cell to its highest-scoring module and compares FOLH1 between the resulting populations, and the
within-cell correlation. Their stated top-50% assignment rule, which lets a cell belong to several
modules, was run as a sensitivity analysis. Because FOLH1 is itself one of the 25 genes in their
AR module signature, every analysis involving that module was repeated with FOLH1 removed from it.
ROR1 was scored against the four suitability criteria using the thresholds already fixed for the
36 shortlisted targets.

**Rule test.** Sixteen surface targets were labelled from published prostate-cancer trial
read-outs as showing clinical activity, having been tested without meaningful activity, or being
clinically untested; the labels and their justifications are given in full in Supplementary Table
S19. Criteria were compared by their ability to rank active above inactive targets, quantified as
the area under the ROC curve with exact two-sided permutation p-values over all label
assignments. FOLH1 was excluded because its clinical activity is in PSMA-high disease. Three label
scenarios and a leave-one-out pass over every labelled target are reported in Supplementary Table
S19b.

**AlphaGenome 2.** The locus was additionally run with AlphaGenome 2 [37]
(`alphagenome.models.v2`), which is conditional on a tissue or cell type and adds a DNA
methylation output, using the same coordinates, the same 500-kb window and the same scoring
function. Conditions were the eight prostate terms available for this tissue (prostate gland and
seven cell types, by UBERON and Cell Ontology curie). Because v2's accessibility output is on a
different scale from v1's and does not form contiguous plateaus at base resolution, fixed-threshold
peak calling fails; element prominence is therefore reported as the rank of the element's own
341-bp window among all windows of that width tiled across the 128-kb locus and aligned so that
one window is exactly the element. Methylation effects are the mean predicted WGBS signal in a
±256-bp window around the variant, alternate minus reference. For the cross-target comparison,
gene coordinates were taken from Ensembl GRCh38 and expression summed over the gene body on the
gene's own strand. For expression conditioning, one profile was built per patient from that
patient's cells (raw integer UMI counts, Ensembl identifiers, capped at the 256-cell limit), with
**FOLH1 removed from the profile** so that the model is never shown the gene being predicted;
predictions were read gene-wise from the denoised single-cell output. Patients were not pooled
into groups, because the single-cell encoder does not correct batch effects and only one
copy-number-validated patient is PSMA-low, which would confound group with donor.

Sequence-level predictions at the FOLH1 locus used AlphaGenome [33] with the prostate-gland
ontology, scoring FOLH1 as the sum of the minus-strand RNA-seq track over the gene body
(chr11:49,145,092–49,208,641, GRCh38) in a common 512-kb window. Two controls were added that the
previous version lacked: all three alternative alleles were scored at each methylation-probe
cytosine, and the 4-bp tiling scan of the nominated element was repeated over a matched 341-bp
gene-body region with no predicted DNase peak.

All analyses are reproducible from the accompanying code; no file from the previous version of
this work was used as input.

---

## Results

### Most of the apparent PSMA-low programme is explained by biopsy composition and lineage

FOLH1 is continuously distributed in mCRPC with a long low tail (SD 2.71 log2 units; a 12-fold
span between the first and third quartiles). The choice of threshold is not what drives the
analysis: quartile, tercile, median-split and decile contrasts all agree with the continuous model
(ρ 0.91–0.94) and with one another (ρ 0.85–0.98). The continuous model is nonetheless used
throughout.

In a bulk metastatic biopsy, FOLH1 tracks lineage first and composition second: AR activity
ρ=+0.55, neuroendocrine score ρ=−0.34, osteoblast content ρ=−0.20, immune content ρ=−0.18,
hepatocyte score ρ=−0.13 and stromal content ρ=−0.11, with FOLH1 differing strongly across biopsy
sites (Kruskal–Wallis p=1.2×10⁻⁷) (Figure 1a,b).

Adjusting for these in turn removes most of the apparent programme (Figure 1c). Of 6,438 genes
associated with FOLH1 in crude analysis, 2,140 do not survive adjustment for tumour composition
and biopsy site, and a further 2,893 do not survive adjustment for neuroendocrine differentiation,
leaving 1,405 (22% of the crude associations); a further 152 associations emerge only after
adjustment, so the fully adjusted model contains 1,557 genes in all. A further 52 genes are
non-significant in the composition-adjusted model but significant again in the fully adjusted
model, and are counted among the 1,405 (Supplementary Table S2). Median absolute effect sizes
shrink by 23.5% and then by a further 35.4% across the two adjustments.

The programme-level consequences are specific (Figure 1d). Proliferation (E2F targets NES +2.95,
G2M checkpoint +2.59) and loss of androgen response (−2.34), protein secretion (−1.80) and
oxidative phosphorylation (−1.65) are unaffected by adjustment — although the proliferation
signal is later not reproduced at single-cell resolution (§3.6), so the androgen-axis result is
the more secure of the two. Epithelial–mesenchymal transition
**reverses sign** (+1.72 → −1.23), as do inflammatory response (+1.44 → −1.34) and hypoxia
(+1.50 → −1.02). The EMT-high, inflamed phenotype that crude analysis attributes to PSMA-low
tumours is a property of what else is present in the biopsy.

### Independent validation narrows the programme and places it in AR-low disease

In GSE126078, where metastases carry published molecular-phenotype calls, the PSMA-low compartment
is almost entirely AR-low or AR-negative disease (Figure 2a):

| Molecular phenotype | n | Median FOLH1 | In the cohort's bottom FOLH1 quartile |
|---|---|---|---|
| ARpos_NEpos | 11 | 7.86 | 0 / 11 |
| ARpos_NEneg | 60 | 7.14 | 6 / 60 |
| ARlow_NEneg | 9 | 5.03 | 4 / 9 |
| ARneg_NEpos | 10 | 1.60 | 9 / 10 |
| ARneg_NEneg | 8 | 1.23 | 6 / 8 |

Within the 60 AR-positive, non-neuroendocrine metastases — the subgroup in which a PSMA-low
phenotype would be most clinically surprising — only 15 genes are associated with FOLH1 at
FDR<0.05, and their effect sizes agree only weakly with discovery (ρ=0.32). We therefore do not
claim a distinct AR-intact PSMA-low biology; at this sample size the data do not support one.

Applying the identical nested models in GSE126078 reproduces the attrition (3,749 genes crude, 821
after composition and site, 144 after neuroendocrine adjustment; 36 at patient level). Of 715
SU2C-robust genes measured in all three cohorts, 251 (35%) reproduce in GSE126078, 161 of these
also at patient level, and 114 also in Beltran adenocarcinoma; 165 reproduce in both validation
cohorts at sample level (Figure 2b,c). Effect sizes correlate at ρ=0.48 between SU2C and GSE126078
(0.40 at patient level) and ρ=0.35 with Beltran adenocarcinoma.

Programme-level agreement is better than gene-level agreement (NES ρ=0.61 between SU2C and
GSE126078; Figure 2d). Loss of androgen response is the one programme common to all four cohorts,
including treatment-naive primary disease; the proliferation signal is present in SU2C, GSE126078
and TCGA but not within Beltran adenocarcinoma, where the small sample and residual lineage
structure dominate. In Beltran, FOLH1 is undetectable in NEPC (median 0.00 versus 4.89 in
CRPC-adenocarcinoma, p=1.3×10⁻³), with 11 of 15 NEPC and 8 of 34 adenocarcinomas in the cohort's
bottom quartile; the composition-adjusted effect sizes agree with discovery at ρ=0.44, and the
within-adenocarcinoma analysis at ρ=0.35.

### Most surface antigens are retained, and on these criteria only one appears credible

*The tumour-cell-specificity criterion used in this section is revised in §3.9, which finds it
miscalibrated. The nomination that follows does not survive that revision.*

Of 1,425 surfaceome genes expressed in mCRPC, 55 are enriched in PSMA-low tumours, 186 are lost
and 1,184 are unchanged after full adjustment. The therapeutically relevant observation is not the
55: it is that 782 of the 1,184 unchanged genes, and 146 of the 186 reduced genes, are still
expressed in at least half of PSMA-low tumours (Figure 3a). Loss of PSMA is not accompanied by
loss of the surface proteome.

Scoring 36 established and newly nominated targets against the four pre-specified criteria, with
PSMA's own tumour-to-normal contrast as the benchmark (Figure 3b,c; Supplementary Table S10):

| Target | State in PSMA-low | Cohorts | Abundance (median; % positive) | Contrast vs PSMA | Non-tumour fraction | Prostate-cancer IHC | Tier |
|---|---|---|---|---|---|---|---|
| **CD276 (B7-H3)** | reduced | 1 cohort | 4.46; 92.5% | **−1.24** | 0.14 | 32/32, all medium/high (Enhanced) | **A** |
| STEAP1 | reduced | 1 cohort | 4.14; 77.6% | −2.13 | 0.06 | 1/9 (Uncertain) | C |
| STEAP2 | reduced | 1 cohort | 3.05; 62.7% | −2.54 | 0.04 | 12/12 (Uncertain) | C |
| TACSTD2 (TROP2) | unchanged | 0 | 5.45; 86.6% | −6.04 | 0.01 | 18/32 (Enhanced) | C |
| SLC7A5 (LAT1) | enriched | 0 | 3.91; 89.6% | −4.02 | 0.23 | 12/12 (Approved) | C |
| SLC16A3 (MCT4) | enriched | 1 cohort | 2.94; 77.6% | −3.64 | 0.21 | 10/21 (Approved) | C |
| GPC2 | enriched | 0 | 1.32; **29.9%** | −1.57 | 0.09 | no data | D |
| PLAUR (uPAR) | **not significant** | 0 | 2.57; 73.1% | **−7.99** | **0.40** | **0/9** (Uncertain) | E |
| PSCA | unchanged | 0 | 1.84; 49.3% | −10.92 | 0.00 | 0/12 (Approved) | E |
| FOLH1 (reference) | lost | 2 cohorts | 1.96; 49.3% | −7.23 | 0.01 | 18/18 (Enhanced) | E |

Three findings follow.

**Alternatives nominated from differential expression do not hold up.** uPAR loses significance
entirely once composition is adjusted for (FDR 0.38), draws 40% of its single-cell expression from
immune and stromal cells — its highest-expressing normal cell types are neutrophils and monocytes
— sits 8 log2 units below PSMA on tumour-to-normal contrast, and is undetectable by
immunohistochemistry in 9 of 9 prostate cancers. LAT1 and GPC2 reproduce in no independent cohort,
and GPC2 is above threshold in fewer than a third of PSMA-low tumours. MCT4 reproduces in one
cohort but is 3.6 log2 units below PSMA on contrast with 21% non-tumour-cell expression.

**The luminal antigens are reduced, not absent, and remain the best-expressed options.** TROP2
(median 5.45; 87% of PSMA-low tumours positive), B7-H3 (4.46; 93%) and STEAP1 (4.14; 78%) are each
more abundant in PSMA-low tumours than any newly nominated candidate, and each is more abundant
there than FOLH1 itself (1.96; 49%).

**Only B7-H3 satisfies every criterion.** It is reduced in PSMA-low disease — this is a retention
argument rather than an enrichment argument — but it is retained in 92.5% of PSMA-low tumours, its
tumour-to-normal contrast is within 1.2 log2 units of PSMA's own, only 14% of its single-cell
expression is non-tumour, and it is positive by immunohistochemistry in all 32 prostate cancers
tested, each at medium or high intensity, with an antibody of "Enhanced" reliability. B7-H3 is
over-expressed in prostate cancer and associated with disease spread and outcome [26,27], and
clinical agents exist, including the antibody–drug conjugate ifinatamab deruxtecan [28]. The only
other gene meeting all criteria, ABCB6, is a porphyrin transporter with no surface-targeting
rationale and is reported for completeness.

### Exploratory: the validated programme nominates proliferation, not an antioxidant vulnerability

Scoring DepMap 24Q4 with the 251-gene cross-cohort-validated programme rather than a
discovery-only signature changes the dependency landscape entirely (Figure 4a,b). The
selenocysteine/thioredoxin axis, which occupies ranks 1, 2, 4 and 15 of 17,293 non-essential genes
when an unvalidated signature is used, falls to ranks 6,267 (SEPSECS), 1,709 (TXNRD1), 3,201
(EEFSEC) and 11,337 (PSTK); GPX4 falls from 13 to 9,881. The leading dependencies of
programme-high cells are instead TP53BP1, TP53 and purine/one-carbon biosynthesis (ADSL, MTHFD1,
PPAT, GART, PFAS, CTPS1) — the expected correlates of a proliferative, p53-variable state rather
than a selective vulnerability.

Two further observations argue against a therapeutic reading. Lineage alone explains 38.4% of the
programme score across DepMap, and prostate is among the three lowest-scoring of the 26 lineages
with at least ten screened models. Tested directly against FOLH1 mRNA — the construct the claim
concerns — the correlations are null or of the wrong sign (TXNRD1 ρ=−0.09; FOLH1-high lines are
marginally the more dependent). We report no therapeutic dependency for the PSMA-low state.

### Exploratory: the programme is not specific to advanced disease

FOLH1 heterogeneity nearly doubles with progression (SD 1.47 in TCGA primary tumours versus 2.71
in mCRPC), but the programme itself is already present before treatment (Figure 4c). Effect sizes
correlate at ρ=0.55 between primary and metastatic disease, and 242 of the 247 validated-programme
genes measurable in TCGA (98%) have the same direction there, 229 of them nominally significant.
Loss of androgen response is consistent across all four cohorts (NES −2.34, −2.66, −1.79, −1.98);
proliferation is weaker in primary disease (+1.40 versus +2.95).

PSMA-low prostate cancer is therefore better described as a state that exists across disease
stages and becomes more prevalent and more extreme with progression than as a state created by
treatment resistance.

### Single-cell validation, and what it does and does not establish (Figure 5)

Each bulk conclusion was restated as a prediction testable in 16,890 single cells from nine bone
metastases. The malignant compartment is small — 810 cells — and unevenly distributed: one patient
contributes 310 of them. Three methodological checks were therefore run before the predictions
were tested, and they change what the data can be asked to show.

**The malignant-cell calls are confirmed in four of nine patients.** Cell types were assigned by
marker panel, so the assignments were validated against an orthogonal signal: large-scale copy
number inferred from expression, with each sample's haematopoietic cells as the diploid reference
(Methods; Supplementary Table S24). Pooled, cells called malignant carry the strongest
copy-number signal of all nine compartments (AUC 0.76 against the haematopoietic reference) and
8q gain — the canonical aberration of metastatic prostate cancer — is the most deviated of 38
chromosome arms, which was not sought and came top. Per patient the support is uneven: four
patients separate cleanly (AUC 0.89–0.95), three weakly (0.54–0.58) and two not at all (BMET7
0.40, BMET8 0.34).

**The PSMA-low and PSMA-high patient groups differ in sequencing depth.** Malignant cells from the
four PSMA-low patients carry a median of 1,114 detected genes against 1,689 in the PSMA-high
patients, and detection of any gene scales with depth (ρ=0.74 between genes detected and targets
detected). Lower measured positivity in the PSMA-low group is therefore expected for every gene
irrespective of biology, and three of the four PSMA-low patients register 0% positivity for FOLH1,
CD276 and STEAP1 simultaneously, which is a detection signature rather than a biological one.
Comparisons below are standardised within depth strata.

**Programme scores require control correction.** A module score taken as the mean z-scored
expression of its genes rises with the number of genes a cell detects. Scores are therefore
computed as the module mean minus the mean of expression-bin-matched control genes, and reported
as partial correlations given the cell's detected-gene count.

With those three corrections in place:

**The candidates nominated from bulk differential expression are not tumour-cell genes — the one
result that is robust throughout.** Of each gene's total expression, the malignant share is 1.0%
for PLAUR, 1.4% for SLC16A3, 2.7% for SLC7A5, 0.8% for MRC2 and 0.8% for VCAN; uPAR draws 71.8%
of its expression from myeloid cells, where its mean is fourteen-fold higher than in tumour cells.
The luminal antigens are genuinely tumour-intrinsic: FOLH1 79.6%, STEAP1 71.8%, TACSTD2 71.6%
(Figure 5a). Restricting to the four patients whose malignant calls pass copy-number validation
changes none of it — uPAR 0.6% malignant and 63.7% myeloid, FOLH1 76.6%, STEAP1 72.5%, STEAP2
81.8% — so this conclusion does not rest on the weakly supported samples.

**The compartment assignment is reproduced by a model that never saw these data.** AlphaGenome 2
is conditional on cell type, so the same question can be put to a predictor whose only inputs are
DNA sequence and a cell-type label. Across six targets, its predicted preference for prostate
luminal epithelium over macrophage tracks the malignant-versus-myeloid shares measured here at
Spearman ρ=+0.89, agreeing in direction for five of six, including the negative result for uPAR
(predicted −3.75, observed −6.49 log2) and the positive one for FOLH1 (+6.26, +5.81)
(Supplementary Table S32). Predicted FOLH1 expression is 17,864 in luminal epithelium against 232
in macrophage. The compartment conclusion therefore does not rest on this cohort, on marker-based
cell typing, or on single-cell RNA at all.

The same analysis qualifies B7-H3 again, and extends the qualification to ROR1. On the contrast
that the B7-H3 caveat is actually about — tumour epithelium versus fibroblast — only three of the
seven targets are predicted to favour fibroblast: PLAUR (−1.05 log2), CD276 (−0.54) and ROR1
(−0.37). FOLH1 is the most epithelium-specific of the seven (+4.47). That is the antigen we
refute as stromal, the antigen we nominate, and the antigen an independent group nominates,
identified as a group by sequence alone.

**Epithelial–mesenchymal transition, inflammation and hypoxia are not elevated in malignant
PSMA-low cells.** At patient level, hypoxia is significantly lower in the malignant cells of
PSMA-low patients (−0.18 on the control-corrected score, exact p=0.029) while EMT and inflammation
do not differ (p=0.60 and p=0.94) (Figure 5b). The prediction is met, with the qualification that
for EMT and inflammation it is met as a null result in four patients against four.

**FOLH1 positivity falls steeply, and this survives every correction.** Standardised within depth
strata, positivity among malignant cells is 25.4 percentage points lower in PSMA-low than
PSMA-high patients (exact p=0.029, the smallest value attainable with four patients against four).
The gap is widest in the best-sequenced cells — 2.0% against 48.5% in the deepest tertile — so
depth works against the finding rather than creating it; and the most deeply sequenced patient in
the cohort, which also has the strongest copy-number support of all nine, is a PSMA-low patient
with 2.0% positivity (Figure 5c).

**The single-cell data cannot establish that B7-H3, STEAP1 or STEAP2 are retained.** An earlier
analysis inferred retention from the absence of a significant difference. Computed per patient and
bounded by inverting an exact permutation test over all 70 label assignments, every antigen's
point estimate declines — B7-H3 by 9.7 percentage points, STEAP1 by 24.6, STEAP2 by 19.8 — none
significantly, with 95% intervals 55 to 110 percentage points wide (Supplementary Table S25). Four
patients against four cannot resolve a change smaller than about 30 points, which FOLH1 exceeds
and nothing else approaches. **The retention claim is therefore withdrawn at single-cell level.**
It is not refuted: the bulk evidence for retention — 92.5% of PSMA-low tumours positive, and a
positive fraction of 1.00 in GSE126078 — is a separate and far better powered argument, and is
unaffected. The cell-level result that appeared to show retention (B7-H3 14.5% against 16.0%,
p=0.98) was an artefact of pooling, since the one patient contributing 310 of the 810 malignant
cells sits in the PSMA-high group and has unusually low B7-H3, which flattened the comparison.

Two further results qualify the bulk analysis rather than confirming it. First, **only 14% of
B7-H3 expression in these metastases comes from malignant cells, against 59% from stroma and
endothelium**, and this holds in the copy-number-validated subset (14.5%). The
tumour-cell-specificity criterion applied in §3.3 used single-cell data from normal tissue, where
B7-H3's non-tumour fraction is 0.14; in metastatic tissue the position is reversed. This materially
weakens B7-H3 as a lead nomination and is the single most important caveat in this work. Second,
**the proliferation signal is not resolvable in these data.** The within-cell correlation with
FOLH1 is −0.22 after depth adjustment, which agrees in direction with the bulk result, but the
patient-level comparison is flat (p=1.00) and the sign reverses between scoring methods. An
earlier draft reported this signal as refuted on the basis of a pooled, uncorrected correlation;
that verdict was itself an artefact of pseudo-replication, and the honest statement is that 810
malignant cells from nine patients cannot settle it. Of the two programmes that survive adjustment
in bulk, only the AR axis is confirmed at single-cell resolution — and it is confirmed
informatively: the FOLH1–AR correlation is ρ=+0.36 within malignant cells after depth adjustment
against ρ=−0.03 in the all-cell view, showing that bulk dilutes genuine tumour signal as well as
adding spurious signal.

### Reconciliation with an independent single-cell cohort

While this work was in preparation, Weng et al. [35] reported single-nucleus RNA and ATAC
sequencing
with matched whole genomes in 34 metastatic lesions from nine rapid-autopsy patients, with over
150,000 malignant cells — a malignant compartment some two hundred times the size of the one
available here. Several of their findings bear on ours, and one appears to contradict them.

They agree that FOLH1 is tumour-intrinsic — "FOLH1 expression in microenvironmental cells ... is
rare" — and that the locus itself does not set expression [32]: "genetic changes in the gene body of
FOLH1 have a limited association with FOLH1 expression", which is the premise of the regulatory
analysis in §3.6. They disagree on the programme: "the Inflammation and Glycolysis signatures were
associated with lower FOLH1 levels (Wilcoxon p < 2.2 × 10⁻¹⁶)", where we find neither elevated in
malignant PSMA-low cells.

The disagreement is a difference of design, and it can be demonstrated rather than asserted. Their
contrast groups tumour cells by which archetype module scores highest and compares FOLH1 between
the groups; ours asks whether a programme score tracks FOLH1 within tumour cells. Scoring their
own published signatures in our 810 malignant cells reproduces **both** answers from the same
data. Under their grouping, FOLH1 is highest in AR-archetype cells and lower in every other
archetype (AUC 0.63 for the AR archetype against the rest). Under the within-cell question, the
correlation with their Inflammation module is *positive* (ρ=+0.14, p=0.002) and their Glycolysis
module shows no association once depth is accounted for (ρ=−0.03). Their own Figure 7i legend
reports these same two directions — "the Inflammation Module correlated positively only in AR−
cells; Glycolysis showed no consistent correlation" — and so disagrees with their Figure 7h text.
Assigning each cell to its single highest-scoring module makes the groups mutually exclusive by
construction, so an Inflammation-archetype cell is largely a cell that is *not* AR-dominant, and
the androgen axis is the strongest positive correlate of FOLH1 there is; the grouping manufactures
a gradient where no dose–response relationship exists. In our cells the Inflammation archetype
attracts fewer than 10 of the 810 malignant cells while the AR archetype takes 512.

One feature of their analysis is worth noting because we made and corrected the same error. FOLH1
is itself one of the 25 genes in their AR module signature, and cells are assigned to archetypes by
which module scores highest, so a FOLH1-high cell is more likely to be called an AR-archetype cell
*because of* its FOLH1. In our cells this inflates the FOLH1–AR-module correlation from ρ=+0.43 to
ρ=+0.50 and the AR archetype's separation from AUC 0.602 to 0.630. Their qualitative conclusion
survives the correction; the effect size they report does not. The same class of leakage, through
the ELF5, ELF3, AR and VDR regulons, is what made the transcription-factor analysis that preceded
this work uninterpretable.

Their target conclusions differ from ours substantively rather than methodologically. They report
that "FOLH1, STEAP1/2 and CD276 showed lower expression in the Glycolysis and Cycling Module high
populations" and prefer ROR1 for being more evenly expressed across archetypes. In our cells,
using their own grouping, none of those antigens falls significantly and STEAP1 rises (positivity
45.7% against 27.9%, p=0.047); against their 150,000-plus malignant cells this does not overturn
them and is not offered as doing so. ROR1 never entered our screen: it is in our surfaceome
universe as a confident membrane protein on all three sources, but its median expression in SU2C
is 0.81 FPKM, below the abundance prefilter applied before any modelling. Scored post hoc it meets
one of the four criteria, reaches a targetable level in 8.6% of SU2C metastases against 98.1% for
B7-H3, and its tumour-to-normal contrast is 4.7 log2 units below PSMA's own (Supplementary Table
S26). The disagreement is thus about what a target is being prioritised *for*: they optimise
uniformity across tumour cell states, we optimise absolute antigen density and tumour-to-normal
contrast. For radioligand therapy, where delivered dose scales with the antigen present, the
second governs. For a T-cell engager or a chimeric antigen receptor, where occupancy matters more
than density, their argument is the stronger one.

Their data are under controlled access (EGA EGAS50000001312, requiring institutional ethics
approval), so the comparison above runs on 810 cells rather than on the cells that produced the
original claim. Repeating it in their cohort is the natural next step.

### The specificity criterion is permissive by construction

The screen in §3.3 scored tumour-cell specificity against Human Protein Atlas single-cell data
from normal tissue, because that is the reference the field uses. B7-H3 passed it at a non-tumour
fraction of 0.14 and then failed when the same quantity was measured in metastatic tissue, where
86% of its expression is not malignant. Whether that was one unlucky gene or the criterion is a
question the single-cell data can answer, and the analysis below was pre-registered.

The criterion divides a gene's expression summed over 21 immune and stromal cell types by its
expression summed over all 155 cell types the atlas contains. **A gene expressed uniformly across
every human cell type therefore scores 21/155 = 0.1355, against a pass threshold of 0.25.** The
criterion cannot fail a gene unless it is nearly twice as concentrated in immune and stromal cells
as uniform expression would predict, and it passes 1,075 of the 1,425 modelled surfaceome genes
(75%). The median surfaceome gene scores 0.134, which is the uniform-expression value to three
decimal places. Collagen I passes at 0.139.

That is a statement about the criterion on its own terms and needs no comparison with another
tissue. A cross-tissue comparison was attempted in an earlier version of this analysis and is
withdrawn: the two measurements have different structural baselines — 0.1355 for the atlas
measure against 0.889 for a metastatic measure with eight non-malignant types of nine — and
rescaling one to the other produces thresholds above 1.0, which a bounded fraction passes by
arithmetic rather than by biology. The comparison was uninformative and no conclusion rests on it.

### A measure of tumour-cell specificity that does not depend on the reference

What the criterion is reaching for — is this antigen actually on tumour cells — can be measured
without reference to how many cell types a panel happens to contain. For each gene we take the
mean normalised expression in malignant cells divided by the mean across cell-type means, a fold
enrichment whose null value is 1 whatever the panel. In the metastatic single-cell data:

| | fold enrichment | | fold enrichment |
|---|---|---|---|
| PSCA | 8.90 | **B7-H3 (CD276)** | **1.55** |
| CLDN3 | 8.47 | uPAR (PLAUR) | 0.24 |
| STEAP2 | 8.05 | collagen I (COL1A1) | 0.03 |
| **FOLH1 (PSMA)** | **7.90** | | |
| STEAP1 | 7.52 | | |

The luminal antigens cluster near eightfold; B7-H3 sits at 1.55, barely above a gene with no
preference at all. **B7-H3 is roughly five times less tumour-enriched than PSMA**, and that
conclusion does not depend on the atlas, on cell-type weighting, or on tissue composition.

The measure was tested against the three objections that apply to it (Supplementary Table S37).
Weighting cell types equally rather than by how many cells were captured changes it very little
(rank correlation 0.96). Removing cell-type structure altogether, by pooling all non-malignant
cells, gives 0.97. Computing it in log space gives 0.93, from detection rates 0.90, per patient
and then averaging 0.91, and restricting to the four copy-number-validated patients 0.98. Across
leave-one-patient-out folds the mean rank correlation with the full-cohort ranking is **0.987**,
and the key genes move by 3 to 13 rank positions out of 597. B7-H3 is the exception in both
senses: it ranks 134th and swings between 92 and 185 depending on which patient is dropped.

### Pass-or-fail thresholds are not stable, so the criteria are a ranking

Applying the criteria in sequence to the 597 scoreable genes — abundance, then selectivity
against dose-limiting organs, then tumour-cell specificity — leaves 540, then 22, then none. That
"none" is not robust, and the paper does not rest on it.

STEAP1's tumour-to-normal contrast is −2.125 against a pass threshold of −2.0: it misses by 0.13
log2 units, about 9% in linear expression. Moving the threshold to −2.15 admits STEAP1 and
MARVELD2; −2.5 admits four genes, −3.0 six. Across a grid of 420 combinations of the three
thresholds and three specificity measures, **only 25% yield zero survivors**; the median is three
and the maximum 46 (Supplementary Table S36b). STEAP1 appears in 65.5% of combinations, SYT7 and
PTPRF in 42.9%, MARVELD2 in 41.7% and STEAP2 in 31.4%.

A threshold that a clinically active target misses by 9% is not measuring a property of the
biology. **The four criteria should therefore be read as a ranking and not as a gate**, and the
rest of this section treats them that way. The frequency with which a gene appears across the grid
is a measure of how robustly it ranks, and nothing more: it is not a probability that the gene
would work as a target, and we do not interpret it as one.

### What the criteria omit: is there a binder, does it image, and does it help?

Ranking the surfaceome on abundance, contrast and tumour-cell specificity leaves a recurring set
of genes. Whether any of them can carry a radioligand is a separate question that none of the four
published criteria asks. An earlier version of this analysis answered it from structure —
transmembrane-domain count and ectodomain length — and concluded that STEAP1, STEAP2 and CLDN3
could not be targeted. **That inference was wrong, and the published record refutes it.**

STEAP1 is a six-transmembrane protein and has been imaged in 19 men with metastatic
castration-resistant prostate cancer using ⁸⁹Zr-DFO-MSTP2109A, a humanised IgG1 against it:
16 of 17 biopsied lesions were imaging-positive, with median SUVmax 20.6 in bone and 16.8 in soft
tissue and no significant toxicity [38]. STEAP2's epitope has been mapped — "the 40A3 IgG showed a
distinct preference by FACS for STEAP2 ECD2, the longest of the 3 extracellular loops", at 20.2 nM
— and the derived chimeric-antigen-receptor T cell produced complete responses in vivo [39].
CLDN3's second extracellular loop is 16 residues, aa 144–159, and a conformational human IgG1
against it exists with demonstrated xenograft biodistribution [40]. Short loops make binder
development harder, which the CLDN3 authors state plainly — "it is difficult to produce antibodies
against CLDNs because extracellular loops are so short that they show low immunogenicity" — but
difficulty is not impossibility, and a structural proxy cannot stand in for the experiment.

A second error compounded the first. UniProt annotates STEAP1 and STEAP2 at the **cell membrane as
well as** the endosome membrane, both with experimental evidence codes; the earlier analysis read
only the first clause of the annotation and reported them as endosomal.

The criterion is therefore rebuilt on documented evidence rather than predicted structure, and
split into the three questions it was conflating (Supplementary Table S39):

| | TM | binder | epitope mapped | imaging in humans | therapeutic outcome |
|---|---|---|---|---|---|
| **FOLH1 (PSMA)** | 1 | small-molecule ligands | extracellular enzymatic domain | standard of care | **approved; improves survival** |
| **B7-H3 (CD276)** | 1 | several antibodies | IgV/IgC domains | ¹³¹I/¹⁷⁷Lu-omburtamab tested | ifinatamab deruxtecan active |
| **STEAP1** | 6 | MSTP2109A | not mapped in the cited report | **yes, 16/17 lesions, SUVmax 20.6** | ADC: **minor responses only** |
| **STEAP2** | 6 | 40A3 / AZD0754 | **ECD2, 20.2 nM** | no | preclinical complete responses |
| **CLDN3** | 4 | h4G3 | **ECL2, 16 residues** | no, xenograft only | **no in vivo efficacy** |
| PTPRF, PODXL2, SYT7, MARVELD2 | 1–6 | none found | — | no | none |

**STEAP1 is the instructive case, and it argues against the paper's own earlier reasoning in both
directions.** It clears targetability and imaging decisively — better imaging, on these numbers,
than most antigens ever achieve — and has not yet cleared therapy: the antibody–drug conjugate
built on the very antibody that produced those images gave only minor responses, and tumour SUVmax
did not correlate with outcome [38]. CLDN3 shows the same dissociation one step earlier: a mapped
binder and xenograft localisation, with in vivo efficacy not observed, and the authors note that
earlier anti-CLDN3 antibodies did not show it either [40].

That dissociation is the point, and it generalises beyond these three genes. **Antigen abundance
predicts imaging; imaging does not predict therapeutic benefit.** A selection rule built on
expression — which is what every criterion in this paper and in the literature it criticises is
built on — can at best identify antigens that will image. Nothing in a transcriptome, a
proteome or an atlas distinguishes an antigen that will carry a therapeutic payload from one that
will merely light up, and the STEAP1 ADC is the demonstration.

For the candidates with no reported binder — PTPRF, PODXL2, SYT7, MARVELD2 — the correct statement
is that their accessibility is **unknown**, not that they are inaccessible. PTPRF carries the
largest and most accessible predicted ectodomain of any candidate here, 1,232 residues with more
accessible glycosylation and aromatic sites than PSMA's own and seven peptides in the Cell Surface
Protein Atlas, and we found no published proposal of it for prostate radioligand therapy. Its
liver and salivary expression, 102.2 and 95.9 nTPM, fall in the organs that limit radioligand
dosing, which is a reason for caution rather than a structural disqualification.

### A mechanistic hypothesis that did not survive its own test

If the replacement candidates are weaker than the literature implies, one alternative is to raise
the antigen already there, and the paper's own results point at the androgen axis: PSMA-low disease is overwhelmingly AR-low
(§3.2), AR is the strongest single-cell correlate of FOLH1 in malignant cells (§3.5), and the
nominated regulatory element is luminal-epithelium-specific (§3.8). We pre-registered a test of
that mechanism — at least one of AR, FOXA1 or HOXB13 should rank in the top 5% of transcription
factors by predicted binding at the element in prostate luminal epithelium — with the failure
condition stated in advance.

**It failed.** FOXA1 ranks 105 of 778 against a threshold of 39, and AR and HOXB13 have no tracks
among the factors served for these conditions, so only one of the three could be examined at all.
The androgen-axis mechanism is not supported here, and we report it as unsupported rather than
rephrase the hypothesis around the result.

Two things in that analysis are worth keeping. The controls behaved: element-over-locus binding
for the leading factor is 3.58 in luminal epithelium against 1.41 in macrophage, and the matched
region with no predicted accessibility sits at about 1.0 for every factor, which confirms the
element as a genuine luminal-specific regulatory element by a third independent measurement after
DNase and ATAC. And FOXA1 binding at the element is itself luminal-specific (2.07 against 1.06 in
macrophage) without FOXA1 being a leading factor. The factors that do lead — POU2F2, HNF4A, EBF1,
RXRA, RARA — are a hypothesis for someone with the means to test them, not a result (Supplementary
Table S35). These tracks are imputed rather than measured for these cell types, so all of it is a
prediction about binding.

### Does the prioritisation rule predict clinical activity? (Figure 5d)

Of sixteen surface targets with curated prostate-cancer trial read-outs, eight are informative
(three with demonstrated activity: STEAP1, CD276, CD46; five tested without meaningful activity:
TACSTD2, SLC44A4, PSCA, ERBB2, EPCAM). **Enrichment in PSMA-low tumours does not discriminate
them (AUC 0.47).** Tumour-to-normal contrast separates them completely (AUC 1.00; with three
active and five inactive targets there are 56 possible arrangements, so perfect separation carries
an exact two-sided Mann-Whitney p of 0.036), and is the only criterion
that does: abundance reaches 0.63, the four-part composite 0.60, and tumour-cell specificity is
inverted at 0.00 because the inactive targets in this set happen to be the most
epithelial-restricted. The contrast result is robust to dropping any single target (AUC remains
1.00 in all eight leave-one-out analyses, while enrichment ranges 0.30–0.70), but it is not
robust to including FOLH1, where contrast falls to AUC 0.80 and p=0.15 — expected, since PSMA's
own contrast is measured in the disease state where it does not work (Supplementary Table S19b).
We therefore present contrast as the criterion with external support and the composite as
exploratory. With eight targets and labels assigned by us, this is a sanity check rather than a
benchmark.

### Exploratory: the nominated regulatory element holds, but its methylation interpretation does not (Figure 6)

The sequence-level analysis of the FOLH1 locus reproduces in full (Supplementary Tables S16–S17):
the strongest predicted prostate DNase element is chr11:49,177,981–49,178,322, the promoter/TSS
element is second, a 4-bp tiling scan localises a sensitive core at 49,178,081–49,178,181 with
effects up to −0.23 log2 and concordant accessibility loss, and no enhancer–promoter contact is
supported in the only available contact-map context.

Two changes follow from controls that were not previously run (Figure 6). First, the element
itself survives a background comparison: the identical scan over a matched gene-body region with
no predicted DNase peak gives a standard deviation of 0.007 and a maximum effect of 0.029, against
0.053 and 0.233 for the element (7.1-fold difference in dispersion, Levene p=2.3×10⁻⁸; 13 of 86
element positions exceed |0.05| versus 0 of 86 controls). The element is therefore a reasonable
candidate for CRISPRi validation. Second, the previously reported "CpG-disrupting" effect at
cg25346915 is allele-specific rather than CpG-specific: at the same cytosine, C>T predicts +0.288
log2 but C>G predicts +0.086 and C>A +0.006, and all twelve alternative alleles at the four
flanking bases give −0.057 to +0.002. The methylation interpretation is therefore withdrawn.

**The same locus under AlphaGenome 2.** The analysis above used AlphaGenome 1, which has no
methylation channel — the stated reason for withdrawing the methylation interpretation rather than
testing it. AlphaGenome 2 [37] predicts DNA methylation directly and is conditional on cell type,
so both limitations can be lifted; the locus was re-run with the same coordinates and the same
scoring function (Supplementary Tables S29–S31).

The withdrawal is confirmed, and on stronger grounds than before. Predicted methylation at the
FOLH1 promoter region is 1–3% in every prostate condition, and the cg25346915 variant changes it
by 0.0000 in prostate gland, +0.0002 in luminal epithelium and −0.0004 in prostate epithelial
cell. There is no methylation effect to interpret, which is a direct negative rather than an
absence of measurement. The allele-specificity result replicates (C>T +0.392 versus C>G −0.161 and
C>A −0.035 in prostate epithelial cell), but the expression effect itself does not: the +0.288
log2 reported under version 1 becomes −0.011 in prostate gland and −0.027 in luminal epithelium,
and survives only in the one cultured-primary-cell condition. That weakens this variant further as
a candidate mechanism.

The element, by contrast, strengthens — and acquires a cell type. Ranking every 341-bp window
across the 128-kb locus by predicted accessibility, the nominated element is **rank 2 of 383 in
both prostate gland and luminal epithelium but 11 of 383 in macrophage**, with mean predicted
accessibility 0.164 in luminal epithelium against 0.021 in macrophage. Predicted FOLH1 expression
follows the same pattern: 17,864 in luminal epithelium, 3,464 in neuroendocrine cells, 803 in
fibroblasts and 232 in macrophages. The element is therefore a luminal-epithelial regulatory
element, not a feature of the surrounding tissue — which is the distinction this paper spends its
length drawing, here supported by a model that sees only DNA sequence and a cell-type label. One
ordering differs between model versions: under version 2 the promoter ranks first and the
gene-body element second, the reverse of version 1.

A fixed-threshold peak caller was tried first on the version 2 output and fails, calling no peaks
at any threshold because the predictions do not form contiguous plateaus at base resolution; the
window ranking above replaces it and requires no threshold.

**What expression conditioning does not establish.** AlphaGenome 2 can be conditioned on raw
single-cell counts, which raises the question of whether a patient's FOLH1 level is recoverable
from the rest of their tumour's transcriptome. Tested with FOLH1 removed from the conditioning
profile — so the model is never shown the gene it is being asked about — and with the patient as
the unit, predicted FOLH1 correlates with observed pseudobulk FOLH1 at ρ=+0.78 across nine
patients. That correlation is not usable. The prediction tracks the copy-number validation score
more strongly (ρ=+0.85) and the number of conditioning cells (ρ=+0.58) and sequencing depth
(ρ=+0.49) substantially, while observed FOLH1 itself is only weakly related to depth (ρ=+0.28);
restricted to the four copy-number-validated patients the correlation falls to +0.40 on four
observations, and with the three patients whose malignant cells detect nothing removed it is
+0.31, exactly equal to its correlation with depth. The apparent signal is sample quality. What
does survive is the compartment contrast: conditioning on myeloid cells from the same patients
predicts a median FOLH1 of 0.27 against 2.28 for malignant cells, an eight-fold separation
consistent with the cell-type result above. We report the per-patient analysis as inconclusive
(Supplementary Table S33) rather than as a mechanism.

---

## Discussion

The principal finding of this work is that three steps the field uses to nominate replacement
antigens fail, and that they fail systematically rather than case by case.

The first is differential expression in bulk metastatic biopsies. When FOLH1 is modelled
continuously and the analysis is adjusted for what else is present in the biopsy, three quarters
of that differential expression disappears, roughly two thirds of the remainder fails to reproduce
in an independent patient cohort, and the candidates that survive both filters are not tumour-cell
genes at all: uPAR draws 1% of its expression from malignant cells and 72% from myeloid cells.

The second is the tumour-cell-specificity criterion, which is permissive by construction. It
divides a gene's expression over 21 immune and stromal cell types by its expression over all 155
cell types the reference atlas contains, so a gene expressed uniformly in every human cell type
scores 0.1355 against a pass threshold of 0.25. The median surfaceome gene scores 0.134 and the
criterion admits three quarters of the surfaceome. Collagen I passes it. Replacing it with a
reference-free measure — fold enrichment in malignant cells, with a null value of 1 whatever the
panel — puts the luminal antigens near eightfold and B7-H3 at 1.55, and that ordering survives
seven computational variants and leave-one-patient-out.

The third is the use of thresholds as a gate at all. STEAP1 misses the contrast threshold by 0.13
log2, and across 420 combinations of the three thresholds only a quarter give no survivors. A cut
that a clinically active target misses by 9% is not measuring the biology, and we therefore report
the criteria as a ranking.

The consequence for this paper is that its own lead nomination does not survive, and for a reason
sharper than the caveat we attached to it in an earlier version: B7-H3 is 1.55-fold enriched in
malignant cells where PSMA is 7.9-fold, on a measure that depends on neither the atlas nor the
tissue. We report that rather than keep the nomination with a qualification.

The reframing this implies is that **alternative targets for PSMA-low disease should be sought
among antigens that are retained, not among antigens that are enriched.** Enrichment within a
compartment defined by loss of a luminal marker selects for genes that are high in non-luminal
cells, which in a bulk biopsy includes stroma and immune infiltrate — exactly the pattern seen for
uPAR, MRC2 and versican here. The point is not academic for uPAR, which has been carried as far as
PET/MRI imaging in prostate cancer [31]: an antigen drawing 1% of its expression from malignant
cells will image and dose the infiltrate rather than the tumour.

Retention combined with contrast is the property that matters, and on bulk evidence alone B7-H3
leads with STEAP1 and STEAP2 behind it — an ordering that reverses on a reference-free measure of
tumour-cell enrichment, where B7-H3 sits at 1.55-fold against STEAP1's 7.5 and STEAP2's 8.1. On
the bulk evidence taken alone, that B7-H3 is *reduced* in PSMA-low tumours would not be an
argument against it: it is retained in 93% of them at a contrast close to PSMA's own, and
clinically active agents against it already exist [28]. STEAP1
remains attractive on the same logic and is already in clinical development with a T-cell engager
[29].

Two clinical implications follow. First, because the PSMA-low compartment is overwhelmingly AR-low
or neuroendocrine, a targeting strategy for it is largely a targeting strategy for AR-indifferent
disease and should be evaluated in that population. Second, because only 6 of 60 AR-positive,
non-neuroendocrine metastases were PSMA-low, the clinically discordant patient — AR-intact but
PSMA-PET-negative — is rare in transcriptomic cohorts and will require lesion-level,
imaging-anchored sampling to characterise. No public cohort pairs PSMA-PET with transcriptomes;
that is the single most useful dataset the field currently lacks.

The independent single-cell cohort of Weng et al. [35] sharpens two of these points and
complicates a third. It confirms, in a malignant compartment two hundred times larger than ours,
that FOLH1 is tumour-intrinsic and that the locus itself does not set expression — the two
premises our analysis rests on. It also shows how much the apparent biology of PSMA-low disease
depends on how tumour cells are grouped: the same 810 cells yield their result under a
between-group archetype design and ours under a within-cell design, so the two studies are not in
conflict about the data so much as about the question. The lesson generalises beyond this
disagreement. Winner-take-all assignment of cells to programmes creates mutually exclusive groups
whose contrasts are driven by whichever programme is largest, and in prostate cancer that is
always the androgen axis; and a signature that contains the gene being explained will appear to
explain it, whether the signature is a transcription-factor regulon, as in the analysis that
preceded this work, or an archetype module.

Where they and we genuinely differ is on what a target should be prioritised for. Their preference
for ROR1 follows from its evenness across tumour cell states; ours for B7-H3 follows from absolute
abundance and tumour-to-normal contrast. ROR1's median expression in SU2C is 0.81 FPKM, two orders
of magnitude below PSMA's, and it reaches a targetable level in 8.6% of metastases. For a
radioligand, where the delivered dose scales with the antigen actually present, that is
disqualifying however uniform the distribution. For a T-cell engager or a chimeric antigen
receptor, where occupancy rather than density governs the response, evenness may well matter more.
Both criteria are defensible; what is not defensible is applying one and reporting the other, and
the prioritisation offered here is explicitly for radioligand therapy. There is also a second,
independent problem with ROR1 that is not about abundance: on the tumour-epithelium versus
fibroblast contrast predicted from sequence alone, ROR1 falls on the fibroblast side, in the
company of uPAR and B7-H3 and apart from the four luminal antigens. Whatever the merits of
prioritising uniformity across tumour cell states, ROR1 appears to share the stromal liability
that is our own lead candidate's main weakness.

Our results are compatible with, and extend, prior work. Immunohistochemical series established
marked inter- and intrapatient PSMA heterogeneity across distant metastases [30]. Epigenetic
silencing accompanies PSMA loss and is reversible by HDAC inhibition [5], and lineage programmes
rewire extensively during progression [6,8]. The Theranostic Genome likewise observed FOLH1
down-regulation during CRPC-to-NEPC progression and nominated an alternative target [13]. Our
contribution is to separate the part of the PSMA-low transcriptome that is tumour-intrinsic and
reproducible from the much larger part that is not, and to apply therapeutic-suitability criteria
to the resulting candidate list rather than ranking it by effect size.

### Limitations

Bulk RNA is a proxy for an antigen-density question that is properly answered at the protein and
lesion level; we therefore treat the prioritisation as hypothesis-generating. Tumour composition is
adjusted for statistically rather than resolved by deconvolution. The tumour-to-normal contrast
metric compares FPKM with HPA nTPM and is interpretable only relative to PSMA's own contrast,
which is how it is reported. Immunohistochemical evidence is antibody-dependent and is used as
supporting evidence only. The validation cohort contributes 98 metastases from 55 patients, and
patient-level analysis reduces the validated programme further (36 genes at FDR<0.05), so the
251-gene programme should be read as a sample-level result with patient-level support rather than
as a fixed signature. Beltran is small and its NE-adjusted model is unstable, so it is used only
for the neuroendocrine comparison. DepMap and TCGA analyses are exploratory by design.

The single-cell work carries the sharpest limits. The malignant compartment is 810 cells from nine
patients, of which a single patient contributes 310; only six patients have enough malignant cells
to support a within-patient correlation; and the PSMA-low/PSMA-high contrast is four patients
against four, which cannot resolve a change in antigen positivity smaller than about 30 percentage
points. The two groups differ systematically in sequencing depth, so every comparison is
standardised within depth strata and none should be read as depth-free. Copy-number validation
supports the malignant-cell calls in four patients, weakly in three and not at all in two, and
results are reported with and without the unsupported samples. Deconvolution of the bulk cohorts
against a single-cell reference failed outright, assigning 86% of SU2C samples a malignant
fraction of exactly 1.00, and is reported here as a negative result rather than omitted. Taken
together, the single-cell analysis is capable of establishing which compartment a gene's
expression comes from — which is what it is used for, and where its results are robust — and is
not capable of resolving modest differences in antigen positivity between patient groups.

The rescreen has limits of its own, and they bear on how far its conclusion travels. The
metastatic measurement rests on 810 malignant cells from nine patients, all bone metastases;
liver and lymph-node metastases differ in stromal composition and could shift individual genes,
though the direction of the overall effect — normal tissue being permissive — does not depend on
site. It is RNA, not protein, and a gene may be transcribed in one compartment and presented on
another. Only 597 of 1,425 modelled surfaceome genes are detected often enough to be scored, so
the screen is silent on the rest, and genes expressed at low level on tumour cells are exactly the
ones most likely to be missed. The conclusion that nothing passes is therefore a statement about
the 597, not about the surfaceome entire.

The ranking framework has limits that bear on how it should be used. The frequency with which a
gene appears across the threshold grid measures how robustly it ranks under plausible parameter
choices; it is not a probability that the gene would work as a target, and nothing here estimates
such a probability. Topology and accessibility are taken from sequence-based annotation (SURFY,
UniProt) rather than from structures or binding data, so "a binder could reach this" is a
prediction. Vital-organ expression is bulk RNA from the Human Protein Atlas, which is a poor proxy
for the protein density that actually determines dose-limiting toxicity. And the reference-free
enrichment measure, robust though it is to cell-type grouping, patient and normalisation, is still
computed in nine bone-metastasis patients and says nothing about liver or lymph-node disease.

Finally, this paper is a critique of a selection rule and not a demonstration of a better one. We
show that two of the four published criteria do not measure what they are taken to measure, and we
propose a reference-free specificity measure and a ranked rather than gated report; we do not show
that a screen built this way would find a target that works, because that cannot be shown without
lesion-level data in PSMA-PET-negative metastases, which no public cohort provides. The candidate
ordering we report should be read as a statement about the measures, not as a nomination: B7-H3
illustrates the point rather than surviving it — nominated on bulk retention, contrast and protein
evidence, its tumour-cell specificity passes in normal tissue and fails in metastatic tissue, where
59% of its expression is stromal and endothelial, and an independent cohort reports it falling
along with PSMA in glycolytic and cycling tumour populations.

### Conclusions

Replacement antigens for PSMA-low prostate cancer have been nominated by a selection rule with
three weak points, and the weak points matter more than any individual candidate.

Differential expression in bulk metastatic biopsies is dominated by what else is in the biopsy:
three quarters of the apparent PSMA-low programme is composition and lineage, and the candidates
it produces include genes such as uPAR that are myeloid rather than tumour antigens. Tumour-cell
specificity scored against a normal-tissue atlas is permissive by construction, admitting three
quarters of the surfaceome and passing collagen I, because its uniform-expression baseline sits
below its own threshold. And treating the criteria as a pass-or-fail gate is unstable: a target
with an active clinical programme misses one threshold by 9%, and only a quarter of 420 threshold
combinations give no survivors at all.

Three changes follow, and together they are the contribution of this work. Report the criteria as
a ranking rather than a gate. Measure tumour-cell specificity with a reference-free quantity whose
null value does not depend on the atlas used — on which the luminal antigens sit near eightfold
and B7-H3 at 1.55. And state the structural and clinical evidence for each candidate separately,
rather than inferring it.

That third point is one we got wrong before correcting it, and the error is worth recording
because it is the kind a computational screen invites. An earlier version of this analysis
inferred accessibility from transmembrane-domain count and ectodomain length and concluded that
STEAP1, STEAP2 and CLDN3 could not carry a radioligand. All three have published binders; STEAP1
has been imaged in 19 patients at median SUVmax 20.6 despite six transmembrane domains; STEAP2's
epitope is mapped to its longest extracellular loop at 20.2 nM; CLDN3's is mapped to a 16-residue
loop. A structural proxy is not a substitute for the experiment, and short loops make binder
development harder rather than impossible.

What that correction reveals is more useful than what it replaced. Targetability, imaging and
therapeutic benefit are three different bars, and the distance between the second and third is
where target selection actually fails. STEAP1 clears imaging about as convincingly as an antigen
can — 16 of 17 biopsied lesions, SUVmax above 20, no significant toxicity — and its
antibody–drug conjugate produced only minor responses, with tumour uptake not correlating with
outcome. Every criterion in this paper, and every criterion in the work it criticises, is built on
expression. Expression can identify antigens that will image. It cannot distinguish an antigen
that will carry a therapeutic payload from one that will merely light up, and no refinement of the
transcriptomic criteria will close that gap.

---

## Data and code availability

All cohorts are public: TCGA-PRAD (UCSC Xena), cBioPortal `prad_su2c_2019` and `nepc_wcm_2016`,
GEO GSE126078 and GSE143791, DepMap 24Q4, Human Protein Atlas, PanglaoDB, SURFY, CSPA and
UniProt. The archetype module signatures of Weng et al. [35] were taken from their Supplementary
Data 8, published open access under CC BY; the primary sequencing data of that study are under
controlled access at the European Genome-phenome Archive (EGAS50000001312) and were not used. The
complete analysis code accompanies this manuscript and reproduces every figure and supplementary
table from the primary data.

## Use of AI tools

Generative AI tools were used for data processing, analysis code and language editing under direct
researcher design, specification and verification. All scientific content and conclusions were
reviewed and approved by the authors, who take full responsibility for the manuscript. The
analysis reported here was additionally re-executed from the primary data by an independent
implementation; a claim-by-claim replication record accompanies the supplementary material.

---

## References

1. Bakht MK, Beltran H. Biological determinants of PSMA expression, regulation and heterogeneity in prostate cancer. *Nat Rev Urol* 2024. doi:10.1038/s41585-024-00900-z
2. Sartor O, de Bono J, Chi KN, et al. Lutetium-177–PSMA-617 for metastatic castration-resistant prostate cancer. *N Engl J Med* 2021;385:1091–103. doi:10.1056/nejmoa2107322
3. Hofman MS, Emmett L, Sandhu S, et al. [177Lu]Lu-PSMA-617 versus cabazitaxel in patients with metastatic castration-resistant prostate cancer (TheraP). *Lancet* 2021;397:797–804. doi:10.1016/s0140-6736(21)00237-3
4. Morris MJ, Castellano D, Herrmann K, et al. 177Lu-PSMA-617 versus a change of androgen receptor pathway inhibitor therapy for taxane-naive patients with progressive metastatic castration-resistant prostate cancer (PSMAfore). *Lancet* 2024;404:1227–39. doi:10.1016/s0140-6736(24)01653-2
5. Sayar E, Patel RA, Coleman IM, et al. Reversible epigenetic alterations mediate PSMA expression heterogeneity in advanced metastatic prostate cancer. *JCI Insight* 2023. doi:10.1172/jci.insight.162907
6. Beltran H, Prandi D, Mosquera JM, et al. Divergent clonal evolution of castration-resistant neuroendocrine prostate cancer. *Nat Med* 2016;22:298–305. doi:10.1038/nm.4045
7. Bakht MK, Yamada Y, Ku SY, et al. Landscape of prostate-specific membrane antigen heterogeneity and regulation in AR-positive and AR-negative metastatic prostate cancer. *Nat Cancer* 2023. doi:10.1038/s43018-023-00539-6
8. Aggarwal R, Huang J, Alumkal JJ, et al. Clinical and genomic characterization of treatment-emergent small-cell neuroendocrine prostate cancer. *J Clin Oncol* 2018;36:2492–503. doi:10.1200/jco.2017.77.6880
9. de Kouchkovsky I, Zhang L, Huang J, et al. Clinical and molecular features of low prostate-specific membrane antigen expression in patients with mCRPC. *J Clin Oncol* 2022;40(6_suppl):167. doi:10.1200/jco.2022.40.6_suppl.167
10. McKay RR, Nazari SS, Elliott A, et al. Molecular and clinical correlates of high FOLH1 (PSMA) RNA expression in primary and metastatic prostate cancer. *Oncologist* 2025. doi:10.1093/oncolo/oyaf338
11. Mulati Y, Shen Q, Tian Y, et al. Characterizing PSMA heterogeneity in prostate cancer and identifying clinically actionable tumor-associated antigens in PSMA-negative cases. *Sci Rep* 2025. doi:10.1038/s41598-025-06393-z
12. Zaidi S, Park J, Chan JM, et al. Single-cell analysis of treatment-resistant prostate cancer: implications of cell state changes for cell surface antigen-targeted therapies. *Proc Natl Acad Sci USA* 2024. doi:10.1073/pnas.2322203121
13. Xu X, Jané P, Taelman V, et al. The Theranostic Genome. *Nat Commun* 2024;15:10904. doi:10.1038/s41467-024-55291-x
14. Abida W, Cyrta J, Heller G, et al. Genomic correlates of clinical outcome in advanced prostate cancer. *Proc Natl Acad Sci USA* 2019;116:11428–36. doi:10.1073/pnas.1902651116
15. Labrecque MP, Coleman IM, Brown LG, et al. Molecular profiling stratifies diverse phenotypes of treatment-refractory metastatic castration-resistant prostate cancer. *J Clin Invest* 2019;129:4492–505. doi:10.1172/jci128212
16. Cancer Genome Atlas Research Network. The molecular taxonomy of primary prostate cancer. *Cell* 2015;163:1011–25. doi:10.1016/j.cell.2015.10.025
17. Tsherniak A, Vazquez F, Montgomery PG, et al. Defining a cancer dependency map. *Cell* 2017;170:564–76. doi:10.1016/j.cell.2017.06.010
18. Uhlén M, Fagerberg L, Hallström BM, et al. Tissue-based map of the human proteome. *Science* 2015;347:1260419. doi:10.1126/science.1260419
19. Karlsson M, Zhang C, Méar L, et al. A single-cell type transcriptomics map of human tissues. *Sci Adv* 2021;7:eabh2169. doi:10.1126/sciadv.abh2169
20. Franzén O, Gan LM, Björkegren JLM. PanglaoDB: a web server for exploration of mouse and human single-cell RNA sequencing data. *Database* 2019;2019:baz046. doi:10.1093/database/baz046
21. Bausch-Fluck D, Goldmann U, Müller S, et al. The in silico human surfaceome. *Proc Natl Acad Sci USA* 2018;115:E10988–97. doi:10.1073/pnas.1808790115
22. Bausch-Fluck D, Hofmann A, Bock T, et al. A mass spectrometric-derived cell surface protein atlas. *PLoS One* 2015;10:e0121314. doi:10.1371/journal.pone.0121314
23. The UniProt Consortium. UniProt: the Universal Protein Knowledgebase in 2023. *Nucleic Acids Res* 2023;51:D523–31. doi:10.1093/nar/gkac1052
24. Badia-i-Mompel P, Vélez Santiago J, Braunger J, et al. decoupleR: ensemble of computational methods to infer biological activities from omics data. *Bioinform Adv* 2022;2:vbac016. doi:10.1093/bioadv/vbac016
25. Müller-Dott S, Tsirvouli E, Vázquez M, et al. Expanding the coverage of regulons from high-confidence prior knowledge for accurate estimation of transcription factor activities. *Nucleic Acids Res* 2023;51:10934–49. doi:10.1093/nar/gkad841
26. Zang X, Thompson RH, Al-Ahmadie HA, et al. B7-H3 and B7x are highly expressed in human prostate cancer and associated with disease spread and poor outcome. *Proc Natl Acad Sci USA* 2007;104:19458–63. doi:10.1073/pnas.0709802104
27. Yusuf M, et al. Prognostic role of B7-H3 (CD276) expression in initial biopsies of metastatic prostate cancer. *Onco* 2025;5:38. doi:10.3390/onco5030038
28. Johnson ML, et al. Ifinatamab deruxtecan, a B7-H3-directed antibody–drug conjugate, in patients with advanced solid tumours. *Lancet Oncol* 2026. doi:10.1016/s1470-2045(25)00733-8
29. Kelly WK, Danila DC, Lin CC, et al. Xaluritamig, a STEAP1 × CD3 XmAb 2+1 immune therapy for metastatic castration-resistant prostate cancer. *Cancer Discov* 2024;14:76–89. doi:10.1158/2159-8290.cd-23-0964
30. Mannweiler S, Amersdorfer P, Trajanoski S, et al. Heterogeneity of prostate-specific membrane antigen (PSMA) expression in prostate carcinoma with distant metastasis. *Pathol Oncol Res* 2009;15:167–72. doi:10.1007/s12253-008-9104-2
31. Fosbøl MØ, Kurbegovic S, Johannesen HH, et al. Urokinase-type plasminogen activator receptor (uPAR) PET/MRI of prostate cancer for noninvasive evaluation of aggressiveness. *J Nucl Med* 2021;62:354–9. doi:10.2967/jnumed.120.248120
32. Raychaudhuri R, Mo G, Tuchayi AM, et al. Genomic correlates of prostate-specific membrane antigen expression and response to 177Lu-PSMA-617. *JCO Precis Oncol* 2024;8:e2300634. doi:10.1200/PO.23.00634
33. Avsec Ž, Latysheva N, Cheng J, et al. Advancing regulatory variant effect prediction with AlphaGenome. *Nature* 2026. doi:10.1038/s41586-025-10014-0
34. Kfoury Y, Baryawno N, Severe N, et al. Human prostate cancer bone metastases have an actionable immunosuppressive microenvironment. *Cancer Cell* 2021;39:1464–78. doi:10.1016/j.ccell.2021.09.005
35. Weng S, Cain L, Comben A, et al. Recurrent intra-tumour heterogeneity is a hallmark of metastatic prostate cancer. *Nat Commun* 2026;17:7727. doi:10.1038/s41467-026-74334-z
36. Tirosh I, Izar B, Prakadan SM, et al. Dissecting the multicellular ecosystem of metastatic melanoma by single-cell RNA-seq. *Science* 2016;352:189–96. doi:10.1126/science.aad0501
37. Gayoso A, Mottram A, Karollus A, et al. AlphaGenome 2 predicts regulatory activity and variant effects across cell states. Preprint at *bioRxiv* 2026;2026.11.11.765857. doi:10.64898/2026.11.11.765857
38. O'Donoghue JA, Danila DC, Pandit-Taskar N, et al. Pharmacokinetics and biodistribution of a [89Zr]Zr-DFO-MSTP2109A anti-STEAP1 antibody in metastatic castration-resistant prostate cancer patients. *J Nucl Med* 2019;60:1517–23. doi:10.2967/jnumed.118.225185
39. Zanvit P, van Dyk D, Fazenbaker C, et al. Antitumor activity of AZD0754, a dnTGFβRII-armored, STEAP2-targeted CAR-T cell therapy, in prostate cancer. *J Clin Invest* 2023;133:e169655. doi:10.1172/JCI169655
40. Yang H, Park H, Lee YJ, et al. Development of human monoclonal antibody for claudin-3 overexpressing carcinoma targeting. *Biomolecules* 2019;10:51. doi:10.3390/biom10010051

---

## Figure legends

![Figure 1](../figures/fig1_psma_low_phenotype.png)

**Figure 1. Defining the PSMA-low phenotype in metastatic disease.**
(a) FOLH1 is continuously distributed in SU2C mCRPC; quartile boundaries are marked. All cut-offs
tested agree with the continuous model. (b) Absolute Spearman correlation of FOLH1 with lineage
scores and tumour-composition compartments. (c) Number of genes associated with FOLH1 under the
three nested models; labels give the genes lost at each adjustment. (d) Hallmark normalised
enrichment scores before and after full adjustment; EMT, inflammatory response and hypoxia reverse
sign.

![Figure 2](../figures/fig2_independent_validation.png)

**Figure 2. Independent validation in metastatic cohorts.**
(a) FOLH1 by published molecular phenotype in GSE126078; the dashed line is the cohort's first
quartile. (b) Effect sizes in SU2C against patient-level effect sizes in GSE126078; reproduced
genes highlighted. (c) Attrition from 715 adjusted, cross-cohort-testable associations to the 114
genes reproducing in GSE126078 at both sample and patient level and in Beltran adenocarcinoma.
(d) Hallmark enrichment across the four cohorts.

![Figure 3](../figures/fig3_target_prioritisation.png)

**Figure 3. Which surface targets could cover PSMA-low disease.**
(a) Surfaceome genes by state, with the subset still expressed in ≥50% of PSMA-low tumours.
(b) Abundance in PSMA-low tumours against tumour-to-normal contrast relative to PSMA's own;
dashed lines mark the pre-specified thresholds. (c) The four suitability criteria applied to
established and newly nominated targets, with the assigned tier.

![Figure 4](../figures/fig4_exploratory.png)

**Figure 4. Exploratory dependencies and primary versus metastatic disease.**
(a) Dependency rank of the selenocysteine/thioredoxin axis when DepMap is scored with a
discovery-only signature versus the cross-cohort-validated programme. (b) Leading dependencies of
programme-high models. (c) Effect sizes in primary (TCGA) versus metastatic (SU2C) disease.

![Figure 5](../figures/fig5_singlecell_validation.png)

**Figure 5. Single-cell validation and the rule test.**
(a) Share of each target's total expression contributed by each compartment across 16,890 cells
from nine bone metastases; blue figures give the malignant share. (b) Rank-biserial correlation
for each programme between PSMA-low and PSMA-high patients, computed on all cells (bulk-like)
and on malignant cells only. (c) Percentage of malignant cells expressing each target in
PSMA-low versus PSMA-high patients. (d) Tumour-to-normal contrast against enrichment for eight
surface targets with prostate-cancer trial read-outs.

![Figure 6](../figures/fig6_alphagenome.png)

**Figure 6. Sequence-level analysis at the FOLH1 locus.**
(a) Predicted effect on FOLH1 expression of every alternative allele at the cg25346915 cytosine
and at the four flanking bases; all three substitutions at that cytosine abolish the CpG, but only
C>T has a substantial effect. (b) 4-bp tiling scan across the nominated gene-body element, with
the range of a matched peak-free control region shaded.

## Supplementary tables

S1 discovery nested models (all genes) · S2 cut-off sensitivity · S3 Hallmark GSEA under the three
models · S4 cross-cohort gene-level effects · S5 the 251-gene validated programme · S6 GSE126078
models · S7 Beltran models (composition-adjusted and within-adenocarcinoma) · S8 AR-positive /
NE-negative subgroup · S9 full surfaceome table · S10 target prioritisation with criteria and
tiers · S11 protein-level immunohistochemistry evidence · S12 DepMap dependencies of the validated
programme · S13 TCGA primary-tumour models · S14 programme concordance across cohorts · S15 SU2C
covariates · S16a–c AlphaGenome variant effects, allele specificity and predicted DNase peaks ·
S17a–d AlphaGenome tiling scan, matched control region, contact maps and nominated target loci ·
S18 claim-by-claim replication record of the previous version · S19 curated clinical labels and
the rule test · S20 single-cell cell-type assignments and programme scores · S21 target
expression by cell type · S22 retention in malignant cells · S23 programme tests in malignant
versus all cells · S24 copy-number validation of the single-cell cell-type assignments, with
per-cell scores, per-patient AUCs, per-arm deviations and the compartment shares recomputed in the
validated subset · S25 sequencing depth by patient and
depth-standardised antigen positivity · S26 antigen retention bounds from the exact permutation
test, with per-patient positivity · S27 reconciliation with Weng et al., comprising both study
designs run on the same cells, their archetype signatures scored here, and the FOLH1-removed
leakage control · S28 ROR1 scored against the four suitability criteria · S29 the FOLH1 locus
under AlphaGenome 2 by cell type · S30 window ranks of the nominated element by cell type and
assay · S31 CpG variant effects on predicted expression and methylation · S32 cross-target
cell-type preference predicted from sequence, against the observed single-cell compartment shares
· S33 expression conditioning per patient, with the sample-quality covariates that explain it ·
S34 the surfaceome rescreen: per-gene malignant share in metastatic tissue, scoreability, and the
normal-versus-metastatic comparison of the specificity criterion · S35 predicted transcription-
factor binding at the FOLH1 element, promoter and background region, by cell type · S36 the
equivalent-specificity measures, the 420-combination threshold grid and protein evidence for the
recurring candidates · S37 the seven variants of the reference-free enrichment measure and its
leave-one-patient-out stability · S38 candidate characterisation: topology, ectodomain
accessibility, surface-proteomics evidence, protein staining and vital-organ expression. ·
S39 documented accessibility evidence, separating binder availability, imaging in humans and
therapeutic outcome. S19b gives the rule test
under three label scenarios with leave-one-out sensitivity.
