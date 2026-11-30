import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyMessinhoSocialIntent} from '../backend/messinho-conversation.js';
import {readFile} from 'node:fs/promises';

test('plain German greetings are recognized as social conversation',()=>{
 assert.equal(classifyMessinhoSocialIntent('Hallo'),'greeting');
 assert.equal(classifyMessinhoSocialIntent('Guten Morgen'),'greeting');
 assert.equal(classifyMessinhoSocialIntent('Hi!'),'greeting');
});

test('social greetings reach the guarded language dispatcher before deterministic fallback while admin authorization remains first',async()=>{
 const server=await readFile(new URL('../backend/server.js',import.meta.url),'utf8');
 const authorization=server.indexOf("if(profile.role==='scout'&&isMessinhoAdminOnlyCommand(interpretedMessage))");
 const semantic=server.indexOf('const cognitiveResult=await classifyMessinhoTurn');
 const localModel=server.indexOf('const localReply=await generateMessinhoLanguageReply',semantic);
 const social=server.indexOf('const socialReply=getMessinhoSocialReply',localModel);
 assert.ok(authorization>=0);
 assert.ok(semantic>authorization);
 assert.ok(localModel>semantic);
 assert.ok(social>localModel);
 assert.match(server.slice(social,server.indexOf('const deterministicFollowUp',social)),/actions_dispatched:false/);
});
