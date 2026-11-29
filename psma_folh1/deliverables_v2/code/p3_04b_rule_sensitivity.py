"""Phase 3, step 4b — sensitivity of the rule test to the clinical labels.

The rule test rests on eight targets whose clinical labels we assigned ourselves, so the
only honest way to present it is to show how much the answer moves when the labels move.
Three scenarios plus a leave-one-out pass over every labelled target.

Reads Supplementary Table S19 (or results/p3_rule_test.csv) and writes
S19b_rule_test_auc.csv. Pure standard library so it runs anywhere; the AUC is the
Mann-Whitney statistic with ties counted as half, which is what roc_auc_score computes.
"""
import csv
import itertools
import math
import os
import sys

SRC = sys.argv[1] if len(sys.argv) > 1 else "../supplementary/S19_clinical_labels_and_rule_test.csv"
DEST = sys.argv[2] if len(sys.argv) > 2 else "../supplementary/S19b_rule_test_auc.csv"
METRICS = ["contrast", "abundance", "tumour_specificity", "n_core", "retention_score",
           "enrichment"]

D = {r["gene"]: r for r in csv.DictReader(open(SRC))}
label = {g: r["label"] for g, r in D.items()}


def auc(active, inactive, metric):
    A = [float(D[g][metric]) for g in active]
    B = [float(D[g][metric]) for g in inactive]
    if not A or not B:
        return None
    wins = sum(1 for a in A for b in B if a > b)
    ties = sum(1 for a in A for b in B if a == b)
    return (wins + .5 * ties) / (len(A) * len(B))


def exact_p(active, inactive, metric):
    """Exact two-sided permutation p for the observed AUC, over all label assignments."""
    pool = list(active) + list(inactive)
    k, n = len(active), len(pool)
    obs = auc(active, inactive, metric)
    cnt = tot = 0
    for c in itertools.combinations(range(n), k):
        A = [pool[i] for i in c]
        B = [pool[i] for i in range(n) if i not in c]
        a = auc(A, B, metric)
        tot += 1
        if a >= obs or a <= 1 - obs:
            cnt += 1
    return min(1.0, cnt / tot), math.comb(n, k)


act = [g for g in D if label[g] == "active"]
ina = [g for g in D if label[g] == "inactive"]
actB = [g for g in act if g != "FOLH1"]

SCENARIOS = [
    ("A  all labelled targets, FOLH1 included", act, ina),
    ("B  FOLH1 excluded (primary analysis)", actB, ina),
    ("C  FOLH1 excluded, PLAUR counted as inactive", actB,
     ina + (["PLAUR"] if "PLAUR" in D else [])),
]

rows = []
for name, A, B in SCENARIOS:
    for m in METRICS:
        a = auc(A, B, m)
        if a is None:
            continue
        p, ncomb = exact_p(A, B, m)
        rows.append(dict(scenario=name, n_active=len(A), n_inactive=len(B), criterion=m,
                         auc=round(a, 3), exact_two_sided_p=round(p, 4),
                         n_arrangements=ncomb))
        print(f"{name:46s} {m:19s} AUC={a:.3f}  p={p:.4f}")

print("\n--- leave-one-out on the primary analysis (scenario B) ---")
for drop in sorted(actB + ina):
    A = [g for g in actB if g != drop]
    B = [g for g in ina if g != drop]
    if not A or not B:
        continue
    vals = {m: auc(A, B, m) for m in ("contrast", "enrichment")}
    rows.append(dict(scenario=f"B minus {drop}", n_active=len(A), n_inactive=len(B),
                     criterion="contrast", auc=round(vals["contrast"], 3),
                     exact_two_sided_p="", n_arrangements=""))
    rows.append(dict(scenario=f"B minus {drop}", n_active=len(A), n_inactive=len(B),
                     criterion="enrichment", auc=round(vals["enrichment"], 3),
                     exact_two_sided_p="", n_arrangements=""))
    print(f"   drop {drop:9s} contrast AUC={vals['contrast']:.3f}   "
          f"enrichment AUC={vals['enrichment']:.3f}")

os.makedirs(os.path.dirname(DEST) or ".", exist_ok=True)
with open(DEST, "w", newline="") as fh:
    w = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
    w.writeheader()
    w.writerows(rows)
print(f"\nwrote {DEST} ({len(rows)} rows)")
