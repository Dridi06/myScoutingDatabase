# MESSINHO — Entwurf für dauerhafte Lernhistorie

**Status:** Architekturvorschlag, nicht ausgerollt  
**Stand:** 29.11.2026  
**Geltungsbereich:** ausschließlich myScoutingDatabase / MESSINHO  
**Umgebung:** Staging-Planung; keine Datenbankänderung vorgenommen

## 1. Ziel und Abgrenzung

MESSINHO soll den Lernfortschritt einer angemeldeten Person über mehrere Sitzungen hinweg nachvollziehbar darstellen. Gespeichert werden ausschließlich überprüfbare Prüfungsergebnisse und minimale Metadaten. Die Historie ist ein Lernnachweis, kein Training von Modellgewichten und keine automatische Änderung der Wissensbasis.

Die bestehende Funktion `evaluateMessinhoLearningProgress` bleibt eine reine Auswertungsfunktion. Eine spätere Persistenzschicht darf ihr nur verifizierte Assessments übergeben.

## 2. Vorgeschlagenes Datenmodell

Neue Tabelle: `public.messinho_learning_assessments`

| Feld | Typ | Zweck / Regel |
|---|---|---|
| id | uuid PK | Ereignis-ID |
| owner_id | uuid → auth.users(id) ON DELETE CASCADE | Eigentümer/Lernender |
| concept_key | text → messinho_knowledge_concepts(concept_key) ON DELETE RESTRICT | geprüftes Konzept |
| assessment_type | text | knowledge_check, practical_task oder admin_review |
| score | numeric(5,2) | 0 bis 100 |
| mastery_threshold | numeric(5,2) | 50 bis 100; Schwelle zum Prüfzeitpunkt |
| verification_status | text | pending, verified oder rejected |
| verification_method | text nullable | approved_admin oder deterministic_rubric |
| verified_by | uuid nullable → profiles(id) | nur bei Adminprüfung |
| verified_at | timestamptz nullable | Zeitpunkt der Verifikation |
| rubric_results | jsonb | nur strukturierte Kriterien, maximal 8 KB; keine Freitextantworten |
| evidence_fingerprint | text nullable | SHA-256 einer optionalen externen Belegreferenz, niemals der Beleg selbst |
| assessed_at | timestamptz | fachlicher Prüfzeitpunkt |
| expires_at | timestamptz | Ablauf der Aufbewahrung |
| created_at | timestamptz | serverseitiger Erstellungszeitpunkt |

### Constraints
- `score` und `mastery_threshold` sind auf 0–100 beziehungsweise 50–100 begrenzt.
- `verification_status='verified'` verlangt `verified_at` und eine zulässige `verification_method`.
- `verification_method='approved_admin'` verlangt `verified_by`; der referenzierte Account muss zum Prüfzeitpunkt ein freigegebener Admin sein.
- `deterministic_rubric` darf nur durch einen serverseitig ausgeführten, versionierten Bewertungsablauf gesetzt werden. Ein Browser-Client darf den Status niemals selbst auf `verified` setzen.
- `rubric_results` enthält nur bekannte Kriterienschlüssel und numerische/boolean Ergebnisse; keine Namen, Kontaktdaten, Rohantworten oder unnötigen Spieler-/Gesundheitsdaten.
- Keine Speicherung von kompletten Chatverläufen oder Quelltexten als Lernbeleg.
- Ein Assessment ist ein append-only Ereignis. Korrekturen erzeugen ein neues Ereignis mit Verweis auf den korrigierten Datensatz; bestehende Ergebnisse werden nicht überschrieben.

## 3. Eigentum, Mandantentrennung und RLS

- `owner_id` wird ausschließlich serverseitig aus dem validierten Auth-Kontext gesetzt; niemals aus einem frei übergebenen Request-Body übernehmen.
- RLS wird vor Freigabe aktiviert.
- `authenticated` erhält ausschließlich SELECT mit Policy `auth.uid() = owner_id`.
- Keine direkten INSERT-, UPDATE- oder DELETE-Rechte für `anon` oder `authenticated`.
- Schreibvorgänge erfolgen ausschließlich serverseitig über eine eng begrenzte RPC bzw. den Backend-Service-Client.
- Service-Rolle bleibt ausschließlich im Backend; sie wird nie an Browser oder App ausgeliefert.
- Fremde Owner-IDs müssen bei Lese- und Schreibversuchen scheitern.
- Organisations-/Vereinszugriff ist zunächst ausdrücklich nicht enthalten. Ein Admin darf Lernhistorien nicht automatisch organisationsweit einsehen. Dafür wäre eine gesonderte Rollen-, Zweck- und Berechtigungsprüfung erforderlich.
- Nutzerlöschung muss über FK-CASCADE alle personenbezogenen Lernereignisse löschen können; dies ist eine bewusste Ausnahme vom Append-only-Prinzip.

## 4. Aufbewahrung und Datenschutz

Vorgeschlagener Standard: 12 Monate ab `assessed_at`, danach automatisierte Löschung oder irreversible Aggregation. Dieser Zeitraum ist eine Planungsannahme und muss vor dem Rollout fachlich und datenschutzrechtlich bestätigt werden.

- Nur notwendige Lernmetadaten speichern.
- Keine Rohantworten standardmäßig speichern.
- Betroffenenrechte und Kontolöschung berücksichtigen.
- Aufbewahrungsjob protokolliert nur Anzahl und Zeitraum gelöschter Datensätze, keine Inhalte.
- Keine Nutzung der Lernhistorie für Modelltraining oder andere Zwecke ohne gesonderte Rechtsgrundlage und transparente Information.
- Zugriff auf einzelne Lernhistorien muss protokollierbar und zweckgebunden sein.

## 5. Verifikation und Lernlogik

Ein Assessment zählt nur dann als Beherrschung, wenn alle Bedingungen erfüllt sind:
1. Zugehöriger Wissenspfad ist vollständig und `ready`.
2. Konzept war zum Prüfzeitpunkt aktiv und gültig.
3. Score liegt im gültigen Bereich.
4. Verifikationsstatus ist `verified`.
5. Verifikation stammt aus einem zulässigen Admin- oder serverseitigen Rubrikprozess.
6. Assessment ist nicht abgelaufen und liegt innerhalb des Auswertungsfensters.
7. Die verwendete Bewertungsrubrik und Version sind nachvollziehbar.

Der neueste gültige verifizierte Versuch ist maßgeblich. Eine spätere nicht verifizierte Eingabe darf einen zuvor verifizierten Stand nicht stillschweigend entwerten. Bei mehreren gleichzeitigen Ergebnissen entscheidet eine eindeutige serverseitige Reihenfolge (Zeitstempel plus ID).

## 6. API-Vertrag — noch nicht implementiert

Vorgesehene Backend-Funktionen:
- `recordMessinhoLearningAssessment(authContext, input)`: validiert Identität, Konzeptstatus, Rubrikversion und Rechte; erstellt ein neues Ereignis.
- `listMessinhoLearningAssessments(authContext, filters)`: liefert ausschließlich eigene Datensätze mit begrenzter Pagination.
- `buildMessinhoLearningProgressFromHistory(path, assessments, now)`: mappt nur verifizierte, nicht abgelaufene Datensätze auf die bestehende reine Auswertung.

Keine Funktion darf `owner_id`, `verified_by`, `verification_status` oder `verified_at` ungeprüft vom Client übernehmen.

## 7. Erforderliche Tests vor Migration

- Owner A kann Owner B weder lesen noch verändern.
- Anonyme Zugriffe werden abgewiesen.
- Client kann kein verifiziertes Assessment erzeugen.
- Nur freigegebene Admins können Admin-Verifikation auslösen.
- Nicht aktive, abgelaufene oder quarantänisierte Konzepte werden abgewiesen.
- Score-Grenzen, JSON-Größe, unbekannte Rubrikfelder und ungültige Zeitstempel werden abgewiesen.
- Append-only: Update/Delete eines Assessments scheitert; Korrektur erzeugt ein neues Ereignis.
- Ablauf und Löschkaskade funktionieren.
- Doppelte Requests erzeugen bei gleichem Idempotency-Key keine doppelten Ereignisse.
- RLS- und Backend-Tests decken Rollen- und Mandantengrenzen ab.

## 8. Freigabepunkte vor Umsetzung

Vor einer Migration müssen folgende Entscheidungen bestätigt werden:
1. Aufbewahrung 12 Monate oder anderer Zeitraum.
2. Lernhistorie zunächst nur privat pro Benutzer (empfohlen), keine Vereins-/Trainer-Einsicht.
3. Welche Prüfungen dürfen als `deterministic_rubric` gelten und welche benötigen Adminprüfung.
4. Ob Nutzer eine eigene Lösch-/Exportfunktion erhalten sollen.
5. Ob das vorhandene Profil-/Adminmodell die geplante Verifikation ausreichend abbildet.

**Sicherheitsstatus:** Keine Migration erstellt oder ausgeführt, keine Tabelle angelegt, keine RLS-Policy geändert, keine Daten verändert, kein Deployment ausgelöst. Dieser Entwurf ist keine ausführbare Migration.
