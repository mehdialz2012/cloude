# Review of "Antigen coverage in metastatic prostate cancer with low tissue PSMA"
### Integrated secondary research study, 3 December 2026 (16 pp.)

Findings are ordered by severity. Each gives the location, the problem, the evidence,
and the required change. Items marked **[BLOCKING]** must be fixed before the manuscript
is sent to a reviewer; the claim as written is refuted by the underlying data.

---

## A. Refuted claims

### A1. **[BLOCKING]** The STEAP2 nomination does not survive a depth-matched analysis

**Where.** Abstract, Results ("Cellular origin and incremental detection of STEAP2", p. 6),
Table 1, and Conclusion ("STEAP2 merits a direct membrane-binding measurement in the
residual malignant population").

**The claim.** Among tumour cells with no detected `FOLH1`, `STEAP1` or `CD276`, 25/220
(11.4%, depositor labels) or 24/447 (5.4%, marker labels) carry detectable `STEAP2` RNA,
and this nominates STEAP2 as incremental coverage of the residual malignant population.

**The problem.** The denominator is defined by *non-detection*, and non-detection in
droplet scRNA-seq is overwhelmingly a function of library depth. The manuscript states
this confound itself (Table 1 legend: 96/147 in the shallowest quartile versus 14/146 in
the deepest — a 6.8-fold difference) and then does not propagate it into the inference.

**Evidence.** Detection of `STEAP2` compared between triple-negative and marker-positive
malignant cells **within the same library-depth stratum** (GSE143791, 810 marker-labelled
malignant cells):

| genes/cell | triple-negative | marker-positive |
|---|---|---|
| 750–1,000   | 5/128 = **3.9%**  | 7/42 = 16.7%    |
| 1,000–1,500 | 4/112 = **3.6%**  | 26/66 = 39.4%   |
| 1,500–2,500 | 9/64 = **14.1%**  | 59/102 = 57.8%  |
| ≥2,500      | 1/25 = **4.0%**   | 120/136 = 88.2% |

In every stratum `STEAP2` is detected *less* often in triple-negative cells than in
marker-positive cells sequenced to the same depth. The triple-negative compartment is
therefore not a population that STEAP2 covers; it is a population in which detection of
everything, STEAP2 included, fails. The unadjusted 5.4%/11.4% is the residue of a general
detection deficit, not evidence of a compensating antigen.

At a defensible depth floor (≥2,000 genes/cell) **4** STEAP2-positive triple-negative
malignant cells remain in the entire dataset.

**Required change.** Remove the STEAP2 nomination from the Abstract and the Conclusion.
If the observation is retained in Results, it must be reported as depth-confounded and
accompanied by the depth-matched table above, with the explicit statement that the
comparison runs in the opposite direction to the nomination.

**Reproduction.** From `S20_singlecell_cells.csv.gz`: restrict to
`cell_type == "malignant_epithelial"`; define triple-negative as
`expr_FOLH1 == 0 & expr_CD276 == 0 & expr_STEAP1 == 0`; stratify on `n_genes`; compare
`expr_STEAP2 > 0` rates between the two groups within strata.

---

### A2. **[BLOCKING]** "pathologist-confirmed triple-negative malignant cells" is wrong twice, and self-contradictory

**Where.** p. 6, final paragraph.

**The problem.** (i) The cells are annotated from transcriptomes by the depositors, not
confirmed by a pathologist on tissue. (ii) "Triple-negative" asserts absence, but the
measurement is non-detection. The manuscript states the correct position two sentences
earlier — *"A zero UMI count gives no membrane-negative call"* — and then contradicts it
in the same paragraph.

**Required change.** Replace throughout with a term that names the measurement, e.g.
"cells with no detected transcript for the three baseline antigens". Delete
"pathologist-confirmed".

---

### A3. Selective promotion of the more favourable label set into the Abstract

**Where.** Abstract versus Table 1.

**The problem.** Table 1 gives three analyses of the *same barcodes* under different
labelling and filtering: 11.4%, 10.5% and 5.4%. The Abstract reports only 11.4%. A
two-fold spread driven purely by a labelling choice is a result about label sensitivity,
and reporting the top of the range as the headline is not neutral.

**Required change.** Report the range in the Abstract, or report the marker-label result
with the depositor-label result as sensitivity — not the reverse.

---

## B. Overreach relative to the evidence

This manuscript is more therapeutically forward-leaning than the predecessor it merges,
which is the opposite of what the standing reviewer criticism asked for.

### B1. Therapeutic nomination on four depth-adequate cells
Abstract Conclusions: *"STEAP2 merits a direct membrane-binding measurement in the
residual malignant population."* See A1. Remove.

### B2. Table 4 column "Implication for a new lesion"
The column converts observations into clinical instructions ("Measure DLL3 in this
phenotype", "Measure drug-specific accessible protein"). Rename to something that does
not carry a clinical directive, e.g. "What the observation does and does not constrain".

### B3. The delivery hypothesis and the four-step trial design
p. 12 (bolded hypothesis) and p. 13 ("Proposed validation in the same lesion"). A
prospective design is a separate output. Including it here expands scope in a paper whose
reviewer criticism was that conclusions outran the evidence. Move to a protocol
supplement, or cut.

### B4. ρ = 0.70 reported in the Abstract without its sample size
p. 1 and Table 5. The continuous-ATAC correlation rests on **10 lines / 8 founder
families**. The Abstract must carry n alongside ρ, or drop ρ and report only the
discordance with the peak-rank result (−0.01).

---

## C. Omissions from the predecessor manuscript that must be restored

### C1. The E0–E5 accessibility-evidence ladder is absent
Supplementary table `S39_accessibility_evidence.csv`. It was the instrument that
distinguished documented binding from documented imaging from documented benefit. Without
it the manuscript asserts those distinctions in prose without a scored basis.

### C2. The explicit retraction of the topology-to-targetability inference is absent
The predecessor withdrew, in terms, the inference from transmembrane count and ectodomain
length to untargetability (refuted by O'Donoghue 2019, Zanvit 2023, Yang 2019). The
correction is now invisible. A reviewer who raised it will not be able to see that it was
addressed.

### C3. "Targetability ≠ imaging success ≠ therapeutic benefit" is no longer the spine
It survives diffusely (p. 10, p. 12). It was the organising claim and should be stated
once, early, and carried.

### C4. The depth confound is reported as a caveat, not as a finding
That transcript-level co-negativity is not measurable in public scRNA-seq is itself a
methodological result, and it is directly on the thesis: the selection criteria are built
on expression, and expression cannot measure this. Promote it.

### C5. Provenance and authorship are under-specified
*"Software and AI assistance supported data extraction, coding and drafting"* is too thin
for a manuscript merging two independently produced AI-assisted analyses. State which
analysis came from which package, how each was verified, and who takes authorship
responsibility for each.

---

## D. Correct, and to be kept

### D1. The permutation-test correction is right, and the predecessor was wrong
p. 5: *"The supplied code assigned P = 1 to the inverted result; the corrected permutation
distribution is included."* This is correct. The predecessor's
`p3_04b_rule_sensitivity.py` used `if a >= obs or a <= 1 - obs`, which for `obs = 0.0`
admits every arrangement and returns p = 1. The correct two-sided criterion is
`|a − 0.5| >= |obs − 0.5|`, giving **p = 2/56 = 0.0357**, as stated. The bug affected only
inverted (AUC < 0.5) results; every AUC above 0.5 was unaffected. It is being fixed in the
predecessor's supplementary table `S19b`.

### D2. The intensity-dependence result is the strongest material in the merged paper
28.4% at any stain rising to 53.3–75.9% at moderate, and the B7-H3 decomposition (27.5
points at any intensity, 4.0–14.4 at moderate or strong). Keep, and consider leading with
it.

### D3. The stromal correction is correctly incorporated
13.74% of pooled CD276 signal from malignant labels versus 59.36% from fibroblast/MSC and
endothelial labels, held correctly distinct from the 14.32% detection fraction. Both
reproduce exactly against the source data.

### D4. The restoration section is honestly reported
21 paired biopsies, 12 up / 9 down, median +0.32 log2[TPM+1], 95% CI −1.45 to +0.77; and
4 of 8 same-lesion pairs increased, sign-test p = 1.0. Verified against the supplied
`enza_summary.csv`. No change needed.
