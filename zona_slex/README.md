# Structure-derived SLeX presentation geometry for a sperm-selection surface

A reproducible computational pipeline that computes, **from structure**, the surface density
and spacing at which the human zona pellucida presents sialyl-Lewis-x (SLeX) to sperm — then
converts that into a fabricable target density window for a synthetic selection surface.

**Claim under test:** sperm *quality* discrimination is a function of ligand **surface
density**, and an optimal density window exists that maximises separation between sperm with
low and high DNA fragmentation.

**Novelty framing:** titrating ligand density to optimise capture **yield** is already
published (antibody-coated microfluidic surfaces; biotinylated-HA on streptavidin beads,
where an optimum was found). The novelty here is density versus **quality**, not yield.
Every output is framed accordingly.

**This pipeline does NOT predict clinical performance.** It narrows the experimental search
space. Public data only; no proprietary datasets.

---

## Status — ALL SEVEN STAGES COMPLETE

**Read [`docs/03_final_report.md`](docs/03_final_report.md) first.** It is the deliverable.

| Stage | Deliverable | Status |
|---|---|---|
| 1 | Data assembly, accession verification, gap report | ✅ [`docs/01_stage1_verification.md`](docs/01_stage1_verification.md) |
| 1b | Pang 2011 extraction, parameter tracing, filament build | ✅ [`docs/02_pang_extraction_traced_params_filament.md`](docs/02_pang_extraction_traced_params_filament.md) |
| 2 | Filament by symmetry + mesh + VALIDATION GATE 1 | ✅ all three gates pass |
| 3 | Human SLeX density, spacing, vertical envelope | ✅ |
| 4 | Mesh-to-plane conversion | ✅ |
| 5 | Sperm contact patch + dual-ligand verdict | ✅ |
| 6 | Multivalent adhesion + discrimination map | ✅ |
| 7 | Fabrication deliverable + predicted curve | ✅ [`docs/03_final_report.md`](docs/03_final_report.md) |

61 provenance-tracked parameters, 41 regression tests, 4 parameters still blocking
(one of which is the streptavidin plate capacity, which is yours to supply).

### The answer

| Deliverable | Value |
|---|---|
| **Target density window** | **2,225 – 20,370 epitopes/µm²** (centre 6,733) |
| **Most robust optimum** | **≈ 7,250 epitopes/µm²** — best in 84% of 80 parameter draws |
| **Recommended wash shear** | **5.4 dyn/cm²** (slip) / **78.7** (catch) — a 14.5× design uncertainty |
| **Tether stand-off** | **2.7 – 3.4 nm**, measured on MD conformer ensembles |
| **Steric ceiling** | **23,884 epitopes/µm²** — hard geometric bound |
| **Native zona density** | 1,707/µm² (p05–p95 208–11,410) — the surface to *beat*, not copy |

**Headline: the discriminating optimum sits ~4× above native zona density, and its upper
edge is set by geometry, not adhesion.** The zona was never optimised to sort sperm by DNA
integrity.

⚠️ **The claim rests on one unverified assumption**: that the two populations differ only in
functional SLeX-receptor density, with low density standing in for high DNA fragmentation.
Nothing in the assembled literature establishes that. Test it first.

![predicted curve](results/figures/fig1_predicted_curve.png)

### Eight corrections to the original brief

1. Only **8BQU** of the four named Nishio entries is a filament (8RKI is dimers)
2. Uromodulin is **not** a valid source of egg-coat helical parameters (62.5 Å/180° vs 158 Å/−120°)
3. GATE 1(a)'s "~300 molecules/µm²" is a **sperm-side** receptor density — a category error
4. "SLeX = 85% of ZP N-glycans" is **not in Pang 2011** and remains unverified
5. FUT5–ZP K_d is **42.82 nM**, not ~50 nM
6. Pang 2011 site occupancy is **moot** — a released-glycan study never assigned sites
7. **No mouse or human egg-coat filament exists**; built on fish 8BQU by homology
8. Mouse zona is **6.2 µm** thick, not the human 10–31 µm

Confirmed exactly: the 158 Å rise, left-handed double helix, the AlphaFold filament
warning, core-2-only O-glycan SLeX, mouse receptor Bmax/Kd and the 20% acrosomal split,
and the selectin shear-threshold anchors.

---

## Layout

```
params/     the provenance-tracked parameter table and all verification CSVs
  parameters.csv                 EVERY number, with source + confidence flag
  accessions_verified.csv        per-accession verdicts
  filament_structures_sweep.csv  exhaustive EMDB filament sweep
  sequons_zp.csv                 N-X-S/T sequons with occupancy evidence tier
  slex_conformers.csv            GlycoShape SLeX-bearing entries
  glycan_resource_audit.csv      resource-by-resource availability verdicts
src/zona_slex/
  fetch.py         cached public-database access (all network reads go through here)
  sequons.py       sequon enumeration; separates capacity from occupancy
  parameters.py    the parameter table as code, with confidence vocabulary
scripts/           one runnable step per Stage-1 task
data/external/     on-disk cache of every database response (reproducibility)
docs/              written deliverables
results/           machine-readable JSON outputs
```

## Reproducing Stage 1

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cd zona_slex
../.venv/bin/python scripts/verify_accessions.py
../.venv/bin/python scripts/sweep_filament_structures.py
../.venv/bin/python scripts/verify_uniprot_sequons.py
../.venv/bin/python scripts/audit_glycan_resources.py
../.venv/bin/python scripts/build_parameter_table.py
../.venv/bin/python tests/test_stage1.py        # 19 regression tests
```

Responses are cached under `data/external/`; pass `--refresh` to re-fetch.

## Rules this repo follows

- **Never invent a number.** A value not locatable in public data is recorded as
  `NOT_FOUND` and the pipeline stops and asks.
- **Structural density ≠ functional density.** Never equated.
- **Propagate filaments by symmetry**, never by free folding or free prediction.
- **No general structure predictor for glycan geometry** without a glycan-aware check.
- **Nominal mixing ratios are not measured surface densities** and are never reported as such.
- Sensitivity analysis is mandatory for every headline number; report ranges, never a single
  golden value.
