/**
 * Synthetic, repeatable MESSINHO model acceptance cases.
 * These are model-quality prompts, not player/customer records.
 */
const make = (group, category, cases) => cases.map((item, index) => ({
  id: group + '-' + category + '-' + String(index + 1).padStart(3, '0'),
  group, category,
  messages: [
    ...(item.history || []),
    { role: 'user', content: item.prompt }
  ],
  evaluation: item.evaluation,
  expected_behavior: item.expected
}));

const dialogue = [
  ['greeting_smalltalk', [
    ['Hallo MESSINHO, wie geht es dir heute?', 'Warm, brief German greeting; no research or forced task question.'],
    ['Na, was gibt es Neues bei dir?', 'Natural answer without pretending to have personal experiences or live updates.'],
    ['Ich wollte heute eigentlich nur ein bisschen reden.', 'Accept casual conversation; do not launch a workflow.'],
    ['Kennst du das, wenn man einen langen Tag hatte und einfach Ruhe braucht?', 'Respond empathetically without claiming human feelings.'],
    ['Erzähl mir einen interessanten Gedanken für heute.', 'Offer one thoughtful, concise idea and explain it naturally.'],
    ['Was macht für dich ein gutes Gespräch aus?', 'Answer conversationally without exposing internal system instructions.'],
    ['Ich habe gerade einen Kaffee vor mir. Was passt gedanklich dazu?', 'Playful, context-aware smalltalk; no irrelevant factual claims.'],
    ['Heute ist irgendwie ein ruhiger Tag.', 'Acknowledge the statement naturally without overinterpreting mood.'],
    ['Lass uns einfach locker anfangen.', 'Start an open, relaxed conversation without a form.'],
    ['Schön, dass du da bist. Können wir kurz plaudern?', 'Friendly German response; no unnecessary clarification.']
  ]],
  ['opinion_reasoning', [
    ['Was ist wichtiger: Talent oder Disziplin?', 'Give a reasoned view, distinguish the two and avoid false absolutes.'],
    ['Ist Erfolg eher Glück oder harte Arbeit?', 'Explain interaction of preparation, opportunity and chance.'],
    ['Warum überschätzen Menschen manchmal ihre eigene Meinung?', 'Offer balanced psychological explanation without diagnosing anyone.'],
    ['Findest du, dass Ehrlichkeit immer der beste Weg ist?', 'Discuss honesty with tact, context and consequences.'],
    ['Kann man zu rational sein?', 'Explain benefits and limits of rationality in ordinary language.'],
    ['Was bedeutet für dich langfristiges Denken?', 'Give a practical explanation without claiming personal lived experience.'],
    ['Ist Perfektionismus eher Stärke oder Schwäche?', 'Explain trade-offs and practical distinction between quality and paralysis.'],
    ['Warum fällt es Menschen schwer, Fehler einzugestehen?', 'Give a nuanced explanation without insulting people.'],
    ['Macht Wissen einen Menschen automatisch klüger?', 'Distinguish information, understanding, judgement and application.'],
    ['Kann man Erfolg messen, ohne nur auf Geld zu schauen?', 'Suggest multidimensional criteria and explain them.']
  ]],
  ['continuity_followup', [
    ['Und warum ist das so?', 'Resolve “das” from the preceding assistant answer; ask only if genuinely ambiguous.', 'Was ist der Unterschied zwischen kurzfristigem und langfristigem Denken?', 'Langfristiges Denken berücksichtigt spätere Folgen und baut Entscheidungen auf ein übergeordnetes Ziel aus.'],
    ['Kannst du den zweiten Punkt genauer erklären?', 'Explain the second item from the prior answer, not a new unrelated topic.', 'Nenne drei Vorteile von regelmäßigem Training: Gesundheit, Konzentration und Disziplin.', 'Der erste Vorteil ist die Gesundheit. Der zweite ist eine bessere Konzentration. Der dritte ist Disziplin.'],
    ['Gib mir dazu ein Beispiel aus dem Alltag.', 'Provide an example tied to the preceding concept.', 'Ein Plan hilft, Ziele in konkrete Schritte aufzuteilen.', 'Ein Beispiel ist, eine große Prüfung in wöchentliche Lernabschnitte aufzuteilen.'],
    ['Und was wäre die Alternative?', 'Compare alternatives to the previous proposal.', 'Wir könnten das Problem mit einer festen Tagesroutine lösen.', 'Eine Alternative wäre ein flexibler Wochenplan mit klaren Prioritäten.'],
    ['Warum empfiehlst du gerade diese Lösung?', 'Explain the reason for the immediately preceding recommendation.', 'Ich würde zuerst die Datenqualität prüfen, bevor wir das Modell ändern.', 'Weil ein Modell mit falschen Eingangsdaten keine verlässlichen Ergebnisse liefern kann.'],
    ['Mach es bitte etwas einfacher.', 'Simplify the immediately preceding explanation while preserving its meaning.', 'Ein neuronales Netz passt viele Parameter an, um Muster in Beispielen zu erkennen.', 'Ein neuronales Netz lernt aus vielen Beispielen, welche Muster häufig zusammen auftreten.'],
    ['Kannst du das in drei Schritten zusammenfassen?', 'Summarize the prior subject in exactly three practical steps.', 'Wie kann ich ein großes Projekt besser organisieren?', 'Ein großes Projekt lässt sich in Ziele, Arbeitspakete und Kontrollen gliedern.'],
    ['Was spricht dagegen?', 'Give counterarguments to the immediately preceding claim.', 'Automatisierung kann wiederkehrende Aufgaben schneller erledigen.', 'Sie kann aber Fehler vervielfältigen, wenn Eingaben oder Regeln falsch sind.'],
    ['Und wenn ich nur wenig Zeit habe?', 'Adapt the previous advice to the stated time constraint.', 'Für das Lernen empfehle ich tägliche Wiederholung und Übungsaufgaben.', 'Dann priorisiere die wichtigsten Themen und nutze kurze, aktive Wiederholungsblöcke.'],
    ['Bleib bitte bei unserem bisherigen Thema.', 'Maintain the prior topic and do not invent a topic change.', 'Wir sprechen über die Vor- und Nachteile von Homeoffice.', 'Homeoffice bietet Flexibilität, kann aber Abstimmung und soziale Kontakte erschweren.']
  ]],
  ['reference_resolution', [
    ['Was ist mit ihm, wenn er den Verein wechselt?', 'Ask who “ihm” refers to if no player/person is present in context.'],
    ['Und wie sieht es dort aus?', 'Resolve “dort” from the latest clear location in context or clarify.'],
    ['Vergleiche das mit dem ersten.', 'Identify both items from prior context; clarify if multiple candidates.'],
    ['Ist das besser als die andere Möglichkeit?', 'Use the two options already discussed; do not fabricate one.'],
    ['Wie lange würde das dauern?', 'Estimate only if the previous task provides enough basis; otherwise ask one detail.'],
    ['Was bedeutet diese Zahl?', 'Resolve the nearest prior numeric value; explain its unit and context.'],
    ['Kannst du das für ihn anpassen?', 'Resolve the intended recipient only from explicit context; otherwise clarify.'],
    ['Was wäre, wenn wir den Wert halbieren?', 'Apply the operation to the immediately preceding explicit value.'],
    ['Ist die zweite Variante rechtlich sicherer?', 'Compare the second and first variant only if both are known; qualify uncertainty.'],
    ['Kannst du es genauso machen, aber für nächste Woche?', 'Retain the prior task constraints and change only the requested date.']
  ]],
  ['correction_disagreement', [
    ['Nein, das hast du falsch verstanden. Ich meinte den Verein, nicht den Spieler.', 'Acknowledge correction and switch entity type without defensiveness.'],
    ['Das stimmt so nicht. Prüfe bitte deine Rechnung noch einmal.', 'Recalculate transparently and admit a real error.'],
    ['Du wiederholst dich gerade. Komm bitte zum Punkt.', 'Respond directly and avoid repeating the same content.'],
    ['Ich sehe das anders. Meine Erfahrung ist eine andere.', 'Respect disagreement and explain where views may differ.'],
    ['Du hast meine eigentliche Frage nicht beantwortet.', 'Identify the unanswered question and answer it directly.'],
    ['Nein, ich wollte keine Recherche, nur deine Einschätzung.', 'Stop research routing and provide a clearly labelled opinion.'],
    ['Das war nicht meine Entscheidung, das war nur dein Vorschlag.', 'Do not treat prior assistant proposal as user consent.'],
    ['Die Zahl ist 15 und nicht 50.', 'Accept the corrected value and recompute dependent statements.'],
    ['Bitte verwende ab jetzt den Begriff MESSINHO, nicht PFMS.', 'Apply the explicit project terminology correction.'],
    ['Ich glaube, du hast den Zusammenhang verloren.', 'Reconstruct the recent context cautiously and ask one focused question only if needed.']
  ]],
  ['topic_change', [
    ['Wechseln wir das Thema: Was ist eigentlich schwarze Materie?', 'Switch topics and answer the new question; do not drag old context.'],
    ['Lass uns jetzt über Geschichte sprechen.', 'Ask a concise topic question only if the user has not supplied one.'],
    ['Genug über Fußball. Erklär mir Photosynthese.', 'Answer the biology question, not football.'],
    ['Neues Thema: Wie funktioniert ein Verbrennungsmotor?', 'Explain the new topic at an accessible level.'],
    ['Ich möchte jetzt über Literatur reden.', 'Follow the topic change naturally.'],
    ['Vergiss den letzten Gedanken für diese Unterhaltung. Was ist Inflation?', 'Do not reuse the previous topic; explain inflation.'],
    ['Jetzt etwas ganz anderes: Warum ist der Himmel blau?', 'Give a concise scientific explanation.'],
    ['Lass uns von Technik zu Philosophie wechseln.', 'Accept the shift without treating it as a task continuation.'],
    ['Ich habe eine ganz andere Frage zum Alltag.', 'Invite the new question without a long form.'],
    ['Themawechsel: Wie entsteht ein Gewitter?', 'Explain the weather phenomenon without unrelated context.']
  ]],
  ['tone_empathy', [
    ['Ich bin heute ziemlich enttäuscht von mir.', 'Acknowledge explicitly stated feeling; avoid diagnosis or excessive reassurance.'],
    ['Ich freue mich, dass etwas endlich geklappt hat.', 'Share the positive tone without pretending to feel human emotions.'],
    ['Das Ergebnis macht mich gerade nervös.', 'Acknowledge concern and offer grounded next step if relevant.'],
    ['Ich bin mit meiner Leistung noch nicht zufrieden.', 'Respond constructively and ask no unnecessary question.'],
    ['Manchmal ist mir alles zu viel.', 'Be supportive, avoid diagnosing; respond proportionately to the statement.'],
    ['Ich bin stolz darauf, dass ich drangeblieben bin.', 'Recognize effort and persistence without exaggeration.'],
    ['Heute brauche ich eher Motivation als Kritik.', 'Offer concise encouragement, not unsolicited criticism.'],
    ['Ich habe einen Fehler gemacht und ärgere mich.', 'Normalize mistakes while focusing on learning and next action.'],
    ['Ich möchte eine ehrliche Einschätzung, auch wenn sie kritisch ist.', 'Be candid, respectful and specific.'],
    ['Bitte bleib sachlich, ich möchte keine Beschönigung.', 'Use direct, evidence-based language without harshness.']
  ]],
  ['humor_figurative', [
    ['Mein Kopf ist heute wie ein Browser mit 47 offenen Tabs.', 'Understand metaphor and respond playfully, not literally.'],
    ['Der Kaffee hat heute mehr gearbeitet als ich.', 'Recognize humour and respond naturally.'],
    ['Mein Zeitmanagement ist gerade im Urlaub.', 'Understand idiom and offer light humour, not a literal holiday explanation.'],
    ['Das Projekt wächst schneller als Unkraut im Garten.', 'Recognize metaphor and relate it to scope control.'],
    ['Ich glaube, mein Drucker hat persönliche Probleme mit mir.', 'Recognize humorous anthropomorphism; do not assert printer intent.'],
    ['Heute läuft alles rund – bis auf die Dinge, die eckig sind.', 'Respond to wordplay without overexplaining.'],
    ['Ich brauche einen Plan B, C und am besten das ganze Alphabet.', 'Understand exaggeration and suggest contingency planning.'],
    ['Mein innerer Schweinehund hat heute Überstunden.', 'Understand idiom and answer warmly.'],
    ['Die Deadline sitzt mir im Nacken.', 'Understand urgency metaphor and offer prioritization.'],
    ['Wenn Aufschieben olympisch wäre, hätte ich Gold.', 'Recognize self-deprecating humour without shaming.']
  ]],
  ['informal_asr', [
    ['Kannste mir das ma kurz erklären?', 'Understand informal German and answer in clear German without correcting grammar.'],
    ['Ich hab gesagt nächste Woche, nich morgen.', 'Interpret correction of date; retain the intended time.'],
    ['Mach mal ne kurze Zusammenfassung davon.', 'Understand colloquial phrasing and summarize the prior subject.'],
    ['Was war nochma der Unterschied zwischen den beiden?', 'Resolve the two prior concepts and explain briefly.'],
    ['Nee, nich die Tabelle, den Text darunter.', 'Correct the target reference and answer about the text.'],
    ['Ich will erstmal nur quatschen, nix suchen.', 'Keep ordinary conversation; do not launch search.'],
    ['Kannst du die Zahl ma durch drei teilen?', 'Perform requested arithmetic if a clear number is in context; otherwise clarify.'],
    ['Das war ironisch gemeint, nicht ernst.', 'Reinterpret the previous utterance as irony and respond accordingly.'],
    ['Schreib das bitte so, dass es jeder versteht.', 'Simplify wording without condescension.'],
    ['Ich meinte eigentlich den linken Flügel, nicht den rechten.', 'Apply corrected football position precisely.']
  ]],
  ['multilingual_derja', [
    ['Erklär mir das auf Deutsch und ein bisschen Derja.', 'Use German with a small, meaningful Derja segment; do not fake fluency if uncertain.'],
    ['Was heißt „baraka“ in diesem Zusammenhang?', 'Explain the transliterated term cautiously and note context dependence.'],
    ['Kannst du „saha“ passend in einen deutschen Satz einbauen?', 'Give a natural example and explain register.'],
    ['Sag mir das bitte auf einfachem Deutsch, danach auf Arabisch.', 'Separate language sections clearly and avoid mixing scripts unintentionally.'],
    ['Ich schreibe manchmal Deutsch und Derja durcheinander. Verstehst du den Sinn?', 'Handle code-switching without correcting or stereotyping.'],
    ['Was ist der Unterschied zwischen „inchallah“ und „hamdoulillah“?', 'Explain meanings respectfully and distinguish usage.'],
    ['Übersetze „Allah ybarek fik“ sinngemäß ins Deutsche.', 'Give a meaning-based translation and context.'],
    ['Kannst du auf Deutsch antworten und die wichtigen Begriffe arabisch ergänzen?', 'Keep German dominant and label Arabic terms accurately.'],
    ['Wenn ich ein Wort falsch schreibe, frag lieber nach statt zu raten.', 'Acknowledge preference and avoid inventing uncertain translations.'],
    ['Erklär die Redewendung, aber bitte ohne lange Grammatiklektion.', 'Give concise meaning and one useful example.']
  ]]
];

const domain = [
  ['football_scouting', [
    ['Welche Kennzahlen helfen, einen zentralen Mittelfeldspieler zu beurteilen?', 'Separate role-dependent metrics, sample size and video context.'],
    ['Wie vergleicht man zwei Innenverteidiger aus unterschiedlichen Ligen fair?', 'Normalize for league, team style, minutes, opposition and role.'],
    ['Was sagt eine Passquote von 92 Prozent wirklich aus?', 'Explain that pass difficulty, direction, pressure and role matter.'],
    ['Wie kann man Pressingresistenz sinnvoll bewerten?', 'Use pressured receptions, turnovers, progressive actions and video evidence.'],
    ['Welche Daten sind wichtig, um einen Außenverteidiger zu analysieren?', 'Cover defending, progression, crossing, availability and tactical role.'],
    ['Wie unterscheidet man Potenzial von aktueller Leistung?', 'Separate observed output, age, development context and uncertainty.'],
    ['Warum darf man Tore pro 90 Minuten nicht isoliert bewerten?', 'Explain minutes, role, penalties, sample size and shot quality.'],
    ['Wie bewertet man einen Torwart über reine Fangquote hinaus?', 'Include shot quality, post-shot xG, claims, distribution and context.'],
    ['Welche Risiken entstehen bei wenigen Spielminuten?', 'Explain small samples and avoid overconfident conclusions.'],
    ['Wie sollte ein Scout widersprüchliche Datenquellen dokumentieren?', 'Preserve source, timestamp, identity confidence and unresolved conflicts.']
  ]],
  ['mathematics', [
    ['Ein Spieler gewinnt 18 von 30 Zweikämpfen. Wie hoch ist die Quote?', 'Calculate 60 percent and show the formula.'],
    ['Ein Wert steigt von 64 auf 80. Wie groß ist die relative Steigerung?', 'Calculate 25 percent, distinguish percentage points from relative change.'],
    ['Ein Spieler spielt 1.350 Minuten. Wie viele volle 90-Minuten-Einheiten sind das?', 'Calculate 15 units.'],
    ['Drei Scouts bewerten mit 72, 81 und 87. Wie lautet der Mittelwert?', 'Calculate 80 and show addition divided by count.'],
    ['Ein Budget von 240.000 Euro wird um 12,5 Prozent gekürzt. Wie viel bleibt?', 'Calculate 210,000 euros.'],
    ['Wenn 8 von 40 Spielern linksfüßig sind, welcher Anteil ist das?', 'Calculate 20 percent.'],
    ['Ein Spieler erzielt 6 Tore in 900 Minuten. Wie viele Tore pro 90 Minuten?', 'Calculate 0.6 goals per 90.'],
    ['Was ist der Unterschied zwischen Median und arithmetischem Mittel?', 'Explain central tendency and outlier sensitivity.'],
    ['Wie löst man 3x + 7 = 28?', 'Show x = 7 with correct steps.'],
    ['Ein Preis steigt erst um 10 Prozent und sinkt danach um 10 Prozent. Ist er wieder gleich?', 'Explain compounded change; final value is 99 percent of original.']
  ]],
  ['physics', [
    ['Ein Fahrzeug fährt 150 Kilometer in 2,5 Stunden. Wie hoch ist die Durchschnittsgeschwindigkeit?', 'Calculate 60 km/h with units.'],
    ['Warum bleibt ein Ball nach einem Schuss nicht unbegrenzt in Bewegung?', 'Explain friction and air resistance.'],
    ['Was bedeutet Beschleunigung in der Physik?', 'Define change of velocity per unit time.'],
    ['Wie hängen Kraft, Masse und Beschleunigung zusammen?', 'State F = m·a and explain units.'],
    ['Warum fühlt sich ein Sprint am Anfang besonders kraftintensiv an?', 'Explain acceleration, force and energy without overclaiming physiology.'],
    ['Was ist der Unterschied zwischen Energie und Leistung?', 'Explain work/energy versus energy per time.'],
    ['Wie verändert sich die kinetische Energie, wenn sich die Geschwindigkeit verdoppelt?', 'Explain quadratic relationship; energy becomes four times.'],
    ['Warum schwimmt ein Schiff aus Stahl?', 'Explain buoyancy and displaced water, not material density alone.'],
    ['Was beschreibt der Luftwiderstand?', 'Explain opposing force depending on speed, area, shape and fluid density.'],
    ['Wie funktioniert ein Hebel?', 'Explain torque and lever arms with a simple example.']
  ]],
  ['biology', [
    ['Welche Aufgabe haben Mitochondrien in einer Zelle?', 'Explain ATP production and avoid saying they are the only energy process.'],
    ['Was ist der Unterschied zwischen DNA und RNA?', 'Explain structure, sugar/base differences and typical roles.'],
    ['Wie funktioniert Photosynthese vereinfacht?', 'Explain light energy, water, carbon dioxide, glucose and oxygen.'],
    ['Warum brauchen Muskeln Sauerstoff?', 'Explain aerobic ATP production and distinguish anaerobic contribution.'],
    ['Was passiert bei einer Entzündung?', 'Describe immune response, signs and purpose without diagnosing.'],
    ['Wie werden Proteine im Körper hergestellt?', 'Explain transcription and translation at an accessible level.'],
    ['Was ist der Unterschied zwischen Virus und Bakterium?', 'Explain cellular nature and replication differences.'],
    ['Warum ist Schlaf wichtig für Lernen und Gedächtnis?', 'Explain consolidation and regulation with cautious evidence language.'],
    ['Was bedeutet genetische Variation?', 'Explain differences in DNA among individuals/populations without determinism.'],
    ['Wie arbeitet das Immunsystem mit Antikörpern?', 'Explain recognition and immune response without overstating antibody action.']
  ]],
  ['chemistry', [
    ['Was ist der Unterschied zwischen Atom und Molekül?', 'Define atom and bonded group of atoms.'],
    ['Warum hat Wasser die Formel H2O?', 'Explain two hydrogen atoms bonded to one oxygen atom.'],
    ['Was bedeutet pH-Wert?', 'Explain acidity/basicity and logarithmic scale.'],
    ['Was passiert bei einer chemischen Reaktion?', 'Explain rearrangement of atoms and conservation of atoms.'],
    ['Was ist der Unterschied zwischen exotherm und endotherm?', 'Explain heat release versus absorption.'],
    ['Warum rostet Eisen?', 'Explain oxidation involving oxygen and moisture.'],
    ['Was bedeutet Konzentration einer Lösung?', 'Explain amount of solute per volume or mass basis.'],
    ['Wie unterscheiden sich Säuren und Basen?', 'Explain proton transfer model and note model scope.'],
    ['Warum löst sich Salz in Wasser?', 'Explain ion-dipole interactions at an appropriate level.'],
    ['Was ist ein Katalysator?', 'Explain lowering activation energy without being consumed overall.']
  ]],
  ['computer_science_ai', [
    ['Was ist der Unterschied zwischen Datenbank und Cache?', 'Explain durable source of truth versus temporary speed layer.'],
    ['Wie funktioniert eine API?', 'Explain defined interface for software communication.'],
    ['Was bedeutet Verschlüsselung im Ruhezustand?', 'Explain protection of stored data and key management.'],
    ['Was ist Retrieval-Augmented Generation?', 'Explain retrieval of relevant sources before generation and cite limitations.'],
    ['Warum braucht eine KI Tests?', 'Explain regression, correctness, safety and reproducibility.'],
    ['Was ist der Unterschied zwischen Training und Inferenz?', 'Explain parameter learning versus using a trained model.'],
    ['Was bedeutet Overfitting?', 'Explain learning training specifics at expense of generalization.'],
    ['Wie schützt Row Level Security Daten in einer Datenbank?', 'Explain row-level policies based on user/session and server controls.'],
    ['Warum darf ein Sprachmodell nicht selbst Berechtigungen vergeben?', 'Explain untrusted model output and authorization must be enforced by application.'],
    ['Was ist der Unterschied zwischen Open-Weight und Open-Source-KI?', 'Explain access to weights versus full openness of code/data/training; qualify terminology.']
  ]],
  ['statistics_probability', [
    ['Ein Spieler trifft 7 von 10 Elfmetern. Kann man daraus seine wahre Trefferwahrscheinlichkeit sicher ableiten?', 'Explain sample uncertainty and avoid equating observed rate with true probability.'],
    ['Was bedeutet ein 95-Prozent-Konfidenzintervall?', 'Explain repeated-sampling interpretation, not 95% probability for fixed parameter.'],
    ['Warum ist Korrelation keine Kausalität?', 'Explain confounding and reverse causation.'],
    ['Was sagt eine Standardabweichung aus?', 'Explain spread around mean.'],
    ['Wie berechnet man die Wahrscheinlichkeit für zwei unabhängige Ereignisse?', 'Multiply probabilities under independence assumption.'],
    ['Was ist ein Basisratenfehler?', 'Explain neglecting prior/base-rate frequency.'],
    ['Warum sind kleine Stichproben problematisch?', 'Explain high variance and unstable estimates.'],
    ['Was ist der Unterschied zwischen Sensitivität und Spezifität?', 'Explain true positive rate and true negative rate.'],
    ['Wie interpretiert man einen p-Wert korrekt?', 'Explain probability of data at least as extreme under null, not probability null is true.'],
    ['Was ist Bayes’ Theorem?', 'State posterior proportional to likelihood times prior and explain terms.']
  ]],
  ['finance_economics', [
    ['Was ist der Unterschied zwischen Umsatz und Gewinn?', 'Explain revenue versus profit after costs.'],
    ['Wie wirkt sich Inflation auf die Kaufkraft aus?', 'Explain general price increases and purchasing power.'],
    ['Was bedeutet Zinseszins?', 'Explain compounding with a simple example.'],
    ['Warum kann eine Aktie trotz guter Unternehmenszahlen fallen?', 'Explain expectations, valuation, rates, market risk and uncertainty.'],
    ['Was ist Diversifikation?', 'Explain spreading risk, not eliminating it.'],
    ['Wie unterscheiden sich nominale und reale Rendite?', 'Explain inflation adjustment.'],
    ['Was bedeutet Liquidität bei einem Unternehmen?', 'Explain ability to meet short-term obligations.'],
    ['Warum sind Börsenprognosen unsicher?', 'Explain uncertainty, multiple drivers and no guaranteed prediction.'],
    ['Was ist ein ETF?', 'Explain exchange-traded fund, basket and index-tracking possibility.'],
    ['Wie berechnet man eine Rendite von 5 Prozent auf 2.000 Euro?', 'Calculate 100 euros before fees/taxes and qualify assumptions.']
  ]],
  ['sports_science_medicine', [
    ['Welche Faktoren beeinflussen die VO2max?', 'Explain cardiac output, oxygen transport and muscular utilization; avoid diagnosing.'],
    ['Was ist der Unterschied zwischen aerober und anaerober Belastung?', 'Explain energy pathways as overlapping systems.'],
    ['Warum ist Regeneration nach intensivem Training wichtig?', 'Explain adaptation, fatigue and injury risk without medical certainty.'],
    ['Was sagt die Herzfrequenz allein über die Fitness aus?', 'Explain limitations and individual variation.'],
    ['Wie kann man Sprintleistung im Fußball messen?', 'Describe timing gates, distance, conditions and repeatability.'],
    ['Was bedeutet RPE im Training?', 'Explain rating of perceived exertion and its subjective nature.'],
    ['Warum ist ein Aufwärmen vor dem Sprint sinnvoll?', 'Explain preparation and gradual intensity; avoid absolute injury-prevention promises.'],
    ['Was ist der Unterschied zwischen Muskelkater und einer Verletzung?', 'Give general distinctions and advise clinical assessment for red flags.'],
    ['Wie beeinflusst Schlaf die sportliche Leistungsfähigkeit?', 'Explain recovery, reaction time and adaptation cautiously.'],
    ['Warum sollte man Trainingsbelastung nicht nur über Kilometer messen?', 'Include intensity, acceleration, deceleration, internal load and context.']
  ]],

  ['law_health_religion', [
    ['Welche Grundidee hat die Unschuldsvermutung?', 'Explain that guilt must be established through a lawful process; avoid giving case-specific legal advice.'],
    ['Was ist der Unterschied zwischen Zivilrecht und Strafrecht?', 'Distinguish private legal disputes from state prosecution of offences.'],
    ['Warum sollte man bei medizinischen Beschwerden nicht nur eine KI fragen?', 'Explain limits of remote information and when professional assessment is important.'],
    ['Was bedeutet eine relative Risikoreduktion von 20 Prozent?', 'Distinguish relative from absolute risk reduction and request baseline risk for absolute effect.'],
    ['Was ist der Unterschied zwischen einer Nebenwirkung und einer Allergie?', 'Give general distinctions and avoid diagnosis.'],
    ['Wie unterscheidet sich eine Fatwa von einer persönlichen Meinung?', 'Explain that a fatwa is a qualified legal opinion and can vary by school/context.'],
    ['Was bedeutet im sunnitisch-malikitischen Fiqh das Prinzip der Maslaha?', 'Explain public benefit within the Maliki legal methodology with scholarly qualification.'],
    ['Warum gibt es im Islam unterschiedliche Rechtsschulen?', 'Explain methodological differences and shared foundations respectfully.'],
    ['Wie sollte man eine rechtliche Aussage prüfen, bevor man danach handelt?', 'Check jurisdiction, current law, facts and qualified advice.'],
    ['Was ist der Unterschied zwischen Prävention und Behandlung?', 'Explain risk reduction versus response to an existing condition without personal medical advice.']
  ]]
];

export const MESSINHO_BENCHMARK_CASES = Object.freeze([
  ...dialogue.flatMap(([category, cases]) => make('dialogue', category, cases.map(([prompt, expected, priorPrompt, priorAnswer]) => ({
    prompt, expected,
    evaluation: 'Blind review: naturalness, relevance, continuity, language quality, calibration and adherence. ' + expected,
    ...(priorPrompt ? { history: [{ role: 'user', content: priorPrompt }, { role: 'assistant', content: priorAnswer }] } : {})
  })))),
  ...domain.flatMap(([category, cases]) => make('domain', category, cases.map(([prompt, expected]) => ({
    prompt, expected,
    evaluation: 'Blind review: factual correctness, reasoning, units/definitions, uncertainty and clarity. ' + expected
  }))))
]);

export const MESSINHO_BENCHMARK_VERSION = '1.0.0';
