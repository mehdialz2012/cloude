# SLeX Sperm-Selection Plate — project archive

Structure-derived SLeX presentation geometry and laboratory prototype specification.
All stages 1-8 complete. 52 regression tests pass. Runs on CPU in minutes; no GPU needed.

## Start here

| File | What it is |
|---|---|
| `docs/SLeX-Plate-Design-Report.docx` | **The report.** 20 pages, 17 sections, 18 tables, 2 figures |
| `docs/03_final_report.md` | Same findings in markdown, with the bug log |
| `docs/01_stage1_verification.md` | Accession verification and the gap report |
| `docs/02_pang_extraction_traced_params_filament.md` | Pang 2011 extraction, parameter tracing, filament build |
| `params/parameters.csv` | **61 parameters**, each with source, locator, verification method, confidence flag |

## Headline numbers

| Quantity | Value |
|---|---|
| Target density window | 2,225 - 20,370 motifs/um2 (centre 6,733) |
| Robust optimum | 7,249 motifs/um2 - best in 84% of 80 parameter draws |
| Recommended wash shear | 5.4 dyn/cm2 (slip) / 78.7 (catch) - a 14.5x uncertainty |
| Tether stand-off | 2.7 - 3.4 nm |
| Steric ceiling | 23,884 motifs/um2 (hard geometric bound) |
| Native zona density | 1,707/um2 (p05-p95 208 - 11,410) |

## Layout

```
src/zona_slex/      library modules
  fetch.py            cached public-database access
  sequons.py          N-X-S/T enumeration, capacity vs occupancy
  parameters.py       the provenance table as code
  filament.py         crystallographic symmetry propagation
  zona_mesh.py        zona shell, volume fraction, pore size, accessible layer
  glycan_geometry.py  MD conformer ensembles, epitope tether
  epitope_density.py  density product model + mesh-to-plane
  contact_patch.py    sperm head contact mechanics
  adhesion.py         stochastic multivalent adhesion, catch/slip, steric ceiling
  fabrication.py      biotin mixing, rinse protocol
  kit.py              coating series, assay feasibility, flow, donor pilot
scripts/            one runnable step per stage (see Reproducing below)
tests/              52 regression tests
params/             23 CSVs - parameter table and every stage's swept outputs
results/            13 JSONs - raw machine-readable output, plus figures/
docs/               written deliverables
data/external/      cached database responses (re-downloadable)
```

## Reproducing

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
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
../.venv/bin/python scripts/stage8_kit_spec.py            # Stage 8 (kit)
../.venv/bin/python scripts/make_figures.py
../.venv/bin/python scripts/build_parameter_table.py
../.venv/bin/python tests/test_pipeline.py                # 52 tests
node scripts/make_report_docx.js                          # the .docx
```

## Still blocking (4 of 61 parameters)

- plate biotin capacity - replaced by a measurement, not resolved
- receptor-density to DNA-fragmentation link - ASSUMED, test it first
- SLeX fraction of ZP N-glycans (the "85%") - not traceable to a primary source
- L-selectin shear-threshold vanishing density - only the qualitative trend confirmed

## Not included

The Pang et al. 2011 PDF and its extracted text are excluded for copyright. Only the
extracted facts, each with a page/column locator, are in `src/zona_slex/pang2011.py`.

## Scope

This pipeline does NOT predict clinical performance. It narrows an experimental search
space. All structural and sequence inputs are public.
