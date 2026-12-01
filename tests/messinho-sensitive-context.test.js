import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { isSensitiveMessinhoMemoryText } from '../backend/messinho-sensitive-context.js';
import { buildMessinhoCognitiveRouterMessages } from '../backend/messinho-conversational-intelligence.js';
import { buildMessinhoNaturalConversationMessages } from '../backend/messinho-natural-conversation.js';
import { buildMessinhoContextIntelligence } from '../backend/messinho-context-intelligence.js';
import { buildMessinhoReasoningContext } from '../backend/messinho-reasoning-context.js';
import { buildMessinhoDialogueState } from '../backend/messinho-dialogue-engine.js';
import { buildMessinhoClarificationContinuity } from '../backend/messinho-clarification-continuity.js';

const marker = 'MESSINHO_SENSITIVE_HISTORY_SENTINEL_74193';
const history = [
  { role: 'user', text: 'Mein Passwort lautet ' + marker + '.' },
  { role: 'assistant', text: 'Du hast Diabetes erwähnt; vertraulicher Marker ' + marker + '.' },
  { role: 'user', text: 'Suche einen schnellen linken Flügelspieler.' },
  { role: 'assistant', text: 'Soll ich in Deutschland oder international suchen?' }
];

test('shared sensitive-context classifier covers the existing protected categories', () => {
  for (const value of [
    'Mein Passwort lautet ' + marker,
    'Ich habe Diabetes.',
    'Ich bin Muslim.',
    'Meine Diagnose wurde besprochen.',
    'Das ist eine politische Parteientscheidung.'
  ]) {
    assert.equal(isSensitiveMessinhoMemoryText(value), true, value);
  }
  assert.equal(isSensitiveMessinhoMemoryText('Suche einen linken Flügelspieler unter 21.'), false);
});

test('cognitive router excludes sensitive history and legacy memory before serialization', () => {
  const messages = buildMessinhoCognitiveRouterMessages({
    message: 'Und weiter?',
    history,
    memory: { long_term_memory: [
      { text: 'Mein Passwort lautet ' + marker, category: 'stable_fact' },
      { text: 'Wir entwickeln MESSINHO weiter.', category: 'project' }
    ] },
    conversationMemoryContext: { items: [
      { role: 'user', text: 'Ich bin Muslim. ' + marker },
      { role: 'assistant', text: 'Wir setzen den Test fort.' }
    ] }
  });
  const serialized = JSON.stringify(messages);
  assert.equal(serialized.includes(marker), false);
  assert.doesNotMatch(serialized, /Diabetes|Muslim|Passwort/);
  assert.match(serialized, /Suche einen schnellen linken Flügelspieler/);
  assert.match(serialized, /Wir entwickeln MESSINHO weiter/);
});

test('natural conversation composer excludes sensitive historical and extracted-memory items', () => {
  const messages = buildMessinhoNaturalConversationMessages({
    message: 'Und weiter?',
    history,
    conversationMemoryContext: { items: [
      { role: 'user', text: 'Mein Passwort lautet ' + marker },
      { role: 'assistant', text: 'Der nächste Schritt ist die Testphase.' }
    ] }
  });
  const serialized = JSON.stringify(messages);
  assert.equal(serialized.includes(marker), false);
  assert.doesNotMatch(serialized, /Diabetes|Passwort/);
  assert.match(serialized, /Suche einen schnellen linken Flügelspieler/);
  assert.match(serialized, /Der nächste Schritt ist die Testphase/);
});

test('context intelligence and reasoning evidence exclude sensitive history while retaining ordinary task context', () => {
  const context = buildMessinhoContextIntelligence({ message: 'Und weiter?', history });
  const reasoning = buildMessinhoReasoningContext({ history });
  for (const value of [context, reasoning]) {
    const serialized = JSON.stringify(value);
    assert.equal(serialized.includes(marker), false);
    assert.doesNotMatch(serialized, /Diabetes|Passwort/);
    assert.match(serialized, /Suche einen schnellen linken Flügelspieler/);
  }
});

test('a sensitive historical assistant question cannot be reopened as a pending clarification', () => {
  const sensitiveQuestionHistory = [
    { role: 'user', text: 'Mein Passwort lautet ' + marker },
    { role: 'assistant', text: 'Möchtest du über deine Religion sprechen?' }
  ];
  const dialogueState = buildMessinhoDialogueState({
    message: 'Ja',
    history: sensitiveQuestionHistory
  });
  const continuity = buildMessinhoClarificationContinuity({
    message: 'Ja',
    history: sensitiveQuestionHistory,
    dialogueState
  });
  assert.equal(dialogueState.continuity.assistant_awaiting_answer, false);
  assert.equal(continuity.status, 'none');
  assert.equal(continuity.question, undefined);
  assert.doesNotMatch(JSON.stringify(continuity), /Religion|Passwort|74193/);
});

test('the direct server scratch fallback and linguistic context use filtered history', async () => {
  const source = await readFile(new URL('../backend/server.js', import.meta.url), 'utf8');
  assert.match(source, /safeContextHistory=history\.filter\(item=>!isSensitiveMessinhoMemoryText\(item\?\.text\)\)/);
  const scratchHistoryUses = source.match(/buildMessinhoSafeDialogueHistory\(history,\{limit:10\}\)/g) || [];
  assert.equal(scratchHistoryUses.length, 2);
  const adapter = await readFile(new URL('../backend/messinho-scratch-context-adapter.js', import.meta.url), 'utf8');
  assert.match(adapter, /buildMessinhoSafeDialogueHistory\(history,\{limit:60\}\)/);
  const dialogueEngine = await readFile(new URL('../backend/messinho-dialogue-engine.js', import.meta.url), 'utf8');
  assert.match(dialogueEngine, /!isSensitiveMessinhoMemoryText\(item\.text\)/);
});

test('sensitive memory filtering covers French, Spanish, Arabic and Tunisian Arabic signals', () => {
  const sensitiveValues = [
    'Je suis musulmane.',
    'Soy musulmana.',
    'أنا مسلم.',
    'نصوم في رمضان.',
    'ننتخب حزب سياسي.',
    'عندي مرض السكري.',
    'J\'ai un diagnostic de diabète.',
    'Tengo diabetes.',
    'Mon vote concerne un parti politique.',
    'Mi partido político participa en las elecciones.',
    'هذه معلومات عن التوجه الجنسي.',
    'Mon casier judiciaire est privé.',
    'Tengo antecedentes penales.',
    'سجل جنائي خاص.'
  ];
  for (const value of sensitiveValues) {
    assert.equal(isSensitiveMessinhoMemoryText(value), true, value);
  }

  const ordinaryFootballValues = [
    'Je cherche un attaquant rapide en Ligue 1.',
    'Busco un extremo rápido en LaLiga.',
    'نلوج على جناح سريع في البطولة.'
  ];
  for (const value of ordinaryFootballValues) {
    assert.equal(isSensitiveMessinhoMemoryText(value), false, value);
  }
});
