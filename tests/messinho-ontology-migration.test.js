import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('ontology v2 migration is additive, idempotent and preserves legacy rows',async()=>{
 const sql=await readFile(new URL('../supabase/migrations/20261129010000_messinho_ontology_v2_fields.sql',import.meta.url),'utf8');
 assert.match(sql,/add column if not exists subdomain text/i);
 assert.match(sql,/add column if not exists assessment_target text/i);
 assert.match(sql,/'geography'/);
 assert.match(sql,/'psychology'/);
 assert.match(sql,/'neuroscience'/);
 assert.match(sql,/'linguistics'/);
 assert.match(sql,/assessment_target is null or assessment_target in/i);
 assert.match(sql,/subdomain is null or char_length\(subdomain\) between 2 and 100/i);
 assert.match(sql,/comment on column public\.messinho_knowledge_concepts\.assessment_target/i);
 assert.doesNotMatch(sql,/\b(insert into|update public\.|delete from|truncate)\b/i);
 assert.doesNotMatch(sql,/grant |revoke |enable row level security/i);
});
