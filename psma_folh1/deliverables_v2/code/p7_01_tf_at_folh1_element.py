"""
p7_01 -- PRE-REGISTERED. Which transcription factors control the FOLH1 luminal element?

WHY. The paper shows that PSMA-low disease is overwhelmingly AR-low (6 of 60 AR-positive,
non-neuroendocrine metastases are PSMA-low), that AR is the strongest single-cell correlate of
FOLH1 in malignant cells, and that the nominated gene-body element at chr11:49,177,981-49,178,322
is luminal-epithelium-specific (rank 2 of 383 windows in luminal epithelium, 11 of 383 in
macrophage). Those three facts suggest the lever on PSMA expression is the androgen axis rather
than a new antigen. That is a hypothesis, and this script tests it.

AlphaGenome 2 predicts TF ChIP-seq conditioned on cell type: 911 TF tracks are available for
prostate gland luminal epithelium. Ranking those 911 by predicted binding at the element, in the
cell type where the element is active, asks directly which factors sit on it.

PRE-SPECIFIED HYPOTHESIS AND FAILURE CONDITION, fixed before the script was run:

  PASS  at least one of AR, FOXA1, HOXB13 ranks in the top 5% (rank <= 46 of 911) by
        element-over-background binding in prostate luminal epithelium.
  FAIL  none of the three reaches the top 5%. The androgen-axis mechanism is then NOT supported
        by this analysis, it will be reported as unsupported, and the manuscript's framing
        reverts to the methodological result alone.

CONTROLS, also fixed in advance:
  * macrophage      -- the same ranking in a cell type where the element is closed. The androgen
                       factors should not lead there.
  * background      -- the matched gene-body region with no predicted DNase peak used in s09
                       (chr11:49,170,000-49,170,341). Element-specific enrichment should vanish.
  * promoter        -- a second active region, as a positive control for the method.

CAVEAT recorded in advance: the TF tracks for this cell type carry imputation_mode
"imputed_exploratory", i.e. they are model-imputed rather than measured in prostate luminal
epithelium. Any result here is a prediction about binding, not an observation of it, and is
reported as such.

Standard library + numpy/pandas only.
"""
import json
import os

import numpy as np
import pandas as pd

from alphagenome.data import genome
from alphagenome.models.v2 import dna_client as c2

OUT = os.environ.get("PSMA_OUT", "results")
KEY = open(os.environ["ALPHAGENOME_KEY_FILE"]).read().strip()

GENE_S, GENE_E = 49_145_092, 49_208_641
ELEMENT = (49_177_981, 49_178_322)                 # the nominated luminal element
PROMOTER = (49_207_936, 49_208_734)
BACKGROUND = (49_170_000, 49_170_341)              # matched, no predicted DNase peak (s09)
LOCUS = (49_107_464, 49_238_536)
ANDROGEN = ["AR", "FOXA1", "HOXB13"]               # fixed before running
TOP_PCT = 0.05

CONDITIONS = {"luminal epithelium": "UBERON:0002367_CL:0002340",
              "prostate gland": "UBERON:0002367",
              "macrophage": "UBERON:0002367_CL:0000235"}

WIN = c2.SEQUENCE_LENGTH_500KB
MID = (GENE_S + GENE_E) // 2
IV = genome.Interval("chr11", MID - WIN // 2, MID + WIN // 2)
model = c2.create(api_key=KEY)


def region_mean(values, res, a, b):
    i0 = max(0, int((a - IV.start) // res)); i1 = min(values.shape[0], int(np.ceil((b - IV.start) / res)))
    return values[i0:i1].mean(axis=0) if i1 > i0 else np.full(values.shape[1], np.nan)


rows, store = [], {}
for label, curie in CONDITIONS.items():
    try:
        o = model.predict_interval(interval=IV, condition=curie,
                                   requested_outputs=[c2.OutputType.CHIP_TF])
    except Exception as e:
        print(f"[!] {label}: {type(e).__name__}: {str(e)[:120]}"); continue
    t = o.chip_tf
    if t is None:
        print(f"[!] {label}: no CHIP_TF"); continue
    res = int(IV.width / t.values.shape[0])
    tf = t.metadata["transcription_factor"].astype(str).values
    imp = str(t.metadata["imputation_mode"].iloc[0])
    print(f"[1] {label}: {t.values.shape[1]} TF tracks, {res} bp resolution, imputation={imp}")
    locus = region_mean(t.values, res, *LOCUS)
    d = pd.DataFrame({"tf": tf,
                      "element": region_mean(t.values, res, *ELEMENT),
                      "promoter": region_mean(t.values, res, *PROMOTER),
                      "background": region_mean(t.values, res, *BACKGROUND),
                      "locus_mean": locus})
    # one value per TF (several tracks per factor differ only in protocol)
    d = d.groupby("tf", as_index=False).mean(numeric_only=True)
    for reg in ["element", "promoter", "background"]:
        d[f"{reg}_over_locus"] = d[reg] / d["locus_mean"].replace(0, np.nan)
    d["condition"] = label
    d["imputation"] = imp
    store[label] = d
    rows.append(d)

if not store:
    raise SystemExit("no conditions returned TF tracks")

A = pd.concat(rows, ignore_index=True)
A.to_csv(f"{OUT}/p7_tf_binding_by_condition.csv", index=False)

res_json = {"element": list(ELEMENT), "background": list(BACKGROUND),
            "androgen_factors": ANDROGEN, "top_pct": TOP_PCT}
print("\n" + "=" * 78)
for label in CONDITIONS:
    if label not in store:
        continue
    d = store[label].copy()
    d = d.dropna(subset=["element_over_locus"])
    d["rank"] = d["element_over_locus"].rank(ascending=False, method="min")
    n = len(d); cut = max(1, int(np.ceil(TOP_PCT * n)))
    print(f"\n=== {label}  ({n} transcription factors, top {TOP_PCT:.0%} = rank <= {cut}) ===")
    print("  top 15 by element-over-locus binding:")
    print("   " + d.nlargest(15, "element_over_locus")[
        ["tf", "element_over_locus", "promoter_over_locus", "background_over_locus"]
    ].round(3).to_string(index=False).replace("\n", "\n   "))
    sub = d[d["tf"].isin(ANDROGEN)]
    print(f"\n  the pre-specified androgen factors:")
    if len(sub):
        print("   " + sub[["tf", "element_over_locus", "rank", "promoter_over_locus",
                           "background_over_locus"]].round(3).to_string(index=False).replace("\n", "\n   "))
    else:
        print("    none of AR, FOXA1, HOXB13 has a track in this condition")
    best = sub["rank"].min() if len(sub) else np.nan
    passed = bool(len(sub) and best <= cut)
    res_json[label] = {"n_tf": int(n), "top_cut": int(cut),
                       "androgen_ranks": {r["tf"]: int(r["rank"]) for _, r in sub.iterrows()},
                       "best_androgen_rank": None if np.isnan(best) else int(best),
                       "passes_prespecified": passed,
                       "top15": d.nlargest(15, "element_over_locus")["tf"].tolist(),
                       "imputation": str(d["imputation"].iloc[0])}
    if label == "luminal epithelium":
        print(f"\n  PRE-SPECIFIED TEST: best androgen-factor rank {best} of {n}, "
              f"threshold {cut}  ->  {'PASS' if passed else 'FAIL'}")

json.dump(res_json, open(f"{OUT}/p7_01_results.json", "w"), indent=1, default=str)
print("\nsaved p7 step 1")
