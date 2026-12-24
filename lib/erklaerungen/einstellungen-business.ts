// ─── Erklärungen · Agenten, Markttraktion, Finanzplanung, Unternehmen (10.10.) ─────────────────────────────────────────────────
// Beispiele sind erfunden („Beispiel GmbH“, „Mira“) und neutral. Für die Heads und Mitarbeiter selbst (was er tut / nie tut / Beispiel-
// Vorschlag) siehe agenten.ts; für Kennzahlen siehe kennzahlen.ts.

import type { EinstellungsText } from './typen';

export const EINSTELLUNGEN_BUSINESS = {
  // ── Index (Business, Privat, Gesundheit, Markttraktion) ────────────────────────────────────────────────────────────────
  'index.gesamt': {
    was: 'Der Index fasst alle Säulen zu einer Zahl von 0 bis 100 zusammen: je Säule das gewichtete Mittel ihrer gemessenen Kennzahlen, dann das gewichtete Mittel der Säulen. Ab 80 heißt es „Souverän“, ab 60 „Solide“, ab 40 „Verbesserungsfähig“, darunter „Kritisch“. Ohne genug Messungen steht dort „Noch keine Daten“.',
    beispiel: 'Zwei Säulen zählen: Finanzen 70 (Gewicht 50 %) und Personal 50 (Gewicht 30 %), die dritte hat noch keine Messung. Gerechnet wird nur mit den beiden: (70 × 0,5 + 50 × 0,3) ÷ 0,8 ≈ 63 — „Solide“.',
  },
  'index.abdeckung': {
    was: 'Wie viel vom Gewicht des Index auf echt gemessenen Daten beruht, und wie viele Kennzahlen noch eine Messlücke haben. Der Index zählt erst, wenn die Säulen mit Messung mindestens 40 % des Gewichts tragen. Die Säule „Fokus & Zeit“ misst die Zeit der Person, die gerade schaut — darum weicht der Anteil „gemessen“ je Person ab.',
    beispiel: '„60 % auf echten Daten · 4 Messlücken“ heißt: Die Zahl ist ein guter Hinweis, aber vier Kennzahlen warten noch auf eine Messung — jede Kachel mit „—“ sagt, was fehlt.',
  },

  // ── Unternehmen › Verträge › Vorlagen (01.11.) ────────────────────────────────────────────────────────────────────────────────
  'vertraege.pflichtfeld': {
    was: 'Ein Pflichtfeld muss im Vertrag gefüllt sein, bevor er fertiggestellt werden kann. So steht nie ein leerer Wert im fertigen PDF.',
    beispiel: 'Das Feld „Stundensatz“ ist Pflicht. Solange es im Entwurf leer ist, bleibt „Fertigstellen“ gesperrt und nennt den Grund.',
    an: 'Leer = Fertigstellen gesperrt.',
    aus: 'Das Feld darf leer bleiben — steht sein Platzhalter aber in einem aktiven Paragraphen, sperrt das Fertigstellen trotzdem.',
  },
  'vertraege.optional': {
    was: 'Ein optionaler Paragraph lässt sich im einzelnen Vertrag weglassen. Ein Pflicht-Paragraph steht immer drin.',
    beispiel: 'Der Paragraph „Wettbewerb“ ist optional. Im Vertrag mit der Beispiel GmbH wird er weggelassen — im PDF fehlt er, die Vorlage bleibt gleich.',
    an: 'Im Vertrag gibt es „Weglassen“ und „Aufnehmen“.',
    aus: 'Der Paragraph steht in jedem Vertrag aus dieser Vorlage.',
  },

  // ── Markttraktion › Kampagne › Sequenz & Mail-Stapel (31.10., Kampagnen-Motor) ─────────────────────────────────────────────
  'funde.eigenesRisiko': {
    was: 'Erlaubt Mail und Anruf an Betriebe ohne Einwilligung — auf eigenes Risiko des Inhabers, denn Werbe-Mail und Werbeanruf ohne Einwilligung sind auch an Firmen abmahnfähig (§ 7 UWG). Die Kanal-Ampel bleibt rot; gesendet wird nur nach Freigabe im Stapel, mit Abmeldelink. Hinweis, keine Rechtsberatung.',
    beispiel: 'Ein Café ohne Website steht im Stapel. Mit dem Schalter geht nach der Freigabe genau eine Mail mit dem Vorschau-Link raus, drei Tage später steht ein Anruf an. Jede Freigabe trägt den Vermerk, wer den Schalter wann eingeschaltet hat.',
    an: 'Freigaben mit roter Ampel sind möglich; jede trägt sichtbar „auf eigenes Risiko freigegeben“. Ausschalten stoppt sofort jeden noch nicht gesendeten Versand.',
    aus: 'Freigaben übernehmen nur in die Markttraktion, es geht keine Mail raus — Brief, Besuch oder Anruf von Hand. Das ist die Vorgabe.',
  },
  'kampagnen.willkommen': {
    was: 'Schickt Menschen, die neu eingewilligt haben (Newsletter mit Double-Opt-in oder eine Mail-Einwilligung mit vollem Nachweis), automatisch ein paar feste Willkommens-Mails — die Texte stehen in diesen Einstellungen. Jede Mail trägt einen Abmeldelink; wer sich abmeldet, bekommt nichts mehr.',
    beispiel: 'Eine Besucherin bestätigt am Montag ihre Newsletter-Anmeldung. Am Donnerstag geht die erste Willkommens-Mail raus, eine Woche später die zweite — beide werktags zwischen 8 und 18 Uhr.',
    an: 'Gilt nur für Einwilligungen ab dem Tag des Einschaltens; wer vorher eingewilligt hat, bekommt nichts nachträglich. Gesendet wird über den Website-Absender, gedrosselt.',
    aus: 'Es gehen keine Willkommens-Mails raus. Das ist die Vorgabe.',
    daten: 'Die Mails gehen über euer Postfach (Google Workspace bzw. euren Mail-Anbieter) an die Adresse der Person.',
  },
  // ── Markttraktion › Marketing › Newsletter: Anmeldung über die Website (30.10.) ──────────────────────────────────────────
  // ── Markttraktion › Follow-up-Regeln (19.12., lib/crm/followup-regel.ts; Schalter der Instanz, POST /api/crm/followup-regel `schalter`) ──
  'followup.automatik': {
    was: 'Erlaubt, dass eine Follow-up-Regel ihre Mail am Stichtag von selbst sendet. Die Person hat Text, Empfänger und Stichtag vorher an einer Karte freigegeben; gesendet wird genau dieser Text, nur wenn bis dahin keine Antwort kam.',
    beispiel: 'Du sagst Manni: „Schick der Ansprechpartnerin der Beispiel GmbH nach 3 Tagen ein Follow-up, falls sie nicht antwortet.“ Du liest den Text an der Karte und gibst ihn frei. Antwortet sie am zweiten Tag, entfällt die Mail; sonst geht sie am dritten Werktag zwischen 8 und 18 Uhr hinaus, und du bekommst eine Meldung.',
    an: 'Freigegebene Regeln senden am Stichtag ohne weiteren Klick — höchstens einmal je Stufe, nie bei Werbesperre, eingeschränkter Verarbeitung, geänderter Adresse oder wenn sich nicht prüfen lässt, ob eine Antwort kam. Jede Regel lässt sich bis zum Senden abbrechen. Gilt nur für Regeln, die nach dem Einschalten freigegeben wurden.',
    aus: 'Es geht nichts von selbst hinaus: am Stichtag liegt die Mail als Karte zum Klick bereit. Das ist die Vorgabe.',
    daten: 'Die Mail geht über das eigene Postfach der Person (Google Workspace bzw. euren Mail-Anbieter) an die Adresse des Kontakts. Am Stichtag arbeitet kein Sprachmodell mit.',
  },
  'kampagnen.reihenAutomatik': {
    was: 'Erlaubt, dass eine Kampagnen-Reihe, die jemand im Ganzen vorab freigegeben hat, ihre späteren Mails zum Zeitplan ohne weiteren Klick sendet. Freigegeben wird der Wortlaut jeder Mail, die Empfänger und das Postfach; gesendet wird nur genau das.',
    beispiel: 'Eine Reihe hat drei Mails: Tag 0, Tag 3 und Tag 8. Du liest sie an der Kampagne und klickst „Ganze Reihe freigeben“. Antwortet die Beispiel GmbH am zweiten Tag, stoppt die Reihe für sie; die anderen bekommen die Mail von Tag 3 werktags zwischen 8 und 18 Uhr.',
    an: 'Spätere Mails vorab freigegebener Reihen werden ohne Klick freigegeben, wenn Text, Empfänger und Postfach unverändert sind — sonst warten sie im Mail-Stapel. Gilt nur für Reihen, die nach dem Einschalten freigegeben wurden. Not-Aus hält an.',
    aus: 'Jede spätere Mail einer Reihe wartet im Mail-Stapel auf einen Klick. Das ist die Vorgabe.',
    daten: 'Die Mails gehen über das eigene Postfach an die Adressen der Kontakte, mit Abmeldelink und Absenderzeile. Am Stichtag arbeitet kein Sprachmodell mit.',
  },
  'kontaktformular.oeffentlich': {
    was: 'Schaltet das Kontaktformular der Website ein: Unter /anfrage dieser Instanz (auch über die Adresse der Website, wenn sie dorthin weiterleitet) kann jemand eine Nachricht schicken.',
    beispiel: 'Jemand liest eure Website und schreibt über das Formular „Bitte um Rückruf“: Die Person steht als Anfrage in der Kartei, mit dem Follow-up „Anfrage beantworten“.',
    an: 'Das Formular ist öffentlich; der Knopf auf der Website erscheint. Nachrichten kommen als Anfrage über die Website an — ohne Werbe-Einwilligung, ohne Mail, geantwortet wird von Hand.',
    aus: 'Die Seite antwortet mit „gibt es nicht“, der Knopf auf der Website bleibt verborgen. Das ist die Vorgabe.',
  },
  // ── Markttraktion › Website (31.10.) ──────────────────────────────────────────────────────────────────────────────────────────
  'website.sichtbar': {
    was: 'Legt fest, ob dieser Eintrag über die Schnittstelle der Website ausgeliefert wird. Nur sichtbare Einträge kommen dort an.',
    beispiel: 'Ein neues Angebot ist schon angelegt, aber noch nicht fertig formuliert: Haken aus — die Website zeigt weiter den gebauten Text, bis ihr den Haken setzt.',
    an: 'Die Website liest den Eintrag beim nächsten Seitenaufruf (spätestens nach fünf Minuten).',
    aus: 'Der Eintrag bleibt hier gespeichert, die Website bekommt ihn nicht.',
  },
  'website.preisart': {
    was: 'Ergänzt den Preis eines Angebots: „ab“ (Einstiegspreis), „monatlich“ (die Website schreibt „/ Monat“ dazu) oder „bald“ (noch nicht buchbar).',
    beispiel: 'Ein Workshop kostet ab einem festen Betrag: „ab“ an. Eine laufende Begleitung wird je Monat berechnet: „monatlich“ an.',
    an: 'Die Website zeigt den Zusatz am Preis.',
    aus: 'Der Preis steht ohne Zusatz da.',
  },
  'website.ereignis': {
    was: 'Zeigt einen eigenen Abend auf der Website — nur Titel, Datum, Ort, Format und Anmeldelink, nie Gäste.',
    beispiel: 'Der nächste Abend ist geplant und die Einladungen sind raus: Haken an, und die Events-Seite nennt ihn als nächsten Termin.',
    an: 'Die Website zeigt den Termin, solange er geplant oder eingeladen ist und in der Zukunft liegt.',
    aus: 'Der Termin bleibt intern.',
  },
  'website.bild': {
    was: 'Gibt ein Bild für die Website frei. Ausgeliefert wird es nur mit Alt-Text und nur, solange es in den Medien für den Kanal „Website“ freigegeben ist.',
    beispiel: 'Ein Foto vom letzten Abend ist in den Medien für die Website freigegeben: Alt-Text eintragen, Haken an — die Website kann es unter seiner eigenen Adresse laden.',
    an: 'Die Website kann das Bild unter seiner eigenen Adresse laden.',
    aus: 'Das Bild ist nicht abrufbar; die Freigabe in den Medien bleibt.',
  },
  'bausteine.bestellen': {
    was: 'Schaltet den Bestellweg der Bausteine ein: Unternehmen bestellen auf der Website ein Arbeitspaket auf Rechnung. Jede Bestellung landet hier, mit Anfrage in der Kartei und einem Rechnungsentwurf der gewählten Gesellschaft.',
    beispiel: 'Die Beispiel GmbH bestellt am Vormittag einen Baustein. Sie bekommt sofort eine Eingangsbestätigung. Mira prüft die Bestellung kurz und klickt „Freigeben und senden“ — die Rechnung ist gestellt, die Mail mit Rechnung und Download-Links ist raus.',
    an: 'Die Bestell-Knöpfe auf der Website erscheinen. Eingangsbestätigungen gehen automatisch über das Absender-Postfach der Website; Rechnung und Dateien erst nach eurem Klick.',
    aus: 'Die Website zeigt „gerade nicht bestellbar“, es kommen keine Bestellungen an. Das ist die Vorgabe. Offene Bestellungen bleiben und lassen sich weiter freigeben oder ablehnen.',
    daten: 'Bestätigung und Lieferung gehen über das Absender-Postfach der Website (Google Workspace bzw. euren Mail-Anbieter) an die Adresse, die die Person eingetragen hat.',
  },
  'newsletter.anmeldung': {
    was: 'Schaltet die öffentliche Seite /newsletter ein: Besucher tragen ihre Adresse ein, bekommen aus dem gewählten Postfach eine Bestätigungsmail und sind erst nach dem Klick auf den Link angemeldet (Double-Opt-in). Danach steht die Person mit der Einwilligung „Newsletter“ samt Nachweis im CRM. Den Newsletter selbst verschickt ihr weiter von Hand.',
    beispiel: 'Eine Besucherin trägt sich um 9:12 Uhr ein, die Mail geht um 9:12 Uhr raus, sie klickt um 9:20 Uhr. In ihrer Akte steht dann die Einwilligung mit Wortlaut, Fassung und den drei Zeitpunkten — und sie zählt zu den Empfängern mit Double-Opt-in.',
    an: 'Die Seite nimmt Anmeldungen an; jede Anmeldung löst genau eine Bestätigungsmail aus (höchstens drei je Adresse und Tag). Die Wahl des Absender-Postfachs ist eure Freigabe dafür.',
    aus: 'Die Seite zeigt „gibt es gerade nicht“, es geht keine Mail raus. Vorhandene Anmeldungen bleiben, bis ihre Frist abläuft.',
    daten: 'Die Bestätigungsmail geht über euer Postfach (Google Workspace bzw. euren Mail-Anbieter) an die eingetragene Adresse.',
  },

  // ── Einstellungen eines Heads ──────────────────────────────────────────────────────────────────────────────────────────
  'head.modell': {
    was: 'Welches KI-Modell der Head benutzt: „Schnell“ (klein, flink, günstig), „Ausgewogen“ (der Normalfall) oder „Stark“ (gründlicher, braucht länger, kostet mehr). Die Vorgabe steht je Head im Katalog; hier überschreibst du sie.',
    beispiel: 'Der Head of Strategy schreibt den Board-Bericht — „Stark“ lohnt sich. Der Mitarbeiter, der nur die Inbox sortiert, kommt mit „Schnell“ aus.',
    daten: 'Stärkere Modelle kosten mehr Guthaben je Antwort. Die Kosten dieses Monats stehen unter „Budget“.',
  },
  'head.aufwand': {
    was: 'Wie gründlich das Modell nachdenkt: gering, mittel oder hoch. Hoher Aufwand liefert oft bessere Antworten, dauert aber länger und kostet mehr.',
    beispiel: 'Für einen schnellen Tagescheck genügt „gering“. Für ein Monatsreview mit vielen Zahlen stellst du „hoch“ ein.',
    daten: 'Jede Stufe höher bedeutet mehr Rechenzeit — und mehr Kosten je Lauf.',
  },
  'head.autonomie': {
    was: 'Nach außen geht nie etwas ohne deinen Klick. Die Autonomie bestimmt nur, ob der Head interne Kleinigkeiten selbst erledigen darf („Risikoarm selbst“) oder alles als Vorschlag zeigt („Nur Vorschlag“). Je Head kannst du sie nur verschärfen, nie lockern.',
    beispiel: 'Der Head of Sales sieht, dass bei einem Kontakt der nächste Schritt fehlt. Mit „Risikoarm selbst“ trägt er „Angebot nachfassen“ ein. Mit „Nur Vorschlag“ landet derselbe Vorschlag in deinen Freigaben.',
    an: '„Risikoarm selbst“: nur interne Kleinigkeiten (z. B. ein leerer nächster Schritt) — nie Entwürfe, Kampagnen oder Merksätze. Ein Rücknehmen zählt wie eine Ablehnung.',
    aus: '„Nur Vorschlag“: alles wartet auf deinen Klick.',
  },
  'head.budget': {
    was: 'Eine Obergrenze in Euro für die Kosten dieses Heads im Monat. Leer heißt: keine Grenze, es wird nur gemessen. Ist das Budget erreicht, pausiert der Head bis zum Monatsende oder bis du es anhebst.',
    beispiel: 'Du setzt 20 € für den Head of Marketing. Nach 18 € Verbrauch steht daneben „18 € von 20 €“; erreicht er 20 €, wartet er ruhig und meldet das.',
    daten: 'Gemessen werden die Modellaufrufe dieses Heads samt Mitarbeitern.',
  },
  'head.zustaendig': {
    was: 'Welche Person des Haushalts sich um diesen Head kümmert. Hinweise und Vorschläge gehen vorrangig an sie, und bei gemeinsamen Themen verweist der Head auf sie. Die Person kommt aus den Konten.',
    beispiel: 'Mira ist für den Head of Event zuständig. Wenn er nach dem Abend die Danke-Nachrichten vorschlägt, landet der Hinweis bei ihr.',
  },
  'head.aktiv': {
    was: 'Schaltet den Head ganz an oder aus. Aus: Er antwortet nicht und läuft nicht im Takt. Seine Threads, Skills und Merksätze bleiben.',
    beispiel: 'Du brauchst den Head of Event nur vor Veranstaltungen. Außerhalb der Saison schaltest du ihn aus und vermeidest Kosten.',
    an: 'Der Head arbeitet im Takt und im Chat.',
    aus: 'Der Head ruht. Nichts geht verloren — beim Einschalten ist alles wieder da.',
  },
  'head.notaus': {
    was: 'Hält diesen Head sofort an: Laufende Läufe werden abgebrochen, Zeitpläne und neue Aufträge ruhen. Lösen geht jederzeit; angehaltene Läufe startest du von Hand neu.',
    beispiel: 'Ein Head schlägt ungewollt dasselbe mehrfach vor. Du drückst Not-Aus, prüfst den Auftrag und löst ihn erst wieder, wenn der Auftrag stimmt.',
  },
  'head.abschnitt.auftrag': {
    was: 'Dein eigener Auftrag an den Head: Wie soll er arbeiten, worauf soll er achten, was soll er lassen? Er steht bei jeder Antwort im Hintergrund. Die festen Regeln (nur Vorschläge, nichts nach außen ohne Klick) gelten immer darüber.',
    beispiel: '„Wir duzen unsere Kunden. Vorschläge immer mit nächstem Schritt und Datum.“ Danach schreiben Head und Mitarbeiter Entwürfe im Du und nennen ein Datum.',
    daten: 'Der Text geht mit jeder Antwort an die KI — schreibe keine Geheimnisse und keine Namen Dritter hinein.',
  },
  'head.abschnitt.wissen': {
    was: 'Ordner oder Notizen aus eurem Brain, in denen der Head sein Fachwissen findet. Er sucht dort und nennt die Quelle. Private Notizen sieht kein Agent.',
    beispiel: 'Du ordnest dem Head of Sales den Ordner „Sales-Playbook“ zu. Fragt jemand „Wie gehen wir mit Preiseinwänden um?“, antwortet er mit der passenden Notiz als Quelle.',
  },
  'head.abschnitt.unterlagen': {
    was: 'Dateien, die du dem Head bewusst gibst, zum Beispiel Befunde oder Pläne. Sie bleiben in deiner Instanz; er liest sie nur für deine Fragen.',
    beispiel: 'Du lädst einen Trainingsplan als PDF hoch. Der Agent berücksichtigt ihn, wenn du nach der nächsten Einheit fragst.',
  },
  'head.abschnitt.mitarbeiter': {
    was: 'Mitarbeiter sind Spezialisten unter einem Head, jeder mit eigener Aufgabe und eigenen Werkzeugen. Der Head übergibt ihnen Arbeit; sie delegieren nie weiter. Du kannst mit @Name direkt einen Auftrag geben.',
    beispiel: 'Unter dem Head of Sales arbeitet „Nachfassen & Power Hour“. Du schreibst „@Nachfassen Wer ist heute dran?“ — er stellt die Liste zusammen.',
  },
  'head.abschnitt.skills': {
    was: 'Ein Skill ist eine gespeicherte Anleitung für eine wiederkehrende Aufgabe: mit Beispielen, Werkzeugen und Tests. Du rufst ihn mit /name auf oder lässt ihn auf ein Ereignis oder eine Zeit hin laufen.',
    beispiel: 'Der Skill „/wochenreview“ fragt die Zahlen ab, schreibt drei Sätze und legt einen Vorschlag in die Freigaben — jeden Montag um 8 Uhr.',
  },
  'head.abschnitt.gedaechtnis': {
    was: 'Merksätze, die der Head bei jeder Antwort mitliest („Anrufe nie vor 9 Uhr“). Sie gelten für den Head und seine Mitarbeiter. Ein Vorschlag des Agenten wird erst mit deinem Klick zum Merksatz.',
    beispiel: 'Du lehnst einen Vorschlag mit „zu förmlich“ ab. Der Agent schlägt vor, sich „Kunden werden geduzt“ zu merken — du bestätigst.',
  },
  'head.abschnitt.leistung': {
    was: 'Zahlen zur Arbeit des Heads: Annahmequote seiner Vorschläge, Läufe, Kosten je Ergebnis und Erfolg je Skill. Gemessen werden Agenten, nie Menschen.',
    beispiel: 'Annahmequote 80 % heißt: Von zehn Vorschlägen hast du acht angenommen. Sinkt sie, passt der Auftrag oder die Anleitung nicht mehr.',
  },
  'head.abschnitt.einstellungen': {
    was: 'Modell, Aufwand, Autonomie, Budget, zuständige Person, an/aus und Not-Aus dieses Heads. Ändern dürfen volle Mitglieder des Haushalts (bei privaten Heads nur die Person selbst).',
    beispiel: 'Du hebst das Budget des Head of Finance auf 30 € an, weil er im Monatsabschluss mehr Läufe braucht.',
  },

  // ── Dialoge in der Agenten-Werkstatt ───────────────────────────────────────────────────────────────────────────────────
  'agenten.freigabePflicht': {
    was: 'Jede Wirkung dieses Skills geht als Vorschlag in die Freigaben, auch wenn das Werkzeug an sich frei wäre. Lockern geht nie — nur dieser Skill wird strenger.',
    beispiel: 'Ein Skill legt Aufgaben an, ein Werkzeug, das sonst frei ist. Mit Freigabe-Pflicht erscheint jede neue Aufgabe erst als Vorschlag und wird mit deinem Klick angelegt.',
    an: 'Jede Wirkung braucht deinen Klick.',
    aus: 'Der Skill handelt so, wie es das Werkzeug erlaubt — Freigabe-Werkzeuge bleiben trotzdem Vorschläge.',
  },
  'agenten.skill.ausloeser': {
    was: 'Wann der Skill läuft: von Hand (du rufst ihn mit /name auf), nach einem Zeitplan (mit Bestätigung in Klartext) oder bei einem Ereignis. Zeitpläne laufen nur, wenn die Hintergrund-KI erlaubt ist.',
    beispiel: 'Der Skill „Wochenreview“ läuft montags um 8 Uhr. Er liest die Zahlen, schreibt drei Sätze und legt einen Vorschlag in die Freigaben.',
    daten: 'Jeder Lauf ist ein bezahlter KI-Aufruf — Zeitpläne kosten also Guthaben, auch wenn du nicht hinsiehst.',
  },
  'agenten.skill.eingabefelder': {
    was: 'Was der Skill beim Start fragt. Ein Pflichtfeld (Schalter rechts in der Zeile) muss ausgefüllt sein, sonst startet der Skill nicht.',
    beispiel: 'Der Skill „Angebot vorbereiten“ fragt „Kunde“ (Pflicht) und „Hinweise“ (freiwillig). Ohne Kunde startet er nicht.',
  },
  'agenten.skill.ergebnis': {
    was: 'Wohin das Ergebnis geht: als Vorschlag in die Freigaben oder als Thread, den du liest. Die Freigabe-Pflicht darunter macht den Skill strenger, nie lockerer.',
    beispiel: 'Ein Skill, der Aufgaben anlegt, liefert sein Ergebnis „als Vorschlag in die Freigaben“: Jede Aufgabe wartet auf deinen Klick.',
  },
  'agenten.skill.kostengrenze': {
    was: 'Eine Obergrenze in Euro für einen einzelnen Lauf dieses Skills. Leer heißt: keine Grenze für den einzelnen Lauf (das Monatsbudget des Heads gilt trotzdem).',
    beispiel: 'Bei 0,50 € hält ein Lauf an, sobald er so viel gekostet hat. Er steht dann mit einem Grund als Fehler im Thread — so siehst du, dass die Grenze gegriffen hat.',
    daten: 'Schützt vor Ausreißern, etwa wenn ein Skill sehr lange Texte lesen soll.',
  },
  'brain.uebernahme.auftrag': {
    was: 'Übernimmt den Auftragstext aus der Notiz im Brain als Auftrag des Heads. Eigene Aufträge werden nur ersetzt, wenn du es ausdrücklich ankreuzt.',
    beispiel: 'In deiner Notiz „Sales Brain“ steht beschrieben, wie der Vertrieb arbeitet. Du übernimmst sie als Auftrag des Head of Sales.',
    an: 'Der Auftrag aus der Notiz wird zum Auftrag des Heads.',
    aus: 'Der Head behält seinen bisherigen Auftrag.',
  },
  'brain.uebernahme.stufe': {
    was: 'Stellt die Modellstufe des Heads auf den Wert aus der Notiz.',
    beispiel: 'Die Notiz sagt „stark“, der Head läuft heute „ausgewogen“. Du übernimmst — er rechnet danach gründlicher und teurer.',
    an: 'Die Modellstufe wird auf den Wert der Notiz gesetzt.',
    aus: 'Die Stufe bleibt, wie sie heute ist.',
    daten: 'Stärker bedeutet höhere Kosten je Antwort.',
  },
  'brain.uebernahme.mitarbeiter': {
    was: 'Schaltet den Mitarbeiter aus der Notiz ein oder legt ihn neu an.',
    beispiel: 'Die Notiz nennt einen Mitarbeiter „Recherche“. Du hakst ihn an: Er erscheint unter dem Head und kann Aufträge annehmen.',
    an: 'Der Mitarbeiter wird eingeschaltet bzw. neu angelegt.',
    aus: 'Der Mitarbeiter bleibt, wie er ist.',
  },
  'brain.uebernahme.wissen': {
    was: 'Ordnet den genannten Ordner oder die Notiz dem Head als Wissen zu. Private Notizen gehen nie an Agenten.',
    beispiel: 'Du übernimmst den Ordner „Playbooks“. Der Head findet dort künftig sein Fachwissen und nennt die Quelle.',
    an: 'Der Ordner bzw. die Notiz wird dem Head als Wissen zugeordnet.',
    aus: 'Es gibt keine Zuordnung.',
  },

  // ── Markttraktion, Netzwerken, Unternehmen ─────────────────────────────────────────────────────────────────────────────
  'crm.einwilligungMail': {
    was: 'Hält fest, dass die Person ausdrücklich zugestimmt hat, E-Mails von dir zu bekommen — mit dem Wortlaut der Frage und der Antwort. Eine Visitenkarte ersetzt das nicht.',
    beispiel: 'Im Gespräch fragst du: „Darf ich dir unseren Newsletter schicken?“ — „Ja, gern.“ Du trägst genau das als Wortlaut ein. Erst damit wird die Mail-Ampel grün.',
    an: 'Werbliche Mails an diese Person sind zulässig (Newsletter nur mit Double-Opt-in).',
    aus: 'Keine werbliche Mail. Persönliche Antworten auf Anfragen gehen weiter.',
    daten: 'Zeitpunkt, Person und Wortlaut werden unveränderlich festgehalten (Nachweis).',
  },
  'crm.systemereignisse': {
    was: 'Blendet automatische Einträge ein: Stufenwechsel, Übergaben, Systemhinweise. Normal sieht man nur Notizen, Mails, Anrufe, Meetings und Aufgaben.',
    beispiel: 'Du willst wissen, wann ein Deal von „Angebot“ auf „Abschluss“ rückte: Mit „an“ erscheint der Stufenwechsel mit Datum im Verlauf.',
    an: 'Der Verlauf zeigt auch automatische Ereignisse.',
    aus: 'Nur die Dinge, die Menschen getan haben.',
  },
  'netzwerken.gespraech': {
    was: 'Du hast die Person persönlich gesprochen. Nur dann gibt es morgen einen Danke-Entwurf. Ohne Gespräch bekommst du keine Danke-Mail, und beim ersten Kontakt gibst du den Datenschutzhinweis.',
    beispiel: 'Du hast beim Abend jemanden nur die Visitenkarte aus dem Korb gezogen, nicht gesprochen. Du stellst auf „aus“: Es gibt keinen Danke-Entwurf, nur den Hinweis zum Datenschutz.',
    an: 'Morgen liegt ein Danke-Entwurf bereit (nur als Entwurf; du schickst ihn selbst).',
    aus: 'Keine Danke-Mail — Werbung ohne Anlass ist nicht zulässig.',
  },
  'netzwerken.handy': {
    was: 'Legt nach dem Erfassen einen Knopf bereit, mit dem du die Person in die Kontakte deines Handys übernimmst. Die Daten bleiben bis dahin im Browser.',
    beispiel: 'Du tippst „Auch im Handy speichern“ und dann auf den Knopf: Die Karte landet in Apple Kontakte (iCloud). Löschen und Auskunft dazu dort selbst.',
    an: 'Der Kontakt-Knopf liegt auf der Fertig-Seite bereit.',
    aus: 'Der Kontakt bleibt nur in MAKE OS.',
    daten: 'Im Handy liegt der Kontakt danach bei Apple (iCloud), nicht mehr nur bei euch.',
  },
  'unternehmen.stimmrecht': {
    was: 'Ob der Gesellschafter bei Beschlüssen mitstimmt. Beteiligung und Stimmrecht müssen nicht gleich sein.',
    beispiel: 'Eine Investorin hält 10 % ohne Stimmrecht: Sie bekommt ihren Anteil am Gewinn, entscheidet aber bei Beschlüssen nicht mit.',
    an: 'Der Gesellschafter zählt bei Beschlüssen mit.',
    aus: 'Er hält Anteile, stimmt aber nicht mit.',
  },
  // Beschluss-Buch (10.10.): Unternehmen › Beschlüsse & Satzung.
  'unternehmen.beschlussNummer': {
    was: 'Jeder Beschluss bekommt eine laufende Nummer je Gesellschaft und Jahr. Sie vergibt MAKE OS, sobald der Beschluss nicht mehr Entwurf ist, und sie ändert sich nie. Ältere Beschlüsse ohne gespeicherte Nummer werden nur in der Anzeige nach Datum gezählt (mit Sternchen). „PDF“ lädt das Buch zum Drucken.',
    beispiel: 'Im Februar gefasst, ist die Bestellung der Geschäftsführung „Nr. 1/2026“; die Kapitalerhöhung im März wird „Nr. 2/2026“. Ein verworfener Entwurf bekommt nie eine Nummer, ein gelöschter Beschluss hinterlässt eine Lücke.',
  },
  'unternehmen.beschlussStatus': {
    was: 'Wo der Beschluss steht: Entwurf (noch nicht gefasst), gefasst, angemeldet (beim Handelsregister), eingetragen, aufgehoben. Beim Wechsel auf „angemeldet“ bzw. „eingetragen“ trägt MAKE OS den Tag ein, wenn er leer ist.',
    beispiel: 'Die Satzungsänderung ist am 01.03. gefasst und am 10.03. über den Notar angemeldet. Steht sie nach 60 Tagen noch auf „angemeldet“, fragt der Recht-Check nach der Eintragung.',
  },
  'unternehmen.beschlussWirkung': {
    was: 'Ab wann der Beschluss wirkt. Leer heißt: ab dem Beschlusstag. Eine Satzungsänderung wirkt erst mit der Eintragung im Handelsregister — die neue Fassung bekommt dann den Tag der Eintragung als „gültig ab“.',
    beispiel: 'Die Bestellung einer Geschäftsführerin wird am 15.05. gefasst, soll aber erst ab 01.07. gelten: Wirkung ab 01.07. eintragen.',
  },
  'unternehmen.abstimmung': {
    was: 'Wer beteiligt war (Gesellschafter oder Organe dieser Gesellschaft) und wie abgestimmt wurde. Gerechnet wird nach Anteilen zum Zeitpunkt der Abstimmung, stimmrechtslose Anteile zählen nicht; Enthaltungen zählen nicht als abgegeben. Die Mehrheit ist der gesetzliche Regelfall — eure Satzung kann abweichen.',
    beispiel: 'Zwei Gesellschafter mit 15.000 € und 10.000 € Nennbetrag: Ja und Enthaltung ergibt 15.000 € Ja und 0 € Nein — angenommen. Bei einer Satzungsänderung braucht es drei Viertel der abgegebenen Stimmen.',
  },
  'unternehmen.beschlussFolgen': {
    was: 'Was aus einem gefassten Beschluss folgt — als Vorschläge in den Freigaben: Pflichten im Pflichten-Kalender (Handelsregister, Gesellschafterliste, Transparenzregister mit Frist), die neue Fassung von Gegenstand oder Satzung, Cap-Table anpassen. Von selbst nur für Beschlüsse der letzten 90 Tage; nachgetragene ältere nur über „Folgen vorschlagen“. Nichts passiert ohne deinen Klick.',
    beispiel: 'Kapitalerhöhung gefasst: Es kommen „Pflichten anlegen: Kapitalmaßnahme“, „Neue Fassung: Stammkapital“ und „Cap-Table anpassen“ in die Freigaben. Gibst du die Pflichten frei, stehen Notar, Gesellschafterliste und Transparenzregister mit Frist im Kalender.',
  },
  'unternehmen.beschlussImport': {
    was: 'Lädt ein Beschluss- oder Satzungs-PDF in die Unterlagen der Gesellschaft und liest den Text ohne KI: Datum, Art, Titel, Gegenstand, Stammkapital, Sitz — als Vorschlag, jede Fundstelle wörtlich mit Seite. Beteiligte erscheinen nur als Text. Übernommen wird erst mit deinem Klick.',
    beispiel: 'Du lädst die Niederschrift einer Gesellschafterversammlung hoch. Der Vorschlag zeigt „Datum 12.03.2026“ mit dem Satz „Bielefeld, den 12.03.2026“ als Fundstelle; mit „Als Beschluss übernehmen“ füllt sich das Formular, gespeichert wird erst beim Eintragen.',
    daten: 'Die Datei liegt verschlüsselt in der Ablage der Gesellschaft; der Text wird nur auf eurem Server gelesen und an niemanden geschickt.',
  },
  'unternehmen.beschlussVorlage': {
    was: 'Startvorlagen für typische Beschlüsse — neutral, mit Platzhaltern. Gefüllt wird nur, was im Register steht (Firmierung, Sitz, Register, Geschäftsführung, Stammkapital); alles andere bleibt „[…]“. Mustertext, keine Rechtsberatung: vor Verwendung prüfen.',
    beispiel: '„Kapitalerhöhung“ füllt Firma, Sitz und das bisherige Stammkapital ein und legt die Änderung „Stammkapital“ an; den neuen Betrag und den Übernehmer trägst du ein.',
  },
  'unternehmen.fassung': {
    was: 'Gegenstand, Satzung, Stammkapital, Sitz, Geschäftsführung und Firmierung mit Historie: Jede Änderung ist eine neue Fassung mit „gültig ab“ und Verweis auf den Beschluss — nie überschrieben. Eine heute gültige neue Fassung zieht den Steckbrief gleich mit.',
    beispiel: 'Der Gegenstand galt seit der Gründung; die Satzungsänderung wird am 20.04. eingetragen. Neue Fassung ab 20.04. — die alte bleibt in der Historie, „Stand am“ einem Tag davor zeigt weiter den alten Wortlaut.',
  },
  'unternehmen.fassungSteckbrief': {
    was: 'Der gültige Gegenstand des Unternehmens und die gültige Satzungsfassung, wie sie im Beschluss-Buch festgehalten sind. Ist eine Änderung schon beschlossen, aber noch nicht gültig, steht hier „neu ab …“.',
    beispiel: 'Gegenstand „Beratung und Software“, gültig ab 10.01.2023; die beschlossene Erweiterung gilt erst ab der Eintragung und steht bis dahin als „neu ab …“ darunter.',
  },
  'unternehmen.standAm': {
    was: 'Zeigt, was an einem Tag galt: je Merkmal die jüngste Fassung mit „gültig ab“ bis zu diesem Tag. Ohne festgehaltene Fassung steht der Wert aus dem Steckbrief, solange er nicht schon durch eine neuere Fassung ersetzt ist.',
    beispiel: 'Du wählst den 31.12. des Vorjahres und siehst den damaligen Sitz und das damalige Stammkapital — etwa für einen Vertrag, der an diesem Tag geschlossen wurde.',
  },
  // Unternehmen „in einem Blick“ (11.10.): jede Visualisierung mit Erklärung und Fallbeispiel.
  'unternehmen.blick.schild': {
    was: 'Je Gesellschaft ein Schild-Zeichen: rot nur, wenn eine Folge droht (eine gesetzliche Frist ist verstrichen, ein Schutzrecht abgelaufen, ein rotes Risiko ohne Maßnahme); gelb, wenn etwas bald fällig ist; grau bei Lücken ohne Eile (Unterlagen fehlen, Risiken nicht bewertet); grün, wenn nichts zu tun ist. Darunter vier Balken — Dokumente, Pflichten, Risiken, Schutz — und höchstens drei Handgriffe, nach Folge und Frist geordnet.',
    beispiel: 'Bei einer Gesellschaft fehlen zehn Unterlagen, aber keine Frist ist verstrichen: Das Schild bleibt grau, oben steht „Satzung ablegen“. Verstreicht die Offenlegung des Jahresabschlusses, wird es rot und dieser Handgriff rückt nach vorn.',
  },
  'unternehmen.blick.jahresstrahl': {
    was: 'Zwölf Monate auf einer Linie — zwei zurück, zehn voraus. Jeder Punkt ist eine Frist aus dem Pflichten-Kalender oder bei Marken, Domains und Versicherungen. Die getönte Fläche sind die nächsten 90 Tage, der helle Strich ist heute. Rot heißt: eine gesetzliche Frist ist verstrichen; ein verstrichener Vorschlagstermin ist gelb. Die Fristen stehen ohnehin im Kalender; als Datei (.ics) könnt ihr sie zusätzlich mitnehmen.',
    beispiel: 'Im Juni liegt ein gelber Punkt „Jahresabschluss feststellen“, im Dezember ein grauer „Größenklasse bestimmen“. Mit „Als Kalenderdatei“ landen beide mit Erinnerung eine Woche vorher in einem anderen Kalender.',
  },
  'unternehmen.blick.matrix': {
    was: 'Jedes bewertete Risiko ist ein nummerierter Punkt: je weiter oben, desto wahrscheinlicher; je weiter rechts, desto schwerer. Das Feld trägt die Farbe, die die Bewertung ergibt — rot ab 15 Punkten (Eintritt mal Wirkung) oder bei „bestandsgefährdend“, gelb von 8 bis 14. Die Nummer 1 wiegt am schwersten; die Liste darunter öffnet das Risiko.',
    beispiel: 'Der Ausfall eines Großkunden ist „wahrscheinlich“ und „schwer“ (4 × 4 = 16): Punkt 1 im roten Feld oben rechts. Ein Domain-Verlust ist „selten“ und „spürbar“: ein Punkt unten links im grünen Feld.',
  },
  'unternehmen.blick.dokumente': {
    was: 'Der Ring zeigt, wie viel der Soll-Liste einer Gesellschaft abgelegt und aktuell ist — Pflicht und Empfehlung getrennt gezählt. Darunter höchstens drei Unterlagen, die zuerst dran sind: Abgelaufenes und Veraltetes vor Fehlendem, Pflicht vor Empfehlung, Gesellschaftsrecht vor dem Rest. Fehlende Unterlagen ohne Frist sind grau, nicht rot.',
    beispiel: 'Eine junge GmbH hat 6 von 30 Unterlagen: Der Ring ist zu einem Fünftel gefüllt, zuerst stehen Satzung, Gesellschafterliste und Transparenzregister.',
  },
  'unternehmen.blick.struktur': {
    was: 'Wer hält wen: oben die Gesellschafter, darunter die eigenen Gesellschaften, unten fremde Beteiligungen. Die Breite einer Linie zeigt den Anteil, die Zahl steht daneben; weichen die Stimmrechte ab, stehen sie in Klammern. An jeder eigenen Gesellschaft steht, wer heute die Geschäftsführung ist. Alles kommt aus den Einträgen unter Gesellschafter, Organe und Beteiligungen.',
    beispiel: 'Eine Holding hält 100 % der operativen Gesellschaft (dicke Linie) und 20 % an einer fremden Firma (dünn, gestrichelt).',
  },
  'unternehmen.blick.lebenslauf': {
    was: 'Die Geschichte einer Gesellschaft auf einer Linie, das Neueste oben, nach Jahren: Gründung und Eintragung, Beschlüsse mit Nummer, neue Fassungen von Gegenstand, Satzung, Kapital, Sitz und Geschäftsführung, Ein- und Austritte von Gesellschaftern, Organe, Beteiligungen und Ereignisse. Ein gestrichelter Kreis ist beschlossen, gilt aber erst später.',
    beispiel: 'Ganz unten „Gründung“, darüber „Nr. 1/2024 Bestellung der Geschäftsführung“, oben „Neue Fassung: Stammkapital 50.000 €“ aus der Kapitalerhöhung.',
  },
  'unternehmen.assistent': {
    was: 'Du sagst, was passiert ist — neue Geschäftsführung, Gesellschafterwechsel, Kapitalerhöhung, Umzug, neuer Name, neue Beteiligung, Gründung oder Auflösung. MAKE OS zeigt die ganze Kette von Schritten mit Frist und legt sie auf Klick an: den Beschluss als Entwurf im Beschluss-Buch und das Ereignis im Pflichten-Kalender, mit den angehakten Zusatz-Schritten. Nichts geht nach außen; keine Rechtsberatung.',
    beispiel: 'Neue Geschäftsführung ab 01.03.: Es entstehen der Beschluss-Entwurf „Bestellung“, die Anmeldung zum Handelsregister (Vorschlag binnen 14 Tagen), Briefbogen und Impressum, Vollmachten und Bank — jeweils mit Frist im Kalender.',
  },
  'unternehmen.kanzlei': {
    was: 'Was Kanzlei und Steuerbüro für den Abschluss des letzten Geschäftsjahres brauchen: Größenklasse und Zahlen im Profil, Jahresabschluss und Feststellungsbeschluss, Steuer-Stammdaten, ELSTER-Zertifikat, Verfahrensdokumentation, Gesellschafterliste, Liquiditätsplanung. Ein Haken heißt: liegt in MAKE OS vor. Die Mappe für die Kanzlei nimmt die offenen Punkte als Fragen mit.',
    beispiel: 'Sechs von acht Punkten liegen vor; offen sind die Feststellung des Jahresabschlusses und die Verfahrensdokumentation. Die Mappe fragt genau danach.',
  },

  // ── Finanzplanung ──────────────────────────────────────────────────────────────────────────────────────────────────────
  'finanzplan.istJanSep': {
    was: 'Blendet die IST-Monate Januar bis September (die bereits abgeschlossenen) in der Tabelle ein oder aus. Sie sind die Historie, auf der der Plan aufbaut.',
    beispiel: 'Du vergleichst nur die kommenden Monate. Du schaltest die Historie aus: Die Tabelle wird schmaler und die Plan-Spalten stehen links.',
    an: 'Die Monate der Historie erscheinen mit den echten Werten.',
    aus: 'Nur der Plan ab dem ersten Planmonat.',
  },
  'finanzplan.nurOhneZuordnung': {
    was: 'Zeigt nur Buchungen, die noch keiner Planzeile zugeordnet sind. Die Zahl in Klammern sagt, wie viele es sind.',
    beispiel: 'Nach dem Kontoauszug-Import stehen 12 Buchungen offen. Mit dem Schalter siehst du nur diese zwölf und ordnest sie zu.',
    an: 'Die Liste ist kurz — nur Offenes.',
    aus: 'Alle Buchungen des Monats.',
  },
  'finanzplan.zuordnungMerken': {
    was: 'Merkt sich die Zuordnung für den Empfänger. Künftige Buchungen desselben Empfängers werden von selbst derselben Planzeile zugeordnet — auch rückwirkend.',
    beispiel: 'Du ordnest „Beispiel Software GmbH“ der Zeile „Software“ zu. Mit Merken landen alle früheren und künftigen Buchungen dort.',
    an: 'Die Regel gilt für alle Buchungen dieses Empfängers (rückwirkend, nicht mit Rückgängig zurückzunehmen).',
    aus: 'Nur diese eine Buchung wird zugeordnet.',
  },
  'finanzplan.darlehenAbloesen': {
    was: 'Legt im Szenario fest, dass ein Partnerdarlehen im Ausstiegsmonat zurückgezahlt wird.',
    beispiel: 'Im Ausstieg fließen 500.000 €. Mit „ablösen“ fließt ein Teil davon als Rückzahlung an den Darlehensgeber, bevor der Rest ausgeschüttet wird.',
    an: 'Das Darlehen wird mit dem Ausstieg zurückgezahlt.',
    aus: 'Das Darlehen läuft weiter wie geplant.',
  },
  'finanzplan.bausteine': {
    was: 'Bausteine sind die Umsätze und Kosten, aus denen der Plan besteht (Produkt, Stelle, Software, Miete). „An“ schaltet einen Baustein in der Rechnung ein oder aus — ohne ihn zu löschen.',
    beispiel: 'Du prüfst, ob eine neue Stelle ab Februar tragbar ist. Du schaltest den Baustein „Stelle Vertrieb“ ein und siehst sofort, wie sich Liquidität und Ergebnis verändern.',
    an: 'Der Baustein zählt im Szenario mit.',
    aus: 'Er bleibt gespeichert, rechnet aber nicht mit.',
  },
  'finanzplan.steuerSchalter': {
    was: 'Ja/Nein-Regeln der Steuerrechnung — zum Beispiel, ob ein Verlust die Steuer der Folgejahre mindert (Verlustvortrag) oder ob Gehälter in die Einkommensteuer einbezogen werden (Progression). „(Vorgabe)“ heißt: noch nicht von dir gesetzt.',
    beispiel: 'Das Jahr 2026 macht 40.000 € Verlust. Mit „Verlust mindert die Folgejahre“ auf ja fließt er in die Steuer von 2027 ein und senkt sie; mit nein bleibt er ohne Wirkung.',
    an: 'Die Regel wird in der Steuerrechnung angewendet (Näherung, keine Steuerberatung).',
    aus: 'Die Rechnung lässt die Regel weg.',
  },
  'finanzplan.steuer': {
    was: 'Welche Steuern für die Gesellschaft berechnet werden und mit welchen Sätzen. Leere Felder gelten als Vorgabe (grauer Wert); eingetragene überlagern sie. Das sind Näherungen — keine Steuerberatung.',
    beispiel: 'Der Gewerbesteuer-Hebesatz deiner Gemeinde weicht von der Vorgabe ab. Du trägst ihn ein; die Rechnung nimmt ihn sofort, „zurücksetzen“ geht auf die Vorgabe.',
  },
  // Nachgezogen bei der Zusammenführung (10.10.): Schalter aus Markttraktion › Planung und Unternehmen › Schild.
  'planung.kanalAktiv': {
    was: 'Ob dieser Leadkanal in der Planung mitrechnet und neue Leads ihm zugeordnet werden.',
    beispiel: 'Eine Messe läuft nur im Frühjahr: Im Sommer schaltest du den Kanal aus, die Wochenziele verteilen sich auf die übrigen Kanäle.',
    an: 'Der Kanal zählt im Rückwärts-Trichter, im Kreislauf und im Scoreboard.',
    aus: 'Der Kanal bleibt mit seiner Geschichte erhalten, rechnet aber nicht mehr mit.',
  },
  'schild.beraten': {
    was: 'Ob die Steuererklärungen der Gesellschaft über ein Steuerbüro laufen — davon hängt die Abgabefrist ab.',
    beispiel: 'Mit Steuerbüro rechnet der Pflichten-Kalender die längere Frist; ohne die reguläre.',
    an: 'Die Fristen für Erklärungen werden mit der verlängerten Frist gerechnet.',
    aus: 'Es gilt die reguläre Abgabefrist.',
  },
  'schild.kreativeHonorare': {
    was: 'Ob die Gesellschaft regelmäßig selbständige Kreative beauftragt (Design, Text, Foto) — das kann eine Abgabe zur Künstlersozialkasse auslösen.',
    beispiel: 'Ihr lasst jeden Monat Grafiken extern gestalten: Der Pflichten-Kalender erinnert an die jährliche Meldung.',
    an: 'Die Meldung zur Künstlersozialkasse steht im Pflichten-Kalender.',
    aus: 'Keine Erinnerung dazu.',
  },
  'schild.marke.inhaber': {
    was: 'Ob die Marke auf die Gesellschaft eingetragen ist (und nicht auf eine Person).',
    beispiel: 'Eine Marke steht noch auf einer Privatperson: Die Ampel zeigt das als Lücke, damit sie übertragen wird.',
    an: 'Gilt als sauber dokumentiert.',
    aus: 'Die Ampel meldet „Inhaber prüfen“.',
  },
  'schild.domain.auto': {
    was: 'Ob sich die Domain beim Anbieter automatisch verlängert.',
    beispiel: 'Ohne automatische Verlängerung erinnert der Kalender rechtzeitig vor dem Ablauf.',
    an: 'Keine Ablauf-Erinnerung nötig, nur ein Hinweis zur Zahlung.',
    aus: 'Vor dem Ablauf kommt eine Erinnerung in Kalender und Glocke.',
  },
  'schild.domain.zweiFaktor': {
    was: 'Ob das Konto beim Domain-Anbieter mit einem zweiten Faktor geschützt ist. Zugangsdaten selbst speichert MAKE OS nie.',
    beispiel: 'Ohne zweiten Faktor könnte jemand mit einem erratenen Passwort die Domain umleiten — die Ampel weist darauf hin.',
    an: 'Gilt als geschützt.',
    aus: 'Die Ampel meldet „zweiten Faktor einrichten“.',
  },
  'schild.domain.zugang': {
    was: 'Ob der Zugang zum Domain-Konto für den Notfall hinterlegt ist (z. B. im Passwort-Manager eurer Firma), damit ihr nicht ausgesperrt seid.',
    beispiel: 'Fällt eine Person aus, kommt die andere trotzdem an die Domain-Einstellungen.',
    an: 'Gilt als abgesichert.',
    aus: 'Die Ampel meldet „Notfallzugang klären“.',
  },
  'schild.domain.inhaber': {
    was: 'Ob die Domain auf die Gesellschaft eingetragen ist (und nicht auf eine Person oder Agentur).',
    beispiel: 'Die Domain läuft noch über eine Agentur: Die Ampel zeigt das, damit sie auf die Gesellschaft umgezogen wird.',
    an: 'Gilt als sauber dokumentiert.',
    aus: 'Die Ampel meldet „Inhaber prüfen“.',
  },
  // ── Social (Markttraktion › Marketing › Social, 30.10.) ──────────────────────────────────────────────────────────
  'social.agent': {
    was: 'Der Redaktions-Agent füllt im Takt (alle 6 Stunden, zwischen 6 und 22 Uhr) die freien Termine des Redaktionsplans mit Entwürfen. Was die Leitplanken erlauben, plant er ein — alles andere wartet auf eure Freigabe.',
    beispiel: 'Der Plan sieht dienstags und donnerstags um 9 Uhr einen Beitrag vor: Am Montagabend liegen beide Entwürfe bereit, ein freigegebenes Format geht zum Termin raus.',
    an: 'Der Agent schreibt Entwürfe für die freien Termine.',
    aus: 'Es entstehen keine Entwürfe von selbst; ihr schreibt und plant selbst.',
  },
  'social.autoReel': {
    was: 'Neue Videos im gewählten Album werden ohne Klick zu Reel-Entwürfen mit Untertiteln, Schnittvorschlag, Hook und Beschriftung und landen im nächsten freien Termin. Nur Videos der letzten 14 Tage, höchstens zwei je halbe Stunde. Raus geht nichts ohne eure Freigabe.',
    beispiel: 'Nach einem Event lädt jemand fünf Clips ins Album: Wenig später liegen Reel-Entwürfe im Kalender und warten auf die Freigabe.',
    an: 'Neue Videos des Albums werden zu Reel-Entwürfen.',
    aus: 'Reels entstehen nur in der Werkstatt per Hand.',
  },
  'social.dmsAuto': {
    was: 'Im Modus „Auto“ beantwortet Manni auch Direktnachrichten selbst — nur einfache Fragen und nur innerhalb von 24 Stunden nach der Nachricht der Person. Alles Heikle wird ein Entwurf für euch.',
    beispiel: 'Jemand fragt per Nachricht, wann der nächste Beitrag zur Reihe kommt: Manni antwortet kurz. Eine Beschwerde bleibt als Entwurf liegen.',
    an: 'Einfache Direktnachrichten beantwortet Manni selbst; die erste automatische Nachricht trägt den KI-Hinweis.',
    aus: 'Direktnachrichten bekommen nur Vorschläge, ihr antwortet per Klick.',
  },
  // ── Vision Control (Audit 18.12.): die Abschnitte der rechten Spalte ──────────────────────────────────────────────
  'manni.heuteWichtig': {
    was: 'Die drei wichtigsten Aufgaben des Business für heute — festgelegt oder vorgeschlagen, nach Dringlichkeit und Wichtigkeit. Kritische pulsieren.',
    beispiel: 'Ein Angebot läuft morgen ab, eine Rechnung ist überfällig und ein Termin will vorbereitet werden: Genau diese drei stehen oben.',
  },
  'manni.geradePassiert': {
    was: 'Was gerade in der Firma geschieht — neue Leads, Zahlungseingänge, abgelaufene Angebote. Nur die Art des Ereignisses, nie Namen oder Beträge; der Klick öffnet den Eintrag.',
    beispiel: 'Steht dort „Zahlungseingang“ in Grün, ist eine Rechnung bezahlt worden. Ein Klick öffnet sie.',
  },
  'manni.laufendeAuftraege': {
    was: 'Größere Aufträge gibt Manni an den zuständigen Head. Hier siehst du je Auftrag den Plan in Schritten: was fertig ist, was gerade läuft und was auf dein Ja wartet. Wurde ein Auftrag unterbrochen, geht er mit „Weitermachen“ an derselben Stelle weiter. Darunter steht, wie viele eigene Regeln du hast.',
    beispiel: 'Du bittest Manni, ein Kundengespräch vorzubereiten: Der Auftrag steht hier mit vier Schritten, der zweite läuft. Steht dort „wartet auf dein Ja“, liegt der Plan als Karte unter Freigaben.',
  },
  'manni.freigaben': {
    was: 'Alles, was Manni oder die Heads vorbereitet haben und deine Zustimmung braucht. Jede Karte sagt, was passiert, wofür und ob es nach außen geht oder Geld betrifft. Nichts verlässt das System ohne deinen Klick.',
    beispiel: 'Eine Karte „Zahlungserinnerung an die Beispiel GmbH“ mit dem Hinweis „geht nach außen“: Erst dein Klick auf „Freigeben“ verschickt sie.',
  },
  // ── Vision Control · die neue Hülle (18.12., Paket F3b) ──────────────────────────────────────────────────────────
  // 21.12.: Mannis Stimme aus der Wolke (Business).
  'manni.stimme': {
    was: 'Im Bereich Business liest Manni mit einer Server-Stimme vor, die auf jedem Gerät gleich klingt. Dafür geht nur der vorzulesende Satz an den Sprachdienst; im Bereich Privat liest immer das Gerät selbst. Antwortet der Dienst nicht oder ist die Monatsgrenze erreicht, spricht Manni sofort mit der Stimme des Geräts weiter.',
    beispiel: 'Du fragst im Business „Wie stehen wir diese Woche?“: Manni antwortet mit der Server-Stimme. Wählst du in der Liste eine Stimme des Geräts, bleibt es bei dieser, bis du wieder die Server-Stimme nimmst.',
  },
  'manni.modus': {
    was: 'Vision Control gibt es zweimal: Business für die Firma, Privat für Gesundheit, Routinen, Familie und Haushalt. Jeder Modus hat seine eigenen Gespräche, Zahlen und Freigaben — nichts mischt sich. Gewechselt wird nur, wenn du hier klickst; Manni wechselt nie von selbst.',
    beispiel: 'Du sprichst im Business über die Pipeline und klickst dann auf „Privat“: Die Farbe wird wärmer, Manni begrüßt dich neu, und die Liste zeigt nur deine privaten Gespräche.',
  },
  'manni.schritte': {
    was: 'Der Ablauf, den Manni gerade mit dir führt — jeder Schritt mit seinem Stand: erledigt, läuft, wartet auf dein Ja, übersprungen oder ging nicht. Was hier steht, sagt der Server; ein Klick auf einen Schritt öffnet den passenden Eintrag auf der Bühne. Über den Schritten stehen die möglichen Ergebnisse des aktuellen Schritts als Knöpfe: Ein Klick hält es fest, ohne dass du es Manni erst sagen musst.',
    beispiel: 'Eine Power Hour mit sechs Schritten: zwei sind abgehakt, der dritte leuchtet. Steht bei einem Schritt „Dein Ja“, führt der Klick zur Karte unter „Wartet auf dich“.',
  },
  // 19.12. (Tempo): der Schalter an der Schritt-Leiste — je Gerät.
  'manni.akteFolgt': {
    was: 'Wechselt der aktuelle Schritt eines Ablaufs, öffnet sich sein Eintrag von selbst auf der Bühne — zum Beispiel die Akte der nächsten Person. Das gilt nur für dieses Gerät. Beim ersten Laden öffnet sich nie etwas, und solange du in einer Seite tippst, bleibt sie stehen.',
    beispiel: 'In der Power Hour klickst du bei der dritten Karte auf „Nicht erreicht“: Der Schritt ist abgehakt, und die Akte der vierten Person steht sofort da.',
    an: 'Nach jedem Ergebnis steht der nächste Eintrag ohne weiteren Klick auf der Bühne.',
    aus: 'Die Bühne bleibt, wie sie ist. Ein Klick auf einen Schritt öffnet seinen Eintrag wie bisher.',
  },
  // 19.12. spät: „Klarer Bildschirm“ — je Gerät (components/os/manni/klar-zustand.ts).
  'manni.autonomie.aufgaben': {
    was: 'Ob Manni eigene Aufgaben, die du ihm im Gespräch nennst, direkt anlegt oder erst als Karte zum Freigeben hinlegt. Gilt nur für dich und nur in diesem Bereich.',
    beispiel: 'Du sagst „Leg mir die Aufgabe Unterlagen sortieren für Freitag an“: mit „selbst“ steht sie sofort in deinen Aufgaben und unten unter „Heute selbst gemacht“.',
    an: 'Manni legt deine eigenen Aufgaben direkt an (höchstens 30 am Tag). Aufgaben für andere Personen bleiben immer eine Karte.',
    aus: 'Jede Aufgabe kommt erst als Karte; angelegt wird nach deinem Ja.',
  },
  'manni.autonomie.notizen': {
    was: 'Ob Manni Notizen, die du ihm diktierst, direkt im Brain ablegt oder erst als Karte hinlegt.',
    beispiel: 'Du sagst „Notiere: Idee für das Treffen im März“: mit „selbst“ liegt die Notiz sofort im Brain.',
    an: 'Notizen landen direkt im Brain. Hat Manni vorher fremden Text gelesen (Mail, Dokument), bleibt es trotzdem eine Karte.',
    aus: 'Jede Notiz kommt erst als Karte.',
  },
  'manni.ansichtKlar': {
    was: 'Wie Vision Control am Rechner aussieht. „Klar“ zeigt nur Manni, den Gruß und eine schwebende Eingabe; Gespräch, Freigaben, „Läuft“ und „Heute wichtig“ erscheinen, wenn sie gebraucht werden oder du oben auf ihr Symbol klickst, und blenden nach etwa zehn Sekunden Ruhe wieder aus. „Alles offen“ ist die frühere Ansicht mit festen Spalten links und rechts. Gilt nur für dieses Gerät.',
    beispiel: 'Du tippst eine Frage: Frage und Antwort stehen als Blase neben Manni. Legt er eine Karte an, bleibt sie stehen, bis du entschieden hast — danach wird der Bildschirm wieder ruhig. Ein roter Punkt am Symbol „Freigaben“ sagt, dass etwas mit Geld oder Löschen wartet.',
    an: 'Klarer Bildschirm: nur Manni und die Eingabe, alles andere blendet bei Bedarf ein. Tasten: „/“ ins Feld, G = ganzes Gespräch, Esc schließt.',
    aus: 'Alles offen: Gespräch links und „Wartet auf dich“ rechts stehen fest wie bisher.',
  },
  'manni.gespraechsmodus': {
    was: 'Ein Gespräch mit Manni wie mit einem Menschen: du redest, er antwortet laut in wenigen Sätzen, danach hört er dir wieder zu. Fällst du ihm ins Wort, hört er auf zu lesen und hört dir zu. Zum Beenden sag „danke, das war’s“, „Ende“ oder „stopp“, drück Esc oder den Knopf — nach zweimal Stille endet es von selbst. Der Ton wird auf unserem Server abgeschrieben und sofort gelöscht.',
    beispiel: 'Du sagst „Was steht heute an?“ — Manni antwortet in zwei Sätzen und hört wieder zu. Legt er eine Karte an, sagt er „Soll ich die Aufgabe anlegen? Sag ja oder nein“; ein „ja“ wirkt nur auf genau diese Karte. Geht etwas nach außen oder um Geld, sagt er „bitte tipp auf Ja“ — das bleibt dein Klick.',
  },
  'manni.wasKannIchSagen': {
    was: 'Die Sätze, mit denen du über Manni führst — nach Gruppen: Tag beginnen, Leads, Termine, Angebote, Nachfassen, Pipeline, Kampagnen, Netzwerk, Automatik, Auswertung, Planen, Geld & Was-wäre-wenn, Fokus. Im Modus Privat stehen nur die Sätze, die dort gehen (Planen, Geld des Haushalts, Fokus). Ein Klick setzt den Satz ins Eingabefeld; gesendet wird erst, wenn du ihn abschickst. Was etwas verändert, kommt immer als Karte zum Ja.',
    beispiel: 'Du tippst auf „Mach ein Angebot für die Beispiel GmbH über den Strategie-Workshop“, ersetzt Firma und Produkt durch deine und sendest — Manni legt den Angebots-Entwurf als Karte ab, die du freigibst oder änderst.',
  },
  'manni.laeuft': {
    was: 'Was gerade für dich läuft: die geführten Abläufe dieses Modus mit ihrem Fortschritt und darunter die Aufträge, die Manni an die Heads gegeben hat.',
    beispiel: '„Follow-up-Runde · 3 von 5“ mit einem Balken: drei Schritte sind erledigt, zwei kommen noch. Der zuletzt bewegte Ablauf steht unten in der Schritt-Leiste.',
  },
  'manni.wartetAufDich': {
    was: 'Alles, was Manni vorbereitet hat und erst mit deinem Ja wirkt — Mails, Termine mit Einladung, Rechnungen, Löschungen. Jede Karte sagt, was passiert und ob es nach außen geht oder Geld betrifft.',
    beispiel: 'Eine Karte „Angebot stellen“ mit dem Hinweis „geht nach außen“: Erst dein Klick auf „Ja, freigeben“ verschickt es.',
  },
  'manni.eineZahl': {
    was: 'Die eine Zahl, die heute zählt: Brennt etwas (rot), steht das hier. Sonst die Leitzahl des Modus — im Business der Nordstern des Jahres, privat der Privat-Score. Gerechnet wird sie dort, wo sie herkommt; ein Klick öffnet sie.',
    beispiel: 'Sind zwei Rechnungen überfällig, steht morgens „Überfällig · 2“ groß unter dem Gruß — nicht der Umsatz.',
  },
  // ── Vision Control · Morgen-Briefing über der Welt (18.12., Paket B1) ─────────────────────────────────────────────────
  'manni.weltBriefing': {
    was: 'Beim ersten Öffnen am Tag läuft das Briefing in Kapiteln. Im Business steht zuerst „Dein Tag“ — die eigene Lage bleibt stehen, bis du weitergehst. Danach erzählt Manni, was in der Welt los ist — Börse, Deutschland, die eigene Stadt, Weltlage, USA, Innovation & Tech —, und die Erde dreht zum Ort der Meldung. Dazu kommt ein Ort der Stadt mit einem Fakt; „Hineinsehen“ öffnet sein Luftbild. Die Überschriften kommen aus öffentlichen Nachrichten-Feeds, geholt im Morgenlauf; jede Meldung öffnet ihre Quelle. Mit „Briefing“ startet es jederzeit neu.',
    beispiel: 'Um sieben Uhr öffnest du Vision Control im Business: Zuerst stehen deine Termine und die Top 3 des Tages da. „Weiter“ dreht die Erde nach Frankfurt, darunter drei Überschriften zur Börse; dann geht es nach Berlin und in die Welt.',
    daten: 'Abgerufen werden nur öffentliche Feeds; gespeichert nur Überschrift, Link, Zeit und Quelle für 36 Stunden. Luftbilder sind offene Daten der Länder und liegen nur auf dieser Instanz. Ein Modell schreibt die Kurzsätze nur, wenn die Hintergrund-KI an ist — sonst stehen die Überschriften selbst da.',
  },
  // ── Vision Control · Tagesbilanz am Abend (19.12.) ─────────────────────────────────────────────────────────────────
  'manni.tagesbilanz': {
    was: 'Ab 17 Uhr steht hier statt des Morgen-Briefings die Bilanz deines Tages — gerechnet aus deinen Daten, ohne KI: was DU heute erledigt hast (Aufgaben, im Business deine Anrufe, Gespräche und Nachrichten im CRM, abgeschlossene Abläufe mit ihren Zahlen), was für heute fällig war und noch offen ist, und die ersten drei Fälligkeiten von morgen. Jede Zeile öffnet den Ort, um den es geht; „Für heute weg“ blendet sie bis morgen aus. Business und Privat zählen getrennt.',
    beispiel: 'Um 18 Uhr steht da: „Heute erledigt — 4 Aufgaben erledigt, 3 Anrufe, Power Hour abgeschlossen (2 Gespräche, 1 Termin)“, darunter „Noch offen — 1 Aufgabe für heute noch offen, 2 Freigaben warten auf dein Ja“ und unter „Morgen“ die drei ersten Fälligkeiten mit Uhrzeit.',
    daten: 'Gezählt wird nur, was du selbst getan hast; Einträge anderer Personen und automatische Einträge zählen nicht. In Privat liest die Bilanz nichts aus dem CRM. Nichts geht an ein Modell; gespeichert wird nur auf deinem Gerät, dass du sie heute weggeklickt hast.',
  },
  'manni.weltQuellen': {
    was: 'Aus welchen öffentlichen Nachrichten-Feeds das Briefing liest — je Kapitel bis zu vier Adressen (nur https). Ab Werk stehen große öffentlich-rechtliche und Fach-Redaktionen drin; der Inhaber kann sie ersetzen. Leer heißt: zurück zur Vorgabe.',
    beispiel: 'Für „Innovation & Tech“ trägst du zusätzlich den Feed eines Fachmagazins ein. Ab dem nächsten Abruf stehen dessen Überschriften mit im Kapitel.',
  },
  // ── Vision Control · Brain (18.12.) ──────────────────────────────────────────────────────────────────────────
  'manni.brain': {
    was: 'Das Brain auf der Bühne: alle Notizen aus Obsidian und die Einträge von MAKE OS (Kontakte, Aufgaben, Ziele, Termine …) als Punkte, die Verlinkungen als Linien. Es ist kein dritter Modus — du siehst immer das Brain des gewählten Modus, im Business nichts Privates, im Privat nichts aus der Firma. Ein zweiter Klick oder Esc führt zurück.',
    beispiel: 'Du öffnest im Business das Brain und zeigst auf die Notiz „Preisstrategie“: Sie leuchtet mit allen Notizen und Deals auf, die auf sie verweisen. Ein Klick öffnet sie auf der Bühne, „Manni fragen“ legt die Frage ins Gespräch.',
  },
  'manni.brainDarstellung': {
    was: 'Drei Bilder derselben Punkte. „System“ zeigt alles als Sonnensystem um die Erde: jeder Bereich (oder jeder Notiz-Ordner) eine Bahn, innen das Schnelle wie Termine und Aufgaben, außen das Gewachsene wie Wissen; was in den letzten drei Tagen Neues bekam (eine Mail, eine Deal-Stufe), sendet Funkringe. „Netz“ zeigt die Verknüpfungen wie die Graph-Ansicht von Obsidian: Gruppen nach Ordner und Bereich, Stichworte auf Wunsch als eigene Knoten, frei ziehen und zoomen. „Kugel“ zeigt alles als Sternenkugel, sortiert nach Bereich.',
    beispiel: 'Im System klickst du auf die Bahn „Markttraktion“ — sie leuchtet auf, die anderen treten zurück, und unten steht, was dort zuletzt dazukam. Im Netz ziehst du einen Knoten an den Rand — die verlinkten Notizen folgen ihm wie an Fäden, und du siehst sofort, was zusammengehört.',
  },
  // ── Brain › Loops (22.12., lib/brain/wissens-loops.ts) ─────────────────────────────────────────────────────────────────────────
  'brain.loops': {
    was: 'Wissens-Loops recherchieren im Takt zu festen Themen (etwa KI, Märkte, Recht, Förderung) und legen jeden Fund als Vorschlag mit Fundstellen in die Brain-Inbox. Ins Brain kommt nur, was jemand annimmt. Die Vault-Pflege läuft ohne Modell und schlägt Aufräumarbeiten vor.',
    beispiel: 'Der Loop „Förderprogramme“ findet ein neues Programm, schreibt eine kurze Notiz mit Frist und Link zur offiziellen Seite und legt sie in die Inbox. Ihr lest sie, nehmt sie an — dann steht sie im Ordner für Förderung, und der Brain-Chat kennt sie.',
    daten: 'An das Modell gehen nur der Auftrag des Themas und ggf. Titel vorhandener Notizen, nie Personendaten. Die Web-Suche schickt Suchbegriffe an einen Suchdienst. Jeder Aufruf steht im KI-Protokoll.',
  },
  'brain.loopAn': {
    was: 'Schaltet diesen Loop für den Takt ein oder aus. Er läuft höchstens einmal je Zeitraum (Tag, Woche oder Monat) und nur, solange Hintergrund-KI, Web-Suche und Tagesbudget es erlauben.',
    beispiel: 'Du schaltest „Börse & Märkte“ ein: ab morgen früh liegt einmal am Tag eine Lage mit Zahlen und Quellen in der Inbox — nie eine Kauf- oder Verkaufsempfehlung.',
    an: 'Der Loop läuft im Takt, sobald er dran ist, und legt Vorschläge in die Inbox.',
    aus: 'Der Loop läuft nur, wenn ein Inhaber „Jetzt laufen“ drückt.',
  },
  'brain.loopTakt': {
    was: 'Wie oft der Loop läuft: täglich, wöchentlich (ab Montag) oder monatlich (ab dem Ersten). Pro Zeitraum entsteht höchstens ein Vorschlag, auch wenn der Takt öfter nachsieht.',
    beispiel: 'Stellst du „Wissenschaft“ von wöchentlich auf monatlich, kommt nur noch am Monatsanfang eine Übersicht — das spart Budget.',
  },
  'brain.loopJetzt': {
    was: 'Startet diesen Loop sofort, auch wenn er ausgeschaltet ist oder im Zeitraum schon lief. Web-Suche und Tagesbudget gelten trotzdem. Nur Inhaber dürfen das.',
    beispiel: 'Vor einem Termin zum Thema Förderung drückst du bei „Förderprogramme“ auf „Jetzt laufen“ — nach etwa einer Minute liegt der Vorschlag in der Inbox.',
  },
  'brain.loopBudget': {
    was: 'Die Obergrenze für alle Loops mit Modell an einem Tag: wie viele Läufe und wie viele Zeichen (Auftrag plus Antwort). Ist sie erreicht, warten die Loops bis morgen. Die Vault-Pflege zählt nicht mit.',
    beispiel: 'Mit sechs Läufen am Tag laufen bei acht eingeschalteten Loops die täglichen zuerst, die übrigen am nächsten Tag.',
  },
  'brain.loopStandort': {
    was: 'Die Region für den Loop „Region & Standort“, etwa eine Stadt oder ein Landkreis. Ohne Angabe läuft dieser Loop nicht.',
    beispiel: 'Trägst du deine Stadt ein, sammelt der Loop einmal in der Woche Neues aus Wirtschaft, Gründungsszene und Förderung dort.',
  },
  // ── Klarheit 22.12.: eingeklappte Karten in Pipeline, Mandate, Marketing ─────────────────────────────────────────────────────
  'pipeline.prognose': {
    was: 'Die Prognose der offenen Deals: Wert je Stufe, gewichtet mit der Wahrscheinlichkeit der Stufe, und wann die Abschlüsse erwartet werden. Sie ist eingeklappt, damit oben zuerst das Board mit den Deals steht; die Zahl im Titel ist der gewichtete Wert.',
    beispiel: 'Drei Deals in „Angebot“ zu je 10.000 € mit 50 % Wahrscheinlichkeit ergeben 15.000 € gewichtet. Du klappst die Prognose auf und siehst, dass zwei davon im nächsten Monat erwartet werden.',
  },
  'mandate.ueberblick': {
    was: 'Der Überblick über alle Mandate: laufende Mandate, Umsatz im Monat, anstehende Reviews und was zu Ende geht. Er ist eingeklappt, weil die Antwort oben schon die wichtigsten Zahlen nennt; die Zahl im Titel zählt offene Punkte.',
    beispiel: 'Oben steht „4 Mandate laufen, 1 Review fällig“. Willst du sehen, welches Mandat in diesem Monat endet, klappst du den Überblick auf.',
  },
  'marketing.aufsetzen': {
    was: 'Der Einrichtungs-Assistent für das Marketing in drei Schritten: Positionierung, erster Beitrag und erste Zielgruppe als Segment. Zugeklappt steht er als eine Zeile mit dem nächsten Schritt; die Felder öffnen sich erst nach dem Klick.',
    beispiel: 'Die Zeile sagt „Marketing aufsetzen · Schritt 2 von 3 · Erster Beitrag“. Ein Klick öffnet genau diesen Schritt, du planst den Beitrag und bist bei Schritt 3, der ersten Zielgruppe.',
  },
} as const satisfies Record<string, EinstellungsText>;
