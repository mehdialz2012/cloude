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

## Status

| Stage | Deliverable | Status |
|---|---|---|
| 1 | Data assembly + accession verification + gap report | ✅ **Done** — [`docs/01_stage1_verification.md`](docs/01_stage1_verification.md) |
| 1b | Pang 2011 extraction + parameter tracing + filament build | ✅ **Done** — [`docs/02_pang_extraction_traced_params_filament.md`](docs/02_pang_extraction_traced_params_filament.md) |
| 2 | Filament patch by symmetry + VALIDATION GATE 1 | 🟡 **Partial** — filament built from 8BQU, rise verified, GATE 1(c) passed; GATE 1(a) needs restating, 1(b) evidence is weak |
| 3 | Human model, SLeX density, vertical envelope | ⛔ Blocked — site occupancy was never measured; needs capacity-bounded sweep |
| 4 | Mesh-to-plane conversion | ⏳ Pending |
| 5 | Sperm contact patch | ⛔ Blocked — contact area `NOT FOUND` |
| 6 | Multivalent adhesion + discrimination map | ⛔ Blocked — kinetics unverified |
| 7 | Fabrication deliverable | ⛔ Blocked — streptavidin capacity `USER_REQUIRED` |

**Read [`docs/01_stage1_verification.md`](docs/01_stage1_verification.md) §7–8 first.** It
lists what is missing and the four decisions needed before modelling starts.

### Stage 1 headline findings

- All 16 accessions in the brief **exist**; the role claim fails for **6 of 16**
  (5 `MISCHARACTERISED`, 1 `UNRESOLVED`; 10 `CONFIRMED`). **Five of the brief's six
  "egg-coat filament" accessions are wrong — only 8BQU holds.**
- **8BQU** (medaka/fish ZP3 + choriogenin H, 2.7 Å, P 3₂ 2 1) is the one egg-coat filament
  with full helical geometry. The brief's **158 Å rise = c/3 = 157.973 Å**, twist −120°,
  left-handed. Provenance fully resolved.
- ⭐ **28YJ / EMD-56971** — a native **chicken** egg-coat filament (cryo-EM, 4.6 Å) — was
  missing from the brief. It is the only cryo-EM egg-coat filament in existence, though it
  carries **no deposited helical parameters**, so it cannot supply rise/twist directly.
- 🚩 **No mouse or human egg-coat filament structure exists.** Stage 2 must build by homology
  onto a fish or chicken template, making the cross-species step an explicit assumption.
- 🚩 Uromodulin is **not** a valid source of egg-coat helical parameters (62.5 Å/180° vs
  158 Å/−120°); the source authors say so explicitly. Comparator only.
- Human ZP1–4 carry **20 sequons, 16 presentable, only 3 with experimental occupancy
  evidence** (all ZP3).
- ✅ SLeX conformer ensembles **are** available — GlycoShape `GS00014`, 5 population-weighted
  clusters, CC BY 4.0 — plus 47 entries presenting SLeX on N-glycans and core-2 O-glycans.
- ❌ Pang 2011 SI is paywalled; **0 of 22** public GlyConnect ZP3 O-glycans carry SLeX.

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
