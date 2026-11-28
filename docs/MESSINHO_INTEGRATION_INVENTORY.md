# MESSINHO — Integrationsinventar und Phase-0-Bestandsaufnahme

Stand: 28.11.2026  
Branch: `feature/messinho-conversation-engine`  
Untersuchter HEAD: `9adb572f3f1486bebe3883597200a2d304ecea60`  
Umgebung: ausschließlich STAGING

## 1. Umfang des Repository-Bestands

Die Git-Baumaufnahme des untersuchten Commits enthält:
- 78 JavaScript-Dateien unter `backend/`
- 88 Testdateien unter `tests/*.test.js`
- 64 SQL-Migrationen unter `supabase/migrations/`
- 16 MESSINHO-spezifische Dokumente unter `docs/MESSINHO_*`

Diese Zahlen sind ein Dateiinventar, kein Beleg dafür, dass jede Funktion vollständig implementiert, integriert oder im laufenden STAGING-System fachlich abgenommen ist.

## 2. Zentrale Architekturkomponenten — erster Funktions- und Integrationsbefund

| Schicht | Erkannte Implementierungen | Erster Befund |
|---|---|---|
| Sprache | `messinho-linguistic-intelligence.js`, `messinho-grammar-engine.js`, `messinho-semantic-relations.js`, `messinho-sentence-structure.js`, `messinho-input-correction.js`, `messinho-language-knowledge.js` | Mehrere getrennte Bausteine vorhanden; gemeinsame Qualitätsabnahme und vollständige Ende-zu-Ende-Verkettung noch nachzuweisen |
| Dialog/Kontext | `messinho-dialogue-engine.js`, `messinho-dialogue-adaptation.js`, `messinho-conversation-continuity.js`, `messinho-clarification-continuity.js`, `messinho-entity-resolution.js`, `messinho-conversation-memory.js`, `messinho-response-composition.js` | Viele Kontextmodule vorhanden und im Server-Chatpfad eingebunden; Qualität über längere freie Dialoge noch zu benchmarken |
| Kognitive Entscheidung | `messinho-conversational-intelligence.js` | Wird in `server.js` aufgerufen; hängt aktuell an `messinho-model-runtime.js` und damit an einer konfigurierbaren externen Modelllaufzeit |
| Antwortgenerierung | `messinho-natural-conversation.js` sowie zusätzlicher freier Chatpfad in `server.js` | Mehrere Antwortpfade bestehen; zentraler freier Chatpfad enthält direkten OpenAI-Aufruf |
| Wissen | `messinho-core-knowledge.js`, `messinho-domain-knowledge.js`, `messinho-knowledge-graph.js`, `messinho-knowledge-memory.js`, `messinho-knowledge-learning.js`, `messinho-approved-knowledge-learning.js` | Wissensspeicher, Graph, kuratierte Basis und Lernpfade vorhanden; fachliche Abdeckung, Quellenqualität und Retrieval-Güte müssen je Domäne gemessen werden |
| Reasoning/Prüfung | `messinho-reasoning-context.js`, `messinho-reasoning-intelligence.js`, `messinho-reasoning-validation.js`, `messinho-answer-verification.js`, `messinho-conversation-response-guard.js` | Kontext- und Prüfmodule vorhanden; kein Beleg, dass bereits ein vollständiger unabhängiger Reasoning-Prozess alle Antworten erzeugt |
| Mathematik | `messinho-math.js` | Deterministischer Rechner vorhanden; aktueller Test-/Funktionsumfang muss gegen den breiten Mathematik-/Naturwissenschaftsplan geprüft werden |
| Agenten/Tools | `messinho-agent-core.js`, `messinho-autonomy.js`, `messinho-orchestrator.js`, `messinho-capabilities.js`, `messinho-capability-runtime.js`, `messinho-background-worker.js` | Planungs- und Ausführungsbausteine vorhanden; echte End-to-End-Fähigkeit, Abbruch, Wiederaufnahme und Rechteprüfung sind separat nachzuweisen |
| Lernen/Governance | `messinho-learning.js`, `messinho-feedback.js`, `messinho-evolution.js`, `messinho-improvement-governance.js`, `messinho-approved-knowledge-learning.js` | Kontroll- und Freigabebausteine vorhanden; nicht mit eigenständigem Training von Modellgewichten gleichzusetzen |
| Sicherheit/Zugriff | `messinho-access.js`, `messinho-command-access.js`, `messinho-rights-registry.js`, `messinho-task-policy.js` | Spezifische Sicherheitsmodule vorhanden; rollen-/mandantenbezogene Negativtests bleiben Teil der Gates |

## 3. Nachgewiesene zentrale Modell-/Providerabhängigkeiten

### 3.1 Gemeinsame Modelllaufzeit
Datei: `backend/messinho-model-runtime.js`
- `resolveMessinhoModelConfig()` fällt aktuell auf `OPENAI_BASE_URL` bzw. `https://api.openai.com/v1` zurück.
- API-Key und Modellname fallen auf `OPENAI_API_KEY` bzw. `OPENAI_MODEL` zurück.
- Standardmodell ist aktuell `gpt-4.1-mini`.
- `requestMessinhoModelCompletion()` nutzt ein OpenAI-kompatibles Chat-Completions-Protokoll.

Aufrufer:
- `backend/messinho-conversational-intelligence.js`: semantische/kognitive Turn-Klassifikation.
- `backend/messinho-natural-conversation.js`: natürliche Antwortgenerierung.

### 3.2 Direkte OpenAI-Aufrufe im Server
Datei: `backend/server.js`
- Zeilenbereich ca. 1175: Spielersuche/Discovery — externe Tavily-Suchergebnisse werden durch OpenAI strukturiert und bewertet.
- Zeilenbereich ca. 1282: Spielersuche/Spieleranalyse — Suchtreffer werden durch OpenAI analysiert.
- Zeilenbereich ca. 2717: Spieler-Folgeanalyse anhand zuvor gespeicherter Quellen.
- Zeilenbereich ca. 2935: freier allgemeiner Gesprächspfad — ohne `OPENAI_API_KEY` wird freie Unterhaltung ausdrücklich abgewiesen.
- Kognitive Klassifikation und natürliche Antwortpfade reichen zusätzlich `OPENAI_*` als Fallback an die gemeinsame Modelllaufzeit weiter (Serverbereiche ca. 2437–2550).

### 3.3 Separater Engineering-Agent
Datei: `backend/messinho-myki-engineer.js`
- Liest direkt `OPENAI_API_KEY`.
- Ruft direkt `https://api.openai.com/v1/chat/completions` auf.
- Nutzt `OPENAI_MODEL` bzw. `gpt-4.1-mini`.
- Dies ist ein eigenständiger Providerpfad außerhalb des gemeinsamen Modell-Runtimes.

### 3.4 Diagnose-/Statuskopplung
Datei: `backend/server.js`
- Diagnoseabschnitt bezeichnet OpenAI als optionale Anbindung.
- `/api/health` meldet OpenAI als optionales KI-Analyse-Dependency.
- Start-Log zeigt OpenAI-Key-Status und OpenAI-Modell.
- Spielersuche verlangt derzeit Tavily- und OpenAI-Key gemeinsam.

Folgerung: Die bisherige Beschreibung „OpenAI optional“ trifft nicht auf alle tatsächlichen Fähigkeiten zu. Insbesondere freie Unterhaltung und mehrere Analyse-/Agentenpfade sind aktuell direkt oder indirekt davon abhängig.

## 4. Provider-/Fähigkeitsmatrix — erste Version

| Fähigkeit | Daten-/Toolabhängigkeit | Modellabhängigkeit | Status |
|---|---|---|---|
| Deterministische Begrüßung/Smalltalk-Regeln | lokal im Backend | keine | begrenzter Regelpfad vorhanden; kein Ersatz für offene Gesprächsfähigkeit |
| Freie Unterhaltung | Gesprächshistorie und Wissenskontext | aktuell OpenAI direkt im Server bzw. Modellruntime | externe Abhängigkeit nachgewiesen |
| Kognitive Intent-/Dialogentscheidung | Kontextmodule und Historie | aktuell Modellruntime mit OpenAI-Default/Fallback | externe Abhängigkeit nachgewiesen |
| Spielerrecherche | Tavily | OpenAI für Extraktion/Analyse | zwei getrennte externe Abhängigkeiten |
| Spieler-Folgeanalyse | gespeicherte Recherchebelege | direkter OpenAI-Aufruf | externe Abhängigkeit nachgewiesen |
| Mathematikresolver | strukturierte Eingabe | keine für unterstützte deterministische Fälle | Teilfähigkeit vorhanden |
| Core-/Domain-Knowledge Retrieval | interne Wissensdaten und Datenbank | Retrieval selbst ohne LLM | Abdeckung und Antwortkomposition separat zu prüfen |
| Agenten-/Capability-Ausführung | interne Capabilities, Datenbank und Rechte | Planungsteile deterministisch; Gesamtrouting abhängig vom kognitiven Modellpfad | Integrationsprüfung offen |
| Engineering-Vorschlag | GitHub-/Sandbox-Kontext | direkter OpenAI-Aufruf | externe Abhängigkeit nachgewiesen |

## 5. Vorläufige Integrationsrisiken

1. **Mehrere Gesprächs-/Antwortpfade:** Der Server hat deterministische Social-Replies, kognitive Klassifikation, Natural-Conversation-Generierung und einen zusätzlichen allgemeinen Chatpfad. Diese Pfade können unterschiedliche Fähigkeiten/Verhaltensweisen liefern. Ein einheitlicher, getesteter Dialogvertrag fehlt als nachgewiesener Abschluss.
2. **OpenAI ist keine bloß optionale Komponente:** Der freie Chatpfad verweigert freie Unterhaltung ohne OpenAI-Key. Die gemeinsame Modellruntime hat OpenAI als Standard. Weitere direkte Aufrufe bestehen in Scouting und Engineering.
3. **Fachwissen ist nicht gleich allgemeine Intelligenz:** Dateien und Wissensdomänen belegen Architekturarbeit, nicht automatisch umfassende, korrekte Beantwortung über diese Fachgebiete.
4. **Agentenmodule sind nicht gleich autonomer Gesamtagent:** Vorhandene Planer und Capability-Ausführer müssen durch End-to-End-Tests mit Rollen, Budgets, Fehlern, Abbruch und Wiederaufnahme verbunden nachgewiesen werden.
5. **Diagnosebezeichnungen können Abhängigkeiten verharmlosen:** Die Diagnose führt OpenAI als optional, obwohl freie Unterhaltung und konkrete Funktionen davon abhängen.

## 6. Noch offene Phase-0-Arbeiten

- Vollständige Import-/Abhängigkeitskarte für alle 78 Backend-Dateien und Verknüpfung zu den 88 Testdateien erstellen.
- Alle direkten Providerzugriffe im gesamten Repository (nicht nur den geprüften Server- und Kernmodulen) vollständig scannen.
- Jeden Server-Endpunkt und Hintergrundjob einer Capability, Datenquelle, Berechtigung und Providerabhängigkeit zuordnen.
- Supabase-Migrationen den Tabellen/Funktionen zuordnen und den tatsächlichen STAGING-Schema-Stand nur lesend verifizieren.
- Testabdeckung pro Modul und echte End-to-End-Aufrufpfade ermitteln.
- Laufendes STAGING-Deployment, Commitgleichheit und Health-/Diagnosestatus prüfen.
- Offene Integrationslücken priorisieren und Gate 0 erst nach Belegen schließen.

## 7. Phase-0-Status

**Status: IN ARBEIT — Gate 0 NICHT bestanden.**

Belegt ist ein erster Repository-/Dateibestand und die oben genannten Provideraufrufe. Noch nicht belegt sind die vollständige Abhängigkeitskarte, alle Repository-weiten Providerzugriffe, die Testzuordnung aller Module, der tatsächliche STAGING-Schemaabgleich und die vollständige Laufzeitabnahme.

**Nächster konkreter Schritt:** Vollständige automatisierte Import-/Providerinventur über alle Backend- und Frontend-Dateien erstellen und jeden Provideraufruf einem Feature und Test zuordnen. Danach Datenbank-/Endpoint-/Deployment-Abgleich abschließen.

Production wurde in dieser Bestandsaufnahme nicht verändert.


## 8. Repositoryweite Providerinventur — AST-basiert (28.11.2026)

### Implementierung
- backend/messinho-project-audit.js enthält jetzt scanMessinhoProviderReferences() und buildMessinhoProviderInventory().
- Die Prüfung verwendet den vorhandenen Babel-AST-Parser. Sie erfasst Provider-URL-Literale, direkte HTTP-Aufrufe, SDK-Imports und Provider-Environment-Referenzen mit Datei-/Zeilenangabe.
- Runtime-Quellcode (backend/, src/) und Testreferenzen (tests/) werden getrennt klassifiziert.
- Secret-Werte werden weder gelesen noch ausgegeben. Die Prüfung führt keine Provideraufrufe und keinen Anwendungscode aus.
- Der Projekt-Audit weist verbleibende direkte OpenAI-Abhängigkeiten jetzt als eigenen Warnbefund aus.

### Tatsächlicher Scan des Repository-HEAD 7c074e29c5e9b227fb05d54f2a2788828c04fa30
- Untersuchte Runtime-Dateien mit Providerreferenzen: **7**
- Runtime-Providerreferenzen insgesamt: **105**
- OpenAI-Referenzen: **69** in 7 Dateien:
  - backend/messinho-engineering-scheduler.js
  - backend/messinho-general-research.js
  - backend/messinho-model-runtime.js
  - backend/messinho-myki-engineer.js
  - backend/messinho-quality-control.js
  - backend/messinho-research.js
  - backend/server.js
- Erkannte direkte OpenAI-HTTP-Aufrufstellen: **4**
- OpenAI-Environment-Referenzen: **46**
- OpenAI-URL-Literale: **15**
- Providerneutrale Modellkonfiguration: **15 Referenzen** in backend/messinho-model-runtime.js und backend/server.js.
- Tavily: **20 Referenzen** in backend/messinho-general-research.js, backend/messinho-research.js und backend/server.js.
- Ein local_or_self_hosted-URL-Literal wurde erkannt. Das ist **kein** Nachweis für einen bereitgestellten, erreichbaren oder getesteten lokalen Inferenzdienst.

### Test- und CI-Nachweis
- GitHub Actions Node-Tests: Run 46155954807, **804 bestanden / 0 fehlgeschlagen**.
- GitHub Actions Backend-Syntax: Run 46155958958, **success**.
- GitHub Actions Node-Tests auf dem gleichen HEAD: Run 46155959018, **success**.
- GitHub Actions Staging-Branch-CI: Run 46155958962, **success**.
- Die Repository-weite Providerinventur wird durch einen Integrationstest ausgeführt und gibt nur Referenzmetadaten, keine Geheimnisse, aus.

### Live-Staging-Befund — nur Logs gelesen
- Render-Staging-Service: srv-dc3chlqjnfac73acd6ig.
- Letztes geprüftes Live-Deployment: dep-dc5e1agu01pc738e0dr0, Status live, aber auf Commit 46ddebed678b495d7575e8548ecf0c0369c3967a; damit **nicht** identisch mit dem neueren Inventar-/Audit-HEAD.
- Staging autoDeploy ist deaktiviert. Ein aktualisiertes Deployment erfordert nach bestandener CI einen expliziten Staging-Deploy.
- Startlogs bestätigen API-Start, Supabase Data API HTTP 200 und konfigurierte Tavily-/OpenAI-Variablen. Das bestätigt keine erfolgreiche Modellantwort.
- Ein Runtime-Log vom 28.11.2026 meldete beim kognitiven Router HTTP 429, Fehlercode credit_balance_exhausted. Der aktuell konfigurierte OpenAI-Pfad kann daher trotz vorhandenem Schlüssel durch fehlendes Provider-Guthaben blockiert sein. Ein Code-Retry kann fehlendes Guthaben nicht beheben.
- Production-Service und Production-Daten wurden nicht verändert.

### Phase-0-Restarbeiten
1. Alle direkten OpenAI-Aufrufstellen anhand AST-Referenzen und Funktionskontext einzeln den Features und Tests zuordnen.
2. Alle Providerzugriffe in backend/, src/, Scheduler-/Worker-Modulen und Build-/Runtime-Konfigurationen gegen die Inventur abgleichen; dynamische URL-Konstruktion bleibt eine statische Auditgrenze.
3. Server-Routen, Hintergrundjobs, Capabilities und Datenbanktabellen/-funktionen zu einer durchgängigen Funktions-/Berechtigungsmatrix verbinden.
4. Tatsächlichen STAGING-Schema- und Deployment-Commit lesend abgleichen; erst danach Gate 0 bewerten.
5. Providerentkopplung erst nach abgeschlossenem Inventar schrittweise umsetzen. Keine vorschnelle Umleitung auf einen nicht vorhandenen lokalen Modellserver.

**Status:** Providerinventur implementiert und CI-geprüft. Gate 0 bleibt **OFFEN**, bis die vollständige Feature-/Route-/Job-/Schema-Matrix und der STAGING-Abgleich abgeschlossen sind.


## 9. Providerneutrale Sprachlaufzeit im bestehenden Chat — 28.11.2026

### Änderung
- Der bestehende freie Chatpfad in backend/server.js verwendet jetzt resolveMessinhoModelConfig() und requestMessinhoModelCompletion() aus backend/messinho-model-runtime.js.
- Der Chat liest bevorzugt MESSINHO_MODEL_BASE_URL, MESSINHO_MODEL_API_KEY und MESSINHO_MODEL_NAME.
- Die bisherigen OPENAI_BASE_URL, OPENAI_API_KEY und OPENAI_MODEL bleiben vorläufige Kompatibilitäts-Fallbacks. OpenAI ist damit weiterhin als temporärer Sprachdienst nutzbar, aber der eigentliche Chatpfad ist nicht mehr direkt an dessen URL-/HTTP-Protokollcode gebunden.
- Lokale/self-hosted OpenAI-kompatible Endpunkte können ohne gehosteten API-Key konfiguriert werden, sofern die URL als localhost/127.0.0.1/::1 erkannt wird.
- Modellfehler werden als begrenzte Status-/Fehlercodes verarbeitet; Schlüssel und Antwortkörper werden nicht protokolliert.
- Bestehende deterministic Smalltalk-, Wissens-, Mathematik-, Recherche- und Agentenpfade bleiben erhalten. Es wurde keine zweite Chatoberfläche hinzugefügt.

### Tests
- tests/messinho-model-runtime.test.js erweitert: Priorität der MESSINHO-Variablen vor Legacy-OpenAI-Konfiguration, Legacy-Fallback, lokale Keyfreiheit, Quota-Fehler und Secret-Schutz.
- Änderungen auf Branch HEAD 677033bc57dce2f9af4082f2e5ba0782bbbe3d39.
- GitHub Actions für diesen HEAD: Node-Tests, Backend-Syntax und Staging-Branch-CI wurden gestartet; Ergebnisse zum Zeitpunkt dieses Eintrags noch nicht abschließend verifiziert.
- Das Live-Staging läuft weiterhin auf einem älteren Deployment-Commit; diese Änderung wurde noch nicht deployed.

### Bewusste Grenze
Diese Änderung entkoppelt nur die freie Unterhaltung vom direkten OpenAI-Aufruf. Die Spielersuche/Discovery, bestimmte Spieler-Folgeanalysen und MyKi-Engineering besitzen noch direkte Providerzugriffe. Sie werden einzeln migriert, nachdem jeder Pfad einem konkreten Vertrag und Regressionstest zugeordnet ist. Die ASI-Recherche über Tavily bleibt ein eigenständiger Rechercheanbieter und wird nicht mit dem Sprachmodell verwechselt.

## 10. Lesender Route-/Schema-/Migrationsabgleich — 28.11.2026

### Backend-Routen
- AST-/Quelltextinventur von backend/server.js: **75 explizite Express-Routen**.
- Enthalten sind Authentifizierung, Scout- und Spielerverwaltung, Support-Tickets, ASI-Spielersuche, MESSINHO-Capabilities, Wissen/Review, Feedback/Lernen, Vorhersage/Entwicklung, Agentenaufgaben, Admin-Diagnose und der bestehende Chat POST /api/agent/chat.
- Routenliste und Middleware-Zuordnung sind noch nicht vollständig als maschinenprüfbare Berechtigungs-Matrix verifiziert. Die reine Existenz einer Route gilt nicht als Nachweis eines erfolgreichen oder korrekt autorisierten End-to-End-Ablaufs.
- Für jede Route sind HTTP-Methode, Authentifizierungsweg, Rollen-/Owner-Scope, Eingabeschema, Datenbanktabellen, externe Abhängigkeiten, Tests und Audit-Log-Zuordnung zu dokumentieren.

### Tatsächliches STAGING-Schema
- Supabase-Projekt: myScoutingDatabase-staging, Region eu-central-1.
- 43 öffentliche Tabellen; alle 43 mit aktiviertem RLS.
- 24 MESSINHO-Tabellen und 13 ASI-Tabellen.
- Relevante persistente Daten: 44 Chatnachrichten, 84 Sprachwissenseinträge, 20 MESSINHO-Diagnosen, 11 Engineering-Review-Runs, 2 MyKi-Tickets.
- Diese Zählwerte beschreiben den lesend ermittelten STAGING-Zustand, nicht die Vollständigkeit oder fachliche Qualität der Inhalte.
- Der Agent-Control-Datensatz steht auf einem pausierten Zustand; autonome Entwicklungsarbeit darf nicht als live aktiv behauptet werden.

### Migrationen — wichtiger Befund
- Im aktuellen Branch wurden 64 SQL-Dateien unter supabase/migrations/ gefunden; Supabase registriert 74 Migrationsdatensätze.
- Ein einfacher Vergleich der Migrationsnamen ergibt 13 DB-Namen ohne exakte normalisierte Dateinamensentsprechung und 6 Dateien ohne exakte normalisierte DB-Namensentsprechung. Mehrere Einträge sind offenbar unterschiedlich benannte historische/neu benannte Migrationen.
- Dieser Namensvergleich beweist **keine** Schemaabweichung und beweist ebenso wenig, dass alle SQL-Inhalte identisch sind.
- Die Tabellenstruktur enthält zahlreiche bereits vorhandene MESSINHO-/ASI-Objekte, die durch Migrationen mit abweichenden Namen angelegt worden sein können.
- **Sicherheitsentscheidung:** Keine Migration nachträglich als angewendet markieren, keine Migration erneut ausführen und keine Schemaänderung durchführen, bevor Dateiinhalte, Migrationshistorie, tatsächliche Tabellen/Spalten/Constraints/Policies/Funktionen und gegebenenfalls SQL-Diffs einzeln abgeglichen sind.

### Offene Phase-0-Nachweise
1. Alle 75 Routen vollständig mit Authentifizierung, Rollen, Owner-Scope, Tabellen, Fähigkeiten und Tests verbinden.
2. Hintergrundworker und Engineering-Scheduler mit ihren Triggern, Laufzeitbedingungen, Locks, Stop-Gates und Datenzugriffen erfassen.
3. Migrationen anhand tatsächlicher SQL-Inhalte und pg_catalog-/RLS-/Policy-/Function-Struktur abgleichen; Namensabweichungen einzeln auflösen.
4. Providerzugriffe außerhalb des freien Chats migrieren und Regressionstests ergänzen.
5. CI auf aktuellem HEAD abschließend verifizieren, danach kontrollierter Staging-Deploy und authentifizierter Smoke-/Smalltalk-Test. Production bleibt unangetastet.

**Gate 0 bleibt OFFEN.** Keine Datenbankmigration und kein Staging-Deployment in diesem Schritt.


## 11. Providerentkopplung — weitere Fachpfade und Qualitätsprüfung (28.11.2026)

### Neu hinter providerneutrale Sprachlaufzeit migriert
- backend/messinho-quality-control.js: unabhängige Kritikerprüfung und Quality Loop.
- backend/messinho-general-research.js: freie Wissenssynthese mit Quellenbelegen; Tavily bleibt nur Recherchequelle.
- backend/messinho-research.js: Marktwertrecherche und Spielerprofil-Synthese.
- backend/server.js: ASI-Spielersuche/Discovery, Spieleranalyse, Spieler-Folgefragen und freie Gesprächsantworten verwenden requestMessinhoModelCompletion().
- Health-/Diagnoseanzeige erkennt jetzt die providerneutrale MESSINHO-Sprachkonfiguration statt ausschließlich OPENAI_API_KEY.
- Konfigurationspriorität: MESSINHO_MODEL_BASE_URL / MESSINHO_MODEL_API_KEY / MESSINHO_MODEL_NAME; OPENAI_* bleibt temporärer Kompatibilitäts-Fallback.
- Quellenrecherche über Tavily bleibt technisch und semantisch vom Sprachmodell getrennt.

### Verifizierter Stand
- Branch-HEAD zum Test: 1a401c2a70d125a7db973cf522b78bb29d8d5936.
- GitHub Actions Node-Tests: 812 bestanden / 0 fehlgeschlagen (Run 46156710436).
- Backend-Syntax: success (Run 46156709592).
- Staging-Branch-CI: success (Run 46156709594).
- Repositoryweite Providerinventur: 6 Runtime-Dateien mit Providerreferenzen; 64 Runtime-Referenzen insgesamt; 28 OpenAI-Referenzen; 0 direkte OpenAI-HTTP-Aufrufstellen; 1 über Hilfsfunktion ausgeführte HTTP-URL-Aufrufstelle; 20 Tavily-Referenzen.
- OpenAI-Referenzen verbleiben nur noch in backend/messinho-engineering-scheduler.js, backend/messinho-model-runtime.js, backend/messinho-myki-engineer.js und backend/server.js. Die Serverreferenzen sind überwiegend Kompatibilitäts-Fallbacks/Statuskonfiguration, keine direkten HTTP-Aufrufe.
- MyKi-Engineering nutzt weiterhin eine eigene Retry-/Proposal-Pipeline und ist noch nicht auf die providerneutrale Laufzeit umgestellt.

### Supabase-Sicherheits- und Performance-Advisors — nur lesend
- 13 Tabellen haben RLS aktiviert, aber keine Policies. Für alle 13 wurden fehlende SELECT-/INSERT-Rechte für anon und authenticated bestätigt. Das ist ein bewusstes service-role-only / deny-by-default Muster; keine pauschalen Policies hinzufügen.
- WARN: public.admin_set_scout_approval(uuid, boolean) ist SECURITY DEFINER und für authenticated ausführbar. Der Funktionskörper prüft auth.uid() und private.is_admin(), dennoch ist dies ein Least-Privilege-Restbefund. Vor einer Änderung muss ausgeschlossen werden, dass ein Client diesen RPC benötigt; danach gegebenenfalls EXECUTE auf service_role beschränken.
- WARN: Supabase Auth Leaked Password Protection ist deaktiviert. Aktivierung ist eine Auth-Konfiguration und muss separat auf STAGING geprüft werden.
- Vier unindizierte Fremdschlüssel: messinho_agent_control.updated_by, messinho_engineering_jobs.requested_by, messinho_engineering_memory.reviewed_by und messinho_engineering_memory.ticket_id.
- 42 ungenutzte Indizes werden vom Advisor gemeldet. Auf einem jungen, schwach genutzten Staging-System ist dies kein Löschgrund; keine Indizes entfernen, bevor reale Query-Last und Produktionsnutzung bekannt sind.
- Keine RLS-Policy, Grants, Funktion, Indexe oder Auth-Einstellungen wurden verändert.

### STAGING-Deployment
- Render-Service myscoutingdatabase-messinho-staging, Branch feature/messinho-conversation-engine, autoDeploy deaktiviert.
- Live-Deployment bleibt dep-dc5e1agu01pc738e0dr0 auf älterem Commit 46ddebed678b495d7575e8548ecf0c0369c3967a.
- Der neue Code ist CI-geprüft, aber noch nicht live auf STAGING deployed. Ein kontrollierter STAGING-Deploy und authentifizierter Smoke-Test stehen aus.
- Staging-Logs meldeten zuvor OpenAI HTTP 429 / credit_balance_exhausted; die Codeänderung behebt kein Providerguthaben. Die Anwendung muss diese Störung sauber anzeigen, bis ein erreichbarer Modellanbieter konfiguriert ist.

**Status:** Providerneutrale Chat-, Recherche-, Qualitäts- und Spieleranalysepfade sind integriert und CI-geprüft. Gate 0 bleibt OFFEN, da MyKi-Providerrest, Route-/Job-/Capability-Matrix, Migrationsinhaltsvergleich, Supabase-WARN-Befunde und Staging-Live-Smoke-Test noch ausstehen.


## 12. STAGING-Deployment des providerneutralen Chat-/Recherche-Standes (28.11.2026)

- GitHub CI für HEAD 71a14c31b9b91095f49ee5a2ebd848f57832eaad: 812/812 Node-Tests bestanden; Backend-Syntax und Staging-Branch-CI erfolgreich.
- Render Staging-Deploy ausgelöst, da autoDeploy deaktiviert ist.
- Deployment-ID: dep-dc5elih5efls73f8bk60.
- Status: **live**.
- Deploy-Commit: 71a14c31b9b91095f49ee5a2ebd848f57832eaad.
- Service: myscoutingdatabase-messinho-staging.
- Neue Instanz meldete API-Start, Supabase Data API HTTP 200 und vorhandene Tavily-/OpenAI-Konfiguration.
- Das Deployment bestätigt Build/Start und Datenbank-Erreichbarkeit, aber noch keinen authentifizierten Chat-End-to-End-Test.
- Die Logs zeigen, dass der Legacy-OpenAI-Fallback weiterhin aktiv konfiguriert ist. Das vorherige HTTP-429-/credit_balance_exhausted-Problem ist durch diesen Deploy nicht automatisch behoben.
- Öffentliche /api/health-Abfrage war über die verfügbare Webansicht nicht abrufbar; daher keine Behauptung über den konkreten Health-HTTP-Response.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung und kein Production-Eingriff.

**Nächster Test:** authentifizierter Chat-Smoke-Test (Hallo, Smalltalk, freie Frage, Folgefrage/Verlauf, Modellproviderfehler) mit bestätigtem Testkonto. Gate 0 bleibt OFFEN.


## 28.11.2026 — MyKi Engineering provider-neutral completion

- MyKi Engineering now calls the shared provider-neutral model runtime; it no longer constructs an OpenAI URL or Authorization header itself.
- Model selection priority is `MESSINHO_MODEL_BASE_URL`, `MESSINHO_MODEL_API_KEY`, `MESSINHO_MODEL_NAME`, with `OPENAI_*` retained only through the shared compatibility resolver.
- Localhost/self-hosted endpoints without hosted credentials are supported when the configured URL is recognized as local.
- The 4,500-token engineering review budget is preserved with an explicit per-call cap; the runtime default remains 128 tokens for other callers.
- Provider retries remain limited to three attempts for transient 429/502/503/504 responses. Quota exhaustion (including `credit_balance_exhausted`) fails immediately. A bounded `Retry-After` hint is retained.
- Scheduler readiness now checks provider-neutral model readiness and retains the explicit Render STAGING identity and Supabase service-credential gates.
- The repository-wide provider audit now expects zero direct/wrapped OpenAI HTTP call sites. Remaining OpenAI references are the compatibility environment variables/default URL in the shared runtime and legacy health/config reporting, not direct MyKi provider calls.
- CI for code candidate `e0581f47dfb403ec00dafe4bd32ea48c0c21ec5f`: Node tests 817 passed, 0 failed; backend syntax success; staging branch CI success. Isolated engineering sandbox workflow was still building its dedicated compiler image at the time of this record; its final outcome remains to be checked.
- No Render deployment, database mutation, migration, secret change or Production action was performed for this provider migration.

## 13. Vollständige Fähigkeits- und Abhängigkeitsmatrix — aktueller Branch-Stand (28.11.2026)

**Prüf-HEAD vor dieser Dokumentation:** `34d5a45b2435b6248fc88f4ba57e461aa137dada`  
**Arbeitsbranch:** `feature/messinho-conversation-engine`  
**Scope:** statische Quellcodeprüfung, gezielte Testzuordnung und Repository-Inventar. Kein Live- oder Datenbankeingriff.

### 13.1 Repository-Bestand und Testbasis

- 326 Dateien insgesamt; 78 Backend-Dateien; 92 Testdateien; 64 Supabase-Migrationsdateien.
- Die Testdateien enthalten spezialisierte Prüfungen für Sprach-/Grammatikmodule, Dialog, Gedächtnis, Wissensgraph, Reasoning/Verifikation, Agent Core, Autonomie, Capability Runtime, Learning, Research, Modellruntime, MyKi und Background Worker.
- Die Dateizahl oder die Zahl der Tests ist kein Nachweis für vollständige End-to-End-Abdeckung. Insbesondere wurden die 64 Migrationsdateien in diesem Prüfschritt nicht mit der tatsächlichen STAGING-Schemageschichte abgeglichen.

### 13.2 Capability-Matrix — 100 Katalogfunktionen

| Prüfdimension | Quellcode-/Testbefund | Einordnung |
|---|---|---|
| Katalog | 100 Funktionen in vier Gruppen | vorhanden |
| Dispatch | 100 eindeutige Runtime-Handler; Regressionstest prüft alle 100 | implementiert und unit-getestet |
| Fachlogik | Runtime-Test klassifiziert 100 als `specialist_logic`, 0 als generischen Fallback | Speziallogik vorhanden; kein Beweis vollständiger Fachabdeckung |
| Completion-Verifikation | Runtime meldet `completion_verified_count: 0` | nicht end-to-end verifiziert |
| Katalogstatus | Test erwartet 27 `implemented_existing_core`, 73 `partial_or_requires_validation`, 0 `requires_new_integration` | bestehende Module weiter integrieren/validieren; nicht neu bauen |
| Datenverhalten | Test prüft fehlende Daten, Quellenbindung, Video-Lizenzgrenzen, verifizierte Outcomes und keine erfundenen Metriken | ausgewählte Sicherheits-/Fachfälle unit-getestet |
| Learning | Sechs bestehende Lernhandler erzeugen Vorschläge aus verifizierten Beispielen; Test erwartet kein Training und keine Gewichtsänderung | Kalibrierungs-/Vorschlagslogik, kein neuronales Sprachmodelltraining |

**Wichtige Lesart:** 100 Dispatch-Handler bedeuten nicht 100 vollständig produktionsreife Funktionen. Der Runtime-Test weist ausdrücklich null end-to-end verifizierte Capability-Abschlüsse aus. 27 bestehende Kernfunktionen werden als vorhanden eingestuft; 73 benötigen weitere Integration, Daten- oder End-to-End-Validierung. Es gibt keinen Beleg dafür, dass 73 neue Module geschrieben werden müssen.

### 13.3 Gesprächs-, Sprach- und Wissensschicht

| Bereich | Bereits vorhandene Bausteine | Verbleibende Grenze |
|---|---|---|
| Sprachverarbeitung | Linguistic Intelligence, Grammatik, Satzstruktur, Eingabekorrektur, semantische Relationen und Sprachwissen | Qualität über repräsentative echte Dialogfälle und Sprachen hinweg weiter messen |
| Dialog | Cognitive Router, Natural Conversation, Dialogue Engine/Adaptation, Continuity und Clarification Continuity | Klassifikation und freie Antwortgenerierung benötigen derzeit einen konfigurierten Sprachmodell-Endpunkt |
| Gedächtnis | Gesprächs-/Kontextgedächtnis, Entity Resolution, User Memory und persistente Agent-Memory-Pfade | Datenisolation, Retention und mehrstufige Kontinuität vollständig per Rolle/Organisation und Live-Chat abnehmen |
| Reasoning/Antwortkontrolle | Reasoning Context/Intelligence/Validation, Answer Verification, Response Guard und Quality Control | Deterministische Prüfmodule sind keine Garantie allgemeiner korrekter Schlussfolgerung |
| Grundwissen | Versioniertes First-Party-Runtime-Wissenspaket mit 23 Konzepten aus mehreren Domänen sowie geprüfte Wissenskonzepte | bewusst nur Grundlagen; kein vollständiges Fachwissen und keine laufend aktuelle Faktenbasis |
| Wissenslernen | Quellen-/Rechteprüfung, Kandidatenpersistenz, Konfliktprüfung und Admin-Freigabe | Rechte, Herkunft, Aktualität und fachliche Abdeckung pro Konzept weiter prüfen |

### 13.4 Agent, Orchestrierung und Hintergrundausführung

- `messinho-agent-core.js` führt Goal Contract, Plan, Capability-Ausführung und Ergebnisvalidierung zusammen; die Ausführung ist auf höchstens 8 Sekunden begrenzt und unterstützt Stop-/Checkpoint-Callbacks.
- `messinho-autonomy.js` kann Ziele, Erfolgskriterien, Beobachtungen und JSON-sichere Checkpoints erzeugen. Das Modul selbst persistiert nicht; Speicherung erfolgt über aufrufende Server-/Datenbankfunktionen.
- `messinho-orchestrator.js` entdeckt Fähigkeiten, löst bekannte Abhängigkeiten auf und führt begrenzte Pläne aus. Die Auswahl nutzt weiterhin deterministische Keyword-/Legacy-Planregeln; sie ist noch kein frei lernender allgemeiner Planer.
- `messinho-background-worker.js` ist explizit opt-in, an die Render-STAGING-Service-ID und Supabase-Service-Credentials gebunden, verlangt Admin-Modus `developing`, nutzt eine Read-only-Allowlist und Lease-Token-gebundene Updates. Sieben gezielte Worker-Tests decken Gate, Resume, Lease, unsichere Aufgaben und Stop-Verhalten ab.
- Persistente Task-/Resume-Routen existieren. Ihre vollständige Authentifizierungs-, Rollen-, Organisations-, Tabellen- und RPC-Matrix ist noch nicht abgeschlossen. Ein aktivierter Worker oder autonome Live-Aufgaben werden nicht behauptet.

### 13.5 Sprachmodell- und externe Providerabhängigkeiten

- `messinho-model-runtime.js` ist die gemeinsame Inferenzschnittstelle. Sie unterstützt OpenAI-kompatible Chat-Completions-Endpunkte, Modell-Readiness, HTTPS-/Loopback-Regeln, Zeitlimits, Kontext- und Tokenbudgets sowie begrenzte Fehlerdiagnostik.
- `messinho-myki-engineer.js` nutzt inzwischen dieselbe Laufzeit; ein eigener direkter OpenAI-HTTP-Aufruf ist dort nicht mehr vorhanden.
- **Korrektur in diesem Audit:** `server.js` übergab dem Cognitive Router und den Natural-Conversation-Pfaden zuvor viermal implizit die OpenAI-Standard-URL und `gpt-4.1-mini`. Diese versteckte Rückfallstelle wurde in Commit `8c4f7eba105f315c90d9cbb80578d9580ce471af` entfernt. Die vier Gesprächsaufrufe lösen ihre Konfiguration nun ausschließlich über die gemeinsame Runtime auf. Ein Regressionstest wurde in Commit `34d5a45b2435b6248fc88f4ba57e461aa137dada` ergänzt.
- Die Runtime akzeptiert `OPENAI_*` nur noch als ausdrücklich vorhandene temporäre Legacy-Kompatibilitätskonfiguration. Ohne MESSINHO- oder explizite Legacy-Konfiguration wird kein Modellanbieter stillschweigend ausgewählt. Die Legacy-Kompatibilität ist Übergang, nicht Zielarchitektur.
- ASI-Recherche bleibt zusätzlich von Tavily als externem Suchdienst abhängig. Tavily ist eine Such-/Datenquelle, kein Sprachmodell. Spielersuche und Analyse dürfen ohne erreichbare Recherche- und Modellverbindung keine Ergebnisse vortäuschen.
- Der Modelltransport ist weiterhin OpenAI-kompatibel. Das ist ein API-Protokoll, kein Nachweis eines eigenen trainierten Sprachmodells. Ein eigener MESSINHO-Endpunkt mit selbst trainierten Gewichten existiert noch nicht.
- Die ASI-Discovery-Antwortmetadaten wurden von der fest codierten Bezeichnung `OpenAI` auf die neutrale gemeinsame Runtime-Bezeichnung umgestellt.

### 13.6 Eigenes Sprachmodell — Status getrennt vom Agenten

| Baustein | Status am Prüf-HEAD |
|---|---|
| From-scratch-Ziel / Verbot vortrainierter Basisgewichte | verbindlich dokumentiert |
| Machbarkeits- und Ressourcenplan | dokumentiert |
| Model Blueprint v0 | vorgeschlagen und dokumentiert |
| Eigener Tokenizer | nicht implementiert |
| Transformer-Modellcode | nicht implementiert |
| Random-Initialization-Training | nicht implementiert |
| rechtlich geprüfter Pilotkorpus | nicht vorhanden |
| Trainings-/Checkpoint-/Resume-Pipeline | nicht implementiert |
| eigene Modellgewichte | nicht vorhanden |
| Modell-Evaluation / Blind-Benchmark | Harness und synthetische Fälle vorhanden; kein eigenes Modell evaluiert |

Die alten Open-Weight-Kandidatenlisten und der frühere Vorschlag, ein vortrainiertes Modell als technische Basis zu verwenden, sind durch die verbindliche From-scratch-Entscheidung überholt. Kein vortrainierter Checkpoint darf als MESSINHO-Basis verwendet werden.

### 13.7 Noch offene Nachweise / nächste Reihenfolge

1. Regressionstest für die entfernten impliziten Provider-Fallbacks und vollständige CI für den neuen Branch-HEAD abwarten.
2. Aktuellen Provider-AST-Scan auf dem neuen HEAD ausführen und direkte/wrapped HTTP-Aufrufstellen getrennt von ausdrücklich erlaubten Legacy-Konfigurationsreferenzen berichten.
3. Alle MESSINHO-/ASI-HTTP-Routen und Hintergrundjobs nach Authentifizierung, Rollen, Organisation/Owner, Tabellen/RPC, Provider und Tests abbilden.
4. Supabase-Migrationsdateien mit tatsächlich angewandter STAGING-Migrationshistorie und Schema vergleichen; keine Migration aus diesem Audit heraus ausführen.
5. Authentifizierten STAGING-Chat-Smoke-Test (Hallo, Smalltalk, freie Frage, Folgefrage, Verlauf, Provider-Ausfall) durchführen. Ein CI-Build ersetzt diesen Test nicht.
6. Erst nach Abschluss dieser Bestandsprüfung die nächste bestehende Engine-Lücke schließen. Der From-scratch-Tokenizer bleibt danach ein eigener, dokumentierter Entwicklungsstrang; keine parallele Engine-Neuentwicklung.

**Sicherheits-/Betriebsgrenze:** Diese Inventur verändert weder Render noch Supabase. Keine Secrets, Modellgewichte, Trainingsdaten, Produktionsressourcen oder Benutzerdaten wurden gelesen, verändert oder bereitgestellt.


### 13.8 Route- und CI-Nachtrag — 28.11.2026

- Statische Auszählung in `backend/server.js`: **75 Express-API-Routendeklarationen**. Eine fehlende explizite Middleware in der Routendeklaration beweist keine fehlende Authentifizierung; mehrere Handler prüfen Sitzung, Rolle, Owner oder interne Identität im Handler. Die vollständige Route-für-Route-Matrix ist deshalb weiterhin offen und darf nicht aus einer Middleware-Zählung abgeleitet werden.
- CI für Branch-HEAD `285bc36b56aa742d64881012f24b29b5cbd88922`:
  - Node-Tests: **841 bestanden, 0 fehlgeschlagen** (Push-Run `46167293961`).
  - Backend-Syntax: **success** (Push-Run `46167293952`).
  - Staging-Branch-CI einschließlich Regression und Vite-Build: **success** (Push-Run `46167294028`).
  - Isolierte Engineering-Sandbox `46167293981`: beim letzten Statusabruf noch im Build des Compiler-Images; Kandidaten-Ausführung und STAGING-Evidence-Callback noch nicht abgeschlossen. Kein Sandbox-Erfolg behauptet.
- Der erste Testlauf schlug wegen einer veralteten Testannahme fehl: Ein bestehender Test suchte die Modell-URL-Konfiguration in `server.js`, obwohl diese korrekt in die gemeinsame Modellruntime gehört. Die Testprüfung wurde auf `messinho-model-runtime.js` umgestellt. Der nachfolgende Push-CI-Lauf ist grün.
- Die drei erfolgreichen CI-Jobs sind Build-/Code-Nachweise, kein authentifizierter Chat-Smoke-Test und kein Deployment-Nachweis.
- Branch-HEAD `285bc36b56aa742d64881012f24b29b5cbd88922` ist nicht als live auf STAGING bestätigt. Render Auto-Deploy bleibt deaktiviert; keine manuelle Bereitstellung erfolgte.
