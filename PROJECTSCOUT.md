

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
