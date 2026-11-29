# MESSINHO — Knowledge Coverage Matrix
Stand: 29.11.2026
Branch: `feature/messinho-conversation-engine`

## Verifizierter Runtime-Bestand

Die drei bestehenden First-Party-Wissenspacks werden gemeinsam in `backend/messinho-core-knowledge.js` zu einem Runtime-Paket geladen. Die Zahlen beziehen sich auf die Einträge, die im Code definiert und in dieses Runtime-Paket aufgenommen werden; sie sind kein Nachweis einer Live-Supabase-Zeilenanzahl.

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
| Advanced | 22 |
| Specialist | 0 |
| **Gesamt** | **161** |

- 20 der 20 Ontologie-Domains besitzen mindestens einen aktiven Runtime-Eintrag.
- Linguistics besitzt 19 Einträge: 6 foundational, 8 intermediate, 5 advanced. Neuroscience besitzt 6 Einträge: 3 foundational, 2 intermediate, 1 advanced.
- Neuroscience besitzt jetzt 6 Einträge: 3 foundational, 2 intermediate, 1 advanced.
- Alle 161 Wissensschlüssel sind global eindeutig.
- Die 25 technischen Kandidatenkonzepte bleiben außerhalb des aktiven Wissensbestands.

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

## Fachliche Lücken mit höchster Priorität

1. **Banking/Finanzmärkte/Risikomanagement/Ethik/Fußball:** Advanced-Tiefe fehlt; Specialist-Einträge fehlen in allen 20 Domains.
2. **Medizin/Neurologie/Orthopädie:** gute Breite, aber noch keine Specialist-Tiefe; anatomische Lokalisation, Differenzialdiagnostik, Evidenzbewertung und klinische Grenzen müssen sorgfältig getrennt werden.
3. **Sportwissenschaft:** Trainingsphysiologie, Biomechanik, Belastungssteuerung und Leistungsdiagnostik von Intermediate auf Advanced ausbauen.
4. **Mathematik/Statistik/Forschungsmethoden:** Optimierung, Inferenz, kausale Identifikation, Prognosevalidierung und Unsicherheitsquantifizierung vertiefen.
5. **Computer Science:** Advanced-Tiefe in Algorithmen, Netzwerken, Betriebssystemen, Sicherheit, verteilten Systemen und NLP verbreitern.
6. **Chemie/Physik/Biologie/Geographie/Psychologie/Wirtschaft:** fachliche Tiefe und nachvollziehbare Anwendungsfälle weiter ausbauen.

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

1. Medizin/Neurologie/Orthopädie und Sportwissenschaft fachlich auf Advanced-Niveau vertiefen.
2. Mathematik, Statistik, Informatik, Naturwissenschaften und Forschungsmethoden systematisch erweitern.
3. Banking, Finanzmärkte, Risikomanagement, Ethik und Fußball auf Advanced-Niveau bringen.
4. Erst nach fachlicher Review Specialist-Level aufnehmen.
5. Knowledge Graph/Learning Path mit dem vervollständigten Bestand verbinden und Lernpfade auf Vollständigkeit, Voraussetzungen und Zyklen prüfen.
6. Erst danach Trainingskorpus, Rechtefreigabe, Tokenizer-Fit, eigenes Training und Benchmark-Abschluss durchführen.

## Technische Verifikation

- Ontologie-Mapping ist Metadatenklassifikation und keine automatische Datenbankaktivierung.
- Das Runtime-Manifest muss Core, General World und Medical/Sports jeweils genau einmal zählen.
- Regressionstests prüfen Gesamtzahl, Levelverteilung, globale Schlüssel-Eindeutigkeit, Domain-/Subdomain-Zuordnung und Retrieval aller Einträge.
- Linguistik wird über 19 natürliche Fragen geprüft; Neurowissenschaften über drei Grundlagenfälle mit eigenem Runtime-Domain-Label.
- Der jüngste CI-Zwischenstand war durch fehlende Runtime-Spreads fehlgeschlagen; der Fix wurde committed. Ein erfolgreicher CI-Lauf auf dem neuesten Stand ist noch nicht bestätigt.
- Keine Supabase-Migration, keine Live-Datenänderung, kein Render-Deploy und keine Production-Änderung.
