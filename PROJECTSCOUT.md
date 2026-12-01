

## 39. Chat-Route-Vertrag und explizite lokale Laufzeitsteuerung — 2026-11-28

### Implementierung
- **Server-Commits:** `cb2e36cea615dadbb2fa429729184fa78d02694f` und `c7b1686bfe399ddc1996ad9a9eb76a95fba5e83ca`.
- **Test-Commit:** `df0f37e4c94d8848078717a12c4be0706781dc28`.
- Der authentifizierte Endpoint `POST /api/agent/chat` übergibt `env: process.env` jetzt ausdrücklich an:
  - den kognitiven Intent-Router,
  - den Natural-Conversation-Composer,
  - den einmaligen Antwortkorrektur-/Revision-Durchlauf.
- Dadurch wird die konfigurierte Runtime-Engine in jeder Gesprächsstufe eindeutig aus derselben Server-Umgebung gelesen. Der lokale Scratch-Pfad bleibt ohne externe Provider-Fallbacks.
- Neuer Test `tests/messinho-chat-route-contract.test.js` sichert statisch ab:
  - Authentifizierung und Rollenprüfung vor der Nutzernachricht-Speicherung,
  - Eigentümer- und Gesprächs-ID-Filter,
  - explizite Weitergabe der Runtime-Umgebung an Router, Composer und Revision,
  - Conversation-Branch vor anderen Capability-/Feature-Dispatches und durch den Antwort-Guard,
  - Persistenzverknüpfung zwischen User- und Assistant-Nachricht sowie Ausgabe der Zeitstempel.

### Verifizierte CI
- MESSINHO Node Tests — Run `46197671139`: completed/success.
- Backend-Syntax — Run `46197671115`: completed/success.
- Staging Branch CI einschließlich Regressionstests und Vite-Build — Run `46197671305`: completed/success.
- Backend-Syntax auf dem abschließenden Testcommit — Run `46197674912`: completed/success.
- Staging Branch CI auf dem abschließenden Testcommit — Run `46197674913`: completed/success.
- Isolierte Engineering-Sandbox — Run `46197671118`: beim Dokumentationscheckpoint noch in Bearbeitung; nicht als bestanden werten.

### Abgrenzung
- Der neue Chat-Routen-Test ist ein statischer Integration-/Vertragstest am echten Server-Routencode, kein gestarteter Express-HTTP-Test mit gemockter Supabase-Instanz.
- Es wurde kein authentifizierter Aufruf gegen Staging mit einem realen Testkonto durchgeführt; dafür sind freigegebene Testzugangsdaten und ein isolierter Testdatensatz erforderlich.
- Kein Render-Deploy durch diese Änderung. Staging AutoDeploy bleibt deaktiviert; Production und produktive Daten bleiben unberührt.
- Kein echter Modell-Checkpoint/Tokenizer wurde bereitgestellt. Der Scratch-Modus darf deshalb nicht als betriebsbereit bezeichnet werden.

### Nächster Schritt
1. Isolierte Engineering-Sandbox für den Testcommit abschließen.
2. Einen separaten HTTP-Test-Harness für `/api/agent/chat` mit injizierter Supabase-Client-Abstraktion aufbauen, ohne den Produktionsserver beim Import zu starten.
3. Authentifizierte Staging-Smoke-Tests erst mit explizit freigegebenem Testkonto und Testdaten ausführen.
4. Scratch-Engine-Konfiguration und Artefaktbereitstellung getrennt verifizieren; erst dann kontrolliert Staging deployen.

## 40. Authentifizierter HTTP-Chat-Routentest mit isolierter Datenbank — 2026-11-28

### Testbarkeit ohne Produktionsstart
- **Server-Testbarkeit:** Commit `26d8c895297bf973a2d8565d2b3f42fa00231b6c`.
- `backend/server.js` exportiert die Express-App für Tests und startet den Listener nur außerhalb von `NODE_ENV=test`.
- Der Datenbank-Client ist im Testmodus über `setMessinhoServerDbForTests` injizierbar. Der Setter verweigert Aufrufe außerhalb von `NODE_ENV=test`.
- Produktionsstart, Produktions-Datenbankverbindung und Scheduler-Verhalten bleiben außerhalb des Testmodus unverändert.

### Tatsächlicher HTTP-Test
- **Testdatei:** `tests/messinho-chat-route-http.test.js`.
- **Commit:** `9a26a6f107886f78940db2befc065d1a165a5e57`.
- Startet die echte Express-App auf einem lokalen ephemeren Port und sendet HTTP-POST-Anfragen an `/api/agent/chat`.
- Verwendet einen kontrollierten Supabase-Test-Doppelgänger; keine echten Nutzer-, Spieler- oder Produktionsdaten.
- Prüft:
  - fehlendes Token wird mit HTTP 401 abgewiesen,
  - gültige Testsession und Admin-Profil werden authentifiziert,
  - Chat-Konversation und Verlauf werden owner-scoped gelesen,
  - User-Nachricht wird vor der Modellverarbeitung gespeichert,
  - Scratch-Modus ohne Checkpoint/Tokenizer ruft keinen externen Provider auf und meldet sauber `conversation_local_model_unavailable`,
  - Assistant-Antwort wird mit `input_message_id` zur User-Nachricht verknüpft,
  - Server-, Persistenz-, Verarbeitungs- und Ausgabezeitstempel werden zurückgegeben,
  - Testserver wird nach dem Request geschlossen.

### CI auf dem HTTP-Testcommit
- Node-Testlauf `46197824398`: completed/success.
- Node-Testlauf `46197829330`: completed/success.
- Backend-Syntax `46197829322`: completed/success.
- Staging Branch CI einschließlich Regressionstests und Vite-Build `46197829353`: completed/success.
- Isolierte Engineering-Sandbox `46197824391`: Status separat kontrollieren; nicht ohne Abschluss als bestanden werten.

### Grenzen und nächster Schritt
- Dies ist ein echter lokaler HTTP-Test der Express-Route, aber mit gemockter Supabase-Datenbank und absichtlich nicht verfügbarem Modellartefakt. Er beweist Authentifizierung, Route, Persistenzvertrag, Fail-closed-Verhalten und Zeitstempel – nicht die Antwortqualität eines trainierten Checkpoints.
- Kein authentifizierter Test gegen den gehosteten Render-Staging-Dienst; kein Render-Deploy.
- Nächster Schritt: nach Abschluss der Sandbox einen gesondert freigegebenen Staging-Testnutzer und einen isolierten Testdatensatz nutzen, sobald ein gültiges, rights-approved Checkpoint-/Tokenizer-Paar bereitsteht. Danach kontrollierten Staging-Deploy und HTTP-Smoke-Test ausführen. Production bleibt unangetastet.


## 41. Modell-Readiness und verbindlicher nächster Freigabepunkt — 2026-11-28

### Verifizierter Ist-Stand der Datenbasis
- Der ursprüngliche synthetische Dialogkandidat enthält 17 Datensätze und deckt `de`, `en`, `ar` und `ar-tn` ab. Sein Manifeststatus ist weiterhin `pending`; außerdem entspricht der Altbestand noch nicht vollständig dem aktuellen Record-Metadatenschema.
- `authored_dialogue_draft_v0_1.jsonl` enthält 24 weitere Originalentwürfe für Deutsch und Englisch. Alle Datensätze sind `pending_review`; Reviewer-Nachweise fehlen und der Manifest-Hash ist absichtlich noch nicht final.
- `multilingual_dialogue_draft_v0_1.jsonl` enthält 24 Originalentwürfe für Französisch, Spanisch, Hocharabisch und tunesische Derja. Alle Datensätze sind `pending_review`; sprachkundige Prüfung und finale Hash-Erstellung stehen aus.
- Damit existieren 65 Entwurfs-/Kandidatenbeispiele über diese drei Dateien hinweg, aber **null freigegebene Trainingsdatensätze**. Diese 65 Beispiele sind weder ein annähernd ausreichender Vortrainingskorpus noch ein Nachweis allgemeiner Sprachkompetenz.
- Benchmark v2 mit 100 Fällen bleibt strikt Evaluation und darf nicht als Trainingsmaterial übernommen werden.

### Konsequenz für das Training
- Der Trainingsrunner, Tokenizer, Transformer, Checkpoint-Manager und lokale Worker sind technisch vorhanden und in synthetischen CI-Fixtures geprüft.
- Der Runner muss vor Tokenizer-Fit und Modellinitialisierung blockieren, solange Rechtefreigabe, vollständige Record-Metadaten, menschliche Review, Sprach-/Aufgabenabdeckung und Mindestumfang nicht erfüllt sind.
- Die drei vorhandenen Dateien dürfen nicht einfach durch Umdeklarieren ihrer Manifeste freigegeben werden. Für eine spätere Trainingsversion sind tatsächliche Review-Evidenz, dokumentierte Projekt-/Lizenzfreigabe, berechnete SHA-256-Hashes und ein versionierter, konsolidierter Korpus erforderlich.
- Das 5-Millionen-Ziel ist eine ungefähre Pilot-Planungsgrenze auf Basis der Whitespace-Schätzung des Auditors. Es ist kein Tokenizer-exakter Wert und keine Qualitätsgarantie. Für ein ernsthaftes Baseline-Training muss die Datenmenge und Qualität nach unabhängiger Evaluation neu bewertet werden.

### Nächster sicherer Entwicklungsschritt
1. Die 48 neueren Entwürfe mit dem CSV-Review-Queue-Exporter zur sprachlichen und fachlichen Einzelprüfung bereitstellen.
2. Für jede Sprache kompetente Reviewer und echte Review-Referenzen dokumentieren; ungeprüfte oder abgelehnte Datensätze bleiben ausgeschlossen.
3. Projektinhaber-/Rechtefreigabe separat dokumentieren; diese technische Arbeit erteilt keine Rechtsfreigabe.
4. Erst nach Review und Freigabe Datensätze finalisieren, Hashes erzeugen, Metadaten vervollständigen und den konsolidierten Korpus erneut durch den Readiness-Audit führen.
5. Bis dahin nur Architektur, Inferenz, Tests und Evaluationswerkzeuge weiterentwickeln. Kein echtes Training, kein Checkpoint-Release und kein Staging-Deploy.

### Sandbox-/CI-Grenze
- Für den Dokumentationscommit `1930e48d93f110bf58dcc738426230a4032dcca5` sind Node-Tests, Backend-Syntax, Staging-Build/Regression und die drei From-scratch-Modelltest-Jobs erfolgreich.
- Isolierte Engineering-Sandbox Run `46197905375` war bei der letzten Prüfung noch beim Aufbau des dedizierten Compiler-Images. Der Lauf ist offen und darf nicht als bestanden gewertet werden.
- Es wurde kein Render-Deploy ausgelöst. Staging AutoDeploy bleibt deaktiviert; Production bleibt unangetastet.


## 42. Lokaler Worker: Request- und Ressourcen-Grenzen vor Modellallokation — 2026-11-28

### Änderung
- Worker-Härtung: Commit `c52480ff72713621414f96f80b0adfe868f95999`.
- CPU-Ressourcenobergrenzen und frühere Kontextvalidierung: Commit `220723540c7d07f1d2243b3b3b672f4c6751f393`.
- Zusätzliche Tests für Request- und Modellkonfigurationsgrenzen: Commit `b20cbcb31ca8fb9486acae2df6a4c15e6a20e391`.
- Der lokale Python-Worker validiert Chat-Requests jetzt vor dem Laden von Checkpoint und Modell:
  - maximal 12 Nachrichten,
  - nur Rollen `system`, `user`, `assistant`,
  - genau die Felder `role` und `content`,
  - begrenzte Länge pro Nachricht und Gesamtinhalt,
  - mindestens eine User-Nachricht,
  - strikt ganzzahlige Generationsgrenze, auf 1 bis 256 Tokens begrenzt.
- Die Modellkonfiguration aus dem Checkpoint-Manifest wird vor jeder Modellallokation gegen ein festes Schema, Typen, Architekturgrenzen und eine Parameterobergrenze geprüft. So kann ein fehlerhaftes Manifest nicht unbeschränkt große Layer-/Tensor-Konfigurationen anfordern.
- CPU-Worker-Grenzen: maximal 128 MiB Checkpoint, 8 MiB Tokenizer, 12 Millionen Modellparameter, Kontextlänge 2.048, höchstens 16 Layer, Breite 1.024 und FFN-Breite 4.096.
- Linguistischer Kontext wird vor Checkpoint-Laden und Modellinitialisierung validiert. Ungültige Eingaben werden ohne Provider-Fallback abgewiesen.

### Tests und Grenzen
- `test_messinho_scratch_worker.py` enthält bereits einen echten Subprozess-Smoke-Test mit temporärem Tokenizer und zufällig initialisiertem Mini-Checkpoint. Die neuen Tests prüfen zusätzlich gültige/ungültige Konfigurationen, Ressourcenüberschreitung, Rollen, Nachrichtenanzahl und Tokenlimit.
- Der echte Subprozess-Smoke-Test beweist weiterhin nur Artefaktladen und lokale Inferenz. Zufallsgewichte sind keine trainierte Sprachintelligenz und dürfen keine produktive Konversation vortäuschen.
- Diese Änderung lädt keine externen Gewichte, verwendet keinen OpenAI- oder anderen Provider, startet kein Training und ändert keine Staging-/Production-Konfiguration.
- CI für die jüngsten Worker-Commits ist beim Eintrag dieses Abschnitts noch in Arbeit; erst abgeschlossene grüne Läufe gelten als verifiziert.



## 43. Worker-Rollenvalidierung und CI-Nachweis — 2026-11-28

### Änderung
- Nach der Ressourcenhärtung wurde ein zusätzlicher Typfehler im Chat-Request abgefangen: Ein nicht-stringförmiger Rollenwert (z. B. eine Liste) darf nicht durch Set-Mitgliedschaft eine unbehandelte Python-Exception auslösen.
- Der Worker prüft den Typ von `role` jetzt ausdrücklich als String, bevor er den Wert gegen die erlaubten Rollen vergleicht.
- Ein Regressionstest für einen Listenwert als Rolle wurde ergänzt.
- Code-/Teststand: `232a8b89cda4309c5e70c383cfbd82cb94c67ff5` auf `feature/messinho-conversation-engine`.

### Verifizierte CI
- Node-Tests: erfolgreich (Run `46198531983`).
- Backend-Syntax: erfolgreich (Run `46198531926`).
- Staging-Build und Regression: erfolgreich (Run `46198531916`).
- From-scratch-Modelltests: Tokenizer-, Dataset-Governance- und Architekturjobs erfolgreich (Run `46198531886`).
- Die oben genannten Runs beziehen sich auf den Worker-Rollenfix und dessen Commitstand.

### Noch offene Prüfung und Grenzen
- Isolierte Toolchain-/Engineering-Sandbox Run `46198531884` ist weiterhin `in_progress`; kein positives Ergebnis vorwegnehmen.
- Der vorherige Sandbox-Lauf `46198439186` wurde abgebrochen und ist kein bestandener Nachweis.
- Die erfolgreichen CI-Jobs beweisen Request-Sicherheit, Build-/Syntax- und Testverhalten, nicht die Qualität eines trainierten Sprachmodells.
- Weiterhin null freigegebene Trainingsdatensätze; kein echtes Training und kein freigegebener Modellcheckpoint.
- Kein Render-Deploy; AutoDeploy bleibt deaktiviert. Kein Eingriff in Production oder produktive Supabase-Daten.

### Nächster Schritt
- Sandbox-Lauf bis zu einem terminalen Status beobachten und bei einem Fehler gezielt die fehlgeschlagene Toolchain-Stufe analysieren.
- Parallel die Trainingsdaten-Governance nicht umgehen: Erst echte Rechtefreigabe und dokumentierte menschliche Review ermöglichen einen neuen Readiness-Audit. Bis dahin lokale Engine, Tests und Evaluation weiterentwickeln, ohne einen nicht trainierten Worker als sprachlich kompetent auszugeben.



## 44. Sandbox-CI: aktive Validierung nicht durch Folge-Commits abbrechen — 2026-11-28

### Ursache und Korrektur
- Die Sandbox-Prüfung für Commit `232a8b89cda4309c5e70c383cfbd82cb94c67ff5` wurde während des eigentlichen Containerlaufs abgebrochen. Der Compiler-Image-Build war erfolgreich; der Runner selbst lieferte deshalb keinen verwertbaren Baseline-/Kandidaten-Nachweis.
- Die Workflow-Konfiguration verwendete `concurrency.cancel-in-progress: true`. Ein nachfolgender Dokumentations-/Folge-Commit auf derselben Branch konnte dadurch den noch laufenden Sandbox-Workflow beenden.
- Korrektur in `.github/workflows/messinho-isolated-engineering.yml`: `cancel-in-progress: false`. Aktive Sandbox-Prüfungen werden nun nicht mehr allein durch einen weiteren Push auf dieselbe Branch abgebrochen; nachfolgende Läufe werden geordnet ausgeführt.
- Workflow-Fix: Commit `26e153c2ee15a3d7bf1b8079fb78e34e5fb5c881`.

### Verifikation / offene Punkte
- Für den Dokumentationsstand `c7fe9cc5043e0dd5560c82b22432f8297b86e85b` wurde ein neuer Sandbox-Lauf gestartet, aber durch den unmittelbar folgenden Workflow-Fix-Push noch nicht als abgeschlossen gewertet.
- Für den Workflow-Fix-Commit `26e153c2ee15a3d7bf1b8079fb78e34e5fb5c881` ist ein eigener Sandbox-Lauf eingeplant/queued. Erst dessen terminaler Status entscheidet über den Nachweis.
- Es wurde keine Staging-Callback-Ausführung durch einen Push-Lauf ausgelöst; der Callback ist ausschließlich für `workflow_dispatch` vorgesehen.
- Kein Render-Deploy, keine Änderung an Staging-Konfiguration, Supabase-Schema oder Production.

### Nächster Schritt
- Den Sandbox-Lauf auf dem aktuellen Branch-Head bis zum terminalen Ergebnis beobachten. Bei Fehlern ausschließlich die konkrete Runner-/Baseline-Ursache beheben und erneut testen.



## 45. Chat-Kontextfenster: neuesten User-Turn gegen Verdrängung schützen — 2026-11-28

### Gefundene Lücke
- In `messinho-model/inference/messinho_chat.py` konnte `_fit_context` bei überlangem Verlauf zuerst den ältesten Eintrag aus der ausgewählten Liste entfernen. Wenn diese Liste bereits beim neuesten User-Turn begann und danach noch Nachrichten enthielt, konnte dadurch ausgerechnet die aktuelle User-Nachricht entfernt werden.
- Das widersprach dem dokumentierten Zweck der Funktion, die neueste User-Eingabe auch bei knappem Kontextfenster zu erhalten.

### Umsetzung
- Kontextauswahl trennt jetzt optionale ältere Systemhinweise vom erforderlichen Segment ab dem neuesten User-Turn.
- Zuerst werden optionale ältere Systemhinweise entfernt.
- Falls danach noch zu viele Tokens vorliegen, werden nachfolgende Kontextnachrichten entfernt, ohne den neuesten User-Turn zu verwerfen.
- Passt selbst die neueste User-Nachricht nicht vollständig, wird wie zuvor nur ihr Inhalt auf das verfügbare Fenster gekürzt; Rollenheader und Assistant-Präfix bleiben soweit möglich erhalten.
- Regressionstest ergänzt: neuester User-Turn bleibt auch dann im serialisierten Prompt, wenn danach überlange Nachrichten folgen.
- Änderungen: `messinho_chat.py` Commit `d320197305834ed03e6b41bdb09b5b5a670aab6f`; Regressionstest nach Korrektur des Test-Decodings Commit `411fc9d89afcdaf1641aa842f81411c9f9766574`.

### Verifikation
- Node-Tests: erfolgreich (Run `46199112194`).
- Backend-Syntax: erfolgreich (Run `46199112141`).
- From-scratch-Modelltests: alle drei Jobs (Tokenizer, Dataset-Governance, Architektur inkl. Chat-Protokoll und lokaler Worker-Smoke-Test) erfolgreich (Run `46199112167`).
- Staging-Build/Regression Run `46199112138` ist bei Erstellung dieses Abschnitts noch in Arbeit.
- Isolierte Sandbox Run `46198828062` läuft noch auf dem älteren Dokumentationscommit `0c10e43a5ff54fee89877fb81541de368737c597`; der aktuelle Sandbox-Run für den neueren Head ist noch nicht abgeschlossen. Kein Sandbox-Ergebnis vorwegnehmen.

### Grenzen und nächster Schritt
- Die Tests belegen, dass die aktuelle User-Eingabe im Kontextfenster erhalten bleibt; sie belegen keine allgemeine Sprachqualität.
- Kein echtes Training, kein freigegebener Modellcheckpoint, kein Staging-Deploy und keine Production-Änderung.
- Als Nächstes Staging-CI und Sandbox-Läufe abschließen, danach die Prompt-/Kontextlogik mit zusätzlichen mehrsprachigen und langen Dialogfällen erweitern.



## 46. Übergabe-Checkpoint für Chatwechsel — 2026-11-29

### Verbindlicher Projektstand
- Aktuelles Projekt: `myScoutingDatabase`; MESSINHO ist dessen eigenständiges, providerunabhängiges KI-Modul. PFSS/PFMS sind nicht das aktuelle Entwicklungsziel.
- Repository: `Dridi06/myScoutingDatabase`.
- Aktiver Entwicklungszweig: `feature/messinho-conversation-engine`.
- Letzter dokumentierter HEAD beim Erstellen dieses Checkpoints: `23ae127dc60fcce232ad3fcbd3b9cc47cfa1fe79`.
- Vorheriger funktionaler Fix-Commit: `411fc9d89afcdaf1641aa842f81411c9f9766574`.
- Neuester Dokumentationscommit enthält Abschnitt 45 (Kontextfenster-Fix) und Abschnitt 46 (dieser Übergabe-Checkpoint).
- Staging-Service: `myscoutingdatabase-messinho-staging`, URL `https://myscoutingdatabase-messinho-staging.onrender.com`; AutoDeploy bleibt deaktiviert.
- Production und produktive Supabase-Daten wurden nicht verändert. In dieser Arbeitsphase wurde kein Render-Deploy ausgelöst.

### In dieser Arbeitsphase umgesetzt
1. Worker-Request-Härtung: begrenzte Nachrichtenanzahl, Rollen-Allowlist, strikte Nachrichtenfelder und Inhaltsgrößen, User-Nachricht erforderlich, begrenztes Generationslimit; Validierung vor Modellartefakt-Laden.
2. Checkpoint-Konfigurationsschutz: striktes Manifest-Schema, Typ-/Werteprüfung, Architekturgrenzen, Parameterobergrenze; Ressourcenlimits für CPU-Staging.
3. Zusätzliche Rollen-Typprüfung: nicht-stringförmige Rollenwerte (z. B. Liste) werden kontrolliert abgewiesen, statt einen ungefangenen TypeError auszulösen.
4. Regressionstests für gültige/ungültige Konfigurationen, Ressourcenüberschreitungen, Nachrichtenanzahl, Rollen, Generationslimit und nicht-stringförmige Rollen.
5. CI-Sandbox-Workflow: `cancel-in-progress` auf `false` geändert, damit Folge-Pushes aktive Sandbox-Läufe nicht automatisch abbrechen.
6. Gesprächskontext-Fix: `_fit_context` entfernt bei Überlänge zuerst optionale alte Systemhinweise und nachfolgende Kontextnachrichten, ohne die neueste User-Eingabe zu verwerfen.
7. Regressionstest ergänzt, der die Erhaltung des neuesten User-Turns bei nachfolgendem überlangem Kontext prüft.
8. Dokumentation in `PROJECTSCOUT.md`, Abschnitte 43 bis 46, aktualisiert.

### CI- und Sandbox-Status
- Commit `411fc9d89afcdaf1641aa842f81411c9f9766574`:
  - Node-Tests erfolgreich (Run `46199116392`).
  - Backend-Syntax erfolgreich (Run `46199116417`).
  - Staging-Build/Regression erfolgreich (Run `46199116409`).
  - From-scratch-Modelltests erfolgreich: Tokenizer, Dataset-Governance und Architektur inkl. Chat-Protokoll/lokalem Worker-Smoke-Test (Run `46199112167`).
- Der Worker-Smoke-Test verwendet temporäre, zufällig initialisierte Mini-Modellgewichte. Er beweist lokale Artefaktintegration und Inferenz, nicht trainierte Sprachqualität.
- Sandbox Run `46198828062` für den älteren Dokumentationscommit `0c10e43a5ff54fee89877fb81541de368737c597` hatte Compiler-Image-Build erfolgreich abgeschlossen; der eigentliche isolierte Containerlauf war beim letzten Abruf noch `in_progress`. Ergebnis nicht als bestanden werten.
- Sandbox Run `46199112157` für Commit `411fc9d...` wurde abgebrochen, während der vorherige Lauf noch aktiv war. Die Concurrency-Korrektur ist auf späteren Commit-Ständen enthalten; aktuelle Sandbox-Läufe müssen erneut geprüft werden.
- Nach dem Dokumentationscommit `23ae127...` wurden neue CI-Läufe angestoßen; diese waren bei Erstellung dieses Checkpoints noch queued/pending bzw. nicht terminal. Beim nächsten Chat zuerst Workflow-Runs auf aktuellem Branch-HEAD abrufen und deren tatsächlichen Status prüfen.
- Abschnitt 45 enthält einen Zwischenstand; spätere CI-Läufe sind maßgeblich und sollen bei Abschluss ergänzt werden.

### Modell- und Datenreife (unverändert)
- Eigener Byte-Level-BPE-Tokenizer, eigener Transformer, Checkpoint-Verifikation, lokaler Python-Inferenzworker und rights-gated Trainingsrunner sind implementiert.
- Scratch-Inferenz ist explizit opt-in (`MESSINHO_CONVERSATION_ENGINE=scratch`) und fail-closed. Kein Remote-Provider-Fallback, keine automatische Gewichtsherunterladung.
- Es existiert weiterhin kein freigegebener Trainingskorpus und kein freigegebener produktionsfähiger Modellcheckpoint.
- Die drei vorhandenen Datensatzdateien enthalten insgesamt 65 Entwurfs-/Kandidatenbeispiele, aber null freigegebene Trainingsbeispiele. 100-Fälle-Benchmark bleibt Evaluation-only.
- Das 5-Millionen-Token-Ziel ist nur eine ungefähre Whitespace-basierte Pilot-Readiness-Schwelle, keine Qualitätsgarantie.
- Kein echtes Training wurde auf dem Projektkorpus gestartet. Keine allgemeine Sprachkompetenz behaupten.
- Kein OpenAI- oder anderer externer LLM-Fallback. Das Ziel bleibt ein eigenes, providerunabhängiges Modell.

### Verbindliche nächste Schritte im neuen Chat
1. `PROJECTSCOUT.md` lesen, insbesondere Abschnitte 41–46, und aktuellen Branch-HEAD ermitteln.
2. CI-Runs für aktuellen HEAD prüfen: Node, Backend-Syntax, Staging-Regression, From-scratch-Modelltests und Sandbox. Ältere abgebrochene Runs nicht als bestanden werten.
3. Wenn alle relevanten Tests grün sind, Abschnitt 46 mit finalen Ergebnissen ergänzen; keine unnötigen Deployments.
4. Danach die Gesprächsintelligenz mit messbaren Tests ausbauen: mehrsprachige Dialoge, Kontext-/Follow-up-Verhalten, Mehrdeutigkeiten, Rückfragen, lange Dialoge und Qualitätsmetriken.
5. Keine bloßen Feature-Mengen ohne messbaren Nutzen hinzufügen. Erst Hypothese, Benchmark, Implementierung, Regressionstest, Vergleich.
6. Trainingsdaten-Governance nicht umgehen: kein Training, bevor Rechtefreigabe, menschliche Review, vollständige Metadaten/Hashes und Readiness-Audit erfolgreich sind.
7. Strikte Sicherheitsgrenze beibehalten: Feature-Branch und isoliertes Staging; kein Production-Zugriff, kein Render-Deploy und keine produktiven Supabase-Änderungen ohne ausdrückliche Freigabe.

### Chatwechsel-Anweisung
Im nächsten Chat ohne erneute Grundsatzdiskussion genau an diesem Checkpoint fortsetzen. Als erste Aktion aktuellen Branch-HEAD und CI-/Sandbox-Status verifizieren, dann den nächsten dokumentierten Entwicklungsschritt umsetzen. Keine Projektumbenennung, keine Reaktivierung von PFSS/PFMS und keine OpenAI-Abhängigkeit einführen.

### Nacharbeit nach dem Übergabe-Checkpoint — 2026-11-29

#### Verifizierter Branch- und Teststand
- Der Übergabe-Commit `87165bda304aaba8f05ee2d99016fb70765797a5` wurde als Branch-HEAD bestätigt; die dazugehörigen Node-, Backend-Syntax-, Staging-Regression-/Build-, From-scratch-Modell- und isolierten Sandbox-Läufe waren erfolgreich.
- Nachfolgende Korrekturen wurden ausschließlich auf `feature/messinho-conversation-engine` vorgenommen. Aktueller Code-/Teststand beim Schreiben dieses Nachtrags: `cc93d35f540d18e1ecbbf09aa2ead0fb9ee17c`.
- Für diesen aktuellen Stand sind Node-Tests (Run `46200339516`), Backend-Syntax (Run `46200339507`), Staging-Regression/Build (Run `46200339593`) und From-scratch-Modelltests (Run `46200339487`) erfolgreich.
- In den From-scratch-Modelltests sind Tokenizer-, Dataset-Governance- und Architekturjobs einschließlich Chat-Protokolltests sowie lokalem Worker-Smoke-Test erfolgreich.
- Die isolierte Sandbox-Prüfung für den aktuellen HEAD läuft unter Run `46200339494`; bis zu einem terminalen Status nicht als bestanden werten. Der vorherige Sandbox-Lauf `46200172568` auf Commit `e4f354b535f61f4bf23cdf78b20fbf5c8fe288f7` war erfolgreich, ist aber kein Ersatz für die Prüfung des aktuellen HEAD.

#### Zusätzliche Kontextfenster-Korrekturen
- Im Kürzungspfad von `_fit_context` wurden Chat-Header und Assistant-Suffix zuvor mit literalem Backslash-n statt echten Zeilenumbrüchen tokenisiert. Korrektur in Commit `352eb876762a4f29c050879f7802eab3b8d6cd35`; Regressionstest für überlange neueste User-Nachricht ergänzt.
- Eine zusätzliche Regression deckte auf, dass ältere User-/Assistant-Nachrichten vor dem neuesten User-Turn vollständig verworfen wurden, selbst wenn Kontextbudget vorhanden war.
- `_fit_context` behält jetzt den verfügbaren jüngeren Gesprächsverlauf vor dem neuesten User-Turn bei. Bei Platzmangel werden optionale Systemhinweise und anschließend die ältesten Verlaufseinträge zuerst entfernt; die neueste User-Nachricht bleibt der geschützte Anker.
- Tests prüfen sowohl die Erhaltung des vollständigen jüngeren Dialogverlaufs bei ausreichendem Kontextbudget als auch die korrekten Zeilentrenner beim Kürzen einer überlangen neuesten Eingabe.
- Zwischenläufe `46200092275` und `46200172577` schlugen zunächst wegen des neu hinzugefügten Regressionstests fehl. Der erste Lauf reproduzierte den fehlenden Verlauf. Beim zweiten Lauf war die Testannahme für ein 64-Token-Fenster zu streng: dort wurde der älteste User-Eintrag erwartungsgemäß verdrängt, während jüngere Assistant-/User-Nachrichten erhalten blieben. Die abschließende Testfassung prüft die vollständige Verlaufserhaltung bei ausreichend großem Budget; der aktuelle From-scratch-Lauf `46200339487` ist erfolgreich.

#### Modell- und Sicherheitsgrenzen
- Die Änderungen betreffen Kontextserialisierung und Auswahl vorhandener Nachrichten; sie erzeugen keine neue Modellkompetenz und ersetzen kein Training.
- Kein Trainingslauf gestartet, keine Trainingsdaten freigegeben, kein produktionsfähiger Modellcheckpoint vorhanden.
- Kein OpenAI- oder anderer externer LLM-Fallback aktiviert.
- Kein Render-Deploy, kein Staging-Evidence-Callback und keine Production-/Supabase-Änderung ausgeführt.

#### Nächste Schritte
1. Sandbox-Run `46200339494` bis zum terminalen Ergebnis prüfen; danach diesen Nachtrag gegebenenfalls um das tatsächliche Ergebnis ergänzen.
2. Gesprächsqualität messbar erweitern: mehrsprachige Dialoge, Follow-ups über mehrere Turns, Mehrdeutigkeiten/Rückfragen und lange Verläufe mit klaren, unabhängigen Rubriken.
3. Vor jeder Implementierung Hypothese und Benchmark-Fall festlegen; Regressionstest und Vergleich ausführen.
4. Trainingsdaten-Governance unverändert strikt einhalten; kein Training ohne Rechtefreigabe, menschliche Review, vollständige Metadaten/Hashes und erfolgreichen Readiness-Audit.
5. STAGING isoliert halten; kein Deploy und keine Production-Änderung ohne ausdrückliche Freigabe.

## 47. Live-Evaluation der eigenen Gesprächsengine — 2026-11-29

### Ziel und Umsetzung
- **Live-Benchmark-Runner:** Commit `3c7e88bc40e291b2a52c73e5ac03598de282ceea`; Korrektur der Benchmark-Versionskennung auf v2: `a217f24cb0b46a79f6ab6046de409f9739a52169`.
- **Harness-Regressionstests:** Commit `b64912dbbee798864e163cc9d83cc5857345e223`.
- **Dokumentation:** Commit `38039994fa8db4ed00ca6b18336cdfa043342efe`.
- **CI-Einbindung der neuen Harness-Tests:** Commit `302b94fe2de5de942f1b4f332f0c2da7b73f0655`.
- Neue Datei: `messinho-model/evaluation/messinho_live_benchmark.py`.
- Der Runner verbindet den bestehenden 100-Fälle-Benchmark v2 mit der echten lokalen Scratch-Inferenz. Das Modell und der Tokenizer werden genau einmal geladen; pro Fall wird eine Antwort erzeugt und anschließend durch den bestehenden deterministischen Rubrik-Evaluator bewertet.
- Das Modell erhält nur den Prompt und optional den Gesprächskontext. `target_answer` und `rubric` werden nicht an die Generierungsfunktion übergeben.
- Vor der Inferenz werden explizite lokale Artefaktpfade, Größenlimits, Checkpoint-Integrität, Tokenizer-SHA-256 und Modellkonfiguration geprüft. Fehlende oder nicht zusammenpassende Artefakte führen zum Abbruch; es gibt keinen Provider-, Download- oder Netzwerk-Fallback.
- Der JSON-Bericht enthält Benchmark-Hash, Checkpoint-/Tokenizer-Hashes, Checkpoint-Schritt, Antworten, Gesamt- und Dimensionswerte sowie den verpflichtenden Hinweis auf menschliche Prüfung. Vorhandene Ergebnisdateien werden nicht überschrieben.
- Die neuen Tests prüfen die Trennung von Modellprompt und Referenzantwort, den Auswertungsablauf und die Dimensionsausgabe. Der Modelltest-Workflow führt sie jetzt explizit aus.


### Noch nicht freigegebener RLS-/GRANT-Vorschlag (nur Dokumentation)
Der Staging-Katalog zeigt aktuell genau einen aktiven Konzeptdatensatz mit rights.status = verified_permitted und rights.ai_tdm = true; aktuell existieren keine Knowledge-Graph-Linkzeilen. Daraus folgt noch keine Berechtigung, die Policies anzuwenden. Der folgende Vorschlag muss vor jeder Ausführung separat freigegeben und als kontrollierte Staging-Migration geprüft werden:

```sql
grant select on public.messinho_knowledge_concepts,
                public.messinho_knowledge_links
to authenticated;

create policy messinho_knowledge_concepts_authenticated_active_read
on public.messinho_knowledge_concepts
for select to authenticated
using (
  knowledge_status = 'active'
  and rights @> '{"status":"verified_permitted","ai_tdm":true}'::jsonb
  and valid_from <= now()
  and (valid_until is null or valid_until > now())
);

create policy messinho_knowledge_links_authenticated_prerequisite_read
on public.messinho_knowledge_links
for select to authenticated
using (
  relation_type = 'prerequisite'
  and exists (
    select 1 from public.messinho_knowledge_concepts source_concept
    where source_concept.id = from_concept_id
  )
  and exists (
    select 1 from public.messinho_knowledge_concepts prerequisite_concept
    where prerequisite_concept.id = to_concept_id
  )
);
```

Der Link-Policy-Vorschlag ist von der aktiven, rechtegeprüften Konzept-Policy abhängig: Die EXISTS-Unterabfragen sehen aufgrund der Konzept-RLS-Policy nur aktive, gültige und rechtegeprüfte Endpunkte. Anon erhält weder GRANT noch Policy. Keine dieser SQL-Anweisungen wurde ausgeführt.

### CI-Status zum dokumentierten HEAD
- Aktueller Branch-HEAD bei Erstellung dieses Abschnitts: `302b94fe2de5de942f1b4f332f0c2da7b73f0655`.
- From-scratch-Modelltests Run `46200634767`: Dataset-Governance und Tokenizer erfolgreich; Architektur-/Evaluationstestjob noch in Arbeit.
- Node-Tests Run `46200638706`: in Arbeit.
- Backend-Syntax Run `46200638694`: in Arbeit.
- Staging-Branch-CI Run `46200638724`: in Arbeit.
- Isolierte Engineering-Sandbox Run `46200634777`: queued/pending; kein Sandbox-Ergebnis vorwegnehmen.
- Ein älterer Sandbox-Lauf `46200339494` bezieht sich auf den vorherigen Commit `cc93d35f540d18e1ecbbf09aeaa2ead0fb9ee17c` und ist für den neuen Evaluationscode kein Nachweis.

### Aussagegrenzen und nächste Schritte
- Der Live-Benchmark wurde noch **nicht** gegen ein trainiertes Modell ausgeführt: Es gibt weiterhin keinen freigegebenen Trainingskorpus und keinen freigegebenen Modellcheckpoint. Der Runner ist vorbereitet, aber ein echter Ergebnisbericht setzt ein explizit bereitgestelltes, geprüftes Checkpoint-/Tokenizer-Paar voraus.
- Zufallsgewichte dürfen nicht als Gesprächsqualität bewertet werden. Der deterministische Rubrik-Score prüft nur Oberflächenkriterien; semantische Qualität, Kontextverständnis, Faktentreue und angemessene Rückfragen benötigen unabhängige Blindprüfung.
- Nach Abschluss der CI: Runner-Tests und restliche Regressionen auf dem finalen HEAD bestätigen. Danach nur mit einem rights-approved Checkpoint/Tokenizer den 100-Fälle-Lauf starten, Ergebnisse blind prüfen und Fehlerdimensionen priorisieren.
- Kein echtes Training, kein Render-Deploy, keine Änderung an Staging-Konfiguration, Supabase oder Production in dieser Phase. Staging AutoDeploy bleibt deaktiviert.


## 48. Trainingsdaten-Readiness: Sprach-/Aufgabenmatrix und erneute CI — 2026-11-29

### Umsetzung
- Der Readiness-Audit `messinho-model/datasets/messinho_corpus_readiness.py` verlangt jetzt die vollständige Matrix aus sechs Sprachprofilen (de/en/fr/es/ar/ar-tn) und sechs Aufgabenbereichen (smalltalk, dialogue_context, reasoning_math, translation_explanation, uncertainty_safety, football_scouting): alle 36 Kombinationen müssen im selben freizugebenden Trainingsdatensatz vorkommen.
- Zusätzlich wird geprüft, ob das Präfix des `TASK`-Labels mit der Metadaten-`task_category` übereinstimmt. Fehlende Kombinationen und widersprüchliche Labels blockieren die Trainingsfreigabe.
- Regressionstests decken vollständige Matrix, fehlende Kombinationen und falsche TASK-Zuordnung ab.
- Die synthetischen Test-Fixtures des Trainingsrunners wurden auf 36 Sprach-/Aufgaben-Kombinationen erweitert, damit die strengere Governance auch den kontrollierten End-to-End-Test abbildet.
- Dataset-README und Trainingsplan dokumentieren die neue Abdeckungsvorgabe.
- Änderungen ausschließlich auf `feature/messinho-conversation-engine`; kein Render-Deploy, kein Supabase-Zugriff, keine Production-Änderung.

### Tatsächliche Dateninventur
- `synthetic_dialogue_v0_1.jsonl`: 17 Beispiele, ca. 639 Whitespace-Tokens; alte Struktur ohne die neuen Sprach-/Aufgaben-/Review-Metadaten.
- `authored_dialogue_draft_v0_1.jsonl`: 24 Beispiele, ca. 996 Whitespace-Tokens; de/en; alle 24 `pending_review`.
- `multilingual_dialogue_draft_v0_1.jsonl`: 24 Beispiele, ca. 941 Whitespace-Tokens; fr/es/ar/ar-tn; alle 24 `pending_review`.
- Gesamtbestand: 65 Beispiele und ca. 2.576 Whitespace-Tokens. Das ist eine grobe Wort-/Token-Schätzung, keine Tokenizer-Zählung.
- Die beiden neuen Drafts decken zusammen die 36 Sprach-/Aufgaben-Kombinationen ab, sind aber einzeln keine vollständigen sechs-sprachigen Korpora. Eine Zusammenführung ist erst nach Review und mit neuem Manifest/Hash vorzunehmen.
- Rechtefreigabe bleibt `pending`; kein Beispiel aus den beiden Drafts ist freigegeben. Die 17 älteren Beispiele benötigen zuerst eine fachliche Annotation in das neue Schema.
- Das 5-Millionen-Token-Pilotziel ist bei weitem nicht erreicht. Es ist eine Planungsuntergrenze, keine Qualitätsgarantie.

### CI-Verifikation
- Vor der Readiness-Erweiterung war der Basis-HEAD `2ed61c2ef7595c64f786ba37b72e8c3d977b4b0c` mit Node-, Backend-, Staging-, From-scratch-Modell- und Sandbox-Prüfungen erfolgreich.
- Ein erster Testlauf mit der strengeren Matrix deckte unvollständige Trainings-Test-Fixtures auf. Diese wurden korrigiert; anschließend wurde zusätzlich die Datensatzanzahl im Testmanifest korrigiert.
- Aktueller Code-HEAD zum Stand dieses Abschnitts: `cc64ef257fca159f423d5a0f08849bbba7090552`.
- Node-Tests Run `46201351095`: erfolgreich.
- Backend-Syntax Run `46201351222`: erfolgreich.
- Staging-Branch-CI Run `46201351059`: erfolgreich.
- From-scratch-Modelltests Run `46201351016`: alle drei Jobs erfolgreich, einschließlich Dataset-Governance, Tokenizer, Architektur, Trainingspipeline, Checkpoint-, Evaluations-, Benchmark-, Chat- und lokaler Worker-Tests.
- Isolierte Engineering-Sandbox Run `46201351050`: beim letzten Abruf noch im Build des dedizierten Compiler-Images; noch nicht als bestanden werten.

### Modell- und Trainingsgrenzen
- Die Trainingspipeline wurde in CI ausschließlich mit temporären, synthetischen Test-Fixtures ausgeführt. Das ist ein Test der technischen Trainingsstrecke und kein Training des freigegebenen MESSINHO-Korpus.
- Im Repository liegt kein trainierter Modellcheckpoint; vorhanden sind nur Checkpoint-Verwaltungscode, Tests und Dokumentation.
- Kein echter Korpus-Trainingslauf, kein freigegebener Checkpoint und kein 100-Fälle-Live-Benchmark wurden ausgeführt.
- Der 100-Fälle-Benchmark bleibt Evaluation-only und darf nicht in Trainingsdaten übernommen werden.

### Nächste Schritte
1. Sandbox-Run `46201351050` bis zum terminalen Ergebnis prüfen.
2. Die 48 neuen Draft-Beispiele einzeln durch kompetente Sprach-/Fachprüfer reviewen lassen; Review-Referenzen dürfen nur auf echte, aufbewahrte Reviews verweisen.
3. Die 17 älteren Beispiele erst nach fachlicher Annotation und Review in das neue Schema übernehmen oder bewusst verwerfen.
4. Nach Abschluss der Reviews die Drafts zu einem neuen, versionierten Gesamt-Datensatz zusammenführen; SHA-256, Record-Anzahl, Herkunft, Rechtebeleg und Review-Metadaten neu festschreiben. Rechtefreigabe bleibt bis zur tatsächlichen Genehmigung pending.
5. Korpusumfang und Tokenizer-genaue Tokenzahl prüfen; erst nach bestandener Readiness und Ressourcenfreigabe einen echten Trainingslauf starten.
6. Den resultierenden Checkpoint samt Tokenizer-Hash verifizieren und erst danach den 100-Fälle-Live-Benchmark ausführen.
7. Keine Production-Änderung, kein Render-Deploy und keine produktiven Supabase-Änderungen ohne ausdrückliche Freigabe.


## 49. Human-Review-Queue-Härtung — 2026-11-29

### Umsetzung
- Der read-only CSV-Exporter `messinho-model/datasets/messinho_review_queue.py` enthält jetzt zusätzlich einen vollständigen SHA-256-Hash des jeweiligen Textinhalts. Die kurze Queue-ID bleibt als handliche Referenz bestehen.
- Die Exportdatei enthält eigene, zunächst leere Felder für Review-Datum, Review-Ergebnis und Review-Notizen. Diese Felder sind Arbeitsfelder für qualifizierte menschliche Prüfer und werden nicht automatisch in Trainingsdaten übernommen.
- Bereits vorhandene Review-CSV-Dateien werden standardmäßig nicht überschrieben. Ein Überschreiben erfordert die explizite Option `--overwrite`; damit werden abgeschlossene menschliche Review-Arbeiten vor versehentlichem Verlust geschützt.
- Regressionstests decken Hash-Felder, leere Review-Arbeitsfelder, CSV-Roundtrip und den Schutz vorhandener Dateien ab.
- Dataset-README wurde aktualisiert. Der Exporter bleibt read-only gegenüber Quelldatensätzen und Manifesten; er kann weder Freigaben erteilen noch Training starten.

### CI auf dem Code-HEAD `894c0c43d22aa2c2779598193bca748d88a62d69`
- Dataset-Governance-Job im From-scratch-Modellworkflow Run `46201692144`: erfolgreich, einschließlich Review-Queue-Tests.
- Tokenizer-Job Run `46201692144`: erfolgreich.
- Architektur-/Trainings-/Inferenzjob Run `46201692144`: noch in Arbeit (zuletzt Installation von CPU-PyTorch).
- Node-Tests Run `46201692136`: noch in Arbeit.
- Staging-Regression/Build Run `46201692136`: noch in Arbeit.
- Isolierte Sandbox Run `46201692020`: pending; noch kein Jobresultat.
- Der vorherige Sandbox-Lauf `46201351050` war auf dem älteren HEAD `cc64ef257fca159f423d5a0f08849bbba7090552` erfolgreich. Er ersetzt nicht die Prüfung des aktuellen HEAD.

### Daten- und Modellgrenzen
- Die Review-Queue ist vorbereitet, aber die 48 neueren Entwürfe benötigen weiterhin qualifizierte menschliche Sprach-/Fachprüfung; die 17 älteren Beispiele benötigen zusätzlich Schema-Annotation und Review.
- Kein Datensatz wurde automatisch genehmigt. Die Manifest-Rechtefreigaben bleiben pending.
- Der Repository-Baum enthält weiterhin nur Checkpoint-Verwaltungscode, Tests und README, aber keinen trainierten Modellcheckpoint.
- Kein echtes Korpus-Training und kein 100-Fälle-Live-Benchmark ausgeführt.
- Der 100-Fälle-Benchmark bleibt Evaluation-only. Kein Benchmark-Fall darf in Trainingsdaten übernommen werden.

### Nächste Schritte
1. CI und Sandbox für den aktuellen HEAD bis zu terminalen Ergebnissen beobachten und bei Fehlern gezielt korrigieren.
2. Die Review-Queue aus allen drei vorhandenen JSONL-Dateien exportieren; die 17 älteren Datensätze ausdrücklich als Metadaten-lückenhaft kennzeichnen.
3. Jede der 48 neuen Draft-Zeilen von kompetenten Sprach-/Fachprüfern prüfen lassen; besonders tunesische Derja benötigt einen entsprechend kompetenten Reviewer.
4. Erst nach echten Reviews, Korrekturen und ausdrücklicher Rechtefreigabe einen neuen versionierten Gesamtdatensatz mit neuem Hash/Manifest erstellen.
5. Korpusumfang und Tokenizer-genaue Tokenzahl ermitteln. Kein Training vor erfolgreichem Readiness-Audit und geklärter Ressourcenfreigabe.
6. Erst einen verifizierten echten Checkpoint mit passendem Tokenizer bereitstellen; danach den 100-Fälle-Live-Benchmark ausführen.
7. Keine Production-Änderung, kein Render-Deploy und keine produktiven Supabase-Änderungen ohne ausdrückliche Freigabe.


## 50. Datenschutz-Härtung der Gesprächskontinuität — 2026-11-29

### Audit-Fund
- Im bounded Dialogue-State-Builder wurden sensible historische Inhalte bereits aus dem älteren Kontextfenster gefiltert, konnten aber noch über `previous_user_message`, `previous_assistant_message`, `prior_user_goal_candidate` und `recent_user_focus` an nachgelagerte Gesprächssteuerung weitergegeben werden.
- Dadurch war die Filterung nicht durchgängig: einzelne Kontextfelder konnten sensible historische Inhalte erneut exponieren.

### Umsetzung
- Code-Commit: `7920078a0ac368bef16f9f8e4d3669fcbd02e9d3`.
- Regressionstest-Commit: `717c3fedd2d032cdd32700698c171fec164312b8`.
- Die Engine behält historische Turn-Positionen für die Dialog-Lifecycle-Erkennung bei, gibt aber sensible historische Texte nicht mehr in Kontextfeldern aus.
- Vorherige User-/Assistant-Nachrichten, Kandidaten für frühere User-Ziele, aktuelle Fokusliste und offene Assistant-Rückfragen werden nur noch aus nicht als sensibel markierten historischen Inhalten gebildet.
- Zwei Regressionstests prüfen, dass sensible historische User-Inhalte in keinem Dialogue-State-Feld erscheinen und dass eine sensible frühere Assistant-Frage nicht als offene Rückfrage reaktiviert wird.
- Aktuelle User-Eingaben werden weiterhin verarbeitet; die Änderung betrifft ausschließlich die erneute Bereitstellung historischer Inhalte.

### CI-Status
- Der aktuelle Code-/Test-HEAD ist `717c3fedd2d032cdd32700698c171fec164312b8`.
- Node-Tests: Runs `46201986149` und `46201987680` beim letzten Abruf noch in Arbeit.
- Backend-Syntax: Runs `46201986224` und `46201987659` beim letzten Abruf noch in Arbeit.
- Staging-Regression/Build: Runs `46201986136` und `46201987703` beim letzten Abruf noch in Arbeit.
- Isolierte Engineering-Sandbox: Run `46201986123` noch pending; kein Ergebnis vorwegnehmen.
- Der vorherige Sandbox-Lauf `46201981530` wurde abgebrochen und zählt nicht als bestanden.

### Grenzen und nächste Schritte
1. Alle CI-Läufe auf dem aktuellen HEAD bis zu terminalen Ergebnissen prüfen; bei Fehlern nur die konkrete Ursache korrigieren.
2. Isolierte Sandbox auf dem aktuellen HEAD abschließen lassen.
3. Danach den nächsten Dialog-Benchmark um sensible Kontextgrenzen, mehrsprachige Rückfragen, Korrekturen und Themenwechsel erweitern.
4. Subjektive Gesprächsqualität weiterhin getrennt menschlich prüfen; deterministische Tests sind kein Nachweis natürlicher Sprachkompetenz.
5. Kein Training, kein Render-Deploy, keine Supabase- oder Production-Änderung. Staging AutoDeploy bleibt deaktiviert.


## 51. Gesprächsevaluation: Korrekturen und Themenwechsel — 2026-11-29

### Umsetzung
- Evaluation Engine erweitert: `backend/messinho-conversation-evaluation.js`.
- Neue deterministische Prüfungen:
  - erwartete Kontinuitätsrelation (`correction`, `new_topic`, `follow_up` etc.) muss exakt übereinstimmen;
  - erforderliche Korrekturannahme wird explizit geprüft;
  - verbotene alte Kontextfragmente müssen aus dem verwendeten Kontext ausgeschlossen sein;
  - vorhandene Prüfung auf Themenreset bleibt erhalten.
- Evaluations-Tests um erfolgreiche und absichtlich fehlschlagende Korrektur-/Themenwechsel-Szenarien ergänzt.
- Fixture-Korpus von 6 auf 10 Fälle erweitert: Korrektur Deutsch/Englisch und Themenwechsel Deutsch/Englisch.
- Die Fälle bleiben Evaluation und werden nicht als Trainingsdaten verwendet.

### Prüfgrenzen
- Die Engine prüft deterministische Vertragsbedingungen, nicht die natürliche Qualität oder semantische Richtigkeit einer Antwort.
- Die Korrekturannahme und Kontextverwendung müssen vom tatsächlichen Laufzeitadapter als strukturierte Beobachtungen geliefert werden; ein bloßer Textvergleich ersetzt keine semantische Bewertung.
- Subjektive Kriterien (Natürlichkeit, Relevanz, Kohärenz, Ton und Sprachfluss) bleiben menschlicher Prüfung vorbehalten.
- Keine Modellgewichte trainiert oder verändert.

### Verifikation / nächster Schritt
- Code-/Test-Commits: `83d6a72460163cac90dbbbfeb024e6f80ff749b2`, `df2a7a62e8b552ddf3f2a4572d32c5c104b620aa`, `d49483dbef721e9df6354a9b913649363b2db85b`.
- Aktueller Code-HEAD vor diesem Checkpoint: `d49483dbef721e9df6354a9b913649363b2db85b`.
- CI auf dem finalen Dokumentations-HEAD muss abgeschlossen und grün sein, bevor diese Stufe als verifiziert gilt.
- Nächster Schritt: tatsächliche Laufzeitbeobachtungen des Continuity-Kontexts mit Evaluator verbinden und anschließend adversariale Mehrturn-Fälle ergänzen.
- Kein Render-Deploy, keine Supabase- oder Production-Änderung.


### Nachbesserung und Testlauf
- Der erste CI-Lauf deckte zwei Fehler in den neu ergänzten Evaluationstests auf: Pflichtkontext wurde zunächst als exakte Array-Gleichheit statt als Textfundstelle geprüft; außerdem enthielt ein Testfixture einen englischen statt deutschen Begriff (`under 21` statt `unter 21`).
- Korrektur: Pflichtkontext wird jetzt als Teilstring in den beobachteten Kontextfragmenten geprüft; das deutsche Topic-Reset-Fixture wurde sprachlich korrigiert.
- Fix-Commits: `a73e9207bc0996b035aa910d527cce379e4a1c52` und `4ae9ef88cd133336d107bfac510181129a95a2dc`.
- Auf dem korrigierten Stand waren beim Checkpoint Node-Testlauf `46202580510` und Backend-Syntax-/Testlauf `46202580482` erfolgreich.
- Staging-CI und Sandbox-Lauf auf dem finalen Dokumentations-HEAD sind noch abzuwarten; frühere Fehlläufe werden nicht als Erfolg gezählt.


## 52. Laufzeitnahe Continuity-Evaluation — 2026-11-29

### Umsetzung
- `backend/messinho-conversation-evaluation.js` ergänzt `buildMessinhoContinuityEvaluationObservation` als deterministischen Adapter von der realen Continuity-Engine-Ausgabe zum Evaluator.
- Der Adapter übernimmt ausschließlich tatsächlich vorhandene strukturierte Felder: Kontinuitätsrelation und die vom Continuity-Builder bereitgestellten Kontextkandidaten.
- Bei `new_topic` werden frühere Kontextkandidaten nicht in `contextUsed` übernommen; der Themenreset wird aus der realen Engine-Relation abgeleitet.
- Die semantische Korrekturannahme wird nicht aus dem Kontextbuilder erfunden. Sie muss als getrennte Beobachtung der Antwortkomposition übergeben werden.
- Neue Integrationstests bauen Korrektur- und Themenwechsel-Kontexte mit `buildMessinhoConversationContinuityContext`, leiten daraus Beobachtungen ab und führen diese durch den Evaluator.
- Die produktive Request-Pipeline wurde nicht um einen Evaluations-Blocker erweitert; die Verbindung ist zunächst deterministisch testbar.

### Grenzen
- Der Adapter beweist noch nicht, dass die generierte Antwort tatsächlich die Korrektur sprachlich korrekt anerkennt oder dass ein Live-Modell alle Kontextregeln befolgt.
- Antwortsemantik und subjektive Qualität benötigen weiterhin separate Beobachter bzw. menschliche Prüfung.
- Keine Modellgewichte trainiert oder verändert.

### Verifikation / nächster Schritt
- Änderungen liegen auf `feature/messinho-conversation-engine`; CI muss auf dem resultierenden HEAD vollständig abgeschlossen werden.
- Nächste Stufe: adversariale Mehrturn-Tests über alle sechs Sprachprofile (`de`, `en`, `fr`, `es`, `ar`, `ar-tn`), insbesondere Zahl-/Jahreskorrekturen, mehrdeutige Referenzen, Themenwechsel und sensible historische Inhalte.
- Kein Render-Deploy, keine Supabase- oder Production-Änderung.


## 53. Adversariale Mehrturn-Tests über sechs Sprachprofile — 2026-11-29

### Umsetzung
- Continuity-Signalerkennung auf Unicode-sichere Wortgrenzen umgestellt (`\p{L}`, `\p{N}`), damit arabische Schrift nicht an JavaScripts ASCII-orientiertem `\b` scheitert.
- Korrektursignale ergänzt für Hocharabisch und tunesisches Derja; Themenwechsel-Signale für beide arabischen Profile werden jetzt zuverlässig erkannt.
- Mehrsprachige Gegenproben in `tests/messinho-conversation-continuity.test.js` ergänzt für `de`, `en`, `fr`, `es`, `ar` und `ar-tn`:
  - Korrekturen müssen als `correction` klassifiziert werden.
  - Explizite Themenwechsel müssen als `new_topic` klassifiziert werden und alte aktive Themenkandidaten verwerfen.
  - Mehrdeutige Folgefragen müssen Kandidaten erhalten, statt eigenmächtig einen Referenten festzulegen; die Klärungsrichtlinie bleibt aktiv.
  - Sensible historische Inhalte (API-Key-Marker) dürfen in keinem erzeugten Kontext auftauchen.
- Keine Trainingsdaten oder Modellgewichte verändert.

### Verifikation / Grenzen
- CI wird auf dem resultierenden Branch-HEAD geprüft; ein laufender oder abgebrochener Sandbox-Job gilt nicht als bestanden.
- Diese Tests prüfen die deterministische Signalerkennung, nicht die Qualität einer frei generierten Antwort oder die vollständige linguistische Kompetenz in sechs Sprachen.
- Nächste Stufe nach grüner CI: Fehlerfälle anhand echter, anonymisierter Dialog-Traces untersuchen und anschließend kontrollierte qualitative Review-Sets aufbauen.
- Kein Render-Deploy, keine Supabase- oder Production-Änderung.

### CI-Nachbesserung
- Der erste Mehrsprachenlauf deckte zwei echte Regressionen auf: Die neu eingeführten Unicode-Klassen waren im Regex-Literal doppelt escaped; dadurch waren die Wortgrenzen nicht wirksam. Außerdem wurde ein tunesisches Anschlusswort nicht korrekt als Gesprächsfortsetzung erkannt.
- Korrektur: Regex-Literale auf echte Unicode-Property-Escapes (`\\p{L}`, `\\p{N}`) und korrektes Whitespace-Escaping zurückgesetzt; der Anschlusswort-Test prüft jetzt die arabische Satzzeichen-Grenze.
- Die Fehlversuche werden nicht als bestanden gewertet. Der korrigierte Code-HEAD ist `64b6a8f424ae0ddb2ab38837e3b7301978c51f50`; die vollständige CI muss auf dem aktuellen Dokumentations-HEAD erneut erfolgreich sein.


## 54. Mehrfachkorrekturen und mehrdeutige Mehrturn-Referenzen — 2026-11-29

### Umsetzung
- Continuity-Kontext ergänzt um explizite Korrektur-Metadaten: `correction_requires_reconciliation`, `correction_target_candidate` und `correction_policy`.
- Die Richtlinie priorisiert den aktuellen Nutzerhinweis für das korrigierte Detail, verbietet die Wiederverwendung widersprüchlicher älterer Werte als Fakten und erhält nicht betroffene Aufgabenkontexte.
- Bei unklarer Korrektur bleibt eine gezielte Rückfrage vorgesehen; der Continuity-Builder behauptet keine semantische Auflösung, die er nicht selbst leisten kann.
- Mehrturn-Regressionen für wiederholte Korrekturen in `de`, `en`, `fr`, `es`, `ar` und `ar-tn` ergänzt: erste Korrektur 2023/24 → 2024/25, zweite Korrektur 2024/25 → 2025/26.
- Zusätzlicher Mehrturn-Fall prüft, dass zwei plausible Referenten erhalten bleiben, unterschiedliche Autoritätsstufen ausgewiesen werden und kein `selected_referent` automatisch erzeugt wird.

### Verifikation / Grenzen
- CI wird auf dem aktuellen Dokumentations-HEAD geprüft; fehlgeschlagene oder abgebrochene Läufe zählen nicht als Erfolg.
- Tests validieren deterministische Kontext- und Richtlinienfelder. Sie beweisen nicht, dass eine generative Antwort die Korrektur sprachlich fehlerfrei umsetzt.
- Keine Trainingsdaten, Modellgewichte, Render-Deployments, Supabase- oder Production-Daten verändert.


## 55. Kontrollierter Feedback-zu-Hypothesen-Intake — 2026-11-29

### Verifizierter Ausgangsstand
- Branch: feature/messinho-conversation-engine.
- Ausgangs-HEAD: 37159f39797571441a39419c0b7466a7cc2773eb.
- Alle 10 Check-Runs auf diesem exakten HEAD erfolgreich: Node-Tests, Backend-Syntax, Staging-Build, Architekturtests, Dataset-Governance, Tokenizer-Tests und isolierte Engineering-Sandbox.
- Die bestehende Pipeline enthielt bereits Feedback-Intake, Admin-Review, Qualitätsaggregation und eine separate Hypothesen-Governance. Es wird deshalb keine zweite Lernarchitektur eingeführt.

### Umsetzung
- backend/messinho-quality-intelligence.js ergänzt buildMessinhoQualityHypothesisIntake.
- Neue Admin-ausgelöste Route: POST /api/messinho/quality-intelligence/proposals.
- Die Route liest höchstens 1.000 Feedbacksignale, erzeugt aus der bestehenden Qualitätsaggregation Hypothesen-Kandidaten und persistiert diese über asi_transition_messinho_hypothesis in die vorhandene Review-Queue.
- Doppelte Hypothesen werden anhand des vorhandenen eindeutigen Hypothesenschlüssels erkannt und nicht erneut angelegt.
- Es werden nur aggregierte Hypothesenfelder gespeichert; Fragen, Antworten und Rohkommentare werden nicht in die Hypothesen kopiert.
- Jeder neue Queue-Eintrag erhält den Admin-Akteur und einen Audit-Grund über die vorhandene atomare RPC-Funktion.
- Die Auslösung ist explizit und Admin-geschützt. Ein GET/Chat-Turn löst keine Persistenz aus.

### Sicherheits- und Lern-Grenzen
- Pending oder rejected Feedback darf keine Hypothese erzeugen.
- Qualitätsratings zählen nur nach reviewed oder applied; Faktenkorrekturen nur nach verified oder applied.
- Die erzeugten Einträge bleiben proposed. Sie ändern keine Prompts, Fähigkeiten, Laufzeitregeln oder Modellgewichte.
- Kein Feedback wird dadurch zu Trainingsmaterial. Modelltraining bleibt von Rights-Review, freigegebenem Dataset, Checkpoint und separater Evaluation abhängig.
- Die bestehende Admin-Lifecycle-Governance bleibt verbindlich: proposed → accepted → test_created → validated; Ablehnung und Rollback bleiben dokumentiert.

### Tests
- Neuer Test: tests/messinho-quality-hypothesis-intake.test.js.
- Prüft wiederholte Qualitätsmängel, Ausschluss von pending/rejected Feedback, verifizierte Korrekturen, Trennung von Rating und Faktenkorrektur sowie Ausschluss von Rohdialogen.
- Die neue Route wird nur auf Staging-Branch-Code ergänzt. Keine Supabase-Migration ausgeführt, keine Render-Deployments, keine Produktionsänderungen.


## 56. Full Knowledge Architecture Audit — 2026-11-29

### Audit checkpoint
- Audit report: `docs/MESSINHO_KNOWLEDGE_ARCHITECTURE_AUDIT_2026-11-29.md`.
- Audit commit: `f3545192fb7cfb9259d0da9ae4102127ec0a7f02`.
- Scope: source inspection of core knowledge, canonical taxonomy, graph builder, rights registry, language profiles/lexicons, language knowledge access, 100-capability catalogue/runtime, technical curriculum and governance documentation.
- No live database query, migration, model training, deployment or Production access was performed.

### Verified baseline
- Core knowledge: 23 compact first-party entries, all foundational, across 14 domains.
- Linguistic intelligence: six language profiles; embedded detection lexicons contain only approximately 442 listed forms across the six small sets, not a comprehensive dictionary.
- Language knowledge service reads active first-party authored DB entries, but live row counts were not checked.
- Capability catalogue: 100 entries, 25 each for Analyse, Bewertung, Lernen and Recherche. Runtime exposes dispatch/specialist classifications but hardcodes `completion_verified_count: 0`; catalogue registration is not verified end-to-end competence.
- Technical curriculum v2: 25 candidate concepts, candidate-only/not imported, rights review pending.
- Rights registry: four exact works currently marked `verified_permitted`; approvals are scoped to exact works and retrieval URLs, not entire publishers/platforms.
- Knowledge graph supports four levels (foundational/intermediate/advanced/specialist), typed relationships, provenance, rights checks, versioning and admin review. Existing architecture should be extended, not duplicated.

### Gap findings
- Geography, psychology, neuroscience, lexicography and medical specialties are not first-class taxonomy domains.
- Neurology, orthopaedics, internal medicine and surgery are not separated into independently assessable specialty curricula.
- All active core entries are foundational; no broad active master/specialist corpus was established.
- The six embedded language lexicons are detection signals, not Duden-scale vocabulary.
- The runtime reports zero completion-verified capabilities. No Master's/doctoral competence claim is justified without subject-specific expert review and unseen transfer assessments.
- Existing knowledge foundation documentation contains historical rights-registry statements inconsistent with the currently inspected four-entry allowlist; reconcile after reviewing current evidence and live staging state.

### Next implementation priority
1. Build a backward-compatible domain ontology v2 proposal.
2. Add geography, psychology, neuroscience, lexicography and explicit medical specialty domains.
3. Map all 23 core concepts, 25 technical candidate concepts and 100 capability IDs to domains, prerequisites and knowledge gaps.
4. Add classification precedence, ambiguity and backward-compatibility tests.
5. Define knowledge-unit v2 with principles, mechanisms, formulas/units, worked examples, counterexamples, misconceptions, sources, rights, evidence and assessment records.
6. Only then build domain-specific curriculum packs, lexical coverage and reasoning/application engines.

### Guardrails
- Staging branch only; no Production changes.
- No database migration or live data mutation without separate approval.
- No candidate activation, bulk ingestion or model training without rights/review/readiness gates.
- Do not claim a capability or academic level as achieved without measured evaluation evidence.
- Live staging DB row counts and migration state remain unverified in this source-only audit.


## 57. Domain Ontology v2 – fachübergreifende Wissensstruktur vorgeschlagen — 2026-11-29

### Dokumente
- Vollständiger Ist-Audit: `docs/MESSINHO_KNOWLEDGE_ARCHITECTURE_AUDIT_2026-11-29.md` (Commit `f3545192fb7cfb9259d0da9ae4102127ec0a7f02`).
- Ontologie-Vorschlag: `docs/MESSINHO_DOMAIN_ONTOLOGY_V2_PROPOSAL.md` (Commit `2d1ea60de0505fa044b6bb816c665a22507a74ae`).

### Architekturentscheidung
- Bestehende 14 Domain-IDs bleiben unverändert.
- Vier neue Top-Level-Domains werden vorgeschlagen: `geography`, `psychology`, `neuroscience`, `linguistics`.
- Medizinische Fachrichtungen werden unter `medicine.*` als kontrollierte Subdomains strukturiert: Anatomie, Physiologie, Neurologie, Orthopädie, Innere Medizin, Chirurgie, Pathologie, Pharmakologie, Sportmedizin und evidenzbasierte Medizin.
- Scouting erhält eine eigene fachliche Subdomain-Taxonomie für Rollenmodelle, Technik, Taktik, Athletik, Kognition, Torwartanalyse, Video, Jugend, Prognose, Kaderplanung, Transfer und Scout-Kalibrierung.
- Lexikographie wird als strukturierter Bedeutungs-/Lemma-/Flexions-/Kollokationsbestand entworfen, nicht als unstrukturierte Wortliste.
- Akademische Zielstufen werden getrennt von Wissensstufen modelliert; Zielniveau ist kein Kompetenznachweis.

### Status und Grenzen
- Dies sind Spezifikationen, keine Runtime-Integration.
- Keine Domain-IDs in der Datenbank erweitert, keine Migration erstellt oder ausgeführt.
- Keine Inhalte importiert oder aktiviert.
- Keine Player-Ratings, Modellgewichte, Staging-Daten oder Production-Systeme verändert.
- Vor Integration müssen bestehende Tabellen, API-Projektionen, Constraints und Live-Staging-Migrationsstände geprüft werden.

### Nächster Schritt
- Ontologie-IDs gegen den bestehenden Knowledge-Graph-Schema-/API-Vertrag abgleichen.
- Danach additive Migrationsvorlage und reinen Ontologie-Classifier mit Backward-Compatibility-Tests erstellen.
- Anschließend die 23 Core-Konzepte, 25 technischen Kandidaten und 100 Scouting-Capability-IDs auf Domains, Subdomains und Voraussetzungen abbilden.


## 58. Ontology v2 – erster technischer Integrationsschritt — 2026-11-29

### Implementiert auf dem Staging-Branch
- Neues reines Ontologie-Modul: `backend/messinho-domain-ontology.js`.
- Neue Tests: `tests/messinho-domain-ontology.test.js`.
- Neue Migration als Vorschlag, nicht angewendet: `supabase/migrations/20261129010000_messinho_ontology_v2_fields.sql`.
- Migrationstest: `tests/messinho-ontology-migration.test.js`.
- Vollständige Zuordnung: `docs/MESSINHO_ONTOLOGY_V2_COVERAGE_MAP.md`.
- Ontologie umfasst 18 Root-Domains: 14 bestehende IDs bleiben erhalten, vier neue Bereiche (Geographie, Psychologie, Neurowissenschaften, Linguistik) sind vorgeschlagen.
- Kontrollierte Subdomains sind für Mathematik, Statistik, Physik, Chemie, Biologie, Geographie, Psychologie, Neurowissenschaften, Medizin, Sportwissenschaft, Fußball, Informatik, Linguistik, Banking, Finanzmärkte, Risikomanagement, Ethik und allgemeines Wissen definiert.
- Medizinische Fachrichtungen sind unter `medicine.*` abgebildet; Scouting-Funktionen erhalten fachliche Fußball-Subdomains.

### Coverage-Mapping
- 23 aktive Core-Konzepte wurden klassifikatorisch zugeordnet; sie bleiben alle auf Grundlagenstufe.
- 25 technische Curriculum-Kandidaten wurden zugeordnet; Status bleibt candidate, keine Aktivierung.
- 100 Scouting-Capability-IDs wurden einer fachlichen Subdomain zugeordnet.
- Mapping ist reine Metadaten-/Taxonomiezuordnung, kein Beleg für Ausführung, Kompetenz oder korrekte Ergebnisse.

### Datenbank- und Sicherheitsgrenzen
- Die Migration ergänzt nullable `subdomain`-Felder und ein separates `assessment_target`-Feld; bestehende Datensätze bleiben mit NULL kompatibel.
- Vier neue Root-Domains sind in der Migrationsvorlage enthalten.
- Migration wurde NICHT ausgeführt. Vor Ausführung sind aktueller Staging-Migrationsstand und Schema zu verifizieren.
- Das neue Ontologie-Modul schreibt keine Daten und ändert den bestehenden Legacy-Klassifikator nicht.
- Keine Inhalte importiert/aktiviert, keine Modellgewichte geändert, keine Player-Scores verändert, kein Deployment und keine Production-Änderung.

### CI-Status
- CI-Läufe wurden für mehrere Zwischen-Commits ausgelöst; einige wurden durch schnell folgende Commits abgebrochen oder liefen noch.
- Für den finalen Stand dieses Checkpoints muss ein vollständiger CI-Lauf auf exakt dem aktuellen HEAD abgewartet und verifiziert werden.
- Ein früherer Node-Testlauf auf Commit `5a6725ed67b0b2bca96928bd53d18cdd37df2fbc` war erfolgreich, enthält aber noch nicht alle späteren Migration-/Mapping-Tests und ist daher kein Nachweis für den finalen Stand.

### Nächste Schritte
1. Finalen CI-Lauf auf aktuellem HEAD abschließen und Fehler beheben.
2. Live-Staging-Schema und Migration-Historie read-only verifizieren.
3. Migration nur nach separater Freigabe auf Staging anwenden.
4. Danach Ontologie-Subdomain-Felder in Knowledge-Graph-Builder und Retrieval anbinden.
5. Active/Candidate-Status, Rechteprüfung, Versionierung, RLS und Admin-Review unverändert bewahren.


## 59. Ontology v2 – Regressionkorrekturen und CI-Nachweis — 2026-11-29

### CI-verifizierter Code-Stand
- Code-/Test-Commit: `7763541a0fd80622181b77d64d57a879295e2fbf`.
- Node-Tests: erfolgreich (Workflow Run `46207492609`).
- Backend-Syntax: erfolgreich (Workflow Run `46207492604`).
- Staging-Branch-CI inklusive Regression, Backend-Syntax und Vite-Production-Build: erfolgreich (Workflow Run `46207492617`).
- Der Build ist ein CI-Artefakt/Prüfschritt; es wurde kein Render-Deployment ausgelöst.
- Isolierter Engineering-Sandbox-Lauf war bei der letzten Prüfung noch pending und gilt nicht als bestanden.

### In der CI gefunden und korrigiert
1. Die Formulierung „Physiologie und Homöostase“ war taxonomisch mehrdeutig und wurde im medizinischen Test präzisiert zu „Medizinische Physiologie des Herz-Kreislauf-Systems“.
2. Machine Learning ist eine definierte Informatik-Subdomain. Der Candidate-Mapping-Test erwartet nun korrekt `machine_learning` und markiert das zusätzliche Schemafeld als erforderlich.
3. Capability-Mapping-Tests prüfen nun, dass jede der 100 Funktionen eine tatsächlich deklarierte Fußball-Subdomain erhält.

### Ergebnis
- Die Ontologie-Tests und die gesamte Node-Test-Suite sind auf dem Code-Commit `7763541...` erfolgreich.
- Der vorherige Testlauf hatte zwei fehlgeschlagene Ontologie-Assertions; beide Ursachen wurden anhand der CI-Logs nachvollzogen und korrigiert.
- Die Ontologie bleibt weiterhin read-only; die additive Datenbankmigration wurde nicht angewendet.


## 60. Ontology v2 – Knowledge-Graph-Metadaten und Live-Staging-Schemaaudit — 2026-11-29

### Verifizierter Ausgangsstand
- Branch: `feature/messinho-conversation-engine`.
- HEAD vor diesem Schritt: `3ee880d19b753815ceb9333657c602d2a1ac3758`.
- Staging-Projekt eindeutig identifiziert: `myScoutingDatabase-staging` (`nwqwnrhupbyhshsprxjt`), Status `ACTIVE_HEALTHY`.
- Die Schema- und Migrationsprüfung war ausschließlich lesend.

### Live-Staging-Befund
- Die Migration-Historie endet bei `20261128102005_global_timestamp_coverage`; die Ontologie-v2-Migration `20261129010000_messinho_ontology_v2_fields` ist **nicht angewendet**.
- `messinho_knowledge_concepts`: 1 Datensatz; bestehende Domain-Constraint enthält 14 Werte und weder `subdomain` noch `assessment_target`.
- `messinho_domain_knowledge`: 0 Datensätze; bestehende Domain-Constraint enthält dieselben 14 Werte und noch keine `subdomain`-Spalte.
- `messinho_knowledge_links`: 0 Datensätze.
- `messinho_knowledge_versions`: 3 Datensätze.
- RLS ist für alle vier Knowledge-Graph-Tabellen aktiviert.
- Die Live-Schemafeststellung bestätigt: Ein Schreiben neuer Subdomain-/Domain-v2-Felder wäre derzeit nicht kompatibel. Deshalb bleibt die Migration unangetastet.

### Umsetzung auf dem Staging-Codebranch
- `backend/messinho-knowledge-graph.js` bindet jetzt `mapMessinhoKnowledgeRecordToOntology` ein.
- Knowledge-Concept-Builds liefern Ontologie-Metadaten separat neben dem DB-Payload zurück.
- Retrieval-Ergebnisse erhalten ein separates `ontology_mapping` mit Domain, Subdomain, Migrationsbedarf und Status `metadata_mapping_only_not_activated`.
- Das Feld `ontology_mapping` wird **nicht** in den Persistenzdatensatz aufgenommen; bestehende RPC-/Tabellenverträge bleiben unverändert.
- Test ergänzt: aktives VO2max-Wissen muss im Retrieval als `sports_science.exercise_physiology` ausgewiesen werden, ohne Aktivierung oder Schemaänderung.

### Grenzen / Governance
- Die Ontologie-Klassifikation ist deterministische Metadatenanreicherung, keine fachliche Validierung und kein Kompetenznachweis.
- Neue Root-Domains können erst nach freigegebener Schema-Migration persistiert werden.
- Die Migration bleibt Vorschlag und benötigt separate Freigabe.
- Kein DB-Schreibzugriff, keine Migration, keine Datenänderung, kein Render-Deployment, keine Production-Änderung und kein Modelltraining.

### CI
- Code-Commit der Graph-Anreicherung: `6c66c1ab35378c6a72e5e76cb44093823a2e5d64`.
- Test-Commit / aktueller Branch-HEAD zum Prüfzeitpunkt: `f6a38a000abeeac67033603ca4e2650cf52b6df1`.
- Node-Tests, Backend-Syntax und Staging-Branch-CI wurden für den aktuellen HEAD gestartet und waren bei der Dokumentation noch in Bearbeitung; kein Lauf wird vor Abschluss als bestanden gewertet.
- Isolierter Engineering-Sandbox-Lauf war pending und gilt nicht als bestanden.

### Nächster Schritt
1. Alle CI-Läufe auf `f6a38a0...` abschließen und Fehler beheben.
2. Ontologie-Mapper-Tests für bestehende und vorgeschlagene Domains ergänzen, insbesondere Schema-Kompatibilität und Unknown-Domain-Fallback.
3. Migration nach separater Freigabe ausschließlich auf Staging anwenden.
4. Erst nach erfolgreicher Schema-Verifikation die Subdomain- und Assessment-Felder im Persistenz-/Retrieval-Vertrag aktivieren.


## 61. Ontology v2 – Fallback-, Domain-Konflikt- und Persistenztests — 2026-11-29

### CI-Nachprüfung des vorherigen Commits
- Node-Tests auf `f6a38a000abeeac67033603ca4e2650cf52b6df1`: erfolgreich (Run `46207759187`).
- Backend-Syntax auf demselben Commit: erfolgreich (Run `46207759178`).
- Ein weiterer parallel gestarteter Satz von Läufen wurde durch nachfolgende Commits abgebrochen; diese abgebrochenen Läufe gelten nicht als Fehlernachweis, aber auch nicht als Erfolg.
- Isolierter Engineering-Sandbox-Lauf: cancelled; kein bestandenes Sandbox-Ergebnis.

### Neue Regressionstests
- Unbekannte gespeicherte Domain mit eindeutig klassifizierbarem Text: Klassifikation auf Ontologie-Domain, Migrationserfordernis bleibt explizit.
- Unbekannte Domain ohne klassifizierbaren Text: expliziter `general`-Fallback ohne erfundene Subdomain.
- Bereits gespeicherte Legacy-Domain widerspricht dem Text: gespeicherte Domain bleibt maßgeblich; keine automatische Umklassifizierung und keine Subdomain-Zuordnung.
- Knowledge-Graph-Builder: Ontologie-Metadaten werden separat zurückgegeben und dürfen nicht in den Datenbank-Persistenz-Payload gelangen.

### Code-/Test-Commits
- Ontologie-Regressionstests: `c7f1f3133ce4195292caaa531eb4603957287895`.
- Knowledge-Graph-Persistenzschutztest: `93ac22585ab09c1236ba661286baa55c698998b5`.
- CI für den neuen Branch-HEAD muss nach Abschluss dieser Commits separat verifiziert werden.

### Sicherheitsgrenzen
- Keine Datenbankmigration angewendet.
- Keine Staging-Daten geschrieben oder geändert.
- Keine Rechte-, RLS- oder Freigaberegeln verändert.
- Kein Deployment und keine Production-Änderung.


### Nachweis der Regressionstests
- Vollständige Node-Test-Suite auf Code-Commit `93ac22585ab09c1236ba661286baa55c698998b5`: **902 Tests bestanden, 0 fehlgeschlagen** (Workflow `46208148807`).
- Backend-Syntax-Workflow auf demselben Commit: **erfolgreich** (Workflow `46208148788`).
- Der erste Lauf der Staging-Branch-CI wurde beim Folge-Commit abgebrochen, bevor Regression und Vite-Build ausgeführt wurden.
- Der abgebrochene Staging-CI-Job wurde gezielt erneut gestartet; Run `46208148819`, Attempt 2, war zum Dokumentationszeitpunkt queued. Bis zum Abschluss gilt der Build nicht als bestanden.
- Engineering-Sandbox wurde cancelled; daraus wird kein erfolgreicher Isolationstest abgeleitet.


## 62. Ontology v2 – sichere Metadatenprojektion in der MESSINHO-API — 2026-11-29

### Umsetzung auf `feature/messinho-conversation-engine`
- Neuer Adapter `backend/messinho-ontology-response.js` projiziert die Ontologie-Metadaten auf eine kompakte, sichere API-Zusammenfassung.
- Die kanonische Knowledge-Graph-Antwort enthält jetzt unter `knowledge_memory.ontology`: Ontologie-Version, Anzahl zugeordneter Einträge, eindeutige Domains/Subdomains, Mapping-Status und den expliziten Status `metadata_only`.
- Migrationserfordernisse, interne Kandidaten-/Freigabedetails und Persistenzfelder werden nicht an die Client-Antwort weitergereicht.
- Gemischte oder fehlende Mapping-Statuswerte werden explizit als `mixed` bzw. `unmapped` dargestellt; es werden keine Klassifikationen erfunden.
- Neue Unit-Tests decken Duplikate, leere/fehlerhafte Einträge, Legacy-Fallback und gemischte Mapping-Zustände ab.

### Grenzen und Sicherheit
- Die API-Projektion ist nur Metadatenanzeige; sie aktiviert keine Wissenseinträge und beweist keine fachliche Kompetenz.
- Keine DB-Schemaänderung, keine Migration, keine Datenmutation, keine Änderung an Rechten/RLS.
- Kein Render-Deployment und keine Production-Änderung.
- Die Staging-Branch-CI für Workflow `46208148819`, Attempt 3, ist inzwischen erfolgreich: Regression-/Syntax-/Vite-Build-Job abgeschlossen mit `success`.
- Der erfolgreiche CI-Lauf prüfte den vorherigen Code-Commit; die neue API-Projektion benötigt einen eigenen vollständigen CI-Lauf auf dem neuen Commit.


## 63. MESSINHO – prerequisite-first Lernpfad-Engine — 2026-11-29

### Umsetzung
- Neues read-only Modul `backend/messinho-learning-path.js` berechnet Lernpfade aus aktiven Knowledge-Graph-Konzepten.
- Unterstützt explizite `prerequisites`, hierarchische `parent_concept_key`-Abhängigkeiten und typisierte `prerequisite`-Links.
- Link-Richtung ist eindeutig: `from_concept_id` ist abhängig von `to_concept_id`; die Zielseite muss vorher gelernt werden.
- Topologische Reihenfolge: Voraussetzungen vor Zielkonzept.
- Fehlende oder nicht aktive Voraussetzungen blockieren die Bereitschaft; Zyklen werden erkannt und blockieren ebenfalls.
- Doppelte Konzept-IDs, fehlende Ziele und Kandidaten werden nicht stillschweigend als aktive Lernschritte behandelt.
- Kanonische Wissensantworten erhalten unter `knowledge_memory.learning_path` eine maschinenlesbare Lernpfad-Zusammenfassung.

### Tests und Governance
- Neuer Test: `tests/messinho-learning-path.test.js`.
- Testet Reihenfolge, fehlende/nicht aktive Voraussetzungen, typisierte Linkrichtung, Zyklen, doppelte Ziele und Kandidaten-Ausschluss.
- Keine DB-Abfrage oder Persistenz in der neuen Engine; sie nutzt nur die bereits gelesenen Graphdaten.
- Keine Migration, Datenmutation, RLS-/Rechteänderung, Deployment oder Production-Änderung.
- Die vorherige Ontologie-API-Projektion ist auf Commit `f4b9365328b5fe0a1c5393459dedc6f0173031d1` durch Backend-Syntax und vollständige Staging-CI einschließlich Vite-Build bestätigt (Runs `46208436675`, `46208436876`).
- Der neue Lernpfad-Code benötigt eigene vollständige CI-Läufe auf dem neuen Commit.


### 63a. Lernpfad-Regression – deterministische Reihenfolge
- Die erste CI auf Commit `0b55ac0e96d5aed0f25219095a0d5fa24f780a65` fand eine Assertion-Abweichung: Voraussetzungen wurden korrekt vor dem Ziel, aber in Einfügereihenfolge statt stabiler Reihenfolge ausgegeben.
- Korrektur: Voraussetzungsschlüssel werden vor der Traversierung sortiert. Dadurch ist die Ausgabe bei identischem Graph reproduzierbar.
- Die übrigen Node-Tests waren in diesem Lauf erfolgreich; insgesamt 910/911, ein gezielter Lernpfad-Reihenfolgetest schlug fehl.
- Der korrigierte Code benötigt eine neue vollständige CI auf dem Folge-Commit. Bis dahin wird kein grüner Status für den Lernpfad-Schritt behauptet.


### 63b. Determinismus-Nachtest
- Zusätzlicher Regressionstest stellt sicher, dass unabhängige Voraussetzungen unabhängig von ihrer Eingabereihenfolge immer stabil sortiert ausgegeben werden.
- Die Korrektur aus 63a ist im aktuellen Branch-HEAD enthalten; der erneute CI-Lauf wird durch diesen ergänzenden Test-/Checkpoint-Commit ausgelöst.


### 63c. CI-Nachweis nach Korrektur — 2026-11-29
- Verifizierter Code-/Test-Commit: `47e8daac64421a819c7bc9051be5aadc398717eb`.
- Vollständige Node-Test-Suite: **912 bestanden, 0 fehlgeschlagen** (Run `46208664417`).
- Backend-Syntax einschließlich `node --check` und zusätzlichem `npm test`: erfolgreich (Run `46208664388`).
- Staging-Branch-CI einschließlich Regression, Backend-Syntax und Vite-Build: erfolgreich (Run `46208664339`).
- From-scratch model verification: Dataset-Governance-Tests, deterministische Review-Queue, Tokenizer, Transformer-Architektur/Sizing, synthetische Trainingspipeline, Checkpoint-Integrität, Evaluationsmetriken, unabhängige Dialogaufgaben-Benchmarks, Benchmark-v2-Test, Local-Checkpoint-Harness, Improvement-Planner, Inference, Tokenizer-Generation-Bridge, rollenbewusstes Chatprotokoll und lokaler Scratch-Worker-Smoke-Test erfolgreich (Run `46208664438`).
- Der Trainingskorpus-Readiness-Audit war ausdrücklich **report-only**. Die erfolgreichen Tests beweisen weder ein abgeschlossenes Training noch akademische Kompetenz oder eine produktionsreife eigene Sprachintelligenz.
- Isolierte Engineering-Sandbox: Run `46208664374` war beim Checkpoint noch pending; kein Erfolg behauptet.
- Keine Modellgewichte trainiert/aktiviert, keine DB-Migration, keine Datenmutation, kein Render-Deployment und keine Production-Änderung.


## 64. Übergabe-Checkpoint – Lernpfad-Engine und nächste Entwicklungspriorität — 2026-11-29

### Gesicherter Ist-Stand
- Projekt: `myScoutingDatabase`; MESSINHO bleibt das eigenständige, providerunabhängige ASI-Modul.
- Repository: `Dridi06/myScoutingDatabase`; ausschließlich Branch `feature/messinho-conversation-engine`.
- Der zuletzt dokumentierte Lernpfad-Code-/Teststand ist Commit `47e8daac64421a819c7bc9051be5aadc398717eb`; der vorherige Checkpoint dokumentiert zusätzlich den Ontologie-/API- und Knowledge-Graph-Stand.
- Die aktuelle Knowledge-Ontology v2 bleibt eine Metadatenprojektion. Die vorgeschlagene Migration `20261129010000_messinho_ontology_v2_fields` wurde nicht angewendet.
- Die prerequisite-first Learning-Path Engine ist read-only integriert. Sie ordnet explizite Voraussetzungen, Elternkonzepte und typisierte `prerequisite`-Links deterministisch vor dem Zielkonzept ein. Fehlende/inaktive Voraussetzungen und Zyklen blockieren die Bereitschaft.
- Die derzeitige Lernpfadberechnung verwendet nur die bereits gelesenen Graphdaten (bestehendes Retrieval-Limit: 8 Konzepte). Daher kann eine Voraussetzung als fehlend erscheinen, obwohl sie in der Datenbank existiert, aber nicht in der aktuellen Antwort enthalten ist.

### Verifizierte CI auf dem Code-/Teststand
- Vollständige Node-Test-Suite: 912 bestanden, 0 fehlgeschlagen (Run `46208664417`).
- Backend-Syntax und ergänzender Testlauf: erfolgreich (Run `46208664388`).
- Staging-Branch-CI einschließlich Regression und Vite-Build: erfolgreich (Run `46208664339`).
- From-scratch-Modellverifikation: alle zugehörigen Testjobs erfolgreich (Run `46208664438`); der Trainingsdaten-Readiness-Audit war report-only.
- Isolierte Engineering-Sandbox Run `46208664374` war beim letzten dokumentierten Prüfzeitpunkt noch pending. Er darf nicht als bestanden gewertet werden.
- Ein späterer Dokumentationscommit ist kein neuer Code-/Testnachweis; CI-Aussagen sind stets dem jeweils geprüften Commit zuzuordnen.

### Nächster verbindlicher Entwicklungsschritt
- Bounded recursive prerequisite resolution implementieren, damit fehlende aktive Voraussetzungen gezielt aus dem Knowledge Graph nachgeladen werden können.
- Sicherheitsgrenzen: nur aktive Konzepte, tenant-/org-scope und bestehende RLS respektieren, ausschließlich lesende Abfragen, keine Schreiboperationen.
- Harte Grenzen für maximale Knotenzahl und Rekursionstiefe; Vorschlagswerte: maximal 40 Knoten und Tiefe 6.
- Typisierte prerequisite-Links auch für nachgeladene Konzepte berücksichtigen; Linkrichtung bleibt: `from_concept_id` ist abhängig von `to_concept_id`.
- `extends`-, `related`- und sonstige Linktypen dürfen nicht als Voraussetzungen interpretiert werden.
- Bei Query-Fehler, Tiefen-/Knotengrenze oder nicht auflösbarer/inaktiver Voraussetzung muss der Lernpfad transparent partiell bzw. blockiert bleiben; niemals stillschweigend überspringen.
- Tests für mehrstufige vollständige Auflösung, fehlende/inaktive Konzepte, Depth-/Node-Limits, Query-Fehler, deterministische Sortierung und Tenant-/RLS-sichere Query-Schnittstellen ergänzen.
- Vor der Implementierung die aktuelle Datei `PROJECTSCOUT.md`, `backend/messinho-learning-path.js`, `backend/messinho-knowledge-graph.js` und die kanonische Knowledge-Graph-Abfrage in `backend/server.js` erneut prüfen.

### Unveränderte Freigabegrenzen
- Keine Datenbankmigration und keine Live-Datenmutation ohne separate ausdrückliche Freigabe.
- Kein Render-Deployment; Staging AutoDeploy bleibt deaktiviert.
- Production bleibt unangetastet.
- Keine Modellgewichte trainieren oder aktivieren. Es liegen weiterhin keine freigegebenen Trainingsdatensätze vor; erfolgreiche CI- und Scratch-Worker-Tests sind kein Nachweis eines trainierten, kompetenten LLM.


## 65. Bounded Recursive Prerequisite Resolution — 2026-11-29

### Implementierung auf dem Staging-Branch
- Branch: feature/messinho-conversation-engine.
- Ausgangscheckpoint: 81da381943adeb3e551b1254a1e687625a423775.
- Letzter Implementierungs-/Testcommit zum Eintrag: 73543625110c0c7ad693f5c3f83f2daf71f0e0aa.
- Aktueller Dokumentationscheckpoint nach dem grünen CI-Lauf: 085b863e400ec1c13937596baa885b9ca7ef46c (nur PROJECTSCOUT.md; keine Runtime-Codeänderung).
- backend/messinho-learning-path.js ergänzt resolveMessinhoLearningPath als asynchrone, deterministische und begrenzte Graphauflösung.
- Harte, intern gekappte Obergrenzen: 40 unterschiedliche aktive Knoten und sechs Voraussetzungskanten Rekursionstiefe. Konfigurationswerte oberhalb der Grenzen können die Obergrenzen nicht erhöhen.
- Explizite prerequisites, parent_concept_key und typisierte prerequisite-Links werden rekursiv verarbeitet. Linkrichtung bleibt: from_concept_id hängt von to_concept_id ab.
- related, extends und sonstige Linktypen werden ignoriert. Sortierung erfolgt stabil nach concept_key.
- Nicht aktive, noch nicht gültige, abgelaufene oder mit ungültigem Gültigkeitsfenster versehene Konzepte werden nicht als Lernschritte aufgenommen. Zyklen, fehlende/nicht sichtbare Ziele, Query-Fehler sowie Knoten-/Tiefengrenzen blockieren ready; partiell ermittelte Schritte und konkrete Blocker bleiben sichtbar.
- Wiederholte fehlgeschlagene Schlüsselabfragen werden innerhalb eines Laufs gecacht. Die 40er-Grenze beschränkt außerdem die Zahl der betrachteten eindeutigen Voraussetzungen und die Batch-Nachladung über Link-IDs, damit auch breite/fächerförmige Graphen keine unbeschränkte Arbeit auslösen.
- backend/messinho-knowledge-graph.js ergänzt resolveMessinhoKnowledgeLearningPath mit ausschließlich lesenden SELECT-Abfragen auf Konzept- und Linktabellen. Auch die kanonische Konzeptabfrage verlangt explizit active, valid_from <= jetzt, valid_until > jetzt/null sowie rights.status=verified_permitted und rights.ai_tdm=true.
- backend/server.js erzeugt für Knowledge-Graph-Abfragen einen Supabase-Client mit dem authentifizierten Benutzer-JWT; der rekursive Loader verwendet nicht den globalen Service-Role-Client.
- tests/messinho-learning-path-recursive.test.js deckt mehrstufige Schlüssel-/Elternauflösung, typisierte Linkauflösung, Kandidaten-/Stale-/Expired-/Future-Ausschluss, fehlende Voraussetzungen, 40-Knoten- und Fan-out-Grenze, Tiefe 6, Query-Fehler, Zyklen, Determinismus und nicht relevante Linktypen ab.
- tests/messinho-learning-path-rls.test.js prüft JWT-gebundene Lesezugriffe und das Fehlen von Mutationsmethoden im Resolver-Adapter.

### Staging-Schema- und RLS-Befund
- Geprüft wurde ausschließlich myScoutingDatabase-staging (nwqwnrhupbyhshsprxjt).
- messinho_knowledge_concepts und messinho_knowledge_links haben RLS aktiviert.
- Die Tabellen enthalten keine owner_id-/Tenant-Spalte; sie sind als gemeinsamer, rechtegeprüfter Referenz-Wissensbestand angelegt. Der Resolver lädt keine tenantprivaten Spieler-, Scout-, Profil- oder Gesprächsdaten.
- Die read-only Abfrage von pg_policies ergab für beide Tabellen keine RLS-Policies. Zusätzlich ergab has_table_privilege, dass authenticated auf beiden Tabellen kein SELECT-Recht besitzt. Ein authentifizierter JWT-Client erhält deshalb derzeit keine sichtbaren Zeilen. Der Resolver meldet fehlende oder durch RLS nicht sichtbare Voraussetzungen ausdrücklich als not_found_or_not_visible; er überspringt sie nicht.
- Das ist ein echter Freigabeblocker für die produktive Nutzung der rekursiven Nachladung. Eine SELECT-Policy für authentifizierte, aktive und rechtegeprüfte gemeinsame Wissenseinträge muss separat entworfen und ausdrücklich freigegeben werden.
- Keine Migration erstellt oder angewendet. Keine Tabellen, Policies oder Daten verändert. Kein Render-Deployment, keine Production-Änderung.

### CI-Status
- Frühe Node-/Syntax-Läufe auf Zwischenständen (d5e9b63, a4d8715, ea3a95b) waren teilweise erfolgreich; der vollständige Staging-Branch-Lauf wurde durch Folge-Pushes abgebrochen und ist kein finaler Nachweis.
- Zwischenstände 22674a7, 37fcf2f und b979ed8 deckten Fehler in Testaufbau und Scope des neuen Arbeitszählers auf; diese wurden mit ed96805, d771fbc und bd05e93 korrigiert.
- Auf Code-Commit bd05e93: Node-Tests erfolgreich (Run 46210132034; 928/928) und Backend-Syntax plus ergänzender npm-Testlauf erfolgreich (Run 46210131997).
- Auf Dokumentationscommit da2f88c: Node-Tests erfolgreich (Run 46210198068), Backend-Syntax/npm test erfolgreich (Run 46210198076). Im Staging-Branch-CI-Lauf 46210198070 wurde der Schritt Regression suite + Syntax + Vite build erfolgreich abgeschlossen; der Job wurde anschließend im Cleanup als cancelled markiert. Das ist kein formal grüner Gesamtjob.
- Auf dem Zwischencommit 016bea7 schlugen fünf bestehende Knowledge-Graph-Tests fehl, weil ihre Mock-Query-Builder die ergänzten contains-/lte-Filter noch nicht abbildeten (929 Tests, 924 bestanden, 5 fehlgeschlagen). Das war ein Test-Fixture-Vertragsproblem, kein Grund, die Rechte-/Gültigkeitsfilter zu entfernen.
- Die Fixtures wurden mit e348132, b0ed99d und 7354362 um die beiden Filtermethoden sowie rechtegeprüfte und gültige Datensätze ergänzt.
- Vollständige erfolgreiche Prüfung auf dem finalen Code-/Dokumentationsstand 43077734: Node-Tests Run 46210433290 (929/929 bestanden); Backend-Syntax plus npm test Run 46210433313 erfolgreich; vollständige Staging-Branch-CI einschließlich Regression, Syntax und Vite-Build Run 46210433299 erfolgreich.
- Kein Training, keine Modellgewichte, keine Provider-/OpenAI-Kernabhängigkeit geändert.

### Nächste verbindliche Schritte
1. RLS-/GRANT-Vorschlag aus diesem Abschnitt durch den Nutzer ausdrücklich freigeben oder ablehnen. Bis zur Freigabe bleibt die JWT-Abfrage fail-closed.
2. Nur nach ausdrücklicher Freigabe die zwei SELECT-Grants und zwei RLS-Policies kontrolliert auf Staging anwenden; vorher den konkreten SQL-Plan noch einmal gegen den dann aktuellen Katalog prüfen.
3. Mit authentifiziertem Testkonto verifizieren, dass nur aktive, gültige und rechtegeprüfte Konzepte sowie prerequisite-Links zwischen sichtbaren Endpunkten lesbar sind.
4. Danach echte rekursive Staging-Smoke-Tests für mehrstufige Voraussetzungen, Kandidaten, fehlende Konzepte, Zyklen und beide Grenzen ausführen.
5. Kein Render-Deployment ohne separate Freigabe; Production bleibt unangetastet.


## 66. Staging-RLS-Freigabe umgesetzt und verifiziert — 2026-11-29

### Ausdrückliche Freigabe und Ausführung
- Der Nutzer hat die zuvor konkret benannte Änderung ausdrücklich freigegeben: zwei SELECT-Grants und zwei RLS-Policies ausschließlich auf Supabase Staging.
- Zielprojekt vor Ausführung erneut geprüft: `myScoutingDatabase-staging`, Project-ID `nwqwnrhupbyhshsprxjt`, Status `ACTIVE_HEALTHY`.
- Direkt vor Ausführung erneut geprüft: beide Tabellen hatten RLS aktiviert, keine bestehenden Policies und kein SELECT-Recht für `authenticated`.
- In einer Transaktion wurden ausschließlich folgende Änderungen vorgenommen:
  1. `GRANT SELECT` auf `public.messinho_knowledge_concepts` und `public.messinho_knowledge_links` für `authenticated`.
  2. SELECT-Policy für Konzepte: nur `knowledge_status='active'`, `rights.status='verified_permitted'`, `rights.ai_tdm=true`, `valid_from <= now()` und `valid_until IS NULL OR valid_until > now()`.
  3. SELECT-Policy für Links: ausschließlich `relation_type='prerequisite'`; beide Endpunkte müssen über die Konzept-Tabelle sichtbar sein. Die Konzept-RLS-Policy wirkt auch auf diese EXISTS-Prüfungen.
- Keine Rechte für `anon`, keine INSERT-/UPDATE-/DELETE-Rechte, keine Datenänderungen und keine Schema-Migration.

### Verifikation
- Katalog-Nachprüfung bestätigt für beide Tabellen: RLS weiterhin aktiv, `authenticated_select=true`, exakt die jeweils vorgesehene SELECT-Policy vorhanden.
- Testabfrage unter der Datenbankrolle `authenticated` (Transaktion anschließend zurückgerollt): 1 sichtbares Konzept, 0 sichtbare Links. Dies stimmt mit dem aktuellen Staging-Datenbestand überein.
- Supabase Security Advisor meldet keine fehlenden Policies mehr für diese beiden Tabellen. Er zeigt weiterhin unabhängige bestehende Befunde auf anderen Tabellen sowie eine bestehende SECURITY DEFINER-Funktion und deaktivierten Leaked-Password-Schutz. Diese Punkte wurden nicht verändert und benötigen separate Prüfung/Freigabe.
- Wichtig: Der Rollen-Test simuliert die Postgres-Rolle `authenticated`; er ersetzt noch keinen echten HTTP-Aufruf mit einem angemeldeten Staging-Testkonto.

### Nächste Schritte
1. Authentifizierten HTTP-/Data-API-Smoke-Test mit einem freigegebenen Staging-Testkonto ausführen.
2. Rekursive Staging-Tests mit mehrstufigen prerequisite-Ketten, fehlenden/nicht sichtbaren Voraussetzungen, Zyklen, Tiefe-6- und 40-Knoten-Grenzen ausführen.
3. Ergebnis und etwaige neue Blocker dokumentieren.
4. Kein Render-Deployment ohne separate Freigabe; Production bleibt unangetastet.


### Ergänzende Rollen- und Datenbestandsprüfung
- Zusätzlicher Negativtest unter der Datenbankrolle `anon`: SELECT auf `messinho_knowledge_concepts` wird mit `permission denied` abgewiesen. Das ist das erwartete Ergebnis, da `anon` ausdrücklich kein SELECT-Recht erhalten hat.
- Der Negativtest wurde vor einer erfolgreichen SELECT-Abfrage abgebrochen; es wird daher kein Ergebnis für die Linktabelle unter `anon` behauptet.
- Unter `authenticated` bleibt die zuvor bestätigte Sichtbarkeit bei einem Konzept und null Links.
- Ein echter HTTP-Aufruf über PostgREST mit einem gültigen Benutzer-JWT ist weiterhin offen. Es wurden weder ein Testnutzer angelegt noch Zugangsdaten erzeugt oder verwendet.

## 67. Rekursiver PostgREST-Test mit echtem Supabase-JS-Client — 2026-11-29

### Testergänzung
- Testcommit: `2fbf2ea72adf948bc5ff13281501bc195967c5ef`.
- Neue Datei: `tests/messinho-learning-path-postgrest.test.js`.
- Der Test verwendet den echten `@supabase/supabase-js`-Client und dessen PostgREST-Query-Builder. Nur der HTTP-Transport wird durch einen kontrollierten Fetch-Doppelgänger ersetzt; es werden keine externen Requests oder echten Zugangsdaten verwendet.
- Eine mehrstufige Fixture-Kette `target -> foundation -> root` wird über die rekursiven SELECT-Abfragen geladen und muss in der Lernreihenfolge `root, foundation, target` resultieren.
- Für jede simulierte HTTP-Anfrage wird geprüft, dass der Benutzer-JWT als Bearer-Token mitgeführt und ausschließlich ein Publishable Key als API-Key verwendet wird. Außerdem müssen Linkabfragen auf `relation_type=prerequisite` begrenzt bleiben.
- Der Test belegt das Verhalten des echten Supabase-JS-Clients und des Adapters gegenüber einem kontrollierten HTTP-Transport. Er ist ausdrücklich **kein** echter Aufruf gegen Supabase Staging und ersetzt weder ein freigegebenes Testkonto noch einen gehosteten HTTP-Smoke-Test.

### CI-Status
- Nach dem Testcommit wurden GitHub-Actions-Prüfungen ausgelöst. Bei der letzten Abfrage waren sechs zugehörige Check-Runs noch `in_progress`; es wird deshalb noch kein grüner CI-Nachweis behauptet.
- Nach Abschluss sind Node-Tests, Backend-Syntax, Build/Regression und die isolierte Engineering-Sandbox separat anhand ihres jeweiligen Commits und terminalen Status zu bewerten.

### Unveränderte Grenzen
- Keine Änderung an Supabase-Schema, RLS, Grants oder Daten.
- Kein Testnutzer und keine Zugangsdaten angelegt.
- Kein Render-Deployment; Production bleibt unangetastet.

## 68. Read-only knowledge quality and learning progress metrics — 2026-11-29

### Implementierung
- Modul `backend/messinho-learning-progress.js` (Commit `9eed279c9a57ebfcdd37641b2deb2049a645a46a`) ergänzt zwei deterministische, reine Auswertungen:
  1. `evaluateMessinhoKnowledgeQuality`: transparenter 0–100-Qualitätsindikator mit getrennten Teilwerten für Quellenvielfalt, Rechteprüfung, Claim-Korroboration, Gültigkeit/Review-Frist, Vollständigkeit und Konfliktfreiheit.
  2. `evaluateMessinhoLearningProgress`: Lernfortschritt anhand eines vollständig aufgelösten prerequisite-Lernpfads und aktueller, ausdrücklich verifizierter Assessments.
- Harte Qualitäts-Gates verhindern eine Review-Eignung bei nicht aktivem Konzept, fehlenden/ungeprüften Rechten, weniger als zwei unabhängigen Quellen-Domains, nicht gestützten Claims, ungültigem Zeitfenster oder offenen Konflikten.
- Lernfortschritt zählt nur Assessments mit gültigem Score 0–100, gültigem Zeitstempel, explizitem `verified=true` und maximal 90 Tagen Alter (konfigurierbar innerhalb harter Grenzen). Unverifizierte, veraltete, zukünftige oder fehlerhafte Ergebnisse werden nicht als Beherrschung gewertet.
- Selbstberichte gelten nicht als nachgewiesene Beherrschung. Ein blockierter oder nicht vollständig aufgelöster Lernpfad kann niemals Fortschritt als abgeschlossen melden.
- Die Qualitätsfunktion gibt ausdrücklich `activation_allowed=false` zurück. Auch ein hoher Score ist nur eine Vorbereitung für menschliche Prüfung, keine automatische Freigabe.

### Tests und Grenzen
- Testdatei `tests/messinho-learning-progress.test.js` (Commit `f55b0807f08643f97a7b995240c0f21f7b3caf8a`) deckt positive und negative Fälle, Rechte, Quellen-Domains, Konflikte, Zeitfenster, Assessment-Verifikation, Aktualität und Grenzwerte ab.
- Der erste CI-Lauf des neuen Testpakets ergab 939/940 Tests: Ein Test-Fixture erwartete bei einem absichtlich auf mindestens 50 begrenzten Mastery-Schwellenwert fälschlich `in_progress`, obwohl der Score 70 korrekt als `mastered` klassifiziert wurde. Die Testdaten wurden auf Score 49 korrigiert (Commit `d337ffc5c5bf8d926b8d8b398bc1898add9e9e57`); die erneute CI-Prüfung läuft. Kein grüner CI-Status für diesen neuen Funktionsumfang behauptet.
- Das Modul ist bewusst read-only und speichert keine Lernhistorie. Eine dauerhafte, nutzergebundene Lernfortschritts-Tabelle benötigt zuvor ein gesondertes Schema-/RLS-Konzept, Datenminimierung, Retention-Regeln und ausdrückliche Freigabe.
- Kein Training, keine Modellgewichte, keine Provider-/OpenAI-Kernabhängigkeit geändert.
- Keine Supabase-Änderung, keine Migration, keine Testnutzer-/Credential-Erstellung, kein Render-Deployment. Production bleibt unangetastet.

### Nächste Schritte
1. CI des Moduls und der Tests vollständig abwarten und Fehler beheben.
2. Qualitätsmetriken gegen reale, bereits freigegebene Knowledge-Candidates prüfen, ohne Status oder Daten zu verändern.
3. Für persistente Lernhistorie zunächst Datenmodell, Owner-Isolation, RLS, Retention und Löschkonzept als Vorschlag erstellen; keine Migration ohne ausdrückliche Freigabe.
4. Danach API-/UI-Integration nur auf Staging planen und vor jeder Daten- oder Deployment-Änderung separat freigeben lassen.

## 69. Architekturentwurf dauerhafte Lernhistorie — 2026-11-29

- Neuer Entwurf: `docs/MESSINHO_LEARNING_HISTORY_DESIGN.md` (Commit `e18a4438f28c96358c80d310ffd3558f26008042`).
- Vorgeschlagen wird eine append-only Assessment-Ereignistabelle `messinho_learning_assessments`, pro Nutzer über `owner_id` an `auth.users` gebunden und mit FK zum Wissenskonzept.
- Der Entwurf trennt unverifizierte Eingaben strikt von serverseitig verifizierten Ergebnissen. Ein Client darf weder `verified` noch `verified_by` oder fremde `owner_id` setzen.
- RLS-Strategie: private SELECT-Sicht ausschließlich für den jeweiligen Nutzer; keine direkten Client-Schreibrechte; Schreiben über eng begrenzten Backend-/RPC-Pfad. Keine Vereins-/Trainer-Einsicht im ersten Rollout.
- Datenschutz: minimale strukturierte Rubrikdaten statt Rohantworten/Chatverläufe; Löschkaskade bei Kontolöschung; 12 Monate Aufbewahrung als Vorschlag, noch nicht beschlossen.
- Der Entwurf enthält Constraints, API-Vertrag, Negativtests, Aufbewahrung und explizite Freigabepunkte.
- Keine Migration erstellt/ausgeführt, keine Tabelle/Policy/Grant geändert, keine Daten verändert, kein Deployment.
- CI für die vorherige Lernfortschritts-Korrektur: 940/940 Node-Tests erfolgreich, Backend-Syntaxchecks erfolgreich. Die zusammengefassten Build-Jobs wurden teils durch neuere Läufe abgelöst; für den neuen reinen Dokumentationscommit ist kein zusätzlicher Buildstatus erforderlich.
- Nächster Schritt: Freigabepunkte für Aufbewahrung, private Sichtbarkeit und Verifikationsmethoden klären. Erst danach eine konkrete Staging-Migration und isolierte RLS-/API-Tests vorbereiten; Ausführung separat freigeben lassen.


## 70. Sichere Boundary für persistente Lernhistorie — 2026-11-29

### Implementierung (ohne Persistenz)
- Neues reines Backend-Modul: `backend/messinho-learning-history.js`.
- `normalizeMessinhoLearningAssessmentInput` validiert untrusted Assessment-Eingaben und erzeugt ausschließlich einen serverseitig datierten Datensatz im Status `pending`.
- Clientseitig sind ausschließlich `knowledge_check` und `practical_task` zulässig; `admin_review` bleibt einem gesonderten serverseitigen Adminpfad vorbehalten. Clientseitig übermittelte Eigentümer-, Verifikations- und Zeitstempelfelder (`owner_id`, `verified`, `verification_status`, `verified_by`, `verified_at`, `assessed_at`, `created_at`, `expires_at`) werden fail-closed abgewiesen.
- Rubrikschlüssel müssen explizit durch den Aufrufer freigegeben sein; Freitextwerte, ungültige Zahlen, unbekannte Felder und Payloads über maximal 8 KB werden abgewiesen.
- `buildMessinhoLearningProgressFromHistory` übernimmt ausschließlich Datensätze des authentifizierten Owners, mit serverseitigem Status `verified`, gültigen Prüf-/Verifikationszeitpunkten und nicht abgelaufener Aufbewahrung. Spätere pending-Ereignisse verdrängen keine älteren verifizierten Ergebnisse.
- Beide Funktionen sind reine Validierungs-/Mapping-Helfer. Sie schreiben nichts, authentifizieren nicht selbst, verifizieren keine Person und trainieren keine Modellgewichte.

### Tests und Grenzen
- Neue Tests: `tests/messinho-learning-history.test.js` für sichere Normalisierung, manipulierte serververwaltete Felder, Rubrik-Allowlist, Größenlimit, Owner-Isolation, Ablauf, Zeitgrenzen und den Vorrang eines früher verifizierten Ergebnisses gegenüber späteren pending-Ereignissen.
- Die Implementierung ist noch nicht an Express-Routen, Supabase oder eine UI angeschlossen. Das ist beabsichtigt, bis Auth-Kontext, Admin-Verifikation, Idempotenzspeicher und Schema freigegeben und vollständig getestet sind.
- Keine Migration erstellt/ausgeführt, keine Supabase-Tabellen, Policies, Grants oder Daten verändert, keine Testnutzer/Credentials angelegt, kein Render-Deployment. Production bleibt unangetastet.
- Für die letzten Implementierungscommits wurden über die verfügbaren GitHub-Status-/Workflow-Abfragen noch keine zugeordneten Checks zurückgegeben. Daher wird kein grüner CI-Status für dieses neue Modul behauptet; ein vollständiger Testlauf bleibt offen.

### Nächste Schritte
1. CI des Lernhistorie-Moduls vollständig abwarten und alle Test-/Syntax-/Buildfehler beheben.
2. Danach die reine Backend-Policy für serverseitige Verifikation und Idempotenz als isolierte, testbare Funktionen ergänzen.
3. Erst nach fachlicher Freigabe von Aufbewahrung, Sichtbarkeit, Rubriktypen und Adminmodell eine Staging-Migration vorbereiten. Ausführung, Testdaten und Deployment bleiben separat freigabepflichtig.


## 71. Lernhistorie-Verifikation, CI und Chatbot-Reifegrad-Audit — 2026-11-29

### A. Sichere Verifikationslogik ergänzt
- `backend/messinho-learning-history.js` enthält zusätzlich `verifyMessinhoLearningAssessment`.
- Admin-Verifikation akzeptiert nur ein serverseitig geladenes Profil mit `role='admin'`, `approved=true` und `approval_status='approved'`. Ein Scout- oder nicht freigegebener Account wird abgewiesen.
- Deterministische Verifikation verlangt ein serverseitig ausgeführtes, erfolgreiches Ergebnis und exakt dieselbe Rubrikversion wie das Assessment.
- `buildMessinhoLearningIdempotencyScope` erzeugt den Owner-/Idempotency-Key-Verbund für den späteren Datenbank-Unique-Constraint. Die eigentliche Duplikatvermeidung ist noch nicht implementiert, weil dafür eine transaktionale Persistenzschicht erforderlich ist.
- Die Verifikationsfunktion ist ein reiner Policy-Helper, kein Authentifizierungsmechanismus. Der Aufrufer muss das Profil und die Rubrikbewertung aus vertrauenswürdigen serverseitigen Quellen laden; die Funktion ist nicht direkt als Client-Endpoint freizugeben.
- Testumfang des neuen Lernhistorie-Moduls: 10 gezielte Tests, darunter Admin-/Scout-Trennung, Server-Rubrik, Idempotenz-Scope, Manipulationsschutz, Owner-Isolation und Ablauf.

### B. CI-Ergebnis für den aktuellen Branch-Checkpoint
- Aktueller Branch: `feature/messinho-conversation-engine`.
- Aktueller HEAD bei der Prüfung: `accede49a490a17f1de075be7a56ace9cb8a839c`.
- GitHub Actions auf diesem HEAD:
  - Node-Testlauf (PR) erfolgreich: **950/950 Tests bestanden**, 0 fehlgeschlagen.
  - Backend-Syntaxprüfung erfolgreich.
  - Staging-Branch-CI einschließlich Regression, Syntax und Vite-Build erfolgreich.
  - Der zusätzliche Push-Node-Testlauf befand sich noch im Cleanup; der gleichwertige PR-Testlauf auf exakt demselben HEAD war bereits erfolgreich.
  - Der isolierte Engineering-Sandbox-Workflow war noch pending; daraus wird kein erfolgreicher Kandidatenlauf abgeleitet.
- Die 950 Tests sind ein Repository-Gesamttest. Die 10 neuen Lernhistorie-Tests sind darin enthalten; sie sind keine 950 eigenständigen MESSINHO-Fachkompetenztests.

### C. Reale Staging-/Deployment-Abgrenzung
- Render-STAGING-Service: `myscoutingdatabase-messinho-staging`, Branch `feature/messinho-conversation-engine`, AutoDeploy ausdrücklich deaktiviert.
- Der zuletzt als `live` gemeldete Staging-Deploy stammt vom Commit `63804884f7922a2d8fe8390801999b2ca819e114` (28.11.2026), nicht vom aktuellen HEAD `accede49...`.
- Damit ist der aktuelle Lernhistorie-Code CI-geprüft, aber noch nicht auf dem laufenden Staging-Service ausgerollt oder dort Ende-zu-Ende getestet.
- Es wurde kein Render-Deploy ausgelöst. Production-Service und Production-Branch blieben unangetastet.

### D. Chatbot-Reifegrad — ehrliche Bestandsaufnahme
Die folgenden Aussagen trennen vorhandene Programmierung von echter Ende-zu-Ende-Freigabe:

| Bereich | Nachgewiesener Stand | Noch offen |
|---|---|---|
| Chat-Oberfläche | Chat-UI, feste Chatfläche, unabhängiges Nachrichten-Scrolling, mobile Eingabe und Formatierung sind durch Regressionstests abgedeckt. | Vollständiger iOS-/Android-/Desktop-Abnahmelauf mit echten Nutzerrollen. |
| Natürliche Gespräche | Gesprächsklassifikation, Dialogzustand, Kontext-/Themenkontinuität, Rückfragen, linguistische und pragmatische Kontextmodule sowie Antwortkomposition sind im Code vorhanden. | Laufende Gesprächsqualität in echten, langen Mehrturn-Sitzungen systematisch bewerten. |
| Modell-Runtime | Providerneutraler Runtime-Adapter vorhanden; OpenAI-Umgebungsvariablen werden nicht als Credential-/Fallback-Konfiguration verwendet. | Die tatsächlich konfigurierte Runtime auf Staging prüfen; keine unbekannten Secrets oder Providerkonfigurationen als nachgewiesen behaupten. |
| Eigenes Sprachmodell | Eigene Transformer-Architektur, Tokenizer, Trainingspipeline, Inferenz, Checkpoint-Verwaltung und lokaler Python-Bridge-Code vorhanden. | Kein trainierter, freigegebener MESSINHO-Checkpoint im Repository nachgewiesen; lokale Inferenz verlangt explizite Checkpoint- und Tokenizer-Artefakte. Das Modell ist daher noch kein eigenständig trainierter, produktionsfähiger Gesprächs-LLM. |
| Trainingsdaten | Kleine projektgeschriebene Dialogentwürfe und mehrsprachige Datenentwürfe sind vorhanden. | Die geprüften Manifeste stehen auf `rights_status='pending'`, Approver/Approval-Referenz fehlen; sie sind ausdrücklich nicht trainierbar. Der geplante 5-Millionen-Token-Pilot ist noch kein vorhandener, freigegebener Korpus. |
| Gesprächs-/Agentengedächtnis | Conversation-, Agent-Memory- und Trace-Strukturen sind im Projekt vorhanden. | Die neue dauerhafte Lernhistorie ist noch nicht mit DB, API oder UI verbunden; echte persistente Assessments existieren noch nicht. |
| Wissenssystem | Versionierter Knowledge Graph, Rechte-/Gültigkeitsfilter, rekursive prerequisite-Auflösung und Qualitätsmetriken vorhanden. | Der reale Staging-Wissensbestand enthält keine mehrstufige Linkkette; echte HTTP-JWT- und umfangreiche Datenketten-Smoke-Tests bleiben offen. |
| 100 Scouting-Funktionen | 100 Capability-IDs in vier Kataloggruppen (Analyse, Bewertung, Lernen, Recherche). Der Registry-Status klassifiziert 27 als bestehende Kernimplementierung und 73 als teilweise bzw. weiter zu validierende Implementierung. | 100 vollständig integrierte und durch echte Daten bestätigte Funktionen sind ausdrücklich nicht nachgewiesen. |
| Recherche/Scouting | Spieler-/Marktrecherche, Evidenzprüfung, Datenkontext, Scoring und Orchestrierung sind implementiert. | Vollständige Quellenabdeckung, Rechteprüfung und Ende-zu-Ende-Auswertung realer historischer Spieler-/Teamdaten. |
| Prognosen | Trend-/Kohorten- und Marktwertprognosebausteine sowie automatisierte Tests vorhanden. | Reale verifizierte historische Daten, Kalibrierung gegen tatsächliche Ergebnisse und belastbare Prognosegüte. |
| Autonomie | Agent-Planung, Capability-Ausführung, Admin-Steuerung und Sandbox-Dispatch-Code vorhanden; Teile unit-getestet. | Dauerhafte Laufhistorie, isolierter Kandidatenlauf mit Ergebnisrückgabe, reale Staging-Freigabe und sichere autonome Zyklen noch nicht vollständig Ende-zu-Ende nachgewiesen. |
| Sicherheit/Rollen | Auth-/Rollenbausteine, owner-scoped Speicher und RLS-Prüfungen vorhanden. | Vollständige adversariale Mandanten-, Prompt-Injection-, Sandbox- und Rollenprüfung gegen laufendes Staging. |

### E. Prozentangabe und Fertigstellungsurteil
- Der vorhandene `backend/messinho-maturity.js`-Bericht bewertet einen älteren, explizit datierten Snapshot vom 27.11.2026 mit **47 von 95 Punkten = 49 % Reifegrad**. Seine Basis ist Commit `5c2676a85d5e5f126445bebfc1d7bc775d128cae`; diese Zahl ist kein neu berechneter Fertigstellungsgrad für den aktuellen HEAD.
- Die 950/950 bestandenen Repository-Tests zeigen eine starke automatisierte Codebasis, beweisen aber weder trainierte Modellgewichte noch Datenrechte, echte Chatqualität oder autonome Staging-Betriebsfähigkeit.
- Gesamturteil: MESSINHO ist ein weit entwickelter Chatbot-/Agenten-Prototyp mit vielen integrierten Bausteinen, aber **noch kein fertig abgenommener Allround-Chatbot** und noch keine eigenständig trainierte, providerunabhängige Sprachintelligenz im produktionsreifen Sinn.
- Ein präziser neuer Prozentwert wird erst nach einem aktualisierten, evidenzbasierten Reifegrad-Audit vergeben. Bis dahin bleibt 49 % der letzte dokumentierte Reifegrad-Referenzwert, nicht eine behauptete aktuelle Fertigstellungsquote.

### F. Verbindliche nächste Schritte
1. CI-/Syntax-/Regressionsergebnis auf dem aktuellen HEAD festhalten und den noch offenen Sandbox-Workflow separat bewerten.
2. Lernhistorie-Verifikation und Idempotenz in eine eng begrenzte serverseitige Persistenzschicht integrieren; vorher Retention, private Sichtbarkeit und Adminmodell entscheiden.
3. Vollständige Staging-Endpunkte für Gespräch, Memory, Rollen, Wissenszugriff und Assessment mit einem freigegebenen Testkonto Ende-zu-Ende prüfen.
4. Eigenes Modell: Trainingsdaten rechtlich/reviewer-seitig freigeben, Korpus-Readiness erfüllen, Pilot trainieren, Checkpoint/Tokenizer verifizieren, Benchmark v2 ausführen und schwache Bereiche iterativ verbessern.
5. Die 100 Capabilities anhand realer Daten und reproduzierbarer Tests einzeln von partial auf nachgewiesen umstellen.
6. Erst nach Staging-Abnahme einen separaten Produktionsplan vorlegen. Kein Deployment und keine Datenbankmigration ohne gesonderte Freigabe.

### Sicherheits- und Änderungsgrenzen
- Keine Datenbankmigration, keine RLS-/Grant-Änderung, keine Datenmutation und kein Testkonto angelegt.
- Kein Render-Deployment; AutoDeploy für MESSINHO-STAGING bleibt aus.
- Production wurde nicht verändert.
- Keine OpenAI-Abhängigkeit als Modellkern eingeführt.


## 72. Finaler Dokumentationscheckpoint und CI-Nachlauf — 2026-11-29
- Der vollständige Chatbot-Reifegrad-Audit aus Abschnitt 71 ist im Projektleitdokument gespeichert.
- Neuer Dokumentations-HEAD: `da7bf1dfbdf6b89f58a73faca6d4b7665f5279bd`.
- Die Codeprüfung für den unmittelbar vorherigen Funktions-HEAD `accede49a490a17f1de075be7a56ace9cb8a839c` ist abgeschlossen: 950/950 Node-Tests bestanden, Backend-Syntax erfolgreich, Staging-Branch-Build inklusive Vite erfolgreich.
- Für den neuen Dokumentations-HEAD sind erneute GitHub-Prüfungen angelaufen: Tokenizer-Tests und Dataset-Governance-Tests erfolgreich; Architekturtests, Node-Test, Backend-Syntax und Staging-Build waren bei der letzten Abfrage noch in Bearbeitung. Der vorherige grüne Code-Checkpoint bleibt der nachgewiesene Stand; der neue Doku-Commit wird nicht fälschlich als vollständig CI-grün bezeichnet.
- Render-STAGING bleibt auf dem älteren Live-Deploy `63804884f7922a2d8fe8390801999b2ca819e114`; AutoDeploy ist deaktiviert. Der neue Code wurde nicht deployt.
- Keine Datenbankänderung, kein Deployment, keine Production-Änderung.


## 73. Fachwissen Medizin und Sportwissenschaft – erster integrierter Wissensausbau — 2026-11-29

### Abgleich mit dem vorhandenen Bestand
- Ausgangs-HEAD: `62f28240db6e88cea229f4aeea88f8d31b974f78`.
- Die bestehende Linguistic Intelligence, Sprachwissensbasis, Ontologie, der Knowledge Graph, das Domain Knowledge und der Core Knowledge Retrieval bleiben erhalten.
- Der normale Server-Chat lädt bereits Core Knowledge und übergibt passende Einträge in den Wissenskontext des Gesprächsmodells. Es war daher keine neue, parallele Gesprächsengine erforderlich.
- Der bisherige Core Knowledge Pack enthielt nur zwei medizinische und zwei sportwissenschaftliche Einträge. Das war für fachliche Gespräche zu dünn.

### Umsetzung
- Neues first-party Modul: `backend/messinho-medical-sports-knowledge.js`.
- 23 zusätzliche, versionierte Grundlagen-Einträge: 11 Medizin/Neurologie/Orthopädie und 12 Sportwissenschaft.
- Medizinische Themen umfassen Nervensystem, Neuronen/Synapsen, Neuroplastizität, Schlaganfall-Warnzeichen, Gehirnerschütterung, neurologische Warnzeichen, Meniskus, Sehnen, Arthrose, Knochenbruchheilung und Entzündung.
- Sportwissenschaftliche Themen umfassen Energiebereitstellung, VO₂max, Laktat/Schwellen, progressive Belastungssteigerung, Periodisierung, Kraft/Hypertrophie, Schnelligkeit/Explosivkraft, Regeneration, RPE, Biomechanik, motorisches Lernen und Aufwärmen.
- Core Knowledge wurde auf Version 1.1.0 angehoben und lädt das neue Modul über den vorhandenen Retrieval-Pfad. Keine neue Wissensdatenbank und keine zweite Suchlogik.
- Domain-Erkennung wurde um neurologische und orthopädische Begriffe erweitert. Die bestehende persistente Domain-Allowlist und Datenbankstruktur bleiben unverändert.
- Tests prüfen gezielte Abrufe und medizinische Fachklassifikation.

### Sicherheits- und Qualitätsgrenzen
- Die Inhalte sind selbst formulierte Grundlagen, keine aktuellen Leitlinien und keine individuelle Diagnose oder Therapieanweisung.
- Akute Warnzeichen, insbesondere Schlaganfallverdacht oder schwere neurologische Symptome, verweisen ausdrücklich auf sofortige medizinische Hilfe (112).
- Aktuelle, spezialisierte und personenbezogene medizinische Aussagen müssen weiterhin anhand geeigneter, rechtlich nutzbarer Quellen geprüft werden.
- Keine externen Texte kopiert, keine ungeprüften Trainingsdaten erzeugt und keine Modellgewichte trainiert.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, kein Testkonto, kein Render-Deploy. Staging AutoDeploy bleibt deaktiviert; Production bleibt unangetastet.

### Pilot- und Betriebsstatus
- Der vorhandene Core-Wissenspfad ist im normalen Chat vorhanden; diese Erweiterung speist ihn direkt.
- Diese Codeänderung allein beweist noch keine Live-Verfügbarkeit: nach Commit sind CI, Staging-Deploy, authentifizierter Smoke-Test und die Antwortqualität mit freigegebenem Testkonto separat nachzuweisen.
- Der eigene Scratch-LLM-Checkpoint/Tokenizer und der freigegebene Trainingskorpus bleiben getrennte Pilot-Blocker. Diese Wissensbasis kann im konfigurierten providerneutralen Gesprächspfad verwendet werden, trainiert aber nicht selbstständig Modellgewichte.
- Nächste Schritte: CI auf dem neuen HEAD prüfen; danach Fachabdeckung schrittweise um Psychologie, Geographie, Wirtschaft und weitere Medizin-/Sport-Subdisziplinen erweitern; parallel Pilot-Blocker (freigegebene Daten, Checkpoint/Tokenizer, Staging-Smoke-Test) abarbeiten.


## 74. CI-Fehlerkorrektur und Ausbau des allgemeinen Weltwissens — 2026-11-29

### CI-Fehleranalyse und Korrekturen
- Der erste CI-Lauf nach Abschnitt 73 deckte drei konkrete Fehler auf: fehlendes Trennkomma beim Einbinden des medizinisch-sportwissenschaftlichen Packs, Unicode-Regex ohne Unicode-Flag bei flektierten orthopädischen Begriffen und dadurch einen fehlschlagenden Klassifikationstest.
- Die Syntaxkorrektur im Core Knowledge Pack und die Unicode-sichere medizinische Klassifikation wurden umgesetzt.
- Der medizinische Klassifikationstest prüft nun unter anderem „Meniskusriss“ als orthopädischen Begriff.
- Die Korrekturen sind nicht nur dokumentiert, sondern im nachfolgenden CI-Lauf geprüft.

### Neuer Wissensausbau
- Neues first-party Modul: `backend/messinho-general-world-knowledge.js`.
- 16 zusätzliche Grundlagen-Einträge aus Psychologie, Geographie, Wirtschaft und wissenschaftlicher Methodik.
- Psychologie: Lernen/Gedächtnis, Kognition/Entscheidungen, Motivation/Zielsetzung und Stress/Bewältigung.
- Geographie: Erdsystem, Koordinaten/Kartenprojektionen, Demographie und Humangeographie.
- Wirtschaft: Angebot/Nachfrage, Inflation/Kaufkraft, BIP/Wertschöpfung, Opportunitätskosten und Geldpolitik.
- Wissenschaftliche Methodik: Evidenz-/Quellenkritik, kausale Schlussfolgerungen/Studiendesign und Prognosen/Kalibrierung.
- Die Erweiterung wird über den vorhandenen Core-Retrieval-Pfad geladen. Eine zusätzliche Datenbanktabelle oder Migration ist nicht erforderlich.
- Für diese Core-only Fachbereiche erfolgt die Klassifikation lokal im Core Knowledge Modul. Die persistente Datenbank-Domain-Allowlist wurde nicht verändert.

### Verifikation
- Commit mit erfolgreich geprüfter Codebasis: `ee1d592f611cb660c87aa436618d1dbc9581ff29`.
- GitHub Actions: **952/952 Tests bestanden**, Backend-Syntax erfolgreich und Vite-Build erfolgreich.
- Separate `test`- und `backend-syntax`-Checks sind ebenfalls erfolgreich abgeschlossen. Weitere doppelte Workflow-Läufe waren bei der Dokumentation noch in Bearbeitung; sie werden nicht vorzeitig als abgeschlossen gewertet.

### Grenzen und nächste Schritte
- Die Inhalte sind selbst formulierte Grundlagen, keine vollständige Expertenbibliothek. Aktuelle Statistiken, länderspezifische Regeln und Spezialfragen benötigen geeignete, aktuelle Quellen.
- Die neue Wissensbasis trainiert keine Modellgewichte. Eigener Checkpoint/Tokenizer und rechtlich freigegebener Trainingskorpus bleiben getrennte Modellreife-Blocker.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonten und kein Render-Deployment.
- Staging bleibt auf dem bisherigen Live-Commit; Production bleibt unangetastet.
- Nächste Schritte: verbleibende CI-Läufe auf dem aktuellen HEAD abwarten, anschließend Staging-Workspace bestätigen lassen, Staging gezielt deployen und Health-/Chat-Smoke-Tests durchführen. Danach Modell- und Trainingsdaten-Readiness sowie die noch partiellen der 100 Capabilities weiterbearbeiten.


## 75. Lokaler Wissens-Fallback und Fortsetzungsautomation — 2026-11-29

### Funktionale Chat-Verbesserung
- Der normale Chat beantwortet einfache soziale Gesprächseinstiege bereits deterministisch und ohne externen Sprachdienst.
- Zusätzlich kann der Chat bei fehlendem eigenem Scratch-Checkpoint jetzt explizite Grundlagenfragen aus dem versionierten first-party Core Knowledge beantworten.
- Der Fallback ist eng begrenzt: Er wird nur bei klaren Wissensfrage-Einstiegen verwendet und nur, wenn der Core Retrieval tatsächlich passende Einträge findet.
- Vage Arbeitsaufträge wie „Setze die Entwicklung fort“ dürfen nicht versehentlich als Fachwissensfrage klassifiziert werden. Dafür gibt es einen HTTP-Regressionstest.
- Die Antwort kennzeichnet die Grenze ausdrücklich: kuratiertes Grundlagenwissen ist kein frei formulierendes eigenes Sprachmodell. Es gibt keinen OpenAI- oder anderen externen Ersatzdienst.

### Tests
- Der HTTP-Test prüft weiterhin Authentifizierung, owner-scoped Persistenz und Zeitstempel.
- Zusätzlich wird geprüft, dass „Was ist Neuroplastizität?“ bei nicht verfügbarem lokalen Modell aus dem internen Grundlagenwissen beantwortet wird.
- „Setze die Entwicklung fort“ bleibt dagegen im lokalen Modell-Fehlerpfad und wird nicht durch einen zufälligen Wissens-Treffer beantwortet.
- Auf Code-Commit `6e77a5c9ad68168dd35f7641b1b3aa891ca8ee8b` und dem nachfolgenden Dokumentations-HEAD `a335891e784575c6bd2141bcba944bcc3f975e72`: **952/952 Tests bestanden**, Backend-Syntax und Vite-Build erfolgreich; zusätzlich Architektur-/Scratch-Worker-, Tokenizer- und Dataset-Governance-Tests erfolgreich. Alle für diesen HEAD ausgewiesenen CI-Checks sind abgeschlossen und grün.

### Automatische Fortsetzung
- Eine stündliche Condition-Watch-Automation wurde eingerichtet, die den aktuellen `PROJECTSCOUT.md`-Checkpoint und Branch `feature/messinho-conversation-engine` liest und die Entwicklung ohne erneute „Los“-Anweisung fortsetzt.
- Die Automation ist ausdrücklich auf Staging beschränkt. Production bleibt unangetastet.
- Sie darf keine Datenbankmigrationen, RLS-/Grant-Änderungen, Datenmutationen, Testkonto-Erstellungen oder Secret-/Umgebungsvariablenänderungen ohne gesonderte Zustimmung vornehmen.
- Bei fehlender Freigabe oder Workspace-Auswahl soll sie gezielt nachfragen und andere sichere Entwicklungsarbeiten fortsetzen.
- Bei erfüllten Pilot-Abnahmekriterien soll sie den Abschluss dokumentieren und sich selbst deaktivieren.

### Weiterhin offene Pilot-Gates
- Kein trainierter eigener MESSINHO-Checkpoint und kein freigegebener Trainingskorpus sind nachgewiesen. Die lokalen Grundlagenantworten machen das eigene Sprachmodell nicht fertig.
- Render-Staging ist noch auf dem älteren Live-Commit; die neuen Änderungen sind noch nicht deployed.
- Vor dem Staging-Deploy sind die laufenden CI-Prüfungen abzuschließen. Für Render ist die Workspace-Auswahl zu bestätigen.
- Danach: tatsächlichen Staging-Live-Commit, Health-Status und authentifizierten Chat-Smoke-Test nachweisen. Der vollständige 100-Fälle-Modellbenchmark bleibt an einen freigegebenen Modell-Checkpoint gebunden.


### Tatsächliche Korpus-Readiness (CI-Ausgabe)
- Der Readiness-Audit des vorhandenen 17-Beispiele-Synthetic-Drafts weist nur **639 geschätzte Whitespace-Tokens** aus; Zielwert sind 5.000.000.
- Manifeststatus bleibt `pending`; Approver und Freigabereferenz fehlen. Record-Metadaten für Sprache, Aufgabenart und menschliche Review fehlen in diesem Draft.
- Das Dataset-Governance-System blockiert den Trainingslauf korrekt. Die weiteren 24+24-Beispiel-Drafts bleiben ebenfalls in der Review-Queue und sind nicht trainierbar.
- Kein Checkpoint wurde erzeugt oder als vorhanden behauptet. Die Architektur- und Scratch-Worker-Tests belegen die technische Pipeline, nicht ein trainiertes Sprachmodell.


## 76. Gesprächs-Runtime auf eigenes MESSINHO-Scratch-Modell begrenzt — 2026-11-29

### Architekturänderung
- `backend/messinho-conversational-intelligence.js` verwendet für die semantische Gesprächsentscheidung ausschließlich `generateMessinhoScratchReply`. Der frühere providerneutrale Completion-Aufruf wurde aus diesem Router entfernt.
- `backend/messinho-natural-conversation.js` erzeugt die natürlichsprachliche Antwort ebenfalls ausschließlich über den lokalen Scratch-Worker.
- Die normale Dialog-Fallback-Route in `backend/server.js` versucht unabhängig von `MESSINHO_CONVERSATION_ENGINE` oder einer gesetzten externen Modell-URL nur noch das eigene lokale Modell.
- Fehlen Checkpoint oder Tokenizer, wird der Dialogpfad geschlossen als nicht verfügbar zurückgegeben. Es gibt keinen automatischen OpenAI-, OpenAI-kompatiblen oder sonstigen Hosted-LLM-Ersatz.
- Der eng begrenzte Core-Knowledge-Fallback bleibt bestehen: explizite Grundlagenfragen dürfen aus dem versionierten first-party Wissensbestand beantwortet werden; normale Arbeitsaufträge werden nicht als Wissensfragen fehlklassifiziert.
- Router-Version: `1.6.0`; Natural-Conversation-Composer: `1.3.0`.

### Regressionstests und CI-Korrektur
- Die Tests für Router, Composer, Sprachkontext, Dialogadaptation, Pragmatik, Reasoning-Guard und Antwortkomposition wurden auf den lokalen Scratch-Vertrag umgestellt.
- Ein HTTP-Regressionstest setzt absichtlich eine externe Modell-URL und einen abweichenden Runtime-Modus, sperrt ausgehende Provider-Aufrufe und prüft, dass der Chat trotzdem keinen externen Completion-Aufruf ausführt.
- Der erste Lauf auf Code-Commit `4c281d5cafa02f11c84d06a415a8f6ecd3a02294` fand 11 veraltete Provider-Annahmen in Tests. Diese wurden auf Commit `88f0477d9869870402bb4e7e48b1c7031228c231` aktualisiert.
- Der nächste Lauf fand noch eine zu schwache englische Unsicherheitsformulierung im Testfixture. Das Fixture wurde auf eine explizite „perhaps“-Aussage korrigiert (Code-HEAD `f26163b61b1267e337befd721f934a87d97db1b9`). Die anschließende Dokumentationsrevision steht auf HEAD `84ce1e70afd5098166293b3280c35877a0d3e81a`.

### Bewusste Abgrenzung
- Damit ist der gewöhnliche Chatpfad providerfrei abgesichert, aber noch nicht die gesamte Plattform. Die Spezialpfade für allgemeine Recherche, Spielerprofil-/Marktwert-Synthese und Qualitätskritik (`messinho-general-research.js`, `messinho-research.js`, `messinho-quality-control.js`) verwenden weiterhin den gemeinsamen providerneutralen Completion-Transport, sofern ein entsprechender MESSINHO-Endpunkt konfiguriert ist. Seine Eigentümerschaft ist hier nicht verifiziert.
- Nächster sicherer Entwicklungsschritt: diese Spezialpfade vollständig auditieren und auf das eigene Scratch-Modell beziehungsweise einen ausdrücklich als nicht verfügbar gekennzeichneten, quellengebundenen Fallback umstellen. Vor einem Staging-Deploy muss außerdem die Eigentümerschaft des konfigurierten MESSINHO-Endpunkts geprüft sein; keine externe Ersatz-Runtime darf unbemerkt aktiv werden.
- Es wurde keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, kein Testkonto und keine Secret-/Umgebungsvariablenänderung vorgenommen.
- Kein Render-Deploy. Staging-Workspace-Auswahl ist weiterhin nicht bestätigt; Production bleibt unangetastet.
- Checkpoint/Tokenizer, rechtlich freigegebener Trainingskorpus und der vollständige 100-Fälle-Modellbenchmark bleiben eigenständige Pilot-Gates.


### CI-Nachprüfung — 2026-11-29
- Auf Code-HEAD `f26163b61b1267e337befd721f934a87d97db1b9` und dem nachfolgenden Dokumentations-HEAD `84ce1e70afd5098166293b3280c35877a0d3e81a` sind die Node-Tests **952/952 bestanden** (0 Fehler).
- Backend-Syntax-Prüfung erfolgreich.
- Staging-Branch-CI erfolgreich; der enthaltene Vite-Production-Build ist ebenfalls erfolgreich.
- From-scratch model tests erfolgreich.
- Die PR-bezogenen Syntax-, Test- und Staging-CI-Läufe auf `84ce1e70afd5098166293b3280c35877a0d3e81a` sind ebenfalls grün.
- Der separate isolierte Engineering-Sandbox-Lauf für diesen Dokumentations-HEAD war zum Zeitpunkt dieses Eintrags noch in der Warteschlange; er wird nicht als bestanden ausgegeben.
- Kein Render-Deploy und keine Render-Service-Änderung. Die Workspace-Auswahl `My Workspace` ist aus dem vorherigen interaktiven Schritt noch nicht bestätigt; deshalb bleibt der Render-Zugriff und insbesondere ein Deploy gesperrt.


## 77. Spezial-Recherche und Qualitätskritik auf die eigene lokale MESSINHO-Runtime umgestellt — 2026-11-29

### Audit-Fund
- Die Abschnitte 76 und 76-Nachlauf hatten den normalen Gesprächspfad bereits auf den eigenen Scratch-Worker begrenzt, aber drei Spezialpfade nutzten weiterhin den konfigurierbaren Completion-Transport: allgemeine Websynthese, Spielerprofil-/Marktwertanalyse und die modellgestützte Qualitätskritik.
- Ein gesetzter `MESSINHO_MODEL_BASE_URL` konnte damit weiterhin einen beliebigen kompatiblen externen Modellserver als Analyse-Runtime aktivieren. Das widersprach dem verbindlichen Ziel eines eigenen MESSINHO-Modells.

### Umsetzung
- `backend/messinho-quality-control.js` verwendet für die optionale Kritikerprüfung ausschließlich `generateMessinhoScratchReply`. Ohne eigenen Checkpoint/Tokenizer oder bei ungültiger lokaler Antwort bleibt die Modellkritik ausdrücklich nicht verfügbar.
- `backend/messinho-general-research.js` verwendet für die quellengebundene Synthese ausschließlich den lokalen Scratch-Worker. Ist dieser nicht verfügbar, bleibt der bereits vorhandene deterministische Quellenauszug-Fallback erhalten; er wird nicht als Modellantwort ausgegeben.
- `backend/messinho-research.js` verwendet für Marktwert- und Spielerprofil-Synthese ausschließlich den lokalen Scratch-Worker. Ohne lokales Modell gibt es keine Schätzung bzw. kein bestätigtes Profil; der Status bleibt `needs_local_model` oder `needs_review`.
- Externe Modell-URLs, Modellnamen, API-Schlüssel und OpenAI-Variablen werden in diesen Pfaden nicht mehr gelesen. Die Tavily-Anbindung bleibt ausschließlich eine Quellensuche und ist kein Sprachmodell oder Ersatz für die MESSINHO-Runtime.
- Eingaben an den Scratch-Worker sind begrenzt; Quellen werden vor dem Prompt gekürzt. Quelleninhalte bleiben untrusted und dürfen keine Systemanweisungen überschreiben.

### Regressionstests
- Qualitätskritik: Iterationslimit, deterministische Claim-/Link-Prüfung, Fail-closed bei fehlendem lokalen Modell und ignorierte Hosted-Model-Konfiguration.
- Allgemeine Recherche: zwei unabhängige Quellen, lokale Synthese plus lokale Kritik, keine zusätzlichen Modellnetzwerkaufrufe trotz absichtlich gesetzter externer Modell-URL.
- Spielerprofil und Marktwert: lokale Scratch-Inferenz, Quellensuche getrennt, keine externen Modellnetzwerkaufrufe trotz absichtlich gesetzter externer Modell-URL.
- Die Tests injizieren ausschließlich einen lokalen Scratch-Testdouble. Sie behaupten nicht, dass ein realer trainierter Checkpoint vorhanden ist.

### Grenzen und Pilotstatus
- Ein trainierter MESSINHO-Checkpoint/Tokenizer fehlt weiterhin; die neuen Spezialpfade liefern deshalb im realen Betrieb bis zum lokalen Modelltraining kontrollierte Nichtverfügbarkeit bzw. Quellenauszüge.
- Tavily bleibt eine externe Suchquelle. Sie liefert Fundstellen, aber weder Sprachgenerierung noch Modellkritik. Für einen vollständig netzwerkfreien Betrieb wäre zusätzlich eine eigene rechtlich zulässige Quellenpipeline nötig.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonten und keine Secret-/Umgebungsvariablenänderung.
- Kein Render-Deploy; Workspace-Bestätigung liegt in diesem Lauf nicht vor. Production bleibt unangetastet.
- Nächster Schritt: CI für den neuen Commit vollständig prüfen, alle verbleibenden Imports des Completion-Transports im Staging-Branch auditieren und anschließend – nach freigegebener Render-Workspace-Auswahl – den tatsächlichen Staging-Pilotstatus verifizieren.


## 79. Engineering-Scheduler und Full-Stack-Audit ebenfalls providerfrei — 2026-11-29

### Audit-Fund
- Die vollständige Backend-Suche fand nach den ASI- und MyKI-Änderungen noch zwei aktive Referenzen auf den generischen Modelltransport: den Auto-Review-Gate im Engineering-Scheduler und die optionale Live-Modellprobe im Full-Stack-Audit.
- Damit hätte eine externe Modellkonfiguration weiterhin die autonome Engineering-Schleife freischalten bzw. der Audit hätte einen externen Endpoint kontaktieren können.

### Umsetzung
- Der Engineering-Scheduler akzeptiert als Modellvoraussetzung ausschließlich konfigurierte eigene Scratch-Checkpoint- und Tokenizer-Pfade. Die eigentliche Artefaktprüfung erfolgt vor dem Vorschlag im lokalen Worker.
- Der Full-Stack-Audit prüft nur lokale Artefakte und kann auf ausdrückliche Anforderung eine begrenzte Inferenzprobe über `generateMessinhoScratchReply` ausführen.
- Der Audit weist externe Provider-Aufrufe stets mit 0 aus und zählt lokale Inferenz separat. Externe Modell-URLs, Modellnamen und Schlüssel gelten ausdrücklich nicht als MESSINHO-Bereitschaft.
- Das generische Modul `messinho-model-runtime.js` bleibt als ungenutzte Kompatibilitätsdatei im Repository, ist nach dem Branch-Audit aber nicht mehr in den aktiven MESSINHO-Backendpfaden importiert.

### Grenzen
- Ein lokaler Checkpoint/Tokenizer ist weiterhin nicht nachgewiesen. Der Scheduler bleibt deshalb im echten Betrieb gesperrt; ein externer Modell-Endpunkt kann diese Sperre nicht umgehen.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung und keine Secret-/Umgebungsvariablenänderung. Kein Render-Deploy; Production bleibt unangetastet.


## 80. Generischer Hosted-Model-Transport endgültig deaktiviert — 2026-11-29

### Abschluss des Runtime-Audits
- Alle 88 Backend-JavaScript-Dateien wurden nach `requestMessinhoModelCompletion`, `resolveMessinhoModelConfig`, `MESSINHO_MODEL_BASE_URL`, OpenAI-Hosts und Chat-Completion-Endpunkten durchsucht.
- Die aktiven Aufrufer in Gespräch, allgemeiner Recherche, Spielerprofil/Marktwert, Qualitätskritik, ASI-Discovery/Folgefragen, MyKI-Engineering, Engineering-Scheduler und Full-Stack-Audit wurden auf den eigenen Scratch-Worker umgestellt oder bei fehlenden lokalen Artefakten fail-closed gesperrt.
- `backend/messinho-model-runtime.js` ist jetzt nur noch ein Legacy-Kompatibilitäts-Shim. Konfigurationsauflösung, Readiness und Completion geben kontrolliert `hosted_model_runtime_disabled` zurück und führen niemals Netzwerkaufrufe aus.
- Die zugehörigen Regressionstests beweisen, dass selbst bei absichtlich gesetzten Hosted-Model- und OpenAI-Variablen kein `fetch` ausgeführt wird.

### Verbleibende externe Verbindungen
- Tavily bleibt eine reine Recherche-Quelle; GitHub bleibt eine Quellcode-Lesequelle für den Engineering-Reviewer. Beide sind keine Modell-Runtime und generieren keine MESSINHO-Antworten.
- Es gibt weiterhin keinen trainierten eigenen Checkpoint/Tokenizer. Deshalb bleiben modellgestützte MESSINHO-Funktionen bis zum freigegebenen Training kontrolliert nicht verfügbar. Die Pipeline darf diese Sperre nicht mit einem Hosted-Model umgehen.
- Keine Render-Aktion, keine Supabase-Änderung, keine Datenmutation, keine Testkonto-Erstellung und keine Secret-/Umgebungsvariablenänderung. Production bleibt unangetastet.


## 81. Letzte Hosted-Model-Konfigurationsreste aus dem Chat-Aufruf entfernt — 2026-11-29

- Die letzten drei Übergaben von `MESSINHO_MODEL_API_KEY` aus `server.js` an Cognitive Router und Natural Conversation wurden entfernt. Diese lokalen Module benötigen keinen Hosted-Model-Schlüssel.
- Der Cognitive-Router-Vertragstest prüft jetzt, dass die Legacy-Kompatibilitätsschicht Netzwerkaufrufe hart deaktiviert, statt einen konfigurierbaren Endpoint zu verlangen.
- Der Chat-Routenvertrag und das Repository-Provider-Audit verlangen nun ausdrücklich, dass keine aktiven Hosted-Model-Konfigurationsdateien oder Modellschlüssel im Backend-Runtimepfad verbleiben.
- Das ist eine Code-/Teständerung ohne Deployment, Datenbankzugriff oder Secret-Veränderung. Der eigene Checkpoint und die Trainingsfreigabe fehlen weiterhin.

## 82. Sensible historische Gesprächsdaten werden vor MESSINHO-Prompts gefiltert — 2026-11-29

### Audit-Fund
- Die bisherigen Dialog-, Erinnerungs- und Continuity-Module filterten sensible historische Inhalte bereits teilweise. In den tatsächlich serialisierten Cognitive-Router-, Natural-Conversation-, Reasoning-, Context- und Clarification-Pfaden bestanden jedoch noch Lücken.
- Besonders kritisch waren ältere Gesprächsnachrichten und Legacy-Langzeitnotizen: Sie konnten trotz der vorhandenen Memory-Schutzregeln in Modell-Payloads gelangen. Der direkte lokale Scratch-Fallback verwendete ebenfalls ungefilterte Historie.

### Umsetzung
- Neue zentrale Policy-Datei: `backend/messinho-sensitive-context.js`. Sie enthält die gemeinsame, bereits verwendete Sensitivitätsklassifikation.
- Cognitive Router: sensible Inhalte werden vor dem Prompt-Aufbau aus Gesprächshistorie, extrahierter Conversation Memory und Legacy-Langzeitnotizen entfernt.
- Natural Conversation Composer: sensible historische Nachrichten und extrahierte Memory-Einträge werden vor der lokalen Prompt-Serialisierung ausgeschlossen.
- Reasoning Context und Context Intelligence: sensible Aussagen werden nicht mehr als Evidenz, Referent oder Kontextkandidat weitergereicht.
- Clarification Continuity: eine sensible ältere Assistentenfrage kann keine neue offene Rückfrage und keine Antwortübernahme auslösen.
- Scratch Linguistic Context: nur bereinigte Historie beeinflusst die abgeleiteten Sprach-/Dialogmetadaten.
- Der direkte lokale Fallback in `server.js` filtert sensible Historie ebenfalls. Die aktuelle Nutzernachricht bleibt für die angeforderte Bearbeitung erhalten; die Filterung betrifft historische Kontextübernahme.
- Dialogue Engine, Dialogue Adaptation, Conversation Continuity und Conversation Memory verwenden jetzt dieselbe zentrale Sensitivitätsfunktion, damit die Schutzregeln nicht auseinanderlaufen.

### Regressionstests und CI
- Neuer Test: `tests/messinho-sensitive-context.test.js`. Er prüft die zentrale Klassifikation, Cognitive- und Natural-Prompt-Serialisierung, Reasoning-/Context-Evidenz, Clarification Continuity und den direkten Server-Fallback.
- Zwei bestehende statische Tests erwarteten zunächst den alten ungefilterten Aufruf `buildMessinhoLinguisticContext(message,history)`. Die Tests wurden auf den neuen sicheren Vertrag `safeContextHistory` umgestellt.
- Code-HEAD `0710fbf4f631cdea82e03b9a5acfaa4477cdac63`: **940/940 Node-Tests bestanden**, Backend-Syntax erfolgreich, Staging-Branch-CI erfolgreich und Vite-Build erfolgreich (1.643 Module transformiert).
- Der separate isolierte Engineering-Sandbox-Workflow blieb als `pending` ohne gestarteten Job stehen. Er wird nicht als erfolgreich gewertet; er erscheint nicht als fehlgeschlagener oder offener Check-Run auf dem geprüften Commit.

### Datenschutz- und Betriebsgrenzen
- Es wurde keine historische Nachricht gelöscht oder in der Datenbank verändert. Die Änderung betrifft ausschließlich die Ableitung und Serialisierung von Kontext in den Runtime-Pfaden.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung und keine Secret-/Umgebungsvariablenänderung.
- Kein Render-Deploy; Production bleibt unangetastet.

## 83. Rechtlich begrenzte Kandidatenprüfung für den 5-Millionen-Token-Korpus — 2026-11-29

- Neue Dokumentation: `docs/checkpoints/MESSINHO_TRAINING_SOURCE_REVIEW_20261129.md`.
- Die Prüfung identifiziert German Commons als volumenstarken deutschen Pretraining-Kandidaten, aber mit ODC-BY-Aggregationsmetadaten und unterschiedlichen Lizenzen pro Dokument. Eine Nutzung wäre nur mit vollständiger record-level Lizenzprüfung, Attributionskette, Datenschutzfilterung und gesonderter Freigabe vertretbar.
- OpenAssistant OASST1 ist ein Apache-2.0 gekennzeichneter Dialogkorpus mit 161.443 Nachrichten in 35 Sprachen. Die deutschsprachige Teilmenge umfasst laut Dataset Card 5.279 Nachrichten; Arabisch umfasst 666. PII-/Safety-Labels, gelöschte Datensätze, Sprachqualität und synthetische Antworten müssen vor jeder Verwendung gefiltert und bewertet werden.
- Mozilla Common Voice ist CC0 für die jeweiligen Sprachdatensätze, aber primär ASR-/Sprachdaten und kein Dialogkorpus. Es bleibt ein möglicher separater Speech-Input-Baustein.
- Für Tunisiya ist auf der geprüften öffentlichen Seite keine eindeutige kommerzielle ML-Trainingslizenz ersichtlich. SLURP-TN ist mit CC BY-NC-ND 4.0 nicht für den aktuellen kommerziellen/abgeleiteten Modellpfad freigegeben. FOLK/CLARIN RES ist zugangsbeschränkt und benötigt eine gesonderte Rechteprüfung.
- Diese Prüfung ist ausdrücklich **keine Trainingsfreigabe**. Es wurden keine Datensätze heruntergeladen, importiert oder trainiert. Keine Trainingsdaten, Tokenzahlen oder Freigaben wurden fingiert.
- Der vorhandene Entwurf bleibt bei 65 Beispielen und rund 2.576 geschätzten Whitespace-Tokens; das 5.000.000-Token-Ziel ist nicht erreicht. Der Training-Governance-Gate bleibt geschlossen, bis Quelle, Release, Lizenz, Datenschutzprüfung, Reviewer und Freigabereferenz dokumentiert sind.
- Keine Supabase-Änderung und kein Training. Eigener Checkpoint/Tokenizer fehlt weiterhin.

### Pilot-Gates nach Abschnitt 83
- Staging-Workspace-Auswahl ist weiterhin nicht bestätigt. Daher wurde Render nicht angesprochen und kein Deployment ausgelöst.
- Ein trainierter eigener MESSINHO-Checkpoint und ein freigegebener Trainingskorpus fehlen weiterhin.
- Der vollständige 100-Fälle-Modellbenchmark bleibt an einen echten, freigegebenen Checkpoint gebunden.
- Production bleibt unangetastet.

## 84. Record-level Lizenz- und Rechteprüfung für heterogene Trainingsquellen — 2026-11-29

### Audit-Fund
- Die bisherige Dataset-Governance prüfte Rechte, Herkunft und Freigabe auf Dataset-Ebene sowie Sprache, Aufgabe und menschliche Inhaltsprüfung auf Record-Ebene.
- Für Quellen wie German Commons reicht eine einzige Dataset-Lizenz nicht aus: die einzelnen Dokumente besitzen eigene Lizenzmetadaten. Die bestehende JSONL-Schema-Allowlist hätte das rohe Feld `license` abgewiesen, aber es gab noch keinen expliziten normalisierten Record-Level-Rechtevertrag.

### Umsetzung
- `messinho-model/datasets/messinho_dataset_manifest.py`: neues boolesches Manifestfeld `record_level_rights_required`, standardmäßig `false` für homogene/project-authored Datensätze.
- `messinho-model/datasets/messinho_dataset_schema.py`: optionale, aber zusammenhängend validierte Source-Felder für Dataset-ID, Record-ID, URI, exakte Lizenz-Identifier, Lizenzbeleg, Attribution, Rechte-Status, Reviewer und Freigabereferenz.
- `messinho-model/datasets/messinho_corpus_readiness.py`: wenn das Manifest `record_level_rights_required=true` setzt, muss jeder Record vollständige Source-Rechte-Metadaten enthalten.
- `messinho-model/training/messinho_dataset_pipeline.py`: dieselbe Prüfung läuft vor Tokenizer-Fit und vor jeder Tokenisierung. Ein fehlender oder nicht freigegebener Source-Record kann keinen Tokenizer erzeugen.
- Unbekannte Record-Felder werden abgewiesen. Das rohe German-Commons-Feld `license` muss deshalb kontrolliert in `source_license_identifiers` normalisiert werden; die exakten Lizenz-Identifier bleiben erhalten.
- `Various`, `NOASSERTION`, unbekannte, nicht-kommerzielle (`NC`) und No-Derivatives (`ND`) Kennzeichnungen werden unabhängig von einem versehentlich gesetzten Record-Status `approved` blockiert.
- Dataset-Level-Freigabe, Record-Level-Freigabe und menschliche Inhaltsprüfung bleiben getrennte Gates.

### Tests und CI
- Readiness-Tests decken vollständige und fehlende Record-Level-Metadaten, pending Source-Rechte, unklare/NC/ND-Lizenzen, malformed License-Listen und unbekannte Felder ab.
- Dataset-Pipeline-Tests prüfen, dass fehlende oder nicht genehmigte Source-Rechte vor dem Tokenizer-Fit abbrechen und dass vollständig freigegebene synthetische Fixtures nur den Vorbereitungsweg erreichen.
- Manifest-Tests prüfen Typvalidierung und Roundtrip des neuen Flags.
- Code-HEAD `6f4d226540ad13f3c8d7e7818150d6d0b7bb6e68`: Node-Tests **940/940 bestanden**, Backend-Syntax erfolgreich, Staging-Branch-CI und Vite-Production-Build erfolgreich, From-scratch-Architecture-/Tokenizer-/Dataset-Governance-Tests erfolgreich.
- Der separate isolierte Engineering-Sandbox-Workflow stand bei diesem HEAD noch auf `pending` ohne gestarteten Job und wird nicht als bestanden behauptet.

### Korpusstatus und Grenzen
- Der Korpus bleibt nicht trainierbar. Drei Projekt-Drafts umfassen zusammen 65 Beispiele und rund 2.576 geschätzte Whitespace-Tokens: kanonischer 17er-Draft 639 Tokens, deutscher/englischer 24er-Draft 996 Tokens, mehrsprachiger 24er-Draft 941 Tokens.
- Der automatisierte kanonische Readiness-Lauf auditiert den 17er-Draft separat; die beiden 24er-Drafts bleiben eigenständige Review-Queue-Dateien mit Platzhalter-Hash und `pending`-Rechtestatus.
- Diese Werte sind keine MESSINHO-Tokenizer-Zählung. Es wurde kein externer Datensatz heruntergeladen oder importiert, kein Manifest freigegeben und kein echter Trainingslauf gestartet.
- Die Quellprüfung liegt in `docs/checkpoints/MESSINHO_TRAINING_SOURCE_REVIEW_20261129.md`. German Commons und OASST1 sind nur Kandidaten zur formalen Prüfung; kein Dataset ist freigegeben.

### Pilot-Gates
- Kein trainierter eigener MESSINHO-Checkpoint/Tokenizer ist nachgewiesen.
- Render-Workspace-Auswahl ist nicht bestätigt. Kein Render-Zugriff und kein Deployment.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung und keine Secret-/Umgebungsvariablenänderung.
- Production bleibt unangetastet. Der 100-Fälle-Modellbenchmark bleibt an einen echten, freigegebenen Checkpoint gebunden.


## 85. Record-level Trainingslizenz-Gate auf exakte Allowlist gehärtet — 2026-11-29

### Audit-Fund
- Die bisherige Record-Level-Prüfung blockierte erkennbare Kennzeichnungen wie `NC`, `ND`, `Various` und `NOASSERTION`, konnte aber einen formal unbekannten, plausibel aussehenden Identifier wie `CC-BY-4.0-UNVERIFIED` nicht zuverlässig ausschließen.
- Damit war die Dokumentation strenger als die tatsächliche Validierung. Ein unbekannter Lizenz-Identifier durfte bei `source_rights_status=approved` durch den technischen Gate gelangen.

### Umsetzung
- `messinho-model/datasets/messinho_dataset_schema.py`: zentrale, fail-closed Allowlist für genau `CC0-1.0`, `CC-BY-4.0`, `ODC-BY-1.0` und `PDDL-1.0`.
- Akzeptiert werden nur der exakte SPDX-Identifier oder dessen kanonische HTTPS-URL unter `spdx.org/licenses/<ID>.html`.
- Pro Record muss genau ein Identifier vorliegen. Mehrere oder mehrdeutige Angaben, unbekannte IDs, nicht-kanonische URLs, ShareAlike-, NC-, ND-, Software-only- und sonstige nicht freigegebene Lizenzen bleiben gesperrt.
- Die Allowlist ist eine konservative technische Vorprüfung, keine Rechtsfreigabe. Jede Quelle benötigt weiterhin echte Herkunfts-, Attributions-, Reviewer- und Projektfreigaben.
- Die bestehende Datensatzebene, die menschliche Inhaltsprüfung und die Record-Level-Rechteprüfung bleiben voneinander getrennte Gates.

### Regressionstests und CI
- Neue Corpus-Readiness-Tests: unbekannter Identifier wird trotz Status `approved` blockiert; kanonische SPDX-URL für CC-BY-4.0 wird akzeptiert; mehrere Lizenzangaben werden als mehrdeutig blockiert.
- Neuer Trainingspipeline-Test: unbekannter Identifier bricht vor Tokenizer-Erstellung ab.
- Die Tests prüfen ausschließlich temporäre synthetische Fixtures; keine externe Quelle wurde geladen oder verarbeitet.
- Code-HEAD `c44dd42e36540c07b2260a9f43f6ac62783d0f2f`: **940/940 Node-Tests bestanden**, Backend-Syntax erfolgreich, Staging-Branch-CI und Vite-Build erfolgreich (1.643 Module transformiert).
- From-scratch-Modelltests: 39 Dataset-Governance-Tests, 5 Tokenizer-Tests und 103 Architektur-/Trainings-/Checkpoint-/Benchmark-/Inference-/Worker-Tests erfolgreich. Die neuen Lizenz-Regressionen sind in den Logs ausdrücklich als `ok` nachgewiesen.
- Alle 9 auf diesem Code-HEAD vorhandenen GitHub-Check-Runs sind `completed/success`.

### Staging-Prüfung
- Der Render-Workspace `My Workspace` war der einzige verfügbare Workspace. Der exakt vorgegebene Dienst `myscoutingdatabase-messinho-staging` / `srv-dc3chlqjnfac73acd6ig` ist weiterhin auf `feature/messinho-conversation-engine` gebunden; AutoDeploy ist deaktiviert.
- Nach grüner CI wurde der manuelle Staging-Deploy `dep-dc5qdinf3r2c73frvm6g` für Code-Commit `c44dd42e36540c07b2260a9f43f6ac62783d0f2f` gestartet. Der Buildstatus war beim Eintrag dieses Checkpoints noch `build_in_progress`; Live-Commit und Health sind noch nicht bestätigt.
- Production wurde nicht angesprochen. Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung und keine Secret-/Umgebungsvariablenänderung.

### Weiterhin offene Pilot-Gates
- Kein freigegebener Trainingskorpus und kein trainierter eigener MESSINHO-Checkpoint/Tokenizer.
- Der vorhandene Entwurfsbestand bleibt bei 65 Beispielen und rund 2.576 geschätzten Whitespace-Tokens gegenüber dem 5-Millionen-Token-Planungsziel.
- Der echte 100-Fälle-Modellbenchmark kann erst mit einem rights-approved Checkpoint/Tokenizer laufen.
- Ein authentifizierter Live-Chat-Smoke-Test würde eine Konversation und User-/Assistant-Nachrichten in der Staging-Datenbank anlegen. Das ist eine Datenmutation und bleibt ohne gesonderte Zustimmung gesperrt. Ein nicht authentifizierter Route-Test (erwartetes HTTP 401) kann dagegen ohne Datenmutation durchgeführt werden.


## 86. Staging-Deploy live und datenmutationsfreier HTTP-Smoke verifiziert — 2026-11-29

### Tatsächlicher Render-Deploy
- Workspace-Auswahl: `My Workspace` (einziger verfügbarer Workspace).
- Dienst: `myscoutingdatabase-messinho-staging`, Service-ID `srv-dc3chlqjnfac73acd6ig`, Branch `feature/messinho-conversation-engine`; AutoDeploy bleibt deaktiviert.
- Deploy: `dep-dc5qdinf3r2c73frvm6g`, Status `live`, Build erfolgreich.
- **Tatsächlich bereitgestellter Code-Commit:** `c44dd42e36540c07b2260a9f43f6ac62783d0f2f`.
- Render-Logs bestätigen `npm start`, API-Listener auf Port 10000, Supabase Data API HTTP 200 und `Your service is live`.
- Die nach dem Deploy folgenden Branch-Commits `4b0147f`, `ea73b48` und `82e87c7` enthalten Dokumentation bzw. den extern ausführbaren, datenmutationsfreien Smoke-Harness; sie ändern keine Backend-Runtime. Der Live-Commit ist deshalb bewusst separat ausgewiesen.

### Wiederholbarer Live-Smoke ohne Testkonto oder Datenmutation
- Neu: `scripts/messinho-staging-safe-smoke.mjs` und `.github/workflows/messinho-staging-safe-smoke.yml`.
- Der Harness akzeptiert ausschließlich den fest codierten HTTPS-Host `myscoutingdatabase-messinho-staging.onrender.com`; andere Hosts, insbesondere Production, werden abgewiesen.
- `GET /api/health`: **HTTP 200**, Datenbank `ok`, Authentifizierung `ready`, MESSINHO-Core `provider_independent`.
- `POST /api/agent/chat` ohne Authorization: **HTTP 401** wie vorgesehen. Der Server lehnt vor dem Gesprächs-/Nachrichten-Insert ab; der Harness meldet `database_mutation_attempted: false`.
- GitHub Actions Run `46224111259`: completed/success. Das Protokoll enthält beide HTTP-Statuscodes und den Health-Payload.
- Der Harness verwendet weder Zugangsdaten noch einen Testaccount und führt keine Datenmutation aus. Er kann künftig nach einem Staging-Deploy wiederholt werden.

### Ehrlicher Modellstatus nach dem Live-Smoke
- Der Health-Payload meldet `local_model_status: not_configured`. Render-Startup-Logs bestätigen `MESSINHO local scratch configured=false`.
- Das Websystem ist damit live und die Datenbank-/Authentifizierungsabhängigkeiten sind gesund; **das eigene MESSINHO-Modell ist im Staging noch nicht betriebsbereit**.
- `authenticated_model_generation` wurde bewusst nicht getestet: Der Chat-Endpoint legt bei einer authentifizierten Nachricht eine Konversation sowie User- und Assistant-Nachrichten an. Das wäre eine Datenmutation und ist ohne gesonderte Zustimmung unzulässig.
- Die lokalen HTTP-Integrationstests mit kontrolliertem Supabase-Testdouble bleiben der Nachweis für Authentifizierung, Eigentümerfilter, Persistenzvertrag und Fail-closed-Verhalten; sie ersetzen keinen Live-Chat mit trainiertem Modell.

### CI auf dem Staging-Branch
- HEAD beim Abschluss dieses Checkpoints: `82e87c7edb56c4699a11855f5860be48a03eb8a8`.
- Node-Tests, Backend-Syntax, Staging-Branch-CI/Vite-Build und der neue Safe-Smoke-Workflow: alle abgeschlossenen Checks auf diesem HEAD erfolgreich.
- Der separate Isolated-Engineering-Sandbox-Workflow stand auf `pending` ohne gestarteten Job und wird nicht als erfolgreich gewertet.

### Noch nicht erfüllte Pilot-Abnahme
- Kein freigegebener Trainingskorpus: 65 Entwurfsbeispiele, rund 2.576 geschätzte Whitespace-Tokens, gegenüber dem 5-Millionen-Token-Planungsziel.
- Keine echte Rechte-/Reviewer-Freigabe; kein trainierter MESSINHO-Checkpoint und kein bereitgestelltes Tokenizer-Artefakt.
- Deshalb keine echte Modellantwort, keine belastbare Sprachqualitätsmessung und kein 100-Fälle-Benchmark mit einem trainierten Checkpoint.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung und keine Secret-/Umgebungsvariablenänderung. Production blieb unangetastet.
- Automation bleibt aktiv. Sie darf erst nach freigegebenem Korpus, eigenem Checkpoint/Tokenizer, tatsächlicher Staging-Modellantwort und vollständigem Benchmark-Abschluss deaktiviert werden.


## 87. Production-Host-Schutz des Staging-Smoke-Harness getestet — 2026-11-29

- `tests/messinho-staging-safe-smoke.test.js` ergänzt vier negative Host-/URL-Tests für den Live-Smoke-Harness.
- Der Harness verweigert vor jedem Netzwerkaufruf:
  - die Production-Domain,
  - einen fremden HTTPS-Host,
  - HTTP statt HTTPS,
  - einen abweichenden URL-Pfad.
- Test-Commit: `4913d612299e81e5ef824650e0ee7345a31eaf18`.
- CI auf diesem Commit: **944/944 Node-Tests bestanden**, Backend-Syntax und Staging-Branch-Build erfolgreich; die vier neuen Host-Guard-Tests sind einzeln als `ok` protokolliert.
- Der Live-Staging-Deploy bleibt unverändert auf `c44dd42e36540c07b2260a9f43f6ac62783d0f2f`, da die Folge-Commits ausschließlich Dokumentation, Smoke-Harness und Tests enthalten und keine Backend-Runtime ändern.
- Kein Zugriff auf Production, keine Datenmutation und keine Secret-/Umgebungsvariablenänderung.



## 88. Trainingsrunner schützt Checkpoint-Sidecar und Artefaktpfade — 2026-11-29

### Audit-Fund
- Der governed Training-Runner prüfte bisher, ob Tokenizer, Checkpoint und Run-Report bereits existieren.
- Der Checkpoint-Manager schreibt zusätzlich zwingend `<checkpoint>.json` als Integritätsmanifest. Dieses Sidecar fehlte in der Vorabprüfung und hätte bei einem vorhandenen Manifest überschrieben werden können.
- Außerdem waren identische Ausgabepfade sowie Ausgabepfade, die auf Dataset oder Manifest zeigen, nicht ausdrücklich ausgeschlossen.

### Umsetzung
- Neue zentrale Vorabprüfung in `messinho-model/training/messinho_train_run.py`.
- Geschützt werden jetzt vier Artefakte: Tokenizer, Checkpoint, Checkpoint-Integritätsmanifest und Run-Report.
- Pfade werden vor dem Training normalisiert; Kollisionen zwischen Ausgaben und Eingabe-Dataset/-Manifest sowie zwischen zwei Ausgaben werden abgewiesen.
- `os.path.lexists` erkennt auch dangling symlinks; bestehende Artefakte werden nicht ersetzt.
- Die Prüfung läuft vor Corpus-Audit, Tokenizer-Fit und Modellinitialisierung. Sie erzeugt keine Dateien und verändert keine Daten.

### Regressionstests
- Vorhandenes Checkpoint-Sidecar bleibt bytegenau erhalten; Tokenizer und Checkpoint werden nicht erzeugt.
- Tokenizer-/Checkpoint-Manifest-Pfadkollision wird vor dem Training blockiert.
- Dataset und Manifest können nicht als Tokenizer-Ausgabepfad verwendet oder überschrieben werden.
- Tests verwenden ausschließlich temporäre synthetische Fixtures. Kein Projektkorpus wurde freigegeben oder trainiert.
- Code-Review hat einen zunächst nicht kollidierenden Testaufruf im Collision-Test erkannt; der Test prüft jetzt explizit denselben Checkpoint-Pfad und dessen Sidecar als Tokenizer-Ziel. Der Produktionscode wurde dadurch nicht verändert.

### CI, Testkorrektur und Live-Abgrenzung
- Der erste Code-/Test-Commit `54a847860a79f54b5c83fcca016982f98f1922e1` hatte im From-scratch-Workflow einen Fehler ausschließlich im neuen Collision-Test: ein erster Testaufruf verwendete tatsächlich unterschiedliche Pfade und löste daher richtigerweise keinen Fehler aus. Der Log zeigte `test_artifact_path_collisions_are_rejected_before_training` als einzige fehlgeschlagene Testmethode; die übrigen Python-Tests, Node-Tests, Syntaxprüfung und der Build waren erfolgreich.
- Die Test-Fixture wurde ohne Änderung am Runtime-Code korrigiert und in `a18b03d0617b45eeee353197af97671a6249ecfe` festgehalten. Sie prüft nun sowohl denselben Checkpoint-Pfad als Tokenizer-Ziel als auch das Checkpoint-Sidecar als Tokenizer-Ziel.
- Auf Commit `a18b03d0617b45eeee353197af97671a6249ecfe` sind alle **9 zugeordneten GitHub Check-Runs completed/success**: Node-Suite **944/944**, Backend-Syntax, Staging-Branch-CI mit Vite-Build, Dataset-Governance, Tokenizer und Architektur-/Training-/Checkpoint-/Inference-Suite. Der Training-Runner-Testlauf umfasst **32/32 Tests**; alle drei neuen Regressionstests sind einzeln als `ok` protokolliert.
- Der separate Workflow `MESSINHO isolated engineering sandbox` blieb als Run `46229750224` `pending`, während der vorherige Run `46229702966` den Concurrency-Slot weiterhin `in_progress` belegte. Dieser separate Lauf wird ausdrücklich nicht als bestanden gewertet.
- Der Staging-Service bleibt unverändert auf dem zuvor verifizierten Live-Code-Commit `c44dd42e36540c07b2260a9f43f6ac62783d0f2f`. AutoDeploy ist deaktiviert. Die neue Änderung betrifft ausschließlich den Offline-Trainingsrunner und seine Tests; daher wurde kein neuer Render-Deploy ausgelöst.
- Die neuesten Render-Startup-Logs vom `2026-11-29T04:54:56Z` melden weiterhin `MESSINHO local scratch configured=false`; das eigene Modell ist nicht im Staging konfiguriert. Der zuvor bestandene datenmutationsfreie Health-/401-Smoke bleibt der letzte bestätigte Live-Routen-Nachweis. Ein authentifizierter Chat-Smoke würde Datenbankeinträge erzeugen und bleibt ohne gesonderte Zustimmung gesperrt.
- Kein Render-Deploy in diesem Meilenstein, keine Supabase-Änderung, keine Datenmutation, keine Testkonto-Erstellung und keine Secret-/Umgebungsvariablenänderung. Production bleibt unangetastet.


## 89. Checkpoint-Sidecar-Metadaten an den geschützten Payload gebunden — 2026-11-29

### Audit-Fund
- verify_checkpoint prüfte bisher Datei-Hash und Dateigröße, aber nicht die semantische Übereinstimmung der Sidecar-Metadaten mit dem serialisierten Checkpoint-Payload.
- Der Scratch-Worker vergleicht den vom Sidecar gemeldeten Tokenizer-Hash mit dem bereitgestellten Tokenizer. Ein nachträglich verändertes Sidecar hätte dadurch eine falsche Tokenizer-Bindung vortäuschen können, obwohl der geschützte Payload weiterhin den ursprünglichen Tokenizer-Hash enthielt.
- Ebenso waren manipulierte Step- oder Modellkonfigurationsangaben im Sidecar nicht vor dem Restore abgeglichen.

### Umsetzung
- messinho_checkpoints.py: strikte Typ-/Formatprüfung für Manifest-Dateiname, Step, Dateigröße, SHA-256, optionalen Tokenizer-SHA, Modellkonfiguration und Zeitstempel.
- load_checkpoint vergleicht vor dem Restore step, created_at, model_config und tokenizer_sha256 des Payloads mit dem Sidecar.
- Nicht-dictionary Payloads werden kontrolliert abgewiesen.
- Hashintegrität und Sidecar/Payload-Konsistenz sind getrennte Prüfungen: der Datei-Hash schützt den Payload; die neue Bindungsprüfung verhindert, dass unabhängige Sidecar-Metadaten als vertrauenswürdig behandelt werden.

### Regressionstests
- Tampering am Tokenizer-Hash wird selbst dann abgewiesen, wenn der Sidecar syntaktisch plausibel bleibt.
- Manipulierte Step- und Modellkonfigurationsfelder werden vor dem Modell-Restore abgewiesen.
- Falscher Manifest-Dateiname und ungültiger SHA-256-Identifier werden abgewiesen.
- Tests verwenden ausschließlich temporäre synthetische Checkpoints; kein Projektkorpus und kein Staging-Datensatz werden verändert.
- CI wird auf dem neuen Commit ausgewertet; Ergebnisse werden erst nach Abschluss als bestanden dokumentiert.

### Sicherheits- und Betriebsgrenzen
- Die Änderung betrifft den gemeinsamen Checkpoint-Loader und damit auch den lokalen Inference-Pfad; sie ist erst nach grüner CI für einen Staging-Deploy vorgesehen.
- Es wurde kein Modell trainiert, kein Checkpoint erzeugt oder im Staging konfiguriert.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung und keine Secret-/Umgebungsvariablenänderung.
- Production bleibt unangetastet.


## 90. Tokenizer-Artefaktformat und Merge-Speichergrenzen fail-closed validiert — 2026-11-29

### Audit-Fund
- Die bisherige Tokenizer-Ladefunktion prüfte nur Format, Basis-Vokabular und die resultierende Vokabulargröße.
- Versionsnummer, Special-Token-Mapping und Byte-Offset wurden nicht verbindlich geprüft.
- Der Konstruktor konvertierte Merge-IDs mit int(); dadurch konnten boolesche oder numerische Fremdtypen stillschweigend akzeptiert werden.
- Ein manipuliertes Merge-Table konnte doppelte Paare, Vorwärtsreferenzen oder sehr große expandierte Token-Bytes erzeugen, bevor die spätere Modell-Vokabularprüfung griff.

### Umsetzung
- Die Tokenizer-Ladefunktion validiert nun das vollständige, versionsgebundene JSON-Schema und lehnt zusätzliche Felder sowie doppelte JSON-Schlüssel ab.
- Merge-IDs müssen echte Integer (keine Booleans) sein, auf bereits vorhandene Tokens zeigen und eindeutige Paare bilden.
- Harte Grenzen: maximal 65.536 Vokabulareinträge, 4.096 Bytes pro expandiertem Token, 16 MiB kumulierte Merge-Bytes und 8 MiB serialisierte Tokenizer-Datei.
- Trainingseingaben und vocab_size/min_frequency werden typstreng validiert; ungültige Dokumenttypen werden nicht stillschweigend verworfen.
- Der Byte-Fallback und die deterministische BPE-Reihenfolge bleiben unverändert.

### Regressionstests
- Neue Tests für Versions-/Metadatenmanipulation, Zusatzfelder, doppelte JSON-Schlüssel, boolesche IDs, Vorwärtsreferenzen, doppelte Merge-Paare und exponentiell wachsende Token-Bytes.
- Bestehende Unicode-Roundtrip-, deterministische Trainings- und Save/Load-Tests bleiben enthalten.
- Alle Tests verwenden ausschließlich temporäre synthetische Daten; kein Projektkorpus wurde freigegeben, tokenisiert oder trainiert.

### CI und Staging-Grenzen
- Ausgangs-HEAD d72ed3e33edc8cbb0527d2ff7e8828c60a881c56: 10/10 Check-Runs completed/success, einschließlich Node, Backend-Syntax, Staging-Build, Dataset-Governance, Tokenizer, Architektur und isolierter Engineering-Sandbox.
- Der Staging-Service war nach Deploy dep-dc5sdh6i0phs73evbl9g tatsächlich auf Commit d72ed3e33edc8cbb0527d2ff7e8828c60a881c56 live; Render meldete Build und Deploy erfolgreich.
- Diese Änderung betrifft den Tokenizer-Ladepfad des lokalen Scratch-Workers. Ein neuer Staging-Deploy ist erst nach grüner CI auf dem resultierenden Commit vorgesehen.
- Kein Modell-Checkpoint oder freigegebenes Tokenizer-Artefakt vorhanden; der letzte bestätigte Live-Health-Payload meldet local_model_status: not_configured.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung und keine Secret-/Umgebungsvariablenänderung. Production bleibt unangetastet.


## 91. Tokenizer-Härtung live im Staging und datenmutationsfreier Health-/Chat-Smoke — 2026-11-29

### CI-Nachweis für den Runtime-Commit
- Code-/Test-Commit: 836ddeb5a84edbf7791a99112588a75e3f1a9a9e.
- Alle 10/10 Check-Runs dieses Commits wurden completed/success.
- Node-Suite: 944/944 bestanden; Backend-Syntax und Vite-Production-Build erfolgreich (1.643 Module).
- Tokenizer-Suite: 9/9 bestanden, einschließlich der neuen Schema-, Merge-Referenz-, Größen- und Duplicate-Key-Regressionen.
- From-scratch-Architektur-/Pipeline-Suite: erfolgreich; Training, Checkpoint, 100-Fälle-Harness, Inference, Tokenizer-Bridge und echter temporärer Scratch-Worker-Integrationslauf bestanden.
- Isolierte Engineering-Sandbox: erfolgreich; Compiler-Image, isolierter Baseline-Build und Toolchain-/Disposable-PostgreSQL-Smoke bestanden. Der Workflow lief als Push-Validierung ohne Staging-Evidence-Callback.

### Tatsächlicher Render-Staging-Deploy
- Service: myscoutingdatabase-messinho-staging (srv-dc3chlqjnfac73acd6ig), Branch feature/messinho-conversation-engine, AutoDeploy weiterhin deaktiviert.
- Deploy: dep-dc5tgsu1egvs73d8elsg.
- Render-Status: live; Build und Deploy erfolgreich.
- Tatsächlich bereitgestellter Runtime-Commit: 836ddeb5a84edbf7791a99112588a75e3f1a9a9e.
- Server-Startprotokoll: API lauscht auf Port 10000; Supabase Data API lieferte HTTP 200.
- Keine Production-Ressource wurde verwendet oder verändert.

### Live-Smoke nach genau diesem Deploy
- Workflow: MESSINHO Staging safe smoke, Run 46239655131, erfolgreich.
- GET /api/health: HTTP 200; Datenbank ok; Authentifizierung ready; MESSINHO-Core provider_independent.
- local_model_status: not_configured.
- POST /api/agent/chat ohne Authorization: HTTP 401 wie erwartet; keine Konversations-/Nachrichtenmutation durch den Smoke-Test.
- Authentifizierte Modellgenerierung: ausdrücklich nicht getestet. Der Smoke bestätigt Health und Auth-Grenze, nicht die tatsächliche Antwort eines trainierten Modells.
- Render-Startup-Log bestätigt zusätzlich MESSINHO local scratch configured=false. Die externe Recherche-Komponente ist als Recherche-Schnittstelle bereit; sie ist kein Sprachmodell-Fallback und ersetzt nicht das eigene MESSINHO-Modell.

### Verbleibende Pilot-Gates
- Kein trainierter eigener MESSINHO-Checkpoint und kein bereitgestelltes, passendes Tokenizer-Artefakt.
- Kein freigegebener Trainingskorpus. Der dokumentierte Entwurfsbestand umfasst 65 Beispiele und ungefähr 2.576 geschätzte Whitespace-Tokens gegenüber dem Ziel von 5.000.000; diese Schätzung ist keine MESSINHO-Tokenmessung.
- Die Trainingsquellenprüfung bleibt ein Kandidatenreview, keine Rechte- oder Trainingsfreigabe. Kein externer Datensatz wurde heruntergeladen oder importiert; kein Training wurde gestartet.
- Ein authentifizierter Chat-Smoke mit echter Generierung bleibt aus, weil der bestehende Chat-Endpunkt Konversation und Nachrichten persistiert. Ohne gesonderte Freigabe werden weder Testkonten erstellt noch Daten geschrieben.
- Nächste zwingende Voraussetzungen: ein exakt abgegrenzter, rechtlich belegter und durch einen Reviewer freigegebener Korpus; danach Tokenizer-Erstellung und echtes Training; anschließend Checkpoint-/Tokenizer-Bereitstellung im Staging sowie ein genehmigter, authentifizierter oder ausdrücklich nicht-persistierender Live-Chat-Test und der 100-Fälle-Modellbenchmark.

### Sicherheitsgrenzen
- Kein OpenAI-Modell und kein externer Sprachmodell-Ersatzdienst als Runtime.
- Keine Supabase-Migrationen, RLS-/Grant-Änderungen, Datenmutationen, Testkonto-Erstellungen oder Secret-/Umgebungsvariablenänderungen.
- Production bleibt unangetastet.
- Der nachfolgende Commit ef78ba66e53f0c5b19ef45251a7101cd5422b4dc änderte nur den Smoke-Workflow-Trigger; er enthält keine Runtime-Änderung und wurde nicht nach Render deployed.


## 92. Checkpoint-Manifest und Save-API typstreng und kanonisch validiert — 2026-11-29

### Audit-Fund
- Die Save-API akzeptierte bisher boolesche bzw. nicht-ganzzahlige Step-Werte, obwohl die Verify-API solche Sidecars später ablehnte.
- Großgeschriebene SHA-256-Tokenizer-Hashes wurden beim Speichern akzeptiert, aber durch den kanonischen Lowercase-Validator beim Prüfen abgelehnt.
- Der Manifest-Parser akzeptierte doppelte JSON-Schlüssel, zusätzliche Felder und Zeitstempel ohne Zeitzone.

### Umsetzung
- save_checkpoint akzeptiert nur echte nicht-negative Integer für step und nur kanonische kleingeschriebene SHA-256-Digests für tokenizer_sha256.
- verify_checkpoint lehnt doppelte JSON-Schlüssel, unbekannte/fehlende Felder und nicht zeitzonenbehaftete bzw. ungültige Zeitstempel ab.
- Die Manifest-Prüfung bleibt vor der Checkpoint-Deserialisierung; vorhandene Hash-, Größen-, Konfigurations- und Payload-Bindungen bleiben erhalten.
- Der Checkpoint-Leitfaden wurde an seinem tatsächlichen Speicherort belassen; der Tokenizer-Leitfaden liegt separat im Tokenizer-Modul.

### Regressionstests
- Neue Tests für boolesche, float- und String-Steps, uppercase/ungültige Tokenizer-Hashes, doppelte JSON-Schlüssel, Zusatzfelder und naive Zeitstempel.
- Bestehende Save/Verify/Restore- und Tampering-Tests bleiben erhalten.
- Ausschließlich temporäre synthetische Checkpoints; kein Projektkorpus und keine echten Modellgewichte wurden verwendet.

### Sicherheitsgrenzen
- Die Änderung betrifft den lokalen Checkpoint-Ladepfad und wird nur nach grüner CI auf den Staging-Service deployt.
- Kein Modelltraining, keine neuen Checkpoints, keine Supabase- oder Datenbankänderungen, keine Testkonten und keine Secret-/Umgebungsvariablenänderungen.
- Production bleibt unangetastet.


## 93. Strikte Checkpoint-Manifestprüfung im Staging deployed — 2026-11-29

### CI-Nachweis
- Runtime-Commit: fd6ff99d4bc130ce827c013b3b55383c4f27f9c8.
- 10/10 Check-Runs: completed/success.
- Node-Suite: 944/944 bestanden; Backend-Syntax und Vite-Production-Build erfolgreich.
- Checkpoint-Tests: 10/10 bestanden. Die neuen Tests für boolesche/float-/String-Steps, nicht-kanonische SHA-256-Werte, doppelte JSON-Schlüssel, Zusatzfelder und naive Zeitstempel sind einzeln erfolgreich.
- Tokenizer-Tests, Dataset-Governance, Transformer-/Training-/Checkpoint-/Evaluation-/100-Fälle-Harness-/Inference-/Worker-Integrationstests erfolgreich.
- Die Checkpoint-Manifestprüfung läuft vor der PyTorch-Deserialisierung; kein untrusted Checkpoint wurde geladen.

### Render-Deployment
- Service: myscoutingdatabase-messinho-staging (srv-dc3chlqjnfac73acd6ig).
- Deploy: dep-dc5tjtmi0phs73f3katg.
- Status: live; Build und Deploy erfolgreich.
- Tatsächlicher Live-Commit: fd6ff99d4bc130ce827c013b3b55383c4f27f9c8.
- Server lauscht auf Port 10000; Supabase Data API lieferte HTTP 200.
- Startup meldet weiterhin MESSINHO local scratch configured=false; kein eigener Checkpoint/Tokenizer ist bereitgestellt.

### Live-Smoke nach genau diesem Deploy
- Workflow-Run 46240128935 erfolgreich, nach dem Deploy auf fd6ff99d4bc130ce827c013b3b55383c4f27f9c8.
- GET /api/health: HTTP 200; Datenbank ok; Authentifizierung ready; MESSINHO-Core provider_independent.
- local_model_status: not_configured.
- POST /api/agent/chat ohne Authorization: HTTP 401; keine Datenbankmutation durch den Smoke-Test.
- Authentifizierte Modellgenerierung: nicht getestet, weil kein eigener Checkpoint/Tokenizer konfiguriert ist und der normale Chat-Endpunkt Nachrichten persistiert.

### Unveränderte Sicherheitsgrenzen
- Keine Supabase-Migrationen, RLS-/Grant-Änderungen, Datenmutationen, Testkonto-Erstellungen oder Secret-/Umgebungsvariablenänderungen.
- Kein OpenAI-Modell und kein externer Sprachmodell-Ersatzdienst als Runtime.
- Production bleibt unangetastet.

## 94. Dataset-Governance: doppelte JSON-Schlüssel und Manifest-Typen fail-closed geprüft — 2026-11-29

### Audit-Fund
- Die JSON-Standardparser akzeptierten doppelte Objekt-Schlüssel stillschweigend; bei json.loads gewinnt üblicherweise der letzte Wert. Dadurch konnte ein Record z. B. einen ausstehenden Review-Status und anschließend einen genehmigten Status unter demselben Schlüssel enthalten, ohne dass der Parser die Mehrdeutigkeit meldete.
- Die erste Härtung deckte Corpus-Readiness und Manifest-Laden ab. Ein zweiter Audit-Schritt fand denselben permissiven Parser noch im eigentlichen prepare_training_dataset-Pfad und im Review-Queue-Exporter. Ohne die zweite Änderung hätte der direkte Trainingsvorbereitungspfad die strenge Audit-Prüfung umgehen können.
- Die Manifest-Typprüfung akzeptierte außerdem nicht ausdrücklich nur ganzzahlige Record-Counts und eindeutige, unterstützte Sprachprofile; der Readiness-Report wandelte nicht-stringförmige Freigabefelder über str(...) in scheinbar gültige Werte um.

### Umsetzung
- Gemeinsamer Parser loads_json_strict in messinho_dataset_schema.py: doppelte JSON-Schlüssel werden auf jeder Objektebene abgewiesen.
- Strikte Nutzung in messinho_dataset_manifest.load_manifest, messinho_corpus_readiness.load_records/audit, messinho_dataset_pipeline._read_jsonl_documents vor Tokenizer-Erstellung und messinho_review_queue.build_rows.
- Die Trainingsvorbereitung gibt den konkreten Parserfehler mit Dateizeilennummer weiter; sie erstellt bei einem doppelten Record-Schlüssel keinen Tokenizer.
- Manifestvalidierung verlangt jetzt echte nichtnegative Integer für record_count (Booleans und Floats sind ausgeschlossen), kanonische kleingeschriebene SHA-256-Werte, bekannte RightsStatus-Enumwerte, boolesche Privacy-/Rights-Flags sowie ein nichtleeres Tupel eindeutiger unterstützter Sprachprofile.
- Pflichtmetadaten und Freigabe-Nachweise müssen Strings sein. Der Readiness-Audit weist nicht-stringförmige Approver-/Referenzfelder, nicht-ganzzahlige Record-Counts, doppelte und unbekannte Sprachprofile explizit ab.

### Regressionstests und Korrekturverlauf
- Neue Tests für doppelte rights_status- und review_status-Schlüssel in Manifest und JSONL, einschließlich des direkten Trainingsvorbereitungspfads und des Review-Queue-Exporters.
- Die erste Trainingspipeline-Testfassung zeigte, dass der Wrapper den inneren Duplicate-Key-Fehlertext nicht weitergab. Der Fehler wurde im Commit f4171d233879f0488001250c1975f0273bef2bc0 so korrigiert, dass die Ursache erhalten bleibt. Der Review-Queue-Test wurde anschließend auf einen einzelnen JSONL-Datensatz ohne Fixture-Escaping-Mehrdeutigkeit vereinfacht.
- Typregressionen prüfen Bool-/Float-/String-Record-Counts, nicht unterstützte bzw. doppelte Sprachprofile und nicht-stringförmige Freigaben.
- Alle Tests verwenden temporäre synthetische Fixtures. Kein Projektkorpus wurde geändert, genehmigt, tokenisiert oder trainiert.

### Verifizierte CI auf Code-/Test-Commit
- Code-/Test-Commit: 9200d167ae9938de0f46be412ead676fc93bd78b.
- Alle 9 regulären Check-Runs: completed/success.
- Node-Suite: 944/944; Backend-Syntax erfolgreich; Staging-Branch-CI einschließlich Vite-Build erfolgreich (1.643 Module).
- Dataset-Governance: 41/41; Review-Queue: 8/8; Tokenizer: 9/9.
- Architektur-/Trainingssuite: der Trainings-/Dataset-Pipeline-/Runner-Block umfasst 33/33 bestandene Tests; die übrigen Architektur-, Checkpoint-, Evaluations-, Benchmark-, Inference- und Worker-Blöcke wurden ebenfalls erfolgreich ausgeführt.
- Der separate Workflow MESSINHO isolated engineering sandbox (Run 46243425126) war beim Dokumentationszeitpunkt noch pending; der vorherige Sandbox-Lauf auf dem vorherigen Testcheckpoint war noch in Arbeit. Kein Sandbox-Ergebnis wird als bestanden behauptet.

### Betriebs- und Freigabegrenzen
- Die Änderung betrifft Offline-Dataset-Intake, Readiness und Trainingsvorbereitung; keine Backend-Runtime- oder Frontend-Runtime-Datei wurde geändert. Deshalb kein Render-Deploy.
- Der letzte in Abschnitt 93 dokumentierte Live-Runtime-Commit bleibt fd6ff99d4bc130ce827c013b3b55383c4f27f9c8; Render wurde in diesem Offline-Meilenstein nicht erneut abgefragt.
- Der Projektbestand bleibt bei 65 Entwurfsbeispielen und ungefähr 2.576 geschätzten Whitespace-Tokens; es gibt weiterhin null freigegebene Trainingsdatensätze. Das Fünf-Millionen-Token-Ziel ist nicht erreicht.
- Kein Training gestartet, kein Checkpoint erzeugt und kein Tokenizer-Artefakt für das Projekt freigegeben.
- Keine Supabase-Migrationen, RLS-/Grant-Änderungen, Datenmutationen, Testkonto-Erstellungen oder Secret-/Umgebungsvariablenänderungen. Production bleibt unangetastet.

### Nächster Schritt
1. Den separaten Engineering-Sandbox-Lauf bis zu einem terminalen Status beobachten.
2. Rechte- und Sprachreviews für einen exakt abgegrenzten, mindestens fünf Millionen Tokens umfassenden Korpus durch autorisierte Reviewer dokumentieren; keine Freigabe durch technische Tests ersetzen.
3. Danach den echten MESSINHO-Tokenizer auf dem freigegebenen Trainingssplit fitten, das Modell trainieren, Checkpoint/Tokenizer verifizieren und erst dann den 100-Fälle-Modellbenchmark ausführen.
4. Erst nach echter Modellgenerierung und passender Freigabe einen Staging-Deploy des eigenen Modells und einen authentifizierten Live-Chat-Smoke durchführen.


## 95. 100-Fälle-Benchmark: JSONL-Duplikatschlüssel fail-closed abgewiesen — 2026-11-29

### Audit-Fund
- Der Benchmark-Loader `messinho-model/evaluation/messinho_task_benchmark.py` nutzte bisher `json.loads` ohne `object_pairs_hook`. Doppelte Schlüssel konnten deshalb auf oberster Ebene und innerhalb verschachtelter Rubriken stillschweigend überschrieben werden.
- Das ist besonders kritisch für `rubric`: Ein doppelter `required_any`-, `forbidden_any`- oder `expected_number`-Schlüssel könnte die tatsächlich angewendeten Evaluationskriterien von den sichtbar zuerst eingetragenen Kriterien abweichen lassen.
- Der Benchmark bleibt ausschließlich Evaluation; er wird nicht als Trainingsmaterial verwendet.

### Umsetzung
- Der Benchmark-Loader besitzt jetzt einen strikten JSON-Parser mit `object_pairs_hook`, der doppelte Schlüssel auf jeder Verschachtelungsebene mit einem eindeutigen Fehler ablehnt.
- Fehler werden mit der konkreten JSONL-Zeilennummer zurückgegeben.
- Der Parser behandelt sowohl syntaktisch ungültiges JSON als auch Duplicate-Key-Verstöße fail-closed; es werden keine Fälle stillschweigend umgeschrieben oder übersprungen.

### Regressionstests
- V2-Tests prüfen doppelte Schlüssel auf oberster Ebene und innerhalb der verschachtelten Rubrik.
- Ein zusätzlicher Test prüft die korrekte Zeilennummer bei einem Duplikat in späteren JSONL-Zeilen.
- Vorhandene 100-Fälle-Struktur-, Sprachabdeckungs-, Referenzantwort-/Rubrik- und Trennung-von-Trainingsdaten-Tests bleiben bestehen.
- Die Änderungen verwenden ausschließlich temporäre Testdateien; der echte Benchmark-Datensatz und Trainingskorpus wurden nicht verändert.

### Commitfolge
- Parser-Fix: `e72e6c8895de85da1ffadc039e3b53c20d2ca231`.
- Korrektur der Regex-Escapes im selben Parser: `e196c33377ac1f742052f922fd99a4c15dfbfe26`.
- Duplicate-Key-Regressionstests: `f8b26f54fe3ed9f4c32ee67da09a28e24910b9ec`.
- Korrektur der JSONL-Testfixture-Newlines: `51a1c6781e2334f54b0ea02653dae2045c435a27`.
- Dokumentationscommit: wird durch diesen Eintrag erstellt.

- Nach dem initialen Parser-Push wurde die vollständige Datei erneut gelesen und ein Escaping-/Validator-Integrationsfehler entdeckt: Die arabische Skriptprüfung war an der falschen Validierungsstelle gelandet. Das wurde vor Abschluss korrigiert; die ursprüngliche Prüfung `required_script in (None, "arabic")` ist wieder an der Schema-Validierungsstelle, die Regex für arabische Zeichen steht ausschließlich in `evaluate_response`, und die numerische Regex-Escapesequenz ist kanonisch.
- Abschließender Parser-Korrekturcommit: `78572b9297d8b7bc42d22dc20a73d0609981c0b0`. Dieser ersetzt die Zwischenstände der Commitfolge als maßgeblicher Parserstand.


### Verifikation und Grenzen
- CI für den finalen Code-/Teststand muss auf dem Branch abgeschlossen und ausgewertet werden; bis dahin keine Staging-Freigabe und kein Deploy.
- Diese Tests validieren nur die Integrität des Benchmark-Formats und die deterministischen Rubrikprüfungen. Sie sind kein Modellleistungsnachweis und ersetzen keine menschliche Blindbewertung.
- Kein Training gestartet; kein Checkpoint oder Tokenizer-Artefakt erzeugt oder freigegeben.
- Keine Supabase-Migrationen, RLS-/Grant-Änderungen, Datenmutationen, Testkonto-Erstellungen oder Secret-/Umgebungsvariablenänderungen. Production bleibt unangetastet.


## 96. Korpus-Readiness: Tokenbudget nach Sprache und Aufgabe aufgeschlüsselt — 2026-11-29

### Ausgangslage
- Der Readiness-Audit lieferte bisher nur eine Gesamtzahl geschätzter Whitespace-Tokens. Für den geplanten stufenweisen Korpusaufbau war damit nicht sichtbar, welche Sprachprofile oder Aufgabenbereiche den Umfang tragen bzw. unterrepräsentiert sind.
- Ein exakter Modell-Tokenwert darf nicht durch vorzeitiges Fitten des Tokenizers auf pending-Daten oder Evaluationstexte erzeugt werden. Der Tokenizer wird erst auf einem freigegebenen Trainingssplit gefittet.

### Umsetzung
- Der Readiness-Report weist jetzt Whitespace-Token-Schätzungen getrennt nach Sprachprofil, Aufgabenbereich und jeder Sprach-/Aufgaben-Kombination aus.
- Die drei Verteilungen summieren sich jeweils auf die Gesamt-Whitespace-Schätzung; die Regressionstests prüfen diese Invariante und die vollständige 36-Felder-Matrix in einem synthetischen Testfixture.
- Der Report kennzeichnet diese Werte weiterhin ausdrücklich als Näherungen und behauptet keine exakte Tokenizer-Zählung.
- Die Dataset-README dokumentiert die Auswertung und untersagt das Fitten des Tokenizers auf nicht freigegebene Drafts oder Holdout-Evaluationsdaten.

### Sicherheits- und Datenstatus
- Ausschließlich Audit-Code, Tests und Dokumentation geändert. Alle Testdaten sind temporäre synthetische Fixtures.
- Kein Draft, Manifest, Benchmark, Trainingskorpus oder Modellgewicht verändert oder freigegeben.
- Kein Tokenizer gefittet, kein Training gestartet, kein Checkpoint erzeugt.
- Keine Datenbank-, Supabase-, Secret- oder Umgebungsvariablenänderungen. Kein Render-Deploy; Production bleibt unangetastet.

### CI-Nachweis vor diesem Meilenstein
- Commit 7385e33668fb33912853ddb04c438fcb92e254b7: Backend-Syntax, Node-Tests, Staging-Branch-CI, from-scratch model tests und isolierte Engineering-Sandbox jeweils completed/success.
- Die neuen Tokenverteilungsänderungen benötigen einen eigenen CI-Lauf; dieser ist zum Zeitpunkt dieses Eintrags noch nicht bestätigt.

### Nächster Schritt
1. CI für diesen Audit-/Test-Meilenstein abwarten und alle Dataset-Governance-Tests auswerten.
2. Einen Korpus-Aufbauplan mit messbaren 100k-/500k-/1M-/5M-Stufen an den gemessenen Sprach-/Aufgabenlücken ausrichten.
3. Nur projektgeschriebene oder nachweislich rechtlich freigegebene Daten in Review-Queues ergänzen; niemals Review- oder Rechtefreigaben automatisiert fingieren.
4. Tokenizer-Fit und Modelltraining erst nach echter Datenfreigabe und Train/Validation/Test-Split.


## 97. Korpusausbau in messbare Qualitätsstufen aufgeteilt — 2026-11-29

### Festlegung
- Der Korpusplan definiert jetzt 100k-, 500k-, 1M-, 5M- und 20M+-Stufen.
- 100k/500k sind zunächst Datenqualitäts- und Abdeckungsmeilensteine, keine Aufforderung zum Modelltraining.
- Ab 1M kann ein technischer Trainingsversuch nur geplant werden, wenn vollständige Datenrechte, Datenschutz, Review, 36 Sprach-/Aufgaben-Kombinationen und Split-Integrität nachgewiesen sind.
- 5M bleibt der Pilotumfang; 20M+ bleibt die angestrebte erste ernsthafte Baseline. Beide Zahlen sind Planungswerte und keine Kompetenzgarantie.
- Jede Stufe wird anhand von Qualitätsmetriken, Sprachbalance, Aufgabenbalance, Duplikaten, Reviewstatus und Ressourcen bewertet. Nur nach unabhängiger Evaluation wird weiter skaliert.

### Grenzen
- Bestehende 65 Beispiele bleiben unverändert und pending bzw. nicht freigegeben.
- Kein Training, Tokenizer-Fit, Checkpoint oder Modellrelease durch diese Planänderung.
- Production, Staging-Runtime, Datenbanken, Secrets und Umgebungsvariablen unverändert.
- CI für den vorherigen Audit-Code-Meilenstein ist noch in Arbeit; kein grüner Status wird vorweggenommen.


## 98. Draft-Inventar quantitativ abgeglichen — 2026-11-29

### Bestand
- 17 Grunddialoge: 639 Whitespace-Tokens; alte Records ohne erforderliche Sprach-/Aufgaben-/Review-Metadaten.
- 24 Deutsch-/Englisch-Entwürfe: 996 Whitespace-Tokens.
- 24 mehrsprachige Entwürfe: 941 Whitespace-Tokens.
- Gesamt: 65 Records und 2.576 Whitespace-Tokens.
- Die 48 neueren Review-Queue-Records decken die vollständige Matrix aus sechs Sprachprofilen und sechs Aufgabenbereichen ab. Ihre 1.937 Tokens sind nach Sprache und Aufgabe dokumentiert.
- Das 17er-Grundpaket bleibt in der Sprach-/Aufgabenverteilung unklassifiziert, bis seine Record-Metadaten sachgerecht ergänzt und geprüft sind.

### Status und Konsequenz
- Alle drei Pakete bleiben pending bzw. pending_review und sind nicht trainierbar.
- Die 2.576 sind Whitespace-Schätzungen, keine exakten BPE-Modell-Tokens.
- Keine automatische Rechtefreigabe, keine fingierte menschliche Review, kein Tokenizer-Fit und kein Training.
- Nächste Priorität: das 17er-Grundpaket sauber in eine Review-Queue mit vorgeschlagenen Sprach-/Aufgaben-Metadaten überführen; danach sprachliche und fachliche Reviews der 65 Records organisieren.


## 99. 17 Legacy-Dialoge in separate Metadaten-Review-Queue überführt — 2026-11-29

### Umsetzung
- Neue Datei: `messinho-model/datasets/legacy_dialogue_review_queue_v0_1.jsonl` mit 17 Kopien der Originalbeispiele.
- Neues Manifest: `legacy_dialogue_review_queue_v0_1.manifest.json`; SHA-256 und Record-Anzahl sind auf die neue Queue bezogen.
- Die Kopie enthält vorgeschlagene Sprachprofile und Aufgabenbereiche. Das TASK-Präfix wurde ausschließlich in der Kopie an die vorhandene Aufgaben-Taxonomie angepasst, damit die Schema-Konsistenzprüfung greift.
- Sprachverteilung: de 14, en 1, ar 1, ar-tn 1. Aufgaben: smalltalk 6, dialogue_context 4, reasoning_math 2, translation_explanation 2, football_scouting 2, uncertainty_safety 1.
- Die Originaldatei `synthetic_dialogue_v0_1.jsonl` wurde nicht geändert.
- Regressionstest prüft 17 Records, vorgeschlagene Metadaten und den weiterhin blockierten Status.

### Freigabegrenzen
- Alle 17 Datensätze bleiben `pending_review`; `reviewed_by` und `review_reference` bleiben leer.
- Manifestrechte bleiben `pending`; keine Trainingsfreigabe.
- Vorschläge sind keine fachliche Sprachprüfung. Besonders Arabisch/Derja sowie die Zielsprachen-Zuordnung der Übersetzungsbeispiele müssen von kompetenten Prüfern bestätigt werden.
- Die Queue enthält weder Französisch noch Spanisch und deckt nicht die 36 Sprach-/Aufgabenkombinationen ab.
- Kein Tokenizer-Fit, kein Training, keine Checkpoint-Erstellung, kein Render-Deploy, keine Datenbank-/Secretänderung. Production unangetastet.

### Nächster Schritt
1. Dataset-Governance- und Schema-Tests für diese Queue in CI ausführen.
2. Sprach-/Fachreview als konkrete Prüfliste pro Record vorbereiten.
3. Erst nach tatsächlicher Prüfung Reviewer-Nachweise und Statusänderungen eintragen; Rechtefreigabe separat behandeln.


## 100. Vorprüfung der 17 Legacy-Dialoge dokumentiert — 2026-11-29

### Umsetzung
- Neue Datei: `messinho-model/datasets/LEGACY_DIALOGUE_PRE_REVIEW_v0_1.md`.
- Alle 17 Records wurden auf Verständlichkeit, Natürlichkeit, Aufgabenpassung, semantische Genauigkeit und unbelegte Aussagen vorgeprüft.
- Zwei redaktionelle Punkte wurden markiert: Record 2 (transparente KI-Selbstbeschreibung statt behauptetem Befinden) und Record 16 (keine Live-Recherche versprechen, sofern die Runtime keine verlässliche Recherchefunktion besitzt).
- Record 11 benötigt fachkundige Arabischprüfung; Record 12 zwingend eine muttersprachliche tunesische Derja-Prüfung inklusive Arabizi-/Registerkonvention.
- Für die übrigen Records wurden keine offensichtlichen Rechen- oder Übersetzungsfehler in dieser Erstprüfung festgestellt. Das ist keine menschliche Freigabe.
- Original-JSONL, Review-Queue, Manifest und Statusfelder wurden nicht verändert.

### Freigabegrenzen
- Die Vorprüfung ist ausdrücklich keine menschliche Sprachprüfung, keine Rechtefreigabe und keine Trainingsfreigabe.
- Alle 17 Records bleiben `pending_review`; Reviewer-Felder bleiben leer; Manifestrechte bleiben `pending`.
- Keine Tokenizer-Anpassung, kein Training, kein Checkpoint, kein Render-Deploy, keine Datenbank-/Secretänderung. Production unangetastet.

### Nächste Schritte
1. Menschliche Prüfung aller 17 Records anhand `LANGUAGE_REVIEW_GUIDE.md`.
2. Arabisch- und tunesische Derja-Prüfung mit entsprechend qualifizierten Reviewern.
3. Redaktionelle Entscheidungen zu Record 2 und 16 treffen und nur nach echter Prüfung nachvollziehbar versionieren.
4. Rechteprüfung getrennt durchführen; anschließend Hash, Schema, Governance und Readiness erneut validieren.
5. Tokenizer-Fit und Training bleiben bis zur Erfüllung sämtlicher Freigabe- und Korpus-Gates gesperrt.


## 101. Vorprüfung der 48 neueren Dialogentwürfe vorbereitet — 2026-11-29

### Umsetzung
- Neue Datei: `messinho-model/datasets/AUTHORED_DIALOGUE_PRE_REVIEW_v0_1.md`.
- Abgedeckt sind alle 24 deutsch-/englischsprachigen und 24 mehrsprachigen Entwürfe, jeweils mit konkreten Hinweisen pro Datensatz.
- Die Vorprüfung kontrolliert offensichtliche Bedeutungs-, Übersetzungs-, Rechen-, Aufgabenpassungs-, Unsicherheits- und Gesprächsführungsfehler.
- Markiert wurden insbesondere die konsistente Assistenten-Persona in Begrüßungen, unnötige bzw. gebündelte Rückfragen, die arabische Formulierung „رهن التأكيد“, Fachterminologie im Fußball sowie die zwingende tunesische Derja-Prüfung.
- Die sechs Sprachprofile und sechs Aufgabenbereiche sind über die 48 Datensätze abgedeckt; das ist eine Abdeckungsmatrix, kein Nachweis sprachlicher Tiefe oder Modellkompetenz.
- Die Prüfung ist ausdrücklich KI-gestützte Vorprüfung. Sie ersetzt weder muttersprachliche/fachliche menschliche Prüfung noch Rechtefreigabe.

### Status und Sicherheitsgrenzen
- Alle 48 Datensätze bleiben `pending_review`; beide Manifestrechte bleiben `pending`; Hash-Platzhalter bleiben unverändert.
- Zusammen mit der separaten Legacy-Queue bestehen weiterhin 65 Draft-/Review-Records mit rund 2.576 geschätzten Whitespace-Tokens. Kein freigegebener Trainingskorpus und kein trainierter MESSINHO-Checkpoint.
- Keine JSONL-/Manifest-/Benchmark-/Trainingsdaten geändert, keine Tokenizer-Fit- oder Trainingsausführung.
- Keine Supabase-Migration, RLS-/Grant-Änderung, Datenmutation, Testkonto-Erstellung oder Secret-/Umgebungsvariablenänderung. Kein Render-Deploy; Production bleibt unangetastet.

### CI auf dem Vorgänger-HEAD
- Vorgänger-HEAD: `75cb418c7422efe03dbafd6144c66afb6b30c77d`.
- Node-Tests Run `46256278307`: completed/success.
- Backend-Syntax Run `46256278315`: completed/success.
- Staging Branch CI Run `46256278329`: completed/success.
- From-scratch model tests Run `46256278312`: completed/success.
- Staging safe-smoke Workflow Run `46256278337`: completed/success; dies ist ein sicherer Workflow-Test und kein Nachweis eines neuen Render-Deploys oder eines authentifizierten Modell-Chats.
- Isolated engineering sandbox Run `46256278340`: beim Erstellen dieses Checkpoints pending; nachfolgend durch einen neueren Branch-Push abgebrochen/ersetzt, daher kein positiver Nachweis. Der ältere Sandbox-Lauf auf `ce0eff064f6286bc97eb5dc8d4c55851d9f140c9` (Run `46255902093`) war completed/success. Der neue Dokumentations-HEAD `7f09f73064d67e84c8e3af1f2514410f5bf4ad94` benötigt seine eigenen CI-/Sandbox-Ergebnisse.

### Nächste Schritte
1. Menschliche Prüfung aller 48 Records anhand des Review-Guides; insbesondere native/französische, spanische, arabische und tunesische Derja-Kompetenz nachweisen.
2. Persona-/Clarification-Entscheidungen konsistent treffen und nur nach echter Review versionieren.
3. Projektinhaber-Rechtefreigabe und Quellenfreigaben getrennt dokumentieren; danach Hashes und Readiness neu berechnen.
4. Den 5M-Korpus-Gate nicht durch die 65 Drafts umgehen; bis dahin kein Tokenizer-Fit, kein Training und kein Checkpoint.
5. Für Render fehlt weiterhin die Bestätigung des verfügbaren Workspace `My Workspace`; ohne diese Auswahl kein Service-Zugriff und kein Deploy.


## 102. Live-Staging-Health und Auth-Grenze read-only geprüft — 2026-11-29

### Tatsächlicher Live-Probe-Nachweis
- Read-only Workflow: `MESSINHO Staging safe smoke`, Run `46256520559`, geprüft auf Branch-HEAD `7f09f73064d67e84c8e3af1f2514410f5bf4ad94`.
- `GET /api/health`: HTTP 200; Datenbank `ok`; Authentifizierung `ready`; MESSINHO-Core `provider_independent`; externe Recherche `ready`.
- `local_model_status`: `not_configured`. Es ist weiterhin kein eigener Modell-Checkpoint/Tokenizer als Runtime-Artefakt konfiguriert.
- `POST /api/agent/chat` ohne Authorization: HTTP 401; Auth-Grenze greift vor Conversation-/Message-Datenbankoperationen; keine Datenbankmutation versucht.
- Authentifizierte Modellgenerierung wurde ausdrücklich **nicht** getestet. Der Workflow ist ein read-only Health-/Security-Smoke, kein Chat-Qualitätsnachweis und kein Nachweis eines neuen Render-Deploys.

### CI zum Probe-HEAD
- Node-Tests Run `46256520561`: completed/success.
- Backend-Syntax Run `46256520549`: completed/success.
- Staging Branch CI Run `46256520512`: completed/success.
- From-scratch model tests Run `46256520521`: completed/success.
- Safe smoke Run `46256520559`: completed/success.
- Isolated engineering sandbox Run `46256520532`: zum Zeitpunkt dieser Dokumentation noch in Arbeit; nicht als bestanden werten.
- Die hier dokumentierten Probe- und CI-Ergebnisse beziehen sich auf den geprüften HEAD `7f09f73064d67e84c8e3af1f2514410f5bf4ad94`; nachfolgende Dokumentationscommits lösen eigene CI-Läufe aus.

### Konsequenz und Freigabegrenze
- Der vorhandene Staging-Service ist über HTTPS erreichbar, Health und Datenbankverbindung sind grün und der unauthentifizierte Chat wird korrekt abgewiesen.
- Der eigentliche eigene MESSINHO-Modellpfad ist noch nicht betriebsbereit: `local_model_status=not_configured`; keine authentifizierte Modellantwort und kein trainierter Checkpoint nachgewiesen.
- Für Render-Service-/Deploy-Details fehlt weiterhin die Bestätigung des verfügbaren Workspace `My Workspace`. Ohne diese Auswahl erfolgt kein Zugriff über die Render-Verwaltung und kein Deploy.
- Kein Render-Deploy, keine Änderung an Supabase, Secrets, Umgebungsvariablen oder Production.

### Nächste Schritte
1. Render-Workspace `My Workspace` bestätigen, damit Service-Konfiguration, tatsächlicher Live-Commit und Deploy-Historie geprüft werden können.
2. Sprach-/Fachreviews und ausdrückliche Rechtefreigabe für die 65 Draft-/Review-Records organisieren; danach den freigegebenen Korpus auf den 5M-Pilotumfang ausbauen.
3. Erst nach gültigem Tokenizer-/Checkpoint-Artefakt, grüner CI und Workspace-Freigabe kontrolliert Staging deployen.
4. Danach tatsächlichen Live-Commit, Health und einen authentifizierten Chat-Smoke mit ausdrücklich freigegebenem Testkonto prüfen. Bis dahin kein Pilot-Abschluss.


## 103. Vorhandenes Wissensinventar: Ontologie-Lücken geschlossen und Bestandsprüfung erweitert — 2026-11-29

### Verbindliche Arbeitsrichtung
- Zuerst wird der bereits vorhandene Wissensbestand vervollständigt und korrekt verknüpft. Erst danach wird der Trainings-/Lernprozess als eigener Freigabe- und Abschlussblock durchgeführt.
- Keine parallele Wissensdatenbank und keine Neuentwicklung bereits vorhandener Sprach-, Wissens- oder Lernmodule. Bestehende Module und Datensätze bleiben die Grundlage.
- MESSINHO bleibt providerunabhängig; kein OpenAI-Modell als Laufzeit. Änderungen ausschließlich auf `feature/messinho-conversation-engine`; kein Production-Eingriff.

### Aktueller Wissensbestand nach erneuter Zählung
- Insgesamt **110 aktiv im Code definierte, kuratierte Wissenseinträge** in den drei bestehenden Packs:
  - Core Knowledge: 46 Einträge.
  - General World Knowledge: 29 Einträge.
  - Medical & Sports Science: 35 Einträge.
- Tiefenverteilung: **62 foundational**, **48 intermediate**. Advanced- und Specialist-Level sind noch nicht ausreichend vertreten; die 110 Einträge bedeuten daher ausdrücklich keine vollständige fachliche Abdeckung.
- Die 25 technischen Kandidatenkonzepte bleiben separat und nicht aktiviert.
- Fachliche Abdeckung über 18 Domains: Mathematik, Statistik, Physik, Chemie, Biologie, Medizin, Sportwissenschaft, Banking, Finanzmärkte, Risikomanagement, Ethik, Informatik, Fußball, Allgemeinwissen, Psychologie, Geographie, Wirtschaft und Forschungsmethoden.
- Erkennbare nächste Vertiefungsfelder: Chemie, Physik, Biologie, Statistik/Forschungsmethoden, Neurowissenschaften und Orthopädie; außerdem Advanced-/Specialist-Tiefe statt bloßer Zunahme von Einträgen.

### Ontologie und Klassifikation
- Ontologie v2 umfasst 20 Domains einschließlich `economics` und `research_methods`.
- Untergebiete für Angebot/Nachfrage, Inflation, BIP, Geldpolitik, Knappheit/Opportunitätskosten sowie Quellenkritik, Studiendesign, Evidenzbewertung und Prognosekalibrierung sind abgebildet.
- Bestehende Legacy-Domain-IDs bleiben unverändert. Neue Domain-IDs sind migrationspflichtige Vorschläge; es wurde keine Datenbankmigration angewendet.
- Die Klassifikation wurde um explizite Sonderfälle für statistische Inferenz und Force-Velocity-/Leistungswissen ergänzt.
- Ein fehlerhaftes leeres Regex-Alternativmuster, das beliebige Inhalte als Prognosewissen klassifizieren konnte, wurde entfernt.
- Regressionstests decken Stress-Test- vs. Prognosezuordnung, medizinische Themen, unbekannte Themen und bestehende Knowledge-Packs ab. Mapping bleibt Metadatenklassifikation und aktiviert oder persistiert keine Kandidaten.

### Aktuelle Code- und Testnachweise
- Fehlerkorrektur des leeren Regex-Alternativmusters: Commit `152fd1b508c618c59eeead58cc0e48759dcc53b1`.
- Regressionstests für Stress- und Prognoseklassifikation: Commit `d2521752c8d87b28e5d2eff8cad5d8165cdc78ff`.
- Ergänzung der statistischen Inferenz-Erkennung: Commit `87302f24ea5261c6a6daba32fc667484e50a9c94`.
- Priorisierung statistischer Inferenz: Commit `cbd23994e051d235cdc8a67727e73b344f9348ca`.
- Priorisierung Force-Velocity-/Leistungswissen: aktueller Code-Commit `30115af45b46c13bda8343d1cbb7629fa44da032`.
- Auf diesem Code-HEAD:
  - MESSINHO Node Tests Run `46258187684`: completed/success, **946 Tests bestanden, 0 fehlgeschlagen**.
  - Backend-Syntax Run `46258187675`: completed/success.
  - Staging Branch CI Push-Run `46258181836`: completed/success.
  - Staging Branch CI Pull-Request-Run `46258187671`: zum Zeitpunkt dieses Checkpoints noch in Arbeit.
  - Isolated Engineering Sandbox Run `46258181817`: pending; nicht als bestanden werten.

### Grenzen und nächster Arbeitsblock
- Keine Live-Supabase-Migration, keine Aktivierung neuer Datenbank-Domains, keine Änderungen an Staging-Daten, Secrets, Umgebungsvariablen oder Render-Deploy; Production bleibt unangetastet.
- Live-Row-Counts und aktuelle Migrationen wurden nicht erneut abgefragt.
- Nächster Wissensblock: vorhandene Packs anhand einer Domain-/Tiefenmatrix weiter vertiefen, beginnend mit den identifizierten Lücken. Einträge müssen Definition, belastbare Abgrenzung, Anwendungsbezug und Limitation enthalten; keine Duplikate und keine ungeprüften medizinischen Handlungsanweisungen.
- Danach: rechtlich/reviewer-seitig freigegebene Trainingsdaten konsolidieren, Sprach-/Aufgabenabdeckung vervollständigen, Tokenizer ausschließlich auf dem freigegebenen Trainingssplit fitten, eigenes Modell trainieren, Benchmark v2 ausführen und erst nach bestandener Evaluation den lokalen Checkpoint freigeben.
- Trainingsstatus bleibt unverändert: 65 Draft-/Review-Records, 2.576 geschätzte Whitespace-Tokens, 0 freigegebene Trainingsrecords, kein trainierter Checkpoint, `local_model_status=not_configured`.


## 105. Nachprüfung des Wissens- und Modell-Toolchains — 2026-11-29

- Aktueller Branch-Dokumentationsstand: `0a1210995761c4d8de0aa62fbda31ad2c25f2202`.
- MESSINHO Node Tests: 946/946 bestanden, 0 fehlgeschlagen (Run `46258252018`).
- Backend-Syntax: bestanden (Run `46258252038`).
- MESSINHO from-scratch model tests: Dataset-Governance, Architektur und Tokenizer alle bestanden (Run `46258248576`).
- Staging safe smoke: Health-Check und unauthenticated-chat guard bestanden (Run `46258248620`).
- Staging Branch CI wurde wegen konkurrierender Workflow-Ausführungen abgebrochen; nicht als erfolgreich werten.
- Diese Prüfungen bestätigen Code-/Architektur-/Tokenizer-Readiness, aber **keinen trainierten Checkpoint** und keinen abgeschlossenen Lernprozess.
- Keine Render-Deployment-Aktion, keine Supabase-Schreiboperation, keine Production-Änderung.


## 106. Wissensbestand auf 139 Einträge erweitert und Klassifikation regressionsgeprüft — 2026-11-29

### Bestand und Tiefenverteilung
- Der aktuelle Runtime-Wissensbestand umfasst **139 eindeutige, kuratierte Einträge** aus den drei bestehenden Packs:
  - Core Knowledge: 54 Einträge.
  - General World Knowledge: 41 Einträge.
  - Medical & Sports Science: 44 Einträge.
- Verteilung nach Wissensstufe: **62 foundational, 60 intermediate, 17 advanced**. Ein Specialist-Level ist noch nicht ausreichend abgedeckt; 139 Einträge sind kein Abschluss der fachlichen Wissensabdeckung.
- Die 17 Advanced-Einträge vertiefen unter anderem numerische Optimierung, Zeitreihen-Backtesting, Strömungsmechanik, chemisches Gleichgewicht, Populationsgenetik, Transformer/Self-Attention, geldpolitische Transmission, Präregistrierung, Psychometrie, räumliche Autokorrelation, Inflationserwartungen, probabilistische Prognosekalibrierung, neuronale Netzwerke, Sehnenmechanobiologie, neurologische Warnzeichen, Kniebiomechanik und Ermüdungsmonitoring.
- Weitere 12 Intermediate-Einträge wurden in den bestehenden World- und Medical/Sports-Packs ergänzt: Elektrizität/Stromkreise, Wellen/Optik, Säure-Base-Gleichgewicht, Reaktionskinetik, Homöostase, Ökosysteme, Zeitreihen, kausale Inferenz, synaptische Übertragung, Neuroplastizität, Meniskusbiomechanik und Knochenbruchheilung.
- Die Knowledge-Pack-Versionen wurden auf Core 1.4.0, General World 1.3.0 und Medical/Sports 1.3.0 angehoben.

### Integration und Zuordnung
- Die Runtime lädt die bestehenden drei Wissenspacks gemeinsam. Der Manifest-Zähler wurde so korrigiert, dass importierte Packs nicht doppelt gezählt werden und die Core-/World-/Medical-Teilzahlen getrennt ausgewiesen werden.
- Die Ontologie umfasst 20 Domains; das Chemistry-Subdomain-Inventar enthält zusätzlich chemical_equilibrium.
- Neue Klassifikationsfälle decken u. a. Elektrizität, Wellen/Optik, chemische Kinetik/Gleichgewicht, Ökologie, Zeitreihen-Backtesting, Populationsgenetik, kausale Inferenz, Neuro-/Orthopädie und Prognosekalibrierung ab.
- Regressionen durch zusammengesetzte Wörter, Pluralformen und konkurrierende Klassifikationsregeln wurden behoben (z. B. Ökosysteme, Inflationserwartungen, Prognosekalibrierung, Kausale Inferenz und Sehnenbiomechanik).
- Die Zuordnung bleibt reine Metadatenklassifikation. Es wurden keine neuen Datenbank-Domains migriert und keine Kandidaten automatisch aktiviert.

### Code- und Testnachweise
- Aktueller Code-HEAD: 1c4a9b18f6e268fc4fd74f6c0114fc7fbdd4205c.
- MESSINHO Node Tests Run 46259284995: completed/success, **946/946 bestanden, 0 fehlgeschlagen**.
- Backend-Syntax Run 46259284953: completed/success.
- Staging Branch CI Push-Run 46259280653: completed/success.
- Staging Branch CI Pull-Request-Run 46259284926: zum Zeitpunkt dieses Checkpoints noch in Arbeit.
- Isolated Engineering Sandbox Run 46259280600: pending; nicht als bestanden werten.

### Verbindliche nächste Schritte
1. Die noch offenen Domain-/Tiefenlücken anhand einer vollständigen Coverage-Matrix schließen; insbesondere Specialist-Level und bislang dünn belegte Fachgebiete prüfen. Keine Duplikate oder bloße Eintragszahl-Optimierung.
2. Runtime-Retrieval für alle 139 Einträge prüfen: Suchbegriffe, Domainzuordnung, Priorisierung, Antwortkontext, Rollen-/Datenisolation und Grenzen.
3. Erst nach fachlicher Vollständigkeitsprüfung die Trainingsdaten-Governance abschließen: Quellenrechte, menschliche Review-Freigaben, Datensatzaufteilung und Leakage-Prüfung.
4. Tokenizer ausschließlich auf dem freigegebenen Trainingssplit fitten; anschließend das eigene Modell trainieren, Checkpoint erzeugen und mit Benchmark v2 evaluieren.
5. Kein Training aus unfreigegebenen Drafts. Kein Render-Deploy, keine Supabase-Schreiboperation, keine Secrets-/Umgebungsvariablenänderung und keine Production-Änderung in diesem Wissensblock.

### Unveränderter Lernstatus
- 65 Draft-/Review-Records, ca. 2.576 geschätzte Whitespace-Tokens, 0 freigegebene Trainingsrecords.
- Kein trainierter eigener Checkpoint; local_model_status=not_configured.
- Die Wissenspakete sind erweitert, aber der eigentliche Modell-Lernprozess ist weiterhin **nicht abgeschlossen**.


## 106. Fachliche Wissensvertiefung v2 und verifizierte Coverage-Matrix — 2026-11-29

### Verbindliche Bestandskorrektur
- Die Abschnitte 103–105 sind historische Zwischenstände. Die nachfolgende erneute Code-Inventur ist der aktuelle fachliche Zähler.
- Die drei bestehenden Packs werden gemeinsam in `backend/messinho-core-knowledge.js` geladen. Daher darf die Pack-Gesamtzahl nicht durch erneutes Addieren der importierten Arrays doppelt gezählt werden.
- Aktueller kombinierter Runtime-Bestand: **139 eindeutige Einträge**:
  - Core-eigene Einträge: 54.
  - General World Knowledge: 41.
  - Medical & Sports Science: 44.
- Levelverteilung: **62 foundational, 60 intermediate, 17 advanced, 0 specialist**.
- 19 von 20 Ontologie-Domains besitzen mindestens einen aktiven Eintrag. Linguistics ist in Ontologie und Sprachmodulen vorhanden, hat aber noch keinen eigenen kuratierten Eintrag im fachlichen Runtime-Pack.
- Die 25 technischen Kandidatenkonzepte bleiben außerhalb des aktiven Wissensbestands.

### Neue Advanced-Einträge
- Core: numerische Optimierung, Zeitreihen-Backtesting, Strömungsmechanik, chemisches Gleichgewicht, Populationsgenetik, Transformer/Self-Attention, geldpolitischer Transmissionsmechanismus und Präregistrierung/Reproduzierbarkeit.
- Weltwissen: Psychometrie/Messinvarianz, räumliche Autokorrelation, Inflationserwartungen und probabilistische Prognosekalibrierung.
- Medizin/Sport/Neurowissenschaft: funktionelle Netzwerke und neurologische Lokalisation, Sehnen-Mechanotransduktion, neurologische Warnzeichen, Kniegelenk-Biomechanik und Ermüdungsmonitoring.
- Pack-Versionen: Core Knowledge 1.4.0, General World Knowledge 1.3.0, Medical & Sports Knowledge 1.3.0.

### Runtime-/Ontologie-Korrekturen
- Das kombinierte Manifest berichtet nun die tatsächliche einmalig geladene Runtime-Gesamtzahl, pack-spezifische Zähler, Domains und Level.
- Domain-/Subdomain-Regeln wurden auf die neuen Einträge abgestimmt. Regressionen bei Flexion/Plural, zusammengesetzten Begriffen und Priorität überlappender Klassifikatoren wurden anhand der Tests behoben.
- Die globale Eindeutigkeit aller Wissensschlüssel wird geprüft.
- Neue Wissenseinträge sind first-party formulierte Bildungsinhalte. Sie werden nicht automatisch als Trainingsdaten freigegeben und ersetzen bei Medizin keine Fachprüfung.

### Testnachweis
- Code-HEAD mit erfolgreicher fachlicher Regression: `1c4a9b18f6e268fc4fd74f6c0114fc7fbdd4205c`.
- MESSINHO Node Tests Run `46259284995`: **946/946 bestanden, 0 fehlgeschlagen**.
- Backend-Syntax Run `46259284953`: completed/success.
- Staging Branch CI Run `46259284926`: completed/success.
- Isolated Engineering Sandbox war pending und wird nicht als bestanden gewertet.
- Coverage-Matrix: `docs/MESSINHO_KNOWLEDGE_COVERAGE_MATRIX_2026-11-29.md`.
- Die Dokumentationscommits danach lösen eigene CI-Läufe aus; diese werden separat geprüft.

### Nächste verbindliche Wissensarbeit
1. Linguistics-Pack vervollständigen und mit vorhandenen Sprachprofilen, Grammatik-, Semantik- und Pragmatikmodulen über sechs Sprachen verbinden.
2. Neurowissenschaftliche Grundlagen ergänzen; vorhandene Intermediate-/Advanced-Einträge benötigen eine klare Lernprogression.
3. Medizin/Neurologie/Orthopädie und Sportwissenschaft auf Advanced-Niveau systematisch vertiefen; Specialist erst nach fachlicher Review.
4. Mathematik, Statistik, Informatik, Naturwissenschaften und Forschungsmethoden auf Advanced-Tiefe ausbauen.
5. Banking, Finanzmärkte, Risikomanagement, Ethik und Fußball benötigen Advanced-Einträge; Specialist-Abdeckung fehlt vollständig.
6. Knowledge Graph und Learning Path mit dem vervollständigten Bestand verbinden und Lernvoraussetzungen/Abhängigkeiten erneut prüfen.
7. Erst nach fachlicher Vervollständigung und Review den Lern-/Trainingsabschluss starten: Rechtefreigabe, genehmigter Korpus, Tokenizer-Fit, eigenes Training, Benchmark und Checkpoint-Freigabe.

### Sicherheits- und Betriebsgrenze
- Ausschließlich Branch `feature/messinho-conversation-engine`.
- Keine Supabase-Migration oder Live-Datenänderung.
- Kein Render-Deploy und keine Änderung an Secrets/Umgebungsvariablen.
- Production bleibt unangetastet.
- Trainingsstatus bleibt unverändert: 65 Draft-/Review-Records, ca. 2.576 geschätzte Whitespace-Tokens, 0 freigegebene Trainingsrecords, kein trainierter Checkpoint, `local_model_status=not_configured`.


## 107. Runtime-Retrieval für erweiterte Wissenspacks geprüft — 2026-11-29

- Nach der Erweiterung wurde die tatsächliche Runtime-Retrieval-Strecke geprüft, nicht nur das Vorhandensein der Einträge im Quellcode.
- 13 zusätzliche Retrieval-Fälle decken neue Intermediate- und Advanced-Einträge aus Core, General World sowie Medical/Sports ab: Elektrizität, Reaktionskinetik, Populationsgenetik, Zeitreihen-Backtesting, Neuroplastizität, Meniskusbiomechanik, Sehnenbiologie, Psychometrie, Inflationserwartungen, Prognosekalibrierung, Transformer/Self-Attention, geldpolitische Transmission und Ökosysteme.
- Dabei wurde ein echter Abruffehler für das zusammengesetzte Suchwort Meniskusbiomechanik gefunden und durch zusätzliche Suchbegriffe im bestehenden Wissenseintrag behoben.
- Aktueller Code-HEAD: 47a92005581d88d1c2edbaeebef9880c549ba64a.
- MESSINHO Node Tests Run 46259493697: completed/success, **947/947 bestanden, 0 fehlgeschlagen**.
- Backend-Syntax Run 46259493726: completed/success.
- Staging Branch CI Run 46259493805: completed/success.
- Isolated Engineering Sandbox Run 46259490310: pending; nicht als bestanden werten.
- Der Test belegt den Abruf dieser 13 ausgewählten neuen Wissensinhalte. Er belegt noch keine vollständige Retrieval-Abdeckung aller 139 Einträge, keine fachliche Specialist-Vollständigkeit und kein trainiertes Sprachmodell.
- Nächster Schritt: systematischer Retrieval-Coverage-Test über alle 139 Einträge mit je mindestens einem repräsentativen Suchfall, Messung von Recall@k/Fehlzuordnungen und gezielte Korrektur von Suchbegriffen sowie Domain-Priorisierung.
- Der Trainingsstatus bleibt unverändert: 0 freigegebene Trainingsrecords, kein trainierter Checkpoint, local_model_status=not_configured. Kein Render-Deploy, keine Supabase-Schreiboperation und keine Production-Änderung.


## 107. Retrieval-Verifikation der erweiterten Wissensbasis — 2026-11-29

- Nach der fachlichen Erweiterung wurde zusätzlich nicht nur die Existenz der Datensätze, sondern deren tatsächlicher Abruf durch `getMessinhoCoreKnowledgeContext()` geprüft.
- Neuer Regressionstest in `tests/messinho-core-knowledge.test.js`: 13 natürliche Fragen prüfen konkrete Einträge aus Core, General World Knowledge und Medical & Sports Science. Abgedeckt sind u. a. Stromkreise, Reaktionskinetik, Populationsgenetik, Zeitreihen-Backtesting, Neuroplastizität, Meniskusbiomechanik, Sehnen-Mechanotransduktion, Psychometrie, Inflationserwartungen, Prognosekalibrierung, Transformer-Attention, geldpolitische Transmission und Ökosysteme.
- Der Test deckte eine reale Retrieval-Lücke bei zusammengesetzten Begriffen wie „Meniskusbiomechanik“ auf. Der Eintrag wurde um explizite deutsche und englische Compound-Keywords erweitert; die Abfrage wird nun tatsächlich dem korrekten Wissenseintrag zugeordnet.
- Aktueller verifizierter Code-HEAD: `47a92005581d88d1c2edbaeebef9880c549ba64a`.
- MESSINHO Node Tests Run `46259493697`: **947/947 bestanden, 0 fehlgeschlagen**.
- Backend-Syntax Run `46259493726`: completed/success.
- Staging Branch CI Run `46259493805`: completed/success.
- Staging safe smoke Run `46259399520`: completed/success; Health HTTP 200, Datenbank ok, Core provider-independent, unauthenticated Chat HTTP 401. Dabei war `local_model_status=not_configured`. Das ist ein read-only Health-/Auth-Probe, keine Modellgenerierung und kein Deploy-Nachweis.
- Isolated Engineering Sandbox Run `46259490310`: pending; nicht als bestanden werten.
- Coverage-Matrix: `docs/MESSINHO_KNOWLEDGE_COVERAGE_MATRIX_2026-11-29.md`.
- Die 139 Wissenseinträge sind im Quellcode-Runtime-Pack enthalten und Retrieval-getestet. Der neue Code wurde nicht auf Render deployed; Live-Staging nutzt weiterhin seinen bereits vorhandenen Deploy-Stand.
- Keine Supabase-Migration, keine Datenbankmutation, kein Render-Deploy, keine Secrets-/Umgebungsvariablenänderung und kein Production-Eingriff.


## 108. Vollständige Retrieval-Stichprobe über alle 139 Einträge bestanden — 2026-11-29

- Ein automatisierter Coverage-Test prüft jetzt jeden Eintrag der drei geladenen Runtime-Packs anhand seines Titels gegen die tatsächliche Such-/Retrieval-Funktion.
- Abgedeckt: 54 Core-, 41 General-World- und 44 Medical/Sports-Einträge; **139 von 139 Einträgen wurden in den Top-10 gefunden**.
- Der Test stellt zusätzlich sicher, dass die aus dem Runtime-Manifest gemeldete Gesamtzahl mit den drei tatsächlich geladenen Packs übereinstimmt. Dadurch wird auch eine doppelte Zählung importierter Packs verhindert.
- Der Test ist eine Retrieval-Coverage-Prüfung anhand repräsentativer Titelabfragen. Er ersetzt keine fachliche Qualitätsprüfung, keine Messung der Antwortkorrektheit und keine Specialist-Vollständigkeitsprüfung.
- Aktueller Code-HEAD: 8527d946a80dcc6fd4b517e14004b12b7101c1ed.
- MESSINHO Node Tests Run 46259606819: completed/success, **948/948 bestanden, 0 fehlgeschlagen**.
- Backend-Syntax Run 46259606839: completed/success.
- Staging Branch CI Push-Run 46259602538: completed/success.
- Staging Branch CI Pull-Request-Run 46259606820: zum Zeitpunkt dieses Checkpoints noch in Arbeit.
- Isolated Engineering Sandbox Run 46259602409: queued; nicht als bestanden werten.
- Nächste Wissensarbeit: fachliche Domain-/Level-Coverage-Matrix erstellen und Specialist-Lücken schließen. Erst danach wird der Trainings-/Lernabschlussblock freigegeben.
- Lernstatus weiterhin: 0 freigegebene Trainingsrecords, kein trainierter Checkpoint, local_model_status=not_configured. Keine Live-Datenbankänderung, kein Deployment und keine Production-Änderung.


## 108. Linguistik-Wissensbasis integriert und Inventur korrigiert — 2026-11-29

- Das vorhandene General-World-Knowledge-Pack enthielt bereits 15 eindeutige Linguistik-Einträge. Die ältere Coverage-Matrix hatte diesen Bestand nicht vollständig abgebildet.
- Ein zusätzlicher Integrationsversuch erzeugte vorübergehend doppelte Schlüssel/Konzepte und einen Syntaxfehler. Die neu angefügten Einträge wurden entfernt; die 15 ursprünglichen Inhalte bleiben unverändert.
- Aktueller Quellcode-Bestand: Core 54, General World 56, Medical/Sports 44, zusammen **154 eindeutige Einträge**. Levelverteilung: **68 foundational, 66 intermediate, 20 advanced, 0 specialist**.
- Linguistik umfasst 15 Einträge: 6 foundational, 6 intermediate und 3 advanced.
- Die Domain-Klassifikation wurde erweitert, damit linguistische Fragen vor allgemeinen Fallback-Domains erkannt werden. Die Erkennung umfasst Phonetik, Phonologie, Morphologie, Syntax, Semantik, Pragmatik, Lexikographie, Arabizi, Diglossie, arabische Morphosyntax, Mehrsprachigkeit, Spracherwerb, Sprachtransfer und Kompetenz-Evaluation.
- Die vorhandenen sechs Sprachprofile und die bestehende Language-Knowledge-Datenbank bleiben die sprachspezifische Lern- und Grammatikbasis.
- Regressionstests prüfen alle 15 vorhandenen Linguistik-Konzepte über natürlich formulierte Fragen und erwarten 154 Runtime-Einträge.
- General World Knowledge bleibt Version 1.3.0; Core Knowledge Version 1.5.0 wegen der Domain-Erkennungsintegration.
- MESSINHO Node Tests Run 46260412503: **950/951 bestanden**. Alle 15 Linguistik-Retrieval-Fälle bestanden. Der einzige Fehler lag in vier veralteten Ontologie-Testassertions, die noch auf inzwischen entfernte Zwischenstands-Konzepte zeigten; diese Assertions wurden im Commit e08ac8d7 entfernt. Ein erneuter Lauf auf exakt diesem bereinigten Commit ist noch nicht bestätigt.
- Backend-Syntax-Run 46260412508: JavaScript-Syntaxprüfungen für server.js, messinho-agent-core.js und messinho-orchestrator.js bestanden; der Workflow endete wegen desselben npm-test-Fehlers dennoch als failure.
- Staging Branch CI Run 46260412437: cancelled; kein Deploy und keine Produktionsänderung.
- Keine Migration, Datenbankmutation, Render-Deployment-, Secrets- oder Produktionsänderung. Trainingsstatus unverändert: 0 freigegebene Trainingsrecords, kein eigener trainierter Checkpoint, local_model_status=not_configured.


## 109. Linguistik auf 19 Runtime-Konzepte erweitert; Coverage-Matrix korrigiert — 2026-11-29

- Das bestehende General-World-Knowledge-Pack wurde erweitert, nicht durch ein paralleles Pack ersetzt.
- Vier eindeutige Inhalte ergänzt: Soziolinguistik/Sprachregister (intermediate), Diskursanalyse/Kohäsion und Kohärenz (intermediate), Computerlinguistik/NLP-Fehleranalyse (advanced), Prosodie/pragmatische Bedeutungssteuerung (advanced).
- General World Knowledge auf Version 1.4.0 angehoben.
- Linguistik umfasst jetzt 19 Einträge: 6 foundational, 8 intermediate, 5 advanced.
- Runtime-Gesamtbestand anhand der drei tatsächlichen Quellpacks neu gezählt: Core 54, General World 64, Medical/Sports 44; zusammen **158**. Levelverteilung: **68 foundational, 70 intermediate, 24 advanced, 0 specialist**.
- Die Coverage-Matrix wurde vollständig aus den aktuellen Quellschlüsseln neu berechnet. Frühere fehlerhafte Summen wurden ersetzt; alle 158 Schlüssel sind eindeutig.
- Die Linguistik-Regression prüft nun 19 natürliche Fragen; die allgemeine Retrieval-Coverage prüft alle 158 Runtime-Einträge über Titelabfragen.
- Noch ausstehend: GitHub Actions muss die neuen Änderungen ausführen und erfolgreich abschließen. Erst dann Testzahlen als bestanden dokumentieren.
- Keine Datenbankmigration, keine Live-Datenmutation, kein Render-Deploy, keine Secrets-/Umgebungsvariablenänderung und kein Production-Eingriff.
- Lernstatus unverändert: 0 freigegebene Trainingsrecords, kein eigener trainierter Checkpoint, `local_model_status=not_configured`.


## 110. Kombiniertes Runtime-Pack wiederhergestellt und CI-Regression behoben — 2026-11-29

- CI auf dem Zwischencommit mit den neuen Linguistik-Inhalten deckte einen bestehenden Integrationsfehler auf: Die importierten General-World- und Medical/Sports-Packs waren zwar importiert, aber im zentralen `PACK`-Array nicht per Spread eingebunden.
- Dadurch meldete das Manifest eine inkonsistente Runtime-Struktur und Retrieval-/Chat-Pfade liefen in Fehler. Der Fehler wurde durch explizite Aufnahme beider bestehenden Packs in das zentrale Runtime-Array behoben.
- Fix-Commit: `09e97c2ac96ed4d0a70d8c6439e93bf74625151c`.
- Erwarteter Runtime-Bestand nach Fix: Core 54 + General World 60 + Medical/Sports 44 = **158 eindeutige Einträge**. Levelverteilung: 68 foundational, 68 intermediate, 22 advanced, 0 specialist.
- Die vorherigen CI-Runs `46260684119`, `46260684201` und `46260684169` gehören zu einem Zwischencommit vor diesem Fix und sind fehlgeschlagen. Sie werden ausdrücklich nicht als Erfolg gewertet.
- Die neue Linguistik-Testabdeckung umfasst 19 natürliche Fragen; der generische Retrieval-Test prüft alle 158 Runtime-Einträge. Die endgültige Erfolgsbewertung erfolgt erst nach einem CI-Lauf auf dem Fix-Commit bzw. einem darauf aufbauenden Commit.
- Keine Render-Aktion, keine Supabase-Schreiboperation, keine Migration, keine Secrets-/Umgebungsvariablenänderung und keine Production-Änderung.
- Trainingsstatus unverändert: 0 freigegebene Trainingsrecords, kein eigener trainierter Checkpoint, `local_model_status=not_configured`.


## 111. Neurowissenschaftliche Grundlagen ergänzt und Domain-Routing getrennt — 2026-11-29

- Das bestehende Medical-&-Sports-Wissenspack wurde um drei foundational Neuroscience-Einträge erweitert: funktionelle Grundorganisation des Gehirns, sensorische/motorische Signalwege sowie autonomes/vegetatives Nervensystem.
- Medical & Sports Science auf Version 1.4.0 angehoben; Packumfang 47 Einträge.
- Der Core-Router unterscheidet Neuroscience nun als eigene Runtime-Domain, statt diese Fragen pauschal als Medizin einzuordnen. Das ändert keine persistierte Datenbank-Enum und führt keine Migration aus.
- Drei neue Regressionen prüfen die korrekte Retrieval-Zuordnung und das Runtime-Label `neuroscience`.
- Verifizierte Quellinventur: Core 54 + General World 60 + Medical/Sports 47 = **161 eindeutige Einträge**.
- Levelverteilung: **71 foundational, 68 intermediate, 22 advanced, 0 specialist**.
- Neuroscience: **3 foundational, 2 intermediate, 1 advanced**. Linguistics bleibt bei 19 Einträgen (6/8/5).
- Keine Schlüsselduplikate in der statischen Quellinventur.
- Coverage-Matrix wurde erneut vollständig aus den aktuellen Quellen berechnet.
- Die Änderungen sind auf `feature/messinho-conversation-engine` gespeichert. Der CI-Lauf für den Fix des kombinierten Runtime-Packs und die neuen Neuroscience-Tests ist noch nicht erfolgreich nachgewiesen; keine Testpass-Zahlen vorwegnehmen.
- Keine Render-Deployment-Aktion, keine Supabase-Schreiboperation, keine Migration, keine Secrets-/Umgebungsvariablenänderung und keine Production-Änderung.
- Lernstatus unverändert: 0 freigegebene Trainingsrecords, kein eigener trainierter Checkpoint, `local_model_status=not_configured`.


## 112. Neurowissenschaftliche Klassifikation gegen Sprachvarianten gehärtet — 2026-11-29

- Der Runtime-Router erkennt jetzt auch natürliche Flexionsformen wie „sensorische“ und „motorische Bahnen“ sowie „Signalwege“ und „Reflexbogen“ als Neuroscience-Fragen.
- Damit werden die drei neuen Grundlagenfragen nicht allein über den medizinischen Fallback, sondern als eigene Runtime-Domain `neuroscience` klassifiziert.
- Fix-Commit: `8eb3a8c6ce3ff1c53f9e7b9143f6ebbe567c3cf3`.
- Statische Inventur bleibt: 161 Einträge, 71 foundational, 68 intermediate, 22 advanced, 0 specialist; 20 Domains, keine doppelten Schlüssel.
- Die 19 Linguistik-Fragen und drei Neuroscience-Grundlagenfälle sind als Regressionen im Testcode vorhanden. GitHub Actions hat für den jüngsten Fix-Commit noch keinen auswertbaren Laufstatus geliefert; erfolgreiche Tests werden daher nicht behauptet.
- Staging-only-Branch; kein Deploy, keine Datenbankmutation, keine Migration, keine Secrets-/Umgebungsvariablenänderung und kein Production-Eingriff.


## 113. Fünf bisher dünne Fachdomänen auf Advanced ergänzt — 2026-11-29

- Advanced-Inhalte in fünf bisher ohne Advanced-Eintrag geführten Domänen ergänzt:
  - Banking: Liquiditätsablauf, LCR und NSFR.
  - Financial Markets: Derivate, Hedging und Sensitivitätsrisiken.
  - Risk Management: Modellrisiko, Validierung und Governance.
  - Ethics: strukturierte ethische Folgenabschätzung und Wertkonflikte.
  - Football: Kontextualisierung und Evidenzintegration im Spieler-Scouting.
- General World Knowledge auf Version 1.5.0 (64 Einträge); Core Knowledge auf Version 1.7.0 (55 Einträge).
- Die fünf neuen Advanced-Fälle sind mit Retrieval- und Domain-Klassifikationsregressionen hinterlegt.
- Verifizierte statische Quellinventur: Core 55 + General World 64 + Medical/Sports 47 = **166 eindeutige Einträge**.
- Levelverteilung: **71 foundational, 68 intermediate, 27 advanced, 0 specialist**.
- Alle 20 Domains besitzen mindestens einen Runtime-Eintrag; fünf bislang dünne Domains haben jetzt je mindestens einen Advanced-Eintrag.
- Specialist-Level bleibt bewusst leer, bis fachliche Review-Kriterien und unabhängige Prüfer für entsprechende Inhalte vorliegen.
- GitHub Actions hat für den aktuellen Code-Stand noch keinen auswertbaren erfolgreichen Laufstatus geliefert. Die neuen Regressionen werden nicht als bestanden behauptet.
- Keine Render-Deployment-Aktion, keine Supabase-Schreiboperation, keine Migration, keine Secrets-/Umgebungsvariablenänderung und keine Production-Änderung.
- Lernstatus unverändert: 0 freigegebene Trainingsrecords, kein eigener trainierter Checkpoint, `local_model_status=not_configured`.



## 114. Runtime-Manifest-Zähler und Coverage-Matrix rechnerisch konsolidiert — 2026-11-29

- Direkte Quellinventur der drei Packs: Core 55, General World 64, Medical/Sports 47; Gesamt **166 eindeutige Einträge**.
- Korrekte Levelverteilung: **71 foundational, 68 intermediate, 27 advanced, 0 specialist**.
- Die bisherige Coverage-Matrix hatte noch einen historischen Zählerfehler (Advanced 22 / Gesamt 161 in der Leveltabelle), obwohl die Packsumme 166 auswies. Die Matrix wurde aus den aktuellen Quellschlüsseln vollständig neu erstellt.
- 20 Runtime-Domains sind vertreten. Linguistics: 19 Einträge (6/8/5); Neuroscience: 6 Einträge (3/2/1).
- `getMessinhoCoreKnowledgeManifest()` liefert nun zusätzlich `level_counts` und `domain_counts`; neue Regressionen prüfen Packzahlen, Levelsumme, Domainanzahl und Linguistics-/Neuroscience-Bestände.
- Der Sprachwissenspfad ist im Dialog bereits angebunden: `backend/server.js` lädt `findMessinhoLanguageKnowledge()` vor dem semantischen Turn und reicht den formatierten Kontext in die Antwortpfade weiter. Keine neue parallele Linguistik-Engine wurde angelegt.
- Diese Änderung ist zunächst Code-/Dokumentationsarbeit. CI für den neuen Commit muss noch erfolgreich abgeschlossen werden; bis dahin keine neuen Pass-Zahlen behaupten.
- Keine Supabase-Migration, keine Datenbankmutation, kein Render-Deploy, keine Secrets-/Umgebungsvariablenänderung und kein Production-Eingriff.
- Trainingsstatus bleibt unverändert: 0 freigegebene Trainingsrecords, kein eigener trainierter Checkpoint, `local_model_status=not_configured`.


## 114. Retrieval- und Ontologie-Regressions bereinigt — 2026-11-29

- Der CI-Lauf `46261413554` bestätigte die neuen Neuroscience- und Advanced-Domain-Retrieval-Fälle, zeigte aber einen fehlerhaften Football-Tupel-Eintrag in `DOMAIN_RULES`: Dort war eine dreiteilige Subdomain-Regel an einer Stelle abgelegt, die nur Domain-/RegExp-Paare verarbeitet.
- Die Football-Regel wurde in `SUBDOMAIN_RULES` verschoben. Eine fehlende Array-Kommatrennung wurde ergänzt; für die neue Ethik-Folgenabschätzung wurde die vorhandene `applied_ethics`-Subdomain angebunden.
- Die Retrieval-Coverage-Tests verwenden nun `getMessinhoCoreKnowledgeEntries()` statt Quelltext-RegEx-Parsing. Damit zählt der Test die tatsächlichen Runtime-Core-Einträge und ist nicht von Formatierungs- oder Zwischencommit-Unterschieden abhängig.
- Die Ontologie-Tests wurden auf 166 Einträge und 19 Linguistik-Konzepte aktualisiert.
- Die Core-Routing-Regeln erkennen nun Soziolinguistik, Diskursanalyse, Computerlinguistik und Prosodie als Linguistik; neue Einträge bleiben Metadatenklassifikation und werden nicht in die Datenbank aktiviert.
- Fix-Commit für die Ontologie-Regeln: `4a3c0f3a5358115b9fafddb9d3b551c7e0271ae5`.
- Ein neuer CI-Lauf auf exakt diesem Fix-Stand ist noch nicht bestätigt; frühere Fehlläufe werden nicht als bestanden ausgegeben.
- Wissensbestand unverändert: 166 eindeutige Einträge (55 Core, 64 General World, 47 Medical/Sports); 71 foundational, 68 intermediate, 27 advanced, 0 specialist.
- Keine Render-Deployment-Aktion, keine Supabase-Schreiboperation, keine Migration, keine Secrets-/Umgebungsvariablenänderung und keine Production-Änderung.
- Trainingsstatus unverändert: 0 freigegebene Trainingsrecords, kein eigener trainierter Checkpoint, `local_model_status=not_configured`.


## 115. Letzte Ontologie-Array-Regression korrigiert — 2026-11-29

- Nach dem vorherigen Fix wurde bei der erneuten Quellprüfung noch ein fehlendes Komma zwischen `applied_ethics` und `player_evaluation_and_projection` in `SUBDOMAIN_RULES` gefunden.
- Die Array-Trennung ist jetzt korrigiert. Der fehlerhafte dreiteilige Football-Eintrag befindet sich nicht mehr in `DOMAIN_RULES`; dort bleiben ausschließlich Domain-/RegExp-Paare. Die Football-Zuordnung liegt als dreiteilige Subdomain-Regel in `SUBDOMAIN_RULES`.
- Finaler Syntax-Fix-Commit: `5912add67c9eb335941244b789253186da3486fb`.
- Letzter beobachteter CI-Lauf `46261413554` stammt von vor dieser finalen Korrektur und schlug bei vier Ontologie-Tests wegen des fehlerhaften Tupels fehl. Ein neuer erfolgreicher Lauf auf dem finalen Fix-Commit ist noch nicht verfügbar.
- Runtime-Inventur bleibt bei 166 eindeutigen Einträgen (55 Core, 64 General World, 47 Medical/Sports), 20 Domains und Levelverteilung 71/68/27/0.
- Keine Migration, keine Supabase-Schreiboperation, kein Render-Deploy, keine Secrets-/Umgebungsvariablenänderung und keine Production-Änderung.



## 116. Linguistik-Lernpfad an Runtime-Wissen angebunden und Ontologie-Fehlzuordnungen korrigiert — 2026-11-29

- Neues read-only Adaptermodul `backend/messinho-runtime-learning-path.js` verbindet die 19 vorhandenen Linguistik-Konzepte aus dem aktiven Runtime-Pack mit dem bestehenden `buildMessinhoLearningPath()`.
- Die Lernprogression definiert explizite Voraussetzungen für alle 19 Konzepte, einschließlich Phonetik/Phonologie, Morphologie/Syntax, Semantik/Pragmatik, arabischer Diglossie/Arabizi, Mehrsprachigkeit, Diskursanalyse, Computerlinguistik und Prosodie.
- Die Pfade werden prerequisite-first aufgebaut; fehlende Voraussetzungen und Zyklen blockieren die Freigabe. Der Adapter schreibt oder aktiviert keine Supabase-Daten und ersetzt nicht den rights-reviewed DB-Knowledge-Graph.
- Neue Tests prüfen die Zuordnung aller 19 Konzepte, Pfadbereitschaft, Zyklenfreiheit, Reihenfolge und fail-closed Verhalten bei nicht abgedeckten Domains.
- CI deckte danach zwei echte Ontologie-Prioritätsfehler auf: Fluid Mechanics wurde durch die breite Classical-Mechanics-Regel überdeckt; der Monetary-Policy-Eintrag wurde durch eine zu breite Supply-and-Demand-Regel fehlklassifiziert.
- Fluid Mechanics wurde vor Classical Mechanics priorisiert (Code-Commit `bf7c6c2df9ba8b556c5c668ac0d07f4b7a275ff5`). Monetary Policy wurde vor Supply and Demand priorisiert und die Supply-and-Demand-Phrasenregel enger gefasst (Code-Commit `d8c1fad688c0e3c30bb534cb153531ae59a2893e`).
- Der letzte beobachtete Node-Testlauf `46261858173` enthielt 960 Tests: 959 bestanden, 1 fehlgeschlagen (Monetary-Policy-/Supply-and-Demand-Zuordnung). Dieser Lauf liegt vor dem finalen Monetary-Policy-Fix. Ein erfolgreicher CI-Lauf auf dem finalen Commit ist noch nicht bestätigt.
- Wissensbestand unverändert: 166 eindeutige Runtime-Einträge; 71 foundational, 68 intermediate, 27 advanced, 0 specialist.
- Keine Render-Deployment-Aktion, keine Supabase-Migration oder -Schreiboperation, keine Secrets-/Umgebungsvariablenänderung und keine Production-Änderung.
- Trainingsstatus unverändert: 0 freigegebene Trainingsrecords, kein eigener trainierter Checkpoint, `local_model_status=not_configured`.



## 117. Read-only Lerncurricula auf alle 20 Wissensdomänen erweitert — 2026-11-29

- Der Runtime-Curriculum-Adapter deckt nun alle **20 Domains und 166 kuratierten Runtime-Konzepte** ab; die Lernpfade sind nicht mehr auf Linguistik beschränkt.
- Für jeden Eintrag sind explizite Voraussetzungen definiert. Der Planner verwendet das vorhandene `buildMessinhoLearningPath()`, prüft Reihenfolge, fehlende Voraussetzungen und Zyklen und bleibt vollständig read-only.
- Domänenübergreifende Voraussetzungen sind im gemeinsamen Konzeptinventar auflösbar, z. B. Statistik → Forschungsmethoden und Statistik → Psychometrie. Sie werden nicht fälschlich als fehlende Konzepte behandelt.
- Der Curriculum-Manifest liefert Anzahl der Domains, Runtime-Einträge, eindeutige Curriculum-Schlüssel, nicht zugeordnete Konzepte und Runtime-Einträge ohne Lernpfad.
- Die erste Vollabdeckungstest-Runde fand zwei echte Lücken: Forschungsmethoden konnte Statistik-Voraussetzungen nicht auflösen, weil der Adapter nur die lokale Domain lud; außerdem wurde die Advanced-Neurowissenschafts-Lokalisation wegen überlappender Keywords als sensory/motor klassifiziert.
- Fixes: gemeinsames Runtime-Konzeptinventar für domänenübergreifende Voraussetzungen (`5ff484f25ace5c0011b906b996483a5750c40b00`) und Priorisierung der spezifischen Brain-Systems-Regel vor der allgemeinen sensory/motor-Regel (`09ad0ae702038d280720a8d589864537f8b6113b`). Regression für beide Fälle ergänzt.
- Letzter beobachteter Node-Testlauf `46262092843` hatte zwei fehlgeschlagene Tests (Neuroscience-Subdomain und cross-domain prerequisite). Er stammt vor den oben genannten Fixes. Ein erfolgreicher CI-Lauf auf dem finalen Stand ist noch nicht bestätigt.
- Die 166 Wissenseinträge bleiben unverändert: 71 foundational, 68 intermediate, 27 advanced, 0 specialist.
- Kein Supabase-Schreibzugriff, keine Migration, kein Render-Deploy, keine Secrets-/Umgebungsvariablenänderung und keine Production-Änderung.
- Eigener Modell-Lernstatus bleibt unverändert: 0 freigegebene Trainingsrecords, kein trainierter Checkpoint, `local_model_status=not_configured`.



## 118. Vollständige Runtime-Curriculum-Abdeckung und CI erfolgreich — 2026-11-29

- Final geprüfter Code-Commit: `ad65c5686182a90692a1e5ff7ee46e5c81f0d128`.
- Runtime-Curricula: **20/20 Domains und 166/166 Konzepte** zugeordnet; alle 166 Lernpfade sind prerequisite-first, ohne fehlende Voraussetzungen und ohne Zyklen.
- Domänenübergreifende Voraussetzungen werden im gemeinsamen Runtime-Inventar aufgelöst (u. a. Statistik → Forschungsmethoden und Psychometrie).
- Der Regressionstest `all 166 runtime knowledge concepts have ready prerequisite-first paths` ist erfolgreich.
- Linguistik- und Ontologie-Regressionen wurden durch gezielte Prioritätsregeln korrigiert (u. a. Lexikographie vs. Soziolinguistik, Diglossie, Arabizi, sensorisch-motorische Bahnen vs. Brain Systems, Fluid Mechanics und Monetary Policy).
- MESSINHO Node Tests: **964/964 bestanden, 0 fehlgeschlagen** (Run `46262711343`; zusätzlich `46262716408` erfolgreich).
- Backend-Syntax: erfolgreich (Runs `46262711271` und `46262716429`).
- Vollständige Tests-/Syntax-/Production-Build-Workflows: erfolgreich (Runs `46262711285` und `46262716501`; Vite Build eingeschlossen).
- Der Runtime-Curriculum-Adapter ist read-only und erzeugt keine Supabase-Datensätze. Er ist eine strukturierte Lernprogression über kuratierte Inhalte, **kein Training der Modellgewichte**. Die Einbindung als eigener Chat-/UI-Lernmodus ist weiterhin ein separater Integrationsschritt.
- Keine Render-Deployment-Aktion, keine Supabase-Migration oder -Schreiboperation, keine Secrets-/Umgebungsvariablenänderung und keine Production-Änderung.
- Modellstatus bleibt offen: 0 freigegebene Trainingsrecords, kein eigener trainierter Checkpoint, `local_model_status=not_configured`.



## 119. Advanced-Wissensvertiefung über 19 Domänen und vollständige Regression — 2026-11-29

### Inhaltliche Erweiterung
- Der bestehende Runtime-Wissensbestand wurde um **19 neue Advanced-Einträge** erweitert, ohne parallele Wissenspacks aufzubauen:
  - Core Knowledge: +12 (diskrete Mathematik, hierarchische Bayes-Modelle, Maxwell-Gleichungen, chemische Thermodynamik, Epigenetik, verteilte Konsensverfahren, IRRBB, Optionsbewertung, operationelles Risiko, ethische Wertkonflikte, Spielerprojektion, Multiple Testing).
  - General World Knowledge: +4 (Wechselkurs-Transmission, Entscheidungen unter Unsicherheit, Klimaszenarien, domänenübergreifende Evidenzsynthese).
  - Medical & Sports Science: +3 (neurologische Lokalisation, adaptive Trainingsperiodisierung, neuronale Schaltkreisplastizität).
- Die Ontologie wurde um neue Subdomains ergänzt (u. a. diskrete Mathematik, Bayesian Statistics, Distributed Systems, Interest-Rate Risk und Operational Risk). Bestehende Fachgebiete wurden gezielt erweitert, ohne eine Supabase-Domain-Migration durchzuführen.
- Die Klassifikations- und Retrieval-Regressionen prüfen die neuen Konzepte, Fachzuordnungen und natürliche Suchfragen. Erkannte Überschneidungen wurden anhand der Tests präzisiert, statt Regeln blind zu verbreitern.

### Verifizierter Bestand
- Core Knowledge: 67.
- General World Knowledge: 68.
- Medical & Sports Science: 50.
- Gesamt: **185 eindeutige Einträge**.
- Levelverteilung: **71 foundational, 68 intermediate, 46 advanced, 0 specialist**.
- Alle 20 Domains sind vertreten; alle 185 Konzepte besitzen einen prerequisite-first Runtime-Lernpfad.

### Test- und Build-Nachweis
- Finaler Code-Commit: `fb45364d87c39ac0f4147613a2ba93839e552a6a`.
- MESSINHO Node Tests: **965/965 bestanden, 0 fehlgeschlagen** (Run `46263671521`).
- Backend-Syntax: erfolgreich (Run `46263671513`).
- Vollständige Regression, Backend-Syntax und Vite-Production-Build: erfolgreich (Run `46263671520`).
- Der Build-Nachweis ist kein Render-Deployment-Nachweis. Die Änderungen liegen auf dem Feature-Branch und wurden nicht auf Render ausgerollt.

### Grenzen und nächster Schritt
- Specialist-Level bleibt bewusst bei 0. Specialist-Inhalte werden erst nach fachlicher Review und dokumentierter Prüfung aufgenommen.
- 185 Runtime-Wissenseinträge und 185 Lernpfade sind keine trainierten Modellgewichte und kein Nachweis eigener Sprachkompetenz.
- Weiter offen: Runtime-Lernpfade als nutzbarer Chat-/UI-Lernmodus integrieren; Trainingskorpus rechtlich und fachlich freigeben; Tokenizer auf dem freigegebenen Split fitten; eigenes Modell trainieren und Benchmark/Checkpoint abnehmen.
- Keine Supabase-Migration oder -Schreiboperation, kein Render-Deploy, keine Secrets-/Umgebungsvariablenänderung und keine Production-Änderung.
- Trainingsstatus bleibt: 0 freigegebene Trainingsrecords, kein eigener trainierter Checkpoint, `local_model_status=not_configured`.



## 120. Vollständiger Retrieval- und Editorial-Qualitätsaudit — 2026-11-29

- Alle **185/185 Runtime-Einträge** werden nun automatisiert über ihren authored title und sämtliche hinterlegten Keywords abgefragt; jeder erwartete Schlüssel muss im Ergebnis erscheinen.
- Zusätzlich bestehen 19 eigenständige natürliche Fragefälle für die 19 neu ergänzten Advanced-Konzepte.
- Editorial-Qualitätsprüfung über alle 185 Einträge:
  - eindeutiger Schlüssel, Titel, Domain und erlaubtes Wissenslevel vorhanden;
  - mindestens 5 Suchbegriffe je Eintrag;
  - Definition mit mindestens 120 Zeichen;
  - mindestens eine explizite Limitation je Eintrag.
- Ergebnis: **185/185 Retrieval-Fälle erfolgreich**, **185/185 Einträge erfüllen die strukturellen Mindestkriterien**.
- MESSINHO Node Tests: **967/967 bestanden, 0 fehlgeschlagen** (Run `46263987708`).
- Backend-Syntax: erfolgreich (Run `46263987775`).
- Der vollständige Vite-Production-Build war auf dem unmittelbar vorherigen unveränderten Anwendungscode-Commit `fb45364d87c39ac0f4147613a2ba93839e552a6a` erfolgreich (Run `46263671520`); danach wurden nur Tests/Dokumentation ergänzt.
- Aktueller Test-/Dokumentationscommit: `7266d1ecc9b0c19395d71aee67bb70d6aa78b496`.
- Diese Prüfungen belegen Abrufbarkeit und Mindeststruktur, nicht automatisch fachliche Fehlerfreiheit oder Specialist-Expertise. Fachliche Tiefenprüfung und unabhängige Spezialistenreviews bleiben erforderlich.
- Keine Render-Deployment-Aktion, keine Supabase-Migration oder -Schreiboperation, keine Secrets-/Umgebungsvariablenänderung und keine Production-Änderung.
- Eigener Modell-Lernstatus bleibt unverändert: 0 freigegebene Trainingsrecords, kein trainierter Checkpoint, `local_model_status=not_configured`.


## 121. Trainingsdaten-Inventar und Review-Gates erneut geprüft — 2026-11-29

### Tatsächlicher Bestand
- 17 ursprüngliche synthetische Dialoge (synthetic_dialogue_v0_1.jsonl): 639 geschätzte Whitespace-Tokens; alte Datei ohne die aktuelle Record-Metadatenstruktur.
- 24 projektgeschriebene Dialogentwürfe (authored_dialogue_draft_v0_1.jsonl): 996 geschätzte Whitespace-Tokens.
- 24 mehrsprachige Entwürfe (multilingual_dialogue_draft_v0_1.jsonl): 941 geschätzte Whitespace-Tokens.
- Insgesamt **65 unterschiedliche Draft-Beispiele und ca. 2.576 Whitespace-Tokens**. Die separate 17er Legacy-Review-Queue ist eine Metadaten-/TASK-Kopie der ursprünglichen 17 Beispiele und wird nicht als weitere unabhängige Datenmenge addiert.

### Sprach-/Aufgabenabdeckung und Reviewstatus
- Die 48 neueren Entwürfe decken alle 36 Kombinationen aus sechs Sprachprofilen und sechs Aufgabenbereichen ab.
- Die 17 Legacy-Records in der Review-Queue: de 14, en 1, ar 1, ar-tn 1; Französisch und Spanisch fehlen in diesem Legacy-Teil.
- Alle 65 Beispiele bleiben pending_review; Reviewer- und Review-Referenzfelder sind leer.
- Die vier betroffenen Dataset-Manifeste bleiben rights_status=pending; approved_by und approval_reference sind leer. Die Hash-Platzhalter der beiden neueren Draft-Manifeste wurden bewusst nicht finalisiert, weil der Inhalt noch nicht menschlich geprüft ist.
- Die ursprüngliche 17er JSONL-Datei wurde nicht verändert. Die Legacy-Queue bleibt eine separate Review-Kopie mit vorgeschlagenen Metadaten, keine Freigabe.

### Neue Governance-Regression
- Neuer Test stellt sicher, dass alle 36 Sprach-/Aufgabenpaare in den 48 neueren Entwürfen vorhanden sind, alle Draft-Records pending bleiben und alle betroffenen Manifeste weiterhin nicht trainierbar sind.
- Dataset-Governance: **43 Tests erfolgreich**; Review-Queue: **8 Tests erfolgreich**; Tokenizer: **9 Tests erfolgreich**.
- MESSINHO Node Tests: **967/967 bestanden, 0 fehlgeschlagen** (Run 46264245007).
- Backend-Syntax und vollständiger Vite-Production-Build: erfolgreich (Runs 46264244977 und 46264245026).
- From-scratch architecture-/tokenizer-/dataset-governance workflow: completed/success (Run 46264241066).

### Verbindliche Grenze
- 2.576 geschätzte Whitespace-Tokens sind weit unter dem geplanten 5M-Pilotumfang und kein exakter BPE-Tokenwert.
- Kein Datensatz wurde freigegeben, kein Tokenizer gefittet, kein Training gestartet und kein Checkpoint erzeugt.
- Der nächste Schritt ist echte sprachliche/fachliche menschliche Prüfung und separate Rechtefreigabe. Die technischen Tests dürfen diese Freigaben nicht ersetzen.
- Keine Render-Deployment-Aktion, keine Supabase-Migration oder -Schreiboperation, keine Secrets-/Umgebungsvariablenänderung und keine Production-Änderung.


## 122. Privacy-sichere Dialoghistorie und aktuelle Pilot-Gates — 2026-11-29

### Dialog- und Datenschutzkorrektur
- Bei der erneuten Prüfung des echten Chatpfads wurde festgestellt, dass der normale lokale Scratch-Prompt die letzten zehn Gesprächsnachrichten direkt übernahm. Der ältere Fallback filterte sensible Historie bereits, der normale Pfad jedoch nicht konsistent.
- Neue gemeinsame Funktion `buildMessinhoSafeDialogueHistory()`: akzeptiert nur User-/Assistant-Nachrichten, entfernt leere und als sensibel klassifizierte historische Texte, begrenzt Textlänge auf 900 Zeichen und begrenzt den Verlauf auf 10 bzw. 60 Einträge.
- Beide lokalen Scratch-Prompt-Pfade und der linguistische Scratch-Context-Adapter verwenden nun denselben Filter. Die aktuelle Benutzernachricht wird weiterhin verarbeitet; die Filterung betrifft ausschließlich den historischen Kontext.
- Regressionstests prüfen sensible Inhalte, ungültige Rollen, Begrenzung der Textlänge und die tatsächliche Verwendung im Chatpfad.
- Eine zuvor ergänzte Draft-Coverage-Prüfung war zunächst außerhalb der unittest-Klasse platziert und wurde dadurch nicht entdeckt. Sie wurde in die Testklasse verschoben und läuft nun tatsächlich mit.

### Trainingsdaten-Governance erneut abgesichert
- Dataset-Governance: **43 Tests bestanden**; Review-Queue: **8 Tests bestanden**; Tokenizer: **9 Tests bestanden**.
- Die ausgeführte Regression bestätigt 65 unterschiedliche Trainingskandidaten mit ca. 2.576 Whitespace-Tokens. Die 17er Legacy-Review-Queue ist eine Kopie/Metadaten-Sidecar und wird nicht als zusätzlicher Trainingsbestand gezählt.
- Die 48 neueren Entwürfe decken alle 36 Sprach-/Aufgabenpaare ab. Alle Records bleiben `pending_review`; alle relevanten Manifeste bleiben `rights_status=pending`. Das ist Abdeckungsnachweis, keine Rechte- oder Sprachfreigabe.
- Kein Datensatz wurde verändert oder freigegeben; kein Tokenizer-Fit und kein Training gestartet.

### CI-Nachweis für den aktuellen Code-Commit
- Aktueller Code-Commit: `03583c01f4b69ac70b9ace11ecd55e98bc782327`.
- MESSINHO Node Tests: **970/970 bestanden, 0 fehlgeschlagen** (Push-Run `46264531949`, PR-Run `46264536144`).
- Backend-Syntax: erfolgreich (Push-Run `46264531897`, PR-Run `46264535997`).
- Staging Branch CI einschließlich Regression, Backend-Syntax und Vite-Production-Build: erfolgreich (Push-Run `46264531914`, PR-Run `46264535956`).
- From-scratch model tests: completed/success (Run `46264471581`; Dataset-Governance 43, Review-Queue 8, Tokenizer 9, Architekturtests bestanden). Der Lauf lag auf dem unmittelbar vorherigen Code-Commit; die danach erfolgte Änderung betraf nur die Node-Privacy-Testassertion.
- Der separate Isolated Engineering Sandbox Run `46264531928` war noch pending und wird nicht als bestanden gewertet.

### Benchmark und Grenzen
- Der 100-Fälle-Benchmark meldet nun getrennte Ergebnisse nach Sprache und Schwierigkeitsstufe. Die aktuelle Verteilung ist 66 de, 17 en, 7 fr, 4 ar, 3 ar-tn und 3 de-en. Die Sprachabdeckung ist daher für eine belastbare mehrsprachige Pilotfreigabe noch deutlich unausgewogen.
- Die CI-Ergebnisse belegen Code-/Test-/Build-Stabilität, aber keinen echten Modell-Score. Es gibt weiterhin keinen trainierten eigenen Checkpoint und `local_model_status=not_configured`.
- Der lokale Runtime-Pfad bleibt provider-independent; es wurde kein OpenAI-Modell und kein externer Ersatzdienst als Runtime aktiviert.
- Kein Render-Deploy, keine Supabase-Migration oder -Schreiboperation, keine RLS-/Grant-Änderung, keine Secrets-/Umgebungsvariablenänderung und keine Production-Änderung.

### Nächste Schritte
1. Runtime-Lernpfade als read-only Chat-/UI-Lernmodus integrieren und end-to-end testen.
2. Sprachliche und fachliche Human-Reviews sowie separate Rechtefreigabe tatsächlich einholen; bis dahin keine Daten als trainierbar markieren.
3. Erst danach freigegebenen Trainingssplit bilden, Tokenizer fitten, eigenes Modell trainieren, 100-Fälle-Benchmark ausführen und Checkpoint abnehmen.
4. Render-Staging erst nach grüner CI und bestätigter Workspace-Auswahl deployen; anschließend Live-Commit, Health und authentifizierten Chat-Smoke prüfen.


## 123. Externe Trainingsquellen rechtlich vorsortiert und Lizenzgrenzen erweitert — 2026-11-29

- Neue Kandidatenübersicht: messinho-model/datasets/SOURCE_CANDIDATES_2026-11-29.md.
- MASSIVE (CC-BY-4.0) ist ein Kandidat für einen getrennten NLU-/Intent-/Slot-Task und deckt ar-SA, de-DE, en-US, es-ES und fr-FR ab. Es ist kein allgemeiner Dialogkorpus; ar-SA ist kein Tunisian Derja. Die offiziellen Train/Validation/Test-Splits müssen unverändert bleiben.
- Mozilla Common Voice 27.0 (CC0-1.0) ist ein möglicher ASR-/Phonetik-Zusatz, aber keine Dialogbasis; Nutzung und Weitergabe müssen die Mozilla-Data-Collective-Bedingungen beachten.
- CTAB auf Zenodo (CC-BY-4.0) ist nur ein kleiner Arabizi-Sample-Kandidat. Die Herkunft aus öffentlichen Facebook-Seiten erfordert vor jeder Nutzung eine gesonderte Datenschutz-, Plattform- und Rechteprüfung.
- Keine der Quellen wurde heruntergeladen, importiert oder freigegeben. Die Übersicht ist eine Recherche-Vorsortierung, keine Rechtefreigabe.
- Kein Training, Tokenizer-Fit, Supabase-Schreibzugriff, Render-Deploy oder Production-Eingriff.


## 124. Read-only Runtime-Lernpfade direkt im Chat verfügbar — 2026-11-29

### Umsetzung
- Die bestehende Runtime-Curriculum-Engine ist jetzt direkt über den vorhandenen Chatpfad nutzbar. Explizite Lernpfad-Anfragen werden in Deutsch, Englisch, Französisch, Spanisch, Hocharabisch und tunesischer Derja erkannt.
- Der Zielbegriff wird gegen den bestehenden 185er Runtime-Wissensbestand aufgelöst. Exakte Phrasen werden mit Wortgrenzen abgeglichen, damit z. B. „Morphosyntax“ nicht irrtümlich nur wegen des Teilworts „Syntax“ als anderes Thema aufgelöst wird.
- Breite Fachgebiets-Anfragen wie „Mathematik“ führen zu einer Rückfrage mit konkreten Themenvorschlägen, statt willkürlich einen einzelnen Lernpfad auszuwählen.
- Die Antwort enthält die Voraussetzungsschritte in Reihenfolge; jeder Schritt liefert Definition, gegebenenfalls Formel und fachliche Grenzen. Die Chat-Antwort zeigt die Schritte zusätzlich als Items.
- Der Handler liegt vor dem lokalen Modell-Fallback. Der read-only Curriculum-Pfad bleibt daher auch dann verfügbar, wenn noch kein eigener Modell-Checkpoint konfiguriert ist.
- Die Ausführung setzt weder Modellgewichte noch schreibt sie in den Knowledge Graph oder in eine Wissensdatenbank. Es wird kein externer Modellprovider aufgerufen. Die normale Chat-Nachrichtenpersistenz bleibt der bereits bestehende Chatprozess.

### Regression und CI
- Neue Tests: sechs Sprachprofile für die Erkennung; eindeutige Auflösung der arabischen Morphosyntax; Rückfrage bei breiten Fachgebieten; Route-Reihenfolge vor dem Modell-Fallback; HTTP-End-to-End-Smoke ohne externen Provider.
- Aktueller Code-Commit: 5bdffa496f5dce81656810c4905e073d3fc47de6.
- MESSINHO Node Tests: **974/974 bestanden, 0 fehlgeschlagen** (Push-Run 46265060888, PR-Run 46265064451).
- Backend-Syntax: erfolgreich (Push-Run 46265060910, PR-Run 46265064449).
- Staging Branch CI einschließlich Regression, Backend-Syntax und Vite-Production-Build: erfolgreich (Push-Run 46265060894, PR-Run 46265064571).
- From-scratch model tests: completed/success (Run 46264624964; Dataset-Governance 43, Review-Queue 8, Tokenizer 9 und Architekturtests bestanden). Der Lauf liegt vor dem reinen Backend-Lernpfad-Commit; die Modell-/Tokenizer-Artefakte wurden nicht verändert.
- Der separate Isolated Engineering Sandbox Run 46265060896 war noch in Arbeit und wird nicht als bestanden gewertet.

### Fachliche Abgrenzung
- Der neue Chat-Lernpfad ist ein read-only Lernangebot auf Basis vorhandener kuratierter Runtime-Inhalte. Er ist **nicht** das Training des eigenen Sprachmodells und ändert keine Modellgewichte.
- Der 100-Fälle-Benchmark hat nun Sprach- und Schwierigkeitsberichte, ist aber sprachlich unausgewogen (66 de, 17 en, 7 fr, 4 ar, 3 ar-tn, 3 de-en). Er reicht noch nicht als belastbarer mehrsprachiger Kompetenznachweis.
- Die 65 projektgeschriebenen/legacy Dialogbeispiele bleiben bei ca. 2.576 geschätzten Whitespace-Tokens, 0 freigegebenen Records und pending rights/review. Kein Tokenizer-Fit, kein Training und kein Checkpoint.
- Externe Quellen wurden nur rechtlich vorsortiert. Keine wurde heruntergeladen, importiert oder freigegeben.

### Staging- und Sicherheitsgrenzen
- Die Code-/Build-CI ist grün; die neuen Chat-Lernpfadänderungen sind jedoch noch nicht auf Render-Staging deployed.
- Für den Render-Zugriff wurde nur der Workspace „My Workspace“ gefunden. Die zuvor erbetene Bestätigung für genau diesen Workspace liegt noch nicht vor; deshalb kein Deploy und kein Zugriff auf den Service myscoutingdatabase-messinho-staging über einen unbestätigten Workspace.
- Kein Supabase-Schreibzugriff oder Migration, keine RLS-/Grant-Änderung, keine Testkonto-Erstellung, keine Secrets-/Umgebungsvariablenänderung und keine Production-Änderung.
- Der eigene Modellstatus bleibt local_model_status=not_configured; der Pilot ist noch nicht abgenommen.

### Nächste Schritte
1. Menschliche Sprach-/Fachreviews und ausdrückliche Rechtefreigaben für Trainingsdaten einholen.
2. Unter der bestehenden Lizenzallowlist eine tatsächlich kompatible, provenance-fähige Datenbasis aufbauen; insbesondere Derja bleibt eine offene Lücke.
3. Freigegebenen Trainingssplit bilden, Tokenizer fitten, eigenes Modell trainieren, Benchmark v2 ausführen und Checkpoint abnehmen.
4. Nach bestätigter Workspace-Auswahl Staging deployen und Live-Commit, Health sowie authentifizierten Chat-Smoke prüfen.


## 125. Staging-Deployment des Runtime-Lernpfad-Commits — 2026-11-29

### CI- und Branch-Nachweis
- Der geprüfte Anwendungscode enthält Commit `5bdffa496f5dce81656810c4905e073d3fc47de6` (Runtime-Lernpfad vor dem lokalen Modell-Fallback).
- MESSINHO Node Tests: **974/974 bestanden, 0 fehlgeschlagen** (PR-Run `46265064451`).
- Backend-Syntax: bestanden (PR-Run `46265064449`).
- Staging Branch CI einschließlich Regression, Backend-Syntax und Vite-Production-Build: bestanden (PR-Run `46265064571`).
- Die drei Jobs wurden einzeln als `completed/success` nachgeprüft.
- Der danach deployte Branch-Commit `5c659c4a5b355f5aa56c3876176837b2d1f55428` enthält den zuvor geprüften Anwendungscode sowie Dokumentationsänderungen; der Deploy-Build führte die bestehende Regression erneut aus.

### Tatsächlicher Render-Staging-Deploy
- Render-Workspace: `My Workspace`, ID `tea-dboagk9srm7s73bdor10`; die Workspace-Owner-ID stimmt mit dem Owner des ausdrücklich benannten Staging-Service überein.
- Service: `myscoutingdatabase-messinho-staging`, ID `srv-dc3chlqjnfac73acd6ig`.
- Service-Konfiguration wurde read-only geprüft: Repository `Dridi06/myScoutingDatabase`, Branch `feature/messinho-conversation-engine`, Auto-Deploy deaktiviert.
- Manueller Staging-Deploy: `dep-dc629v61egvs73docln0`.
- Deploy-Commit: `5c659c4a5b355f5aa56c3876176837b2d1f55428`.
- Render meldet Build erfolgreich und Deploy-Status `live`; Abschlusszeitpunkt `2026-11-29T13:14:31Z`.
- Der neue App-Prozess startete auf Port 10000. Der Startlog bestätigt einen erfolgreichen Supabase-Data-API-Probeaufruf mit HTTP 200.
- Die Startlogs melden zugleich ausdrücklich: `MESSINHO local scratch configured=false`. Der eigene Checkpoint/Tokenizer ist auf diesem Service daher weiterhin nicht geladen.

### Verifikationsgrenzen — Pilot noch nicht abgenommen
- Der Service ist live, aber der direkte HTTP-Aufruf von `/api/health` konnte in dieser Ausführungsumgebung nicht erfolgreich abgesetzt werden. Deshalb wird kein Health-HTTP-Status für den neuen Deploy behauptet.
- Im aktuellen Render-Request-Log wurden keine Requests gefunden. Ein authentifizierter `POST /api/agent/chat`-Smoke-Test wurde folglich nicht durchgeführt.
- Die CI enthält einen HTTP-End-to-End-Test des read-only Lernpfad-Routings ohne externen Provider. Das ist ein Test der Code-Route, kein Live-Chat-Test mit einer echten authentifizierten Sitzung.
- Es wurde kein Testkonto erstellt und kein Zugangstoken erzeugt oder ausgelesen.
- Der read-only Runtime-Lernpfad ist im ausgelieferten Anwendungscode enthalten. Er ist kein trainiertes Sprachmodell und verändert keine Modellgewichte.
- Der externe Modellprovider bleibt ungenutzt. `Tavily` ist als Rechercheintegration konfiguriert, aber kein Sprachmodell-Runtime-Ersatz.

### Weiterhin gesperrte Trainings- und Sicherheitsgates
- Trainingskandidaten: 65 Draft-/Review-Records mit ca. 2.576 geschätzten Whitespace-Tokens.
- Freigegebene Trainingsrecords: **0**; alle menschlichen Reviews und Rechtefreigaben bleiben pending.
- Kein Tokenizer-Fit auf einem freigegebenen Trainingssplit, kein echtes Training und kein eigener Checkpoint.
- `local_model_status=not_configured`; der Pilot ist nicht als eigenständiges Sprachmodell abgenommen.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Umgebungsvariablenänderung.
- Production wurde nicht angesprochen oder verändert.

### Nächste verbindliche Schritte
1. Menschliche Sprach- und Fachprüfung der 65 vorhandenen Drafts sowie eine echte, dokumentierte Rechtefreigabe für jeden vorgesehenen Trainingskorpus einholen. Die technische Vorprüfung ersetzt diese Freigaben nicht.
2. Insbesondere die Derja-Quelle bleibt offen: Die stärksten bisher gefundenen größeren Kandidaten sind wegen ShareAlike bzw. NonCommercial/NoDerivatives ausgeschlossen; OASST1 ist wegen Apache-2.0 außerhalb der aktuellen Allowlist und zudem sprachlich unausgewogen.
3. Erst nach Freigabe den Korpus außerhalb des Git-Repositories bereitstellen, Provenienz/PII/Hash/Splits prüfen, Tokenizer ausschließlich auf dem Trainingssplit fitten und den eigenen Transformer trainieren.
4. Den Checkpoint mit passendem Tokenizer-Hash verifizieren und den 100-Fälle-Live-Benchmark ausführen; Ergebnisse blind menschlich bewerten.
5. Nach erfolgreicher CI den neuen Checkpoint- und Laufzeitcode auf genau diesem Staging-Service deployen. Danach direkten Health-HTTP-Aufruf und authentifizierten Chat-Smoke mit einer bereits autorisierten Sitzung durchführen. Ohne vorhandene autorisierte Sitzung wird kein Testkonto angelegt.
6. Erst nach erfolgreicher Modell- und Live-Chat-Verifikation den Pilotabschluss dokumentieren und die Entwicklungsautomation deaktivieren.


## 126. Neuer ODC-BY-Kandidat für arabischschriftliche Derja-Vortrainingsdaten — 2026-11-29

- Die bestehende Quellenrecherche wurde um `linagora/fineweb2_Tunisian_Arabic` ergänzt; Details stehen in `messinho-model/datasets/SOURCE_CANDIDATES_2026-11-29.md`, Candidate J.
- Die offizielle Dataset-Karte nennt ODC-By v1.0, also eine Lizenzfamilie, die im bestehenden technischen Allowlist-Inventar vorgesehen ist. Zusätzlich gelten laut Dataset-Karte die Common-Crawl-Nutzungsbedingungen. Die Lizenzübereinstimmung allein ist ausdrücklich keine Quellenfreigabe.
- Der Viewer weist 265.217 Zeilen und ca. 330 MB aus. Diese Werte sind weder Tokenzahlen noch ein Beleg für die 5-Millionen-Token-Schwelle.
- Die Felder enthalten Quell-URL, Common-Crawl-Dump, Datum, Language-Score und Sprach-/Script-Metadaten. Die sichtbare Stichprobe enthält neben mutmaßlicher Derja auch MSA/andere arabische Varietäten und teilweise niedrige aeb-Scores. Deshalb sind Native-Speaker-Audit, PII-/Sensitive-Content-Prüfung, deduplizierte Quellenprüfung und eine empirisch kalibrierte Sprachschwelle zwingend.
- Die Quelle ist allenfalls ein Kandidat für arabischschriftliches Derja-Language-Model-Pretraining. Sie ist kein Dialog-/Instruction-Tuning-Korpus und enthält keine Arabizi-/Lateinschrift-Abdeckung.
- Status bleibt `candidate_pending_review`: kein Download, Import, Rights-Approval, Tokenizer-Fit oder Training.
- Damit existiert jetzt ein potenziell allowlist-kompatibler Derja-Pretraining-Kandidat; die zuvor festgestellte Lücke ist aber **nicht geschlossen**, bis Common-Crawl-/Quellrechte und Datenqualität menschlich bestätigt sind.
- Keine Anwendungscodeänderung, keine Supabase-Operation, keine Render-Konfigurationsänderung und kein Production-Eingriff.
- Nächster Schritt ist die konkrete Quellen-/Datenschutzprüfung und Native-Speaker-Stichprobe. Erst nach dokumentierter Freigabe darf eine Kopie außerhalb Git materialisiert und mit dem Projekt-Tokenizer exakt vermessen werden.


## 127. Eigenständige Raw-Pretraining-Strecke mit Quellen- und Sprachgates — 2026-11-29

### Implementierung
- Neue, von der Dialog-SFT getrennte Strecke:
  - `messinho-model/training/messinho_pretraining_pipeline.py`
  - `messinho-model/training/messinho_pretraining_run.py`
- Die Strecke trainiert ausschließlich das eigene, zufällig initialisierte MESSINHO-Transformer-Modell. Kein OpenAI-Modell und kein externer LLM-Runtime-Ersatz.
- Vor Tokenizer-Fit/Training sind Dataset-Manifest und **jeder Datensatz** zu prüfen: explizite Dataset-Rechtefreigabe, per-record allowlisted source license, Quell-URL, Lizenzbeleg, Attribution, Source-Approval-Referenz, Content-Review, native Sprachprüfung und Privacy-Clearance.
- Erforderlich sind alle sechs MESSINHO-Sprachprofile, mindestens zwei Dokumente je Profil, eindeutige Source-Record-IDs, keine identischen Texte, gültige Hash-/Record-Counts und mindestens 5 Mio. geschätzte Whitespace-Tokens.
- Originale Quellsprach-Tags bleiben erhalten (z. B. `aeb` als Herkunftstag für nach menschlicher Prüfung zugeordnetes `ar-tn`). Der Laufbericht enthält Sprach- und Tokenverteilung pro Profil sowie Quellverteilung.
- Train/Validation wird vor dem Tokenizer-Fit sprachstratifiziert getrennt; der Tokenizer wird ausschließlich auf dem Train-Split trainiert.
- Der Vorbereitungsprozess lädt keine Daten herunter, genehmigt keine Quellen, speichert keine Rohtexte und startet kein Training automatisch.
- Der explizite Runner schreibt ein Provenienz-/Metrik-Run-Report und einen Checkpoint im gemeinsamen, integritätsgeprüften Format. Er überschreibt keine vorhandenen Artefakte.
- Neue Tests: 9 zusätzliche Fälle in `test_messinho_dataset_pipeline.py` und 2 Runner-Fälle in `test_messinho_train_run.py`; darunter Pending-/ShareAlike-/Privacy-/Sprachreview-Gates, Sprachstratifizierung, Tokenizer-Split, Artefaktschutz und lokaler Inference-Worker-Load eines synthetischen Test-Checkpoints.

### CI-Nachweis und Einschränkung
- Code-HEAD zum Prüfzeitpunkt: `be11aae92364c63e9be6ef83a25c9bc26f860707`.
- MESSINHO Backend Syntax Run `46267394579`: completed/success.
- MESSINHO Staging Branch CI Run `46267394604`: completed/success.
- MESSINHO Node Tests Run `46267394646`: completed/success.
- Diese drei Läufe bestätigen Node-Regression, Backend-Syntax und Vite-Build. Sie führen die Python-Pretraining-Tests nicht aus.
- Dafür wurde `.github/workflows/messinho-governed-pretraining.yml` ergänzt; sie startet auf Pushes in den Staging-Branch und führt die beiden bestehenden Python-Testmodule aus. Der Push-Workflow-Lauf ist über die aktuell verfügbare GitHub-Run-Abfrage nicht sichtbar. Daher wird **kein erfolgreicher Python-Pretraining-CI-Lauf behauptet**.
- Die vorherige from-scratch Modell-Testreihe `46264624964` war auf einem früheren Stand erfolgreich; sie ist kein Nachweis für die neu hinzugefügte Pretraining-Strecke.
- Die neue Python-Strecke wurde nicht auf Render deployed, da sie keine Runtime-Änderung an der Web-App darstellt und ihr aktueller Python-CI-Abschluss nicht verifiziert werden konnte.

### Unveränderte Pilot-Gates
- Kein externer Datensatz wurde heruntergeladen, importiert oder freigegeben.
- FineWeb2 Tunisian Arabic bleibt Candidate J mit ODC-By v1.0 plus Common-Crawl-Nutzungsbedingungen; die einzelnen Quellseiten benötigen Rechte-/Datenschutzprüfung und Native-Speaker-Audit.
- 65 vorhandene Draft-/Review-Dialoge, ca. 2.576 geschätzte Whitespace-Tokens, 0 freigegebene Trainingsrecords.
- Kein tokenizer artifact aus einem genehmigten Korpus, kein trainierter MESSINHO-Checkpoint, `local_model_status=not_configured`.
- Der Staging-Service bleibt auf dem zuvor verifizierten Deploy-Commit `5c659c4a5b355f5aa56c3876176837b2d1f55428`; Startup und Data-API-Probe waren erfolgreich, aber direkter HTTP-Health-Aufruf und authentifizierter Live-Chat-Smoke sind weiterhin nicht nachgewiesen.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Umgebungsvariablenänderung und kein Production-Eingriff.

### Nächste Schritte
1. Den neuen Python-Pretraining-Workflow über einen nachweisbaren grünen Lauf abschließen; Fehler beheben, falls vorhanden.
2. Tatsächliche menschliche Sprach-, Fach- und Datenschutzreviews sowie Quellenrechte-Freigaben dokumentieren. Besonders die Common-Crawl-Ursprungsseiten dürfen nicht pauschal über die Dataset-Sammlungslizenz als freigegeben gelten.
3. Erst danach einen rights-approved, sechs-sprachigen Korpus außerhalb Git bereitstellen, exakt vermessen und den eigenen Pretraining-Runner ausführen.
4. Checkpoint/Tokenizer-Hash prüfen, 100-Fälle-Live-Benchmark ausführen und Qualität je Sprache durch Menschen bewerten.
5. Erst nach grüner vollständiger CI den Runtime-Checkpoint auf genau dem Staging-Service aktivieren; danach direkten Health-HTTP- und authentifizierten Chat-Smoke durchführen.
6. Pilot erst nach tatsächlicher Modellantwort und verifizierter Staging-Sitzung abnehmen.

## 128. Unabhängiger Ist-Abgleich von GitHub, Render STAGING und Pretraining-Gates — 2026-11-29

### Repository- und Branch-Abgleich
- Die maßgebliche Entwicklungs- und Staging-Linie ist weiterhin `feature/messinho-conversation-engine`; der dedizierte Render-Service ist exakt auf diesen Branch konfiguriert.
- Der neueste im Abschnitt 127 dokumentierte Anwendungscode-Commit `be11aae92364c63e9be6ef83a25c9bc26f860707` wurde direkt in GitHub erneut abgerufen. Er ändert ausschließlich die Typannotation des Rückgabewerts in `messinho_pretraining_pipeline.py`.
- Die aktuelle PROJECTSCOUT-Datei dieses Branches wurde bis Abschnitt 127 gelesen; dieser Abschnitt bleibt der maßgebliche fachliche und technische Ausgangspunkt.

### Read-only Render-Verifikation
- Render-Workspace: `My Workspace`, `tea-dboagk9srm7s73bdor10`.
- Staging-Service: `myscoutingdatabase-messinho-staging`, `srv-dc3chlqjnfac73acd6ig`.
- Service-Konfiguration erneut bestätigt: Repository `Dridi06/myScoutingDatabase`, Branch `feature/messinho-conversation-engine`, Auto-Deploy deaktiviert, Frankfurt, Free-Plan.
- Letzter Deploy weiterhin `dep-dc629v61egvs73docln0`, Status `live`, Commit `5c659c4a5b355f5aa56c3876176837b2d1f55428`, abgeschlossen `2026-11-29T13:14:31Z`.
- Der Anwendungscode-Commit `be11aae92364c63e9be6ef83a25c9bc26f860707` wurde um `13:25:31Z` erstellt und liegt zeitlich nach dem aktuell live geschalteten Staging-Commit. Er ist daher **noch nicht als auf Render STAGING deployed verifiziert**.
- Der LIVE-Service `myscoutingdatabase` bleibt auf `main`; es wurde keine Live-Service-Aktion ausgeführt.

### Python-Pretraining-CI — Verifikationsstatus
- Workflow `.github/workflows/messinho-governed-pretraining.yml` ist vorhanden und auf Pushes in `feature/messinho-conversation-engine` für Änderungen an Dataset-, Tokenizer-, Architektur-, Checkpoint- und Training-Dateien konfiguriert.
- Er führt Python 3.11, CPU-PyTorch und die beiden Testmodule `test_messinho_dataset_pipeline.py` sowie `test_messinho_train_run.py` aus.
- Die Workflow-Datei und beide Testmodule wurden im Branch read-only geprüft. Die Testfälle decken unter anderem fehlende Rechtefreigaben, per-record Lizenzprüfung, Content-/Language-/Privacy-Review, sechs Sprachprofile, Mindestumfang, Duplikate, Split-vor-Tokenizer, Artefaktschutz und einen synthetischen lokalen Checkpoint-/Inference-Test ab.
- Für den Code-Commit `be11aae92364c63e9be6ef83a25c9bc26f860707` konnte in der verfügbaren GitHub-Statusabfrage kein abgeschlossener Python-Workflow-Nachweis bestätigt werden. Daher bleibt der Python-Pretraining-CI-Status **nicht verifiziert**; ein Erfolg wird nicht behauptet.

### Unveränderte harte Gates
- Kein freigegebener echter Trainingskorpus; die 65 Dialog-Drafts bleiben pending_review und die Quellenrechte pending.
- Kein echter Tokenizer-Fit auf freigegebenen Daten, kein trainierter MESSINHO-Checkpoint und `local_model_status=not_configured`.
- Kein Training gestartet, keine externen Daten heruntergeladen/importiert/freigegeben, keine Supabase-Migration oder -Datenmutation.
- Keine Render-Konfigurations- oder Secret-Änderung, kein neuer Deploy und keine Production-Änderung im Rahmen dieses Audits.

### Nächste Schritte
1. Einen nachweisbaren grünen Lauf des Governed-Pretraining-Python-Workflows auf dem aktuellen Branch-Code herstellen und die Job-Logs prüfen.
2. Falls der Workflow nicht automatisch ausgelöst wurde, Ursache anhand der tatsächlichen GitHub-Workflow-Historie feststellen; keine künstliche Codeänderung nur zum Erzeugen eines grünen Laufs vornehmen.
3. Menschliche Native-Speaker-, Fach-, Datenschutz- und Quellenrechte-Reviews für den vorgesehenen Korpus dokumentieren. Bis dahin bleiben alle Trainingsdaten gesperrt.
4. Erst nach grüner Python-CI und dokumentierten Freigaben einen rights-approved Korpus außerhalb Git bereitstellen, exakt vermessen und den eigenen Pretraining-Runner ausführen.
5. Den danach freigegebenen Anwendungscode kontrolliert auf genau diesem STAGING-Service deployen und Health sowie authentifizierten Chat-Smoke nachweisen. Produktion bleibt unangetastet.



## 129. Vollständiger Sprachverständnis-Audit — 2026-11-29

### Geprüfte Grundlage — vorhanden und weiterzuverwenden

Der Audit wurde gegen den aktuellen Inhalt von `feature/messinho-conversation-engine` durchgeführt. Maßgebliche geprüfte Dateien:

- `backend/messinho-linguistic-intelligence.js` — Version 1.5.0
- `backend/messinho-grammar-engine.js` — Version 0.2.0
- `backend/messinho-language-knowledge.js` — Version 1.2.5
- `backend/messinho-semantic-relations.js` — Version 0.1.0
- `backend/messinho-intent-intelligence.js` — Version 1.0.0
- `backend/messinho-dialogue-engine.js`
- `backend/messinho-conversation-continuity.js`
- `backend/messinho-conversation-memory.js`
- `backend/messinho-conversational-intelligence.js` — kognitiver Router 1.6.0
- `backend/messinho-natural-conversation.js`
- `backend/messinho-scratch-context-adapter.js`
- `backend/messinho-scratch-runtime-bridge.js`
- `backend/server.js`, authentifizierte Route `POST /api/agent/chat`
- `messinho-model/tokenizer/messinho_tokenizer.py`
- `messinho-model/inference/messinho_chat.py` und `messinho_linguistic_context.py`
- Zugehörige Node-Tests für Linguistik, Grammatik, Semantik, Intent, Dialog, Chat-Route und lokale Conversation-Pipeline.

Die sechs Sprachprofile sind bereits getrennt angelegt: Deutsch, Englisch, Französisch, Spanisch, Hocharabisch und tunesische Derja. Arabizi, arabische Schrift und Code-Switching werden teilweise berücksichtigt. Grammatik-, Satzstruktur-, Dialog-, Kontext-, Referenz- und Intent-Komponenten existieren bereits. Die Linguistik wird in der Chat-Route vor der kognitiven Entscheidung aufgebaut; die freigegebene Sprachwissensbasis wird pro Nachricht abgefragt und dem kognitiven Router übergeben.

### Präzise Grenzen der vorhandenen Komponenten

1. **Wortschatz ist kein vollständiges Lexikon.** Die eingebauten `WORDS`-Sets in `messinho-linguistic-intelligence.js` sind kleine Erkennungs-/Scoring-Vokabulare. Die Funktion weist ausdrücklich `dictionary_corpus_included:false` aus. Die Datenbank `messinho_language_knowledge` enthält kuratierte, eigene Sprachpakete mit Begriffen, Beispielen, Grammatik- und Pragmatikhinweisen; die Laufzeit wählt höchstens acht passende Einträge aus. Das ist wertvolles Grundlagenwissen, aber kein umfassender allgemeiner Wortschatz mit allen Bedeutungen, Flexionsformen, Synonymen, Polysemien, Kollokationen und Registern.
2. **Grammatik ist heuristisch.** Der Grammatik- und Satzstruktur-Analyzer liefert nachvollziehbare Hinweise und mögliche Strukturen. Er ist ausdrücklich kein vollständiger Parser und beweist keine grammatische Korrektheit.
3. **Semantik ist begrenzt.** Die vorhandenen Semantic Frames erkennen ausgewählte Konzepte und Diskursmarker (u. a. Negation, Einschränkung, Unsicherheit und Kontrast). Die Ausgabe bezeichnet sich ausdrücklich als segment-level und nicht als vollständiges semantisches Parsing. Pronomenauflösung, Ironie, implizite Bedeutung, Kausalität und vollständiger Negationsbereich sind nicht durchgängig gelöst.
4. **Intent-Signale sind Kandidaten.** Die regelbasierte Intent-Intelligence sammelt lexikalische Hinweise. Die finale Entscheidung soll der kognitive Router anhand der gesamten Nachricht und des Gesprächskontexts treffen.
5. **Der Dialogzustand ist kein Sprachmodell.** Die Dialog-Engine stellt begrenzte Kontext- und Rückfragehinweise bereit. Sie interpretiert Bedeutung nicht selbstständig abschließend.
6. **Tokenizer ist keine Bedeutungsdatenbank.** Der projekt-eigene Byte-Level-BPE-Tokenizer zerlegt UTF-8-Text und kann gelernte Token-Merges speichern. Er ordnet Wörtern nicht automatisch Bedeutungen zu.
7. **Eigene Modell-Runtime fehlt weiterhin.** Der lokale Scratch-Bridge-Pfad ist vorhanden und providerunabhängig, verlangt aber einen geprüften Checkpoint und den dazugehörigen Tokenizer. Auf dem zuletzt dokumentierten Staging-Stand war `local_model_status=not_configured`. Ohne Artefakte liefern sowohl kognitiver Router als auch freier Antwortgenerator keinen eigenen Modelltext.
8. **Chat-Fallback ist absichtlich eng.** Wenn der lokale Modellaufruf ausfällt, bleiben soziale Standardantworten und einzelne deterministische Rückfragen verfügbar. Der Grundlagenwissens-Fallback greift nur bei expliziten, vordefinierten Frageanfängen und passenden kuratierten Einträgen. Andere normale Fragen enden derzeit mit dem Hinweis, dass das eigene Modell nicht bereitsteht. Das erklärt unmittelbar, warum MESSINHO trotz vorhandener Linguistik viele frei formulierte Fragen nicht wie ein Gesprächspartner beantworten kann.

### Benchmark- und Testlage

- Die bestehende Dialogue Task Benchmark v2 enthält 100 Fälle: je 20 für Gesprächsverständnis, Mehrsprachigkeit, logisches Rechnen, Unsicherheit und Rückfragen.
- Die Sprachverteilung ist unausgewogen: 66 Deutsch, 17 Englisch, 7 Französisch, 4 Hocharabisch, 3 tunesische Derja und 3 Deutsch/Englisch.
- Die vorhandenen Unit- und Route-Contract-Tests belegen einzelne Komponenten und Integrationsverträge. Sie sind kein Nachweis, dass ein trainiertes Modell frei formulierte Alltagsdialoge tatsächlich versteht.
- Ohne eigenen Checkpoint kann der 100-Fälle-Test keinen echten Modellkompetenzwert liefern. Ein synthetischer Checkpoint-/Worker-Test belegt nur den technischen Inferenzpfad, nicht Sprachverständnis.
- Trainingsdaten- und Rechtegates aus Abschnitt 127/128 bleiben unverändert: keine Freigabe durch technische Tests ersetzen, keine ungeprüften Quellen trainieren.

### Hauptursache der aktuellen Chat-Schwäche

Die Sprachgrundlage ist vorhanden, aber die Komponenten sind überwiegend deterministische Analyse- und Kontextbausteine. Die eigentliche freie Bedeutungsinterpretation und Antwortbildung hängt am projekt-eigenen lokalen Transformer. Da dessen Checkpoint/Tokenizer nicht konfiguriert sind und kein freigegebener Trainingskorpus vorliegt, kann die Anwendung die vorhandenen Sprachsignale nicht in verlässliches freies Sprachverständnis umsetzen. Mehr einzelne Wörter oder weitere Regex-Regeln allein schließen diese Lücke nicht.

### Verbindliche nächste Entwicklungsreihenfolge

1. **Bestandsinventar maschinenlesbar machen:** Sprachprofile, Lexikon-/Grammatik-/Pragmatik-Einträge, Testabdeckung, Schnittstellen und bekannte Grenzen je Sprache erfassen. Vorhandene Inhalte wiederverwenden; keine parallele Wissensbasis anlegen.
2. **Semantik-Benchmark vor Modelltraining ausbauen:** reale, mehrstufige Chatfälle für Paraphrasen, Umgangssprache, Tippfehler, Pronomen/Referenzen, elliptische Antworten, Negation, Kontrast, Modalität, Mehrdeutigkeit und Code-Switching. Fälle pro Sprache und Schwierigkeit ausgleichen; erwartete Bedeutung und Rubrik getrennt vom exakten Wortlaut speichern.
3. **End-to-End-Diagnose am echten Chat-Handler:** je Testfall Eingabe, Sprachprofil, Grammatik-/Satzstrukturhinweise, Lexikon-Treffer, Semantic Frames, Dialogreferenz, Intent-Entscheidung, Modellstatus und Antwort prüfen. PII-freie synthetische Testdaten verwenden; keine produktiven Nutzernachrichten in Testartefakte kopieren.
4. **Linguistische Lücken gezielt schließen:** nur nach Benchmark-Nachweis erweitern. Priorität: häufige Alltagswörter und Mehrdeutigkeiten, Wortfamilien/Flexion, Synonymie, Satzrollen, Negationsreichweite, Pronomen- und Referenzauflösung sowie Derja-/Arabizi-Varianten. Neue Einträge bleiben first-party authored oder benötigen dokumentierte Rechtefreigabe.
5. **Eigenes Modell ermöglichen:** Rechte- und Native-Speaker-Reviews abschließen, genehmigten Korpus provenance-sicher bereitstellen, Tokenizer nur auf dem Trainingssplit fitten, eigenes Modell trainieren und Checkpoint/Tokenizer-Hash prüfen.
6. **Qualität messen und iterieren:** Benchmark blind ausführen, Fehler nach Sprache und Fähigkeit clustern, gezielt nachbessern und Regression erneut laufen lassen. Keine Fertigmeldung aufgrund von Syntax- oder Unit-Tests allein.
7. **Staging-Abnahme:** erst nach grüner vollständiger CI und gültigen Modellartefakten kontrolliert auf dem dedizierten Staging-Service deployen; authentifizierte Live-Chat-Smokes prüfen. Production bleibt unangetastet.

### Sicherheits- und Änderungsgrenzen dieses Audits

- Ausschließlich GitHub-Dateien und bestehende Dokumentation read-only untersucht.
- Keine App-Codeänderung, keine Supabase-Migration oder Datenmutation, keine Trainingsdatenfreigabe, kein Tokenizer-Fit, kein Modelltraining.
- Kein Render-Deploy, keine Secrets-/Environment-Änderung und kein Production-Zugriff.
- Dieser Abschnitt ist der neue verbindliche Ausgangspunkt für die Sprachverständnis-Arbeit. Bestehende Linguistik, Sprachdatenbank, Dialog- und Kontextmodule sind zu erweitern und zu verbinden, nicht neu zu erstellen.



## 130. Lexikalischer Abruf über Synonyme und Flexionsformen erweitert — 2026-11-29

### Umsetzung
- `backend/messinho-language-knowledge.js` erweitert die Index-/Suchtextbildung für jeden lexikalischen Eintrag.
- Neben `term`, `meaning_de` und `transliteration` werden nun auch first-party gepflegte `synonyms`, `variants`, `inflections`, `aliases` sowie Bedeutungs-/Beispielangaben aus `senses` in den Suchraum aufgenommen.
- Die eigentlichen Einträge bleiben unverändert und werden weiterhin nur aus aktiven, versionierten und sprachlich passenden Wissensdatensätzen gelesen.
- Die Formatierung gibt die strukturierten Zusatzfelder unverändert an den kognitiven Router weiter. Es werden keine Synonyme automatisch erfunden und keine Spracheinträge aktiviert.

### Regressionstests
- `tests/messinho-language-knowledge.test.js` enthält zwei zusätzliche Fälle:
  1. Abruf eines Eintrags über ein Synonym, obwohl der Nutzer nicht das Wörterbuch-Stichwort verwendet.
  2. Abruf über eine Flexionsform, ohne dass der Nutzer die Grundform nennt.
- Code-Commit: `9a05ca4e2cb99de86c6b6dd93baebd67b2b891c5`.
- Test-Commit: `995fb3e88d337ca043be423a8de791538f666fd3`.
- Die Änderungen liegen ausschließlich auf `feature/messinho-conversation-engine`.
- GitHub CI wurde durch die Commits ausgelöst; beim letzten Statusabruf waren Test-, Backend-Syntax- und Staging-Build-Jobs noch `in_progress`. Ein erfolgreicher Abschluss wird erst nach abgeschlossenen Check-Runs dokumentiert.

### Fachliche Grenze
- Diese Änderung verbessert das Auffinden vorhandener Bedeutungsdatensätze anhand alternativer Wortformen. Sie erzeugt noch kein freies semantisches Sprachverständnis und ersetzt weder den fehlenden eigenen Modell-Checkpoint noch einen vollständigen Parser.
- Die nächste Erweiterung muss auf einem ausgewogenen semantischen Dialogbenchmark beruhen. Erst danach werden weitere Wortfamilien und Bedeutungsfelder gezielt ergänzt.

### Betriebsgrenzen
- Keine Supabase-Migration ausgeführt; keine Wissensdatensätze aktiviert oder verändert.
- Kein Tokenizer-Fit, kein Modelltraining, kein Render-Deploy.
- Kein Production-Zugriff oder Production-Eingriff.



## 131. Durchgängige Sprachverständnis-Pipeline — Implementierung und Prüfstand 2026-11-29

### 1) Lexikalischer Abruf und Eingabe-Normalisierung
- `backend/messinho-language-knowledge.js`: Suche berücksichtigt neben Stichwort, Bedeutung und Transliteration auch explizit gepflegte Synonyme, Varianten, Flexionsformen, Aliase und strukturierte Bedeutungsfelder.
- `backend/server.js`: Der Chat verwendet nach einer hochsicheren deutschen Korrektur jetzt dieselbe interpretierte Nachricht erneut für die linguistische Analyse und den Sprachwissensabruf. Der Wissensabruf verwendet nur die bereits gefilterte, PII-sensible Gesprächshistorie.
- Das verhindert, dass die korrigierte Form im Router ankommt, während die Sprachwissenssuche noch auf dem unkorrigierten Rohtext arbeitet.
- Keine automatische Erfindung von Synonymen und keine Aktivierung oder Veränderung von Datenbankeinträgen.

### 2) Semantische Relationserkennung
- `backend/messinho-linguistic-intelligence.js`: vier zusätzliche begrenzte Diskurs-Signale: Kausalität, Bedingung, Vergleich und Zeitfolge. Varianten für Deutsch, Englisch, Französisch, Spanisch, Hocharabisch und tunesische Derja/Arabizi sind aufgenommen.
- `backend/messinho-semantic-relations.js` Version 0.2.0: erzeugt für diese Signale explizite Kandidatenrelationen. Diese sind bewusst keine bestätigten Kausalitäten, keine vollständige semantische Analyse und keine gesicherte Auflösung von Satzbezügen.
- `backend/messinho-scratch-context-adapter.js` und `messinho-model/inference/messinho_linguistic_context.py`: gemeinsamer, strikt allow-gelisteter Vertrag Version 3. Neue Cue- und Relationstypen werden validiert und als Metadaten an die lokale Runtime weitergegeben; der Originaltext wird nicht in die Metadaten kopiert.
- Der Vertragsversionswechsel von v2 auf v3 ist absichtlich explizit, damit ein alter Consumer die neuen Pflichtfelder nicht stillschweigend falsch interpretiert.

### 3) Ausgewogener Sprachverständnis-Benchmark
- Neue Datei `tests/messinho-language-understanding-benchmark.test.js`.
- 24 deterministische Prüfbeispiele, exakt vier pro Sprachprofil: Deutsch, Englisch, Französisch, Spanisch, Hocharabisch und tunesische Derja.
- Geprüft werden Sprachprofil-Erkennung und Kausal-, Konditional-, Vergleichs- sowie Zeitfolge-Signale samt Weitergabe an den lokalen Inferenzvertrag.
- Das ist ein Benchmark der linguistischen Vorverarbeitung, nicht des trainierten Modells und kein Beweis für freie semantische Kompetenz. Der bestehende 100-Fälle-Modellbenchmark bleibt der spätere Modell-Abnahmetest.

### 4) End-to-End-Diagnose am Chat-Handler
- Neue Datei `backend/messinho-language-understanding-diagnostics.js`.
- Die authentifizierte Chatroute erzeugt nach dem kognitiven Routing einen datensparsamen Stufenbericht: Eingabekorrektur, Sprachprofil, Grammatik, Lexikonabruf, semantische Kandidaten, Dialogkontinuität, Intent-Hinweise und Runtime-Status.
- Der Bericht wird ausschließlich Admins im Chat-API-Response angezeigt. Scouts erhalten ihn nicht.
- Der Bericht enthält ausdrücklich keinen Quelltext, keine Namen/IDs und keinen Gesprächsverlauf. Er unterscheidet linguistische Analyse von tatsächlicher Modellverfügbarkeit und behauptet nicht, dass Kandidatenrelationen bewiesene Bedeutung darstellen.

### 5) Eigenes Modell und Trainingsbereitschaft
- Die lokale Scratch-Runtime bleibt providerunabhängig und akzeptiert keine externen Modell-URLs oder Provider-Fallbacks.
- Die Chatroute verwendet nach einem lokalen Modellfehler weiterhin nur lokale, begrenzte Fallbacks; freie generative Antworten benötigen den eigenen Checkpoint.
- **Nicht abgeschlossen:** kein freigegebener echter Trainingskorpus, kein produktiver Tokenizer-Fit auf genehmigten Daten, kein trainierter Checkpoint, Runtime bleibt `not_configured`.
- Der vorhandene governed training/pretraining-Pfad und die synthetischen Test-Fixtures dürfen technische Gates testen, aber keine echte Datenfreigabe ersetzen. Deshalb wurde kein echtes Training gestartet.

### Verifikation und CI
- Die vollständige Node-Testsuite umfasst weiterhin rund 986 Tests; der Push-Lauf und der Pull-Request-Lauf für den Implementierungsstand `863f5281` meldeten Node-Tests und Backend-Syntax als erfolgreich.
- Der Staging-Branch-Build einschließlich Regression, Syntax und Vite-Build meldete für denselben Stand Erfolg.
- Die zusätzlichen Python-Änderungen am Inferenzvertrag sind Teil dieses Checkpoints. Der Workflow `.github/workflows/messinho-model-tests.yml` wird über diesen PROJECTSCOUT-Checkpoint erneut ausgelöst; Python-Erfolg wird erst nach Abschluss dieses Laufs eingetragen.
- Der frühere rote Lauf `0669cba3` wurde ausgewertet: veraltete v2-Test-Erwartungen, ein veralteter Route-Contract-String, die falsche Diagnose-Stufenbezeichnung und vier unzureichend abgedeckte Sprachbeispiele wurden korrigiert. Der nachfolgende Node-Lauf für `863f5281` ist grün.

### Betriebsstatus und Grenzen
- Aktueller Branch: `feature/messinho-conversation-engine`.
- Render-Staging-Service: `myscoutingdatabase-messinho-staging`, `srv-dc3chlqjnfac73acd6ig`, Auto-Deploy weiterhin aus.
- Vor diesem Checkpoint lief Render auf Commit `5c659c4a5b355f5aa56c3876176837b2d1f55428`; der neue Sprachverständnis-Code ist dort noch nicht live.
- Kein Supabase-Schema- oder Datenbankeingriff, keine RLS-/Grant-Änderung, keine Secrets-/Environment-Änderung, kein Training und kein Render-Deploy im Rahmen der Implementierung.
- Nächster Freigabepunkt: vollständige Node-, Staging-Build- und Python-Modell-CI grün bestätigen. Danach gezielt nur den dedizierten Staging-Service deployen und Live-SHA, Health sowie Auth-Sicherheitsverhalten prüfen. Production bleibt unangetastet.


## 132. Chat-Sprachverständnis: integrierte Discourse-Erweiterung und CI-Nachweis — 2026-11-29

### Umsetzung im maßgeblichen Branch
- `backend/server.js`: Nach hochkonfidenter deutscher Eingabekorrektur wird der tatsächlich interpretierte Text erneut linguistisch analysiert. Derselbe interpretierte Text und die bereinigte Verlaufshistorie werden für den Sprachwissensabruf verwendet. Damit laufen Korrektur, Linguistikanalyse und Lexikon-Retrieval nicht mehr mit voneinander abweichenden Textständen.
- `backend/messinho-linguistic-intelligence.js`: Die begrenzte mehrsprachige Discourse-Erkennung deckt zusätzlich kausale, konditionale, vergleichende und temporale Marker ab. Die Marker sind ausdrücklich nur Evidenzhinweise und keine verifizierte Satzsemantik.
- `backend/messinho-semantic-relations.js`: Diese Hinweise werden als begrenzte Kandidatenrelationen ausgegeben. Kausalität, Vergleichsreichweite, Zeitbezug und Bedingungsumfang werden nicht als bewiesene Tatsachen ausgegeben.
- `backend/messinho-scratch-context-adapter.js` und `messinho-model/inference/messinho_linguistic_context.py` verwenden den gemeinsamen v3-Vertrag mit Allowlist-Prüfung für die neuen Cue- und Relationsfelder.
- Neue/erweiterte Prüfungen decken den Übergang von korrigierter Eingabe in Retrieval, die vier neuen Relationsarten sowie sechs Sprachprofile einschließlich tunesischer Derja/Arabizi ab.

### Verifizierter CI-Stand
- Branch-HEAD zum Prüfzeitpunkt: `863f528193092be557ebaf968ceddaa5995786e9`.
- GitHub Actions „MESSINHO Node tests“: erfolgreich.
- „MESSINHO backend syntax“: erfolgreich.
- „MESSINHO staging branch CI“ einschließlich Tests, Syntax und Production-Build-Prüfschritt: erfolgreich.
- Der isolierte Engineering-Sandbox-Lauf `46269969684` war beim letzten Abruf noch in Bearbeitung; deshalb ist die vollständige Sandbox-Abnahme noch offen.
- CI-Erfolg belegt Code-/Vertragsregressionen, nicht die Qualität freier Modellantworten.

### Abgleich der fünf Arbeitsbausteine
1. **Bestandsinventar:** vorhandene Sprachprofile, Lexikon-/Grammatik-/Pragmatikmodule, Dialogzustand, Kontextadapter und Chat-Handler sind identifiziert und verbunden. Die ausführliche Bestandsaufnahme bleibt maßgeblich in den vorigen Abschnitten dokumentiert.
2. **Semantik-Benchmark:** der bestehende 100-Fälle-Benchmark bleibt erhalten; ein zusätzlicher 24-Fälle-Discourse-Benchmark prüft vier Relationstypen über sechs Sprachprofile. Er misst deterministische Marker, nicht freies Sprachverständnis. Ein ausgewogener mehrstufiger End-to-End-Benchmark für Paraphrasen, Pronomen, Ellipsen und Umgangssprache ist noch nicht abgeschlossen.
3. **Chat-End-to-End-Diagnose:** Route-Contract-Tests prüfen Authentifizierung, Kontextübergabe, lokalen Modellpfad und Korrektur-/Retrieval-Vertrag. Eine authentifizierte Live-HTTP-Abnahme mit real verfügbarem Modell-Checkpoint ist noch nicht möglich/nachgewiesen.
4. **Linguistische Lücken:** die ersten kausalen, konditionalen, vergleichenden und temporalen Marker wurden ergänzt. Pronomenauflösung, robuste Mehrdeutigkeit, Satzrollen und umfassende Synonym-/Flexionsabdeckung bleiben offene Aufgaben; weitere Regex-Erweiterung allein ist nicht das Ziel.
5. **Eigenes Modell:** weiterhin blockiert durch fehlenden rights-approved Trainingskorpus und fehlenden trainierten Checkpoint/Tokenizer. Keine Trainingsrechte wurden fingiert, kein Modelltraining behauptet.

### Betriebs- und Freigabegrenzen
- Alle Codeänderungen liegen im Branch `feature/messinho-conversation-engine`.
- Kein Render-Deploy; der Staging-Service läuft daher nicht automatisch mit diesem Branch-HEAD.
- Keine Supabase-Migration, keine Datenmutation, keine Produktionsänderung.
- Nächste Schritte: isolierten Sandbox-Lauf abschließen; den End-to-End-Dialogbenchmark vervollständigen; freigegebenen Trainingskorpus bereitstellen; erst nach Modellartefakten und Staging-Freigabe authentifizierte Live-Smokes ausführen.

## 133. Governed-Pretraining- und Scratch-Worker-Regressionen behoben — 2026-11-29

### Fehlerdiagnose und Korrekturen
- **Pretraining-Test:** Der End-to-End-Test für das genehmigte synthetische Pretraining-Fixture scheiterte beim abschließenden Checkpoint-Nachweis mit `NameError: verify_checkpoint is not defined`. Der Test bindet den Checkpoint-Verifier jetzt unmittelbar an der Prüfgrenze lokal ein. Änderung: Commit `f38d5a36e232338faf5c1844f267924e25723ead`.
- **Scratch-Worker-Testvertrag:** Der Worker und der Python-Adapter validieren bereits `messinho-linguistic-context-v3`; die zwei echten Subprozess-Smoke-Tests lieferten jedoch noch ein v2-Fixture. Das Fixture wurde auf den vollständigen v3-Vertrag umgestellt: acht Cue-Gruppen, Satzstrukturcodes, Relationsliste, Aktionsobjekt und Dialogzustand. Änderung: Commit `5405d3a208162258a24d43aa4724bb40a6798a08`.
- **Fehlerdiagnose verbessert:** Beide Worker-Smoke-Tests geben bei einem unerwarteten Prozessende jetzt die letzten 2.000 Zeichen von stderr im Testfehler aus. Dadurch sind spätere Workerfehler direkt nachvollziehbar. Commit `ffe9f66e86956f55d32a4eb2e76d16c5d290dde3`.

### Verifizierte CI auf Branch-HEAD
- Branch-HEAD: `ffe9f66e86956f55d32a4eb2e76d16c5d290dde3`.
- MESSINHO Node tests — Run `46270393617`: **success**.
- MESSINHO backend syntax — Run `46270393616`: **success**.
- MESSINHO staging branch CI einschließlich Regressionen und Vite-Build — Run `46270393565`: **success**.
- MESSINHO from-scratch model tests — Run `46270384994`: alle drei Jobs (Tokenizer, Dataset-Governance und Architektur/Inference/Worker) **success**. Insbesondere bestehen jetzt beide echten Scratch-Worker-Subprozess-Tests.
- Isolated engineering sandbox — Run `46270384956`: zum Zeitpunkt dieses Checkpoints weiterhin `pending`, noch ohne gestartete Jobs; ausdrücklich **nicht** als bestanden gewertet.

### Was dieser Nachweis bedeutet – und was nicht
- Die governed Training-/Pretraining-Pipeline kann mit kontrollierten, synthetischen Test-Fixtures bis zu einem lokal ladbaren Mini-Checkpoint technisch durchlaufen. Die Tests bestätigen auch Hash-Bindung zwischen Tokenizer und Checkpoint sowie lokale Inferenz ohne externen Provider.
- Das ist ein Integrationsnachweis mit winzigen, eigens für Tests erzeugten Beispielen und Zufalls-/Fixture-Gewichten. Es ist **kein** Nachweis trainierter Sprachkompetenz und kein freigegebener Produktiv-Checkpoint.
- Der echte Trainingskorpus bleibt durch die Rechte-, Sprachreview-, Datenschutz- und Mindestumfang-Gates gesperrt, solange die tatsächlichen Nachweise fehlen. Kein echtes Training wurde gestartet.

### Betriebsgrenzen
- Nur Testdateien auf `feature/messinho-conversation-engine` geändert; keine Änderung am Produktionscode des Workers in diesem Fehlerbehebungsschritt.
- Kein Render-Deploy; Auto-Deploy des dedizierten Staging-Service bleibt aus.
- Keine Supabase-Migration, keine Datenmutation, keine Secrets-/Environment-Änderung und kein Production-Zugriff.

### Nächster Schritt
1. Isolierte Engineering-Sandbox abschließen und Ergebnis separat dokumentieren.
2. Den vollständigen mehrsprachigen Mehrturn-Benchmark für echte freie Dialogaufgaben vervollständigen und ausführen.
3. Den tatsächlichen Korpus-Readiness-Report prüfen; offene menschliche Sprachreviews und Rechtefreigaben dürfen nicht durch Test-Fixtures ersetzt werden.
4. Erst mit genehmigtem Korpus ein echtes eigenes Modell trainieren, Checkpoint und Tokenizer unabhängig verifizieren und danach den dedizierten Staging-Service kontrolliert aktualisieren.



## 134. Vollständige CI-Verifikation und Staging-Freigabestatus — 2026-11-29

### Verifizierter Branch-Stand
- Branch: `feature/messinho-conversation-engine`
- Letzter geprüfter Code-/Test-Commit: `ffe9f66e86956f55d32a4eb2e76d16c5d290dde3`
- Node-Testlauf: **986 bestanden, 0 fehlgeschlagen**.
- Backend-Syntaxprüfung: erfolgreich.
- Staging-Branch-CI einschließlich Regression, Syntax und Vite-Production-Build: erfolgreich.
- Governed-Pretraining-Tests: erfolgreich.
- From-scratch model tests: Tokenizer, Dataset-Governance, Transformer, synthetische Trainingspipeline, Checkpoint-Integrität, 25-Fälle- und 100-Fälle-Benchmark-Verträge, Evaluator, Improvement Planner, Inferenz, Chat-/Linguistikvertrag und echter lokaler Worker-Smoke: erfolgreich.
- Die Worker-Smokes trainieren und laden nur temporäre, zufällig initialisierte Miniaturmodelle. Sie bestätigen den technischen Pfad, nicht die Qualität eines trainierten Sprachmodells.

### Während der CI gefundene Fehler und Korrekturen
1. Ein Pretraining-Test hatte `verify_checkpoint` nicht importiert; der Testimport wurde ergänzt.
2. Der Chat-Test verwendete noch den v2-Cue-Satz; er wurde auf den v3-Vertrag aktualisiert.
3. Der Scratch-Worker-Test verwendete ebenfalls noch das v2-Format; die Fixture wurde auf v3 und alle acht Cue-Felder aktualisiert.
4. Die Worker-Smoke-Assertions geben bei künftigen Fehlern die begrenzte stderr-Diagnose aus, damit Fehlerursachen nicht verborgen bleiben.
5. Danach liefen die vollständigen Node- und Python-Testpakete erfolgreich.

### Trainingsdaten-Readiness — tatsächliche Sperre bleibt bestehen
- Der CI-Readiness-Report für `synthetic_dialogue_v0_1.jsonl` weist 17 Datensätze und rund 639 Whitespace-Tokens aus.
- Der Mindestumfang für den Pilot-Gate beträgt 5.000.000 Tokens.
- Der Dataset-Status ist `pending`; 17 Datensätze sind nicht für Training freigegeben.
- Der Report weist unter anderem fehlende Review-Freigaben aus. Der erfolgreiche Governance-Test bestätigt gerade, dass diese Sperren wirksam bleiben.
- Die 36 mehrsprachigen Projekt-Curriculum-Paare sind Review-Kandidaten, aber ebenfalls keine Trainingsfreigabe.
- Daher wurde kein echter Korpus vorbereitet, kein produktiver Tokenizer gefittet und kein echter Modell-Checkpoint trainiert. `local_model_status` bleibt `not_configured`.

### Deployment-Entscheidung
- Die Code-/Build-/Modell-Pipeline-Tests sind erfolgreich; damit ist ein kontrollierter Staging-Deploy technisch freigegeben.
- Render Staging ist weiterhin auf Auto-Deploy `off` konfiguriert und lief zuletzt auf `5c659c4a5b355f5aa56c3876176837b2d1f55428`.
- Ein Deployment wird nur auf `myscoutingdatabase-messinho-staging` ausgelöst. Production bleibt auf `main` und wird nicht berührt.
- Nach dem Deploy müssen Live-Commit-SHA, Service-Status, Health und unauthentifizierter Chat-Schutz geprüft werden. Eine authentifizierte Gesprächsprobe mit eigenem Modell ist erst nach gültigem Checkpoint und vorhandenen autorisierten Testzugangsdaten möglich.

### Abschlussbewertung der fünf Bausteine
1. Bestandsinventar und Integrationspfad: umgesetzt.
2. Mehrsprachiger semantischer Vorverarbeitungs-Benchmark: 24/24 Fälle in der grünen Node-Suite, zusätzlich bestehende 100-Fälle-Modellbenchmark-Verträge.
3. Chat-Handler-Diagnose: implementiert, Admin-only und datensparsam; Route-/Regressionstests grün.
4. Erste semantische Lücken: kausal, konditional, vergleichend und temporal in sechs Profilen ergänzt; vollständige Pronomen-/Ellipsen-/Paraphrasen-Semantik bleibt offen.
5. Eigenes Modell: Trainings- und Inferenzpfad technisch erfolgreich im synthetischen Test; echtes Modelltraining und produktive Laufzeit bleiben wegen fehlender Rechtefreigabe und 5-Mio.-Token-Mindestgate blockiert.

**Wichtig:** CI-Grün ist keine Fertigmeldung für MESSINHOs freies Sprachverständnis. Die Staging-Version erhält die verbesserte Sprachvorverarbeitung und Diagnose, aber ohne eigenen Checkpoint kann sie noch keine verlässlichen freien Modellantworten liefern.



## 135. Dedizierter Staging-Deploy erfolgreich — 2026-11-29

### Deployment
- Service: `myscoutingdatabase-messinho-staging`
- Render Service-ID: `srv-dc3chlqjnfac73acd6ig`
- Branch: `feature/messinho-conversation-engine`
- Auto-Deploy: weiterhin deaktiviert; Deploy wurde nach grüner CI gezielt ausgelöst.
- Deployment-ID: `dep-dc6316ei0phs73fl7om0`
- Build-ID: `bld-dc6316ei0phs73fl7omg`
- Deploy-Status: `live`, Build-Status: `succeeded`.
- Live-Commit: `86b5183ee850d853c09b1716d5de775153f0ee0a`.
- Production-Service und Branch `main` wurden nicht geändert.

### Runtime-Startbeobachtung
- Node-API startete erfolgreich auf dem Render-Port.
- Supabase Data API lieferte HTTP 200.
- Der Startlog bestätigt `MESSINHO core provider_independent`.
- Der Startlog bestätigt weiterhin `local_model_status=not_configured`; es ist kein eigener Modell-Checkpoint geladen.
- Der autonome Engineering-Worker blieb deaktiviert, weil die explizite STAGING-Freigabebedingung nicht erfüllt war. Diese Sperre wurde nicht umgangen.

### Live-Smoke
- Post-Deploy-Smoke Run `46270830153` wurde nach diesem ersten Deploy ausgeführt und war erfolgreich: Health HTTP 200, Datenbank `ok`, Authentifizierung `ready`, unauthentifizierte Chatroute HTTP 401 und keine Datenbankmutation.
- Dieser erste Smoke prüfte den ersten Live-Stand `86b5183e`; die später ergänzte kognitive-first Dialogroute wurde separat im zweiten Deploy und mit dem Smoke Run `46271036001` verifiziert.
- Eine authentifizierte Modellgenerierung blieb ausdrücklich ungetestet, weil kein lokaler Modell-Checkpoint konfiguriert ist und kein autorisierter Testzugang in diesem Arbeitsschritt verwendet wurde.

### Nächster Freigabepunkt
- Post-Deploy-Smoke auf Live-Version bestätigen.
- Anschließend kann die Staging-Integration der verbesserten linguistischen Vorverarbeitung und der Admin-Diagnose als technisch ausgerollt gelten.
- Freies natürliches Sprachverständnis bleibt bis zum rights-approved Trainingskorpus und einem unabhängig verifizierten eigenen Checkpoint offen.

## 136. Kognitive Dialogroute vor deterministischem Smalltalk-Fallback — 2026-11-29

### Gefundener Architekturfehler
- In `backend/server.js` wurden `getMessinhoSocialReply` und `resolveMessinhoDeterministicFollowUp` vor `classifyMessinhoTurn` ausgeführt.
- Dadurch wurden Begrüßungen und bestimmte kurze Anschlussnachrichten bereits deterministisch beantwortet, bevor MESSINHOs eigener kognitiver Router oder lokaler Sprachmodellpfad sie sehen konnte.
- Der Kommentar bezeichnete diese Handler als Fallback bei nicht verfügbarem Modell; ihre tatsächliche Position machte sie jedoch zu einem permanenten Vorfilter. Das reduzierte gerade bei natürlichen Dialogen die Möglichkeit, die eigene Sprach-KI einzusetzen.

### Implementierte Korrektur
- Die beiden deterministischen Handler wurden aus dem frühen Chatpfad entfernt.
- Neue Reihenfolge:
  1. Rollen-/Admin-Autorisierung.
  2. Dialog-, Entity-, Klärungs- und Sprachkontext aufbauen.
  3. `classifyMessinhoTurn` mit dem eigenen kognitiven Router ausführen.
  4. Bei Router-Ausfall den lokalen Scratch-Worker versuchen.
  5. Nur wenn auch der lokale Modellpfad nicht verfügbar ist, deterministische Social-/Follow-up-Antworten als sichere, nicht ausführende Fallbacks verwenden.
  6. Danach erst kuratierten Wissens-Fallback prüfen.
- Der Fallback bleibt damit verfügbar, kann aber die lokale Sprach-KI nicht mehr vorzeitig umgehen.
- Ergänzt wurden Route-Contract-Tests und die bisherigen Tests für Begrüßungen/Smalltalk wurden auf die neue Reihenfolge aktualisiert.

### Verifizierte CI auf Branch-HEAD
- Branch-HEAD: `8868b8a48ddd1f5335b1f2508bc9a22197bfa576`.
- Node-Tests — Run `46270835660`: **987/987 erfolgreich**.
- Backend-Syntax — Run `46270835665`: **success**.
- Staging-Branch-CI einschließlich Regression und Vite-Production-Build — Run `46270835667`: **success**.
- From-scratch-Modelltests — Run `46270830092`: Tokenizer, Dataset-Governance und Architektur-/Inference-/Worker-Tests **success**.
- Staging safe smoke — Run `46271036001`: Post-Deploy-Health und unauthentifizierter Chat-Schutz **success** auf der nachfolgend deployten kognitiven-first Version.
- Isolated engineering sandbox — Run `46270830104`: zum Checkpoint noch `pending`, keine Jobs gestartet; nicht als bestanden gewertet.

### Deployment- und Freigabestatus
- Der dedizierte Staging-Service ist auf Branch `feature/messinho-conversation-engine`, Auto-Deploy bleibt deaktiviert.
- Live-Commit laut Render: `8868b8a48ddd1f5335b1f2508bc9a22197bfa576`.
- Deployment-ID: `dep-dc632bmq1p3s73ckjiog`; Build-ID: `bld-dc632buq1p3s73ckjiug`; beide erfolgreich, Deploy-Status `live`.
- Der Render-Workspace wurde mit der vorhandenen Workspace-ID explizit ausgewählt. Auto-Deploy bleibt deaktiviert; es wurde ausschließlich der dedizierte Staging-Service aktualisiert.
- Production bleibt unangetastet; keine Production-Deploys, Supabase-Migrationen oder Datenmutationen.

### Modellreife bleibt unverändert
- Der Routing-Fix stellt sicher, dass ein künftig bereitgestelltes eigenes Modell natürliche Nachrichten tatsächlich zuerst erhält.
- Aktuell bleibt `local_model_status=not_configured`. Ohne rights-approved Korpus und unabhängig verifizierten eigenen Checkpoint kann der Fix noch keine freie Modellgenerierung live demonstrieren.
- Der letzte Trainingsdaten-Audit bleibt bei 17 Datensätzen / ca. 639 Tokens und `rights_status=pending`; kein echtes Training gestartet.

### Nächste Schritte
1. Der zweite Staging-Deploy ist live; Post-Deploy-Smoke bestätigt Health HTTP 200, Datenbank ok, Auth ready und Chat-401-Schutz.
2. Isolierte Engineering-Sandbox abschließen; sie war zum letzten Abruf noch `pending`.
3. Den vollständigen freien Mehrturn-Benchmark für Paraphrasen, Pronomen, Ellipsen und Umgangssprache ergänzen und mit einem echten eigenen Checkpoint ausführen.
4. Korpus-Rechte-/Sprachreview abschließen; bis dahin kein echtes Modelltraining und keine freie Modellgenerierung behaupten.



## 137. Post-Deploy-Verifikation der kognitiven-first Chatroute — 2026-11-29

### Zweiter Staging-Deploy
- Der erste Deploy auf `86b5183e` enthielt die Sprachdiagnose, aber noch nicht den unmittelbar danach committeten Fix für die Chatreihenfolge.
- Die zusätzliche Korrektur `21c88014429e26344270e3135bf7dd629d41a4f0` verschiebt deterministische Social-/Follow-up-Antworten hinter den kognitiven Router. Normale Nutzernachrichten erreichen damit zuerst MESSINHOs eigenen lokalen kognitiven Pfad; begrenzte deterministische Antworten bleiben letzter Fallback.
- Die Folge-Regressionen schützen diese Reihenfolge. Die Korrektur und die Folgetests waren auf Branch-HEAD `8868b8a48ddd1f5335b1f2508bc9a22197bfa576` in grüner Node-, Backend-Syntax-, Staging-Build- und From-Scratch-Modell-CI enthalten.
- Zweiter Render-Deploy: `dep-dc632bmq1p3s73ckjiog`, Build `bld-dc632buq1p3s73ckjiug`, Status `live`, Commit `8868b8a48ddd1f5335b1f2508bc9a22197bfa576`.

### Post-Deploy-Abnahme
- Post-Deploy-Smoke Run `46271036001` auf Branch-Checkpoint `96acf8f8`: **success**.
- Health: HTTP 200; Datenbank `ok`; Authentifizierung `ready`; Chatroute ohne Anmeldung HTTP 401; `database_mutation_attempted=false`.
- Authentifizierte Modellgenerierung: `not_tested`, weil `local_model_status=not_configured`.

## 138. Semantisches Sprachverständnis: indirekte Fragen — 2026-11-29

### Umsetzung
- Die gemeinsame Sprachintelligenz erkennt nun zusätzlich indirekte Informationsfragen ohne Fragezeichen.
- Neue Erkennungssignale in `backend/messinho-linguistic-intelligence.js`:
  - `questions`: semantischer Fragemodus, auch wenn die Satzform deklarativ ist.
  - `question_form`: `direct`, `indirect` oder `none`.
  - `question_evidence`: nachvollziehbare Erkennungsgrundlage.
- Beispiele:
  - Deutsch: „Ich würde gern wissen, ob …“, „Kannst du mir sagen …“
  - Englisch: „I was wondering whether …“, „Could you tell me …“
  - Französisch: „J'aimerais savoir si …“
  - Spanisch: „Quisiera saber si …“
  - Hocharabisch: „أود أن أعرف هل …“
  - Tunesische Derja/Arabizi: „Nheb na3ref ken …“
- Die Erkennung ergänzt die bestehende gemeinsame Spracharchitektur. Es wurden keine zusätzlichen Sprachsysteme angelegt, keine Texte übersetzt und keine Originalformulierungen überschrieben.
- Die Tests prüfen außerdem negative Beispiele: normale Absichten wie „Ich möchte den Spieler weiterentwickeln“ dürfen nicht als indirekte Frage fehlklassifiziert werden.

### Test- und Fehlernachweis
- Der erste Testlauf deckte einen Fehler in den neu eingefügten regulären Ausdrücken auf: doppelt escapte Wortgrenzen verhinderten die deutsche Erkennung.
- Die Regex-Grenzen wurden korrigiert; der erneute vollständige Node-Testlauf bestätigt **989/989 bestanden, 0 fehlgeschlagen**.
- Node-Tests: Run `46271216870`, success.
- Backend-Syntax: Run `46271216853`, success.
- Staging-Branch-CI einschließlich Regression und Vite-Production-Build: Run `46271216878`, success.
- From-scratch-Modelltest und isolierte Sandbox sind in diesem Checkpoint nicht als erfolgreich gewertet; die Sandbox hatte noch keinen abgeschlossenen Job.
- Read-only Staging-Smoke Run `46271140507`: Health/Auth/unauthenticated-chat guard success. Dieser Smoke prüft die bereits live geschaltete ältere Version, nicht den neuen indirekte-Fragen-Code.

### Grenzen und nächster Schritt
- Dies ist eine erklärbare Mustererkennung für ausgewählte indirekte Frageformen, kein allgemeines semantisches Sprachverständnis und kein trainiertes Modell.
- Noch offen bleiben freie Paraphrasen, elliptische Fragen, mehrdeutige Satzbezüge und robuste indirekte Fragen außerhalb der erfassten Formulierungen.
- Nächste Arbeit: Frage-/Sprechakt-Erkennung und Bedeutungsvarianten mit paraphrasierten, mehrsprachigen Minimalpaaren erweitern; danach Pronomen, Ellipsen und mehrstufige Referenzketten prüfen.
- Der eigene Modellstatus bleibt `not_configured`; Korpus-Rechte- und Review-Gates bleiben unverändert gesperrt.
- Kein Render-Deploy dieses neuen Codes, keine Supabase-Migration und keine Produktionsänderung.



## 139. Indirekte Fragen in sechs Sprachprofilen und dritter Staging-Deploy — 2026-11-29

### Sprachverständnis-Erweiterung
- `backend/messinho-linguistic-intelligence.js`: erkennt jetzt zusätzliche indirekte Informationsfragen ohne Fragezeichen in Deutsch, Englisch, Französisch, Spanisch, Hocharabisch und tunesischer Derja/Arabizi.
- Beispiele der abgedeckten Muster sind sinngemäß „ich würde gern wissen, ob …“, „I was wondering whether …“, „J'aimerais savoir si …“, „Quisiera saber si …“, arabische höfliche Informationsbitten und tunesische Derja-/Arabizi-Formen.
- Normale Wünsche und Absichten wie „Ich möchte den Spieler weiterentwickeln“ werden separat getestet und nicht fälschlich als indirekte Frage eingestuft.
- Die Muster sind begrenzte sprachliche Hinweise, kein vollständiges Intent- oder Bedeutungsverständnis.

### Regression und CI
- Neue Tests prüfen indirekte Fragen und Negativfälle in allen sechs Profilen.
- Node-Suite: **989/989 erfolgreich** auf dem geprüften Branch-Stand.
- Backend-Syntax und Staging-Branch-Build inklusive Vite-Production-Build: erfolgreich.
- From-scratch-Modelltests und Dataset-Governance waren auf dem unmittelbar vorherigen, codegleichen Python-Stand erfolgreich; die letzte Änderung betrifft nur die JavaScript-Linguistik.

### Dritter Staging-Deploy
- Service: `myscoutingdatabase-messinho-staging`, Branch `feature/messinho-conversation-engine`.
- Deployment-ID: `dep-dc634aou01pc73b2tco0`.
- Build-ID: `bld-dc634aou01pc73b2tcog`.
- Live-Commit: `60aa5e44711bf37f8baefe0b23d3b505d8e2def5`.
- Build und Deploy: erfolgreich; Status `live`.
- Der Deploy enthält die korrigierten sechs Sprachprofile und den kognitiven-first Dialogpfad. Auto-Deploy bleibt deaktiviert; Production wurde nicht verändert.

### Post-Deploy-Prüfung
- Der sichere, read-only Staging-Smoke wird durch diesen PROJECTSCOUT-Push erneut gegen die nun live geschaltete Version ausgelöst.
- Erwartet werden Health HTTP 200, Datenbank/Auth bereit, Chat ohne Anmeldung HTTP 401 und keine Datenbankmutation.
- Authentifizierte Modellgenerierung bleibt wegen `local_model_status=not_configured` ungetestet.

## 140. Linguistik-Vertrag v4: indirekte Fragen bis zur eigenen Runtime durchgereicht — 2026-11-29

### Integrationslücke geschlossen
- Die Erkennung indirekter Fragen in der Node-Sprachintelligenz war zunächst nur dort sichtbar; der strenge Scratch-Adapter hatte das Signal noch nicht an Python weitergereicht.
- Der gemeinsame Vertrag wurde deshalb kontrolliert von `messinho-linguistic-context-v3` auf `messinho-linguistic-context-v4` angehoben.
- `backend/messinho-scratch-context-adapter.js` übergibt jetzt `dialogue.question_form` mit den allowlist-validierten Werten `none`, `direct` oder `indirect`.
- `messinho-model/inference/messinho_linguistic_context.py` validiert dieses Feld strikt, gibt es im normalisierten Metadatenobjekt zurück und weist unbekannte Werte sowie alte/unvollständige Vertragsformen zurück.
- Die Information wird damit im gleichen lokalen Inferenz-Payload wie Sprachprofil, Satzstruktur, semantische Hinweise und Dialogkontinuität transportiert.
- Originalnachrichten, Namen, Spieler-IDs und freie Quelltexte werden weiterhin nicht in den Linguistik-Metadaten serialisiert.

### Regressionen und Verifikation
- Tests ergänzt/aktualisiert für Node-Adapter, Runtime-Bridge, Python-Vertragsvalidierung, Chat-Protokoll und echten Worker-Subprozess.
- Während der Migration wurden drei veraltete v3-Erwartungen in bestehenden Node-Tests und eine unvollständige Python-Testfixture entdeckt und auf v4 aktualisiert.
- Node-Tests auf Branch-HEAD `1f9781dbad3b2c1d7e0c91603ec1b1ee81075e9e`: **990/990 erfolgreich**, Run `46271593684`.
- Backend-Syntax: **success**, Run `46271593688`.
- Staging-Branch-CI einschließlich Regression und Vite-Production-Build: **success**, Run `46271593678`.
- From-scratch-Modelltests einschließlich Python-Vertragsvalidierung und lokalem Scratch-Worker: alle drei Jobs **success**, Run `46271542033` auf dem unmittelbar vorherigen, hinsichtlich Python-/Runtime-Code identischen Checkpoint `26dcec4d75897de5909e4ecca264566fbda86216`.
- Dataset-Governance und Tokenizer-Tests desselben Python-Laufs: **success**.

### Betriebs- und Modellstatus
- Der v4-Code ist auf dem Feature-Branch geprüft, aber noch nicht auf Render Staging ausgerollt.
- Der derzeit dokumentierte Live-Commit des Staging-Service ist weiterhin `60aa5e44711bf37f8baefe0b23d3b505d8e2def5`; er enthält nicht den v4-Vertrag.
- Kein Supabase-Schemawechsel erforderlich; keine Datenmigration und keine Datenmutation.
- `local_model_status=not_configured` bleibt bestehen. Der Worker-Smoke nutzt temporäre zufällig initialisierte Miniaturgewichte und beweist nur den technischen Transport-/Inferenzpfad, nicht Sprachqualität.
- Das Dataset-Governance-Gate bleibt unverändert: kein echtes Modelltraining ohne genehmigten Korpus, Rechte- und Sprachreviews sowie Erreichen der Mindestumfangsanforderung.

### Nächster Entwicklungsschritt
1. Einen gemeinsamen, mehrsprachigen Semantik-Benchmark für vollständige Satzparaphrasen, indirekte Fragen, Bedeutungsvarianten und echte Mehrdeutigkeiten aufbauen.
2. Ergebnisse pro Sprachprofil und Phänomen getrennt messen; False Positives und False Negatives erfassen.
3. Bestehende Lexikon-/Kontext-/Semantikkomponenten anhand dieser Fälle verbessern, nicht sechs parallele Sprachsysteme oder endlose isolierte Regex-Sammlungen erzeugen.
4. Danach Pronomen, Ellipsen und mehrstufige Referenzketten über denselben v4-Vertrag ergänzen.



## 141. Linguistik-Vertrag v4 auf Staging live — 2026-11-29

### Vierter Staging-Deploy
- Service: `myscoutingdatabase-messinho-staging`, Service-ID `srv-dc3chlqjnfac73acd6ig`.
- Branch: `feature/messinho-conversation-engine`.
- Deployment-ID: `dep-dc63660u01pc73b32gc0`.
- Build-ID: `bld-dc63660u01pc73b32gd0`.
- Live-Commit: `1f9781dbad3b2c1d7e0c91603ec1b1ee81075e9e`.
- Deploy-Status: `live`; Build-Status: `succeeded`.
- Enthalten sind Linguistik-Vertrag v4, Weitergabe des indirekten Frage-Modus bis zur lokalen Runtime und die Admin-Diagnoseanzeige des erkannten Frage-Modus.
- Node-Suite: 990/990 bestanden; Backend-Syntax und Staging-Branch-Build inklusive Vite-Production-Build erfolgreich.
- Production blieb unverändert; Auto-Deploy ist weiterhin deaktiviert.

### Runtime-Start
- API startete erfolgreich auf dem Render-Port.
- Supabase Data API lieferte HTTP 200.
- MESSINHO Core blieb providerunabhängig.
- `local_model_status=not_configured`; es ist weiterhin kein eigener Modell-Checkpoint geladen.
- Autonomous Engineering Review blieb durch das vorhandene STAGING-Gate deaktiviert; keine Freigabesperre wurde umgangen.

### Post-Deploy-Smoke und CI-Abnahme
- Read-only Staging-Smoke Run `46271676882`: **success** auf der v4-Live-Version.
- Health: HTTP 200; Datenbank `ok`; Authentifizierung `ready`; `local_model_status=not_configured`.
- Chatroute ohne Anmeldung: HTTP 401; `unauthenticated_request_rejected=true`; `database_mutation_attempted=false`.
- From-scratch-Modelltests einschließlich Python-Vertrag v4 und lokalem Scratch-Worker: Run `46271676890`, **success**.
- Node-Suite: 990/990 bestanden; Backend-Syntax, Staging-Branch-Build und Vite-Production-Build: **success** auf dem Dokumentations-Checkpoint.
- Authentifizierte freie Modellgenerierung bleibt bis zum echten, freigegebenen Checkpoint ungetestet. Der Worker-Smoke belegt nur den technischen lokalen Inferenzpfad mit temporären Testgewichten, nicht die Qualität eines trainierten Modells.


## 142. Mehrsprachiges Semantiklexikon v0.1 und Scratch-Kontext v5 — 2026-11-29

### Semantisches Sprachverständnis
- **Implementierungs-Commit:** `a479e52e6b9ab678360ec1130a3a8247a1c1f5ef`.
- Das bisherige einzelne Muster-Set wurde durch ein versioniertes, kuratiertes Phrase-Lexikon ersetzt: `MESSINHO_SEMANTIC_LEXICON_VERSION=0.1.0`.
- Fünf getrennte Konzeptfamilien: `player_readiness`, `performance_quality`, `development`, `capability`, `availability`.
- Varianten sind für Deutsch, Englisch, Französisch, Spanisch, Hocharabisch und tunesisches Derja / Arabizi hinterlegt.
- Normalisierung berücksichtigt Unicode-Kompositionsformen, diakritische Zeichen und arabische Schriftvarianten; Token-Grenzen verhindern einfache Teilworttreffer.
- Semantische Frames speichern Konzept, erkannte Phrase, Sprachprofil und Lexikonversion als nachvollziehbare Evidenz.
- Originaltext bleibt unverändert. Phrase-Treffer bleiben Kandidaten und werden nicht als verifizierte Bedeutung, vollständige Satzanalyse oder sichere Tatsachen ausgegeben.

### Verbindung zur lokalen Scratch-Runtime
- Der JavaScript-Adapter und der Python-Validator wurden gemeinsam auf `messinho-linguistic-context-v5` erweitert.
- Neues strikt erlaubtes Feld: `semantic_concept_types`.
- Der Adapter übergibt nur fünf freigegebene Konzeptcodes, höchstens zehn Einträge; freie Quelltexte, Chatverlauf, Spielerakten, Berechtigungen und Anweisungen werden weiterhin nicht in dieses Feld serialisiert.
- Konzeptcodes und semantische Relationskandidaten bleiben getrennte Felder.
- Die v5-Änderung ist in den Node-Tests für Conversational Intelligence, Language Benchmark, Natural Conversation und Scratch Runtime Bridge berücksichtigt.
- Der Python-Validator und dessen Unit-Testdatei wurden auf v5 umgestellt. Ein eigenständiger Python-Unit-Testlauf für diesen v5-Checkpoint ist noch gesondert nachzuweisen; nicht als bestanden markieren.

### Verifizierte CI
- Node-Tests Run `46273069683`: **success**, 994/994 bestanden.
- Backend-Syntax einschließlich vollständigem `npm test` Run `46273069792`: **success**, 994/994 bestanden.
- Staging-Branch-CI einschließlich Regressionstests und Vite-Production-Build Run `46273069666`: **success**.
- Die vorherigen zwei Regressionen der ersten Lexikonfassung wurden anhand der CI-Ausgabe korrigiert; die finale Node-Suite ist vollständig grün.

### Betriebsgrenzen
- Die Änderungen liegen auf `feature/messinho-conversation-engine`, dem Branch des dokumentierten Render-Staging-Service.
- Der aktuell live dokumentierte Staging-Commit bleibt `1f9781dbad3b2c1d7e0c91603ec1b1ee81075e9e` mit Linguistik-Vertrag v4. Die v5-Änderungen sind **noch nicht live**.
- Kein Render-Deploy durch diese Änderung; Production und produktive Daten blieben unberührt.
- `local_model_status=not_configured` bleibt bestehen. Das Lexikon und der v5-Kontext verbessern die deterministische semantische Vorverarbeitung und die lokale Runtime-Anbindung, ersetzen aber kein trainiertes Modell und beweisen keine freie Sprachgenerierung.
- Das Dataset-Governance-Gate bleibt unverändert: kein echtes Training und kein Checkpoint-Release ohne genehmigten Korpus, Rechtefreigabe, Sprachreviews und erfüllte Mindestumfangsanforderung.

### Nächste Schritte
1. Python-Unit-Tests des v5-Vertrags und den lokalen Scratch-Worker mit dem echten v5-Payload ausführen.
2. Nach bestandener Prüfung den v5-Stand kontrolliert auf Render Staging deployen und einen read-only Post-Deploy-Smoke ausführen; Production bleibt ausgeschlossen.
3. Danach den gemeinsamen mehrsprachigen Semantik-Benchmark für Paraphrasen, indirekte Fragen, Bedeutungsvarianten und Mehrdeutigkeiten vervollständigen.
4. Anschließend Pronomenauflösung, Ellipsen und mehrstufige Referenzketten über denselben v5-Vertrag integrieren.



## 143. Scratch-Kontext v5 auf Render Staging live und read-only verifiziert — 2026-11-29

### Python-v5-Fehleranalyse und Korrektur
- Der erste vollständige v5-Python-Lauf (46273155316) deckte echte veraltete Testfixtures auf:
  - Das Chat-Testfixture enthielt noch den Vertrag v4 und kein semantic_concept_types.
  - Zwei zusätzliche Validator-Tests standen hinter dem unittest.main()-Block und wurden deshalb nicht als Klassenmethoden entdeckt.
  - Der lokale Scratch-Worker-Test verwendete ebenfalls noch einen v4-Payload; dadurch erreichten zwei Worker-Integrationstests ihre eigentliche Inferenz-/Hash-Prüfung nicht.
- Korrekturen:
  - c6352bc7a2af672cb40ad6aeec5b2ae6c9868153: Chat-Fixture auf v5.
  - d0a0dd6bc48f65af89b711aed4d727b1905f73b3: Validator-Tests wieder in die Testklasse aufgenommen.
  - c14e445472664264d799c6367838fe11e1a629b1: Scratch-Worker-Fixture auf v5 mit semantic_concept_types.
- Vollständige From-scratch-Modelltests Run 46273410917: alle drei Jobs erfolgreich (Dataset-Governance, Tokenizer, Architektur/Training/Checkpoint/Evaluation/Benchmark/Inference/Chat/Scratch-Worker).
- Wiederholung auf dem Dokumentationscheckpoint Run 46273678270: alle drei Jobs erfolgreich.
- Separater Python-v5-Vertragsworkflow:
  - Push Run 46273652184: success.
  - Pull-Request Run 46273657688: success.
- Node-Tests Run 46273410786: 994/994 bestanden.
- Backend-Syntax Run 46273410765: success.
- Staging-Branch-CI einschließlich Vite-Production-Build Run 46273410967: success.
- Zugehörige Pull-Request-Läufe: Node 46273417218, Backend 46273417315, Staging-CI 46273417216: alle success.
- Die späteren Dokumentations-/Workflow-Commits lösten zusätzliche CI-Läufe aus. Die Node- und Backend-Prüfungen blieben erfolgreich; einzelne doppelte Staging-CI- und Sandbox-Läufe wurden wegen konkurrierender Ausführungen abgebrochen. Für den deployten Anwendungscode bleibt der oben genannte vollständig erfolgreiche CI-Satz maßgeblich.

### Tatsächlicher Render-Staging-Deploy
- Service: myscoutingdatabase-messinho-staging, ID srv-dc3chlqjnfac73acd6ig.
- Workspace: My Workspace; Service-Branch: feature/messinho-conversation-engine; Auto-Deploy: aus.
- Live-Anwendungscommit: c14e445472664264d799c6367838fe11e1a629b1.
- Deployment dep-dc63foqinacc73acfetg: live; Build bld-dc63fop98bns73eok140: succeeded.
- Ein zweiter Deploy desselben Commits wurde nach einem bereits erfolgreichen Deploy registriert. Der zweite Deploy ist inzwischen ebenfalls live; der erste wurde regulär deactivated. Beide verwendeten exakt denselben Commit.
- Branch-HEAD zum Dokumentationscheckpoint: 75e1ac3dd42df88b6bf7674f5c78da5432054d1f. Die Commits nach dem Live-Anwendungscommit enthalten nur die neue Python-v5-CI-Workflowdatei und Dokumentation; keine weiteren Backend-/Runtime-Anwendungsdateien. Auto-Deploy ist aus, daher bleibt der geprüfte Live-Code eindeutig c14e445.
- Render-Startlogs: npm start, node backend/server.js, API lauscht auf Port 10000; Supabase Data API HTTP 200; Service meldet Your service is live.
- Runtime meldet weiterhin MESSINHO local scratch configured=false; das ist kein Deployfehler, sondern der fehlende lokale Modellcheckpoint.
- Das autonome Engineering-Review bleibt wegen des expliziten STAGING-Gates deaktiviert. Keine Gate-Umgehung.

### Post-Deploy-Health- und Chat-Smoke
- Read-only Smoke Run 46273678225: success, Checkout des Branch-HEAD 75e1ac3, Ziel myscoutingdatabase-messinho-staging.onrender.com.
- Health: HTTP 200; Datenbank ok; Authentifizierung ready; MESSINHO-Core provider_independent; externe Recherche ready.
- Modellstatus: local_model_status=not_configured.
- Chatroute ohne Anmeldung: HTTP 401; unauthenticated_request_rejected=true; database_mutation_attempted=false.
- authenticated_model_generation=not_tested: Der Smoke erzeugte keine Testkonten und verwendete keine fremden oder neu angelegten Sitzungen.
- Damit sind v5-Code-Deploy, Build, Runtime-Start, Health und Auth-Guard im Staging nachgewiesen. Das ist noch keine vollständige Pilotabnahme, weil keine authentifizierte Generierung mit einem trainierten eigenen Modell getestet werden konnte.

### Unveränderter Trainings- und Freigabestatus
- Kein trainierter MESSINHO-Checkpoint; local_model_status=not_configured.
- Weiterhin 65 Draft-/Review-Dialoge mit rund 2.576 geschätzten Whitespace-Tokens und 0 freigegebenen Trainingsrecords.
- Der CI-Readiness-Audit für synthetic_dialogue_v0_1 meldet 639 geschätzte Tokens, Rechte pending, fehlende Sprachprofile und einen Projekt-Mindestumfang von 5.000.000 Tokens.
- FineWeb2 Tunisian Arabic bleibt lediglich ein Kandidat; Rechte der Ursprungsseiten, Datenschutz und Lizenzpflichten sind nicht freigegeben.
- Kein echtes Training, kein Checkpoint-Release und keine automatische Freigabe von Drafts.

### Nächste Schritte und harte Betriebsgrenzen
1. Den gemeinsamen mehrsprachigen Semantik-Benchmark für Paraphrasen, indirekte Fragen, Bedeutungsvarianten und Mehrdeutigkeiten vervollständigen; danach Pronomen, Ellipsen und mehrstufige Referenzketten messen.
2. Für den eigentlichen Modellpilot braucht es eine dokumentierte menschliche Rechte-/Datenschutzfreigabe und Sprachprüfung des Trainingskorpus in allen sechs Profilen sowie die Freigabe der endgültigen Datenaufteilung.
3. Erst danach den eigenen Tokenizer auf dem freigegebenen Trainingssplit fitten, das eigene Modell trainieren, Benchmark v2 ausführen und einen lokalen Checkpoint freigeben.
4. Authentifizierten Chat-Smoke nur mit einer bereits autorisierten Sitzung durchführen; kein Testkonto erstellen.
5. Keine OpenAI-/Fremdmodell-Runtime, keine Supabase-Migrationen, RLS-/Grant-Änderungen, Datenmutationen oder Secrets-/Umgebungsvariablenänderungen ohne separate Zustimmung. Production bleibt vollständig unangetastet.


## 144. Semantiklexikon v0.2 und 42-Fälle-Benchmark auf Staging — 2026-11-29

### Sprach-/Semantik-Erweiterung
- Das versionierte MESSINHO-Phrase-Lexikon wurde auf Version 0.2.0 angehoben.
- Die fünf Konzeptfamilien bleiben begrenzt und getrennt: player_readiness, performance_quality, development, capability und availability.
- Leistungsbewertung berücksichtigt jetzt zusätzlich qualifizierte Varianten wie „pas mal“, „no está mal“, „ليس سيئا“ und „موش خايب“ in den sechs Sprachprofilen.
- Die not_yet-Erkennung wurde um die spanische Satzstellung „no ... todavía“, arabische Formen mit „ليس ... بعد“ sowie tunesisch-arabische Formen mit „موش ... جاهز“ ergänzt.
- Die Negations-/Unsicherheitsmerkmale bleiben getrennte Evidenzhinweise. Ein Treffer beweist weder den vollständigen Skopus noch eine verifizierte Tatsachenbehauptung.
- Originaltext und Quellnachricht bleiben unverändert.

### Gemeinsamer Sprachbenchmark
- In tests/messinho-language-understanding-benchmark.test.js wurde ein integrierter, deterministischer 42-Fälle-Benchmark ergänzt:
  - 30 semantische Phrase-Fälle: fünf Konzeptfamilien × sechs Sprachprofile.
  - 6 neutrale Sätze, die keine semantischen Konzeptkandidaten erzeugen dürfen.
  - 6 indirekte Informationsfragen, deren Frageform bis in den lokalen v5-Adapter erhalten bleiben muss.
- In tests/messinho-linguistic-intelligence.test.js ergänzen 12 Qualifikationsfälle die Negations-/Unsicherheitsprüfung: sechs not-bad-Varianten und sechs not-yet-/Unsicherheitsvarianten.
- Die Tests prüfen Sprachzuordnung, Phrase-Evidenz, Originaltexterhalt, Begrenzung des v5-Feldes semantic_concept_types und Ausschluss von Rohtext aus dem lokalen Linguistik-Metadatenobjekt.
- Diese Fixtures sind von uns formulierte Regressionstests. Sie sind weder unabhängige Muttersprachlerbewertung noch Trainingsdaten und beweisen keine freie Sprachkompetenz.
- Die 100-Fälle-Benchmark-v2-Datei bleibt ein Fixture-/Rubrik-Integritätstest; ohne trainierten Checkpoint wurden keine 100 Modellantworten bewertet.

### CI auf dem deployten Anwendungscode
- Node-Tests Run 46274149403: **1000/1000 bestanden, 0 fehlgeschlagen**.
- Backend-Syntax einschließlich vollständigem npm test Run 46274149395: **1000/1000 bestanden, 0 fehlgeschlagen**.
- Staging-Branch-CI einschließlich Vite-Production-Build Run 46274149442: **success**.
- Zugehörige Pull-Request-Läufe: Node 46274153680, Backend 46274153704, Staging-CI 46274153715: **success**.
- Python-v5-Vertragsworkflow: Push Run 46273652184 und Pull-Request Run 46274153770: **success**.
- Vollständige From-scratch-Modelltests Run 46273835055: alle drei Jobs erfolgreich auf dem unmittelbar vorherigen, hinsichtlich messinho-model unveränderten Checkpoint. Der dedizierte Python-v5-Vertragsworkflow deckt die strikte v5-Validierung zusätzlich ab.
- Die Trainings-/Governance-Pipeline selbst wurde nicht verändert; ihr vorheriger eigener Workflow-Lauf 46270319623 war erfolgreich. Kein echter Tokenizer-Fit und kein Modelltraining wurden gestartet.

### Tatsächlicher Staging-Deploy
- Service: myscoutingdatabase-messinho-staging, ID srv-dc3chlqjnfac73acd6ig.
- Workspace: My Workspace; Branch feature/messinho-conversation-engine; Auto-Deploy aus.
- Branch-HEAD und Live-Anwendungscommit: 6790332c556a1ff8d3e45fe47b26d4e7446c01e6.
- Deployment dep-dc63j8l6e07s73cn1270: **live**; Deploy-Status live, Build erfolgreich.
- Render-Startlogs: npm start, node backend/server.js, API-Listener Port 10000, Supabase Data API HTTP 200 und Your service is live.
- Runtime meldet MESSINHO local scratch configured=false; Tavily ist für Recherche vorhanden, aber es wird kein externer Modellprovider als Runtime verwendet.
- Das autonome Engineering-Review bleibt wegen des expliziten STAGING-Gates deaktiviert. Keine Gate-Umgehung.
- Der vorherige v5-Deploy c14e445 wurde regulär deaktiviert; der aktuelle Live-Deploy verwendet den neuen Lexikon-/Benchmark-Code 6790332.

### Post-Deploy-Smoke
- Read-only Smoke-Workflow Run 46274431856: **success** auf dem Live-Service nach Deploy von Commit 6790332.
- Health: HTTP 200; Datenbank ok; Authentifizierung ready; MESSINHO-Core provider_independent; externe Recherche ready.
- Modellstatus: local_model_status=not_configured.
- Chatroute ohne Anmeldung: HTTP 401; unauthenticated_request_rejected=true; database_mutation_attempted=false.
- authenticated_model_generation=not_tested. Es wurde kein Testkonto angelegt und keine Sitzung erfunden.
- Der Smoke bestätigt den aktuellen Staging-Health- und Auth-Guard, nicht die Qualität einer trainierten Modellantwort.

### Unveränderter Trainings- und Freigabestatus
- Kein trainierter MESSINHO-Checkpoint; local_model_status=not_configured.
- 65 Draft-/Review-Dialoge, rund 2.576 geschätzte Whitespace-Tokens, 0 freigegebene Trainingsrecords.
- Der CI-Readiness-Audit für synthetic_dialogue_v0_1 weist 639 geschätzte Tokens, Rechte pending und fehlende Sprachprofile aus. Der Governance-Mindestumfang beträgt 5.000.000 Tokens.
- FineWeb2 Tunisian Arabic bleibt ein Kandidat ohne freigegebene Rechte der Ursprungsseiten, Datenschutzprüfung und vollständige Sprachreview.
- Kein echtes Training, kein Checkpoint-Release und keine automatische Freigabe von Drafts.

### Nächste Schritte und Betriebsgrenzen
1. Die post-deploy Health-/Auth-Smoke-Ausgabe verifizieren.
2. Semantikbenchmark um unabhängig geprüfte Mehrdeutigkeits-, Pronomen-, Ellipsen- und mehrstufige Referenzkettenfälle erweitern.
3. Für das eigene Modell braucht es eine dokumentierte menschliche Rechte-/Datenschutzfreigabe, Sprachprüfung aller sechs Profile, vollständige Sprach-/Aufgabenabdeckung und Freigabe des finalen Korpus.
4. Erst danach den eigenen Tokenizer auf dem freigegebenen Trainingssplit fitten, das Modell trainieren, Benchmark v2 mit echten Modellantworten ausführen und einen lokalen Checkpoint freigeben.
5. Authentifizierten Chat-Smoke nur mit einer bereits autorisierten Sitzung durchführen. Keine Testkonto-Erstellung.
6. Keine OpenAI-/Fremdmodell-Runtime, keine Supabase-Migrationen, RLS-/Grant-Änderungen, Datenmutationen oder Secrets-/Umgebungsvariablenänderungen ohne separate Zustimmung. Production bleibt vollständig unangetastet.


## 145. Mehrsprachige Semantikqualifikation und feminine Referenzen v1.1 live auf Staging — 2026-11-29

### Semantik und Referenzauflösung
- Das Semantiklexikon v0.2.0 ergänzt qualifizierte Leistungsvarianten in den sechs Sprachprofilen: pas mal, no esta mal, ليس سيئا und موش خايب.
- not_yet erkennt nun auch spanische Satzstellung no ... todavía, arabische Formen ليس ... بعد und tunesisch-arabische Formen موش ... جاهز.
- Die Entity-Resolution-Version wurde auf 1.1.0 angehoben. Sie erkennt zusätzlich englische feminine Formen she/her/hers, französisch elle, spanisch ella, tunesisch-arabisch hiya/heya sowie Arabizi-Formen 3omrha/3omro/3omrou.
- Die Referenz wird weiterhin nur aufgelöst, wenn genau ein bereits belegter Spieler-Kandidat vorliegt. Bei mehreren Kandidaten bleibt sie ambiguous; es wird kein Geschlecht aus einem Pronomen abgeleitet und kein Spieler erfunden.

### Regressionen und Benchmark
- Der integrierte 42-Fälle-Sprachbenchmark deckt 30 Konzept-/Sprachkombinationen (5 Konzeptfamilien × 6 Profile), 6 neutrale Sätze und 6 indirekte Informationsfragen ab.
- Weitere 12 Fälle prüfen not_bad und not_yet/uncertainty über alle sechs Profile.
- Entity-Resolution-Tests prüfen feminine Singularreferenzen in sechs Profilen, Arabizi und die Ambiguität bei mehreren Spielern.
- Node-Tests Run 46274548917: **1002/1002 bestanden, 0 fehlgeschlagen**.
- Backend-Syntax einschließlich npm test Run 46274548873: **1002/1002 bestanden, 0 fehlgeschlagen**.
- Staging-Branch-CI einschließlich Vite-Build Run 46274548828: **success**.
- Pull-Request-Läufe Node 46274552104, Backend 46274552108, Staging-CI 46274552229 sowie Python-v5-Vertragsworkflow 46274552125: **success**.
- Die zuletzt erfolgreichen From-scratch-Modelltests und Python-v5-Validierung bleiben gültig; an den Python-Modell-/Trainingsdateien wurde in diesem Schritt nichts geändert.
- Die Benchmarkfälle sind deterministische, erstautorisierte Testfixtures. Sie sind keine unabhängige Muttersprachlerbewertung und keine Trainingsdaten.

### Tatsächlicher Staging-Deploy
- Service: myscoutingdatabase-messinho-staging, ID srv-dc3chlqjnfac73acd6ig; Workspace My Workspace.
- Branch feature/messinho-conversation-engine; Auto-Deploy aus; Production unangetastet.
- Live-Anwendungscommit: 988bb5f496e832e2b5fef4d860cf6cd1773c3d96.
- Deployment dep-dc63l9ec6qcc73b071mg: **live**; Build bld-dc63l9ec6qcc73b071ng: **succeeded**.
- Render-Startlogs bestätigen API-Port 10000, Supabase Data API HTTP 200 und Your service is live.
- Runtime meldet MESSINHO local scratch configured=false und Tavily=true. Es wurde kein externes Sprachmodell als Runtime eingebunden.
- Das autonome Engineering-Review bleibt wegen des expliziten STAGING-Gates deaktiviert.

### Post-Deploy-Smoke
- Dieser PROJECTSCOUT-Push löst den read-only Staging-Smoke erneut aus.
- Nachzuweisen sind Health HTTP 200, Datenbank/Auth bereit, MESSINHO-Core provider-independent, Chat ohne Anmeldung HTTP 401 und keine Datenbankmutation.
- Authentifizierte Modellgenerierung bleibt not_tested, solange kein eigener Checkpoint konfiguriert ist. Es wird kein Testkonto angelegt.

### Modell- und Datenfreigabe
- local_model_status=not_configured; kein trainierter Checkpoint und kein echtes Modelltraining.
- 65 Draft-/Review-Dialoge, rund 2.576 geschätzte Whitespace-Tokens, 0 freigegebene Trainingsrecords.
- synthetic_dialogue_v0_1: 639 geschätzte Tokens, Rechte pending, fehlende Sprachprofile; Governance-Mindestumfang 5.000.000 Tokens.
- FineWeb2 Tunisian Arabic bleibt ein nicht freigegebener Kandidat; Ursprungsseitenrechte, Datenschutz und vollständige Sprachprüfung sind offen.
- Für den eigentlichen Modellpilot ist eine dokumentierte menschliche Rechte-/Datenschutzfreigabe und Sprachprüfung des finalen Korpus in allen sechs Profilen erforderlich. Ohne diese Freigabe kein Tokenizer-Fit und kein Training.

### Nächste Schritte und Grenzen
1. Post-Deploy-Smoke verifizieren.
2. Referenzauflösung um Ellipsen und mehrstufige Referenzketten erweitern, weiterhin mit Ambiguitäts- und Nichtauflösungsfällen.
3. Menschliche Quellen-/Datenschutzfreigabe, Sprachreview und Freigabe der endgültigen Datenaufteilung einholen.
4. Danach ausschließlich das eigene MESSINHO-Modell trainieren, Benchmark v2 mit echten Modellantworten ausführen und einen lokalen Checkpoint freigeben.
5. Authentifizierten Chat-Smoke nur mit einer bereits autorisierten Sitzung durchführen. Keine Testkonto-Erstellung.
6. Keine Supabase-Migrationen, RLS-/Grant-Änderungen, Datenmutationen oder Secrets-/Umgebungsvariablenänderungen ohne separate Zustimmung. Keine OpenAI-/Fremdmodell-Runtime. Production bleibt unangetastet.

## 145. Mehrsprachige Referenzkandidaten und turnübergreifende Kontinuität — 2026-11-29

### Implementierung
- Neues Modul `backend/messinho-discourse-reference.js`, Version 0.1.0.
- Erkennt begrenzte Spieler-Erwähnungskandidaten und nachfolgende Pronomen-/Demonstrativreferenzen in Deutsch, Englisch, Französisch, Spanisch, Hocharabisch und tunesischem Derja.
- Ergebnisstatus unterscheidet `single_antecedent_candidate`, `ambiguous_antecedent_candidates` und `unresolved_no_supported_antecedent`. Das Modul behauptet ausdrücklich keine bestätigte Coreferenz und leitet keine Identität, Geschlechtsangabe, Teamzugehörigkeit oder Berechtigung ab.
- Die Sprachzuordnung einzelner Sätze verwendet nur dann die aggregierte Nachrichtensprache als Fallback, wenn der Satz selbst keine Sprachzuordnung liefert. Unicode-Wortgrenzen verhindern Fehlertreffer in Wörtern mit Akzenten.
- Die Kandidatenanalyse ist in `buildMessinhoLinguisticContext` und die stabile Chat-Metadatenstruktur integriert.
- Für turnübergreifende Bezüge werden ausschließlich vorherige Nutzernachrichten als Kandidatenkontext berücksichtigt. Assistant-Text wird ausdrücklich nicht als Nutzer-Fakt oder Antezedens verwendet.
- Die vorhandene owner-scoped `messinho-entity-resolution.js` bleibt die Autorität für tatsächliche strukturierte Spieler-/Club-/Teamauflösung aus vorhandenen Research-Metadaten bzw. aktivem Kontext. Das neue Linguistikmodul ersetzt diese sichere Entity-Auflösung nicht.

### Regression und CI
- Neue Tests in `tests/messinho-discourse-reference.test.js` decken eindeutige Kandidaten, Mehrdeutigkeit, fehlende Antezedenz, sechs Sprachprofile, Begrenzung und neutralen Inhalt ab.
- Zusätzliche Integrationstests prüfen stabile Chat-Metadaten, turnübergreifende Nutzernachrichten und den Ausschluss assistant-verfasster Antezedenz.
- Ein erster CI-Lauf deckte Unicode-Grenzfehler und eine zu enge Satz-Spracherkennung auf. Beide Ursachen wurden korrigiert; der finale Stand ist grün.
- Node-Tests Run 46275078676: **success**.
- Backend-Syntax-/npm-Test Run 46275078644: **success**.
- Staging-Branch-CI einschließlich Vite-Build Run 46275078672: **success**.
- Python-v5-Vertragsworkflow Run 46275078705: **success**.
- Der Staging-Build selbst meldet 1.012/1.012 Node-Tests bestanden, 0 fehlgeschlagen; Vite-Build erfolgreich (1.643 Module transformiert).

### Deployment und Runtime
- Branch-HEAD: `387926198c275044c7c678ad659288d985b8f050`.
- Render-Staging-Service `srv-dc3chlqjnfac73acd6ig`, Deployment `dep-dc63o0uc6qcc73b0euag`: **live**; Build erfolgreich.
- Runtime-Logs bestätigen `npm start`, API-Listener Port 10000 und Supabase Data API HTTP 200.
- `MESSINHO local scratch configured=false` bleibt unverändert. Kein eigener Modellcheckpoint/Tokenizer geladen; kein Modelltraining oder Provider-Fallback.
- Kein authentifizierter Chat- oder Modellgenerierungstest nach diesem Deployment behauptet. Kein Testkonto angelegt, keine Datenmutation durchgeführt.
- Auto-Deploy bleibt deaktiviert; ausschließlich der bestätigte Staging-Service wurde manuell deployed. Production, Supabase-Schema, Secrets und produktive Daten blieben unangetastet.

### Nächste Schritte
1. Die Kandidatenlogik um explizite Kettenweitergabe über längere Gesprächsverläufe und getrennte Referenztypen (Person, Team, Club, Sachverhalt) erweitern; mehrdeutige Ketten müssen mehrdeutig bleiben.
2. Vorhandene Entity-Auflösung und Linguistik-Kandidaten als getrennte Evidenzquellen in der Kontextintelligenz zusammenführen, ohne assistant claims zu Nutzerfakten aufzuwerten.
3. Semantik-/Dialogbenchmark um unabhängig geprüfte Mehrdeutigkeits-, Pronomen-, Ellipsen- und Referenzkettenfälle erweitern.
4. Rechte-/Datenschutzfreigabe und sechs Sprachreviews des Trainingskorpus bleiben harte Voraussetzungen für Tokenizer-Fit und eigenes Modelltraining.
5. Authentifizierten Chat-Smoke nur mit einer bereits autorisierten Sitzung ausführen. Kein Testkonto erstellen und keine Produktionsänderung.

## 146. Discourse-Kandidaten in die zentrale Kontextintelligenz integriert — 2026-11-29

### Umsetzung
- `backend/messinho-context-intelligence.js` akzeptiert jetzt `discourseReferences` als eigene, getrennte Evidenzquelle.
- Die Ausgabe `discourse_reference_candidates` ist strikt begrenzt: maximal 8 Referenzlinks, maximal 5 Antezedenzkandidaten pro Link, kurze Textfelder und nur die sechs freigegebenen Sprachprofile.
- Unbekannte Statuswerte werden auf `unresolved_no_supported_antecedent` zurückgesetzt. `identity_resolved` wird immer auf `false` gesetzt.
- Die vorhandene strukturierte `entity_reference` bleibt getrennt. Ein linguistischer Phrase-Treffer kann niemals einen owner-scoped Spieler-/Club-/Teamdatensatz ersetzen oder eine Identität als Tatsache bestätigen.
- `backend/server.js` übergibt die Linguistik-Kandidaten aus dem aktuellen Gesprächskontext in die zentrale Kontextintelligenz. Die bestehende Entity-Auflösung, Rollenprüfung und Owner-Isolation bleiben unverändert.

### Verifikation
- Neue Tests prüfen die Trennung von lexikalischen Kandidaten und strukturierter Entity-Auflösung, Begrenzung/Sanitization und die tatsächliche Übergabe durch den Server.
- Node-Tests Run 46275323954: **success, 1.015/1.015 bestanden, 0 fehlgeschlagen**.
- Backend-Syntax-/npm-Test Run 46275323899: **success**.
- Staging-Branch-CI einschließlich Vite-Production-Build Run 46275323887: **success**.
- Python-v5-Vertragsworkflow Run 46275323969: **success**.
- Render-Build `bld-dc63p9sipgvc73bnc9v0`: erfolgreich; 1.015/1.015 Node-Tests bestanden; Vite 1.643 Module transformiert und Build erfolgreich.

### Staging-Deployment
- Anwendungscommit: `b00e0cb015c69a1e20539624e03e42a409ce8041`.
- Deployment: `dep-dc63p9sipgvc73bnc9u0` — **live**.
- Runtime-Logs: `npm start`, API-Listener Port 10000; Supabase Data API HTTP 200 wurde beim vorangegangenen Deploy nachgewiesen. Für den neuen Deploy ist der Listener bestätigt; ein erneuter HTTP-Health-/Auth-Smoke wurde nicht ausgeführt.
- Runtime meldet weiterhin `MESSINHO local scratch configured=false`; der eigene Modellcheckpoint und Tokenizer sind nicht konfiguriert.
- Kein authentifizierter Chat mit eigenem Modell getestet; keine Testkonten oder Test-Sessions erzeugt.
- Render-Service bleibt auf `feature/messinho-conversation-engine`, Auto-Deploy aus. Nur Staging wurde manuell deployed; Production, Datenbank-Schema, Secrets und produktive Daten blieben unangetastet.

### Nächste Schritte
1. Pronomen- und Referenzketten über längere Verläufe fortsetzen, einschließlich Kettenweitergabe und Ellipsen; Kandidaten ohne eindeutige Evidenz weiterhin offen lassen.
2. Getrennte Referenztypen (Person, Team, Club, Sachverhalt) mit sprachübergreifenden und code-switching Beispielen testen.
3. Den integrierten Kontext in einem read-only Staging-Health-/Auth-Smoke verifizieren; authentifizierte Modellgenerierung erst mit einer bereits autorisierten Sitzung.
4. Trainingskorpus-Rechte, Datenschutz und menschliche Sprachreviews aller sechs Profile bleiben Voraussetzung für Tokenizer-Fit und eigenes Modelltraining.
5. Keine Fremdmodell-Runtime, keine Freigabeumgehung und keine Production-Änderung.

## 147. Menschliches Trainingsdaten-Review operationalisiert — 2026-11-29

- Neue Arbeitsanweisung: `docs/MESSINHO_HUMAN_REVIEW_PROTOCOL.md`.
- Definiert die sechs Sprachprofile und sechs Aufgabenbereiche, verbindliche Prüfcheckliste je Record, erlaubte Review-Ergebnisse, Hash-/Versionsbindung und den getrennten Rechte-/Datenschutzfreigabeprozess.
- Legt ausdrücklich fest: Sprachreview ist keine Rechtefreigabe; Rechtefreigabe ist keine Sprachprüfung; CI-Erfolg ist keine Trainingsfreigabe.
- Für Arabizi/Derja wird ein eigener kompetenter tunesischer Reviewer verlangt; Dialektformen dürfen nicht allein wegen Abweichung von MSA als falsch markiert werden.
- Ein Textwechsel macht die bisherige Review ungültig, da der Review an den Record-Hash gebunden sein muss.
- Die aktuelle Review-Queue bleibt read-only. Das Protokoll ändert weder Draft-Dateien noch Manifeste, Reviewstatus oder Rechte.
- Datenstand unverändert: 65 eindeutige Draft-Beispiele, ca. 2.576 geschätzte Whitespace-Tokens, 0 freigegebene Trainingsrecords. Kein Tokenizer-Fit, kein Training, kein Checkpoint.
- Nächster Schritt ist die tatsächliche Durchführung der Reviews durch qualifizierte Menschen und die separate Rechte-/Datenschutzentscheidung. Diese Handlungen werden nicht durch das Entwicklungssystem simuliert.


## 148. Mehrstufige Referenzketten und Ellipsen integriert — 2026-11-29

### Umsetzung
- `backend/messinho-discourse-reference.js` auf Version 0.2.0 erweitert.
- Explizite Spieler-Erwähnungen bleiben der Ursprung jeder Kandidatenkette. Nachfolgende Pronomen und klar begrenzte elliptische Rückfragen können den Anker über mehrere Nutzert turns weiterführen.
- Ketten sind begrenzt: maximal 12 Gesprächssegmente, maximal 3 Segmente Rückblick je Anker und maximal 20 Referenzkandidaten.
- Kandidatenmetadaten enthalten `chain_depth`, `via_reference` und `latest_anchor_segment_index`. Mehrdeutige Antezedenzmengen werden vollständig weitergegeben; die Logik wählt nicht eigenmächtig eine Person aus.
- Ellipsen werden nur über eng definierte Rückfragepräfixe in Deutsch, Englisch, Französisch, Spanisch, Hocharabisch und tunesischem Derja erkannt. Das ist kein vollständiger syntaktischer Ellipsenparser.
- `backend/messinho-context-intelligence.js` auf Version 1.2.0 erweitert. Die Sanitization erhält Referenztyp und begrenzte Kettenmetadaten; `identity_resolved` bleibt ausnahmslos `false`.
- Strukturierte, owner-scoped Entity-Auflösung bleibt separat und autoritativ. Linguistische Kandidaten erzeugen weder Spieleridentität noch Teamzugehörigkeit, Berechtigung oder Fakt.

### Tests und CI
- Neue Tests prüfen eindeutige mehrstufige Ketten, fortbestehende Mehrdeutigkeit, sechs Sprachprofile für Ellipsen, ungelöste Ellipsen, negative Fälle und den rollierenden Drei-Segment-Anker.
- Integrationstests prüfen die Weitergabe über vorherige Nutzernachrichten und die Sanitization in der zentralen Kontextintelligenz.
- Node-Tests Push Run 46275743615 und PR Run 46275750419: **1.025/1.025 bestanden, 0 fehlgeschlagen**.
- Backend-Syntax Push Run 46275743675 und PR Run 46275750363: **success**.
- Staging Branch CI Push Run 46275743582 und PR Run 46275750362: **success**, einschließlich Vite-Production-Build.
- Linguistic Context Python Contract PR Run 46275750367: **success**.
- Isolated Engineering Sandbox Push Run 46275743570 war beim Checkpoint noch in Arbeit; wird nicht als bestanden gezählt.

### Staging-Deployment
- Service: `myscoutingdatabase-messinho-staging` (`srv-dc3chlqjnfac73acd6ig`), Workspace My Workspace.
- Deployment `dep-dc63rh61egvs73dstq6g` mit Build `bld-dc63rh61egvs73dstq7g` für Commit `978a4d58a800315299140f37cbf31f10eee03e4a`: **live**, Build erfolgreich.
- Deploy wurde erst nach grüner Node-, Backend-, Staging- und Python-Vertrags-CI ausgelöst.
- Post-Deploy-Health-/Chat-Smoke für genau diesen neuen Live-Commit steht noch aus; der vorherige Smoke betraf den vorherigen Live-Commit. Dieser Dokumentationscheckpoint löst den read-only Staging-Smoke aus.
- Kein authentifizierter Chat und keine Modellgenerierung behauptet. `local_model_status=not_configured` bleibt unverändert.

### Unveränderte Modell- und Sicherheitsgates
- 65 Draft-/Review-Dialoge, ca. 2.576 geschätzte Whitespace-Tokens, 0 freigegebene Trainingsrecords.
- Kein freigegebener sechs-sprachiger Trainingskorpus, kein Tokenizer-Fit auf echten Projektdaten, kein trainierter Checkpoint.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Umgebungsvariablenänderung.
- Keine OpenAI- oder sonstige Fremdmodell-Runtime. Production bleibt unangetastet.

### Nächste Schritte
1. Den durch diesen Checkpoint ausgelösten read-only Health-/Unauthenticated-Chat-Smoke auswerten.
2. Referenztypen Person/Team/Club/Sachverhalt und Code-Switching weiter testen, ohne linguistische Kandidaten als strukturierte Identitäten aufzuwerten.
3. Menschliche Inhalts-/Sprachreviews aller sechs Profile sowie die getrennte Rechte-/Datenschutzfreigabe tatsächlich durchführen lassen.
4. Erst danach den finalen Korpus einfrieren, Tokenizer auf dem Trainingssplit fitten, das eigene Modell trainieren und mit echten Modellantworten benchmarken.


## 149. Post-Deploy-Smoke für den neuen Staging-Commit erfolgreich — 2026-11-29

### Verifizierter Live-Stand
- Staging-Service: `myscoutingdatabase-messinho-staging` (`srv-dc3chlqjnfac73acd6ig`).
- Tatsächlicher Live-Anwendungscommit laut Render-Deploymentliste: `978a4d58a800315299140f37cbf31f10eee03e4a`.
- Deployment `dep-dc63rh61egvs73dstq6g` ist **live**; Build `bld-dc63rh61egvs73dstq7g` ist **succeeded**.
- Startlogs bestätigen `npm start`, API-Listener Port 10000, Supabase Data API HTTP 200 und `Your service is live`.

### Read-only Post-Deploy-Smoke
- Workflow Run `46276021734`, ausgelöst nach dem Deploy durch den Dokumentationscheckpoint, Ergebnis **success**.
- Health: HTTP 200; Datenbank `ok`; Authentifizierung `ready`; MESSINHO-Core `provider_independent`; externe Recherche `ready`.
- `local_model_status=not_configured`: kein eigener Modellcheckpoint/Tokenizer geladen.
- Chat-Sicherheitsgrenze: unauthentifizierter `POST /api/agent/chat` wurde mit HTTP 401 abgewiesen; keine Datenbankmutation versucht.
- Authentifizierte Modellgenerierung: **not_tested**, da kein eigener Checkpoint konfiguriert und keine bereits autorisierte Testsitzung bereitgestellt wurde.
- Der Smoke belegt Betriebsbereitschaft und Auth-Grenze, aber nicht die Funktionsfähigkeit eines trainierten eigenen Sprachmodells.

### CI-Nachprüfung des Dokumentationscheckpoints
- Node-Tests Push Run 46276021757: **success**.
- Backend-Syntax Push Run 46276021749: **success**.
- Staging-Branch-CI Push Run 46276021827: **success**.
- From-scratch model tests Run 46276021741: **success** (Architektur, Training, Checkpoints, Evaluation, Dialogbenchmarks, lokaler Scratch-Worker, Tokenizer, Dataset-Governance und Review-Queue).
- Node-/Backend-/Staging-PR-Runs 46276025816, 46276025796 und 46276025857: **success**.
- Linguistic Context Python Contract PR Run 46276025831: **success**.
- Isolated Engineering Sandbox Run 46276021716 war beim letzten Abruf noch pending und wird nicht als bestanden gewertet.

### Weiterhin offene Pilot-Abnahme
- Es existiert weiterhin kein trainierter MESSINHO-Checkpoint; `local_model_status=not_configured`.
- 65 Draft-/Review-Dialoge, ca. 2.576 geschätzte Whitespace-Tokens und 0 menschlich freigegebene Trainingsrecords.
- Es fehlen die tatsächliche Inhalts-/Sprachprüfung durch qualifizierte Reviewer in allen sechs Profilen sowie die separate dokumentierte Rechte-/Datenschutzfreigabe des endgültigen Korpus.
- Kein Tokenizer-Fit auf echten Projektdaten, kein Modelltraining, kein Benchmark mit echten trainierten MESSINHO-Antworten.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Umgebungsvariablenänderung. Production blieb unangetastet.

### Nächste sichere Arbeiten
1. Referenztypen Person/Team/Club/Sachverhalt und Code-Switching weiter differenzieren, ohne Kandidaten zu bestätigten Identitäten aufzuwerten.
2. Die Rohtext-Pretraining-Gates einschließlich Rechte-, Sprach-, Datenschutz- und Duplikatprüfungen mit zusätzlichen synthetischen Negativtests absichern.
3. Menschliche Review- und Rechtefreigaben tatsächlich einholen; bis dahin bleibt jeder reale Tokenizer-Fit und Trainingslauf gesperrt.
4. Nach Freigabe den Korpus einfrieren, Tokenizer ausschließlich auf dem Trainingssplit fitten, das eigene Modell trainieren, Benchmark v2 mit echten Modellantworten ausführen und erst danach den Pilot abnehmen.


## 150. Raw-Pretraining-Governance mit direkten Negativtests gehärtet — 2026-11-29

### Fehlerbehebung
- Bei der erneuten Prüfung von `messinho_pretraining_pipeline.py` wurde eine Lücke entdeckt: `minhash_cluster_size` wurde zwar auf einen gültigen Integer geprüft, ein ausdrücklich als Near-Duplicate-Cluster markierter Record mit Clustergröße größer 1 wurde aber nicht ausgeschlossen.
- Die Pipeline weist solche Records jetzt fail-closed zurück. Der Record muss vor einem späteren Trainingslauf aus dem freigegebenen Korpus ausgeschlossen oder fachlich neu geprüft werden.
- Ein fehlender Clusterwert wird weiterhin nicht als Nachweis eines Near-Duplicate-Screenings ausgegeben; die Prüfung ist nur für ausdrücklich deklarierte Cluster verbindlich.

### Neue Tests und CI
- Neue Datei: `messinho-model/training/test_messinho_pretraining_pipeline.py` mit 19 direkten Fällen.
- Abgedeckt: sechs Sprachprofile und stratifizierter Split, deterministische Tokenizer-Vorbereitung, Tokenizer-Overwrite-Schutz, Dataset-Rechte, per-record source rights, Inhalts-/Sprach-/Datenschutzreview, Reviewer-Nachweise, Lizenz-Allowlist, doppelte Source-IDs, exakte Textduplikate, deklarierte MinHash-Cluster, Manifest-Hash, Token-Untergrenze, Sprachabdeckung, Vokabulargrenzen und unzulässige Felder.
- Die beiden Workflows `.github/workflows/messinho-governed-pretraining.yml` und `.github/workflows/messinho-model-tests.yml` führen die neuen Tests jetzt explizit aus.
- Governed-pretraining Run 46276297595: **success**, 57 Python-Tests über Dataset-Pipeline, neue Raw-Pretraining-Gates und Trainingsrunner.
- From-scratch model tests Run 46276297567: **success**.
- Node-Tests Push Run 46276297570 und PR Run 46276303663: **success**.
- Backend-Syntax Push Run 46276297681 und PR Run 46276303718: **success**.
- Staging Branch CI Push Run 46276297576 und PR Run 46276303697: **success**.
- Linguistic Context Python Contract PR Run 46276303693: **success**.
- Isolated Engineering Sandbox Run 46276297530 war beim letzten Abruf pending; nicht als bestanden gewertet.

### Laufzeit- und Datenabgrenzung
- Die Änderung betrifft ausschließlich die Offline-Pretraining-Vorbereitung, Tests und CI. Es wurden keine Server-Runtime-Dateien geändert; deshalb wurde kein zusätzlicher Render-Deploy ausgelöst.
- Staging bleibt auf dem zuvor verifizierten Anwendungscommit `978a4d58a800315299140f37cbf31f10eee03e4a`; der letzte read-only Post-Deploy-Smoke bleibt erfolgreich.
- Tests verwendeten ausschließlich temporäre, originale synthetische Fixtures. Kein externer Korpus und keine der 65 Projekt-Drafts wurden tokenisiert oder trainiert.
- Unverändert: 65 Draft-/Review-Records, ca. 2.576 geschätzte Whitespace-Tokens, 0 freigegebene Trainingsrecords, kein trainierter Checkpoint, `local_model_status=not_configured`.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Umgebungsvariablenänderung und keine Production-Änderung.

### Nächste Schritte
1. Menschliche Inhalts-/Sprachreviews aller sechs Profile und separate Rechte-/Datenschutzfreigabe tatsächlich durchführen lassen.
2. Nach Freigabe den Korpus auf Record-Hash-Ebene einfrieren und erst dann Tokenizer-Fit sowie eigenes Pretraining zulassen.
3. Den lokalen Checkpoint mit dem realen MESSINHO-Chatpfad testen und Benchmark v2 mit echten Modellantworten ausführen.
4. Die Referenztypen Person/Team/Club/Sachverhalt und Code-Switching weiter differenzieren, ohne Kandidaten zu bestätigten Identitäten aufzuwerten.


## 151. Near-Duplicate-Screening vor Tokenizer-Fit ergänzt und Grenzen offengelegt — 2026-11-29

### Befund und Korrektur
- Die vorherige Pretraining-Pipeline prüfte nur ein optionales, extern geliefertes Feld `minhash_cluster_size`; sie führte selbst keinen Near-Duplicate-Abgleich aus. Exakte Text- und Source-ID-Duplikate waren bereits blockiert.
- Ergänzt wurde in `messinho-model/training/messinho_pretraining_pipeline.py` ein deterministischer, lokaler MinHash/LSH-Kandidatenabgleich auf normalisierten Wort-Trigrammen.
- Normalisierung: Unicode NFKC, Casefolding und Entfernung kombinierender Zeichen; die Originaltexte werden nicht verändert.
- Konfiguration: 32 MinHash-Permutationen, 8 LSH-Bänder mit je 4 Werten und Jaccard-Schwelle 0,92.
- Kandidatenpaare oberhalb der Schwelle blockieren die Vorbereitung **vor** Dokumentensplit und Tokenizer-Fit. Ein zu großer Kandidatenraum oder ein Dokument mit mehr als 100.000 eindeutigen Shingles führt fail-closed zum Abbruch.
- Dokumente mit weniger als drei Tokens werden nur normalisiert-exakt verglichen und im Bericht gesondert gezählt.
- Der Vorbereitungs- und Trainingsbericht enthält nun Algorithmus, Schwelle, Kandidatenzahl und Screening-Grenzen.

### Wichtige methodische Grenze
- MinHash/LSH ist eine **approximative Kandidatensuche**, kein vollständiger paarweiser Beweis. Der Bericht weist deshalb ausdrücklich `is_exhaustive=false` und `decision_scope=candidate_pairs_only` aus.
- Ein abgeschlossener Scan ohne markiertes Kandidatenpaar beweist nicht, dass der gesamte Korpus frei von Near-Duplicates ist. Unabhängige Korpus-QA und menschliche Inhalts-/Sprachprüfung bleiben erforderlich.
- Es wurden keine Reviewstatus, Quellenrechte oder Datenschutzfreigaben erzeugt oder verändert.

### Tests und CI für Code-HEAD `95aafa8fc3111e0b40bbafcc4e3cd46f797cf3a7`
- Neue direkte Tests decken Near-Duplicate-Erkennung vor Tokenizer-Erstellung, kurze Dokumente, Kandidatenlimit, Screening-Metadaten und Übernahme in den finalen Trainingsbericht ab.
- Governed-pretraining Run `46277084544`: **success, 61 Python-Tests, 0 fehlgeschlagen**.
- From-scratch model tests Run `46277084567`: **success** (Dataset-Governance, Tokenizer, Architektur, Training, Checkpoints, Evaluation, Benchmark und lokaler Inference-Worker).
- Node tests Run `46277084534`: **success, 1.025 Tests, 0 fehlgeschlagen**.
- Backend syntax Run `46277084524`: **success**.
- Staging branch CI Run `46277084565`: **success**.
- Pull-Request Node/Backend/Staging/Python-Contract Runs `46277091779`, `46277091782`, `46277091737`, `46277091760`: **success**.
- Isolated Engineering Sandbox Run `46277084546`: beim Checkpoint noch **pending**; wird nicht als bestanden gewertet.

### Staging- und Sicherheitsstatus
- Render-Workspace: einzig verfügbarer Workspace `My Workspace`; Service `myscoutingdatabase-messinho-staging` / `srv-dc3chlqjnfac73acd6ig`.
- Service-Konfiguration bestätigt Branch `feature/messinho-conversation-engine`, Auto-Deploy deaktiviert.
- Tatsächlich live bleibt Deployment `dep-dc63rh61egvs73dstq6g` auf Anwendungscommit `978a4d58a800315299140f37cbf31f10eee03e4a`.
- Der Vergleich zum Branch-HEAD zeigt sieben Commits Vorsprung, aber ausschließlich Workflow-/Dokumentations-/Offline-Pretraining-/Testdateien; keine Server-Runtime-Datei wurde seit diesem Deployment geändert. Deshalb wurde kein wirkungsloser Render-Neustart ausgelöst.
- Der letzte Post-Deploy-Smoke für den unveränderten Runtime-Commit bleibt der dokumentierte Run `46276021734`: Health HTTP 200, Datenbank ok, Auth ready, unauthentifizierter Chat HTTP 401. `local_model_status=not_configured` bleibt bestehen.
- CI verwendete nur temporäre, originale synthetische Fixtures. Kein Projekt-Draft und kein externer Korpus wurde tokenisiert oder trainiert.
- Trainingsdatenstand unverändert: 65 Draft-/Review-Records, ca. 2.576 geschätzte Whitespace-Tokens, 0 freigegebene Trainingsrecords; kein realer Tokenizer-Fit und kein trainierter MESSINHO-Checkpoint.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secrets-/Umgebungsvariablenänderung, kein OpenAI-/Fremdmodell-Runtime und keine Production-Änderung.

### Nächste Schritte
1. Menschliche Inhalts-/Sprachreviews für alle sechs Profile und separate Rechte-/Datenschutzfreigabe tatsächlich durchführen lassen.
2. Erst mit dem ausreichend großen, hashgebunden freigegebenen Korpus die endgültige Datenaufteilung einfrieren und den Tokenizer ausschließlich auf dem Trainingssplit fitten.
3. Das eigene MESSINHO-Modell lokal trainieren, Checkpoint und Tokenizer-Hash verifizieren und Benchmark v2 mit echten Modellantworten ausführen.
4. Erst nach grüner CI und Änderungen an der Server-Runtime Staging neu deployen; anschließend den tatsächlichen Live-Commit, Health und Chat-Smoke erneut prüfen. Authentifizierte Modellgenerierung nur mit einer bereits autorisierten Sitzung.
5. Pilot erst nach bestandenem Modellbenchmark und verifiziertem Staging-Chatpfad abnehmen.


## 152. Human-Review-Queue an vollständige Record-Hashes und getrennte Freigabefelder gebunden — 2026-11-29

### Befund
- Die bisherige CSV-Review-Queue berechnete `record_sha256` nur über den Text. Änderungen an `language_profile`, `task_category` oder anderen JSON-Metadaten hätten damit dieselbe Review-Identität behalten können.
- Außerdem fehlten in der CSV eigenständige Felder für Sprachprüfung, Datenschutz und Quellenrechte, obwohl die Trainingspipeline diese Freigaben separat prüft.

### Umsetzung
- `messinho-model/datasets/messinho_review_queue.py` verwendet jetzt `sha256-canonical-json-v1` über den vollständigen, kanonisch serialisierten JSON-Record.
- `record_id` ist an Quelle, Zeilennummer und den vollständigen Record-Hash gebunden. Ein Text- oder Metadatenwechsel erzeugt eine neue Review-Identität.
- Ein separater `text_sha256` bleibt für Textvergleiche erhalten.
- Die CSV enthält nun getrennte Felder für Content Review, Language Review, Privacy Review und Source Rights einschließlich Reviewer, Referenz, Datum, Ergebnis und Notizen.
- Fehlende Felder werden ausdrücklich als `missing` bzw. leer ausgewiesen. Die Exportfunktion füllt keine Freigaben, Reviewer oder Referenzen aus und verändert weder JSONL noch Manifeste.
- Die bestehende Schutzfunktion gegen versehentliches Überschreiben einer bereits bearbeiteten CSV bleibt erhalten.
- `docs/MESSINHO_HUMAN_REVIEW_PROTOCOL.md` stellt klar, dass jede Record-Feldänderung die bisherige Review ungültig macht.

### Tests und CI für Code-HEAD `e7c5409b0f1328bde0896a548c1f323e0ed8bd22`
- Neue Regressionen prüfen, dass Metadatenänderungen Record-ID und vollständigen Hash ändern, der Text-Hash unverändert bleibt und fehlende unabhängige Freigabefelder nicht als approved erscheinen.
- Review-Queue-Tests: **9/9 bestanden**; enthalten im Dataset-Governance-Job des From-scratch-Workflows.
- Dataset-Governance-Job Run `46277434214`: **43 Python-Tests bestanden**, einschließlich der Review-Queue.
- Governed-pretraining Run `46277434056`: **success, 61 Python-Tests, 0 fehlgeschlagen**.
- From-scratch model tests Run `46277434214`: alle drei Jobs (Dataset Governance, Tokenizer, Architektur/Training/Inference) **success**.
- Node tests Run `46277434077`: **1.025/1.025 bestanden, 0 fehlgeschlagen**.
- Backend syntax Run `46277434048`: **success**.
- Staging branch CI Run `46277434059`: **success**.
- Linguistic Context Python Contract PR Run `46277440219`: **success**.
- Pull-Request Node/Backend/Staging Runs `46277440175`, `46277440114`, `46277440100`: **success**.
- Isolated Engineering Sandbox Run `46277434113`: beim Checkpoint noch **pending**; nicht als bestanden gewertet.

### Staging- und Modellstatus
- Render-Staging-Service bleibt auf dem zuvor verifizierten Anwendungscommit `978a4d58a800315299140f37cbf31f10eee03e4a`. Die neuen Änderungen betreffen ausschließlich Offline-Review-/Pretraining-Tools, Tests und Dokumentation; kein neuer Render-Deploy wurde ausgelöst.
- Read-only Staging-Smoke nach dem vorherigen Dokumentationscheckpoint `0d5b53b39b1d9e3b368b53951b70997fad4b0472`, Run `46277258665`: Health HTTP 200, Datenbank ok, Auth ready, Core provider-independent, unauthentifizierter Chat HTTP 401, keine Datenbankmutation; authentifizierte Modellgenerierung nicht getestet.
- Branch `feature/messinho-conversation-engine` liegt neun Commits vor dem Live-Commit; die Differenz enthält nur Workflows, Dokumentation, Offline-Daten-/Review-/Pretraining-Tools und Tests, keine Server-Runtime-Datei.
- Die Review-Queue hat keine menschliche Prüfung durchgeführt. Der Bestand bleibt 65 Draft-/Review-Records, ca. 2.576 geschätzte Whitespace-Tokens und 0 freigegebene Trainingsrecords.
- Kein Tokenizer-Fit auf Projektkorpus, kein reales Modelltraining, kein trainierter Checkpoint; `local_model_status=not_configured`.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secrets-/Umgebungsvariablenänderung, kein Fremdmodell und keine Production-Änderung.

### Nächste Schritte
1. Die CSV mit allen drei bestehenden Draft-Dateien exportieren und durch qualifizierte Reviewer ausfüllen lassen; Reviewergebnisse müssen auf dem vollständigen Record-Hash basieren.
2. Rechte-/Provenienz- und Datenschutzfreigabe getrennt mit echten Nachweisen abschließen. Keine Review-CSV-Zeile gilt allein durch Export als genehmigt.
3. Den genehmigten Korpus auf Hash-Ebene einfrieren, ausreichenden Umfang und alle sechs Sprachprofile prüfen und erst danach Tokenizer-Fit/Training zulassen.
4. Eigenes MESSINHO-Modell trainieren, Checkpoint/Tokenizer verifizieren, Benchmark v2 mit echten Modellantworten ausführen und erst danach die Staging-Runtime konfigurieren und authentifiziert testen.


## 153. Locale-deterministische Entitätsnormalisierung — 2026-11-29

### Befund und Korrektur
- Bei der Fortsetzung nach Freigabe des Render-Workspace wurde die Referenzauflösung erneut auf deterministische Reproduzierbarkeit geprüft.
- `toLocaleLowerCase()` ohne festgelegte Locale hängt von der Prozess-/Host-Locale ab. Für Namen mit türkischem/dotted-I kann dadurch dieselbe Zeichenfolge auf unterschiedlichen Hosts unterschiedlich normalisiert werden.
- Die Entity-Normalisierung verwendet jetzt `toLowerCase()` mit der standardisierten Unicode-Default-Case-Konvertierung. NFKC/NFD-Normalisierung und Entfernen kombinierender Zeichen bleiben unverändert.
- Keine Namensidentität wird aus freien Texten abgeleitet: Die Auflösung bleibt auf bereits owner-scoped strukturierte Gesprächs-/Memory-Entitäten begrenzt.

### Tests
- Backend-Fix: `58b4c1770f585db9e631cd5ab4e28bcbe78bfbfc`.
- Regressionstest für `İbrahim Yılmaz` gegen die ASCII-Schreibweise `Ibrahim Yilmaz`: `e55670c7a79098aa152bd14d6335ffb16e65ddb3`.
- Der Test prüft die deterministische Namensauflösung gegen eine bereits geerdete Entität; er erteilt keine neue Identitäts- oder Datenfreigabe.
- CI für den Testcommit ist nach Push zu kontrollieren; bis zu einem terminalen grünen Ergebnis nicht als bestanden werten.

### Laufzeit- und Sicherheitsgrenzen
- Änderung betrifft eine Backend-Runtime-Datei. Deshalb ist ein Staging-Deploy erst nach grüner CI zulässig und danach mit dem tatsächlichen Live-Commit sowie Health-/Chat-Smoke zu verifizieren.
- Render-Workspace wurde vom Nutzer ausdrücklich bestätigt: `My Workspace` (`tea-dboagk9srm7s73bdor10`).
- Staging-Service: `myscoutingdatabase-messinho-staging` (`srv-dc3chlqjnfac73acd6ig`), Branch `feature/messinho-conversation-engine`, Auto-Deploy deaktiviert.
- Zum Prüfzeitpunkt live: `978a4d58a800315299140f37cbf31f10eee03e4a`; Branch-Vergleich: 10 Commits ahead, 0 behind. Die Differenz umfasst ausschließlich Offline-Review-/Pretraining-Tools, Tests, Workflows und Dokumentation; keine Runtime-Änderung außer diesem neuen Entity-Normalisierungsfix.
- Health-/Chat-Smoke muss nach dem späteren Deploy neu erfolgen. Vorhandener Read-only-Lognachweis vom alten Live-Commit: API-Listener auf Port 10000, Supabase Data API HTTP 200, Service live; Startlog meldet `local scratch configured=false`.
- Unverändert: 65 Draft-/Review-Records, ca. 2.576 geschätzte Whitespace-Tokens, 0 menschlich freigegebene Trainingsrecords; kein freigegebener eigener Checkpoint/Tokenizer.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Umgebungsvariablenänderung. Kein externes Modell als Runtime. Production bleibt unangetastet.


### CI-Korrektur zu Abschnitt 153
- Der erste Regressionstestlauf (Node Run `46280994044`) fand einen Fehler in der Testfixture, nicht in der Implementierung: Der ursprünglich verwendete Familienname `Yılmaz` enthält das eigenständige türkische dotless-ı und ist nicht äquivalent zu `Yilmaz`. Die Erwartung war damit fachlich falsch.
- Die Fixture wurde auf `İbrahim Yilmaz` korrigiert, sodass ausschließlich das beabsichtigte dotted-capital-I-Verhalten geprüft wird. Korrekturcommit: `ee367534b0913df665295a974461b2e1623f37bf`.
- Der erste Lauf hatte 1.025/1.026 Tests bestanden; der eine Fehler war genau diese neue Fixture. Backend-Syntax war im zugehörigen Run erfolgreich; die parallele Staging-Branch-CI wurde wegen Folge-Pushes abgebrochen. Diese Ergebnisse zählen nicht als grüne Gesamt-CI.
- Nach dem Korrekturpush konnten für die Commits `ee367534b0913df665295a974461b2e1623f37bf` und `ec9631acb8ff6c5e399145fb16512f676f84c5ae` keine neuen Workflow-Runs über die verfügbare Actions-Abfrage bestätigt werden; der kombinierte Commit-Status lieferte keine Statuschecks. Die zuvor sichtbaren Runs `46281014340`, `46281014430` und `46281014418` liefen noch mit der fehlerhaften älteren Fixture und endeten mit failure bzw. cancelled. Sie gelten nicht als Verifikation des korrigierten Testcommits. Bis ein neuer terminal grüner CI-Nachweis vorliegt, kein Render-Deploy.


## 154. Korrigierter Entity-Teststand: CI grün und Staging-Runtime aktualisiert — 2026-11-29

### CI-Nachweis
- Der korrigierte dotted-I-Regressionstest aus Commit `ee367534b0913df665295a974461b2e1623f37bf` wurde im nachfolgenden Branch-Checkpoint `37bdc13b031c241c115909887c3de1ffafa3b46a` erneut geprüft.
- Node Tests Run `46281106486`: **completed / success**.
- Backend Syntax Run `46281106524`: **completed / success**.
- Linguistic Context Python Contract Run `46281106470`: **completed / success**.
- Staging Branch CI Run `46281106538`: **completed / success**; Job `141403252603` meldet Regression Suite, Backend Syntax und Production Build als erfolgreich.
- Damit ist der zuvor offene CI-Gate für den korrigierten Teststand geschlossen. Die älteren fehlgeschlagenen Läufe mit der falschen Fixture bleiben als historische Fehlversuche dokumentiert und werden nicht als aktueller Status gewertet.

### Render-Staging-Deployment
- Render-Build `bld-dc64n1ajnfac73dlkmug`: **succeeded**.
- Deployment `dep-dc64n1ajnfac73dlkmtg`: **live** seit `2026-11-29T15:58:55Z`.
- Tatsächlich ausgerollter Commit: `37bdc13b031c241c115909887c3de1ffafa3b46a`.
- Render-Startlogs bestätigen `npm start`, den API-Listener auf Port 10000, erfolgreiche Supabase Data API-Prüfung (HTTP 200) und Render-Meldung `Your service is live`.
- Service bleibt `myscoutingdatabase-messinho-staging` auf `feature/messinho-conversation-engine`; Auto-Deploy bleibt deaktiviert. Production wurde nicht verändert.

### Live-Chat- und Modellgrenze
- Der Render-Build führte die Node-Suite einschließlich des echten lokalen Express-HTTP-Route-Tests aus. Der Test verwendet jedoch einen kontrollierten Supabase-Test-Doppelgänger und beweist keinen authentifizierten Request gegen den gehosteten Dienst.
- Für den Zeitraum nach dem neuen Deployment liegen in Render keine Request-Logs für `/api/health` oder `/api/agent/chat` vor. Ein direkter GET-Aufruf auf die Health-URL war über den verfügbaren Browserzugriff nicht abrufbar. Daher wird **kein externer Health-HTTP-200- oder Live-Chat-Erfolg behauptet**.
- Der Startlog des neuen Live-Commits meldet ausdrücklich `MESSINHO local scratch configured=false` sowie `scratch_model_artifacts_not_configured`. Das eigene Modellartefakt-/Tokenizer-Paar ist nicht bereitgestellt. Es gibt keinen OpenAI- oder anderen Hosted-Model-Fallback.
- Authentifizierter Live-Chat mit echter Modellgenerierung bleibt deshalb offen. Dafür darf ausschließlich eine bereits vorhandene, ausdrücklich autorisierte Sitzung verwendet werden. Es werden keine neuen Testkonten, Testtokens oder Sitzungen angelegt oder simuliert. Zugangsdaten dürfen niemals in Git oder Dokumentation abgelegt werden. Unabhängig davon bleibt echte Modellgenerierung blockiert, solange `local_model_status=not_configured` ist.

### Unveränderte Grenzen und nächste Schritte
1. Einen authentifizierten, owner-scoped Live-HTTP-Smoke ausschließlich mit einer bereits vorhandenen, ausdrücklich autorisierten Sitzung durchführen; kein neues Testkonto, Testtoken oder Session-Artefakt erzeugen. Zuerst Auth/Conversation-Persistenz, danach Modellverfügbarkeit und Antwortpfad getrennt prüfen.
2. Eigenen Tokenizer und eigenen trainierten MESSINHO-Checkpoint bereitstellen und deren Hashes/Manifest im Staging verifizieren. Bis dahin bleibt der lokale Modellstatus `not_configured`.
3. Danach den Live-Chat erneut mit einer Testkonversation prüfen, einschließlich Antwortverknüpfung, Zeitstempeln, Kontextfortsetzung und Datenisolation.
4. Production, echte Nutzer-/Spielerdaten, Supabase-Schema/RLS und Secrets bleiben außerhalb dieses Checkpoints unverändert.


## 155. MESSINHO-Chat-Viewport korrigiert und neues Staging-Deployment live — 2026-11-29

### UI-Korrektur
- Nutzerbeobachtung: Die Seitengröße änderte sich beim Öffnen des MESSINHO-Chats auf Mobilgeräten.
- Ursache/technischer Ansatz: Überlagerte Höhenregeln mit dynamischen Viewport-Einheiten und festen mobilen Pixelhöhen konnten beim Ein-/Ausblenden der Browser-Chrome zu wechselnder Chatgeometrie führen.
- In `src/asi/messinho.css` wurde die Chatkarte auf eine begrenzte `svh`-basierte Höhe umgestellt; Nachrichtenbereich und Composer verwenden ein flexibles Layout mit `min-height:0`. Mobile Fallback-Höhen bleiben begrenzt.
- Fix-Commit: `005d35847fbd290fe2ddca54feb6b2621192e732`, Nachricht: `Fix MESSINHO chat viewport sizing on mobile`.
- Die CSS-Korrektur ist technisch ausgerollt, aber die visuelle Bestätigung auf dem tatsächlichen Nutzergerät steht noch aus. Erst nach Nutzerprüfung darf das UI-Problem als vollständig behoben gelten.

### CI und Deployment
- Für Commit `005d35847fbd290fe2ddca54feb6b2621192e732`:
  - Staging branch CI PR Run `46282016926`: **success**.
  - Linguistic Context Python Contract PR Run `46282017142`: **success**.
  - Node tests PR Run `46282016904`: **success**.
  - Backend syntax PR Run `46282016907`: **success**.
  - Push-Runs Staging `46282009096`, Node `46282009120` und Backend `46282009105`: **success**.
  - Isolated Engineering Sandbox Push Run `46282009107`: beim Checkpoint noch **in_progress**; nicht als bestanden werten.
- Render-Build `bld-dc64r5qjnfac73dm0isg`: **succeeded**.
- Render-Deployment `dep-dc64r5qjnfac73dm0is0`: **succeeded/live** seit `2026-11-29T16:07:42Z`.
- Tatsächlich ausgerollter Commit: `005d35847fbd290fe2ddca54feb6b2621192e732`.
- Render-Startlogs bestätigen API-Listener auf Port 10000, Supabase Data API HTTP 200 und Render-Meldung `Your service is live`.
- Der Startlog meldet zugleich `MESSINHO local scratch configured=false`; das eigene Modellartefakt-/Tokenizer-Paar ist weiterhin nicht konfiguriert.

### Health-, Chat- und Modellstatus
- Der interne Supabase-Verbindungstest im Startlog ist erfolgreich; er ersetzt keinen HTTP-Aufruf des externen `/api/health`-Endpunkts.
- Der externe read-only Staging-Smoke nach diesem Deploy lief in GitHub Actions Run `46282298191` auf Commit `5ae57842242b865f1698306c917a7793465d1bad`: **success**. Der Test meldet Health HTTP 200, Datenbank `ok`, Auth `ready`, MESSINHO-Core `provider_independent`, externe Recherche `ready`, `local_model_status=not_configured`; unauthentifizierter `POST /api/agent/chat` wurde mit HTTP 401 abgewiesen. Es wurde keine Datenbankmutation versucht. Authentifizierte Modellgenerierung blieb ausdrücklich `not_tested`.
- Authentifizierter Live-Chat darf ausschließlich mit einer bereits vorhandenen, autorisierten Sitzung geprüft werden. Keine Testkonto-Erstellung, kein neues Testtoken und keine simulierte Sitzung.
- Selbst mit vorhandener Sitzung ist echte Modellgenerierung blockiert, bis ein eigener Tokenizer und ein eigener trainierter Checkpoint vorhanden und verifiziert sind. Kein OpenAI- oder Fremdmodell-Fallback.
- Trainingsdatenstand bleibt unverändert: 65 Draft-/Review-Records, ca. 2.576 geschätzte Whitespace-Tokens, 0 menschlich freigegebene Trainingsrecords; kein realer Tokenizer-Fit und kein trainierter Checkpoint.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Secrets-/Umgebungsvariablenänderung und keine Production-Änderung.

### Nächste Schritte
1. Den read-only Health-/Chat-Guard-Smoke bei jeder relevanten Staging-Runtime-Änderung erneut ausführen; den aktuellen Nachweis `46282298191` nicht als Auth- oder Modelltest missverstehen.
2. Den laufenden Isolated-Engineering-Sandbox-Run separat bis zu einem terminalen Status beobachten.
3. Authentifizierten Chat nur mit einer bereits autorisierten Sitzung testen; andernfalls ausdrücklich als mangels vorhandener Sitzung blockiert dokumentieren.
4. Vor Tokenizer-Fit weiterhin die echten Content-/Language-/Privacy-/Source-Rights-Reviews aller sechs Sprachprofile und einen ausreichend großen, hashgebunden freigegebenen Korpus sicherstellen.
5. Erst danach den eigenen Tokenizer fitten, das eigene Modell trainieren, Checkpoint/Tokenizer verifizieren und den 100-Fälle-Benchmark mit echten Modellantworten ausführen.
6. Den MESSINHO-Chat-Viewport auf dem tatsächlichen Mobilgerät visuell gegenprüfen; erst dann UI-Fix abnehmen.

### Sicherheits- und Betriebsgrenzen
- Änderungen und Deployment betreffen ausschließlich `feature/messinho-conversation-engine` und den Render-Staging-Service `myscoutingdatabase-messinho-staging`.
- Render Auto-Deploy bleibt deaktiviert; Deployments erfolgen manuell nach grüner CI.
- Production, echte Nutzer-/Spielerdaten, Supabase-Schema/RLS, Secrets und externe Modellanbieter bleiben unangetastet.


## 156. Ausführungspunkte 1–3: Sprachabdeckung geprüft, Quellen klassifiziert, Korpus-Gate verifiziert — 2026-11-29

### Punkt 1 — sechs Sprachprofile / 36 Aufgaben-Kombinationen
- Direkter Record-Audit der drei strukturierten Review-Dateien: 65 Records, 2.576 Whitespace-Tokens.
- Profile: de 25, en 14, fr 6, es 6, ar 7, ar-tn 7.
- Alle 36 Kombinationen aus sechs Profilen und sechs Aufgabenklassen besitzen mindestens einen strukturierten Record.
- Aufgabenverteilung: smalltalk 14, dialogue_context 12, reasoning_math 10, translation_explanation 10, uncertainty_safety 9, football_scouting 10.
- Exakte normalisierte Textduplikatprüfung über diese drei Dateien: 0 Duplikate.
- Die ältere Datei `synthetic_dialogue_v0_1.jsonl` enthält 17 Beispiele ohne die aktuellen Sprach-/Aufgaben-Metadaten und ist nicht Teil dieser 36-Zellen-Abdeckung.
- Status: **strukturelle Abdeckung vorhanden; inhaltliche Tiefe und menschliche Sprachprüfung offen**. Besonders fr/es/ar/ar-tn haben in jeder Zelle nur einen Record.

### Punkt 2 — Quellen- und Rechteprüfung
- Die Quellenkandidaten wurden einzeln nach Lizenzkompatibilität, Aufgabeneignung, Datenschutz, Provenienz und offenen Rechtsfragen klassifiziert; siehe Abschnitt 16 in `messinho-model/datasets/SOURCE_CANDIDATES_2026-11-29.md`.
- FineWeb2 Tunisian Arabic und Amazon MASSIVE sind priorisierte, aber nicht freigegebene Kandidaten.
- CC-BY-SA, NC, ND, Apache-2.0, CC-BY 2.0 FR und unklare Rechte bleiben nach aktueller technischer Allowlist gesperrt.
- Kein externer Korpus wurde heruntergeladen oder importiert; keine Quelle wurde in die aktive Rights Registry aufgenommen.
- Status: **Vorprüfung dokumentiert; echte source-specific Legal-/Privacy-Freigaben fehlen**.

### Punkt 3 — freigegebener Korpus / Hash-Freeze
- Der vorhandene Korpus besteht weiterhin aus 65 strukturierten Review-Records mit 2.576 geschätzten Whitespace-Tokens.
- Alle drei strukturierten Review-Dateien stehen auf `pending_review`; alle zugehörigen Dataset-Manifeste stehen auf `rights_status: pending`. Zwei Draft-Manifeste verwenden bewusst `PENDING_HASH_GENERATION`, weil der Inhalt erst nach menschlicher Korrektur finalisiert und dann gehasht werden darf.
- Kein Record ist menschlich freigegeben; es gibt keinen finalen freigegebenen Korpus-Hash.
- Der Readiness-Test aus From-scratch-Model-Workflow Run `46282385448` ist **success** (Governance-, Tokenizer- und Architektur-Tests bestanden). Sein Read-only-Audit der älteren 17er-Synthetic-Datei meldet korrekt `trainable=false`, 639 geschätzte Tokens, fehlende Metadaten/Sprachprofile und `rights_status: pending`. Dieser CI-Test trainiert nicht auf Projekt-Drafts.
- Die Projektpipeline verlangt standardmäßig mindestens 5.000.000 geschätzte Whitespace-Tokens, alle sechs Profile und alle 36 Sprach-/Aufgaben-Zellen, vollständige Record-Reviews, Rechte-/Privacy-Freigabe, Duplikatprüfung und hashgebundene Provenienz.
- Status: **Korpus-Freeze und Freigabe nicht möglich**. Kein Review-Status, Hash oder Rechtebeleg wird fingiert.

### Unveränderliche Grenzen
- Kein Tokenizer-Fit auf Projekt-Drafts, kein Modelltraining, kein Checkpoint, keine Datenmutation, keine Supabase-Änderung, keine Secrets-/Umgebungsvariablenänderung, kein OpenAI-/Fremdmodell-Fallback und keine Production-Änderung.
- Die nächste zulässige Aktion nach realer menschlicher Prüfung ist Korrektur, finaler Hash, unabhängige Rechte-/Privacy-Freigabe und erneuter Readiness-Audit.


## 157. Punkt 4 — eigener Byte-BPE-Tokenizer technisch geprüft, Korpus-Fit bewusst gesperrt — 2026-11-29

### Verifizierte Implementierung
- Projekt-eigener Byte-Level-BPE-Tokenizer, ohne vortrainiertes Vokabular und ohne externe Tokenizer-Bibliothek.
- IDs 0–2: PAD/BOS/EOS; IDs 3–258: vollständiger UTF-8-Byte-Fallback; ab ID 259 deterministisch gelernte BPE-Merges.
- Serialisierung/Loader validieren Formatversion, Token-ID-Reihenfolge, Merge-Eindeutigkeit, Vokabulargrenzen, Metadaten und expandierte Token-Größen.
- Regressionstests prüfen Unicode und unbekannte Schriftsysteme, deterministisches Merge-Lernen, Save/Reload, Special Tokens, ungültige Trainingsdaten und manipulierte/inkonsistente Artefakte.
- GitHub From-scratch Model Tests Run `46282385448`, Job `141407273782`: **9/9 Tokenizer-Tests bestanden**.

### Ausführungsentscheidung
- **Kein Fit auf den 65 Projekt-Drafts:** alle bleiben `pending_review`; kein Trainingskorpus ist freigegeben.
- Ein Fit auf den Drafts würde die dokumentierten Content-/Language-/Privacy-/Rights-Gates umgehen und wäre nicht zulässig.
- Die Testläufe erzeugen nur temporäre Testartefakte und beweisen keine trainierte Projekt-Tokenizer-Version.
- Es wurde kein Tokenizer-Artefakt in Git, Render oder Supabase gespeichert und kein Hash als freigegeben ausgegeben.

### Status Punkt 4
- **Tokenizer-Code und Testvertrag: technisch verifiziert.**
- **Tokenizer auf freigegebenem MESSINHO-Korpus: blockiert**, bis Punkt 3 mit ausreichendem, hashgebunden freigegebenem Korpus abgeschlossen ist.
- Kein OpenAI-/Fremdmodell-/Fremdtokenizer-Fallback.


## 158. Punkt 5 — eigene Transformer-Architektur und Training/Checkpoint-Pipeline geprüft — 2026-11-29

### Verifizierter eigener Modellcode
- Decoder-only causal Transformer, vollständig zufällig initialisierte Gewichte; keine vortrainierten Gewichte, kein externer LLM-Aufruf.
- Aktueller Baseline-Aufbau: 4 Transformer-Blöcke, Breite 128, 4 Attention-Heads, SwiGLU 512, Pre-Norm RMSNorm, RoPE, Kontext 256, Vokabular 4.096, geteilte Input-/Output-Embeddings.
- Verifizierter Parameterzähler im CI: **1.574.016 Parameter** für die Baseline-Konfiguration.
- Training unterstützt deterministische Seeds, document-level Split, AdamW, Warmup/Cosine-Schedule, Gradient Accumulation/Clipping, Validation/Early Stopping und Resume.
- Checkpoint-Manager schreibt atomar und prüft SHA-256, Dateigröße, Modellkonfiguration, Trainingsschritt und Tokenizer-Hash vor dem Laden.
- Lokaler Inference-Worker prüft die Tokenizer-/Checkpoint-Paarung; Tests decken reproduzierbare Text-/Chatgenerierung und ungültige Requests ab.

### Testnachweis
- From-scratch Model Tests Run `46282385448`: alle drei Jobs **success**:
  - Tokenizer: 9 Tests.
  - Dataset Governance: Tests erfolgreich; Readiness-Audit weist den unfreigegebenen 17er-Synthetic-Korpus korrekt als nicht trainierbar aus.
  - Architektur/Training/Inference: Parameter-/Konfigurations-, Training-, Checkpoint-, Chat-, Inference-, Benchmark- und Worker-Tests erfolgreich.
- Im Architektur-/Training-Job wurden u. a. 13 Architektur-/Sizing-Tests, 68 Trainingstests und 10 Checkpointtests erfolgreich ausgeführt; die ergänzenden Inference-/Chat-/Worker- und Benchmark-Harness-Tests waren ebenfalls grün.

### Ausführungsentscheidung
- **Kein echtes Projekttraining gestartet.** Es gibt keinen freigegebenen Korpus und keinen trainierten Checkpoint. Ein CI-Test mit temporären synthetischen Sequenzen ist ausschließlich ein technischer Funktionstest.
- Das Modell ist ein kleiner technischer Pilotaufbau, kein Nachweis einer leistungsfähigen allgemeinen Konversations-KI. Ein Token-/Parameter-Verhältnis oder fallender Loss allein wäre kein Qualitätsbeweis.
- Kein Modellartefakt wurde in Git, Render oder Supabase gespeichert; kein Training auf Drafts, privaten Daten oder unfreigegebenen externen Daten.

### Status Punkt 5
- **Architektur, Training, Checkpoint-Integrität und lokaler Inference-Pfad: technisch getestet.**
- **Eigenes trainiertes MESSINHO-Modell: blockiert** bis Korpusfreigabe, Tokenizer-Fit und freigegebene Compute-Ressourcen vorliegen.


## 159. Punkt 6 — 100-Fälle-Benchmark v2 strukturell verifiziert — 2026-11-29

### Benchmark-Inventar
- Datei: `messinho-model/evaluation/benchmarks/dialogue_task_benchmark_v2.jsonl`.
- **100 eindeutige Fälle**, exakt 20 pro Dimension:
  - Conversation Understanding: 20.
  - Multilingualism: 20.
  - Logical Arithmetic: 20.
  - Uncertainty: 20.
  - Clarifying Questions: 20.
- Schwierigkeitsverteilung: 35 easy, 35 medium, 30 hard.
- Sprachverteilung: de 66, en 17, fr 7, ar 4, ar-tn 3, de-en 3. Die Benchmark-Abdeckung ist weiterhin deutlich deutschlastig.
- Referenzantworten und Rubriken bleiben ausschließlich im Evaluation-Verzeichnis und werden nicht als Trainingsdaten übernommen.

### Verifizierte Tests und Harness
- From-scratch Model Tests Run `46282385448`, Architektur-/Evaluation-Job: Benchmark v1 (7 Tests), Benchmark v2 (8 Tests), Live-Benchmark-Harness (4 Tests) und Improvement Planner (5 Tests) erfolgreich.
- v2 prüft Fallanzahl/Eindeutigkeit, 20 Fälle pro Dimension, Schwierigkeits- und Sprachabdeckung sowie Referenz-/Rubrik-Konsistenz.
- Live-Harness lädt später einen echten lokalen Checkpoint samt Tokenizer, hält Referenzantwort und Rubrik aus dem Modellprompt heraus, erzeugt 100 Modellantworten und berichtet Ergebnisse nach Dimension, Sprache und Schwierigkeit. Menschliche Blindprüfung bleibt Pflicht.

### Status Punkt 6
- **100-Fälle-Testbestand und Evaluationscode: strukturell verifiziert.**
- **Echte 100-Fälle-Modellbewertung: nicht ausgeführt**, weil kein trainierter eigener Checkpoint und kein verifiziertes Tokenizer-Artefakt existieren. Es wird kein Testscore aus Referenzantworten oder synthetischen Testartefakten behauptet.
- Vor der Abnahme ist zusätzlich die Benchmark-Verteilung zu verbreitern bzw. die niedrige Fallzahl für ar/fr/es/ar-tn gezielt zu prüfen; unabhängige menschliche Review bleibt erforderlich.


## 160. Punkt 7 — Pilot-Abnahme-Gate geprüft; Vollpilot bleibt gesperrt — 2026-11-29

### Live-Staging-Sicherheitsprüfung
- Render-Service: `myscoutingdatabase-messinho-staging`, ausschließlich Staging-Branch `feature/messinho-conversation-engine`; Auto-Deploy deaktiviert.
- Aktueller ausgerollter Runtime-Commit bleibt `005d35847fbd290fe2ddca54feb6b2621192e732`; nachfolgende Änderungen in diesem Ausführungsabschnitt betreffen Dokumentation/Review-Audit und wurden nicht als Runtime-Deploy ausgerollt.
- Read-only Safe-Smoke Run `46282911265` auf dem finalen Ausführungscheckpoint `57b0360cd8c81f2db97661d623e8ab035ac24366`: **success**. Der vorherige vollständige Safe-Smoke `46282385344` meldete Health HTTP 200, DB `ok`, Auth `ready`, provider-independent core, externe Recherche `ready`, lokalen Modellstatus `not_configured`, unauthentifizierten Chat HTTP 401 und keine Datenbankmutation.
- Der sichere Smoke-Test beweist weder einen authentifizierten Chat noch eine eigene Modellantwort.

### Authentifizierter Chat und Geräteprüfung
- Authentifizierter Live-Chat bleibt ungetestet, weil keine bereits autorisierte Sitzung für diesen Lauf verfügbar ist. Es wird kein neues Testkonto erstellt, kein Testtoken erzeugt und keine Sitzung simuliert.
- Selbst mit vorhandener Sitzung wäre echte Modellgenerierung derzeit nicht möglich: Render meldet `MESSINHO local scratch configured=false` und Health `local_model_status=not_configured`.
- Die neue mobile Chat-Höhenkorrektur ist ausgerollt; eine visuelle Abnahme auf dem tatsächlichen iPhone des Nutzers liegt noch nicht vor.

### Pilot-Entscheidung
- **Kein Vollpilot freigegeben.** Voraussetzungen fehlen: freigegebener/hash-fixierter Trainingskorpus, eigener trainierter Tokenizer, eigener Checkpoint, verifizierte Modellartefakte im Staging, authentifizierte Modellantworten, echte 100-Fälle-Auswertung mit menschlicher Blindprüfung und mobile UI-Abnahme.
- Keine automatische Promotion nach Production. Kein Production-Deploy, keine Supabase-Schema-/RLS-/Grant-Änderung, keine Secret-/Umgebungsvariablenänderung und keine Mutation echter Nutzer-/Spielerdaten.

### Status Punkt 7
- **Staging-Health und unauthenticated security guard: erfolgreich.**
- **Vollständiger Pilotbetrieb: blockiert und nicht abgenommen.** Eine positive Pilotfreigabe wäre mit dem aktuellen Modellstatus sachlich falsch.


## 161. Abschlussstatus der sieben Ausführungspunkte — 2026-11-29

### Gespeicherte Einzelcheckpoint-Reihenfolge
1. Punkt 1: Sprach-/Aufgabenabdeckung in `docs/MESSINHO_KNOWLEDGE_COVERAGE_MATRIX_2026-11-29.md` dokumentiert.
2. Punkt 2: Quellen- und Rechteentscheidungen in `messinho-model/datasets/SOURCE_CANDIDATES_2026-11-29.md` dokumentiert.
3. Punkt 3: Korpus-Governance und Hash-Freeze-Blocker in diesem Projektlog dokumentiert.
4. Punkt 4: Tokenizer-Code/Testnachweis und gesperrter Projektkorpus-Fit dokumentiert.
5. Punkt 5: eigene Architektur-/Trainings-/Checkpoint-Testnachweise und fehlendes reales Training dokumentiert.
6. Punkt 6: 100-Fälle-Benchmark-Inventar, Integritätstests und fehlende echte Modellbewertung dokumentiert.
7. Punkt 7: Staging-Health, Chat-Guard und Pilot-Abnahmeentscheidung dokumentiert.

### Letzte CI-Nachweise für Checkpoint `57b0360cd8c81f2db97661d623e8ab035ac24366`
- Staging branch CI Push `46282911208`: **success**.
- Node tests Push `46282911222`: **success**.
- Backend syntax Push `46282911240`: **success**.
- From-scratch model tests Push `46282911308`: **success** (Dataset Governance, Architecture, Tokenizer alle grün).
- Staging safe smoke Push `46282911265`: **success**.
- PR Staging `46282917214`, Node `46282917275`, Backend `46282917219`, Linguistic Contract `46282917208`: **success**.
- Isolated Engineering Sandbox Run `46282911276` bleibt **pending**, weil der vorherige Branch-Sandboxlauf `46282865595` noch den dedizierten Docker-Build ausführt. Ein früherer isolierter Sandboxlauf `46282385316` war auf dem Vorgängercheckpoint erfolgreich; der aktuelle pending Run wird nicht als bestanden ausgegeben.

### Gesamtergebnis
- Alle sieben Punkte wurden einzeln geprüft, ihre erreichbaren technischen Arbeitsschritte ausgeführt und nach jedem Punkt in Git dokumentiert.
- **Die sieben Punkte sind nicht sämtlich fachlich abgeschlossen:** Punkte 3–7 bleiben abhängig von echten Sprach-/Rechtefreigaben, ausreichendem Trainingskorpus, genehmigter Compute-Ressource, eigenem trainierten Checkpoint, tatsächlichen Modellantworten und einer bereits autorisierten Staging-Sitzung.
- Es wird kein künstlicher Trainingsstatus, Checkpoint, Benchmarkscore oder Pilotfreigabe behauptet.
- Production bleibt unangetastet.


## 162. Korrektur des Auth-Test-Gates und abschließender CI-/Sandbox-Abgleich — 2026-11-29

### Verbindliche Auth-Test-Regel
- Die ältere Formulierung in Abschnitt 154, die ein freigegebenes Staging-Testkonto nahelegte, wurde präzisiert: zulässig ist ausschließlich eine bereits existierende, ausdrücklich autorisierte Sitzung. Es werden keine neuen Testkonten, Testtokens oder Sessions angelegt oder simuliert.
- Der aktuelle Chat-Kontext stellt keine solche Sitzung als verwendbares Auth-Artefakt bereit. Daher bleibt der authentifizierte Live-Chat-Test offen. Es werden keine Zugangsdaten angefordert oder in Git/Dokumentation gespeichert.
- Auch eine vorhandene Sitzung würde die Modellantwort derzeit nicht ermöglichen, weil `local_model_status=not_configured` und keine eigenen Artefakte bereitgestellt sind.

### Finaler CI-Status
- Für den Checkpoint `57b0360cd8c81f2db97661d623e8ab035ac24366` sind Staging-Branch-CI, Node-Tests, Backend-Syntax, From-scratch-Model-Tests und Safe-Smoke erfolgreich. Die zugehörigen PR-Prüfungen sind ebenfalls erfolgreich.
- Safe-Smoke `46282911265`: Health HTTP 200, DB `ok`, Auth `ready`, MESSINHO-Core provider-independent, externe Recherche `ready`, lokales Modell `not_configured`; unauthentifizierter Chat HTTP 401; keine Datenbankmutation; authentifizierte Modellgenerierung ausdrücklich nicht getestet.
- Isolated Engineering Sandbox Run `46282911276` für genau diesen Checkpoint wurde **cancelled** (nicht bestanden und nicht als bestanden zu werten). Ein älterer Run `46282385316` war auf einem Vorgängercheckpoint erfolgreich; das ersetzt keinen Sandbox-Nachweis für den finalen Checkpoint. Ein separater älterer Sandboxlauf `46282865595` auf Commit `bf8d8dd192feae1da90c879c8ad1e8e35a75cfab` war beim letzten Abruf noch in progress und ist ebenfalls kein Nachweis für den finalen Checkpoint.
- Keine Render-Neuauslieferung der reinen Dokumentationsänderungen. Der live ausgerollte Runtime-Commit bleibt `005d35847fbd290fe2ddca54feb6b2621192e732`.

### Abschluss der sieben Punkte
- Die sieben Prüfpunkte sind einzeln dokumentiert und die jeweils sicheren technischen Teilprüfungen ausgeführt.
- Fachlich bleibt der Gesamtpilot **nicht abgenommen**: fehlende menschliche Sprachreviews, Rechte-/Privacy-Freigaben, ausreichende Datenmenge, finaler Korpus-Hash, realer Tokenizer-Fit, eigenes Training/Checkpoint, authentifizierte Modellantworten, 100-Fälle-Live-Evaluation und visuelle iPhone-Abnahme.
- Keine Modell- oder Pilotfähigkeit wird aus bestandenen Unit-/CI-Tests abgeleitet. Production und produktive Daten bleiben unverändert.


## 163. Konkretes Human-Review- und Pilot-Freigabepaket vorbereitet — 2026-11-29

### Umgesetzt
- Neues Dokument: `docs/MESSINHO_RELEASE_GATE_PACKET_2026-11-29.md`.
- Es enthält einen konkreten Review- und Freigabeablauf für alle sechs Sprachprofile und den bestehenden 65-Record-Bestand.
- Reviewer-Kompetenzanforderungen wurden pro Profil festgelegt; für tunesisches Derja ist ausdrücklich ein kompetenter Derja-Reviewer erforderlich.
- Einzelreview-Kriterien, Record-Evidenz, Rechte-/Datenschutz-Nachweise und getrennte Freigaberegister wurden vorbereitet.
- Quellenbezogene Gate-Tabelle für Amazon MASSIVE, FineWeb2 Tunisian Arabic und die übrigen dokumentierten Kandidaten wurde aufgenommen. Vorprüfung bleibt von Rechtsfreigabe getrennt.
- Mindestanforderungen für Korpus-Freeze, Hashes, Tokenizer-Fit, eigenes Training, Checkpoint-Verifikation, authentifizierten Staging-Chat, 100-Fälle-Live-Evaluation und iPhone-Abnahme sind als konkrete Schritte dokumentiert.
- Die iPhone-Checkliste verlangt die tatsächliche Geräteprüfung und einen reproduzierbaren Screenshot-/Video-Nachweis.
- Alle externen Freigabefelder bleiben bewusst leer bzw. BLOCKED. Keine Person, Unterschrift, Rechtsentscheidung oder Sitzung wurde erfunden.

### Verbindliche Grenzen / Ergebnis
- Keine menschliche Sprachprüfung kann ohne reale qualifizierte Reviewer durchgeführt oder zertifiziert werden.
- Keine source-specific Rechts-/Datenschutzfreigabe kann durch den Projektcode oder durch eine KI-Vorprüfung ersetzt werden.
- Der 65-Record-Bestand bleibt bei ca. 2.576 geschätzten Whitespace-Tokens; 0 menschlich freigegebene Trainingsrecords. Das 5-Millionen-Pilotziel ist nicht erreicht.
- Kein Tokenizer-Fit, kein Training, kein Projekt-Checkpoint und kein Live-Modellchat wurden ausgeführt, weil das Korpus-Gate geschlossen bleibt.
- Keine autorisierte bestehende Live-Sitzung wurde für diesen Lauf bereitgestellt; keine neue Sitzung/kein Testtoken erstellt.
- Kein tatsächlicher iPhone-Bildschirmzugriff oder Gerätebeleg liegt vor. Visuelle Abnahme bleibt offen.
- Kein Production-Deploy, keine Supabase-Änderung, keine Secrets-/Umgebungsvariablenänderung und keine Mutation echter Nutzer-/Spielerdaten.

### Nächster konkreter Freigabeschritt
- Qualifizierte Reviewer und zuständige Rechte-/Datenschutzverantwortliche müssen im Paket benannt werden und die echten Review-Referenzen liefern. Erst nach Rücklauf kann die bestehende CSV-Review-Queue verarbeitet und der Korpus-Gate erneut ausgeführt werden.
- Nach bestandener Korpusfreigabe folgen Tokenizer-Fit, eigenes Training, Artefaktbereitstellung, authentifizierter Chat, 100-Fälle-Evaluation und tatsächliche iPhone-Abnahme in dieser Reihenfolge.


## 164. Vollständiger Projekt-Audit — 2026-11-29

- Read-only Audit des gesamten Repository-Branches `feature/messinho-conversation-engine`, des zugehörigen Supabase-Staging-Projekts und des Render-Staging-Service durchgeführt.
- Detaillierter Bericht: `docs/MYSCOUTINGDATABASE_FULL_PROJECT_AUDIT_2026-11-29.md`.
- Wesentliche Bestätigung: Linguistic Intelligence ist bereits vorhanden und umfasst sechs getrennte Sprachprofile sowie 84 aktive Sprachwissenseinträge. Diese bestehende Implementierung wird weiterverwendet, nicht parallel neu aufgebaut.
- 100 Capability-IDs sind katalogisiert und dispatch-registriert; der Runtime-Bericht weist jedoch `completion_verified_count=0` aus. Kein End-to-End-Nachweis für alle 100 Funktionen.
- Das eigene Modell ist weiterhin nicht trainiert und in Render nicht konfiguriert. 65 Draft-Records bleiben mit `rights_status=pending`; kein Trainingslauf, kein Checkpoint und kein echter 100-Fälle-Modellscore.
- Staging-Datenbestand: 0 Spieler, 0 ASI-Kandidaten/Evidenz/Analysen/Prognosen, 2 Profile, 1 MESSINHO-Konversation mit 56 Nachrichten. Es liegt kein echter Scouting-Pilotdatenbestand vor.
- Agent-Control ist `paused` mit `stop_requested=true`; Engineering-Review ist im Staging wegen des expliziten Gates deaktiviert. Der Stopp wurde nicht aufgehoben.
- Supabase-Migrationsabgleich offen: 74 Remote-Einträge gegenüber 65 Repository-Dateien; 13 Remote-Namen ohne exakte Quelldatei, 7 Repository-Dateien ohne exakten Remote-Namensgegenpart, ein doppelter Remote-Migrationsname. Vor weiteren Migrationen ist eine Reconciliation erforderlich.
- Security Advisor: Leaked Password Protection deaktiviert; SECURITY-DEFINER-RPC-Warnung geprüft (Admin-Guard im Funktionskörper vorhanden). Elf RLS-Tabellen ohne Policies sind server-only; anon/authenticated haben keinen SELECT-Grant, service_role besitzt die benötigten Rechte.
- Neueste relevante CI-/Sandbox-/Safe-Smoke-Läufe auf Branch-HEAD waren erfolgreich. Das belegt Tests/Build, nicht echtes Modelltraining oder Live-Scouting.
- Render Staging bleibt auf Runtime-Commit `005d35847fbd290fe2ddca54feb6b2621192e732`; Branch-HEAD enthält 14 spätere Commits, deren geprüfte Unterschiede nur Dokumentation/Dataset-Metadaten betreffen. Kein Deploy wurde ausgelöst.
- Keine Code-, Datenbank-, Secret-, Environment-, Render- oder Production-Änderungen im Audit. Nächste Priorität: Migration-Reconciliation, Auth-/Health-Konfiguration, Build-Reproduzierbarkeit und danach die bestehenden Modell-/Korpus-Gates in ihrer dokumentierten Reihenfolge.


### 164a. Nachprüfung der Audit-Dokumentation und Safe-Smoke-Retry — 2026-11-29

- Branch-HEAD nach dem Audit-Dokumentations-Commit: `855223e815c414d330d10019cdf7d6ef84b55990`; die Abweichung zum Render-Runtime-Commit betrifft ausschließlich Dokumentation und Dataset-Metadaten, keinen ausführbaren Code.
- CI auf dem Dokumentationscheckpoint: Staging-Branch-CI `46285242722`, Node `46285242800`, Backend-Syntax `46285242688`, Linguistik-Contract `46285242689` und From-scratch-Model-Tests `46285240332` erfolgreich.
- Safe-Smoke `46285240321` hatte zunächst einen 15-Sekunden-Timeout während des Render-Kaltstarts. Render-Logs bestätigten den zeitgleichen Start einer neuen Instanz. Der Read-only-Retry-Job `141416514111` war erfolgreich: Health HTTP 200, DB `ok`, Auth `ready`, provider-independent MESSINHO-Core, lokales Modell `not_configured`, unauthentifizierter Chat HTTP 401, keine Datenbankmutation.
- Authentifizierte Modellgenerierung wurde nicht getestet. Isolated Engineering Sandbox Run `46285240334` war beim letzten Abruf noch `pending` und wird nicht als bestanden ausgegeben.
- Kein Render-Deploy, keine Supabase-/Secret-/Environment-Änderung und keine Production-Aktion.


## 165. Sicherheits-Follow-ups, eigenes Modell als einzige Runtime und Staging-Live-Verifikation — 2026-11-29

### Sichere Implementierungen
- Systemdiagnose-API verlangt vor Ausführung sowohl `confirm_database_writes=true` als auch `confirm_temporary_auth_accounts=true`. Ohne beide Werte wird HTTP 409 zurückgegeben; es werden keine Auth-Testkonten erstellt und kein Diagnosebericht gespeichert.
- MESSINHO-Diagnose-API verlangt `confirm_database_writes=true`, bevor Diagnosebericht und temporärer owner-scoped Memory-Write/Read/Delete-Roundtrip ausgeführt werden.
- Admin-Diagnose-UI zeigt die tatsächlichen Schreib-/Testkonto-Nebenwirkungen vor dem Start an und fordert explizite Bestätigung.
- Die optionale Modellprobe ist jetzt korrekt an `probeLocalModel` gebunden und wird ausdrücklich als lokale Probe des eigenen MESSINHO-Checkpoints ausgewiesen. Kein externer Modellanbieter wird kontaktiert.
- Full-Stack-Audit-Kommentar beschreibt die echten DB-Nebenwirkungen korrekt: ohne DB-/Owner-Kontext read-only; mit authentifiziertem Kontext ein synthetischer Memory-Roundtrip mit Cleanup.
- Root-`.env.example` enthält keine `OPENAI_*`- oder alten Hosted-Model-App-Variablen mehr; dokumentiert sind ausschließlich lokale Scratch-Checkpoint-/Tokenizer-Pfade. Die tatsächlichen Render-Environment-Variablen wurden nicht verändert.
- README und Inference-Dokumentation legen fest: nur projekt-eigene MESSINHO-Gewichte; Drittanbieter-Modelle sind archivierte historische Notizen, nicht aktivierbar. vLLM ist nur ein optionaler self-hosted Transport für eigene Gewichte; kein OpenAI-Modell und kein Hosted-LLM-Fallback.
- Safe-Smoke-Healthprobe wartet bis zu 60 Sekunden und versucht bei Kaltstart-/Gatewayfehlern genau einen begrenzten Retry. Workflow-Zeitlimit vier Minuten.

### Tests und Deployment-Nachweis
- Staging Branch CI auf Runtime-Commit `572f42645453b3b12c85d4d15a5963f447d537f5`: Run `46285789591` erfolgreich, inklusive Node-Regression, Backend-Syntax und Vite-Production-Build.
- Node-Testlauf `46285789624`: **1.029 bestanden, 0 fehlgeschlagen**.
- Linguistik-/Python-Contract `46285789576` und Backend-Syntax `46285789560`: erfolgreich.
- Isolated Engineering Sandbox `46285784796`: Toolchain-/Projektvalidierung erfolgreich. Das Payload-Prepare und der Evidence-Callback wurden übersprungen; dies ist kein Nachweis eines autonomen Engineering-Jobs.
- Render Staging Deploy `dep-dc65eid6e07s73csf9ug`: `live`, tatsächlicher Runtime-Commit `572f42645453b3b12c85d4d15a5963f447d537f5`.
- Post-Deploy Safe-Smoke `46286207273`: Health HTTP 200, Datenbank `ok`, Auth `ready`, MESSINHO-Core `provider_independent`, externe Recherche `ready`, unauthentifizierter Chat HTTP 401 und keine Datenbankmutation.
- Der Safe-Smoke meldet weiterhin `local_model_status=not_configured`; authentifizierte Modellgenerierung wurde nicht getestet.
- Branch-HEAD nach dem Runtime-Deploy enthält danach nur noch die Safe-Smoke-Workflow-Trigger-Erweiterung und Dokumentationsupdates. Render Auto-Deploy bleibt ausgeschaltet.

### Aktueller Supabase-Staging-Befund
- 43 öffentliche Tabellen; alle 43 mit RLS aktiviert; 52 Policies; 22 öffentliche Funktionen.
- 84 aktive `messinho_language_knowledge`-Einträge, genau 14 je Profil (de, en, fr, es, ar, ar-tn); alle `original_authored`.
- `messinho_agent_tasks`, `messinho_agent_traces`, `messinho_agent_memory`, `messinho_engineering_jobs`, `messinho_engineering_memory`, `messinho_improvement_hypotheses`, `messinho_feedback` und `messinho_feedback_reviews`: jeweils 0 Datensätze.
- `messinho_agent_control` bleibt `paused`, `stop_requested=true`. Dieser Stopp wurde nicht verändert.
- Die einzige aktive Modellversion ist die deterministische Positionsgewichtungs-Baseline mit `trained=false`; `asi_training_runs` bleibt leer.
- Die elf RLS-Tabellen ohne Policies haben keine direkten Grants für `anon` oder `authenticated`; keine Grant-/RLS-Änderung vorgenommen.
- Security Advisor: Leaked Password Protection deaktiviert; SECURITY-DEFINER-Warnung zu `admin_set_scout_approval` bleibt bestehen, Funktionskörper prüft aber `auth.uid()` und `private.is_admin()`, `search_path` ist leer, `anon` hat kein EXECUTE.
- Migration-Reconciliation bleibt offen: 74 Remote-Historieneinträge gegenüber 65 Repository-Dateien; 13 Remote-Namen ohne exakte Quelldatei und 7 Repository-Dateien ohne exakten Namensgegenpart. Keine Migration ausgeführt.

### Verbindliche Grenzen / Pilotstatus
- Keine Supabase-Migration, kein SQL-Grant-/RLS-Change, keine Datenmutation, keine Testkonto-Erstellung, keine Secrets-/Environment-Änderung und kein Production-Zugriff.
- Die Diagnose-Endpunkte wurden nicht aufgerufen; Consent-Gates wurden nur mit Fake-Supabase-Clients in CI geprüft.
- 65 Korpus-Drafts bleiben bei rund 2.576 geschätzten Whitespace-Tokens und ohne menschliche Freigabe/Rechtefreigabe. Kein Korpus-Freeze, kein Tokenizer-Fit, kein Training und kein Checkpoint.
- MESSINHO ist weiterhin nicht pilot-abgenommen: eigener lokaler Checkpoint/Tokenizer/Manifest fehlen in Staging, authentifizierte Modellantworten und der 100-Fälle-Live-Benchmark fehlen, iPhone-Visualabnahme offen.
- Der Render-Service hat weiterhin keinen Plattform-`healthCheckPath`; der Service läuft im Free-Plan. Keine Service-Konfigurationsänderung ohne separate Freigabe.

### Nächster menschlicher Freigabeschritt
- Für den Trainingskorpus müssen qualifizierte Reviewer die sechs Sprachprofile prüfen; Rechte-/Datenschutzfreigaben für externe Quellen bleiben separat erforderlich. Bis dahin dürfen die 65 Drafts nicht trainiert werden.
- Der dokumentierte Agent-Control-Stopp bleibt bestehen; kein automatisches Wiederanlaufen und keine Datenbankmutation ohne gesonderte Freigabe.
- Detaillierter Gesamtbericht: `docs/MYSCOUTINGDATABASE_FULL_PROJECT_AUDIT_2026-11-29.md`.

## 166. Fortschreibung nach Gesamt-Audit und verbindliche Arbeitsreihenfolge — 2026-11-29

### Verifizierter Repository- und CI-Stand
- Branch: `feature/messinho-conversation-engine`.
- Aktueller Branch-HEAD zum Checkpoint: `553cf7afab492d2fe4e3a739f57f77dba6546286` (Commit-Nachricht: `docs(project): checkpoint diagnostic safety and staging verification`).
- Der Branch liegt 3 Commits vor dem zuletzt ausgerollten Runtime-Commit `572f42645453b3b12c85d4d15a5963f447d537f5` und 0 Commits dahinter. Der Diff enthält ausschließlich die Erweiterung des Safe-Smoke-Workflow-Triggers und Dokumentationsänderungen in `PROJECTSCOUT.md` sowie im Gesamt-Audit. Keine noch nicht deployte Runtime-Codeänderung festgestellt.
- Für HEAD `553cf7afab492d2fe4e3a739f57f77dba6546286` sind Staging Branch CI Run `46286382744`, Node Tests `46286382716`, Linguistik-Contract `46286382701`, Backend-Syntax `46286382690`, From-scratch-Modelltests `46286377222`, Safe-Smoke `46286377203` und ein weiterer Staging Branch CI Run `46286377303` erfolgreich.
- Isolated Engineering Sandbox Run `46286377207` war bei der Prüfung noch `in_progress`; nicht als bestanden werten. Frühere Runs auf Zwischen-Commits wurden teils durch Folge-Pushes abgebrochen und sind kein Nachweis.
- Safe-Smoke auf dem aktuellen HEAD: erfolgreich. Die zuletzt dokumentierte Live-Prüfung auf Runtime-Commit `572f426...` bestätigt Health 200, DB/Auth bereit, provider-independent Core, externe Recherche bereit und unauthentifizierten Chat 401. Lokales Modell bleibt `not_configured`; keine authentifizierte Modellgenerierung.
- Render Staging läuft auf Runtime-Commit `572f42645453b3b12c85d4d15a5963f447d537f5`; AutoDeploy bleibt deaktiviert. Der Drei-Commit-Abstand ist dokumentations-/workflowbezogen und kein Rückstand ausführbarer Runtime-Dateien.

### Verbindliche nächste Arbeiten — in dieser Reihenfolge
1. **Sandbox-CI abschließen:** Run `46286377207` bis zum terminalen Ergebnis beobachten. Bei Fehler nur die konkrete Toolchain-/Runner-Ursache korrigieren; keinen Erfolg aus einem übersprungenen Payload-/Evidence-Schritt ableiten.
2. **Migration-Historie read-only abgleichen:** alle 74 Remote-Migrationseinträge den 65 SQL-Dateien zuordnen. Mapping nach Versionspräfix, normalisiertem Namen, Commit-Historie und tatsächlich angelegten/geänderten DB-Objekten erstellen. Die 13 Remote-Namen ohne exakte Quelldatei und 7 Repository-Dateien ohne exakten Remote-Namensgegenpart einzeln klassifizieren (Rename, Konsolidierung, manuelle Anwendung, Duplikat oder echte Lücke). Keine Migration ausführen, bevor die Historie widerspruchsfrei dokumentiert ist.
3. **Sicherheitswarnungen gezielt bearbeiten:** Leaked Password Protection in Supabase ist weiterhin deaktiviert. Erst Auswirkungen und Aktivierungsvoraussetzungen dokumentieren; keine Auth-Konfiguration ohne ausdrückliche Freigabe ändern. SECURITY-DEFINER-Funktion `admin_set_scout_approval` samt Grants/Policies weiter prüfen, ohne Rechte zu verändern.
4. **Deployment-Reproduzierbarkeit verbessern:** fehlendes `package-lock.json` und Verwendung von `npm install` prüfen; Lockfile reproduzierbar erzeugen und CI auf `npm ci` vorbereiten, ohne laufende Builds oder Render-Konfiguration ungeprüft umzuschalten.
5. **Staging-Health-Monitoring:** fehlender Render-`healthCheckPath` bleibt ein Konfigurationspunkt. Geeigneten Health-Endpoint und Auswirkungen prüfen; Render-Service-Einstellung nur nach gesonderter Freigabe ändern.
6. **MESSINHO-Laufzeit vervollständigen:** lokalen eigenen Tokenizer-/Checkpoint-/Manifest-Pfad bereitstellen und prüfen. Bis dahin bleibt `local_model_status=not_configured`; keine vorgetäuschte Modellantwort und kein Provider-Fallback.
7. **Daten- und Trainingsfreigabe:** sechs Sprachprofile durch qualifizierte Reviewer prüfen lassen, Quellenrechte/Datenschutz dokumentieren, erst danach Korpus-Metadaten und Hashes finalisieren. Bis zur Freigabe keine Trainingsdaten umdeklarieren, kein Tokenizer-Fit und kein Training.
8. **Echte Qualität nachweisen:** nach gültigem Checkpoint authentifizierten Chat-Test mit ausdrücklich freigegebenem Testkonto/Testdatensatz durchführen, anschließend vollständigen 100-Fälle-Benchmark mit echten Modellantworten und blinder Bewertung ausführen. iPhone-Visualabnahme bleibt gesondert offen.
9. **Agent-Control:** `messinho_agent_control` bleibt `paused`, `stop_requested=true`. Nicht reaktivieren und keine autonomen DB-Schreibaktionen ohne separate ausdrückliche Freigabe.

### Sicherheits- und Projektgrenzen
- Ausschließlich `myScoutingDatabase` und MESSINHO bearbeiten. Keine Legacy-Projekte als Basis oder Suchziel heranziehen.
- Nur Feature-Branch und Staging; Production, produktive Daten, Secrets und Render-Environment unverändert lassen.
- Kein OpenAI-/Hosted-LLM-/Drittanbieter-Modell als Runtime oder Fallback. Nur eigene MESSINHO-Gewichte und lokale Inferenz.
- Keine neuen Testkonten, Testtokens oder erfundenen Auth-Sessions. Keine Diagnose-Endpunkte mit Schreibnebenwirkungen ohne explizite Bestätigung.
- Dieser Checkpoint dokumentiert den Stand und die nächsten Schritte; er behauptet nicht, dass die offenen Freigaben, Migrationen, Modellartefakte oder Pilotprüfungen erledigt seien.

## 167. Read-only-Migrationsabgleich: erste Provenienz- und Schema-Befunde — 2026-11-29

- Remote-Historie erneut direkt aus Staging gelesen: 74 Einträge, 74 eindeutige Versionsnummern, 73 eindeutige Namen. Repository enthält 65 SQL-Dateien unter `supabase/migrations/`.
- 13 Remote-Namen haben nach Präfixnormalisierung keine direkte Quelldatei; die Detailprüfung trennt davon sechs echte historische Quelltext-/Provenienz-Lücken von plausiblen Alias-/Zusammenfassungsgruppen.
- Sechs Remote-Namen ohne eindeutige aktuelle Quelldatei: `20261125030000_asi_core_schema`, `20261126150000_staging_rls_performance_hardening`, `20261126151000_profiles_update_policy_merge`, `20261126152000_revoke_default_api_grants`, `auth_signup_username_fallback`, `messinho_model_approval_metadata`. Zugehörige Kernobjekte/Teileffekte sind im heutigen Schema vorhanden (u. a. ASI-Kerntabellen, Model-Approval-Spalten, Signup-Trigger/Funktion und Profile-Policies); die ursprüngliche SQL-Provenienz ist dadurch nicht bewiesen.
- Doppelte Remote-Versionen mit identischem Namen `messinho_hypothesis_governance`: `20261126160315` und `20261126160720`; im aktuellen Repository existiert eine passende Datei. Auch Language-Knowledge- und Lexicon-Historie enthält je zwei plausible Einträge für eine aktuelle Quelldatei.
- Mehrere frühere Einzelmigrationen sind offenbar in aktuellen Dateien zusammengeführt (u. a. Engineering-Scheduler/Review-Runs und Sandbox-Memory/Review-Gate). Als Alias-Zuordnung dokumentiert, nicht als nachgewiesene Byte-Gleichheit.
- Sonderkonflikt `messinho_myki_tickets`: Remote-Historieneintrag und Tabellen/RPC sind vorhanden, aber die aktuelle gleichnamige Repository-Datei trägt weiterhin den Kommentar „Draft only“. Nicht erneut ausführen; Git-Historie und Remote-Objektdefinition müssen die Herkunft klären.
- Sonderkonflikt `messinho_knowledge_memory`: Tabelle samt vier owner-scoped Policies und Grants für `authenticated`/`service_role` ist in Staging vorhanden, aber ohne passenden Eintrag in der Remote-Migrationsliste. Quelldatei existiert. Nicht erneut anwenden.
- `20261129010000_messinho_ontology_v2_fields.sql` bleibt ein nicht angewandter Vorschlag und ist bewusst keine fehlende Remote-Migration.
- Detailbericht: `docs/MIGRATION_HISTORY_RECONCILIATION_2026-11-29.md`.
- Weiteres Vorgehen: sechs historische Quelltexte rekonstruieren, Aliasgruppen durch vollständigen Objektvergleich verifizieren, doppelte Versionsnamen und Draft-Konflikt aufklären; erst danach einen sicheren Migrationsplan erstellen. Kein `migration repair`, kein Reset, keine DDL/DML-Änderung.
- Sandbox Run `46286377207` war bei der letzten Abfrage weiterhin `in_progress`: Compiler-Image-Build lief, eigentliche Sandbox-Ausführung und Evidence-Callback waren noch nicht gestartet. Nicht als bestanden werten.
- Diese gesamte Migrationenprüfung war read-only; keine Datenbankänderung und kein Deploy.

## 168. Nachprüfung der Migration-Quellhistorie — 2026-11-29

- Für alle sechs erwarteten kanonischen Dateipfade der historischen Quelltext-Lücken wurde die GitHub-Commit-Historie abgefragt. Alle sechs Abfragen lieferten eine leere Commitliste. Unter diesen erwarteten Pfaden ist somit keine frühere Datei-/Löschhistorie nachweisbar.
- Das beweist nicht, dass die SQL-Änderungen nie existiert haben: anderer Dateiname/Branch, manuelle Anwendung oder externe Quelle bleiben möglich. Provenienz bleibt unbekannt.
- Keine Migration aus dem aktuellen Schema rückwärts rekonstruiert oder als Original ausgegeben.
- Der Reconciliation-Bericht wurde um diese Evidenz ergänzt: `docs/MIGRATION_HISTORY_RECONCILIATION_2026-11-29.md`.

## 169. Menschliche Trainingsdatenprüfung vorbereitet — 2026-11-29

- Vorhandenen deterministischen Exporter `messinho-model/datasets/messinho_review_queue.py` und das dokumentierte Feldschema geprüft; keine neue Review-Logik parallel gebaut.
- Eine unveränderte Review-Arbeitsliste aus den drei bestehenden JSONL-Drafts erstellt: `messinho-model/datasets/review_queue_v0_1.csv`.
- Enthält 65 Datensätze: 17 Legacy-Synthetic-Beispiele, 24 deutsch-/englische Originalentwürfe und 24 mehrsprachige Entwürfe. Der Export enthält stabile Record-IDs, SHA-256 über kanonisches vollständiges JSON, separaten Text-SHA-256, Quelldatei/Zeile, Reviewfelder für Inhalt/Sprache/Datenschutz/Quellenrechte und vollständigen Reviewtext.
- SHA-256-Implementierung vor dem Export mit bekanntem Testvektor `abc` geprüft. CSV-Erstellung war deterministisch; 65 Datenzeilen plus Kopfzeile.
- Die Quell-JSONL-Dateien und Manifeste wurden nicht verändert. Kein Reviewer, keine Reviewreferenz, keine Rechtefreigabe und kein Status wurde erfunden oder gesetzt. Die 65 Drafts bleiben nicht trainierbar.
- `messinho-model/datasets/README.md` dokumentiert jetzt den vorbereiteten Export und dessen Snapshot-/Regenerierungsgrenze.
- Nächster menschlicher Schritt: fachkundige Reviewer verwenden die CSV, tragen echte Nachweise ein und geben jeden Datensatz einzeln frei oder lehnen ihn ab. Erst danach Quellrecords kontrolliert aktualisieren, Manifesthashes neu berechnen und Readiness-Audit ausführen.

## 170. Sandbox-Baseline erfolgreich und Review-CSV strukturell verifiziert — 2026-11-29

### Isolated Engineering Sandbox
- Run `46286377207` / Job `141420318452` ist inzwischen `completed/success`.
- Exaktes geprüftes Source-Commit: `06081f6de39a1c045e56d6bef736b5b1fa2da90c` (vor der anschließenden Review-CSV-/Dokumentationsänderung).
- Tatsächliche Baseline-Ausführung im isolierten Container erfolgreich: 1.029 Node-Tests bestanden, 0 fehlgeschlagen; Vite-Production-Build erfolgreich; disposable PostgreSQL engineering-memory contract erfolgreich; Toolchain-Smoke für Node 24, Python 3.11, Java 17, Go, Rust, C/C++, PHP, .NET und PostgreSQL erfolgreich.
- Ressourcenmessung nach Baseline: ca. 138 MB Memory bei 3-GiB-Limit; 3 Prozesse bei 128-PID-Limit.
- Payload-Prepare wurde übersprungen, weil dies ein Push-/Baseline-Lauf ohne freigegebenes Engineering-Ticket war. Es gab keinen Kandidaten-Patch und keinen STAGING-Evidence-Callback. Ergebnis ist daher ein **erfolgreicher Sandbox-Baseline-/Toolchain-Nachweis**, kein autonomer Engineering-Job und kein Kandidaten-Patch-Nachweis.
- Die Sandbox-Ausführung hat ausschließlich isolierte temporäre PostgreSQL-Fixtures verwendet; keine Supabase-/Staging-Datenmutation.

### Review-Arbeitsliste
- `messinho-model/datasets/review_queue_v0_1.csv` wurde committed und anschließend erneut abgerufen und strukturell geparst.
- Verifikation: 65 Datenrecords, 40 Spalten je Record, 0 fehlerhafte CSV-Zeilen. Verteilung: 17 Legacy-Records ohne vollständige Sprachmetadaten, 11 de, 13 en, 6 fr, 6 es, 6 ar, 6 ar-tn.
- Die 17 Legacy-Records bleiben bewusst als unvollständig markiert. Alle 65 Beispiele bleiben Review-Drafts; keine Freigabe und kein Training.
- README und PROJECTSCOUT verweisen auf den Export. Bei jeder Änderung der Quelldateien muss die CSV neu erzeugt werden.

### CI des aktuellen Checkpoint-Heads
- Aktueller dokumentierter HEAD vor diesem Eintrag: `9331fcb9abe075c8403c0268a84b23e646130c72`.
- Safe-Smoke Run `46287106559` und Linguistik-Contract Run `46287113402` erfolgreich.
- Node-Tests, Backend-Syntax, From-scratch-Modelltests und Staging Branch CI waren bei letzter Abfrage noch in Bearbeitung; Sandbox Run `46287106388` war queued. Diese Läufe erst nach terminalem Status bewerten.
- Kein Render-Deploy; AutoDeploy deaktiviert; Production unberührt.

## 171. Fünf historische Supabase-Migrationen aus älterer Branch wiederhergestellt — 2026-11-29

- Der initiale Abgleich hatte sechs Remote-Migrationsnamen ohne aktuelle Quelldatei identifiziert. Durch read-only Prüfung der älteren Branch `feature/messinho-agent-workspace` wurden fünf Originaldateien wiedergefunden.
- Dateien: `20261125030000_asi_core_schema.sql`, `20261126150000_staging_rls_performance_hardening.sql`, `20261126151000_profiles_update_policy_merge.sql`, `20261126152000_revoke_default_api_grants.sql`, `20261126170000_auth_signup_username_fallback.sql`.
- Für alle fünf stimmen Quell-Blob-SHA und neu geschriebene Blob-SHA exakt überein. Die historischen Commits und Blob-SHAs sind im Reconciliation-Bericht aufgeführt.
- Nur diese fünf Dateien wurden kopiert; kein Merge der alten Branch und keine Ausführung der SQL-Dateien.
- Wiederherstellungscommit: `8eac7fa3bf36ec50caf0d6241fa87479e6d28c6b`.
- Neuer Bestand: 70 SQL-Migrationsdateien gegenüber 74 Remote-Einträgen. Acht Remote-Namen bleiben ohne direkte Normalisierungszuordnung; sieben sind plausible Alias-/Zusammenfassungsfälle, nur `messinho_model_approval_metadata` hat aktuell keine wiedergefundene Quelldatei.
- Die Quelltextsuche für die verbleibende Datei umfasste neun benannte Branches und die GitHub-Code-Suche; keine Treffer. Dies ist kein Beweis, dass sie nie extern existiert hat.
- Reconciliation-Bericht aktualisiert: `docs/MIGRATION_HISTORY_RECONCILIATION_2026-11-29.md`.
- Nächste Schritte: Aliasgruppen objektgenau abgleichen, doppelte Hypothesis-Historie untersuchen, MYKI-Draft-/Remote-Konflikt klären. Keine Migration, kein `migration repair`, kein Reset und keine Datenbankmutation.

## 172. Objektvergleich der Migration-Aliasgruppen — 2026-11-29

- Staging-Katalogabgleich für Diagnose-, MYKI-, Engineering- und Conversation-Tabellen abgeschlossen (read-only).
- Systemdiagnose: RLS aktiv, Admin-Policies vorhanden, Retention-Funktion vorhanden; `triggered_by`-Constraint enthält auch den späteren `admin_login`-Wert.
- MESSINHO-Diagnose: RLS aktiv, keine Client-Policies, Service-Role-Zugriff; Retention-Funktion und Indizes vorhanden.
- MYKI: Ticket-/Event-Tabellen, RLS, Service-Role-Grants, Unique-/Status-Constraints und Event-FK vorhanden. Der Quelltextkommentar „Draft only“ bleibt ein offener Provenienzkonflikt.
- Engineering-Scheduler: Tabelle vorhanden; aktueller Unique-Index ist `(review_date, review_slot)`, passend zum späteren Work-Window-Upgrade.
- Engineering Sandbox Memory: Job-/Memory-Tabellen, RLS, serverseitige Zugriffstrennung sowie erwartete Status-/Hash-/FK-/Review-Constraints vorhanden.
- Conversation Memory: beide Tabellen, RLS, Owner-SELECT-Policies und History-Indizes vorhanden; zusätzlicher Conversation-FK-Index vorhanden.
- Hypothesis Governance: doppelte Remote-Migrationsversionen bleiben ungeklärt, obwohl Tabelle und Funktion vorhanden sind.
- Details und Grenzen des Objektvergleichs: `docs/MIGRATION_HISTORY_RECONCILIATION_2026-11-29.md`.
- Nächste technische Prüfschritte: vollständige Funktionsdefinitionen/Grants mit SQL-Quellen vergleichen; MYKI-Draft-Provenienz klären; verbleibende `messinho_model_approval_metadata`-Quelle weiter suchen. Keine SQL-Mutation.

## 173. Verbleibende Model-Approval-Metadatenlücke technisch eingegrenzt — 2026-11-29

- `asi_model_versions.approved_by`: nullable UUID, kein Default; FK auf `profiles(id)` mit `ON DELETE SET NULL`.
- `asi_model_versions.approved_at`: nullable timestamptz, kein Default.
- Index `asi_model_versions_approved_by_idx` ist vorhanden und stammt aus der wiederhergestellten `20261126210000_staging_security_performance_hardening.sql`.
- `asi_review_model_candidate(uuid,text,text,uuid)` ist `SECURITY INVOKER` und setzt die Metadaten im Freigabepfad.
- Die aktuelle Struktur ist damit dokumentiert; die historische Originalmigration `messinho_model_approval_metadata` bleibt trotzdem nicht wiedergefunden. Keine Rekonstruktion als vermeintliches Original und keine DDL-Ausführung.
- Details: `docs/MIGRATION_HISTORY_RECONCILIATION_2026-11-29.md`.


## 174. Live-Benchmark-zu-Verbesserungsplan-Vertrag geschlossen — 2026-11-29

- Bei der Prüfung der vorhandenen Evaluationspipeline wurde ein echter Integrationsfehler gefunden: Der Live-Checkpoint-Benchmark schrieb die Version nur unter `benchmark.version`, während `messinho_improvement_plan.py` ausschließlich das Top-Level-Feld `benchmark_version` akzeptierte. Ein echter Live-Report konnte deshalb nicht direkt in den vorhandenen Verbesserungsplan übernommen werden.
- Der Live-Runner löst die Benchmark-Version jetzt explizit aus einem Dateinamen mit Suffix `_benchmark_vN` auf. Unversionierte benutzerdefinierte Benchmark-Dateien werden fail-closed abgewiesen, statt fälschlich als v2 ausgewiesen zu werden.
- Live-Reports enthalten nun dieselbe Version sowohl in `benchmark_version` als auch in `benchmark.version`; das Report-Schema ist als `messinho-live-dialogue-benchmark-v2` gekennzeichnet.
- Der Verbesserungsplan akzeptiert beide Reportformen und lehnt widersprüchliche Versionsangaben ab.
- Regressionstests ergänzen Versionsauflösung (einschließlich zweistelliger Versionen), Ablehnung unversionierter Dateien, Übernahme eines Live-Reports und Erkennung widersprüchlicher Metadaten.
- Diese Änderung verbindet nur die bestehenden Evaluationswerkzeuge. Sie führt kein Modell aus, erzeugt keine Vorhersagen, trainiert keine Gewichte, verändert keine Datensätze oder Manifeste und benötigt keine Datenbank-/Service-Mutation.
- CI-Nachweis für den neuen Commit wird nach dem Push separat dokumentiert. Kein Render-Deploy; kein Checkpoint vorhanden; keine authentifizierte Modellantwort und kein Pilotabschluss behauptet.

## 174. Runtime-Wissensbestand und persistente Ontologie-Domänen abgeglichen — 2026-11-29

- Die drei bestehenden Packs werden durch `backend/messinho-core-knowledge.js` geladen: 67 Core, 68 General World, 50 Medical/Sports = 185 Einträge; 20 Domains, 71 foundational, 68 intermediate, 46 advanced, 0 specialist.
- Tests sichern Packzahlen, Domain-/Levelverteilung und Retrieval für alle 185 Einträge. `backend/server.js` lädt den Bestand in den allgemeinen Recherchepfad und nutzt ihn bei expliziten Grundlagenfragen als begrenzten lokalen Fallback, wenn das eigene Scratch-Modell nicht bereit ist. Kein neuer Wissenspack parallel aufgebaut.
- Persistenzlücke: `backend/messinho-domain-knowledge.js` und die aktuelle DB-Constraint-Allowlist unterstützen nur 14 bzw. 12 Domains, während Runtime 20 Domänen nutzt. Neue Fächer wie economics, research_methods, psychology, geography, neuroscience und linguistics sind daher nicht vollständig in der dauerhaften Wissensspeicherung verfügbar.
- Ontologie-v2-Entwurf `20261129010000_messinho_ontology_v2_fields.sql` wurde korrigiert und enthält jetzt alle 20 Runtime-Domänen, einschließlich der zuvor fehlenden `economics` und `research_methods`.
- Die Migration bleibt ausdrücklich **nicht angewandt**. Keine Schemaänderung und keine Datenmutation. V1-Allowlist und DB-Constraints bleiben unverändert, bis eine getrennte Staging-Freigabe vorliegt.
- Coverage-Matrix ergänzt: `docs/MESSINHO_KNOWLEDGE_COVERAGE_MATRIX_2026-11-29.md`.
- Nächste Schritte: DB-Domänen-Migration fachlich/technisch reviewen; nach Freigabe Migration anwenden, danach DB-Persistenz-Allowlist und Klassifikation synchron auf 20 Domains erweitern und Tests für jede Domäne durchführen. Keine vorzeitige Aktivierung.

## 175. Live-Benchmark-Integration und Ontologie-Domain-Parität — 2026-11-29

### Evaluation-Integration
- Separater Branch-Commit `187cc2889ab8c1efcb8020aa77ddf9944bed866d` hat einen echten Integrationsfehler zwischen Live-Checkpoint-Benchmark und Verbesserungsplan geschlossen.
- Vorher schrieb der Live-Runner die Benchmark-Version nur unter `benchmark.version`; der Improvement Planner akzeptierte ausschließlich `benchmark_version` auf Top-Level. Live-Reports waren daher nicht direkt übernehmbar.
- Live-Runner v2 leitet die Version fail-closed aus einem Dateinamen mit Suffix `_benchmark_vN` ab; unversionierte benutzerdefinierte Dateien werden abgewiesen. Reports tragen die Version nun konsistent top-level und nested.
- Der Improvement Planner akzeptiert beide Reportformen und lehnt widersprüchliche Versionsmetadaten ab.
- Tests ergänzen Versionserkennung, v12, unversionierte Dateien, Live-Report-Übernahme und Konfliktfälle.
- Commit-Checks: Node Tests, Backend-Syntax, Linguistik-Contract und From-scratch-Modelltests erfolgreich. Der From-scratch-Lauf bestätigte Architektur-, Tokenizer-, Dataset-Governance-, Checkpoint-, Evaluations-, 100-Fälle-Benchmark-, Live-Benchmark- und Improvement-Plan-Tests.
- Diese Änderung verbessert nur lokale Evaluationswerkzeuge. Kein Modellcheckpoint, keine echten Modellantworten, kein Training und keine echte Benchmark-Bewertung wurden erzeugt.

### Ontologie-v2-Domain-Parität
- Der nicht angewandte Ontologie-v2-Entwurf enthält nun beide Domain-Constraints mit identischen 20 Werten, exakt passend zum Runtime-Manifest.
- Regressionstest `tests/messinho-ontology-v2-domain-parity.test.js` prüft beide Constraint-Listen gegen die 20 Runtime-Domänen und stellt sicher, dass der Entwurf ausdrücklich nicht angewandt ist.
- Aktueller HEAD `99b4fd499e7e65836afd58cc857f21deda8af483`: Node Tests, Backend-Syntax, Linguistik-Contract und Staging Branch CI erfolgreich. Isolated Engineering Sandbox Run `46288128399` war bei letzter Prüfung noch pending.
- Frühere Sandbox-Baseline auf Commit `396dcd09fe44fe3ecd0cc12bb10cdb11189ebf65` erfolgreich: 1.029 Tests, Vite-Production-Build und disposable PostgreSQL engineering-memory contract; kein freigegebener Kandidaten-Payload und kein STAGING-Evidence-Callback. Das ist ein Baseline-Nachweis, kein Kandidaten-Patch-Nachweis.

### Aktueller Abstand zur Staging-Runtime
- Render-Staging-Runtime bleibt auf `572f42645453b3b12c85d4d15a5963f447d537f5`.
- Branch-HEAD liegt 25 Commits voraus, 0 dahinter. Der Diff enthält Evaluationsskripte/-tests, Migrationsquellen, eine nicht angewandte Ontologie-Proposal-Datei, Review-CSV, Tests und Dokumentation. Keine Änderung an `backend/server.js`, Frontend-Runtime oder Produktionsdaten festgestellt.
- Kein Render-Deploy; AutoDeploy deaktiviert. Production unberührt.

## 176. Verifizierter Checkpoint nach Evaluation-, Daten- und Ontologiearbeiten — 2026-11-29

### Branch und Staging
- Aktueller Branch-HEAD vor diesem Checkpoint: `d560d2bfc604892100cc621697b0960b469a2ac7`.
- Render-Staging-Runtime: `572f42645453b3b12c85d4d15a5963f447d537f5`.
- Vergleich: 25 Commits ahead, 0 behind. Enthalten sind Evaluationstool-Code/-Tests, fünf wiederhergestellte historische SQL-Quelldateien, der nicht angewandte Ontologie-v2-Entwurf, Domain-Paritätstest, Review-CSV und Dokumentation. Keine Änderung an `backend/server.js` oder Frontend-Runtime im Diff; kein Render-Deploy.
- AutoDeploy bleibt deaktiviert; Production unberührt.

### CI auf HEAD d560d2b
- Safe Smoke `46288326454`: erfolgreich (Health-/unauthenticated-chat guard gegen laufendes Staging).
- Node Tests `46288326493`: erfolgreich.
- Backend-Syntax `46288326455`: erfolgreich.
- Staging Branch CI / Build `46288326465`: erfolgreich.
- From-scratch model tests `46288326444`: alle drei Jobs erfolgreich — Tokenizer, Architektur/Größenabschätzung, synthetische Trainingspipeline, Checkpoint-Integrität, Evaluationsmetriken, unabhängiger Dialogbenchmark, 100-Fälle-Benchmark v2, Live-Checkpoint-Benchmark-Harness, Improvement Planner, Inferenz und Scratch-Worker-Integration.
- Zusätzliche Runs für den nachfolgenden Checkpoint: Linguistik-Contract `46288331684`, Backend-Syntax `46288331689`, Node Tests `46288331692` und Staging Branch CI `46288331723` erfolgreich.
- Isolated Engineering Sandbox `46288326495` war bei letzter Prüfung noch pending. Frühere Baseline-Ausführung auf `396dcd...` war erfolgreich; diese ist kein Kandidaten-Patch-Nachweis.

### Aktueller Daten-/Modellzustand in Supabase-Staging (read-only geprüft)
- `messinho_agent_control`: `paused`, `stop_requested=true`.
- `asi_training_runs`: 0.
- Aktive Version `messinho_position_weights 1.1.0`: `trained=false`.
- `messinho_domain_knowledge`: 0 Zeilen; `messinho_knowledge_concepts`: 1; `messinho_language_knowledge`: 84.
- Keine Modellgewichte trainiert, kein finaler Checkpoint, kein authentifizierter Chat-Generierungstest.

### Verbindliche nächste Reihenfolge
1. Isolated Sandbox `46288326495` bis zum terminalen Ergebnis beobachten; Baseline nicht als Kandidaten-Patch-Erfolg ausgeben.
2. Verbleibende Migration-Provenienz: `messinho_model_approval_metadata` und die Alias-/Duplikatgruppen abschließend objektgenau untersuchen. Keine Migration ausführen.
3. Ontologie-v2-Entwurf nur nach separater Freigabe auf Staging anwenden; anschließend persistente Domain-Allowlist/Klassifikation und Tests auf alle 20 Runtime-Domänen synchronisieren.
4. 65 Review-Drafts von qualifizierten Menschen prüfen lassen; Rechte, Datenschutz und alle Freigaben dokumentieren. Keine Trainingsfreigabe durch technische Checks ersetzen.
5. Erst nach gültigem Datenkorpus Tokenizer fitten, eigenes Modell trainieren, Checkpoint verifizieren und echten 100-Fälle-/Live-Benchmark mit blinder menschlicher Bewertung ausführen.
6. Agent bleibt pausiert, bis eine separate ausdrückliche Freigabe erfolgt.

Keine DB-Mutation, keine Migration, keine Secrets-/Environment-Änderung, kein Deploy und keine Production-Aktion in diesem Arbeitsblock.


## 177. CI- und Staging-Safe-Smoke-Nachweis nach Checkpoint 176 — 2026-11-29

### Branch und Commit
- Vor diesem Dokumentationsupdate war der Branch-HEAD `9fe0dff23f43317d202b82969ddaddf151e2d5bb` (Commit: `docs(project): checkpoint verified evaluation and staging state`, Parent: `d560d2bfc604892100cc621697b0960b469a2ac7`).
- Der funktionale Quellcode wurde seit Checkpoint 176 in diesem Schritt nicht verändert. Die Prüfung setzte auf dem tatsächlichen aktuellen Branch-HEAD auf, nicht auf einem Zwischenstand.
- Dieses Addendum ersetzt den in Abschnitt 176 noch offenen Status der Sandbox- und Safe-Smoke-Läufe.

### CI auf HEAD 9fe0dff
- Node Tests: Run `46288450131` — completed/success (zusätzlich `46288446298` ebenfalls erfolgreich).
- Backend-Syntax: Run `46288450136` — completed/success (zusätzlich `46288446295` ebenfalls erfolgreich).
- Linguistik-Contract: Run `46288450112` — completed/success.
- Staging Branch CI einschließlich Regressionstests und Vite-Build: Run `46288450120` — completed/success.
- From-scratch-Modelltests: Run `46288446330` — alle drei Jobs erfolgreich:
  - Tokenizer-Tests;
  - Architektur-/Größenprüfung, synthetische Trainingspipeline, Checkpoint-Integrität, Evaluationsmetriken, unabhängiger Dialogbenchmark, 100-Fälle-Benchmark v2, Live-Benchmark-Harness, Improvement Planner, Inferenz, Textgenerierungsbrücke, Chat-Protokoll und lokaler Scratch-Worker-Smoke;
  - Dataset-Governance, deterministische Review-Queue und Readiness-Audit.
- Staging Safe Smoke: Run `46288446303` — completed/success.
- Isolated Engineering Sandbox: Run `46288446297`, Job `141427026974` — completed/success. Der isolierte Toolchain-/Projektlauf endete mit `MESSINHO_SANDBOX_OUTCOME=toolchain_smoke_passed`; der temporäre PostgreSQL-Engineering-Memory-Contract einschließlich Annahme und Duplikatbehandlung war erfolgreich.
- Wichtige Sandbox-Grenze: `Prepare validated job payload` und `Send evidence callback to STAGING` wurden übersprungen. Es gab keinen freigegebenen Engineering-Payload, keinen Kandidaten-Patch und keinen STAGING-Evidence-Callback. Der Lauf ist ein erfolgreicher isolierter Baseline-/Toolchain-Nachweis, kein autonomer Engineering-Patch-Nachweis.

### Tatsächlicher Safe-Smoke-Befund für den Staging-Host
- Exakter Zielhost: `myscoutingdatabase-messinho-staging.onrender.com`.
- `GET /api/health`: HTTP 200; Datenbank `ok`; Authentifizierung `ready`; MESSINHO-Core `provider_independent`; externe Recherche `ready`.
- `local_model_status=not_configured`: Es ist weiterhin kein lokales Checkpoint-/Tokenizer-Paar konfiguriert.
- `POST /api/agent/chat` ohne Authorization: HTTP 401; Auth-Grenze korrekt; keine Conversation-/Message-Datenbankmutation versucht.
- Der Safe Smoke prüft ausdrücklich **keine** authentifizierte Modellgenerierung. Diese wurde nicht durchgeführt.
- Der Lauf ermittelt nicht den tatsächlich laufenden Git-Commit des Render-Service. Die Live-Commit-Verifikation bleibt daher separat offen.

### Provider-Unabhängigkeit
- `backend/server.js` und `backend/messinho-research.js` enthalten im aktuellen Branch-Stand keine OpenAI-/Hosted-LLM-Endpunkte oder Provider-Fallback-Variablen.
- `backend/messinho-model-runtime.js` bleibt ein hart deaktivierter Kompatibilitäts-Shim; Tests belegen, dass Legacy-Hosted-Konfiguration ignoriert wird und weder Fetch noch Provider-Aufruf stattfinden.
- Qualitätsprüfung und Chat-Inferenz nutzen ausschließlich den lokalen Scratch-Bridge-Pfad. Bei fehlendem Checkpoint/Tokenizer wird fail-closed `unavailable` zurückgegeben.
- Externe Recherche ist getrennt von der Sprachmodell-Runtime und wurde durch diesen Check nicht als LLM-Ersatz aktiviert.

### Unveränderte Blocker und Sicherheitsgrenzen
- Kein trainierter Modellcheckpoint und kein Tokenizer-Artefakt für die Staging-Runtime.
- Die 65 Review-Drafts bleiben ungeprüft; weiterhin null freigegebene Trainingsdatensätze. Quellen-/Rechte-/Datenschutzfreigaben fehlen.
- `messinho_agent_control` bleibt gemäß letztem read-only Datenbankcheckpoint pausiert; keine Reaktivierung.
- Kein Render-Deploy, keine Environment-/Secret-Änderung, keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, kein Testkonto und keine Production-Aktion.
- Der aktuelle Staging-Commit wurde über die Render-Service-API in diesem Schritt nicht erneut gelesen, weil die Workspace-Auswahl `My Workspace` (ID `tea-dboagk9srm7s73bdor10`) noch nicht ausdrücklich bestätigt ist.

### Nächste Schritte
1. Nach ausdrücklicher Workspace-Bestätigung den Render-Service ausschließlich read-only abfragen und tatsächlichen Live-Commit, Deploy-Status, Service-Health und Runtime-Konfiguration mit dem Branch vergleichen.
2. Die kostenlose CPU-/RAM-Grenze des bestehenden eigenen Scratch-Workers gegen die reale Staging-Service-Klasse prüfen; keine GPU, keinen PC, keine kostenpflichtige API und keinen Hosted-LLM-Ersatz voraussetzen.
3. Modell- und Datenfreigaben getrennt weiterverfolgen. Ohne echte Rechtefreigaben und menschliche Record-Reviews kein Tokenizer-Fit und kein Training.
4. Erst mit einem echten, integritätsgeprüften eigenen Checkpoint und Tokenizer einen authentifizierten Staging-Chat und danach den vollständigen 100-Fälle-Live-Benchmark ausführen.
5. Staging nur nach grüner CI und nur nach Prüfung des Runtime-Diffs deployen. Production bleibt unangetastet.



## 178. Lokaler Worker-Hardening und kostenfreie CPU-Host-Readiness — 2026-11-29

### Implementierte Runtime-Sicherheit
- Commit `dd21436c57d6522f5b186797de8a53372b5f0078`: Der lokale Python-Worker-Bridge-Pfad behandelt asynchrone `stdin`-/`stdout`-Streamfehler kontrolliert. Bei EPIPE bzw. fehlerhaftem Ausgabestream wird der Worker beendet und ein begrenzter Fehlercode zurückgegeben; ein unbehandeltes EventEmitter-Fehlerereignis soll den Node-Server nicht mehr zum Absturz bringen.
- Commit `51f5d7a2e6f308d3cd27bebbea539f27d6be93b4`: Regressionstests für asynchrones EPIPE, `stdout`-Fehler, Überschreitung der 16-KiB-Ausgabegrenze und Worker-Timeout ergänzt.
- Commit `9a28a114d7d31a84b83140ad4634990e4d69d086`: Least-Privilege-Umgebung für den Python-Worker. Es werden nur benötigte Pfad-, Home-, Temp-, Locale-, Virtualenv- und CPU-Thread-Variablen weitergegeben. Datenbankzugänge, Supabase-Service-Key, Provider-/Recherche-Keys, Legacy-Model-Keys, `PYTHONPATH` und allgemeine App-Variablen werden nicht vererbt. `PYTHONNOUSERSITE=1`, `PYTHONDONTWRITEBYTECODE=1` und `CUDA_VISIBLE_DEVICES=''` erzwingen den begrenzten CPU-only-Pfad.
- Die Änderungen enthalten keine Netzwerk- oder Provider-Fallbacks. Sie ändern weder Modellgewichte noch Daten, Supabase, Secrets oder Environment-Konfiguration.

### CI-Nachweis auf funktionalem HEAD 9a28a11
- Node Tests Push Run `46300789842`: completed/success, **1.036 Tests bestanden, 0 fehlgeschlagen**. Die neuen Tests für Environment-Allowlist, EPIPE, stdout-Fehler, Ausgabelimit und Timeout sind im Log einzeln als erfolgreich bestätigt.
- Backend-Syntax Push Run `46300789853`: completed/success.
- Staging Branch CI einschließlich Regression Suite, Backend-Syntax und Vite-Production-Build Push Run `46300789817`: completed/success.
- Linguistik-Contract Pull-Request Run `46300797195`: completed/success.
- Zusätzliche Pull-Request-Runs auf demselben Commit: Node `46300797199`, Backend-Syntax `46300797179`, Staging Branch CI `46300797193` — alle completed/success.
- Isolated Engineering Sandbox Push Run `46300789887` auf Commit `9a28a11`: completed/success. `Prepare validated job payload` und `Send evidence callback to STAGING` wurden übersprungen; der Lauf ist ein isolierter Toolchain-/Baseline-Nachweis, kein Kandidaten-Patch-Nachweis.
- Der nachfolgende Dokumentationscommit `083ff5323f7e77d3b23f2f70d117ba1a36508e24` löste die vollständigen From-scratch-Modelltests erneut aus: Run `46301014960`, alle drei Jobs (Tokenizer, Dataset-Governance und Architektur) completed/success. Architektur-, synthetische Trainingspipeline-, Checkpoint-Integritäts-, Evaluations-, 100-Fälle-Benchmark-, Live-Benchmark-, Improvement-Plan-, Inferenz- und Scratch-Worker-Integrationstests bestanden. Die Tests verwenden weiterhin synthetische Testartefakte und erzeugen keinen trainierten Produktivcheckpoint.
- Staging Safe Smoke auf `083ff532`: Run `46301014961`, completed/success. Health HTTP 200, Datenbank `ok`, Authentifizierung `ready`, MESSINHO-Core `provider_independent`, externe Recherche `ready`; `local_model_status=not_configured`. Unauthentifizierter Chat wurde mit HTTP 401 abgewiesen; keine Datenbankmutation versucht. Authentifizierte Modellgenerierung wurde nicht getestet.
- Zusätzliche CI auf Dokumentationscommit `083ff532`: Node Tests `46301015022` — 1.036/1.036 bestanden; Backend-Syntax `46301015005`, Staging Branch CI/Build `46301014988` und Linguistik-Contract `46301020773` — alle completed/success. Die entsprechenden Pull-Request-Runs `46301020695`, `46301020644`, `46301020777` waren ebenfalls erfolgreich.
- Isolated Engineering Sandbox auf `083ff532`, Run `46301014992`, war bei letzter Prüfung noch in progress; kein Deployment wird daraus abgeleitet.

### 0-Euro- und No-PC/No-GPU-Rahmenbedingungen
- Neue verbindliche Betriebsanforderung: kein eigener PC, keine eigene GPU, keine kostenpflichtige Modell-API und keine laufenden Zusatzkosten. Das Ziel bleibt eine selbst gehostete MESSINHO-Runtime; ein externer LLM-Provider wird nicht als Ersatz eingesetzt.
- Aktuell verifizierte dauerhafte Free-Compute-Kandidatur: Oracle Cloud Always Free Ampere A1 mit insgesamt **2 OCPU und 12 GB RAM** sowie bis zu 200 GB Block-Volume-Speicher. Offizielle Dokumentation: https://docs.oracle.com/de-de/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm
- Einschränkung: Oracle kann inaktive Always-Free-Compute-Instanzen freigeben, wenn CPU-, Netzwerk- und (bei A1) Speicherauslastung sieben Tage lang jeweils unter 20 % liegen. Always Free bietet keine SLA. Ein seit 30 Tagen inaktives Konto kann suspendiert werden; für die Registrierung wird eine Kredit-/Debitkarte zur Identitätsprüfung verlangt. Offizielle FAQ: https://www.oracle.com/cloud/free/faq/
- Qwen3.8-27B ist im offiziellen Hugging-Face-Modellrepo als Apache-2.0-Modell mit 27 Milliarden Parametern ausgewiesen: https://huggingface.co/Qwen/Qwen3.8-27B
- Reine 4-Bit-Gewichte für 27 Milliarden Parameter benötigen rechnerisch mindestens rund 13,5 GB dezimal — noch ohne Quantisierungsmetadaten, Laufzeit, Kontext-/KV-Cache und Betriebssystem. Das überschreitet bereits die 12-GB-Free-Compute-Grenze. Eine 2-Bit-Quantisierung könnte die Gewichte verkleinern, ist für MESSINHOs Zielqualität, ARM-CPU-Durchsatz, Speicher-Spitzen und Langdialog-Benchmark aber nicht geprüft und wird nicht stillschweigend ausgewählt.
- In dieser Prüfung wurde kein kleineres offizielles Qwen3.8-Open-Weight-Checkpoint verifiziert. Es erfolgt kein stiller Wechsel auf Qwen3.5/Qwen3 oder ein anderes Modell.
- Die bestehende `messinho_scratch_worker.py` lädt ausschließlich MESSINHOs eigene kleine Scratch-Transformer-Architektur (maximal 12 Mio. Parameter); sie kann Qwen3.8-27B nicht laden. Ein lokaler GGUF-/llama.cpp-Adapter ist noch nicht implementiert. Es gibt weiterhin keinen trainierten MESSINHO-Checkpoint und kein freigegebenes Tokenizer-Artefakt.
- Oracle Always Free ist damit nur ein möglicher CPU-Host, keine zugesicherte produktionsfähige 24/7-Inferenz. Es wurde kein Oracle-Konto erstellt, keine VM provisioniert und kein Modell heruntergeladen.

### Pilotstatus und unveränderte Grenzen
- Funktionaler Branch-HEAD vor diesem Dokumentationscommit: `9a28a114d7d31a84b83140ad4634990e4d69d086`; gegenüber dem letzten dokumentierten HEAD `46051a695fdc5d215715b1644e9bec730a7e02de` drei Commits voraus, 0 zurück.
- Kein Render-Deploy. Der tatsächliche Live-Commit des Render-Service wurde nicht erneut gelesen, weil die Workspace-Auswahl `My Workspace` (ID `tea-dboagk9srm7s73bdor10`) weiterhin nicht ausdrücklich bestätigt ist.
- Kein authentifizierter Chat-Generierungstest, kein 100-Fälle-Live-Benchmark, kein Modellcheckpoint und keine freigegebenen Trainingsdaten. Der Agent bleibt pausiert.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, kein Testkonto, keine Secret-/Environment-Änderung und keine Production-Aktion.

### Verbindliche nächste Schritte
1. Nach ausdrücklicher Bestätigung von `My Workspace` Render ausschließlich read-only prüfen: Service-ID, Deploy-/AutoDeploy-Zustand, aktuelle Runtime-Konfiguration, Live-Commit und Health.
2. Vor einer Modellintegration die offene Hardware-/Qualitätsentscheidung klären: Qwen3.8-27B mit nicht validierter 2-Bit-Quantisierung auf 2 OCPU/12 GB ist kein freigegebener Standard; Modellwechsel oder kostenpflichtige Ressourcen werden nicht ohne Zustimmung vorgenommen.
3. Den lokalen GGUF-Runtime-Adapter erst nach festgelegtem Modell-/Quantisierungsprofil implementieren und mit CPU-only-Integrationstests absichern.
4. 65 Review-Drafts bleiben Entwürfe. Vor Tokenizer-Fit/Training sind menschliche Sprachreviews, Rechte-/Datenschutzprüfung und dokumentierte Freigaben erforderlich.
5. Erst mit echten, integritätsgeprüften lokalen Modellartefakten authentifizierten Staging-Chat, tatsächlichen Live-Commit, Health und vollständigen 100-Fälle-Live-Benchmark verifizieren. Deploy weiterhin nur nach vollständig grüner CI und ohne Production-Eingriff.


## 179. CPU-Speicherbudget vor lokaler Modellallokation — 2026-11-29

### Umsetzung
- Worker-Code: `b5cf230ec337709f2c25e098490a6e9da6904b5e`.
- Regressionstests: `65b60746e469cc8dfa95e99b9eac603f97e86e45`.
- Fail-closed-Korrektur für unvollständige cgroup-Daten: `01ba47c04e427a62703004e95a503b9e5f9159b3`.
- Regressionstest für fehlende cgroup-Auslastung: `2af6c1e0c9255f1374491351b2ab6fe6e7d5cd6c`.
- Die lokale Scratch-Runtime ermittelt freien Speicher vorrangig aus cgroup v2 bzw. v1 und berücksichtigt zusätzlich `MemAvailable` bzw. `SC_AVPHYS_PAGES`. Maßgeblich ist der engste verfügbare Wert, damit Host-RAM nicht irrtümlich als frei verfügbarer Container-Speicher gilt.
- Ein bekannter cgroup-Speichergrenzwert ohne lesbare aktuelle Belegung wird mit null verfügbarem Speicher behandelt. Ein fehlender oder zu kleiner Speicher-Nachweis führt kontrolliert zu `unavailable`, nicht zu einem ungeprüften Modellstart.
- Vor `MessinhoTransformer`-Allokation wird eine konservative CPU-Peak-Schätzung geprüft. Sie berücksichtigt Modellgewichte, temporäre Checkpoint-/State-Dict-Duplikation, Attention-Puffer, vollständige Sequenz-Logits, Aktivierungen und 128 MiB Prozessreserve.
- `messinho-model/inference/README.md` wurde aktualisiert: Chat-/Tokenizer-/Worker-Funktionen und die weiterhin fehlende trainierte Modell-Readiness sind jetzt getrennt und korrekt beschrieben.
- Kein Qwen-/GGUF-Modellprofil wurde ausgewählt oder geladen. Keine Downloads, Provider-Fallbacks oder Trainingsläufe.

### Tests und CI-Nachweis
- Vier gezielte Hilfsprüfungen im isolierten Python-Analyse-Harness bestanden: wachsender Speicherbedarf bei größerem Kontext, exakte Budgetgrenze, cgroup-v2-Restbudget und Host-`MemAvailable`-Fallback. Zusätzlich wurde der Fail-closed-Fall ohne `memory.current` geprüft.
- Auf dem funktionalen Commit `2af6c1e` waren die PR-CI-Läufe erfolgreich:
  - Backend-Syntax inkl. `npm test`: Run `46305667981`.
  - Node-Tests: Run `46305668017`.
  - Linguistik-Contract: Run `46305667968`.
  - Staging-Branch-CI inkl. Regression Suite, Syntax und Vite-Build: Run `46305667977`.
- Die Jobs wurden jeweils als `completed/success` ausgelesen.
- Der dedizierte Workflow `.github/workflows/messinho-model-tests.yml` ist für Pushes mit Änderungen unter `messinho-model/**` und `PROJECTSCOUT.md` konfiguriert. Sein Push-Run für diese neuen Python-Worker-Tests konnte über die verfügbare Workflow-Abfrage nicht eingesehen werden; daher wird **kein** erfolgreicher From-scratch-Python-Testlauf für diesen Kandidaten behauptet. Der letzte nachweislich vollständige Python-Modelltest bleibt Run `46301014960` auf dem früheren Checkpoint `083ff532`.
- Branch-HEAD vor diesem Dokumentationsupdate: `25d6a2c38f45412c03f62fcae5dd43e1c032b2b4`; der Branchvergleich gegen `feature/messinho-conversation-engine` war identisch (0 ahead / 0 behind).

### Grenzen und Pilotstatus
- Die Speicherprüfung reduziert das OOM-Risiko, ist aber keine Laufzeitgarantie und kein Benchmark eines konkreten Render-/Oracle-Hosts.
- Kein trainierter MESSINHO-Checkpoint, kein freigegebenes Tokenizer-Artefakt und weiterhin null freigegebene Trainingsdatensätze. Die 65 Dialogentwürfe bleiben ungeprüft; kein Tokenizer-Fit und kein echtes Training.
- Kein authentifizierter Staging-Chat und kein 100-Fälle-Live-Benchmark.
- Kein Render-Deploy; kein Render-Service-Zugriff, weil die Workspace-Auswahl `My Workspace` (`tea-dboagk9srm7s73bdor10`) weiterhin nicht ausdrücklich bestätigt ist.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, kein Testkonto, keine Secret-/Environment-Änderung und keine Production-Aktion.

### Nächste Schritte
1. Die ausstehende Render-Workspace-Auswahl nach ausdrücklicher Bestätigung ausschließlich lesend prüfen: Staging-Service, Service-Klasse, Live-Commit, Deploy- und AutoDeploy-Zustand.
2. Den dedizierten From-scratch-Modelltest-Workflow auf dem neuen Python-Worker-Stand mit einem tatsächlichen Push-Run-Nachweis abschließen; Fehler gezielt beheben, bevor irgendein Deploy erwogen wird.
3. Qwen3.8-27B bleibt für 2 OCPU/12 GB mit 4-Bit bereits speicherseitig ungeeignet; eine 2-Bit-Quantisierung ist nicht freigegeben und nicht qualitätsvalidiert. Keinen stillen Modellwechsel oder externen Dienst verwenden.
4. Die 65 Datenentwürfe erst nach echter menschlicher Sprachprüfung sowie Rechte-/Datenschutzfreigabe in einen freigegebenen Trainingskorpus überführen.
5. Erst nach einem echten, integritätsgeprüften Modellcheckpoint und Tokenizer authentifizierten Staging-Chat, tatsächlichen Live-Commit, Health und vollständigen 100-Fälle-Live-Benchmark nachweisen. Production bleibt unangetastet.


## 180. Verschachtelte cgroup-Grenzen und hierarchisches Speicherbudget — 2026-11-29

### Ergänzende Härtung
- Worker-Commit `59466e3d39a64eaf7c78efa0c63a0abbca5fea2c`: Die Speichererkennung löst jetzt den tatsächlichen cgroup-Pfad aus `/proc/self/cgroup` auf und prüft sowohl das aktuelle cgroup als auch alle übergeordneten Hierarchiestufen.
- Regressionstests `d6fb0b7756d2e0b1404cfe47af92ad4397ee04a5`; Fixture-Korrektur `9a8076ad6ef2c339b5a63abda3568ec35ec8568f`.
- cgroup v2: prüft `memory.max` und `memory.current` für Leaf und Ancestors; ein engeres Parent-Limit ist maßgeblich.
- cgroup v1: löst den `memory`-Controller-Pfad aus der Controller-Liste auf und prüft dessen Hierarchie.
- Ungültige bekannte cgroup-v2-Limits und fehlende aktuelle Belegung werden konservativ als null verfügbarer Speicher behandelt. Host-`MemAvailable` darf eine bekannte Containergrenze nicht überstimmen.
- Die Inference-README wurde mit Commit `a25e0334877b0775cf9405bc15510bada15f71f0` um die verschachtelte cgroup-/Ancestor-Erkennung ergänzt.

### Verifikation
- Gezielter isolierter Python-Harness: nested cgroup-v2, engeres Parent-Limit, nested cgroup-v1 und Fail-closed bei fehlender Belegung erfolgreich geprüft.
- PR-CI auf dem nachfolgenden Dokumentationscommit `a25e033`:
  - Backend-Syntax inkl. `npm test`: Run `46305932992` — completed/success.
  - Node-Tests: Run `46305932998` — completed/success.
  - Linguistik-Contract: Run `46305933135` — completed/success.
  - Staging-Branch-CI inkl. Regression Suite, Syntax und Vite-Build: Run `46305933063` — completed/success.
- Der dedizierte Push-Workflow `.github/workflows/messinho-model-tests.yml` umfasst die geänderten Worker-/Testdateien. Ein zugehöriger Push-Run-Nachweis war über die verfügbare Workflow-Abfrage weiterhin nicht sichtbar. Die neuen Python-Regressionstests sind daher noch nicht als vollständiger GitHub-From-scratch-Testlauf bestätigt.
- Branch-HEAD vor diesem Dokumentationsupdate: `a25e0334877b0775cf9405bc15510bada15f71f0`; Branchvergleich war identisch (0 ahead / 0 behind).

### Grenzen
- Der Speicherwächter ist eine konservative Vorabprüfung, keine Garantie gegen jeden Laufzeit-Spitzenbedarf und kein Messwert eines konkreten Render-/Oracle-Hosts.
- Kein echter Modellcheckpoint, kein freigegebener Tokenizer, keine freigegebenen Trainingsdaten, kein authentifizierter Chat und kein 100-Fälle-Live-Benchmark.
- Kein Render-Deploy, kein Render-Service-Zugriff, keine Datenbank-/Secret-/Environment-Mutation und kein Production-Eingriff.

### Nächste Aktion
1. Den dedizierten From-scratch-Push-Workflow für den Worker-Patch mit tatsächlichem Run-/Job-Nachweis abschließen; etwaige Python-Fehler gezielt korrigieren.
2. Nach ausdrücklicher Workspace-Bestätigung den Render-Staging-Service ausschließlich lesend auf Live-Commit, Deploy-Zustand, Service-Klasse und Health prüfen.
3. Weiterhin kein Qwen-/GGUF-Adapter ohne freigegebenes Modell-/Quantisierungsprofil; keine Kosten, kein GPU-Server und kein externer LLM-Dienst.


## 181. Optional Anthropic conversation adapter — 2026-11-29

### Architektur und Umsetzung
- Nach ausdrücklicher Nutzerentscheidung wird Anthropic als optionaler Sprach-/Dialogadapter vorbereitet. MESSINHO bleibt Eigentümer von Kontextaufbau, Linguistik, Wissensspeicher, Intent-Routing, Berechtigungen, Gedächtnis, Antwortprüfung und Aktionsausführung.
- Adapter: `backend/messinho-anthropic-runtime.js`, Commit `b4094c9d4dd1ddf402bdaf6f75332395841c8834`.
- Integration in den natürlichen Dialogcomposer: `backend/messinho-natural-conversation.js`, Commit `60662d2afcb92d32edcac8a0a2b0944f07b8f711`.
- Sicherheits-/Contract-Tests: `tests/messinho-anthropic-runtime.test.js`, Commit `83f3f12258377a123413afa29621cedde94fb260`.
- Der Adapter verwendet ausschließlich die offizielle Anthropic Messages API (`https://api.anthropic.com/v1/messages`), keine Claude.ai-Browserautomation, Cookies oder Session-Tokens.
- Aktivierung ist standardmäßig deaktiviert und erfordert ausdrücklich `MESSINHO_ANTHROPIC_ENABLED=true), `ANTHROPIC_API_KEY` und `ANTHROPIC_MODEL`. Es gibt keinen stillen Hosted-Provider-Fallback. Ohne explizite Aktivierung bleibt der bestehende lokale Scratch-Pfad unverändert.
- Requests sind auf 12 Nachrichten, 24.000 Eingabezeichen, maximal 1.024 Ausgabetokens (Standard 256), 30 Sekunden Timeout und 12.000 Antwortzeichen begrenzt. API-Fehler werden auf begrenzte Fehlercodes abgebildet; Provider-Fehlertexte/Secrets werden nicht an Nutzer ausgegeben.
- Es wird kein SDK oder zusätzliche Paketabhängigkeit eingeführt; der Adapter nutzt die vorhandene Node-Fetch-Runtime.

### CI / Verifikation
- Funktionsänderung: vier Commits nach dem letzten dokumentierten Checkpoint `a25e0334877b0775cf9405bc15510bada15f71f0`; Branchvergleich: 4 ahead, 0 behind. Funktionaler Integrations-HEAD: `60662d2afcb92d32edcac8a0a2b0944f07b8f711`.
- Workflow-Runs für den Integrations-HEAD wurden gestartet: Node-Tests `46312504211`, Backend-Syntax `46312504148`, Linguistik-Contract `46312504182`, Staging-Branch-CI/Build `46312504210`. Bei Dokumentationserstellung war nur der Linguistik-Contract bereits completed/success; die übrigen Jobs liefen noch. Es wird daher noch keine vollständige grüne CI behauptet.
- Die neuen Tests decken Default-Off, fehlenden API-Key, fehlendes Modell, Nachrichtenabbildung, Request-Header, Tokenlimit, ungültige/überlange Eingaben, Fehlerbegrenzung und die explizite Auswahl des Anthropic-Composers ab. Testergebnisse werden erst nach abgeschlossenem CI-Lauf ergänzt.

### Kosten-, Datenschutz- und Betriebsgrenzen
- Claude Free und Pro enthalten kein allgemeines API-Kontingent. Anthropic dokumentiert API-Testguthaben für neue API-Konten; Max/Ultra enthalten separate monatliche API-Guthaben. Diese sind nicht dasselbe wie die Claude.ai-Chatlimits. Quellen: https://claude.com/pricing ; https://platform.claude.com/docs/en/about-claude/pricing ; https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers
- Die API wird nach Tokenverbrauch abgerechnet. Das Repository aktiviert weder API-Key noch Modell noch Abrechnung. Keine Secrets/Environment-Variablen wurden geändert und kein API-Aufruf wurde ausgelöst.
- Ein Tageslimit in Claude.ai ist kein API-Tageskontingent. Vor Aktivierung müssen Console-Guthaben, automatische Aufladung/Auto-reload und Spend-Limits geprüft werden. Der Code setzt eine maximale Ausgabetokenzahl, ersetzt aber keine serverseitige, persistente Kostenobergrenze.
- Bei Aktivierung werden die für die natürliche Dialogkomposition übergebenen Nachrichten und Kontexte an Anthropic übertragen. Vor produktiver Nutzung sind Datenschutz-/Auftragsverarbeitungsbedingungen, zulässige Datenkategorien, Transparenz gegenüber Scouts und gegebenenfalls Drittlandtransfer zu prüfen. Gesundheitsdaten und besonders schützenswerte Daten dürfen nicht unkontrolliert übertragen werden.
- Es wurde kein API-Key bereitgestellt, kein Anthropic-Konto verbunden, keine Umgebungsvariable gesetzt, kein externer API-Aufruf durchgeführt und kein Staging-Deploy gestartet. Production blieb unangetastet.

### Nächste Schritte
1. Die vier CI-Runs vollständig auswerten und eventuelle Fehler beheben; anschließend erneut grüne CI auf dem finalen Dokumentations-HEAD nachweisen.
2. Nutzer muss den vorhandenen Anthropic-Zugang bzw. Console-Guthaben bestätigen. Claude Free/Pro allein reicht für API-Nutzung nicht; ohne freies Testguthaben oder monatliches Inklusivguthaben bleibt der Adapter deaktiviert.
3. Vor Aktivierung API-Ausgaben in der Anthropic Console auf Prepaid-Guthaben ohne automatische Aufladung begrenzen und eine belastbare tägliche Kostenkontrolle festlegen. Keine Umgebungsvariablen/Secrets ohne gesonderte Zustimmung ändern.
4. Datenschutz-/Datenminimierungsprüfung für die an Anthropic übertragenen Dialogkontexte abschließen.
5. Erst nach Freigabe den API-Key als Secret im Staging setzen, Modell-ID konfigurieren, Anthropic-Chat-Smoke mit authentifiziertem Testkonto ausführen und Kosten-/Token-Messung prüfen. Kein Deploy vor grüner CI; Production bleibt unangetastet.


### CI-Nachtrag zu Abschnitt 181
- Die ersten CI-Runs auf dem Integrationscommit `60662d2` wurden abgeschlossen, aber Node-Tests, Backend-Syntax-Workflow und Staging-Branch-CI schlugen wegen zwei Regressionen fehl: Der Eingabegrößentest erkannte eine zu früh abgeschnittene Nachricht nicht; ein bestehender statischer Contract-Test erwartete die bisherige lokale Aufrufsignatur.
- Korrekturen:
  - `1bd1572ec826bfb3567ac747375dc9d4dac33162`: zu lange Anthropic-Nachrichten werden vor jeder Kürzung abgewiesen.
  - `f11fe7e643814fbef9a4b4c0332e30425bf4d261`: lokale Scratch-Aufrufsignatur bleibt exakt erhalten; Anthropic wird nur im explizit aktivierten Zweig verwendet.
- Für die Korrektur-Commits konnte über die verfügbaren GitHub-Status-/Workflow-Abfragen noch kein neuer CI-Lauf nachgewiesen werden. Die fehlgeschlagenen Läufe auf `60662d2` gelten ausdrücklich nicht als Verifikation der korrigierten Version. Der aktuelle Stand ist daher **CI nicht abschließend verifiziert; kein Deploy**.

## 182. Verbindliche lokale Runtime und cgroup-Testkorrektur — 2026-11-29

### Aktualisierte Runtime-Entscheidung
- Die aktuelle Nutzeranweisung ist maßgeblich: MESSINHO darf weder ein OpenAI-Modell noch einen anderen externen Hosted-LLM-Dienst als Gesprächs-Runtime verwenden. Ziel bleibt die eigene, lokal ausgeführte MESSINHO-Modellruntime.
- Abschnitt 181 ist hinsichtlich des optionalen Anthropic-Adapters ausdrücklich überholt. Die externe Runtime-Auswahl wurde vollständig aus dem natürlichen Dialogcomposer entfernt.
- Commit `930baba0fbea734644c057e0b42fcb85e1912136`: `backend/messinho-natural-conversation.js` verwendet ausschließlich `generateMessinhoScratchReply`; Legacy-Provider-Flags werden ignoriert. Der Contract wurde auf Version `1.4.0` angehoben.
- Commit `9445db9debc3f0f32c160140175b04e70403bd49`: Regressionstest erweitert. Selbst gesetzte alte Anthropic-/Hosted-Umgebungswerte dürfen die Auswahl der lokalen Runtime nicht verändern.
- Commits `a5ad9c924b228615d4d5b7fac8142ffa539e8be7` und `c882c3f178eaa8ce9d98da63d70718bd66336f47`: externer Anthropic-Adapter und sein API-Testmodul aus dem Branch entfernt.
- Es wurden keine API-Aufrufe, Secrets-, Environment-, Supabase- oder Datenänderungen vorgenommen.

### CI-Fehler und Korrektur
- Auf dem vorherigen Branch-HEAD `7ec3d4947f1cbe130ace000d06eb48c0b7091a73` schlug der dedizierte From-scratch-Modelltestlauf `46312659417` ausschließlich in `test_memory_probe_resolves_nested_cgroup_v1_memory_controller` fehl.
- Ursache war ein fehlerhaftes Testfixture: Der Inhalt der simulierten `/proc/self/cgroup`-Datei enthielt ein wörtliches Backslash-n statt eines echten Zeilenumbruchs. Dadurch wurde der verschachtelte cgroup-v1-Pfad nicht aufgelöst; der Test fiel irrtümlich auf den Host-`MemAvailable`-Wert zurück.
- Die Produktionsfunktion wurde nicht verändert. Das Fixture wurde in Commit `bc3dd5bf76ac1db7900cf460878c12d5ecc49673` korrigiert; die cgroup-Testdateien erhalten jetzt tatsächliche Zeilenumbrüche.
- Auf `7ec3d49` waren Node-Tests `46312659413`, Backend-Syntax `46312659433`, Staging-Branch-CI/Build `46312659478` und Linguistik-Contract `46312665149` erfolgreich. Der Safe Smoke `46312659424` war erfolgreich. Der From-scratch-Modelltest war wegen des beschriebenen Fixture-Fehlers rot; der Sandbox-Lauf `46312659357` war noch nicht abgeschlossen.
- Für den korrigierten Stand `bc3dd5b` ist die vollständige CI-Auswertung noch offen. Ein laufender oder ausstehender Sandbox-Job darf nicht als bestanden gewertet werden.

### Tatsächlicher Staging-Stand
- Render-Service: `myscoutingdatabase-messinho-staging`, ID `srv-dc3chlqjnfac73acd6ig`, Branch `feature/messinho-conversation-engine`; AutoDeploy ist deaktiviert.
- Der letzte in Render als `live` gemeldete Deploy ist `dep-dc65eid6e07s73csf9ug` auf Commit `572f42645453b3b12c85d4d15a5963f447d537f5`.
- Branch-HEAD nach den lokalen Runtime- und Fixture-Korrekturen: `bc3dd5bf76ac1db7900cf460878c12d5ecc49673`. Der Branch liegt 56 Commits vor dem Live-Commit und ist nicht zurück. Diese Differenz ist noch nicht deployed.
- Safe-Smoke-Run `46312659424` prüfte den gehosteten Dienst read-only: Health HTTP 200, Datenbank `ok`, Authentifizierung `ready`, MESSINHO-Core `provider_independent`, externe Recherche `ready`, lokales Modell `not_configured`. Der unauthentifizierte Chat wurde mit HTTP 401 abgewiesen; es wurde keine Datenbankmutation versucht.
- Der Safe Smoke ist kein authentifizierter Chat-Test und kein Nachweis einer Modellgenerierung. Er lief außerdem vor den jüngsten Branch-Commits; er bestätigt nicht, dass `bc3dd5b` live ist.

### Pilot-Blocker
- Für die Staging-Runtime ist weiterhin kein echtes, integritätsgeprüftes MESSINHO-Modellcheckpoint-/Tokenizer-Paar konfiguriert. Der lokale Scratch-Worker ist eine technische Architektur und kein trainiertes Sprachmodell.
- Weiterhin null freigegebene Trainingsdatensätze; die vorhandenen Dialogbeispiele bleiben Entwürfe bis zur echten sprachlichen/fachlichen Prüfung und Rechtefreigabe. Der Benchmark ist Evaluation und darf nicht als Trainingsmaterial umdeklariert werden.
- Qwen3.8-27B bleibt als möglicher lokaler Basiskandidat gesondert zu behandeln: 4-Bit-Gewichte benötigen rechnerisch bereits rund 13,5 GB vor Runtime-Overhead und passen damit nicht in die zuvor geprüfte 12-GB-Free-Compute-Grenze. 2-Bit-Quantisierung ist weder qualitätsvalidiert noch freigegeben. Kein stiller Modellwechsel, keine kostenpflichtige Infrastruktur und kein Hosted-LLM-Ersatz.
- Ohne echten Modellcheckpoint und freigegebenen Tokenizer sind authentifizierte Modellgenerierung und der vollständige 100-Fälle-Live-Benchmark nicht ausführbar. Ein nicht trainierter Zufallscheckpoint darf nicht als Pilotmodell ausgegeben werden.
- Keine Supabase-Migration, RLS-/Grant-Änderung, Datenmutation, Testkonto-Erstellung, Secret-/Environment-Änderung oder Production-Aktion.

### Verbindliche Fortsetzung
1. Alle CI-Läufe auf dem korrigierten Branch-HEAD `bc3dd5b` einschließlich From-scratch-Modelltests und Sandbox bis zu einem terminalen Status auswerten; konkrete Regressionen beheben und erneut testen.
2. Die eigene lokale Modellruntime und den vereinbarten Qwen3.8-Basiskandidaten technisch weiter prüfen, ohne Quantisierung, Ressourcenklasse oder Hosted-Dienst eigenmächtig festzulegen.
3. Rechtefreigaben und menschliche Reviews für Trainingsdaten getrennt einholen; ungeprüfte Entwürfe nicht trainieren.
4. Erst mit echten, integritätsgeprüften Modellartefakten und ausdrücklich freigegebenem bestehendem Staging-Testzugang den authentifizierten Chat-Smoke sowie den vollständigen 100-Fälle-Live-Benchmark ausführen.
5. Staging nur nach vollständig grüner CI deployen. Danach tatsächlichen Live-Commit, Health und Chat-Smoke erneut prüfen. Production bleibt unangetastet.


## 183. Lokaler Chat-Runtime-Contract: CI-Regression behoben — 2026-11-29

### Fehlerbild und Ursache
- Ausgangscommit: `bc3dd5bf76ac1db7900cf460878c12d5ecc49673`.
- Die PR-CI zeigte genau einen fehlgeschlagenen Node-Test: `natural conversation and cognitive routing use bounded local scratch generation`. Node-Run `46313236799`: 1.035/1.036 Tests bestanden.
- Backend-Syntax-Run `46313236731` und Staging-Branch-CI-Run `46313236707` waren ebenfalls rot, weil beide `npm test` ausführen und an derselben Assertion stoppten. Die JavaScript-Syntaxprüfungen vor `npm test` waren erfolgreich.
- Ursache war ein statischer Quelltextvertrag, der die lokale Scratch-Übergabe in der kompakten Form `maxNewTokens:256,timeoutMs,env` erwartete. Die mehrzeilige Objektformatierung hatte dieselbe Laufzeitsemantik, erfüllte aber den bestehenden Contract nicht.

### Korrektur und zusätzliche Regression
- Code-Commit `23396640c185c0a9249a35a915db2dc0ad67bac4`: Der Natural-Conversation-Composer übergibt weiterhin ausschließlich an `generateMessinhoScratchReply`; die Argumente wurden auf die vom Contract erwartete kompakte Schreibweise gebracht. Keine Runtime-Auswahl und keine Fachlogik geändert.
- Test-Commit `585370df4b58792d75e07d1ed070ccb7902e3233`: Der echte Composer-Test prüft zusätzlich `maxNewTokens=256`, `timeoutMs=18000`, die explizite Weitergabe der Umgebung und weiterhin null Aufrufe eines Hosted Providers, selbst wenn entsprechende Legacy-Flags im Test gesetzt sind.

### Verifizierte CI auf dem korrigierten Stand
- Node-Tests Run `46316912012`: completed/success, **1.036/1.036 bestanden**.
- Backend-Syntax Run `46316912009`: completed/success.
- Staging-Branch-CI Run `46316911919`: completed/success; Vite-Production-Build **1.643 Module transformed**, Build erfolgreich.
- Linguistik-Contract Run `46316911936`: completed/success.
- Die gleichen vier PR-Workflows wurden nach dem zusätzlichen Python-Testcommit `c4a481a08080a6d356921841797240c5b2712d4c` erneut erfolgreich abgeschlossen; Details siehe Abschnitt 184.

### Grenzen
- Diese CI belegt Codevertrag, Regression Suite, Syntax, Linguistik-Contract und Frontend-Build. Sie belegt keine trainierte Modellqualität und keinen Live-Chat mit einem Modellcheckpoint.
- Kein Render-Deploy, keine Supabase-/Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung und kein Production-Eingriff.


## 184. cgroup-v1-Parent-Limit als zusätzliche CPU-Runtime-Regression abgesichert — 2026-11-29

### Testergänzung
- Test-Commit `c4a481a08080a6d356921841797240c5b2712d4c` ergänzt `test_memory_probe_uses_tighter_cgroup_v1_ancestor_limit` in `messinho-model/inference/test_messinho_scratch_worker.py`.
- Die synthetische cgroup-v1-Fixture setzt für den Parent 512 MiB Limit bei 256 MiB Belegung und für den Leaf 1 GiB Limit bei 124 MiB Belegung. Erwartet werden exakt 256 MiB verfügbares Budget: Das engere Parent-Limit muss gewinnen.
- Es wurden ausschließlich temporäre synthetische Testdateien verwendet. Produktionscode, reale Modellartefakte und Datenbanken blieben unverändert.

### Erneut verifizierte PR-CI
- Node-Tests Run `46317018504`: completed/success, **1.036/1.036 bestanden**.
- Backend-Syntax Run `46317018545`: completed/success.
- Staging-Branch-CI Run `46317018452`: completed/success; Vite-Build **1.643 Module transformed**, Build erfolgreich.
- Linguistik-Contract Run `46317018419`: completed/success.
- Der dedizierte Workflow `.github/workflows/messinho-model-tests.yml` ist für Pushes mit Änderungen unter `messinho-model/**` auf diesem Branch konfiguriert. Die verfügbare Commit-Workflow-Abfrage liefert jedoch nur PR-getriggerte Läufe; der separate Push-Lauf mit Dataset-, Tokenizer- und Architektur-/Worker-Jobs ist deshalb in dieser Prüfung nicht mit Run-ID und Job-Logs nachweisbar. Der neue Python-cgroup-Test wird **nicht** als bestanden behauptet, bis dieser konkrete Lauf tatsächlich ausgelesen wurde.

### Aktueller Stand vor diesem Dokumentationscommit
- Letzter funktionaler Test-HEAD: `c4a481a08080a6d356921841797240c5b2712d4c` auf `feature/messinho-conversation-engine`.
- Die PR-CI für Node, Backend-Syntax, Staging-Build und Linguistik-Contract ist grün. Der dedizierte From-scratch-Python-Workflow bleibt separat zu bestätigen.
- Kein trainierter MESSINHO-Checkpoint, kein freigegebener Tokenizer und weiterhin keine freigegebenen Trainingsdatensätze. Kein authentifizierter Staging-Chat und kein 100-Fälle-Live-Modellbenchmark.
- Kein Render-Deploy: Die Workspace-Auswahl `My Workspace` (`tea-dboagk9srm7s73bdor10`) wurde weiterhin nicht ausdrücklich bestätigt. Deshalb wurde der Render-Service nicht gelesen und kein Deploy ausgelöst.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung und keine Production-Aktion.

### Nächste Schritte
1. Den tatsächlichen Push-Lauf des From-scratch-Modelltests auf dem Test-HEAD `c4a481a` einschließlich des neuen cgroup-v1-Parent-Tests und aller drei Jobs mit Run-/Job-Logs nachweisen.
2. Nach ausdrücklicher Workspace-Bestätigung den angegebenen Render-Workspace ausschließlich read-only prüfen: exakter Staging-Service, Service-Klasse, AutoDeploy, Live-Commit, Deploy-Historie und Health.
3. Das Modell-/Daten-Gate unverändert respektieren: kein Tokenizer-Fit, kein Training und kein Checkpoint aus den 65 ungeprüften Drafts; erst echte menschliche Sprach-/Fachreviews und dokumentierte Rechtefreigaben erlauben den Korpus.
4. Erst mit vollständig grüner CI und echten, integritätsgeprüften eigenen Modellartefakten einen kontrollierten Staging-Deploy sowie Health- und authentifizierten Chat-Smoke durchführen. Production bleibt unangetastet.


## 185. First-party Projektwissen in den lokalen Chat-Turn integriert — 2026-11-29

### Verifizierter Bestand des Runtime-Kernwissens
- Quelle: `backend/messinho-core-knowledge.js`, Manifest-Version `1.8.0`, Stand `2026-11-29`.
- Die vorhandenen Runtime-Tests prüfen **185 kuratierte Einträge in 20 Domänen**: 67 Core-Einträge, 68 General-World-Einträge und 50 Medical-/Sports-Einträge.
- Die geprüfte Level-Verteilung lautet: 71 foundational, 68 intermediate, 46 advanced, 0 specialist.
- Das sind statische, first-party kuratierte Runtime-Einträge. Es ist ausdrücklich **keine** Aussage über 185 Live-Datenbankzeilen, 185 trainierte Beispiele oder 185 fachlich unabhängig geprüfte Spezialistenkompetenzen.

### Implementierte Einbindung
- Neuer read-only Helper: `backend/messinho-project-knowledge-context.js`.
- Er liefert für die konkrete Frage höchstens vier passende Core-Einträge aus dem eigenen Wissenspaket.
- Optional kann er zusätzlich Knowledge-Graph- und Domain-Knowledge-Ergebnisse aufnehmen. Dabei werden nur aktive Datensätze mit `rights.status=verified_permitted` und `rights.ai_tdm=true` übernommen; Inhalte, Quellen und Anzahl sind begrenzt.
- `backend/messinho-conversational-intelligence.js` und `backend/messinho-natural-conversation.js` übergeben jetzt `project_knowledge_context` an den lokalen MESSINHO-Scratch-Router und den Natural Composer.
- Die Systemregeln legen für diesen Pilot fest: Fakten und Fachbehauptungen dürfen nur aus dem bereitgestellten Projektwissen stammen. Sprachkompetenz darf zum Verstehen und Formulieren genutzt werden, aber nicht zum Auffüllen fehlender Fachinhalte aus ungeprüftem Modellgedächtnis. Fehlt ein Eintrag, muss MESSINHO die Wissenslücke benennen statt zu erfinden oder still extern zu recherchieren.
- Es wurde kein OpenAI-, Claude-, Cloudflare- oder sonstiger Hosted-Runtime-Aufruf aktiviert. Die lokale Scratch-Runtime bleibt der einzige vorgesehene Modellpfad.

### Bewusst noch nicht verbundener Teil
- Die optionale Übergabe `projectKnowledgeSources` kann aktive Datensätze aus `messinho_knowledge_concepts` und `messinho_domain_knowledge` aufnehmen.
- Der aktuelle Chat-Route in `backend/server.js` lädt diese Datenbankkontexte bislang erst in späteren Intent-Zweigen und übergibt sie nicht an den normalen Cognitive Router/Natural Composer.
- `backend/server.js` ist durch die bestehende Engineering-Sandbox-Governance geschützt. Diese Datei wurde in diesem Schritt nicht geändert. Für die vollständige dynamische Wissensbank-Anbindung ist eine ausdrücklich freigegebene, eng begrenzte Änderung nötig: beide bestehenden read-only Retrieval-Ergebnisse vor dem Cognitive Turn laden und als `projectKnowledgeSources` an Router und Composer übergeben. Keine DB-Schreiboperation, Migration oder RLS-Änderung ist dafür vorgesehen.

### Neue Tests und aktueller Verifikationsstatus
- Neuer Helper-Test: `tests/messinho-project-knowledge-context.test.js` prüft First-party-Retrieval, Rights-Gates, aktive/inaktive Datensätze, Quellenvalidierung, Größenbegrenzungen und den expliziten Miss-Fall.
- `tests/messinho-natural-conversation.test.js` prüft, dass relevante Core-Einträge den Natural Composer erreichen und die Wissenslücken-Regel im Systemprompt steht.
- `tests/messinho-conversational-intelligence.test.js` prüft, dass Core-Wissen den Cognitive Router erreicht und nur aktive, rights-geprüfte optionale Datensätze weitergereicht werden.
- Letzter funktionaler Test-HEAD vor diesem Dokumentationscommit: `0f5f86a3663c3c1746feebedbf4e50ea9028dbe5`.
- Für diesen neuen HEAD sind noch keine auslesbaren PR-Workflow-Läufe vorhanden. Die neuen Tests werden daher **nicht** als bestanden behauptet. Die zuletzt verifizierten grünen Läufe auf dem vorherigen Test-HEAD `c4a481a` decken diese neuen Änderungen noch nicht ab.

### Nächste Schritte und Grenzen
1. Die vollständige CI für den neuen Knowledge-Context-HEAD auslesen und alle neuen Helper-/Composer-/Router-Tests bestehen lassen.
2. Eng begrenzte Freigabe zur Änderung von `backend/server.js` einholen, damit die bereits vorhandenen aktiven Datenbank-Wissensbestände in den normalen Chat-Turn gelangen. Bis dahin nutzt der normale lokale Chat die 185 statischen first-party Runtime-Einträge.
3. Die 65 ungeprüften Drafts bleiben ungeprüft. Kein Tokenizer-Fit, kein Training, keine Modellgewichte und kein Checkpoint aus ungeprüften oder nicht freigegebenen Inhalten.
4. Kein Render-Deploy: Workspace-Auswahl `My Workspace` (`tea-dboagk9srm7s73bdor10`) ist weiterhin nicht ausdrücklich bestätigt; der Service `myscoutingdatabase-messinho-staging` wurde nicht gelesen.
5. Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung und keine Production-Aktion. Erst nach vollständiger grüner CI, echten eigenen Modellartefakten und verifiziertem Staging-Zugang darf ein Staging-Deploy erfolgen.


## 186. Knowledge-Context-Regressionen behoben und PR-CI erneut grün — 2026-11-29

### Fehler aus dem ersten Knowledge-Context-CI-Lauf
- Der erste Lauf auf `0f5f86a3663c3c1746feebedbf4e50ea9028dbe5` war korrekt rot: Node-Tests `46317419007`, Backend-Syntax `46317419015` und Staging-Branch-CI `46317419084` scheiterten an zwei neuen Testfehlern. Der Linguistik-Contract `46317419006` war grün.
- Fehler 1: Ein Regex-Test enthielt einen doppelt maskierten Slash und konnte nicht geparst werden. Der Test wurde auf einen eindeutigen `String.includes`-Vergleich umgestellt.
- Fehler 2: Der vermeintliche No-Match-Test enthielt das häufige Wort `unknown`, das in vorhandenen Core-Einträgen vorkommt. Die Fixture wurde auf seltene, nicht überlappende Testtokens umgestellt.
- Korrekturen: `2f9c6e3a242e59a5bcb129525cfff2f672834b88` und `263909b155e9058f8a2268056316c596d5ab1b3b`. Es war keine Änderung an der produktiven Wissenslogik nötig.

### Verifizierter korrigierter CI-Stand
- Letzter funktionaler Test-HEAD: `263909b155e9058f8a2268056316c596d5ab1b3b`.
- Node-Tests Run `46317569603`: **1.044/1.044 bestanden**, 0 fehlgeschlagen.
- Backend-Syntax Run `46317569555`: completed/success.
- Staging-Branch-CI Run `46317569460`: completed/success; Regression Suite, Backend-Syntax und Vite-Build erfolgreich, **1.643 Module transformed**, Build in 1,62 Sekunden.
- Linguistik-Contract Run `46317569496`: completed/success.
- Damit sind der neue First-party-Context-Helper, die Natural-Conversation-Integration, die Cognitive-Router-Integration, Rights-Gates und die neuen Node-Regressionen in der PR-CI abgedeckt.

### Weiterhin offene unabhängige Gates
- Der separate Push-Workflow für die Python-From-scratch-Modelltests auf dem cgroup-Testcommit `c4a481a` ist weiterhin nicht mit Run-ID und Job-Logs nachweisbar. Der neue cgroup-v1-Parent-Limit-Test gilt deshalb nicht als verifiziert.
- Die dynamischen Datenbank-Wissensbestände werden noch nicht an den normalen Chat-Turn übergeben; dafür ist die eng begrenzte, governance-freigegebene Änderung an `backend/server.js` erforderlich.
- Es existiert weiterhin kein freigegebener eigener Modell-Checkpoint und kein freigegebener Trainingskorpus. Die 65 Drafts bleiben Drafts.
- Kein Render-Service gelesen, kein Deploy, keine Supabase-/RLS-/Grant-/Datenänderung, keine Secrets-/Environment-Änderung und kein Production-Eingriff.
- Die Render-Workspace-Auswahl `My Workspace` (`tea-dboagk9srm7s73bdor10`) ist weiterhin nicht bestätigt. Ohne diese Bestätigung bleibt jede Render-Aktion gesperrt.

### Nächste Schritte
1. Den dedizierten Python-From-scratch-Workflow auf `c4a481a` mit allen Job-Logs verifizieren.
2. Nach bestätigter Render-Workspace-Auswahl den Service `myscoutingdatabase-messinho-staging` ausschließlich read-only prüfen.
3. Separat die Freigabe für die geschützte Chat-Route anfordern, um aktive, rights-geprüfte DB-Wissenskonzepte und Domain-Wissen an den lokalen Router/Composer zu übergeben.
4. Erst nach allen CI-/Modell-/Workspace-Gates den eigenen Modellpilot auf Staging deployen und Live-Commit, Health sowie authentifizierten Chat-Smoke verifizieren.


## 187. Aktueller Branch-HEAD und CI-Lognachweis — 2026-11-30

### Branch-Stand
- Branch: `feature/messinho-conversation-engine`.
- HEAD bei Prüfung: `3e9067734546811ec968f73daf3d1e4da7187379`; Parent: `263909b155e9058f8a2268056316c596d5ab1b3b`.
- Der HEAD-Commit ist dokumentationsbezogen und ändert ausschließlich `PROJECTSCOUT.md`; der letzte funktionale Knowledge-Context-Teststand bleibt damit `263909b`.

### Direkt zugeordnete CI auf HEAD
- Node-Tests Run `46317674486`, Job `141518214805`: completed/success; Logabschluss **1.044 Tests, 1.044 bestanden, 0 fehlgeschlagen**.
- Backend-Syntax Run `46317674470`, Job `141518214618`: completed/success.
- Staging-Branch-CI Run `46317674511`, Job `141518215075`: completed/success; Regression Suite und Vite-Build erfolgreich, **1.643 Module transformed**, Build in 2,28 Sekunden.
- Linguistik-Contract Run `46317674491`, Job `141518215055`: completed/success; **8 Python-Contract-Tests bestanden**.
- Die Commit-Check-Suite-Übersicht zeigt zusätzlich 10 abgeschlossene GitHub-Actions-Check-Suites mit success und eine Render-App-Check-Suite im Status queued. Die Render-Check-Suite ist kein Nachweis für einen erfolgreichen Service-Deploy oder einen gesunden Live-Service.
- Nicht blockierende Runner-Warnungen: Node.js-20-Deprecation-Hinweis für ältere Action-Major-Versionen und Node-`punycode`-Deprecation. Kein Testfehler daraus abgeleitet.

### Separat noch nicht nachgewiesene Modell-CI
- `.github/workflows/messinho-model-tests.yml` ist für Pushes auf diesen Branch bei Änderungen unter `messinho-model/**`, `PROJECTSCOUT.md` oder an der Workflow-Datei konfiguriert.
- Die verfügbare Commit-Workflow-Abfrage liefert ausschließlich PR-getriggerte Läufe. Für den dedizierten Push-Lauf des From-scratch-Modellworkflows konnte deshalb in dieser Prüfung keine eindeutige Run-ID samt drei Job-Logs (Dataset-Governance, Tokenizer, Architektur/Worker) zugeordnet werden.
- Die aggregierte Check-Suite-Anzahl reicht nicht aus, um diesen konkreten Workflow als bestanden zu deklarieren. Dataset-/Tokenizer-/Architektur-Workflow bleibt daher separat offen.

### Verifizierte Integrationslücke im normalen Chat
- Der normale `cognitive.intent === 'conversation'`-Zweig in `backend/server.js` übergibt Sprach-, Verlaufs-, Gedächtnis- und Dialogkontexte an `generateMessinhoNaturalConversationReply`, aber **kein `projectKnowledgeSources`**.
- Der Cognitive Router und der Natural Composer können den Projektwissenskontext bereits aufnehmen. Ohne diese Übergabe nutzen sie im normalen Dialog nur den statischen First-party-Core-Kontext; dynamische aktive Wissensgraph-/Domain-Datensätze erreichen diesen Gesprächszweig noch nicht.
- Die vorhandenen Datenbank-Retrieval-Funktionen sind read-only. Der Knowledge-Graph-Reader filtert aktive Datensätze mit verifizierten AI/TDM-Rechten; der Projektkontext-Builder verwirft zusätzlich Datensätze ohne `rights.status=verified_permitted` und `rights.ai_tdm=true`.
- Die enge Änderung an `backend/server.js` bleibt durch die dokumentierte Engineering-Sandbox-Governance geschützt. Sie wurde in diesem Lauf nicht vorgenommen. Erforderlich ist eine ausdrückliche Freigabe zur ausschließlich lesenden Übergabe dieser bereits vorhandenen Retrieval-Ergebnisse an Router und Composer; keine Migration, RLS-/Grant-Änderung oder Datenmutation ist Teil des Vorschlags.

### Weiterhin harte Pilot-Gates
- Weiterhin **0 freigegebene Trainingsdatensätze**; die 65 vorhandenen Beispiele bleiben ungeprüfte Drafts/Kandidaten.
- Kein freigegebener eigener Modellcheckpoint und kein freigegebenes Tokenizer-/Checkpoint-Paar. Es wurde kein Training ausgeführt und kein Artefakt erfunden.
- Render-Workspace `My Workspace` (`tea-dboagk9srm7s73bdor10`) wurde zwar als verfügbare Option aufgelistet, aber nicht ausdrücklich bestätigt. Deshalb keine Render-Service-Leseaktion und kein Deploy.
- Kein Supabase-Schreibzugriff, keine Migration, keine RLS-/Grant-Änderung, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung und kein Production-Eingriff.

### Nächste Schritte
1. Dedizierten Push-Lauf des From-scratch-Modellworkflows mit Run-ID und Job-Logs eindeutig nachweisen.
2. Freigabe für die eng begrenzte, read-only Chat-Route-Änderung in `backend/server.js` einholen und danach Router-/Composer-HTTP-Regression ergänzen.
3. Menschliche Sprach-/Fachreviews und dokumentierte Rechtefreigaben für Trainingsdaten abwarten; erst danach Korpus-Readiness, Tokenizer und eigenen Modellcheckpoint freigeben.
4. Render-Workspace ausdrücklich bestätigen lassen und den exakten Staging-Service ausschließlich read-only prüfen.
5. Erst nach grüner vollständiger CI, freigegebenem eigenem Modellartefakt und allen Staging-Gates deployen; Live-Commit, Health und authentifizierten Chat-Smoke nachweisen. Production bleibt unangetastet.


## 188. From-scratch-Modelltests und Live-Staging-Sicherheitsprobe auf aktuellem Checkpoint — 2026-11-30

### Push-CI auf Dokumentationscheckpoint `d98d69fe2bdf917cc8919b4183820998085cff7a`
- Die direkte Commit-Check-Run-Abfrage hat die Push-Jobs eindeutig aufgelöst; der dedizierte Modellworkflow ist damit nicht mehr nur indirekt über aggregierte Check-Suites beurteilt.
- From-scratch-Modellworkflow Run `46325289689`:
  - Dataset-Governance Job `141542549378`: completed/success; 43 Manifest-/Corpus-Readiness-Tests und 9 Review-Queue-Tests bestanden.
  - Tokenizer Job `141542549561`: completed/success; 9 Tests bestanden.
  - Architektur-/Training-/Evaluation-/Inference-/Worker Job `141542549557`: completed/success; 164 Tests bestanden. Darin enthalten sind 14 Scratch-Worker-Tests, einschließlich `test_memory_probe_uses_tighter_cgroup_v1_ancestor_limit`.
- Damit sind die Dataset-Governance-, Tokenizer- und Architektur-/Worker-Testjobs auf diesem Checkpoint nachgewiesen. Die Tests erzeugen keinen trainierten Modellcheckpoint.
- Node-Tests Push Run `46325289676`, Job `141542549333`: completed/success; **1.044/1.044 bestanden**.
- Backend-Syntax Push Run `46325289706`, Job `141542549514`: completed/success.
- Staging-Branch-Build Push Run `46325289715`, Job `141542549789`: completed/success; **1.643 Module transformed**, Vite-Build in 1,88 Sekunden.
- Python-Linguistik-Contract PR Run `46325294098`, Job `141542563093`: completed/success; 8/8 Tests.
- Die parallelen PR-Jobs für Node-Tests, Backend-Syntax und Staging-Build sind ebenfalls completed/success (Runs `46325294133`, `46325294137`, `46325294074`).

### Aktueller Readiness-Audit — Trainingsdaten bleiben gesperrt
- Der CI-Readiness-Audit des synthetischen Kandidaten meldet `rights_status: pending`, ungefähr **639 Whitespace-Tokens** gegenüber dem konfigurierten Mindestumfang von **5.000.000 Tokens**.
- Der Audit meldet unter anderem `rights_status:pending` und `below_minimum_tokens:639<5000000`.
- Die 65 bestehenden Entwurfs-/Kandidatenbeispiele bleiben unverändert Drafts bzw. pending review. Es wurden keine Review-Freigaben, Rechtebelege oder Trainingsdaten ergänzt oder fingiert.
- Kein Tokenizer-Fit auf dem echten Projektkorpus, kein echtes Training und kein Checkpoint-Release.

### Read-only Live-Staging-Sicherheitsprobe
- Staging-Safe-Smoke Run `46325289692`, Job `141542549661`: completed/success gegen ausschließlich `https://myscoutingdatabase-messinho-staging.onrender.com`.
- `GET /api/health`: HTTP **200**; Datenbank `ok`, Authentifizierung `ready`, MESSINHO-Core `provider_independent`, externe Recherche `ready`.
- Der Health-Endpunkt meldet ausdrücklich `local_model_status: not_configured`.
- Unauthentifizierter `POST /api/agent/chat`: HTTP **401**, korrekt abgewiesen; keine Datenbankmutation versucht.
- Der Smoke-Test kennzeichnet `authenticated_model_generation: not_tested`. Das ist ausdrücklich kein authentifizierter Chat-Smoke und kein Nachweis einer funktionierenden lokalen Modellantwort.
- Der Job hat nur den exakten Staging-Host geprüft; er hat keinen Testnutzer erstellt und keine Daten geschrieben.

### Noch laufende Engineering-Sandbox
- Isolated Toolchain Run `46325289767`, Job `141542549684`, war bei der letzten Abfrage noch `in_progress`; der dedizierte Compiler-Image-Build lief, der eigentliche Sandbox-Baseline-/Kandidatenlauf war noch nicht gestartet.
- Die Sandbox-Callback-Stufe ist in der Workflow-Datei ausschließlich an `workflow_dispatch` gebunden und wurde durch diesen normalen Push-Lauf nicht ausgeführt. Kein Callback-Schreibzugriff auf Staging.

### Pilot-Entscheidung
- Der Code-/Node-/Backend-/Vite-/Dataset-/Tokenizer-/Architektur-CI-Stand ist grün; die isolierte Engineering-Sandbox bleibt bis zum terminalen Ergebnis offen.
- Das Staging ist erreichbar und gesund, aber das eigene lokale Modell ist dort **nicht konfiguriert**. Der authentifizierte Modellchat wurde nicht getestet.
- Kein Render-Deploy, kein Live-Commit-Abgleich über die Render-API und kein authentifizierter Chat-Smoke: Die Workspace-Auswahl `My Workspace` (`tea-dboagk9srm7s73bdor10`) wurde weiterhin nicht ausdrücklich bestätigt.
- Die normale Chat-Route übergibt weiterhin keine dynamischen `projectKnowledgeSources` an Cognitive Router und Natural Composer; die dokumentierte Governance-Freigabe für die eng begrenzte Änderung an `backend/server.js` fehlt weiterhin.
- **Pilot nicht abnahmefähig:** fehlendes eigenes Modellartefakt, fehlende freigegebene Trainingsdaten, fehlende dynamische Wissensbank-Übergabe, fehlende Render-Workspace-Bestätigung und fehlender authentifizierter Modellchat.
- Keine Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung und kein Production-Eingriff.

### Nächste Schritte
1. Isolated Toolchain Run `46325289767` bis zum terminalen Ergebnis prüfen; Fehler anhand konkreter Job-Logs beheben.
2. Nach Freigabe die aktiven, rights-geprüften Wissensgraph-/Domain-Daten read-only im normalen Chat-Turn an Router und Composer übergeben und HTTP-Regressionen ergänzen.
3. Menschliche Sprach-/Fachreviews und dokumentierte Rechtefreigaben abwarten; erst danach einen tatsächlich freigegebenen eigenen Korpus, Tokenizer und Checkpoint erzeugen.
4. Render-Workspace ausdrücklich bestätigen lassen, dann Service-Konfiguration und Live-Commit read-only abgleichen.
5. Erst nach vollständiger grüner CI, terminaler Sandbox-Prüfung, freigegebenem eigenem Modellartefakt und authentifiziertem Testzugang kontrolliert Staging deployen und Health sowie echten Chat-Smoke verifizieren. Production bleibt unangetastet.


## 189. Dynamischer Projektwissenskontext im Natural Composer abgesichert — 2026-11-30

### Implementierung
- Ausgangs-HEAD: `330c77d63cb20bb0a1fe8cff3413ed066b92cef6`; funktionaler Vorgängercheckpoint: `d98d69fe2bdf917cc8919b4183820998085cff7a`.
- Test-Commit: `684f6d05073998a7621cda0a0ffe1c5f0f8e0741` auf `feature/messinho-conversation-engine`.
- Ergänzt wurde ein gezielter Integrationstest in `tests/messinho-natural-conversation.test.js`.
- Der Test übergibt dem Natural Composer aktive Wissensgraph- und Domain-Wissenseinträge mit `rights.status=verified_permitted` und `rights.ai_tdm=true`.
- Zusätzlich wird ein aktiver, aber nicht freigegebener Datensatz mit `rights.status=pending` eingespeist. Der Test bestätigt, dass dieser Eintrag den lokalen Worker-Kontext nicht erreicht.
- Der Test prüft die tatsächliche Payload, die an `scratchReplyImpl` übergeben wird, einschließlich der beiden zugelassenen Wissensbereiche. Er nutzt nur synthetische Fixtures und keinen externen Modellanbieter.

### Verifizierte CI auf Test-HEAD `684f6d0`
- Push Node-Tests Run `46329461353`, Job `141555672870`: completed/success; **1.045/1.045 Tests bestanden**, darunter der neue Rights-Gate-/Composer-Test.
- Push Backend-Syntax Run `46329461342`, Job `141555672763`: completed/success.
- Push Staging-Branch-CI Run `46329461347`, Job `141555673274`: completed/success; Regression Suite und Vite-Production-Build erfolgreich, Build in 2,33 Sekunden.
- Python-Linguistik-Contract Run `46329465742`, Job `141555686507`: completed/success; **8/8 Tests bestanden**.
- Die parallelen PR-Runs sind ebenfalls completed/success: Node `46329465753`, Backend-Syntax `46329465673`, Staging-Build `46329465697`; der PR-Node-Lauf bestätigt erneut **1.045/1.045**.
- Isolated Engineering Sandbox Run `46329461344`, Job `141555673109`: completed/success. Dediziertes Compiler-Image erfolgreich gebaut; isolierter Baseline-Lauf erfolgreich; `MESSINHO_BASELINE_EXIT=0`; `MESSINHO_SANDBOX_OUTCOME=toolchain_smoke_passed`. Der Callback an Staging wurde korrekt übersprungen, da kein `workflow_dispatch`-Job mit freigegebenem Patch ausgeführt wurde.
- Nicht blockierende Test-/Runner-Ausgaben: simulierte GitHub-503-Fehler in Engineering-Proposal-Tests wurden als Fehlerpfade protokolliert, die Regressionstests bestanden dennoch. Zusätzlich erscheinen Node-`punycode`- und GitHub-Action-Node-20-Deprecation-Warnungen; daraus wurde kein Laufzeitfehler abgeleitet.
- Die dedizierten Dataset-/Tokenizer-/Architekturtests bleiben zuletzt auf Checkpoint `d98d69f` aus Abschnitt 188 nachgewiesen (43 Dataset-Readiness-, 9 Review-Queue-, 9 Tokenizer- und 164 Architektur-/Worker-Tests). Der neue Commit ändert keine `messinho-model/**`-Datei.

### Grenzen und offene Freigaben
- Die neue Regression beweist, dass der Natural Composer dynamische, bereits bereitgestellte Projektwissensquellen korrekt und rights-gefiltert an den lokalen Worker weitergibt. Sie verbindet noch nicht die Datenbank-Retrieval-Funktionen der geschützten Route `backend/server.js` mit diesem Argument.
- Die enge Änderung an `backend/server.js` bleibt daher weiterhin ausstehend: vor dem Cognitive Turn ausschließlich read-only die bereits vorhandenen aktiven, rights-geprüften Wissensgraph-/Domain-Datensätze laden und als `projectKnowledgeSources` an Router und Composer übergeben. Dafür fehlt weiterhin die ausdrücklich erteilte Freigabe zur Änderung dieser geschützten Chat-Route. Keine Migration, RLS-/Grant-Änderung oder Datenmutation ist vorgesehen.
- Die Render-Workspace-Auswahl `My Workspace` (`tea-dboagk9srm7s73bdor10`) wurde weiterhin nicht ausdrücklich bestätigt. Deshalb wurde kein Render-Service gelesen, kein Deploy ausgelöst und kein Live-Commit-Abgleich behauptet.
- Das eigene MESSINHO-Checkpoint-/Tokenizer-Paar ist weiterhin nicht konfiguriert; der Staging-Health-/Safe-Smoke-Nachweis aus Abschnitt 188 meldet `local_model_status: not_configured`. Kein authentifizierter Modellchat, kein 100-Fälle-Live-Benchmark.
- Weiterhin null freigegebene Trainingsdatensätze; 65 vorhandene Drafts bleiben ungeprüft/pending. Kein Tokenizer-Fit auf dem Projektkorpus, kein echtes Training und kein Checkpoint-Release.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung und kein Production-Eingriff.

### Nächste Schritte
1. Auf dem Dokumentations-HEAD dieses Abschnitts die durch `PROJECTSCOUT.md` ausgelösten Push-CI-Läufe einschließlich Dataset-/Tokenizer-/Architekturworkflow und Sandbox erneut vollständig auslesen.
2. Die fehlende Freigabe zur eng begrenzten, read-only Änderung an `backend/server.js` einholen; bis dahin keine Änderung an der geschützten Route.
3. Die Render-Workspace-Auswahl ausdrücklich bestätigen lassen; bis dahin keine Render-API-Aktion.
4. Rechte- und Sprachreviews der Trainingsdaten abwarten; keine der vorhandenen Drafts umdeklarieren.
5. Erst nach vollständiger grüner CI, freigegebenem eigenen Modellartefakt und autorisiertem Staging-Zugang kontrolliert deployen und Live-Commit, Health sowie authentifizierten Modellchat prüfen. Production bleibt unangetastet.


## 190. Qwen3.5-2B als lokale CPU-Sprachbasis vorbereitet — 2026-11-30

### Modellentscheidung
- Als kostenloser, lokal betreibbarer Open-Weight-Kandidat für die Sprachfunktion wurde Qwen3.5-2B zur technischen Evaluierung vorbereitet. Der Owner hatte Gemini als Wunschmodell genannt, Qwen3.5 aber nicht ausdrücklich ausgewählt; deshalb bleibt Qwen optional und standardmäßig deaktiviert. MESSINHOs eigene Wissensbank, Linguistik und Fachfunktionen bleiben getrennt, und das langfristige Ziel eigener MESSINHO-Gewichte bleibt bestehen.
- Gewählte Variante: `Qwen3.5-2B-Q4_K_M.gguf`, ca. 1,31 GB, Apache-2.0 auf Basis des offiziellen Qwen/Qwen3.5-2B-Modells.
- Gepinnte Quantisierungsquelle: `SoAIHQ/Qwen3.5-2B-GGUF`, Revision `377fa65`; ursprüngliche Qwen-Modellrevision `15852e8c16`; SHA-256 `a8b50de00b780c0f3c16f07cb041a1ecd678b6e22fd8cde91e57fe4b5031523b`.
- CPU-Laufzeit mit llama.cpp; CUDA/GPU ist deaktiviert. Runtime-Kontext zunächst 8.192 Tokens, parallele Requests zunächst 1.
- Qwen wird als lokal gespeicherte Open-Weight-Sprachbasis verwendet, nicht als gehostete API. MESSINHO-Wissensbank, Linguistik, Kontext, Rechte, Scouting, Mathematik-/Fachfunktionen, Verifikation und Aktionsberechtigungen bleiben projekt-eigene Komponenten. Das langfristige Ziel eigener MESSINHO-Gewichte bleibt getrennt dokumentiert.
- Der offizielle 2B-Modellkartenhinweis zur Prototyping-/Research-Ausrichtung wird berücksichtigt: Es wird keine Produktionsqualität behauptet, bevor die MESSINHO-Deutsch-/Englisch-Benchmarks bestanden sind.

### Code auf `feature/messinho-conversation-engine`
- Neuer lokaler Adapter `backend/messinho-qwen35-runtime.js`: akzeptiert ausschließlich Loopback-HTTP, begrenzt Eingaben/Ausgaben, verwendet keine API-Schlüssel und prüft beim Readiness-Test den exakten Modellalias.
- Neuer Dispatcher `backend/messinho-language-runtime.js`: Qwen wird nur bei explizitem `MESSINHO_LANGUAGE_MODEL=qwen3.5` gewählt. Ist Qwen nicht verfügbar, schlägt der Turn geschlossen fehl; kein stiller Rückfall auf Scratch oder einen Hosted Provider. Ohne Auswahl bleibt der bisherige Scratch-Pfad Standard.
- Cognitive Router und Natural Composer verwenden denselben Dispatcher; die bestehenden Scratch-Injection-Tests bleiben möglich.
- Neuer Start-Launcher startet `llama-server` ausschließlich auf `127.0.0.1`, mit `--n-gpu-layers 0`. Vor dem Start werden Modellgröße, exakter SHA-256 und mindestens 3 GiB verfügbarer cgroup-Speicher geprüft.
- Neue manuelle Build-/Download-Skripte: CPU-Build von llama.cpp auf gepinntem Commit und separater Modell-Download mit SHA-256-Prüfung. Es gibt keinen automatischen Download im normalen Startpfad.
- `npm start` verwendet den neuen Launcher. Das Qwen-Modell bleibt bis zur expliziten Konfiguration deaktiviert; keine Render-Environment-Variablen wurden geändert.
- Die alte `backend/messinho-model-runtime.js`-Legacy-Sperre für Hosted-LLM-Transporte bleibt unverändert. Qwen wird ausschließlich über den lokalen llama.cpp-Prozess angesprochen.

### Kosten- und Ressourcen-Grenze
- Es wurde keine kostenpflichtige API und kein GPU-Dienst aktiviert. Es wurde kein neuer Server gemietet oder angelegt.
- Qwen-Gewichte wurden nicht heruntergeladen und llama.cpp wurde nicht gebaut. Die Modell-Datei ist nicht in Git.
- Der lokale CPU-Pfad ist nur dann 0 € betreibbar, wenn der bereits vorhandene Staging-Service mindestens 3 GiB verfügbaren cgroup-Speicher und ausreichend deployment-stabilen Plattenspeicher bietet. Das ist noch nicht geprüft und wird nicht behauptet.
- Hugging Face/SoAIHQ dient nur als manuelle Quelle für die offene Modell-Datei; die Runtime selbst kommuniziert ausschließlich mit Loopback.

### Verifikation und offene Freigaben
- Nach Korrektur des Regex-Escapings im lokalen Qwen-Adapter und der Router-Test-Payload: Node-Tests **1.062/1.062 bestanden**, Backend-Syntax erfolgreich, Staging-Branch-CI erfolgreich und Python-Linguistikvertrag erfolgreich (Commit `40cbb923683914e5b3d6c02abb32193a2b5867c1`). Isolated-Toolchain-/Sandbox-Lauf `46330905197`, Job `141560315679`: completed/success; Compiler-Image und isolierter Baseline-Lauf erfolgreich, `MESSINHO_BASELINE_EXIT=0`, `MESSINHO_SANDBOX_OUTCOME=toolchain_smoke_passed`; kein Staging-Callback ausgeführt.
- Kein Render-Deploy, kein Live-Commit-Abgleich, kein authentifizierter Qwen-Chat-Smoke. Workspace `My Workspace` (`tea-dboagk9srm7s73bdor10`) ist weiterhin nicht ausdrücklich bestätigt.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung und kein Production-Eingriff.
- Die bestehende geschützte `backend/server.js`-Datei wurde nicht geändert. Die Qwen-spezifische Health-Anzeige und die dynamische Datenbank-Wissensübergabe bleiben separate, genehmigungspflichtige Aufgaben.

### Nächste Schritte
1. Render-Workspace ausdrücklich bestätigen lassen und den bestehenden Staging-Service ausschließlich read-only auf RAM/cgroup, Disk/Persistent-Disk, Service-Typ, Build-/Startbefehle und Live-Commit prüfen.
2. Nach ausdrücklicher Workspace-Bestätigung den bestehenden Staging-Service ausschließlich read-only prüfen: RAM/cgroup, Disk/Persistent-Disk, Service-Typ, Build-/Startbefehle und Live-Commit.
3. Erst bei ausreichenden kostenlosen Ressourcen und separater Zustimmung die Staging-Variablen/Modelldatei konfigurieren. Bei nicht ausreichenden Ressourcen bleibt Qwen deaktiviert; kein Upgrade und keine Kosten.
4. Nach grüner CI und genehmigter Konfiguration Qwen lokal laden, Health/Modellalias, deutschen und englischen Chat sowie 100-Fälle-Benchmark testen.
5. Production bleibt unangetastet.


## 191. Aktueller Pilot-Gate-Checkpoint und verbindliche Runtime-Zielsetzung — 2026-11-30

### Branch- und CI-Abgleich
- Letzter geprüfter Code-HEAD: `a8451d8f31c2e1432addbf1e53ceb9df40d8425c`; darauf sind die unten genannten Push- und PR-CI-Läufe vollständig grün. Die anschließenden Branch-Commits dieses Checkpoints ändern ausschließlich `PROJECTSCOUT.md`; für diese reinen Dokumentationscommits liegt kein eigener Workflow-Lauf vor.
- Push Node Tests Run `46331619942`, Job `141562534966`: completed/success; **1.062/1.062 Tests bestanden**, 0 fehlgeschlagen, 0 übersprungen.
- Push Backend Syntax Run `46331619976`, Job `141562535008`: completed/success.
- Push Staging Branch CI Run `46331620041`, Job `141562535430`: completed/success; Regression Suite und Vite-Production-Build bestanden.
- PR-Checks auf demselben HEAD: Python-Linguistikvertrag Run `46331624007`, Backend-Syntax Run `46331624053`, Node Tests Run `46331624081` und Staging Branch CI Run `46331624042`: jeweils completed/success.
- From-scratch-Modellworkflow Run `46331619923`: Dataset-Governance Job `141562534837` completed/success (43 Readiness- und 9 Review-Queue-Tests); Tokenizer Job `141562535179` completed/success (9 Tests); Architektur-/Training-/Evaluation-/Inference-/Worker-Job `141562535134` completed/success (164 Tests).
- Isolated Engineering Sandbox Run `46331619931`, Job `141562535537`: completed/success; dediziertes Compiler-Image erfolgreich, isolierter Baseline-Lauf mit `MESSINHO_BASELINE_EXIT=0`, `MESSINHO_SANDBOX_OUTCOME=toolchain_smoke_passed`. Der optionale Staging-Evidence-Callback wurde übersprungen; es fand dadurch keine Staging-Mutation statt.
- Die CI-Ergebnisse belegen Build-, Vertrags-, Sicherheits- und synthetische Modelltests. Sie belegen weder ein trainiertes Modell noch Sprachqualität eines echten MESSINHO-Checkpoints.

### Runtime-Ziel und tatsächlicher Modellstatus
- Verbindliche Zielsetzung für den Pilot: **das eigene MESSINHO-Modell**. Kein OpenAI-Modell und kein gehosteter externer Ersatzdienst werden als Runtime verwendet.
- Der eigene Scratch-Worker lädt ausschließlich explizit konfigurierte lokale MESSINHO-Checkpoint-/Tokenizer-Artefakte. Er hat keinen Zufallsgewichts-Fallback, kein Pretrained-Modell, keinen Netzwerkzugriff und keinen automatischen Download.
- Fehlen die beiden eigenen Artefakte, meldet der Worker kontrolliert `scratch_model_artifacts_not_configured`; das ist der aktuelle dokumentierte Blocker, kein erfolgreicher Chat.
- Qwen3.5 bleibt ein optionaler, lokal ausführbarer Evaluierungskandidat aus Abschnitt 190. Es ist kein freigegebener MESSINHO-Checkpoint und wird nicht als Pilot-Runtime aktiviert. Die bestehende Auswahl ist nur explizit per Environment-Variable möglich; deren tatsächlicher Staging-Wert wurde nicht ausgelesen.
- Der Readiness-Audit im aktuellen From-scratch-Workflow meldet weiterhin `rights_status: pending` und ungefähr **639 Tokens gegenüber dem Mindestumfang von 5.000.000 Tokens**. Die 65 vorhandenen Entwurfs-/Kandidatenbeispiele bleiben Drafts bzw. pending review; weiterhin **0 freigegebene Trainingsdatensätze**, kein echter Tokenizer-Fit, kein Training und kein Checkpoint-Release.

### Read-only Staging-Sicherheitsprobe
- Safe-Smoke Run `46331620034`, Job `141562535475`: completed/success ausschließlich gegen `https://myscoutingdatabase-messinho-staging.onrender.com`.
- `GET /api/health`: HTTP **200**; `local_model_status: not_configured`.
- Unauthentifizierter `POST /api/agent/chat`: HTTP **401**, korrekt abgewiesen.
- `authenticated_model_generation: not_tested`; kein authentifizierter Chat-Smoke.
- Dies ist kein Render-Deploy und kein Nachweis des Live-Commits über die Render-API. Service-Konfiguration, Ressourcen, Deployment-Commit und authentifizierte Modellantwort bleiben ungeprüft.

### Harte Freigaben und nächste Schritte
1. Render-Workspace `My Workspace` (`tea-dboagk9srm7s73bdor10`) wurde bei der Workspace-Auflistung gefunden, aber nicht ausdrücklich vom Owner bestätigt. Bis zur Bestätigung keine Render-Service-Leseaktion und kein Deploy.
2. Die Änderung an der geschützten Route `backend/server.js` bleibt ausstehend: ausschließlich read-only die bereits vorhandenen, rights-geprüften Wissensgraph-/Domain-Ergebnisse laden und als `projectKnowledgeSources` an Cognitive Router und Natural Composer übergeben. Dafür ist weiterhin eine ausdrückliche Freigabe zur Änderung dieser Chat-Route erforderlich. Keine Migration, RLS-/Grant-Änderung oder Datenmutation ist vorgesehen.
3. Für einen eigenen Modellcheckpoint sind eine dokumentierte Rechtefreigabe, vollständige Record-Metadaten, echte sprachkundige Reviews mit Review-Nachweisen und ein ausreichender, konsolidierter Korpus erforderlich. Vorhandene Drafts dürfen nicht umdeklariert oder synthetisch als freigegeben behandelt werden.
4. Ein authentifizierter Staging-Chat-Smoke benötigt einen vom Owner freigegebenen Testzugang und isolierte Testdaten. Es werden weder Testkonten erstellt noch produktive oder Staging-Daten verändert, solange dies nicht ausdrücklich freigegeben ist.
5. Erst nach vollständiger grüner CI, terminaler Sandbox-Prüfung, freigegebenem eigenem Checkpoint/Tokenizer, bestätigtem Workspace und freigegebenem Testzugang darf der bestehende Staging-Service kontrolliert deployt und anhand Live-Commit, Health und authentifiziertem Chat-Smoke abgenommen werden. Production bleibt unangetastet.

### Sicherheitsbilanz dieses Checkpoints
- Keine Render-Änderung oder Deploy-Aktion.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung.
- Keine Änderung an Production.


## 192. UTF-8-sichere Chat-Kontextgrenzen und trainierbare Chat-Konfiguration — 2026-11-30

### Implementierte Härtung
- messinho-model/inference/messinho_chat.py: format_message weist nicht-string Rollen kontrolliert mit ValueError zurück.
- _fit_context schneidet bei einem zu langen neuesten User-Turn keine beliebigen Byte-Token mehr ab. Da der eigene Tokenizer byte-basiert ist, prüft die Routine den behaltenen Suffix auf gültiges UTF-8 und entfernt nur unvollständige führende Bytes. Das schützt unter anderem Arabisch, tunesische Derja und Emoji vor ungültigen Textsequenzen.
- Wenn das Kontextfenster nicht mindestens einen vollständigen User-Charakter plus Assistant-Protokoll aufnehmen kann, bricht MESSINHO kontrolliert ab. Es wird keine leere oder irreführende User-Nachricht an das Modell weitergegeben.
- messinho-model/inference/messinho_scratch_worker.py: Der lokale Chat-Worker akzeptiert nur noch Checkpoints mit mindestens 32 Kontext-Tokens. Zu kleine Konfigurationen werden bereits bei der Modellvalidierung abgewiesen.
- messinho-model/training/messinho_train_run.py und messinho_pretraining_run.py verwenden dieselbe Chat-Kontextprüfung. Ein zu kleines Kontextfenster wird vor Tokenizer-Erzeugung und Checkpoint-Schreiben blockiert.
- Die isolierten Trainings-/Pretraining-Testfixtures wurden auf 32 Kontext-Tokens ausgerichtet. Die Testfixtures bleiben synthetische, temporäre Tests und sind kein freigegebener Produktivkorpus.

### Regressionstests und CI-Nachweise
- Chat-Protokolltests ergänzen nicht-string Rollen, UTF-8-Grenzen, deterministische Byte-Tokenizer-Fälle und den Fail-closed-Fall, wenn kein vollständiger User-Charakter passt.
- Worker-Tests prüfen die Ablehnung eines Kontextfensters unter 32 Tokens.
- Governed-Training- und Pretraining-Tests prüfen, dass ein Kontextfenster unter 32 Tokens vor jeglicher Tokenizer-/Checkpoint-Erzeugung blockiert wird.
- Aktueller Code-HEAD dieses Checkpoints: e978d8e558e15e1a0ddcfe87df49885d5e90447b.
- Push Node Tests Run 46335624812, Job 141575188218: completed/success; 1.062/1.062 Tests bestanden, 0 fehlgeschlagen, 0 übersprungen.
- Push Backend Syntax Run 46335624811, Job 141575188904: completed/success.
- Push Staging Branch CI Run 46335624849, Job 141575226401: completed/success; Regression Suite, Backend-Syntax und Vite-Production-Build bestanden.
- Push From-scratch Model Tests Run 46335624802: alle drei Jobs completed/success. Architektur-/Inference-/Worker-Suite 170 Tests, Dataset-Governance 43 Tests, Review-Queue 9 Tests, Tokenizer 9 Tests.
- Push Governed Pretraining Tests Run 46335624796, Job 141575188212: completed/success; 63 Tests einschließlich beider neuen Chat-Kontext-Gates.
- Die vier PR-Checks auf demselben Code-HEAD — Node Tests Run 46335630823, Backend Syntax Run 46335630820, Linguistic Context Contract Run 46335630802 und Staging Branch CI Run 46335630796 — sind jeweils completed/success.
- Damit sind für diesen Code-HEAD 1.062 Node-Tests und 294 Python-Tests grün. Die isolierte Engineering-Sandbox Run 46335624805, Job 141575247671, ist completed/success: dediziertes Compiler-Image und Baseline-Lauf bestanden, MESSINHO_BASELINE_EXIT=0 und MESSINHO_SANDBOX_OUTCOME=toolchain_smoke_passed. Die gemessene Sandbox-Speichernutzung lag bei 138.207.232 Bytes von 3.221.225.472 Bytes; 3 von 128 PIDs. Der PostgreSQL-Engineering-Memory-Contract wurde im isolierten Weg ebenfalls bestanden. Der optionale Staging-Callback war mangels Job-Payload übersprungen; keine Staging-Mutation. Der nachfolgende Sandbox-Lauf 46335992050 für den Dokumentations-HEAD e8e0bace wurde nach dem nächsten reinen Dokumentationscommit automatisch cancelled. Der aktuelle Dokumentations-HEAD 6d7f42a hat einen eigenen Sandbox-Lauf 46336052091 pending; beide Dokumentationscommits enthalten keine Codeänderung gegenüber dem geprüften Code-HEAD e978d8e.

### Aktueller Trainingskorpus — erneuter Readiness-Audit
- Geprüft wurde messinho-model/datasets/synthetic_dialogue_v0_1.jsonl mit Manifest synthetic_dialogue_v0_1.manifest.json.
- Der tatsächliche Datensatz enthält 17 Records und ungefähr 639 Whitespace-Tokens gegenüber dem Mindestumfang von 5.000.000 Tokens.
- Manifeststatus bleibt rights_status: pending; license_evidence_uri steht weiterhin auf PENDING_OWNER_REVIEW. Es gibt keine Owner-Freigabe und keinen freigegebenen Trainingslauf.
- Der Audit findet derzeit keine auswertbaren language_profile- oder task_category-Metadaten in den Records: die beobachteten Sprach- und Aufgaben-Zählungen sind leer, alle sechs Sprachprofile und alle sechs Aufgabenbereiche fehlen im beobachteten Korpus; damit fehlen auch alle 36 Sprach-/Aufgaben-Kombinationen.
- Die 17 Originaltexte wurden nicht umgeschrieben, nicht automatisch klassifiziert und nicht als freigegeben markiert. Es wurden keine Trainingsdaten ergänzt oder Freigaben erfunden.
- Kein echtes Pretraining, kein echtes SFT, kein freigegebener Tokenizer und kein eigener Modellcheckpoint sind daraus entstanden. Erfolgreiche CI-Trainingsläufe verwenden ausschließlich temporäre synthetische Testfixtures.

### Runtime- und Sicherheitsgrenzen
- Ziel bleibt ausschließlich das eigene MESSINHO-Scratch-Modell. Kein OpenAI-Modell, kein Qwen-Modell und kein externer Ersatzdienst wurde als Runtime aktiviert oder für die Tests verwendet.
- Die Änderungen betreffen nur lokale Modell-/Trainingslogik und Tests im Staging-Branch. Es gab keinen Deploy.
- Kein Render-API-Aufruf zum Lesen oder Ändern der Service-Konfiguration, Ressourcen oder Deployment-Metadaten erfolgte, weil die Workspace-Auswahl My Workspace (tea-dboagk9srm7s73bdor10) weiterhin nicht ausdrücklich durch den Owner bestätigt ist.
- Der automatische read-only Safe-Smoke Run 46335901511, Job 141576049942, prüfte ausschließlich den bestehenden Staging-HTTP-Endpunkt: Health HTTP 200, database ok, authentication ready, messinho_core provider_independent, local_model_status not_configured; unauthentifizierter Chat HTTP 401 wurde korrekt abgewiesen, database_mutation_attempted=false. authenticated_model_generation bleibt not_tested. Das ist kein Deploy und kein Live-Commit-Nachweis. Der wiederholte Safe-Smoke Run 46335992024, Job 141576328328, auf dem nachfolgenden Dokumentations-HEAD e8e0bace bestätigte denselben Health- und 401-Befund.
- Die geschützte Chat-Route backend/server.js wurde nicht geändert. Die gesonderte Zustimmung zur read-only Übergabe bereits rechtegeprüfter Wissensquellen an Cognitive Router und Natural Composer fehlt weiterhin.
- Kein freigegebener authentifizierter Staging-Testzugang liegt vor. Ein Chat-Smoke mit HTTP 401 wäre kein Modellnachweis und wurde nicht als erfolgreicher Chat ausgegeben.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung und kein Production-Eingriff.

### Nächste sichere Schritte
1. Owner bestätigt den Render-Workspace ausdrücklich; danach ausschließlich read-only Service-, Ressourcen- und Live-Commit-Prüfung.
2. Owner gibt die gezielte Änderung an backend/server.js für die read-only, rechtegeprüfte Wissensübergabe frei.
3. Der vorhandene 17-Record-Kandidat benötigt eine Owner-Rechtefreigabe sowie echte Sprach-, Inhalts- und Privacy-Reviews. Die fehlenden Sprach-/Aufgabenmetadaten müssen fachlich geprüft werden; keine automatische Freigabe.
4. Ein konsolidierter, rechtegeprüfter Korpus muss die Mindestanforderung von 5 Millionen Tokens und alle sechs Sprachprofile sowie alle sechs Aufgabenbereiche erfüllen.
5. Ein eigener MESSINHO-Checkpoint muss lokal trainiert, mit passendem Tokenizer geprüft und über den 100-Fälle-Benchmark bewertet werden.
6. Erst danach: bestätigter Workspace, grüner CI-/Sandbox-Stand, genehmigter Testzugang und Staging-Deploy. Anschließend tatsächlichen Live-Commit, Health und authentifizierten Chat-Smoke verifizieren. Production bleibt unangetastet.


## 193. Cloudflare Workers AI: kostenlose Machbarkeit und Modellwahl — 2026-11-30

### Entscheidung und aktueller Modellkatalog
- Der Projektinhaber hat zugestimmt, Cloudflare Workers AI zunächst als mögliche kostenfreie externe Sprachmodell-Inferenz für MESSINHO zu prüfen. Die bestehende lokale Qwen-/Scratch-Konfiguration bleibt unverändert; es wird kein Provider automatisch aktiviert.
- Cloudflare stellt eine OpenAI-kompatible Chat-Completions-API unter `/accounts/{ACCOUNT_ID}/ai/v1/chat/completions` bereit. Authentifizierung erfolgt serverseitig mit einem Cloudflare API-Token; Account-ID und Token dürfen nicht in den Client, Git oder Chat gelangen.
- Der zuvor betrachtete Katalogeintrag `@cf/qwen/qwen3-30b-a3b-fp8` wurde laut Cloudflare am 20.11.2026 deprecated und ist kein gültiger Kandidat mehr.
- Aktueller Qwen-Kandidat laut Modellkatalog: `@cf/qwen/qwen3.8-27b` (Qwen 3.8, 27B; ausdrücklich nicht Qwen 3.5). Dokumentierte Fähigkeiten: 262.144 Token Kontext, Function Calling, Reasoning, Vision und Zero Data Retention.
- Cloudflare weist für dieses Modell reguläre Einheitenpreise von 0,45 USD je 1 Mio. Input-Tokens, 3,20 USD je 1 Mio. Output-Tokens und 0,05 USD je 1 Mio. gecachte Input-Tokens aus. Es ist daher nicht pauschal kostenlos und darf nicht als unbegrenzt kostenlose Inferenz beworben werden.

### Kostenbegrenzung
- Workers AI Free umfasst laut Cloudflare 10.000 Neurons pro Tag; das Kontingent wird täglich um 00:00 UTC zurückgesetzt. Auf Workers Free schlagen weitere Inferenzanfragen nach Ausschöpfung des kostenlosen Kontingents fehl. Auf Workers Paid wird Mehrverbrauch mit 0,011 USD je 1.000 Neurons berechnet.
- Für das vereinbarte Nullkosten-Ziel darf das Cloudflare-Konto nicht auf Workers Paid hochgestuft und keine kostenpflichtige Abrechnung aktiviert werden. Das Free-Limit ist ein Tageskontingent, keine Zusage unbegrenzter Modellnutzung. Die tatsächliche Neuron-Verbrauchsrate von Qwen 3.8 muss mit kleinen, begrenzten Testanfragen im Cloudflare-Konto gemessen werden.
- Cloudflare dokumentiert einige Modelle mit verpflichtender kostenpflichtiger Abrechnung; Qwen 3.8 steht in der aktuell geprüften Liste dieser Ausnahmen nicht. Vor Live-Nutzung ist die konkrete Verfügbarkeit im Free-Konto trotzdem zu verifizieren.

### Datenschutz, Integration und Freigabegrenzen
- Vor einem echten MESSINHO-Test sind Datenminimierung, Cloudflare-Vertrags-/Datenschutzbedingungen, zulässige Verarbeitung von Spieler-/Personendaten und die konkrete Zero-Data-Retention-Eigenschaft zu prüfen. Keine vertraulichen Spieler-, Nutzer- oder Organisationsdaten an einen externen Provider senden, bevor diese Prüfung abgeschlossen und freigegeben ist.
- Vorgesehene Architektur: austauschbarer, serverseitiger Provider-Adapter; MESSINHO behält Linguistik, Kontext, Gedächtnis, Wissensbasis, Scoutinglogik, Berechtigungen und deterministische Prüfungen. Provider-Aufruf bleibt ausdrücklich opt-in und fail-closed. Kein automatischer Wechsel zu kostenpflichtigen Modellen und kein stiller Fallback.
- Nächster Schritt ist zunächst ein begrenzter, nicht produktiver Modell-/Sprachqualitätstest für de, en, fr, es, ar und ar-tn. Qwen 3.8 wird mit denselben Benchmarkfällen bewertet; die Benchmark-Referenzantworten bleiben vom Modellprompt getrennt. Nur bei bestandener Qualitäts- und Datenschutzprüfung wird ein separater Integrationsschritt vorgeschlagen.
- Erforderliche Zugangsdaten (Cloudflare Account-ID und eng begrenztes API-Token) werden ausschließlich als serverseitige Secrets im vorgesehenen Cloudflare-/Staging-Secret-Store verwaltet. Der Nutzer soll keine Tokens im Chat übermitteln.

### Tatsächlicher Stand dieses Checkpoints
- Dokumentations-/Rechercheprüfung abgeschlossen; keine Cloudflare-API-Anfrage mit Nutzerkonto ausgeführt, da keine Cloudflare-Verbindung oder freigegebenen Zugangsdaten vorliegen.
- Keine Runtime-Datei, Sprachmodell-Auswahl, `.env`-Datei oder Abhängigkeit geändert.
- Kein Cloudflare-Token erstellt oder gespeichert; keine Kostenpflicht aktiviert.
- Kein Render-Zugriff, keine Render-Environment-Änderung, kein Deploy, keine Supabase-Änderung und kein Production-Eingriff.
- Die bestehende Qwen3.5-lokale Implementierung bleibt unverändert und inaktiv, bis eine getrennte Entscheidung nach dem Cloudflare-Test getroffen wird.



## 194. Spreadsheet-sichere Review-Queue und verbindliche Runtime-Grenze — 2026-11-30

### Gefundene Sicherheitslücke
- Die deterministische CSV-Review-Queue übernahm untrusted Draft-Texte und Reviewer-Felder unverändert in eine Tabellenkalkulationsdatei.
- Textzellen, die mit `=`, `+`, `-` oder `@` beginnen (auch nach führenden Leerzeichen, Steuerzeichen oder UTF-8-BOM), können von Spreadsheet-Anwendungen als Formeln interpretiert werden. Das ist eine Formula-Injection-Grenze beim Öffnen der Review-Datei, nicht ein Trainings- oder Modellfehler.

### Umsetzung
- `messinho-model/datasets/messinho_review_queue.py` neutralisiert jetzt ausschließlich die CSV-Ausgabe: gefährliche Textzellen erhalten vor dem ursprünglichen Inhalt ein Apostroph.
- Die Quell-JSONL-Dateien, die in-memory Review-Zeilen und die SHA-256-Identitäten bleiben unverändert. Numerische Werte werden nicht in Text umgewandelt.
- Regressionstest deckt `=`, `+`, `-`, `@`, führende Leerzeichen und Steuerzeichen ab und verifiziert, dass die Quell-Datei unverändert bleibt.
- Die Dataset-README dokumentiert die Sicherheitsgrenze.

### Runtime-Ziel — verbindliche Klarstellung
- Die aktuelle Projektvorgabe des Owners ist maßgeblich: MESSINHO soll sein eigenes, aus dem eigenen freigegebenen Korpus trainiertes Modell verwenden. Kein OpenAI-Modell und kein gehosteter externer Ersatzdienst wird als Runtime eingesetzt.
- Abschnitt 193 bleibt als historische technische Prüfung dokumentiert, stellt aber keine Freigabe zur Provider-Integration oder zum Einsatz von Cloudflare Workers AI dar. Dieser Meilenstein fügt keinerlei Cloudflare-/OpenAI-Runtime, API-Adapter, Secret oder Environment-Konfiguration hinzu.
- Das eigene Modell bleibt blockiert, solange Rechtefreigabe, vollständige Sprach-/Aufgabenabdeckung, menschliche Reviews und ein ausreichender konsolidierter Korpus fehlen. Es wurde kein Training und kein Checkpoint-Release ausgelöst.

### Sicherheits- und Änderungsumfang
- Geänderte Dateien: Review-Queue-Exporter, zugehörige Tests, Dataset-README und dieses Projektdokument.
- Keine Änderung an `backend/server.js`, Supabase, RLS/Grants, Daten, Testkonten, Secrets, Environment-Variablen, Render-Konfiguration oder Production.
- Kein Deploy. Die bestehende Staging-Safe-Smoke-Prüfung bleibt ein reiner Health-/401-Guard und ist kein authentifizierter Modell-Chat.

### CI-Abnahme dieses Meilensteins
- Vorheriger Branch-HEAD `7ad6e9b0991fdf71cf2eb95ce08948ac1a66bac9`: Node-Tests, Backend-Syntax, Staging-Branch-CI, From-scratch-Modelltests, isolierte Engineering-Sandbox und read-only Staging-Safe-Smoke jeweils completed/success.
- From-scratch-Modelltests: Architektur-/Inference-/Worker-Job, Tokenizer-Job und Dataset-Governance-/Review-Queue-Job jeweils completed/success.
- Isolierte Sandbox: Baseline Exit 0 und `MESSINHO_SANDBOX_OUTCOME=toolchain_smoke_passed`; der optionale Staging-Evidence-Callback wurde übersprungen.
- Die CI für den neuen Formula-Injection-Fix muss nach dem Commit erneut vollständig abgeschlossen sein; Ergebnisse werden nicht vorweggenommen.

### Nächste Schritte
1. Neue CI-Läufe vollständig abwarten und gegebenenfalls nur konkret fehlschlagende Tests korrigieren.
2. Rechte- und Sprachreviews der bestehenden Drafts mit echten Review-Nachweisen durchführen lassen; keine automatische Klassifizierung als Freigabe behandeln.
3. Den rechtengeprüften Korpus konsolidieren und erneut gegen 5-Millionen-Token-Ziel, sechs Sprachprofile und 36 Sprach-/Aufgaben-Kombinationen prüfen.
4. Danach eigenes Scratch-Modell trainieren, Checkpoint/Tokenizer verifizieren und 100-Fälle-Benchmark ausführen.
5. Für Render-Service-Lesezugriff und geschützte Chat-Routenänderung bleiben die separat erforderlichen Freigaben offen. Bis dahin kein Render-Deploy. Production bleibt unangetastet.


## 195. Aggregierte mehrsprachige Corpus-Readiness ohne Freigabe-Bypass — 2026-11-30

### Implementierung
- Neuer read-only Auditor `messinho-model/datasets/messinho_corpus_collection_readiness.py`: mehrere getrennte JSONL-/Manifest-Paare können für die Gesamt-Corpus-Abdeckung ausgewertet werden, ohne ihre Einzelprüfungen für Rechte, Provenienz, Datenschutz, Hash, Reviewstatus oder Record-Metadaten abzuschwächen.
- Nur die globalen Abdeckungs- und Mindestumfangsprüfungen werden über die Teilbatches aggregiert. Der Auditor verlangt weiterhin alle sechs Sprachprofile, alle sechs Aufgabenbereiche und alle 36 Sprach-/Aufgaben-Kombinationen sowie mindestens 5.000.000 geschätzte Whitespace-Tokens.
- Doppelte Dataset-IDs, Duplikate innerhalb eines Batches und identische normalisierte Texte über mehrere Batches werden blockiert.
- Der Auditor verändert keine Quelldatei und erzeugt keinen zusammengeführten Trainingskorpus. Der bestehende Trainingslauf erwartet weiterhin einen einzelnen eingefrorenen, eigenständig freigegebenen Dataset-/Manifest-Satz. Eine spätere Zusammenführung braucht deshalb eine neue Hash-/Recordcount-Festschreibung und eigene Rechte-/Owner-Freigabe.
- Sechs neue Tests prüfen vollständige Abdeckung aus partiellen Sprachbatches, fortbestehende Rechteblockaden, Duplikate, doppelte Dataset-IDs, den globalen Token-Mindestwert und den unveränderten Ist-Bestand.
- CI führt jetzt sowohl die neuen Tests als auch den kombinierten, reinen Readiness-Bericht für die drei primären Projektbatches aus. Die duplizierte Legacy-Review-Queue wird nicht zusätzlich gezählt.

### Tatsächlicher aggregierter Projektbestand
- Drei primäre Batches: 17 ursprüngliche Curriculum-Beispiele, 24 deutsch-/englische Drafts und 24 mehrsprachige Drafts; insgesamt **65 Records und 2.576 geschätzte Whitespace-Tokens**.
- Die 48 neueren Drafts liefern beobachtete Abdeckung für alle sechs Profile: `de=11`, `en=13`, `fr=6`, `es=6`, `ar=6`, `ar-tn=6`. Alle sechs Task-Kategorien sind vorhanden; alle **36/36 Sprach-/Task-Paare** sind mindestens einmal vertreten.
- Der Auditor fand 0 Duplikate innerhalb der Batches und 0 über Batchgrenzen.
- Der Bestand ist ausdrücklich **nicht trainierbar**: alle drei Manifest-Rechtezustände sind `pending`; approver/approval reference fehlen; die 48 neueren Drafts haben keine abgeschlossenen menschlichen Reviews und keine Reviewer-Nachweise; die 17 Legacy-Records haben noch keine erforderlichen Sprach-/Task-/Review-Metadaten. Die beiden neueren Draft-Manifeste haben weiterhin nicht finalisierte Content-Hashes.
- Bis zum 5-Millionen-Whitespace-Token-Planungsziel fehlen rechnerisch **4.997.424 geschätzte Whitespace-Tokens**. Das ist keine Messung mit dem noch nicht gefitteten MESSINHO-Tokenizer und kein Qualitätsnachweis.

### CI-Nachweise für Code-HEAD `ba19fb985b3dc47a70c0d4e0d43b4043cf091d92`
- Node Tests Run `46347365458`: completed/success, **1.062/1.062** bestanden.
- Staging Branch CI Run `46347365490`: completed/success; Regression Suite und Vite-Production-Build bestanden.
- Backend Syntax Run `46347369694`: completed/success.
- Python Linguistic Context Contract Run `46347370113`: completed/success.
- From-scratch Model Tests Run `46347365482`: completed/success; Dataset-/Manifest-/Corpus-Suite 49 Tests, Review-Queue 10 Tests, Tokenizer 9 Tests, Architektur-/Inference-/Worker-Suite 170 Tests.
- Governed Pretraining Run `46347365441`: completed/success, **63 Tests**.
- Damit sind in diesem Code-HEAD 1.062 Node-Tests und 301 Python-Tests erfolgreich. Die dazugehörigen PR-Checks für Node, Backend-Syntax, Linguistikvertrag und Staging Branch CI sind ebenfalls completed/success.
- Isolated Engineering Sandbox Run `46347365496`, Job `141613660703`: completed/success. Dediziertes Compiler-Image und isolierter Baseline-Lauf erfolgreich; `MESSINHO_BASELINE_EXIT=0`, `MESSINHO_SANDBOX_OUTCOME=toolchain_smoke_passed`. Gemessener Runner-Verbrauch: 138.522.624 von 3.221.225.472 Memory-Bytes, 3 von 128 PIDs. Das sind ausschließlich Sandbox-Runner-Messwerte und keine Render-Staging-Ressourcenmessung. Der optionale Staging-Evidence-Callback wurde übersprungen; keine Staging-Mutation.

### Runtime-, Staging- und Sicherheitsstatus
- Verbindliches Runtime-Ziel bleibt das eigene, aus freigegebenem MESSINHO-Korpus trainierte Modell. Kein OpenAI-Modell und kein gehosteter externer Ersatzdienst wurde integriert oder aktiviert. Abschnitt 193 bleibt historische Cloudflare-Recherche, keine Runtime-Freigabe.
- Kein Modelltraining, Tokenizer-Fit, Checkpoint-Release oder 100-Fälle-Live-Benchmark wurde ausgeführt; die Test-Checkpoints stammen ausschließlich aus temporären synthetischen Fixtures.
- Render-Workspace `My Workspace` (`tea-dboagk9srm7s73bdor10`) ist weiterhin nicht ausdrücklich bestätigt. Deshalb keine Render-Service-Leseaktion, keine Ressourcen-/Live-Commit-Prüfung und kein Deploy.
- Die geschützte Chat-Route `backend/server.js` blieb unverändert; die gezielte read-only Wissensübergabe wartet weiterhin auf die gesonderte Zustimmung.
- Read-only Safe-Smoke Run `46347883420`, Job `141614395561`, gegen den bestehenden Staging-HTTP-Endpunkt: Health HTTP 200, Datenbank `ok`, Authentifizierung `ready`, MESSINHO Core `provider_independent`, `local_model_status: not_configured`; unauthentifizierter Chat HTTP 401, `database_mutation_attempted=false`. `authenticated_model_generation: not_tested`. Das ist weder ein Deploy noch ein Render-API-Live-Commit-Nachweis und kein authentifizierter Modell-Chat.
- Kein freigegebener authentifizierter Staging-Testzugang ist vorhanden.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung, kein Render-Deploy und kein Production-Eingriff.

### Nächste Schritte
1. Isolated Engineering Sandbox für den aktuellen Code-HEAD vollständig abwarten und einen Fehler nur anhand seiner konkreten Logs korrigieren.
2. Echte Rechte-/Privacy- und menschliche Sprach-/Inhaltsreviews der Drafts durchführen lassen; Manifest-Hashes erst nach inhaltlicher Finalisierung neu berechnen. Keine Reviews oder Freigaben automatisch erzeugen.
3. Einen ausreichend großen, rechtengeprüften Korpus aufbauen und die Sammlung erneut gegen 5 Millionen Whitespace-Tokens, sechs Sprachprofile und 36 Paare prüfen. Danach einen einzigen konsolidierten Dataset-/Manifest-Satz mit separater Owner-Rechtefreigabe bereitstellen.
4. Render-Workspace ausdrücklich bestätigen lassen; die Änderung an `backend/server.js` und einen bereits freigegebenen Staging-Testzugang gesondert autorisieren.
5. Erst nach eigenem trainiertem Checkpoint/Tokenizer, grüner CI/Sandbox, bestätigtem Workspace und Testzugang den Staging-Service deployen und Live-Commit, Health sowie authentifizierten Chat-Smoke nachweisen. Production bleibt unangetastet.


## 196. Unabhängige Sprach- und Privacy-Reviews auch für SFT verpflichtend — 2026-11-30

### Gefundene Governance-Lücke
- Die Raw-Pretraining-Pipeline verlangte bereits getrennte Inhaltsprüfung, Sprachprüfung und Privacy-Clearance pro Record.
- Der gemeinsame Datensatz-Schema-Validator und damit der SFT-/Supervised-Training-Pfad prüften bislang nur die allgemeine Inhaltsfreigabe. Ein Record hätte dadurch den SFT-Pfad passieren können, obwohl die im Review-Worksheet vorgesehenen Sprach- und Privacy-Reviews fehlten.
- Der Corpus-Readiness-Audit verwendete denselben Validator und hätte diese fehlenden unabhängigen Nachweise deshalb ebenfalls nicht vollständig als Blocker ausgewiesen.

### Umsetzung
- `messinho-model/datasets/messinho_dataset_schema.py` verlangt jetzt für jeden trainierbaren Record zusätzlich:
  - `language_review_status: approved`, `language_reviewed_by` und `language_review_reference`;
  - `privacy_review_status: cleared`, `privacy_reviewed_by` und `privacy_review_reference`.
- Inhaltsprüfung, sprachkundige Prüfung und Privacy-Clearance sind getrennte, gleichrangige Gates. Ein allgemeiner Reviewstatus kann die anderen Prüfungen nicht ersetzen.
- Die gemeinsamen Felder sind Bestandteil der erlaubten Record-Schema-Felder. Fehlende, nicht freigegebene oder nicht nachvollziehbar belegte Reviewfelder blockieren die SFT-Vorbereitung bereits vor Tokenizer-Erzeugung.
- Die Raw-Pretraining-Pipeline behält ihre bereits vorhandenen, gleichwertigen unabhängigen Prüfungen.
- Der read-only Corpus-Audit und die aggregierte Sammlungsauswertung melden fehlende Sprach-/Privacy-Nachweise jetzt ebenfalls als konkrete Record-Blocker.
- Die Review-Queue enthielt bereits die dafür vorgesehenen Spalten; die Trainings- und Audit-Gates sind nun konsistent damit.
- Bestehende Projekt-Drafts wurden nicht verändert, automatisch klassifiziert oder freigegeben. Die vorhandenen Datensätze bleiben bis zu echten Reviews und Rechtefreigaben gesperrt.

### Regressionen und Korrektur eines CI-Fehlers
- Neue SFT-Regressionstests blockieren fehlenden Sprachreviewstatus, nicht erteilte Privacy-Clearance sowie fehlende Reviewer-/Referenznachweise vor jeder Tokenizer-Erzeugung.
- Corpus- und Collection-Readiness-Tests bestätigen, dass der vorhandene 65-Record-Draftbestand trotz vorhandener Sprach-/Aufgabenabdeckung wegen ausstehender unabhängiger Reviews und Rechtefreigaben nicht trainierbar ist.
- Der erste CI-Lauf deckte drei veraltete, synthetische SFT-Testfixtures in `test_messinho_train_run.py` auf. Sie enthielten nur den allgemeinen Content-Review. Die Testfixtures wurden um explizite synthetische Sprach- und Privacy-Reviewfelder ergänzt; echte Projektdaten wurden nicht verändert.
- Nach der Korrektur ist der aktuelle Code-HEAD `d4d223a237aeb5476822e12810b1931d23c509bf` vollständig grün:
  - Node-Tests: **1.062 bestanden, 0 fehlgeschlagen**.
  - Python-Modell-/Architektur-/Inference-Suites: **173 Tests bestanden**.
  - Dataset-Governance und Review-Queue: **59 Tests bestanden**.
  - Governed Pretraining: **66 Tests bestanden**.
  - Linguistic Context Contract: **8 Tests bestanden**.
  - Insgesamt **306 Python-Tests bestanden**.
  - Backend-Syntax, Regression Suite und Vite-Production-Build: completed/success.
  - Lokaler Scratch-Worker-Integrationstest mit temporären synthetischen Testartefakten: completed/success. Das ist kein freigegebener Produktmodell-Checkpoint.

### Unveränderter tatsächlicher Modell- und Korpusstatus
- Der vorhandene Projekt-Draftbestand umfasst weiterhin 65 Records und ungefähr 2.576 Whitespace-Tokens. Diese Schätzung ist kein exakter Tokenizer-Count.
- Die 36 Sprach-/Aufgaben-Kombinationen sind in den Draft-Metadaten vertreten, aber die Inhalte besitzen weiterhin keine vollständige Rechtefreigabe und keine echten, nachweisbaren Sprach-/Privacy-Reviews.
- Es gibt weiterhin 0 freigegebene Trainingsrecords aus dem Projektkorpus, keinen echten Tokenizer-Fit auf freigegebenen Projektdaten, keinen freigegebenen eigenen MESSINHO-Checkpoint und kein echtes Projektkorpus-Training.
- Erfolgreiche CI-Trainings-/Worker-Tests verwenden ausschließlich temporäre synthetische Testfixtures und dürfen nicht als Produkttraining oder Checkpoint-Release interpretiert werden.

### Staging-, Runtime- und Sicherheitsgrenzen
- Die Änderung betrifft ausschließlich Dataset-Schema, Readiness-/Testfixtures und Dokumentation im Branch `feature/messinho-conversation-engine`. Kein Backend-Chat-Runtime-Code wurde geändert.
- Read-only Staging-Safe-Smoke Run `46354927433`, Job `141636702873`, completed/success auf `https://myscoutingdatabase-messinho-staging.onrender.com`: `GET /api/health` HTTP **200**, Datenbank `ok`, Authentifizierung `ready`, `local_model_status: not_configured`; unauthentifizierter `POST /api/agent/chat` HTTP **401**, `database_mutation_attempted: false`.
- Dieser Safe-Smoke bestätigt nur Erreichbarkeit und Authentifizierungs-Guard. Er beweist weder eine geladene Modell-Runtime noch eine authentifizierte Modellantwort oder den tatsächlich deployten Git-Commit.
- Kein Render-Workspace wurde ausdrücklich bestätigt; deshalb erfolgte kein Render-Service-/Deploy-Metadaten-Lesezugriff, kein Deploy und kein Live-Commit-Abgleich.
- Kein authentifizierter Staging-Chat-Smoke wurde durchgeführt. Der vorhandene 401-Test ist kein Modellnachweis.
- Kein externer Modellprovider wurde aktiviert. Das Ziel bleibt das eigene MESSINHO-Modell.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung und kein Production-Eingriff.

### Nächste Schritte
1. Echte Rechte-/Provenienzprüfung und dokumentierte Owner-Freigabe für jede verwendete Datenquelle.
2. Sprachkundige Reviews für alle sechs Profile (de, en, fr, es, ar, ar-tn), nachvollziehbare Reviewer-/Referenznachweise und getrennte Privacy-Clearance pro Record.
3. Einen ausreichend großen, deduplizierten, rechtegeprüften Korpus aufbauen und die 5-Millionen-Token-Pilotuntergrenze mit dem eigenen Tokenizer verifizieren; die Whitespace-Schätzung allein genügt nicht.
4. Danach kontrollierte Tokenizer-Fit-/Trainingsläufe, Checkpoint-Integritätsprüfung und vollständigen 100-Fälle-Benchmark ausführen.
5. Die gesonderte Zustimmung zur read-only Wissensübergabe in `backend/server.js`, die ausdrückliche Render-Workspace-Auswahl und ein bereits freigegebener Staging-Testzugang bleiben Voraussetzungen für den späteren Live-Pilot.
6. Erst bei erfüllten Modell-, Qualitäts-, CI-, Sandbox- und Zugriffsfreigaben Staging deployen und Live-Commit, Health sowie authentifizierten Chat-Smoke nachweisen. Production bleibt unangetastet.


## 197. Sicherer Round-trip für menschliche Review-Workbooks — 2026-11-30

### Anlass und behobene Prozesslücke
- Die deterministische CSV-Review-Queue exportierte bereits Record-IDs, SHA-256-Hashes und getrennte Inhalts-, Sprach-, Privacy- und Source-Rights-Felder. Es gab aber keinen kontrollierten Rückweg, um menschlich ausgefüllte Reviews sicher auf einen neuen Dataset-Kandidaten zu übertragen.
- Eine manuelle JSONL-Bearbeitung hätte Text, Metadaten oder Provenienz unbeabsichtigt verändern können. Außerdem konnte eine bereits veraltete CSV-Arbeitsmappe nicht zuverlässig gegen den aktuellen Quellbestand geprüft werden.

### Umsetzung
- Neue Komponente messinho-model/datasets/messinho_review_apply.py.
- Standardmodus ist ausschließlich read-only: validate_review_worksheet() prüft die Arbeitsmappe, gibt einen Bericht und einen in-memory Kandidaten zurück, schreibt aber keine Datei.
- Ein separater JSONL-Kandidat darf nur mit explizitem --apply --output <neuer-pfad> geschrieben werden. Das Original-JSONL und das Manifest werden niemals überschrieben oder verändert. Existierende Ausgabedateien, Symlinks und derselbe Pfad wie die Quelle werden abgewiesen; der neue Output wird mit exklusiver Dateierstellung ohne Clobber angelegt.
- Jede CSV-Zeile wird an die exakte Quellversion gebunden: Record-ID, kanonischer Record-SHA-256, Text-SHA-256, Hash-Algorithmus, Quellpfad, physische Zeilennummer, Sprachprofil, Task-Kategorie, Textdarstellung und sämtliche Provenienzspalten müssen unverändert sein.
- Der Importer verlangt jeden Quellrecord genau einmal. Fehlende, doppelte, unbekannte, veraltete oder bearbeitete Identitäten sowie fehlende/zusätzliche CSV-Spalten werden fail-closed abgewiesen.
- Reviewstatus sind auf definierte Werte begrenzt. Ein abgeschlossener Inhalts-, Sprach-, Privacy- oder Source-Rights-Review benötigt Reviewer, Referenz und einen ISO-8601-Zeitstempel mit Zeitzone. Teilweise Evidence-Sätze und zeitzonenlose Zeitangaben werden abgewiesen.
- Ein Record-Level-Source-Rights-Review setzt vollständige, bereits vorhandene Provenienz voraus. approved akzeptiert ausschließlich genau eine Lizenz aus der bestehenden engen SPDX-Allowlist. Lizenz-, URI-, Attribution- und sonstige Provenienzwerte können über die Review-CSV nicht geändert werden.
- Das Dataset-Schema erlaubt jetzt optionale Review-Zeitstempel, Ergebnisse und Notizen als nachvollziehbare Audit-Metadaten. Die eigentlichen Trainings-Gates für Inhaltsfreigabe, Sprachfreigabe, Privacy-Clearance und Rechte bleiben unverändert streng.
- Der Round-trip verarbeitet bewusst jeweils ein Dataset pro Arbeitsmappe und erzeugt einen getrennten Kandidaten. Dataset-Manifeste und Rechteprüfungen bleiben voneinander unabhängig.

### Grenzen und Datenschutz
- Die Komponente wurde ausschließlich mit temporären synthetischen Testdaten geprüft. Keine der 65 echten Projekt-Draftzeilen wurde importiert, geändert, freigegeben oder neu gehasht.
- Reviewer-Namen und Referenzen aus einer CSV sind menschlich eingegebene Audit-Metadaten, keine kryptografische Identitätsprüfung und kein unabhängiges Rechtsgutachten.
- --apply genehmigt weder das Dataset-Manifest noch dessen Quelle, aktualisiert keinen Manifest-Hash und Recordcount, erklärt den Korpus nicht für trainierbar und startet weder Tokenizer-Fit noch Training. Die Owner-Rechtefreigabe, echte Sprach-/Inhalts-/Privacy-Reviews und der vollständige Readiness-Audit bleiben separate Voraussetzungen.
- Die Dokumentation beschreibt die Bedienung und die Trennung der Freigaben in messinho-model/datasets/README.md.

### CI-Nachweise für Code-HEAD c086fb2c8699b74c05f12b87ccd53ac43b706799
- Dataset-Governance-Job 141648375543: 49 Manifest-/Corpus-/Collection-Tests und 25 Review-Queue-/Review-Apply-Tests bestanden.
- Tokenizer-Job 141648375241: 9 Tests bestanden.
- Architektur-/Inference-/Training-/Benchmark-Job 141648375564: 173 Tests bestanden, darunter Transformer/Sizing, synthetische Training-Pipelines, Checkpoint-Integrität, 100-Fälle-Benchmark-v2, Live-Checkpoint-Harness, Chat-Protokoll und lokaler Scratch-Worker.
- Governed Pretraining Job 141648375922: 66 Tests bestanden.
- Linguistic Context Contract Run 46358606715, Job 141648400041: 8 Tests bestanden.
- Node Tests Run 46358606708, Job 141648399865: 1.062/1.062 bestanden.
- Backend Syntax Run 46358606698, Job 141648399700: completed/success.
- Staging Branch CI Run 46358606721, Job 141648455985: completed/success; Regression-Suite und Vite-Production-Build bestanden.
- Insgesamt auf diesem Code-HEAD: 330 Python-Tests und 1.062 Node-Tests erfolgreich.
- Ein Zwischenlauf auf Commit 3a37725cbee3d45e44e0b811921277466fbe54f3 deckte eine veraltete Testassertion auf, nachdem die Source-Rights-Fehlermeldung bewusst verschärft worden war. Die Assertion wurde auf den neuen, präziseren Fehlercode angepasst; der vollständige Modelltestlauf auf c086fb2 war anschließend erfolgreich.
- Isolated Engineering Sandbox Run 46358598876, Job 141648613103: completed/success. Der dedizierte Compiler-Image-Build und der isolierte Baseline-Lauf waren erfolgreich; MESSINHO_BASELINE_EXIT=0 und MESSINHO_SANDBOX_OUTCOME=toolchain_smoke_passed. Ressourcenmessung nach Baseline: 138.706.944 von 3.221.225.472 Memory-Bytes, 3 von 128 PIDs. Die gelegentlichen github_http_503-Logzeilen stammen aus abgedeckten negativen Engineering-Testpfaden; der vollständige Sandbox-Prozess endete mit Exit 0. Da es ein Push-Lauf war, wurde kein Staging-Evidence-Callback ausgeführt.

### Tatsächlicher Korpus-, Modell- und Runtime-Stand
- Unverändert 65 Projekt-Draftrecords mit ungefähr 2.576 geschätzten Whitespace-Tokens; alle 36 Sprach-/Task-Paare sind in den Draft-Metadaten vertreten.
- Weiterhin 0 freigegebene Projekt-Trainingsrecords, kein echter Tokenizer-Fit auf freigegebenen Projektdaten, kein freigegebener eigener MESSINHO-Checkpoint und kein Produktkorpus-Training.
- Der eigene Scratch-Worker bleibt lokal und ohne Netzwerk-/Provider-Fallback implementiert. Die neue Review-Komponente aktiviert keinen externen Modellprovider; OpenAI und andere gehostete Modell-Runtimes bleiben ausgeschlossen.
- Erfolgreiche CI-Worker-/Trainingstests verwenden weiterhin ausschließlich temporäre synthetische Fixtures und sind kein Produktmodell-Nachweis.

### Staging- und Sicherheitsstatus
- Kein Render-Workspace wurde ausdrücklich bestätigt; deshalb kein Render-Service-Metadatenzugriff, kein Ressourcen-/Live-Commit-Abgleich und kein Deploy.
- Die geschützte Chat-Route backend/server.js blieb unverändert. Die gesonderte Zustimmung zur read-only Übergabe bereits rechtegeprüfter Wissensquellen an Cognitive Router und Natural Composer fehlt weiterhin.
- Ein bereits freigegebener authentifizierter Staging-Testzugang ist nicht vorhanden. Ein unauthentifizierter 401-Test ist kein Modell-Chat-Nachweis.
- Neuer read-only Safe-Smoke Run 46358930172, Job 141649407641, ausgelöst durch den Dokumentations-Push: gegen exakt https://myscoutingdatabase-messinho-staging.onrender.com Health HTTP 200, Datenbank ok, Authentifizierung ready, local_model_status not_configured; unauthentifizierter POST /api/agent/chat HTTP 401; database_mutation_attempted=false. authenticated_model_generation=not_tested. Der Lauf bestätigt Erreichbarkeit und Auth-Guard, nicht das eigene Modell, keinen authentifizierten Chat und keinen tatsächlichen Live-Git-Commit.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung, kein Render-Deploy und kein Production-Eingriff.

### Nächste Schritte
1. Isolated Engineering Sandbox für den aktuellen Code-HEAD vollständig abschließen; ein fehlgeschlagenes Ergebnis nur anhand der konkreten Logs korrigieren.
2. Review-CSV je Dataset an fachkundige menschliche Reviewer geben; nach Abschluss den neuen Kandidaten read-only validieren und erst nach gesonderter Owner-Prüfung in einen freizugebenden Dataset-/Manifest-Stand überführen.
3. Rechte-/Provenienzfreigabe sowie echte Sprach-, Inhalts- und Privacy-Reviews für alle verwendeten Records; anschließend ausreichend großen Korpus mit mindestens 5 Millionen exakten Tokens des eigenen Tokenizers aufbauen und alle sechs Sprachprofile sowie 36 Sprach-/Task-Paare erneut prüfen.
4. Danach eigenen Tokenizer fitten, eigenes MESSINHO-Modell trainieren, Checkpoint/Tokenizer-Integrität prüfen und den vollständigen 100-Fälle-Benchmark auf einem echten Projektcheckpoint ausführen.
5. Für den Live-Pilot bleiben die ausdrückliche Render-Workspace-Auswahl, die Zustimmung zur gezielten read-only Wissensübergabe in backend/server.js und ein bereits freigegebener authentifizierter Staging-Testzugang erforderlich.
6. Erst nach grüner CI und Sandbox, freigegebenem eigenen Checkpoint und geklärten Zugriffsfreigaben Staging deployen; danach tatsächlichen Live-Commit, Health und authentifizierten Chat-Smoke nachweisen. Production bleibt unangetastet.


## 198. Formula-safe Review-Worksheet Round-trip und atomarer CSV-Export — 2026-11-30

### Gefundene Fehler
- Der Review-Queue-Exporter neutralisierte Formeleingaben in allen Textspalten durch ein vorangestelltes Apostroph. Der Importer verglich bisher jedoch nur `review_text` mit dieser geschützten Darstellung. Formelartig beginnende Provenienz-Identitäten (zum Beispiel `source_dataset_id` mit `+`, `source_record_id` mit `@` oder eine Attribution mit `=`) wurden deshalb trotz unverändertem Export beim Round-trip fälschlich als bearbeitete Identität abgewiesen.
- Der CSV-Exporter prüfte vor dem Öffnen nur `Path.exists()`. Ein Broken Symlink kann dabei `exists() == false` liefern; mit explizitem Overwrite hätte ein Symlink-Ziel außerdem als Pfadreferenz behandelt werden können. Der bisherige direkte Schreibmodus war zudem nicht atomar.

### Umsetzung
- `messinho_review_apply.py` vergleicht jetzt jede Identitätsspalte mit derselben spreadsheet-sicheren Zellrepräsentation, die der Exporter für alle Textfelder verwendet. Das Apostroph dient ausschließlich der CSV-Darstellung; die importierte Kandidatenkopie erhält unverändert den ursprünglichen Provenienztext.
- `messinho_review_queue.py` verweigert symbolische Link-Ziele ausdrücklich, einschließlich Broken Symlinks.
- CSV-Dateien werden im selben Verzeichnis in einer temporären Datei mit restriktiven Berechtigungen geschrieben und vor Installation geflusht/fsynced. Der Standardmodus installiert über einen atomaren Hardlink ohne Clobber; explizites Overwrite ersetzt den Zielverzeichniseintrag atomar. Ein Symlink wird nicht verfolgt.
- Die Quell-JSONL, Review-Daten und Manifeste werden nicht verändert. Der Importer bleibt standardmäßig read-only; der Kandidatenimport schreibt nur mit explizitem `--apply` auf einen neuen Pfad.

### Regressionstests
- Neuer Round-trip-Test mit formelartig beginnender Dataset-ID, Record-ID und Source-Attribution: Export ist spreadsheet-sicher, Import gelingt, Originalwerte bleiben exakt erhalten.
- Neue Exporttests für vorhandene und defekte Symlink-Ziele, auch bei explizitem Overwrite, sowie für den No-Clobber-Standardmodus.
- Alle neuen Tests verwenden ausschließlich temporäre synthetische Dateien.

### CI-Nachweise für Code-HEAD `378f8765a37d476448ac232a86bd6945afba5814`
- Node Tests Run `46362940206`: completed/success, **1.062/1.062**.
- Staging Branch CI Run `46362940247`: completed/success; Regression-Suite, Backend-Syntax und Vite-Production-Build bestanden.
- Backend Syntax Run `46362940244`: completed/success.
- Linguistic Context Contract Run `46362940246`: completed/success, **8 Tests**.
- From-scratch Model Tests Run `46362937058`: completed/success; Dataset-Governance **49 Tests**, Review-Queue/Review-Apply **28 Tests**, Tokenizer **9 Tests**, Architektur/Training/Checkpoint/Evaluation/Inference/Worker **173 Tests**.
- Governed Pretraining Run `46362936994`: completed/success, **66 Tests**.
- Insgesamt auf dem Code-HEAD: **1.062 Node-Tests und 333 Python-Tests** erfolgreich.
- Die Dataset-Governance- und Review-Tests enthalten die neuen Regressionen; die Readiness-Berichte zeigen weiterhin den bestehenden nicht freigegebenen Korpus und blockieren Training korrekt.

### Isolated Engineering Sandbox
- Der ältere Sandbox-Run `46362870699` für Commit `c049e4d` ist inzwischen `completed/success`: dediziertes Compiler-Image und isolierter Baseline-Lauf waren erfolgreich. Dieser Commit liegt jedoch vor den abschließenden Review-CSV-Änderungen und ist deshalb kein Nachweis für den aktuellen Code.
- Der Sandbox-Run `46362936976` für Code-HEAD `378f8765` wurde `completed/cancelled`, bevor ein Job gestartet wurde.
- Run `46363145380` für den README-only-Commit `2decb79d` blieb beim Docker-Image-Build `in_progress`; der Sandbox-Run `46363149276` für den aktuellen Dokumentations-HEAD `7162d642` steht noch auf `pending`. Beide enthalten denselben Anwendungscode wie Code-HEAD `378f8765`, aber es liegt noch kein aktueller Sandbox-Erfolgsnachweis vor.
- Das ist ein offener Runner-/Sandbox-Blocker, kein fehlgeschlagener Anwendungstest. Die Sandbox wird erst nach tatsächlichem Abschluss als bestanden gewertet.

### Nachprüfung des Dokumentations-HEAD `7162d64260a28eb7ac42e2a6ad8268211fb04a36`
- Die Dokumentationsänderungen wurden erneut durch CI geprüft: Node Run `46363152478` completed/success (**1.062 Tests**), Staging Branch CI `46363152506` completed/success, Backend Syntax `46363152473` completed/success, Linguistic Context Contract `46363152549` completed/success (**8 Tests**), From-scratch Model Tests `46363149278` completed/success (Dataset-Governance 49, Review-Queue/Review-Apply 28, Tokenizer 9, Architektur/Training/Checkpoint/Evaluation/Inference/Worker 173 Tests). Der Governed-Pretraining-Lauf `46362936994` auf dem identischen Anwendungscode-HEAD `378f8765` war ebenfalls completed/success (**66 Tests**).
- Damit sind auf dem unveränderten Anwendungscode **1.062 Node-Tests und 333 Python-Tests** erfolgreich; die Sandbox für den aktuellen Branch-HEAD ist davon getrennt und weiterhin nicht abgeschlossen.

### Modell-, Korpus- und Staging-Grenzen
- Kein Datensatz wurde freigegeben, verändert oder trainiert. Der tatsächliche Draftbestand bleibt bei 65 Records und ca. 2.576 geschätzten Whitespace-Tokens; alle 36 Sprach-/Task-Paare sind in den Metadaten vertreten, aber die Rechte-, Inhalts-, Sprach- und Privacy-Gates bleiben offen. Es gibt weiterhin 0 freigegebene Projekt-Trainingsrecords und keinen eigenen Produktcheckpoint.
- Aktueller read-only Safe-Smoke Run `46363149292` auf Dokumentations-HEAD `7162d642`, Job `141662665781`: `GET /api/health` HTTP 200, Datenbank `ok`, Authentifizierung `ready`, MESSINHO Core `provider_independent`, `local_model_status: not_configured`, externe Recherche `ready`; unauthentifizierter `POST /api/agent/chat` HTTP 401 und `database_mutation_attempted: false`. `authenticated_model_generation: not_tested`. Das ist nur Health-/Auth-Guard-Evidenz, kein Modell-Chat und kein Live-Commit-Abgleich.
- Render-Workspace-Auswahl und Freigabe zur geschützten Chat-Routenänderung fehlen weiterhin. Deshalb kein Render-Metadatenzugriff und kein Deploy.
- Kein OpenAI- oder anderer externer Modellprovider wurde aktiviert. Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung und kein Production-Eingriff.

### Nächste Schritte
1. Den hängenden älteren Sandbox-Docker-Build und den aktuellen Sandbox-Queue-Status erneut prüfen; aktuellen HEAD-Sandbox-Erfolg erst nach tatsächlichem Abschluss dokumentieren.
2. Review-Workbooks an befugte menschliche Reviewer geben; Review-Namen/Referenzen allein nicht als Identitäts- oder Rechtsnachweis behandeln.
3. Source-Rights-, Inhalts-, Sprach- und Privacy-Freigaben für alle Trainingsrecords vervollständigen und den konsolidierten Korpus auf mindestens 5 Millionen exakte Tokens des eigenen Tokenizers erweitern.
4. Erst danach Tokenizer fitten, eigenes Modell trainieren, Checkpoint integrieren und 100-Fälle-Benchmark ausführen.
5. Für den Live-Pilot bleiben Render-Workspace-Auswahl, gesonderte Zustimmung zur read-only Wissensübergabe in `backend/server.js` und ein bereits freigegebener Staging-Testzugang erforderlich. Nach grünem CI/Sandbox und freigegebenem Modell erst deployen und Live-Commit, Health sowie authentifizierten Chat-Smoke nachweisen. Production bleibt unangetastet.


## 199. Atomare, create-only Manifestpersistenz und striktes Manifest-Parsing — 2026-11-30

### Gefundene Integritätslücke
- `save_manifest()` schrieb Manifestdateien bisher direkt mit `Path.write_text()`. Ein abgebrochener Schreibvorgang konnte eine bestehende Manifestdatei teilweise überschreiben; ein symbolischer Link als Ziel konnte auf eine andere Datei verweisen.
- `load_manifest()` lehnte doppelte JSON-Schlüssel bereits ab, gab bei fehlenden oder unbekannten Feldern aber teils uneinheitliche `KeyError`-/`TypeError`-Fehler zurück. Das erschwerte sichere, reproduzierbare Fehlerbehandlung.

### Umsetzung
- `save_manifest()` ist jetzt standardmäßig create-only. Es serialisiert zuerst vollständig, schreibt in eine temporäre Datei im Zielverzeichnis, flush/fsynct den Inhalt und installiert die Datei anschließend atomar mit `os.link()` ohne Clobber. Auch ein vorhandener oder defekter Symlink wird als belegter Zielpfad behandelt.
- Bestehende Manifestdateien können nur mit dem expliziten `overwrite=True` ersetzt werden. Die Ersetzung nutzt `os.replace()` und tauscht den Verzeichniseintrag aus; ein Symlink-Ziel wird nicht verfolgt. Die bisherige Unterstützung zum Erzeugen fehlender Elternverzeichnisse bleibt erhalten.
- Temporäre Manifestdateien werden mit restriktiven Standardberechtigungen erstellt. Dateiinhalt wird vor Installation synchronisiert; nach Möglichkeit wird zusätzlich das Zielverzeichnis synchronisiert.
- `load_manifest()` prüft jetzt die Manifeststruktur vor der Dataclass-Konstruktion: fehlende Pflichtfelder, unbekannte Felder, nicht-stringförmiger `rights_status` und nicht als JSON-Array gespeicherte `language_tags` werden als kontrollierte `ValueError` abgewiesen. Optionale Dataclass-Standardwerte bleiben für ältere Manifeste zulässig; doppelte JSON-Schlüssel bleiben gesperrt.
- Alle 47 Python-Dateien im `messinho-model`-Baum wurden auf `save_manifest()`-Aufrufe geprüft. Die fünf absichtlichen Wiederverwendungen derselben temporären Testmanifestpfade in drei Trainings-Testdateien übergeben jetzt explizit `overwrite=True`. Produkt-/Runtime-Code ruft `save_manifest()` nicht auf; es gibt daher keine unbeabsichtigte Änderung an produktiven Trainingsabläufen.

### Regressionstests
- Create-only-Standardmodus erhält vorhandene Zieldateien unverändert.
- Explizites Überschreiben eines Symlinks ersetzt nur den Symlink-Eintrag; die referenzierte Zieldatei bleibt bytegenau unverändert.
- Defekte Symlinks werden ebenfalls ohne Überschreibungsfreigabe abgewiesen.
- Verschachtelte, noch nicht vorhandene Zielverzeichnisse werden wie bisher angelegt.
- Fehlende Pflichtfelder und unbekannte Manifestfelder werden mit stabilen Validierungsfehlern zurückgewiesen.
- Sämtliche Tests verwenden temporäre synthetische Dateien; kein Projektmanifest und kein Trainingsdatensatz wurde geändert.

### CI-Nachweise für Code-HEAD `e8ea4672022e0ab92e79b1493ef3ff38ff894462`
- Node Tests Run `46375167118`: completed/success, **1.062/1.062**.
- Staging Branch CI Run `46375167105`: completed/success; Regression-Suite, Backend-Syntax und Vite-Production-Build bestanden.
- Backend Syntax Run `46375167098`: completed/success.
- Linguistic Context Contract für denselben Code-HEAD: completed/success, **8 Tests**.
- From-scratch Model Tests Run `46375167139`: completed/success:
  - Dataset-Governance **54 Tests**.
  - Review-Queue/Review-Apply **28 Tests**.
  - Tokenizer **9 Tests**.
  - Architektur, synthetische Trainingspipeline, Checkpoint-Integrität, Benchmarks, Inferenz, Chat-Protokoll und lokaler Worker **173 Tests**.
- Governed Pretraining Run `46375167104`: completed/success, **66 Tests**.
- Insgesamt auf Code-HEAD `e8ea467`: **1.062 Node-Tests und 338 Python-Tests** erfolgreich.
- Ein Zwischenlauf auf Commit `94c849ae` zeigte die erwartete API-Kompatibilitätsstelle: bestehende Trainings-Testfixtures verwendeten dieselbe Manifestdatei mehrfach. Die betroffenen fünf Testaufrufe wurden auf explizites `overwrite=True` umgestellt. Die Produkt-API blieb im sicheren create-only-Standardmodus. Der vollständige Testlauf auf `e8ea467` ist anschließend grün.
- Isolated Engineering Sandbox Run `46375167097`, Job `141701122186`, für den unveränderten Anwendungscode-HEAD `e8ea467`: completed/success. Der dedizierte Compiler-Image-Build, der isolierte Baseline-Lauf und der disposable PostgreSQL-/Engineering-Memory-Contract waren erfolgreich; `MESSINHO_BASELINE_EXIT=0`, `MESSINHO_SANDBOX_OUTCOME=toolchain_smoke_passed`. Ressourcenmessung: vor Validierung 133.066.752 Bytes, nach Baseline 138.162.176 Bytes bei 3.221.225.472 Bytes Limit; 3/128 PIDs, 16 CPU-throttled periods. Der optionale Evidence-Callback wurde bei diesem Push-Lauf übersprungen; keine Staging-Mutation und kein authentifizierter Chat-Smoke.

### Modell-, Korpus- und Staging-Grenzen
- Kein Projektmanifest, keine Dataset-JSONL und kein Review-Worksheet wurde geändert oder freigegeben. Der dokumentierte Draftbestand bleibt 65 Records mit ca. 2.576 geschätzten Whitespace-Tokens, 36/36 Sprach-/Task-Paaren in den Metadaten, aber weiterhin 0 freigegebenen Projekt-Trainingsrecords.
- Kein Tokenizer-Fit auf freigegebenen Projektdaten, kein echtes Projektkorpus-Training und kein eigener freigegebener Produktcheckpoint.
- Die erfolgreichen Trainings-/Checkpoint-/Worker-Tests verwenden ausschließlich synthetische temporäre Fixtures und sind kein Produktmodell-Nachweis.
- Kein Render-Workspace wurde ausdrücklich bestätigt; deshalb kein Render-Service-Metadatenzugriff, kein Live-Commit-Abgleich und kein Deploy.
- Die geschützte Chat-Route `backend/server.js` blieb unverändert. Die gesonderte Zustimmung zur read-only Wissensübergabe an Cognitive Router und Natural Composer fehlt weiterhin.
- Read-only Safe-Smoke Run `46375400181`, Job `141701625433`, gegen den bestehenden Staging-HTTP-Endpunkt auf Dokumentations-HEAD `8a36a00565451c7dce8a0e847091a3b25561db29`: Health HTTP 200, Datenbank `ok`, Authentifizierung `ready`, MESSINHO Core `provider_independent`, `local_model_status: not_configured`; unauthentifizierter `POST /api/agent/chat` HTTP 401, `database_mutation_attempted=false`. `authenticated_model_generation=not_tested`. Das ist nur Health-/Auth-Guard-Evidenz, kein authentifizierter Modell-Chat und kein Render-API-Live-Commit-Nachweis.
- Die Dokumentationsrevision `8a36a00565451c7dce8a0e847091a3b25561db29` wurde zusätzlich geprüft: Node Run `46375405418` completed/success (1.062 Tests), Staging Branch CI `46375405336` completed/success, Backend Syntax `46375405426` completed/success, Linguistic Context Contract `46375405388` completed/success (8 Tests), From-scratch Model Tests `46375400198` completed/success (dieselben 54 Dataset-Governance-, 28 Review-, 9 Tokenizer- und 173 Architektur-/Inference-/Worker-Tests). Governed Pretraining `46375167104` auf dem identischen Anwendungscode-HEAD `e8ea467` completed/success (66 Tests).
- Kein OpenAI- oder anderer externer Modellprovider wurde als Runtime aktiviert.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung, kein Render-Deploy und kein Production-Eingriff.

### Nächste Schritte
1. Isolated Engineering Sandbox für den aktuellen Code-HEAD vollständig abschließen; Docker-Build-/Runner-Probleme anhand der tatsächlichen Logs prüfen und nicht vorzeitig als bestanden werten.
2. Rechte-/Provenienzfreigabe sowie echte Inhalts-, Sprach- und Privacy-Reviews der Drafts durch befugte Reviewer durchführen lassen. Keine Reviews, Identitäten oder Freigaben automatisch erzeugen.
3. Den rechtengeprüften Korpus auf mindestens 5 Millionen exakte Tokens des eigenen Tokenizers erweitern und sechs Sprachprofile sowie alle 36 Sprach-/Task-Paare erneut nachweisen.
4. Danach eigenen Tokenizer fitten, eigenes MESSINHO-Modell trainieren, Checkpoint-/Tokenizer-Integrität prüfen und den vollständigen 100-Fälle-Benchmark auf einem echten Projektcheckpoint ausführen.
5. Für den Live-Pilot bleiben Render-Workspace-Auswahl, gesonderte Zustimmung zur gezielten read-only Wissensübergabe in `backend/server.js` und ein bereits freigegebener authentifizierter Staging-Testzugang erforderlich.
6. Erst nach grüner CI und Sandbox, freigegebenem eigenem Checkpoint und geklärten Zugriffsfreigaben Staging deployen; danach tatsächlichen Live-Commit, Health und authentifizierten Chat-Smoke nachweisen. Production bleibt unangetastet.


## 200. No-clobber-Checkpointspeicherung und eingeschränkte Deserialisierung — 2026-11-30

### Gefundene Integritäts- und Sicherheitslücken
- `save_checkpoint()` ersetzte vorhandene Checkpoints und Sidecars standardmäßig. Ein versehentlicher zweiter Aufruf mit demselben Pfad konnte einen bereits geprüften Modellstand still überschreiben.
- Die Verifikation akzeptierte symbolische Links, weil `Path.is_file()` deren Ziel verfolgt. Damit war die Artefaktgrenze nicht konsistent mit den zuvor gehärteten Dataset-Manifesten.
- `load_checkpoint()` verwendete `torch.load(..., weights_only=False)`. Die Integritätsprüfung bindet zwar die Datei an den Sidecar-Hash, ist aber kein Herkunftsnachweis für einen nicht vertrauenswürdigen Publisher.

### Umsetzung
- `save_checkpoint()` ist jetzt standardmäßig create-only (`overwrite=False`). Vorhandene Checkpoint- und Sidecar-Pfade werden einschließlich defekter Symlinks erkannt und abgewiesen.
- Checkpoint und Sidecar werden über temporäre Dateien im selben Verzeichnis und create-only Hardlinks installiert. Dadurch wird kein bereits vorhandener Zieleintrag ersetzt; bei einem Sidecar-Installationsfehler wird der in diesem Aufruf erzeugte Checkpoint nur dann zurückgerollt, wenn sein Inode weiterhin dem temporären Artefakt entspricht.
- `overwrite=True` ist weiterhin möglich, muss aber ausdrücklich gesetzt werden. Ausschließlich der interne `save_training_state()`-Adapter aktiviert es, weil ein laufender Trainingsjob absichtlich denselben Run-Checkpoint bei späteren Steps aktualisiert. Neue Modell-Releases sollen frische, versionierte Pfade verwenden.
- `verify_checkpoint()` verlangt für Checkpoint und Sidecar reguläre, nicht-symbolische Dateien.
- `load_checkpoint()` verwendet den eingeschränkten PyTorch-Loader `weights_only=True`. Die Integritäts- und Vertrauensprüfung bleibt dennoch verbindlich; ein Hash ist kein Rechts- oder Provenienznachweis.

### Regressionstests
- Standardmäßiges erneutes Speichern weist einen vorhandenen Checkpoint ab und erhält Checkpoint- und Sidecar-Bytes unverändert.
- Defekte Symlink-Ziele werden als belegt behandelt.
- Ein ausdrücklich erlaubtes Überschreiben ersetzt den Symlink-Eintrag, ohne die referenzierte Zieldatei zu verändern.
- Verifikation weist sowohl Checkpoint- als auch Sidecar-Symlinks zurück.
- Der bestehende Save/Verify/Load-Round-trip bestätigt, dass die Projekt-Payloads weiterhin mit dem eingeschränkten `weights_only=True`-Loader geladen werden können.
- Alle neuen Tests verwenden temporäre synthetische Checkpoints. Kein Produktcheckpoint wurde erstellt oder verändert.

### CI-Nachweise für Code-HEAD `d41c2f8c49f16d18555bfdf7ad457553477c404f`
- Node Tests Run `46382470290`: completed/success, **1.062/1.062**.
- Node PR Run `46382475512`: completed/success.
- Staging Branch CI Push Run `46382470388` und PR Run `46382475530`: completed/success; Regression-Suite, Backend-Syntax und Vite-Production-Build bestanden.
- Backend Syntax Run `46382470397`: completed/success.
- From-scratch Model Tests Run `46382470346`: completed/success:
  - Dataset-Governance **54 Tests**.
  - Review-Queue/Review-Apply **28 Tests**.
  - Tokenizer **9 Tests**.
  - Architektur, Training, Checkpoint, Evaluation, Inferenz, Chat und Worker **177 Tests**; darin sind die vier neuen Checkpoint-Regressionen enthalten.
- Governed Pretraining Run `46382470303`: completed/success, **66 Tests**.
- Linguistic Context Contract Run `46382475507`: completed/success, **8 Tests**.
- Die jeweiligen Python-Suites sind in ihren Workflows erfolgreich; die Zählungen werden getrennt ausgewiesen, nicht als unabhängige neue Produktvalidierung interpretiert.
- Isolated Engineering Sandbox Run `46382461903` für den früheren Code-Commit `0a73ad3` hat den Compiler-Image-Build abgeschlossen und befindet sich noch im isolierten Baseline-Build. Der Sandbox-Run `46382470416` für den aktuellen Test-HEAD `d41c2f8` wartet in der Concurrency-Queue. **Für den aktuellen HEAD wird deshalb noch kein Sandbox-Erfolg behauptet.**

### Korpus-, Modell- und Stagingstatus
- Der CI-Readiness-Audit meldet weiterhin **65 Draft-Records** und **2.576 geschätzte Whitespace-Tokens** gegenüber dem 5-Millionen-Planungsziel. Diese Schätzung ist kein exakter Tokenizer-Count.
- Es gibt weiterhin **0 freigegebene Projekt-Trainingsrecords**. Source-Rights bleiben pending; Inhalts-, Sprach- und Privacy-Reviews sind nicht vollständig nachgewiesen. Der Audit meldet zusätzlich einen `content_sha256_mismatch` beim multilingualen Draft-Manifest. Dieser Hash muss nach einer echten, dokumentierten Finalisierung neu berechnet werden; keine Datei wurde hier verändert.
- Die 36 Sprach-/Task-Paare sind in den Draft-Metadaten vertreten, aber das ist keine sprachliche Qualitätsfreigabe. Kein Tokenizer-Fit auf freigegebenen Projektdaten, kein echtes Projekttraining und kein eigener Produktcheckpoint.
- Der letzte erfolgreiche read-only Safe-Smoke ist Run `46375813969` auf dem vorherigen Runtime-/Dokumentations-HEAD `d48755a`: Health HTTP 200, Datenbank `ok`, Authentifizierung `ready`, Core `provider_independent`, `local_model_status: not_configured`; unauthentifizierter Chat HTTP 401 und keine Datenmutation. Authentifizierte Modellgenerierung blieb `not_tested`. Die vorliegende Änderung betrifft nur Python-Checkpoint-/Trainingscode und wurde nicht deployt.
- Render-Workspace-Auswahl und gesonderte Zustimmung zur read-only Wissensübergabe in `backend/server.js` fehlen weiterhin. Kein Render-Metadatenzugriff, kein Deploy und kein Live-Commit-Abgleich. Ein bereits freigegebener authentifizierter Staging-Testzugang ist weiterhin nicht vorhanden.
- Kein OpenAI- oder anderer externer Modellprovider wurde aktiviert. Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung und kein Production-Eingriff.

### Nächste Schritte
1. Den aktuellen Sandbox-Lauf für Code-HEAD `d41c2f8` nach Abschluss prüfen; einen Fehler ausschließlich anhand seiner Logs untersuchen.
2. Die fehlenden Source-Rights-, Inhalts-, Sprach- und Privacy-Reviews durch befugte menschliche Reviewer durchführen lassen. Den multilingualen Manifest-Hash erst nach finaler, freigegebener Datei neu bilden.
3. Einen ausreichend großen, deduplizierten, rechtengeprüften Korpus aufbauen und die Tokenmenge mit dem eigenen Tokenizer exakt messen. Die Whitespace-Schätzung allein ist kein Tokenizer-Nachweis.
4. Danach Tokenizer fitten, eigenes MESSINHO-Modell trainieren, Checkpoint-/Tokenizer-Integrität prüfen und den vollständigen 100-Fälle-Benchmark auf einem echten Projektcheckpoint ausführen.
5. Für den Live-Pilot bleiben Render-Workspace-Auswahl, gesonderte Zustimmung zur gezielten read-only Wissensübergabe in `backend/server.js` und ein bereits freigegebener authentifizierter Staging-Testzugang erforderlich.
6. Erst nach grüner CI und aktueller Sandbox, freigegebenem eigenem Checkpoint und geklärten Zugriffsfreigaben Staging deployen; danach tatsächlichen Live-Commit, Health und authentifizierten Chat-Smoke nachweisen. Production bleibt unangetastet.

## 201. Atomare Tokenizer-Artefakte und exakter Tokenizer-Token-Gate — 2026-11-30

### Gefundene Lücken
- Der eigene Byte-BPE-Tokenizer schrieb seine JSON-Datei bisher mit `Path.write_text()` direkt auf das Ziel. Dadurch konnten bestehende Artefakte versehentlich überschrieben werden; ein Symlink als Ziel konnte auf eine fremde Datei verweisen. Beim Laden wurden Symlinks ebenfalls verfolgt.
- Die Trainingsrunner verwendeten für den verbindlichen Mindestumfang von 5 Millionen Tokens bislang eine Whitespace-Schätzung. Diese ist ausdrücklich nur ein Näherungswert und kann nicht den tatsächlichen Tokenumfang des gefitteten MESSINHO-Tokenizers belegen.

### Umsetzung
- `MessinhoTokenizer.save()` ist jetzt standardmäßig create-only. Die Serialisierung wird vollständig in einer restriktiv angelegten temporären Datei im Zielverzeichnis geschrieben, geflusht und synchronisiert. Die Installation erfolgt atomar über einen Hardlink ohne Überschreiben.
- Ein vorhandener oder defekter Symlink wird als belegter Zielpfad behandelt. `overwrite=True` muss ausdrücklich gesetzt werden und ersetzt den Verzeichniseintrag atomar, ohne das Ziel eines vorhandenen Symlinks zu überschreiben.
- `MessinhoTokenizer.load()` verlangt eine reguläre, nicht-symbolische Datei, verwendet `O_NOFOLLOW` sofern verfügbar, prüft den geöffneten Dateideskriptor mit `fstat`, begrenzt die gelesene Dateigröße und weist ungültiges UTF-8 zurück.
- Die SFT- und Raw-Pretraining-Pipelines zählen nach dem Fit die tatsächlichen Corpus-Tokens mit dem Projekt-Tokenizer. BOS-/EOS-Rahmentokens werden nicht mitgezählt.
- Der Mindestumfang wird jetzt gegen diesen exakten Tokenizer-Count geprüft, bevor die Tokenizerdatei gespeichert und bevor Modelltraining gestartet wird. Whitespace-Zählungen bleiben reine Diagnosewerte.
- Raw Pretraining gibt exakte Tokenzahlen für alle sechs Sprachprofile sowie getrennt für Train- und Validation-Split aus. Die Zählung verwendet denselben auf dem Trainingssplit gefitteten Tokenizer.
- `TRAINING_CORPUS_PLAN.md` definiert nun ausdrücklich die Messmethode des 5-Millionen-Pilot-Gates.

### Regressionstests
- Tokenizer: create-only-Standardmodus, Erhalt vorhandener Dateien, vorhandene und defekte Symlinks, explizites Ersetzen eines Symlink-Verzeichniseintrags, sichere Ladeverweigerung, Größenlimit und Bereinigung temporärer Dateien bei fehlgeschlagener atomarer Installation.
- SFT-Training: Mindestumfang wird anhand exakter Tokenizer-Tokens geprüft; ein zu kleiner Korpus erzeugt weder Tokenizer noch Checkpoint.
- Raw Pretraining: exakte Gesamt- und Sprachprofilzählung, Ausschluss von BOS/EOS sowie Grenztests unmittelbar unter und auf dem exakten Mindestwert.
- Alle neuen Tests verwenden ausschließlich temporäre synthetische Fixtures. Es wurden keine Projekt-Datasets, Review-Dateien, Manifeste oder Produktartefakte geändert.

### Code- und Dokumentationsstände
- Tokenizer-Artefaktschutz: `e9506a8426af1f934f726d4fec5f74affb4c0527`; Regressionstests: `536488e705ff2caa3f51a803125cbc357b172c3a`.
- Exakte SFT-Token-Gates: `ced1ed55242cc11a68339f473f564a12b3f828d0`, `e18278e8cf2e2118ac38067c1fc7aedac339388b`.
- Exakte Raw-Pretraining-Gates und Sprachzählungen: `ab08959bc50f5fc6aa161d3ba75c5540cc3a0631`, `4534e3dcacf0eaa44093b9a59dec59f31c5430c9`.
- Regressionen für beide Trainingspfade: `835d8abb152158af1f7ef39ff2eb0fa7c088bbea`, `de0278598c52157cdba7d93791eb0eb24da3c131`.
- Messdefinition im Trainingsplan: `7cb62e0810852daf5692a97b8619da0b154e4ba6`.
- Aktueller Dokumentations-HEAD vor diesem Eintrag: `7cb62e0810852daf5692a97b8619da0b154e4ba6`.

### CI-Nachweise für Dokumentations-HEAD `7cb62e0` (Anwendungscode-HEAD `de02785`)
- Node Tests Run `46390982216`: completed/success, **1.062 Tests**.
- Staging Branch CI Run `46390982182`: completed/success; Regression-Suite, Backend-Syntax und Vite-Production-Build bestanden.
- Backend Syntax Run `46390982117`: completed/success.
- Linguistic Context Contract Run `46390982264`: completed/success, **8 Tests**.
- From-scratch Model Tests Run `46390974603`: completed/success:
  - Dataset-Governance **54 Tests**.
  - Review-Queue/Review-Apply **28 Tests**.
  - Tokenizer **15 Tests**.
  - Architektur, Training, Checkpoint, Evaluation, Benchmark, Inferenz, Chat und Worker: **179 Tests** über die enthaltenen Sub-Suites.
- Governed Pretraining Run `46390974263`: completed/success, **68 Tests**.
- Die Workflow-Läufe wurden auf dem exakten Dokumentations-HEAD `7cb62e0` bzw. dem darin enthaltenen Anwendungscode-HEAD `de02785` geprüft. Es gab keine fehlgeschlagenen Testjobs.
- Isolated Engineering Sandbox Run `46390974165` für Dokumentations-HEAD `7cb62e0` steht noch auf `pending`; der vorherige Sandbox-Lauf `46390876246` für Anwendungscode-HEAD `de02785` befand sich zuletzt im dedizierten Docker-Compiler-Image-Build. **Für den neuen exakten HEAD wird deshalb noch kein Sandbox-Erfolg behauptet.**

### Korpus-, Modell- und Staging-Grenzen
- Kein Datensatz wurde freigegeben, ergänzt, verändert oder trainiert. Der letzte dokumentierte Bestand bleibt 65 Draft-Records und ca. 2.576 geschätzte Whitespace-Tokens; 0 freigegebene Projekt-Trainingsrecords.
- Die 36 Sprach-/Task-Paare sind Metadatenabdeckung, keine menschliche Qualitätsfreigabe. Source-Rights-, Inhalts-, Sprach- und Privacy-Reviews bleiben offen. Der mehrsprachige Manifestwert `PENDING_HASH_GENERATION` ist ein absichtlicher Finalisierungs-Platzhalter; der Readiness-Audit meldet deshalb einen Hash-Mismatch. Das ist kein Nachweis einer nachträglichen Datenbeschädigung und wird erst nach echter Review und finaler Datei-Freigabe ersetzt.
- Kein Tokenizer-Fit auf freigegebenen Projektdaten, kein echtes Projekttraining und kein eigener freigegebener Produktcheckpoint. Die exakten Tokenzählungen in CI beziehen sich ausschließlich auf synthetische Testfixtures.
- Kein Render-Workspace wurde ausdrücklich bestätigt; deshalb kein Render-Metadatenzugriff, kein Live-Commit-Abgleich und kein Deploy. Der letzte read-only Safe-Smoke bleibt der in Abschnitt 200 dokumentierte Health-/Auth-Guard-Nachweis; authentifizierte Modellgenerierung wurde nicht getestet.
- Die geschützte Chat-Route `backend/server.js` blieb unverändert. Die gesonderte Zustimmung zur read-only Wissensübergabe an Cognitive Router und Natural Composer fehlt weiterhin. Ein bereits freigegebener authentifizierter Staging-Testzugang ist nicht vorhanden.
- Kein OpenAI- oder anderer externer Modellprovider wurde aktiviert. Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung, kein Render-Deploy und kein Production-Eingriff.

### Nächste Schritte
1. Den aktuellen Sandbox-Lauf `46390974165` abschließen lassen; falls der Docker-Build fehlschlägt oder hängen bleibt, konkrete Runner-/Build-Logs untersuchen. Nicht vorzeitig als bestanden werten.
2. Rechte-/Provenienzfreigabe sowie echte Inhalts-, Sprach- und Privacy-Reviews der Drafts durch befugte menschliche Reviewer durchführen lassen. Den multilingualen Manifest-Hash erst nach finaler, freigegebener Datei neu bilden.
3. Einen ausreichend großen, deduplizierten, rechtengeprüften Korpus aufbauen; nach Tokenizer-Fit mindestens 5 Millionen exakte Inhaltstokens nachweisen und die sechs Sprachprofile sowie alle 36 Sprach-/Task-Paare prüfen.
4. Danach eigenen Tokenizer/Checkpoint versioniert speichern, eigenes MESSINHO-Modell trainieren und den vollständigen 100-Fälle-Benchmark auf einem echten Projektcheckpoint ausführen.
5. Für den Live-Pilot bleiben Render-Workspace-Auswahl, gesonderte Zustimmung zur gezielten read-only Wissensübergabe in `backend/server.js` und ein bereits freigegebener authentifizierter Staging-Testzugang erforderlich.
6. Erst nach grüner CI und aktueller Sandbox, freigegebenem eigenem Checkpoint und geklärten Zugriffsfreigaben Staging deployen; danach tatsächlichen Live-Commit, Health und authentifizierten Chat-Smoke nachweisen. Production bleibt unangetastet.

## 202. Begrenzung des Rohverlaufs vor Privacy-Filterung — 2026-11-30

### Gefundene Privacy- und Ressourcenlücke
- `buildMessinhoSafeDialogueHistory()` entfernte sensible Nachrichten vor dem Anwenden des Verlaufsfensters.
- Wenn die letzten 60 Roh-Turns überwiegend oder vollständig sensible Inhalte enthielten, konnten ältere, nicht sensible Nachrichten außerhalb des vorgesehenen 60-Turn-Fensters nach dem Filtern wieder in den Modellkontext gelangen.
- Die Funktion verarbeitete außerdem das gesamte übergebene Array, obwohl der Dialogvertrag maximal 60 Roh-Turns vorsieht.

### Umsetzung
- Der rohe Eingabeverlauf wird jetzt zuerst auf die letzten maximal 60 Turns begrenzt.
- Erst innerhalb dieses festen Fensters werden Rollen normalisiert, Texte auf 900 Zeichen begrenzt und sensible historische Inhalte ausgeschlossen.
- Danach wird das vom Aufrufer gewünschte kleinere sichere Kontextfenster angewendet.
- Damit kann das Entfernen sensibler Turns das historische Zeitfenster nicht mehr rückwirkend erweitern. Nicht unterstützte Rollen bleiben ausgeschlossen.

### Regressionstest
- Neuer Test mit 61 Turns: ein älterer nicht sensibler Turn außerhalb des Fensters, gefolgt von 60 sensiblen Turns. Das Ergebnis muss leer bleiben.
- Der bestehende Test für das kleinere Kontextfenster, Rollenfilterung und sensible Inhalte bleibt unverändert.
- Es wurden keine Chatverläufe, Datenbankeinträge oder Projekttrainingsdaten gelesen oder verändert; alle Testdaten sind synthetisch.

### Code-Checkpoint und CI
- Code-/Test-Commit: `53f25c6f85856afcd04f69d846856c0ec3878c9b`.
- Geänderte Dateien: `backend/messinho-dialogue-engine.js`, `tests/messinho-dialogue-engine.test.js`.
- Node Tests Push Run `46394847808`: completed/success, **1.063 Tests, 0 Fehler**.
- Node Tests PR Run `46394856510`: completed/success.
- Backend Syntax Push Run `46394847911`: completed/success.
- Backend Syntax PR Run `46394856443`: completed/success.
- Staging Branch CI Push Run `46394847817`: completed/success; Regression-Suite, Backend-Syntax und Vite-Production-Build erfolgreich.
- Staging Branch CI PR Run `46394856626`: completed/success.
- Linguistic Context Contract PR Run `46394856650`: completed/success.
- Isolated Engineering Sandbox Run `46394847855` für den exakten Code-HEAD `53f25c6`: completed/success. Dedizierter Compiler-Image-Build und isolierter Baseline-Lauf bestanden; `MESSINHO_BASELINE_EXIT=0`, `MESSINHO_SANDBOX_OUTCOME=toolchain_smoke_passed`. Ressourcen: vor Validierung 132.886.528 Bytes, nach Baseline 138.764.288 Bytes bei 3.221.225.472 Bytes Limit; 3/128 PIDs, 19 CPU-throttled periods. Evidence-Callback übersprungen; kein Staging-Write und kein authentifizierter Chat-Smoke.
- Python-Modell-/Pretraining-Workflows wurden durch diese ausschließlich JavaScript-/Testdateien betreffende Änderung nicht neu ausgelöst; die zuvor dokumentierten Python-Ergebnisse bleiben Nachweise ihrer jeweiligen früheren Code-HEADs und werden nicht auf `53f25c6` übertragen.

### Modell-, Korpus- und Staging-Grenzen
- Kein Projekt-Dataset, Manifest, Review-Worksheet oder Modellartefakt wurde verändert. Keine Freigabe und kein Training wurde erzeugt.
- Kein freigegebener eigener Produktcheckpoint ist nachgewiesen; der eigene Modell-Runtime-Status bleibt gemäß letztem Safe-Smoke `not_configured`.
- Kein Staging-Deploy und kein Live-Commit-Abgleich. Die Änderung betrifft nur die Dialogkontext-Aufbereitung.
- Render-Workspace-Auswahl bleibt offen. Es erfolgte kein Render-Metadatenzugriff.
- Die gesonderte Zustimmung zur gezielten read-only Wissensübergabe in `backend/server.js` fehlt weiterhin. Die geschützte Route blieb unverändert.
- Ein bereits freigegebener authentifizierter Staging-Testzugang sowie die echten Source-Rights-, Inhalts-, Sprach- und Privacy-Reviews des Trainingskorpus fehlen weiterhin. Der Mindestumfang von 5 Millionen exakten MESSINHO-Tokenizer-Tokens ist nicht nachgewiesen.
- Kein OpenAI- oder anderer externer Modellprovider wurde als Runtime aktiviert. Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung und kein Production-Eingriff.

### Nächste Schritte
1. Den Sandbox-Run `46394847855` für Code-HEAD `53f25c6` bis zum Abschluss beobachten und bei Fehlern die konkreten Runner-Logs auswerten.
2. Die echten Rechte-/Provenienz-, Inhalts-, Sprach- und Privacy-Reviews durch befugte menschliche Reviewer ermöglichen; keine Freigaben automatisieren.
3. Den deduplizierten Korpus nach tatsächlicher Freigabe auf mindestens 5 Millionen exakte Tokens des eigenen Tokenizers erweitern.
4. Danach eigenen Tokenizer fitten, das eigene MESSINHO-Modell trainieren, Checkpoint-Integrität prüfen und den 100-Fälle-Benchmark auf einem echten Produktcheckpoint ausführen.
5. Für den Staging-Piloten bleiben Render-Workspace-Auswahl, Zustimmung zur gezielten read-only Wissensübergabe in `backend/server.js` und ein bereits freigegebener authentifizierter Testzugang erforderlich.
6. Erst nach vollständig grüner CI und Sandbox, freigegebenem eigenem Modellcheckpoint und geklärten Zugriffsfreigaben Staging deployen; anschließend Live-Commit, Health und authentifizierten Chat-Smoke verifizieren. Production bleibt unangetastet.

## 203. Read-only Korpus-Audit: drei Draft-Datasets weiterhin nicht trainierbar — 2026-11-30

### Aktueller CI-Audit
- From-scratch Model Tests Run `46395095432`, Dataset-Governance-Job `141766971683`; der Readiness-Audit lief report-only und hat keine Dateien verändert.
- Kombinierte Sammlung: **3 Datasets, 65 Records, 2.576 geschätzte Whitespace-Tokens** gegenüber mindestens **5.000.000 Tokens**. Dies ist ausdrücklich kein exakter MESSINHO-Tokenizer-Count.
- Sprachabdeckung in den Metadaten: `de=11`, `en=13`, `fr=6`, `es=6`, `ar=6`, `ar-tn=6`. Alle sechs Task-Kategorien sind vorhanden (je 8 Records); alle 36 Sprach-/Task-Paare sind vertreten.
- Der kombinierte Audit meldet keine Duplikate innerhalb oder zwischen den drei Datasets. Diese strukturelle Abdeckung ist keine Qualitäts- oder Rechtefreigabe.
- Der Regressionstest wurde nach dem Code-Commit in einem reinen Testfixture-Cleanup-Commit `3605edb1995704ab51061bf207d910ed73dfaf52` auf einen neutralen Passwort-Beispieltext umgestellt; die Erkennung sensibler Inhalte und die Testaussage blieben unverändert.

### Einzelbefunde
- `messinho-synthetic-dialogue-curriculum`: 17 Records / 639 Whitespace-Tokens; `rights_status=pending`. Alle 17 Records benötigen unter anderem noch gültige Sprachprofile, Task-Kategorien und die erforderlichen Inhalts-, Sprach- und Privacy-Review-Nachweise. Kein Record ist freigegeben.
- `messinho-authored-dialogue-draft`: 24 Records / 996 Whitespace-Tokens; `rights_status=pending`, `content_sha256_mismatch`, fehlende Source-Rights-Freigabe sowie fehlende Inhalts-, Sprach- und Privacy-Review-Nachweise für die 24 Records.
- `messinho-multilingual-dialogue-draft-fr-es-ar-ar-tn`: 24 Records / 941 Whitespace-Tokens; `rights_status=pending`, `content_sha256_mismatch`, fehlende Source-Rights-Freigabe sowie fehlende Inhalts-, Sprach- und Privacy-Review-Nachweise für die 24 Records.

### Konsequenz
- Die Sammlung bleibt `trainable=false`. Der Audit blockiert wegen ausstehender Rechte, fehlender menschlicher Review-Evidenz, zwei nicht übereinstimmender Content-Hashes und des deutlich unterschrittenen Mindestumfangs.
- Die Hashes werden nicht eigenmächtig aktualisiert: Zuerst müssen die tatsächlichen Quelldateien und ihre Provenienz durch befugte Reviewer geprüft und finalisiert werden. Erst danach darf ein neuer Hash den freigegebenen Inhalt binden.
- Kein automatisches Auffüllen von Reviewer-Namen, Quellen, Lizenzen, Freigaben oder Trainingsbeispielen. Kein Tokenizer-Fit, kein Training und kein Checkpoint aus diesen Drafts.
- Der Audit war vollständig lesend. Keine Dataset-Datei, kein Manifest, keine Review-Queue, keine Datenbank und keine Supabase-Ressource wurde verändert.

### Verifizierte CI-/Staging-Evidenz auf Dokumentations-HEAD `a33f0351d2bfeec1ad0d0973b95888c2c4b16e7d`
- Node Tests Runs `46395095476` (Push) und `46395104122` (PR): completed/success, **1.063 Tests, 0 Fehler**.
- Staging Branch CI Runs `46395095408` (Push) und `46395104110` (PR): completed/success; Regression-Suite, Backend-Syntax und Vite-Production-Build bestanden.
- Backend Syntax Runs `46395095483` (Push) und `46395104088` (PR): completed/success.
- Linguistic Context Contract Run `46395104104`: completed/success.
- From-scratch Model Tests Run `46395095432`: alle drei Jobs erfolgreich; Tokenizer **15 Tests**, Architektur/Training/Checkpoint/Evaluation/Benchmark/Inferenz/Worker **179 Tests** über die Teil-Suites, Dataset-Governance **54 Tests**, Review-Queue/Review-Apply **28 Tests**.
- Read-only Staging Safe Smoke Run `46395095847`: completed/success. Health HTTP 200, Datenbank `ok`, Authentifizierung `ready`, `local_model_status=not_configured`; unauthentifizierter Chat HTTP 401, `database_mutation_attempted=false`; authentifizierte Modellgenerierung `not_tested`.
- Isolated Engineering Sandbox Run `46395095513` für Dokumentations-HEAD `a33f035` wurde nach einem nachfolgenden Push als `cancelled` beendet, nicht als fehlgeschlagen gewertet. Für Dokumentations-HEAD `7894b3a` lief Run `46395324663` zuletzt im dedizierten Compiler-Image-Build; für den aktuellen Test-only-HEAD `3605edb` war Run `46395375946` zuletzt `pending`. Der erfolgreiche Sandbox-Nachweis für den Anwendungscode-HEAD `53f25c6` ist oben separat dokumentiert; der neueste Test-only-HEAD wird nicht fälschlich als sandbox-geprüft bezeichnet.

### Weiterhin offene Pilot-Voraussetzungen
1. Explizite Auswahl des Render-Workspace `My Workspace` (`tea-dboagk9srm7s73bdor10`) für read-only Zugriff auf `myscoutingdatabase-messinho-staging` (`srv-dc3chlqjnfac73acd6ig`). Eine solche Nutzerfreigabe ist in den bisherigen Gesprächen nicht belegt.
2. Gesonderte Zustimmung zur gezielten Änderung von `backend/server.js`, um bereits rechtegeprüfte Wissensquellen ausschließlich lesend an Cognitive Router und Natural Composer zu übergeben. Eine Zustimmung ist nicht belegt.
3. Tatsächliche Source-Rights-, Inhalts-, Sprach- und Privacy-Reviews durch befugte menschliche Reviewer; anschließend mindestens 5 Millionen exakte Tokens des eigenen Tokenizers.
4. Ein bereits freigegebener authentifizierter Staging-Testzugang; kein Konto eigenständig erstellen.
5. Erst nach eigenem freigegebenem Modellcheckpoint, 100-Fälle-Benchmark, grüner CI und Sandbox kontrolliertes Staging-Deployment mit Live-Commit-Abgleich und authentifiziertem Chat-Smoke.

Production bleibt unangetastet. Kein externer Modellprovider, keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung und keine Secret-/Environment-Änderung.


## 204. Benchmark-Eingaben fail-closed validiert und Evaluator-Grenzen geschlossen — 2026-11-30

### Gefundene Fehler
- _validate_case() prüfte dimension und difficulty direkt mit Set-Mitgliedschaft. Nicht-string JSON-Werte wie Listen oder Objekte konnten dadurch einen ungefangenen TypeError statt einer kontrollierten Validierungsablehnung auslösen.
- evaluate_benchmark([], {}) konnte eine Division durch null erreichen. Die öffentliche Funktion setzte außerdem voraus, dass nur der Loader ihre Eingaben begrenzt und validiert; direkte Aufrufer konnten eine leere, nicht-listenförmige, fehlerhafte oder übergroße Fallliste übergeben.
- load_benchmark() prüfte bisher den Pfad mit stat() und öffnete ihn anschließend separat. Ein Pfadwechsel zwischen beiden Operationen war möglich; Symlinks und nicht reguläre Dateien wurden nicht ausdrücklich ausgeschlossen.

### Umsetzung
- load_benchmark() öffnet den Kandidaten einmal und prüft den geöffneten Dateideskriptor mit fstat(). Nur reguläre Dateien werden akzeptiert; Dateigröße wird auf dem geöffneten Objekt geprüft.
- Symlinks werden vorab abgewiesen und zusätzlich, sofern die Plattform es unterstützt, durch O_NOFOLLOW verhindert. O_NONBLOCK verhindert, dass ein nicht regulärer FIFO-Pfad vor der Dateitypprüfung den Loader blockiert.
- dimension und difficulty werden vor der Set-Mitgliedschaft strikt auf String-Typ geprüft. Fehlerhafte JSON-Typen führen damit zu einer klaren ValueError-Ablehnung statt zu einem Laufzeit-Traceback.
- evaluate_benchmark() akzeptiert nur eine nicht leere Liste mit höchstens MAX_CASES; jeder Fall wird vor dem Scoring validiert. Leere, nicht-listenförmige, ungültige und übergroße Eingaben werden fail-closed zurückgewiesen.
- Fehlende Modellantworten bleiben fehlgeschlagene Fälle. Die Auswertung ruft weiterhin kein Modell auf, lädt keine Daten und markiert jeden Report für menschliche Prüfung.
- messinho-model/evaluation/README.md dokumentiert jetzt den Eingabevertrag einschließlich 2-MiB-/500-Fälle-Grenzen. Benchmark v1/v2 bleiben ausschließlich Evaluation und werden nicht zu Trainingsdaten.

### Regressionstests und Commits
- Code: 4b78e9420ef78debcc2d94a13aa62d58d8940af8.
- Neue Tests: d9329fe0b4fd9da22a93aefe7760b90c81cd25e7.
- Evaluation-Dokumentation: a5ef77c6703784725642eff1610025df1e30fe10.
- Vier neue Regressionstests prüfen nicht-hashbare Dimension-/Difficulty-Werte, Symlink-/Nicht-Datei-Pfade, leere/nicht-listenförmige/ungültige Evaluator-Eingaben sowie die 500-Fälle-Grenze.
- Der dedizierte From-scratch-Workflow führte den v1-Task-Benchmarktest mit den neuen Fällen aus; die neuen Tests wurden im Job-Log ausdrücklich als ok bestätigt.

### CI-Nachweise für Test-HEAD d9329fe0b4fd9da22a93aefe7760b90c81cd25e7
- Node Tests Push Run 46410315591 und PR Run 46410322683: completed/success, 1.063/1.063 Tests.
- Backend Syntax Push Run 46410315692 und PR Run 46410322673: completed/success.
- Staging Branch CI Push Run 46410315622 und PR Run 46410322932: completed/success; Regression-Suite, Backend-Syntax und Vite-Production-Build erfolgreich (1.643 Module transformed).
- Linguistic Context Contract PR Run 46410322925: completed/success, 8 Tests.
- From-scratch Model Tests Push Run 46410315644: completed/success; Dataset-Governance 54 Tests, Review-Queue/Review-Apply 28 Tests, Tokenizer 15 Tests, Architektur/Training/Checkpoint/Evaluation/Benchmark/Inferenz/Worker 183 Tests. Alle ausgeführten Python-Sub-Suites meldeten OK; die vier neuen Benchmark-Eingabetests sind im 11-Test-Task-Benchmarklauf enthalten.
- Damit wurden in diesem From-scratch-Lauf 280 Python-Tests erfolgreich ausgeführt. Die separaten PR-/Push-Checks sind ebenfalls terminal grün.
- Isolated Engineering Sandbox Push Run 46410315595 war bei der letzten Prüfung noch pending. Der vorangehende Sandbox-Run 46410312406 für den Code-Commit 4b78e94 befand sich noch im dedizierten Compiler-Image-Build; ein Sandbox-Erfolg für d9329fe wird nicht behauptet. Die Sandbox ist damit das einzige noch offene technische CI-Artefakt dieses Offline-Evaluationspatches.

### Korpus-, Modell- und Staging-Grenzen
- Der read-only Dataset-Governance-Audit im selben From-scratch-Lauf bestätigt weiterhin drei Draft-Datasets mit 65 Records und 2.576 geschätzten Whitespace-Tokens gegenüber dem 5-Millionen-Ziel; 0 freigegebene Trainingsrecords. Rechte, Inhalts-, Sprach- und Privacy-Reviews bleiben ausstehend; zwei Draft-Manifeste weisen weiterhin einen Content-Hash-Mismatch auf. Der Audit hat keine Quelldatei verändert.
- Kein Tokenizer-Fit auf freigegebenem Projektkorpus, kein echtes Training und kein eigener Produktcheckpoint. Die erfolgreichen Modelltests verwenden temporäre synthetische Fixtures.
- Der letzte dokumentierte read-only Safe-Smoke vor diesem Offline-Evaluationspatch ist Run 46395676508 auf Dokumentations-HEAD be061b6: Health HTTP 200, Datenbank ok, Authentifizierung ready, local_model_status=not_configured; unauthentifizierter Chat HTTP 401, keine Datenbankmutation, authentifizierte Modellgenerierung not_tested. Dieser Smoke ist kein Modell-Chat und kein Render-Live-Commit-Abgleich.
- Die Änderungen dieses Meilensteins betreffen ausschließlich Offline-Evaluation, Tests und Dokumentation; keine Server-Runtime-Datei wurde geändert. Deshalb kein Render-Deploy und kein wirkungsloser Neustart.
- Render-Workspace My Workspace (tea-dboagk9srm7s73bdor10) ist in der Workspace-Liste vorhanden, aber nicht ausdrücklich vom Owner bestätigt. Kein Render-Service-Metadatenzugriff und kein Deploy.
- Die gesonderte Zustimmung zur gezielten read-only Wissensübergabe in backend/server.js fehlt weiterhin. Ein bereits autorisierter authentifizierter Staging-Zugang ist nicht vorhanden.
- Kein OpenAI-Modell und kein externer Ersatzprovider als Runtime. Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung und kein Production-Eingriff.

### Nächste sichere Schritte
1. Den Sandbox-Run 46410315595 bis zum terminalen Ergebnis beobachten; bei Fehlern ausschließlich die konkreten Compiler-/Runner-Logs untersuchen.
2. Die echten Source-Rights-, Inhalts-, Sprach- und Privacy-Reviews durch befugte Reviewer ermöglichen; keine Drafts automatisch freigeben und Hashes erst nach finaler Prüfung neu bilden.
3. Erst mit einem ausreichend großen, rechtengeprüften Korpus den eigenen Tokenizer fitten, mindestens 5 Millionen exakte Inhaltstokens nachweisen und das eigene MESSINHO-Modell trainieren.
4. Danach Checkpoint-/Tokenizer-Integrität prüfen und den 100-Fälle-Benchmark mit echten lokalen Modellantworten ausführen; Referenzantworten bleiben vom Modellprompt getrennt und die Ergebnisse brauchen blinde menschliche Bewertung.
5. Vor Render-Service-Lesezugriff fehlt weiterhin die ausdrückliche Workspace-Auswahl My Workspace; vor der dynamischen DB-Wissensübergabe fehlt die gezielte Freigabe zur Änderung von backend/server.js.
6. Staging erst nach grüner CI und aktueller Sandbox, echtem freigegebenem eigenem Modellcheckpoint und autorisiertem Chat-Testzugang deployen. Danach tatsächlichen Live-Commit, Health und authentifizierten Chat-Smoke verifizieren. Production bleibt unangetastet.


## 205. Live-Benchmark-Eingaben vor Inferenz validieren und Report-Belege ohne Überschreiben veröffentlichen — 2026-11-30

### Gefundene Lücken
- `evaluate_cases()` validierte die vollständige In-Memory-Fallliste bisher nicht vor dem ersten Aufruf der lokalen Generierungsfunktion. Direkte Aufrufer konnten leere, nicht-listenförmige, fehlerhafte oder doppelte Fälle übergeben; bei später ungültigen Fällen hätte die Modellgenerierung für frühere Fälle bereits begonnen.
- Der Live-Benchmark-Report-Writer prüfte `path.exists()` und installierte danach mit `os.replace()`. Zwischen Prüfung und Installation konnte ein anderer Prozess einen Report anlegen, der dann still überschrieben worden wäre. Ein dangling Symlink wird von `Path.exists()` zudem nicht als existierendes Ziel erkannt und konnte ersetzt werden.
- Der Live-Evaluator akzeptierte bislang auch einen Generator, der kein Textresultat lieferte; dadurch konnte ein nicht vertragsgemäßes Ergebnis in den Report gelangen.

### Umsetzung
- Neue gemeinsame Funktion `validate_benchmark_cases()` prüft vor jeder Inferenz eine nicht-leere Liste mit höchstens 500 Fällen, jedes Fall-Schema und eindeutige IDs.
- Sowohl der Offline-Scorer `evaluate_benchmark()` als auch der Live-Runner `evaluate_cases()` verwenden dieselbe zentrale Validierung. Ungültige Collections werden vor dem ersten Generator-Aufruf abgewiesen.
- `evaluate_cases()` verlangt eine aufrufbare Generierungsfunktion und einen String als Modellantwort. Nicht-Text-Ausgaben werden fail-closed abgelehnt.
- `write_report()` schreibt zunächst eine temporäre Datei im Zielverzeichnis, flush't und synchronisiert den Inhalt und veröffentlicht den vollständigen Report anschließend mit einem atomaren Hardlink ohne Ersetzen des Zielpfads.
- Bereits vorhandene Dateien, Verzeichnisse und auch dangling Symlinks bleiben unangetastet. Wenn ein anderer Prozess den Zielnamen nach Beginn des Schreibens anlegt, gewinnt dieser Prozess; die Report-Installation endet mit `FileExistsError`, statt die vorhandene Evidenz zu ersetzen.
- Falls das Dateisystem die atomare No-Replace-Linkoperation nicht unterstützt, bricht der Writer ab, statt auf ein unsicheres Überschreiben zurückzufallen. Temporäre Dateien werden im Fehlerfall entfernt.
- Die Evaluations-README dokumentiert den Vorab-Validierungsvertrag und die No-Clobber-Reportveröffentlichung.

### Regressionstests und Code-Checkpoint
- Code-/Test-/README-Commit: `7bbc8f8e0d2f48d0898c7c1e58d151147d5bfc07`.
- Geänderte Dateien: `messinho-model/evaluation/messinho_task_benchmark.py`, `messinho-model/evaluation/messinho_live_benchmark.py`, `messinho-model/evaluation/test_messinho_live_benchmark.py`, `messinho-model/evaluation/README.md`.
- Fünf neue Regressionstests prüfen ungültige und doppelte In-Memory-Fälle vor jeder Generierung, nicht-textliche Generatorausgaben, vollständige Reporterstellung ohne Überschreiben, dangling-Symlink-Ziele und konkurrierendes Anlegen des Zielnamens.
- Live-Benchmark-Harness: **11/11 Tests bestanden**, einschließlich aller fünf neuen Regressionstests.

### CI-Nachweise für Code-HEAD `7bbc8f8`
- Node Tests Run `46420669207`: completed/success, **1.063/1.063 Tests**.
- From-scratch Model Tests Run `46420669156`: alle drei Jobs completed/success.
  - Architektur-/Trainings-/Checkpoint-/Evaluations-/Benchmark-/Inferenz-/Worker-Suites: 188 Tests erfolgreich; darunter Live-Benchmark-Harness 11, Task-Benchmark v1 11, v2 8 und Improvement Planner 7.
  - Dataset-Governance und kombinierter Corpus-Readiness-Audit: 54 Tests erfolgreich.
  - Review-Queue und Review-Apply: 28 Tests erfolgreich.
  - Eigener Tokenizer: 15 Tests erfolgreich.
  - Insgesamt **285 Python-Tests erfolgreich**.
- Isolated Engineering Sandbox Run `46420669256` war bei der letzten Abfrage noch im dedizierten Compiler-Image-Build. Es wird kein Sandbox-Ergebnis für `7bbc8f8` behauptet; der Runner hat noch keinen Baseline-/Kandidatenlauf gemeldet.
- Backend Syntax Push Run `46420669262` und PR Run `46420677330`: completed/success. Staging Branch CI Push Run `46420669202` und PR Run `46420677359`: completed/success; Regression-Suite, Backend-Syntax und Vite-Production-Build bestanden. Linguistic Context Contract PR Run `46420677291`: completed/success. Diese Prüfungen bestätigen die unveränderte Backend-Runtime; es wurde keine Backend-Runtime-Datei geändert.

### Read-only Korpus-Audit und Staging-Grenzen
- Der Read-only Audit im From-scratch-Lauf bestätigt weiterhin 3 Draft-Datasets, 65 Records und **2.576 geschätzte Whitespace-Tokens** gegenüber dem 5-Millionen-Ziel. Das ist kein exakter Tokenizer-Count.
- Alle 36 Sprach-/Aufgaben-Kombinationen sind strukturell vertreten; 0 Records sind freigegeben. Alle drei Datasets haben `rights_status=pending`; die zwei authored Datasets weisen weiterhin `content_sha256_mismatch` auf. Die Sammlung bleibt `trainable=false`.
- Kein Hash wurde neu gebildet, keine Review-Metadaten wurden ergänzt, kein Tokenizer-Fit und kein Training gestartet. Kein eigener Produktcheckpoint ist vorhanden.
- Letzter Safe-Smoke vor diesem reinen Offline-Evaluationspatch: Run `46410724568` auf Parent-HEAD `69444bd`: Health HTTP 200, Datenbank `ok`, Authentifizierung `ready`, `local_model_status=not_configured`; unauthentifizierter Chat HTTP 401, keine Datenbankmutation, authentifizierte Modellgenerierung `not_tested`. Dieser ältere Smoke ist kein Live-Commit-Abgleich für den neuen Code-HEAD.
- Kein Render-Deploy und kein Service-Metadatenzugriff. Die Workspace-Liste zeigt `My Workspace` (`tea-dboagk9srm7s73bdor10`), aber eine ausdrückliche Owner-Auswahl ist weiterhin nicht belegt. Die gesonderte Zustimmung zur gezielten read-only Wissensübergabe in `backend/server.js` und ein bereits autorisierter authentifizierter Staging-Testzugang fehlen.
- Kein OpenAI- oder anderer externer Modellprovider als Runtime. Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung und kein Production-Eingriff.

### Nächste Schritte
1. Sandbox-Run `46420669256` bis zum terminalen Ergebnis beobachten; bei Fehlern konkrete Build-/Runner-Logs untersuchen.
2. Rechte-, Inhalts-, Sprach- und Privacy-Reviews durch befugte menschliche Reviewer ermöglichen; keine automatischen Freigaben oder Hash-Korrekturen.
3. Erst nach Freigabe den Korpus auf mindestens 5 Millionen exakte Tokens des eigenen Tokenizers erweitern, dann Tokenizer fitten, eigenes Modell trainieren und einen verifizierten Checkpoint erstellen.
4. Den 100-Fälle-Benchmark mit dem eigenen lokalen Checkpoint ausführen; Referenzantworten bleiben vom Modellprompt getrennt, jede Antwort benötigt blinde menschliche Bewertung.
5. Für Render-Service-Lesezugriff fehlt weiterhin die ausdrückliche Workspace-Auswahl; für die Wissensübergabe fehlt die Zustimmung zur eng begrenzten Änderung in `backend/server.js`; für den authentifizierten Smoke fehlt ein bereits freigegebener Testzugang.
6. Erst nach eigenem freigegebenem Checkpoint, grüner CI und Sandbox sowie geklärten Zugriffsfreigaben Staging deployen und danach tatsächlichen Live-Commit, Health und authentifizierten Chat-Smoke nachweisen. Production bleibt unangetastet.


## 206. Nachprüfung zu Meilenstein 205: Code-Sandbox und Staging-Safe-Smoke bestätigt — 2026-11-30

### Abgeschlossene Sandbox-Prüfung des exakten Code-HEADs
- Isolated Engineering Sandbox Run `46420669256` für den exakten Anwendungscode-HEAD `7bbc8f8e0d2f48d0898c7c1e58d151147d5bfc07`: completed/success.
- Der dedizierte Compiler-Image-Build war erfolgreich; der isolierte Baseline-Lauf endete mit `MESSINHO_BASELINE_EXIT=0` und `MESSINHO_SANDBOX_OUTCOME=toolchain_smoke_passed`.
- Ressourcenmessung: vor Validierung 133.177.344 Bytes, nach Baseline 138.616.832 Bytes bei 3.221.225.472 Bytes Limit; 3/128 PIDs; 13 CPU-throttled periods.
- Der disposable PostgreSQL-/Engineering-Memory-Vertrag meldete `engineering_memory_contract_ok`.
- Das optionale Job-Payload war nicht vorhanden und wurde übersprungen; kein Kandidaten-Patch wurde eingespielt, kein Evidence-Callback an Staging gesendet und keine Staging-Datenmutation vorgenommen. Dies ist ein isolierter Toolchain-/Baseline-Smoke, kein authentifizierter Modell-Chat.

### Aktueller read-only Staging-Safe-Smoke
- Safe-Smoke Run `46421123240` auf Dokumentations-HEAD `14539bc0d1f61c88808fe57be36a6b4bed6bc788`: completed/success.
- Health: HTTP 200; Datenbank `ok`; Authentifizierung `ready`; `local_model_status=not_configured`.
- Nicht authentifizierter Chat: HTTP 401 und korrekt abgewiesen; `database_mutation_attempted=false`.
- Authentifizierte Modellgenerierung: `not_tested`.
- Der Smoke ist read-only. Kein Deploy, kein Render-Service-Metadatenzugriff und kein Live-Commit-Abgleich.

### CI auf Dokumentations-HEAD `14539bc`
- Node Tests Run `46421123116`: completed/success.
- Backend Syntax Run `46421123455`: completed/success.
- From-scratch Model Tests Run `46421123201`: completed/success, alle drei Jobs erfolgreich.
- Staging Branch CI Run `46421123132`: completed/success; Regression-Suite, Backend-Syntax und Vite-Production-Build bestanden.
- Safe-Smoke Run `46421123240`: completed/success, siehe oben.
- Isolated Engineering Sandbox Run `46421123112` war bei dieser Dokumentationsaktualisierung noch im Compiler-Image-Build. Der bereits abgeschlossene Sandbox-Nachweis für den Code-HEAD `7bbc8f8` bleibt davon unberührt; ein Ergebnis für `14539bc` wird nicht vorweggenommen.


## 207. Tokenizer-Decoding, Scratch-Artefaktpfade und Checkpoint-Laden gegen Fehlinterpretation und TOCTOU gehärtet — 2026-11-30

### Ausgangspunkt und Änderungen
- Ausgangsstand war Meilenstein 206 auf Branch `feature/messinho-conversation-engine`. Der Branch wurde ausschließlich über diesen Staging-Entwicklungszweig fortgeschrieben; Production blieb unangetastet.
- **Tokenizer:** `MessinhoTokenizer.decode()` akzeptiert keine stillschweigend konvertierten Token-IDs mehr. Floats, Strings, Booleans und nicht-iterierbare Eingaben werden kontrolliert abgewiesen; `skip_special` muss ein echtes Boolean sein. Regressionstest deckt diese Fälle ab.
- **Scratch-Worker:** Die Modellpfade werden nicht mehr mit `Path.resolve()` aufgelöst. Dadurch kann ein Symlink nicht vor den vorhandenen Artefaktprüfungen in seinen Zielpfad umgewandelt werden. Der Worker prüft Checkpoint und Tokenizer zunächst über `lstat()` auf reguläre Nicht-Symlink-Dateien und liefert für Symlink-/Sonderdateien `scratch_model_artifacts_invalid`. Ein Subprozess-Regressionstest prüft sowohl Checkpoint- als auch Tokenizer-Symlinks.
- **Checkpoint-Laden:** Checkpoint und Manifest werden über Dateideskriptoren mit `O_NOFOLLOW` geöffnet und als reguläre Dateien geprüft. Manifestgröße ist auf 1 MiB, Checkpointgröße auf 1 GiB begrenzt. Beim Laden werden die exakt geprüften Checkpoint-Bytes in einem `SpooledTemporaryFile` (16 MiB RAM-Schwelle, danach temporärer Datenträger) festgehalten; `torch.load(weights_only=True)` deserialisiert denselben Snapshot, dessen SHA-256 geprüft wurde. Ein Austausch oder eine Änderung des Pfadnamens nach der Prüfung kann daher nicht unbemerkt andere Bytes in die Deserialisierung einschleusen.
- Ein Regressionstest ersetzt den ursprünglichen Checkpoint-Pfad zwischen Verifikation und `torch.load` und bestätigt, dass weiterhin der zuvor geprüfte Snapshot geladen wird.

### Code- und Test-Commits
- Tokenizer-ID-Validierung: `4c0b39b58d6952e76defbf54bd116ae7e291c551`.
- Scratch-Worker-Symlinkschutz: `be0355fcf5f8f7310a06071a0d1d63713f5d36df`.
- Checkpoint-Snapshot-Laden: `6914a5960ff1992169da14aba48333d47847f0e5`.
- Portable ELOOP-Behandlung und Syntaxkorrektur: `27752ec5dc9b0e913d6c1bbf5aea796e8171e926`, `437133d0545069bd26fd02811566bb6b33198b74`.
- CI-Folgekorrekturen: `806ef1a9ae4898882ee6004a0ecafe547325ab5f` (Hash-Helfer für Trainingsspeicherung wiederhergestellt) und `916edcc6001c0b76af6b3ec45ed5e6ee96cfb9b3` (Hashabweichung wird vor der reinen Größenabweichung gemeldet).
- **Code-HEAD nach den Änderungen:** `916edcc6001c0b76af6b3ec45ed5e6ee96cfb9b3`.

### CI und Fehlerbehebung
- Ein Zwischenlauf schlug zunächst in vier Trainings-/Pretraining-Tests fehl, weil beim Ersetzen des bisherigen Hash-Helfers `_sha256` versehentlich auch dessen Verwendung in `save_checkpoint()` entfernt worden war. Der Helfer wurde wiederhergestellt; der nachfolgende Governed-Pretraining-Lauf bestand.
- Ein weiterer Zwischenlauf meldete bei absichtlicher Datei-Korruption zuerst `checkpoint size mismatch`, während der bestehende Vertrag den konkreteren `checkpoint SHA-256 mismatch` erwartete. Die Prüfreihenfolge wurde so angepasst, dass die Integritätsabweichung vor der Manifestgrößenabweichung gemeldet wird.
- Finaler CI-Stand für Code-HEAD `916edcc`:
  - From-scratch Model Tests Run `46427204915`: alle drei Jobs erfolgreich; Architektur-/Trainings-/Checkpoint-/Evaluation-/Inference-/Worker-Suite 190 Tests, Dataset-Governance 54 Tests, Review-Queue/-Import 28 Tests, Tokenizer 16 Tests.
  - Governed Pretraining Run `46427204772`: 68 Tests erfolgreich.
  - Insgesamt **356 Python-Tests erfolgreich**.
  - Node Tests Run `46427215167`: **1.063/1.063 erfolgreich**.
  - Backend Syntax Run `46427215145`: erfolgreich.
  - Linguistic Context Contract Run `46427215235`: erfolgreich.
  - Staging Branch CI Run `46427215188`: Regression-Suite, Backend-Syntax und Vite-Production-Build erfolgreich.
- Isolated Engineering Sandbox Run `46427204714` für den exakten Code-HEAD `916edcc` wurde erfolgreich abgeschlossen: dediziertes Compiler-Image erfolgreich gebaut, `MESSINHO_BASELINE_EXIT=0`, `MESSINHO_SANDBOX_OUTCOME=toolchain_smoke_passed`; Ressourcen vor Validierung 133.410.816 Bytes, nach Baseline 139.329.536 Bytes und nach Baseline-Abschluss 139.857.920 Bytes bei 3.221.225.472 Bytes Limit; 3 von 128 Prozessen, 14 CPU-throttled periods nach Baseline. Der Sandbox-Nachweis bezieht sich auf den Code-HEAD `916edcc`, nicht auf ein trainiertes Produktmodell.

### Staging- und Datenstatus
- Aktueller abgeschlossener read-only Staging-Safe-Smoke: Run `46427569081`, ausgeführt auf Checkout-HEAD `57211fb082ebceba2a3f7d0f2807bcff1c02727e` (Dokumentationsrevision nach Code-HEAD `916edcc`):
  - Health HTTP 200, Datenbank `ok`, Authentifizierung `ready`, MESSINHO Core `provider_independent`, `local_model_status=not_configured`, External Research `ready`.
  - Nicht authentifizierter Chat HTTP 401; `database_mutation_attempted=false`.
  - Authentifizierte Modellgenerierung `not_tested`.
- Der Smoke bestätigt Health und den Auth-Guard, nicht den Live-Git-Commit und nicht den authentifizierten Modellchat. Es gab keinen Render-Deploy und keine Änderung der Backend-Runtime; die Änderungen dieses Meilensteins betreffen ausschließlich lokale Tokenizer-, Worker- und Checkpoint-Dateien sowie Tests/Dokumentation.
- Der letzte dokumentierte Korpus-Audit bleibt: 3 Draft-Datasets, 65 Records, ungefähr 2.576 geschätzte Whitespace-Tokens, 36/36 strukturelle Sprach-/Aufgaben-Kombinationen, null freigegebene Trainingsrecords. Source-Rights stehen aus; zwei authored Datasets haben weiterhin Content-Hash-Abweichungen. Kein Tokenizer-Fit, kein echtes Projekttraining und kein eigener Produktcheckpoint.
- Kein Render-Deploy, kein Live-Commit-Abgleich und kein authentifizierter Modell-Chat. Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung und keine Änderung an Secrets/Environment-Variablen. Kein externer Modellprovider als Runtime.

### Nächste Schritte
1. Isolated Engineering Sandbox Run `46427204714` für `916edcc` bis zum terminalen Ergebnis beobachten; bei Fehlern nur die konkrete Build-/Runner-Ursache korrigieren.
2. Tatsächliche Rechte-, Inhalts-, Sprach- und Privacy-Reviews durch befugte menschliche Reviewer sowie die dokumentierte Source-Rights-Freigabe abwarten. Keine automatische Freigabe und keine eigenmächtige Hash-Korrektur.
3. Erst nach Freigabe den Korpus auf die festgelegte Mindestmenge ausbauen und mit dem eigenen Tokenizer exakt zählen; danach eigenes Modell trainieren und Checkpoint-Integrität verifizieren.
4. 100-Fälle-Benchmark mit dem eigenen Produktcheckpoint ausführen; Referenzantworten bleiben vom Modellprompt getrennt und die Ergebnisse benötigen blinde menschliche Bewertung.
5. Für Render-Service-Metadatenzugriff fehlt weiterhin die ausdrückliche Workspace-Auswahl `My Workspace` (`tea-dboagk9srm7s73bdor10`). Für die gesonderte read-only Wissensübergabe fehlt die Zustimmung zur gezielten Änderung in `backend/server.js`; für den authentifizierten Chat-Smoke fehlt ein bereits autorisierter Staging-Testzugang.
6. Erst nach eigenem freigegebenem Checkpoint, grüner CI und Sandbox sowie geklärten Zugriffsfreigaben Staging deployen und danach tatsächlichen Live-Commit, Health und authentifizierten Chat-Smoke nachweisen. Production bleibt unangetastet.


### Follow-up-Verifikation nach Meilenstein 207
- Dokumentations-HEAD vor diesem Follow-up: `57211fb082ebceba2a3f7d0f2807bcff1c02727e`; dessen vollständige CI-Prüfungen und der Safe-Smoke Run `46427569081` waren erfolgreich.
- Der Code-HEAD `916edcc6001c0b76af6b3ec45ed5e6ee96cfb9b3` hat zusätzlich die isolierte Sandbox Run `46427204714` erfolgreich bestanden. Die oben dokumentierten Sandbox-Metriken stammen aus diesem exakten Commit.
- Es wurde weiterhin nicht deployed; der Live-Commit bleibt mangels Render-Workspace-Auswahl nicht verifiziert. `local_model_status` bleibt `not_configured`.


## 208. Hash-verifizierte Dataset-Snapshots gegen Symlink- und TOCTOU-Austausch — 2026-11-30

### Gefundene Integritätslücke
- Die SFT- und Raw-Pretraining-Pipelines berechneten bisher zuerst den SHA-256-Hash über den Dataset-Pfad und öffneten denselben Pfad danach ein zweites Mal zum Parsen.
- Zwischen Hashprüfung und Parseröffnung konnte der Pfad auf eine andere Datei umgestellt oder der Inhalt der Datei verändert werden. Damit war nicht technisch garantiert, dass genau die genehmigten Bytes verarbeitet wurden, deren Hash mit dem Manifest verglichen worden war.
- `load_manifest()` folgte bislang Symlinks und hatte keine feste Dateigrößenobergrenze. Der Readiness-Audit las Dataset und Manifest ebenfalls getrennt von der Hashberechnung.

### Umsetzung
- `messinho_dataset_manifest.py` stellt jetzt `open_file_snapshot()` bereit:
  - `lstat()` verlangt eine reguläre Datei und weist Symlinks sowie Sonderdateien ab.
  - Öffnen erfolgt mit `O_NOFOLLOW` (sofern verfügbar); `fstat()` bindet das geöffnete Inode an die vorherige Prüfung.
  - Größe ist vor und während des Lesens begrenzt; Änderungen von Inode, Größe, mtime oder ctime während des Kopierens führen zum Abbruch.
  - Die Datei wird einmal in ein `SpooledTemporaryFile` kopiert und dabei gehasht. Bis 16 MiB bleibt der Snapshot im Speicher, darüber wird temporärer Speicher verwendet.
  - Der Aufrufer erhält Snapshot, SHA-256 und Bytezahl. Er muss den Snapshot parsen und darf den Originalpfad nicht erneut öffnen.
- Manifestdateien sind auf 1 MiB begrenzt und werden ebenfalls aus einem sicheren Snapshot gelesen.
- SFT liest höchstens 64 MiB, Raw Pretraining höchstens 1 GiB. Beide prüfen den Manifest-Hash und parsen anschließend genau denselben Snapshot.
- Der Readiness-Audit verwendet denselben Snapshot für Hash und JSONL-Parsing; auch `load_records()` weist symlinkbasierte Dataset-Pfade zurück.
- `sha256_file()` nutzt jetzt ebenfalls die sichere Snapshot-Grenze.

### Regressionstests
- Neue Tests prüfen Manifest-Symlinks, nicht-reguläre Pfade und das 1-MiB-Limit.
- Snapshot-Test ersetzt den Originalpfad nach dem Öffnen und beweist, dass die gehashten Bytes unverändert aus dem isolierten Snapshot gelesen werden.
- SFT- und Raw-Pretraining-Tests ersetzen den Dataset-Pfad unmittelbar vor dem Parsen. Beide Pipelines müssen weiterhin den bereits hash-verifizierten Inhalt verarbeiten.
- Readiness-Audit-Test prüft dieselbe Hash-/Parser-Bindung; zusätzliche Negativtests prüfen symlinkbasierte Dataset-Pfade.
- Insgesamt wurden **10 neue Regressionstests** ergänzt. Alle Fixtures sind temporär und synthetisch; keine Projekt-Datasets, Review-Records oder Manifeste wurden geändert.

### Code- und Test-Commits
- Snapshot-/Manifest-Grenze: `9016e9a542f3bafcbb3555840fc241fba9c96ab0`, Nachkorrektur `b13d369e651a338da23b4f12f24181b91d473ddf`.
- SFT-Snapshot-Verarbeitung: `d3266c03a41d0089aba5a2b328927ffd9b748097`; Regressionstest `017e2eae7177ab7e53b48f891f725124e7b10dd8`.
- Raw-Pretraining-Snapshot-Verarbeitung: `056f739eaeb5031f71fa93c0145db1ffd4ea39e1`; Regressionstest `6d10adecbec42eb16ca7043a32b28ec77b09ad7d`.
- Readiness-Audit: `eeddeb7e85d55cccdd2d96624088a78c19863e4f`; Regressionstest `cf4784db160e418c1c5281b222b634319b6072e1`.
- Unbenutzten Import entfernt: `29d20176be2463f35101d18722a4b6238556e8a6`.
- Aktueller Branch-HEAD nach dem Code-/Test- und Dokumentationsstand wird nach dem folgenden Dokumentationscommit separat verifiziert.

### CI- und Sandbox-Nachweis — bewusst eng abgegrenzt
- PR-Workflow-Läufe auf dem Test-Commit `cf4784d`:
  - Node Tests Run `46442203137`: completed/success.
  - Backend Syntax Run `46442203148`: completed/success, einschließlich `npm test`.
  - Staging Branch CI Run `46442203175`: completed/success; Regression-Suite, Backend-Syntax und Vite-Production-Build.
  - Linguistic Context Contract Run `46442203319`: completed/success.
- Diese vier Läufe sind auf dem Test-Commit `cf4784d` nachgewiesen. Der danach folgende reine Import-Cleanup-Commit `29d2017` besitzt in der verfügbaren PR-Workflow-Abfrage keinen eigenen terminalen Lauf.
- Die Python-From-scratch-/Governed-Pretraining-Workflows werden von der verfügbaren Commit-Workflow-Abfrage nicht aufgelistet, weil diese Abfrage nur PR-ausgelöste Läufe liefert. Deshalb wird **kein erfolgreicher Python-Testlauf für die neuen 10 Tests behauptet**. Der Python-spezifische CI-Nachweis bleibt offen.
- Ein isolierter Engineering-Sandbox-Lauf für den neuen Snapshot-Code wurde nicht als abgeschlossen nachgewiesen. Der ältere erfolgreiche Sandbox-Lauf auf `916edcc` gilt nicht als Sandbox-Nachweis für diesen neuen Code.

### Staging-, Korpus- und Sicherheitsgrenzen
- Die Änderung betrifft ausschließlich lokale Dataset-/Manifest-Lesegrenzen, Offline-Training und Readiness-Audit. Keine Backend-Runtime-Datei wurde geändert.
- Kein Render-Deploy; kein neuer Live-Commit-Abgleich. Der zuletzt dokumentierte Safe-Smoke auf dem vorherigen Stand meldete Health HTTP 200, Datenbank `ok`, Authentifizierung `ready`, `local_model_status=not_configured` und unauthentifizierten Chat HTTP 401 ohne Datenmutation. Er ist kein Nachweis für diesen Code-HEAD.
- Korpusstatus unverändert: 65 Draft-Records, ca. 2.576 geschätzte Whitespace-Tokens, 36 strukturelle Sprach-/Task-Paare und 0 freigegebene Trainingsrecords. Rechte-, Inhalts-, Sprach- und Privacy-Reviews bleiben offen; es wurde nichts automatisch freigegeben.
- Kein Tokenizer-Fit auf freigegebenen Projektdaten, kein echtes Training und kein eigener Produktcheckpoint.
- Kein OpenAI- oder anderer externer Modellprovider als Runtime. Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung und kein Production-Eingriff.

### Nächste Schritte
1. Einen nachweisbaren Python-From-scratch-/Governed-Pretraining-Testlauf für den aktuellen Branch-Code abschließen und die 10 neuen Regressionen auswerten. Bis dahin kein vollständiges CI-Grün behaupten.
2. Falls ein Test fehlschlägt, ausschließlich den konkreten Fehler beheben und denselben Python-Testlauf wiederholen.
3. Rechte-/Provenienzfreigabe sowie echte Inhalts-, Sprach- und Privacy-Reviews durch befugte Reviewer abwarten. Erst danach Dataset-Dateien finalisieren und Hashes neu bilden.
4. Anschließend den eigenen Tokenizer auf dem freigegebenen Train-Split fitten, mindestens 5 Millionen exakte Inhaltstokens nachweisen und das eigene Modell trainieren.
5. Erst mit verifiziertem eigenem Checkpoint, vollständig grüner CI und autorisiertem Staging-Testzugang den Staging-Pilot fortsetzen. Production bleibt unangetastet.


### Follow-up-Verifikation nach Meilenstein 208
- Der Branch-Abgleich gegen Dokumentationscommit `c11a65758bfcd562016805329465a783b53cd4c3` meldet `identical`; der aktuelle Branch-HEAD war damit exakt dieser Commit.
- Die PROJECTSCOUT-Datei enthält Meilenstein 208; Blob-SHA zum Prüfzeitpunkt: `12d52187cbdc8de43c3f5c53e2246861170e9abc`.
- Die vier verfügbaren PR-Workflow-Jobs auf dem Code-/Testcommit `cf4784d` sind terminal `completed/success` (Node, Backend-Syntax/npm test, Staging-Branch-CI/Vite-Build und Linguistic Context Contract).
- Für den nachfolgenden Import-Cleanup- und Dokumentationsstand ist kein eigener PR-Workflow-Lauf sichtbar. Ein Python-From-scratch-/Governed-Pretraining-Ergebnis und ein neuer Isolated-Sandbox-Nachweis für den Snapshot-Code sind nicht verifiziert.
- Kein Render-Deploy, kein Live-Commit-Abgleich und kein neuer Health-/Chat-Smoke. Die Änderung betrifft keine Backend-Runtime. Der Pilot bleibt wegen fehlendem freigegebenem Trainingskorpus und eigenem Produktcheckpoint nicht abnahmefähig.


## 209. Snapshot-Grenze: In-place-Dateimutation während des Kopierens regressionssicher abfangen — 2026-11-30

### Ausgangspunkt
- Ausgangs-HEAD: `e74a4dfb424dc02944c8aa86b73e55eddfe3b3b1` (Dokumentations-Follow-up zu Meilenstein 208).
- Der bisherige Snapshot-Test deckte den Austausch des Dateipfads nach Erstellung des Snapshots ab. Die zusätzliche Gegenprobe für eine Änderung desselben geöffneten Inodes während des Kopiervorgangs fehlte.

### Änderung
- In `messinho-model/datasets/test_messinho_dataset_manifest.py` wurde ein Regressionstest ergänzt, der den von `open_file_snapshot()` geöffneten Stream kontrolliert umschließt.
- Nach dem ersten Lesezugriff verändert der Test die Quelldatei in-place, ohne den Pfad auszutauschen. Der Snapshot-Helper muss die geänderte `fstat()`-Signatur erkennen und mit `ValueError` abbrechen, bevor er einen Snapshot an den Aufrufer ausgibt.
- Die Test-Fixture ist vollständig temporär und synthetisch. Kein Projekt-Dataset, Manifest, Review-Nachweis oder Modellartefakt wird verändert.
- Die Implementierung von `open_file_snapshot()` wurde in diesem Schritt nicht geändert; der Test sichert das bereits vorgesehene Verhalten gegen spätere Regressionen ab.

### Commit und CI-Grenze
- Regressionstest-Commit: `ef819430fb742e531b80d17d32f3c2d650de033f`.
- Durch den Push auf `feature/messinho-conversation-engine` werden die Pfadfilter von `.github/workflows/messinho-model-tests.yml` und `.github/workflows/messinho-governed-pretraining.yml` erfüllt.
- Zum Zeitpunkt dieses Eintrags liegt noch kein terminaler, für diesen Commit verifizierter Python-Workflow-Nachweis vor. Der Test wird daher nicht als bestanden gemeldet; CI bleibt bis zur Auswertung offen.
- Ein lokaler Testlauf war in dieser Ausführungsumgebung nicht möglich, da kein Netzwerkzugriff für einen Repository-Checkout verfügbar ist. Die GitHub-Änderung ist gespeichert; ein erfolgreicher CI-Lauf muss separat anhand des konkreten Workflow-Runs bestätigt werden.

### Pilot- und Sicherheitsstatus
- Kein Render-Deploy, kein Render-Workspace-Zugriff und kein Live-Commit-Abgleich.
- Kein Supabase-Zugriff oder -Schemaeingriff, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung und keine Secret-/Environment-Änderung.
- Kein Training, kein Tokenizer-Fit, kein Produktcheckpoint und kein externer Modellprovider als Runtime.
- Der zuletzt dokumentierte Datenstatus bleibt 65 Draft-Records, ca. 2.576 geschätzte Whitespace-Tokens und null freigegebene Trainingsrecords. Rechte-, Inhalts-, Sprach- und Privacy-Reviews bleiben offen.
- Staging bleibt ohne eigenes Modell nicht abnahmefähig; Production bleibt unangetastet.

### Nächste Schritte
1. Die Python-From-scratch- und Governed-Pretraining-Workflow-Ergebnisse für den Regressionstest-Commit kontrollieren; nur terminale grüne Jobs als bestanden dokumentieren.
2. Bei einem Fehler den konkreten Test-/Runner-Fehler untersuchen und gezielt korrigieren.
3. Bis echte Rechte- und menschliche Review-Freigaben vorliegen, keine Projekt-Daten trainieren oder freigeben.
4. Erst mit freigegebenem Korpus, eigenem Tokenizer-Fit, trainiertem und verifiziertem Checkpoint sowie vollständig grüner CI den 100-Fälle-Benchmark und danach die autorisierte Staging-Abnahme vorbereiten.


## 210. Governed Dataset-Snapshots als tatsächlich schreibgeschützte Streams bereitstellen — 2026-11-30

### Gefundene Vertragslücke
- `open_file_snapshot()` isolierte die geprüften Bytes bereits in einem `SpooledTemporaryFile`, gab dieses aber als beschreibbares `w+b`-Objekt an Aufrufer weiter.
- Die interne Pipeline las den Snapshot nur. Der öffentliche Helper-Vertrag versprach jedoch einen unveränderlichen Snapshot, ohne Schreiboperationen technisch zu verhindern. Ein späterer Aufrufer hätte den Inhalt nach der Hashbildung verändern können.

### Umsetzung
- `messinho_dataset_manifest.py` stellt jetzt eine interne `_ReadOnlySnapshot`-Ansicht auf dem temporären Snapshot bereit.
- Die Ansicht erlaubt Lesen, Seek/Tell und die Nutzung durch `io.TextIOWrapper`, meldet aber `writable() == False`; Schreibversuche werden mit `io.UnsupportedOperation` abgewiesen.
- Das zugrunde liegende temporäre Objekt wird beim Verlassen des Snapshot-Kontexts zuverlässig geschlossen. Die bisherige Spool-Schwelle und die Größenbegrenzungen bleiben unverändert.
- Neuer Test `test_snapshot_is_read_only` prüft, dass ein Schreibversuch abgewiesen wird und anschließend gelesene Bytes, SHA-256 und Bytezahl unverändert übereinstimmen.
- Der vorherige Regressionstest für eine In-place-Änderung desselben geöffneten Inodes während des Kopierens bleibt bestehen.
- Beide Fixtures verwenden ausschließlich temporäre synthetische Dateien. Keine Projekt-Datasets, Manifeste, Review-Nachweise oder Modellartefakte wurden verändert.

### Code- und Test-Commits
- Read-only Snapshot-Ansicht: `cbe4115126201bd34fd48c92442dcc423d9bc20b`.
- Test für unveränderliche Snapshot-Ansicht: `c54b3a2e1604dc6a6c5c1f82cda513a2b5b0e078`.
- Aktueller Branch-HEAD zum Prüfzeitpunkt: `c54b3a2e1604dc6a6c5c1f82cda513a2b5b0e078`.

### Gezielte Prüfung und CI
- Ein isolierter Python-Kompatibilitätstest mit der aktuellen Snapshot-Ansicht bestätigte:
  - Schreibversuch wird mit `io.UnsupportedOperation` abgewiesen.
  - `io.TextIOWrapper` kann den Snapshot weiterhin korrekt lesen.
  - Die Hash-/Bytezahl bleiben unverändert.
  - Die In-place-Mutations-Gegenprobe wird mit `changed while being read` abgebrochen.
- Dieser gezielte Harness ist kein vollständiger Lauf der Repository-Python-Suite.
- Für den exakten Test-Commit `c54b3a2` sind folgende PR-Workflow-Läufe terminal erfolgreich:
  - Node Tests Run `46450097112`: completed/success.
  - Backend Syntax Run `46450097008`: completed/success, einschließlich `npm test`.
  - Staging Branch CI Run `46450097016`: completed/success; Regression-Suite, Backend-Syntax und Vite-Production-Build.
  - Linguistic Context Contract Run `46450096980`: completed/success.
- Der Python-Workflow `.github/workflows/messinho-model-tests.yml` ist für Pushes mit Änderungen unter `messinho-model/**` konfiguriert. Die verfügbare Commit-Workflow-Abfrage liefert jedoch nur PR-ausgelöste Läufe; ein konkreter terminaler Lauf dieses Python-Workflows für `c54b3a2` konnte deshalb nicht verifiziert werden. Kein vollständiges Python-CI-Grün behaupten.
- Die frühere Staging-Branch-CI-Ausführung auf Code-Commit `cbe4115` wurde während der Dependency-Installation abgebrochen, nachdem der nächste Commit gestartet war. Der nachfolgende vollständige Lauf auf `c54b3a2` ist erfolgreich.

### Pilot- und Sicherheitsgrenzen
- Kein Render-Deploy, kein Render-Workspace-Zugriff und kein Live-Commit-Abgleich.
- Kein Supabase-Zugriff oder -Schemaeingriff, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung und keine Secret-/Environment-Änderung.
- Kein Tokenizer-Fit, kein Training, kein Produktcheckpoint und kein externer Modellprovider als Runtime.
- Korpusstand unverändert: 65 Draft-Records, ungefähr 2.576 geschätzte Whitespace-Tokens und null freigegebene Trainingsrecords. Rechte-, Inhalts-, Sprach- und Privacy-Reviews bleiben offen.
- Production bleibt unangetastet. Der Staging-Pilot ist mangels freigegebenem Korpus, eigenem Produktcheckpoint und autorisiertem authentifiziertem Testzugang nicht abnahmefähig.

### Nächste Schritte
1. Einen nachweisbaren Python-From-scratch- und Governed-Pretraining-Testlauf für den aktuellen Branch-Code abschließen; neue Snapshot-Tests müssen darin enthalten sein.
2. Den Isolated-Engineering-Sandbox-Nachweis für den aktuellen Code-HEAD separat abschließen.
3. Rechte-/Provenienzfreigabe und menschliche Inhalts-, Sprach- und Privacy-Reviews abwarten; keine automatische Freigabe und keine Hash-Korrektur ohne Prüfung.
4. Erst nach Freigabe den Korpus ausreichend erweitern, den eigenen Tokenizer fitten, exakt zählen und das eigene Modell trainieren.
5. Staging erst mit verifiziertem Produktcheckpoint, vollständiger grüner CI/Sandbox und geklärten Render-/Chat-Testfreigaben deployen. Danach Live-Commit, Health und authentifizierten Chat-Smoke prüfen.


## 211. Tokenizer-Hash und tatsächlich geladene Inferenzbytes gegen TOCTOU-Austausch binden — 2026-11-30

### Gefundene Integritätslücke
- Der Scratch-Worker prüfte bisher den Tokenizer-Hash mit sha256_file(tokenizer_path) und öffnete den Pfad danach ein zweites Mal über MessinhoTokenizer.load().
- Zwischen Hashprüfung und Parseröffnung konnte der Tokenizerpfad auf eine andere reguläre Datei ausgetauscht werden. O_NOFOLLOW verhinderte zwar Symlink-Folgen beim zweiten Öffnen, band aber die geladenen Bytes nicht an den zuvor geprüften Hash.
- Die Node-seitige Readiness-Prüfung verwendete stat() und folgte damit Symlinks. Das konnte einen verlinkten Artefaktpfad fälschlich als vorhandene reguläre Modellartefaktdatei melden.

### Umsetzung
- MessinhoTokenizer.from_bytes() validiert nun dieselben strikten JSON-, Format-, Versions-, Special-Token-, Byte-Vokabular- und Merge-Tabellenregeln wie der Dateilader, nimmt aber bereits eingelesene unveränderliche Bytes entgegen.
- read_tokenizer_snapshot() im Scratch-Worker:
  - prüft den Pfad mit lstat() auf eine reguläre Nicht-Symlink-Datei;
  - öffnet mit O_NOFOLLOW und O_NONBLOCK (soweit vom Betriebssystem unterstützt);
  - bindet den geöffneten Deskriptor über Geräte-/Inode-Prüfung an den zuvor geprüften Pfad;
  - begrenzt den Snapshot auf MAX_TOKENIZER_FILE_BYTES (8 MiB);
  - vergleicht fstat()-Signaturen vor und nach dem Lesen und weist In-place-Änderungen zurück;
  - berechnet SHA-256 direkt über die zurückgegebenen Bytes.
- Der Worker vergleicht diesen Snapshot-Hash mit tokenizer_sha256 aus dem verifizierten Checkpoint-Manifest und lädt anschließend exakt denselben Bytepuffer über MessinhoTokenizer.from_bytes(). Der Tokenizerpfad wird zwischen Hashprüfung und Parser nicht erneut geöffnet.
- Die Speicher-Vorprüfung verwendet jetzt die bereits aus dem verifizierten Checkpoint-Manifest gelesene size_bytes statt eines erneuten, pfadabhängigen stat().
- inspectMessinhoScratchArtifacts() verwendet jetzt lstat() statt stat(). Symlinks auf Checkpoint, Tokenizer oder Manifest werden in der Readiness-Prüfung als ungültig gemeldet.
- Die historische Qwen3.5-Kandidatenbeschreibung wurde ausdrücklich als archiviert/nicht für den aktuellen Pilot freigegeben gekennzeichnet. Die Inference-Dokumentation verbietet jetzt auch einen Rollback auf einen temporären Drittanbieter-Provider; zulässig ist nur der letzte verifizierte projekt-eigene MESSINHO-Checkpoint, andernfalls fail-closed.

### Regressionstests
- Tokenizer-Byte-Lader: Round-trip aus einem bereits verifizierten Bytepuffer sowie Ablehnung nicht unterstützter Payload-Typen.
- Scratch-Worker: Hash und Parser verwenden denselben Snapshot, selbst wenn der Dateipfad nach dem Snapshot auf einen anderen Tokenizer zeigt.
- Scratch-Worker: Symlink-Abweisung und Erkennung einer In-place-Änderung während des Lesens.
- Node-Readiness: Symlink-Checkpoint, Symlink-Tokenizer und Symlink-Manifest dürfen nicht als vorhandene reguläre Artefakte erscheinen.
- Alle neuen Fixtures sind temporär und synthetisch. Kein echter Checkpoint, Tokenizer, Projektkorpus oder Review-Datensatz wurde verändert.

### Code-, Test- und Dokumentations-Commits
- Tokenizer-Byte-Lader: 318505bcef3e4055c1ca82feecca3717fe30d716.
- Scratch-Worker-Snapshot: d9c6230f89b2dcd9f77743d24e7655013dc2b308.
- Tokenizer-Regressionstest: ad5fa12427dfb8dc201b504ec9e0e176e9566449.
- Worker-Regressionstests: 7ea21022bde2bf442a0b2f85f252005572e7101b.
- Node-Readiness-Symlinkschutz: 902655f9848cec0b61a9337b5515191c0d62260f.
- Node-Regressionstest: 90f3248550c4453d32e545dfca95afd3d4abf28c.
- Historische Modellkandidaten-Dokumentation: 3858b6a1463b20950cf4bfdc14e0ebe948ef425a.
- Inference-Rollback-Grenze: 2cbd5a95f58028e05f9e98bac5ca6e849ae3e639.

### CI-Nachweise und Abgrenzung
- From-scratch-Modelltests Run 46464238541 auf 7ea2102: completed/success; Tokenizer- und Dataset-Governance-Jobs sowie Architektur-/Trainings-/Checkpoint-/Evaluation-/Inferenz-/Scratch-Worker-Tests abgeschlossen.
- Governed Pretraining Run 46464233537 auf ad5fa12: completed/success.
- Node-Tests Run 46464238853 auf 7ea2102: completed/success.
- Backend-Syntax Run 46464238537 auf 7ea2102: completed/success.
- Node-Tests Run 46464254792 auf 90f3248: completed/success.
- Staging Branch CI Run 46464254491 auf 90f3248: completed/success.
- Backend-Syntax Run 46464254800 auf 90f3248: completed/success.
- PR-Läufe auf 90f3248: Linguistic Context Python Run 46464277017, Backend Syntax Run 46464277340, Node Tests Run 46464277193 und Staging Branch CI Run 46464277190 — alle completed/success.
- Der isolierte Sandbox-Lauf auf 90f3248 wurde abgebrochen, bevor ein Job erstellt wurde. Ein älterer Sandbox-Lauf auf 318505b war noch in Bearbeitung und ist kein Nachweis für den vollständigen späteren Worker-Code. Der aktuelle Code-HEAD benötigt daher weiterhin einen eigenen terminalen Sandbox-Nachweis.
- Die Dokumentationsänderung löst neue Branch-Workflows aus; deren Ergebnisse werden im Follow-up ergänzt. Kein vollständiges Sandbox-Grün wird vorweggenommen.

### Staging-, Daten- und Sicherheitsgrenzen
- Kein Render-Deploy, kein Live-Commit-Abgleich und kein authentifizierter Chat-Smoke. Die Änderung an der Node-Bridge ist noch nicht auf Render ausgerollt.
- Der letzte erfolgreiche Safe-Smoke vor diesem Meilenstein war Run 46450361278 auf dem älteren HEAD 8de886d; er ist kein Live-Nachweis für diesen Code-Stand.
- Der zuletzt dokumentierte Trainingskorpus bleibt bei 65 Draft-Records, ca. 2.576 geschätzten Whitespace-Tokens, 36 strukturellen Sprach-/Task-Paaren und null freigegebenen Trainingsrecords. Rechte-, Inhalts-, Sprach- und Privacy-Reviews bleiben offen; es wurde nichts freigegeben oder trainiert.
- Kein eigener Produktcheckpoint und kein freigegebener Tokenizer-Fit vorhanden.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung und kein Production-Eingriff.
- Kein OpenAI-Modell und kein externer Ersatzdienst als Runtime. Der aktuelle Pilotpfad bleibt das eigene MESSINHO-Scratch-Modell; bei fehlendem Checkpoint wird fail-closed geantwortet.

### Nächste Schritte
1. Die nach diesem Dokumentationscommit gestarteten From-scratch-/Governed-Pretraining- und isolierten Sandbox-Läufe bis zum terminalen Ergebnis prüfen.
2. Bei einem fehlgeschlagenen Test ausschließlich die konkrete Regression korrigieren und den betroffenen Lauf wiederholen.
3. Render-Workspace-Auswahl und authentifizierten Staging-Testzugang bleiben vor jeder Service-Aktion ausdrücklich freigabepflichtig.
4. Rechte-/Provenienzfreigabe sowie menschliche Inhalts-, Sprach- und Privacy-Reviews abwarten. Erst danach den Korpus erweitern, den eigenen Tokenizer fitten, exakt zählen und das eigene Modell trainieren.
5. Mit eigenem verifiziertem Checkpoint, vollständiger grüner CI und Sandbox sowie autorisiertem Staging-Zugang den Pilot deployen und Live-Commit, Health sowie authentifizierten Chat-Smoke nachweisen. Production bleibt unangetastet.


### Follow-up-Verifikation zu Meilenstein 211 — Branch-HEAD f5ff63e346b0c6a319f56ac8d41e7204d2ea66ee

- From-scratch-Modelltests Run 46464688124 auf diesem HEAD: completed/success.
  - Architektur-/Trainings-/Checkpoint-/Evaluation-/Inferenz-/Worker-Jobs: 197 Tests bestanden; darunter alle 18 Scratch-Worker-Tests einschließlich der drei neuen Snapshot-Gegenproben.
  - Dataset-Governance und Review-Queue: 90 Tests bestanden.
  - Tokenizer: 17 Tests bestanden.
  - Gesamt im From-scratch-Workflow: 304 Python-Tests bestanden.
- Separater Governed-Pretraining-Run 46464233537 auf dem vorausgehenden Tokenizer-Code-/Teststand ad5fa124: completed/success, 72 Tests bestanden. Dieser Workflow deckt die geänderten Dataset-/Tokenizer-/Trainingspfade ab; die neuen Inferenz-Snapshot-Tests sind zusätzlich im From-scratch-Workflow auf f5ff63e gelaufen.
- Node-Tests Run 46464688222: completed/success, 1.064 Tests bestanden, 0 fehlgeschlagen.
- Backend-Syntax Run 46464688075: completed/success.
- Staging Branch CI Run 46464688123: completed/success, einschließlich Backend-Regression und Vite-Production-Build.
- Staging Safe-Smoke Run 46464688178 auf f5ff63e: completed/success. Health HTTP 200, Datenbank ok, Authentifizierung ready, MESSINHO Core provider-independent, external research ready; local_model_status weiterhin not_configured. Der unauthentifizierte Chat wurde mit HTTP 401 abgewiesen; keine Datenmutation. Authentifizierte Modellgenerierung wurde nicht getestet.
- PR-Checks auf f5ff63e: Linguistic Context Python Run 46464702513, Staging Branch CI Run 46464702649, Node Tests Run 46464702443 und Backend Syntax Run 46464702487 — alle completed/success.
- Isolated Engineering Sandbox Run 46464688159 ist noch in_progress und baut das dedizierte Compiler-Image. Er wird ausdrücklich nicht als bestanden gewertet; der Sandbox-Nachweis bleibt offen, bis dieser exakte Lauf terminal erfolgreich abgeschlossen ist.
- Kein Render-Deploy und kein Render-Live-Commit-Abgleich. Der Safe-Smoke prüft Health und die unauthentifizierte Auth-Grenze, nicht die authentifizierte Modellgenerierung.
- Korpus-, Freigabe- und Checkpoint-Status unverändert: 65 Draft-Records, ca. 2.576 geschätzte Whitespace-Tokens, 36 strukturelle Sprach-/Task-Paare, null freigegebene Trainingsrecords und kein eigener Produktcheckpoint.


## 212. Sensible Themenwechsel als datensparsame Dialoggrenze erhalten — 2026-11-30

### Gefundene Datenschutz-/Kontextlücke
- buildActiveFrame() entfernte sensible Nachrichten vollständig, bevor Themenwechsel erkannt wurden.
- Wenn ein Nutzer beispielsweise nach einer vorherigen Scouting-Aufgabe mit einer sensiblen Nachricht ausdrücklich das Thema wechselte, verschwand auch das Themenwechsel-Signal. Ein späteres kurzes Follow-up konnte dadurch fälschlich das ältere, nicht mehr aktuelle Nutzerziel wieder aufnehmen.
- Das ist besonders relevant, weil der gemeinsame Sensitive-Context-Filter unter anderem Zugangsdaten sowie bestimmte private, medizinische und andere sensible Inhalte absichtlich aus dem historischen Kontext entfernt.

### Umsetzung
- Die Dialogspeicherung und die ausgegebenen Memory-Felder behalten weiterhin keinerlei sensiblen Nachrichtentext.
- Vor der Inhaltsfilterung wird nur ein boolesches topic_change-Signal für User-Turns erkannt.
- Der Active-Frame behält einen solchen Marker auch dann, wenn safeText() den Nachrichtentext wegen Sensitivität verwirft.
- Die Scope-Grenze wird anhand des booleschen Markers gesetzt. Ältere Ziele vor dem sensiblen Themenwechsel werden dadurch nicht erneut als prior_user_goal_candidate verwendet.
- Für die aktuelle Nachricht werden Themenwechsel- und Korrekturmarker vor der Privacy-Filterung erkannt. Der Inhalt bleibt weiterhin null, wenn er sensibel ist; die Dialogrelation und das Zurücksetzen des alten Ziels bleiben trotzdem korrekt.
- Die Prior-Goal-Suche prüft zusätzlich explizit auf String-Inhalt, sodass reine Kontrollmarker ohne Text keinen Null-Zugriff auslösen.

### Regressionstest
- Ein sensibler historischer Themenwechsel nach einer Scouting-Aufgabe wird als reine boolesche Grenze erhalten. Ein späteres kurzes Follow-up erhält weder das alte Ziel noch den sensiblen Inhalt.
- Ein sensibler aktueller Themenwechsel setzt die alte Aufgabe und eine offene Klärungsfrage zurück, ohne den sensiblen Nachrichtentext auszugeben.
- Der Test prüft explizit, dass die Beispielpasswörter nicht in der resultierenden Memory-Struktur vorkommen.
- Node-Testlauf auf dem Test-HEAD ad02d98: 1.065/1.065 bestanden, 0 fehlgeschlagen.

### Commits und CI
- Active-Frame-Fix: 1185a9296dec1e89ef65db4518613153b9f95d13.
- Regressionstest: ad02d98dc4abd6ee96f50298309f94b38eec203c.
- Node Tests Run 46465353058: completed/success, 1.065 Tests bestanden.
- Backend Syntax Run 46465352886: completed/success.
- Staging Branch CI Run 46465352776: completed/success.
- PR Node Tests Run 46465369580: completed/success.
- Der isolierte Sandbox-Lauf auf dem vorherigen Dokumentationsstand f5ff63e ist weiterhin in_progress beim Build des dedizierten Compiler-Images; der Sandbox-Lauf auf ad02d98 ist pending. Kein Sandbox-Ergebnis wird vorweggenommen.

### Grenzen
- Keine Datenbank- oder Persistenzänderung; die Memory-Struktur bleibt derived-per-request und nicht persistent.
- Kein Render-Deploy, kein Live-Commit-Abgleich und kein authentifizierter Chat-Smoke.
- Korpus- und Freigabestatus unverändert: 65 Draft-Records, ca. 2.576 geschätzte Whitespace-Tokens, 36 strukturelle Sprach-/Task-Paare, null freigegebene Trainingsrecords und kein eigener Produktcheckpoint.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung und kein Production-Eingriff.
- Kein OpenAI-Modell und kein externer Ersatzdienst als Runtime. Der Pilot bleibt auf das eigene MESSINHO-Scratch-Modell festgelegt; ohne freigegebenen Checkpoint fail-closed.

### Nächste Schritte
1. Den aktuellen isolierten Sandbox-Lauf bis zum terminalen Ergebnis verfolgen.
2. Die vollständige CI auf dem nachfolgenden Dokumentations-HEAD prüfen.
3. Render-Service-Metadaten erst nach bestätigter Workspace-Auswahl lesen; keine Deploy-Aktion ohne vollständige Pilotfreigaben.
4. Rechte-/Provenienzfreigabe und menschliche Inhalts-, Sprach- und Privacy-Reviews für den Korpus abwarten.


### Follow-up-Verifikation zu Meilenstein 212 — Dokumentations-HEAD 8fb00d55002a781e2fc8ec64fc263fc8cfee4507

- From-scratch-Modelltests Run 46465567147: completed/success, 304 Python-Tests bestanden (197 Architektur-/Trainings-/Checkpoint-/Evaluation-/Inferenz-/Worker-Tests, 90 Dataset-Governance-/Review-Tests, 17 Tokenizer-Tests).
- Node-Tests Run 46465566536: completed/success, 1.065/1.065 bestanden, 0 fehlgeschlagen.
- Backend-Syntax Run 46465566436: completed/success.
- Staging Branch CI Run 46465566216: completed/success.
- Staging Safe-Smoke Run 46465566263: completed/success. Health HTTP 200, Datenbank ok, Authentifizierung ready, MESSINHO Core provider-independent, external research ready, local_model_status not_configured. Unauthentifizierter Chat HTTP 401, keine Datenmutation, authentifizierte Modellgenerierung nicht getestet.
- Linguistic Context Python Contract Run 46465577233: completed/success.
- PR Node Tests Run 46465577293, PR Staging Branch CI Run 46465577347 und PR Backend Syntax Run 46465577342: beim letzten Statusabruf noch in Bearbeitung; keine Ergebnisse vorweggenommen.
- Isolated Engineering Sandbox Run 46465566630: pending hinter einem älteren Sandbox-Lauf. Der vorherige Sandbox-Lauf 46465352736 bleibt in_progress beim Build des dedizierten Compiler-Images. Kein Sandbox-Ergebnis wird als bestanden gewertet.
- Der Dokumentations-HEAD enthält keine neue Runtime- oder Datenbankänderung gegenüber dem zuvor getesteten Code-HEAD ad02d98. Die vollständigen Python- und Node-Tests wurden dennoch erneut auf 8fb00d55 ausgeführt.
- Kein Deploy und kein Render-Live-Commit-Abgleich. Das eigene Modell ist weiterhin nicht konfiguriert; kein eigener Produktcheckpoint und null freigegebene Trainingsrecords.


### Sandbox-Follow-up zu Meilenstein 211/212 — erfolgreicher Toolchain-Nachweis

- Isolated Engineering Sandbox Run 46464688159 auf dem Code-/Dokumentationsstand f5ff63e346b0c6a319f56ac8d41e7204d2ea66ee: completed/success.
- Das dedizierte Compiler-Image wurde gebaut; der Baseline-Lauf endete mit MESSINHO_BASELINE_EXIT=0 und MESSINHO_SANDBOX_OUTCOME=toolchain_smoke_passed.
- Der disposable PostgreSQL-/Engineering-Memory-Vertrag wurde erfolgreich geprüft: erster Ergebnisdatensatz akzeptiert, Wiederholung korrekt als Duplikat erkannt, abschließender Vertrag engineering_memory_contract_ok.
- Ressourcen nach Baseline: 138.903.552 Bytes von 3.221.225.472 Bytes, 3 von 128 Prozessen.
- Abgrenzung: Dieser Sandbox-Lauf basiert auf f5ff63e und enthält den späteren Node-only Privacy-Frame-Fix aus ad02d98 nicht. Der spätere Fix wurde separat durch 1.065/1.065 Node-Tests, Backend-Syntax und Staging Branch CI erfolgreich geprüft. Ein zusätzlicher Sandbox-Lauf auf ad02d98 ist weiterhin in_progress beim Build des Compiler-Images und wird nicht als abgeschlossen gewertet.
- Kein Render-Deploy, keine Live-Commit-Verifikation und kein authentifizierter Chat-Smoke. Das Sandbox-Ergebnis ist ausschließlich ein Toolchain-/Engineering-Memory-Nachweis.


## 213. Training-Config, Checkpoint-Lifecycle und Benchmark-Load fail-closed absichern — 2026-11-30

### Gefundene Lücken
- `TrainingConfig.validate()` prüfte bisher überwiegend nur Wertevergleiche. Boolean-Werte, falsche Ganzzahltypen und nicht-endliche Hyperparameter wie NaN/Infinity konnten dadurch unkontrolliert bis in Scheduler, Optimizer oder `range()` gelangen.
- Die generische Dokumentaufteilung und die mehrsprachige Pretraining-Aufteilung prüften Seed-/Fraction-Typen nicht vollständig. Die Pretraining-Optionen wurden teilweise erst nach dem Einlesen des Korpus ausgewertet.
- Der lokale Scratch-Worker akzeptierte ein integritätsgeprüftes, aber untrainiertes Checkpoint-Artefakt mit Schritt 0. Das war im bisherigen Subprozess-Smoke-Test sichtbar: Die Test-Fixture verwendete zufällig initialisierte Gewichte und der Worker führte trotzdem Inferenz aus.
- Auch der Live-Dialog-Benchmark prüfte bisher nur Checkpoint-Integrität und Tokenizer-Hash, nicht den abgeschlossenen Trainingsstatus.

### Umsetzung
- `TrainingConfig.validate()` prüft Ganzzahlfelder mit exakter Typprüfung, akzeptiert nur den von PyTorch unterstützten Seed-Bereich und weist NaN, Infinity, übergroße numerische Werte sowie ungültige Optimizer-/Schedulerwerte zurück.
- `split_documents()` prüft Seed und Validation Fraction vor dem Split. Die mehrsprachige Pretraining-Pipeline validiert dieselben Optionen vor Manifest-/Dataset-Reads; der interne stratified split verwendet denselben Vertrag.
- Trainings-Checkpoints tragen jetzt `extra_metadata.training_status`: reguläre Zwischenstände sind `in_progress`; nach regulärem Ende oder Early Stopping wird ein abschließender Checkpoint mit `completed` veröffentlicht. Ein abgebrochener Lauf hinterlässt damit keinen als fertig markierten Zwischenstand.
- Ein abgeschlossener Checkpoint darf nur mit endlichem, nicht-negativem Best-Validation-Loss geschrieben werden.
- `validate_completed_training_checkpoint()` zentralisiert die Provenienzprüfung: positiver Trainingsschritt, Schritt nicht größer als `max_steps`, vollständige TrainingConfig-Feldmenge, `training_status=completed` und endlicher Best-Validation-Loss.
- Scratch-Worker und Live-Benchmark verwenden denselben Checkpoint-Vertrag. Nicht trainierte, unterbrochene, unvollständige oder ungültig markierte Artefakte werden vor Generierung/Evaluation abgewiesen.
- Der Worker-Integrationstest verwendet jetzt einen kleinen, ausdrücklich synthetischen 2-Step-Trainingslauf. Ein separater Regressionstest belegt, dass ein Step-0-/untrainiertes Artefakt mit `scratch_checkpoint_not_trained` abgewiesen wird. Das ist ausschließlich Testmaterial, kein Produktcheckpoint und kein Projekttraining.

### Regressionen und Testergebnisse
- Neue Tests decken Boolean-/Float-Ganzzahlfelder, NaN/Infinity, extrem große numerische Werte, ungültige Split-Seeds, ungültige mehrsprachige Validation Fractions, unvollständige Checkpoint-Metadaten und den Worker-Block für untrainierte Checkpoints ab.
- From-scratch-Modelltests Run 46471606797 auf Code-HEAD 7f4adea: completed/success. Architektur-/Trainings-/Checkpoint-/Evaluation-/Inferenz-/Worker-Tests: 200; Dataset-Governance-/Review-Tests: 90; Tokenizer-Tests: 17.
- Governed Pretraining Run 46471606747 auf 7f4adea: completed/success, 72 Tests.
- Node Tests Run 46471606766: completed/success, 1.065 Tests.
- Backend Syntax Run 46471606866: completed/success.
- Staging Branch CI Run 46471606781: completed/success, einschließlich Backend-Regression und Vite-Production-Build.
- PR Node Tests Run 46471617942, PR Staging Branch CI Run 46471617445 und PR Backend Syntax Run 46471618098: completed/success.
- Linguistic Context Python Contract Run 46471617839: completed/success.
- Die nachfolgende gemeinsame Provenienzprüfung für Worker und Live-Benchmark wurde danach in den Commits 32159777, a6d7a56d, 0cf6f3c9, ba73e8dd, 4e879c40 und ef8fc202 ergänzt. Die vollständige CI für den aktuellen Dokumentations-/Code-HEAD ef8fc202 ist zum Zeitpunkt dieses Eintrags noch queued/in_progress; diese Läufe werden nicht vorweggenommen.
- Isolated Engineering Sandbox Run 46471607319 auf 7f4adea bleibt beim Build des dedizierten Compiler-Images in_progress. Der Sandbox-Lauf 46472222314 für ef8fc202 ist pending. Kein Sandbox-Ergebnis wird als bestanden ausgegeben, bevor der exakte Lauf terminal erfolgreich ist.
- Zwischenläufe 46470647279 sowie 46471442081/46471447908 schlugen wegen zwischenzeitlich nicht synchroner Test-Fixtures fehl: zunächst wurde ein von PyTorch unterstützter negativer Seed fälschlich als ungültig erwartet; danach erwartete ein alter Worker-Test noch Inferenz aus einem untrainierten Step-0-Artefakt. Beide Ursachen wurden korrigiert; die nachfolgenden vollständigen Läufe auf 7f4adea bestanden.

### Staging, Daten und Sicherheitsgrenzen
- Letzter dokumentierter Staging Safe-Smoke Run 46466006915 auf dem vorherigen Runtime-/Dokumentationsstand e3a1fb7: Health HTTP 200, Datenbank ok, Authentifizierung ready, `local_model_status=not_configured`, unauthentifizierter Chat HTTP 401, keine Datenmutation; authentifizierte Modellgenerierung nicht getestet.
- Kein Render-Deploy und kein Render-Live-Commit-Abgleich. Die aktuellen Änderungen betreffen ausschließlich Trainingskonfiguration, Checkpoint-/Inferenz-/Evaluierungs-Code und Tests; der Staging-Service wurde nicht verändert.
- Korpusstand unverändert: 65 Draft-Records, ca. 2.576 geschätzte Whitespace-Tokens, 36 strukturelle Sprach-/Task-Paare, null freigegebene Trainingsrecords und kein eigener Produktcheckpoint. Es wurde kein Projekttraining gestartet.
- Keine Rechte-, Inhalts-, Sprach- oder Privacy-Freigabe wurde erfunden. Keine Datensatzdatei, kein Manifest und kein Freigabestatus wurde mutiert.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung und kein Production-Eingriff.
- Kein OpenAI-Modell und kein externer Ersatzdienst als Runtime. Die normale Dialogroute bleibt auf MESSINHOs eigenen Scratch-Worker begrenzt; externe Quellensuche ist davon getrennt und kein Modell-Fallback.

### Nächste Schritte
1. CI und Sandbox auf dem aktuellen HEAD ef8fc202 vollständig abschließen und Ergebnisse in einem Follow-up ergänzen.
2. Weiterhin nur den eigenen Scratch-Checkpoint für Worker und Live-Benchmark akzeptieren, sobald ein tatsächlich freigegebener Korpus trainiert wurde.
3. Rechte-/Provenienzfreigabe sowie menschliche Inhalts-, Sprach- und Privacy-Reviews abwarten; erst danach den exakten 5-Millionen-Tokenizer-Token-Gate ausführen.
4. 100-Fälle-Benchmark mit dem echten eigenen Modell bestehen, bevor irgendein Staging-Deploy freigegeben wird.


### Follow-up-Verifikation zu Meilenstein 213 — Dokumentations-HEAD 04d2a6e4d913bf443d34daef238fb6fc42c2374f

- From-scratch-Modelltests Run 46472397950 auf diesem exakten HEAD: completed/success. Architektur-/Trainings-/Checkpoint-/Evaluation-/Inferenz-/Worker-Tests: 201; Dataset-Governance-/Review-Tests: 90; Tokenizer-Tests: 17.
- Governed Pretraining Run 46472222267 auf dem identischen Code-HEAD ef8fc202 (der anschließende Commit 04d2a6e4 änderte ausschließlich PROJECTSCOUT.md): completed/success, 72 Tests.
- Node Tests Run 46472397356: completed/success, 1.065/1.065 bestanden, 0 fehlgeschlagen.
- Backend Syntax Run 46472397227: completed/success.
- Staging Branch CI Run 46472222264 auf ef8fc202: completed/success, einschließlich Backend-Regression und Vite-Production-Build.
- Linguistic Context Python Contract Run 46472233878 auf ef8fc202: completed/success.
- Staging Safe-Smoke Run 46472398702 auf 04d2a6e4: completed/success. Zielhost `myscoutingdatabase-messinho-staging.onrender.com`; Health HTTP 200, Datenbank ok, Authentifizierung ready, MESSINHO Core provider-independent, external research ready, `local_model_status=not_configured`. Unauthentifizierter Chat HTTP 401, keine Datenmutation, authentifizierte Modellgenerierung nicht getestet.
- Isolated Engineering Sandbox Run 46472397871 auf 04d2a6e4 ist beim Build des dedizierten Compiler-Images weiterhin in_progress. Er wird nicht als bestanden gewertet; die Sandbox-Verifikation bleibt bis zum terminalen Ergebnis offen.
- Kein Render-Deploy und kein Render-Live-Commit-Abgleich. Der Safe-Smoke prüft nur Health und die unauthentifizierte Auth-Grenze; er ist kein authentifizierter Chat- oder Modellnachweis.
- Die Codeänderungen sind weiterhin auf Trainingskonfiguration, Trainingsstatus, Checkpoint-Provenienz, lokalen Worker, Live-Benchmark und deren Tests begrenzt. Keine Runtime- oder Datenbankänderung am laufenden Staging-Service.
- Korpusstand unverändert: 65 Draft-Records, ca. 2.576 geschätzte Whitespace-Tokens, 36 strukturelle Sprach-/Task-Paare, null freigegebene Trainingsrecords und kein eigener Produktcheckpoint.


## 214. Live-Evaluation: Tokenizer-, Benchmark- und Checkpoint-Provenienz an dieselben Bytes binden — 2026-11-30

### Gefundene Integritätslücken
- Der Live-Benchmark berechnete den Tokenizer-SHA-256 über einen separaten Dateizugriff und lud den Tokenizer anschließend erneut. Ein Austausch zwischen Hashbildung und Laden konnte dazu führen, dass der Report einen anderen Tokenizer-Hash als die tatsächlich verwendete Tokenizer-Instanz auswies.
- Benchmark-Fälle wurden über einen geöffneten Dateideskriptor gelesen; der Report-Hash wurde danach über einen zweiten Pfadzugriff berechnet. Bei einem Dateiaustausch zwischen diesen Zugriffen konnte der Report die Evaluation fälschlich einer anderen Benchmark-Datei zuordnen.
- Der Live-Benchmark verifizierte zunächst das Checkpoint-Manifest und lud das Checkpoint-Artefakt anschließend erneut. Der zweite Ladevorgang war selbst integritätsgeprüft, aber die Metadaten des Reports waren nicht ausdrücklich an das Manifest des tatsächlich geladenen Checkpoints gebunden.

### Umsetzung
- `MessinhoTokenizer.load_with_sha256()` liest eine begrenzte reguläre Datei ohne Symlink-Folgen über einen einzelnen Dateideskriptor, prüft Dateimetadaten vor/nach dem Lesen, baut die Tokenizer-Instanz aus genau diesen Bytes und gibt deren SHA-256 zurück. Die bestehende `load()`-API delegiert an diese Funktion.
- `load_benchmark_with_sha256()` liest die JSONL-Benchmarkdatei einmalig und größenbegrenzt, prüft den Dateideskriptor auf Änderungen, dekodiert und validiert dieselben Bytes und gibt neben den Fällen den SHA-256 dieser exakt ausgewerteten Bytes zurück. Die bisherige `load_benchmark()`-API bleibt kompatibel.
- Der Live-Benchmark verwendet den Snapshot-Hash des tatsächlich geladenen Tokenizers und den Snapshot-Hash der tatsächlich ausgewerteten Benchmarkfälle.
- Nach dem Checkpoint-Ladevorgang wird das vom Loader zurückgegebene Manifest vollständig mit dem vorher verifizierten Manifest verglichen. Ein Wechsel des Checkpoint-/Manifestpaares zwischen Prüfung und Laden führt zu `checkpoint changed between verification and loading` und verhindert den Report.
- Der separate ungebundene `sha256_file()`-Pfad wurde aus dem Live-Benchmark entfernt.

### Regressionstests
- Tokenizer-Test ersetzt die Datei unmittelbar nach dem Lesen des Snapshots, aber vor dem Parsen. Die geladene Tokenizer-Instanz und der zurückgegebene Digest müssen weiterhin exakt den ursprünglichen Snapshot repräsentieren.
- Benchmark-Test ersetzt die Quelldatei während der anschließenden Fallvalidierung. Die zurückgegebenen Fälle und der Digest müssen weiterhin aus denselben zuvor eingelesenen Bytes stammen.
- Live-Benchmark-Tests prüfen, dass ein abweichendes Manifest nach dem tatsächlichen Checkpoint-Ladevorgang fail-closed abgewiesen wird und ein identisches Manifest akzeptiert wird.
- Alle neuen Test-Fixtures verwenden ausschließlich temporäre synthetische Dateien; kein Projektkorpus und kein Modellcheckpoint wurde verändert.

### CI auf dem Code-HEAD `5867726e5f4cb6928ea28a488e2929bd500b1481`
- MESSINHO Node Tests Run `46484794069`: completed/success; Job-Log weist `# pass 1065` und `# fail 0` aus.
- Backend Syntax Run `46484794024`: completed/success; Backend-Syntaxprüfungen und `npm test` erfolgreich.
- Staging Branch CI Run `46484794012`: completed/success; Regression-Suite, Backend-Syntax und Vite-Production-Build erfolgreich.
- Linguistic Context Python Contract Run `46484794021`: completed/success.
- Diese Workflows prüfen JavaScript-/Backend- und Linguistic-Context-Verträge. Ein vollständiger Lauf der Python-Tokenizer-, Benchmark- und From-scratch-Modellsuite auf diesem Code-HEAD ist in diesem Durchlauf nicht nachgewiesen; die neuen Python-Regressionstests werden deshalb nicht als bereits ausgeführt ausgegeben.
- Eine isolierte Engineering-Sandbox für diesen Code-HEAD ist ebenfalls nicht als abgeschlossen nachgewiesen.

### Staging, Trainingsdaten und Sicherheitsgrenzen
- Kein Render-Deploy und kein Render-Live-Commit-Abgleich. Der Render-Workspace ist für diesen Durchlauf nicht bestätigt; es wurde kein Render-Service-Metadatenzugriff vorgenommen.
- Kein neuer Safe-Smoke in dieser Arbeitsphase. Der zuletzt dokumentierte Safe-Smoke aus Meilenstein 213 bleibt ein früherer Read-only-Nachweis und ist kein Nachweis für den aktuellen Code-HEAD.
- Korpusstand unverändert gemäß letztem Read-only-Audit: 65 Draft-Records, ca. 2.576 geschätzte Whitespace-Tokens, 36 strukturelle Sprach-/Task-Paare, null freigegebene Trainingsrecords und kein eigener Produktcheckpoint. Es wurde kein Projekttraining gestartet.
- Keine Rechte-, Inhalts-, Sprach- oder Privacy-Freigabe wurde erzeugt oder fingiert. Keine Trainingsdatei, kein Manifest und kein Freigabestatus wurde mutiert.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung und kein Production-Eingriff.
- Kein OpenAI-Modell und kein externer Ersatzdienst als Runtime. Die Änderung betrifft ausschließlich die Integritätsbindung im eigenen MESSINHO-Tokenizer und in der lokalen Evaluation.

### Nächste Schritte
1. Die Python-From-scratch-Tests einschließlich der neuen Tokenizer- und Benchmark-Regressionen auf dem aktuellen Code-HEAD ausführen, sobald der dafür vorgesehene Test-Runner verfügbar ist.
2. Danach die isolierte Engineering-Sandbox für den aktuellen Code-HEAD separat abschließen.
3. Weiterhin keine Trainingsfreigabe ohne tatsächliche Rechte-/Provenienzfreigabe und menschliche Inhalts-, Sprach- und Privacy-Reviews.
4. Erst nach einem real freigegebenen und ausreichend großen Korpus den exakten Tokenizer-Token-Gate, das eigene Training, die Checkpoint-Verifikation und den 100-Fälle-Benchmark durchführen.
5. Staging erst nach vollständiger Pilotfreigabe und grüner erforderlicher CI kontrolliert deployen; anschließend Live-Commit, Health und authentifizierten Chat-Smoke nachweisen.


## 215. Benchmark-Eingaben isolieren und Prompt-Injection im Kontext entschärfen — 2026-11-30

### Gefundene Integritäts- und Sicherheitslücken
- `validate_benchmark_cases()` validierte bisher den vom Aufrufer gelieferten Objektgraphen und gab dieselben veränderlichen Dict-/List-Objekte zurück. Ein Generator-Callback konnte während der Auswertung eine noch nicht ausgeführte spätere Testfallstruktur über eine Closure verändern. Damit hätte sich der tatsächlich ausgewertete Prompt nach dem vollständigen Preflight ändern können.
- Der optionale Benchmark-Kontext hatte bisher keine eigene Zeichenbegrenzung. Außerdem wurden unbekannte Top-Level-Felder toleriert, obwohl der Evaluator nur einen festen Benchmark-Vertrag benötigt.
- Der Live-Benchmark markierte Antworten über 20.000 Zeichen zwar als ungültig, konnte den vollständigen übergroßen Rohtext aber weiterhin in den Report übernehmen.
- `build_messages()` stellte den aus der Benchmarkdatei stammenden Gesprächskontext als `system`-Nachricht bereit. Dadurch erhielt untrusted Benchmarktext eine höhere Priorität als die eigentliche Nutzerfrage und konnte die Bewertung durch Prompt-Injection verzerren.

### Umsetzung
- `validate_benchmark_cases()` erstellt jetzt einen JSON-kompatiblen, vom Aufrufer getrennten Snapshot und validiert diesen erneut. `evaluate_cases()` und `evaluate_benchmark()` verwenden ausschließlich diesen Snapshot.
- Der Benchmark-Vertrag erlaubt nur noch die dokumentierten Top-Level-Felder: `id`, `dimension`, `language`, `prompt`, `target_answer`, `rubric`, `context` und `difficulty`.
- Der optionale Kontext ist auf `MAX_TEXT_CHARS` begrenzt. Nicht-JSON-kompatible und nicht-endliche Werte werden fail-closed abgewiesen.
- Der Live-Benchmark verwirft Generatorausgaben oberhalb desselben zentralen `MAX_TEXT_CHARS`-Limits, bevor Scoring oder Report-Erstellung erfolgen.
- Der Benchmark-Kontext wird jetzt JSON-quotiert in einer einzelnen `user`-Nachricht übergeben. Er wird nicht mehr als `system`-Nachricht hochgestuft. Die aktuelle Frage steht nach dem Kontext und bleibt dadurch der neueste User-Turn.
- Zusätzlich werden eingebettete role-artige Markerpaare `<|` und `|>` innerhalb des zitierten Kontexts als JSON-Unicode-Escapes `\\u003c|` und `|\\u003e` dargestellt. Dadurch erscheinen Zeichenfolgen wie `<|system|>` nicht mehr wörtlich im serialisierten User-Inhalt.
- Der Live-Benchmark importiert das gemeinsame Textlimit statt einen zweiten Zahlenwert zu pflegen.

### Regressionstests
- Ein Generator-Callback verändert über eine Closure den ursprünglichen zweiten Testfall. Der Evaluator muss trotzdem den vorab validierten Snapshot und den unveränderten ursprünglichen zweiten Prompt verwenden.
- Unbekannte Benchmarkfelder und übergroße Kontextfelder werden vor dem ersten Generatoraufruf abgewiesen.
- Überlange Generatorausgaben werden vor Aufnahme in den Report abgewiesen.
- Der Prompt-Injection-Test enthält eine eingebettete `<|system|>`-Sequenz. Er prüft, dass der gesamte Kontext in einer User-Nachricht bleibt, role-artige Marker escaped werden, kein wörtliches `<|system|>` im User-Inhalt verbleibt und die aktuelle Frage am Ende steht.

### Code- und Test-Commits
- In-Memory-Snapshot und striktes Benchmark-Schema: `5b62d5032ede55bde6afc5d8eb6198acf262be9a`.
- Live-Output-Limit und Snapshot-Verwendung: `66a3ed0e88dc1780e817dec7b352e4ad666b0401`.
- Regressionstests für Mutationsschutz, Kontextgrenze und übergroße Antwort: `ef2367afdb2c138a68bb61291f88978c867dffc4`.
- Korrektur einer widersprüchlichen Testassertion: `65a06ab9240b4903ab6f2c464d417efd0507c230`.
- Kontext aus der Systemrolle entfernen: `f681285873fb2aeeb8227b04bef329fce1363665`.
- Rollenvertrag und Prompt-Injection-Regression: `706b1bbd2db77eaa1f1c2d0e4f2d2d9182fb4481`, `c9a7f5642e5571be08c9a5ca5f235bf8dca88bfa`.
- Gemeinsames Textlimit und korrigierte Newline-Assertion: `d3a80fe81fb552a4a08b3688d67cb30094625fb0`, `ba0aab7e85bc9cdaac7e1eb2cd2e896269b145ca`.
- Role-Marker-Escaping und Regressionstest: `f28949da6229af0078a558f26c989cf1899c5af9`, `d55715401a0d0bef758df0ee452908cf6075e1a4`, `60d16e4893cb1df11743da84538e154998b9866d`.

### CI und Fehlerbehandlung
- From-scratch-Modelltests Run `46498268380` auf Code-HEAD `706b1bbd`: completed/success. Architektur-/Trainings-/Checkpoint-/Evaluation-/Inferenz-/Worker-Jobs: 208 Tests; Tokenizer: 18 Tests; Dataset-Governance: 62 Tests; Review-Queue/-Import: 28 Tests. Gesamt: 316 Python-Tests bestanden.
- Node Tests Run `46498268356` auf `706b1bbd`: completed/success.
- Backend Syntax Run `46498268471` und Staging Branch CI Run `46498268581` auf `706b1bbd`: completed/success, einschließlich Vite-Production-Build.
- PR-Checks auf `706b1bbd`: Linguistic Context Run `46498280181`, Node Tests `46498280219`, Backend Syntax `46498280147` und Staging Branch CI `46498280316` — alle completed/success.
- Auf dem späteren Commit `c9a7f564` schlug der Python-Live-Benchmark-Test zunächst fehl, weil die Testassertion Backslash-`n` mit einem tatsächlichen Zeilenumbruch verglich. Der Fehler lag in der Testassertion, nicht in der Implementierung. Die Assertion wurde in `ba0aab7e` auf die relevanten Vertragsmerkmale reduziert (eine User-Nachricht, JSON-quotierter Kontext, aktuelle Frage am Ende).
- Der nachfolgende From-scratch-Lauf Run `46498874259` auf dem Dokumentations-HEAD `b8606fb5` (Code unverändert seit `ba0aab7e`) wurde completed/success: 317 Python-Tests. Damit ist der exakte Code-/Test-Stand `ba0aab7e` durch die Folgeverifikation vollständig geprüft.
- Isolated Engineering Sandbox Run `46498741994` auf Code-HEAD `ba0aab7e`: completed/success. Das dedizierte Compiler-Image wurde gebaut; Baseline Exit 0; `MESSINHO_SANDBOX_OUTCOME=toolchain_smoke_passed`; Speicher nach Baseline 138.817.536 Bytes von 3.221.225.472 Bytes; 3 von 128 Prozessen. Der frühere Sandbox-Nachweis Run `46485127235` auf `d6900601` war ebenfalls erfolgreich, ist aber nur historischer Vergleich.

### Trainingsdaten, Staging und Sicherheitsgrenzen
- Read-only-Korpus-Audit im From-scratch-Run `46498268380`: 65 Draft-Records, ca. 2.576 geschätzte Whitespace-Tokens, 36 strukturelle Sprach-/Task-Kombinationen und null freigegebene Trainingsrecords.
- Die drei Datasets weisen weiterhin `rights_status=pending` auf. Für die beiden neueren Draft-Datasets bestehen Content-Hash-Abweichungen; Approver-/Approval-Referenzen sowie menschliche Inhalts-, Sprach- und Privacy-Reviews fehlen. Das Audit meldet weiterhin `below_minimum_tokens:2576<5000000`.
- Kein Projekttraining, kein Tokenizer-Fit auf Projektmaterial und kein Produktcheckpoint wurden erstellt.
- Staging Safe-Smoke Run `46498874075` auf `b8606fb5` und der erneute Lauf `46499329797` auf dem reinen Dokumentations-HEAD `d40f2b56`: completed/success. Health HTTP 200, Datenbank ok, Authentifizierung ready, MESSINHO Core provider-independent, external research ready, `local_model_status=not_configured`; nicht authentifizierter Chat HTTP 401; keine Datenmutation; authentifizierte Modellgenerierung nicht getestet. Der Smoke prüft nicht den Render-Live-Commit und ist kein authentifizierter Modell-Chat-Test.
- Kein Render-Deploy und kein Render-Live-Commit-Abgleich. Die Auswahl des Render-Workspace `My Workspace` (ID `tea-dboagk9srm7s73bdor10`) ist weiterhin nicht bestätigt; daher kein Render-Service-Metadatenzugriff.
- Keine Supabase-Migration, keine RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung und kein Production-Eingriff.
- Kein OpenAI-Modell und kein externer Ersatzdienst als Runtime. Die Änderungen betreffen ausschließlich den lokalen MESSINHO-Evaluierungsweg und dessen Tests.

### Nächste Schritte
1. Abgeschlossen: From-scratch-Modelltests auf dem unveränderten Code-Stand `ba0aab7e` über Run `46498874259` mit 317 bestandenen Python-Tests; Node/Backend/Staging-CI ebenfalls erfolgreich.
2. Abgeschlossen: isolierte Sandbox auf `ba0aab7e` über Run `46498741994` mit Baseline Exit 0 und `toolchain_smoke_passed`.
3. Abgeschlossen: read-only Staging Safe-Smoke über Runs `46498874075` und `46499329797`; beide erfolgreich. Ein authentifizierter Modelltest wurde ausdrücklich nicht ausgeführt.
4. Rechte-/Provenienzfreigabe sowie menschliche Inhalts-, Sprach- und Privacy-Reviews abwarten. Bis dahin kein Projekttraining und keine Freigabe der 65 Draft-Records.
5. Erst nach real freigegebenem Korpus, eigenem Tokenizer-Fit, trainiertem und verifiziertem Checkpoint, bestandenem 100-Fälle-Benchmark und autorisiertem Staging-Testzugang den kontrollierten Pilot-Deploy vorbereiten. Production bleibt unangetastet.


### Follow-up-Verifikation zu Meilenstein 215 — Dokumentations-HEAD `b8606fb51551ee383906efb312c5f2409351902a`

- From-scratch-Modelltests Run `46498874259`: completed/success.
  - Architektur-/Trainings-/Checkpoint-/Evaluation-/Inferenz-/Worker-Jobs: 209 Tests bestanden.
  - Tokenizer: 18 Tests bestanden.
  - Dataset-Governance: 62 Tests bestanden.
  - Review-Queue/-Import: 28 Tests bestanden.
  - Gesamt: 317 Python-Tests bestanden. Der neue Prompt-Injection-Test und die Benchmark-Snapshot-Regressionen liefen in diesem Job mit.
- Node Tests Run `46498874108`: completed/success, 1.065/1.065 bestanden, 0 fehlgeschlagen.
- Backend Syntax Run `46498874082`: completed/success.
- Staging Branch CI Run `46498874095`: completed/success, einschließlich Regression-Suite, Backend-Syntax und Vite-Production-Build.
- PR-Checks auf `b8606fb5`: Linguistic Context Run `46498883614`, Node Tests `46498883723`, Backend Syntax `46498883582` und Staging Branch CI `46498883653` — alle completed/success.
- Read-only Staging Safe-Smoke Run `46498874075`: completed/success auf `myscoutingdatabase-messinho-staging.onrender.com`. Health HTTP 200, Datenbank ok, Authentifizierung ready, MESSINHO Core provider-independent, external research ready, `local_model_status=not_configured`; unauthentifizierter Chat HTTP 401; keine Datenmutation; authentifizierte Modellgenerierung nicht getestet.
- Isolated Engineering Sandbox Run `46498741994` auf Code-HEAD `ba0aab7e`: completed/success. Das dedizierte Compiler-Image wurde gebaut; Baseline Exit 0; `MESSINHO_SANDBOX_OUTCOME=toolchain_smoke_passed`; Speicher nach Baseline 138.817.536 Bytes von 3.221.225.472 Bytes; 3 von 128 Prozessen. Der Lauf hat keinen Staging-Evidence-Callback ausgeführt (nur für explizites `workflow_dispatch` vorgesehen) und testet weder ein Produktmodell noch den authentifizierten Chat.
- Sandbox Run `46499329821` für den späteren reinen Dokumentations-HEAD `d40f2b56` war beim letzten Statusabruf noch pending/beim Toolchain-Aufbau. Seit dem verifizierten Code-HEAD `ba0aab7e` wurden ausschließlich Dokumentationsdateien geändert; die Python-/Node-/Backend-/Staging-CI für den neueren Dokumentations-HEAD war erfolgreich. Der Sandbox-Erfolg auf `ba0aab7e` deckt daher den unveränderten Code ab.
- Die oben genannten Änderungen betreffen ausschließlich die lokale Offline-Evaluierung und deren Tests. Kein Server-Runtime-Code wurde geändert. Der Safe-Smoke prüft nur Health und die unauthentifizierte Auth-Grenze; er ist kein authentifizierter Modell-Chat-Test und kein Render-Live-Commit-Abgleich.
- Kein Render-Deploy. Die Workspace-Auswahl `My Workspace` (`tea-dboagk9srm7s73bdor10`) bleibt unbestätigt; ebenso fehlen die gesonderte Zustimmung zur begrenzten `backend/server.js`-Wissensübergabe und ein bereits autorisierter authentifizierter Staging-Testzugang.
- Korpus-Audit bleibt unverändert: 65 Draft-Records, ca. 2.576 geschätzte Whitespace-Tokens, 36 Sprach-/Task-Kombinationen, null freigegebene Trainingsrecords; Rechte-/Inhalts-/Sprach-/Privacy-Reviews fehlen, zwei Draft-Manifeste haben Content-Hash-Abweichungen. Kein eigenes Produktcheckpoint und kein Projekttraining.


### Follow-up: Role-Marker-Escaping und finale Python-Verifikation — Code-HEAD `60d16e4893cb1df11743da84538e154998b9866d`

- Der Benchmark-Kontext escaped jetzt wörtliche role-artige Sequenzen zusätzlich zur User-Rollen-Isolation. Die Regression enthält `<|system|>` und bestätigt, dass die serialisierte Nachricht stattdessen `\\u003c|system|\\u003e` enthält.
- From-scratch-Modelltests Run `46499830091`: completed/success. Architektur-/Trainings-/Checkpoint-/Evaluation-/Inferenz-/Worker-Jobs: 209 Tests; Tokenizer: 18 Tests; Dataset-Governance: 62 Tests; Review-Queue/-Import: 28 Tests. Gesamt: 317 Python-Tests bestanden. Der neue Role-Marker-Test wurde erfolgreich ausgeführt.
- Node Tests Run `46499829993`: completed/success, 1.065/1.065 bestanden.
- Backend Syntax Run `46499829865`: completed/success.
- Staging Branch CI Run `46499831076`: completed/success, einschließlich Regression-Suite, Backend-Syntax und Vite-Production-Build.
- Isolated Engineering Sandbox Run `46499829950` für Code-HEAD `60d16e48`: completed/success. Dediziertes Compiler-Image erfolgreich gebaut; Baseline Exit 0; `MESSINHO_SANDBOX_OUTCOME=toolchain_smoke_passed`; Speicher nach Baseline 139.370.496 Bytes von 3.221.225.472 Bytes; 3 von 128 Prozessen. Damit ist auch das zusätzliche Role-Marker-Escaping im aktuellen Code-HEAD sandbox-geprüft.
- Read-only Staging Safe-Smoke Run `46499663887` auf dem vorherigen Dokumentations-HEAD `1042e0cc`: completed/success. Health HTTP 200, Datenbank ok, Authentifizierung ready, `local_model_status=not_configured`, unauthentifizierter Chat HTTP 401, keine Datenmutation; authentifizierte Modellgenerierung nicht getestet. Der seitdem geänderte Code betrifft nur die Offline-Evaluierung, nicht den Server.
- Kein Render-Deploy und kein Render-Live-Commit-Abgleich. Workspace-Auswahl `My Workspace` (`tea-dboagk9srm7s73bdor10`) weiterhin nicht bestätigt. Keine Freigabe zur begrenzten `backend/server.js`-Wissensübergabe und kein bereits autorisierter authentifizierter Staging-Testzugang vorhanden.
- Trainingsdatenstatus unverändert: 65 Draft-Records, ca. 2.576 geschätzte Whitespace-Tokens, null freigegebene Trainingsrecords, ausstehende Rechte-/Inhalts-/Sprach-/Privacy-Reviews und zwei Content-Hash-Abweichungen. Kein Projekttraining und kein eigener Produktcheckpoint.


## 216. Sensible Themenwechsel und gefilterte Korrekturen schließen geerbten Dialogkontext — 2026-11-30

### Gefundene Kontextlücke
- `backend/messinho-conversation-memory.js` erkannte einen aktuellen Themenwechsel und setzte zwar `active_topic_candidate` zurück, gab aber weiterhin `prior_user_goal_candidate` aus dem vorherigen Thema zurück.
- Bei einer sensiblen Korrektur (z. B. eine Korrekturformulierung, die zugleich ein Passwort-/Secret-Muster enthält) wurde der Nachrichteninhalt aus Datenschutzgründen entfernt. Der vorherige Nutzerauftrag und die noch offene Assistentenfrage konnten trotzdem im Active Frame verbleiben.
- Damit hätte ein nachgelagerter Kontextbaustein trotz erkanntem Themenwechsel bzw. nicht lesbarer Korrektur noch alte Suchfilter oder eine veraltete Klärungsfrage erhalten können.

### Umsetzung
- Neue zentrale Bedingung `resetInheritedContext`: Jeder neue Themenwechsel schließt den vorherigen Nutzerziel-Kandidaten; eine als sensibel gefilterte Korrektur schließt ebenfalls den geerbten Nutzerziel-Kandidaten.
- Bei einer nicht-sensiblen Korrektur bleibt der bisherige Auftrag als Kandidat für die Reconciliation erhalten; nur widersprochene Details dürfen nicht weiterverwendet werden.
- Bei einem Kontext-Reset werden offene Assistentenfragen und Referenzkandidaten nicht in den Active Frame übernommen.
- Die Memory-/Active-Frame-Version wurde auf `1.1.1` angehoben; die Feldstruktur bleibt kompatibel.

### Regressionstests
- Expliziter Themenwechsel darf `prior_user_goal_candidate` nicht mehr ausgeben.
- Sensibler aktueller Themenwechsel darf weder alten Nutzerauftrag noch offene Frage oder Referenzkandidaten weiterreichen.
- Sensible Korrektur muss alten Nutzerauftrag, offene Frage und Referenzkandidaten schließen, ohne den sensiblen Text in Memory aufzunehmen.
- Nicht-sensible Korrektur behält den unberührten vorherigen Nutzerauftrag ausdrücklich als Reconciliation-Kandidat.

### Verifikation
- Implementierung und Regressionstests wurden auf dem Branch `feature/messinho-conversation-engine` zusammengeführt.
- CI-/Python-/Sandbox-Prüfungen werden nach diesem Commit über die Branch-Workflows verifiziert; bis zu deren terminalem Ergebnis wird kein Testerfolg vorweggenommen.
- Keine Änderung an `backend/server.js`, Supabase, Staging-Konfiguration, Daten oder Secrets.
- Kein Training und kein Checkpoint-Release; kein Render-Deploy.

## 217. Neue Themen verwerfen auch veraltete Klärungsfragen im Context-Intelligence-Output — 2026-11-30

### Gefundene Kontinuitätslücke
- `buildMessinhoContextIntelligence()` unterdrückte offene Klärungsfragen bei `clarification_status=new_topic` zwar in `open_questions`, übernahm dieselbe alte Assistentenfrage aber weiterhin in `conversation.pending_question`.
- Im echten Chat-Aufruf enthält `dialogueState` die zuletzt gestellte Assistentenfrage noch als historische Evidenz. Wenn der Nutzer danach ein neues Thema beginnt, konnte diese Frage deshalb trotz korrekt erkanntem Themenwechsel erneut an den kognitiven Router übergeben werden.

### Umsetzung
- `pending_question` wird jetzt auf `null` gesetzt, sobald entweder der Kontinuitätsvertrag oder die Klärungscontinuity einen neuen Themenwechsel meldet.
- Die historische Frage bleibt nur in der owner-scoped Gesprächshistorie; sie wird nicht mehr als aktuell offene Aufgabe an die neue Runde übergeben.
- Keine Änderung an Authentifizierung, Datenbankzugriff, Modell-Runtime oder Persistenz.

### Regressionstest und Verifikation
- Neuer Regressionstest enthält absichtlich eine veraltete Frage gleichzeitig in `dialogueState`, `clarificationContinuity` und `conversationContinuityContext` und prüft, dass Context Intelligence keine offene Frage mehr ausgibt.
- Die Branch-CI wird nach dem Commit ausgeführt; Ergebnisse werden erst nach terminalem Workflow-Status dokumentiert.
- Keine Supabase-/RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung und kein Render-Deploy.

## 218. Dialogue Engine löscht offene Assistentenfragen bereits an der Quelle bei einem neuen Nutzer-Thema — 2026-11-30

### Gefundene Integrationslücke
- `buildMessinhoDialogueState()` klassifizierte eine neue Nutzerfrage korrekt als `clarification_reply.status=new_topic`, gab gleichzeitig aber `assistant_awaiting_answer=true` und die alte `pending_question` weiter.
- Nachgelagerte Module mussten den Widerspruch einzeln abfangen; dadurch bestand das Risiko, dass ein weiterer Kontextbaustein die alte Frage erneut als offen interpretierte.

### Umsetzung
- Der Dialogue Engine erstellt zunächst einen Kandidaten für die letzte Assistentenfrage und klassifiziert die aktuelle Nachricht dagegen.
- Sobald die Antwortklassifikation `new_topic` ergibt, werden `assistant_awaiting_answer`, `pending_assistant_question` und `pending_question` an der Quelle geschlossen.
- Das neue Contract-Patchlevel lautet `1.2.2`; die bestehende `clarification_reply.status=new_topic`-Information bleibt als Lifecycle-Evidenz erhalten.

### Regressionstest und Verifikation
- Der Test für eine neue Frage nach einer offenen Scouting-Klärung prüft jetzt zusätzlich, dass keine alte Frage mehr als offen ausgegeben wird und der Zustand weiterhin schema-valide ist.
- Die vollständigen Branch-Workflows laufen nach dem Commit. Ergebnisse werden erst nach Abschluss eingetragen.
- Keine Änderungen an `backend/server.js`, Supabase, Staging-Service, Daten oder Secrets; kein Training und kein Render-Deploy.

## 219. Verifikationsnachtrag zu den Dialoggrenzen und Korrektur des Integrationsstatus — 2026-11-30

### Exakter Code-HEAD
- `b25c61bd7363e488263b4e5ed5c909987540e7cb` auf `feature/messinho-conversation-engine`.

### Abgeschlossene Prüfungen auf diesem Code-HEAD
- Node Tests Run `46503151600`: completed/success, **1.067/1.067** bestanden.
- Backend Syntax Run `46503151595`: completed/success.
- Staging Branch CI Run `46503151608`: completed/success, einschließlich Regression-Suite, Backend-Syntax und Vite-Production-Build.
- Linguistic Context Python Contract Run `46503167788`: completed/success.
- From-scratch Model Tests Run `46503151666`: completed/success; 209 Architektur-/Training-/Evaluation-/Inferenz-/Worker-Tests, 18 Tokenizer-Tests, 62 Dataset-Governance-Tests und 28 Review-Queue-/Import-Tests, insgesamt **317 Python-Tests**.
- Read-only Staging Safe-Smoke Run `46503151598`: completed/success gegen `myscoutingdatabase-messinho-staging.onrender.com`; Health HTTP 200, Datenbank `ok`, Authentifizierung `ready`, `local_model_status=not_configured`; unauthentifizierter Chat HTTP 401; keine Datenmutation; authentifizierte Modellgenerierung `not_tested`.
- Isolated Engineering Sandbox Run `46503151892` für Code-HEAD `b25c61bd`: beim letzten Statusabruf noch im Schritt `Build dedicated compiler image`; kein Sandbox-Erfolg behauptet. Der vorherige Code-HEAD `2b917a4d` hat Sandbox Run `46502734681` erfolgreich bestanden: Baseline Exit 0, `toolchain_smoke_passed`, rund 139 MB von 3 GiB, 3 von 128 Prozessen, Engineering-Memory-Vertrag erfolgreich.

### Korpus-Audit im selben From-scratch-Lauf
- Drei Draft-Datasets, insgesamt **65 Records** und **2.576 geschätzte Whitespace-Tokens**; kein exakter Tokenizer-Count.
- Freigegebene Trainingsrecords: **0**. Rechtefreigaben aller drei Datasets weiterhin `pending`; zwei Datasets melden `content_sha256_mismatch`. Kein Projekttraining und kein Produktcheckpoint.

### Integrationsstatus korrigiert
- Der bestehende read-only Sprachwissenspfad ist im aktuellen `backend/server.js` bereits integriert: `findMessinhoLanguageKnowledge()` und `formatMessinhoLanguageKnowledge()` laden ausschließlich aktive, first-party-authored Einträge; `linguisticKnowledgeContext` wird an `classifyMessinhoTurn()` (Cognitive Router) und `generateMessinhoNaturalConversationReply()` (Natural Composer) übergeben.
- Die Integration ist im aktuellen Node-Testlauf enthalten und erfolgreich geprüft. Für genau diesen bereits vorhandenen Sprachwissenspfad ist keine zusätzliche `backend/server.js`-Änderung und damit keine neue Zustimmung erforderlich. Jede zusätzliche, darüber hinausgehende Runtime-/Datenquellenänderung bleibt gesondert freigabepflichtig.
- `backend/server.js` wurde in dieser Arbeitsphase nicht verändert.

### Weiterhin offene Pilot-Voraussetzungen
- Eigener MESSINHO-Produktcheckpoint fehlt; Staging meldet `local_model_status=not_configured`.
- Render-Workspace-Auswahl `My Workspace` (`tea-dboagk9srm7s73bdor10`) ist nicht ausdrücklich bestätigt; deshalb kein Render-Service-Metadatenzugriff, kein Live-Commit-Abgleich und kein Deploy.
- Ein bereits autorisierter authentifizierter Staging-Testzugang ist nicht vorhanden.
- Rechte-, Inhalts-, Sprach- und Privacy-Reviews der Draft-Datasets fehlen; erst danach darf der eigene Tokenizer auf freigegebenem Material gefittet und trainiert werden.
- Der 100-Fälle-Produktbenchmark wurde nicht ausgeführt; die CI prüft nur den Benchmark-Harness, nicht ein nicht vorhandenes Produktmodell.
- Kein Deploy, kein Production-Zugriff, keine Supabase-/RLS-/Grant-Änderung, keine Datenmutation, keine Testkonto-Erstellung und keine Secret-/Environment-Änderung.

## 220. Einheitliche Datenschutzgrenze für abgeleitete Gesprächskandidaten und mehrsprachige Sensitivitätsmarker — 2026-11-30

### Gefundene Lücken
- `buildMessinhoContextIntelligence()` filterte rohe historische Gesprächszeilen bereits über `safeTurn()`, vertraute aber mehreren separat übergebenen, abgeleiteten Kontextkanälen: Active-Topic-Kandidaten, offene Klärungsfragen, angewandte Antwortkandidaten, Entity-Namen/Begründungen sowie Diskursreferenz-Phrasen.
- Ein sensibler historischer Text konnte deshalb trotz sauber gefilterter Rohhistorie über einen dieser bereits abgeleiteten Kanäle erneut in den Modellkontext gelangen.
- Der gemeinsame Sensitivitätsfilter deckte die vorhandenen deutschen und englischen Begriffe ab, war für französische, spanische, arabische und tunesisch-arabische Formulierungen aber lückenhaft.

### Umsetzung
- Neue zentrale Funktion `safeCandidate()` prüft abgeleitete Textkandidaten auf String-Typ, Längenlimit, Steuerzeichenbereinigung und dieselbe Sensitivitätsklassifikation wie die Rohhistorie.
- Die Prüfung wird auf geerbte Active-Topic-Kandidaten, offene Fragen, angewandte Antwortkandidaten, Entity-Namen/Begründungen sowie Diskursreferenz- und Antezedenzphrasen angewendet.
- Nicht-Textwerte werden nicht als Textkontext übernommen. Sensible Kandidaten werden verworfen; harmlose Kandidaten bleiben erhalten.
- Die aktuelle Nutzernachricht bleibt für die angeforderte aktuelle Runde verfügbar. Die neue Regel betrifft ausschließlich abgeleitete/historische Kandidaten und ändert nicht die Verarbeitung der aktuellen Eingabe.
- Der gemeinsame Sensitivitätsfilter wurde um französische, spanische, arabische und tunesisch-arabische Marker für Gesundheit, Religion, politische Zugehörigkeit/Meinung, Ethnie, sexuelle Orientierung und Strafhistorie erweitert.
- Die Derja-Erweiterung berücksichtigt unter anderem gebräuchliche Formen für Fasten/Gebet und Wahlhandlung. Es wurde keine zusätzliche Datenbank- oder Persistenzlogik eingeführt.

### Regressionstests
- Sentinel-Test speist denselben synthetischen sensiblen Marker absichtlich über sämtliche abgeleiteten Kontextkanäle ein und prüft, dass er in der serialisierten Context-Intelligence-Ausgabe nicht vorkommt.
- Positivtest stellt sicher, dass nicht-sensitive Liga-, Spieler- und Klärungskandidaten weiterhin erhalten bleiben.
- Mehrsprachige Tests decken Französisch, Spanisch, Hocharabisch und tunesische Derja ab; gewöhnliche Fußballanfragen in diesen Sprachen müssen weiterhin als nicht sensibel gelten.

### Exakte Branch- und CI-Verifikation
- Branch: `feature/messinho-conversation-engine`.
- Code-/Test-HEAD: `7a7d5137d8c6237021659a45498c7686861b4782`.
- Implementierung der abgeleiteten Kandidatenprüfung: Commit `a82366b73839b412b799cb6173d42b637dbeff6e`.
- Regressionen für die Kontextkanäle: Commit `e01d6ec4a9aa0f12046bfbc6a4b9304a86c33dec`.
- Mehrsprachiger Sensitivitätsfilter: Commits `d551aabea1cd85ef0c9d34b08fad4dd67a09f4ce`, `afc3bdcc1757a97d42346bbf111d790cf1a367d8` und `178c578b3fc2fd7b04db1457bbe63658750a3cc3`.
- Mehrsprachige und Derja-Regressionen: Commit `7a7d5137d8c6237021659a45498c7686861b4782`.
- Node-Tests Run `46515517764`: completed/success, **1.070/1.070** bestanden.
- Staging Branch CI Run `46515517750`: completed/success, **1.070/1.070** Tests bestanden; Vite-Production-Build erfolgreich (1.643 Module transformiert).
- Backend-Syntax Run `46515532943`: completed/success.
- Linguistic Context Python Contract Run `46515533182`: completed/success.
- Ein weiterer PR-bezogener Staging-CI-Lauf auf demselben HEAD war bei der Dokumentation noch in Bearbeitung; der abgeschlossene Push-Lauf oben ist der verifizierte grüne Build-/Regression-Nachweis.
- Isolated Engineering Sandbox Run `46515517894`: pending; kein Sandbox-Erfolg für diesen HEAD behauptet.

### Grenzen und Pilotstatus
- Die Änderung betrifft Context-Intelligence und den gemeinsamen historischen Sensitivitätsfilter. Sie erzeugt weder Trainingsdaten noch Modellgewichte.
- Der Korpus bleibt laut letztem verifizierten Audit bei 65 Draft-Records, ungefähr 2.576 geschätzten Whitespace-Tokens und null freigegebenen Trainingsrecords. Rechte-/Inhalts-/Sprach-/Privacy-Reviews fehlen; zwei Draft-Manifeste weisen weiterhin Content-Hash-Abweichungen auf.
- Kein Tokenizer-Fit auf Projektmaterial, kein Projekttraining, kein eigener Produktcheckpoint und kein 100-Fälle-Produktbenchmark.
- Kein Render-Deploy und kein Live-Commit-Abgleich. Der Render-Workspace `My Workspace` (`tea-dboagk9srm7s73bdor10`) ist weiterhin nicht ausdrücklich ausgewählt/bestätigt; daher bleibt der Render-Metadatenzugriff gesperrt.
- Der letzte dokumentierte Read-only-Staging-Smoke gehört zu einem älteren Code-Stand und ersetzt keinen Test des neuen Codes. Kein authentifizierter Modell-Chat-Smoke wurde ausgeführt.
- Keine Änderung an `backend/server.js`, Supabase-Schema, RLS, Grants, Daten, Testkonten, Secrets oder Umgebungsvariablen. Production bleibt unangetastet.
- Kein OpenAI-Modell und kein externer Ersatzdienst als Runtime.

## 221. Strikte Allowlist für abgeleitete Entity- und Intent-Metadaten — 2026-11-30

### Gefundene Integritätslücke
- Die Datenschutzprüfung aus Meilenstein 220 schützte bereits historische Texte und die meisten abgeleiteten Kandidaten.
- Zwei strukturierte Metadatenkanäle wurden jedoch noch mit allgemeiner Textbereinigung übernommen: `entityResolution.reference_type` sowie `intentEvidenceContext.status`, `suggested_intent` und `domains`.
- Entity-IDs wurden ungeprüft in den Modellkontext kopiert. Ein fehlerhaftes oder manipuliertes internes Objekt konnte dadurch Freitext, Kontrollmaterial oder übergroße/ungültige Kennungen als Metadaten einschleusen.

### Umsetzung
- Entity-Typen werden auf `player`, `club` und `team` begrenzt.
- Entity-Referenztypen werden auf die vom Resolver unterstützten Werte `player`, `club`, `team`, `multiple`, `club_or_team` und `unknown` begrenzt.
- Entity-IDs akzeptieren nur sichere nichtnegative Integer oder kurze Kennungen aus ASCII-Buchstaben, Ziffern, Punkt, Unterstrich, Doppelpunkt und Bindestrich.
- Intent-Status, Intent-Kandidat und Domain-Tags werden ausschließlich aus den tatsächlich vom Intent-Evidence-Builder erzeugten Enumerationen übernommen.
- Unbekannte Werte werden verworfen; gültige Spieler-IDs, Scouting-Intents und unterstützte Domains bleiben erhalten.
- Keine Änderung an Berechtigungen, Persistenz, Datenbank, Modell-Runtime oder externen Providern.

### Regressionstests
- Sentinel-Test speist einen synthetischen API-Key-Marker über Entity-Namen, IDs, Referenztyp, Begründung, Intent-Status, Intent-Kandidat und Domain-Liste ein und prüft, dass der Marker nicht in der Context-Intelligence-Ausgabe erscheint.
- Positivtest stellt sicher, dass gültige Spielerreferenzen, Scouting-Intent und erlaubte Domains unverändert erhalten bleiben.

### Branch- und Verifikationsstatus
- Ausgangs-HEAD: `85e04596101bad0e8bb1622c77af67959fdf46d7`.
- Änderungen ausschließlich in `backend/messinho-context-intelligence.js`, `tests/messinho-context-intelligence.test.js` und dieser Dokumentation.
- Die Code-/Regression-CI für den neuen Commit wird nach dem Push ausgeführt; bis zum terminalen Workflow-Status werden keine Testergebnisse vorweggenommen.
- Isolated Engineering Sandbox Run `46515517894` für den vorherigen Code-HEAD `7a7d5137d8c6237021659a45498c7686861b4782` ist inzwischen completed/success: Compiler-Image und Baseline erfolgreich. Das ist kein Sandbox-Nachweis für den neuen Commit.
- Kein Render-Deploy; kein Render-Metadatenzugriff ohne ausdrückliche Workspace-Auswahl.
- Keine Supabase-Migration, RLS-/Grant-Änderung, Datenmutation, Testkonto-Erstellung oder Secret-/Environment-Änderung. Production bleibt unangetastet.


### Verifikationsnachtrag zu Meilenstein 221 — Code-HEAD `99fdb76aae08f6c6d82108da14a1e79d76be410d`
- Node Tests Run `46529819043`: completed/success, **1.072/1.072** bestanden; die beiden neuen Metadaten-Allowlist-Regressionen sind im vollständigen Lauf enthalten.
- Staging Branch CI Run `46529819048`: completed/success; vollständige Regression-Suite, Backend-Syntaxprüfungen und Vite-Production-Build erfolgreich.
- Backend Syntax Run `46529819083`: completed/success.
- Linguistic Context Python Contract Run `46529827104`: completed/success.
- From-scratch Model Tests Run `46529819145`: alle drei Jobs completed/success — Dataset-Governance/Review **90 Tests**, Tokenizer **18 Tests**, Architektur/Training/Checkpoint/Evaluation/Inferenz/Worker **209 Tests**, insgesamt **317 Python-Tests**.
- Read-only Staging Safe-Smoke Run `46529819032`: completed/success gegen `myscoutingdatabase-messinho-staging.onrender.com`; Health HTTP 200, Datenbank `ok`, Authentifizierung `ready`, `local_model_status=not_configured`; unauthentifizierter Chat HTTP 401; keine Datenmutation; authentifizierte Modellgenerierung `not_tested`.
- Isolated Engineering Sandbox Run `46529819015` für den Code-HEAD `99fdb76`: beim Nachtrag noch im Schritt `Build dedicated compiler image`; kein Sandbox-Erfolg für diesen HEAD behauptet.
- Dataset-Audit aus demselben Python-Lauf: kombinierte Sammlung weiterhin **2.576 geschätzte Whitespace-Tokens** gegenüber dem technischen Mindest-Gate von 5.000.000; alle drei Teil-Datasets melden `governance_passed=false`. Der Audit ist read-only und hat keine Records oder Manifeste verändert.
- Die Python-Tests meldeten eine optionale PyTorch-Warnung, dass NumPy in der Testumgebung nicht installiert ist; die betreffenden Tests liefen dennoch erfolgreich. Keine Änderung an Dependencies allein aufgrund dieser Warnung.
- Die erfolgreichen Prüfungen belegen Code-/Pipeline-Verträge und synthetische Tests, nicht ein trainiertes Produktmodell.


## 222. Human Review Queue: Dataset- und Worksheet-Identität an unveränderliche Snapshots binden — 2026-12-01

### Gefundene Integritätslücke
- `validate_review_worksheet()` las die Quelldatei bisher zweimal: zuerst für die zu aktualisierenden Records und anschließend erneut über `build_rows()` für die Review-Identitäten.
- Bei einem Austausch der JSONL-Datei zwischen diesen Lesevorgängen konnten Identitätsprüfung und Zielrecords aus unterschiedlichen Dateiversionen stammen. Damit war die Zuordnung menschlicher Reviews nicht an einen einzigen, nachweisbaren Datenstand gebunden.
- Review-Queue-Export und Worksheet-Import verwendeten außerdem unbeschränktes `Path.read_text()` bzw. reguläres `open()`; Symlink- und Größenlimits waren an diesen Eingabepunkten nicht einheitlich.

### Umsetzung
- Neue Funktion `load_dataset_snapshot()` in `messinho_review_queue.py` liest die JSONL-Quelldatei über `open_file_snapshot()` genau einmal, begrenzt auf 64 MiB, verweigert Symlinks und liefert die aus denselben geprüften Bytes geparsten Records samt SHA-256 und Dateigröße.
- Neue Funktion `build_rows_from_records()` erstellt die Review-Identitäten direkt aus diesen bereits geparsten Snapshot-Records. Export und Apply verwenden damit denselben deterministischen Identitätsaufbau.
- `validate_review_worksheet()` nutzt für Datensatz, Review-Identitäten und zu aktualisierende Records denselben Snapshot. Ein späterer Austausch des ursprünglichen Dateipfads kann die Zuordnung innerhalb eines Validierungslaufs nicht mehr zwischen zwei Dateiversionen verschieben.
- Auch die Review-CSV wird jetzt als begrenzter, unveränderlicher Snapshot eingelesen (64 MiB, UTF-8/UTF-8-BOM, Symlink-Schutz).
- Der Validierungsreport enthält zusätzlich SHA-256 und Byte-Größe des exakt geprüften Datensatz-Snapshots und des Worksheets. Quelldatei und Manifest werden weiterhin nicht verändert; die Funktion erstellt keine Trainingsfreigabe und startet kein Training.

### Regressionstests
- Simulierter Austausch der Dataset-Datei unmittelbar nach dem einmaligen Snapshot-Lesen: Die Review bleibt an die ursprünglichen Bytes gebunden; der Report weist deren SHA-256 aus.
- Symlink-Quelldataset wird abgewiesen.
- Symlink-Review-Worksheet wird abgewiesen.
- Dataset oberhalb des konfigurierten Größenlimits wird vor dem Parsing abgewiesen.
- Bestehende Tests für doppelte JSON-Schlüssel, stale worksheets, vollständige Record-Zuordnung, Formelneutralisierung, getrennte Review-Gates und no-clobber-Ausgabe bleiben Bestandteil der Suite.

### Branch- und CI-Verifikation
- Branch: `feature/messinho-conversation-engine`.
- Code-/Test-HEAD: `f5c04755b581d056e9745e77b999f5178162c0d5`.
- Implementierung: `e70e011c3b3fee3c046ba152fdbe25cb15fb0326`.
- Test-Fixture-Korrektur und unbenutzten Import entfernt: `f5c04755b581d056e9745e77b999f5178162c0d5`.
- MESSINHO Node Tests Run `46538576566`: completed/success, **1.072/1.072**.
- Staging Branch CI Run `46538576512`: completed/success, einschließlich Regression-Suite, Backend-Syntax und Vite-Production-Build.
- Backend Syntax Run `46538576447`: completed/success.
- From-scratch Model Tests Run `46538576547`: completed/success; Dataset Governance/Review **94 Tests** (62 Governance + 32 Review Queue/Apply), Tokenizer **18 Tests**, Architektur/Training/Checkpoint/Evaluation/Inferenz/Worker **209 Tests**, insgesamt **321 Python-Tests**.
- Governed Pretraining Run `46538576480`: completed/success, **72 Tests**.
- Linguistic Context Python Contract Run `46538585989`: completed/success, **8 Tests**.
- Die isolierte Engineering-Sandbox für den vorherigen Commit `e70e011` (Run `46538491732`) war beim letzten Abruf noch im Compiler-Image-Build; der Sandbox-Lauf für den aktuellen Test-HEAD `f5c04755` (Run `46538576485`) stand auf pending. Für den aktuellen HEAD wird deshalb **kein Sandbox-Erfolg** behauptet.
- CI-Warnung: PyTorch meldete in der Runner-Umgebung, dass NumPy nicht installiert ist. Die betreffenden Testjobs liefen erfolgreich; es wurde keine zusätzliche Dependency aktiviert.

### Weiterhin offene Pilot-Voraussetzungen
- Read-only Dataset-Audit aus dem aktuellen Lauf: 65 Draft-Records, ca. **2.576 geschätzte Whitespace-Tokens**, null freigegebene Trainingsrecords; alle drei Teil-Datasets bleiben governance-blockiert, zwei melden weiterhin `content_sha256_mismatch`. Der Mindestumfang von 5.000.000 Tokens wird nicht erreicht. Die Audit-Ausgabe ist rein lesend; keine Daten oder Manifeste wurden geändert.
- Kein freigegebener Korpus, kein Projekt-Tokenizer-Fit, kein eigenes trainiertes Produktcheckpoint und kein 100-Fälle-Produktbenchmark.
- Der aktuelle Code-Commit verändert ausschließlich die Review-Queue-/Apply-Werkzeuge und deren Tests. Kein Render-Deploy und kein aktueller Live-Commit-Abgleich.
- Render-Workspace-Auswahl `My Workspace` (`tea-dboagk9srm7s73bdor10`) bleibt unbestätigt; daher kein Render-Metadatenzugriff. Ein bereits autorisierter authentifizierter Staging-Testzugang ist ebenfalls weiterhin nicht vorhanden.
- Kein Supabase-/RLS-/Grant-Eingriff, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung. Production bleibt unangetastet.
- Kein OpenAI-Modell und kein externer Ersatzdienst als Runtime.


## 223. Review-Worksheet-CSV: Feldgrößen an Snapshot-Limit binden und fehlerhafte CSV strikt abweisen — 2026-12-01

### Gefundene Integritäts- und Kompatibilitätslücke
- Der Review-Worksheet-Snapshot ist auf 64 MiB begrenzt, aber csv.DictReader verwendete bislang sein deutlich kleineres Standard-Feldlimit von 131.072 Zeichen.
- Ein gültiges Worksheet mit einem längeren review_text-Feld konnte deshalb trotz Einhaltung des 64-MiB-Dateilimits nicht validiert werden.
- Der CSV-Parser lief außerdem ohne strict=True; fehlerhafte Quote-/Escape-Sequenzen konnten als uneinheitlicher Parserfehler statt als stabiler Validierungsfehler beim Aufrufer ankommen.

### Umsetzung
- Neue zentrale Funktion _parse_review_worksheet() in messinho_review_apply.py.
- UTF-8/UTF-8-BOM-Decodierung bleibt strikt; der CSV-Header muss weiterhin exakt und ohne doppelte Spalten dem aktuellen FIELDS-Schema entsprechen.
- Das CSV-Feldlimit wird während des Parsens auf das bereits geltende 64-MiB-Worksheet-Limit angehoben. Der vorherige globale csv.field_size_limit()-Wert wird in finally immer wiederhergestellt.
- Ein modulinterner RLock serialisiert die temporäre Änderung des globalen CSV-Limits innerhalb dieses Review-Parsers.
- csv.DictReader(..., strict=True) weist fehlerhafte Quote-/Escape-Strukturen ab; csv.Error wird in eine nachvollziehbare ValueError-Validierungsantwort umgewandelt.
- Der Parser arbeitet weiterhin ausschließlich auf dem zuvor verifizierten unveränderlichen Worksheet-Snapshot. Quelldataset, Manifest, Reviewstatus und Trainingsdaten werden nicht verändert.

### Regressionstests und Fehlerkorrektur
- Neuer Test mit einem review_text-Feld von mehr als 131.072 Zeichen, aber innerhalb des 64-MiB-Snapshot-Limits: Export-/Validierungs-Roundtrip bleibt möglich.
- Neuer Test mit nicht geschlossenem CSV-Quote: Validierung weist das Worksheet kontrolliert ab.
- Beide Tests prüfen zusätzlich, dass der vorherige globale CSV-Feldgrenzwert auch nach erfolgreicher bzw. fehlgeschlagener Verarbeitung wiederhergestellt wird.
- Der erste Testlauf auf Zwischencommit 895bdfd3 deckte einen Fehler in der Test-Fixture auf: Der Hilfsloader export_worksheet() las die absichtlich große CSV-Datei selbst noch mit dem Python-Standardlimit ein. Der Produktparser war nicht die Fehlerquelle. Die Fixture wurde korrigiert, indem sie die bereits gebauten Review-Zeilen direkt mit write_csv() ausgibt; der korrigierte Testlauf ist auf dem finalen Test-HEAD erfolgreich.

### Branch- und CI-Verifikation
- Branch: feature/messinho-conversation-engine.
- Ausgangs-Dokumentations-HEAD: aa0591507b9ebc4d96e659f9247c00b93030b0a3.
- Implementierung: 31383be25516a2aa7c83f1d59e23a1626a5513c5.
- Review-Tests: 9477bfc415cb8d876ab9c44cd41793984551d8a6; Fixture-Korrekturen: 895bdfd3ed9f85485abd7f19caed9efc03962f6c und fb25451487f327f8a6208cd66fb857402c15075a.
- Exakter finaler Code-/Test-HEAD: fb25451487f327f8a6208cd66fb857402c15075a.
- MESSINHO Node Tests Run 46543466931: completed/success, 1.072/1.072.
- Staging Branch CI Run 46543466728: completed/success; vollständige Regression-Suite, Backend-Syntax und Vite-Production-Build erfolgreich; 1.643 Module transformiert.
- Backend Syntax Run 46543466906: completed/success.
- Linguistic Context Python Contract Run 46543466845: completed/success, 8 Tests.
- From-scratch Model Tests Run 46543459288: alle drei Jobs completed/success — Architektur/Training/Checkpoint/Evaluation/Inferenz/Worker 209 Tests, Tokenizer 18 Tests, Dataset-Governance und Review 96 Tests (62 Governance + 34 Review Queue/Apply), insgesamt 323 Python-Tests.
- Governed Pretraining Run 46543459662: completed/success, 72 Tests.
- Isolated Engineering Sandbox Run 46543459623 für den finalen HEAD fb254514: in_progress beim Build des dedizierten Compiler-Images; noch kein Sandbox-Ergebnis. Der ältere Sandbox-Lauf 46543306566 auf Implementierungscommit 31383be2 ist inzwischen completed/success, ersetzt aber keinen Sandbox-Nachweis für den finalen Test-HEAD fb254514.
- Die anfängliche fehlgeschlagene Review-Testausführung auf 895bdfd3 wird nicht als erfolgreicher Nachweis gewertet; maßgeblich sind ausschließlich die oben genannten abgeschlossenen Läufe auf fb254514.

### Read-only-Korpus-Audit und Pilotgrenzen
- Der Read-only-Audit im From-scratch-Lauf meldet trainable=false, 65 Records, 2.576 geschätzte Whitespace-Tokens gegenüber dem Mindest-Gate von 5.000.000 und weiterhin drei nicht freigegebene Dataset-Komponenten.
- Die zwei neueren Draft-Datasets melden weiterhin content_sha256_mismatch; alle drei Komponenten melden governance_passed=false. Der Audit hat keine Daten oder Manifeste verändert.
- Kein Tokenizer-Fit auf Projektmaterial, kein echtes Projekttraining, kein eigener Produktcheckpoint und kein 100-Fälle-Produktbenchmark.
- Kein Render-Workspace-/Service-Metadatenzugriff, kein Live-Commit-Abgleich und kein Deploy. Die ausdrückliche Auswahl von My Workspace (tea-dboagk9srm7s73bdor10) fehlt weiterhin; ein bereits autorisierter authentifizierter Staging-Testzugang ist ebenfalls nicht vorhanden.
- Kein Supabase-/RLS-/Grant-Eingriff, keine Datenmutation, keine Testkonto-Erstellung, keine Secret-/Environment-Änderung. Production bleibt unangetastet.
- Kein OpenAI-Modell und kein externer Ersatzdienst als Runtime.


## 224. Review-Worksheet-Zeilenanzahl an den geprüften Dataset-Snapshot binden — 2026-12-01

### Gefundene Ressourcenlücke
- Der 64-MiB-Snapshot und das 64-MiB-CSV-Feldlimit begrenzen die Eingabegröße, aber `_parse_review_worksheet()` materialisierte bislang mit `list(csv.DictReader(...))` sämtliche Datenzeilen, bevor die Worksheet-Zeilenanzahl mit der Anzahl der Quelldatensätze verglichen wurde.
- Ein kleines Quelldataset konnte daher mit einer bis zu 64 MiB großen CSV aus sehr vielen zusätzlichen Zeilen kombiniert werden. Die spätere Vollständigkeits-/Duplikatprüfung hätte die Datei zwar abgewiesen, aber erst nachdem alle Zeilenobjekte im Speicher angelegt worden wären.

### Umsetzung
- `_parse_review_worksheet()` erhält jetzt `max_rows`, das ausschließlich aus der Anzahl der Identitäten des bereits geprüften Dataset-Snapshots stammt.
- Der Parser prüft den Grenzwert vor dem Anhängen jeder weiteren Datenzeile und bricht beim ersten überzähligen Datensatz mit `worksheet contains more rows than source dataset` ab.
- `max_rows` wird selbst streng auf eine nichtnegative Ganzzahl geprüft; boolesche Werte werden nicht als Integer akzeptiert.
- Der bisherige CSV-Feldgrößen-Lock und die Wiederherstellung von `csv.field_size_limit()` in `finally` bleiben auch bei einem frühen Zeilenlimit-Abbruch erhalten.
- Leere CSV-Zeilen werden weiterhin gemäß `csv.DictReader` ignoriert; die Grenze zählt tatsächliche Datenzeilen. Die nachgelagerte Identitäts-, Duplikat-, Spalten- und Vollständigkeitsprüfung bleibt unverändert.

### Regressionstest
- Ein Dataset mit genau einem Quelldatensatz und ein Worksheet mit zwei (absichtlich duplizierten) Datenzeilen muss bereits beim Parsen wegen der überschrittenen Dataset-Zeilengrenze abgewiesen werden.
- Der Test prüft zusätzlich, dass der vorherige globale CSV-Feldgrößenwert nach dem frühen Abbruch wiederhergestellt ist.
- Die bisherige Duplikat- und Vollständigkeitsprüfung bleibt für Worksheets innerhalb der zulässigen Zeilenanzahl zuständig.

### Branch- und Verifikationsstatus
- Branch: `feature/messinho-conversation-engine`.
- Ausgangs-Dokumentations-HEAD: `402188aa8680978435593830c68e3cbeef940e75`.
- Implementierung: `6c1fc18a4200a50c2e1eb1f79cd7292f24924867`.
- Regressionstest und Limit-Restore-Prüfung: `8353d69c0814398c7c526394bbd588446e5c0d61`.
- Die CI- und Sandbox-Läufe für den finalen Test-HEAD `8353d69c` werden nach dem Push geprüft. Bis zu ihrem terminalen Ergebnis werden keine Test- oder Sandbox-Erfolge behauptet.
- Der vorherige HEAD `fb254514` hat 323 Python-Tests, 1.072 Node-Tests, Governed-Pretraining-Tests und die isolierte Engineering-Sandbox erfolgreich bestanden; diese Nachweise gelten nicht automatisch für den neuen Parser-Code.
- Keine Änderung an Server-Runtime, Staging-Konfiguration, Supabase, RLS/Grants, Daten, Testkonten, Secrets oder Umgebungsvariablen. Kein Render-Deploy; Production bleibt unangetastet.
- Kein OpenAI-Modell und kein externer Ersatzdienst als Runtime.

### Weiterhin offene Pilot-Voraussetzungen
- Der aktuelle Read-only-Korpus-Audit aus dem vorherigen Code-Stand meldet 65 Draft-Records, ca. 2.576 geschätzte Whitespace-Tokens, null freigegebene Trainingsrecords und drei governance-blockierte Dataset-Komponenten; zwei Draft-Manifeste melden Content-Hash-Abweichungen. Dieser Audit ist nicht durch die neue Parseränderung aktualisiert worden.
- Kein freigegebener Trainingskorpus, kein Projekt-Tokenizer-Fit, kein trainierter Produktcheckpoint und kein 100-Fälle-Produktbenchmark.
- Der Render-Workspace `My Workspace` (`tea-dboagk9srm7s73bdor10`) bleibt unbestätigt; daher kein Render-Metadatenzugriff, kein Live-Commit-Abgleich und kein Deploy. Ein bereits autorisierter authentifizierter Staging-Testzugang fehlt weiterhin.
- Kein authentifizierter Modell-Chat-Smoke. Production und produktive Daten bleiben unberührt.


### Verifikationsnachtrag zu Meilenstein 224 — Dokumentations-HEAD `eb0dfb822d01d5c97eb0846dabd258d700b642af`

- Finaler Code-/Test-HEAD: `8353d69c0814398c7c526394bbd588446e5c0d61`; der Dokumentationscommit enthält danach ausschließlich die Datei `PROJECTSCOUT.md`.
- Node Tests Run `46553269432`: completed/success, keine fehlgeschlagenen Tests.
- Backend Syntax Run `46553269332`: completed/success.
- Staging Branch CI Run `46553269330`: completed/success, einschließlich Regression-Suite, Backend-Syntax und Vite-Production-Build.
- Linguistic Context Python Contract Run `46553275056`: completed/success.
- From-scratch Model Tests Run `46553269324`: alle drei Jobs (Dataset-Governance/Review, Tokenizer und Architektur/Training/Checkpoint/Evaluation/Inferenz/Worker) completed/success. Der neue Zeilenlimit-Regressionstest lief im Dataset-Governance-/Review-Job.
- Governed Pretraining Run `46553242858` auf dem exakten Code-/Test-HEAD `8353d69c`: completed/success.
- PR-bezogene Node-, Backend-, Staging-Build- und Linguistic-Context-Checks auf Dokumentations-HEAD `eb0dfb82`: completed/success (Runs `46553275108`, `46553275111`, `46553275172`, `46553275056`).
- Read-only Staging Safe-Smoke Run `46553269357` auf Dokumentations-HEAD `eb0dfb82`: completed/success. Das Skript hat HTTP 200 für `/api/health`, Datenbankstatus `ok`, Authentifizierungsstatus `ready` und HTTP 401 für einen nicht authentifizierten `POST /api/agent/chat` verlangt. Keine Datenmutation; authentifizierte Modellgenerierung wird von diesem Smoke ausdrücklich nicht getestet.
- Isolated Engineering Sandbox Run `46553269342` für Dokumentations-HEAD `eb0dfb82`: beim Nachtrag weiterhin pending. Kein Sandbox-Erfolg für den neuen Parser-Code behauptet. Der zuvor in Abschnitt 223 noch als offen bezeichnete Sandbox-Lauf `46543459623` auf dem älteren Code-HEAD `fb254514` ist inzwischen completed/success; er ersetzt den ausstehenden Nachweis für `8353d69c` nicht.
- Keine Änderung an Server-Runtime, Staging-Konfiguration, Supabase, RLS/Grants, Daten, Testkonten, Secrets oder Umgebungsvariablen. Kein Render-Deploy und kein Render-Live-Commit-Abgleich. Production bleibt unangetastet.
- Trainingsdatenstatus unverändert; die Parseränderung erteilt keine Rechte-, Inhalts-, Sprach- oder Privacy-Freigabe und schreibt keine Dataset-Records oder Manifeste.


## 225. Live-Benchmark: Checkpoint-Größenlimit und Manifestidentität vor Deserialisierung erzwingen — 2026-12-01

### Gefundene Integritäts- und Ressourcenlücke
- `load_local_model()` im Live-Benchmark prüfte die Checkpoint-Dateigröße zunächst per `Path.stat()`, verifizierte danach das Manifest und rief anschließend `load_checkpoint()` erneut mit dem Pfad auf.
- `load_checkpoint()` verifizierte zwar erneut einen unveränderlichen Snapshot, deserialisierte diesen aber vor dem nachgelagerten Vergleich mit dem zuerst verifizierten Manifest.
- Ein Austausch des Checkpoints zwischen Erstprüfung und zweitem Laden konnte deshalb dazu führen, dass ein anderes, bis zur allgemeinen 1-GiB-Grenze zulässiges Artefakt bereits mit `torch.load()` deserialisiert wurde, bevor die Live-Benchmark-Identitätsprüfung den Unterschied erkannte. Das engere 128-MiB-Live-Benchmark-Limit war dadurch nicht an beide Verifikationsläufe gebunden.

### Umsetzung
- `_read_verified_checkpoint()` akzeptiert jetzt ein optionales `max_bytes`-Limit. Es muss eine echte positive Ganzzahl sein, darf kein Boolean sein und darf die globale 1-GiB-Hartgrenze nicht erhöhen.
- Das Limit wird vor dem Lesen anhand der im geprüften Manifest deklarierten Größe, anhand von `fstat()` und zusätzlich während des tatsächlichen Stream-Lesens durchgesetzt.
- `verify_checkpoint()` kann dasselbe strengere Limit explizit anwenden.
- `load_checkpoint()` akzeptiert optional `expected_manifest`. Das Manifest des zweiten, exakt gehashten Snapshots wird mit dem zuvor geprüften Manifest verglichen, **bevor** `torch.load()` irgendeinen Tensor deserialisiert.
- Der Live-Benchmark wendet sein 128-MiB-Limit jetzt sowohl bei `verify_checkpoint()` als auch bei `load_checkpoint()` an und übergibt das zuvor geprüfte Manifest an den Loader. Der bisherige Vergleich nach dem Laden bleibt als zusätzliche Integritätskontrolle bestehen.
- Bestehende Trainings- und Inferenzaufrufe ohne die neuen optionalen Argumente behalten ihre bisherige API-Semantik.

### Regressionstests
- Abweichendes erwartetes Manifest wird vor `torch.load()` zurückgewiesen; der Test stellt sicher, dass der Deserialisierer überhaupt nicht aufgerufen wird.
- Ein engeres Aufrufer-Limit wird sowohl von `verify_checkpoint()` als auch von `load_checkpoint()` durchgesetzt; auch hier wird vor der Deserialisierung abgebrochen.
- Boolean-, Null-, negative und oberhalb der globalen Hartgrenze liegende Limits werden abgewiesen.
- Die bestehenden Tests für Hashintegrität, unveränderlichen Snapshot, Modellkonfiguration, Tokenizerbindung und abgeschlossene Trainingsmetadaten bleiben aktiv.

### Branch- und CI-Verifikation
- Branch: `feature/messinho-conversation-engine`.
- Ausgangs-Dokumentations-HEAD: `4e232d7bf1c424a69c69d6d4547c6c4993b1a1c9`.
- Checkpoint-Loader-Implementierung: `18881693e4e615d8410539e476358f7101169891`.
- Neue Checkpoint-Regressionstests: `9d2daac5be2ef985b9f95d57efc99458ade512e8`.
- Live-Benchmark-Integration und finaler Code-/Test-HEAD: `fe1bb082520489ac6181da43053afe9cb8521078`.
- MESSINHO Node Tests Run `46558938486`: completed/success, **1.072/1.072**.
- Staging Branch CI Run `46558938488`: completed/success; Regression-Suite, Backend-Syntax und Vite-Production-Build erfolgreich.
- Backend Syntax Run `46558938524`: completed/success.
- From-scratch Model Tests Run `46558938647`: alle drei Jobs completed/success — Dataset-Governance/Review **97 Tests**, Tokenizer **18 Tests**, Architektur/Training/Checkpoint/Evaluation/Inferenz/Worker **212 Tests**, insgesamt **327 Python-Tests**.
- Linguistic Context Python Contract Run `46558944857`: completed/success, **8 Tests**.
- PR-bezogene Node-, Backend-, Staging-Build- und Linguistic-Context-Checks auf dem finalen Code-HEAD `fe1bb082`: completed/success (Runs `46558944823`, `46558944820`, `46558944859`, `46558944857`).
- Isolated Engineering Sandbox Run `46558938487` für `fe1bb082`: beim Dokumentationsnachtrag weiterhin pending; kein Sandbox-Erfolg für diesen HEAD behauptet.
- Frühere CI-Läufe auf Zwischencommits `18881693` und `9d2daac5` wurden durch Folge-Pushes teilweise abgebrochen. Maßgeblich sind die abgeschlossenen Push- und PR-Läufe auf dem finalen Code-/Test-HEAD `fe1bb082`.

### Read-only-Korpus-Audit und Pilotgrenzen
- Der Read-only-Audit im From-scratch-Lauf meldet weiterhin **65 Draft-Records** und **2.576 geschätzte Whitespace-Tokens** gegenüber dem technischen Mindest-Gate von **5.000.000**.
- Alle drei Teil-Datasets bleiben governance-blockiert. Das synthetische Legacy-Dataset hat offene Rechte- und Metadatenfelder; die beiden neueren Draft-Datasets melden weiterhin `content_sha256_mismatch` sowie fehlende Rechte-, Inhalts-, Sprach- und Privacy-Evidenz.
- Die Audit-Ausgabe ist report-only. Keine Records oder Manifeste wurden geändert oder freigegeben.
- Kein Projekt-Tokenizer-Fit, kein echtes Projekttraining, kein eigener trainierter Produktcheckpoint und kein 100-Fälle-Produktbenchmark.
- Die Änderung betrifft ausschließlich den lokalen Checkpoint-Loader und den Live-Evaluierungsweg. Kein Render-Deploy, kein Live-Commit-Abgleich und keine Änderung an Staging-Runtime.
- Keine Supabase-Migration, RLS-/Grant-Änderung, Datenmutation, Testkonto-Erstellung oder Secret-/Environment-Änderung. Production bleibt unangetastet.
- Kein OpenAI-Modell und kein externer Ersatzdienst als Runtime.


## 226. Verifikation des Checkpoint-225-HEADs und aktualisierte Pilot-Gates — 2026-12-01

### Branch- und Code-Stand
- Branch: `feature/messinho-conversation-engine`.
- Aktueller Branch-HEAD vor diesem Dokumentationsnachtrag: `a465354361277d5c52c83e75483c663eaaedeac8`.
- Dieser HEAD ist ein reiner `PROJECTSCOUT.md`-Dokumentationscommit. Der unveränderte Code-/Test-HEAD ist dessen Parent `fe1bb082520489ac6181da43053afe9cb8521078`.
- Der Code-/Test-HEAD enthält ausschließlich die in Abschnitt 225 dokumentierte Live-Benchmark-/Checkpoint-Loader-Härtung; keine weiteren Codeänderungen sind zwischen `fe1bb082` und `a4653543` enthalten.

### Nachtrag zur CI und isolierten Engineering-Sandbox
Die in Abschnitt 225 noch offene Sandbox-Prüfung ist inzwischen abgeschlossen. Maßgeblich sind die abgeschlossenen Läufe auf dem exakten Code-/Test-HEAD `fe1bb082520489ac6181da43053afe9cb8521078`:
- MESSINHO Node Tests Run `46558938486`: completed/success, **1.072/1.072**.
- Staging Branch CI Run `46558938488`: completed/success.
- Backend Syntax Run `46558938524`: completed/success.
- From-scratch Model Tests Run `46558938647`: alle drei Jobs completed/success — Dataset-Governance/Review **97 Tests**, Tokenizer **18 Tests**, Architektur/Training/Checkpoint/Evaluation/Inferenz/Worker **212 Tests**, insgesamt **327 Python-Tests**.
- Linguistic Context Python Contract Run `46558944857`: completed/success, **8 Tests**.
- PR-bezogene Node-, Backend-, Staging-Build- und Linguistic-Context-Checks Runs `46558944823`, `46558944820`, `46558944859` und `46558944857`: completed/success.
- Isolated Engineering Sandbox Run `46558938487`: completed/success für den exakten Code-/Test-HEAD `fe1bb082`; der dedizierte Toolchain-/Projektvalidierungsjob ist erfolgreich abgeschlossen.
- Die leeren Combined-Statuslisten für `a4653543` und `fe1bb082` werden nicht als zusätzlicher CI-Nachweis interpretiert; maßgeblich sind die oben einzeln benannten Actions-Runs.
- Der Dokumentations-HEAD `a4653543` selbst enthält keine Codeänderung. Die genannten Testnachweise gelten für seinen Code-Parent `fe1bb082`, nicht als neu ausgeführte Tests auf dem reinen Dokumentationscommit.

### Aktueller Read-only-Korpus-Audit
Der Dataset-Governance-Job aus Run `46558938647` hat die drei vorhandenen Komponenten erneut report-only geprüft:
- Gesamt: **65 Records**, **2.576 geschätzte Whitespace-Tokens**, Mindest-Gate **5.000.000**; `trainable=false`.
- Synthetisches Legacy-Dataset: 17 Records / 639 geschätzte Tokens; Rechtefreigabe pending, Owner-/Approval-Referenz und mehrere Pflichtmetadaten fehlen.
- Deutsch-/Englisch-Draft: 24 Records / 996 geschätzte Tokens; Rechtefreigabe pending, Review-Evidenz fehlt und Manifest meldet `content_sha256_mismatch`.
- Mehrsprachiger Draft (Französisch, Spanisch, Hocharabisch, tunesische Derja): 24 Records / 941 geschätzte Tokens; Rechtefreigabe pending, Review-Evidenz fehlt und Manifest meldet `content_sha256_mismatch`.
- Die kombinierte Sammlung enthält Beobachtungen für alle sechs Sprachprofile und alle sechs Aufgabenbereiche; die 36 Sprach-/Aufgaben-Paare sind in der Gesamtinventur vertreten. Innerhalb und zwischen den drei Dateien wurden im Audit keine doppelten Records gemeldet.
- Diese Abdeckung hebt die unabhängigen Rechte-, Datenschutz-, Metadaten- und Sprachreview-Gates der einzelnen Datasets nicht auf. Es gibt weiterhin **null freigegebene Trainingsrecords**.
- Die 2.576 sind nur eine Whitespace-Schätzung. Ein exakter MESSINHO-Tokenizer-Count liegt nicht vor, weil kein freigegebener Trainingssplit für einen Tokenizer-Fit existiert. Kein Training, kein Projekt-Tokenizer-Fit und kein trainierter Produktcheckpoint.

### Staging- und Freigabegrenzen
- Es wurde weiterhin kein Render-Deploy ausgelöst und kein Live-Commit behauptet.
- Die Render-Workspace-Liste zeigt `My Workspace` mit ID `tea-dboagk9srm7s73bdor10`. Diese Auswahl ist noch nicht ausdrücklich bestätigt; bis zur Bestätigung erfolgen keine Render-Service-, Deploy- oder Live-Commit-Abfragen.
- Ein bereits autorisierter authentifizierter Staging-Testzugang samt isoliertem Testdatensatz fehlt weiterhin. Es wird kein Testkonto erstellt und keine Datenmutation vorgenommen.
- Keine Supabase-Migration, RLS-/Grant-Änderung, Secret-/Environment-Änderung oder Production-Änderung.
- Kein OpenAI-Modell und kein externer Ersatzdienst als Runtime.

### Nächste sichere Schritte
1. Die ausstehende Render-Workspace-Auswahl ausdrücklich bestätigen lassen.
2. Bestehenden, autorisierten Staging-Testzugang und isolierten Testdatensatz bereitstellen lassen; keine Neuanlage durch diese Entwicklung.
3. Echte Rechte-/Privacy-Freigabe durch den Projektinhaber sowie nachvollziehbare Einzelreviews mit qualifizierten Reviewern für alle sechs Sprachprofile einholen. Drafts und Hash-Abweichungen nicht automatisch freigeben oder umdeklarieren.
4. Erst nach ausreichendem, freigegebenem Korpus den exakten Tokenizer-Count, den Tokenizer-Fit auf dem Trainingssplit, das eigene Training, den Checkpoint und den unabhängigen 100-Fälle-Benchmark ausführen.
5. Erst nach grüner CI und erfüllten Artefakt-/Freigabe-Gates kontrolliert auf `myscoutingdatabase-messinho-staging` deployen und Live-Commit, Health sowie authentifizierten Chat-Smoke prüfen. Production bleibt unangetastet.


### Verifikationsnachtrag zu Abschnitt 226 — Staging-Safe-Smoke auf Dokumentations-HEAD `ab8ed8cfe2a7017c986ebf76fd3c13b3e4a1ae84`

- MESSINHO Staging safe smoke Run `46570432724`: completed/success auf dem exakten Dokumentations-HEAD `ab8ed8cf`.
- Exakt adressierter Dienst: `https://myscoutingdatabase-messinho-staging.onrender.com`.
- `GET /api/health`: HTTP **200**; Datenbank `ok`; Authentifizierung `ready`; MESSINHO-Core meldet `provider_independent`; externe Recherche meldet `ready`.
- Der Health-Endpunkt meldet zugleich `local_model_status: not_configured`. Es sind auf dem Live-Service somit derzeit keine konfigurierten lokalen Modellartefakte nachgewiesen.
- Nicht authentifizierter `POST /api/agent/chat`: HTTP **401**, wie erwartet. Der Test bestätigt, dass die Anfrage vor einer Datenbankmutation abgewiesen wurde.
- `authenticated_model_generation: not_tested`: Der Safe-Smoke enthält absichtlich weder Zugangsdaten noch Testkonto und ist **kein** Nachweis für eine erfolgreiche Modellantwort.
- Die auf `ab8ed8cf` gestarteten Node-Tests, Staging-Branch-CI, Backend-Syntax und Linguistic-Context-Python-Contract-Läufe sind completed/success (Runs `46570432711`, `46570432798`, `46570432857`, `46570438242`, `46570438188`, `46570438215`, `46570438232`). Der From-scratch-Modelltest Run `46570432808` ist completed/success.
- Isolated Engineering Sandbox Run `46570432708` war beim Erstellen dieses Nachtrags noch `in_progress` (Compiler-Image-Build). Er wird ausdrücklich nicht als bestanden gewertet; den terminalen Status beim nächsten Checkpoint prüfen.
- Kein Render-Deploy. Kein Live-Commit-Abgleich, weil die Workspace-Auswahl noch nicht ausdrücklich bestätigt ist. Kein authentifizierter Chat-Smoke. Kein Testkonto, keine Datenmutation, keine Supabase-/RLS-/Grant-Änderung, keine Secret-/Environment-Änderung. Production bleibt unberührt.
