# Final report — structure-derived SLeX presentation geometry for a sperm-selection surface

**All seven stages complete.** This report is the deliverable; every number in it is
reproducible from the scripts listed in §10 and carries a provenance row in
`params/parameters.csv` (61 parameters: 24 `primary_verbatim`, 14 `derived`, 11 `primary_cited`, 7 `deposited`;
**4 still blocking**).

> **This pipeline does not predict clinical performance.** It narrows an experimental
> search space: which ligand surface densities are worth fabricating and testing, at what
> wash shear, with what tether. Nothing here forecasts fertilisation, embryo quality or
> live birth.
>
> **Novelty framing.** Titrating ligand density to optimise capture *yield* is already
> published (antibody-coated microfluidic surfaces; biotinylated-HA on streptavidin beads,
> where an optimum was found). The claim tested here is density versus **quality
> discrimination**, which is a different quantity and a different optimum.

---

## 1. The answer, in one table

| Deliverable | Value | Range / basis |
|---|---|---|
| **Target density window** | **2,225 – 20,370 epitopes/µm²** | centre 6,733; ≥50% of max retention difference |
| **Most robust optimum** | **≈ 7,250 epitopes/µm²** | best in **84%** of 80 parameter draws |
| **Recommended wash shear** | **5.4 dyn/cm²** (slip) / **78.7** (catch) | the dominant design uncertainty, 14.5× |
| **Tether stand-off** | **2.7 – 3.4 nm** | measured on MD conformer ensembles |
| **Steric ceiling** | **23,884 epitopes/µm²** | hard geometric bound at a 2.7 nm tether |
| **Native zona density** | 1,707 epitopes/µm² (p05–p95 208 – 11,410) | the surface to *beat*, not copy |

**The headline finding: the discriminating optimum sits ~4× above the native zona density,
and its upper edge is set by geometry rather than by adhesion.** The zona was never
optimised to sort sperm by DNA integrity, so copying its density is not the target.

![predicted curve](../results/figures/fig1_predicted_curve.png)

---

## 2. Status of the project's central claim

> *Sperm quality discrimination is a function of ligand surface density, and an optimal
> density window exists that maximises separation between sperm with low and high DNA
> fragmentation.*

**Supported, with one load-bearing assumption and one correction.**

- **An optimum exists — but only because ligands occupy space.** The adhesion model alone
  predicts a *threshold and plateau*, not a peak: once ligands outnumber receptors, pairing
  saturates and adding ligand neither helps nor hurts. The fall-off on the high side comes
  entirely from **steric crowding** of tethered epitopes. Without that term there is no
  upper edge and no window. This is a real result and it is falsifiable: if crowding is
  weaker than modelled, discrimination should plateau rather than peak.
- **The lower edge is real and sharp**, set by the receptor density of the weaker
  population: below it, neither population holds.
- ⚠️ **The assumption everything rests on:** that the two populations differ *only* in
  functional SLeX-receptor surface density, with low receptor density standing in for high
  DNA fragmentation. **Nothing in the assembled literature establishes that link.** It is
  an assumption, not a measurement, and it is the first thing the experiment should test.

---

## 3. Stage results

### Stage 1 — data assembly ([detail](01_stage1_verification.md))

All 16 brief accessions exist; the role claim fails for 6 (5 `MISCHARACTERISED`,
1 `UNRESOLVED`). **Five of the six "egg-coat filament" accessions are wrong — only 8BQU
holds.** Found **28YJ / EMD-56971**, a native chicken egg-coat filament missing from the
brief. Human ZP1–4 carry **20 sequons, 16 presentable, 3 with experimental occupancy
evidence** (all ZP3). SLeX conformer ensembles obtained from GlycoShape (`GS00014` and 47
SLeX-bearing glycans).

### Stage 2 — filament, mesh, GATE 1 ([detail](02_pang_extraction_traced_params_filament.md))

The filament was **propagated by crystallographic symmetry**, never predicted: 8BQU's 3₂
screw, applied 7 times, reproduces a rise of **157.973 Å on every step**, matching c/3 to
0.0000 Å. Measured diameter **10.07–10.94 nm**.

Zona-scale chain: 3.5 ng protein → **4.3×10⁹ ZP3 copies** → **68 m of filament per zona** →
**6.0% volume fraction** → **23–41 nm pore**.

| GATE 1 | Verdict |
|---|---|
| (a) **restated** — zona-side ZP3 copy number vs >10⁹ | **PASS** (3.7–5.9×10⁹) |
| (b) **graded** — pore vs 40/100 nm exclusion | **PASS over 25/27 of the sweep**, flag at the upper end |
| (c) dimensions — filament diameter, zona thickness | **PASS** |

### Stage 3 — human SLeX geometry

Epitope density written as an explicit product so the one measured term and the three
unmeasured fractions stay visibly separate. Vertical envelope measured from MD ensembles:
the epitope sits **27.3 ± 2.5 Å** from its anchor and sweeps a **13.1 Å** envelope by
conformational freedom alone.

### Stage 4 — mesh to plane

Geometric conversion is negligible (<0.1%); the deliverable is the assumption list.
**The material one: the zona is a kPa hydrogel, the plate is rigid.** A compliant surface
deforms around the head, recruits epitopes into contact and lets bound epitopes share load.
The plane-projected density is therefore an **upper bound** on what a rigid plate presents.

### Stage 5 — contact patch

Contact against a rigid plate is a **spherical cap**, not the plan-view area: the head face
has a ~8 µm radius of curvature, giving **0.19–8.3 µm²** contact, about **5× smaller** than
the projected area. Epitopes per contact event: **10²–10⁴**.

**Dual-ligand AND-gate: ABANDON in favour of serial two-step selection** — conditional on
the ligands targeting segregated receptor populations. Ligand availability is *not* the
obstacle (~1,070 copies of each of two types fit in one patch). Receptor topography is:
Kerr 2002 found ZP3 sites ~20% acrosomal / ~80% postacrosomal and **ZP2 sites postacrosomal
only**, so an apical patch cannot reach both.

### Stage 6 — discrimination map

![discrimination map](../results/figures/fig2_discrimination_map.png)

| Bond model | Ridge density | Ridge shear | Retention high / low |
|---|---|---|---|
| Slip | 6,091/µm² | 5.4 dyn/cm² | 0.87 / 0.13 |
| Catch–slip | 19,117/µm² | 78.7 dyn/cm² | — |

**The catch term moves optimal shear 14.5×.** It is switchable precisely because it changes
the recommendation, and it is a model choice, not an established property of a receptor
that has not been identified.

### Stage 7 — fabrication

**Six densities to fabricate** (log-spaced, 2.5 decades, top at the steric ceiling):

| # | epitopes/µm² | NN spacing (nm) | vs window | steric availability |
|---|---|---|---|---|
| 1 | 76 | 57.5 | below | 1.00 |
| 2 | 236 | 32.5 | below | 0.99 |
| 3 | 740 | 18.4 | below | 0.97 |
| 4 | 2,316 | 10.4 | **in window** | 0.90 |
| 5 | **7,249** | 5.9 | **in window ← predicted optimum** | 0.70 |
| 6 | 22,690 | 3.3 | above | 0.05 |

**Mixing formula** (plate capacity still outstanding from you):

```
sites/µm²       S = C[pmol/cm²] × 6.022e23 / 1e8 = C × 6022
mole fraction   f = target_density / (S × coupling_efficiency)
mix ratio       biotin-SLeX : free biotin = f : (1 − f)
```

Lookup table over capacities 1–125 pmol/cm² in `params/stage7_mixing_lookup.csv`.
⚠️ **A nominal mixing ratio is not a measured surface density.** `coupling_efficiency` must
be calibrated, and every achieved density verified on a witness surface.

**Rinse protocol:** 5.4 dyn/cm² (and 78.7 for the catch case) = **54 µL/min** in a
100 µm × 1 mm channel. Incubate static → ramp flow over seconds, not stepped → wash 10 s →
count *in situ* → all densities in one session with one sperm sample.

---

## 4. Sensitivity analysis

Mandatory for every headline number, and the results are uncomfortable in a useful way.

**Stage 3 density** — spread 2.9 orders of magnitude, dominated by what is *not* measured:

| Factor | Fold effect |
|---|---|
| accessibility | **10.0×** |
| occupancy | 4.0× |
| SLeX per glycan | 4.0× |
| subunit areal density (*the measured term*) | 3.1× |
| sequons per repeat | 1.7× |

**Stage 7 optimum** — 80 draws over six unmeasured parameters spanning up to two orders of
magnitude each (`kd_M`, `k_off0_s`, `conformality`, `k_force`, `x_beta`, `cv_receptor`):

- the **optimum stays at density #5 in 84% of draws** (79 of 80 draws separate at all)
- the optimal **shear** varies from 0.6 to 60 dyn/cm² (p16–p84) — two orders of magnitude
- achievable difference at each draw's optimum: median **0.68** (p16–p84 0.20–0.77)

(Percentiles move by a few points between Monte Carlo runs; the committed values are those
in `results/stage7_fabrication.json`. The 84% figure and the location of the optimum are
stable across reruns, which is the part the prediction rests on.)

**Reading: the *location* of the optimum is robust; the *absolute retention* and the
*required shear* are not.** That is why the recommendation is a density to fabricate and a
shear to *scan*, not a single operating point.

---

## 5. Corrections to the brief

| # | Brief said | Finding |
|---|---|---|
| 1 | 4 Nishio PDB entries are egg-coat filaments | Only **8BQU** is. 8RKI is crystal form I (dimers); 8RKE/8RKF are ZP2 domains; the EMDB maps are single-particle tetramers |
| 2 | Uromodulin is the ZP-module filament template | Valid for fold, **not for geometry**: 62.5 Å/180° vs 158 Å/−120°. The source authors say so explicitly |
| 3 | GATE 1(a): compare structural density to ~300 molecules/µm² | **Category error.** That figure is sperm-side (30,000 sites/sperm ÷ ~100 µm² head). Gate restated against zona-side copy number |
| 4 | SLeX is ~85% of ZP N-glycans | **Not in Pang 2011** and still unverified. All three genuine ZP families contain zero-SLeX members |
| 5 | FUT5–ZP Kd ≈ 50 nM | Measured value is **42.82 nM** (Chiu 2007) |
| 6 | Pang 2011 SI holds occupied glycosites | **Moot** — it is a released-glycan study; site occupancy was never measured by anyone |
| 7 | Build a mouse filament patch | **No mouse or human egg-coat filament exists.** Built on fish (8BQU) by homology |
| 8 | Zona thickness 10–31 µm | Correct for human; **mouse is 6.2 µm** and the mouse model needs that value |

Confirmed exactly: the 158 Å rise, the left-handed double-helix architecture, the AlphaFold
filament warning (verbatim), core-2-only SLeX on O-glycans, mouse receptor Bmax/Kd and the
20% acrosomal split, and the selectin shear-threshold anchors (800 sites/µm², 0.7 dyn/cm²).

---

## 6. What is still missing

| Item | Status | Consequence |
|---|---|---|
| Streptavidin plate capacity | **USER_REQUIRED** | mixing ratios stay a formula + lookup table |
| Receptor-density ↔ DNA fragmentation link | **ASSUMPTION** | the discrimination claim rests on it entirely |
| Human SLeX receptor identity | not established | selectin kinetics are an explicit proxy; absolutes uncertain |
| Zona-side ZP3 density in molecules/µm² | **NOT_FOUND** | GATE 1(a) restated against copy number instead |
| Site-resolved SLeX occupancy | never measured | Stage 3 is capacity-bounded with an occupancy sweep |
| SLeX fraction of N-glycans (85%) | unverified | contributes to the 4× SLeX/glycan spread |
| Shear-threshold vanishing density (1500–2000/µm²) | partially verified | only the qualitative trend is confirmed |

---

## 7. Three things that would most improve the model

1. **Measure accessibility.** It is the single largest source of spread (10×) and it is a
   structural question that a protease-protection or lectin-titration experiment on intact
   zonae could answer.
2. **Test whether the receptor is a catch bond.** It moves the recommended wash shear 14.5×,
   which is the difference between a working protocol and a failed one.
3. **Validate the receptor-density assumption** on sorted high- and low-fragmentation
   populations, directly. If it fails, the density window is irrelevant.

---

## 8. Assumptions that would change the answer if wrong

- ZP3 is the limiting type-I subunit, one per filament repeat (forced by the 36:47:17 mass
  fractions being inconsistent with 1:1 stoichiometry)
- the mouse volume fraction transfers to human (only the dimensionless quantity is carried)
- the fish filament's geometry transfers to human ZP
- load is shared equally among bonds — this **flatters** retention
- flagellar thrust is not in the force term, though it is comparable to drag at these shears
- the RSA disc-jamming coverage (0.547) describes a randomly coupled surface

---

## 9. Reproducing

```bash
python3 -m venv .venv && .venv/bin/pip install -r zona_slex/requirements.txt
cd zona_slex
../.venv/bin/python scripts/verify_accessions.py          # Stage 1
../.venv/bin/python scripts/sweep_filament_structures.py
../.venv/bin/python scripts/verify_uniprot_sequons.py
../.venv/bin/python scripts/audit_glycan_resources.py
../.venv/bin/python scripts/extract_pang2011.py
../.venv/bin/python scripts/build_filament.py             # Stage 2
../.venv/bin/python scripts/stage2_mesh_and_gate1.py
../.venv/bin/python scripts/stage3_human_slex.py          # Stages 3-4
../.venv/bin/python scripts/stage5_contact_patch.py       # Stage 5
../.venv/bin/python scripts/stage6_discrimination.py      # Stage 6
../.venv/bin/python scripts/stage7_fabrication.py         # Stage 7
../.venv/bin/python scripts/make_figures.py
../.venv/bin/python scripts/build_parameter_table.py
../.venv/bin/python tests/test_pipeline.py                # 41 tests
```

Runs on CPU in minutes; no GPU required. All public data, plus one user-supplied paywalled
PDF used read-only (its text is not committed; only extracted facts with citations).

---

## 10. Three bugs the tests caught

Recorded because each would have changed a reported conclusion:

1. **Ogston pore formula** used `√(π/φ)` instead of `1/√φ`, inflating the modelled pore by
   √π to 51–81 nm and making GATE 1(b) read FAIL across the whole sweep.
2. **Linked-map inheritance** took the first cross-referenced EMDB entry, so 28YJ (chicken)
   inherited 62.5 Å from the human uromodulin maps its deposition cites. Fixed by requiring
   the map to link *back* to the model.
3. **The "catch bond" was not a catch bond.** With `x_catch` (0.10 nm) below the slip
   compliance (0.35 nm) the function is monotonically increasing — an ordinary slip bond,
   mislabelled. The corrected compliances put the lifetime maximum at 27 pN, inside the
   measured selectin range, and a test now asserts the dip exists.
