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
| Intermediate | 69 |
| Advanced | 21 |
| Specialist | 0 |
| **Gesamt** | **139** |

- 20 der 20 Ontologie-Domains besitzen derzeit mindestens einen aktiven Runtime-Eintrag.
- Linguistics besitzt 19 eindeutige kuratierte Einträge im fachlichen Runtime-Paket; die sprachspezifischen Curricula in der bestehenden Language-Knowledge-Datenbank bleiben davon getrennt.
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
| Linguistics | 6 | 9 | 4 | 0 | 19 |
| **Gesamt** | **68** | **69** | **21** | **0** | **158** |

## Fachliche Lücken mit höchster Priorität

1. **Linguistics:** 19 Einträge decken Phonetik, Phonologie, Morphologie, Syntax, Semantik, Pragmatik, Lexikographie, Korpusmethoden, Spracherwerb, Mehrsprachigkeit, arabische Diglossie, Arabizi, arabische Morphosyntax, Sprachtransfer, Kompetenz-Evaluation sowie ergänzende Vertiefungen zu Sprachtypologie und Korpusmethoden ab.
2. **Neurowissenschaften:** Grundlagen fehlen als eigener Runtime-Eintrag; bestehende Intermediate-/Advanced-Einträge brauchen systematische Grundlagen und Vertiefung zu Neuroanatomie, Netzwerken, Sensorik, Motorik, Gedächtnis und autonomem Nervensystem.
3. **Medizin/Neurologie/Orthopädie:** gute Breite, aber noch keine Specialist-Tiefe; anatomische Lokalisation, Differentialdiagnostik, Evidenzbewertung und klinische Grenzen müssen sorgfältig getrennt werden.
4. **Sportwissenschaft:** Trainingsphysiologie, Biomechanik, Belastungssteuerung und Leistungsdiagnostik von Intermediate auf Advanced ausbauen.
5. **Mathematik/Statistik/Forschungsmethoden:** Optimierung, Inferenz, kausale Identifikation, Prognosevalidierung und Unsicherheitsquantifizierung vertiefen.
6. **Banking/Finanzmärkte/Risikomanagement/Ethik/Fußball:** Advanced- und Specialist-Einträge fehlen vollständig.
7. **Chemie/Physik/Biologie/Geographie/Psychologie/Informatik/Wirtschaft:** Advanced-Tiefe ausbauen und gezielte Specialist-Pakete nur dort beginnen, wo Grundlagen und Evaluationsfälle vorhanden sind.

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

1. Linguistics-Knowledge-Pack erstellen und mit den vorhandenen Sprachprofilen, Grammatik-/Semantikmodulen und sechs Sprachen abgleichen.
2. Neurowissenschaftliche Grundlagen ergänzen und mit bestehenden Medizin-Einträgen verknüpfen.
3. Medizin/Neurologie/Orthopädie und Sportwissenschaft fachlich auf Advanced-Niveau vertiefen.
4. Mathematik, Statistik, Informatik, Naturwissenschaften und Forschungsmethoden systematisch erweitern.
5. Banking, Finanzmärkte, Risikomanagement, Ethik und Fußball auf Advanced-Niveau bringen.
6. Erst nach fachlicher Review Specialist-Level aufnehmen.
7. Anschließend den vorhandenen Knowledge Graph/Learning Path mit dem vervollständigten Bestand verbinden und Lernpfade auf Vollständigkeit, Voraussetzungen und Zyklen prüfen.
8. Erst danach Trainingskorpus, Rechtefreigabe, Tokenizer-Fit, eigenes Training und Benchmark-Abschluss durchführen.

## Technische Verifikation

- Ontologie-Mapping ist Metadatenklassifikation und keine automatische Datenbankaktivierung.
- `getMessinhoCoreKnowledgeManifest()` berichtet den tatsächlich kombinierten Runtime-Bestand einschließlich Pack-spezifischer Zähler und vorhandener Levels.
- Die Regressionstests prüfen Gesamtzahl, Levelverteilung, globale Schlüssel-Eindeutigkeit und Domain-/Subdomain-Zuordnung.
- Zum Erstellungszeitpunkt: MESSINHO Node Tests 946/946 bestanden; Backend-Syntax und Staging Branch CI erfolgreich auf dem Branch-HEAD `1c4a9b18f6e268fc4fd74f6c0114fc7fbdd4205c`.
- Isolated Engineering Sandbox war noch pending und wird nicht als bestanden gewertet.
- Keine Supabase-Migration, keine Live-Datenänderung, kein Render-Deploy und keine Production-Änderung.

## Zusätzliche Runtime-Retrieval-Verifikation

Auf Code-HEAD `47a92005581d88d1c2edbaeebef9880c549ba64a` wurde ein eigener Retrieval-Regressionstest ergänzt. Er prüft, dass neue und vorhandene Wissenseinträge über natürlich formulierte Fragen aus allen drei Packs tatsächlich gefunden werden, nicht nur in Arrays oder der Ontologie existieren.

Geprüfte Themen umfassen Stromkreise, Reaktionskinetik, Populationsgenetik, Zeitreihen-Backtesting, Neuroplastizität, Meniskusbiomechanik, Sehnen-Mechanotransduktion, psychometrische Messinvarianz, Inflationserwartungen, Prognosekalibrierung, Transformer-Attention, geldpolitische Transmission und Ökosysteme.

- MESSINHO Node Tests: **947/947 bestanden, 0 fehlgeschlagen** (Run `46259493697`).
- Backend-Syntax: bestanden (Run `46259493726`).
- Staging Branch CI: bestanden (Run `46259493805`).
- Isolated Engineering Sandbox: weiterhin pending; nicht als bestanden werten.
- Retrieval-Tests prüfen die Code-Runtime, nicht die Bereitstellung des neuen Packs auf dem Live-Staging-Service. Es wurde kein Deploy ausgelöst.
