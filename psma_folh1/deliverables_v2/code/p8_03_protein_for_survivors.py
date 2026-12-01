"""
p8_03 -- protein-level evidence for the candidates that recur across the threshold grid.

p8_02 shows the Phase 6 "zero survivors" result is threshold-dependent: STEAP1 appears in 65% of
defensible threshold combinations and several other genes in 15-45%. Those genes were never on the
36-gene shortlist, so Human Protein Atlas immunohistochemistry was never fetched for them. This
script fetches it, using the same parser and the same dose-limiting-organ list as p2_03b, so the
numbers sit on the same footing as the published ones.

Protein evidence is carried as supporting rather than decisive here for the same reason the
original paper gives: STEAP1 and PSCA, both validated clinical targets, score 1 of 9 and 0 of 12
positive on HPA with antibodies flagged "Uncertain", so a negative immunohistochemical result
obtained with an unreliable antibody is not evidence of absence.

Standard library + numpy/pandas + requests only.
"""
import json
import os
import re
import time

import numpy as np
import pandas as pd
import requests

OUT = os.environ.get("PSMA_OUT", "results")
DATA = os.environ.get("PSMA_DATA",
                      "/tmp/claude-0/-home-user-cloude/"
                      "a7bfcead-6f81-5243-ba6f-8839a5b9ecee/scratchpad/repl/data")
CACHE = f"{DATA}/hpa_xml"
LEVELS = {"not detected": 0, "low": 1, "medium": 2, "high": 3}
DOSE_LIMITING = ["salivary gland", "kidney", "liver", "bone marrow", "lacrimal gland",
                 "parotid gland", "submandibular gland"]

GENES = ["STEAP1", "SYT7", "PTPRF", "MARVELD2", "STEAP2", "CLDN3", "CDH1", "CXADR",
         "TLCD1", "SLC29A2", "MAL2", "PRSS8", "SLC44A4", "ERBB3", "PODXL2", "FOLH1", "CD276"]

hpa_full = pd.read_csv(f"{DATA}/proteinatlas.tsv", sep="\t", low_memory=False)
g2e = hpa_full.set_index("Gene")["Ensembl"].to_dict()


def fetch(gene):
    ens = g2e.get(gene)
    if not ens:
        return None
    p = f"{CACHE}/{ens}.xml"
    if os.path.exists(p) and os.path.getsize(p) > 1000:
        return open(p, encoding="utf8", errors="ignore").read()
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
    xml = fetch(g)
    if xml is None:
        print(f"  {g:10s} no HPA entry")
        rows.append(dict(gene=g)); continue
    normal, cancer = parse(xml)
    n = len(cancer)
    frac_pos = float(np.mean([c != "not detected" for c in cancer])) if n else np.nan
    frac_strong = float(np.mean([c in ("medium", "high") for c in cancer])) if n else np.nan
    dl = [normal[t] for t in DOSE_LIMITING if t in normal]
    hr = hpa_full[hpa_full["Gene"] == g]
    rel = hr["Reliability (IH)"].iloc[0] if len(hr) else None
    loc = hr["Subcellular main location"].iloc[0] if len(hr) else None
    rows.append(dict(gene=g, ihc_prostate_cancer_n=n, ihc_pca_frac_positive=frac_pos,
                     ihc_pca_frac_medium_high=frac_strong,
                     ihc_dose_limiting_max=float(max(dl)) if dl else np.nan,
                     ihc_salivary=normal.get("salivary gland", np.nan),
                     ihc_kidney=normal.get("kidney", np.nan),
                     ihc_liver=normal.get("liver", np.nan),
                     ihc_reliability=rel, subcellular_main=loc))
    print(f"  {g:10s} n={n:3d}  pos={frac_pos if n else float('nan'):.2f}  "
          f"med/high={frac_strong if n else float('nan'):.2f}  "
          f"dose-limiting max={max(dl) if dl else float('nan')}  {rel}")

P = pd.DataFrame(rows).set_index("gene")
P["pass_protein"] = P["ihc_pca_frac_positive"] >= 0.5
P.to_csv(f"{OUT}/p8_protein_for_survivors.csv")
print(f"\n{int(P['pass_protein'].sum())} of {int(P['ihc_prostate_cancer_n'].notna().sum())} "
      f"with IHC data pass the >=50% positivity criterion")
json.dump(P.round(4).to_dict("index"), open(f"{OUT}/p8_03_results.json", "w"), indent=1, default=str)
print("saved p8 step 3")
