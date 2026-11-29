# Phase 2 — Pang 2011 extraction, parameter tracing, and the filament build

**Status:** Pang 2011 extracted. 6 of the 11 unverified numbers traced to primary sources,
2 corrected, 1 found to be a category error. Stage 2 filament built by symmetry and
GATE 1(c) passed on a measured value. Blocking parameters: **13 → 7**.

Decisions 1–4 from [`01_stage1_verification.md`](01_stage1_verification.md) §8 were
delegated to me; §6 below records what I chose and why.

Reproduce with:

```bash
../.venv/bin/python scripts/extract_pang2011.py     # Pang 2011 glycan table
../.venv/bin/python scripts/build_filament.py       # Stage 2 symmetry propagation
../.venv/bin/python scripts/build_parameter_table.py
../.venv/bin/python tests/test_stage1.py            # 22 tests
```

---

## 1. Pang et al. 2011 — what the paper actually gives

The supplied PDF is the 4-page main article. The Supporting Online Material (Materials and
Methods, Figs S1–S10, Table S1) is a separate file and was **not** included.

### 1.1 The site-occupancy question is moot

I expected the SI to carry per-sequon occupancy. It cannot: this is a **released-glycan**
glycomics study. Glycans were liberated by PNGase F (N-) and reductive elimination (O-) from
tryptic digests of **pooled ZP from 195 oocytes**, then permethylated and analysed by
MALDI-TOF/TOF. The glycans were never attached to identified Asn positions in the first
place, so no site-resolved occupancy map exists to extract — from the main text or the SI.

**This changes the Stage 3 plan rather than merely delaying it.** Site-resolved SLeX
occupancy is not "missing pending access"; it has not been measured. Stage 3 must therefore
produce a capacity-bounded density with an explicit occupancy sweep, and say so.

### 1.2 What it gives instead — better than expected

The main text pins down **SLeX multiplicity per glycan**, verbatim, with every m/z:

| Family | SLeX antennae | m/z |
|---|---|---|
| Biantennary | 0 / 1 / 2 | 2966.6 · 3140.7, 3589.9, 3764.0 · 3314.8, 3764.0, 3938.1 |
| Triantennary | 0 / 1 / 2 / 3 | 3777.1 · 3951.2 · 4125.2, 4574.8, 4748.6 · 4299.3, 4748.6, 4922.6 |
| Tetraantennary | 0 / 1 / 2 / 3 / 4 | 4587.5 · 4761.6 · 4935.8, 5384.9, 5559.0 · 5109.4, 5559.0, 5733.1 · 5733.1 |

→ **SLeX per ZP N-glycan ∈ [0, 4].** This is the factor converting occupied sequons into
epitopes, and it is now a measured quantity rather than an assumption. Transcribed into
[`src/zona_slex/pang2011.py`](../src/zona_slex/pang2011.py) and
`params/pang2011_zp_n_glycans.csv`.

Five further constraints, each quoted with a locator:

- **Core-2 O-glycans carry exactly one SLeX; core-1 carry none.** Confirms the brief exactly.
- **Sulfation is absent** — trace on N-glycans, none detected on O-glycans, MECA-79 negative.
  So 6-sulfo-SLeX is *not* a design target (do not use GlycoShape `GS00805`), and the Stage 6
  proxy kinetics must be the **unsulfated** ones, since sulfation strongly modulates selectin
  binding.
- **The extended sialyl-Lewisˣ-Lewisˣ antenna does not add an epitope.** The Lewisˣ is
  *internal*: `NeuAc(a2-3)Gal(b1-4)[Fuc(a1-3)]GlcNAc(b1-3)Gal(b1-4)[Fuc(a1-3)]GlcNAc`. It
  roughly doubles the tether length of the terminal epitope without increasing epitope count
  — so it raises the Stage 3 vertical envelope and the Stage 7 tether recommendation, not the
  density. Present in 6 of the 12 assigned species. Easy to double-count; don't.
- **One of four observed N-glycan families is follicular-fluid contamination** (the
  non-core-fucosylated, α2-6 sialylated one). Including it would dilute the apparent SLeX
  fraction.
- **The receptor is not a selectin.** *"Because human spermatozoa do not express selectins,
  the major egg-binding protein is very likely a lectin with a binding specificity that
  overlaps with the selectins."* This is the formal warrant for the brief's instruction to
  treat selectin kinetics as an explicit proxy and label all absolute Stage 6 output uncertain.

Also useful: SLeX-BSA bound the **sperm head** (supports the Stage 5 premise); free SLeX
inhibited sperm-ZP binding at **100–500 µM** and SLeX-BSA at **0.5–2 mM** — real
measurements on the real system that bracket the weak monovalent potency the brief expects.
These are competition-assay inhibitory concentrations and are **not** K_d values.

### 1.3 The 85% figure is still unverified

The brief's "~85% of N-glycans carry SLeX" is **not in Pang 2011**. The paper's quantitative
statement is about competitors — *"other antigens must be substantially less than 1% of the
glycome"* — which bounds rivals, not SLeX itself. And all three genuine ZP families contain
zero-SLeX members (m/z 2966.6, 3777.1, 4587.5), so the fraction is strictly below 1 and
cannot be inferred from family assignment. Resolve by finding the review the brief means, or
by digitising the Fig. 1 peak intensities — which would make it *derived*, with error bars.

---

## 2. Parameters traced to primary sources

### 2.1 Confirmed exactly

| Parameter | Value | Source |
|---|---|---|
| Mouse sperm ZP3 B_max | **185,000 sites/sperm**, K_d **67 nM** | Kerr et al., *Biol Reprod* 2002;66:1585 (PMID 12021035) |
| Mouse sperm ZP2 B_max | **500,000 sites/sperm**, K_d **200 nM** | same |
| ZP3 sites over acrosomal cap | **~20%**, remainder postacrosomal; ZP2 postacrosomal only | same |
| L-selectin shear-threshold density | **800 sites/µm²** | Greenberg, Brunk & Hammer, *Biophys J* 2000;79:2391 (PMID 11053118) |
| Rolling-flux maximum | **0.7 dyn/cm²** | same |

The Greenberg system is worth noting: **sLeX-coated microspheres on an L-selectin substrate
at titrated site density** — the cell-free analogue of the very surface this project is
designing, which makes it the most transferable anchor available.

### 2.2 Corrected

- **FUT5–ZP K_d is 42.82 nM, not ~50 nM.** Chiu et al., *J Cell Sci* 2007;120:33 report
  42.82 pmol/ml by Scatchard. Recorded as measured. (FUT5 remains a *candidate* receptor;
  Pang 2011 says the receptor is unidentified.)
- **Rolling-flux maximum is a range, not a point.** 0.7 dyn/cm² (Greenberg 2000) vs
  **1.2 dyn/cm²** (Langmuir 2002;18:5881, same lab, reduced site densities). Stage 7 must
  sweep **0.7–1.2**, not pick one.

### 2.3 🚩 GATE 1(a) is a category error

The brief asks for the computed **zona structural ligand density** to be compared against
"~300 molecules/µm²", expecting the structural number to exceed it, with the ratio read as a
"productively-engaged fraction".

Tracing the "~30,000 sites" figure: Thaler & Cardullo, *J Biol Chem* 1996;271:23289
(PMID 8798528) — *"the saturation binding isotherm revealed that there are approximately
30,000 binding sites, ascribed to ZP3, with an EC50 of 1.29 nM."* Those are **sites on the
sperm**, titrated with solubilized ZP. And 30,000 ÷ a mouse sperm head area of order 100 µm²
≈ 300/µm².

**So 300 molecules/µm² is a sperm-side receptor density, not a zona ligand density.**
Dividing a zona ligand density by it does not give an engaged fraction — it divides the two
opposite sides of the same interaction. I searched for a zona-side ~300/µm² figure and found
none; the parameter is recorded `NOT_FOUND`.

Note also that Kerr 2002 gives **185,000** sites/sperm for the same quantity Thaler gives as
**30,000** — a ~6× disagreement between the two primary sources, which is itself a reason not
to build a pass/fail gate on either.

**Proposed restatement of GATE 1(a):**
1. Validate the zona structural density against a **zona-side** copy number — the brief's
   ">10⁹ ZP3 copies" divided by zona surface area (that copy number still needs tracing).
2. Carry 300/µm² and 185,000 sites/sperm into **Stage 6** as the receptor-side density,
   where they belong and where they are genuinely needed.

### 2.4 Bonus: real sperm–ZP kinetics the brief did not include

Thaler & Cardullo also give, for the actual mouse sperm–ZP system:

- k_on = **3.2 × 10⁶ M⁻¹ min⁻¹**
- **biphasic** dissociation: k_off = 0.161 min⁻¹ (low-affinity) and **0.0023 min⁻¹**
  (high-affinity ⇒ ~7 min bond lifetime); K_d 50 nM and 0.72 nM
- **Hill coefficient 1.72**

The Hill coefficient is the strongest experimental justification this project has for
modelling adhesion as **multivalent** rather than 1:1 — direct evidence of cooperative
engagement in the real system. ⚠️ Beware a coincidence: Thaler's low-affinity K_d is also
~50 nM, the number the brief attaches to FUT5. Different measurements, different systems;
do not merge them.

### 2.5 GATE 1(b) rests on a conference abstract

The "impermeable to 40–100 nm" claim traces to *Hum Reprod* 2022;37(Suppl 1) abstract
**P-257** — *"ZPs of all species and stages blocked efficiently the pass of 100 nm-sized
nanospheres"*, with 40 nm exclusion being **ZP4-dependent** (notable here, since ZP4 was
Pang's most abundant human ZP protein). That is a conference abstract, not a peer-reviewed
full paper, and counter-evidence exists (~28 nm ZnO particles may cross, though inferred
rather than tested).

**Recommendation:** keep (b) as a gate but demote it from pass/fail to graded — a modelled
pore **>100 nm is a hard failure**, while **40–100 nm is flagged for review**.

---

## 3. Stage 2 — filament built by symmetry propagation ✅

PDB 8BQU does not contain the filament. Its asymmetric unit holds one fZP3 subunit (chain A,
298 residues), the two halves of a hatching-enzyme-cleaved fZP1 (chains B and C, 165 + 159),
and a 7-sugar N-glycan (chain D). The filament is regenerated by the 3₂ screw along *c*.
That regeneration **is** the brief's "propagate by helical symmetry".

Space-group operators come from gemmi's crystallographic tables — not hand-typed.

```
PDB 8BQU   space group P 32 2 1
cell  a = b = 59.059 Å   c = 473.919 Å   γ = 120°

Axial screw operations about c (2 found):
  -y,x-y,z+2/3     fold=3  t_c=0.6667  rise=315.946 Å  twist=+120.0°  right-handed
  -x+y,-x,z+1/3    fold=3  t_c=0.3333  rise=157.973 Å  twist=-120.0°  left-handed   <- generator
```

Both operators describe the same physical helix; the minimal-rise one is the
subunit-to-neighbour step. **Choosing the wrong one would double the rise and halve every
areal density downstream** — so the selection is asserted in a regression test.

Built 7 asymmetric units (66,430 atoms). Rise realised **in the built coordinates**:

```
axial steps between consecutive subunit centroids (Å):
  [157.973, 157.973, 157.973, 157.973, 157.973, 157.973]
|realised − predicted from c/3| = 0.0000 Å   -> CONSISTENT
```

The 2-fold operations of P 3₂ 2 1 are deliberately excluded: they relate separate filaments
in the lattice, not successive subunits within one, so applying them would fuse distinct
filaments into a single object and corrupt every measurement.

### 3.1 GATE 1(c) — filament diameter: PASS on a measured value

Radial distance of all 66,430 atoms from the screw axis (Cartesian x = y = 0):

| | median | p95 | p99 | max |
|---|---|---|---|---|
| radius (Å) | 38.74 | 50.34 | 54.70 | 61.22 |
| **diameter (nm)** | | **10.07** | **10.94** | 12.24 |

Brief states 10–14 nm. Measured **10.07–10.94 nm** → **within range**. This is now a
measurement from coordinates, not a quoted figure. (The max is one outermost atom and is not
a sensible diameter; the p99 is reported as the value.)

### 3.2 ⚠️ The resolved N-glycan is *buried* — and that constrains the accessible layer

Chain D is a 7-sugar N-glycan (NAG-NAG-BMA-MAN-NAG-GAL-MAN) on fZP3 N184, which the source
paper reports as contributing to filament architecture and as protected from digestion in the
native complex. Its measured radial position:

- glycan tip reaches r = **56.35 Å**
- protein p95 surface r = 50.18 Å → glycan is **+6.17 Å** beyond it
- outermost protein atom r = 61.22 Å → glycan is **−4.87 Å**, i.e. **inside** it

**The only experimentally resolved N-glycan on an egg-coat filament does not reach the
filament's outer surface.** So an occupied sequon does **not** imply a presented epitope, and
Stage 3 must not treat occupancy as sufficient for accessibility — exactly the trap the
brief's "do not count epitopes buried in the 3D mesh" instruction anticipates, now with a
concrete structural instance.

Caveat against over-reading it: this is a short *structural* fish glycan, not a human
bi-/tri-/tetra-antennary SLeX glycan. Those are far longer and may well project. Treat it as
a caution requiring per-site accessibility computation, not as a general rule.

---

## 4. Parameter table

**47 parameters; blocking 13 → 7.**

| Confidence | n |
|---|---|
| `primary_verbatim` | 22 |
| `deposited` | 7 |
| `derived` | 7 |
| `UNVERIFIED_BRIEF` | 4 |
| `primary_cited` | 3 |
| `NOT_FOUND` | 2 |
| `annotation_exp` | 1 |
| `USER_REQUIRED` | 1 |

Still blocking:

1. `gate1.mouse_zp3_functional_density` — `NOT_FOUND`; gate needs restating (§2.3)
2. `sperm.contact_patch_area` — `NOT_FOUND`; blocks Stage 5 entirely
3. `fab.streptavidin_site_density` — `USER_REQUIRED`
4. `glyc.slex_fraction_of_n_glycans` — the 85% figure (§1.3)
5. `gate1.zona_thickness` — not yet traced
6. `adh.monovalent_slex_affinity` — selectin monovalent affinity not yet traced
7. `adh.shear_threshold_vanishes` — qualitative behaviour confirmed, the 1500–2000 endpoint not

---

## 5. Tests

22 regression tests, all passing. New in this phase: the minimal-rise screw selection, the
built-coordinate rise matching c/3 on *every* step (not just the mean), and a plausibility
bound on the measured diameter.

---

## 6. Decisions taken

With decisions 1–4 delegated:

1. **Filament template — 8BQU primary, 28YJ as cross-check.** 8BQU is the ZP3/type-II
   heteropolymer architecture mammals actually use, it is the only egg-coat template with
   recoverable helical parameters, and at 2.7 Å it is the highest resolution available. 28YJ
   (chicken, 4.6 Å) has no deposited helical parameters, so it cannot supply rise/twist
   directly; it is downloaded and retained for independent geometric comparison.
2. **Pang 2011 — proceed with the main text**, and treat site-resolved occupancy as *not
   measured* rather than *not obtained* (§1.1). Stage 3 output will be capacity-bounded with
   an occupancy sweep.
3. **Unverified numbers — traced before modelling**, which is what this phase did. The
   GATE 1(a) category error vindicates that ordering: had I modelled first, I would have
   tuned a geometry module to match a number that does not describe the zona.
4. **Streptavidin capacity — parameterised**, as the brief directs. Stage 7 will emit a
   formula plus a lookup table over a plausible capacity range, never a nominal ratio.

---

## 7. Scope statement

This pipeline does **not** predict clinical performance. It narrows an experimental search
space. The novelty claim is density versus sperm **quality discrimination**, not density
versus capture **yield**. All public data, plus one user-supplied paywalled PDF used as a
read-only source.
