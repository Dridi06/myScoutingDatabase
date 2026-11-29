# myScoutingDatabase – vollständiger Projekt-Audit

**Prüfdatum:** 2026-11-29  
**Repository:** `Dridi06/myScoutingDatabase`  
**Geprüfter Branch:** `feature/messinho-conversation-engine`  
**Audit-Basis-HEAD:** `74d65e25e6d15b49b2a96000107e4ecfd66c0122`  
**Follow-up Runtime-Commit:** `572f42645453b3b12c85d4d15a5963f447d537f5`  
**Branch-HEAD nach Follow-up:** `5d67efa88de8b5a1b4058c035f242f1a35193abd`  
**Staging:** `myscoutingdatabase-messinho-staging`  
**Prüfart:** Initiale Read-only-Bestandsaufnahme von GitHub, Supabase und Render; die späteren sicheren Code-/Dokumentations-Follow-ups und der Staging-Deploy sind in Abschnitt 13 getrennt protokolliert.

## 1. Gesamturteil

Das Projekt besitzt eine breite und in vielen Bereichen gut strukturierte technische Grundlage. Backend, Rollenmodell, Spielerverwaltung, Support-Tickets, MESSINHO-Orchestrierung, Linguistik, Wissensverwaltung, eigene Modellarchitektur und umfangreiche Tests sind vorhanden.

**Das Projekt ist jedoch noch nicht pilot- oder produktionsreif.** Der wichtigste Grund ist nicht fehlender Funktionskatalog, sondern fehlender Nachweis echter End-to-End-Funktion: Das eigene Sprachmodell ist nicht trainiert und in Staging nicht konfiguriert; die Scouting-/ASI-Datenbestände sind leer; die autonome Entwicklung ist pausiert; und mehrere Betriebs-/Wartungsthemen sind offen.

### Statusübersicht

| Bereich | Ergebnis | Einordnung |
|---|---|---|
| Repository / Backend / Frontend | 450 Dateien; 92 Backend-Dateien; 115 Testdateien | Umfangreiche Codebasis |
| CI / Build | Neueste relevante Staging-CI, Node-Tests, Syntax- und Linguistik-Contract-Jobs erfolgreich | Grün |
| Supabase-Schema | 43 öffentliche Tabellen, RLS aktiviert | Gute Grundabsicherung; Migrationen abgleichen |
| Auth / Rollen / Support | Rollen- und Admin-/Scout-Flows im Code vorhanden | Codeprüfung positiv; Live-Rollen-Smoketest offen |
| Linguistic Intelligence | 6 Profile, 84 aktive DB-Einträge | Substanzielle Grundlage, aber begrenzte Regel-/Lexikonabdeckung |
| MESSINHO 100 Funktionen | 100 Katalogeinträge und 100 Dispatch-IDs | Registriert; keine 100 End-to-End-Abnahmen |
| Eigene Modellarchitektur | Tokenizer, Transformer, Training, Checkpoint und Inference-Code vorhanden | Technisch getestet, nicht trainiert |
| Trainingskorpus | 65 Draft-Records, Rechte-/Reviewstatus pending | Nicht trainierbar |
| ASI / Scouting-Livedaten | Spieler, Kandidaten, externe Evidenz, Recherchelaufe und Prognosen: 0 Datensätze | Kein echter Scouting-Pilotnachweis |
| Autonomie | Agent-Control `paused`, `stop_requested=true`; Engineering-Review im Staging deaktiviert | Bewusst angehalten |
| Render Staging | Service `live`, letzter Deploy erfolgreich; Auto-Deploy aus | Läuft, aber kein aktueller Modellbetrieb |
| Pilotabnahme | Eigener Checkpoint fehlt; 100-Fälle-Live-Test und iPhone-Abnahme offen | Nicht freigegeben |

## 2. Repository und Branch-Struktur

- Der geprüfte Branch enthält 450 Dateien, darunter 92 Backend-Dateien, 114 Testdateien, 68 Dateien im eigenen Modellbereich und 65 SQL-Migrationsdateien.
- Die Frontend-Hauptanwendung liegt in `src/main.jsx`; MESSINHO/ASI sind in separaten Workspace-Komponenten organisiert.
- Die initiale Audit-Basis war `74d65e25e6d15b49b2a96000107e4ecfd66c0122`; der spätere Runtime-Follow-up-Commit `572f42645453b3b12c85d4d15a5963f447d537f5` wurde auf Staging deployed. Der aktuelle Branch-HEAD `5d67efa88de8b5a1b4058c035f242f1a35193abd` enthält danach nur noch eine Workflow-Trigger-Erweiterung.
- Zum initialen Audit lief Render Staging auf `005d35847fbd290fe2ddca54feb6b2621192e732`. Nach den sicheren Follow-up-Fixes ist Runtime-Commit `572f42645453b3b12c85d4d15a5963f447d537f5` live. Der aktuelle Branch-HEAD liegt einen Commit voraus; der einzige Diff ist `.github/workflows/messinho-staging-safe-smoke.yml`, also kein nicht-deployter App-Code.
- `main` und der Staging-Feature-Branch sind historisch auseinander gelaufen. Die Branch-Historie darf nicht durch einen unkontrollierten Merge vereinheitlicht werden. Vor einer späteren Konsolidierung ist ein gezielter Datei-/Commit-Abgleich erforderlich.
- Eine `package-lock.json` ist im geprüften Tree nicht vorhanden. Der Render-Build nutzt `npm install` statt eines reproduzierbaren Lockfile-basierten `npm ci`. Das erhöht das Risiko wechselnder transitive Abhängigkeiten.

## 3. Backend, Sicherheit und Rollen

### Positiv verifiziert

- Express 5, Helmet, CORS-Origin-Allowlist über `APP_ORIGIN`, JSON-Body-Limit 1 MB und mehrere Rate-Limits sind implementiert.
- Authentifizierung prüft echte Supabase-User-Sessions; Scout-Zugänge werden anhand von Freigabestatus geprüft.
- Admin-Routen besitzen explizite Admin-Prüfungen. MESSINHO-Endpunkte verwenden eine serverseitige Supabase-User-/Profilprüfung.
- Spielerabfragen begrenzen Scouts auf eigene Datensätze; Admins erhalten die administrative Sicht.
- Scout-Verwaltung, Spieleranlage/-bearbeitung, Ticket-Support, Nachrichtenverläufe, Lesestatus und Admin-Diagnosen sind im Code vorhanden.
- Der interne Engineering-Result-Callback prüft die GitHub-Actions-Identität über OIDC; die interne Ticketübermittlung verwendet ein separates Shared Secret.
- Der nicht authentifizierte Chat wird mit HTTP 401 abgewehrt; dies wurde im vorhandenen Safe-Smoke-Nachweis bestätigt.

### Offene Sicherheits-/Betriebsbefunde

1. **Supabase Leaked Password Protection ist deaktiviert.** Der Security Advisor meldet dies als Warnung. Aktivierung ist eine Auth-Konfigurationsänderung und muss gezielt für Staging geprüft werden.
2. Der Advisor meldet eine ausführbare SECURITY-DEFINER-Funktion `admin_set_scout_approval` für `authenticated`. Der geprüfte Funktionskörper prüft `auth.uid()` und `private.is_admin()` und setzt einen leeren `search_path`; die Warnung ist daher nicht gleichbedeutend mit einer bestätigten Rechteumgehung. Die öffentliche RPC-Exposition sollte dennoch bewusst entschieden und dokumentiert werden.
3. Elf MESSINHO-Tabellen haben RLS aktiviert, aber keine Policies. Die aktuelle Grant-Prüfung zeigt für diese Tabellen **keinen SELECT-Zugriff für anon oder authenticated**, während der Server-`service_role` die jeweils benötigten Rechte besitzt. Das ist derzeit ein bewusst server-only/fail-closed Muster, kein nachgewiesener öffentlicher Datenleck-Befund.
4. Vier Foreign Keys sind laut Performance Advisor nicht durch passende Indizes abgedeckt.
5. 42 Indizes werden vom Advisor als unbenutzt markiert. Wegen des sehr kleinen/kaum genutzten Staging-Datenbestands dürfen sie nicht pauschal gelöscht werden.
6. Der Render-Service hat keinen konfigurierten `healthCheckPath`, obwohl `/api/health` existiert. Plattformseitige Health-Überwachung sollte auf diesen Endpoint zeigen.
7. `JWT_SECRET` wird im Backend bei fehlender/zu kurzer Konfiguration nur als Warnung protokolliert; der Health-Endpoint stuft Auth dann als nicht bereit ein. Der konkrete Secret-Wert wurde nicht ausgelesen.
8. Der Security-/Performance-Advisor ist eine Momentaufnahme. Vor Änderungen sind die Befunde erneut zu prüfen.

## 4. Supabase: Daten- und Migrationsstand

### Tatsächliche Staging-Daten

| Tabelle / Bereich | Datensätze |
|---|---:|
| `profiles` | 2 |
| `players` | 0 |
| `support_tickets` | 0 |
| `asi_external_sources` / `asi_external_evidence` | 0 / 0 |
| `asi_player_candidates` / `asi_player_analyses` | 0 / 0 |
| `asi_research_runs` | 0 |
| `asi_prediction_records` / `asi_prediction_outcomes` | 0 / 0 |
| `asi_scout_calibration_records` | 0 |
| `messinho_conversations` / `messinho_conversation_messages` | 1 / 56 |
| `messinho_agent_tasks` / `messinho_agent_traces` / `messinho_agent_memory` | 0 / 0 / 0 |
| `messinho_domain_knowledge` | 0 |
| `messinho_knowledge_concepts` | 1 |
| `messinho_knowledge_versions` / `messinho_knowledge_reviews` | 3 / 1 |
| `messinho_knowledge_conflicts` | 0 |

Damit sind zentrale Datenmodelle vorhanden, aber die reale Scouting-Pipeline hat noch keine Kandidaten, Evidenz, Analysen oder Prognoseergebnisse im geprüften Staging-Projekt.

### Migrationsabgleich

- Im Repository: **65** SQL-Migrationsdateien.
- In Supabase `schema_migrations`: **74** Einträge.
- 13 remote gespeicherte Migrationsnamen haben keine exakte passende Quelldatei im geprüften Branch.
- 7 Repository-Migrationsdateien haben keinen exakten Namensgegenpart in der Remote-Historie. Darunter befindet sich `20261129010000_messinho_ontology_v2_fields.sql`, die ausdrücklich als nicht angewandter Vorschlag markiert ist.
- Der Remote-Verlauf enthält den Namen `messinho_hypothesis_governance` zweimal unter unterschiedlichen Versionsnummern.
- Einige der betroffenen Tabellen existieren bereits, weshalb die Abweichung nicht automatisch bedeutet, dass Schemaobjekte fehlen. Sie bedeutet aber, dass Quelldateien, Umbenennungen, manuelle Anwendungen und Remote-Historie vor weiteren Migrationen reconciled werden müssen.

**Empfehlung:** Vor der nächsten Schemaänderung eine vollständige Migration-Reconciliation erstellen: jede Remote-Version einer unveränderlichen Quelldatei oder einem dokumentierten historischen/ersetzten Eintrag zuordnen. Keine Migration blind erneut ausführen.

## 5. Linguistic Intelligence und Sprachwissen

### Bereits vorhanden

- Sechs getrennte Profile: Deutsch, Englisch, Französisch, Spanisch, Hocharabisch und tunesische Derja/Arabizi.
- Linguistic Intelligence v1.5.0 mit Sprach-/Schrifterkennung, segmentiertem Mehrsprachigkeitskontext, Negation, Unsicherheit, Kontrast, Kausal-/Vergleichs-/Zeit-Hinweisen und pragmatischen Signalen.
- Ein Grammatik-Engine v0.2.0 mit getrennten Regeln je Profil; zusätzlich Satzstruktur-, Diskursreferenz- und semantische Relationsmodule.
- Eine serverseitige, append-only Sprachwissensbasis mit **84 aktiven Einträgen**, genau 14 je Sprachprofil:
  - 6 Grammatik-Einträge,
  - 4 Lexikon-Einträge,
  - 3 Pragmatik-Einträge,
  - 1 Konversations-Eintrag.
- Die DB-Einträge enthalten insgesamt etwa 354 Term-/Lexikonelemente und 191 Beispieleinträge über die sechs Profile. Die Einträge sind als original-authored gekennzeichnet.
- Die Retrieval-Schicht lädt nur aktive, passende Sprachprofile und trennt Sprachsegmente, damit Regeln nicht versehentlich von einer Sprache auf eine andere übertragen werden.
- CI enthält einen separaten Linguistik-/Python-Contract-Test; der aktuelle Lauf ist erfolgreich.

### Grenzen

- Der Sprachdetektor arbeitet mit begrenzten Lexika und Regeln, nicht mit einem bereits trainierten universellen Sprachmodell.
- Der Grammatik-Engine beschreibt ausdrücklich begrenzte strukturelle Hinweise und ist kein vollständiger Korrektor oder Beweis muttersprachlicher Kompetenz.
- Die 84 DB-Einträge sind ein Startbestand, kein umfassendes Wörterbuch oder vollständiges Sprachcurriculum.
- Die Sprachmodule liefern Kontext für ein Modell; sie ersetzen nicht die fehlende generative Modellfähigkeit.

**Fazit:** Die vorhandene Linguistic Intelligence soll weiterverwendet und vervollständigt werden. Ein paralleler Neubau wäre unnötig.

## 6. Allgemeinwissen und Wissensarchitektur

- Das Runtime-Grundlagenpaket umfasst 67 Kernkonzepte.
- Das Allgemeinwissen-Paket enthält 68 Einträge, unter anderem Psychologie, Geographie, Wirtschaft, Forschungsmethoden und Linguistik.
- Das Medizin-/Sportwissenschafts-Paket enthält 50 Einträge, darunter Medizin, Neurowissenschaft und Sportwissenschaft.
- Zusammen sind damit rund **185** projektverfasste Wissenseinträge in diesen drei Code-Paketen vorhanden. Das sind kompakte Grundlagen, keine vollständigen Fachbibliotheken.
- Die persistente allgemeine Domain-Wissensbasis hat im geprüften Staging **0** Einträge; der Konzeptgraph enthält **1** Eintrag. Wissensgedächtnis ist leer.
- Die Ontologie-v2-Migration ist noch nicht angewendet. Der aktuelle JS-Domain-Katalog enthält `linguistics` noch nicht als eigenständige persistente Domain; Linguistik wird dort derzeit auf `general` abgebildet. Die bestehende Sprachwissens-Tabelle bleibt davon getrennt.

## 7. MESSINHO-Funktionen und Agentenbetrieb

- Der Katalog enthält genau **100 Funktionen**, jeweils 25 in Analyse, Bewertung, Lernen und Recherche.
- Der Runtime-Dispatch registriert 100 eindeutige IDs. Der Runtime-Bericht setzt jedoch ausdrücklich `completion_verified_count: 0`.
- Die Capability-Tests und die Architekturtests sind erfolgreich. Das beweist Registrierungs-/Testverhalten, aber nicht, dass alle 100 Funktionen mit echten Scouting-Daten vollständig und Ende-zu-Ende abgeschlossen wurden.
- Der Runtime-Code weist fehlende Daten als `insufficient_data` aus und vermeidet erfundene Leistungswerte oder Quellen.
- Der Agent-Control-Datensatz steht auf `paused` und `stop_requested=true`; der Stopp wurde am 2026-11-28 protokolliert.
- Render-Logs melden, dass die autonome Engineering-Review wegen des nicht erfüllten expliziten STAGING-Gates deaktiviert bleibt.
- Eine Reaktivierung des Agenten wurde in diesem Audit nicht vorgenommen.

## 8. Eigenes Modell, Trainingsdaten und Benchmark

### Modellcode

- Eigener Byte-Level-BPE-Tokenizer, Decoder-only Transformer, Trainingspipeline, Checkpoint-Verifikation und lokaler Python-Inference-Worker sind im Repository vorhanden.
- Der lokale Worker akzeptiert keine Provider-URL, lädt keine vortrainierten Gewichte und führt keinen Netzwerk-/Auto-Download aus.
- Die frühere Hosted-Model-Runtime ist ein deaktivierter Kompatibilitäts-Shim: `providerBlocked=true`, keine Netzwerkaufrufe und `provider_calls=0`.
- Die geprüften Dialog- und Kognitionsmodule rufen ausschließlich den eigenen Scratch-Worker auf.

### Tatsächlicher Modellstatus

- In Supabase ist eine aktive deterministische Baseline registriert; sie ist ausdrücklich `trained=false`.
- `asi_training_runs`: 0.
- Render-Logs: `MESSINHO local scratch configured=false`.
- Checkpoint und Tokenizer sind in Staging nicht konfiguriert; echte Modellantworten sind daher nicht möglich.
- Der Runtime-Pfad fällt nicht auf OpenAI oder einen anderen Hosted-LLM-Anbieter zurück.
- Konfigurationsreste existieren noch in `.env.example` (`OPENAI_BASE_URL`, `OPENAI_API_KEY`, `OPENAI_MODEL` sowie alte Modell-Variablen) und ein Kommentar in `server.js`. Im geprüften Runtime-Pfad wurde kein aktiver OpenAI-HTTP-Aufruf oder SDK-Import gefunden. Die vollständige Entfernung dieser Alt-Konfiguration bleibt eine Bereinigungsaufgabe.

### Trainingskorpus

- 24 projektverfasste deutsche/englische Drafts.
- 24 projektverfasste französische/spanische/arabische/Derja-Drafts.
- 17 ältere synthetische Review-Queue-Einträge.
- Gesamt: **65 Records**, zuvor geschätzt rund **2.576 Whitespace-Tokens**.
- Die Manifeste zeigen `rights_status=pending`, leere Freigabefelder und teils noch ausstehende Hash-Finalisierung. Kein Datensatz darf aktuell als freigegebenes Trainingsmaterial behandelt werden.
- Das 5-Millionen-Token-Pilotziel ist nicht erreicht. Kein echtes Training wurde gestartet.

### Evaluation

- Benchmark v2 enthält 100 Fälle, 20 pro Dimension: Conversation Understanding, Mehrsprachigkeit, logisches Rechnen, Unsicherheit und Rückfragen.
- Die Sprachverteilung ist deutschlastig; Französisch, Hocharabisch und Derja sind deutlich schwächer vertreten.
- Der Benchmark ist strukturell vorhanden und seine Tests sind grün. Es existiert **kein echter Modellscore**, weil kein eigener Checkpoint verfügbar ist.
- Referenzantworten bleiben vom Trainingskorpus getrennt.

## 9. CI und Render-Staging

### CI

Die initialen relevanten Runs auf Audit-Basis-HEAD `74d65e25e6d15b49b2a96000107e4ecfd66c0122` waren erfolgreich:
- Staging Branch CI: `46283463788`.
- Node Tests: `46283463771`.
- Backend Syntax: `46283463860`.
- Linguistic Context Python Contract: `46283463859`.
- Isolated Engineering Sandbox: `46283458192`.
- Staging Safe Smoke: `46283458193`.
- From-scratch Model Tests: `46283458173`.

Der Build führt `npm test`, Backend-Syntaxprüfungen und Vite-Build aus. Diese erfolgreichen CI-Läufe beweisen nicht das Vorhandensein eines trainierten Modells oder einen echten Spieler-Workflow.

### Render

- Staging-Service: `myscoutingdatabase-messinho-staging`, Frankfurt, Free-Plan, eine Instanz.
- Service-Status: `live`; letzter bekannter Deploy erfolgreich.
- Auto-Deploy ist ausgeschaltet und bleibt als bewusste Staging-Sicherheitsgrenze bestehen.
- Letzte geprüfte Startlogs melden Supabase Data API HTTP 200 und Tavily konfiguriert, aber den lokalen Scratch-Worker nicht konfiguriert und Engineering-Review deaktiviert.
- Für den Zeitraum 19:00–21:00 UTC wurden keine Render-Metrikpunkte und keine App-Logs geliefert. Das ist kein Fehlernachweis, aber auch kein frischer Live-Health-Beleg.
- Der Plattform-Healthcheck-Pfad ist leer; `/api/health` sollte als Render-Healthcheck konfiguriert werden, sobald dies separat freigegeben ist.

## 10. Frontend / Bedienung

Im Code sind vorhanden:
- Admin-/Scout-getrennte Navigation und Ansichten.
- Admin-only Anzeige der Spieler-ID.
- Spielerlisten mit Suche/Filtern und **10 Spielern pro Seite**; auch die Bearbeitungsauswahl ist paginiert.
- Scout-Verwaltung, Freigabe, Online-/Last-Login-Anzeige und Ticket-Historie.
- Scout-Support-Tickets, Nachrichtenverläufe, ungelesene Zähler und Admin-Ticketübersicht.
- MESSINHO-Chat, Wissensreview, Diagnose, Entwicklungs-/Ticketbereiche.
- Responsive CSS-Regeln und mobiler Sidebar-Drawer.

Noch nicht als Live-UI abgenommen:
- iPhone-/iOS-Visualprüfung und tatsächliche Scroll-/Touch-Abnahme.
- Die Haupt-CSS-Farbvariablen und Buttons zeigen derzeit weiterhin Rot-/Blau-Akzente; die Sidebar-Abmeldung ist in der aktuellen CSS-Fassung grau statt rot. Falls die Black-/Gold-Vorgabe und rote Abmeldung weiterhin gelten, ist dies eine konkrete Designabweichung.
- Die UI-Codeprüfung ersetzt keinen authentifizierten End-to-End-Test mit einem berechtigten Admin und Scout.

## 11. Priorisierte nächste Schritte

1. **Migration-Reconciliation vor jeder weiteren SQL-Änderung.** Remote-Historie, Repo-Dateien, Schemaobjekte und bewusst nicht angewendete Vorschläge eindeutig zuordnen.
2. **Auth-Sicherheitskonfiguration verbessern.** Leaked Password Protection in Staging aktivieren und Login-/Rollenflows mit bereits autorisierten Konten testen.
3. **Staging-Observability schließen.** Render-Healthcheck auf `/api/health` setzen; danach frischen Health-/Safe-Smoke-Nachweis erheben.
4. **Build-Reproduzierbarkeit herstellen.** Lockfile erzeugen und CI/Render auf `npm ci` umstellen, nach separater Codeänderung und grüner CI.
5. **OpenAI-Altkonfiguration entfernen.** Veraltete ENV-Variablen, Kommentare und Diagnostik-Referenzen entfernen; danach statisch nach HTTP-/SDK-/ENV-Resten suchen. Kein Hosted-Modell-Fallback einbauen.
6. **Eigene Modellfähigkeit herstellen.** Erst menschliche Sprachreviews und Rechte-/Datenschutzfreigaben, dann Korpus-Freeze/Hash, Tokenizer-Fit, eigenes Training, Checkpoint-Verifikation und Staging-Artefaktbereitstellung.
7. **100-Fälle-Live-Benchmark ausführen.** Nur mit echtem lokalen Checkpoint; Resultate nach Sprache und Dimension auswerten, menschlich blind prüfen und gezielt nachbessern.
8. **ASI mit echten, rechtmäßig verfügbaren Scoutingdaten testen.** Quellenrechte, Spieleridentität, Belegprüfung, Datenisolation, Analyse, Import und Historie Ende-zu-Ende prüfen.
9. **Agent-Control nur nach bewusster Freigabe reaktivieren.** Der dokumentierte Stopp bleibt bis dahin bestehen; autonome Änderungen bleiben Staging-only.
10. **UI-Abnahme auf iPhone durchführen** und bestätigte Designvorgaben (Farbwelt, Abmeldung, Scrollverhalten) abgleichen.

## 12. Änderungen während dieses Audits

- Keine Codeänderungen.
- Keine Supabase-SQL-Änderungen, Migrationen, Datenmutationen oder Grants.
- Keine Render-Deploys, Environment-Variable- oder Secret-Änderungen.
- Keine Production-Zugriffe oder Production-Änderungen.
- Dieser Abschnitt beschreibt ausschließlich die Read-only-Auditphase. Die nachfolgenden Code-/Dokumentations-Follow-ups sind in Abschnitt 13 mit CI- und Live-Nachweisen festgehalten.
- Offene Gates bleiben offen und werden nicht als erledigt markiert.


## Nachprüfung nach dem Dokumentations-Commit

- Branch-HEAD zum Nachprüfzeitpunkt: `855223e815c414d330d10019cdf7d6ef84b55990`. Die Dokumentations-Commits liegen 16 Commits hinter dem Render-Runtime-Commit; der geprüfte Datei-Diff enthält ausschließlich `PROJECTSCOUT.md`, Audit-/Release-/Coverage-Dokumentation und Dataset-Kandidaten-Metadaten. Kein ausführbarer Code wurde geändert.
- Nach dem Dokumentations-Commit waren Staging-Branch-CI `46285242722`, Node-Tests `46285242800`, Backend-Syntax `46285242688`, Linguistik-Contract `46285242689`, From-scratch-Model-Tests `46285240332` und der zweite Staging-Safe-Smoke-Versuch erfolgreich.
- Der erste Safe-Smoke-Aufruf `46285240321` lief in einen 15-Sekunden-Timeout, weil Render gerade eine neue Instanz startete. Render-Logs zeigen den Serverstart während des Timeouts. Der gezielte Read-only-Retry (Job `141416514111`) war anschließend erfolgreich.
- Retry-Ergebnis: Health HTTP 200, Datenbank `ok`, Authentifizierung `ready`, MESSINHO-Core `provider_independent`, lokales Modell weiterhin `not_configured`, unauthentifizierter Chat HTTP 401, keine Datenbankmutation. Authentifizierte Modellgenerierung wurde nicht getestet.
- Isolated Engineering Sandbox Run `46285240334` war beim letzten Abruf noch `pending`; er wird nicht als bestanden gewertet.


## 13. Sichere Follow-up-Fixes und tatsächlicher Staging-Deploy — 2026-11-29

### Implementierte Korrekturen
- `backend/server.js`: Die Systemdiagnose-Route verlangt jetzt explizite Bestätigung sowohl für Datenbankschreibvorgänge als auch für temporäre Supabase-Auth-Testkonten. Die MESSINHO-Diagnose-Route verlangt explizite Bestätigung für den gespeicherten Diagnosebericht und den temporären owner-scoped Memory-Write/Read/Delete-Roundtrip. Ohne Bestätigung antworten beide Routen mit HTTP 409, bevor die jeweilige Diagnose ausgeführt wird.
- `src/asi/SystemDiagnostics.jsx`: Beide Diagnoseaktionen zeigen vor dem Start eine klare Bestätigungsabfrage. Die MESSINHO-Modellprobe wird als lokale Probe des eigenen Checkpoints beschrieben; der irreführende Hinweis auf einen externen API-Aufruf wurde entfernt.
- Die lokale Modellprobe war zuvor im Server falsch benannt/gebunden (`probeProvider` statt `probeLocalModel`). Die Route übergibt jetzt `probe_local_model` korrekt an den lokalen Scratch-Worker.
- `backend/messinho-full-stack-audit.js`: Die Dokumentation unterscheidet nun korrekt zwischen einem Audit ohne DB-Kontext und dem temporären Memory-Schreib-/Lese-/Löschtest mit authentifiziertem Owner-Kontext.
- `tests/messinho-chat-route-http.test.js`: Drei zusätzliche Regressionstests prüfen die Consent-Gates, das Ausbleiben von Datenbank-/Auth-Mutationen ohne Bestätigung und die korrekte lokale Modellprobe-Beschriftung. Die Gesamtsuite enthält jetzt 1.029 Tests.
- `.env.example`: Alte `OPENAI_*`- und nicht verwendete Hosted-Model-App-Variablen entfernt; lokale Scratch-Checkpoint-/Tokenizer-Pfade dokumentiert. Die tatsächlichen Render-Environment-Variablen wurden nicht verändert.
- `README.md`, `inference/README.md` und `inference/MODEL_SELECTION.md`: Die Projektentscheidung für das eigene MESSINHO-Modell ist verbindlich dokumentiert. Drittanbieter-Modellgewichte sind nur noch archivierte historische Notizen, nicht aktivierbare Runtime-Kandidaten. vLLM darf ausschließlich selbst gehostete, projekt-eigene MESSINHO-Gewichte bedienen; es gibt keinen Hosted-LLM-Fallback.
- `scripts/messinho-staging-safe-smoke.mjs`: Health-Probe-Timeout auf 60 Sekunden mit einem begrenzten Retry für Render-Kaltstarts erhöht; Workflow-Zeitlimit auf vier Minuten gesetzt. Der Workflow wird jetzt auch nach Änderungen an den relevanten Backend-/UI-Dateien ausgelöst.

### CI, Sandbox und Live-Verifikation
- Runtime-Commit: `572f42645453b3b12c85d4d15a5963f447d537f5`.
- Staging Branch CI `46285789591`: erfolgreich, inklusive Regressionstests, Backend-Syntax und Vite-Production-Build.
- Node-Tests `46285789624`: **1.029 bestanden, 0 fehlgeschlagen**.
- Linguistik-/Python-Contract `46285789576`: erfolgreich.
- Backend-Syntax `46285789560`: erfolgreich.
- Isolated Engineering Sandbox `46285784796`: Toolchain-/Projektvalidierung erfolgreich. Das Payload-Prepare und der Evidence-Callback wurden übersprungen; dies ist kein Nachweis eines autonomen Engineering-Jobs.
- Render-Deploy `dep-dc65eid6e07s73csf9ug`: Status `live`, tatsächlicher Runtime-Commit `572f42645453b3b12c85d4d15a5963f447d537f5`.
- Post-Deploy Safe-Smoke `46286207273`: erfolgreich. Health HTTP 200, Datenbank `ok`, Authentifizierung `ready`, MESSINHO-Core `provider_independent`, externe Recherche `ready`, unauthentifizierter Chat HTTP 401, keine Datenbankmutation.
- Der Health-Smoke meldet weiterhin `local_model_status=not_configured`. Authentifizierte Modellgenerierung wurde nicht getestet.
- Der aktuelle Branch-HEAD `5d67efa88de8b5a1b4058c035f242f1a35193abd` liegt einen Commit vor dem live Runtime-Commit; dieser Commit erweitert ausschließlich die Safe-Smoke-Workflow-Pfade. Render Auto-Deploy bleibt ausgeschaltet.

### Aktualisierte Staging-Daten- und Kontrollbefunde
- Das Supabase-Staging-Projekt hat **43 öffentliche Tabellen**, alle 43 mit RLS aktiviert, 52 Policies und 22 öffentliche Funktionen.
- `messinho_language_knowledge` enthält 84 aktive, als `original_authored` gekennzeichnete Einträge: exakt 14 pro Profil (Deutsch, Englisch, Französisch, Spanisch, Hocharabisch, tunesische Derja). Pro Profil: 6 Grammatik-, 4 Lexikon-, 3 Pragmatik- und 1 Konversationseintrag.
- `messinho_agent_tasks`, `messinho_agent_traces`, `messinho_agent_memory`, `messinho_engineering_jobs`, `messinho_engineering_memory`, `messinho_improvement_hypotheses`, `messinho_feedback` und `messinho_feedback_reviews` enthalten jeweils 0 Datensätze.
- `messinho_agent_control` bleibt `paused` mit `stop_requested=true`. Der Stopp wurde nicht aufgehoben.
- In `asi_model_versions` ist nur die deterministische Positionsgewichtungs-Baseline aktiv; ihr Datensatz sagt ausdrücklich `trained=false`. `asi_training_runs` bleibt leer.
- Der Security Advisor meldet weiterhin deaktivierten Leaked-Password-Schutz. Die SECURITY-DEFINER-Funktion `admin_set_scout_approval` ist für `authenticated` ausführbar, prüft im Funktionskörper aber `auth.uid()` und `private.is_admin()`, hat einen leeren `search_path` und ist für `anon` nicht ausführbar.
- Die 11 RLS-Tabellen ohne Policies haben weiterhin keine direkten Grants für `anon` oder `authenticated`; keine Rechteänderung wurde vorgenommen.
- Migrations-Reconciliation bleibt offen: 74 Remote-Historieneinträge gegenüber 65 Repository-Dateien; 13 Remote-Namen ohne exakte Quelldatei und 7 Repository-Dateien ohne exakten Namensgegenpart. Keine Migration wurde angewendet.

### Unveränderte Grenzen und Pilotstatus
- Keine Supabase-Migration, kein SQL-Grant/RLS-Change, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung und kein Production-Zugriff.
- Die Diagnose-Endpunkte wurden nicht aufgerufen; die neuen Consent-Gates wurden ausschließlich mit Fake-Supabase-Clients in CI geprüft.
- Kein Korpus wurde freigegeben, kein Training gestartet und kein Modellcheckpoint erstellt oder bereitgestellt.
- Der Pilot ist **nicht abgenommen**: eigener Checkpoint/Tokenizer/Manifest fehlen in Staging, authentifizierter Chat und echte Modellantworten sind nicht getestet, der 100-Fälle-Live-Benchmark und die iPhone-Abnahme stehen aus.
- Nächster nicht automatisierbarer Schritt: qualifizierte Reviewer für die sechs Sprachprofile und zuständige Rechte-/Datenschutzfreigabe benennen. Bis dahin bleiben die 65 Draft-Records nicht trainierbar.
