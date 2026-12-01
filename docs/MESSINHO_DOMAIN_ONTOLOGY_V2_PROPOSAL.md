# MESSINHO – Domain Ontology v2 Proposal

**Status:** proposal only; not wired into runtime or database  
**Branch target:** `feature/messinho-conversation-engine`  
**Purpose:** extend the current 14-domain taxonomy without breaking existing records.

## 1. Compatibility rules

1. Preserve every existing domain identifier exactly:
   `mathematics`, `physics`, `chemistry`, `biology`, `medicine`, `ethics`, `risk_management`, `banking`, `financial_markets`, `statistics`, `sports_science`, `football`, `computer_science`, `general`.
2. Add new top-level domains only through a coordinated code + database migration proposal. Do not return an unknown domain from the runtime classifier before the database constraint is updated.
3. Represent medical specialties and scouting specialties as controlled `subdomain` identifiers beneath stable parent domains. Do not create near-duplicate root domains such as both `medicine` and `neurology` unless a future schema decision explicitly requires it.
4. Keep `topic` as a human-readable subject label; use stable machine identifiers for domain and subdomain.
5. Existing records without a subdomain remain valid and are treated as `subdomain: null`.

## 2. Proposed top-level domains

| Stable ID | Scope |
|---|---|
| mathematics | Arithmetic, algebra, geometry, calculus, linear algebra, optimization, numerical methods |
| statistics | Probability, inference, regression, Bayesian methods, causal inference, time series, forecasting validation |
| physics | Mechanics, energy, thermodynamics, waves, electricity, fluids, biomechanics foundations |
| chemistry | General, organic, inorganic, physical and biochemical foundations |
| biology | Cell biology, genetics, molecular biology, evolution, physiology foundations |
| geography | Physical geography, human geography, climatology, geospatial analysis, demographics |
| psychology | Cognitive, developmental, social, personality, educational and applied psychology |
| neuroscience | Neuroanatomy, neurophysiology, neural networks, cognition, memory, plasticity and brain systems |
| medicine | Clinical and biomedical knowledge, with explicit specialty subdomains below |
| sports_science | Exercise physiology, training science, biomechanics, motor control, performance and recovery |
| football | Football laws, match models, tactics, positions, team and competition context |
| computer_science | Computing foundations, software engineering, databases, security, AI and data systems |
| linguistics | Linguistics, grammar, semantics, pragmatics, morphology, phonetics and lexicography |
| banking | Banking products, balance sheets, lending, capital and liquidity |
| financial_markets | Equities, bonds, funds, derivatives, market structure and portfolio theory |
| risk_management | Risk identification, measurement, stress testing, uncertainty and model risk |
| ethics | Applied, research, medical, professional and AI ethics |
| general | Cross-domain reasoning, source literacy and concepts that do not yet fit a specialist domain |

This preserves the existing 14 IDs and proposes four additions: `geography`, `psychology`, `neuroscience` and `linguistics`.

## 3. Medical subdomain taxonomy

Parent domain: `medicine`

| Subdomain ID | Required coverage |
|---|---|
| medicine.anatomy | Gross anatomy, functional anatomy, tissue and organ relationships |
| medicine.physiology | Organ-system function, regulation, homeostasis and mechanisms |
| medicine.neurology | Central/peripheral nervous system, neurological examination concepts, diseases and evidence |
| medicine.orthopaedics | Bones, joints, ligaments, tendons, spine, injury mechanisms and treatment principles |
| medicine.internal_medicine | Cardiovascular, pulmonary, renal, endocrine, gastrointestinal, infectious and metabolic medicine |
| medicine.surgery | Surgical principles, perioperative care, complications and specialty boundaries |
| medicine.pathology | Disease mechanisms, inflammation, tissue changes and pathology interpretation |
| medicine.pharmacology | Drug classes, mechanisms, interactions, contraindications and evidence |
| medicine.sports_medicine | Sports injuries, load, return-to-sport evidence and prevention |
| medicine.evidence_based_medicine | Study design, guideline appraisal, diagnostic accuracy, evidence grading and uncertainty |

Neuroscience remains a separate cross-disciplinary parent domain. Medical neurology concepts may link to neuroscience concepts using typed graph relations such as `related_to`, `prerequisite_of` and `applies_to`.

## 4. Professional scouting subdomain taxonomy

Parent domain: `football`; cross-links to `sports_science`, `psychology`, `statistics` and `risk_management`.

- `football.player_identity_and_data_quality`
- `football.position_and_role_models`
- `football.technical_analysis`
- `football.tactical_analysis`
- `football.physical_profile`
- `football.cognitive_and_decision_analysis`
- `football.defensive_analysis`
- `football.attacking_analysis`
- `football.goalkeeper_analysis`
- `football.video_and_event_analysis`
- `football.match_context_and_opposition`
- `football.league_and_competition_context`
- `football.youth_and_age_relative_development`
- `football.talent_identification`
- `football.player_projection_and_uncertainty`
- `football.injury_availability_and_return_to_play`
- `football.squad_building_and_team_needs`
- `football.recruitment_and_transfer_strategy`
- `football.contract_and_market_analysis`
- `football.scout_calibration_and_quality`

A player rating must never be treated as an isolated truth. It must state data coverage, role, league/competition context, sample size, uncertainty, source quality and the distinction between observed performance and projected potential.

## 5. Lexicography and vocabulary model

Parent domain: `linguistics`

Lexical entries should be stored as structured records, not as one flat word list. Proposed fields:

- `lemma`, `language_code`, `script`, `part_of_speech`;
- `senses[]` with sense-specific definitions and domain labels;
- `inflections[]` and morphology/word-formation information;
- `synonyms[]`, `antonyms[]`, `collocations[]`;
- `examples[]` with source/rights metadata or original authored examples;
- `register`, `regional_variant`, `dialect`, `technical_domain`;
- `pronunciation`/phonetic fields only where licensed and supported;
- `source_provenance`, `rights_status`, `review_status`, `version`.

Coverage metrics must distinguish unique lemmas, senses, inflected forms, multiword expressions, technical terms and dialect variants. A large raw token count is not a measure of vocabulary mastery.

## 6. Cross-domain relationship types

Preserve existing graph relations and standardize the following semantics:
- `prerequisite_of`: concept A is required before concept B.
- `extends`: B deepens or generalizes A.
- `related_to`: meaningful association without a prerequisite claim.
- `applies_to`: principle or method is used in a target domain.
- `derived_from`: conclusion or concept is derived from specified concepts/evidence.
- `contradicts`: incompatible claims requiring conflict review.
- `measured_by`: construct is operationalized by a metric or instrument.
- `causes_or_contributes_to`: causal relation; requires evidence and must not be inferred from correlation alone.
- `analogous_to`: structural analogy, explicitly not identity.

Every causal link must carry evidence and limitations. Similarity must never silently become causation.

## 7. Competency levels and academic targets

Retain the graph's four content levels:
- foundational
- intermediate
- advanced
- specialist

Add assessment targets as a separate field, not as a knowledge-level replacement:
- `undergraduate`
- `masters_target`
- `doctoral_research_target`
- `professional_specialist_target`

A target label is a curriculum/assessment requirement only. It is not a claim that MESSINHO has achieved that qualification. Promotion requires repeated unseen assessments, transfer, counterexamples, error diagnosis, evidence appraisal and, for medical specialties, review by qualified subject-matter professionals.

## 8. Required implementation and migration sequence

1. Extend schema contract with nullable `subdomain`, `assessment_target` and controlled vocabulary fields, after inspecting current table definitions and existing API projections.
2. Create a migration proposal with additive check constraints/lookup tables and rollback plan. Do not apply it in this step.
3. Add a pure ontology module with stable IDs, parent relationships, aliases and classification precedence.
4. Add classifier tests for German/English terminology, ambiguous terms, medical specialty disambiguation, football context and legacy-domain compatibility.
5. Map all 23 core concepts, 25 technical candidate concepts and 100 capability IDs to proposed domains/subdomains and prerequisites. Keep candidate knowledge inactive.
6. Connect retrieval to the ontology and test cross-domain concept linking without changing player scoring.
7. Only then author and rights-review subject curricula and lexical packs.

## 9. Acceptance criteria

- All 14 legacy domain IDs remain valid and unchanged.
- New domains are additive and cannot be returned before the coordinated migration is ready.
- Medical and scouting subdomains have unique stable IDs and parent validation.
- Ambiguous classification returns multiple candidates or `general`/clarification rather than an unjustified forced label.
- Existing records without subdomains still load.
- Every active concept has provenance, rights status, evidence/limitations and a review policy.
- No candidate is auto-activated; no model weights, player scores or Production systems are changed by ontology updates.


## Implementation checkpoint — 29 November 2026

- A pure, read-only classifier/mapping module now exists at `backend/messinho-domain-ontology.js`.
- It preserves all legacy domain identifiers and separately flags proposed new domains and subdomain storage requirements.
- All 100 scouting capability IDs map to declared football subdomains. Mapping status remains `ontology_mapped_not_execution_verified`.
- The 23 active core concepts and 25 technical candidate concepts are mapped in `docs/MESSINHO_ONTOLOGY_V2_COVERAGE_MAP.md`.
- Additive migration proposal: `supabase/migrations/20261129010000_messinho_ontology_v2_fields.sql`. It is not applied.
- Automated tests cover taxonomy compatibility, medical specialties, new domains, all 100 capability mappings, all 23 core concepts, all 25 technical candidates and migration safety.
- The ontology module does not write to the database, modify the legacy classifier, activate candidate knowledge or alter player ratings.
