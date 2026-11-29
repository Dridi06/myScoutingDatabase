/**
 * Bounded discourse-reference analysis for MESSINHO.
 *
 * Finds candidate player mentions and later pronoun-like references. It never
 * resolves identity as fact: multiple or missing antecedents remain explicit.
 */
export const MESSINHO_DISCOURSE_REFERENCE_VERSION = '0.1.0';

const MENTION_PATTERNS = Object.freeze({
  de: /(?<![\\p{L}\\p{N}])(?:spieler|stürmer|stuermer|verteidiger|torwart|mittelfeldspieler|flügelspieler|fluegelspieler)(?![\\p{L}\\p{N}])/giu,
  en: /(?<![\\p{L}\\p{N}])(?:player|striker|forward|defender|goalkeeper|midfielder|winger)(?![\\p{L}\\p{N}])/giu,
  fr: /(?<![\\p{L}\\p{N}])(?:joueur|joueuse|attaquant|attaquante|défenseur|defenseur|gardien|gardienne|milieu)(?![\\p{L}\\p{N}])/giu,
  es: /(?<![\\p{L}\\p{N}])(?:jugador|jugadora|delantero|delantera|defensa|portero|portera|centrocampista)(?![\\p{L}\\p{N}])/giu,
  ar: /(?:اللاعب|لاعب|المهاجم|مهاجم|المدافع|مدافع|الحارس|حارس|لاعبة)/gu,
  'ar-tn': /(?:اللاعب|لاعب|joueur|el joueur|el la3eb|اللاعبة)/giu
});
const REFERENCE_PATTERNS = Object.freeze({
  de: /(?<![\\p{L}\\p{N}])(?:er|sie|es|ihn|ihm|dieser|diese|dieses)(?![\\p{L}\\p{N}])/giu,
  en: /(?<![\\p{L}\\p{N}])(?:he|she|it|they|him|her|them|this|that)(?![\\p{L}\\p{N}])/giu,
  fr: /(?<![\\p{L}\\p{N}])(?:il|elle|ils|elles|lui|ce|cet|cette)(?![\\p{L}\\p{N}])/giu,
  es: /(?<![\\p{L}\\p{N}])(?:él|ella|ellos|ellas|lo|eso|este|esta)(?![\\p{L}\\p{N}])/giu,
  ar: /(?:هو|هي|هم|هذا|هذه|ذلك|تلك)/gu,
  'ar-tn': /(?<![\\p{L}\\p{N}])(?:houwa|howa|hiya|hia|houma|hedha|hedhi)(?![\\p{L}\\p{N}])|(?:هو|هي|هم|هذا|هذي)/giu
});
const LANGUAGE_IDS = Object.keys(MENTION_PATTERNS);
const MAX_SEGMENTS = 12;
const MAX_REFERENCES = 20;
const MAX_LOOKBACK = 3;

function safeText(value) {
  return typeof value === 'string' ? value.slice(0, 4000) : '';
}
function languageOf(segment, fallbackLanguage = null) {
  const value = segment?.language_analysis?.primary_language || segment?.language_hint || fallbackLanguage;
  return LANGUAGE_IDS.includes(value) ? value : null;
}
function collect(pattern, text, kind, segmentIndex, languageId) {
  if (!pattern) return [];
  pattern.lastIndex = 0;
  return [...text.matchAll(pattern)].slice(0, 20).map(match => ({
    kind,
    phrase: match[0],
    segment_index: segmentIndex,
    start: match.index ?? 0,
    end: (match.index ?? 0) + match[0].length,
    language_id: languageId
  }));
}

/**
 * Output is deliberately candidate-based. It does not infer a player's identity,
 * gender, team membership, or the truth of a pronoun's intended antecedent.
 */
export function buildMessinhoDiscourseReferenceAnalysis(inputSegments, options = {}) {
  const segments = (Array.isArray(inputSegments) ? inputSegments : []).slice(-MAX_SEGMENTS);
  const mentions = [];
  const references = [];
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    const text = safeText(segment?.text);
    const languageId = languageOf(segment, options?.fallbackLanguage);
    if (!text || !languageId) continue;
    mentions.push(...collect(MENTION_PATTERNS[languageId], text, 'player_mention_candidate', index, languageId));
    references.push(...collect(REFERENCE_PATTERNS[languageId], text, 'pronoun_reference_candidate', index, languageId));
  }

  const links = [];
  for (const reference of references) {
    const antecedents = mentions.filter(mention =>
      mention.segment_index <= reference.segment_index &&
      reference.segment_index - mention.segment_index <= MAX_LOOKBACK &&
      (mention.segment_index < reference.segment_index || mention.end < reference.start)
    ).slice(-5);
    const uniqueAntecedents = antecedents.filter((item, index, list) =>
      list.findIndex(other => other.segment_index === item.segment_index &&
        other.start === item.start && other.phrase.toLocaleLowerCase() === item.phrase.toLocaleLowerCase()) === index
    );
    links.push({
      reference: { phrase: reference.phrase, segment_index: reference.segment_index, language_id: reference.language_id },
      antecedent_candidates: uniqueAntecedents.map(item => ({
        phrase: item.phrase,
        segment_index: item.segment_index,
        language_id: item.language_id
      })),
      status: uniqueAntecedents.length === 1 ? 'single_antecedent_candidate'
        : uniqueAntecedents.length > 1 ? 'ambiguous_antecedent_candidates'
          : 'unresolved_no_supported_antecedent',
      identity_resolved: false
    });
  }

  return {
    version: MESSINHO_DISCOURSE_REFERENCE_VERSION,
    status: links.length ? 'reference_candidates_found' : 'no_reference_candidates',
    reference_count: links.length,
    links: links.slice(0, MAX_REFERENCES),
    mention_count: mentions.length,
    source_text_preserved: true,
    method: 'bounded_player_mention_and_pronoun_candidate_matching',
    limitations: [
      'A candidate antecedent is not a verified coreference resolution.',
      'Pronouns can refer to people, teams, objects, clauses or ideas outside this bounded player lexicon.',
      'Gender, number, grammatical role and discourse focus are not fully resolved.',
      'No identity, player record, team membership or factual claim is inferred.'
    ]
  };
}
