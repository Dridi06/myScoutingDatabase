-- MESSINHO Domain Ontology v2 – additive schema proposal.
-- STAGING branch only. This file is NOT applied by this commit.
-- No data is inserted, updated, deleted, activated or reclassified.
-- Align the persisted knowledge domains with all 20 curated runtime domains.
-- Apply only after a separately approved staging migration window.

alter table public.messinho_knowledge_concepts
  add column if not exists subdomain text,
  add column if not exists assessment_target text;

alter table public.messinho_domain_knowledge
  add column if not exists subdomain text;

alter table public.messinho_knowledge_concepts
  drop constraint if exists messinho_knowledge_concepts_domain_check;

alter table public.messinho_knowledge_concepts
  add constraint messinho_knowledge_concepts_domain_check
  check (domain in (
    'mathematics','physics','chemistry','biology','medicine','ethics',
    'risk_management','banking','financial_markets','statistics',
    'sports_science','football','computer_science','geography',
    'psychology','neuroscience','linguistics','economics','research_methods','general'
  ));

alter table public.messinho_domain_knowledge
  drop constraint if exists messinho_domain_knowledge_domain_check;

alter table public.messinho_domain_knowledge
  add constraint messinho_domain_knowledge_domain_check
  check (domain in (
    'mathematics','physics','chemistry','biology','medicine','ethics',
    'risk_management','banking','financial_markets','statistics',
    'sports_science','football','computer_science','geography',
    'psychology','neuroscience','linguistics','economics','research_methods','general'
  ));

alter table public.messinho_knowledge_concepts
  drop constraint if exists messinho_knowledge_concepts_subdomain_check,
  add constraint messinho_knowledge_concepts_subdomain_check
  check (subdomain is null or char_length(subdomain) between 2 and 100),
  drop constraint if exists messinho_knowledge_concepts_assessment_target_check,
  add constraint messinho_knowledge_concepts_assessment_target_check
  check (
    assessment_target is null or assessment_target in (
      'undergraduate','masters_target','doctoral_research_target',
      'professional_specialist_target'
    )
  );

alter table public.messinho_domain_knowledge
  drop constraint if exists messinho_domain_knowledge_subdomain_check,
  add constraint messinho_domain_knowledge_subdomain_check
  check (subdomain is null or char_length(subdomain) between 2 and 100);

create index if not exists messinho_knowledge_concepts_domain_subdomain_status_idx
  on public.messinho_knowledge_concepts(domain,subdomain,knowledge_status);

create index if not exists messinho_domain_knowledge_domain_subdomain_status_idx
  on public.messinho_domain_knowledge(domain,subdomain,knowledge_status,verified_at desc);

comment on column public.messinho_knowledge_concepts.subdomain is
  'Controlled MESSINHO ontology v2 subdomain identifier; null preserves legacy records.';
comment on column public.messinho_knowledge_concepts.assessment_target is
  'Curriculum target only, not a claim of achieved academic or professional qualification.';
comment on column public.messinho_domain_knowledge.subdomain is
  'Controlled MESSINHO ontology v2 subdomain identifier; null preserves legacy records.';
