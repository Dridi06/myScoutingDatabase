/**
 * MESSINHO read-only curriculum adapter for curated runtime knowledge.
 *
 * The static curriculum is intentionally separate from the rights-reviewed
 * Supabase knowledge graph. It does not write, approve, or activate DB records.
 */
import { getMessinhoCoreKnowledgeEntries } from './messinho-core-knowledge.js';
import { MESSINHO_GENERAL_WORLD_KNOWLEDGE } from './messinho-general-world-knowledge.js';
import { MESSINHO_MEDICAL_SPORTS_KNOWLEDGE } from './messinho-medical-sports-knowledge.js';
import { buildMessinhoLearningPath } from './messinho-learning-path.js';

export const MESSINHO_RUNTIME_CURRICULUM_VERSION = '1.0.0';

const CURRICULA = Object.freeze({
  linguistics: Object.freeze({
    'linguistics.phonetics': [],
    'linguistics.phonology': ['linguistics.phonetics'],
    'linguistics.morphology': [],
    'linguistics.syntax': ['linguistics.morphology'],
    'linguistics.semantics': [],
    'linguistics.pragmatics': ['linguistics.semantics','linguistics.syntax'],
    'linguistics.lexicography': ['linguistics.morphology','linguistics.semantics'],
    'linguistics.corpus-methods': ['linguistics.semantics'],
    'linguistics.second-language-acquisition': ['linguistics.phonetics','linguistics.morphology','linguistics.semantics'],
    'linguistics.arabic-diglossia': ['linguistics.phonology','linguistics.morphology'],
    'linguistics.multilingual-code-switching': ['linguistics.pragmatics','linguistics.arabic-diglossia'],
    'linguistics.arabizi-normalization': ['linguistics.arabic-diglossia','linguistics.phonetics','linguistics.morphology'],
    'linguistics.sociolinguistics-register': ['linguistics.pragmatics','linguistics.multilingual-code-switching'],
    'linguistics.discourse-cohesion': ['linguistics.syntax','linguistics.semantics','linguistics.pragmatics'],
    'linguistics.arabic-morphosyntax': ['linguistics.arabic-diglossia','linguistics.morphology','linguistics.syntax'],
    'linguistics.cross-language-transfer': ['linguistics.second-language-acquisition','linguistics.multilingual-code-switching','linguistics.syntax','linguistics.semantics'],
    'linguistics.computational-linguistics-evaluation': ['linguistics.corpus-methods','linguistics.syntax','linguistics.semantics'],
    'linguistics.language-competence-evaluation': ['linguistics.corpus-methods','linguistics.discourse-cohesion','linguistics.computational-linguistics-evaluation'],
    'linguistics.prosody-pragmatic-meaning': ['linguistics.phonetics','linguistics.phonology','linguistics.pragmatics']
  })
});

const RUNTIME_ENTRIES = Object.freeze([
  ...getMessinhoCoreKnowledgeEntries(),
  ...MESSINHO_GENERAL_WORLD_KNOWLEDGE,
  ...MESSINHO_MEDICAL_SPORTS_KNOWLEDGE
]);

const BY_KEY = new Map(RUNTIME_ENTRIES.map(item => [item.key,item]));

export function getMessinhoRuntimeCurriculumSummary() {
  const keys = Object.keys(CURRICULA.linguistics);
  return Object.freeze({
    version: MESSINHO_RUNTIME_CURRICULUM_VERSION,
    curriculum_count: Object.keys(CURRICULA).length,
    curricula: Object.keys(CURRICULA),
    linguistics_concept_count: keys.length,
    mapped_concept_count: keys.filter(key => BY_KEY.has(key)).length,
    unmapped_concepts: keys.filter(key => !BY_KEY.has(key))
  });
}

export function buildMessinhoRuntimeLearningPath(targetConceptKey) {
  const target = typeof targetConceptKey === 'string' ? targetConceptKey.trim().slice(0,160) : '';
  if (!target) return {status:'invalid_target',ready:false,target_concept_key:null,steps:[],missing_prerequisites:[],cycles:[]};
  const curriculum = Object.entries(CURRICULA).find(([,map]) => Object.hasOwn(map,target));
  if (!curriculum) {
    return {status:'curriculum_not_defined',ready:false,target_concept_key:target,steps:[],missing_prerequisites:[],cycles:[],curriculum_version:MESSINHO_RUNTIME_CURRICULUM_VERSION};
  }
  const [curriculumId,prerequisiteMap] = curriculum;
  const concepts = Object.entries(prerequisiteMap).map(([key,prerequisites]) => {
    const entry = BY_KEY.get(key);
    return {
      concept_key:key,
      title:entry?.title||key,
      knowledge_level:entry?.level||'unclassified',
      knowledge_status:entry?'active':'missing',
      prerequisites
    };
  });
  const result = buildMessinhoLearningPath({targetConceptKey:target,concepts});
  return {
    ...result,
    curriculum_id:curriculumId,
    curriculum_version:MESSINHO_RUNTIME_CURRICULUM_VERSION,
    source_type:'first_party_curated_runtime',
    persistence:'read_only_no_database_writes'
  };
}
