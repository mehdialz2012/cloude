"""
p5_02 -- why is PSMA lost while other antigens are retained? And an independent test of the
         paper's central claim, from DNA sequence alone.

The paper's main positive finding is that candidate targets should be chosen on RETENTION rather
than enrichment, and its most robust finding is that the previously nominated targets (uPAR, MCT4,
LAT1, VCAN) are not tumour-cell genes at all -- uPAR draws 0.6% of its expression from malignant
cells and 63.7% from myeloid cells in metastatic tissue, while FOLH1 draws 76.6% from malignant
cells. That came from single-cell RNA in nine patients.

AlphaGenome 2 is conditional on cell type, so the same question can be put to a model that sees
only DNA sequence and a cell-type label -- no expression data from our cohort at all. If its
predicted luminal-epithelium-versus-macrophage preference for these genes agrees with the
compartment shares we measured in single cells, that is confirmation of the paper's spine from an
independent data type and an independent modelling approach. If it disagrees, that is worth
knowing before the paper goes out.

Pre-specified expectation, written before the run: FOLH1, STEAP1, STEAP2 and TACSTD2 should favour
luminal epithelium; PLAUR should favour macrophage; CD276 should be intermediate.

Second question, mechanistic: does FOLH1's regulatory architecture differ from the retained
targets'? A gene whose accessibility is concentrated in one element has a single point of failure;
a gene with many, or with a constitutively open promoter, does not. Quantified here as the number
of predicted peaks around the gene and the share of accessibility held by the largest one.

The API key is read from the file named by ALPHAGENOME_KEY_FILE and is never written anywhere.
"""
import json
import os
import time

import numpy as np
import pandas as pd
import requests

from alphagenome.data import genome
from alphagenome.models.v2 import dna_client as c2

OUT = os.environ.get("PSMA_OUT", "results")
KEY = open(os.environ["ALPHAGENOME_KEY_FILE"]).read().strip()

GENES = ["FOLH1", "CD276", "STEAP1", "STEAP2", "TACSTD2", "PLAUR", "ROR1"]
COND = {"luminal epithelium": "UBERON:0002367_CL:0002340",
        "macrophage":         "UBERON:0002367_CL:0000235",
        "fibroblast":         "UBERON:0002367_CL:0002620",
        "prostate gland":     "UBERON:0002367"}
WIN = c2.SEQUENCE_LENGTH_500KB
FLANK = 100_000          # peaks counted within +/-100 kb of the gene
PROM = 2_000             # promoter window around the TSS

model = c2.create(api_key=KEY)


def lookup(sym):
    """GRCh38 coordinates and strand from Ensembl."""
    for _ in range(6):
        try:
            r = requests.get(f"https://rest.ensembl.org/lookup/symbol/homo_sapiens/{sym}",
                             headers={"Content-Type": "application/json"}, timeout=60)
            if r.status_code == 200:
                d = r.json()
                return dict(chrom="chr" + str(d["seq_region_name"]), start=int(d["start"]),
                            end=int(d["end"]), strand=int(d["strand"]))
        except Exception:
            pass
        time.sleep(5)
    return None


def sum_strand(track, iv, a, b, strand):
    md = track.metadata
    want = "-" if strand < 0 else "+"
    cols = [i for i, s in enumerate(md["strand"]) if s == want]
    if not cols:
        cols = list(range(track.values.shape[1]))
    i0 = max(0, a - iv.start); i1 = min(track.values.shape[0], b - iv.start)
    return float(np.nansum(track.values[i0:i1, cols]))


def mean_in(track, iv, a, b):
    i0 = max(0, a - iv.start); i1 = min(track.values.shape[0], b - iv.start)
    return float(np.nanmean(track.values[i0:i1, :])) if i1 > i0 else np.nan


# NOTE: this fixed-threshold peak caller does not work on v2's accessibility output, which is on
# a different scale from v1's and does not form contiguous plateaus at base resolution: it calls
# zero or one peak for most genes. The n_peaks / top_peak_share columns it produces are therefore
# NOT interpretable and are not reported in the manuscript. p5_01 answers the equivalent question
# by ranking fixed-width windows instead, which needs no threshold. Kept here only so the failure
# is on the record rather than quietly dropped.
def peaks(v, offset, lo, hi, min_len=50):
    sub = v[lo:hi]
    thr = np.nanmean(sub) + 3 * np.nanstd(sub)
    out, i, above = [], 0, sub > thr
    while i < len(above):
        if above[i]:
            j = i
            while j + 1 < len(above) and above[j + 1]:
                j += 1
            if j - i >= min_len:
                out.append((offset + lo + i, offset + lo + j + 1,
                            float(np.nansum(sub[i:j + 1])), float(np.nanmax(sub[i:j + 1]))))
            i = j + 1
        else:
            i += 1
    return out


coords = {g: lookup(g) for g in GENES}
for g, c in coords.items():
    print(f"[0] {g:8s} {c['chrom']}:{c['start']}-{c['end']} strand {c['strand']}" if c
          else f"[0] {g:8s} LOOKUP FAILED")

rows = []
for g in GENES:
    c = coords[g]
    if c is None:
        continue
    tss = c["end"] if c["strand"] < 0 else c["start"]
    mid = (c["start"] + c["end"]) // 2
    iv = genome.Interval(c["chrom"], mid - WIN // 2, mid + WIN // 2)
    for label, curie in COND.items():
        try:
            o = model.predict_interval(
                interval=iv, condition=curie,
                requested_outputs=[c2.OutputType.DNASE, c2.OutputType.RNA_SEQ,
                                   c2.OutputType.METHYLATION])
        except Exception as e:
            print(f"  {g:8s} {label:20s} FAILED {type(e).__name__}: {str(e)[:90]}")
            continue
        r = {"gene": g, "condition": label, "strand": c["strand"]}
        if o.rna_seq is not None:
            r["expr"] = sum_strand(o.rna_seq, iv, c["start"], c["end"], c["strand"])
        if o.dnase is not None:
            v = o.dnase.values.mean(axis=1)
            r["dnase_promoter"] = mean_in(o.dnase, iv, tss - PROM // 2, tss + PROM // 2)
            lo = max(0, c["start"] - FLANK - iv.start)
            hi = min(len(v), c["end"] + FLANK - iv.start)
            pk = peaks(v, iv.start, lo, hi)
            r["n_peaks"] = len(pk)
            if pk:
                tot = sum(p[2] for p in pk)
                r["top_peak_share"] = max(p[2] for p in pk) / tot if tot > 0 else np.nan
                top = max(pk, key=lambda p: p[2])
                r["top_peak"] = f"{top[0]}-{top[1]}"
                r["top_peak_is_promoter"] = bool(top[0] <= tss + PROM and top[1] >= tss - PROM)
        if o.methylation is not None:
            r["meth_promoter"] = mean_in(o.methylation, iv, tss - PROM // 2, tss + PROM // 2)
        rows.append(r)
    print(f"[1] {g} done")

T = pd.DataFrame(rows)
T.to_csv(f"{OUT}/p5_target_architecture.csv", index=False)

print("\n=== A  cell-type preference from DNA sequence alone ===")
piv = T.pivot_table(index="gene", columns="condition", values="expr")
if {"luminal epithelium", "macrophage"} <= set(piv.columns):
    piv["log2_luminal_over_macrophage"] = np.log2((piv["luminal epithelium"] + 1)
                                                  / (piv["macrophage"] + 1))
    print(piv.round(3).to_string())

# compare with the measured single-cell compartment shares (p4_06, CNV-validated subset)
OBS = {"FOLH1": (0.7661, 0.0127), "CD276": (0.1453, 0.0331), "STEAP1": (0.7246, 0.0125),
       "STEAP2": (0.8175, 0.0055), "TACSTD2": (0.7731, 0.0771), "PLAUR": (0.0061, 0.6368)}
obs = {g: np.log2((m + 1e-3) / (y + 1e-3)) for g, (m, y) in OBS.items()}
if "log2_luminal_over_macrophage" in piv:
    cmp = pd.DataFrame({"predicted_log2_luminal_over_macrophage":
                        piv["log2_luminal_over_macrophage"],
                        "observed_log2_malignant_over_myeloid": pd.Series(obs)}).dropna()
    if {"luminal epithelium", "fibroblast"} <= set(piv.columns):
    piv["log2_luminal_over_fibroblast"] = np.log2((piv["luminal epithelium"] + 1)
                                                  / (piv["fibroblast"] + 1))
    print("\n  luminal vs fibroblast (the compartment the B7-H3 caveat is about):")
    print(piv[["log2_luminal_over_fibroblast"]].sort_values(
        "log2_luminal_over_fibroblast").round(3).to_string())

print("\n=== B  predicted (sequence only) vs observed (single cell) ===")
    print(cmp.round(3).to_string())
    if len(cmp) >= 3:
        x = cmp["predicted_log2_luminal_over_macrophage"].rank().values
        y = cmp["observed_log2_malignant_over_myeloid"].rank().values
        x = x - x.mean(); y = y - y.mean()
        rho = float((x * y).sum() / np.sqrt((x * x).sum() * (y * y).sum()))
        agree = int(((cmp.iloc[:, 0] > 0) == (cmp.iloc[:, 1] > 0)).sum())
        print(f"\n  Spearman rho = {rho:+.3f} over {len(cmp)} genes")
        print(f"  direction agrees for {agree} of {len(cmp)} genes")
        cmp.to_csv(f"{OUT}/p5_predicted_vs_observed_compartment.csv")

print("\n=== C  promoter accessibility and methylation in luminal epithelium ===")
print("    (n_peaks / top_peak_share omitted: the threshold-based caller fails on v2 output)")
lum = T[T.condition == "luminal epithelium"].set_index("gene")
arch = [c for c in ["dnase_promoter", "meth_promoter", "expr"] if c in lum]
print(lum[arch].round(4).to_string())

json.dump({"architecture": T.round(6).to_dict("records"),
           "observed_single_cell_log2": obs,
           "predicted_vs_observed": (cmp.round(5).to_dict("index")
                                     if "cmp" in dir() and hasattr(cmp, "to_dict") else {})},
          open(f"{OUT}/p5_02_results.json", "w"), indent=1, default=str)
print("\nsaved p5 step 2")
