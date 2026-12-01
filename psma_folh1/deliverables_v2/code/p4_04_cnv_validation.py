"""
p4_04 -- do the cells we call malignant actually carry copy-number aberrations?

Phase 3 assigned cell types in GSE143791 by marker-panel scoring. The surviving single-cell
conclusions -- that uPAR is a myeloid gene and that FOLH1 positivity collapses in PSMA-low
tumours -- depend entirely on those calls being right, so they are validated here against an
orthogonal signal: large-scale copy-number aberration inferred from expression, the approach
inferCNV takes.

Design: within each sample, haematopoietic cells (T/NK, myeloid, B/plasma, erythroid) are the
diploid reference. Expression is centred on that reference gene by gene, clipped, ordered along
the genome and smoothed in a sliding window, giving each cell a CNV profile. A cell carrying
aneuploidy has a profile with large coherent deviations; a diploid cell does not.

Prediction, fixed in advance: cells called malignant_epithelial carry a markedly stronger CNV
signal than the reference cells, and show the 8q gain that is near-universal in metastatic
prostate cancer. Fibroblasts and endothelium should look diploid.

Standard library + numpy/pandas only.
"""
import json
import os

import numpy as np
import pandas as pd

OUT = "results"
DATA = os.environ.get("PSMA_DATA",
                      "/tmp/claude-0/-home-user-cloude/"
                      "a7bfcead-6f81-5243-ba6f-8839a5b9ecee/scratchpad/repl/data")
SC = f"{DATA}/sc143791"
WIN = 101          # genes per smoothing window, as inferCNV's default order of magnitude
CLIP = 3.0
MIN_FRAC = 0.05    # a gene must be detected in 5% of the sample's cells
REF = ["T_NK", "myeloid", "B_plasma", "erythroid"]
CHROMS = [str(i) for i in range(1, 23)]

# ------------------------------------------------------------------ gene coordinates
hpa = pd.read_csv(f"{DATA}/proteinatlas.tsv", sep="\t", low_memory=False)[
    ["Gene", "Chromosome", "Position"]].dropna()
hpa = hpa[hpa["Chromosome"].astype(str).isin(CHROMS)]
hpa["start"] = pd.to_numeric(hpa["Position"].astype(str).str.split("-").str[0], errors="coerce")
hpa = hpa.dropna(subset=["start"]).drop_duplicates("Gene").set_index("Gene")
# centromere positions (GRCh38, Mb) to split p and q arms
CEN = {"1": 123.4, "2": 93.9, "3": 90.9, "4": 50.0, "5": 48.8, "6": 59.8, "7": 60.1,
       "8": 45.2, "9": 43.0, "10": 39.8, "11": 53.4, "12": 35.5, "13": 17.7, "14": 17.2,
       "15": 19.0, "16": 36.8, "17": 25.1, "18": 18.5, "19": 26.2, "20": 28.1,
       "21": 12.0, "22": 15.0}
print(f"[0] genomic coordinates for {len(hpa)} genes on chr1-22")

cells = pd.read_csv(f"{OUT}/p3_cells.csv.gz", index_col=0)
rows, arm_rows = [], []

for pat, grp in cells.groupby("patient"):
    f = f"{SC}/{pat}.csv.gz"
    if not os.path.exists(f):
        print(f"[!] {pat}: matrix missing, skipped")
        continue
    X = pd.read_csv(f, index_col=0)
    X = X.loc[:, X.columns.intersection(grp.index)]
    ct = grp.loc[X.columns, "cell_type"]
    if (ct.isin(REF)).sum() < 30 or (ct == "malignant_epithelial").sum() < 5:
        print(f"[!] {pat}: too few reference or malignant cells, skipped")
        continue

    # CP10K + log1p, then keep informative, positioned genes
    X = X[(X > 0).mean(axis=1) >= MIN_FRAC]
    L = np.log1p(X / X.sum(axis=0).replace(0, np.nan) * 1e4).fillna(0.0)
    keep = L.index.intersection(hpa.index)
    L = L.loc[keep]
    pos = hpa.loc[keep, ["Chromosome", "start"]].copy()
    pos["Chromosome"] = pd.Categorical(pos["Chromosome"], CHROMS, ordered=True)
    pos = pos.sort_values(["Chromosome", "start"])
    L = L.loc[pos.index]

    # centre on the diploid reference, clip
    ref = L.loc[:, ct[ct.isin(REF)].index]
    R = (L.sub(ref.mean(axis=1), axis=0)).clip(-CLIP, CLIP)

    # smooth along the genome, per chromosome
    sm, arm_of = [], []
    for c in CHROMS:
        ix = pos.index[pos["Chromosome"] == c]
        if len(ix) < WIN:
            continue
        block = R.loc[ix]
        s = block.rolling(WIN, center=True, min_periods=WIN // 2).mean().dropna(how="all")
        sm.append(s)
        arm_of += [f"{c}{'p' if pos.loc[g,'start'] < CEN[c]*1e6 else 'q'}" for g in s.index]
    if not sm:
        continue
    S = pd.concat(sm)
    S = S.sub(S.median(axis=0), axis=1)     # per-cell baseline, so depth cannot inflate the score
    arm = pd.Series(arm_of, index=S.index)

    score = (S ** 2).mean(axis=0) ** 0.5     # RMS CNV signal per cell
    for cname, sc in score.items():
        rows.append(dict(patient=pat, cell=cname, cell_type=ct[cname], cnv_rms=float(sc)))

    am = S.groupby(arm).mean()
    for a in am.index:
        for lab, sel in [("malignant", ct == "malignant_epithelial"),
                         ("reference", ct.isin(REF))]:
            v = am.loc[a, ct.index[sel]]
            arm_rows.append(dict(patient=pat, arm=a, group=lab, mean_deviation=float(v.mean())))
    print(f"[1] {pat}: {L.shape[0]} genes, {X.shape[1]} cells "
          f"({(ct=='malignant_epithelial').sum()} malignant, {ct.isin(REF).sum()} reference), "
          f"median CNV rms malignant={score[ct=='malignant_epithelial'].median():.4f} "
          f"reference={score[ct.isin(REF)].median():.4f}")

C = pd.DataFrame(rows)
A = pd.DataFrame(arm_rows)
if C.empty:
    raise SystemExit("no samples processed")

# ------------------------------------------------------------------ does it separate?
def auc(a, b):
    a = np.asarray(a, float); b = np.asarray(b, float)
    allv = np.concatenate([a, b])
    r = pd.Series(allv).rank().values
    return float((r[:len(a)].sum() - len(a) * (len(a) + 1) / 2) / (len(a) * len(b)))


print("\n=== CNV signal by cell type (all samples pooled) ===")
by_ct = C.groupby("cell_type")["cnv_rms"].agg(["count", "median"]).sort_values("median",
                                                                              ascending=False)
print(by_ct.round(4).to_string())

mal_v = C[C.cell_type == "malignant_epithelial"]["cnv_rms"]
ref_v = C[C.cell_type.isin(REF)]["cnv_rms"]
A_ALL = auc(mal_v, ref_v)
print(f"\nmalignant vs haematopoietic reference: AUC = {A_ALL:.3f} "
      f"(median {mal_v.median():.4f} vs {ref_v.median():.4f})")

print("\nper patient:")
pr = []
for pat, g in C.groupby("patient"):
    m = g[g.cell_type == "malignant_epithelial"]["cnv_rms"]
    r = g[g.cell_type.isin(REF)]["cnv_rms"]
    if len(m) >= 5 and len(r) >= 30:
        pr.append(dict(patient=pat, n_malignant=len(m), auc=auc(m, r),
                       median_malignant=float(m.median()), median_reference=float(r.median())))
P = pd.DataFrame(pr).set_index("patient")
print(P.round(4).to_string())

print("\n=== chromosome arms most deviated in malignant cells (8q expected to gain) ===")
am = (A[A.group == "malignant"].groupby("arm")["mean_deviation"].mean()
      - A[A.group == "reference"].groupby("arm")["mean_deviation"].mean()).sort_values()
print("most negative (loss):"); print(am.head(6).round(4).to_string())
print("most positive (gain):"); print(am.tail(6).round(4).to_string())
if "8q" in am.index:
    print(f"\n8q in malignant minus reference = {am['8q']:+.4f} "
          f"(rank {list(am.sort_values(ascending=False).index).index('8q')+1} of {len(am)} arms)")

res = {"auc_malignant_vs_reference_pooled": A_ALL,
       "median_cnv_rms_by_cell_type": by_ct["median"].round(5).to_dict(),
       "n_cells_by_cell_type": by_ct["count"].to_dict(),
       "per_patient": P.round(5).to_dict("index"),
       "arm_deviation_malignant_minus_reference": am.round(5).to_dict(),
       "window_genes": WIN, "reference_cell_types": REF}
C.to_csv(f"{OUT}/p4_cnv_scores.csv", index=False)
A.to_csv(f"{OUT}/p4_cnv_by_arm.csv", index=False)
json.dump(res, open(f"{OUT}/p4_04_results.json", "w"), indent=1)
print("\nsaved p4 step 4")
