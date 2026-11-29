# MESSINHO — Knowledge Coverage Matrix

Stand: 29.11.2026
Branch: `feature/messinho-conversation-engine`

## Verifizierter Runtime-Bestand

Die drei bestehenden First-Party-Wissenspacks werden gemeinsam in `backend/messinho-core-knowledge.js` zu einem Runtime-Paket geladen. Die Zahlen wurden direkt aus den aktuellen Quellschlüsseln, Domains und Level-Metadaten der drei Packs ermittelt. Sie sind kein Nachweis einer Live-Supabase-Zeilenanzahl.

| Pack | Einträge |
|---|---:|
| Core Knowledge | 67 |
| General World Knowledge | 68 |
| Medical & Sports Science | 50 |
| **Gesamt** | **185** |

| Wissensstufe | Einträge |
|---|---:|
| Foundational | 71 |
| Intermediate | 68 |
| Advanced | 46 |
| Specialist | 0 |
| **Gesamt** | **185** |

- 20 von 20 Runtime-Domains besitzen mindestens einen Eintrag.
- Linguistics besitzt 19 Einträge: 6 foundational, 8 intermediate, 5 advanced.
- Neuroscience besitzt 7 Einträge: 3 foundational, 2 intermediate, 2 advanced.
- Alle 185 Wissensschlüssel sind global eindeutig.
- Die 25 technischen Kandidatenkonzepte bleiben außerhalb des aktiven Wissensbestands.
- Die Runtime-Manifest-Funktion liefert explizite `level_counts` und `domain_counts`; Tests sichern Packzahlen, Levelsumme und Domainanzahl.

## Domain-/Tiefenmatrix

| Domain | Foundational | Intermediate | Advanced | Specialist | Gesamt |
|---|---:|---:|---:|---:|---:|
| Mathematics | 2 | 4 | 2 | 0 | 8 |
| Statistics | 3 | 3 | 2 | 0 | 8 |
| Physics | 2 | 4 | 2 | 0 | 8 |
| Chemistry | 2 | 3 | 2 | 0 | 7 |
| Biology | 2 | 4 | 2 | 0 | 8 |
| Medicine | 13 | 10 | 4 | 0 | 27 |
| Sports Science | 14 | 4 | 2 | 0 | 20 |
| Banking | 1 | 2 | 2 | 0 | 5 |
| Financial Markets | 1 | 2 | 2 | 0 | 5 |
| Risk Management | 1 | 2 | 2 | 0 | 5 |
| Ethics | 1 | 2 | 2 | 0 | 5 |
| Computer Science | 2 | 3 | 2 | 0 | 7 |
| Football | 1 | 1 | 2 | 0 | 4 |
| General | 1 | 0 | 1 | 0 | 2 |
| Economics | 5 | 4 | 3 | 0 | 12 |
| Research Methods | 3 | 3 | 3 | 0 | 9 |
| Psychology | 4 | 4 | 2 | 0 | 10 |
| Geography | 4 | 3 | 2 | 0 | 9 |
| Neuroscience | 3 | 2 | 2 | 0 | 7 |
| Linguistics | 6 | 8 | 5 | 0 | 19 |
| **Gesamt** | **71** | **68** | **46** | **0** | **185** |

## Linguistik-Integration — aktueller Befund

- Die 19 kuratierten Linguistik-Konzepte liegen im bestehenden General-World-Pack; es wird kein paralleles Linguistik-Pack angelegt.
- Der zentrale Core-Retrieval-Pfad erkennt Linguistik als eigene Runtime-Domain und liefert die passenden Inhalte.
- Die sechs Sprachprofile (Deutsch, Englisch, Französisch, Spanisch, Hocharabisch und tunesische Derja) bleiben im bestehenden Linguistic-Intelligence-Modul verankert.
- `backend/server.js` lädt `findMessinhoLanguageKnowledge()` vor dem semantischen Turn und übergibt den formatierten Sprachwissenskontext an die Dialog-/Antwortpfade.
- Die sprachspezifische Datenbankabfrage ist read-only und verwendet aktive, first-party verfasste Einträge. Fehlende oder nicht verfügbare Datenbankeinträge werden nicht erfunden.
- Ein read-only Runtime-Curriculum-Adapter ordnet inzwischen alle **185 Runtime-Konzepte aus 20 Domains** in explizite Voraussetzungspfade ein. Die Pfade verwenden das bestehende Learning-Path-Modul, lösen auch domänenübergreifende Voraussetzungen auf und erzeugen keine Datenbankeinträge. Das ist kein Ersatz für den geprüften DB-Knowledge-Graph.
- Die Datenbank-Domain-Enum wird bewusst nicht ohne Migration erweitert; der Runtime-Domain-Label `linguistics` ist davon getrennt.


## Dialog-Benchmark v2 — Abdeckungsgrenze

- 100 Fälle, 20 pro Dimension; Schwierigkeitsverteilung 35 easy, 35 medium und 30 hard.
- Sprachverteilung: 66 de, 17 en, 7 fr, 4 ar, 3 ar-tn und 3 de-en.
- Die Abdeckung enthält alle sechs Profile, ist aber stark deutschlastig. Insbesondere Arabisch, tunesische Derja und Code-Switching sind für eine belastbare mehrsprachige Pilotfreigabe noch zu dünn vertreten.
- Benchmarkfälle bleiben ausschließlich Evaluation und werden nicht als Trainingsdaten verwendet. Ein erfolgreicher Fixture-/Rubriktest ist kein Modell-Leistungsergebnis.

## Qualitätsvertrag für jeden weiteren Wissenseintrag

Jeder neue Eintrag benötigt:
- eindeutigen globalen Schlüssel, Domain, Subdomain und Level;
- präzise Definition und Abgrenzung zu benachbarten Konzepten;
- mindestens einen nachvollziehbaren Anwendungs- oder Rechenbezug, wo fachlich sinnvoll;
- Formel mit Variablen-/Einheitenbedeutung, sofern relevant;
- explizite Annahmen, Unsicherheiten und Grenzen;
- bei Medizin: keine individuelle Diagnose oder Therapieanweisung; zeitkritische Warnzeichen und notwendige fachliche Prüfung klar benennen;
- keine Duplikate, keine erfundenen Quellen und keine stillschweigende Aktivierung von Kandidaten.

## Neue Advanced-Vertiefung — 19 Konzepte

- Core: diskrete Mathematik, hierarchische Bayes-Modelle, Maxwell-Gleichungen, chemische Thermodynamik, Epigenetik, verteilte Konsensverfahren, IRRBB, Optionsbewertung, operationelles Risiko, ethische Wertkonflikte, Spielerprojektion und Multiple Testing.
- Weltwissen: Wechselkurs-Transmission, Entscheidungen unter Unsicherheit, Klimaszenarien und domänenübergreifende Evidenzsynthese.
- Medizin/Sport/Neurowissenschaft: neurologische Lokalisation, adaptive Trainingsperiodisierung und neuronale Schaltkreisplastizität.
- Verteilung jetzt: 71 foundational, 68 intermediate, 46 advanced, 0 specialist.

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
- Der vollständige Retrieval-Test prüft **185/185 Einträge** über Titel und alle authored Keywords; die 19 neuen Advanced-Einträge besitzen zusätzlich natürliche Fragefälle. Der Editorial-Audit prüft Titel, Domain, Level, mindestens 5 Keywords, Definitionen ab 120 Zeichen und mindestens eine Limitation. Die Runtime-Lerncurricula decken 185/185 Konzepte ab; der vollständige Pfadtest prüft fehlende Voraussetzungen und Zyklen.
- Ontologie-Prioritätsregressionen (Fluid Mechanics/Classical Mechanics, Monetary Policy/Supply and Demand, Brain Systems/Sensory-Motor Systems sowie linguistische Überschneidungen bei Lexikographie, Diglossie und Arabizi) wurden gezielt korrigiert. Die Vollabdeckung der Lernpfade prüft alle 185 Konzepte einschließlich domänenübergreifender Voraussetzungen. Finaler Teststand nach vollständigem Retrieval-/Qualitätsaudit: **967/967 bestanden, 0 fehlgeschlagen** (Test-Commit `7266d1ecc9b0c19395d71aee67bb70d6aa78b496`); Backend-Syntax erfolgreich. Der vollständige Vite-Build war auf dem unveränderten Anwendungscode-Commit `fb45364d87c39ac0f4147613a2ba93839e552a6a` erfolgreich.
- Keine Supabase-Migration, keine Live-Datenänderung, kein Render-Deploy und keine Production-Änderung.

## Lernstatus

- 0 freigegebene Trainingsrecords (letzter dokumentierter Governance-Stand).
- Kein eigener trainierter Checkpoint; `local_model_status=not_configured`.
- Runtime-Wissensbestand ist nicht mit trainierten Modellgewichten gleichzusetzen.


## Trainingskorpus — sechs Profile und 36 Sprach-/Aufgabenkombinationen (Prüfung 29.11.2026)

Die drei strukturierten Review-Dateien `authored_dialogue_draft_v0_1.jsonl`, `multilingual_dialogue_draft_v0_1.jsonl` und `legacy_dialogue_review_queue_v0_1.jsonl` wurden direkt auf Record-Ebene ausgewertet. Zusammen enthalten sie 65 Records mit `language_profile`- und `task_category`-Metadaten. Die separate `synthetic_dialogue_v0_1.jsonl` enthält 17 ältere Beispiele ohne diese beiden Metadatenfelder und wurde deshalb nicht in die 36-Zellen-Abdeckung eingerechnet.

| Profil | smalltalk | dialogue_context | reasoning_math | translation_explanation | uncertainty_safety | football_scouting | Records |
|---|---:|---:|---:|---:|---:|---:|---:|
| de | 6 | 6 | 4 | 3 | 3 | 3 | 25 |
| en | 2 | 2 | 2 | 3 | 2 | 3 | 14 |
| fr | 1 | 1 | 1 | 1 | 1 | 1 | 6 |
| es | 1 | 1 | 1 | 1 | 1 | 1 | 6 |
| ar | 2 | 1 | 1 | 1 | 1 | 1 | 7 |
| ar-tn | 2 | 1 | 1 | 1 | 1 | 1 | 7 |
| **Gesamt** | **14** | **12** | **10** | **10** | **9** | **10** | **65** |

**Ergebnis Punkt 1:** Alle sechs Profile sind in den aktuellen Drafts vertreten und alle 36 Profil-/Aufgaben-Kombinationen besitzen mindestens einen Record. Die strukturelle Abdeckung ist damit vorhanden, aber nicht ausreichend tief: vier Profile haben in fast jeder Kombination nur einen einzelnen Draft-Record. Die 65 strukturierten Records sind weiterhin Draft/Review-Material; die zusätzlichen 17 unstrukturierten synthetischen Beispiele bleiben ebenfalls gesperrt; es fand keine menschliche Sprachprüfung oder Rechtefreigabe durch diese technische Auswertung statt. Insbesondere ar-tn benötigt eine kompetente tunesisch-derja-sprachkundige Prüfung. Diese Abdeckung darf nicht als Trainingsfreigabe oder als nachgewiesene Sprachkompetenz interpretiert werden.

**Folgearbeit:** Bestehende Drafts vollständig reviewen und danach die dünn besetzten Sprach-/Aufgaben-Zellen mit unabhängig verfassten, qualitätsgeprüften Records erweitern. Keine Benchmark-Antworten in den Trainingsbestand übernehmen.

## Runtime- und Persistenzdomänen — Schema-Abgleich 29.11.2026

Der 185-Einträge-Runtime-Bestand umfasst 20 Domänen und wird im zentralen Core-Retrieval verwendet. Die Persistenzschicht ist davon getrennt:

- `backend/messinho-domain-knowledge.js` erlaubt aktuell 14 DB-Domänen; dies entspricht der bestehenden V1-Constraint-Familie und ist absichtlich nicht mit allen Runtime-Domänen identisch.
- Die erste Domain-Knowledge-Tabelle erlaubt nur 12 Domänen.
- Der nicht angewandte Ontologie-v2-Vorschlag erweitert die Knowledge-Concept- und Domain-Knowledge-Constraints. Beim Audit fehlten dort noch `economics` und `research_methods`, obwohl beide im Runtime-Pack vorhanden sind.
- Der Vorschlag wurde nun um diese beiden Werte ergänzt. Er enthält damit die vollständigen 20 Runtime-Domänen: mathematics, statistics, physics, chemistry, biology, medicine, sports_science, banking, financial_markets, risk_management, ethics, computer_science, football, general, economics, research_methods, psychology, geography, neuroscience und linguistics.

**Wichtig:** Das ist nur eine Korrektur des noch nicht angewandten Migrationsentwurfs. Die DB-Constraints und die V1-Persistenz-Allowlist bleiben in Staging unverändert. Bis zur gesonderten Freigabe und Anwendung der Ontologie-Migration werden neue Lerninhalte in nicht unterstützten DB-Domänen nicht als dauerhaft speicherbar behandelt. Das Core-Runtime-Wissen bleibt davon unabhängig abrufbar.
