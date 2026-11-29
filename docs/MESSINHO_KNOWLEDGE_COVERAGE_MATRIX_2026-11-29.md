# MESSINHO — Knowledge Coverage Matrix

Stand: 29.11.2026
Branch: `feature/messinho-conversation-engine`

## Verifizierter Runtime-Bestand

Die drei bestehenden First-Party-Wissenspacks werden gemeinsam in `backend/messinho-core-knowledge.js` zu einem Runtime-Paket geladen. Die Zahlen wurden direkt aus den aktuellen Quellschlüsseln, Domains und Level-Metadaten der drei Packs ermittelt. Sie sind kein Nachweis einer Live-Supabase-Zeilenanzahl.

| Pack | Einträge |
|---|---:|
| Core Knowledge | 55 |
| General World Knowledge | 64 |
| Medical & Sports Science | 47 |
| **Gesamt** | **166** |

| Wissensstufe | Einträge |
|---|---:|
| Foundational | 71 |
| Intermediate | 68 |
| Advanced | 27 |
| Specialist | 0 |
| **Gesamt** | **166** |

- 20 von 20 Runtime-Domains besitzen mindestens einen Eintrag.
- Linguistics besitzt 19 Einträge: 6 foundational, 8 intermediate, 5 advanced.
- Neuroscience besitzt 6 Einträge: 3 foundational, 2 intermediate, 1 advanced.
- Alle 166 Wissensschlüssel sind global eindeutig.
- Die 25 technischen Kandidatenkonzepte bleiben außerhalb des aktiven Wissensbestands.
- Die Runtime-Manifest-Funktion liefert explizite `level_counts` und `domain_counts`; Tests sichern Packzahlen, Levelsumme und Domainanzahl.

## Domain-/Tiefenmatrix

| Domain | Foundational | Intermediate | Advanced | Specialist | Gesamt |
|---|---:|---:|---:|---:|---:|
| Mathematics | 2 | 4 | 1 | 0 | 7 |
| Statistics | 3 | 3 | 1 | 0 | 7 |
| Physics | 2 | 4 | 1 | 0 | 7 |
| Chemistry | 2 | 3 | 1 | 0 | 6 |
| Biology | 2 | 4 | 1 | 0 | 7 |
| Medicine | 13 | 10 | 3 | 0 | 26 |
| Sports Science | 14 | 4 | 1 | 0 | 19 |
| Banking | 1 | 2 | 1 | 0 | 4 |
| Financial Markets | 1 | 2 | 1 | 0 | 4 |
| Risk Management | 1 | 2 | 1 | 0 | 4 |
| Ethics | 1 | 2 | 1 | 0 | 4 |
| Computer Science | 2 | 3 | 1 | 0 | 6 |
| Football | 1 | 1 | 1 | 0 | 3 |
| General | 1 | 0 | 0 | 0 | 1 |
| Economics | 5 | 4 | 2 | 0 | 11 |
| Research Methods | 3 | 3 | 2 | 0 | 8 |
| Psychology | 4 | 4 | 1 | 0 | 9 |
| Geography | 4 | 3 | 1 | 0 | 8 |
| Neuroscience | 3 | 2 | 1 | 0 | 6 |
| Linguistics | 6 | 8 | 5 | 0 | 19 |
| **Gesamt** | **71** | **68** | **27** | **0** | **166** |

## Linguistik-Integration — aktueller Befund

- Die 19 kuratierten Linguistik-Konzepte liegen im bestehenden General-World-Pack; es wird kein paralleles Linguistik-Pack angelegt.
- Der zentrale Core-Retrieval-Pfad erkennt Linguistik als eigene Runtime-Domain und liefert die passenden Inhalte.
- Die sechs Sprachprofile (Deutsch, Englisch, Französisch, Spanisch, Hocharabisch und tunesische Derja) bleiben im bestehenden Linguistic-Intelligence-Modul verankert.
- `backend/server.js` lädt `findMessinhoLanguageKnowledge()` vor dem semantischen Turn und übergibt den formatierten Sprachwissenskontext an die Dialog-/Antwortpfade.
- Die sprachspezifische Datenbankabfrage ist read-only und verwendet aktive, first-party verfasste Einträge. Fehlende oder nicht verfügbare Datenbankeinträge werden nicht erfunden.
- Ein read-only Runtime-Curriculum-Adapter ordnet inzwischen alle **166 Runtime-Konzepte aus 20 Domains** in explizite Voraussetzungspfade ein. Die Pfade verwenden das bestehende Learning-Path-Modul, lösen auch domänenübergreifende Voraussetzungen auf und erzeugen keine Datenbankeinträge. Das ist kein Ersatz für den geprüften DB-Knowledge-Graph.
- Die Datenbank-Domain-Enum wird bewusst nicht ohne Migration erweitert; der Runtime-Domain-Label `linguistics` ist davon getrennt.

## Qualitätsvertrag für jeden weiteren Wissenseintrag

Jeder neue Eintrag benötigt:
- eindeutigen globalen Schlüssel, Domain, Subdomain und Level;
- präzise Definition und Abgrenzung zu benachbarten Konzepten;
- mindestens einen nachvollziehbaren Anwendungs- oder Rechenbezug, wo fachlich sinnvoll;
- Formel mit Variablen-/Einheitenbedeutung, sofern relevant;
- explizite Annahmen, Unsicherheiten und Grenzen;
- bei Medizin: keine individuelle Diagnose oder Therapieanweisung; zeitkritische Warnzeichen und notwendige fachliche Prüfung klar benennen;
- keine Duplikate, keine erfundenen Quellen und keine stillschweigende Aktivierung von Kandidaten.

## Fachliche Lücken mit höchster Priorität

1. **Medizin/Neurologie/Orthopädie und Sportwissenschaft:** fortgeschrittene Inhalte weiter vertiefen; Specialist erst nach fachlicher Review und unabhängiger Prüfung.
2. **Mathematik/Statistik/Forschungsmethoden:** Optimierung, Inferenz, kausale Identifikation, Prognosevalidierung und Unsicherheitsquantifizierung vertiefen.
3. **Computer Science:** Advanced-Tiefe in Algorithmen, Netzwerken, Betriebssystemen, Sicherheit, verteilten Systemen und NLP verbreitern.
4. **Chemie/Physik/Biologie/Geographie/Psychologie/Wirtschaft:** fachliche Tiefe und nachvollziehbare Anwendungsfälle weiter ausbauen.
5. **Banking/Finanzmärkte/Risikomanagement/Ethik/Fußball:** Advanced ist nun jeweils vertreten; Breite, Gegenbeispiele und fachliche Validierung bleiben offen.
6. **Linguistik/Neurowissenschaft:** Lernprogression und Querverbindungen zu den sechs Sprachprofilen, Grammatik-, Semantik-, Pragmatik- und Dialogmodulen prüfen.

## Nächste Arbeitsreihenfolge

1. Runtime-Manifest um maschinenlesbare Level- und Domain-Zähler ergänzen und mit Regressionstests absichern.
2. Retrieval nicht nur über Titel, sondern über natürliche Fragen, Synonyme, Flexionen, Mehrsprachigkeit und konkurrierende Domains testen.
3. Knowledge Graph/Learning Path mit dem vervollständigten Bestand verbinden und Lernvoraussetzungen, fehlende Knoten und Zyklen prüfen.
4. Erst nach fachlicher Vollständigkeitsprüfung Specialist-Level nach unabhängiger fachlicher Review aufnehmen.
5. Danach Trainingskorpus, Rechtefreigabe, Tokenizer-Fit, eigenes Training und Benchmark-Abschluss durchführen.

## Technische und betriebliche Grenzen

- Ontologie-Mapping ist Metadatenklassifikation und keine automatische Datenbankaktivierung.
- Runtime-Manifest und Regressionstests müssen Gesamtzahl, Packzahlen, Levelverteilung, Domain-Verteilung und globale Schlüssel-Eindeutigkeit prüfen.
- Der generische Retrieval-Test prüft alle kuratierten Einträge; Linguistik wird über 19 natürliche Fragen geprüft. Die Runtime-Lerncurricula decken 166/166 Konzepte ab; der vollständige Pfadtest prüft fehlende Voraussetzungen und Zyklen.
- Ontologie-Prioritätsregressionen (Fluid Mechanics/Classical Mechanics, Monetary Policy/Supply and Demand, Brain Systems/Sensory-Motor Systems sowie linguistische Überschneidungen bei Lexikographie, Diglossie und Arabizi) wurden gezielt korrigiert. Die Vollabdeckung der Lernpfade prüft alle 166 Konzepte einschließlich domänenübergreifender Voraussetzungen. Finaler Teststand: **964/964 bestanden, 0 fehlgeschlagen**; Backend-Syntax und vollständiger Vite-Build erfolgreich (Code-Commit `ad65c5686182a90692a1e5ff7ee46e5c81f0d128`).
- Keine Supabase-Migration, keine Live-Datenänderung, kein Render-Deploy und keine Production-Änderung.

## Lernstatus

- 0 freigegebene Trainingsrecords (letzter dokumentierter Governance-Stand).
- Kein eigener trainierter Checkpoint; `local_model_status=not_configured`.
- Runtime-Wissensbestand ist nicht mit trainierten Modellgewichten gleichzusetzen.
