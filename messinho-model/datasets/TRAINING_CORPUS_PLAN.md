# MESSINHO – eigener Sprachmodell-Trainingskorpus

Stand: 2026-11-28  
Status: Planungsgrundlage, **keine Datenfreigabe und kein Trainingsauftrag**

## 1. Ziel

Ein eigenständiges, von Grund auf trainiertes MESSINHO-Sprachmodell für natürliche Gespräche, mehrsprachiges Verstehen, Dialogkontinuität, Erklärungen, Übersetzungen, logisches Rechnen und anschließend Scouting-Aufgaben.

Das Modell soll nicht nur vorgefertigte Antwortmuster reproduzieren. Dafür braucht es zuerst ein breites Sprachgrundlagen-Corpus und anschließend ein klar getrenntes, qualitativ geprüftes Dialog-/Instruction-Curriculum.

## 2. Sprachabdeckung

Die Profile bleiben getrennt und dürfen bei Training, Evaluation und Fehleranalyse nicht zusammengelegt werden:

| Profil | Sprachumfang | Planungsanteil im ersten ausgewogenen Corpus |
|---|---|---:|
| de | Deutsch, Standard- und Alltagssprache | 20 % |
| en | Englisch, Standard- und Alltagssprache | 20 % |
| fr | Französisch, Standard- und Alltagssprache | 15 % |
| es | Spanisch, Standard- und Alltagssprache | 15 % |
| ar | Hocharabisch / Modern Standard Arabic | 15 % |
| ar-tn | Tunesische Derja, arabische Schrift und Arabizi | 15 % |

Die Anteile sind ein Startvorschlag. Sie müssen anhand von Datenverfügbarkeit, Fehlerquoten und unabhängiger Sprachprüfung angepasst werden. Arabizi-Ziffern, Namen, IDs, Spielstände und Statistiken sind gesondert zu behandeln.

## 3. Aufgabenverteilung im Dialog-/Instruction-Curriculum

| Bereich | Zielanteil |
|---|---:|
| Smalltalk, Begrüßungen, Meinungen, Dank, natürliche Alltagsgespräche | 30 % |
| Gesprächskontext, Mehrturn-Dialoge, Rückfragen, Korrekturen und Themenwechsel | 20 % |
| Logik, Prozentrechnung, Dreisatz, Einheiten und nachvollziehbare Rechenwege | 15 % |
| Übersetzen, Erklären, Korrigieren und Umformulieren | 15 % |
| Unsicherheit, Quellen-/Faktenzurückhaltung und sichere Grenzen | 10 % |
| Fußball-/Scouting-Fachsprache und evidenzgebundene Analyse | 10 % |

Das allgemeine Sprachgrundlagen-Corpus und das Dialog-/Instruction-Curriculum bleiben als getrennte Datenquellen versioniert. Die Verteilung oben gilt für das Dialog-/Instruction-Curriculum, nicht für jedes Token des gesamten Vortrainingskorpus.

## 4. Umfang – Pilotziele, keine Kompetenzgarantie

- **Stufe 0 – Inventar:** vorhandene Drafts erfassen, Rechte-/Sprachreview durchführen und die sechs Sprachprofile × sechs Aufgabenbereiche ausbalancieren. Kein Training.
- **Stufe 1 – 100.000 Tokens:** erster kontrollierter Datenqualitäts-Meilenstein. Prüfen, ob alle 36 Sprach-/Aufgaben-Kombinationen belastbar vertreten sind; kein Modelltraining, solange Rechte oder Review offen sind.
- **Stufe 2 – 500.000 Tokens:** Breite und Vielfalt erhöhen, Near-Duplicate-Quote, Sprachbalance und fachliche Fehler systematisch messen.
- **Stufe 3 – 1 Million Tokens:** erste vollständige Korpus-Readiness- und Split-Prüfung; bei vollständiger Freigabe kann ein kleiner, reproduzierbarer technischer Trainingsversuch geplant werden.
- **Stufe 4 – 5 Millionen Tokens:** Pilotkorpus als erste experimentelle Größenordnung, mit ausgewogener Sprach- und Aufgabenabdeckung. Ein Pilottraining ist nur nach vollständiger Rechte-, Datenschutz-, Qualitäts- und Ressourcenfreigabe zulässig.
- **Stufe 5 – 20 Millionen oder mehr:** erste ernsthafte Baseline, sofern Qualität, Sprachverteilung und Rechenbudget dies tragen.
- **Skalierung:** erst nach unabhängiger Evaluation der Baseline; weitere Daten werden gezielt nach dokumentierten Fehlern ergänzt. Jede Stufe ist ein Prüftor, keine automatische Trainingsfreigabe.

Diese Größenordnungen sind technische Planungswerte, keine wissenschaftlich garantierten Mindestmengen und kein Versprechen, dass ein kleines Transformer-Modell damit bereits frei und zuverlässig sprechen kann. Das Modell muss nach jedem Trainingslauf auf unabhängigen, nicht zum Training verwendeten Daten evaluiert werden.

**Messdefinition für den 5-Millionen-Pilot-Gate:** Der verbindliche Mindestwert wird mit dem tatsächlich gefitteten MESSINHO-Tokenizer über alle Corpus-Dokumente gezählt. Pro Dokument werden die Inhalts-Tokens gezählt; die technischen BOS-/EOS-Rahmentokens werden nicht mitgerechnet. Whitespace-Schätzungen bleiben ausschließlich Inventar-/Vorprüfungswerte und dürfen den exakten Tokenizer-Count weder ersetzen noch als gleichwertig ausgeben. Der Tokenizer wird weiterhin ausschließlich auf dem Trainingssplit gefittet und anschließend für die Zählung von Trainings- und Validierungsdokumenten verwendet.

## 5. Zulässige Datenquellen und Rechte

Priorität:
1. Original von MESSINHO-Projektteam verfasste synthetische Dialoge und Fachbeispiele.
2. Gemeinfreie Texte mit dokumentierter Gemeinfreiheit und Herkunft.
3. CC0- oder andere explizit passende Lizenzen, wenn die konkrete Lizenz die geplante Modellnutzung erlaubt.
4. Eigene, schriftlich lizenzierte oder vertraglich freigegebene Daten.

Nicht automatisch zulässig:
- öffentlich erreichbare Webseiten oder frei lesbare Wörterbücher ohne nachgewiesene Trainingsrechte;
- Chatverläufe, private Nutzerinhalte, Scout-Berichte, Spielerprofile oder Datenbankexporte;
- Daten mit personenbezogenen oder besonderen Kategorien personenbezogener Daten ohne gesonderte Rechts-/Datenschutzprüfung;
- Benchmark-Antworten, die nur für Evaluation erstellt wurden.

Jeder Datensatz braucht Herkunft, Lizenz, Lizenzbeleg, Hash, Versionsnummer, Sprache, Umfang, Datenschutzstatus und Freigabe. Der bestehende Manifest-Gate bleibt verbindlich. `pending` bedeutet nicht trainierbar.

## 6. Qualitätssicherung

- Deduplizierung exakt und semantisch; Near-Duplicate-Berichte aufbewahren.
- Train/Validation/Test-Split auf Dokument- bzw. Gesprächsebene vor Tokenizer-Fit; keine Gesprächsteile über Splits verteilen.
- Testdaten und Benchmark v1/v2 strikt vom Training getrennt halten.
- Für jede der sechs Sprachprofile müssen alle sechs Aufgabenbereiche vertreten sein (36 Sprach-/Aufgaben-Kombinationen); fehlende Kombinationen blockieren die Trainingsfreigabe.
- Native-/Fachprüfung für Französisch, Spanisch, Hocharabisch und insbesondere tunesische Derja/Arabizi einplanen.
- Für jede Sprache: Orthografie, Morphologie, Satzbau, Pragmatik, Dialektvarianten, Code-Switching, Verneinung, Modalität und Mehrdeutigkeit abdecken.
- Zahlen, Datumsangaben, Spieler-IDs, Vereinsnamen, Abkürzungen und Fußballstatistiken mit speziellen Regressionstests schützen.
- Lizenz- und Herkunftsnachweise vor Training automatisiert prüfen und vor jedem Trainingslauf erneut hashen.

## 7. Trainingsphasen

1. **Dateninventar:** vorhandene 17 synthetische Dialogbeispiele und weitere projektgeschriebene Inhalte erfassen; keine automatische Übernahme von Benchmarks.
2. **Korpusaufbau:** pro Sprachprofil und Aufgabenbereich unabhängige Beispiele erstellen oder zulässige Quellen erschließen.
3. **Rechteprüfung:** Manifeststatus und Belege vervollständigen; Eigentümer-/Rechtsfreigabe dokumentieren.
4. **Datenprüfung:** Struktur, Sprache, Duplikate, Datenschutz, Lizenz, Verteilung und menschliche Review.
5. **Tokenizer-Fit:** nur auf Trainingssplit; Vokabular und Hash einfrieren.
6. **Erstes Training:** reproduzierbare Konfiguration, feste Seeds, Validation, Checkpoints und vollständige Laufmetadaten.
7. **Evaluation:** Benchmark-Antworten nicht trainieren; Modellantworten blind prüfen, Ergebnisse pro Sprache und Fähigkeit ausweisen.
8. **Freigabe:** nur nach Qualitäts-, Sicherheits-, Lizenz- und Ressourcenprüfung wird ein Checkpoint für den lokalen Worker freigegeben.

## 8. Aktueller Ist-Stand

- Eigenes Decoder-only Transformer-Modell, eigene Byte-BPE-Tokenizer-Implementierung, Training, Evaluation und Checkpoint-Manager sind vorhanden.
- Ein synthetischer Dialogkandidat mit 17 Beispielen existiert; Manifeststatus bleibt `pending`.
- Benchmark v2 mit 100 Fällen ist Evaluation und bleibt vom Trainingskorpus getrennt.
- Kein echter Trainingslauf auf einem freigegebenen Sprachkorpus wurde begonnen.
- Kein produktiver Modell-Checkpoint und keine trainierten Modellgewichte sind freigegeben.
- Der lokale Python-Worker ist mit temporären Zufallsgewichten technisch getestet. Das beweist nur Laden und Inferenz, keine brauchbare Sprachfähigkeit.

## 9. Freigabepunkt

Vor einem echten Trainingslauf müssen Datensatzumfang, Quellen, Lizenzbelege, Manifestfreigabe und Rechenbudget feststehen. Eine technische CI-Freigabe ersetzt keine Datenrechtsfreigabe. Ein zufällig initialisiertes oder auf 17 Beispielen trainiertes Modell darf nicht als fertiges MESSINHO-Sprachmodell eingesetzt oder beworben werden.


## 10. Tatsächliches Draft-Inventar (2026-11-29)

| Datenpaket | Records | Whitespace-Schätzung | Status |
|---|---:|---:|---|
| synthetic_dialogue_v0_1 | 17 | 639 | pending; ältere Records ohne erforderliche Sprach-/Aufgaben-/Review-Metadaten |
| authored_dialogue_draft_v0_1 | 24 | 996 | pending_review; Deutsch/Englisch |
| multilingual_dialogue_draft_v0_1 | 24 | 941 | pending_review; Französisch/Spanisch/Hocharabisch/tunesische Derja |
| **Gesamt** | **65** | **2.576** | **nicht trainierbar** |

Die 48 Records der beiden neueren Review-Queues decken alle 36 Sprachprofil-/Aufgabenkombinationen ab. Ihre 1.937 geschätzten Whitespace-Tokens verteilen sich auf de: 452, en: 544, fr: 261, es: 256, ar: 213 und ar-tn: 211. Die Verteilung nach Aufgabenbereich beträgt smalltalk: 266, dialogue_context: 324, reasoning_math: 284, translation_explanation: 272, uncertainty_safety: 354 und football_scouting: 437.

Die 639 Tokens des 17er-Grundpakets sind nicht nach Sprache/Aufgabe aufgeschlüsselt, weil die erforderlichen Record-Metadaten fehlen. Die Summe 2.576 ist eine Whitespace-Schätzung über die drei Dateien, kein exakter Tokenizer-Count. Alle drei Manifeste bzw. Reviews bleiben pending; diese Inventur ändert weder Status noch Freigaben.


## 11. Legacy dialogue review queue

The 17-record legacy curriculum has been copied to `legacy_dialogue_review_queue_v0_1.jsonl` with proposed language and task metadata. The original file is preserved. Proposed classifications: 14 German, 1 English, 1 Modern Standard Arabic, 1 Tunisian Derja; task counts: 6 smalltalk, 4 dialogue_context, 2 reasoning_math, 2 translation_explanation, 2 football_scouting, 1 uncertainty_safety.

All 17 records remain `pending_review`; reviewer identity/reference are blank and the manifest remains `pending`. The queue is a review aid only, not a rights approval or training source. It lacks French and Spanish and is far below the required 36 language/task coverage matrix. A competent reviewer must confirm language, dialect, translation target-language assignment, task category and answer quality before any approval.
