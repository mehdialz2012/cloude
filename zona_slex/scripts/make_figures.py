#!/usr/bin/env python3
"""
Figures for the Stage 6/7 deliverable.

  fig1_predicted_curve.png   the falsifiable prediction: normalised discrimination vs
                             ligand density with a p16-p84 band, plus the mechanism panel
  fig2_discrimination_map.png  retention difference over the density x shear plane, slip
                             and catch-slip side by side

Colours are the validated two-series categorical pair (blue #257de0 / orange #f47230,
adjacent-pair CVD dE 26.6 protan, 35.2 normal vision) and the blue sequential ramp for the
heatmaps. Both series carry direct labels, which also discharges the contrast WARN on the
orange against a white surface; the numeric table view lives in
params/stage7_six_densities.csv.

Usage:
    python scripts/make_figures.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
from matplotlib.colors import LinearSegmentedColormap  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from zona_slex.adhesion import (AdhesionParams, simulate_retention,  # noqa: E402
                                steric_saturation_density_per_um2)

REPO = Path(__file__).resolve().parents[1]
FIG = REPO / "results" / "figures"

# validated palette slots
BLUE = "#257de0"
ORANGE = "#f47230"
VIOLET = "#6a4ce2"
TEXT1 = "#191919"
TEXT2 = "#666666"
GRID = "#e4e4e4"
SURFACE = "#ffffff"
SEQ_BLUE = ["#cce3fd", "#b6d5f8", "#9dc8f7", "#84b9f3", "#6aabf1", "#519ced",
            "#338ced", "#257de0", "#2370cd", "#1b64be", "#1757ac", "#0f4a96", "#0e3d7e"]
CMAP = LinearSegmentedColormap.from_list("seq_blue", SEQ_BLUE)


def style(ax):
    ax.set_facecolor(SURFACE)
    for s in ("top", "right"):
        ax.spines[s].set_visible(False)
    for s in ("left", "bottom"):
        ax.spines[s].set_color(GRID)
        ax.spines[s].set_linewidth(1.0)
    ax.tick_params(colors=TEXT2, labelsize=9, length=3, width=1.0)
    ax.grid(True, color=GRID, linewidth=0.8, alpha=0.9)
    ax.set_axisbelow(True)


def fig1(s7: dict) -> Path:
    curve = s7["predicted_curve"]
    six = np.array([r["epitopes_per_um2"] for r in curve])
    med = np.array([r["norm_discrimination_median"] for r in curve])
    p16 = np.array([r["norm_discrimination_p16"] for r in curve])
    p84 = np.array([r["norm_discrimination_p84"] for r in curve])
    frac = np.array([r["fraction_of_draws_optimal"] for r in curve])
    win = s7["target_window"]
    ceiling = s7["steric_ceiling_per_um2"]
    native = s7["native_reference"]["median"]

    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(8.4, 8.0), sharex=True,
                                   gridspec_kw={"height_ratios": [1.05, 1.0],
                                                "hspace": 0.17})
    fig.patch.set_facecolor(SURFACE)

    # ---- panel A: the robust prediction
    style(ax1)
    ax1.axvspan(win["low"], win["high"], color=BLUE, alpha=0.07, lw=0)
    ax1.axvline(ceiling, color=TEXT2, lw=1.2, ls=(0, (4, 3)))
    ax1.axvline(native, color=ORANGE, lw=1.2, ls=(0, (1, 2)))
    ax1.fill_between(six, p16, p84, color=VIOLET, alpha=0.18, lw=0)
    ax1.plot(six, med, color=VIOLET, lw=2.0, marker="o", ms=7,
             mfc=VIOLET, mec=SURFACE, mew=2.0, zorder=3)
    i_best = int(np.argmax(med))
    ax1.annotate(f"optimum\n{six[i_best]:,.0f} epitopes/µm²\n"
                 f"best in {frac[i_best]:.0%} of draws",
                 xy=(six[i_best], med[i_best]), xytext=(-18, -72),
                 textcoords="offset points", fontsize=9, color=TEXT1, ha="center",
                 arrowprops=dict(arrowstyle="-", color=TEXT2, lw=1.0,
                                 connectionstyle="arc3,rad=0.15"))
    ax1.text(native, 1.02, "native zona\nmedian", color=ORANGE, fontsize=8.5,
             ha="center", va="bottom")
    ax1.text(ceiling, 1.02, "steric\nceiling", color=TEXT2, fontsize=8.5,
             ha="right", va="bottom")
    ax1.text(np.sqrt(win["low"] * win["high"]), 0.06, "target window",
             color=BLUE, fontsize=9, ha="center", style="italic")
    ax1.set_ylabel("discrimination\n(normalised to each draw's own maximum)",
                   fontsize=10, color=TEXT1)
    ax1.set_ylim(-0.04, 1.18)
    # Title and subtitle are placed as separate stacked lines rather than via
    # set_title + an axes-relative text, which collided.
    ax1.text(0, 1.21, "Predicted discrimination versus SLeX surface density",
             transform=ax1.transAxes, fontsize=13, color=TEXT1, va="bottom",
             fontweight="bold")
    ax1.text(0, 1.145, f"band = p16–p84 over {s7['n_draws']} draws of the unmeasured "
                       f"parameters; each draw at its own optimal shear",
             transform=ax1.transAxes, fontsize=9, color=TEXT2, va="bottom")
    ax1.text(0, 1.085, "markers are the six densities to fabricate; the line between "
                       "them is interpolation, not sampling",
             transform=ax1.transAxes, fontsize=9, color=TEXT2, va="bottom")

    # ---- panel B: mechanism at a single reference parameter set
    style(ax2)
    tau = s7["target_window"]["recommended_shear_dyn_cm2"]
    p = AdhesionParams(contact_area_um2=1.25, n_sperm=1500, catch_bond=False, seed=7)
    grid = np.logspace(np.log10(60), np.log10(ceiling * 0.99), 26)
    r_high_density = 3197.0          # Stage 5: Kerr 2002 ZP3 acrosomal-cap density
    r_low_density = r_high_density / 3.0
    r_hi = np.array([simulate_retention(d, r_high_density, tau, p)["retention"]
                     for d in grid])
    r_lo = np.array([simulate_retention(d, r_low_density, tau, p)["retention"]
                     for d in grid])
    ax2.axvspan(win["low"], win["high"], color=BLUE, alpha=0.07, lw=0)
    ax2.axvline(ceiling, color=TEXT2, lw=1.2, ls=(0, (4, 3)))
    ax2.plot(grid, r_hi, color=BLUE, lw=2.0, zorder=3)
    ax2.plot(grid, r_lo, color=ORANGE, lw=2.0, zorder=3)
    i = int(np.argmax(r_hi - r_lo))
    ax2.annotate("high-receptor", xy=(grid[i], r_hi[i]), xytext=(6, 10),
                 textcoords="offset points", color=BLUE, fontsize=9.5,
                 fontweight="bold")
    ax2.annotate("low-receptor", xy=(grid[i], r_lo[i]), xytext=(6, -16),
                 textcoords="offset points", color=ORANGE, fontsize=9.5,
                 fontweight="bold")
    ax2.set_ylabel("retention probability", fontsize=10, color=TEXT1)
    ax2.set_xlabel("SLeX epitope areal density (per µm²)", fontsize=10, color=TEXT1)
    ax2.set_ylim(-0.04, 1.08)
    ax2.set_xscale("log")
    ax2.set_title("Mechanism at one reference parameter set — absolute values are NOT "
                  "predictive", fontsize=10.5, color=TEXT2, loc="left", pad=8)

    for ax in (ax1, ax2):
        for d in six:
            ax.plot([d], [-0.02], marker="|", ms=8, color=TEXT2, clip_on=False)

    fig.text(0.008, 0.012,
             "Selectin–SLeX kinetics used as an explicit proxy: the human sperm SLeX "
             "receptor is not established. Populations are assumed to differ only in "
             "receptor density.",
             fontsize=8, color=TEXT2)
    FIG.mkdir(parents=True, exist_ok=True)
    out = FIG / "fig1_predicted_curve.png"
    fig.savefig(out, dpi=200, bbox_inches="tight", facecolor=SURFACE)
    plt.close(fig)
    return out


def fig2(s6: dict) -> Path:
    dens = np.array(s6["densities"])
    shears = np.array(s6["shears"])
    fig, axes = plt.subplots(1, 2, figsize=(11.6, 4.9), sharey=True)
    fig.patch.set_facecolor(SURFACE)
    for ax, key, title in ((axes[0], "slip", "Slip bond (catch term off)"),
                           (axes[1], "catch_slip", "Catch–slip bond (catch term on)")):
        d = np.array(s6[key]["difference"])
        style(ax)
        ax.grid(False)
        im = ax.pcolormesh(dens, shears, d.T, cmap=CMAP, vmin=0, vmax=1,
                           shading="nearest")
        r = s6[key]["ridge_difference"]
        ax.plot([r["density"]], [r["shear"]], marker="o", ms=11, mfc="none",
                mec=ORANGE, mew=2.4, zorder=5)
        # Offset the label away from the plot edge: on the right-hand panel a
        # rightward offset is clipped by the colorbar.
        dx, ha = (10, "left") if key == "slip" else (-12, "right")
        ax.annotate(f"ridge\n{r['density']:,.0f}/µm²\n{r['shear']:.1f} dyn/cm²",
                    xy=(r["density"], r["shear"]), xytext=(dx, -46),
                    textcoords="offset points", fontsize=8.5, color=TEXT1, ha=ha,
                    arrowprops=dict(arrowstyle="-", color=ORANGE, lw=1.1))
        ax.set_xscale("log"); ax.set_yscale("log")
        ax.set_xlabel("SLeX epitope density (per µm²)", fontsize=10, color=TEXT1)
        ax.set_title(title, fontsize=11, color=TEXT1, loc="left", pad=8)
    axes[0].set_ylabel("wall shear stress (dyn/cm²)", fontsize=10, color=TEXT1)
    cb = fig.colorbar(im, ax=axes, fraction=0.035, pad=0.02)
    cb.set_label("retention difference (high − low receptor)", fontsize=9.5,
                 color=TEXT1)
    cb.outline.set_visible(False)
    cb.ax.tick_params(colors=TEXT2, labelsize=9, length=3)
    fig.suptitle("Discrimination map: where receptor-density differences separate",
                 fontsize=13, color=TEXT1, x=0.008, ha="left", fontweight="bold",
                 y=1.02)
    out = FIG / "fig2_discrimination_map.png"
    fig.savefig(out, dpi=200, bbox_inches="tight", facecolor=SURFACE)
    plt.close(fig)
    return out


def main() -> int:
    s6 = json.loads((REPO / "results" / "stage6_discrimination.json").read_text())
    s7 = json.loads((REPO / "results" / "stage7_fabrication.json").read_text())
    print(f"steric ceiling: "
          f"{steric_saturation_density_per_um2(AdhesionParams().tether_nm):,.0f}/um2")
    for f in (fig1(s7), fig2(s6)):
        print(f"wrote {f.relative_to(REPO)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
