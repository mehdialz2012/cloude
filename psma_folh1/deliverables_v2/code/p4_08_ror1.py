"""
p4_08 -- score ROR1 against our four suitability criteria.

Weng et al. (Nat Commun 2026;17:7727) nominate ROR1 over PSMA, B7-H3 and STEAP1/2 because it is
expressed at "medium levels" across their Glycolysis, Cycling and NE2 archetypes, i.e. it is more
uniform across tumour cell states: "suggesting that targeting of ROR1 would be more effective
across a broader range of tumours".

ROR1 never entered our screen. It is in our 3,702-gene surfaceome universe as a confident
membrane protein on all three sources (SURFY, CSPA high-confidence, UniProt curated cell membrane
with a transmembrane helix), but it was removed by the pre-specified abundance filter applied
before modelling -- median FPKM >= 1 across SU2C -- which it fails.

This script scores it on the same four criteria as the 36 shortlisted targets so the exclusion can
be stated with numbers rather than as a procedural accident. Nothing here was chosen after seeing
the answer: the thresholds are the ones fixed in p2_03/p2_03b.
"""
import json
import os
import re
import time

import numpy as np
import pandas as pd

OUT = "results"
DATA = os.environ.get("PSMA_DATA",
                      "/tmp/claude-0/-home-user-cloude/"
                      "a7bfcead-6f81-5243-ba6f-8839a5b9ecee/scratchpad/repl/data")
CACHE = f"{DATA}/hpa_xml"
POS = 2.0          # log2(FPKM+1) >= 2, the antigen-positivity threshold used throughout
LEVELS = {"not detected": 0, "low": 1, "medium": 2, "high": 3}
DOSE_LIMITING = ["salivary gland", "kidney", "liver", "bone marrow", "lacrimal gland",
                 "parotid gland", "submandibular gland"]
VITAL = ['heart muscle', 'liver', 'kidney', 'lung', 'bone marrow', 'salivary gland', 'pancreas',
         'small intestine', 'colon', 'cerebral cortex', 'cerebellum', 'basal ganglia',
         'hippocampal formation', 'midbrain', 'spinal cord', 'hypothalamus', 'amygdala',
         'retina', 'spleen', 'stomach 1', 'stomach', 'esophagus', 'duodenum', 'rectum',
         'thyroid gland', 'parathyroid gland', 'adrenal gland', 'urinary bladder']
GENES = ["ROR1", "FOLH1", "CD276"]       # ROR1 plus two reference points

# ------------------------------------------------------------------ SU2C abundance
su = pd.read_csv(f"{DATA}/su2c_data_mrna_seq_fpkm_polya.txt", sep="\t", index_col=0,
                 low_memory=False)
su = su[[c for c in su.columns if c != "Entrez_Gene_Id"]].apply(pd.to_numeric, errors="coerce")
su = su[~su.index.duplicated(keep="first")]
L2 = np.log2(su + 1)
f = L2.loc["FOLH1"]
low = f[f <= f.quantile(.25)].index
high = f[f >= f.quantile(.75)].index
print(f"[0] SU2C: {su.shape[1]} samples; {len(low)} PSMA-low, {len(high)} PSMA-high")

# ------------------------------------------------------------------ HPA normal tissue
hpa = pd.read_csv(f"{DATA}/rna_tissue_consensus.tsv", sep="\t")
hpa.columns = ["gid", "gene", "tissue", "ntpm"]
hpa["tl"] = hpa["tissue"].str.lower()
vital = hpa[hpa["tl"].isin(VITAL)].groupby("gene")["ntpm"].max()
worst = hpa[hpa["tl"].isin(VITAL)].sort_values("ntpm").groupby("gene").last()["tissue"]

# ------------------------------------------------------------------ HPA single cell
sc = pd.read_csv(f"{DATA}/rna_single_cell_type.tsv", sep="\t")
sc.columns = ["gid", "gene", "cell_type", "ncpm"]
# exactly the compartment definitions used in p2_03, so the fraction is comparable
IMM = ['macrophage', 'monocyte', 'granulocyte', 'neutrophil', 't-cell', 'b-cell', 'nk-',
       'dendritic', 'kupffer', 'microglial', 'langerhans', 'plasma cell', 'erythroid',
       'hofbauer', 'mast']
STR = ['fibroblast', 'endothelial', 'smooth muscle', 'peritubular', 'mesenchy', 'pericyte',
       'adipocyte']
sc["ct"] = sc["cell_type"].str.lower()
sc["is_imm"] = sc["ct"].str.contains("|".join(IMM))
sc["is_str"] = sc["ct"].str.contains("|".join(STR))
gcol, vcol = "gene", "ncpm"

# ------------------------------------------------------------------ HPA protein IHC
hpa_full = pd.read_csv(f"{DATA}/proteinatlas.tsv", sep="\t", low_memory=False)
g2e = hpa_full.set_index("Gene")["Ensembl"].to_dict()


def fetch(gene):
    ens = g2e.get(gene)
    if not ens:
        return None
    p = f"{CACHE}/{ens}.xml"
    if os.path.exists(p) and os.path.getsize(p) > 1000:
        return open(p, encoding="utf8", errors="ignore").read()
    try:
        import requests
    except ImportError:
        return None
    for _ in range(4):
        try:
            r = requests.get(f"https://www.proteinatlas.org/{ens}.xml", timeout=180)
            if r.status_code == 200 and len(r.content) > 1000:
                open(p, "wb").write(r.content)
                return r.text
        except Exception:
            pass
        time.sleep(5)
    return None


def parse(xml):
    normal, cancer = {}, []
    for block in re.finditer(r'<tissueExpression[^>]*assayType="tissue"[^>]*>(.*?)</tissueExpression>',
                             xml, re.S):
        for d in re.finditer(r"<data>(.*?)</data>", block.group(1), re.S):
            b = d.group(1)
            tis = re.findall(r"<tissue[^>]*>([^<]*)</tissue>", b)
            lv = re.findall(r'<level type="expression"[^>]*>([^<]*)</level>', b)
            for t in tis:
                vals = [LEVELS.get(x.lower(), np.nan) for x in lv]
                vals = [v for v in vals if not np.isnan(v)]
                if vals:
                    normal[t.lower()] = max(normal.get(t.lower(), 0), max(vals))
    for block in re.finditer(r'<tissueExpression[^>]*assayType="cancer"[^>]*>(.*?)</tissueExpression>',
                             xml, re.S):
        for d in re.finditer(r"<data>(.*?)</data>", block.group(1), re.S):
            b = d.group(1)
            tis = re.findall(r"<tissue[^>]*>([^<]*)</tissue>", b)
            if not any("prostate" in t.lower() for t in tis):
                continue
            for pt in re.finditer(r"<patient>(.*?)</patient>", b, re.S):
                lv = re.search(r'<level type="staining"[^>]*>([^<]*)</level>', pt.group(1))
                if lv:
                    cancer.append(lv.group(1).lower())
    return normal, cancer


rows = []
for g in GENES:
    if g not in L2.index:
        print(f"[!] {g} not in SU2C"); continue
    lowv, highv = L2.loc[g, low], L2.loc[g, high]
    med_fpkm = float(su.loc[g].median())
    r = dict(gene=g,
             su2c_median_fpkm=med_fpkm,
             passes_expression_prefilter=med_fpkm >= 1.0,
             su2c_low_median=float(lowv.median()),
             su2c_high_median=float(highv.median()),
             su2c_low_pos_frac=float((lowv >= POS).mean()),
             frac_all_samples_ge_3fpkm=float((su.loc[g] >= 3).mean()),
             max_vital_nTPM=float(vital.get(g, np.nan)),
             worst_organ=worst.get(g))
    r["contrast_low"] = r["su2c_low_median"] - np.log2(r["max_vital_nTPM"] + 1)
    s = sc[sc[gcol] == g]
    tot = s[vcol].sum()
    r["frac_nontumour_sc"] = float((s.loc[s.is_imm, vcol].sum()
                                    + s.loc[s.is_str, vcol].sum()) / tot) if tot > 0 else np.nan
    xml = fetch(g)
    if xml:
        normal, cancer = parse(xml)
        r["ihc_prostate_cancer_n"] = len(cancer)
        r["ihc_pca_frac_positive"] = (float(np.mean([c != "not detected" for c in cancer]))
                                      if cancer else np.nan)
        r["ihc_pca_frac_medium_high"] = (float(np.mean([c in ("medium", "high") for c in cancer]))
                                         if cancer else np.nan)
        dl = [normal[t] for t in DOSE_LIMITING if t in normal]
        r["ihc_dose_limiting_max"] = float(max(dl)) if dl else np.nan
    else:
        r["ihc_prostate_cancer_n"] = 0
        for k in ["ihc_pca_frac_positive", "ihc_pca_frac_medium_high", "ihc_dose_limiting_max"]:
            r[k] = np.nan
        print(f"[!] {g}: no HPA XML available (not cached, and no network fetch)")
    rows.append(r)

T = pd.DataFrame(rows).set_index("gene")
bench = float(T.loc["FOLH1", "su2c_high_median"] - np.log2(T.loc["FOLH1", "max_vital_nTPM"] + 1))
T["contrast_vs_PSMA_benchmark"] = T["contrast_low"] - bench
T["pass_abundance"] = T["su2c_low_pos_frac"] >= 0.5
T["pass_selectivity"] = T["contrast_vs_PSMA_benchmark"] > -2.0
T["pass_specificity"] = T["frac_nontumour_sc"] < 0.25
T["pass_protein"] = T["ihc_pca_frac_positive"] >= 0.5
CRIT = ["pass_abundance", "pass_selectivity", "pass_specificity", "pass_protein"]
T["n_criteria"] = T[CRIT].sum(axis=1)

print(f"\n[benchmark] PSMA's own contrast in PSMA-high disease = {bench:+.2f} log2\n")
cols = ["su2c_median_fpkm", "passes_expression_prefilter", "su2c_low_median",
        "su2c_low_pos_frac", "frac_all_samples_ge_3fpkm", "max_vital_nTPM", "contrast_low",
        "contrast_vs_PSMA_benchmark", "frac_nontumour_sc", "ihc_prostate_cancer_n",
        "ihc_pca_frac_positive"] + CRIT + ["n_criteria"]
print(T[cols].T.to_string())

r = T.loc["ROR1"]
print(f"\n--- ROR1 verdict ---")
print(f"  median {r['su2c_median_fpkm']:.3f} FPKM in SU2C, below the >=1.0 prefilter, so it was")
print(f"  never modelled. Scored post hoc it meets {int(r['n_criteria'])} of 4 criteria.")
print(f"  Expressed at a targetable level (>=3 FPKM) in "
      f"{100*r['frac_all_samples_ge_3fpkm']:.1f}% of SU2C metastases, and in "
      f"{100*r['su2c_low_pos_frac']:.1f}% of PSMA-low tumours, against "
      f"{100*T.loc['FOLH1','su2c_low_pos_frac']:.1f}% for FOLH1 and "
      f"{100*T.loc['CD276','su2c_low_pos_frac']:.1f}% for CD276.")

json.dump({"benchmark_psma_contrast": bench,
           "table": T.round(5).to_dict("index")},
          open(f"{OUT}/p4_08_results.json", "w"), indent=1, default=str)
T.to_csv(f"{OUT}/p4_ror1_scored.csv")
print("\nsaved p4 step 8")
