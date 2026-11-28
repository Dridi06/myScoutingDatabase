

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
