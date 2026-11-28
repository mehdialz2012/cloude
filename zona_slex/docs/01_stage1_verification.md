# Stage 1 — Data assembly, accession verification, and gap report

**Status: Stage 1 complete. Stage 2 modelling NOT started — it is blocked, see §7.**

Everything below was produced by code in this repository against live public databases.
Nothing is quoted from memory. Re-run with:

```bash
python scripts/verify_accessions.py            # PDB/EMDB verification
python scripts/sweep_filament_structures.py    # exhaustive EMDB filament sweep
python scripts/verify_uniprot_sequons.py       # UniProt + N-X-S/T enumeration
python scripts/audit_glycan_resources.py       # GlycoShape / GlyConnect / Pang 2011
python scripts/build_parameter_table.py        # provenance table + blocking list
```

---

## 1. Headline verdict

**Every accession in the brief exists. None is a typo. But the role the brief assigns fails
for 6 of 16, and the single most important structure for this project was not in the brief
at all.**

Machine-adjudicated tally over the brief's 16 accessions (`params/accessions_verified.csv`):

| Verdict | n | Meaning |
|---|---|---|
| `CONFIRMED` | **10** | the brief's role claim holds |
| `MISCHARACTERISED` | **5** | entry exists, the brief's role claim is wrong |
| `UNRESOLVED` | **1** | exists and is plausibly a filament, but its own map could not be confirmed |

Plus **9** further entries verified that the brief did not name (`NOT_IN_BRIEF`).

**Five of the brief's six "egg-coat filament" accessions are wrong. Only 8BQU holds.**

The brief's central structural premise — that Nishio et al. 2024 contributed a set of
"egg-coat filament structures" — is wrong in substance. That paper deposited six X-ray
structures and two cryo-EM maps. **Exactly one of them (8BQU) is a filament.** The rest are
isolated domain crystal structures and a single-particle tetramer.

The one genuinely load-bearing correction: there is **no mouse and no human egg-coat
filament structure in the PDB or EMDB.** Stage 2 as written ("build a patch of mouse zona
filament… propagate by helical symmetry") cannot be executed from a mouse template, because
none exists. It must be executed by homology onto a **fish** or **chicken** template.

---

## 2. PDB / EMDB verification

### 2.1 Egg-coat group — Nishio et al., Cell 2024, 187:1440
`doi:10.1016/j.cell.2024.02.013` · PMID 38490181 · 6 PDB entries, 2 EMDB maps

Role assignments below are taken from the paper's own Data Availability statement and Key
Resources table, retrieved in full text, not inferred.

| Accession | What it actually is | Method | Res. | Brief's claim | Verdict |
|---|---|---|---|---|---|
| **8BQU** | fZP1/fZP3 complex, **crystal form II** — *pseudo-infinite filament* | X-ray | 2.7 Å | "filament structure" | ✅ **CORRECT — the only filament** |
| 8RKI | fZP1/fZP3 complex, **crystal form I** — *dimers*, weak head-to-head contacts | X-ray | 4.2 Å | "filament structure" | ⚠️ **NOT a filament** |

> ⚠️ **8RKI is a trap.** Its deposition title reads *"…native vertebrate egg coat filament
> **fragment**"*, and it has a 3₁ screw along *c* giving a tidy repeat of
> 255.07/3 = **85.02 Å**. That number is **crystal packing, not a biological helical rise** —
> the paper states form I contains dimers and that form II (8BQU) is the biologically
> relevant filament. The verifier therefore ranks the paper's description above the
> deposition title, and labels the 85 Å repeat as packing-only so it can never be picked up
> as a rise. 8RKF behaves the same way (59.56 Å, packing only).
| 8RKE | hZP2-N1N2N3 (human ZP2 N-terminal region) | X-ray | 2.7 Å | "filament structure" | ⚠️ **NOT a filament** |
| 8RKF | hZP2-N1N2 (human ZP2 domains) | X-ray | 2.7 Å | "filament structure" | ⚠️ **NOT a filament** |
| **8RKG** | cleaved xZP2-N2N3 (*Xenopus*) | X-ray | 2.9 Å | **omitted** | ➕ missing from brief |
| **8RKH** | **mZP2-N2N3 (mouse)** | X-ray | 1.9 Å | **omitted** | ➕ missing — *the only mouse ZP coordinate set here* |
| EMD-19276 | cleaved xZP2-N2N3 **tetramer**, C1 | cryo-EM | 4.6 Å | "filament map" | ⚠️ single-particle, `aggregation_state=particle` |
| EMD-19277 | cleaved xZP2-N2N3 **tetramer**, C2 | cryo-EM | 4.6 Å | "filament map" | ⚠️ single-particle |

**8BQU is the filament template.** Organism: *Oryzias latipes* (medaka — a **fish**).
Components: ZP3 (`UniProt Q91184`) + Choriogenin H, the fish ZP1 homologue (`P79817`).

### 2.2 The "158 Å helical rise" — provenance resolved

The brief's figure is correct, and now traced to its origin:

- 8BQU space group **P 3₂ 2 1** (Int. Tables 154), cell **c = 473.919 Å**.
- A 3-fold screw along *c* ⇒ rise per subunit = **c/3 = 157.973 Å**.
- 3₂ is a **left-handed** screw ⇒ twist **−120°**/subunit; full 360° pitch = *c* = 473.919 Å.
- The authors state it themselves: *"the **158 Å** helical rise of the fVE filament… is
  remarkably consistent with the structural repeat of ~150 Å suggested by early EM studies
  of the mZP."*

So 158 Å is a **crystallographic screw rise in a fish vitelline-envelope filament** — not a
mouse or human measurement. The ~150 Å mouse EM repeat is the nearest mouse anchor and is a
*secondary citation* at present (Nishio's refs 8/17/49, not yet retrieved).

The architecture claim also verifies verbatim: *"two protofilaments consisting of type I
(ZP3) and type II (ZP1/ZP2/ZP4) components interlock into a **left-handed double helix**
from which the NTRs of type II subunits protrude."*

⚠️ **Implementation note:** 8BQU's deposited assembly is only the asymmetric heterotrimer.
The filament does **not** exist in the coordinate file — it must be generated by applying
the P 3₂ 2 1 symmetry operators along *c*. That generation step *is* the brief's
"propagate by helical symmetry, do NOT free-fold."

### 2.3 ⭐ Structure missing from the brief: a second egg-coat filament

An exhaustive EMDB sweep (23 vocabulary + author queries, 28 unique entries) found:

| Accession | Content | Method | Res. |
|---|---|---|---|
| **28YJ** / **EMD-56971** | *"Molecular basis of ZPD homopolymerization: cryo-EM structure of a native vertebrate egg coat filament"* — native **chicken ZPD homopolymeric filament** | cryo-EM | 4.6 Å |

`aggregation_state = filament`. UniProt **A0A8V0ZX78** (ZPD_CHICK). Released 2026-03-18.

This is the **only cryo-EM egg-coat filament in existence** and the second egg-coat filament
of any kind.

⚠️ **But it carries no deposited helical parameters** (`applied_symmetry` gives only point
group C1, with no `delta_z`/`delta_phi`). So 28YJ/EMD-56971 **cannot supply a rise and twist
directly** — those would have to be measured from the map or model. It remains valuable as an
independent geometric cross-check, but it is not a drop-in substitute for 8BQU.

Two deposition caveats worth knowing:
- The PDB polymer entity is described as **"Uromodulin"** — a deposition misannotation;
  SIFTS maps it correctly to ZPD_CHICK.
- EMDB lists its primary citation as Fadini et al., *Nat Methods* 2026, *"AlphaFold as a
  prior…"* (`doi:10.1038/s41592-026-03047-4`) — a **methods** paper. The structure appears to
  have been deposited alongside it. Treat the citation as provisional.

### 2.4 Uromodulin group — ZP-module filament template

| Accession | Content | Helical params deposited | Verdict |
|---|---|---|---|
| **6TQL** / EMD-10554 | elastase-treated human UMOD filament | **rise 62.7 Å, twist −179.9°, C1** | ✅ genuine helical filament |
| **6TQK** / EMD-10553 | **native** human UMOD filament, 3.35 Å | **rise 62.5 Å, twist 180.0°, C1** | ➕ **omitted from brief — the better template** |
| 6ZS5 / EMD-11388 | human UMOD "filament core" (Stanisich 2020, *eLife*) | **none deposited** | ✅ is a filament, but yields no rise/twist |
| 6ZYA | "extended" human UMOD filament core | — | ⚠️ **UNRESOLVED** — its own map could not be confirmed (see below) |
| 7PFP / EMD-13378 | full-length native UMOD filament, 6.1 Å | none deposited | ➕ omitted |
| 9NU1/9NU2/9NU3 | UMOD filament **lattice** (Chang 2025, *Structure*) | 9NU2: rise 63.78 Å, twist 178.8° | ➕ omitted — lattice packing is relevant to mesh geometry |

**On 6ZYA.** A cryo-EM model inherits helical parameters from *its own* map, so the verifier
requires the candidate map to link **back** to the model before accepting it. EMD-11388 is
cross-referenced from 6ZYA but lists only 6ZS5 among its models, so the link was refused and
6ZYA is left `UNRESOLVED` rather than silently given EMD-11388's properties. Its actual map
is most likely EMD-11471 (*"Extended cryo-EM map of native human uromodulin filament core"*),
which has no deposited helical parameters either. Non-blocking: 6TQK/EMD-10553 is the
template of choice regardless.

This bidirectional guard is not pedantry. Without it, **28YJ** (chicken ZPD) inherits
62.5 Å from the human uromodulin maps that its deposition cross-references — a wrong number
that would have propagated silently into the geometry table.

🚩 **Important methodological correction.** The brief proposes uromodulin as *"the ZP-module
filament template."* The same authors state the opposite for geometry: the egg-coat polymer
*"has significantly different helical parameters than homopolymeric UMOD and lacks its
characteristic zig-zag pattern,"* while sharing *"the same overall architecture."*

Uromodulin rise ≈ 62.5 Å / twist ≈ 180° (2 subunits/turn) versus egg-coat 158 Å / −120°
(3 subunits/turn). These are **not interchangeable**. Use **8BQU** for helical parameters;
uromodulin is a *comparator* for fold and assembly logic only.

### 2.5 Reference ZP-N structures

| Accession | Content | Organism | Caveat |
|---|---|---|---|
| 3D4C | ZP-N domain of ZP3, crystal form I | **Mouse** | ⚠️ Solved as an **MBP fusion** (MBP + linker + ZP3) |
| 3NK4 | Full-length sperm receptor ZP3, 2.0 Å | **Chicken** (*Gallus gallus*) | ⚠️ **Avian, not mammalian** — the brief implies a generic reference |
| 3D4G, 3EF7, 5OSQ | siblings of Monné 2008 (`10.1038/nature07599`) | — | omitted from brief |
| 3NK3 | sibling of Han 2010 (`10.1016/j.cell.2010.09.041`) | — | omitted from brief |

### 2.6 SLeX–selectin geometric references — both fully confirmed

| Accession | Content | Res. | Verdict |
|---|---|---|---|
| **1G1T** | E-selectin lectin/EGF + **SLeX** (Somers 2000, *Cell* 103:467) | **1.5 Å** | ✅ ideal geometric reference |
| **4CSY** | E-selectin lectin/EGF/2×SCR + **sialyl Lewis X** (Preston 2016, *JMCB* 8:62) | 2.41 Å | ✅ confirmed |

Both human E-selectin. Siblings omitted: 1G1Q, 1G1R, 1G1S, 4C16.

---

## 3. UniProt and sequon enumeration

All accessions confirmed. **ZP3 and ZP4 were not given in the brief**; resolved as
`P21754` (ZP3_HUMAN) and `Q12836` (ZP4_HUMAN).

| Protein | Accession | Length | Sequons | Mature | Annotated occupied | **Experimental evidence** | O-sites |
|---|---|---|---|---|---|---|---|
| ZP1 | P60852 | 638 | 4 | 2 | 2 | **0** | 0 |
| ZP2 | Q05996 | 745 | 6 | 6 | 2 | **0** | 1 |
| ZP3 | P21754 | 424 | 4 | 4 | 3 | **3** | 3 |
| ZP4 | Q12836 | 540 | 6 | 4 | 4 | **0** | 1 |
| **Total** | | | **20** | **16** | **11** | **3** | 5 |

Counts independently re-derived with a bare regex over the raw sequences — exact match.

Two results that constrain everything downstream:

1. **Capacity is 16, not 20.** Four sequons sit in propeptides removed before secretion
   (ZP1 N561/N596; ZP4 N470/N474) and can never be presented on the zona surface.
2. **Only 3 sequons in all of human ZP1–4 have experimental occupancy evidence** — ZP3
   N125, N147, N272 (ECO:0000269). The other 8 "occupied" annotations are by-similarity or
   automatic. Human ZP site-resolved occupancy is essentially unavailable from public
   annotation. By contrast uromodulin has 8/8 experimentally evidenced sites — a useful
   positive control that the enumeration machinery works.

---

## 4. Glycan and glycosite resources

| Resource | Purpose | Verdict |
|---|---|---|
| **GlycoShape** | SLeX 3D conformer ensemble | ✅ **AVAILABLE** |
| **GlyConnect** | reported ZP glycan structures | ⚠️ **PARTIAL** — ZP3 only |
| GlyGen | annotation cross-check | ❌ **UNREACHABLE** |
| **Pang et al. 2011 SI** | occupied glycosites + SLeX assignments | ❌ **BLOCKED (paywalled)** |

### 4.1 GlycoShape — SLeX ensembles available ✅

The published `api-docs` page renders no endpoint list, so the working endpoints were taken
from the GlycoShape-calling code in GlyContact (`BojarLab/glycontact`):
`https://glycoshape.org/api/available` (3024 glycans) and `https://glycoshape.org/api/pdb/{id}`.

**Standalone SLeX tetrasaccharide: GlycoShape `GS00014`**, GlyTouCan `G00054MO` /
`G87205VF` / `G07675NG`. IUPAC `Neu5Ac(a2-3)Gal(b1-4)[Fuc(a1-3)]GlcNAc` — exactly the
brief's determinant.

- **5 population-weighted conformer clusters**: 34.71 / 24.03 / 21.65 / 16.36 / 3.24 %
- Downloaded ensemble: 5 `MODEL` records, 535 atoms
- MD provenance: GLYCAM_06j, GROMACS, 300 K, 1 bar, 150 mM salt; 14 rotatable bonds
- Licence **CC BY 4.0** (stated in the file's own REMARK header)

**47 further entries present SLeX in context**, which matters more than the standalone
epitope for Stage 3:
- as a terminal epitope on complex N-glycans (`GS00022`, `GS00024`, `GS00026`, `GS00032`)
- on **core-2 O-glycans** — e.g. `GS00215`
  `Neu5Ac(a2-3)Gal(b1-4)[Fuc(a1-3)]GlcNAc(b1-6)[Gal(b1-3)]GalNAc`, which is precisely the
  core-2 presentation the brief describes
- 6-sulfo-SLeX (`GS00805`)

This satisfies the brief's requirement for a glycan-aware conformer approach, with
population weights, so the vertical epitope envelope can be computed as a weighted
distribution rather than from a single guessed conformer.

*(Note: the Hugging Face mirror `RosettaCommons/GlycoShape` is gated — HTTP 401 — and is
not the route used. An initial sub-agent check reported SLeX as "NOT FOUND"; that was
wrong, and was overturned by querying the metadata mirror directly.)*

### 4.2 GlyConnect — ZP3 only ⚠️

Records exist for **ZP3 (`P21754`, GlyConnect id 634)** and UMOD only. ZP1, ZP2 and ZP4
return server errors, i.e. no record.

ZP3 carries **22 reported glycan structures**, tissue annotated *"Urogenital System >
Embryonic Structure > Ovum > Zona Pellucida"* — all **O-linked**, **core-1 and core-2**.
This independently corroborates the brief's statement that ZP O-glycans are core-1/core-2.

⚠️ But these are structures reported *for the protein*, **not per-sequon occupancy**. They
cannot be converted into a site-resolved occupancy map. And on inspection the set is
dominated by sialylated core-1/core-2 species **without** the α1-3 fucose — so GlyConnect
does **not** substitute for Pang 2011 on SLeX assignment.

### 4.3 Pang et al. 2011 — the hard blocker ❌

*"Human sperm binding is mediated by the sialyl-Lewis(x) oligosaccharide on the zona
pellucida."* Science 2011;333:1761–4. PMID **21852454**.

Europe PMC reports: **no PMC record**, `isOpenAccess = N`, `hasSuppl = N`. The brief's
expectation is confirmed — the occupied-glycosite and SLeX assignments are **not** in any
public repository and must be extracted manually from the publisher's SI.

---

## 5. Compute environment

No GPU is present in this container (`nvidia-smi` absent). This does **not** block the
pipeline: Stages 2–6 as specified are symmetry propagation, geometric analysis, projection
and a stochastic adhesion model — all CPU-bound and comfortably within the "single research
GPU" budget. Only an optional MD refinement of placed glycans would want a GPU, and
GlycoShape's pre-computed ensembles are designed exactly to avoid that.

Environment: Python 3.13, numpy 2.5.5, scipy 1.18.1, pandas 3.1.1, biopython 1.88.

---

## 6. Provenance parameter table

`params/parameters.csv` — 27 parameters, each with source, locator, verification method and
confidence flag. Confidence vocabulary is defined in `src/zona_slex/parameters.py`.

| Confidence | n | Meaning |
|---|---|---|
| `UNVERIFIED_BRIEF` | 11 | asserted in the brief, **not yet traced to a primary source** |
| `deposited` | 7 | read straight from a database record, machine-checked |
| `derived` | 4 | computed from deposited values by a stated formula |
| `primary_verbatim` | 1 | quoted from retrieved primary text |
| `primary_cited` | 1 | one citation step removed |
| `annotation_exp` | 1 | database annotation with experimental evidence code |
| `NOT_FOUND` | 1 | searched, not located |
| `USER_REQUIRED` | 1 | user must supply |

---

## 7. 🚩 What is missing — blockers before Stage 2

### 7.1 Structural: no mouse or human filament template

Stage 2 says *build a mouse zona filament patch; propagate by helical symmetry; do not
free-predict*. **No mouse or human egg-coat filament structure exists.** Available templates:

| Template | Organism | Type | Geometry |
|---|---|---|---|
| **8BQU** | medaka (fish) | X-ray filament, 2.7 Å | rise 158 Å, twist −120°, left-handed |
| **28YJ** / EMD-56971 | chicken | cryo-EM filament, 4.6 Å | ZPD homopolymer |
| 6TQK/6TQL | human | cryo-EM, helical | rise 62.5 Å — *different geometry, comparator only* |

Mouse coordinates exist only as isolated domains (**8RKH** mZP2-N2N3 at 1.9 Å; **3D4C**
mouse ZP3 ZP-N as an MBP fusion). So the mouse model must be built by **homology onto the
fish filament frame**, and the cross-species step becomes an explicit, sensitivity-swept
assumption rather than an implementation detail. **This needs your decision — see §8.**

The brief's AlphaFold warning is confirmed verbatim and should be honoured: *"Because
AlphaFold has no explicit knowledge of the concept of filament, top-scoring models… consisted
of either circular or linear, but artificially stretched, arrangements of subunits."* The
authors' own 75 human-ZP models were all circular or non-physically stretched.

### 7.2 Eleven numeric assertions not yet traced to a primary source

The brief's *structural* assertions proved largely mischaracterised, so its *numeric*
assertions get the same treatment before entering any headline number. None of these is
assumed correct or incorrect — each is simply unverified:

- Mouse ZP3 ~30,000 sites / ~300 molecules µm⁻² · *GATE 1(a)*
- Zona impermeable to 40–100 nm particles · **GATE 1(b), the hard geometry gate**
- Zona thickness 10–31 µm (typ. 13–18) · *GATE 1(c)*
- Filament diameter 10–14 nm · *GATE 1(c)* — checkable directly against 8BQU/28YJ
- SLeX ≈ 85 % of human ZP N-glycans · **drives the Stage 3 headline density**
- Selectin shear threshold ~800 sites µm⁻²; vanishes at 1500–2000 · *Stage 6*
- Rolling-flux maximum ~0.7 dyn cm⁻²; stable rolling > ~0.4 dyn cm⁻² · *Stages 6–7*
- Monovalent SLeX–selectin affinity sub-mM–mM · *Stage 6*
- FUT5–ZP *K*d ~50 nM · *Stage 6*
- Mouse ZP3 *B*max 185,000 sites/sperm (*K*d 67 nM); ZP2 500,000 (*K*d 200 nM); 20 % of ZP3
  over the acrosomal cap · *Stage 6*

### 7.3 Two genuinely absent inputs

- **`sperm.contact_patch_area` — NOT FOUND.** Human sperm apical/acrosomal contact area is
  not yet sourced. **Blocks Stage 5 entirely**, and therefore epitopes-per-contact-event and
  the dual-ligand AND-gate feasibility question. Needs a morphometry source plus an explicit
  contact-mechanics assumption (curved compliant head against a rigid plate).
- **`fab.streptavidin_site_density` — USER_REQUIRED.** Already designated yours in the brief.
  Until it arrives Stage 7 emits a formula plus a lookup table over a capacity range, never
  a nominal ratio.

### 7.4 Pang 2011 SI — paywalled

Blocks site-resolved SLeX occupancy, i.e. *which* of the 16 mature sequons actually carry
SLeX. Without it, Stage 3 can only produce a capacity-bounded density with an explicit
occupancy-fraction sweep.

---

## 8. Decisions I need from you

1. **Filament template.** Build the mouse/human model on **8BQU** (fish, 2.7 Å, full helical
   geometry) or **28YJ** (chicken, 4.6 Å, cryo-EM, closer phylogenetically to mammals but
   a ZPD homopolymer rather than a ZP3/ZP1 heteropolymer)? My recommendation: **8BQU as
   primary** — it is the ZP3/type-II heteropolymer architecture that mammalian zona actually
   uses, and it is the only template with deposited helical parameters — with **28YJ as an
   independent geometric cross-check**.
2. **Pang 2011 SI.** Can you supply it? If not, I proceed with an occupancy-fraction sweep
   and label every Stage 3 absolute density as capacity-bounded.
3. **The 11 unverified numbers.** Shall I spend the next phase tracing all of them to primary
   sources before any modelling (my recommendation), or do you want to supply the citations
   you had in mind?
4. **Streptavidin plate.** Manufacturer and part number when you have it.

---

## 9. Scope statement

This pipeline does **not** predict clinical performance. It narrows an experimental search
space: which ligand surface densities are worth fabricating and testing. Its novelty claim is
density versus sperm **quality discrimination**, not density versus capture **yield** — the
latter is already published for antibody-coated microfluidic surfaces and for
biotinylated-HA on streptavidin beads.

All public data. No proprietary datasets.
