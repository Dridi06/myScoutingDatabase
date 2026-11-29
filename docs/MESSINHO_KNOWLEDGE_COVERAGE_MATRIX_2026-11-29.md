# MESSINHO — Knowledge Coverage Matrix
Stand: 29.11.2026
Branch: `feature/messinho-conversation-engine`

## Verifizierter Runtime-Bestand

Die drei bestehenden First-Party-Wissenspacks werden gemeinsam in `backend/messinho-core-knowledge.js` zu einem Runtime-Paket geladen. Die Zahlen beziehen sich auf die Einträge, die im Code definiert und in dieses Runtime-Paket aufgenommen werden; sie sind kein Nachweis einer Live-Supabase-Zeilenanzahl.

| Pack | Einträge |
|---|---:|
| Core Knowledge | 54 |
| General World Knowledge | 60 |
| Medical & Sports Science | 44 |
| **Gesamt** | **158** |

| Wissensstufe | Einträge |
|---|---:|
| Foundational | 68 |
| Intermediate | 68 |
| Advanced | 22 |
| Specialist | 0 |
| **Gesamt** | **158** |

- 20 der 20 Ontologie-Domains besitzen mindestens einen aktiven Runtime-Eintrag.
- Linguistics besitzt 19 eindeutige kuratierte Einträge: 6 foundational, 8 intermediate und 5 advanced. Die sprachspezifischen Curricula in der bestehenden Language-Knowledge-Datenbank bleiben davon getrennt.
- Alle 158 Schlüssel sind global eindeutig.
- Die 25 technischen Kandidatenkonzepte bleiben außerhalb des aktiven Wissensbestands und werden durch Klassifikation nicht aktiviert.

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
| Banking | 1 | 2 | 0 | 0 | 3 |
| Financial Markets | 1 | 2 | 0 | 0 | 3 |
| Risk Management | 1 | 2 | 0 | 0 | 3 |
| Ethics | 1 | 2 | 0 | 0 | 3 |
| Computer Science | 2 | 3 | 1 | 0 | 6 |
| Football | 1 | 1 | 0 | 0 | 2 |
| General | 1 | 0 | 0 | 0 | 1 |
| Economics | 5 | 4 | 2 | 0 | 11 |
| Research Methods | 3 | 3 | 2 | 0 | 8 |
| Psychology | 4 | 4 | 1 | 0 | 9 |
| Geography | 4 | 3 | 1 | 0 | 8 |
| Neuroscience | 0 | 2 | 1 | 0 | 3 |
| Linguistics | 6 | 8 | 5 | 0 | 19 |
| **Gesamt** | **68** | **68** | **22** | **0** | **158** |

## Fachliche Lücken mit höchster Priorität

1. **Neurowissenschaften:** 3 Einträge; Grundlagen und Lernprogression zu Neuroanatomie, Netzwerken, Sensorik, Motorik, Gedächtnis und autonomem Nervensystem fehlen weiterhin.
2. **Banking/Finanzmärkte/Risikomanagement/Ethik/Fußball:** Advanced-Tiefe fehlt; Specialist-Einträge fehlen in allen 20 Domains.
3. **Medizin/Neurologie/Orthopädie:** gute Breite, aber noch keine Specialist-Tiefe; anatomische Lokalisation, Differenzialdiagnostik, Evidenzbewertung und klinische Grenzen müssen sorgfältig getrennt werden.
4. **Sportwissenschaft:** Trainingsphysiologie, Biomechanik, Belastungssteuerung und Leistungsdiagnostik von Intermediate auf Advanced ausbauen.
5. **Mathematik/Statistik/Forschungsmethoden:** Optimierung, Inferenz, kausale Identifikation, Prognosevalidierung und Unsicherheitsquantifizierung vertiefen.
6. **Computer Science:** Advanced-Tiefe in Algorithmen, Netzwerken, Betriebssystemen, Sicherheit, verteilten Systemen und NLP verbreitern.
7. **Chemie/Physik/Biologie/Geographie/Psychologie/Wirtschaft:** fachliche Tiefe und nachvollziehbare Anwendungsfälle weiter ausbauen.

## Qualitätsvertrag für jeden weiteren Wissenseintrag

Jeder neue Eintrag benötigt:
- eindeutigen globalen Schlüssel, Domain, Subdomain und Level;
- präzise Definition und Abgrenzung zu benachbarten Konzepten;
- mindestens einen nachvollziehbaren Anwendungs- oder Rechenbezug, wo fachlich sinnvoll;
- Formel mit Variablen-/Einheitenbedeutung, sofern relevant;
- explizite Annahmen, Unsicherheiten und Grenzen;
- bei Medizin: keine individuelle Diagnose oder Therapieanweisung; zeitkritische Warnzeichen und notwendige fachliche Prüfung klar benennen;
- keine Duplikate, keine erfundenen Quellen und keine stillschweigende Aktivierung von Kandidaten.

## Nächste Arbeitsreihenfolge

1. Neurowissenschaftliche Grundlagen ergänzen und mit bestehenden Medizin-Einträgen verknüpfen.
2. Medizin/Neurologie/Orthopädie und Sportwissenschaft fachlich auf Advanced-Niveau vertiefen.
3. Mathematik, Statistik, Informatik, Naturwissenschaften und Forschungsmethoden systematisch erweitern.
4. Banking, Finanzmärkte, Risikomanagement, Ethik und Fußball auf Advanced-Niveau bringen.
5. Erst nach fachlicher Review Specialist-Level aufnehmen.
6. Anschließend den vorhandenen Knowledge Graph/Learning Path mit dem vervollständigten Bestand verbinden und Lernpfade auf Vollständigkeit, Voraussetzungen und Zyklen prüfen.
7. Erst danach Trainingskorpus, Rechtefreigabe, Tokenizer-Fit, eigenes Training und Benchmark-Abschluss durchführen.

## Technische Verifikation

- Ontologie-Mapping ist Metadatenklassifikation und keine automatische Datenbankaktivierung.
- `getMessinhoCoreKnowledgeManifest()` berichtet den tatsächlich kombinierten Runtime-Bestand einschließlich Pack-spezifischer Zähler und vorhandener Levels.
- Die Regressionstests prüfen Gesamtzahl, Levelverteilung, globale Schlüssel-Eindeutigkeit und Domain-/Subdomain-Zuordnung.
- Retrieval-Coverage prüft jeden Runtime-Eintrag anhand seines Titels im Top-10-Suchergebnis; das misst Abrufbarkeit, nicht fachliche Antwortkorrektheit.
- Die 19 Linguistik-Konzepte werden zusätzlich über natürlich formulierte Fragen geprüft.
- Der Teststand wird nach dem aktuellen Commit in GitHub Actions neu verifiziert; ältere CI-Zahlen gelten nicht automatisch für diesen Stand.
- Keine Supabase-Migration, keine Live-Datenänderung, kein Render-Deploy und keine Production-Änderung.
