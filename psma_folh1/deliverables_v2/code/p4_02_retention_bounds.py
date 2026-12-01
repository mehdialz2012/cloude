"""
p4_02 -- how much of a decline can the single-cell retention test actually exclude?

Phase 3 reported that CD276, STEAP1 and STEAP2 are "retained" on malignant cells when FOLH1 is
low, on the basis that the difference was not significant. Non-significance is not evidence of
retention, so this script replaces that reasoning with an interval.

The unit of replication is the patient, not the cell: positivity is computed per patient across
its malignant cells, the four lowest-FOLH1 patients are compared with the four highest (the design
used in Phase 3), and inference is by exact permutation over all C(8,4) = 70 label assignments.
Confidence intervals are obtained by INVERTING that exact test -- the set of shifts that the test
does not reject -- which needs no distributional assumption and is honest at n = 4 per group.

Standard library + numpy/pandas only.
"""
import itertools
import json

import numpy as np
import pandas as pd

OUT = "results"
GENES = ["FOLH1", "CD276", "STEAP1", "STEAP2", "TACSTD2", "PLAUR", "EPCAM"]

d = pd.read_csv(f"{OUT}/p3_cells.csv.gz", index_col=0)
mal = d[d.cell_type == "malignant_epithelial"].copy()

# Phase 3 design: patients ranked by mean malignant FOLH1; 4 lowest vs 4 highest.
pb = mal.groupby("patient")[[c for c in mal.columns if c.startswith("expr_")]].mean()
order = pb["expr_FOLH1"].sort_values()
lo, hi = order.index[:4].tolist(), order.index[-4:].tolist()
print(f"PSMA-low patients : {lo}")
print(f"PSMA-high patients: {hi}")
print(f"(excluded middle  : {[p for p in order.index if p not in lo + hi]})")
print(f"malignant cells per patient:\n{mal.groupby('patient').size().to_string()}\n")

# positivity per patient = fraction of that patient's malignant cells with a non-zero count
pos = pd.DataFrame({g: mal.assign(v=(mal[f"expr_{g}"] > 0).astype(float))
                    .groupby("patient")["v"].mean() for g in GENES})

ASSIGN = list(itertools.combinations(range(8), 4))   # 70


def exact_p(a, b, delta=0.0):
    """
    Exact two-sided permutation p for H0: mean(low) - mean(high) = -delta, i.e. the low group
    sits `delta` BELOW the high group. delta=0 tests equality.
    """
    a = np.asarray(a, float) + delta          # shift low group up by delta under H0
    pool = np.concatenate([a, b])
    obs = a.mean() - b.mean()
    cnt = 0
    for c in ASSIGN:
        m = np.zeros(8, bool); m[list(c)] = True
        if abs(pool[m].mean() - pool[~m].mean()) >= abs(obs) - 1e-12:
            cnt += 1
    return cnt / len(ASSIGN)


def invert_ci(a, b, alpha=0.05, grid=None):
    """95% CI for the decline (high minus low), as the set of deltas the exact test keeps."""
    if grid is None:
        grid = np.arange(-1.0, 1.0001, 0.002)
    keep = [g for g in grid if exact_p(a, b, g) > alpha]
    return (float(min(keep)), float(max(keep))) if keep else (np.nan, np.nan)


def hodges_lehmann(a, b):
    return float(np.median([x - y for x in a for y in b]))


rows = []
for g in GENES:
    a, b = pos.loc[lo, g].values, pos.loc[hi, g].values
    p = exact_p(a, b)
    ci = invert_ci(a, b)
    rows.append(dict(gene=g,
                     pos_PSMAlow=float(a.mean()), pos_PSMAhigh=float(b.mean()),
                     observed_change=float(a.mean() - b.mean()),
                     hodges_lehmann=hodges_lehmann(a, b),
                     exact_p=p,
                     ci95_change_lo=-ci[1], ci95_change_hi=-ci[0]))
R = pd.DataFrame(rows).set_index("gene")
print("positivity among malignant cells, by patient group (fraction of cells)")
print("observed_change = PSMA-low minus PSMA-high; CI by inverting the exact test\n")
print(R.round(4).to_string())

print("\n--- what each result licenses ---")
MIN_P = 2 / len(ASSIGN)
print(f"smallest attainable two-sided p with 4 vs 4 patients: {MIN_P:.4f}")
for g in GENES:
    r = R.loc[g]
    worst = r["ci95_change_lo"]
    if r["exact_p"] <= 0.05:
        verdict = f"DECLINE DEMONSTRATED (p={r['exact_p']:.4f})"
    else:
        verdict = (f"no decline demonstrated (p={r['exact_p']:.3f}); the data are consistent with "
                   f"anything from {worst*100:+.1f} to {r['ci95_change_hi']*100:+.1f} "
                   f"percentage points")
    print(f"  {g:8s} {verdict}")

res = {"psma_low_patients": lo, "psma_high_patients": hi,
       "n_assignments": len(ASSIGN), "min_attainable_two_sided_p": MIN_P,
       "per_patient_positivity": pos.round(5).to_dict(),
       "bounds": R.round(5).to_dict("index")}
R.to_csv(f"{OUT}/p4_retention_bounds.csv")
pos.round(5).to_csv(f"{OUT}/p4_retention_positivity_by_patient.csv")
json.dump(res, open(f"{OUT}/p4_02_results.json", "w"), indent=1)
print("\nsaved p4 step 2")
