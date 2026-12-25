// ─── MAKE OS — Was ist neu (18.10., Kevin: „jedes Mal, wenn ein Update gemacht wird, sagt ihr uns, dass ein Update war und zeigt, was neu
// ist — damit Malin auch immer Bescheid weiß“) ─────────────────────────────────────────────────────────────────────────────────────────────
// EINE Liste der Updates (neueste zuerst). Nach jedem Update sieht jede Person beim nächsten Öffnen EINMAL den Hinweis (UpdateHinweis.tsx),
// dauerhaft steht alles unter Einstellungen › Was ist neu (/os/neuigkeiten). Gelesen merkt sich der Server je Person (lib/neuigkeiten/server.ts).
//
// REGEL (CLAUDE.md › Was ist neu): JEDES Update, das nach `main` geht, bekommt hier oben einen Eintrag — in einfachen Sätzen für die Menschen,
// die damit arbeiten (kein Code, keine Branch-Namen). Die Texte sind Teil der Software und gehen an JEDE Instanz: keine Namen von Personen,
// keine Firmen, keine Beträge, keine privaten Inhalte (Wächter tests/neuigkeiten.test.ts). Jeder Punkt trägt seinen Bereich — ein Konto
// „nur Business“ bekommt Privat-Punkte nie (serverseitig, `neuigkeitenFuer`). `weg` nur über WEG bzw. eine Adresse unter /os.
//
// Rein (Server und Browser).

import { WEG } from '@/lib/wege';

export type NeuBereich = 'privat' | 'business' | 'alle';
export type NeuArt = 'neu' | 'besser' | 'behoben';
export interface NeuPunkt { text: string; bereich: NeuBereich; weg?: string }
export interface NeuAbschnitt { art: NeuArt; punkte: NeuPunkt[] }
export interface Neuigkeit {
  /** Feste Kennung (`u-JJJJ-MM-TT`, bei zwei Updates an einem Tag `…-2`) — nie ändern, sonst erscheint der Hinweis noch einmal. */
  id: string;
  /** Tag des Updates (JJJJ-MM-TT). */
  datum: string;
  titel: string;
  /** Ein, zwei Sätze für den Hinweis. */
  kurz: string;
  /** Fassung für ein Konto „nur Business“ (ohne Privat-Themen) — fehlt sie, gilt `kurz`. */
  kurzBusiness?: string;
  abschnitte: NeuAbschnitt[];
}

export const NEU_ART_NAME: Record<NeuArt, string> = { neu: 'Neu', besser: 'Besser geworden', behoben: 'Behoben' };

export const NEUIGKEITEN: readonly Neuigkeit[] = [
  {
    id: 'u-2026-12-25',
    datum: '2026-12-25',
    titel: 'Neues Aussehen: ruhig, klar, wie ein modernes Werkzeug',
    kurz: 'Die ganze Software trägt jetzt das neue Bild „Graphit“: ruhiges Schwarz, klare Symbole, Farbe nur dort, wo sie etwas bedeutet. Wenn Manni arbeitet, bleibt die Welt im Hintergrund. Unter Gesundheit richtet ihr jetzt alles Schritt für Schritt ein — auf Wunsch zusammen mit Manni.',
    kurzBusiness: 'Die ganze Software trägt jetzt das neue Bild „Graphit“: ruhiges Schwarz, klare Symbole, Farbe nur dort, wo sie etwas bedeutet. Wenn Manni arbeitet, bleibt die Welt im Hintergrund. Heute zeigt die nächsten 14 Tage als Bild.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Jede Seite im selben ruhigen Stil: freie Symbole in der Leiste, die gewählte Seite leise hinterlegt statt leuchtend umrandet.', bereich: 'alle' },
        { text: 'Unten liegt eine Zeile zu Manni: ein Klick, und ihr sagt ihm, was zu tun ist.', bereich: 'alle' },
        { text: 'In Vision Control bleibt die Welt im Hintergrund — die Software selbst ist schlicht und klar.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Heute zeigt die nächsten 14 Tage als Bild: je Tag eine Säule für die Termine, ein Punkt für den Ton — gelb wird es eng, rot steht eine Frist mit Folge oder eine kritische Aufgabe an. Darunter die drei dringendsten Punkte.', bereich: 'alle', weg: '/os' },
        { text: 'Oben im Briefing steht „Jetzt · als Nächstes“: was gerade läuft oder gleich kommt, und der nächste Punkt eurer Top 3.', bereich: 'alle', weg: '/os' },
        { text: '„Seit gestern“ im Business: neue Leads, Zahlungseingänge, Antworten auf Angebote und mehr — gezählt, mit einem Klick dorthin.', bereich: 'business', weg: '/os' },
        { text: 'Die Suche (⌘K) kann jetzt Befehle: Aufgabe oder Termin anlegen, Fokus starten, Bereich wechseln, Manni öffnen. Sie findet auch Termine, Rechnungen, Produkte und Brain-Notizen.', bereich: 'alle' },
        { text: 'Aufgaben mit der Tastatur: j und k wandern, x wählt aus, e hakt ab, c legt neu an. Mehrere ausgewählte Aufgaben erledigt ihr, verschiebt oder gebt sie weiter in einem Schritt — mit Rückgängig.', bereich: 'alle' },
        { text: 'Ein „?“ zeigt überall die Tastenkürzel der Seite.', bereich: 'alle' },
        { text: 'Manni fragt nach, statt zu raten: Ist eine Bitte mehrdeutig, legt er zwei bis vier Antworten als Knöpfe hin.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Manni findet frühere Gespräche über ein Stichwort und zeigt bei jeder Antwort, woher sie kommt — mit einem Klick auf die Quelle.', bereich: 'alle', weg: '/os/manni' },
        { text: '„Was kommt auf mich zu?“ — Manni zeigt die nächsten 14 Tage des Bereichs als Bild und nennt das Dringendste zuerst.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Gesundheit einrichten: oben unter Gesundheit zeigt ein Ring, wie viel schon steht, darunter jede Einstellung mit ihrem Stand und einem Klick dorthin.', bereich: 'privat', weg: '/os/gesundheit' },
        { text: '„Mit Manni einrichten“ geht die offenen Schritte mit euch durch — Ernährungsprofil, Sport-Ziel, Schlaf, Tages-Check-Fragen, Erholung, Routinen. Er fragt, schlägt vor, und erst euer Ja trägt etwas ein. Einwilligungen und WHOOP stellt ihr selbst ein.', bereich: 'privat', weg: '/os/gesundheit' },
        { text: '„Sag mir Bescheid, wenn …“ — Manni legt einen Wächter auf eine Kennzahl und meldet sich in der Glocke, sobald die Schwelle erreicht ist. Je Bereich getrennt, die Glocke nennt keine Werte.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Weniger Rauschen: Hinweise von Manni kommen höchstens dreimal am Tag einzeln, der Rest gesammelt. „Weniger davon“ in der Glocke schaltet eine Art auf gesammelt.', bereich: 'alle' },
      ] },
      { art: 'besser', punkte: [
        { text: 'Lädt ein Teil einer Seite einmal nicht, bleibt der Rest stehen — mit einem Knopf „Erneut versuchen“.', bereich: 'alle' },
        { text: 'Feiertage tragen im Kalender ihr Land.', bereich: 'alle' },
        { text: 'Business trägt jetzt ein ruhiges Blau statt Lila; der Bereichsschalter oben zeigt die Farbe nur als kleinen Punkt.', bereich: 'alle' },
        { text: 'Farbige Karten sind leiser, fünf Kennzahlen passen in eine Reihe, das Datum über der Erde ist immer lesbar.', bereich: 'alle' },
        { text: 'Was Manni selbst erledigen darf, liegt für Privat und Business getrennt. Hat er im Gespräch fremden Text gelesen (eine Mail, eine Website), erledigt er nichts selbst — dann gibt es immer eine Karte.', bereich: 'alle' },
      ] },
    ],
  },
  {
    id: 'u-2026-12-23',
    datum: '2026-12-23',
    titel: 'Mit Manni planen, Mails öffnen und alles klarer',
    kurz: 'Ihr könnt jetzt mit Manni per Stimme planen: „Passt der Plan?“ prüft Zeit, Geld und Aufgaben auf einmal. Manni öffnet Mails, zeigt zusammengehörende Dinge nebeneinander und antwortet mit Bild. Am Handy steht das Gespräch im Mittelpunkt.',
    kurzBusiness: 'Mit Manni per Stimme planen: „Passt der Plan?“ prüft Zeit, Geld und Aufgaben auf einmal. Manni öffnet Mails, zeigt zusammengehörende Dinge nebeneinander und antwortet mit Bild. Am Handy steht das Gespräch im Mittelpunkt.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Aufgaben je Firma: Jede eurer Gesellschaften hat ihren eigenen Aufgaben-Bereich. Oben seht ihr auf einen Blick, was offen, überfällig und in den nächsten 7 Tagen fällig ist, und wer was hat. Fällig setzt ihr per Tipp (Heute, Morgen, Freitag, Nächste Woche).', bereich: 'business', weg: '/os/aufgaben' },
        { text: 'Kalender klarer: In der Ansicht „Alle“ zeigt ein Buchstabe, wem der Termin gehört. Ein Klick auf den Tag öffnet ihn, vergangene Tage treten zurück. Beim Anlegen wählt ihr Tag und Dauer per Tipp.', bereich: 'alle', weg: '/os/kalender' },
        { text: 'Manni plant mit: „Plan mir die nächste Woche“ legt einen Wochenvorschlag mit Blöcken an, den ihr mit einem Klick in den Kalender übernehmt. Er ordnet unklare Kalender Privat oder Business zu und legt Fokuszeit, Abwesenheit und Arbeitsort an — jeweils als Karte.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Manni pflegt Events, Rechnungs-Entwürfe und den Liquiditätsplan: Checklisten-Punkte, Zielpersonen und Nachfassen eines Events, Texte und Daten eines Rechnungs-Entwurfs, Einnahmen eines Mandats im Liquiditätsplan — immer erst als Karte zum Ja.', bereich: 'business', weg: '/os/manni' },
        { text: 'Aufgaben je Firma per Satz: „Wer hat was in den Firmen?“ zeigt offen, überfällig und fällig je Gesellschaft. Manni legt Aufgaben direkt im Bereich einer Gesellschaft an, benennt Projekte und Listen um, pflegt Dateien und entscheidet Brain-Vorschläge mit euch.', bereich: 'business', weg: '/os/aufgaben' },
        { text: 'Manni darf Kleines selbst erledigen: Unter Vision Control › „Mehr“ schaltet ihr je Bereich ein, dass er eigene Aufgaben und Notizen im Brain ohne Karte anlegt. Was er selbst gemacht hat, steht dort mit Link zum Öffnen; Wirkung nach außen, Geld und Löschen bleiben immer eine Karte.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Planen per Stimme: „Plan die Woche“, „Wie weit sind die Meilensteine?“ oder „Was wäre, wenn wir einmalig mehr fürs Marketing ausgeben?“. Manni antwortet mit Ampeln für Zeit, Geld und Aufgaben und legt die nötigen Schritte als Karten hin.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Mails öffnen: „Zeig mir die Mails seit Montag“ oder „Was schreibt die Firma?“ — Manni öffnet die Mail ganz, fasst den Verlauf zusammen und bereitet Antwort oder Weiterleitung als Karte vor.', bereich: 'business', weg: '/os/manni' },
        { text: '„Zeig mir alles zu …“ öffnet Kontakt, Deal, letzte Mail und Angebot nebeneinander, mit einer Linie, die zeigt, was zusammengehört.', bereich: 'business', weg: '/os/manni' },
        { text: 'Morgen mit Manni: auf Wunsch kurz die Welt, dann euer Tag, die drei wichtigsten Kontakte und die offenen Freigaben.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Manni merkt sich, was ihr ihm sagt („merk dir …“), und kann eine Notiz für die Weiterentwicklung ablegen.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Manni kann Notizen im Brain korrigieren: „Ändere in der Notiz … den Abschnitt …“ oder „Trag im Brain bei … ein, dass …“. Er legt eine Karte mit vorher und nachher hin — geändert wird erst nach eurem Ja, und nie gelöscht.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Kampagnen-Reihen: Manni stellt Mails und Anrufe einer Reihe als eine Karte mit dem vollen Wortlaut hin. Stoppen und Zurücknehmen geht per Zuruf.', bereich: 'business', weg: '/os/markttraktion' },
        { text: 'Wochencheck für euch beide im Bereich Privat: Wünsche, Dank und Antworten stehen wörtlich auf der Karte.', bereich: 'privat', weg: '/os/familie' },
        { text: '„Woran Manni arbeitet“: Während Manni etwas erledigt, seht ihr jeden Schritt der Reihe nach — was er liest, öffnet und vorbereitet. Baut er einen Ablauf, erscheint er als kleiner Fluss. Am Ende steht „Das habe ich gemacht“.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Anruf vorbereiten: „Bereite mich auf den Anruf mit … vor“ zeigt letzten Kontakt, offenen Deal, letzten Einwand, Ziel, Eröffnung und zwei Fragen. In der Power Hour gibt es dafür einen Knopf.', bereich: 'business', weg: '/os/manni' },
        { text: '„Was soll ich als Nächstes im Vertrieb tun?“ nennt die drei wichtigsten Handgriffe, jeder mit fertiger Karte zur Freigabe.', bereich: 'business', weg: '/os/manni' },
        { text: 'In der Power Hour reicht „Mach ihm ein Angebot über …“ — der Entwurf liegt sofort als Karte bereit. Ein kurzer Satz nach dem Anruf genügt, damit Manni das Gespräch auswertet.', bereich: 'business', weg: '/os/manni' },
        { text: 'Neu im Vertrieb: hängende Deals, eingeschlafene Leads, Gründe für Gewinn und Verlust, ein Vertriebsbericht am Montag und ein Vertriebs-Block im Morgen-Briefing.', bereich: 'business', weg: '/os/markttraktion' },
        { text: 'Einwand-Training: „Wie antworte ich auf ‚zu teuer‘?“ nennt, welche Antwort bisher am besten gewirkt hat. Gespeicherte Besprechungs-Protokolle wertet Manni selbst aus und legt die Karten hin.', bereich: 'business', weg: '/os/manni' },
        { text: '„Wie war mein Tag?“ oder „Was ist heute noch offen?“: Manni zählt auf, was erledigt ist, was offen ist und was morgen ansteht — auch schon am Nachmittag.', bereich: 'alle', weg: '/os/manni' },
        { text: '„Schreib ihm eine Mail mit meinem Buchungslink“: Manni holt den Link eurer eigenen Buchungsseite und setzt ihn in den Entwurf. In der Power Hour legt er auf Zuruf auch gleich den Folgetermin als Karte hin.', bereich: 'business', weg: '/os/manni' },
        { text: 'Nach einem gewonnenen Deal erinnert Manni daran, nach einer Empfehlung zu fragen. Bleibt ein Angebot fünf Tage ohne Antwort, liegt eine Nachfass-Karte bereit.', bereich: 'business', weg: '/os/markttraktion' },
        { text: 'Gesundheitspläne im Bereich Privat: Reha, Wiedereinstieg oder ein Gesundheitsziel mit Stufen, Zieldatum und Check-ins — so, wie ihr es mit eurer Therapie festgelegt habt. Zu finden unter Gesundheit › Erholung.', bereich: 'privat', weg: '/os/gesundheit?s=erholung' },
        { text: '„Wie geht es mir diese Woche?“: Manni zeigt Schlaf, Recovery, Routinen und Erholung der Woche als Bild — nur eure eigenen Werte und nur mit eurer Einwilligung „An die KI geben“.', bereich: 'privat', weg: '/os/manni' },
        { text: '„Wie fit bin ich heute?“: Manni liest eure eigenen WHOOP-Werte (Recovery, Schlaf gegen Bedarf, Belastung von gestern) und schlägt vor, ob der Tag eher ruhig oder kräftig geplant werden kann — immer gegen euren eigenen Schnitt, nie als Befund. Nur mit eurer Einwilligung „An die KI geben“.', bereich: 'privat', weg: '/os/manni' },
        { text: 'Reha mit Manni: „Wie läuft meine Reha diese Woche?“ zeigt Übungen gegen euer Soll, Check-ins, Stufe, nächsten Termin und wie viele Termine noch auf dem Rezept sind. „Trag ein: Übungen gemacht, Befinden 4“ legt den Eintrag als Karte hin.', bereich: 'privat', weg: '/os/gesundheit?s=erholung' },
        { text: 'Erinnern lassen: „Erinner mich an meine Übungen um 8 Uhr“ oder am Vortag an einen Termin — die Erinnerung kommt nur in eure Glocke, ohne Inhalt. Wird das Rezept knapp, schlägt Manni die Aufgabe „Neues Rezept besorgen“ vor.', bereich: 'privat', weg: '/os/gesundheit?s=erholung' },
        { text: 'Gesprächszettel: „Bereite mich auf meinen Physio-Termin vor“ fasst eure eigenen Einträge seit dem letzten Termin zusammen und legt sie als private Notiz bereit — Fragen für den Termin ergänzt ihr selbst.', bereich: 'privat', weg: '/os/gesundheit?s=erholung' },
        { text: 'Ein eigener privater Bereich im Brain: jede Person hat ihren Ordner, dazu „Gemeinsam“. „Notier mir privat …“ legt eine Karte hin, geschrieben wird erst nach eurem Ja, nur angehängt, nie überschrieben. Business sieht diesen Bereich nie.', bereich: 'privat', weg: '/os/manni' },
        { text: 'Schmerz und Schübe: „Übungen gemacht, Schmerz 3 von 10“ oder „Ich hab seit heute einen Schub“ legt eine Karte hin; die Werte stehen danach im Gesprächszettel und unter Gesundheit › Erholung.', bereich: 'privat', weg: '/os/gesundheit?s=erholung' },
        { text: '„Was hing mit meiner Erholung zusammen?“ zeigt, an welchen Tagen eure Recovery am nächsten Morgen höher oder niedriger war — erst ab genug Tagen, als Zusammenhang, nie als Rat.', bereich: 'privat', weg: '/os/gesundheit?s=erholung' },
        { text: '„Zeig mir mein Jahr“ zeigt eure Übungen und Einheiten als Jahres-Raster; Pausen sind grau, es gibt keinen Serien-Druck.', bereich: 'privat', weg: '/os/gesundheit?s=erholung' },
        { text: '„Was war heute vor einem Jahr?“ holt datierte Einträge aus eurem privaten Bereich von vor einem Jahr, drei Monaten und einem Monat.', bereich: 'privat', weg: '/os/manni' },
        { text: 'Gesundheit › Erholung: Reha-Erinnerungen (Übungen, Check-in, Termin) mit eigener Uhrzeit ein- und ausschalten, Schübe eintragen und abschließen, und zu jeder Einheit Schmerz, Schwierigkeit und Umfang festhalten.', bereich: 'privat', weg: '/os/gesundheit?s=erholung' },
        { text: '„Wie war mein Schlaf?“, „HRV-Trend“ oder „Wie viel hab ich trainiert?“: Manni zeigt die letzten 30 Tage als Verlauf mit eurem eigenen Schnitt, dazu Schlafschuld und Trainings.', bereich: 'privat', weg: '/os/manni' },
        { text: '„Wie läuft mein Leben?“: Manni zeigt alle Lebensbereiche auf einen Blick — Gesundheit, Routinen, Familie, Haushalt, Ziele, Termine, Aufgaben — je mit Ampel und Zahl, dazu höchstens drei Dinge, die jetzt wichtig sind. Was nicht freigegeben ist, bleibt außen vor.', bereich: 'privat', weg: '/os/manni' },
        { text: '„Zeig meine Routinen“ zeigt die Woche als Raster mit Serie; „Wo stehe ich in meinem Reha-Plan?“ zeigt die Stufen als Weg mit dem nächsten Check-in.', bereich: 'privat', weg: '/os/manni' },
        { text: 'Per Zuruf als Karte: Plan anlegen, Stufe abhaken, Check-in eintragen, Programm anpassen, Behandlungstermin eintragen. Geschrieben wird erst nach eurem Ja. Manni stellt keine Diagnose und gibt keinen Behandlungsrat.', bereich: 'privat', weg: '/os/manni' },
      ] },
      { art: 'besser', punkte: [
        { text: 'Manni findet Firmen und Kontakte genauer: „die Beispiel GmbH“ trifft nicht mehr eine Firma, die nur ähnlich heißt, und „der Kontakt von der Messe“ oder „ein neuer Lead aus dem Netzwerk“ findet die Person über ihre Herkunft — Platzhalter nur, wenn niemand passt.', bereich: 'business', weg: '/os/manni' },
        { text: '„Der Kontakt aus dem letzten Erstgespräch“: Manni schaut in eure letzten Termine und nimmt die Person, die dort verknüpft ist, statt in der Kartei zu raten. In einer laufenden Runde antwortet er kürzer.', bereich: 'business', weg: '/os/manni' },
        { text: 'Am Handy steht das Gespräch mit Manni im Mittelpunkt: Eingabe und Mikrofon unten fest, Ergebnisse kommen als Blatt von unten.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Heute, Pipeline, Produkte & Mandate und Marketing zeigen das Wichtigste zuerst, der Rest ist eingeklappt. Rot steht nur noch bei echter Dringlichkeit.', bereich: 'business', weg: '/os' },
        { text: 'Jede Freigabe-Karte zeigt wörtlich, was beim „Ja“ passiert. Hat sich vorher etwas geändert, wird nichts geschrieben und Manni sagt Bescheid.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Manni antwortet kürzer und fragt höchstens eine Sache nach.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Kurze Fragen beantwortet Manni schneller und günstiger. Läufe im Hintergrund haben eine Tagesgrenze für die KI-Kosten, damit nichts aus dem Ruder läuft.', bereich: 'alle', weg: '/os/manni' },
      ] },
      { art: 'behoben', punkte: [
        { text: 'Kam nach dem Nachschlagen von Daten einmal keine Antwort, fragt Manni jetzt selbst noch einmal nach, statt „keine Antwort“ zu zeigen.', bereich: 'alle', weg: '/os/manni' },
        { text: '„Was wäre, wenn …“ rechnet eine einmalige Ausgabe im laufenden Monat jetzt richtig mit.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Ist die Kalt-Mail ausgeschaltet, bereitet Manni die Reihe trotzdem vor — nur für Kontakte mit Einwilligung — und sagt dazu, wo man den Schalter findet.', bereich: 'business', weg: '/os/markttraktion' },
        { text: 'Bei mehrteiligen Bitten („Wie steht es? Und leg mir … an“) nimmt Manni jetzt immer das gründliche Modell, damit beide Teile erledigt werden.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Nennt ihr im Diktat nach einem Termin eine andere Firma als die des letzten Termins, fragt Manni nach, statt das Gespräch der falschen Firma zuzuordnen.', bereich: 'business', weg: '/os/manni' },
        { text: 'Ist Gesundheit nicht an Manni freigegeben, sagt er das im Bereich Privat in einem Satz und nennt den Weg unter Einstellungen › Datenschutz.', bereich: 'privat', weg: '/os/datenschutz' },
        { text: 'Gesprächsprotokolle werden nie mehr still gekürzt; ist die Höchstzahl erreicht, sagt die Seite Bescheid.', bereich: 'alle' },
      ] },
    ],
  },
  {
    id: 'u-2026-12-22',
    datum: '2026-12-22',
    titel: 'Das Brain als Sonnensystem, Manni im Vertrieb geschärft',
    kurz: 'Das Brain zeigt alle Einträge jetzt als Sonnensystem um die Erde, mit Live-Anzeige, was gerade passiert. Manni führt den Vertrieb klarer: kürzere Antworten, immer ein nächster Schritt mit Datum, Anruf-Erinnerungen in Follow-up-Regeln.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Brain als Sonnensystem: jeder Bereich eine Bahn um die Erde, jeder Eintrag ein Stern. Was in den letzten drei Tagen bewegt wurde, sendet Funkringe. „Netz“ und „Kugel“ bleiben wählbar.', bereich: 'alle', weg: '/os/manni?ansicht=brain' },
        { text: 'Follow-up-Regeln können jetzt auch eine Anruf-Erinnerung enthalten, zum Beispiel „Mail nach 3 Tagen, Anruf am 5. Tag um 10 Uhr“. Ein Anruf erzeugt nie eine Mail.', bereich: 'business', weg: '/os/markttraktion' },
        { text: 'Follow-up-Regeln können ab dem Versand eines Angebots zählen. Wird das Angebot angenommen oder abgelehnt, endet die Regel von selbst.', bereich: 'business', weg: '/os/markttraktion' },
        { text: 'Power Hour: neue Knöpfe „Angebot“ und „Deal anlegen“. Manni sieht zu jedem Kontakt den Anlass (z. B. „Angebot ohne Antwort seit 6 Tagen“).', bereich: 'business', weg: '/os/manni' },
        { text: 'Nach einem Gesprächsprotokoll schlägt Manni die passende Deal-Stufe mit nächstem Schritt und Datum vor — bei einer Absage mit Grund.', bereich: 'business', weg: '/os/manni' },
        { text: 'Neue Runden per Zuruf: „Termine nachbereiten“, „Angebote durchgehen“, „Wiedervorlagen durchgehen“, „Empfehlungen anfragen“ und „LinkedIn-Runde starten“.', bereich: 'business', weg: '/os/manni' },
        { text: 'Nach einem Termin einfach eine Sprachnachricht sprechen: Manni wertet sie aus, ordnet den Kontakt als A, B oder C ein und schlägt das passende Nachfassen vor — alles auf einer Karte zum Ja.', bereich: 'business', weg: '/os/manni' },
        { text: '„Welche Deals sind in Gefahr?“, „Schaffen wir das Monatsziel?“ und „Was läuft automatisch?“ beantwortet Manni jetzt mit Zahlen und Gründen.', bereich: 'business', weg: '/os/manni' },
        { text: '„Was kann ich sagen?“: ein Knopf neben der Büroklammer zeigt über 70 Sätze für Vertrieb und Marketing. Ein Klick setzt den Satz ins Feld.', bereich: 'business', weg: '/os/manni' },
        { text: 'Manni kann Kontaktlisten aus einer Datei importieren (mit Vorschau), die Firmensuche vorbereiten, eingehende Antworten einordnen und zeigt die häufigsten Einwände mit Antwortvorschlägen.', bereich: 'business', weg: '/os/markttraktion' },
        { text: 'Vor jedem Termin kommt eine Erinnerung mit dem Briefing. Nach einem verschickten Angebot oder einer neuen Antwort liegt der passende nächste Schritt als Karte bereit.', bereich: 'business', weg: '/os/manni' },
        { text: 'Antworten per WhatsApp ordnet Manni ein wie Antworten per Mail: Interesse, offene Deals und Abmeldungen landen als Karte bei euch. Abläufe, die auf eine Reaktion warten, erkennen auch eine WhatsApp. Gilt, sobald WhatsApp verbunden ist.', bereich: 'business', weg: '/os/manni' },
        { text: 'Die Erde in Vision Control sieht jetzt echt aus: Gelände, Meer mit Sonnenglanz, echte Wolken und warme Nachtlichter.', bereich: 'alle', weg: '/os/manni' },
      ] },
      { art: 'besser', punkte: [
        { text: 'Manni antwortet im Vertrieb kürzer: die Antwort zuerst, Zahlen mit Quelle und genau ein nächster Schritt mit Datum.', bereich: 'business', weg: '/os/manni' },
        { text: '„Bereite die Power Hour vor“ bereitet vor, statt sie zu starten. Ein einzelnes Wort wie „Pipeline“ startet keine Runde mehr.', bereich: 'business', weg: '/os/manni' },
        { text: 'Eine Freigabe-Karte für eine Follow-up-Regel bleibt gültig, solange ihre Termine nicht vorbei sind — nicht nur am selben Tag.', bereich: 'business', weg: '/os/markttraktion' },
        { text: 'Legt Manni nicht für alles eine Karte an, nennt er, wie viele noch übrig sind.', bereich: 'business', weg: '/os/manni' },
      ] },
    ],
  },
  {
    id: 'u-2026-12-21',
    datum: '2026-12-21',
    titel: 'Manni hat eine neue Stimme',
    kurz: 'Im Business liest Manni jetzt mit einer natürlichen Server-Stimme vor, die auf jedem Gerät gleich klingt. Im Privaten liest weiter euer Gerät vor.',
    kurzBusiness: 'Manni liest jetzt mit einer natürlichen Server-Stimme vor, die auf jedem Gerät gleich klingt.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Manni spricht im Bereich Business mit einer ruhigen, natürlichen Stimme — am Rechner und am Handy gleich. In der Stimmenliste steht sie ganz oben, ihr könnt jederzeit zu einer Stimme des Geräts wechseln.', bereich: 'business' },
        { text: 'Antwortet der Sprachdienst einmal nicht oder ist das Monatskontingent erreicht, spricht Manni ohne Pause mit der Stimme des Geräts weiter.', bereich: 'business' },
      ] },
      { art: 'besser', punkte: [
        { text: 'Im Privaten bleibt alles auf eurem Gerät: Was Manni dort vorliest, geht an keinen Dienst.', bereich: 'privat' },
      ] },
    ],
  },
  {
    id: 'u-2026-12-18',
    datum: '2026-12-18',
    titel: 'Manni: euer digitaler CEO in Vision Control',
    kurz: 'Der Assistent heißt jetzt Manni. In Vision Control führt ihr Business und Privat im Gespräch mit ihm — oben bewusst umgeschaltet: Er öffnet, was ihr braucht, geht Abläufe Schritt für Schritt mit euch durch und legt alles, was eure Zustimmung braucht, als klare Karte bereit. Geld und Wirkung nach außen gehen nur per Klick.',
    kurzBusiness: 'Der Assistent heißt jetzt Manni. In Vision Control führt ihr das Business im Gespräch mit ihm: Er öffnet, was ihr braucht, geht Abläufe wie die Power Hour Schritt für Schritt mit euch durch und legt alles, was eure Zustimmung braucht, als klare Karte bereit. Geld und Wirkung nach außen gehen nur per Klick.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Der Assistent heißt jetzt Manni und hat eine eigene Figur. Eure bisherigen Gespräche, Vorschläge und Merksätze sind alle noch da.', bereich: 'alle' },
        { text: 'Vorlage zuerst: Manni bereitet alles gleich fertig vor, statt erst zu fragen. Was er dabei angenommen hat, steht in einer Zeile dabei; ihr ändert es an der Karte oder gebt es frei. Nachgefragt wird nur, wenn Empfänger, Betrag oder der gemeinte Eintrag unklar sind.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Vision Control: links das Gespräch mit Manni, in der Mitte die Ansicht, über die ihr sprecht, rechts was heute wichtig ist und was auf euer Ja wartet.', bereich: 'business', weg: '/os/manni' },
        { text: 'Manni kennt jetzt offene und überfällige Rechnungen, was gerade hängt, den Vertriebs-Wochenbericht und den Stand der Newsletter und Mailings.', bereich: 'business', weg: '/os/manni' },
        { text: 'Gespräche wie in einem Chat-Programm: Verlauf, „Neu“, eine Liste früherer Gespräche, und jede Antwort lässt sich kopieren, noch einmal stellen oder vorlesen.', bereich: 'business', weg: '/os/manni' },
        { text: 'Tastatur: ⌘J springt zu Manni, ⌘⇧M schaltet Vision Control um, Esc hält eine Antwort an, „/“ zeigt Befehle. In der Suche (⌘K) gibt es „Manni fragen“.', bereich: 'business', weg: '/os/manni' },
        { text: 'Sprechen statt tippen: Leertaste gedrückt halten. Sprecht ihr dazwischen, hört Manni auf vorzulesen. Die Sprache wird auf dem eigenen Server erkannt.', bereich: 'business', weg: '/os/manni' },
        { text: 'Per Satz erledigen: „Antworte auf die Mail von …“, „Leg einen Termin an und lade … ein“, „Mach ein Angebot über …“, „Stell die Rechnung für …“ oder „Mahne Rechnung …“ — Manni bereitet alles vor und legt es als Karte bereit. Gesendet, gestellt oder gemahnt wird erst mit eurem Klick.', bereich: 'business', weg: '/os/manni' },
        { text: 'Dateien und Fotos in das Gespräch ziehen: Manni liest sie und schlägt per Karte vor, was damit geschehen soll.', bereich: 'business', weg: '/os/manni' },
        { text: 'Größere Aufträge zeigt Vision Control rechts als „Laufende Aufträge“ mit ihren Schritten. Nach einer Unterbrechung geht es mit „Weitermachen“ weiter.', bereich: 'business', weg: '/os/manni' },
        { text: 'Eigene Regeln in Worten: „Wenn …, dann bereite … vor.“ Manni legt daraus nach eurem Ja eine wiederkehrende Aufgabe an, die wieder nur Karten vorbereitet.', bereich: 'business', weg: '/os/manni' },
        { text: 'Manni erinnert sich an frühere Gespräche der letzten zwei Wochen und kann dort nachlesen.', bereich: 'business', weg: '/os/manni' },
        { text: 'Vision Control hat ein neues Gesicht: Manni ist ein lebendiges Licht vor einer echten Erde. Öffnet er etwas, gleitet er zur Seite, und rechts erscheint das Ergebnis — eine feine Lichtlinie zeigt, worüber er gerade spricht.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Oben schaltet ihr bewusst zwischen Business und Privat um. Im Privat-Modus sieht Manni nur Privates, im Business-Modus nur das Business — nie beides gemischt.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Morgen-Briefing: Beim ersten Öffnen des Tages erzählt Manni kurz, was an der Börse, in Deutschland, in der Welt, in den USA und bei Innovation & Tech los ist — die Erde dreht sich jeweils zum Ort. Die Meldungen kommen aus öffentlichen Nachrichten-Quellen, die ihr selbst festlegt.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Stadt-Blick: Im Morgen-Briefing zeigt Manni jeden Tag einen Ort der eigenen Stadt als scharfes Luftbild mit einem kurzen Fakt. Mit „Hineinsehen“ zoomt ihr bis auf den Platz genau hinein, wechselt per Klick zu weiteren Orten oder lasst einen Rundgang laufen.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Geführte Abläufe: Manni geht Power Hour, Follow-up-Runde, Pipeline-Review und Qualifizierung Schritt für Schritt mit euch durch. Jeder Schritt steht sichtbar in einer Leiste, ein Klick öffnet den Eintrag.', bereich: 'business', weg: '/os/manni' },
        { text: 'Auch Forderungen, Rechnungen, Monatsabschluss, Lieferung je Mandat, Prozesse, Fristen der Gesellschaften, Freigaben, Netzwerk und Events lassen sich im Gespräch durchgehen.', bereich: 'business', weg: '/os/manni' },
        { text: 'Tag starten, Inbox durchgehen, Woche planen, Ziele ansehen und Termine vorbereiten — in beiden Bereichen, jeweils nur mit den Einträgen dieses Bereichs.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Im Privat-Modus begleitet Manni Routinen, Training, Essen und Einkauf sowie den Wochen-Rückblick. Gesundheitswerte nutzt er nur, wenn ihr das selbst erlaubt habt.', bereich: 'privat', weg: '/os/manni' },
        { text: 'Der Knopf „Brain“ neben Business und Privat öffnet euer Wissen groß: als Netz wie in Obsidian oder als Kugel. Fahrt über einen Punkt, und seine Verbindungen leuchten; ein Klick öffnet die Notiz.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Am Ende von Power Hour, Follow-up-Runde, Pipeline-Review und Qualifizierung zieht Manni ehrlich Bilanz: Ziel erreicht oder nicht, und was morgen wieder dran ist.', bereich: 'business', weg: '/os/manni' },
        { text: 'Liquiplanung im Gespräch: Manni liest alle Planposten, sieht, was noch fehlt, und bereitet neue, geänderte oder zu entfernende Posten als Karte vor.', bereich: 'business', weg: '/os/manni' },
        { text: 'Manni kann einen Termin mit einem Kontakt verknüpfen — als Karte, die ihr mit einem Klick freigebt.', bereich: 'business', weg: '/os/manni' },
        { text: 'Auch im Privat-Modus geht Manni die offenen Freigaben Karte für Karte mit euch durch.', bereich: 'privat', weg: '/os/manni' },
        { text: 'Finanzen, Kalender, Aufgaben und Unternehmen beginnen jetzt mit der Antwort: eine große Zahl, daneben zwei kleine und höchstens drei Handgriffe.', bereich: 'business', weg: '/os/finanzen' },
        { text: 'Auch Gesundheit, Finanzen und Kalender im Privat-Bereich beginnen jetzt mit der Antwort: eine große Zahl und höchstens drei Handgriffe.', bereich: 'privat', weg: '/os/gesundheit' },
        { text: 'Hinweise aufs Handy: Wer möchte, schaltet je Gerät Push ein und erfährt so, dass eine Freigabe oder ein Bericht wartet — ohne Namen, Beträge oder Inhalte.', bereich: 'alle', weg: '/os/system/bedienung' },
        { text: 'Ein Satz genügt: „Starte die Power Hour“, „Geh die Follow-ups durch“ oder „Lass uns die Woche planen“ — Manni startet den passenden Ablauf sofort.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Am Abend zeigt Vision Control statt des Briefings „Dein Tag in Zahlen“: was geschafft ist, was offen bleibt und was morgen zuerst dran ist.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Manni erinnert an offene Fäden: unbeantwortete Nachrichten, gegebene Versprechen, Termine ohne Nachbereitung, Deals ohne Bewegung und Freigaben, die schon länger warten.', bereich: 'business', weg: '/os/manni' },
        { text: 'Einwände im Gespräch: Sagt Manni, was ein Kontakt eingewandt hat („zu teuer“, „keine Zeit“) — er schlägt passende Antworten vor.', bereich: 'business', weg: '/os/manni' },
        { text: 'Eigene Antworten auf Einwände: Unter Markttraktion › Stammdaten › Wertelisten legt ihr je Einwand eigene Sätze fest — Manni schlägt dann eure Worte vor.', bereich: 'business', weg: '/os/markttraktion' },
        { text: 'Vor einem Kundentermin bereitet Manni einen kurzen Termin-Brief vor: worum es geht, was bisher war und welche Fragen offen sind.', bereich: 'business', weg: '/os/manni' },
        { text: 'Neue Mail an einen Kontakt: „Schreib … eine Mail“ oder „Fass bei … nach“ — Manni bereitet Empfänger, Betreff und Text als Karte vor. Gesendet wird erst mit eurem Klick, aus eurem eigenen Postfach.', bereich: 'business', weg: '/os/manni' },
        { text: 'Nach einer Mahnung legt Manni die passende Mahn-Mail als zweite Karte bereit — auch sie geht nur per Klick raus.', bereich: 'business', weg: '/os/manni' },
        { text: 'Produkte im Gespräch: Manni legt ein neues Produkt als Entwurf an oder ändert einen Preis — jeweils als Karte mit vorher und nachher.', bereich: 'business', weg: '/os/manni' },
        { text: 'Manni legt einen Beschluss als Entwurf an. Die Nummer vergibt weiter das System; es ist ein Hinweis, keine Rechtsberatung.', bereich: 'business', weg: '/os/manni' },
        { text: 'Manni kennt jetzt auch die Lage in Social: Kanäle, geplante Beiträge und was auf Freigabe wartet.', bereich: 'business', weg: '/os/manni' },
        { text: 'Ansichten per Satz: „Zeig mir“ und der Name eurer Stadt oder eines Ortes öffnet den Stadt-Blick, „Starte das Briefing“ das Morgen-Briefing, „Öffne das Brain“ das Netz — sofort und ohne KI-Kosten.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Manni bedient jetzt fast die ganze Software: anlegen, ausfüllen, ändern und ablegen — immer als Karte, die ihr freigebt.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Vertrieb: Manni legt Kontakte und Firmen an, ändert Titel, Wert und Zuständigkeit eines Deals, legt eine neue Angebots-Version an, verschickt Angebote per Klick, füllt „Angebot anfordern“ aus und erfasst Personen vom Netzwerken.', bereich: 'business', weg: '/os/manni' },
        { text: 'Marketing und Events: Kampagnen planen, Events anlegen und Gäste pflegen, Umsatzziele und Leadkanäle setzen, Vorgänge ans Team übergeben, Verträge, Newsletter und Social vorbereiten. Was hinausgeht, braucht euren Klick.', bereich: 'business', weg: '/os/manni' },
        { text: 'Finanzen: Rechnungen stornieren, kopieren und zuordnen, Buchungen kategorisieren, Konten und Kontostände eintragen, einzelne Planwerte setzen, Steuer-Fristen abhaken, Belege übernehmen. Alles mit Geld nur per Klick.', bereich: 'business', weg: '/os/manni' },
        { text: 'Kalender, Aufgaben, Planung: Termine ändern (Titel, Ort, Gäste), Aufgaben beschreiben und ins Archiv oder in den Papierkorb legen, Ziele ändern und abschließen, Kapazität und Fokus-Zeit setzen, Gespräche der Inbox zuordnen oder übergeben.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Unternehmen: Risiken, Pflichtdokumente, Marken, Domains und Versicherungen eintragen, das Register pflegen und im Beschluss-Buch Abstimmung und Stand festhalten. Hinweis, keine Rechtsberatung.', bereich: 'business', weg: '/os/manni' },
        { text: 'Im Privat-Modus bereitet Manni Erholung, Rezepte, Einkauf, Routinen, Dates, Zielkarten, die Familienrunde, Budgets, Sparziele und private Kontakte vor. Gesundheit nur mit eurer eigenen Einwilligung.', bereich: 'privat', weg: '/os/manni' },
        { text: 'Lieferung: Manni hakt Lieferobjekte ab, setzt Stufe und nächsten Schritt, erstellt Report, Wirkungsbericht und Fallstudie und bereitet das Dossier der Analyse vor. Analyse-Läufe kosten Geld und starten nur mit eurem Klick.', bereich: 'business', weg: '/os/manni' },
        { text: 'Prozesse und Einstellungen: Probelauf durchspielen, Entwurf veröffentlichen, Stellschrauben setzen, Wertelisten, Vertriebsziele, Playbooks und Vorlagen pflegen.', bereich: 'business', weg: '/os/manni' },
        { text: 'Website, Social und Nachrichten: Manni pflegt Website-Inhalte und Social-Folgen und bereitet eine Mail aus einer Vorlage oder eine WhatsApp an einen Kontakt vor. Öffentlich oder gesendet wird nur mit eurem Klick.', bereich: 'business', weg: '/os/manni' },
        { text: 'Dateien im Chat: Beleg lesen, Produkt- oder Mandats-Tabelle übernehmen, Unterlage in eine Akte legen — erst Vorschau, dann Karte.', bereich: 'business', weg: '/os/manni' },
        { text: 'Manni kennt in jedem Gespräch nur die Handgriffe des Bereichs, in dem ihr gerade seid, und sieht zuerst nach, bevor er etwas ändert.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Was etwas unwiederbringlich wegnimmt, braucht immer euren Klick auf die Karte — nie ein Wort, nie Telegram oder WhatsApp.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Neues Erscheinungsbild: Die ganze Software trägt jetzt eine tiefe Nacht in Indigo und Violett mit einem weichen Polarlicht im Hintergrund — rundere Formen, die eine Hauptaktion als kräftiger Knopf.', bereich: 'alle', weg: '/os' },
        { text: 'Vision Control zum Arbeiten: Das Gespräch links und „Wartet auf dich“ rechts lassen sich einklappen — die Seite in der Mitte bekommt die ganze Breite. Ein Griff am Rand oder ⌥1, ⌥2 und ⌥0 schalten um.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Geführte Abläufe im Klick-Tempo: Unter dem Ziel des Schritts stehen die Ergebnisse als Knöpfe — in der Power Hour etwa „Nicht erreicht“, „Gespräch“, „Termin“ oder „Rückruf“. Das geht ohne Wartezeit.', bereich: 'business', weg: '/os/manni' },
        { text: 'Die Akte folgt dem Schritt: Wechselt der Schritt, öffnet sich der passende Kontakt oder Deal von selbst — abschaltbar an der Schritt-Leiste.', bereich: 'business', weg: '/os/manni' },
        { text: 'Freigaben zügig abarbeiten: Nach jeder Entscheidung springt der Fokus zur nächsten Karte, J gibt frei, N lehnt ab. Geld und alles nach außen bleibt beim Klick. „Durchgehen“ startet den geführten Durchgang.', bereich: 'alle', weg: '/os/manni' },
        { text: '„Bereite den Termin mit … vor“ oder „Starte das Mandat …“ startet den passenden Ablauf sofort — wenn der Name eindeutig ist.', bereich: 'business', weg: '/os/manni' },
        { text: 'Nach einem Research schlägt Manni vor, das ganze Ergebnis als Notiz im Brain abzulegen.', bereich: 'business', weg: '/os/manni' },
        { text: 'Zwei Seiten nebeneinander: „Daneben“ an einer Antwort legt die Ansicht neben die aktuelle Seite.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Im Stadt-Blick steht unter „Heute in …“, was die Nachrichten aus der Stadt melden. Nennt eine Meldung einen Ort, pulsiert er auf der Karte, und ein Klick fliegt hin.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Im Netz des Brains erscheinen Links auf Notizen, die es noch nicht gibt, als blasse Punkte — wie in Obsidian. Auch Zweitnamen (Aliasse) einer Notiz werden erkannt.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Tasten 1 bis 9 in geführten Abläufen: Die Ergebnis-Knöpfe des aktuellen Schritts tragen eine Ziffer — ein Tastendruck hält das Ergebnis fest. Karten und alles nach außen bleiben beim Klick.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Qualifizierung ohne Umweg: „Antworten festhalten“ öffnet die Fragen eurer Einstellungen direkt an der Schritt-Leiste — auswählen, festhalten, weiter.', bereich: 'business', weg: '/os/manni' },
        { text: '„Als Nächstes“: Endet ein Ablauf, schlägt die Bilanz einen passenden nächsten vor — etwa die Follow-up-Runde nach der Power Hour. Er startet erst mit eurem Klick.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Termin mit einer genannten E-Mail-Adresse: Schreibt ihr die Adresse selbst in den Satz, bereitet Manni die Einladung als Karte vor. Die Adresse steht sichtbar darauf, hinaus geht sie erst mit eurem Klick.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Beim Verschieben und bei der Wiedervorlage genügt ein Klick auf „Morgen“ oder „In einer Woche“.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Die Liste hinter „/“ zeigt Vorlagen wie „Termin vorbereiten mit …“ oder „Onboarding starten für …“ — nur noch den Namen ergänzen.', bereich: 'business', weg: '/os/manni' },
        { text: 'In der Power Hour: Sagt Manni „mach ihm ein Angebot über …“ — er bereitet Angebot und Begleit-Mail als Karte vor, ein Klick stellt und verschickt es aus eurem eigenen Postfach.', bereich: 'business', weg: '/os/manni' },
        { text: 'Follow-up-Regel: „Schick nach 3 Tagen ein Follow-up, falls keine Antwort kommt“ — ihr gebt den fertigen Text einmal an der Karte frei, und er geht am Stichtag von selbst hinaus, wenn bis dahin niemand geantwortet hat. Das gilt nur, wenn ein Inhaber „Automatische Follow-ups“ eingeschaltet hat; sonst liegt die Mail am Stichtag zum Klick bereit.', bereich: 'business', weg: '/os/manni' },
        { text: '„Ruf am Donnerstag um 10 an“: Manni legt daraus einen Anruf mit Termin an und erinnert euch rechtzeitig.', bereich: 'business', weg: '/os/manni' },
        { text: 'Gespräch auswerten: Nach einem Online-Termin liest Manni das Protokoll, fasst zusammen und schlägt Notiz, nächste Schritte, Follow-up und Deal-Stand als Karten vor.', bereich: 'business', weg: '/os/manni' },
        { text: 'Kampagne aus Gesprächen: Manni wertet auf Zuruf die letzten Gespräche aus und bereitet daraus eine Kampagne mit Angebot aus eurer Produktliste, Mail-Reihe und Anruf-Schritt als eine Karte vor — jede Mail steht im Wortlaut darauf, und ein Klick gibt die ganze Reihe frei.', bereich: 'business', weg: '/os/manni' },
        { text: 'Klarer Bildschirm: Vision Control zeigt am Rechner nur Manni und eine schwebende Eingabe. Gespräch, Freigaben und Abläufe blenden ein, wenn sie gebraucht werden, und verschwinden danach wieder. Die bisherige Ansicht gibt es weiter unter „Alles offen“.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Gesprächsmodus: Du redest, Manni antwortet kurz und laut und hört danach wieder zu. Du kannst ihm ins Wort fallen, und ein gesprochenes Ja gilt nur für die eine Karte, die er gerade angesagt hat.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Weniger auf einmal: Im klaren Bildschirm öffnet Manni nur das Wichtigste — eine Ansicht, höchstens zwei nebeneinander — und antwortet in zwei, drei Sätzen. Sagt ihr „zusätzlich“ oder „daneben“, legt er die neue Ansicht neben die alte, statt sie zu ersetzen.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Telegram versteht mehr: Manni nimmt Sprachnachrichten, Fotos und Dokumente an. Er kann Wünsche als Auftrag für die Weiterentwicklung ins Brain notieren und merkt sich nach einem Daumen runter, was er künftig besser machen soll — alles erst nach deinem Ja.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Mehrere Dinge auf einmal: Bittest du Manni um mehrere Ansichten in einem Satz, gehen sie zusammen und ruhig nacheinander auf, und du siehst, welche Arbeitsschritte gerade gleichzeitig laufen.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Kalt-Mail auf eigenes Risiko: Ist das eingeschaltet, darf eine Kampagnen-Reihe auch an geschäftliche Adressen ohne vorherige Einwilligung gehen — mit Abmeldelink, höchstens vier Mails, 30 je Kampagne und 100 am Tag. Der Hinweis auf das rechtliche Risiko steht sichtbar daneben.', bereich: 'business', weg: '/os/markttraktion' },
        { text: 'Mehrere Kanäle je Leadgruppe: zum Beispiel erst LinkedIn vernetzen, dann anrufen, dann eine Mail, dann eine LinkedIn-Nachricht. Manni legt den Ablauf auf einen Klick an; LinkedIn und Instagram öffnet er nur — dort schreibt ihr selbst und hakt ab.', bereich: 'business', weg: '/os/manni' },
        { text: '„Öffne LinkedIn von …“, „öffne WhatsApp mit …“ oder „öffne Instagram“: Manni legt einen Knopf für Profil, Chat, Anruf oder Mail bereit — auch für euer eigenes Profil. Geöffnet wird erst auf euren Klick, gesendet wird nichts.', bereich: 'business', weg: '/os/manni' },
        { text: 'Lead-Listen importieren: Listen mit eigenen Spaltennamen werden erkannt, der Lead-Fit wird zur Einstufung A, B oder C, und Priorität, Gruppe und Noten stehen als Notiz am Kontakt.', bereich: 'business', weg: '/os/markttraktion' },
        { text: 'Am Handy: Manni groß, sprechen statt tippen, Aufgaben geben, Netzwerken und Freigaben mit einem Daumen — und was ihr besprochen habt, öffnet er auf Wunsch gleich.', bereich: 'alle', weg: '/os/manni' },
      ] },
      { art: 'besser', punkte: [
        { text: 'Mehr Sicherheit bei automatischen Mails: Ein Not-Aus oder das Ausschalten der Automatik hält auch schon freigegebene Reihen-Mails an. Reihen und Follow-ups warten, solange das Postfach nicht frisch abgeglichen ist, und eine spätere Follow-up-Mail geht nie vor der früheren raus.', bereich: 'business', weg: '/os/markttraktion' },
        { text: 'Manni antwortet verlässlicher: Bleibt eine Antwort nach dem Nachsehen leer, fragt er sich einmal selbst nach, statt nur „bitte noch einmal fragen“ zu sagen. Eine Brain-Notiz legt er immer als Karte an, auch ohne Kunden-Bezug.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Jede Karte sagt, was passiert, wofür, und ob es nach außen geht oder Geld betrifft. Bei Rechnungen stehen Betrag, Empfänger und Fälligkeit direkt darauf.', bereich: 'business', weg: WEG.freigaben() },
        { text: 'Geld, Wirkung nach außen und Löschen gibt nur noch ein Klick frei — nicht ein gesprochenes „ok“ und keine Nachricht von unterwegs.', bereich: 'alle', weg: WEG.freigaben() },
        { text: 'Jede Freigabe wird fälschungssicher festgehalten, bevor etwas passiert.', bereich: 'alle', weg: WEG.freigaben('protokoll') },
        { text: 'Kann eine Zahl nicht geladen werden, sagt Vision Control das ehrlich und bietet „Neu laden“ an.', bereich: 'business', weg: '/os/manni' },
        { text: 'Jede Antwort zeigt auf „Warum?“, woher sie kommt, was sie gekostet hat und ob etwas geändert wurde. Steht eine Zahl nicht in den abgerufenen Daten, weist Manni darauf hin.', bereich: 'business', weg: '/os/manni' },
        { text: 'Daumen hoch oder runter an jeder Antwort — mit einem kurzen Grund, wenn etwas nicht gepasst hat.', bereich: 'business', weg: '/os/manni' },
        { text: 'Was Manni sich gemerkt hat, lässt sich jetzt korrigieren und nicht nur vergessen.', bereich: 'alle', weg: WEG.freigaben('protokoll') },
        { text: 'Die ganze Software wirkt ruhiger und gläserner. Power Hour, Deals, Kontakt-Akte und Angebote zeigen oben die eine wichtige Zahl zuerst.', bereich: 'business', weg: '/os/markttraktion' },
        { text: 'Die Kennzahlen oben in Vision Control stehen jetzt in einer ruhigen Leiste, jede mit ihrem „i“ — auch im Privat-Modus.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Die Power Hour zählt einen Termin auch als Gespräch — wie auf der Seite. Wird ein Kontakt mitten in einer Runde gelöscht, fällt er still heraus, statt die Runde anzuhalten.', bereich: 'business', weg: '/os/manni' },
        { text: 'Eine Werbesperre setzt nur noch ein Klick — kein gesprochenes „ok“ und keine Nachricht von unterwegs.', bereich: 'business', weg: WEG.freigaben() },
        { text: 'Hat Manni im Gespräch fremde Texte gelesen, etwa eine Mail, gilt ein gesprochenes „Ja“ nicht mehr — dann nur der Klick auf die Karte.', bereich: 'alle', weg: WEG.freigaben() },
        { text: 'Zu große Anfragen und Uploads werden früh abgewiesen, Sprachaufnahmen vor der Verarbeitung auf ihr Format geprüft — mehr Schutz für euren Server.', bereich: 'alle' },
        { text: 'Der Privat-Modus trägt seine warme Farbe jetzt durchgehend: Knöpfe, Links und die Linien auf der Erde. Business und Brain stehen oben in einer Zeile.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Im Business beginnt das Morgen-Briefing jetzt mit eurem Tag, danach kommt die Welt.', bereich: 'business', weg: '/os/manni' },
        { text: 'Geht eine Nachricht an Manni nicht durch, steht der Grund da und ein Knopf „Nochmal senden“ — der Text bleibt im Feld. Ohne KI-Zugang gehen Startbefehle und „Öffne …“ weiter.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Das Eingabefeld wächst mit dem Text. Im Gespräch steht in Worten, was Manni gerade tut. Alle Abläufe stehen in der Liste hinter „/“.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Eine Freigabe ohne Bereich ordnet ihr direkt an der Karte zu: Business oder Privat.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Eine neue, leere Instanz zeigt in Vision Control drei erste Wege statt einer leeren Mitte.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Ein Ziel oder Meilenstein, den ihr im Privat-Modus anlegt, bleibt im Privat-Bereich.', bereich: 'privat', weg: '/os/manni' },
        { text: 'Mehr Schutz im Brain: Verknüpfungen, die aus eurem Notiz-Ordner herausführen, werden nie gelesen. Bei „Aus dem Brain übernehmen“ sieht jede Person nur Notizen, die sie auch sonst sehen darf.', bereich: 'alle' },
        { text: 'Der Stadt-Blick öffnet sich jetzt auch am Handy. Orte außerhalb des Bildes zeigen am Rand ihren Namen und die Richtung, in der sie liegen.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Sehr große Notizen fehlen im Brain nicht mehr still — sie erscheinen mit einem Hinweis. Werden Stichworte oder Verbindungen nicht alle gezeigt, steht die Zahl dabei.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Übernehmt ihr Aufgaben aus einer Tabelle oder Notiz, geht nichts mehr still verloren: Ein langer Titel steht ganz in der Beschreibung, und die Vorschau sagt, wenn Text gekürzt werden musste.', bereich: 'business', weg: '/os/manni' },
        { text: 'Ist ein Tab nach einem Update veraltet, bittet Manni ums Neuladen, statt etwas mit dem alten Stand zu speichern.', bereich: 'alle', weg: '/os/manni' },
        { text: 'Fällt der KI-Anbieter aus oder ist das Guthaben leer, sagt Manni das klar und wechselt — wenn eingerichtet — auf einen gleich gut geschützten zweiten Zugang. Die Inhaber werden früh gewarnt.', bereich: 'alle', weg: '/os/manni' },
        { text: '„Starte das Onboarding für …“ und „Öffne das Mandat …“ finden ein Mandat jetzt auch über den Namen des Kunden — wenn es eindeutig ist.', bereich: 'business', weg: '/os/manni' },
        { text: 'Lässt ein Head recherchieren, bleibt das ganze Ergebnis ebenfalls als Notiz-Vorschlag liegen.', bereich: 'business', weg: WEG.freigaben() },
        { text: 'Klappt eine Recherche nicht, sagt Manni das klar — statt einen Hinweis als Ergebnis auszugeben.', bereich: 'alle', weg: '/os/manni' },
      ] },
    ],
  },
  {
    id: 'u-2026-12-15',
    datum: '2026-12-15',
    titel: 'Website: Startseite mit Animation, Bildwand und neuem Bereichsnamen',
    kurz: 'Die Startseite der Website zeigt den Weg durchs Haus jetzt als Animation, dazu echte Fotos aus Events und beide Checks. Der Bereich für Sichtbarkeit trägt überall einen neuen Namen.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Auf der Startseite gibt es drei neue Abschnitte: was fehlende Sichtbarkeit kostet, eine Animation zum Weg durchs Haus und beide Checks mit einer Beispiel-Auswertung.', bereich: 'business' },
        { text: 'Eine Bildwand mit echten Fotos aus Events steht im Abschnitt zur Community, am Ende die Gastgeber.', bereich: 'business' },
      ] },
      { art: 'besser', punkte: [
        { text: 'Der Bereich für Sichtbarkeit heißt auf allen drei Websites einheitlich neu. Die Adressen bleiben gleich.', bereich: 'business' },
      ] },
      { art: 'behoben', punkte: [
        { text: 'Auf der Website für Sichtbarkeit überschneiden sich Überschrift, Preise, Kopfleiste und die Figur beim Scrollen nicht mehr.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-12-14-4',
    datum: '2026-12-14',
    titel: 'Ausführlicher Sichtbarkeits- und Vertriebs-Check, Website gehärtet',
    kurz: 'Den Sichtbarkeits- und Vertriebs-Check gibt es jetzt auch ausführlich, mit fünf Vertiefungsfragen je Bereich. Die Website ist zusätzlich gegen Missbrauch gehärtet.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Der Sichtbarkeits- und Vertriebs-Check fragt am Start: kurz mit 17 Fragen oder ausführlich mit 47. Die ausführliche Fassung geht in jedem der sechs Bereiche tiefer und endet mit drei nächsten Schritten statt zwei.', bereich: 'business' },
      ] },
      { art: 'besser', punkte: [
        { text: 'Kontaktdaten aus den Checks bleiben nicht mehr im Speicher des Browsers liegen, nur der Vorname für die Anrede.', bereich: 'business' },
        { text: 'Die Formulare der Website senden frühestens drei Sekunden nach dem Laden und nie mit befülltem Prüffeld. Das hält automatische Einsendungen ab.', bereich: 'business' },
        { text: 'Die Website nimmt nur noch Abrufe an und sendet nur an den einen Formular-Dienst. Einbettungen fremder Inhalte sind gesperrt.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-12-14-3',
    datum: '2026-12-14',
    titel: 'Website: Formulare und Checks ohne Umweg',
    kurz: 'Newsletter, Kontaktformular, Checks und Erstgespräch der Website laufen jetzt direkt über den Versand-Dienst. Anfragen von der Website kommen dort an, nicht mehr in dieser Anwendung.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Die Checks der Website rechnen direkt im Browser. Erst mit Kontaktdaten gehen Kontakt, Punktzahl, Stufe und Datum an den Versand-Dienst, nie die einzelnen Antworten.', bereich: 'business' },
        { text: 'Die Website hat ein eigenes Kontaktformular und eine eigene Seite für den Newsletter. Der Knopf zum Erstgespräch führt zur Terminbuchung des Versand-Dienstes.', bereich: 'business' },
      ] },
      { art: 'besser', punkte: [
        { text: 'Wichtig für die tägliche Arbeit: Anfragen, Check-Ergebnisse und Newsletter-Anmeldungen von der Website erscheinen nicht mehr unter Markttraktion. Sie stehen in den Listen des Versand-Dienstes.', bereich: 'business' },
        { text: 'Der vollständige Bericht des ausführlichen Checks steht mit Kontaktdaten sofort im Bild. Ein Bericht per E-Mail geht von der Website nicht mehr hinaus.', bereich: 'business' },
        { text: 'Die Bausteine zum Selbermachen sind vorerst von der Website genommen.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-12-14-2',
    datum: '2026-12-14',
    titel: 'Checks mit mehr Kraft',
    kurz: 'Die öffentlichen Checks zeigen schon am Start, was man am Ende bekommt. Das Ergebnis kommt mit Ring und größtem Hebel, und jede Empfehlung hat jetzt drei konkrete Handgriffe.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Das Startbild der Checks zeigt drei Karten: die Stufe, den Vergleich und die nächsten Schritte. So ist vor der ersten Frage klar, wofür man die Minuten investiert.', bereich: 'business' },
        { text: 'Zu jeder Empfehlung im Ergebnis stehen jetzt drei Handgriffe „So gehst du vor“ und ein Satz, woran man merkt, dass es wirkt. Dasselbe steht im Bericht per E-Mail.', bereich: 'business' },
      ] },
      { art: 'besser', punkte: [
        { text: 'Die Punktzahl füllt einen Ring, während sie hochzählt. Der größte Hebel steht schon im ersten Bild des Ergebnisses, mit einem Klick zu den Handgriffen.', bereich: 'business' },
        { text: 'Die Begrüßung am Start ist kürzer. Der Hinweis, wofür die Antworten genutzt werden, steht ruhig unter der Auswahl.', bereich: 'business' },
        { text: 'Die Seite zur Community auf der Vertriebs-Website trägt denselben Namen und dieselben Formate wie die Hauptseite.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-12-14',
    datum: '2026-12-14',
    titel: 'Website: Check mit Figur, neue Community-Seite',
    kurz: 'Im Innovations-Check führt jetzt eine Figur Schritt für Schritt durch die Fragen und das Ergebnis. Die Website hat eine neue Community-Seite, und alle öffentlichen Formulare sprechen Besucher mit Du an.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Im Check steht jetzt die Figur der Website groß neben jeder Frage. Sie stellt die Frage in einer Sprechblase, freut sich über Antworten und denkt beim Auswerten nach. Zu sehen ist immer nur eine Frage.', bereich: 'business' },
        { text: 'Das Ergebnis des Checks kommt in Etappen: erst die Stufe, dann die Bereiche, dann die nächsten Schritte, zuletzt das Erstgespräch. Wer mag, sieht alles auf einen Blick.', bereich: 'business' },
        { text: 'Die Figur bekommt ihren Namen in den Einstellungen des Checks, im Feld „Name der Figur“. Ohne Eintrag bleibt der bisherige Name.', bereich: 'business', weg: '/os/markttraktion' },
        { text: 'Die Community-Seite der Website ist neu aufgebaut: mit den Formaten, einem bewegten Bild und dem Weg auf die Gästeliste.', bereich: 'business' },
      ] },
      { art: 'besser', punkte: [
        { text: 'Kontaktformular, Newsletter-Anmeldung und die Mails zu Newsletter und Unterlagen sprechen Besucher jetzt mit Du an, wie die Website. Die Datenschutzhinweise bleiben im Wortlaut.', bereich: 'business' },
        { text: 'Die Startseite der Website hat eine neue Überschrift, und am Handy steht das Haus jetzt oben im ersten Bild.', bereich: 'business' },
      ] },
      { art: 'behoben', punkte: [
        { text: 'Die Filme in den Räumen der Website laufen ohne Sprung und ohne kurze Pause am Ende einer Runde.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-12-07-3',
    datum: '2026-12-07',
    titel: 'Website: neue Startseite, Check mit Du',
    kurz: 'Die Startseite der Website stellt jetzt Akquise-Systeme mit KI nach vorn und zeigt das Haus als Film. Der Innovations-Check spricht Besucher mit Du an, wie die Website.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Die Startseite stellt jetzt Akquise-Systeme mit KI nach vorn: Akquise, die nicht mehr an einer Person hängt. Die Fahrt durchs Haus bleibt.', bereich: 'business' },
        { text: 'Die Fahrt durchs Haus läuft durch fünf Räume im neuen Bildstil. Jeder Raum ist ein kurzer, stummer Film, und die Figur führt mit einem Satz je Raum hindurch.', bereich: 'business' },
      ] },
      { art: 'besser', punkte: [
        { text: 'Die öffentlichen Checks sprechen Besucher jetzt mit Du an, in den Fragen, im Ergebnis und im Bericht per E-Mail. Der Datenschutzhinweis bleibt im Wortlaut.', bereich: 'business' },
        { text: 'Die Bilder der Räume sind deutlich schärfer, auch auf großen Bildschirmen. Zwischen Bild und Film gibt es keinen sichtbaren Sprung mehr.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-12-07-2',
    datum: '2026-12-07',
    titel: 'Schlankere Updates',
    kurz: 'Updates sind deutlich kleiner geworden und kommen schneller an. An der Bedienung ändert sich nichts.',
    abschnitte: [
      { art: 'besser', punkte: [
        { text: 'Ein Update ist jetzt nur noch etwa halb so groß. Es kommt schneller auf dem Server an, und dort bleibt mehr Platz frei.', bereich: 'alle' },
      ] },
    ],
  },
  {
    id: 'u-2026-12-07',
    datum: '2026-12-07',
    titel: 'Server: Platz für das Vertriebswerkzeug',
    kurz: 'Auf dem Server ist jetzt eine eigene Adresse für das angebundene Vertriebswerkzeug vorbereitet. In dieser App ändert sich nichts.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Das Vertriebswerkzeug bekommt eine eigene, gesicherte Adresse auf demselben Server. Es läuft getrennt von dieser App.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-12-06',
    datum: '2026-12-06',
    titel: 'Website: drei Seiten ohne Kennwort',
    kurz: 'Auf der Website sind jetzt Startseite, Impressum und Datenschutz ohne Kennwort erreichbar, damit eine Prüfstelle die Firma bestätigen kann. Alles andere bleibt Vorschau mit Kennwort. In dieser App ändert sich nichts.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Startseite, Impressum und Datenschutz der Website sind ohne Kennwort erreichbar. Alle anderen Seiten und Formulare fragen weiter nach dem Kennwort, und Suchmaschinen bleiben ausgesperrt.', bereich: 'business' },
      ] },
      { art: 'besser', punkte: [
        { text: 'Impressum und Datenschutz nennen die Firma so, wie sie heute im Handelsregister steht, mit dem künftigen Namen in Klammern. Marke und Logo bleiben, wie sie sind.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-12-03',
    datum: '2026-12-03',
    titel: 'Das Brain hat eine neue Ordnung',
    kurz: 'Das Brain ist neu geordnet: ZOE findet Notizen jetzt nach Lage, Wissen, Netzwerk und den übrigen Bereichen, und neue Protokolle landen im neuen Protokoll-Ordner. Die private App hat außerdem den Raum „Reden“ bekommen.',
    kurzBusiness: 'Das Brain ist neu geordnet: ZOE findet Notizen jetzt nach Lage, Wissen, Netzwerk und den übrigen Bereichen, und neue Protokolle landen im neuen Protokoll-Ordner.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Das Brain hat eine neue Ordnung. ZOE findet Notizen jetzt nach ihrer Lage im Brain: Fundament, Lage, Business, Wissen, Netzwerk, Protokolle und Quellen.', bereich: 'business', weg: WEG.wissen() },
        { text: 'Neue Protokolle von ZOE landen im neuen Protokoll-Ordner des Brains.', bereich: 'business', weg: WEG.wissen() },
        { text: 'Im Wissen und im Brain-Chat lassen sich die neuen Bereiche auswählen.', bereich: 'business', weg: WEG.wissen() },
        { text: 'Die private App hat einen eigenen Raum „Reden“ für Gespräche zu zweit.', bereich: 'privat', weg: WEG.reden() },
      ] },
      { art: 'besser', punkte: [
        { text: 'Jede App bekommt nur noch den Teil des Brains, der zu ihr gehört: die Business-App nie die privaten Notizen, die private App ihren eigenen Teil.', bereich: 'alle' },
        { text: 'Archivierte Notizen werden beim Suchen nicht mehr mitgelesen.', bereich: 'alle' },
        { text: 'Inhaber können unter Konto einen persönlichen Begrüßungs-Link für jemanden erzeugen, der schon ein Konto hat: Er begrüßt mit Vornamen, angemeldet wird nur mit dem eigenen Passwort, und er gilt 14 Tage.', bereich: 'alle', weg: '/os/konto' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-30-2',
    datum: '2026-11-30',
    titel: 'Reden: ein eigener Raum fürs Miteinander-Reden',
    kurz: 'Die private App hat einen neuen Raum „Reden“: Gesprächs-Anfragen statt Überfall, eine moderierte Runde, ein Stopp-Knopf für Pausen, eure Gesprächsregeln und Maki als ruhige Begleitung.',
    kurzBusiness: 'Die private App hat einen neuen Raum für Gespräche zu zweit bekommen. An dieser App ändert sich nichts.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: '„Wir müssen reden“ als Anfrage: Thema, leicht oder schwer, ein Zeitvorschlag — die andere Person sagt, wann es passt.', bereich: 'privat', weg: WEG.reden() },
        { text: 'Die moderierte Runde: Eine Person spricht, die andere hört zu und fasst zusammen, dann wechselt ihr. Am Ende haltet ihr fest, was ihr mitnehmt.', bereich: 'privat', weg: WEG.reden() },
        { text: 'Stopp-Knopf: Wenn es zu viel wird, startet eine Pause von mindestens 20 Minuten mit Atemhilfe — die andere Person bekommt nur einen ruhigen Hinweis.', bereich: 'privat', weg: WEG.reden() },
        { text: 'Eure Gesprächsregeln und eine feste Redezeit in der Woche — beides gilt erst, wenn ihr beide zustimmt.', bereich: 'privat', weg: WEG.reden() },
        { text: 'Sanfter Einstieg: Schreib auf, was dich stört, und Maki hilft, es freundlich zu sagen. Nichts davon wird gespeichert.', bereich: 'privat', weg: WEG.reden() },
        { text: '„Maki hört zu“: Wenn ihr beide in einer Runde zustimmt, schreibt euer eigener Server mit. Der Ton wird sofort gelöscht, niemand liest mit, und am Ende schlägt Maki vor, was ihr festhalten könnt — gültig erst, wenn ihr beide freigebt.', bereich: 'privat', weg: WEG.reden() },
      ] },
    ],
  },
  {
    id: 'u-2026-11-30',
    datum: '2026-11-30',
    titel: 'Gespräche, Ziele und Träume zu zweit',
    kurz: 'Die private App hat jetzt tiefere Gespräche zu zweit, gemeinsame Ziele, ein Visionboard mit euren eigenen Fotos, Rückblicke, eine Grenzkarte zwischen Arbeit und Familie und einen Brief an euch selbst. Ohne Punkte, ohne Wertung.',
    kurzBusiness: 'Die private App hat neue Funktionen für Paare bekommen. An dieser App ändert sich nichts.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Auf eine Antwort antworten: Wer die Tagesfrage oder eine gute Nachricht der anderen Person liest, kann direkt darauf eingehen — mit einem Satz, einer Rückfrage oder einfach Freude.', bereich: 'privat', weg: WEG.wir() },
        { text: 'Fragen in drei Tiefen, ein kurzes Wochengespräch, ein ruhiger Modus für stressige Phasen, Dank und gute Nachrichten. Nach einem Streit hilft eine Reflexion — für euch beide oder nur für dich.', bereich: 'privat', weg: WEG.wir() },
        { text: 'Ziele zu zweit: höchstens drei gemeinsame Ziele, jedes mit eurem Warum, einem ersten Schritt und einem Plan für den Fall, dass es hakt. Persönliche Ziele sieht die andere Person nur, wenn du sie teilst.', bereich: 'privat', weg: WEG.zukunft('ziele') },
        { text: 'Visionboard: Jede Person träumt zuerst für sich, aufgedeckt wird gemeinsam. Eigene Fotos bleiben verschlüsselt bei euch. Aus einem Traum wird auf Wunsch der erste Schritt als Aufgabe.', bereich: 'privat', weg: WEG.zukunft('traeume') },
        { text: 'Rückblick im Monat und im Quartal: Die Antworten der anderen Person seht ihr erst nach den eigenen, danach nebeneinander.', bereich: 'privat', weg: WEG.zukunft('rueckblick') },
        { text: 'Grenzkarte: feste Zeiten ohne Arbeit und eure Regeln dafür, einmal im Quartal gemeinsam angeschaut.', bereich: 'privat', weg: WEG.zukunft('grenzen') },
        { text: '„Woher wir kommen“: eure Geschichte als Zeitleiste und ein Brief an euch, der erst in zehn Jahren aufgeht.', bereich: 'privat', weg: WEG.zukunft('woher') },
        { text: 'Familienrunde: am Tisch erzählt jede Person ein Highlight und einen Wunsch — ohne Zähler.', bereich: 'privat', weg: WEG.zukunft('runde') },
      ] },
      { art: 'besser', punkte: [
        { text: 'Maki schlägt Dinge jetzt zur Freigabe vor — ihr entscheidet mit einem Klick, nichts passiert von selbst.', bereich: 'privat' },
        { text: 'Ändert ihr gleichzeitig denselben Eintrag, geht nichts mehr verloren: Ihr seht beide Fassungen und wählt.', bereich: 'privat' },
        { text: 'Die Glocke zur Tagesfrage drängt nicht mehr: Sie sagt nur, dass eine Antwort da ist.', bereich: 'privat' },
        { text: 'Die Tagesfrage hat jetzt einen Knopf „Antworten“ — auch am Handy ohne Enter-Taste.', bereich: 'privat' },
      ] },
      { art: 'behoben', punkte: [
        { text: 'Auskunft und Löschen eurer Daten umfassen jetzt auch Familie, Ernährung und alle neuen Bereiche vollständig.', bereich: 'privat' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-29-5',
    datum: '2026-11-29',
    titel: 'Ankommen mit Maki: der geführte Start in der privaten App',
    kurz: 'Wer die private App zum ersten Mal öffnet, wird jetzt von Maki in Ruhe durch den Start geführt: Sicherheit, Gesundheit, wer was sieht, euer erster Schritt als Paar und die Verbindungen. Jede Person geht ihren eigenen Weg.',
    kurzBusiness: 'In der privaten App gibt es einen geführten Start. An dieser App ändert sich nichts.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Ankommen mit Maki: acht kurze Schritte — Willkommen, zweiter Faktor, Einwilligung zur Gesundheit in drei Stufen, wer was sieht, Paar-Start, Kalender und Fitness-Armband verbinden, euer Ort und fertig. Was ihr nicht braucht, überspringt ihr.', bereich: 'privat' },
        { text: 'Auf „Heute“ erinnert ein Hinweis an den Start, bis ihr fertig seid. Noch einmal von vorn geht jederzeit unter Einstellungen › Ankommen.', bereich: 'privat' },
        { text: 'Die Vorstellungsseite zeigt jetzt, wie die App aussieht, und erzählt, warum es sie gibt.', bereich: 'privat' },
      ] },
      { art: 'behoben', punkte: [
        { text: 'In einer ganz neuen privaten App gehören das erste Konto und alle Eingeladenen jetzt sofort zum selben Haushalt — vorher blieben Familie und Partnerschaft gesperrt, bis jemand den Haushalt von Hand eintrug.', bereich: 'privat' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-29-4',
    datum: '2026-11-29',
    titel: 'Website-Vorschau: die Figur begrüßt und führt',
    kurz: 'Die Figur auf den Websites begrüßt Besucher jetzt einmal, führt auf Wunsch durch die Seite und zeigt in drei Fragen den passenden Weg. Alles bleibt hinter dem Kennwort.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Begrüßung: Die Figur meldet sich einmal je Besuch mit einer Sprechblase und zwei Knöpfen, auf allen drei Websites.', bereich: 'business' },
        { text: 'Führung: Auf Wunsch geht die Figur Abschnitt für Abschnitt durch die Seite und erklärt in ein bis zwei Sätzen. Im Haus der Startseite fährt sie von Etage zu Etage.', bereich: 'business' },
        { text: 'Wegweiser: Drei kurze Fragen, dann eine Empfehlung mit Sprung an die passende Stelle.', bereich: 'business' },
        { text: 'Fragen tippen: In der Tafel der Figur lässt sich eine Frage eingeben. Die Antwort kommt aus den vorhandenen Fragen und Antworten der Website.', bereich: 'business' },
      ] },
      { art: 'besser', punkte: [
        { text: 'Die Hauptseite und die Seite für Vertrieb sprechen jetzt Start-ups und Scale-ups mit innovativen Produkten und Ideen an, mit je einem passenden Angebot für beide Stufen.', bereich: 'business' },
        { text: 'Die Seite zu den Agenten zeigt den Ablauf jetzt in acht Schritten, mit dem Grundsatz: erst beweisen, dann bauen.', bereich: 'business' },
        { text: 'Sechs Beispielseiten laufen flüssiger: Zeichnungen rechnen sparsamer und halten an, wenn sie nicht im Bild sind.', bereich: 'business' },
        { text: 'Titel und Beschreibungen für Suchmaschinen sind auf allen drei Websites auf die übliche Länge gebracht.', bereich: 'business' },
      ] },
      { art: 'behoben', punkte: [
        { text: 'Ist die Anmeldung zum Newsletter ausgeschaltet, bleibt man auf der Startseite und liest einen Hinweis, statt auf einer leeren Seite zu landen.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-29-3',
    datum: '2026-11-29',
    titel: 'Die Vorstellungsseite der privaten App ist überarbeitet',
    kurz: 'Die öffentliche Seite der privaten App zeigt jetzt zwei Tarife — für Paare und für Familien, monatlich oder jährlich —, einen eigenen Abschnitt zur Gesundheit und eine Vorschau auf den Kinderbereich, der später kommt.',
    kurzBusiness: 'Die öffentliche Vorstellungsseite der privaten App ist überarbeitet. An dieser App ändert sich nichts.',
    abschnitte: [
      { art: 'besser', punkte: [
        { text: 'Zwei Tarife statt einem: für Paare und für Familien mit mehr Zugängen, jeweils monatlich oder jährlich mit Rabatt. Buchbar ist weiterhin nichts — es gibt nur die Warteliste.', bereich: 'privat' },
        { text: 'Neuer Abschnitt Gesundheit: Schlaf und Erholung, Bewegung, Ernährung und Stress — mit dem Hinweis, dass Gesundheitsangaben nur der Person selbst gehören.', bereich: 'privat' },
        { text: 'Vorschau „Kinderbereich, bald verfügbar“: Wachstum und Mindset, Stärken, Routinen und Gesundheit der Kinder. In der App ist er noch nicht gebaut.', bereich: 'privat' },
        { text: 'Neuer Abschnitt, was die App anders macht als andere Familien-Apps.', bereich: 'privat' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-29-2',
    datum: '2026-11-29',
    titel: 'Website-Vorschau: in drei Schritten zum Angebot',
    kurz: 'Die Vorschau der Websites führt jetzt in drei Schritten: vom Haus direkt zum passenden Thema, dort die Beispiele, und erst danach Pakete und Preise. Alles bleibt hinter dem Kennwort.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Die Seite für Sichtbarkeit hat vier neue Seiten mit Paketen und Preisen: soziale Medien, Video, Websites, Presse und Positionierung. Man erreicht sie über den Knopf im jeweiligen Abschnitt.', bereich: 'business' },
      ] },
      { art: 'besser', punkte: [
        { text: 'Im Haus der Startseite führen die Knöpfe der Räume für Sichtbarkeit und Vertrieb jetzt direkt in den passenden Abschnitt der jeweiligen Seite, zum Beispiel vom Thema Reels zu den Reels.', bereich: 'business' },
        { text: 'Menü und Fußzeile der Hauptseite führen direkt zu den Seiten für Sichtbarkeit und Vertrieb. 18 ältere Übersichten und Produktseiten sind entfallen; ihre alten Adressen leiten an die passende neue Stelle weiter.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-29',
    datum: '2026-11-29',
    titel: 'Eigene private App für euch als Paar',
    kurz: 'Das Private bekommt eine eigene App unter eigener Adresse — ruhig, ohne Wertungen und Technik-Seiten. Dort begleitet euch Maki, neu sind Funktionen für euch als Paar, der Wochen-Check zu zweit, feste gemeinsame Zeiten und Sparziele.',
    kurzBusiness: 'Die App ist für eine Trennung vorbereitet: Privates kann in eine eigene Instanz umziehen. Termine von dort erscheinen hier nur als „Belegt“.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Eine eigene private App: eigene Adresse, eigener Datenordner, eigene Schlüssel. Gesundheit, Familie, Haushalt und Sport liegen nur dort.', bereich: 'privat' },
        { text: 'Bereich „Unternehmen“ in der privaten App: Rechnungen, Angebote, Belege, Einnahmen und Steuern der Selbstständigkeit — nur das Nötigste.', bereich: 'privat' },
        { text: 'Für euch als Paar unter Familie: Tagesfrage, Wertschätzung, gute Nachrichten teilen, Neues zu zweit, Date-Slot und Rituale, Stress-Check und „Wer trägt was“. Die Antwort auf die Tagesfrage seht ihr erst nach der eigenen.', bereich: 'privat', weg: WEG.familie('wir') },
        { text: 'Paar-Funktionen einzeln an- und abschalten unter Familie › Rahmen.', bereich: 'privat', weg: WEG.familie('rahmen') },
        { text: 'Belegte Zeiten aus der privaten App blockieren Buchungsseiten und die Suche nach freien Zeiten — ohne Titel, nur „Belegt“.', bereich: 'business' },
        { text: 'Wochen-Check zu zweit: Jede Person schätzt Gesundheit, Sport, Routinen und Beziehung ein. Die Einschätzung der anderen Person seht ihr erst nach dem eigenen Eintrag. Gesundheit und Sport seht ihr nur, wenn sie geteilt sind.', bereich: 'privat', weg: WEG.familie('wir') },
        { text: 'Feste Zeiten zu zweit, zum Beispiel Sport oder ein Spaziergang: einmal anlegen, dann stehen sie jede Woche im gemeinsamen Kalender.', bereich: 'privat', weg: WEG.familie('wir') },
        { text: 'Maki spielt mit euch: Kennen-Quiz, Frage des Tages, Date-Glücksrad und eine Mutprobe der Woche.', bereich: 'privat', weg: WEG.familie('wir') },
        { text: 'Sparziele zu zweit: Unter Finanzen legt ihr gemeinsame Ziele an — Urlaub, Polster, Wohnung — und tragt ein, was schon zusammengekommen ist. Ihr seht, wie viel noch fehlt und was dafür im Monat nötig ist.', bereich: 'privat' },
      ] },
      { art: 'besser', punkte: [
        { text: 'Antwortet die private App nicht, gilt eine Zeit nie als frei — Buchungsseiten zeigen dann vorsichtshalber keine Plätze.', bereich: 'business' },
        { text: 'Heute zeigt in der privaten App zuerst euch als Paar, dann eure Ziele, Körper, Routinen und Essen.', bereich: 'privat' },
        { text: 'Die private App ist ruhiger: keine Wertungen und Prognosen mehr bei Finanzen, Zielen und Beziehung — nur Gesundheit behält ihren Wert. Technik-Seiten für den Betrieb sind dort nicht mehr zu sehen.', bereich: 'privat' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-28',
    datum: '2026-11-28',
    titel: 'Website-Vorschau: drei Bereiche, klar geordnet',
    kurz: 'Die Vorschau der Websites ist neu geordnet: sichtbar werden, planbar verkaufen und Agenten bauen, dazu die Gemeinschaft. Im Haus stehen keine Preise mehr. Alles bleibt hinter dem Kennwort.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Das Haus der Startseite hat jetzt drei Etagen und das Dach: Sichtbarkeit, Vertrieb, Agenten und Umsetzung, oben die Gemeinschaft. Ein kleiner gezeichneter Begleiter fliegt mit durch die Etagen.', bereich: 'business' },
          { text: 'Auf allen übrigen Seiten der drei Websites fliegt eine kleine leuchtende Figur mit: unten rechts, sie schaut dem Zeiger nach, weicht Leisten am unteren Rand aus und stört keinen Klick.', bereich: 'business' },
        { text: 'Es gibt eine eigene Seite zu Agenten: der Ablauf in sechs Schritten, zwei Wege (bauen lassen oder selbst bauen mit Begleitung) und drei Beispiele.', bereich: 'business' },
        { text: 'Die Seite für Sichtbarkeit trennt gleich nach dem ersten Bild nach Thema: soziale Medien und Video, Websites, Presse und Auftritte.', bereich: 'business' },
        { text: 'Der erste Bildschirm der Seite für Sichtbarkeit wechselt jetzt ruhig durch fünf Beispiele aus verschiedenen Branchen statt nur eines zu zeigen.', bereich: 'business' },
        { text: 'Die leuchtende Figur ist jetzt frei auf den Seiten unterwegs: Sie versteckt sich, zeigt ab und zu auf einen Knopf und weicht dem Mauszeiger zweimal aus. Ein Klick öffnet feste Fragen und Antworten.', bereich: 'business' },
        { text: 'Das Thema Agenten hat eine Hauptseite mit Schaubild und Zielgruppe und drei Themenseiten: Marketing, Vertrieb, Research und Wettbewerb.', bereich: 'business' },
        { text: 'Die Hauptseite der Agenten zeigt jetzt oben eine Arbeitsbühne: Eine Aufgabe wandert von Agent zu Agent, bis ein Mensch freigibt, in drei Beispielen.', bereich: 'business' },
        { text: 'Das Haus der Startseite ist leichter geworden: fünf Bilder statt acht, die Räume füllen das ganze Bild, und statt der großen Tafel liegt nur noch eine kleine helle Karte darin. Das erste Bild sagt sofort, worum es geht.', bereich: 'business' },
        { text: 'In jedem Raum des Hauses arbeitet jetzt ein Agent, und die Figur sagt beim Lesen kurze passende Sätze zum Abschnitt.', bereich: 'business' },
        { text: 'Die Startseite fragt gleich „Worum geht es dir?“: vier Kacheln führen zu Sichtbarkeit, Vertrieb, Agenten und zur Gemeinschaft, dazu der kostenlose Check. Neu sind die Abschnitte „Warum wir das machen“, „Für wen“ und „Aus der Praxis“.', bereich: 'business' },
      ] },
      { art: 'besser', punkte: [
        { text: 'Im Haus stehen keine Preise mehr; die Auswahl führt direkt zum Erstgespräch. Auf den Seiten dahinter bleiben die Ab-Preise.', bereich: 'business' },
        { text: 'Der Bereich zum Podcast ist aus der Vorschau herausgenommen.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-22',
    datum: '2026-11-22',
    titel: 'Website-Vorschau: das Haus mit Räumen und Menschen',
    kurz: 'Die Vorschau der Websites ist neu gebaut: Die Startseite führt durch ein Haus mit Räumen zum Hineinsehen, und die Seite für Sichtbarkeit zeigt jetzt den ganzen Auftritt statt nur Websites. Alles bleibt hinter dem Kennwort.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Die Startseite der Website-Vorschau führt mit dem Aufzug durch ein Haus: In jedem Raum lassen sich Leistungen ansehen, mit Ab-Preis, und herausnehmen. Vom Tag geht es nach oben in den Abend.', bereich: 'business' },
        { text: 'Die Seite für Sichtbarkeit beginnt mit dem ganzen Auftritt (Suchprofil, Foto, Video, Reels, soziale Medien, Website) und zeigt, wie aus einem Anlass Inhalt für Wochen wird.', bereich: 'business' },
      ] },
      { art: 'besser', punkte: [
        { text: 'Die gezeichneten Menschen und Räume sind deutlich ausführlicher, die Bewegungen ruhiger.', bereich: 'business' },
        { text: 'Die Beispielseiten sind nach drei Gruppen geordnet; die Beispiele für Immobilien sind herausgenommen.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-21',
    datum: '2026-11-21',
    titel: 'Social: ganze Kampagnen mit Bildern laden, erster Kommentar, Check-Seite klarer',
    kurz: 'Unter Marketing › Social lässt sich eine ganze Kampagne samt Bildern in einem Rutsch anlegen — alles als Entwurf, nichts wird gepostet. Jeder Beitrag kennt jetzt seine Kampagne und den ersten Kommentar.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Startpaket mit Bildern: Unter Social › Import den Paket-Ordner auswählen (Datei und Bilder zusammen). Kanäle, Formate und Beiträge kommen als Entwurf an, die Bilder landen in Medien (Business) und warten dort auf Ihre Freigabe. Ein zweites Laden legt nichts doppelt an.', bereich: 'business', weg: WEG.marketing('social') },
        { text: 'Kampagne am Beitrag: Beiträge tragen eine Kampagne. Oben in der Liste filtern Sie danach; jede Zeile zeigt Tag, Uhrzeit und Kampagne.', bereich: 'business', weg: WEG.marketing('social') },
        { text: 'Erster Kommentar: Für Links und Quellen gibt es ein eigenes Feld mit Kopier-Knopf. Ändert sich der Kommentar, muss der Beitrag neu freigegeben werden.', bereich: 'business', weg: WEG.marketing('social') },
      ] },
      { art: 'besser', punkte: [
        { text: 'Die Check-Seite der Website führt klarer durch die Fragen und zeigt das Ergebnis übersichtlicher.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-19',
    datum: '2026-11-19',
    titel: 'Newsletter-Anmeldung und Gastvorschlag direkt auf der Website',
    kurz: 'Wer sich auf der Website für den Newsletter einträgt oder einen Gast für den Podcast vorschlägt, bleibt jetzt auf der Seite — die Angaben kommen direkt bei uns an.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Bei der Newsletter-Anmeldung lässt sich wählen, was gewünscht ist (Podcast, Event-Einladungen, Updates). Die Wahl steht an der Anmeldung.', bereich: 'business' },
        { text: 'Gastvorschläge für den Podcast landen wie jede Nachricht von der Website unter Markttraktion › Marketing › Anfragen.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-13',
    datum: '2026-11-13',
    titel: 'Mails über Brevo, Rückmeldungen in der Akte, Kontakte & Deals fürs Team',
    kurz: 'Das CRM bleibt in MAKE OS — Brevo verschickt nur. Mails gehen per Klick über Brevo-Vorlagen raus, und was Brevo zurückmeldet (zugestellt, geöffnet, abgemeldet), steht direkt in der Akte.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Unter Einstellungen › Verbindungen gibt es die Brevo-Karte: Stand der Verbindung, Vorlagen und die zuletzt eingegangenen Rückmeldungen.', bereich: 'business', weg: WEG.verbindungen() },
        { text: 'Mail über eine Brevo-Vorlage: In der Akte wählst du die Vorlage, prüfst die Vorschau und schickst mit einem Klick. Vorher gelten dieselben Regeln wie immer — Werbesperre, Einschränkung und rote Kanal-Ampel halten die Mail an.', bereich: 'business', weg: WEG.markttraktion() },
        { text: 'Rückmeldungen aus Brevo: An jeder gesendeten Mail steht „zugestellt“, „geöffnet“ oder „geklickt“. Wer sich abmeldet oder die Mail als Spam meldet, bekommt sofort eine Werbesperre; kommt eine Mail nicht an, zeigt die Akte „Adresse prüfen“.', bereich: 'business', weg: WEG.markttraktion() },
        { text: 'Von selbst gehen nur zwei Mails raus, die eine Person selbst ausgelöst hat: die Bestätigung der Newsletter-Anmeldung und die Bestätigung eines gebuchten Termins.', bereich: 'business' },
        { text: 'Newsletter über Brevo: Unter Marketing › Newsletter gleichst du die Empfänger ab (nur wer die Anmeldung bestätigt hat, nie gesperrte Personen), schickst eine Test-Mail an dich und versendest nach einer Rückfrage. Danach stehen Zustellungen, Öffnungen, Klicks und Abmeldungen an der Ausgabe. Eingeschaltet wird das in der Brevo-Karte.', bereich: 'business', weg: WEG.verbindungen() },
        { text: 'In Abläufen der Werkstatt gibt es den Schritt „Mail über Brevo-Vorlage“ — der Lauf legt sie nur als Vorschlag vor, gesendet wird erst mit dem Klick.', bereich: 'business' },
        { text: 'Anfragen der Websites an Brevo: Für Check, Terminbuchung, Vorlage, Baustein, Newsletter und Nachricht gibt es in der Brevo-Karte je einen Schalter. Eingeschaltet übergibt MAKE OS Felder und ein Ereignis, damit die Mail-Strecken in Brevo laufen. Alle Schalter sind aus; die Vorschau zeigt vorher genau, was ginge. Eigene Texte, einzelne Antworten und Anschrift gehen nie mit.', bereich: 'business', weg: WEG.verbindungen() },
      ] },
      { art: 'neu', punkte: [
        { text: 'Team-Freigaben: Für operative Konten legt der Inhaber unter Einstellungen › Konto › Haushalt fest, welche Gesellschaften und welche Bereiche (Aufgaben, Planung, Fulfillment, Websites, Kontakte & Deals) freigegeben sind. Alles andere bleibt gesperrt — Finanzen, Kalender, Inbox und ZOE gibt es für solche Konten nicht.', bereich: 'business' },
        { text: '„Kontakte & Deals“ für das Team: Kontakte, Firmen, Deals und Follow-ups nur der freigegebenen Gesellschaften — auf dem Server gefiltert, ohne Löschen.', bereich: 'business' },
        { text: 'Aufgaben sehen Teammitglieder nur in Projekten, die für sie freigegeben sind: Auf der Projektseite steht dafür „Freigegeben für …“.', bereich: 'business' },
        { text: 'Im Fulfillment sehen Teammitglieder ihre Kunden ohne Beträge.', bereich: 'business' },
        { text: 'Operative Konten brauchen den zweiten Faktor — ohne ihn geht nach der Anmeldung nur die Einrichtung.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-05',
    datum: '2026-11-05',
    titel: 'Neue Rolle „Operativ“ für Vertrieb und Marketing',
    kurz: 'Konten können jetzt operativ mitarbeiten: Markttraktion, Produkte, Angebote, Mandate, Aufgaben und Planung im Business — aber ohne Firmenfinanzen und ohne Management.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Einstellungen › Konto › Haushalt: je Konto „Alles“, „Nur Business“ oder „Operativ (ohne Finanzen)“ wählen.', bereich: 'business' },
        { text: 'Operative Konten sehen Preise, Deal-Werte, Mandats-Honorare und Traktions-Zahlen. Konten, Liquidität, Rechnungen, Steuern, Finanzplanung, Business-Index, Head of Finance und das Unternehmen bleiben für sie gesperrt — auf dem Server, nicht nur ausgeblendet.', bereich: 'business' },
        { text: 'Operative Konten gehören zum Team der Markttraktion: zuständig für Kontakte und Deals, Power Hour, Übergaben. Das Team fasst jetzt bis zu acht Personen.', bereich: 'business' },
        { text: 'ZOE und die Agenten arbeiten für operative Konten ohne Finanzdaten.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-03',
    datum: '2026-11-03',
    titel: 'Rechnungen: versehentlich gestellte Rechnung zurückziehen',
    kurz: 'Eine gestellte Rechnung, die noch nicht verschickt, gemahnt oder bezahlt ist, lässt sich jetzt zurückziehen — zum Beispiel, wenn sie mit der falschen Nummer gestellt wurde. Danach die nächste Rechnungsnummer einstellen und neu stellen.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Rechnung öffnen › „Zurückziehen“: mit Grund und der eingetippten Rechnungsnummer als Bestätigung. Rechnung und PDF verschwinden aus der Liste; eine verschlüsselte Kopie bleibt im Archiv. Die Nummer gilt als verbraucht.', bereich: 'alle' },
        { text: 'Wurde die Rechnung schon verschickt, gemahnt oder bezahlt, bleibt nur das Storno — so wie bisher.', bereich: 'alle' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-02-24',
    datum: '2026-11-02',
    titel: 'Buchhaltung: Arbeitsliste, Regeln, Prüfen und Export',
    kurz: 'Die Buchungen sind jetzt eine echte Arbeitsliste: filtern, sortieren, je Buchung Kategorie, Notiz, Rechnung und Gesellschaft ändern. Regeln ordnen wiederkehrende Gegenseiten selbst ein, „Zu prüfen“ führt durch alles Offene, und jede Gesellschaft lässt sich als Liste ausgeben.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Finanzen › Buchungen: Filter nach Gesellschaft, Konto, Monat oder Zeitraum, Kategorie, „nicht zugeordnet“ und Suche; Seiten statt einer festen Höchstzahl; mehrere Buchungen auf einmal einer Kategorie zuordnen.', bereich: 'alle', weg: WEG.buchungen() },
        { text: 'Buchung antippen: Kategorie, Notiz, Gesellschaft, passende Rechnung oder Mandat derselben Gesellschaft setzen. Hat jemand anderes die Buchung inzwischen geändert, erscheint ein Hinweis statt still zu überschreiben.', bereich: 'alle' },
        { text: '„Regel lernen“: Gegenseite oder Verwendungszweck → Kategorie, je Gesellschaft. Neue Kontoauszüge werden damit eingeordnet; für schon gespeicherte Buchungen erst eine Vorschau, dann ein Klick. Von Hand gesetzte Kategorien bleiben immer stehen.', bereich: 'alle' },
        { text: '„Zu prüfen“: offene Buchungen nach Gegenseite gruppiert — „Passt“, „Ändern“, Fragen per Antwort-Chip, Bewirtung mit Anlass und Teilnehmern, Hinweis auf fehlende Belege. „Alle ohne Frage bestätigen“ erledigt den Rest in einem Zug.', bereich: 'alle' },
        { text: 'Geld zwischen Person und Gesellschaft heißt jetzt, was es ist: Privatentnahme/-einlage beim Einzelunternehmen; bei einer Kapitalgesellschaft „Gesellschafterdarlehen oder Ausschüttung — bitte zuordnen“, zwischen Gesellschaften „Verrechnung“. Automatisch bei neuen Importen, für Älteres als Vorschlag zum Übernehmen.', bereich: 'alle' },
        { text: '„Zahlung passt zu Rechnung“: Eingänge, in deren Zweck Rechnungsnummer oder Kundenname steht, werden der offenen Rechnung vorgeschlagen. „Als bezahlt vermerken“ verknüpft genau diese Buchung — nichts geschieht ohne Klick.', bereich: 'alle' },
        { text: 'Ausgabe als Tabelle je Gesellschaft und Zeitraum (CSV für Tabellenprogramme), Kontonummern gekürzt.', bereich: 'alle' },
        { text: 'Monatssummen je Kategorie als eigene Ansicht.', bereich: 'alle' },
      ] },
      { art: 'besser', punkte: [
        { text: 'Kontoauszüge als CSV-Export der Bank werden gelesen; leere Unterkonten melden „nichts zu tun“ statt eines Fehlers.', bereich: 'alle' },
        { text: 'Konten nur für Business sehen und bearbeiten die Buchungen der Business-Gesellschaften — Privates kommt bei ihnen gar nicht erst an.', bereich: 'business' },
      ] },
      { art: 'behoben', punkte: [
        { text: 'Ein Beleg wird nur noch mit gewählter Gesellschaft gebucht — nie mehr still einer Vorgabe zugeordnet.', bereich: 'alle' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-02-23',
    datum: '2026-11-02',
    titel: 'Ein Einzelunternehmen kann ganz im Business stehen',
    kurz: 'Wer sein Einzelunternehmen als Business führt, findet es jetzt überall im Business: Finanzen, Buchungen, Monatsabschluss, Finanzplanung, Gewerbe- und Umsatzsteuer und den Business-Index. Die Einkommensteuer bleibt gemeinsam unter Privat.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Finanzplanung › Business: eigenes Blatt für das Einzelunternehmen — Umsatz, Kosten, Konto, Gewerbesteuer und Umsatzsteuer. Die Einkommensteuer darauf steht nur unter Privat.', bereich: 'business', weg: WEG.finanzplanung('business') },
        { text: '0-Punkt: auch das Einzelunternehmen bekommt Stichtag und Anfangsbestand. Die Karte sagt, für welche Gesellschaft noch ein 0-Punkt fehlt — bis dahin zählt Gesamt alle Monate.', bereich: 'business', weg: WEG.eroeffnung() },
        { text: 'Steuern › Business: Gewerbe- und Umsatzsteuer des Einzelunternehmens mit Einstellungen und Vorauszahlung.', bereich: 'business', weg: WEG.steuern(undefined, 'business') },
      ] },
      { art: 'besser', punkte: [
        { text: 'Runway Privat zählt das Konto des Einzelunternehmens dann nicht mehr mit — es zählt im Business. Nichts wird doppelt gerechnet.', bereich: 'privat' },
        { text: 'Ältere Fokus-Zeiten und Aufgaben des Einzelunternehmens zählen weiter als Arbeit — nichts geht verloren, nichts wird umgeschrieben.', bereich: 'alle' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-02-22',
    datum: '2026-11-02',
    titel: 'Rechnungen und Angebote im neuen Briefstil',
    kurz: 'Rechnungen, Stornorechnungen und Angebote sehen jetzt ruhiger und aufgeräumter aus — mit einer schmalen Farbleiste oben, den Angaben rechts und den Positionen auf hellen Flächen. Die Farbe lässt sich je Gesellschaft wählen.',
    abschnitte: [
      { art: 'besser', punkte: [
        { text: 'Neuer Briefstil für Rechnung, Stornorechnung und Angebot: Überschrift mit Nummer, die Angaben (Datum, Fälligkeit, Leistungszeitraum) in einer schmalen Spalte rechts, darunter Anschrift, Kontakt, Steuer und Bank. Der Endbetrag steht groß.', bereich: 'alle' },
        { text: 'Die Vorschau im Angebots-Tool zeigt denselben Stil wie das PDF.', bereich: 'alle' },
      ] },
      { art: 'neu', punkte: [
        { text: 'Unternehmen › Gesellschaft › Absender: Feld „Akzentfarbe“ — die Farbe der Leiste oben auf den Belegen. Ohne Auswahl bleibt sie dunkel.', bereich: 'alle', weg: WEG.unternehmen() },
      ] },
    ],
  },
  {
    id: 'u-2026-11-02-21',
    datum: '2026-11-02',
    titel: 'Nächste Rechnungsnummer selbst festlegen',
    kurz: 'Je Gesellschaft lässt sich jetzt einstellen, mit welcher Nummer die nächste Rechnung beginnt — zum Beispiel, wenn ältere Rechnungen außerhalb geschrieben wurden. Danach geht es fortlaufend weiter.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Unternehmen › Gesellschaft › Absender: Feld „Nächste Rechnungsnummer“ mit Vorschau der echten Nummer. Es geht nur nach oben, nie unter eine schon vergebene Nummer; Stornorechnungen zählen im selben Kreis mit.', bereich: 'alle', weg: WEG.unternehmen() },
        { text: 'Die Einstellung gilt für das laufende Jahr. Ein neues Jahr beginnt wie bisher bei 1.', bereich: 'alle' },
        { text: 'Die Vorschau „Nächste Rechnung“ zeigt jetzt die wirklich nächste Nummer statt immer der ersten.', bereich: 'alle' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-02-20',
    datum: '2026-11-02',
    titel: 'Verträge senden, Darlehen mit Raten',
    kurz: 'Fertige Verträge schickt ihr jetzt direkt aus eurem Postfach. Ein unterschriebener Darlehensvertrag kommt per Klick in die Finanzplanung, mit Raten und Zinsen.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: '„Vertrag senden“: Postfach und Adresse wählen, Text prüfen, senden. Angehängt wird genau das PDF dieses Vertrags. Danach steht er auf „versendet“, in der Kontaktakte steht ein Vermerk, und nach sieben Tagen erinnert ein Follow-up ans Nachfassen.', bereich: 'business', weg: WEG.vertrag() },
        { text: 'Vorlagen gelten für alle Gesellschaften, auch eine Vorlage für den Darlehensvertrag. Die Gesellschaft wählst du je Vertrag. Zinsen gesamt und der Tilgungsplan werden beim Fertigstellen ausgerechnet und stehen als Tabelle im PDF. Passen Raten und Betrag nicht zusammen, sagt das Fertigstellen, was fehlt.', bereich: 'business', weg: WEG.vertragVorlagen() },
        { text: 'Ist ein Darlehensvertrag unterschrieben, schlägt „Steht an“ vor, ihn in die Finanzen zu übernehmen. Erst dein Klick legt das Darlehen an. Du wählst dabei Geber und Nehmer. Die Raten stehen dann in der Liquidität.', bereich: 'business', weg: WEG.vertrag() },
        { text: 'In der Finanzplanung rechnen Darlehen jetzt mit Raten und Zinsen, laufend oder bis zum Ende gestundet.', bereich: 'business', weg: WEG.finanzplanung('business') },
        { text: 'Im Steckbrief jeder Gesellschaft zeigt die Karte „Darlehen“ die Restschuld heute und die nächste Rate.', bereich: 'business', weg: WEG.unternehmen() },
      ] },
    ],
  },
  {
    id: 'u-2026-11-02-19',
    datum: '2026-11-02',
    titel: 'Rechnungs-PDF ohne Überlappung',
    kurz: 'Im Kopf der Rechnung überlappen Beschriftung und Wert nicht mehr, auch bei langer Rechnungsnummer oder Leistungszeitraum.',
    abschnitte: [
      { art: 'behoben', punkte: [
        { text: 'Im Kopf der Rechnung stehen Beschriftung und Wert (Rechnungsnummer, Leistungszeitraum) nicht mehr übereinander — die Spalte richtet sich nach dem längsten Eintrag.', bereich: 'alle' },
        { text: 'Ein doppelt eingetragener Ort in der Anschrift wird nur einmal gedruckt.', bereich: 'alle' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-02-18',
    datum: '2026-11-02',
    titel: 'Rechnungen folgen dem Ende und den Pausen eines Mandats',
    kurz: 'Ein beendetes Mandat bekommt seine Rechnungsentwürfe bis zum Ende weiter, der letzte Monat anteilig. Pausierte Monate werden nicht mehr nachträglich abgerechnet.',
    abschnitte: [
      { art: 'behoben', punkte: [
        { text: 'Wer ein Mandat mit einem Ende in der Zukunft beendet, bekommt die Monats-, Quartals- und Tagessatz-Entwürfe bis zum Ende weiter — der letzte Monat anteilig, danach nichts mehr. Raten und Restzahlungen laufen wie geplant weiter.', bereich: 'business', weg: WEG.mandat() },
        { text: 'Nach einer Pause legt der Morgenlauf keine Entwürfe für die pausierten Monate mehr nach. Ein Monat, der nur teilweise pausiert war, wird anteilig abgerechnet.', bereich: 'business', weg: WEG.mandat() },
      ] },
    ],
  },
  {
    id: 'u-2026-11-02-17',
    datum: '2026-11-02',
    titel: 'Keine Anfrage geht mehr verloren',
    kurz: 'Verfallene Terminanfragen stehen jetzt bei den Buchungsseiten — mit „Neuen Termin vorschlagen“ und „Als Anfrage übernehmen“. Angebots-Entwürfe, angenommene Angebote ohne Mandat und Leads aus verlorenen Deals melden sich von selbst.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Eine Terminanfrage, die niemand rechtzeitig freigegeben hat, steht bei den Buchungsseiten: Neuen Termin vorschlagen (als Mail-Entwurf, verschickt wird erst mit eurem Klick) oder als Anfrage ins CRM übernehmen.', bereich: 'business', weg: '/os/kalender?buchungen=1' },
        { text: 'Leads aus verlorenen Deals, deren Wiedervorlage erreicht ist, stehen in „Für dich“ und unter „Steht an“.', bereich: 'business', weg: WEG.qualifizierung() },
        { text: 'Ein Angebots-Entwurf aus dem Netzwerken bekommt ein Follow-up „Angebot fertigstellen“ — es erledigt sich mit dem Stellen.', bereich: 'business', weg: WEG.followup() },
      ] },
      { art: 'besser', punkte: [
        { text: 'Entsteht nach „angenommen“ kein Mandat von selbst, liegt eine Aufgabe „Mandat anlegen“ mit dem Grund bei der Sales-Verantwortung, und die Datenqualität zeigt es als Fehler.', bereich: 'business', weg: WEG.aufgaben() },
        { text: 'Buchungsanfragen, die über einen Tag warten, und verfallene Anfragen sehen alle, die im Haushalt voll mitarbeiten.', bereich: 'business', weg: '/os/kalender?buchungen=1' },
        { text: 'Bei einer Freigabe über die Buchungsseite geht auch der Lead der Firma auf „kontaktiert“.', bereich: 'business' },
      ] },
      { art: 'behoben', punkte: [
        { text: '„Wie lief es?“ meldet sich auch nach gebuchten Terminen — die Erinnerung „Termin vorbereiten“ hielt die Frage bisher zurück.', bereich: 'business', weg: WEG.powerHour() },
      ] },
    ],
  },
  {
    id: 'u-2026-11-02-16',
    datum: '2026-11-02',
    titel: 'Abläufe greifen sauber ineinander',
    kurz: 'Ein Gespräch oder Termin mit einem Betrieb bringt ihn in die Lead-Liste und legt den nächsten Schritt an. Abläufe zu Kampagnen und Buchungen starten jetzt wirklich, und eure eigene Antwort hält die Uhr an.',
    abschnitte: [
      { art: 'besser', punkte: [
        { text: 'Gespräch oder Termin bei einem Betrieb ohne Ansprechpartner: der Betrieb rückt in die Lead-Liste („im Gespräch“ bzw. „Qualifizierung“), und der nächste Schritt steht gleich an — nachfassen bzw. Termin vorbereiten.', bereich: 'business', weg: WEG.powerHour() },
        { text: 'Betriebe, die auf eine Kampagne geantwortet haben, stehen auch ohne Ansprechpartner unter den Leads — mit dem Schritt „Ansprechpartner anlegen“.', bereich: 'business', weg: WEG.qualifizierung() },
        { text: 'Antworten auf Kampagnen-Mails lassen sich auch an der Karte eines Betriebs als Lead übernehmen. Meldet sich ein früherer Kunde wieder, kommt er erneut in die Qualifizierung.', bereich: 'business', weg: WEG.powerHour() },
        { text: 'Die Prozesslandkarte zeigt den heutigen Stand: Mail-Stapel, Druckliste, Rückläufer, Willkommens-Mails, Website-Anfragen, Mahnstufen, Vertrag und Laufzeit.', bereich: 'business', weg: WEG.prozesse() },
      ] },
      { art: 'behoben', punkte: [
        { text: 'Abläufe zu Kampagnen und Buchungsanfragen starten jetzt. Die Werkstatt sagt, wenn ein Auslöser nie zu einem Ablauf passen kann.', bereich: 'business', weg: WEG.prozesse() },
        { text: 'Wer eine vorbereitete Antwort freigibt, stoppt damit die Uhr des Ablaufs — automatische Mails zählen nicht als Antwort.', bereich: 'business', weg: WEG.prozesse() },
        { text: 'Ist ein Vertrag unterschrieben, geht die Übergabe von selbst weiter — es gibt nur noch eine Erinnerung zur Unterschrift.', bereich: 'business', weg: WEG.prozesse() },
        { text: 'Die Abläufe melden sich in der Systemübersicht, wenn sie stocken; ältere Meldungen, die liegen blieben, kommen in die Glocke.', bereich: 'business', weg: WEG.prozesse() },
      ] },
    ],
  },
  {
    id: 'u-2026-11-02-15',
    datum: '2026-11-02',
    titel: 'Kundengewinnung: Antworten gehen nie verloren',
    kurz: 'Antworten, Anfragen und Vertrags-Rückfragen stehen jetzt immer an — auch bei Betrieben mit Werbesperre. Website-Eingänge, die nicht ankamen, seht ihr unter Anfragen.',
    abschnitte: [
      { art: 'behoben', punkte: [
        { text: 'Eine Werbesperre (Person oder Betrieb) blendet nur noch aus, was ihr selbst werblich anstoßt — Antworten, Anfragen, Verträge, Rechnungen und Termine bleiben immer sichtbar.', bereich: 'business', weg: WEG.followup() },
        { text: 'Antworten auf Kampagnen- und Willkommens-Mails werden erst abgehakt, wenn Follow-up und Verlauf stehen — fällt dazwischen etwas aus, holt der nächste Lauf es nach.', bereich: 'business' },
        { text: '„Laufzeit abgelaufen“ meldet sich nur noch einmal (als Aufgabe), nicht doppelt.', bereich: 'business' },
      ] },
      { art: 'neu', punkte: [
        { text: 'Website-Eingänge, die nicht ankamen, stehen unter Marketing › Anfragen — noch einmal versuchen, von Hand übernehmen oder verwerfen. Sie werden nicht mehr still gelöscht.', bereich: 'business', weg: WEG.marketing('anfragen') },
        { text: 'Scheitert eine Willkommens-Mail, wartet die Strecke dieser Person, bis ihr „Erneut“ oder „Überspringen“ wählt — mit Glocke.', bereich: 'business', weg: WEG.website('formulare') },
      ] },
    ],
  },
  {
    id: 'u-2026-11-02-14',
    datum: '2026-11-02',
    titel: 'Produkte rechnen wie zugesagt',
    kurz: 'Raten und Anzahlung aus dem Angebot gelten jetzt auch für Kombi-Produkte, Jahresprodukte werden einmal im Jahr abgerechnet, und Zusatzmodule zählen im Monatsumsatz mit.',
    abschnitte: [
      { art: 'besser', punkte: [
        { text: 'Ein Kombi-Produkt mit Raten oder Anzahlung im Angebot: die Rechnungen kommen genau so, wie das Angebot es zusagt.', bereich: 'business', weg: WEG.mandat() },
        { text: 'Ein Produkt mit Jahrespreis wird eine Rechnung je Vertragsjahr über den vollen Betrag — auch in der Liquidität. Der Monatsumsatz zeigt weiter ein Zwölftel.', bereich: 'business', weg: WEG.mandat() },
        { text: 'Monatsumsatz, Kundenanteil, Produkt-Zahlen und Business-Index zählen Zusatzmodule und geplante Tages- und Stundensätze mit.', bereich: 'business', weg: WEG.mandat() },
        { text: 'Beim Annehmen gelten Zahlplan, Stunden-Deckel und Preise der Optionen, wie sie im Angebot standen — spätere Änderungen am Produkt ändern das Mandat nicht.', bereich: 'business', weg: WEG.mandat() },
        { text: 'Ein Mandat, das beim Annehmen von selbst entsteht, beginnt wie von Hand am Ersten des Folgemonats — mit gewünschtem Start aus „Angebot anfordern“ an diesem Tag.', bereich: 'business', weg: WEG.mandat() },
        { text: 'Ein Vertrag aus einem Angebot nennt auch Tages- und Stundensätze und beschreibt die Leistung so, wie sie im Angebot steht.', bereich: 'business' },
      ] },
      { art: 'behoben', punkte: [
        { text: 'Ein Produkt, das nur noch als Zusatzmodul, auf einer Rechnung oder in einer Regel eines anderen Produkts steckt, wird nicht mehr endgültig gelöscht.', bereich: 'business', weg: WEG.mandat() },
        { text: 'Vertriebler-Links warnen, wenn ein freigegebenes Produkt archiviert ist; ist keins mehr aktiv, meldet sich die Glocke.', bereich: 'business', weg: WEG.formulare() },
        { text: 'Die Website-Pflege zeigt „Produkt nicht aktiv“ mit einem Knopf zum Verbergen; „Website-Preis in den Katalog“ klappt auch bei Produkten mit mehreren Preis-Teilen.', bereich: 'business', weg: WEG.website() },
        { text: 'Raten werden wie im Angebot auf die Summe gerundet; Raten mit größerem Abstand stehen in der Planung.', bereich: 'business' },
        { text: 'Ein Konto, das nur Business sieht, bekommt in der Markttraktion keine Produkte, Mandate, Deals oder Angebote aus dem Privat-Bereich mehr.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-02-13',
    datum: '2026-11-02',
    titel: 'Kundengewinnung meldet sich',
    kurz: 'Anrufe bei Betrieben ohne Ansprechpartner stehen jetzt in der Power Hour. Mails zur Freigabe, Briefe zum Drucken und neue Funde melden sich in der Glocke und unter „Steht an“.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Die Power Hour zeigt fällige Anrufe und Besuche bei Betrieben ohne Ansprechpartner — mit Telefonnummer der Firma, Leitfaden und Ergebnis-Knöpfen.', bereich: 'business', weg: WEG.powerHour() },
        { text: 'Glocke, „Steht an“ und „Für dich“ sagen, wenn Kampagnen-Mails auf eure Freigabe warten, Briefe gedruckt werden wollen oder neue Funde zu prüfen sind.', bereich: 'business', weg: WEG.marketing('kampagnen') },
      ] },
      { art: 'besser', punkte: [
        { text: 'Wer im Haushalt voll mitarbeitet, kann jetzt alle Marketing- und Vertriebs-Einstellungen selbst ändern: Versand, Funde, Newsletter, Kontaktformular, Website, Checks, Formulare und die Heads.', bereich: 'business', weg: WEG.marketing() },
        { text: 'Ist das Monatsbudget eines Heads erreicht, arbeitet er ohne KI weiter — die Power Hour wird trotzdem vorbereitet. Die Meldung geht an die Person, die den Bereich verantwortet.', bereich: 'business', weg: WEG.agenten() },
        { text: 'Die Homepage-Funde laufen auch ohne Hintergrund-KI — die Texte kommen dann aus festen Vorlagen, und der Lauf sagt es.', bereich: 'business', weg: WEG.marketing() },
        { text: 'Marketing › Übersicht und der Head of Marketing rechnen dieselben Zahlen wie der Traktions-Score.', bereich: 'business', weg: WEG.marketing() },
      ] },
      { art: 'behoben', punkte: [
        { text: '„Personen aus deinen Kampagnen“ zählt Kampagnen mit Ablauf nicht mehr doppelt.', bereich: 'business', weg: WEG.marketing('kampagnen') },
        { text: 'Die Morgen-Nachricht der Markttraktion richtet sich nach deutscher Zeit.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-02-12',
    datum: '2026-11-02',
    titel: 'Kampagnen-Versand ohne Zufall',
    kurz: 'Antworten, Abmeldungen und Sperren stoppen jetzt jede schon freigegebene Mail. Hakt die Postfach-Verbindung, wartet die Mail und kommt später — statt verloren zu gehen.',
    abschnitte: [
      { art: 'besser', punkte: [
        { text: 'Kommt eine Antwort, gibt es eine Abmeldung oder wird ein Ziel aus der Kampagne genommen, geht keine weitere Mail mehr an dieses Ziel — auch keine, die schon freigegeben war. Eine Abmeldung gilt in jeder Kampagne.', bereich: 'business', weg: WEG.marketing('kampagnen') },
        { text: 'Sagt ein Betrieb Nein (Werbesperre), fallen seine Anrufe, LinkedIn-Schritte und Besuche aus allen Listen.', bereich: 'business', weg: WEG.marketing('kampagnen') },
        { text: 'Hakt die Verbindung zum Postfach, bleibt die Mail freigegeben und wird später noch einmal versucht. Die freigebende Person bekommt dazu höchstens eine Glocke am Tag.', bereich: 'business', weg: WEG.marketing('kampagnen') },
        { text: 'Die Kanal-Ampel zählt beim Freigeben, wie sie jetzt steht. Mails verteilen sich über den Tag statt in den ersten Minuten.', bereich: 'business', weg: WEG.marketing('kampagnen') },
        { text: 'Antworten auf Kampagnen-Mails stehen in der Akte und zählen im Lead. Eine Antwort beendet das Ziel auch in anderen Kampagnen, und wer gerade angeschrieben wurde, bekommt 30 Tage keine zweite Erstansprache.', bereich: 'business', weg: WEG.marketing('kampagnen') },
        { text: 'Antworten auf Willkommens-Mails werden ein Follow-up für Marketing. Die Karte der Willkommens-Mails sagt, warum sie gerade nichts senden, und zeigt gescheiterte Mails.', bereich: 'business', weg: WEG.website('formulare') },
        { text: 'Briefe mit Fehler stehen in der Druckliste und lassen sich bearbeiten.', bereich: 'business', weg: WEG.marketing('kampagnen') },
      ] },
      { art: 'behoben', punkte: [
        { text: '„Als Lead übernehmen“ zählt bei einem Doppelklick nur einmal und schließt das Follow-up „Antwort bearbeiten“.', bereich: 'business', weg: WEG.marketing('kampagnen') },
        { text: 'Der Trichter je Schritt zählt jetzt auch Betriebe ohne Person.', bereich: 'business', weg: WEG.marketing('kampagnen') },
        { text: 'Eine Mail mit unklarem Versand wird „gesendet“, sobald sie im Postfach unter „Gesendet“ auftaucht. „Erneut vorbereiten“ fragt vorher nach.', bereich: 'business', weg: WEG.marketing('kampagnen') },
      ] },
    ],
  },
  {
    id: 'u-2026-11-02-11',
    datum: '2026-11-02',
    titel: 'Website-Anfragen werden sicher gespeichert',
    kurz: 'Was über die Website kommt, wird zuerst sicher gespeichert und notfalls am Morgen nachgeholt. Liegt eine Terminanfrage zu lange, erinnert die Glocke.',
    abschnitte: [
      { art: 'besser', punkte: [
        { text: 'Unterlagen, Newsletter-Anmeldungen, der Check und Bestellungen von der Website werden zuerst fest gespeichert. Klappt etwas nicht, versucht MAKE OS es am Morgen noch einmal und meldet sich in der Glocke.', bereich: 'business', weg: WEG.marketing('anfragen') },
        { text: 'Eine Terminanfrage, die länger als einen Tag wartet oder deren Termin bald ist, meldet sich in der Glocke. Verfällt sie ohne Antwort, sagt die Glocke es dir.', bereich: 'business', weg: '/os/kalender?buchungen=1' },
        { text: 'Schreibt eine Person, deren Daten gesperrt sind, landet ihre Nachricht unter Datenschutz zum Prüfen — statt zu verschwinden.', bereich: 'business', weg: WEG.stammdaten('datenschutz') },
        { text: 'Aus einem Instagram-Kommentar wird nur einmal eine Anfrage. Danach führt der Knopf direkt zur Person.', bereich: 'business', weg: WEG.marketing('social') },
      ] },
      { art: 'behoben', punkte: [
        { text: 'Eine Anfrage ohne Rückmeldung gilt nicht mehr als beantwortet. Bei einer Bestellung schließt die Lieferung die offene Rückmeldung.', bereich: 'business', weg: WEG.marketing('anfragen') },
        { text: 'Lange Nachrichten werden beim Übernehmen nicht mehr gekürzt, und eine Anfrage wird beim zweiten Senden nicht doppelt angelegt.', bereich: 'business' },
        { text: 'Bei einer Terminbuchung wird die Firma jetzt mit der Person verknüpft, und eine Empfehlung zählt als Empfehlung.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-02-10',
    datum: '2026-11-02',
    titel: 'Vom Angebot zum Kunden — lückenlos',
    kurz: 'Ein angenommenes Angebot wird immer zum gewonnenen Deal mit Mandat. Abgelaufene Laufzeiten, fehlende Unterschriften und Fehler im Morgenlauf melden sich jetzt von selbst.',
    abschnitte: [
      { art: 'besser', punkte: [
        { text: 'Angebot angenommen: auch ein geparkter oder verlorener Deal wird gewonnen. Gibt es keinen Deal, entsteht er — danach legt MAKE OS das Mandat an wie gewohnt.', bereich: 'business', weg: WEG.deals() },
        { text: 'Eine Werbesperre hält das Mandat nach einer Zusage nicht mehr auf — nur eine eingeschränkte Verarbeitung tut das.', bereich: 'business' },
        { text: 'Verloren wegen „Zeitpunkt“, „Keine Rückmeldung“ oder „Keine Entscheidung“: der Lead kommt nach 90 Tagen wieder in die Qualifizierung. Das Datum steht im Dialog und lässt sich ändern.', bereich: 'business', weg: WEG.deals() },
        { text: 'Nachfassen räumt sich auf: wird ein Angebot angenommen, ersetzt oder der Deal verloren, verschwinden die offenen Erinnerungen dazu.', bereich: 'business', weg: WEG.followup() },
        { text: 'Ein fertiger Vertrag bekommt ein Follow-up „Unterschrift nachfassen“. Mit der Unterschrift ist es erledigt, und das Mandat zählt den Vertrag auch, wenn er aus dem Deal entstand.', bereich: 'business' },
        { text: 'Ein beendeter oder gekündigter Vertrag ist auch im Register beendet — Fristen und Erinnerungen hören auf.', bereich: 'business' },
      ] },
      { art: 'neu', punkte: [
        { text: 'Laufzeit eines Mandats vorbei und nichts entschieden: die Ampel bleibt rot, „Steht an“ und die Glocke erinnern, und es gibt eine Aufgabe „verlängern oder beenden“.', bereich: 'business' },
        { text: 'Mandate ohne gewählte Gesellschaft bekommen eine Aufgabe „Gesellschaft wählen“ statt still keine Rechnung.', bereich: 'business' },
        { text: 'Scheitert ein Schritt im Morgenlauf, meldet sich die Glocke. Scheitert die Rechnung eines Mandats dreimal hintereinander, gibt es eine Aufgabe dazu.', bereich: 'alle' },
        { text: 'Die Verbindungsprüfung findet angenommene Angebote ohne Mandat und unterschriebene Verträge, die im Register fehlen.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-02-9',
    datum: '2026-11-02',
    titel: 'Marketing-Zahlen stimmen',
    kurz: 'Social-Beiträge, Kampagnen-Mails und Antworten zählen jetzt im Traktions-Score. Nichts wird doppelt gezählt, und aus einem Instagram-Kommentar wird mit einem Klick eine Anfrage.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Veröffentlichte Social-Beiträge zählen bei „Veröffentlichungen“ mit. Ein Beitrag, der im Redaktionsplan und unter Social steht, zählt einmal.', bereich: 'business', weg: WEG.marketing('social') },
        { text: 'Zwei neue Zahlen im Traktions-Score: gesendete Kampagnen-Mails und wie viele darauf antworten. Sie erscheinen, sobald der Mail-Stapel etwas gesendet hat.', bereich: 'business', weg: WEG.marketing('kampagnen') },
        { text: 'Aus einem Instagram-Kommentar oder einer Nachricht: „Als Anfrage übernehmen“. Die Person steht dann in der Kartei, mit Follow-up. Gesendet wird nichts.', bereich: 'business', weg: WEG.marketing('social') },
        { text: 'Abmeldungen über den Abmeldelink zählt MAKE OS je Newsletter-Ausgabe selbst.', bereich: 'business', weg: WEG.marketing('newsletter') },
        { text: 'Angenommene Instagram-Entwürfe des Head of Marketing stehen zusätzlich als Entwurf im Instagram-Kanal und warten dort auf eure Freigabe.', bereich: 'business', weg: WEG.marketing('social') },
      ] },
      { art: 'besser', punkte: [
        { text: '„Deals aus Marketing“ zählt überall gleich: Content, Anfrage oder eine Marketing-Kampagne.', bereich: 'business', weg: WEG.marketing() },
        { text: 'Läuft die Website, zählen ihre Anfragen nur noch in der Website-Zahl, nicht zusätzlich bei „Anfragen“. Ein Newsletter-Beitrag zählt als die Ausgabe.', bereich: 'business', weg: WEG.marketing('anfragen') },
        { text: 'Gelöschte Beiträge und Kampagnen zählen nicht mehr bei den Kosten.', bereich: 'business', weg: WEG.marketing() },
        { text: 'Am Reiter Social steht, wie viele Beiträge auf eure Freigabe warten.', bereich: 'business', weg: WEG.marketing('social') },
        { text: 'Firmen- und Personenkanäle nehmen leere Felder ihres Markenprofils aus der Positionierung.', bereich: 'business', weg: WEG.marketing('positionierung') },
      ] },
    ],
  },
  {
    id: 'u-2026-11-02-8',
    datum: '2026-11-02',
    titel: 'Head of Marketing kennt alles',
    kurz: 'Der Head of Marketing plant jetzt mit Social, Website, Homepage-Funden und dem Mail-Stapel. Nimmst du einen Beitrag an, steht er als Entwurf im Redaktionsplan.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Beitrags- und Newsletter-Vorschläge werden beim Annehmen ein echter Entwurf bzw. eine Idee im Redaktionsplan, mit Säule und Quelle. Es entsteht keine Aufgabe mehr, und veröffentlicht wird nichts.', bereich: 'business', weg: WEG.marketing('redaktion') },
        { text: 'Der Head sieht freie Plätze im Social-Plan, offene Kommentare und Nachrichten, wartende Mails im Stapel, offene Antworten auf Kampagnen-Mails und vorbereitete Homepage-Funde. Daraus macht er Vorschläge mit Link zur Liste.', bereich: 'business', weg: WEG.marketing() },
        { text: 'Den Head of Marketing gibt es jetzt auch im Reiter Social. Seine Kosten zählen die Social-Läufe mit.', bereich: 'business', weg: WEG.marketing('social') },
      ] },
      { art: 'besser', punkte: [
        { text: 'Kampagnen-Vorschläge zählen auch Betriebe ohne Person. Läuft schon eine Kampagne mit demselben Vorgehen, wird sie weiterverwendet. Sales und Marketing schlagen dieselbe Kampagne nicht doppelt vor.', bereich: 'business', weg: WEG.marketing('kampagnen') },
        { text: 'Vorschläge des Head of Marketing gehen an die Person, die Marketing verantwortet. Wer eine Beziehung ausdrücklich hält, bekommt sie weiter selbst. Art. 14 wird immer eine Aufgabe.', bereich: 'business', weg: WEG.marketing() },
        { text: 'Kundenstimmen, die schon als Idee im Plan stehen, schlägt der Head nicht noch einmal vor.', bereich: 'business', weg: WEG.marketing('redaktion') },
        { text: 'Social-Läufe für Firmenkanäle arbeiten im Namen der Person, die Marketing verantwortet.', bereich: 'business', weg: WEG.marketing('social') },
      ] },
    ],
  },
  {
    id: 'u-2026-11-02-7',
    datum: '2026-11-02',
    titel: 'Kampagnen: Betriebe und Versand',
    kurz: 'Kampagnen nehmen jetzt auch Betriebe ohne Person mit. Jede Kampagne zeigt alle Ziele mit ihrem Stand. Alle Kampagnen-Mails gehen über denselben Mail-Stapel.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Eine Kampagne aus einem Segment nimmt auch die Betriebe ohne Person mit. Betriebe mit roter Ampel kommen nicht hinein.', bereich: 'business', weg: WEG.marketing('segmente') },
        { text: 'Im Kampagnen-Detail steht die Liste „Ziele“: Personen und Betriebe, mit Schritt, Fälligkeit und Grund. Dort kannst du ein Ziel stoppen und Betriebe hinzufügen oder herausnehmen.', bereich: 'business', weg: WEG.kampagne() },
        { text: 'Antwortet jemand auf eine Kampagnen-Mail, steht im Follow-up „Antwort bearbeiten“ der Knopf „Als Lead übernehmen“.', bereich: 'business', weg: WEG.followup() },
        { text: 'Die Willkommens-Mails haben eine eigene Karte unter Website › Formulare & Termine. Dort stehen der Schalter, die Texte und wer welche Mail bekam.', bereich: 'business', weg: WEG.website('formulare') },
      ] },
      { art: 'besser', punkte: [
        { text: 'Die Mail eines Homepage-Funds geht jetzt über den Mail-Stapel der Kampagne. Sie wird gedrosselt gesendet, mit Abmeldelink und Absenderzeile. Eine Antwort sagt den Anruf ab.', bereich: 'business', weg: WEG.kampagne() },
        { text: '„Jetzt vorbereiten“ sagt, was passiert ist und warum etwas nicht vorbereitet wurde.', bereich: 'business', weg: WEG.kampagne() },
        { text: 'Mails mit gelber Ampel gibst du einzeln frei, nicht in der Sammelfreigabe.', bereich: 'business', weg: WEG.kampagne() },
        { text: 'Die Zahlen einer Kampagne zählen Betriebe mit. Wer einmal reagiert hat, bleibt bei „reagiert“.', bereich: 'business', weg: WEG.kampagne() },
      ] },
      { art: 'behoben', punkte: [
        { text: 'Wer schon eine Mail bekam, bekommt beim Start der Sequenz keine zweite Erstansprache.', bereich: 'business', weg: WEG.kampagne() },
        { text: 'Ändert ihr eine Sequenz, bleiben laufende Ziele an ihrem Schritt.', bereich: 'business', weg: WEG.kampagne() },
        { text: 'Ein Anruf mit Gespräch zählt jetzt im Trichter je Schritt.', bereich: 'business', weg: WEG.kampagne() },
        { text: 'Ohne Absenderzeile oder Abmeldelink verbraucht eine Mail kein Tageskontingent mehr.', bereich: 'business', weg: WEG.kampagne() },
        { text: 'Sendefehler lassen sich wieder „erneut vorbereiten“.', bereich: 'business', weg: WEG.kampagne() },
      ] },
    ],
  },
  {
    id: 'u-2026-11-02-6',
    datum: '2026-11-02',
    titel: 'Verträge aus Vorlagen',
    kurz: 'Unter Vertrieb › Angebote gibt es jetzt den Reiter „Verträge“. Verträge entstehen aus euren Vorlagen, bekommen eine Nummer und ein PDF.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Vorlagen pflegt ihr unter Unternehmen › Verträge › Vorlagen. Ihr könnt einen eigenen Vertrag als Word, PDF oder Text einlesen und Werte als Felder markieren.', bereich: 'business', weg: WEG.vertragVorlagen() },
        { text: 'Vertrag erstellen geht auch direkt aus einem angenommenen Angebot, einem Deal oder einem Mandat. Partner, Gesellschaft und Vergütung sind dann schon eingetragen.', bereich: 'business', weg: WEG.vertrag() },
        { text: 'Beim Fertigstellen bekommt der Vertrag seine Nummer und ein festes PDF. Ändern geht danach nur als neue Version.', bereich: 'business', weg: WEG.vertrag() },
        { text: 'Lädst du das unterschriebene PDF hoch, steht der Vertrag im Register der Gesellschaft. Die Kündigungsfrist kommt in den Kalender, mit Erinnerung.', bereich: 'business', weg: WEG.vertrag() },
      ] },
      { art: 'besser', punkte: [
        { text: 'Jede Vorlage zeigt, ob sie anwaltlich geprüft ist. Ungeprüfte oder geänderte Vorlagen fragen vor dem Fertigstellen nach. Das ist eine Vorlage, keine Rechtsberatung.', bereich: 'business', weg: WEG.vertragVorlagen() },
      ] },
    ],
  },
  {
    id: 'u-2026-11-02-5',
    datum: '2026-11-02',
    titel: 'Kalender: Firmen bündeln, Belegt bei Google',
    kurz: 'Weitere Kalender-Konten lassen sich zu einer Firma zusammenfassen und stehen dann als eine Ebene im Kalender. Ihre Termine erscheinen auf Wunsch als neutrale Blöcke „Belegt“ im eigenen Google-Kalender.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Weitere Kalender: je Konto eine Firma oder Gruppe eintragen. Konten mit derselben Gruppe stehen im Kalender als eine Ebene mit eigener Farbe. Andere sehen davon nur „Belegt“.', bereich: 'business', weg: `${WEG.kalender()}?einstellungen=1` },
        { text: 'Die Termine der weiteren Konten stehen als „Belegt“ in deinem eigenen Google-Kalender, ohne Titel und ohne Gäste. Verschiebt sich ein Termin, zieht der Block nach. Je Konto abschaltbar.', bereich: 'business', weg: `${WEG.kalender()}?einstellungen=1` },
      ] },
      { art: 'besser', punkte: [
        { text: 'Termin im Business für „Gemeinsam“: er landet in deinem Google-Kalender, die anderen werden eingeladen — erst nach deiner Bestätigung.', bereich: 'business', weg: `${WEG.kalender()}?space=business` },
      ] },
      { art: 'behoben', punkte: [
        { text: 'Fehlt ein eingestellter Kalender in iCloud, fragt der Termin-Dialog einmal, welcher Kalender es sein soll, statt einen Fehler zu zeigen.', bereich: 'alle', weg: WEG.kalender() },
      ] },
    ],
  },
  {
    id: 'u-2026-11-02-4',
    datum: '2026-11-02',
    titel: 'Checks in eigenen Worten, neue Zielgruppen',
    kurz: 'In den Checks können Teilnehmende zu jeder Frage etwas in eigenen Worten ergänzen, am Ende stehen ein bis zwei Fragen nur in eigenen Worten. Für die Kampagnen gibt es drei neue Zielgruppen: Start-ups, innovative Unternehmer und Scale-ups.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Checks: unter jeder Auswahlfrage „Eigene Antwort ergänzen“ (freiwillig, zählt nicht in die Punkte) und am Ende Fragen in eigenen Worten. Die Antworten stehen unter Markttraktion › Website › Checks und an der Anfrage in der Kontaktakte.', bereich: 'business', weg: WEG.marketing('anfragen') },
        { text: 'Kampagnen: drei neue Zielgruppen mit eigenem Segment und eigener Kampagne beim ersten Import — Start-ups, innovative Unternehmer und Scale-ups. Der Steckbrief eines Betriebs zeigt Branche, eingesetzte Werkzeuge und offene Stellen.', bereich: 'business', weg: WEG.marketing('kampagnen') },
      ] },
    ],
  },
  {
    id: 'u-2026-11-02-3',
    datum: '2026-11-02',
    titel: 'Website: alles an einem Ort',
    kurz: 'In der Markttraktion gibt es unter Marketing den neuen Punkt „Website“. Dort steht alles, was die Website braucht — und Preise, Texte und Termine pflegt ihr jetzt selbst.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Überblick: für jeden Weg der Website (Checks, Kontaktformular, Newsletter, Bausteine, Vorlagen, Erstgespräch) seht ihr, ob er an ist und was noch fehlt — mit einem Klick zum Beheben.', bereich: 'business', weg: WEG.website() },
        { text: 'Eingänge: alle Anfragen, Checks, Bestellungen, Termine und Newsletter-Anmeldungen der Website in einer Liste, mit Sprung in die Akte.', bereich: 'business', weg: WEG.website('eingaenge') },
        { text: 'Angebote und Preise selbst pflegen: weicht ein Preis vom Produktkatalog ab, steht er rot da und lässt sich in beide Richtungen übernehmen.', bereich: 'business', weg: WEG.website('angebote') },
        { text: 'Bausteine: Titel, Preis und Kurztext lassen sich hier anpassen; ohne Anpassung gilt der Katalog der Website.', bereich: 'business', weg: WEG.website('bausteine') },
        { text: 'Eigene Events, häufige Fragen, Fakten und Texte für die Website pflegen — die Website liest sie von selbst.', bereich: 'business', weg: WEG.website('inhalte') },
        { text: 'Bilder aus den Medien, die für die Website freigegeben sind, mit Alt-Text auf die Website bringen.', bereich: 'business', weg: WEG.website('bilder') },
        { text: 'Ein fester Link fürs Erstgespräch: er führt immer auf die gewählte Buchungsseite, nie ins Leere.', bereich: 'business', weg: WEG.website('formulare') },
      ] },
      { art: 'besser', punkte: [
        { text: 'Der Innovations-Check ist von Marketing unter „Website“ umgezogen; alte Links führen dorthin.', bereich: 'business', weg: WEG.website('checks') },
      ] },
    ],
  },
  {
    id: 'u-2026-11-02-2',
    datum: '2026-11-02',
    titel: 'Kampagnen laufen jetzt von selbst ab',
    kurz: 'Jede Kampagne kann eine Abfolge bekommen — zum Beispiel Mail am ersten Tag, Anruf drei Tage später. Mails liegen als Stapel bereit und gehen mit einem Klick raus, gedrosselt und immer mit Abmeldelink.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Abfolge je Kampagne: Schritte mit Abstand in Tagen und Kanal (Mail, Anruf, LinkedIn, Brief, Besuch). Jede Person und jede Firma läuft ihre Schritte selbst ab.', bereich: 'business', weg: WEG.marketing('kampagnen') },
        { text: 'Mail-Stapel: für jeden fälligen Mail-Schritt liegt ein Entwurf bereit — mit Namen und Firma aus der Vorlage. Häkchen setzen, prüfen, ein Klick gibt den ganzen Stapel frei.', bereich: 'business' },
        { text: 'Gesendet wird werktags zwischen 8 und 18 Uhr aus dem eigenen Postfach, höchstens 30 Mails je Tag und Postfach (einstellbar bis 50).', bereich: 'business' },
        { text: 'Jede Kampagnen-Mail trägt Absender, Impressum und einen Abmeldelink; Mail-Programme zeigen dafür einen eigenen Abmelde-Knopf.', bereich: 'business' },
        { text: 'Antwortet jemand, stoppt die Abfolge und „Antwort bearbeiten“ steht an. Kommt eine Mail zurück oder meldet sich jemand ab, endet die Abfolge ebenfalls von selbst.', bereich: 'business' },
        { text: 'Anrufe aus der Abfolge stehen mit Leitfaden in der Power Hour; wie viele neue Ziele je Tag starten, stellt man je Kampagne ein.', bereich: 'business' },
        { text: 'Briefe kommen auf eine Druckliste, Besuche als Erinnerung. Auf Wunsch schreibt ZOE einen Entwurf noch einmal klarer — gesendet wird trotzdem erst nach der Freigabe.', bereich: 'business' },
        { text: 'Willkommens-Mails nach einer Einwilligung (Newsletter, Mail): auf Wunsch automatisch, nur mit festen Texten aus den Einstellungen und mit Abmeldelink. Vorgabe: aus.', bereich: 'business' },
      ] },
      { art: 'besser', punkte: [
        { text: 'Personen mit Werbesperre, Einschränkung oder auf der Sperrliste kommen nie in einen Stapel. Ohne Grundlage für Werbung bleibt die Mail draußen.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-02',
    datum: '2026-11-02',
    titel: 'Kampagne „Homepage“ und Betriebe als Ziele',
    kurz: 'Neu unter Markttraktion › Marketing › Homepage-Funde: jeden Abend sucht ein Agent Betriebe ohne oder mit schwacher Website, prüft sie und bereitet eine Vorschau der neuen Seite, eine Mail und einen Anruf-Leitfaden vor. Nichts geht raus, bevor jemand im ZOE-Stapel freigibt.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Homepage-Funde: Gebiete und Branchen wählen, der Agent sucht ab 20 Uhr (oder „Jetzt suchen“) und bewertet jede Website ohne KI — fehlend, unsicher, nicht fürs Handy, langsam, veraltet.', bereich: 'business', weg: '/os/markttraktion?s=marketing&a=funde' },
        { text: 'Je Betrieb eine Vorschau „So könnte Ihre neue Seite aussehen“ — nur mit öffentlichen Angaben, ohne fremde Bilder oder Texte. Öffentlich erst nach der Freigabe, über einen eigenen Link.', bereich: 'business' },
        { text: 'Freigeben im ZOE-Stapel übernimmt den Betrieb in die Markttraktion: als Firma mit Lead, Kampagne und Segment „Homepage-Funnel“, dazu eine Erinnerung zum Anruf nach drei Tagen. Eine Person entsteht nur, wenn der Inhaber im Impressum steht.', bereich: 'business' },
        { text: 'Mail und Anruf ohne Einwilligung sind rechtlich riskant (§ 7 UWG) — sie gehen nur raus, wenn ein Inhaber „auf eigenes Risiko“ einschaltet. Der Hinweis bleibt sichtbar.', bereich: 'business' },
        { text: 'Betriebe, die man selbst sieht (zum Beispiel auf Google Maps), lassen sich von Hand als Fund eintragen — oder als Datei aus einer Recherche importieren.', bereich: 'business' },
        { text: 'Zielgruppe einstellbar: zum Beispiel nur Restaurants & Cafés und nur Betriebe mit veröffentlichter Telefonnummer oder Mail-Adresse.', bereich: 'business' },
        { text: 'Wer zuerst angerufen wird: Funde mit Handynummer stehen oben, dann Festnetz — Nummern direkt antippbar, mit Anruf-Leitfaden.', bereich: 'business' },
        { text: 'Firmen als Ziele: Ein Betrieb ohne Ansprechpartner ist jetzt ein vollwertiges Ziel — mit Anschrift, Bezirk, Handy, Öffnungszeiten, Website-Bedarf, Quellen und Recht (Herkunft, Art.-14-Uhr, Werbesperre, „geprüft“) direkt an der Firma.', bereich: 'business', weg: WEG.firma() },
        { text: 'Gleicher Name, andere Adresse: zwei Betriebe bleiben zwei Firmen. Dubletten erkennt MAKE OS über OpenStreetMap-Kennung, Domain oder Name mit Adresse.', bereich: 'business' },
        { text: 'Sagt ein Betrieb „Nein“ (Werbesperre oder Abmeldelink), kommt er auf die Sperrliste — der Abendlauf und der Import legen ihn nie wieder an.', bereich: 'business' },
        { text: 'Segmente zählen jetzt auch Betriebe ohne Person — mit neuen Filtern: Bezirk, PLZ, Website-Bedarf, mit oder ohne Website, erreichbar per Handy, Festnetz oder Mail, Kampagne und Quelle. Der CSV-Export enthält Personen und Betriebe.', bereich: 'business', weg: '/os/markttraktion?s=marketing&a=segmente' },
        { text: 'Firmenakte: neue Karte „Betrieb“ mit der Kanal-Ampel der Firma. Mail und Anruf ohne Einwilligung bleiben rot; Brief und Besuch sind die zulässigen Wege.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-01-6',
    datum: '2026-11-01',
    titel: 'Bausteine über die Website bestellen (vorbereitet)',
    kurz: 'Vorbereitet: Unternehmen können Bausteine der Website auf Rechnung bestellen — eingeschaltet wird das erst, wenn die rechnende Gesellschaft eingetragen ist. Die Rechnung ist dann sofort vorbereitet — mit einem Klick auf „Freigeben und senden“ gehen Rechnung und Download-Links raus. Ohne Klick geht nichts raus.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Markttraktion › Marketing › Anfragen: Karte „Bausteine“ — Gesellschaft für die Rechnung und Zahlungsziel wählen und einschalten, sobald die Gesellschaft eingetragen ist. Bis dahin bleibt sie aus; auf der Website steht dann der Weg per E-Mail.', bereich: 'business', weg: WEG.marketing('anfragen') },
        { text: 'Jede Bestellung steht dort mit Firma, Betrag und Eingang. Die Person bekommt sofort eine Eingangsbestätigung; die Anfrage steht in der Kartei, der Rechnungsentwurf unter Rechnungen.', bereich: 'business', weg: WEG.marketing('anfragen') },
        { text: '„Freigeben und senden“ stellt die Rechnung (mit E-Rechnung) und schickt sie mit den Download-Links (30 Tage gültig) an die Person. „Ablehnen“ löscht den Entwurf — eine Absage geht nur, wenn du sie ankreuzt.', bereich: 'business', weg: WEG.marketing('anfragen') },
      ] },
    ],
  },
  {
    id: 'u-2026-11-01-3',
    datum: '2026-11-01',
    titel: 'Rechnungen vorbereiten für alle Honorare',
    kurz: 'Der Morgenlauf legt jetzt auch für Quartals-, Einmal- und Tageshonorare den Rechnungsentwurf an — und bei Angeboten mit einmaligen und laufenden Posten auch für die Einmalposten, je Rate. Gestellt wird weiter nur per Klick.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Angebot mit einmaligen und laufenden Posten: für die Einmalposten entsteht ein Entwurf — mit Raten bzw. Anzahlung je Zahlung im fälligen Monat, sonst einer zum Beginn des Mandats. Die laufende Leistung rechnet das Mandat weiter monatlich ab.', bereich: 'business', weg: WEG.rechnungen() },
        { text: 'Rechnung je Quartal: ein Entwurf über die drei Monate im ersten Monat des Quartals. Einmaliges Honorar: ein Entwurf zum Beginn.', bereich: 'business', weg: WEG.rechnungen() },
        { text: 'Tagessatz: am Monatsersten ein Entwurf mit den Tagen aus der erfassten Zeit des Vormonats (8 Stunden = 1 Tag, bitte prüfen). Ohne erfasste Zeit gibt es nur die Aufgabe mit Hinweis.', bereich: 'alle' },
        { text: 'Angenommenes Angebot der Selbstständigkeit: Mandat und Liquiditätsposten entstehen jetzt genauso von selbst — sie zählen in der Liquidität der Selbstständigkeit, nie im Business.', bereich: 'privat' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-01-5',
    datum: '2026-11-01',
    titel: 'Woche mit ZOE planen',
    kurz: 'ZOE schlägt dir für die Woche Fokus-Blöcke für das Wichtigste vor — nur in freie Zeit, um alle Termine herum, mit Top 3 und dem Hinweis, wenn es zeitlich nicht machbar ist. Du übernimmst per Klick.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Kalender › Planen und Fokus: „Woche mit ZOE planen“ — Fokus-Blöcke für die wichtigsten Aufgaben und Meilensteine in deiner freien Zeit (nie über Termine, Abwesenheit oder Business-frei, mit Puffer), dazu die Top 3 der Woche und je Block ein Satz, warum er dort steht.', bereich: 'alle', weg: WEG.woche() },
        { text: '„Alles übernehmen“, einzeln abwählen oder verschieben — erst dein Klick legt die Blöcke im Kalender an. Ein zweiter Klick legt nichts doppelt an.', bereich: 'alle', weg: WEG.woche() },
        { text: 'Montags liegt der Vorschlag für die Woche schon bereit, die Glocke sagt Bescheid. Reicht die freie Zeit nicht, steht dort „nicht machbar“ mit den Stunden.', bereich: 'alle', weg: WEG.woche() },
      ] },
    ],
  },
  {
    id: 'u-2026-11-01-2',
    datum: '2026-11-01',
    titel: 'E-Rechnung',
    kurz: 'Gestellte Rechnungen sind jetzt E-Rechnungen: die PDF trägt die strukturierten Rechnungsdaten (ZUGFeRD, EN 16931). Für Behörden gibt es die XRechnung zum Herunterladen, und eingehende E-Rechnungen liest MAKE OS beim Beleg-Hochladen direkt aus der Datei.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Jede gestellte Rechnung und Stornorechnung trägt die E-Rechnung (ZUGFeRD, EN 16931) in der PDF — dieselben Zahlen wie auf dem Papier. Vor dem Stellen sagt MAKE OS, was dafür noch fehlt.', bereich: 'alle' },
        { text: 'An gestellten Rechnungen: „Als XRechnung (XML)“ für Kunden aus der Verwaltung. Die Leitweg-ID tragt ihr an der Kundenfirma unter Zahlungsdaten oder im Rechnungsentwurf ein.', bereich: 'alle' },
        { text: 'Beleg hochladen (auch aus der Inbox): eine E-Rechnung als PDF oder XML wird direkt aus der Datei gelesen — Lieferant, Nummer, Datum, Beträge und Fälligkeit, ohne Texterkennung.', bereich: 'alle' },
        { text: 'Je Gesellschaft lässt sich die E-Rechnung ausschalten, wenn ein Empfänger sie nicht möchte. Hinweis, keine Steuerberatung.', bereich: 'alle' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-01',
    datum: '2026-11-01',
    titel: 'Website: Kontaktformular, Zoe-Begleiterin, Website-Zahlen',
    kurz: 'Die Website bekommt ein Kontaktformular — Nachrichten landen als Anfrage mit Follow-up in der Markttraktion. Auf Check und Formular begleitet Zoe mit festen Hinweisen, und der Traktions-Index zeigt die Website-Zahlen.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Kontaktformular der Website: kommt ausgeschaltet; einschalten unter Marketing › Anfragen. Eine Nachricht wird zur Anfrage „über Website“ mit Follow-up „Anfrage beantworten“ — ohne Werbe-Einwilligung, ohne automatische Mail. Steht die Adresse schon in der Kartei, hängt sie dort nur als „Adresse unbestätigt“.', bereich: 'business', weg: WEG.marketing('anfragen') },
        { text: 'Zoe-Begleiterin auf Check und Kontaktformular: ein ruhiger Ring unten rechts mit festen Hinweisen je Schritt und dem Weg zum Erstgespräch — keine KI-Antworten, nichts geht nach außen.', bereich: 'business', weg: WEG.marketing('check') },
        { text: 'Traktions-Index › Marketing: Anfragen über die Website, abgeschlossene Checks und Termine aus der Website (je 30 Tage) — aus den eigenen Daten, ohne Tracker.', bereich: 'business', weg: WEG.markttraktion() },
      ] },
      { art: 'besser', punkte: [
        { text: 'Prozesse: eine Anfrage von der Website trägt jetzt eine eigene Stufe — ein Auslöser „neuer Lead, Stufe beginnt mit webseite“ startet nur für Check und Kontaktformular.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-11-01-4',
    datum: '2026-11-01',
    titel: 'Haushalt speist die Finanzplanung',
    kurz: 'Die Finanzplanung liest jetzt aus dem Haushalt: Buchungen als Ist, Fixkosten als Monatsplan, Kredite mit Rate und die Kontostände. Was du in der Planung von Hand eingetragen hast, bleibt.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Finanzen › Privat › Planung: Buchungen, Fixkosten und Kredite aus dem Haushalt fließen in die Planung — nicht mehr doppelt pflegen. Ein Haus-Zeichen an der Zeile führt in den Haushalt.', bereich: 'privat', weg: WEG.finanzplanung('privat') },
        { text: 'Beim ersten Öffnen siehst du, was sich ändern würde (vorher und nachher) — erst „Übernehmen“ legt die Werte dazu. Ausschalten geht jederzeit.', bereich: 'privat', weg: WEG.finanzplanung('privat') },
        { text: 'Von Hand gewinnt: Eine eigene Zeile gleichen Namens bleibt, ein einzelner Monatswert von Hand ebenso, und Monate mit eigenen Buchungen der Planung bleiben, wie sie sind.', bereich: 'privat', weg: WEG.privat('fixkosten') },
      ] },
    ],
  },
  {
    id: 'u-2026-10-31-9',
    datum: '2026-10-31',
    titel: 'Rechnungen & Zahlungen aufgeräumt',
    kurz: 'Rechnungen & Zahlungen ist jetzt eine Arbeitsfläche wie Inbox und Kontakte: links die Liste, rechts die gewählte Rechnung. Finanzmeeting und Jahresziel stehen im Cockpit, Planposten und Merkposten unter Liquidität.',
    abschnitte: [
      { art: 'besser', punkte: [
        { text: 'Finanzen › Business › Rechnungen & Zahlungen: Suche und „Filter ▾“ (Status, Gesellschaft, ohne Zuordnung) in einer Zeile, die Rechnungen nach Zustand gruppiert — ein Klick öffnet die Rechnung rechts daneben statt in einem Fenster. Ohne Auswahl stehen dort die Summen.', bereich: 'business', weg: WEG.rechnungen() },
        { text: 'Zahlungen (was zuerst bezahlt wird) erreichst du über den Umschalter „Rechnungen · Zahlungen“ oben in der Liste.', bereich: 'business', weg: WEG.rechnungen() },
        { text: 'Finanzmeeting, Jahresziel und Produkt-Entwürfe stehen jetzt im Cockpit.', bereich: 'business', weg: WEG.business() },
        { text: 'Planposten, ältere Rechnungen ohne Positionen und Merkposten stehen unter Liquidität — bei den Konten und Planposten, die dort schon waren. Doppelte Konto-Karten sind weg.', bereich: 'business', weg: WEG.liquiditaet() },
      ] },
    ],
  },
  {
    id: 'u-2026-10-31-8',
    datum: '2026-10-31',
    titel: 'Anfragen von außen sicherer, Dubletten sauberer',
    kurz: 'Kommt eine Anfrage über den Check oder einen Angebots-Link mit der Adresse einer Person, die schon in der Kartei steht, löst sie nichts mehr aus, bevor ihr sie geprüft habt. Und beim Zusammenführen doppelter Personen wandern laufende Prozesse mit.',
    abschnitte: [
      { art: 'besser', punkte: [
        { text: 'Innovations-Check und Angebots-Link: trifft die Mail eine vorhandene Person, hängt die Anfrage dort nur als „Adresse unbestätigt“ — ohne Einwilligung, ohne neue Stufe, ohne automatische Mail. Das Follow-up heißt „Anfrage prüfen — Adresse unbestätigt“; ist sie echt, übernimmst du sie mit „Anfrage übernehmen“ bzw. mit „Senden“ in der Freigabe.', bereich: 'business', weg: WEG.followup() },
        { text: 'Dubletten zusammenführen: laufende Prozesse der entfernten Person gehen auf die behaltene über. Lief derselbe Prozess doppelt, läuft der weiter fortgeschrittene weiter, der andere endet mit dem Vermerk „zusammengeführt“.', bereich: 'business' },
        { text: 'Einrichtung schlanker: „Datenschutz der Instanz“, die Notfallmappe und die Vertriebs-Übungen (Angebotsvorlage, Kadenz, Power Hour) stehen jetzt unter „Danach“ — der Kern ist schneller fertig.', bereich: 'business', weg: '/os/onboarding' },
      ] },
    ],
  },
  {
    id: 'u-2026-10-31-6',
    datum: '2026-10-31',
    titel: 'Feinschliff an Akten und Listen',
    kurz: 'Kleine Dinge, die beim Arbeiten auffallen: das Deal-Board öffnet die Akte, an der Firma kannst du Unterlagen ablegen, und Privat und Business tragen überall ihre Farbe.',
    kurzBusiness: 'Kleine Dinge, die beim Arbeiten auffallen: das Deal-Board öffnet die Akte, an der Firma kannst du Unterlagen ablegen, und der Bereich trägt überall seine Farbe.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Firmenakte › Dateien: Verträge, Angebote und andere Unterlagen direkt an der Firma ablegen — mit „+ Datei ablegen“.', bereich: 'business', weg: WEG.firma() },
      ] },
      { art: 'besser', punkte: [
        { text: 'Deals › Board: ein Klick auf eine Karte öffnet die Deal-Akte; Ziehen zwischen den Spalten wechselt weiter die Stufe.', bereich: 'business', weg: WEG.deals() },
        { text: 'Schnellsuche: Treffer für Personen und Kampagnen führen direkt in die große Akte bzw. die Kampagne.', bereich: 'business' },
        { text: 'Rechnungen: das Suchfeld zeigt seinen Hinweis vollständig, und die Filter liegen am Handy in einer wischbaren Zeile.', bereich: 'business', weg: WEG.rechnungen() },
        { text: 'Meilensteine, Ziele, der Fokus und Medien zeigen den Bereich in seiner Farbe — Privat warm, Business lila.', bereich: 'alle' },
      ] },
    ],
  },
  {
    id: 'u-2026-10-31-7',
    datum: '2026-10-31',
    titel: 'Mehr Seiten selbst anpassen',
    kurz: 'Auf weiteren Seiten ordnest du die Karten jetzt selbst: oben rechts „✎ Anpassen“ oder eine Karte länger gedrückt halten — verschieben, Breite wählen, ausblenden. Das Anpassen geht schneller und merkt sich alles.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Sport: alle Reiter — Ziele & Plan, Training, Hyrox, Running, Gym und Erholung — sind anpassbar.', bereich: 'privat', weg: WEG.sport() },
        { text: 'Finanzen › Privat › Überblick: Privat-Index, Für dich, Dieser Monat, Wichtig diese Woche und Größte Ausgaben als Karten zum Anordnen.', bereich: 'privat', weg: WEG.privat() },
        { text: 'Finanzen › Business › Controlling & Ziele: die Karten lassen sich anordnen und ausblenden.', bereich: 'business', weg: WEG.controlling() },
        { text: 'Aufgaben › Überblick: Für dich, die Zahlen und die Bereiche Privat, Firmen und Mandanten — je Sicht (alles, Privat, Business) eigens gemerkt.', bereich: 'alle', weg: WEG.aufgaben() },
        { text: 'Planung › Tag, Monat, Quartal und Jahr: Fokus, Strahl, Forecast, Ziele & Meilensteine und Fälliges als Karten zum Anordnen.', bereich: 'alle', weg: WEG.jahr() },
      ] },
      { art: 'besser', punkte: [
        { text: 'Anpassen geht flüssiger: beim Ziehen und Breite-Wählen zeichnen sich nur die betroffenen Karten neu, große Karten springen nicht mehr hin und her, und beim Zurückkommen steht deine Anordnung sofort da.', bereich: 'alle' },
        { text: 'Karten, die nur manchmal erscheinen, behalten ihren Platz und bleiben ausgeblendet, auch wenn du in der Zwischenzeit etwas anderes verschoben hast.', bereich: 'alle' },
        { text: 'Gesundheit: Schlaf, Körperwerte und die Karten der eigenen Ansicht verlieren beim Anpassen ihren Platz nicht mehr — auch nicht, wenn du zwischendurch die geteilte Ansicht der anderen Person angepasst hast.', bereich: 'privat', weg: WEG.gesundheit() },
      ] },
    ],
  },
  {
    id: 'u-2026-10-31-5',
    datum: '2026-10-31',
    titel: 'Akten öffnen groß',
    kurz: 'Ein Klick auf einen Kontakt, eine Firma, ein Mandat oder einen Deal öffnet jetzt die ganze Akte auf einer eigenen, breiten Seite. „‹ Zurück“ bringt dich genau dorthin in der Liste, wo du warst.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Firmenakte: jede Firma auf einer eigenen Seite — Rolle, BEAN, Mutter und Töchter, Lead, Personen, Deals und Mandate, Umsatz und Rechnungen, Dateien, Termine, Aufgaben, Verlauf und ZOE-Vorschläge, alles bearbeitbar.', bereich: 'business', weg: WEG.firma() },
        { text: 'Mandatsakte: das Mandat breit in zwei Spalten — mit Kreislauf, Zuständig, Fulfillment, Status, Zusatzmodulen, Zeit, Terminen und Rechnungen.', bereich: 'business', weg: WEG.mandat() },
      ] },
      { art: 'besser', punkte: [
        { text: 'Kontakte: ein Klick (oder Enter) öffnet direkt „Kontakt öffnen“ statt der schmalen Karte rechts — die Liste nutzt die ganze Breite.', bereich: 'business', weg: WEG.kontakt() },
        { text: 'Deals › Liste: ein Klick öffnet die Deal-Akte; rechts bleibt die Prognose.', bereich: 'business', weg: WEG.deals() },
        { text: 'Alte Links auf eine Person, Firma oder ein Mandat (aus Meldungen, Aufgaben, Brain) öffnen dieselbe Akte.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-10-31-3',
    datum: '2026-10-31',
    titel: 'Neue Farben für Privat und Business',
    kurz: 'Business trägt jetzt ein Lila, Privat ein warmes Terrakotta. So siehst du auf einen Blick, in welchem Bereich du gerade bist.',
    abschnitte: [
      { art: 'besser', punkte: [
        { text: 'Business ist jetzt Lila: Schalter oben, linke Leiste, Symbole und Kennzeichen der Firmen-Bereiche.', bereich: 'business' },
        { text: 'Privat ist jetzt warmes Terrakotta statt des leisen Golds.', bereich: 'privat' },
        { text: 'Du siehst immer, wo du bist: Der gewählte Reiter, Filter oder Menüpunkt trägt einen deutlichen Ring in der Farbe des Bereichs.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-10-31-4',
    datum: '2026-10-31',
    titel: 'Rechnungen hängen immer an einem Kunden der Markttraktion',
    kurz: 'Eine Rechnung geht nur noch raus, wenn sie einer Firma, Person oder einem Mandat aus der Markttraktion zugeordnet ist. Im Editor suchst du den Kunden direkt oben — oder legst ihn dort neu an.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Rechnung schreiben: Oben im Empfänger steht die Suche nach dem Kunden (Firmen und Personen, mit Ort). „Rechnung stellen“ geht erst, wenn er zugeordnet ist — frei getippte Felder reichen nicht.', bereich: 'alle' },
        { text: 'Unbekannter Kunde: „Neu in der Markttraktion anlegen“ direkt im Editor — die Rechnung ist danach gleich zugeordnet.', bereich: 'alle' },
        { text: 'Rechnungsliste: je Zeile der zugeordnete Kunde, die Suche findet auch Firma und Person, neuer Filter „Ohne Zuordnung“.', bereich: 'business', weg: WEG.rechnungen() },
        { text: 'Ältere Rechnungen ohne Kunden: einmal zuordnen (die Rechnung selbst bleibt unverändert), dann lassen sie sich versenden und mahnen. Stornieren geht wie bisher.', bereich: 'alle' },
      ] },
      { art: 'besser', punkte: [
        { text: 'Kontakt › Umsatz: Rechnungen erscheinen jetzt über ihren zugeordneten Kunden — auch die Rechnungen der Einheiten unter Privat, gekennzeichnet mit „Privat“. Konten „nur Business“ sehen sie nie.', bereich: 'privat' },
        { text: 'Kontakt › Umsatz: Konten „nur Business“ sehen dort jetzt die Rechnungen der Business-Gesellschaften.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-10-31',
    datum: '2026-10-31',
    titel: 'Firmen, Deals, Angebote und Mandate: klarer aufgeteilt',
    kurz: 'Firmen, die Liste der Deals, Angebote und Mandate sind aufgebaut wie Inbox und Kontakte: oben eine Zeile mit Titel und Aktion, darunter Suche und Filter in einer Reihe, dann Liste und Detail nebeneinander — jede Seite scrollt für sich.',
    abschnitte: [
      { art: 'besser', punkte: [
        { text: 'Firmen: Die Firmenliste ist die ganze Seite, die Firmenkarte steht rechts daneben. Rollen, Archiv und Papierkorb findest du hinter „Filter“, die Zielliste hinter „⋯“.', bereich: 'business', weg: WEG.firma() },
        { text: 'Deals › Liste: Die Stufen sind Abschnitte einer Liste. Rechts steht der gewählte Deal, ohne Auswahl die Prognose. Neu: eine Suche über Deal, Firma und Person.', bereich: 'business', weg: '/os/markttraktion?s=deals&a=liste' },
        { text: 'Angebote: Status und Gesellschaft stehen hinter „Filter“ statt in zwei Reihen. „+ Neuer Kunde“ findest du hinter „⋯“ neben „+ Neues Angebot“.', bereich: 'business', weg: WEG.angebot() },
        { text: 'Mandate: Die Mandate stehen nach Status gruppiert, rechts das gewählte Mandat bzw. der Überblick. Gesellschaft und „Beendete zeigen“ hinter „Filter“, der Excel-Import und der Papierkorb hinter „⋯“.', bereich: 'business', weg: WEG.mandat() },
        { text: 'Linke Leiste: Die Oberthemen eines Bereichs (z. B. in der Markttraktion CRM, Vertrieb, Marketing, Steuerung) lassen sich per Klick zuklappen. Die Gruppe, in der du gerade bist, bleibt offen; dein Browser merkt sich, was zu ist.', bereich: 'business' },
        { text: 'Linke Leiste: Jedes Symbol steht jetzt in einer kleinen Kachel in der Farbe des Bereichs, wie das Symbol des Bereichs oben. Der Punkt, auf dem du bist, leuchtet kräftiger.', bereich: 'business' },
        { text: 'Rechnung schreiben unter Business: Einheiten, die zu Privat gehören, stehen dort nicht als Absender. Ein Hinweis mit Link führt jetzt direkt zu Privat › Konten & Buchungen, wo du ihre Rechnungen schreibst.', bereich: 'business', weg: WEG.buchungen({ privat: true }) },
      ] },
    ],
  },
  {
    id: 'u-2026-10-31-2',
    datum: '2026-10-31',
    titel: 'Weitere Kalender gegen Doppelbuchungen',
    kurz: 'Wer auch für andere Firmen arbeitet, verbindet dort seinen Google-Kalender zusätzlich. MAKE OS liest ihn nur mit — belegte Zeiten zählen dann hier als belegt.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Kalender › Einstellungen › Weitere Kalender: bis zu fünf weitere Google-Konten verbinden, Kalender wählen, eine eigene Bezeichnung geben. MAKE OS schreibt dort nie etwas hinein.', bereich: 'business', weg: `${WEG.kalender()}?einstellungen=1` },
        { text: 'Termine dieser Kalender zählen als belegt: freie Zeiten, Buchungsseiten und die Planung rechnen damit. Andere sehen davon nur „Belegt“.', bereich: 'business' },
        { text: 'Beim Anlegen eines Termins kommt ein Hinweis, wenn er sich mit einem Termin dort überschneidet — speichern könnt ihr trotzdem.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-10-30-5',
    datum: '2026-10-30',
    titel: 'Newsletter-Anmeldung über die Website',
    kurz: 'Besucher können sich auf der Website für den Newsletter anmelden. Sie sind erst dabei, wenn sie den Link in der Bestätigungsmail anklicken. Bestätigte Anmeldungen stehen mit Nachweis der Einwilligung in der Kartei.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Anmeldung mit Bestätigung per E-Mail (Double-Opt-in). Unter Marketing › Newsletter wählt ihr das Absender-Postfach, tragt die Adresse der Website ein und schaltet die Anmeldung ein.', bereich: 'business', weg: WEG.marketing('newsletter') },
        { text: 'Bestätigte Anmeldungen kommen mit Wortlaut, Fassung und Zeitpunkten der Einwilligung in die Kartei. Unbestätigte löschen sich nach 30 Tagen von selbst.', bereich: 'business', weg: WEG.marketing('newsletter') },
        { text: 'Das Newsletter-Häkchen in den Checks führt in dieselbe Anmeldung und erscheint nur, wenn sie eingeschaltet ist.', bereich: 'business', weg: WEG.marketing('check') },
        { text: 'Große Vorlagen der Website gibt es per E-Mail: Besucher tragen Vorname und Adresse ein und bekommen die Datei als Link, der 7 Tage gilt. Die Anfrage steht im CRM. Absender ist das Postfach, das ihr unter Marketing › Newsletter gewählt habt — ohne Absender bleibt das Anfordern aus.', bereich: 'business', weg: WEG.marketing('newsletter') },
        { text: 'Jeder Check schickt den Bericht jetzt wirklich per E-Mail, sobald Ergebnis und Adresse da sind (einmal je Teilnahme). Der ausführliche Innovations-Check zeigt ohne Adresse nur die Stufe, den ganzen Bericht gibt es mit Adresse.', bereich: 'business', weg: WEG.marketing('check') },
        { text: 'Auf der Website gibt es den Bereich „Kostenlos“: drei Checks, ein Leitfaden zum Aufbau eines Vertriebsteams mit Arbeitsheft, Ratgeber, Zahlen mit Quelle, neun Vorlagen mit Anleitung und Beispiel (fünf auch als Tabelle für Excel), eine Übersicht nach Phase und die Newsletter-Anmeldung.', bereich: 'business' },
        { text: 'Website neu ausgerichtet: neue Headline zu Sichtbarkeit und Vertrieb, neues Angebot PR und Kommunikation, Events mit verschiedenen Formaten, Innovation mit „erst Struktur und Daten, dann KI“, Sichtbarkeit im Menü nach Positionierung, Homepages, Videos und PR.', bereich: 'business' },
      ] },
      { art: 'besser', punkte: [
        { text: 'Der Innovations-Check vergleicht nach Unternehmensgröße jetzt mit den Destatis-Zahlen von 2025.', bereich: 'business', weg: WEG.marketing('check') },
        { text: 'Die drei Checks im dunklen Design der App: Karten mit Tiefe und Lichtkante, ein Leuchtfaden führt durch das Gespräch, Kopf mit Logo, das zur Website führt. Logo (für dunklen Grund) und Website-Adresse stellt ihr unter Marketing › Innovations-Check ein.', bereich: 'business', weg: WEG.marketing('check') },
        { text: 'Website: neuer Film auf der Startseite mit Raum-Schein und pulsierendem Fokus-Punkt, überall ab-Preise, geprüfte Zahlen zu Unternehmen aus 2026, Über uns mit dem Team dahinter, eigene Seiten hinter „In den Markt“ und „Ins Unternehmen“, Grafiken zum Problem auf fünf Seiten und Plätze für Erklärvideos.', bereich: 'business' },
        { text: 'Website überarbeitet: Startseite kürzer, Film mit Knöpfen im letzten Bild, passender Check als zweiter Knopf auf jeder Seite, Preise als Karten mit markiertem Einstieg, Arbeitsprobe mit Bildern, Absicherung für Homepages, Videos und Tagesworkshop (Freigabe vor dem Bau, Ausstieg), Erstgespräch 30 Minuten, Menü per Tastatur bedienbar.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-10-30-4',
    datum: '2026-10-30',
    titel: 'Checks für die Website: Innovation, Vertrieb, Sichtbarkeit',
    kurz: 'Drei Checks für die Website: der Innovations-Check (kurz oder ausführlich), ein Vertriebs-Check und ein Sichtbarkeits-Check. Jedes Ergebnis nennt nächste Schritte mit euren Angeboten und die nächsten freien Termine fürs Erstgespräch.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Zwei kleine Checks mit je zwölf Fragen: Vertriebs-Check (Organisation, Zahlen, Neukunden) und Sichtbarkeits-Check (Botschaft, Website, Reichweite). Eingegangene Checks stehen gemeinsam unter Marketing › Innovations-Check.', bereich: 'business', weg: WEG.marketing('check') },
        { text: 'Der Innovations-Check misst nur Innovation. Besucher wählen am Anfang: kurz mit 19 Fragen (rund 10 Minuten) oder ausführlich mit rund 50 Fragen in Etappen (rund 25 Minuten). Auswerten geht jederzeit.', bereich: 'business', weg: WEG.marketing('check') },
        { text: 'Für die zwei größten Lücken (Innovations-Check) bzw. die zwei schwächsten Bereiche (kleine Checks) nennt das Ergebnis je einen nächsten Schritt. Darunter steht euer passendes Angebot: Titel, Satz und Link stellt ihr unter Marketing › Innovations-Check ein.', bereich: 'business', weg: WEG.marketing('check') },
        { text: 'Die nächsten freien Termine fürs Erstgespräch stehen direkt im Ergebnis. Ein angetippter Termin ist auf der Buchungsseite schon gewählt.', bereich: 'business' },
        { text: 'Ein Leitsatz unter dem Namen im Kopf des Checks und, falls die Website einer anderen Gesellschaft gehört, ein eigener Verantwortlicher für den Datenschutzhinweis, beides unter Marketing › Innovations-Check.', bereich: 'business' },
      ] },
      { art: 'besser', punkte: [
        { text: 'Ruhigere Ansicht: Zoes Text steht ohne Kasten, oben eine Karte mit den Bereichen des Checks und den weiteren Checks.', bereich: 'business' },
        { text: 'Ist der Check aus oder ein Buchungslink veraltet, sehen Besucher eine neutrale Seite.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-10-30-3',
    datum: '2026-10-30',
    titel: 'Social: Beiträge planen, schneiden und veröffentlichen',
    kurz: 'Unter Markttraktion › Marketing gibt es jetzt Social: Kanäle und Beiträge im Kalender planen, Reels aus eigenen Clips schneiden, Freigegebenes zum Termin veröffentlichen und Kommentare mit Vorschlägen beantworten.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Social unter Marketing: Kanäle mit Zielen, Beiträge mit Text, Beschriftung und Fotos oder Videos aus der Medien-Ablage. Vor jedem Beitrag sagt eine Prüfung, ob er raus darf.', bereich: 'business', weg: WEG.marketing('social') },
        { text: 'Kalender für Woche und Monat: Beiträge mit ihrem Zustand, freie Plätze des Redaktionsplans, Umplanen per Ziehen und „Ohne Termin“ zum Einplanen.', bereich: 'business' },
        { text: 'Automatik: Ein Redaktions-Agent bereitet Beiträge für die freien Termine vor. Was freigegeben ist, geht zum Termin raus. Der Not-Aus im Kanal hält alles an.', bereich: 'business' },
        { text: 'Reel-Werkstatt: Clips und Fotos schneiden, Untertitel erzeugen und korrigieren, Einblendungen setzen. Auf Wunsch werden neue Videos eines Albums von selbst zu Reel-Entwürfen. Raus geht ein Reel erst nach Freigabe.', bereich: 'business' },
        { text: 'Kommentare und Nachrichten: ZOE schlägt Antworten vor, ihr antwortet per Klick. Auf Wunsch antwortet ZOE auf einfache Fragen selbst, mit Tageslimit und KI-Hinweis.', bereich: 'business' },
        { text: 'Zahlen aus den Plattformen übernehmen und auswerten: welche Beiträge wirken und welche Tage und Uhrzeiten am besten laufen.', bereich: 'business' },
        { text: 'Veröffentlichen braucht eine Verbindung zum Konto: unter Automatik „Mit LinkedIn verbinden“ bzw. „Mit Instagram verbinden“, sobald die Einrichtung dafür gemacht ist.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-10-30-2',
    datum: '2026-10-30',
    titel: 'Angebot, Mandat, Rechnung, Lieferung: ein Kreislauf',
    kurz: 'Ein angenommenes Angebot legt das Mandat samt Liquiditätsposten selbst an, fällige Raten und Monatsrechnungen liegen morgens als Entwurf zum Prüfen bereit, und ein beendetes Mandat schließt seinen Fall. Die Mandatsakte zeigt den ganzen Weg auf einer Linie.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Angebot angenommen: Mandat und Posten in der Liquidität entstehen automatisch — mit „Rückgängig“, solange es noch keine Rechnung und keinen Fall gibt. Den Fall startest du weiter selbst (Vorschlag).', bereich: 'business' },
        { text: 'Fällige Raten und Monatsrechnungen: der Morgenlauf legt den Rechnungsentwurf an und eine Aufgabe „Rechnung prüfen & stellen“. Stellen bleibt dein Klick. Startet ab dem nächsten Monat, nie für alte Monate.', bereich: 'business', weg: WEG.rechnungen() },
        { text: 'Mandat beendet: der Fall wird abgeschlossen, offene Schritte enden — Nachsorge und Verlängerung laufen weiter.', bereich: 'business' },
        { text: 'Mandatsakte: eine Zeitleiste von Angebot über Mandat und Raten bis bezahlt, mit der aktuellen Phase und dem nächsten Schritt in einem Satz.', bereich: 'business' },
        { text: 'Bei Produkte & Mandate, Finanzen und Markttraktion zeigt eine Karte, was heute von selbst erledigt wurde; die Prozess-Landkarte zeigt auch für eigene Prozesse offene und fertige Fälle.', bereich: 'business' },
        { text: 'Kontoauszug: nach dem Übernehmen schlägt MAKE OS passende Rechnungen vor — „Als bezahlt vermerken“ mit einem Klick.', bereich: 'business' },
      ] },
      { art: 'besser', punkte: [
        { text: 'Bezahlt oder storniert schließt die Mahnaufgabe der Rechnung von selbst.', bereich: 'business' },
        { text: 'Ein Fall startet immer mit dem Ablauf des Produkts — egal ob aus dem Vorschlag, dem Morgenlauf oder einem Prozess.', bereich: 'business' },
        { text: 'Werkstatt: ein Warte-Schritt kann auf eines von mehreren Ereignissen warten; Prozesse können Rechnungen entwerfen und stellen sowie Angebote stellen (immer erst nach Freigabe).', bereich: 'business' },
        { text: 'Liquidität zeigt, welche Mandate noch nicht im Liquiplan stehen; Raten nach dem Mandatsende fehlen dort nicht mehr.', bereich: 'business' },
      ] },
      { art: 'behoben', punkte: [
        { text: 'Zu einem Angebot mit Mandat entsteht keine zweite Rechnung über alle Positionen mehr.', bereich: 'business' },
        { text: 'Vorlage „Gewonnen → Kickoff“: der Ablauf endet nicht mehr vor „Fall starten“. Wer die Vorlage schon übernommen hat, übernimmt sie einmal neu.', bereich: 'business' },
        { text: '„Angebot nachfassen“ endet, sobald das Angebot entschieden ist — keine Erinnerung an ein schon angenommenes Angebot.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-10-30',
    datum: '2026-10-30',
    titel: 'Inbox und Kontakte: klarer aufgeteilt',
    kurz: 'Inbox und Kontakte nutzen den Bildschirm jetzt ganz: oben eine Zeile mit Titel und Aktion, darunter Suche und Filter in einer Reihe, dann Liste und Detail nebeneinander — jede Seite scrollt für sich, die Seite selbst nicht mehr.',
    abschnitte: [
      { art: 'besser', punkte: [
        { text: 'Inbox: Liste und Gespräch füllen die Höhe, die Fächer sind Abschnitte einer Liste. Ohne offenes Gespräch steht rechts das Lagebild.', bereich: 'alle', weg: '/os/inbox' },
        { text: 'Inbox: Der Mailtext steht voll im Gespräch, ohne kleinen Scrollkasten. Die Spalte mit Kontakt und Deal erscheint nur, wenn genug Platz ist — sonst unten zum Aufklappen.', bereich: 'alle' },
        { text: 'Inbox: Postfächer und „Jetzt abgleichen“ stehen hinter „⋯“ oben rechts; weitere Filter hinter „Filter“.', bereich: 'alle' },
        { text: 'Kontakte: Die Kartei ist die ganze Seite. Suche, „Wer“ und ein Knopf „Filter“ stehen in einer Zeile; aktive Filter siehst du als Chips und entfernst sie mit ✕.', bereich: 'business' },
        { text: 'Kontakte: Runden, „+ Aktivität“ und „+ Angebot“ stehen hinter „⋯“ neben „+ Person“.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-10-29',
    datum: '2026-10-29',
    titel: 'Innovations-Check für die Website',
    kurz: 'Besucher der Website können einen Innovations-Check machen: Fragen beantworten, Stufe sofort sehen, Termin buchen. Der Check kommt ausgeschaltet — einschalten unter Markttraktion › Marketing › Innovations-Check.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Innovations-Check: eine öffentliche Fragenstrecke mit Ergebnis und Stufe. Wer seine Kontaktdaten angibt, steht danach als Lead in der Kartei.', bereich: 'business', weg: WEG.marketing('check') },
        { text: 'Ein- und ausschalten, Buchungsseite für das Gespräch wählen und den Namen festlegen, der im Check steht — alles an einer Stelle unter Marketing.', bereich: 'business', weg: WEG.marketing('check') },
        { text: 'Antworten mit Belegen bewertest du nach einer festen Rubrik; die Stufe rechnet danach neu.', bereich: 'business' },
      ] },
      { art: 'besser', punkte: [
        { text: 'Check und Terminbuchung sind auch über die Adresse der Website erreichbar, ohne dass Besucher die Software sehen.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-10-27',
    datum: '2026-10-27',
    titel: 'Rechnungen: der ganze Kreislauf an einer Stelle',
    kurz: 'Alle Rechnungen stehen in einer Übersicht mit Filter, Suche und Summen. Den Zahlungseingang vermerkst du direkt in der Rechnung, eine stornierte Rechnung kopierst du als korrigierte — und freie Rechnungen holen Kunden aus der Kartei und Positionen aus Produkten.',
    abschnitte: [
      { art: 'neu', punkte: [
        { text: 'Eine Übersicht aller Rechnungen: offen, überfällig, bezahlt im Jahr und Entwürfe als Zahlen oben, darunter Filter, Suche und die ganze Liste.', bereich: 'business', weg: WEG.rechnungen() },
        { text: 'Zahlungseingang direkt in der Rechnung vermerken — die Buchung entsteht dabei mit.', bereich: 'business' },
        { text: 'Freie Rechnung: Kunde aus der Kartei wählen (Anschrift und Zahlungsziel kommen mit) und Positionen aus einem Produkt einfügen — oder alles frei schreiben.', bereich: 'business' },
        { text: 'Rechnung kopieren: als Vorlage für den nächsten Zeitraum oder nach einem Storno als korrigierte Rechnung.', bereich: 'business' },
        { text: 'Die Rechnungen der Selbstständigkeit stehen jetzt unter Privat › Konten & Buchungen bei der Selbstständigkeit — nicht mehr in der Business-Liste.', bereich: 'privat' },
      ] },
      { art: 'besser', punkte: [
        { text: 'Nach dem Stellen direkt über das eigene Postfach senden, mit dem PDF als Anhang.', bereich: 'business' },
        { text: 'Die Rechnung zeigt, woher sie kommt: Angebot, Mandat, Firma oder Kontakt. Die Angebotsnummer steht im PDF.', bereich: 'business' },
        { text: 'Ein geleertes Zahlungsziel nimmt die Vorgabe der Gesellschaft statt 0 Tagen.', bereich: 'business' },
      ] },
      { art: 'behoben', punkte: [
        { text: 'Aus einem Angebot entsteht nach dem Stellen keine zweite volle Rechnung mehr.', bereich: 'business' },
        { text: 'Ein Entwurf kann nicht mehr als bezahlt markiert werden, ohne gestellt zu sein; das Datum des Eingangs liegt nie in der Zukunft.', bereich: 'business' },
        { text: 'Eine Position ohne Bezeichnung geht beim Speichern nicht mehr verloren, und ein Entwurf ohne Positionen zählt nicht mehr mit dem alten Betrag.', bereich: 'business' },
      ] },
    ],
  },
  {
    id: 'u-2026-10-26-3',
    datum: '2026-10-26',
    titel: 'Lieferzeit ab Formular und echte Korrekturschleifen',
    kurz: 'Die Lieferzeit startet, sobald das Formular vollständig ist — das Lieferdatum steht im Fall und in der Mail. Korrekturschleifen laufen als echte Runden, und ein Ablauf kann an einer Stelle enden oder über Phasen springen.',
    abschnitte: [
      { art: 'neu', punkte: [
        { bereich: 'business', text: 'Ein Schritt im Ablauf kann „Lieferzeit startet hier“ tragen (Werktage). Ist er erledigt, steht oben im Fall „Lieferung bis …“ — kommt das Formular später, verschiebt sich das Datum von selbst.' },
        { bereich: 'business', text: 'Mails im Ablauf kennen {{fall.lieferdatum}} und {{fall.lieferzeit}}: „Geplante Lieferung: Montag, 9. November 2026“ statt „[von Hand: Datum]“, „Lieferzeit (10 Werktage)“.' },
        { bereich: 'business', text: 'Korrekturschleife: bei „Korrekturen abgeschlossen? — nein“ laufen „Korrekturen sammeln“ und „umsetzen“ noch einmal, mit eigener Aufgabe je Runde („Runde 2“). Sind alle inklusiven Schleifen genutzt, wird die Entscheidung rot.' },
        { bereich: 'business', text: 'Im Paket: „Danach — Ablauf endet hier“ bzw. „weiter bei …“ (auch in eine spätere Phase); an einer Entscheidung „Wenn nein, noch einmal ab …“.' },
      ] },
      { art: 'behoben', punkte: [
        { bereich: 'business', text: 'Mit einer Laufzeit von 6 Monaten (Folgeangebot statt Verlängerung) liefen die Schritte der Verlängerung nicht mehr unnötig an — der Ablauf endet nach dem Folgeangebot (mit der neuen Ablauf-Datei).' },
      ] },
    ],
  },
  {
    id: 'u-2026-10-26-2',
    datum: '2026-10-26',
    titel: 'Rechnungen nach Raten und Anzahlung',
    kurz: 'Steht im Angebot eine Ratenzahlung oder Anzahlung, übernimmt das Mandat sie: die Rechnungen heißen „Rate 1 von 6“ bzw. Anzahlung und Rest, die Liquidität plant dieselben Beträge.',
    abschnitte: [
      { art: 'neu', punkte: [
        { bereich: 'business', text: 'Mandat aus einem angenommenen Angebot mit Raten: am Mandat steht „6 Raten (monatlich)“, der Knopf heißt „Rate 1 von 6 schreiben“ — jede Rate eine eigene Rechnung, gleich große Beträge auf den Cent.' },
        { bereich: 'business', text: 'Anzahlung aus dem Angebot (z. B. 30 %): erste Rechnung die Anzahlung, die zweite den Rest — dazwischen entsteht keine leere Rechnung mehr.' },
        { bereich: 'business', text: 'Ein eigener Satz zur Zahlung im Angebot steht am Mandat als offener Punkt, damit ihr die Rechnungen danach schreibt.' },
      ] },
      { art: 'behoben', punkte: [
        { bereich: 'business', text: 'Zahlung anpassen im Angebot: die Anzahl der Raten lässt sich frei eintippen (2 bis 12) — das Feld springt nicht mehr. Was nicht passt, wird nicht gespeichert, und das Angebot lässt sich dann nicht stellen.' },
        { bereich: 'business', text: 'Raten und Anzahlung stehen im Angebot netto (zzgl. USt) — genau wie auf den Rechnungen.' },
      ] },
    ],
  },
  {
    id: 'u-2026-10-26',
    datum: '2026-10-26',
    titel: 'Angebote: Raten, Standardtext, PDF und Gmail-Entwurf',
    kurz: 'Angebote schreiben geht jetzt runder: Zahlung in Raten oder mit Anzahlung, ein Standardtext, das Angebot vorher als PDF ansehen und die Mail mit PDF als Entwurf in eurem Gmail.',
    abschnitte: [
      { art: 'neu', punkte: [
        { bereich: 'business', text: 'Zahlung anpassen: unter den Positionen „Zahlung anpassen“ — in Raten, mit Anzahlung und Rest oder als eigener Satz. Die Beträge rechnet das Angebot auf den Cent, der Satz steht im PDF.', weg: WEG.angebot() },
        { bereich: 'business', text: 'Standardtext: unter „Rahmen“ wählt ihr zwischen dem Text des Produkts und einem neutralen Satz („Vielen Dank für Ihr Interesse … unverbindliches Angebot“).' },
        { bereich: 'business', text: '„Angebot ansehen & herunterladen“: erst als Entwurf-PDF ansehen (ohne Nummer, nichts wird festgeschrieben), dann stellen — die Mail mit dem PDF liegt danach als Entwurf in eurem Gmail und geht von dort raus.' },
        { bereich: 'business', text: '„+ Neuer Kunde“ neben „+ Neues Angebot“: jemand ist noch nicht im System? Direkt anlegen und das Angebot für ihn schreiben.' },
      ] },
      { art: 'behoben', punkte: [
        { bereich: 'business', text: 'Der Firmenname aus dem Produkttext steht jetzt richtig im Titel und in den Positionen — kein „{{firma.name}}“ mehr im PDF. Steht noch „[von Hand: …]“ im Text, weist das Angebot vor dem Stellen darauf hin.' },
        { bereich: 'alle', text: 'Kontakt anlegen: was der Browser selbst ausfüllt (Name, E-Mail), wird jetzt sicher übernommen.' },
      ] },
    ],
  },
  {
    id: 'u-2026-10-25',
    datum: '2026-10-25',
    titel: 'Prozesse, zwei Scores, Produkte & Mandate',
    kurz: 'Neu unter Business: „Prozesse“ — alle Abläufe von Marketing bis Fulfillment als Landkarte, in der Werkstatt selbst bauen und intern laufen lassen. Oben auf „Heute“ stehen nur noch zwei Scores, und ein Produkt ist jetzt eine Karte.',
    kurzBusiness: 'Neu: „Prozesse“ — alle Abläufe von Marketing bis Fulfillment als Landkarte, in der Werkstatt selbst bauen und intern laufen lassen. Oben auf „Heute“ steht der Business-Score, und ein Produkt ist jetzt eine Karte.',
    abschnitte: [
      { art: 'neu', punkte: [
        { bereich: 'business', text: 'Prozesse: eine Landkarte der ganzen Firma als Fliege — links Kunden gewinnen, in der Mitte die Übergabe, rechts liefern und ausbauen. Antippen fährt bis zum einzelnen Schritt, auf Wunsch im Vollbild oder als Präsentation.', weg: WEG.prozesse() },
        { bereich: 'business', text: 'Prozesse ist jetzt ein eigenes Werkzeug: beim Öffnen klappt die Leiste links auf Landkarte · Liste · Werkstatt · Vorlagen um, „← MAKE OS“ führt zurück. Der Pfeil oben rechts in jeder Fläche öffnet den ganzen Bildschirm wie in Miro — Werkzeuge schweben am Rand, Zoom unten rechts, das Seitenfeld klappt ein, Esc beendet.', weg: WEG.prozesse() },
        { bereich: 'business', text: 'Werkstatt: Prozesse selbst bauen — Bausteine mit „+“ anhängen, jede Verbindung ein Lichtfaden, eine Maske je Baustein. Dazu Auslöser (Mail, WhatsApp, Lead, Deal, Termin, Zahlung, Zeitplan, Webhook von außen) und Agenten mit Modell, Gedächtnis und Werkzeugen.', weg: WEG.prozesse({ ansicht: 'werkstatt' }) },
        { bereich: 'business', text: 'Werkstatt: bauen wie in n8n — „+“ mitten auf jedem Faden fügt dazwischen ein, Fäden über Phasen und Kantenenden lassen sich umhängen, Doppelklick benennt direkt auf der Fläche, Enter öffnet das große Fenster mit Eingabe · Einstellungen · Ausgabe. Platzhalter klickt oder zieht ihr an den Cursor und seht sofort die Vorschau.', weg: WEG.prozesse({ ansicht: 'werkstatt' }) },
        { bereich: 'business', text: 'Werkstatt testen: „Nur diesen Schritt“ bzw. „Bis hier“ zeigt „würde senden … an …“ als Tabelle, ohne etwas zu senden — mit eigenen Testdaten (nur erfunden) und „Weg annehmen“ je Raute. Dazu „Als Testdaten in Bauen“ aus einem Lauf, eine Karte, Schritte ausschalten, Kopieren zwischen Prozessen, die Mehrfach-Entscheidung und „Modell wirklich fragen“ nur auf euren Klick.', weg: WEG.prozesse({ ansicht: 'werkstatt' }) },
        { bereich: 'business', text: '18 fertige Vorlagen für die Kundengewinnung, vom nächtlichen Prospecting bis zur Gästeliste — und „Head fragen“: der Head schlägt einen ganzen Prozess oder fehlende Bausteine vor, übernommen wird erst mit eurem Klick.', weg: WEG.prozesse({ ansicht: 'werkstatt' }) },
        { bereich: 'business', text: 'Auslöser „Datum am Fall“ startet selbst: n Tage oder Werktage vor bzw. nach Kündigungsfrist, Review, Mandatsende, Event oder Wiedervorlage — je Fall und Stichtag einmal, beim ersten Mal wird nur gemerkt. So laufen auch Event-Nachfassen, geparkte Leads, Empfehlung, Verlängerung und Gästeliste von selbst an.', weg: WEG.prozesse({ ansicht: 'werkstatt' }) },
        { bereich: 'business', text: 'Laufen intern: Schritte werden Aufgaben, alles nach außen liegt als Vorschlag in den Freigaben — gebt ihr eine Mail oder WhatsApp frei, geht sie direkt raus. Jeder Prozess startet im Probelauf, scharf erst mit eurem Klick und einem Budget.' },
        { bereich: 'business', text: 'Reiter „Läufe“ und „Tests“: jeder Lauf auf demselben Bild mit Haken je Schritt, Ablauf und Kosten — ein Lauf lässt sich als Testfall übernehmen.' },
        { bereich: 'business', text: 'Fulfillment im Prozess: auf der Produktkarte unter „Ablauf“ einen Werkstatt-Prozess wählen oder direkt anlegen — ein neues Mandat (auch ein Zusatzmodul) startet ihn, Schritte mit „Dem Kunden zeigen“ erscheinen im Kunden-Link.', weg: WEG.produkt() },
        { bereich: 'business', text: 'Recherche im Prozess nur mit öffentlichen Angaben (Firmenname, Website, Branche) — die gefundenen Felder bestätigt ihr im Stapel, einzeln oder alle auf einmal.' },
        { bereich: 'business', text: 'Landkarte anpassen (Stift auf der Landkarte): Bereiche umbenennen und einfärben, eigene Bereiche anlegen, Kacheln verschieben, umsortieren, kürzer beschriften oder ausblenden — „Auf Vorgabe zurück“ holt alles wieder.', weg: WEG.prozesse() },
        { bereich: 'business', text: 'Jeder Prozess bleibt bearbeitbar: alte Versionen ansehen und als neuen Entwurf zurückholen, „Kopie anlegen“ und „Als Vorlage speichern“ — eure Vorlagen stehen in „Aus Vorlage anlegen“ unter „Eigene Vorlagen“, ohne Personen und Fall-Daten.', weg: WEG.prozesse({ ansicht: 'werkstatt' }) },
        { bereich: 'business', text: 'Stellschrauben der festen Abläufe: öffnet ihr einen System-Prozess, steht unter dem Steckbrief, welche Einstellungen er liest — Kadenz, Mahnstufen, Löschfristen, Nachsorge, Uhrzeiten der Heads, Nachfassfrist, Report-Abstand und mehr —, mit Wert, Vorgabe und „Speichern“. Gespeichert wird dort, wo der Wert ohnehin liegt; Gesetzliches bleibt fest. Kacheln mit Regler-Zeichen sind einstellbar.', weg: WEG.prozesse() },
        { bereich: 'business', text: 'Feste Abläufe ziehen in die Werkstatt: Mahnaufgaben, Fortschritts-Report und Onboarding-Vorschlag lassen sich im Steckbrief „In die Werkstatt überführen“. Zuerst rechnet der neue Prozess im Schatten mit, der alte arbeitet weiter; „Umschalten“ geht erst, wenn beide einige Tage dasselbe tun. Hältst du ihn an, arbeitet wieder der alte Weg — dieselben Kennungen, nichts doppelt.', weg: WEG.prozesse() },
        { bereich: 'business', text: 'Auch Power Hour, Event-Nachfassen und Übergabe lassen sich überführen. Neu ist der Auslöser „je Person ab Uhrzeit“: einmal am Tag je Person, Business-frei kommt er danach. Was der alte Weg nicht tat — Follow-ups nach dem Event, Mandat-Vorschlag und Übergabe-Aufgabe nach „Deal gewonnen“ —, steht im Band als „Neu gegenüber dem alten Weg“ und zählt im Schatten nur mit.', weg: WEG.prozesse() },
        { bereich: 'business', text: 'Stellschrauben mit Masken: im Steckbrief ändert ihr MQL-/SQL-Schwelle und Temperatur des Scorings, je Buchungsseite An/aus, Dauer, Vorlauf, Termine je Tag und Puffer und — als Inhaber — An/aus, Modell, Budget und Autonomie der Heads. Playbooks und Event-Vorlagen lassen sich bearbeiten, kopieren und auf Standard zurücksetzen; Rechtshinweise bleiben fest.', weg: WEG.vorlagenBearbeiten('playbook') },
        { bereich: 'alle', text: 'Oben auf „Heute“ steht der Score eures Bereichs: unter Privat der Privat-Score (je Person), unter Business der Business-Score. Antippen öffnet Säulen, Kennzahlen und den größten Hebel.' },
        { bereich: 'business', text: 'Die Leistungstreppe ist jetzt euer Katalog: Stufen von links nach rechts, Alternativen übereinander, je Produkt Preis, Kunden und freie Plätze.', weg: WEG.produkt() },
        { bereich: 'business', text: 'Produkte geführt anlegen: Name, Art, Preis, Gesellschaft und ein Satz — danach öffnet sich die Karte mit allen Einzelheiten.', weg: WEG.produkt() },
        { bereich: 'business', text: 'Preise kombinierbar: einmalig, monatlich, jährlich, je Event, Tages- oder Stundensatz, Erfolgsanteil — mit Anzahlung, Kontingent oder Deckel.' },
        { bereich: 'business', text: 'Vertrag und Regeln am Produkt: Mindestlaufzeit, Kündigung, Anrechnung auf ein anderes Produkt, höchstens N Kunden gleichzeitig, inklusive Leistungen.' },
        { bereich: 'business', text: 'Mandat aus dem Produkt: Honorar, Laufzeit, Gesellschaft und Leistungen kommen mit — dazu Zusatzmodule, die Rechnung, Liquidität und Fall mitrechnen.', weg: WEG.mandat() },
        { bereich: 'business', text: 'Produkte importieren: aus einer Tabelle oder Datei, mit Vorschau „neu · ändert · gleich“ — erst „Übernehmen“ schreibt.', weg: WEG.produkt() },
        { bereich: 'business', text: 'Kombinierte Preise bis ins Mandat: der laufende Preis wird das Honorar, jeder weitere Teil — etwa Festpreis oder Tagessatz — ein Zusatzmodul. Rechnung, Liquidität und Planung rechnen alle Teile.', weg: WEG.produkt() },
        { bereich: 'business', text: 'Angebot je Preis-Teil: jeder Teil eine eigene Position, Tagessätze „je Tag“ mit der geplanten Menge; der Deal trennt laufend und einmalig.' },
        { bereich: 'business', text: '„Mandat anlegen“ öffnet erst ein Fenster: Honorar, Zusatzmodule und Laufzeit zum Prüfen, Start wählbar — Vorgabe ist der Erste des nächsten Monats. Überall gleich: am Deal, am Angebot, im Fulfillment, über ZOE und bei „+ Mandat“.', weg: WEG.mandat() },
        { bereich: 'business', text: 'Die erste Rechnung kennt Anzahlung und Tagessatz; „Rechnung stellen“ fragt vorher, und die Fälligkeit ist der Zahltag im Liquiplan.' },
        { bereich: 'business', text: 'Formular „Angebot anfordern“ unter Markttraktion › Formulare: Kunde suchen oder neu anlegen, Produkte wählen — Kunde, Deal und Angebot entstehen in einem Schritt. Stimmen Listenpreis, Adresse und Datenschutz, geht das Angebot mit PDF aus eurem Postfach raus, sonst liegt es zur Freigabe.', weg: WEG.formulare() },
        { bereich: 'business', text: 'Externe Vertriebler bekommen einen eigenen Link zum Formular — ohne Einblick in eure Kartei, jederzeit widerrufbar.', weg: WEG.formulare() },
        { bereich: 'alle', text: 'Angebote und Rechnungen „Über <Postfach> senden (mit PDF)“: die Mail öffnet sich in der Inbox mit dem PDF im Anhang, ihr klickt nur noch „Senden“; danach steht am Beleg, wann und worüber er raus ist.' },
        { bereich: 'business', text: 'Artikelnummern an Preis-Teilen, Angebot und Rechnung, eine Kundennummer je Firma, das Rechnungsnummer-Format je Gesellschaft und — wenn gewünscht — ein Annahmeblock und der AGB-Link im Angebot.' },
        { bereich: 'business', text: 'Je Produkt eigene Einleitung, Begleit-Mail und Willkommensmail; die Laufzeit (z. B. 6 oder 12 Monate) wählt ihr im Angebot und am Mandat.', weg: WEG.produkt() },
        { bereich: 'privat', text: 'Auch Mandate der Selbstständigkeit bekommen Fulfillment: Fall, Ablauf, Onboarding und Kunden-Link — die Finanzen bleiben unter Privat.' },
        { bereich: 'business', text: 'Ein Fall nutzt den Ablauf seines Produkts aus der Werkstatt: „Fall starten“ belegt ihn vor, die Reise zeigt seine Phasen, und „Fall anlegen“ startet die Abläufe gleich mit.', weg: WEG.fulfillment() },
        { bereich: 'business', text: 'Werkstatt: Entscheidungen mit mehreren Ausgängen, einen Teilprozess direkt an Ort und Stelle anlegen, und „Schritt testen“ zeigt, was er finden würde.', weg: WEG.prozesse({ ansicht: 'werkstatt' }) },
        { bereich: 'business', text: 'Markttraktion ist ein eigenes Werkzeug wie HubSpot: die Leiste links klappt auf ihr Menü um — Kontakte und Firmen, Vertrieb, Marketing samt Netzwerken, Steuerung mit „Automationen & Head“, unten die Stammdaten. Neu „Auswertung“: der Weg vom Kontakt zum gewonnenen Deal als Lichtfaden, dazu Traktions-Index, Scoreboard, Kanäle und Pipeline. „+ Angebot“ steht in Kontakt-, Firmen- und Deal-Akte.', weg: WEG.auswertung() },
        { bereich: 'alle', text: 'Auch Produkte & Mandate, Unternehmen, Finanzen und Planung sind jetzt Werkzeuge: beim Öffnen klappt die Leiste links auf ihr Menü um (am Handy oben im „Menü“), die Reiterzeilen auf den Seiten sind weg. Je Bereich gibt es „Automationen & Head“ — die Abläufe des Bereichs und sein Head; unter Privat nur, wo es einen Head gibt. Planung › „Woche planen“ öffnet den Kalender.', weg: WEG.jahr() },
        { bereich: 'alle', text: 'Ebenso Kalender, Inbox, Aufgaben, ZOE und die übrigen Bereiche eurer Sicht: die Leiste links klappt auf ihr Menü um (am Handy oben im „Menü“), doppelte Reiterzeilen sind weg. Der Kalender trägt seine Spalte unter dem Menü, die Inbox zeigt ihre Bereiche, die Aufgaben ihre Spaces. „Automationen & Head“ gibt es, wo es Prozesse oder einen Head gibt.', weg: WEG.aufgaben() },
      ] },
      { art: 'besser', punkte: [
        { bereich: 'alle', text: 'Der gemischte Wachstums-Score ist weg — Finanzen zeigt nur noch die Finanzen der Sicht, Privat zeigt Privat und Business zeigt Business.' },
        { bereich: 'business', text: 'Die Säule „Fulfillment“ im Business-Score heißt jetzt „Prozesse“.' },
        { bereich: 'business', text: 'Werkstatt: bei Warten-Schritten stehen „Höchstens (Stunden)“ und „Arbeitszeit zählen“ jetzt im Panel, bei Entscheidungen „Entscheiden binnen (Tagen)“ — so lässt sich an übernommenen Vorlagen jeder Wert ändern.' },
        { bereich: 'business', text: 'Werkstatt: „+“ hängt genau an diesen Ausgang und ändert nie, wohin ein anderer Faden führt; im Panel ist jeder Ausgang wählbar (auch „weiter“), ⌘V fügt lose an der Maus ein, und am Start heißt es jetzt „Auslöser ändern“.', weg: WEG.prozesse({ ansicht: 'werkstatt' }) },
        { bereich: 'business', text: 'Event-Nachfassen „48 Stunden“ heißt überall zwei Werktage; „keine Entscheidung“ ist ein eigener Verlustgrund.' },
        { bereich: 'business', text: 'Anrechnung (z. B. eines Workshops auf das Mandat): angerechnet wird alles inklusive gewählter Optionen; was in den ersten Monat nicht passt, wandert auf die nächsten Rechnungen — Liquidität rechnet genauso.' },
        { bereich: 'business', text: 'Tages- und Stundensätze planen mit einer Menge je Monat; abgerechnet werden die echten Stunden bzw. Tage.' },
        { bereich: 'business', text: '„Höchstens N gleichzeitig“: beim nächsten Mandat warnt MAKE OS „alle Plätze belegt“ — anlegen geht trotzdem.' },
        { bereich: 'business', text: 'Nach einem neuen Mandat mit Ablauf fragt MAKE OS „Kundenonboarding jetzt starten?“.' },
        { bereich: 'business', text: 'Das Angebot übernimmt alle Preise eines Produkts als Positionen, Optionen hakt ihr an; es heißt nach Firma und Produkt, und der Deal folgt dem angenommenen Angebot.' },
        { bereich: 'business', text: 'Die Rechnungsanschrift wird an der Firma gespeichert.' },
        { bereich: 'business', text: 'Planung und Export kennen alle Teile: die Ist-Basis aus Mandaten und Deals bringt Zusatzmodule und Einmalbeträge mit, der Export der Deals den Einmal-Anteil, der der Mandate die Zusatzmodule.' },
        { bereich: 'alle', text: 'Abgeleitete Ziele (Quartal, Monat, Woche) ziehen ihren Fortschritt wieder mit dem Jahresziel mit.' },
      ] },
      { art: 'behoben', punkte: [
        { bereich: 'business', text: 'Ein neuer Fall zeigt keine Phase mehr fälschlich als „erledigt“; was nebenher läuft, heißt „läuft“.' },
        { bereich: 'business', text: 'Der Kopf eines Falls nennt die Firma nur noch einmal — intern wie im Kunden-Link.' },
        { bereich: 'business', text: 'Ein Konto „nur Business“ sieht den Produktkatalog in der Planung.' },
        { bereich: 'business', text: 'Der Lieferumfang verdoppelt sich nicht mehr, und ein getippter Punkt geht beim Schließen nicht verloren.' },
        { bereich: 'business', text: 'Liquidität: Ein Monat mit gestellter Rechnung zählt nicht mehr doppelt (Rechnung und Planposten).' },
      ] },
    ],
  },
  {
    // Kennung/Datum vorläufig: das nächste Update (Datum beim Hochladen eintragen, danach nie mehr ändern).
    id: 'u-2026-10-18-2',
    datum: '2026-10-18',
    titel: 'Kleine Verbesserungen',
    kurz: 'Die ZOE-Kugel ist wieder immer sichtbar, und die Suche nach freier Zeit kennt auch Termine aus der eigenen iCloud-Verbindung.',
    abschnitte: [
      { art: 'besser', punkte: [
        { bereich: 'alle', text: 'Die ZOE-Kugel ist wieder immer sichtbar und verdeckt trotzdem keine Knöpfe.' },
        { bereich: 'alle', text: 'Bei der Suche nach freier Zeit zählen auch Termine aus der eigenen iCloud-Verbindung.' },
      ] },
    ],
  },
  {
    id: 'u-2026-10-18',
    datum: '2026-10-18',
    titel: 'Das große Herbst-Update',
    kurz: 'Fulfillment für eure Kunden, ein neuer Kalender, Routinen 2.0, mehr Gesundheit und viele Verbesserungen — und ab jetzt nach jedem Update diese Übersicht.',
    kurzBusiness: 'Fulfillment für eure Kunden, ein neuer Kalender, Rechnungen aus dem Mandat und viele Verbesserungen — und ab jetzt nach jedem Update diese Übersicht.',
    abschnitte: [
      { art: 'neu', punkte: [
        { bereich: 'alle', text: 'Was ist neu: Nach jedem Update zeigt MAKE OS einmal, was dazugekommen ist. Alles steht dauerhaft unter Einstellungen › Was ist neu.', weg: '/os/neuigkeiten' },
        { bereich: 'business', text: 'Fulfillment unter Produkte & Mandate: Abläufe selbst bauen wie auf einem Whiteboard (Schritt, Nachricht, Entscheidung, Erinnerung, Termin, Bestätigung). Jeder neue Kunde bekommt seinen Fall mit „Sie sind hier“.', weg: WEG.fulfillment() },
        { bereich: 'business', text: 'Onboarding je Kunde: Willkommensmail in 24 Stunden, Kick-off, Ansprechpartner, Ziele mit Ausgangslage — danach legt der Ablauf die Aufgaben mit Fristen selbst an.', weg: WEG.fulfillment('onboarding') },
        { bereich: 'business', text: 'Kunden-Seite und Report alle zwei Wochen: was erledigt ist, was als Nächstes kommt und worauf wir beim Kunden warten.' },
        { bereich: 'business', text: 'Leistungstreppe: Fortschritt, Ampel und nächster Schritt je Kunde auf einen Blick.', weg: '/os/mandate' },
        { bereich: 'business', text: 'Monatsrechnung direkt aus dem Mandat — angefangene Monate werden anteilig berechnet, die Liquidität rechnet genauso.', weg: WEG.rechnungen() },
        { bereich: 'business', text: 'Markttraktion › Planung: vom Umsatzziel rückwärts zu den Aktivitäten je Woche, mit Wochen-Scoreboard.', weg: '/os/markttraktion?s=planung' },
        { bereich: 'business', text: 'Unternehmen: Beschluss-Buch, Satzungsstand, Pflichten-Kalender und ein wöchentlicher Recht-Check.', weg: WEG.unternehmen() },
        { bereich: 'alle', text: 'Heute: die Top 3 des Tages und ein kurzes Tages-Briefing.', weg: WEG.heute() },
        { bereich: 'alle', text: 'Kalender wie Google: volle Höhe, Sprung auf „jetzt“, mehrtägige Aufgaben als ein Balken, am Handy Tag und drei Tage.', weg: WEG.kalender() },
        { bereich: 'privat', text: 'Routinen 2.0: x-mal pro Woche, alle paar Tage, mehrmals täglich — mit Zähler („5 von 8“) und Pause, ohne dass die Serie verloren geht.', weg: WEG.routinen() },
        { bereich: 'privat', text: 'Gesundheit: Erholung (Programme und Behandlungen), Schlaf-Hilfe, Tages-Check und euer Training auf einen Blick.', weg: WEG.gesundheit() },
        { bereich: 'privat', text: 'Ziele: „Unsere“, „Meine“ und eigene Meilensteine an den eigenen Zielen.', weg: '/os/planung' },
        { bereich: 'alle', text: 'Inbox: Suche, Übergeben an die andere Person und Aufgaben-Vorschläge aus Mails.', weg: WEG.inbox() },
        { bereich: 'alle', text: 'Erklärungen an allen Einstellungen — einfach die Zeile antippen.', weg: '/os/system' },
      ] },
      { art: 'besser', punkte: [
        { bereich: 'alle', text: 'Zweiter Faktor: „Gerät merken“ — der Code wird auf einem Gerät nur noch alle 90 Tage abgefragt.', weg: WEG.konto() },
        { bereich: 'alle', text: 'Brain-Kugel: zoomen, drehen und verschieben.', weg: WEG.wissen() },
        { bereich: 'alle', text: 'Die Zahlen passen überall zusammen — Index, Cockpit, Liquidität und Planung rechnen mit denselben Werten.' },
        { bereich: 'business', text: '„Mandat beenden“ fragt nach dem Enddatum, warnt bei Mindestlaufzeit und beendet die Zahlungen in der Liquidität im selben Schritt.' },
        { bereich: 'alle', text: 'Die ZOE-Kugel weicht beim Lesen aus, damit sie keine Knöpfe mehr verdeckt.' },
      ] },
      { art: 'behoben', punkte: [
        { bereich: 'alle', text: 'Ein Konto „nur Business“ sieht nirgends private Termine, Aufgaben oder Ziele — auch nicht über Heute, die Glocke oder ZOE.' },
        { bereich: 'business', text: 'Ein beendetes Mandat zählt in der Liquidität nicht mehr mit, und Beträge werden auf den Cent gerechnet.', weg: WEG.liquiditaet() },
        { bereich: 'alle', text: 'Viele kleine Texte, Zahlen und Darstellungen am Handy.' },
      ] },
    ],
  },
];

const ZEICHEN_MAX = 400;
/** Nur Adressen innerhalb der App (keine fremden Ziele aus Daten). */
export const wegGueltig = (w: unknown): w is string => typeof w === 'string' && w.length <= 300 && /^\/os(\/|\?|#|$)/.test(w);

/**
 * Die Updates für ein Konto (rein): ein Konto „nur Business“ bekommt keine Privat-Punkte und die Business-Fassung des Kurztexts; leere
 * Abschnitte fallen weg, Updates ohne Punkt ebenso. `null` (unbekannt) = wie „nur Business“ (lieber ein Punkt zu wenig).
 */
export function neuigkeitenFuer(liste: readonly Neuigkeit[], k: { nurBusiness: boolean | null }): Neuigkeit[] {
  const nurBusiness = k.nurBusiness !== false;
  return liste.map(n => {
    const abschnitte = n.abschnitte
      .map(a => ({ art: a.art, punkte: a.punkte.filter(p => !(nurBusiness && p.bereich === 'privat')).map(p => ({ text: p.text.slice(0, ZEICHEN_MAX), bereich: p.bereich, ...(wegGueltig(p.weg) ? { weg: p.weg } : {}) })) }))
      .filter(a => a.punkte.length);
    const { kurzBusiness, ...rest } = n;
    return { ...rest, kurz: nurBusiness && kurzBusiness ? kurzBusiness : n.kurz, abschnitte };
  }).filter(n => n.abschnitte.length);
}

/**
 * Welche Updates hat die Person noch nicht gesehen? (rein) — alle, die NACH dem zuletzt gesehenen kommen (Reihenfolge der Liste). Hat sie noch
 * nie eins gesehen, nur Updates nach dem Tag, an dem ihr Konto angelegt wurde (wer neu dazukommt, bekommt den Willkommensgruß, nicht die
 * Geschichte von vorher). Ohne bekanntes Anlagedatum: alle.
 */
export function ungelesene(liste: readonly Neuigkeit[], gesehen: string | null, angelegtTag?: string | null): Neuigkeit[] {
  if (gesehen) {
    const i = liste.findIndex(n => n.id === gesehen);
    if (i >= 0) return liste.slice(0, i);
  }
  return angelegtTag ? liste.filter(n => n.datum > angelegtTag) : [...liste];
}

/** Ist das eine Kennung aus der Liste? */
export const istNeuigkeit = (id: unknown): id is string => typeof id === 'string' && NEUIGKEITEN.some(n => n.id === id);
