# Supabase-Migrationsabgleich — 2026-11-29

## Umfang und Methode

Read-only-Abgleich zwischen:
- Remote-Migrationshistorie des dedizierten Supabase-Staging-Projekts `nwqwnrhupbyhshsprxjt`
- allen SQL-Dateien unter `supabase/migrations/` auf Branch `feature/messinho-conversation-engine`
- ausgewählten real vorhandenen Tabellen, Spalten, Funktionen, Triggern, Policies und Grants in Staging.

Es wurden keine SQL-Migrationen, DDL/DML-Änderungen, Grants, Policies oder Datenmutationen ausgeführt.

## Zähler

| Messpunkt | Ergebnis |
|---|---:|
| Remote-Migrationseinträge | 74 |
| SQL-Dateien unter `supabase/migrations/` (nach Wiederherstellung historischer Quellen) | 70 |
| eindeutige Remote-Migrationsversionen | 74 |
| eindeutige Remote-Migrationsnamen | 73 |
| Exakt doppelt verwendeter Remote-Name | 1 |
| Remote-Namen ohne direkte Dateinamen-Entsprechung nach Datumspräfix-Normalisierung | 8 |
| Repository-Dateien ohne exakten Remote-Namensgegenpart | 7 |

Die Zahlen 13 und 7 sind **keine** Zahl nachgewiesener fehlender Datenbankänderungen. Ein Teil der Unterschiede ist auf abweichende Namen, zusammengefasste Dateien und historische Umbenennungen zurückzuführen.

## Remote-Einträge ohne direkten Quelldateinamen

**Korrektur nach Wiederherstellung historischer Quellen:** Von den sechs ursprünglich nicht zugeordneten Namen wurden fünf in `feature/messinho-agent-workspace` wiedergefunden und in den aktuellen Branch zurückgeführt. Der einzige verbleibende Remote-Name ohne wiedergefundenen Quelltext ist `messinho_model_approval_metadata`. Die ursprüngliche Liste darunter dokumentiert den Erstbefund, nicht mehr den aktuellen Stand.

1. `20261125030000_asi_core_schema`
2. `20261126150000_staging_rls_performance_hardening`
3. `20261126151000_profiles_update_policy_merge`
4. `20261126152000_revoke_default_api_grants`
5. `auth_signup_username_fallback`
6. `messinho_model_approval_metadata`

Befund: Im aktuellen Schema sind die ASI-Kerntabellen `asi_model_versions`, `asi_player_candidates`, `asi_external_sources` und `asi_external_evidence` vorhanden. Die Spalten `asi_model_versions.approved_by` und `approved_at` sind vorhanden. Die Funktion `handle_new_user()` sowie der Trigger `on_auth_user_created_myscouting_private` auf `auth.users` sind vorhanden. Die Profile-Policies `profiles_read_self_or_admin` und `profiles_update_own_presence` sind vorhanden. Diese Objektbefunde beweisen jedoch nicht, dass die ursprüngliche Remote-Migration exakt dem heutigen Zustand entspricht oder aus welchem SQL-Quelltext sie stammt.

**Aktuelle Klassifikation:** Nur `messinho_model_approval_metadata` bleibt eine nicht rekonstruierte historische Quelltext-/Provenienz-Lücke. Die anderen fünf Quellen wurden wiederhergestellt (siehe Nachtrag unten). Keine Ersatzmigration erstellen, bevor die ursprüngliche Absicht und die tatsächlichen Objektdefinitionen verglichen sind.

## Semantisch zuordenbare Namensabweichungen

Folgende Remote-Namen lassen sich anhand von SQL-Inhalt und vorhandenen Objekten plausibel einer vorhandenen Datei oder einem zusammengefassten Migrationsblock zuordnen. Das ist eine Arbeitszuordnung, keine kryptografische Gleichheit der ursprünglichen Migrationen:

| Remote-Name / Historieneintrag | Repository-Datei bzw. Block | Bewertung |
|---|---|---|
| `018_system_diagnostic_center` | `20261125220000_018_system_diagnostic_center.sql` | Inhaltlich direkt zuordenbar |
| `019_system_diagnostic_retention` | `20261125235100_019_diagnostic_history_max_50.sql` | Retention-Funktion; Name weicht ab |
| `messinho_diagnostic_history` | `20261126120000_messinho_diagnostic_history_max_50.sql` | Inhaltlich zuordenbar |
| `messinho_diagnostic_retention_order` | `20261126121000_messinho_diagnostic_retention_order.sql` | Dateiname passt nach Präfixnormalisierung |
| `messinho_myki_tickets_20261127` | `202611270001_messinho_myki_tickets.sql` | Tabellen/Funktionen existieren; Datei trägt weiterhin Draft-Kommentar – Provenienzkonflikt bleibt offen |
| `messinho_engineering_review_scheduler_20261127` und `messinho_engineering_review_runs_20261127` | `20261127000500_messinho_engineering_review_scheduler.sql` | Eine Datei enthält Tabellenaufbau; zwei Historiennamen können zusammengefasste frühere Schritte repräsentieren |
| `messinho_engineering_sandbox_memory` und `messinho_engineering_memory_review_gate` | `20261127000600_messinho_engineering_sandbox_memory.sql` | Eine Datei enthält Job-/Memory-Schema und Review-Funktion; zwei Historiennamen |
| `messinho_conversational_memory_20261127` | `20261127030000_messinho_conversational_memory.sql` | Beide Conversation-Tabellen vorhanden |
| `messinho_language_knowledge_base` (zwei Remote-Versionen, eine davon mit eingebettetem Datumspräfix im Namen) | `20261127013548_messinho_language_knowledge_base.sql` | Zwei Historieneinträge verweisen plausibel auf einen Quellblock |
| `messinho_language_lexicon_expansion` (zwei Remote-Versionen, eine davon mit eingebettetem Datumspräfix im Namen) | `20261127013559_messinho_language_lexicon_expansion.sql` | Zwei Historieneinträge verweisen plausibel auf einen Quellblock |
| `messinho_feedback_signal_semantics`, `messinho_feedback_apply_gate` | Dateien `20261126161000_...` und `20261126170000_...` | Inhaltlich passende Constraints/Funktionsupdates, Versionspräfix weicht von Remote-Version ab |
| `messinho_knowledge_hierarchy` und nachfolgende Knowledge-Governance-Namen | jeweilige `2026112618...`-Dateien | Überwiegend eindeutige Namens-/Versionszuordnung |

### Besondere Konflikte

- `messinho_hypothesis_governance` steht **zweimal** in der Remote-Historie: Versionen `20261126160315` und `20261126160720`. Im Repository liegt nur eine Datei `20261126220000_messinho_hypothesis_governance.sql`. Die aktuelle Tabelle/Funktion existiert. Ob die beiden Remote-Schritte identisch, verschieden oder eine Wiederanwendung waren, ist aus der Migrationsliste allein nicht beweisbar.
- `messinho_myki_tickets`: Remote-Historie und Datenbankobjekte zeigen, dass Tabellen und RPC vorhanden sind. Der einzige aktuelle gleichnamige Quelltext beginnt aber mit „Draft only. Review and approve before applying“. Dieser Widerspruch muss anhand Git-Commit-Historie und Remote-Objektdefinition geklärt werden. Bis dahin den Draft nicht erneut ausführen und nicht als saubere Quelle freigeben.
- `messinho_knowledge_memory`: Die Tabelle ist in Staging vorhanden und hat owner-scoped Policies für SELECT/INSERT/UPDATE/DELETE sowie Grants nur für `authenticated` und `service_role`; in den 74 Remote-Migrationseinträgen gibt es keinen passenden Namen. Die Datei `20261126190000_messinho_knowledge_memory.sql` ist somit eine Schema-/Historienabweichung oder wurde über einen anderen historischen Weg angewandt. Nicht erneut anwenden.
- `20261129010000_messinho_ontology_v2_fields.sql` bleibt ein ausdrücklich als Vorschlag gekennzeichneter, nicht angewandter Entwurf. Er ist absichtlich nicht in Remote-Historie und darf nicht als fehlende Migration behandelt werden.

## Verifizierte Objektbefunde in Staging

- Tabellen vorhanden: `messinho_agent_control`, `messinho_conversations`, `messinho_conversation_messages`, `messinho_diagnostic_runs`, `messinho_domain_knowledge`, `messinho_engineering_jobs`, `messinho_engineering_memory`, `messinho_engineering_review_runs`, `messinho_feedback`, `messinho_feedback_reviews`, `messinho_improvement_hypotheses`, `messinho_knowledge_concepts`, `messinho_knowledge_links`, `messinho_knowledge_memory`, `messinho_knowledge_versions`, `messinho_language_knowledge`, `messinho_myki_tickets`, `messinho_myki_ticket_events`, `system_diagnostic_runs`.
- Funktionen vorhanden: `admin_set_scout_approval`, `asi_create_messinho_myki_ticket`, `claim_next_messinho_agent_task`, `handle_new_user`, `save_messinho_diagnostic_run`, `save_system_diagnostic_run`.
- `auth.users` hat den Trigger `on_auth_user_created_myscouting_private` auf `handle_new_user()`.
- `profiles` hat die Policies `profiles_read_self_or_admin` und `profiles_update_own_presence`.
- `messinho_knowledge_memory` hat vier owner-scoped Policies. `messinho_myki_tickets` und `messinho_agent_control` sind serverseitig über `service_role` kontrolliert. `system_diagnostic_runs` hat Admin-Policies und authentifizierte SELECT-/INSERT-Grants.
- Diese Stichprobe belegt Objektpräsenz, aber nicht die vollständige Gleichheit aller Spalten, Constraints, Indizes, Trigger, Funktionsdefinitionen und Grants gegenüber allen historischen SQL-Versionen.

## Ergebnis und nächste sichere Schritte

1. Die sechs fehlenden historischen Quelltexte rekonstruieren, bevor irgendeine neue Migration geplant wird.
2. Für jede semantische Aliasgruppe SQL-Objekte, Constraint-/Indexdefinitionen, Funktionsdefinitionen und Grants mit dem vorhandenen Quelltext vergleichen.
3. Doppelte Hypothesis-Versionen und die doppelten Language-Base-/Lexicon-Historieneinträge anhand Git-Historie und Objektzustand erklären.
4. Den Draft-Konflikt bei `messinho_myki_tickets` auflösen.
5. Die vorhandene Knowledge-Memory-Tabelle ohne Historieneintrag dokumentieren und ihre tatsächliche Entstehung rekonstruieren.
6. Erst nach vollständiger Provenienz- und Schema-Differenzanalyse einen Migrationsplan erstellen. Bis dahin keine Migration, kein Schema-Reset, kein `migration repair` und kein manuelles Ändern der Remote-Historie.

## Sicherheit

Diese Prüfung war read-only. Keine Migration, kein SQL-Write, kein RLS-/Grant-Update, keine Datenmutation, keine Testkonto-Erstellung, kein Render-Deploy und keine Production-Aktion.

## Nachprüfung der sechs historischen Quelltext-Lücken

Für die sechs oben genannten Namen wurden zusätzlich die GitHub-Commit-Historien der erwarteten kanonischen Dateipfade unter `supabase/migrations/` abgefragt. Für alle sechs erwarteten Dateinamen lieferte GitHub eine leere Commitliste (`[]`). Damit gibt es unter diesen erwarteten Pfaden keine nachweisbare frühere Datei-/Löschhistorie im zugänglichen Repository.

Das schließt nicht aus, dass SQL ursprünglich manuell, über einen anderen Dateinamen, aus einem nicht mehr erreichbaren Branch oder außerhalb dieses Repositories angewandt wurde. Die Lücken bleiben daher **nicht rekonstruierte historische Migrationen**, keine automatisch fehlenden Schemaobjekte.

Konsequenz: Keine Migration aus dem aktuellen Schema rückwärts „nachbauen“ und als Original ausgeben. Für jede Lücke müssen die tatsächliche damalige SQL-Quelle oder ein verlässlicher Export/Backup gefunden werden; bis dahin bleibt die Provenienz ausdrücklich unbekannt.


## Nachtrag: fünf historische Migrationen wiederhergestellt — 2026-11-29

### Wiederherstellungsquelle und Integrität

Die fünf zuvor fehlenden SQL-Dateien wurden in der älteren Repository-Branch `feature/messinho-agent-workspace` wiedergefunden. Für jede Datei wurde zusätzlich die GitHub-Commit-Historie auf dieser Branch geprüft. Die Quell-Blob-SHA und die neu in den aktuellen Branch geschriebenen Blob-SHA sind jeweils identisch:

| Datei | Historischer Quell-Commit | Blob-SHA |
|---|---|---|
| `20261125030000_asi_core_schema.sql` | `89433aded9c7987fe799d9ce20041f308a854ec0` | `14e835767bfbd305f593317c1ee8aefdcbe8fd90` |
| `20261126150000_staging_rls_performance_hardening.sql` | `14fb7f6f7948a30b7bdc329b0c09e7c9439abc2b` | `ae3e4a8912bd6ca9cbad863a8812e4d8aac586aa` |
| `20261126151000_profiles_update_policy_merge.sql` | `953361251e4e9ffaafdb9cade874e8cad4149c82` | `53132db8fa524a0f748dc3b7091e66544b12d6ca` |
| `20261126152000_revoke_default_api_grants.sql` | `e9e5157abf38b9f98514a5020bf910bfbb7fbeb0` | `c9b4bae12e94fd7e81913fe1cfd0d5282e77f0a5` |
| `20261126170000_auth_signup_username_fallback.sql` | `9589d02055361e0a0064a5d521ec71fe3b93d6ca` | `26e2fff7ad343a54ab7b223604ffb93485146979` |

### Integration in den aktuellen Entwicklungsbranch

- Aktueller Wiederherstellungscommit: `8eac7fa3bf36ec50caf0d6241fa87479e6d28c6b`.
- Die fünf Dateien wurden als ein einzelner Git-Commit in `feature/messinho-conversation-engine` aufgenommen.
- Es wurden keine Dateien aus der alten Branch gemergt; nur die fünf exakt passenden historischen SQL-Dateien wurden kopiert.
- Keine Migration wurde ausgeführt, keine Remote-Historie geändert und keine Datenbankobjekte verändert.

### Neu berechneter Abgleich

| Messpunkt | Aktueller Wert |
|---|---:|
| Remote-Migrationseinträge | 74 |
| Repository-Migrationsdateien | 70 |
| Eindeutige Remote-Namen | 73 |
| Remote-Namen ohne direkte Normalisierungszuordnung | 8 |
| Repository-Dateien ohne exakten Remote-Namensgegenpart | 7 |
| Identisch doppelt verwendeter Remote-Name | 1 |

Die acht Remote-Namen ohne direkte Normalisierungszuordnung bestehen nun aus sieben plausiblen Alias-/Zusammenfassungsfällen und einer verbleibenden Quelltextlücke: `messinho_model_approval_metadata`. Die sieben Fälle sind `019_system_diagnostic_retention`, `messinho_diagnostic_history`, `messinho_myki_tickets_20261127`, `messinho_engineering_review_scheduler_20261127`, `messinho_engineering_review_runs_20261127`, `messinho_engineering_memory_review_gate` und `messinho_conversational_memory_20261127`.

Die sieben Repository-Dateien ohne exakten Remote-Namensgegenpart bleiben: zwei Diagnose-Retention-Dateien mit historischen Aliasnamen, `messinho_knowledge_memory` (Tabelle vorhanden, kein passender Remote-Historieneintrag), MYKI-/Scheduler-/Conversation-Dateien mit abweichenden Remote-Aliasnamen und der ausdrücklich nicht angewandte Ontology-v2-Vorschlag. Sie sind nicht pauschal als fehlende Migrationen zu behandeln.

### Verbleibende Arbeit

1. Nur noch die Provenienz von `messinho_model_approval_metadata` weiter untersuchen. Der Quelltext wurde auf den geprüften Branches `main`, `backup/live-before-messinho-completion-2026-11-25`, `release/messinho-live-20261125`, `feature/messinho-agent-workspace`, `feature/messinho-autonomous-agent-core-4`, `feature/messinho-autonomous-agent-semantic-planner`, `feature/messinho-reliable-agent-runtime`, `feature/messinho-unified-ai-integration` und `feature/messinho-unified-capability-agent` nicht gefunden; GitHub-Code-Suche lieferte ebenfalls null Treffer.
2. Die sieben Aliasgruppen durch vollständigen Vergleich von Constraints, Indizes, Policies, Grants und Funktionsdefinitionen abschließen.
3. Doppelte Hypothesis-Versionen erklären.
4. MYKI-Draft-Kommentar gegen Remote-Historie und tatsächliche Objektdefinition abgleichen.
5. Keine Migration ausführen, kein `migration repair`, kein Reset und keine manuelle Änderung an `schema_migrations`.

## Nachtrag: Objektvergleich der Aliasgruppen — 2026-11-29

Ein weiterer read-only Katalogabgleich in Supabase bestätigt folgende Objektzustände:

- **Systemdiagnose:** `system_diagnostic_runs` ist vorhanden, RLS aktiv, mit Admin-SELECT-/INSERT-Policies. Die Check-Constraint für `triggered_by` enthält `automatic`, `admin`, `admin_login` und `deployment`, was die spätere Login-Diagnose-Erweiterung widerspiegelt. Die Retention-Funktion `save_system_diagnostic_run(jsonb)` ist vorhanden.
- **MESSINHO-Diagnose:** `messinho_diagnostic_runs` ist vorhanden, RLS aktiv und ohne Client-Policies; die Service-Rolle ist der Backend-Zugriffspfad. Tabelle, Retention-Funktion und Actor-/Created-Indizes sind vorhanden.
- **MYKI-Tickets:** `messinho_myki_tickets` und `messinho_myki_ticket_events` sind vorhanden, RLS aktiv, ohne Client-Policies. Service-Rolle hat Tabellenrechte. Unique-Constraints auf `ticket_id` und `fingerprint`, Status-Check und Event-FK sind vorhanden. Das passt in wesentlichen Teilen zur Draft-Datei; der Kommentar „Draft only“ bleibt trotzdem ein Provenienzkonflikt, bis vollständige DDL-/Funktionsdefinitionen byte-/semantikgenau verglichen sind.
- **Engineering-Scheduler:** `messinho_engineering_review_runs` ist vorhanden, RLS aktiv, mit Status-/Finished-Checks. Der aktuelle Unique-Index ist `(review_date, review_slot)`, also der spätere Work-Window-Zustand, nicht der ursprüngliche Ein-Spalten-Unique-Constraint aus dem ersten Tabellenaufbau.
- **Engineering-Sandbox-Memory:** Job-/Memory-Tabellen sind vorhanden, RLS aktiv und ohne Client-Policies. Erwartete Status-/Hash-/FK-/Review-Constraints und die eindeutige Job-ID sind vorhanden.
- **Konversationsspeicher:** `messinho_conversations` und `messinho_conversation_messages` sind vorhanden, RLS aktiv, mit Owner-SELECT-Policies und Owner-/History-Indizes. Ein zusätzlicher Conversation-FK-Index ist vorhanden.
- **Doppelte Hypothesis-Version:** Remote-Historie führt `messinho_hypothesis_governance` zweimal (Versionen `20261126160315` und `20261126160720`); die aktuelle Tabelle und Governance-Funktion sind vorhanden. Die Historie erklärt nicht, ob die zwei Versionen unterschiedliche SQL-Stände oder eine doppelte Anwendung repräsentieren.

Diese Befunde stützen die Alias-/Zusammenfassungszuordnung, beweisen aber nicht die exakte historische SQL-Reihenfolge oder Gleichheit aller damaligen Funktionsdefinitionen. Die restliche Prüfung muss insbesondere die vollständigen `pg_get_functiondef`-Ergebnisse, Constraints und Grants gegen die Quellblöcke vergleichen. Keine Datenbankänderung.

## Verbleibende Lücke: tatsächlicher Model-Approval-Metadatenzustand

Read-only Katalogprüfung von `public.asi_model_versions` bestätigt:

- `approved_by`: nullable `uuid`, ohne Default.
- `approved_at`: nullable `timestamp with time zone`, ohne Default.
- Foreign Key `asi_model_versions_approved_by_fkey`: `approved_by REFERENCES public.profiles(id) ON DELETE SET NULL`.
- Index `asi_model_versions_approved_by_idx`: vorhanden und explizit in der wiederhergestellten Datei `20261126210000_staging_security_performance_hardening.sql` angelegt.
- `asi_review_model_candidate(uuid,text,text,uuid)` ist vorhanden, als `SECURITY INVOKER` definiert und setzt diese Approval-Metadaten bei Freigabe.

Damit ist der aktuelle Objektzustand für die fehlende Migration weitgehend beschrieben. Die historische Originaldatei bleibt dennoch nicht gefunden; aus dem heutigen Zustand lässt sich nicht beweisen, ob die ursprüngliche Migration zusätzlich Kommentare, Constraints, weitere Spalten oder einen anderen Ablauf enthielt. Keine rekonstruierte Migration erstellen oder anwenden, solange die Originalquelle nicht verifiziert ist.
