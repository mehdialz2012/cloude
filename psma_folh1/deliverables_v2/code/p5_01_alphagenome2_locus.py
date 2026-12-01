"""
p5_01 -- the FOLH1 locus under AlphaGenome 2.

Three things AlphaGenome 1 could not do, run here with the same coordinates and the same scoring
function as s09 so the results are directly comparable:

  1  CELL-TYPE CONDITIONING. AlphaGenome 1 gave one fixed set of bulk-tissue outputs. v2 is
     conditional on a tissue, cell type or state, so the nominated gene-body element can be
     scored in prostate luminal epithelium, neuroendocrine cells, macrophages and fibroblasts
     separately. This speaks directly to the paper's central argument: an element that is active
     only in luminal epithelium is a tumour-intrinsic mechanism, whereas one active in macrophages
     is another instance of the composition artefact we spent the paper removing.

  2  METHYLATION. v1 had no methylation channel, which is exactly why the manuscript WITHDRAWS
     the cg25346915 methylation interpretation: "Since the model takes DNA sequence as input and
     has no methylation channel, the concordance with the negative methylation-expression
     correlation previously reported at that probe is coincidental." v2 predicts WGBS directly,
     and for prostate gland epithelial cell it is an observed rather than imputed modality. The
     withdrawn claim can therefore be tested instead of assumed, in either direction.

  3  A SECOND OPINION ON THE ELEMENT. Where the nominated element ranks among all windows of
     its own width across the locus, under a different and better model, and whether that rank
     depends on cell type.

Scoring matches s09 exactly: FOLH1 expression = minus-strand RNA-seq summed over the gene body
(FOLH1 is on the minus strand, TSS at the high coordinate). Methylation effect = mean predicted
WGBS over a window centred on the variant, alternate minus reference. No scorer-API shortcuts, so
every number here is computed from base-resolution output in this file.

The API key is read from the file named by ALPHAGENOME_KEY_FILE and is never written anywhere.
"""
import json
import os
import sys

import numpy as np
import pandas as pd

from alphagenome.data import genome
from alphagenome.models.v2 import dna_client as c2

OUT = os.environ.get("PSMA_OUT", "results")
KEY = open(os.environ["ALPHAGENOME_KEY_FILE"]).read().strip()

# ---- identical to s09 (manuscript / Ensembl GRCh38) -------------------------
GENE_S, GENE_E = 49_145_092, 49_208_641          # FOLH1, minus strand; TSS at GENE_E
LOCUS = genome.Interval("chr11", 49_107_464, 49_238_536)             # 128 kb
ENH_S, ENH_E = 49_177_981, 49_178_322            # nominated gene-body element
PEAKS = {"promoter_peak": (49_207_936, 49_208_734),
         "genebody_element": (ENH_S, ENH_E),
         "upstream_20.7kb": (49_229_272, 49_229_430),
         "intron1_peak": (49_206_722, 49_206_871)}
CPG = {"cg06980460": (49_208_996, "C"),          # promoter, 354 bp upstream of the TSS
       "cg25346915": (49_208_484, "C"),          # 0.2 kb from the TSS -- the withdrawn claim
       "cg10006235": (49_204_818, "C")}          # 3.8 kb into intron 1

# prostate conditions, from supported_conditions(); bulk first, then cell types
CONDITIONS = {
    "prostate gland (bulk)":        "UBERON:0002367",
    "luminal epithelium":           "UBERON:0002367_CL:0002340",
    "epithelial cell":              "UBERON:0002367_CL:0002231",
    "basal epithelium":             "UBERON:0002367_CL:0002236",
    "neuroendocrine cell":          "UBERON:0002367_CL:0000165",
    "macrophage":                   "UBERON:0002367_CL:0000235",
    "fibroblast":                   "UBERON:0002367_CL:0002620",
    "endothelial (vascular)":       "UBERON:0002367_CL:0002139",
}
WIN = c2.SEQUENCE_LENGTH_500KB
MID = (GENE_S + GENE_E) // 2
COMMON_WIN = genome.Interval("chr11", MID - WIN // 2, MID + WIN // 2)
METH_FLANK = 256

STAGE = os.environ.get("P5_STAGE", "all")
model = c2.create(api_key=KEY)
res = {"model": "AlphaGenome 2 (alphagenome.models.v2)",
       "window": str(COMMON_WIN), "conditions": CONDITIONS}


def minus_rna(track, interval):
    """Sum of minus-strand RNA-seq over the gene body -- s09's scoring function."""
    md = track.metadata
    cols = [i for i, s in enumerate(md["strand"]) if s == "-"]
    if not cols:
        cols = list(range(track.values.shape[1]))
    a = max(0, GENE_S - interval.start)
    b = min(track.values.shape[0], GENE_E - interval.start)
    return float(np.nansum(track.values[a:b, cols]))


def mean_in(track, interval, start, end):
    a = max(0, start - interval.start)
    b = min(track.values.shape[0], end - interval.start)
    if b <= a:
        return np.nan
    return float(np.nanmean(track.values[a:b, :]))


# ===================================================================== part 1
if STAGE in ("all", "1"):
  print("=== 1  the locus by cell type: element accessibility, methylation, FOLH1 expression ===")
rows, prof = [], {}
for label, curie in CONDITIONS.items():
    try:
        o = model.predict_interval(
            interval=COMMON_WIN, condition=curie,
            requested_outputs=[c2.OutputType.DNASE, c2.OutputType.ATAC,
                               c2.OutputType.RNA_SEQ, c2.OutputType.METHYLATION])
    except Exception as e:
        print(f"  {label:24s} FAILED: {type(e).__name__}: {str(e)[:120]}")
        continue
    r = {"condition": label, "curie": curie}
    r["folh1_expr_minus_strand"] = minus_rna(o.rna_seq, COMMON_WIN) if o.rna_seq is not None else np.nan
    for pk, (s, e) in PEAKS.items():
        if o.dnase is not None:
            r[f"dnase_{pk}"] = mean_in(o.dnase, COMMON_WIN, s, e)
        if o.atac is not None:
            r[f"atac_{pk}"] = mean_in(o.atac, COMMON_WIN, s, e)
        if o.methylation is not None:
            r[f"meth_{pk}"] = mean_in(o.methylation, COMMON_WIN, s, e)
    if o.methylation is not None:
        for probe, (p, _) in CPG.items():
            r[f"meth_{probe}"] = mean_in(o.methylation, COMMON_WIN, p - 50, p + 50)
        r["meth_imputation"] = str(o.methylation.metadata["imputation_mode"].iloc[0])
    rows.append(r)
    if o.dnase is not None:
        prof[label] = o.dnase.values.mean(axis=1)
    print(f"  {label:24s} done")

T1 = pd.DataFrame(rows).set_index("condition")
cols = ["folh1_expr_minus_strand", "dnase_genebody_element", "dnase_promoter_peak",
        "meth_genebody_element", "meth_promoter_peak", "meth_cg25346915", "meth_imputation"]
print()
print(T1[[c for c in cols if c in T1]].round(4).to_string())
T1.to_csv(f"{OUT}/p5_locus_by_celltype.csv")
res["by_celltype"] = T1.round(6).to_dict("index")

# element specificity: element accessibility relative to the condition's locus-wide mean
if prof:
    spec = {}
    for label, v in prof.items():
        a, b = ENH_S - COMMON_WIN.start, ENH_E - COMMON_WIN.start
        la, lb = LOCUS.start - COMMON_WIN.start, LOCUS.end - COMMON_WIN.start
        spec[label] = float(np.nanmean(v[a:b]) / np.nanmean(v[la:lb]))
    S = pd.Series(spec).sort_values(ascending=False)
    print("\n[1b] element accessibility / locus-wide mean accessibility, by condition:")
    print(S.round(3).to_string())
    res["element_enrichment_over_locus"] = S.round(5).to_dict()

# ===================================================================== part 2
# Is the nominated element still the strongest predicted element in the locus, and is it
# cell-type specific? Threshold-free: tile the locus into windows of the element's own width
# (341 bp), aligned so that one window IS the element, rank them by mean predicted accessibility
# and report where the element and the promoter fall. A fixed-threshold peak caller was tried
# first and is not used: v2's accessibility output is on a different scale from v1's and does not
# form contiguous plateaus at base resolution, so mean+3sd and 99th-percentile cuts both call
# nothing. Ranking windows asks the same question without choosing a threshold.
print("\n=== 2  where does the nominated element rank, and in which cell types? ===")
W = ENH_E - ENH_S
PROM_SE = PEAKS["promoter_peak"]
rank_rows = []
for label in ["prostate gland (bulk)", "luminal epithelium", "neuroendocrine cell",
              "macrophage", "fibroblast"]:
    curie = CONDITIONS[label]
    try:
        o = model.predict_interval(interval=COMMON_WIN, condition=curie,
                                   requested_outputs=[c2.OutputType.DNASE, c2.OutputType.ATAC])
    except Exception as e:
        print(f"  {label:24s} FAILED {type(e).__name__}")
        continue
    for assay in ("dnase", "atac"):
        tr = getattr(o, assay, None)
        if tr is None:
            continue
        v = tr.values.mean(axis=1)
        left = np.arange(ENH_S, LOCUS.start, -W)[::-1]
        starts = np.concatenate([left, np.arange(ENH_S + W, LOCUS.end - W, W)])
        rows2 = []
        for s0 in starts:
            a = int(s0 - COMMON_WIN.start); b = a + W
            if a < 0 or b > len(v):
                continue
            rows2.append((int(s0), int(s0 + W), float(np.nanmean(v[a:b]))))
        D = (pd.DataFrame(rows2, columns=["start", "end", "mean"])
             .sort_values("mean", ascending=False).reset_index(drop=True))
        D["rank"] = D.index + 1
        el = D[D.start == ENH_S]
        pr = D[(D.start <= PROM_SE[1]) & (D.end >= PROM_SE[0])]
        rank_rows.append(dict(
            condition=label, assay=assay, n_windows=len(D),
            element_rank=int(el["rank"].iloc[0]) if len(el) else None,
            element_mean=float(el["mean"].iloc[0]) if len(el) else np.nan,
            element_percentile=(100 * int(el["rank"].iloc[0]) / len(D)) if len(el) else np.nan,
            promoter_rank=int(pr["rank"].min()) if len(pr) else None,
            top_window=f"{int(D.start.iloc[0])}-{int(D.end.iloc[0])}"))
    print(f"  {label:24s} done")

R2 = pd.DataFrame(rank_rows)
if not R2.empty:
    print()
    print(R2.round(4).to_string(index=False))
    R2.to_csv(f"{OUT}/p5_element_window_ranks.csv", index=False)
    res["element_window_ranks"] = R2.round(6).to_dict("records")

# ===================================================================== part 3
print("\n=== 3  the withdrawn claim: does the cg25346915 variant change predicted METHYLATION? ===")
rows = []
for cond_label in ["prostate gland (bulk)", "luminal epithelium", "epithelial cell"]:
    curie = CONDITIONS[cond_label]
    for probe, (pos, ref) in CPG.items():
        for alt in "ACGT":
            if alt == ref:
                continue
            var = genome.Variant("chr11", int(pos), ref, alt)
            try:
                vo = model.predict_variant(
                    interval=COMMON_WIN, variant=var, condition=curie,
                    requested_outputs=[c2.OutputType.RNA_SEQ, c2.OutputType.METHYLATION])
            except Exception as e:
                print(f"  {probe} {ref}>{alt} [{cond_label}] FAILED {type(e).__name__}")
                continue
            r = {"condition": cond_label, "probe": probe, "pos": pos,
                 "change": f"{ref}>{alt}"}
            if vo.reference.rna_seq is not None:
                a = minus_rna(vo.reference.rna_seq, COMMON_WIN)
                b = minus_rna(vo.alternate.rna_seq, COMMON_WIN)
                r["expr_log2fc"] = float(np.log2((b + 1) / (a + 1)))
            if vo.reference.methylation is not None:
                mr = mean_in(vo.reference.methylation, COMMON_WIN, pos - METH_FLANK, pos + METH_FLANK)
                ma = mean_in(vo.alternate.methylation, COMMON_WIN, pos - METH_FLANK, pos + METH_FLANK)
                r["meth_ref"], r["meth_alt"] = mr, ma
                r["meth_delta"] = ma - mr
            rows.append(r)
    print(f"  {cond_label}: done")

T3 = pd.DataFrame(rows)
if not T3.empty:
    print()
    print(T3.round(4).to_string(index=False))
    T3.to_csv(f"{OUT}/p5_cpg_variant_effects.csv", index=False)
    res["cpg_variant_effects"] = T3.round(6).to_dict("records")
    sub = T3[(T3.probe == "cg25346915") & (T3.condition == "prostate gland (bulk)")]
    if not sub.empty and "meth_delta" in sub:
        print("\n[3b] cg25346915 in bulk prostate -- expression vs methylation effect by allele:")
        print(sub[["change", "expr_log2fc", "meth_delta"]].round(4).to_string(index=False))

json.dump(res, open(f"{OUT}/p5_01_results.json", "w"), indent=1, default=str)
print("\nsaved p5 step 1")
