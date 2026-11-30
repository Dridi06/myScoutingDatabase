/**
 * MESSINHO Linguistic Knowledge Base access layer.
 * Reads only current, active, first-party authored language entries.
 * Database versions are append-only; no chat role can write or activate knowledge.
 */
import { analyzeMessinhoLanguage, buildMessinhoLinguisticContext, MESSINHO_LANGUAGE_PROFILES, normalizeMessinhoArabicForAnalysis } from './messinho-linguistic-intelligence.js';

const VERSION = '1.2.5';
const STOP = new Set('der die das ein eine und oder aber nicht bitte danke ich du er sie wir ihr ist sind the a an and or but not please thanks i you he she we they is are was have be le la les un une et ou mais pas ne merci je tu il elle nous vous el los las una y pero por favor gracias yo tú él ella من في على إلى عن هو هي نحن انت أنا و أو لكن لا نعم كيف ماذا لماذا متى أين'.split(' ').map(normalizeMessinhoArabicForAnalysis));
const norm = value => normalizeMessinhoArabicForAnalysis(
  String(value ?? '').normalize('NFKC').toLocaleLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss')
).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const expandToken = token => {
  const variants=[token];
  if(token.length>=6) {
    for(const suffix of ['en','er','es','e','n','s']) {
      if(token.endsWith(suffix)&&token.length-suffix.length>=4)variants.push(token.slice(0,-suffix.length));
    }
  }
  return variants;
};
const tokens = value => [...new Set(norm(value).split(' ').filter(token=>token.length>1 && !STOP.has(token)).flatMap(expandToken))];
const LANGUAGE_MENTION_PATTERNS = [
  {id:'ar-tn',pattern:/\b(?:tunisian\s+(?:derja|arabic|dialect)|tunesisch(?:e|er|es)?\s+(?:derja|arabisch|dialekt)|darija tunisienne|arabe tunisien|dialecte tunisien|darija tunecina|arabe tunecino|derja|tounsi|bil derja|bil tounsi)\b|(?:الدارجة التونسية|اللهجة التونسية|بالتونسي|تونسي|تونسية)/iu},
  {id:'ar',pattern:/\b(?:modern standard arabic|modernes hocharabisch|hocharabisch|msa|fusha|classical arabic|klassisches arabisch|arabic grammar|arabische grammatik|arabic language|arabische sprache|in arabic|to arabic|arabisch|arabe standard moderne|arabe litteral|arabe classique|grammaire arabe)\b|(?:العربية الفصحى|الفصحى)/iu},
  {id:'de',pattern:/\b(?:german language|german grammar|german word order|in german|to german|auf deutsch|ins deutsche|deutsche sprache|deutsche grammatik|deutsche wortstellung|deutsch)\b/iu},
  {id:'en',pattern:/\b(?:english language|english grammar|english word order|in english|to english|auf englisch|ins englische|englische sprache|englische grammatik|englisch)\b/iu},
  {id:'fr',pattern:/\b(?:french language|french grammar|in french|to french|en francais|langue francaise|grammaire francaise|francais|franzoesisch|franzosisch|franzoesische sprache|franzoesische grammatik|franzosische sprache|franzosische grammatik|auf franzoesisch|ins franzoesische|auf franzosisch|ins franzosische)\b/iu},
  {id:'es',pattern:/\b(?:spanish language|spanish grammar|in spanish|to spanish|espanol|idioma espanol|gramatica espanola|spanische sprache|spanische grammatik|auf spanisch|ins spanische|spanisch)\b/iu}
];
function inferRequestedLanguageIds(message, action) {
  const requested = new Set();
  if (action?.explicit && action.target_language) requested.add(action.target_language);
  const normalized = norm(message);
  for (const item of LANGUAGE_MENTION_PATTERNS) {
    if (item.pattern.test(normalized)) requested.add(item.id);
  }
  return [...requested];
}


function termSearchParts(item) {
  if (!item || typeof item !== 'object') return [item];
  const senses = Array.isArray(item.senses) ? item.senses.flatMap(sense => {
    if (!sense || typeof sense !== 'object') return [sense];
    return [
      sense.meaning_de, sense.gloss, sense.example,
      ...(Array.isArray(sense.aliases) ? sense.aliases : [])
    ];
  }) : [];
  return [
    item.term, item.meaning_de, item.transliteration,
    ...(Array.isArray(item.synonyms) ? item.synonyms : []),
    ...(Array.isArray(item.variants) ? item.variants : []),
    ...(Array.isArray(item.inflections) ? item.inflections : []),
    ...(Array.isArray(item.aliases) ? item.aliases : []),
    ...senses
  ];
}

function scoreEntry(queryTokens, row, languageIds, queryText='') {
  const content = row.content && typeof row.content==='object' ? row.content : {};
  const terms=Array.isArray(content.terms)?content.terms:[];
  const examples=Array.isArray(content.examples)?content.examples:[];
  const corpusParts = [row.entry_key,row.topic,row.title,...(row.tags||[]),content.explanation||'',
    ...(Array.isArray(content.aliases)?content.aliases:[]),
    ...(Array.isArray(content.phrases)?content.phrases:[]),
    ...(Array.isArray(content.patterns)?content.patterns:[]),
    ...terms.flatMap(termSearchParts),
    ...examples.flatMap(item=>[item.text,item.meaning,item.note,item.intent]),
    ...(Array.isArray(content.common_errors)?content.common_errors:[]),
    ...(Array.isArray(content.learning_objectives)?content.learning_objectives:[]),
    ...(Array.isArray(content.review_questions)?content.review_questions:[]),
    ...(Array.isArray(content.grammar_notes)?content.grammar_notes:[]),
    ...(Array.isArray(content.usage_notes)?content.usage_notes:[])
  ];
  const entryTokens = new Set(tokens(corpusParts.join(' ')));
  const overlap = queryTokens.filter(token=>entryTokens.has(token)).length;
  const anchor = queryTokens.some(token=>norm(row.entry_key).split(' ').includes(token));
  const phraseCandidates=[
    ...(Array.isArray(content.aliases)?content.aliases:[]),
    ...(Array.isArray(content.phrases)?content.phrases:[]),
    ...terms.flatMap(item=>[item.term,item.transliteration]),
    ...examples.map(item=>item.text)
  ].map(norm).filter(phrase=>phrase.length>=7&&phrase.split(' ').filter(Boolean).length>=2);
  const normalizedQuery=' '+norm(queryText)+' ';
  const phraseMatch=phraseCandidates.some(phrase=>normalizedQuery.includes(' '+phrase+' '));
  const score = overlap / Math.max(1,Math.min(queryTokens.length,entryTokens.size));
  const languageMatch = languageIds.has(row.language_code) ? 1 : 0;
  return {row,score:score+(anchor?0.3:0)+(languageMatch?0.08:0)+(phraseMatch?0.35:0),overlap,phrase_match:phraseMatch};
}

export async function findMessinhoLanguageKnowledge(db, message, history=[]) {
  const detection = analyzeMessinhoLanguage(message);
  const linguisticContext = buildMessinhoLinguisticContext(message,history);
  const languageId = detection.primary_language;
  const requestedLanguageIds = inferRequestedLanguageIds(message,linguisticContext.action);
  const languageIds = new Set([
    ...(languageId?[languageId]:[]),
    ...linguisticContext.segments.map(segment=>segment.language_analysis?.primary_language).filter(Boolean),
    ...requestedLanguageIds
  ]);
  const queryTokens = tokens([message,...(Array.isArray(history)?history.slice(-3).map(item=>item?.text||''):[])].join(' '));
  const segmentTokensByLanguage=new Map();
  const segmentTextByLanguage=new Map();
  for(const segment of linguisticContext.segments||[]) {
    const id=segment.language_analysis?.primary_language||segment.language_hint;
    if(!id)continue;
    const segmentTokens=tokens(segment.text);
    if(segmentTokens.length<2)continue;
    segmentTokensByLanguage.set(id,[...(segmentTokensByLanguage.get(id)||[]),...segmentTokens]);
    segmentTextByLanguage.set(id,[...(segmentTextByLanguage.get(id)||[]),segment.text]);
  }
  if (!db) return {status:'unavailable',version:VERSION,language_id:languageId,language_ids:[...languageIds],requested_language_ids:requestedLanguageIds,items:[]};
  try {
    const {data,error}=await db.from('messinho_language_knowledge')
      .select('entry_key,version,language_code,entry_type,topic,title,content,tags,level,knowledge_status,provenance_type,created_at')
      .eq('knowledge_status','active').order('version',{ascending:false}).limit(500);
    if(error)throw error;
    const latest=new Map();
    for(const row of data||[]) {
      if(!latest.has(row.entry_key))latest.set(row.entry_key,row);
    }
    const ranked=[...latest.values()].filter(row=>row.language_code==='shared'||languageIds.has(row.language_code))
      .map(row=>{
        const scopedTokens=row.language_code==='shared'?null:segmentTokensByLanguage.get(row.language_code);
        const scopedText=row.language_code==='shared'?null:segmentTextByLanguage.get(row.language_code);
        const useScoped=Array.isArray(scopedTokens)&&scopedTokens.length>=2;
        return scoreEntry(useScoped?scopedTokens:queryTokens,row,languageIds,useScoped?scopedText.join(' '):message);
      })
      .filter(item=>item.overlap>0||item.phrase_match)
      .sort((a,b)=>b.score-a.score||b.overlap-a.overlap);
    let selected;
    if(languageIds.size<=1) {
      selected=ranked.slice(0,8);
    } else {
      // Round-robin up to three entries per language, then include shared
      // foundations. This prevents one dominant segment from crowding out others.
      selected=[];
      const groups=new Map([...languageIds].map(language=>[
        language,ranked.filter(item=>item.row.language_code===language)
      ]));
      for(let round=0;round<3&&selected.length<6;round++) {
        for(const language of languageIds) {
          if(selected.length>=6)break;
          const item=groups.get(language)?.[round];
          if(item)selected.push(item);
        }
      }
      selected.push(...ranked.filter(item=>item.row.language_code==='shared').slice(0,Math.max(0,8-selected.length)));
      for(const item of ranked) {
        if(selected.length>=8)break;
        const languageCount=selected.filter(existing=>existing.row.language_code===item.row.language_code).length;
        if(languageCount>=3)continue;
        if(!selected.some(existing=>existing.row.entry_key===item.row.entry_key))selected.push(item);
      }
    }
    const items=selected.slice(0,8).map(({row,score})=>({...row,relevance:Number(score.toFixed(3))}));
    return {status:items.length?'hit':'miss',version:VERSION,language_id:languageId,language_ids:[...languageIds],requested_language_ids:requestedLanguageIds,items,
      policy:'active_first_party_authored_entries_only'};
  } catch(error) {
    console.warn('MESSINHO language knowledge lookup unavailable:',error.code||error.message||'unknown');
    return {status:'unavailable',version:VERSION,language_id:languageId,language_ids:[...languageIds],requested_language_ids:requestedLanguageIds,items:[]};
  }
}

export function formatMessinhoLanguageKnowledge(context) {
  if(!context||!Array.isArray(context.items))return [];
  return context.items.slice(0,8).map(item=>({
    language:item.language_code,
    type:item.entry_type,
    topic:item.topic,
    title:item.title,
    explanation:item.content?.explanation||'',
    examples:item.content?.examples||[],
    terms:item.content?.terms||[],
    grammar_notes:item.content?.grammar_notes||[],
    common_errors:item.content?.common_errors||[],
    learning_objectives:item.content?.learning_objectives||[],
    review_questions:item.content?.review_questions||[],
    usage_notes:item.content?.usage_notes||[],
    aliases:item.content?.aliases||[],
    level:item.level,
    version:item.version,
    provenance:item.provenance_type
  }));
}

export function getMessinhoLanguageKnowledgeSummary() {
  return {version:VERSION,profiles:MESSINHO_LANGUAGE_PROFILES.map(item=>({id:item.id,name:item.name})),
    supported_entry_types:['grammar','lexicon','pragmatics','conversation'],
    retention:'append_only_versions',
    activation:'migration_seeded_first_party_content_only',
    write_access:'none_from_chat_or_scout_roles'};
}
