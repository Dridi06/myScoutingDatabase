/**
 * Bounded discourse-reference analysis for MESSINHO.
 *
 * Finds candidate player mentions, pronouns and a small set of explicit
 * elliptical follow-up questions. Candidate chains preserve their original
 * mention evidence; they never resolve identity as fact.
 */
export const MESSINHO_DISCOURSE_REFERENCE_VERSION = '0.2.0';

const MENTION_PATTERNS = Object.freeze({
  de: /(?<![\p{L}\p{N}])(?:spieler|stürmer|stuermer|verteidiger|torwart|mittelfeldspieler|flügelspieler|fluegelspieler)(?![\p{L}\p{N}])/giu,
  en: /(?<![\p{L}\p{N}])(?:player|striker|forward|defender|goalkeeper|midfielder|winger)(?![\p{L}\p{N}])/giu,
  fr: /(?<![\p{L}\p{N}])(?:joueur|joueuse|attaquant|attaquante|défenseur|defenseur|gardien|gardienne|milieu)(?![\p{L}\p{N}])/giu,
  es: /(?<![\p{L}\p{N}])(?:jugador|jugadora|delantero|delantera|defensa|portero|portera|centrocampista)(?![\p{L}\p{N}])/giu,
  ar: /(?:اللاعب|لاعب|المهاجم|مهاجم|المدافع|مدافع|الحارس|حارس|لاعبة)/gu,
  'ar-tn': /(?:اللاعب|لاعب|joueur|el joueur|el la3eb|اللاعبة)/giu
});
const REFERENCE_PATTERNS = Object.freeze({
  de: /(?<![\p{L}\p{N}])(?:er|sie|es|ihn|ihm|dieser|diese|dieses)(?![\p{L}\p{N}])/giu,
  en: /(?<![\p{L}\p{N}])(?:he|she|it|they|him|her|them|this|that)(?![\p{L}\p{N}])/giu,
  fr: /(?<![\p{L}\p{N}])(?:il|elle|ils|elles|lui|ce|cet|cette)(?![\p{L}\p{N}])/giu,
  es: /(?<![\p{L}\p{N}])(?:él|ella|ellos|ellas|lo|eso|este|esta)(?![\p{L}\p{N}])/giu,
  ar: /(?:هو|هي|هم|هذا|هذه|ذلك|تلك)/gu,
  'ar-tn': /(?<![\p{L}\p{N}])(?:houwa|howa|hiya|hia|houma|hedha|hedhi)(?![\p{L}\p{N}])|(?:هو|هي|هم|هذا|هذي)/giu
});
const ELLIPSIS_PATTERNS = Object.freeze({
  de: /^(?:und\s+(?:dann|danach|später|spaeter|in\s+der\s+zweiten\s+halbzeit)|was\s+ist\s+mit\b|wie\s+sieht\s+es\s+mit\b).*[?؟]$/iu,
  en: /^(?:and\s+(?:then|afterwards|later|in\s+the\s+second\s+half)|what\s+about\b|how\s+about\b|same\s+for\b).*[?؟]$/iu,
  fr: /^(?:et\s+(?:ensuite|après|apres|en\s+deuxième\s+mi[- ]temps|en\s+seconde\s+mi[- ]temps)|qu['’]en\s+est[- ]il\s+de\b|et\s+pour\b).*[?؟]$/iu,
  es: /^(?:¿\s*)?(?:y\s+(?:después|despues|luego|en\s+la\s+segunda\s+parte)|qué\s+hay\s+de\b|que\s+hay\s+de\b|y\s+en\s+cuanto\s+a\b).*[?؟]$/iu,
  ar: /^(?:وماذا\s+عن|ماذا\s+عن|وماذا\s+بشأن|وبالنسبة\s+إلى|أما\s+بالنسبة\s+إلى).*[؟?]$/u,
  'ar-tn': /^(?:w\s+(?:chnowa|chneya)\s+3la|شنوة\s+على|شنيا\s+على|وماذا\s+عن|وبالنسبة\s+ل).*[؟?]$/iu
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
function isEllipticalFollowUp(text, languageId) {
  const pattern = ELLIPSIS_PATTERNS[languageId];
  const value = text.trim();
  return Boolean(pattern && value.length <= 180 && pattern.test(value));
}
function rootKey(root) {
  return [root.segment_index, root.start, root.phrase.toLocaleLowerCase()].join(':');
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
    const segmentMentions = collect(MENTION_PATTERNS[languageId], text, 'player_mention_candidate', index, languageId);
    const segmentReferences = collect(REFERENCE_PATTERNS[languageId], text, 'pronoun_reference_candidate', index, languageId);
    mentions.push(...segmentMentions);
    if (!segmentMentions.length && !segmentReferences.length && isEllipticalFollowUp(text, languageId)) {
      segmentReferences.push({
        kind: 'ellipsis_reference_candidate',
        phrase: text.trim(),
        segment_index: index,
        start: 0,
        end: text.length,
        language_id: languageId
      });
    }
    references.push(...segmentReferences);
  }

  // Every anchor keeps the original explicit player mention. Later pronouns or
  // ellipses may extend its bounded chain, but never replace that source evidence.
  const anchors = mentions.map(item => ({
    root: {
      phrase: item.phrase,
      segment_index: item.segment_index,
      language_id: item.language_id,
      start: item.start
    },
    anchor_segment_index: item.segment_index,
    anchor_start: item.start,
    anchor_end: item.end,
    chain_depth: 0,
    via_reference: false
  }));

  const links = [];
  const orderedReferences = [...references].sort((a, b) =>
    a.segment_index - b.segment_index || a.start - b.start
  );
  for (const reference of orderedReferences) {
    const eligible = anchors.filter(anchor =>
      anchor.anchor_segment_index <= reference.segment_index &&
      reference.segment_index - anchor.anchor_segment_index <= MAX_LOOKBACK &&
      (anchor.anchor_segment_index < reference.segment_index || anchor.anchor_end < reference.start)
    );
    const latestByRoot = new Map();
    for (const anchor of eligible) {
      const key = rootKey(anchor.root);
      const previous = latestByRoot.get(key);
      if (!previous ||
          anchor.anchor_segment_index > previous.anchor_segment_index ||
          (anchor.anchor_segment_index === previous.anchor_segment_index && anchor.chain_depth > previous.chain_depth)) {
        latestByRoot.set(key, anchor);
      }
    }
    const candidates = [...latestByRoot.values()].sort((a, b) =>
      a.anchor_segment_index - b.anchor_segment_index || a.anchor_start - b.anchor_start
    );
    links.push({
      reference: {
        phrase: reference.phrase,
        kind: reference.kind,
        segment_index: reference.segment_index,
        language_id: reference.language_id
      },
      antecedent_candidates: candidates.map(anchor => ({
        phrase: anchor.root.phrase,
        segment_index: anchor.root.segment_index,
        language_id: anchor.root.language_id,
        chain_depth: anchor.chain_depth,
        via_reference: anchor.via_reference,
        latest_anchor_segment_index: anchor.anchor_segment_index
      })),
      status: candidates.length === 1 ? 'single_antecedent_candidate'
        : candidates.length > 1 ? 'ambiguous_antecedent_candidates'
          : 'unresolved_no_supported_antecedent',
      identity_resolved: false
    });

    // Propagate every supported candidate, including ambiguous sets. This
    // preserves uncertainty across turns instead of collapsing it.
    for (const anchor of candidates) {
      anchors.push({
        root: anchor.root,
        anchor_segment_index: reference.segment_index,
        anchor_start: reference.start,
        anchor_end: reference.end,
        chain_depth: anchor.chain_depth + 1,
        via_reference: true
      });
    }
  }

  return {
    version: MESSINHO_DISCOURSE_REFERENCE_VERSION,
    status: links.length ? 'reference_candidates_found' : 'no_reference_candidates',
    reference_count: links.length,
    links: links.slice(0, MAX_REFERENCES),
    mention_count: mentions.length,
    source_text_preserved: true,
    method: 'bounded_player_mention_pronoun_and_ellipsis_candidate_matching',
    limitations: [
      'A candidate antecedent is not a verified coreference resolution.',
      'A chain preserves its original explicit mention but does not prove that later references have the same real-world referent.',
      'Ellipsis recognition is limited to explicit follow-up question prefixes; it is not a full syntactic ellipsis parser.',
      'Pronouns can refer to people, teams, objects, clauses or ideas outside this bounded player lexicon.',
      'Gender, number, grammatical role and discourse focus are not fully resolved.',
      'No identity, player record, team membership or factual claim is inferred.'
    ]
  };
}
