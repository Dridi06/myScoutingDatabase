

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
