# MESSINHO – Full Knowledge Architecture Audit v1

**Audit date:** 2026-11-29  
**Repository:** Dridi06/myScoutingDatabase  
**Inspected branch:** `feature/messinho-conversation-engine`  
**Scope:** repository source, knowledge modules, linguistic modules, capability registry/runtime, curriculum and governance documentation.  
**Environment boundary:** staging branch only. No database writes, migrations, deployment, model training or production access were performed for this audit.

## 1. Executive result

The repository already contains a meaningful knowledge foundation and governance architecture. It does **not** yet contain broad general-world knowledge at Master's level, medical doctoral-level competence, or a Duden-scale vocabulary. The next step is not to dump documents into a vector store. It is to expand the existing canonical knowledge graph, strengthen the reasoning/application layer, and prove each subject with independent assessments.

### Verified repository findings

| Area | Observed state | Correct interpretation |
|---|---|---|
| Core knowledge pack | 23 entries, 14 domains | All 23 are foundational-level, first-party curated entries |
| Canonical domain taxonomy | 14 domains | Geography and psychology are not explicit domains; medicine is a broad bucket, not separated into specialties |
| Knowledge graph | Concept builder, levels, typed relations, rights checks, versioning/review architecture documented | Architecture exists; content depth and live database population are not established by this source audit |
| Technical curriculum | 25 candidate concepts in v2 package | Candidate-only, not imported/activated; rights review pending |
| Linguistic profiles | 6 profiles: de, en, fr, es, ar, ar-tn | Profiles and deterministic language signals, not proof of fluent language generation |
| Built-in language detection lexicons | Approximately 442 listed forms across the six small per-language sets | Detection vocabulary only; not a dictionary or comprehensive lexical resource |
| Language knowledge access | Retrieves active first-party authored DB entries, up to 8 per response | A retrieval interface, not proof of a large populated lexicon; live row counts were not queried |
| Capability catalogue | 100 entries: 25 Analyse, 25 Bewertung, 25 Lernen, 25 Recherche | Registration in the catalogue is not equivalent to full execution or validated competence |
| Capability runtime | Dispatch and specialist-logic classifications exist | Runtime explicitly reports `completion_verified_count: 0`; end-to-end completion is not yet verified by this runtime contract |
| Rights registry | 4 exact works currently marked `verified_permitted` in code | Narrow, work-specific allowlist; not blanket permission for adjacent books, editions or websites |
| Training readiness | Existing project checkpoint records 65 candidate/draft examples and zero approved training examples | No claim of trained general-purpose model or expert-level linguistic ability is justified |

## 2. Existing knowledge that can be retained

### 2.1 Core Knowledge Pack

File: `backend/messinho-core-knowledge.js`

- Version 1.0.0; compact first-party authored runtime pack.
- 23 entries across mathematics, statistics, physics, chemistry, biology, medicine, sports science, banking, financial markets, risk management, ethics, computer science, football and general reasoning.
- Every entry is tagged `foundational`.
- Loaded directly in the Node runtime; no database lookup is needed for these entries.
- Retrieval is lexical overlap plus a domain boost, with a small result limit. It is not semantic deep reasoning or an expert textbook replacement.
- The module itself explicitly describes the pack as compact and non-exhaustive.

### 2.2 Knowledge graph and controlled learning

Files:
- `backend/messinho-knowledge-graph.js`
- `backend/messinho-domain-knowledge.js`
- `backend/messinho-knowledge-memory.js`
- `docs/MESSINHO_KNOWLEDGE_FOUNDATION.md`

The architecture supports canonical concepts, four knowledge levels (foundational, intermediate, advanced, specialist), prerequisites/relations, source provenance, evidence grading, rights checks, immutable versions and admin review. The domain-knowledge record builder requires a verified rights-registry entry and source provenance. The owner-scoped answer memory is explicitly a retrieval cache, not model-weight training.

The knowledge foundation document reports that graph tables are RLS-protected and backend-only. It also records historical zero-row observations. **This audit did not query the live staging database**, so current row counts and migration state remain unverified.

### 2.3 Language and vocabulary

Files:
- `backend/messinho-linguistic-intelligence.js`
- `backend/messinho-grammar-engine.js`
- `backend/messinho-semantic-relations.js`
- `backend/messinho-language-knowledge.js`

There are six language profiles and deterministic support for language detection, grammar signals, semantic cues, Arabic normalization, Arabizi and Tunisian Derja. The embedded detection sets contain only around 68–78 forms per language. They are intentionally small signal lexicons, not broad vocabularies. The language knowledge service reads current, active, first-party authored entries and formats grammar, lexicon, pragmatics and conversation content. It does not itself supply Duden-scale coverage.

## 3. Material gaps against the requested target

### 3.1 Missing explicit domains and specialties

The current canonical taxonomy contains 14 domains. The following requested domains are missing as explicit first-class taxonomies or are only covered indirectly:

- Geography / geosciences.
- Psychology and behavioural sciences.
- Neuroscience / neuroanatomy as a separate domain.
- Neurology, orthopaedics, internal medicine and surgery as distinct medical specialties.
- Anatomy, physiology, pathology, pharmacology and clinical evidence appraisal as independently assessable specialties.
- Linguistics / lexicography as a dedicated knowledge domain.
- Further specialist scouting subdomains such as opposition analysis, goalkeeper analysis, recruitment strategy, youth development, role-specific tactical models and video-event interpretation need a deliberate curriculum map.

The existing classifier is keyword-rule based. It must be expanded carefully with precedence and ambiguity tests; merely adding labels without subject coverage would not create expertise.

### 3.2 Depth and competence gap

- The active core pack has no intermediate, advanced or specialist entries.
- A curriculum outline is not equivalent to activated, source-backed knowledge.
- A concept's presence in a database is not proof that MESSINHO can explain it, solve unseen problems or identify its limits.
- A high-level medical target requires specialist-authored material, current clinical guidelines, evidence grading, contraindication/safety reasoning and review by qualified medical professionals. The system must not claim clinical qualification or replace a clinician.
- “Master's level” and “doctoral level” must be assessment targets, not labels assigned from document volume.

### 3.3 Vocabulary gap

- Six detection lexicons with approximately 442 listed forms are far from a comprehensive dictionary.
- No verified broad headword inventory, inflection database, pronunciation/phonetics layer, collocation database, domain terminology bank or lexicographic coverage metric was established in this audit.
- The existing language knowledge schema can host authored lexicon entries, but actual coverage needs a dedicated vocabulary corpus and license review.
- A Duden-like target should be defined by measurable headword, inflection, sense, example, collocation, register and regional-variant coverage—not by a vague “large vocabulary” count.

### 3.4 Reasoning and application gap

- The knowledge retrieval path is primarily lexical and bounded.
- The capability runtime distinguishes catalogue, dispatch and specialist logic, but reports zero completion-verified capabilities.
- We need subject-specific solvers, worked examples, transfer tasks, counterexamples, uncertainty handling and cross-domain case evaluations.
- The independent model architecture and local worker do not constitute a trained general-purpose model until there is an approved dataset, a trained checkpoint and successful quality evaluation.

## 4. Rights and source governance

The code-level rights registry currently contains four exact entries marked `verified_permitted`: one PLOS ONE VO2max article, two linear-algebra resources and one PMC cardiorespiratory-fitness article. This is a narrow allowlist, not a general approval of the source platforms or their other works.

The knowledge foundation document contains historical statements that refer to only two approved works and elsewhere to an empty allowlist. These statements are inconsistent with the currently inspected registry, which contains four verified entries. The document should be reconciled in a separate documentation correction after checking the exact source-review evidence and current database state.

For all new domains:
1. Review the exact work, edition, license, attribution, AI/TDM, derivative and commercial-use permissions.
2. Keep uncertain material quarantined.
3. Store compact independently worded concepts, not bulk book/PDF copies.
4. Record source URLs, edition, section, retrieval method, review date and evidence grade.
5. Require independent corroboration where the claim warrants it and human approval before activation.

## 5. Target architecture recommended

Build on the existing graph and runtime rather than creating a parallel store.

### A. Canonical subject ontology
Create first-class domains, subdomains, concept types, prerequisites, relations and competency levels. Add explicit domains for geography, psychology, neuroscience, lexicography and the requested medical specialties.

### B. Structured knowledge units
Each concept should carry:
- canonical key, title, definition and synonyms;
- foundational principle and mechanism;
- formulas, variables, units and assumptions where applicable;
- prerequisites and typed cross-domain links;
- worked examples, transfer examples and counterexamples;
- applicability, limitations and common misconceptions;
- source provenance, rights status, evidence grade and review date;
- assessment tasks and verified mastery evidence.

### C. Reasoning and application engines
Add domain solvers and assessment adapters for:
- mathematical derivation and numerical checks;
- physics models and dimensional analysis;
- biological/medical mechanism chains;
- statistical inference, causal reasoning and calibrated forecasting;
- psychological theory comparison and limits;
- scouting player-role fit, tactical context, development projection and transfer risk;
- lexical sense disambiguation, morphology, collocation and register.

### D. Lexical Intelligence
Build a rights-cleared lexicographic layer with headwords, senses, inflections, parts of speech, pronunciation where licensed, synonyms/antonyms, collocations, examples, register, dialect and specialist terminology. Connect lexical records to concepts in the knowledge graph.

### E. Competency verification
Use five assessment dimensions: conceptual accuracy, application, transfer, verification/criticism and explanation. Require multiple unseen tasks, counterexamples and error-diagnosis cases. Record results per subject and level; do not promote competence from a single answer.

### F. Specialist scouting knowledge
Create a dedicated high-depth curriculum for technical, tactical, physical, cognitive/decision-making, positional, goalkeeper, age-relative, league-context, video, recruitment, development and transfer analysis. Player-specific conclusions must be tied to actual data coverage and source quality.

## 6. Implementation sequence

1. **Ontology and schema audit:** map current taxonomy, graph schema, retrieval points, active records and all existing tests. No duplicate storage layer.
2. **Domain taxonomy v2:** add missing world-knowledge and specialist domains with classification tests and migration proposal. Do not apply a migration until separately authorized.
3. **Knowledge-unit contract v2:** add examples, counterexamples, formulas/units, misconceptions and assessment evidence while preserving backward compatibility.
4. **Curriculum packs:** build Mathematics/Statistics, Physics, Informatics, Biology/Geography, Psychology, Medical Sciences and Professional Scouting curricula as separate versioned packages.
5. **Lexical Intelligence v2:** establish licensed vocabulary sources and coverage metrics before ingestion.
6. **Reasoning/application:** connect each subject pack to executable, testable domain solvers and cross-domain reasoning tasks.
7. **Evaluation:** build per-domain benchmark sets, expert review workflows and transfer tests. Only report achieved levels supported by results.
8. **Training readiness:** separately assess dataset volume, rights, language balance, quality and model architecture. No training until approved data and a release gate exist.

## 7. Immediate next engineering task

Implement a **domain ontology v2 proposal and coverage matrix** on the staging branch:
- preserve all existing 14 domain identifiers;
- add missing domains and medical specialties without breaking existing records;
- define subdomain identifiers, classification precedence and aliases;
- map all 23 active core concepts to the new taxonomy;
- map the 25 technical candidate concepts without activating them;
- map the 100 scouting capability IDs to required knowledge domains and prerequisite concepts;
- add tests for classification ambiguity, backward compatibility and missing-domain detection.

Do not import large external corpora, activate candidate knowledge, change model weights, apply database migrations or deploy during this task.

## 8. Audit conclusion

MESSINHO has the beginnings of a governed knowledge system, not yet the breadth or demonstrated depth requested. The strongest existing assets are the versioned knowledge graph design, rights gate, compact core pack, language analysis modules, capability registry and specialist scouting runtime.

The next highest-value step is to formalize the expanded ontology and map every existing concept/capability into it. That creates the stable structure needed for deep, connected knowledge rather than an unstructured document pile.


## Addendum: Runtime knowledge-pack update — 2026-11-29

The counts in the original audit body are a historical snapshot of the earlier inspected revision, not the current runtime manifest. The current branch source `backend/messinho-core-knowledge.js` is version `1.8.0` (updated 2026-11-29). Its manifest and `tests/messinho-core-knowledge.test.js` now assert:

- **185 first-party curated runtime entries** across **20 domains**.
- 67 entries in the original core pack, 68 in the general-world pack and 50 in the medical/sports pack.
- Knowledge-level distribution: 71 foundational, 68 intermediate, 46 advanced and 0 specialist.

These counts describe static runtime entries only. They do not prove live database row counts, approved training examples, trained model weights, a released checkpoint, or expert-level competence.

A new bounded helper, `backend/messinho-project-knowledge-context.js`, now supplies relevant first-party core entries to the local cognitive router and natural conversation composer. Optional database concept/domain records are admitted only when active and explicitly marked `verified_permitted` for AI/TDM. The normal chat route in `backend/server.js` does not yet pass its dynamic database retrieval results into that context; this remains a protected, approval-gated integration task.

The new context helper, composer and router tests were added after the last fully verified PR-CI checkpoint. Their status is pending until a corresponding CI run is retrieved. No training data was approved, no model was trained, no database was mutated and no deployment was performed in this addendum.
