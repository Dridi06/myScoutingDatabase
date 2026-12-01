# myScoutingDatabase

Professionelles Fußball-Scouting und Spielerverwaltung.

## Architektur
- React + Vite Frontend
- Express API
- Supabase Auth und PostgreSQL
- Row Level Security: Scouts sehen nur ihre eigenen Spieler; Admin sieht alle.
- Neue Scout-Konten bleiben bis zur Admin-Freigabe gesperrt.
- Maximale Anzahl: 15 Scouts.

## Lokale Entwicklung
1. `npm install`
2. `.env.example` nach `.env` kopieren und Werte ergänzen.
3. `npm run dev` startet Vite.
4. `npm start` startet die API (nach `npm run build`).

## Wichtige Umgebungsvariablen
Frontend: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`.
Backend: `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (alternativ der Legacy-`SUPABASE_SERVICE_ROLE_KEY`), `SUPABASE_PUBLISHABLE_KEY`, `JWT_SECRET`, `APP_ORIGIN`. `ADMIN_*` ist nur für einen ausdrücklich aktivierten einmaligen Bootstrap vorgesehen.

**Sicherheit:** Niemals den Supabase Secret-/Service-Role-Key, JWT-Secret oder echte Admin-Passwörter in GitHub committen. Diese Werte ausschließlich als geheime Environment-Variablen beim Hosting hinterlegen.

## MESSINHO-Modellruntime
- Die Anwendungsruntime ist providerunabhängig und verwendet ausschließlich den projekt-eigenen lokalen Python-Scratch-Worker.
- Dafür werden `MESSINHO_SCRATCH_CHECKPOINT`, `MESSINHO_SCRATCH_TOKENIZER` und optional `MESSINHO_PYTHON_EXECUTABLE` benötigt. Das Manifest muss neben dem Checkpoint als `<checkpoint-path>.json` liegen.
- Fehlen Checkpoint, Tokenizer oder Manifest, bleibt die Modellgenerierung deaktiviert. Es gibt keinen OpenAI-Aufruf und keinen Hosted-LLM-Ersatz-Fallback.
- Das Verzeichnis `inference/` beschreibt optionales Self-Hosting auf eigener, kontrollierter GPU-Infrastruktur. Es darf ausschließlich freigegebene, projekt-eigene MESSINHO-Gewichte bedienen. Eine OpenAI-kompatible HTTP-Schnittstelle ist dort nur ein Transportprotokoll, kein OpenAI-Modell oder OpenAI-Dienst.

## Datenbank
SQL-Migrationen liegen in `supabase/migrations`. Vor jeder Ausführung müssen Dateistand und tatsächlich angewendete Migrationen des Zielprojekts abgeglichen werden. Migrationen niemals ungeprüft auf Production anwenden.

## Deployment
Auf Render als Node Web Service deployen:
- Build: `npm install && npm run build`
- Start: `npm start`
- Region: Frankfurt
- Alle Backend-Geheimnisse im Render-Dashboard hinterlegen.
- `APP_ORIGIN` auf die öffentliche Render-URL setzen.

Admin-Bootstrap legt den Admin nur bei explizitem `ADMIN_BOOTSTRAP_ENABLED=true`, gültigem `ADMIN_EMAIL` und `ADMIN_INITIAL_PASSWORD` an. Nach dem ersten Login den Bootstrap deaktivieren und das Initialpasswort entfernen.
