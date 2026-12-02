"""
p10_01 -- replace the predicted "can a binder reach it" criterion with documented evidence.

The fifth criterion as implemented in v3.1 inferred accessibility from transmembrane-domain count
and ectodomain length, and concluded that STEAP1, STEAP2 and CLDN3 could not carry a radioligand.
That inference is refuted by published experiment and the criterion is rebuilt here.

  * STEAP1 is a six-transmembrane protein and has been imaged in 19 men with mCRPC using
    89Zr-DFO-MSTP2109A, a humanized IgG1 against STEAP1. Sixteen of 17 biopsied lesions were
    imaging-positive, median SUVmax 20.6 in bone and 16.8 in soft tissue, with no significant
    toxicity (O'Donoghue et al., J Nucl Med 2019;60:1517-23).
  * STEAP2's epitope has been mapped: "The 40A3 IgG showed a distinct preference by FACS for
    STEAP2 ECD2, the longest of the 3 extracellular loops", affinity 20.2 nM, and the derived
    CAR-T produced complete responses in vivo (Zanvit et al., J Clin Invest 2023;133:e169655).
  * CLDN3's second extracellular loop is 16 residues (aa 144-159) and a conformational human IgG1
    against it exists, with xenograft biodistribution shown (Yang et al., Biomolecules 2019;10:51).

A second error compounded the first. UniProt annotates STEAP1 and STEAP2 at BOTH endosome membrane
AND cell membrane, the latter with experimental evidence codes; v3.1 read only the first clause of
a truncated string and reported them as endosomal.

Short loops and multi-pass topology therefore make binder development HARDER, not impossible --
which is what the CLDN3 authors themselves say: "It is difficult to produce antibodies against
CLDNs because extracellular loops are so short that they show low immunogenicity."

The criterion is replaced by a documented-evidence ladder, and targetability is separated from
imaging success and from therapeutic success, because STEAP1 shows these are three different bars.

Evidence levels, fixed before the table was filled:
  E0  no binder reported against the extracellular face
  E1  binder reported, epitope not mapped
  E2  binder with the epitope mapped to a named extracellular loop or domain
  E3  tumour localisation demonstrated in vivo in animals
  E4  tumour localisation demonstrated in vivo in humans
  E5  therapeutic benefit demonstrated in humans

Evidence is curated from primary sources read for this analysis and cited inline. Topology and
ectodomain length are retained as a DIFFICULTY annotation, not as a gate.

Standard library + pandas.
"""
import json
import os

import pandas as pd

OUT = os.environ.get("PSMA_OUT", "results")

# curated from primary sources; each row carries its citation
EV = {
    "FOLH1": dict(level=5, binder="PSMA-617, PSMA-11 and others (small-molecule ligands)",
                  epitope="extracellular glutamate-carboxypeptidase domain",
                  imaging_human="yes, PSMA-PET is standard of care",
                  therapy="approved: 177Lu-PSMA-617 improves overall survival in mCRPC",
                  source="Sartor 2021 NEJM; Hofman 2021 Lancet"),
    "STEAP1": dict(level=4, binder="MSTP2109A, humanized IgG1",
                   epitope="not mapped in the cited report",
                   imaging_human="yes: 19 mCRPC patients, 16/17 biopsied lesions positive, "
                                 "median SUVmax 20.6 bone / 16.8 soft tissue, no significant toxicity",
                   therapy="DSTP3086S (MMAE ADC on the same antibody): only minor responses, and "
                           "SUVmax did not correlate with outcome. Xaluritamig (STEAP1xCD3 T-cell "
                           "engager) in mCRPC trials",
                   source="O'Donoghue 2019 J Nucl Med 60:1517; Kelly 2024 Cancer Discov"),
    "STEAP2": dict(level=3, binder="40A3 IgG / AZD0754 CAR-T (scFv)",
                   epitope="ECD2, the longest of the three extracellular loops; affinity 20.2 nM",
                   imaging_human="no",
                   therapy="preclinical only: complete responses in C4-2-TGFb model, "
                           "dose-dependent regression across 6 PDX models",
                   source="Zanvit 2023 J Clin Invest 133:e169655"),
    "CLDN3": dict(level=3, binder="h4G3, human IgG1 from phage display; conformational",
                  epitope="ECL2, aa 144-159 (16 residues)",
                  imaging_human="no; optical biodistribution in OVCAR-3 and T47D xenografts",
                  therapy="ADCC in vitro; in vivo anti-tumour efficacy NOT observed, and the "
                          "authors note prior anti-CLDN3 antibodies also showed none",
                  source="Yang 2019 Biomolecules 10:51"),
    "CD276": dict(level=5, binder="enoblituzumab, ifinatamab deruxtecan and others",
                  epitope="extracellular IgV/IgC domains",
                  imaging_human="131I/177Lu-omburtamab tested",
                  therapy="ifinatamab deruxtecan active in advanced solid tumours",
                  source="Johnson 2026 Lancet Oncol"),
    "PTPRF": dict(level=0, binder="none found for prostate radioligand therapy",
                  epitope="n/a", imaging_human="no", therapy="none found",
                  source="literature search, this work"),
    "PODXL2": dict(level=0, binder="none found for prostate radioligand therapy",
                   epitope="n/a", imaging_human="no", therapy="none found",
                   source="literature search, this work"),
    "SYT7": dict(level=0, binder="none found for prostate radioligand therapy",
                 epitope="n/a", imaging_human="no", therapy="none found",
                 source="literature search, this work"),
    "MARVELD2": dict(level=0, binder="none found for prostate radioligand therapy",
                     epitope="n/a", imaging_human="no", therapy="none found",
                     source="literature search, this work"),
}

# corrected structural annotation: UniProt subcellular strings read in full
TOPO = {
    "FOLH1":    dict(tm=1, loc="cell membrane (single-pass type II)", ecd_aa=707),
    "STEAP1":   dict(tm=6, loc="cell membrane AND endosome membrane (both experimentally evidenced)",
                     ecd_aa=None),
    "STEAP2":   dict(tm=6, loc="cell membrane AND endosome membrane (both experimentally evidenced)",
                     ecd_aa=None),
    "CLDN3":    dict(tm=4, loc="cell membrane and tight junction", ecd_aa=None),
    "MARVELD2": dict(tm=6, loc="cell membrane and tight junction", ecd_aa=None),
    "SYT7":     dict(tm=1, loc="cell membrane, also vesicle and lysosome membranes", ecd_aa=None),
    "PTPRF":    dict(tm=1, loc="cell membrane", ecd_aa=1232),
    "PODXL2":   dict(tm=1, loc="cell membrane", ecd_aa=466),
    "CD276":    dict(tm=1, loc="cell membrane", ecd_aa=437),
}

D = pd.read_csv(f"{OUT}/p8_equivalent_specificity.csv", index_col=0)
T = pd.read_csv(f"{OUT}/p6_rescreen_full.csv", index_col=0)
C = pd.read_csv(f"{OUT}/p9_candidate_characterisation.csv", index_col=0)

rows = []
for g, e in EV.items():
    t = TOPO.get(g, {})
    rows.append(dict(
        gene=g,
        evidence_level=e["level"],
        binder=e["binder"], epitope=e["epitope"],
        imaging_in_humans=e["imaging_human"], therapeutic_outcome=e["therapy"],
        source=e["source"],
        tm_domains=t.get("tm"), localisation=t.get("loc"), ectodomain_aa=t.get("ecd_aa"),
        malignant_enrichment=round(float(D.loc[g, "D_intrinsic_fold_malignant"]), 2)
        if g in D.index else None,
        contrast_vs_PSMA=round(float(T.loc[g, "contrast_vs_PSMA_benchmark"]), 2)
        if g in T.index else None,
        vital_organ_max=round(float(C.loc[g, "max_vital_nTPM"]), 1)
        if g in C.index and pd.notna(C.loc[g, "max_vital_nTPM"]) else None,
    ))

R = pd.DataFrame(rows).set_index("gene").sort_values("evidence_level", ascending=False)
R.to_csv(f"{OUT}/p10_accessibility_evidence.csv")

pd.set_option("display.width", 260); pd.set_option("display.max_colwidth", 60)
print("=== documented accessibility, separated from imaging and from therapy ===")
print(R[["evidence_level", "tm_domains", "epitope", "imaging_in_humans",
         "malignant_enrichment", "contrast_vs_PSMA", "vital_organ_max"]].to_string())

print("\n=== the three bars are not the same bar ===")
for g in ["FOLH1", "STEAP1", "STEAP2", "CLDN3", "CD276"]:
    r = R.loc[g]
    print(f"\n  {g}  (E{r['evidence_level']}, {r['tm_domains']} TM)")
    print(f"    targetable : {r['binder']}")
    print(f"    epitope    : {r['epitope']}")
    print(f"    imaging    : {r['imaging_in_humans']}")
    print(f"    therapy    : {r['therapeutic_outcome']}")

print("\n=== what v3.1 got wrong ===")
print("  v3.1 called STEAP1 and STEAP2 endosomal six-pass proteins without an accessible")
print("  ectodomain, and CLDN3 untargetable on 49- and 22-residue loops. All three have")
print("  published binders; STEAP1 has human imaging with SUVmax above 20; STEAP2's epitope is")
print("  mapped to its longest extracellular loop; CLDN3's is mapped to a 16-residue ECL2.")
print("  Topology is a difficulty parameter, not a disqualifier.")

json.dump(R.to_dict("index"), open(f"{OUT}/p10_01_results.json", "w"), indent=1, default=str)
print("\nsaved p10 step 1")
