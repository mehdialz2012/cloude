"""Phase 3 — figure: single-cell validation and the rule test."""
import json
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use("Agg")
matplotlib.rcParams["font.family"] = ["DejaVu Sans"]
matplotlib.rcParams["svg.fonttype"] = "none"
import matplotlib.pyplot as plt
from matplotlib.patches import Patch
from common import OUT

BLUE, ORANGE, AQUA, YELLOW = "#2a78d6", "#eb6834", "#1baf7a", "#eda100"
RED, VIOLET = "#e34948", "#6250d6"
INK, INK2, MUTED, GRID, SURFACE = "#0b0b0b", "#52514e", "#8a8984", "#e4e3df", "#fcfcfb"


def style(ax):
    ax.set_facecolor(SURFACE)
    for s in ("top", "right"):
        ax.spines[s].set_visible(False)
    for s in ("left", "bottom"):
        ax.spines[s].set_color(GRID)
    ax.tick_params(colors=INK2, labelsize=8.5, length=3)
    return ax


ct = pd.read_csv(f"{OUT}/p3_target_celltype_fractions.csv", index_col=0)
P = pd.read_csv(f"{OUT}/p3_programme_tests.csv", index_col=0)
R = pd.read_csv(f"{OUT}/p3_retention_malignant.csv", index_col=0)
rule = pd.read_csv(f"{OUT}/p3_rule_test.csv", index_col=0)
r2 = json.load(open(f"{OUT}/p3_02_results.json"))

fig, ax = plt.subplots(2, 2, figsize=(13.2, 9.2), facecolor=SURFACE)
for a in ax.ravel():
    style(a)

# ---------------------------------------------------------------- a cell-type origin
a = ax[0, 0]
order = ["FOLH1", "STEAP1", "TACSTD2", "CD276", "SLC7A5", "SLC16A3", "VCAN", "PLAUR", "MRC2"]
order = [g for g in order if g in ct.index]
cols = ["frac_malignant", "frac_myeloid", "frac_stromal", "frac_lymphoid"]
labels = ["malignant", "myeloid", "stromal", "lymphoid"]
colours = [BLUE, ORANGE, AQUA, MUTED]
left = np.zeros(len(order))
y = np.arange(len(order))[::-1]
for c, lab, col in zip(cols, labels, colours):
    v = ct.loc[order, c].values * 100
    a.barh(y, v, left=left, height=.66, color=col, edgecolor=SURFACE, linewidth=1.2, label=lab)
    left += v
for yy, g in zip(y, order):
    a.text(-2, yy, f"{100*ct.loc[g,'frac_malignant']:.0f}%", ha="right", va="center",
           fontsize=8, color=BLUE, fontweight="bold")
a.set_yticks(y)
a.set_yticklabels([{"TACSTD2": "TACSTD2 (TROP2)", "CD276": "CD276 (B7-H3)",
                    "SLC7A5": "SLC7A5 (LAT1)", "SLC16A3": "SLC16A3 (MCT4)",
                    "PLAUR": "PLAUR (uPAR)", "MRC2": "MRC2 (uPARAP)"}.get(g, g)
                   for g in order], fontsize=8.8, color=INK)
a.set_xlim(-12, 102)
a.set_xlabel("share of total expression by cell type (%)", fontsize=9.3, color=INK2)
a.legend(fontsize=8, frameon=False, labelcolor=INK2, ncol=4, loc="upper center",
         bbox_to_anchor=(0.5, -0.14))
a.set_title("a   Which cells actually express each target", loc="left",
            fontsize=11, color=INK, fontweight="bold")
a.text(0, -.30, f"{r2['n_malignant']} malignant cells among 16,890 cells from 9 bone-metastasis "
                "patients (GSE143791).\nBlue figures give the malignant share.",
       transform=a.transAxes, ha="left", va="top", fontsize=8.3, color=MUTED)

# ---------------------------------------------------------------- b programmes
a = ax[1, 0]
progs = ["EMT", "inflammation", "hypoxia", "proliferation", "AR_axis"]
progs = [p for p in progs if p in P.index]
x = np.arange(len(progs))
w = .38
a.bar(x - w / 2, P.loc[progs, "allcell_rbc"], w, color=MUTED, edgecolor=SURFACE, linewidth=1.3,
      label="all cells (bulk-like)")
a.bar(x + w / 2, P.loc[progs, "malignant_rbc"], w, color=BLUE, edgecolor=SURFACE, linewidth=1.3,
      label="malignant cells only")
a.axhline(0, color=INK2, lw=1)
a.set_xticks(x)
a.set_xticklabels([p.replace("_", " ").replace("AR axis", "AR axis") for p in progs],
                  fontsize=8.6, color=INK, rotation=18, ha="right")
a.set_ylabel("higher in PSMA-low  (rank-biserial)", fontsize=9.3, color=INK2)
a.legend(fontsize=8.2, frameon=False, labelcolor=INK2)
a.set_title("b   No programme is elevated in malignant PSMA-low cells", loc="left",
            fontsize=11, color=INK, fontweight="bold")
a.text(0, -.34, "The EMT / inflammation / hypoxia phenotype the bulk analysis attributed to\n"
                "PSMA-low tumours is absent once only tumour cells are counted — as predicted.",
       transform=a.transAxes, ha="left", va="top", fontsize=8.3, color=MUTED)

# ---------------------------------------------------------------- c retention
a = ax[0, 1]
g2 = [g for g in ["FOLH1", "STEAP1", "STEAP2", "TACSTD2", "CD276", "SLC7A5", "SLC16A3",
                  "PLAUR", "GPC2"] if g in R.index]
yy = np.arange(len(g2))[::-1]
a.barh(yy + .19, R.loc[g2, "pct_pos_PSMAhigh"] * 100, .36, color=MUTED,
       edgecolor=SURFACE, linewidth=1.2, label="PSMA-high patients")
a.barh(yy - .19, R.loc[g2, "pct_pos_PSMAlow"] * 100, .36, color=BLUE,
       edgecolor=SURFACE, linewidth=1.2, label="PSMA-low patients")
a.set_yticks(yy)
a.set_yticklabels(g2, fontsize=8.6, color=INK)
a.set_xlabel("% of malignant cells expressing the target", fontsize=9.3, color=INK2)
a.legend(fontsize=8.2, frameon=False, labelcolor=INK2, loc="lower right")
a.set_title("c   FOLH1 collapses; B7-H3 and STEAP1 are retained", loc="left",
            fontsize=11, color=INK, fontweight="bold")

# ---------------------------------------------------------------- d rule test
a = ax[1, 1]
sub = rule[rule["label"].isin(["active", "inactive"])].drop(index="FOLH1", errors="ignore")
col = [AQUA if l == "active" else RED for l in sub["label"]]
a.scatter(sub["contrast"], sub["enrichment"], s=95, c=col, edgecolor=SURFACE,
          linewidth=1.4, zorder=4)
for g, r in sub.iterrows():
    off = (-7, 4) if g == "PSCA" else (6, 4)
    a.annotate(g, (r["contrast"], r["enrichment"]), xytext=off, ha="right" if g == "PSCA" else "left",
               textcoords="offset points", fontsize=8.2, color=INK)
a.axvline(-3, color=INK2, lw=1, ls=(0, (4, 3)))
a.axhline(0, color=GRID, lw=1)
a.set_xlabel("tumour-to-normal contrast vs PSMA's own (log2)", fontsize=9.3, color=INK2)
a.set_ylabel("enrichment in PSMA-low\n(β, positive = enriched)", fontsize=9.3, color=INK2)
a.legend(handles=[Patch(color=AQUA, label="clinical activity in prostate cancer"),
                  Patch(color=RED, label="tested, no meaningful activity")],
         fontsize=8, frameon=False, labelcolor=INK2, loc="lower left")
a.set_title("d   Contrast separates them; enrichment does not", loc="left",
            fontsize=11, color=INK, fontweight="bold")
a.text(0, -.34, "Contrast AUC = 1.00 (p=0.036); enrichment AUC = 0.47. Eight targets with\n"
                "prostate-cancer trial read-outs — a sanity check, not a benchmark.",
       transform=a.transAxes, ha="left", va="top", fontsize=8.3, color=MUTED)

fig.suptitle("Figure 5 · Single-cell validation, and whether the rule predicts clinical activity",
             x=.012, y=1.0, ha="left", fontsize=13, color=INK, fontweight="bold")
plt.tight_layout(rect=[0, .05, 1, .965])
fig.subplots_adjust(hspace=.52)
for ext in ("png", "svg"):
    fig.savefig(f"{OUT}/p3_fig5_singlecell.{ext}", dpi=210 if ext == "png" else None,
                bbox_inches="tight", facecolor=SURFACE)
print("saved p3_fig5_singlecell")
