# MESSINHO — Release Gate Packet
Stand: 29.11.2026
Branch: `feature/messinho-conversation-engine`
Geltungsbereich: ausschließlich myScoutingDatabase / MESSINHO Staging

## Zweck und verbindliche Entscheidung

Dieses Paket macht die noch offenen externen Freigaben und Abnahmen konkret ausführbar. Es ist ein Arbeits- und Nachweisformular, keine erteilte Freigabe. Leere Felder bleiben leer, bis die zuständige Person tatsächlich geprüft und unterschrieben bzw. einen überprüfbaren Referenznachweis geliefert hat.

**Trainings- und Pilot-Gate bleibt geschlossen.** Keine Umdeklaration von `pending_review`, keine fingierten Reviewer, keine erfundenen Quellenrechte, kein Training auf Drafts, privaten Daten oder ungeprüften Webdaten.

## A. Sprachreview — 65 bestehende Records

### Prüfbestand

| Datei | Records | Profil(e) | Status |
|---|---:|---|---|
| `authored_dialogue_draft_v0_1.jsonl` | 24 | de 11, en 13 | pending_review |
| `multilingual_dialogue_draft_v0_1.jsonl` | 24 | fr 6, es 6, ar 6, ar-tn 6 | pending_review |
| `legacy_dialogue_review_queue_v0_1.jsonl` | 17 | de/en/ar/ar-tn (Vorschlagsklassifikation) | pending_review |
| **Summe** | **65** | sechs Profile | **0 freigegeben** |

Die 17 Legacy-Records sind eine Review-Kopie des ursprünglichen 17er-Sets und keine zusätzlichen einzigartigen Beispiele. Ihre Sprach-/Aufgabenklassifikation ist ein Vorschlag und muss fachlich bestätigt werden. Die 48 neueren Records decken die 36 Kombinationen aus sechs Profilen und sechs Aufgabenklassen strukturell ab; die fremdsprachigen Zellen sind mit nur einem Record je Zelle sehr dünn.

### Reviewer-Anforderungen und Freigaberegister

| Profil | Mindestkompetenz des Reviewers | Reviewer (echte Person/ID) | Review-Referenz | Status |
|---|---|---|---|---|
| de | Muttersprachlich oder nachweislich C2 Deutsch; Dialog-/Fachprüfung | offen | offen | BLOCKED |
| en | Muttersprachlich oder nachweislich C2 Englisch | offen | offen | BLOCKED |
| fr | Muttersprachlich oder nachweislich C2 Französisch | offen | offen | BLOCKED |
| es | Muttersprachlich oder nachweislich C2 Spanisch | offen | offen | BLOCKED |
| ar | Nachweislich sichere Beherrschung Hocharabisch/MSA, Schrift und Grammatik | offen | offen | BLOCKED |
| ar-tn | Kompetenter tunesischer Derja-Sprecher; allgemeine Arabischkenntnisse allein reichen nicht | offen | offen | BLOCKED |

### Einzelprüfung je Record

Für jeden Record ist im deterministischen Export `messinho_review_queue.py` zu dokumentieren:

- stabile Record-ID, Quelldatei und Zeilennummer;
- semantische Korrektheit, Natürlichkeit, Register, Kontext und TASK-Klassifikation;
- korrekte Mathematik/Übersetzung/Unsicherheitskennzeichnung/Scouting-Aussage, soweit einschlägig;
- keine privaten Nutzer-, Scout- oder Spielerdaten;
- Ergebnis `approved`, `needs_revision` oder `rejected`;
- tatsächlicher Reviewer, Review-Datum, Notiz und überprüfbare Review-Referenz.

**Besondere Prüfung:** ar-tn muss auf echtes tunesisches Derja geprüft werden, inklusive regionaler Natürlichkeit, Arabizi/arabischer Schrift, Code-Switching, Negation, Pronomen und Verbformen. Nicht automatisch in MSA umschreiben.

### Abschlussregel Sprache

Eine Änderung nach Review hebt die Freigabe dieses Records auf. Erst nach allen Korrekturen werden die finalen JSONL-Bytes eingefroren und gehasht. Dann folgen Schema-, Duplikat-, Coverage- und Readiness-Audit. Bis dahin bleibt jeder Record nicht trainierbar.

## B. Quellen-, Rechte- und Datenschutzfreigabe

### Vorläufige Kandidatenentscheidung

| Quelle | vorgesehener Zweck | aktueller Status | notwendiger Nachweis |
|---|---|---|---|
| Amazon MASSIVE | NLU/Intent/Slots | CONDITIONAL | exakte Revision, Lizenz/Notice, PII-Filter, Sprach-/Task-Qualität, source-specific Legal Review |
| Mozilla Common Voice 27.0 | ASR/Transkription getrennt | CONDITIONAL | aktuelle Plattformbedingungen, Daten-/Audio-Provenienz, zulässige Nutzung |
| CTAB Tunisian Arabizi | kleiner Normalisierungs-/Sprachseed | BLOCKED | Record-Level Privacy/Terms/Attribution und native Derja-Prüfung |
| OpenAssistant OASST1 | Dialog-SFT | BLOCKED | Lizenz-Allowlist-Entscheidung, Lizenz-/PII-/Imbalance-Prüfung |
| Tunisian Derja Unified Raw Corpus | Derja | EXCLUDED unter aktueller Policy | keine Nutzung ohne neue ausdrückliche Rechts-/Policy-Entscheidung |
| TEDxTN | Code-Switching | EXCLUDED unter aktueller Policy | NC/ND-Rechte; keine Nutzung ohne separate schriftliche Lizenz |
| FLORES-200 | held-out Evaluation | BLOCKED | separate Lizenzprüfung; niemals in Training mischen |
| Tatoeba | Übersetzungssätze | CONDITIONAL | nur isolierbarer CC0-Teil, Record-Level-Provenienz/Attribution |
| Tunisiya.org | Derja | BLOCKED | schriftliche Erlaubnis für Modelltraining und abgeleitete Gewichte |
| FineWeb2 Tunisian Arabic | Raw-LM-Pretraining | PRIORITÄT, ABER NICHT FREIGEGEBEN | Common Crawl Terms, Source-Site-Rechte/Reservations, Datenbankrechte, PII, native Sprachstichprobe, Attribution |
| Universal Dependencies | Grammatik-/Syntaxaufgaben | PER TREEBANK | jeweilige Treebank-Lizenz, Upstream-Provenienz und Nutzungszweck |

### Erforderlicher Rechte-Nachweis pro Quelle

- exakte Version/Revision und Abrufdatum;
- primäre Lizenz-/Terms-Belege und gesonderte Code-Lizenz;
- Rechteinhaber bzw. verantwortliche Stelle;
- rechtmäßiger Zugriff und Prüfung einschlägiger Rechtevorbehalte (insbesondere DSM-Richtlinie Art. 4, soweit einschlägig);
- Datenbank-/Urheberrechte, Plattformbedingungen, Drittmaterial, Attribution;
- Datenschutz-/PII-/sensible Inhalte und Lösch-/Ausschlussregeln;
- Zweck und Umfang: Tokenizer-Fit, Pretraining, SFT, Evaluation, abgeleitete Gewichte und geplante Verteilung;
- tatsächliche Freigabe durch zuständige Rechte-/Datenschutzstelle mit Name/ID, Datum und Belegreferenz.

**Wichtig:** Lizenz-Allowlist-Kompatibilität ist keine rechtliche Freigabe. Öffentliche Abrufbarkeit, Dataset Cards und KI-Vorprüfungen reichen nicht. Bei ungeklärten Punkten bleibt die Quelle gesperrt. Kein Scraping und kein Bulk-Download als Ersatz für Freigabe.

### Rechte-Freigaberegister

| Quelle/Version | Rechteprüfer | Datenschutzprüfer | Freigabeumfang | Belegreferenz | Entscheidung |
|---|---|---|---|---|---|
| Projekt-eigene 65 Draft-Records | offen | offen | Training + abgeleitete Gewichte ausdrücklich klären | offen | BLOCKED |
| Amazon MASSIVE, exakte Revision offen | offen | offen | NLU only | offen | BLOCKED |
| FineWeb2 Tunisian Arabic, exakte Revision offen | offen | offen | Pretraining + derived weights | offen | BLOCKED |
| Weitere Quellen | offen | offen | einzeln festlegen | offen | BLOCKED |

## C. Korpus-Mindestanforderungen

Aktueller dokumentierter Bestand: 65 Records / ca. 2.576 Whitespace-Tokens, keine menschlich freigegebenen Records, kein finaler Korpus-Hash.

Pilot-Planungsziel: mindestens 5.000.000 geschätzte Whitespace-Tokens. Das ist keine Qualitätsgarantie und ersetzt nicht die Prüfung der sechs Sprachprofile und 36 Aufgaben-Zellen. Der endgültige Umfang muss nach tatsächlichem Tokenizer-Fit und unabhängigem Evaluationsergebnis neu beurteilt werden.

Freigabekriterien:
1. nur rechtmäßig freigegebene Quellen;
2. Record-Level-Sprach-/Inhaltsreview;
3. Privacy/PII-Gate bestanden;
4. alle sechs Profile und 36 Sprach-/Aufgaben-Kombinationen mit ausreichender Tiefe;
5. Quellenprovenienz, Split-Integrität, Deduplication und Attributionsdaten;
6. dokumentierte Trainings-/Validierungs-/Testtrennung;
7. finale SHA-256-Hashes und versioniertes Manifest;
8. Readiness-Audit mit `--require-trainable` erfolgreich.

Benchmark- und Testantworten bleiben Evaluation-only und werden nicht in den Trainingskorpus übernommen.

## D. Eigener Tokenizer und Modell-Checkpoint

Nach erfolgreichem Korpus-Freeze, nicht davor:

1. eigenen Byte-BPE-Tokenizer deterministisch auf dem freigegebenen Train-Split fitten;
2. Tokenizer-Artefakt, Vokabular, Merge-Regeln, Trainingsdatenhash und Build-Version erzeugen;
3. unabhängige Unicode-/Mehrsprachigkeits-/Roundtrip-Tests ausführen;
4. eigenes Modell ausschließlich aus eigener Initialisierung trainieren;
5. Trainingslauf mit Seed, Datenhash, Konfiguration, Loss-Kurven, Validation, Ressourcen- und Laufzeitprotokoll dokumentieren;
6. Early-Stopping/Overfit-/Leakage-Prüfung und Modellqualitäts-Gates bestehen;
7. Checkpoint atomar speichern und SHA-256/Manifest/Tokenizer-Paarung verifizieren;
8. Artefakt außerhalb des Git-Repositories sicher bereitstellen und im Staging read-only verifizieren.

Kein OpenAI-/Hosted-Model-/Fremdmodell-Fallback. Ein zufällig initialisierter Mini-Checkpoint oder ein grüner Unit-Test ist kein trainiertes Sprachmodell.

## E. Authentifizierter Staging-Chat

Voraussetzung ist eine bereits existierende, ausdrücklich autorisierte Sitzung. Keine neuen Testkonten, Testtokens oder simulierten Sessions erzeugen. Keine Zugangsdaten in Git, Tickets oder Dokumentation ablegen.

Testsequenz nach Bereitstellung des freigegebenen Modellpaares:
1. bereits autorisierte Sitzung authentifizieren;
2. Conversation owner-scope und Rollenprüfung verifizieren;
3. Chat-Request ausführen und echte lokale Modellgenerierung nachweisen;
4. User-/Assistant-Nachrichtenverknüpfung, Zeitstempel und Kontextfortsetzung prüfen;
5. Zugriffstrennung zwischen Benutzern/Rollen verifizieren;
6. Logs auf versehentliche Prompt-/PII-/Secret-Ausgabe prüfen;
7. Provider-unabhängigkeit und fehlenden Fallback nachweisen.

Derzeit ist `local_model_status=not_configured`; deshalb kann eine vorhandene Sitzung aktuell keine echte Modellantwort erzeugen. Auth-Route-Tests mit lokalen Test-Doubles ersetzen keinen Live-Session-Test.

## F. Echter 100-Fälle-Modelltest

Nach Checkpoint-Bereitstellung:
- exakt 100 Fälle aus `dialogue_task_benchmark_v2.jsonl`;
- Referenzantworten und Rubriken dürfen nicht im Modellprompt erscheinen;
- tatsächliche Modellantwort je Fall mit Modell-/Tokenizer-/Checkpoint-Hash protokollieren;
- Ergebnis nach Dimension, Sprache und Schwierigkeit auswerten;
- keine nachträgliche Auswahl günstiger Fälle;
- unabhängige, möglichst verblindete menschliche Bewertung;
- Fehlerklassen, Unsicherheit, Mehrdeutigkeit und Regressionen dokumentieren;
- Mindestschwellen vor Testlauf festlegen, nicht nachträglich passend machen.

Die aktuelle Verteilung (de 66, en 17, fr 7, ar 4, ar-tn 3, de-en 3) ist stark deutschlastig. Ergebnisse müssen diese Einschränkung explizit ausweisen; bei Bedarf ist vor Pilotfreigabe ein sprachlich ausgewogener Benchmark erforderlich.

## G. Visuelle iPhone-Abnahme

Die CSS-Korrektur ist auf Staging ausgerollt; echte Geräteabnahme fehlt. Die Abnahme muss auf dem tatsächlichen iPhone des Nutzers in Safari bzw. der genutzten App-WebView stattfinden.

Checkliste:
- Login, Navigation und Chat öffnen/schließen;
- Hoch-/Querformat und dynamische Browserleisten testen;
- Chat-Karte bleibt innerhalb des Viewports, keine springende Seitengröße;
- Nachrichtenliste scrollt bis zur neuesten Nachricht;
- Composer bleibt erreichbar, Tastatur verdeckt Eingabe/Senden nicht;
- lange Antworten, Code-/Listeninhalt und mehrere Nachrichten testen;
- Sidebar/Overlay schließt korrekt, keine horizontalen Überläufe;
- Abmeldung und erneuter Login funktionieren;
- Screenshot/Video und iPhone-Modell, iOS-Version, Browser/WebView-Version, Datum dokumentieren;
- Ergebnis je Punkt: PASS/FAIL, reproduzierbare Schritte und ggf. Screenshot-Referenz.

Ohne tatsächliche Sichtprüfung auf dem Gerät bleibt die visuelle Abnahme offen.

## H. Pilot-Freigabe — finale Unterschriften

| Gate | verantwortliche Person | Nachweis/Referenz | Status |
|---|---|---|---|
| Sprachreview alle Records | Sprachreview-Leitung | Review-Export + Record-Referenzen | BLOCKED |
| Quellen-/Rechtefreigaben | zuständige Rechte-/Legal-Stelle | Quellenbezogene schriftliche Belege | BLOCKED |
| Datenschutzfreigabe | zuständige Datenschutzstelle | dokumentierte Prüfung | BLOCKED |
| Korpus-Hash-Freeze | Data Steward | Manifest + SHA-256 | BLOCKED |
| Tokenizer-Fit | ML-Verantwortlicher | Artefakt + Datenhash + Tests | BLOCKED |
| Modelltraining/Checkpoint | ML-Verantwortlicher | Trainingslauf + Checkpoint-Hash | BLOCKED |
| Authentifizierter Staging-Chat | autorisierter Tester | Live-Testprotokoll | BLOCKED |
| 100-Fälle-Evaluation | unabhängige Evaluation | Rohantworten + Blindreview | BLOCKED |
| iPhone-Abnahme | Nutzer/Abnahmeverantwortlicher | Geräteprotokoll + Medienreferenz | BLOCKED |
| Pilotfreigabe | Projektverantwortlicher | vollständige Gate-Nachweise | BLOCKED |

## Ausführbare nächste Schritte

1. Sprachreviewer für de/en/fr/es/ar/ar-tn benennen und die 65-Record-CSV mit `messinho_review_queue.py` exportieren.
2. Rechte-/Datenschutzverantwortliche benennen; zuerst projekt-eigene Drafts und dann Amazon MASSIVE/FineWeb2 anhand exakter Revisionen prüfen.
3. Nur nach dokumentierter Freigabe Korpus vervollständigen und mindestens 5M Whitespace-Tokens anstreben.
4. Readiness-Audit, Tokenizer-Fit und eigenes Training durchführen.
5. Checkpoint sicher bereitstellen; erst danach authentifizierten Chat und 100-Fälle-Test ausführen.
6. iPhone-Geräteabnahme durchführen und vollständige Pilotfreigabe dokumentieren.

**Keine Freigabe wird durch das Erstellen dieses Dokuments erteilt. Production bleibt unangetastet.**
