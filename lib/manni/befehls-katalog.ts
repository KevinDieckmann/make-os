// ─── Vision Control › Befehls-Katalog Vertrieb + Marketing (22.12., KUNDENGEWINNUNG_MANNI_PLAN.md › 2.3) — rein, nur Daten, client-sicher ──────
// Wunsch des Inhabers: „mindestens 50 Befehle, die uns helfen, den Sales nur über Manni zu lenken“. Hier steht je Befehl, wie man ihn sagt
// (`satz` + `varianten`), welche Werkzeuge Manni dafür angeboten bekommen muss (`werkzeuge`, Namen aus dem Register) bzw. welche geführte Runde
// er startet (`runde`, Ablauf-Art aus lib/ablauf/arten) und was dabei herauskommt (`wirkung`: nur lesen · Karte zum Ja · Runde).
// Der Katalog erkennt NICHTS selbst: gewählt wird weiter über `manniWerkzeugWahl` (lib/manni/werkzeug-wahl.ts) und `befehlErkennen`
// (lib/manni/befehle.ts). Der Wächter tests/manni-befehls-katalog.test.ts prüft, dass jeder Satz und jede Variante dort sein Werkzeug bekommt.
// Nutzer: die Liste „Was kann ich sagen?“ in Vision Control (components/os/manni/WasKannIchSagen.tsx), die Prüfgespräche `pg-katalog-<id>`
// und der Export ins Brain (`katalogAlsMarkdown`, abgelegt vom Hauptlauf). Alles erfunden und neutral: Platzhalter „Beispiel GmbH“, „Herr Muster“
// — keine echten Namen, Firmen, Beträge. Kennungen NIE ändern; neue Befehle unten in ihrer Gruppe anhängen.
// `geplant: true` = das Werkzeug wird gerade gebaut und steht noch nicht im Register — der Wächter überspringt den Eintrag, die Oberfläche zeigt ihn nicht.

export type BefehlsGruppe =
  | 'tag' | 'leads' | 'termine' | 'angebote' | 'nachfassen' | 'pipeline' | 'marketing' | 'netzwerk' | 'automatik' | 'auswertung' | 'mail'
  | 'zusammenhang' | 'gedaechtnis'
  // 23.12. (Planen per Stimme): Planung, Finanzen, Fokus — auch im Modus Privat (`modus: 'beide'` bzw. 'privat').
  | 'planung' | 'finanzen' | 'fokus'
  // 23.12.: Familie & Partnerschaft — nur Modus Privat.
  | 'familie'
  // 24.12.: eigene Gesundheit — Wochenbild, Routinen, Reha/Wiedereinstieg mit Stufen und Check-ins — nur Modus Privat.
  | 'gesundheit';

/** Reihenfolge = Reihenfolge in der Oberfläche und im Export. */
export const BEFEHLS_GRUPPEN: readonly { id: BefehlsGruppe; titel: string }[] = [
  { id: 'tag', titel: 'Tag beginnen' },
  { id: 'leads', titel: 'Leads & Qualifizieren' },
  { id: 'termine', titel: 'Termine' },
  { id: 'angebote', titel: 'Angebote & Deals' },
  { id: 'nachfassen', titel: 'Nachfassen' },
  { id: 'pipeline', titel: 'Pipeline & Prognose' },
  { id: 'marketing', titel: 'Kampagnen & Marketing' },
  { id: 'netzwerk', titel: 'Netzwerk & Empfehlung' },
  { id: 'automatik', titel: 'Automatik & Prozesse' },
  { id: 'auswertung', titel: 'Auswertung' },
  // 22.12. (MANNI_5X_PLAN A1 „Mail ganz“)
  { id: 'mail', titel: 'Mails' },
  // 22.12. (MANNI_5X_PLAN A2 „Zusammenhänge“)
  { id: 'zusammenhang', titel: 'Zusammenhänge öffnen' },
  // 22.12. (MANNI_5X_PLAN A6 „Eigenes Gedächtnis“)
  { id: 'gedaechtnis', titel: 'Gedächtnis & Lernen' },
  // 23.12. (Planen per Stimme)
  { id: 'planung', titel: 'Planen & Meilensteine' },
  { id: 'finanzen', titel: 'Geld & Was-wäre-wenn' },
  { id: 'fokus', titel: 'Fokus & Produktivität' },
  // 23.12. (Wochen-Check zu zweit)
  { id: 'familie', titel: 'Familie & Partnerschaft' },
  // 24.12. (Gesundheit an Manni)
  { id: 'gesundheit', titel: 'Leben, Gesundheit & Routinen' },
];

/** Was ein Befehl bewirkt: nur lesen · eine Karte zum Ja (nichts wirkt ohne Klick) · eine geführte Runde. */
export type BefehlsWirkung = 'lesen' | 'karte' | 'runde';

export const WIRKUNG_TEXT: Readonly<Record<BefehlsWirkung, string>> = {
  lesen: 'liest nach',
  karte: 'Karte zum Ja',
  runde: 'geführte Runde',
};

export interface Befehl {
  /** Feste Kennung — nie ändern (Prüfgespräche `pg-katalog-<id>`, Export). */
  id: string;
  gruppe: BefehlsGruppe;
  /** Der Satz, wie man ihn sagt. */
  satz: string;
  /** Zwei bis drei andere Formulierungen. */
  varianten: readonly string[];
  /** Mindestens eines davon muss Manni für den Satz angeboten bekommen. */
  werkzeuge: readonly string[];
  /** Geführte Runde (Ablauf-Art, Bereich Business), die der Befehl startet. */
  runde?: string;
  wirkung: BefehlsWirkung;
  /** In welchem Modus der Satz geht (23.12. geöffnet): 'beide' = Business und Privat. Der Wächter prüft den Satz in jedem genannten Modus. */
  modus: BefehlsModus;
  /** Werkzeug noch im Bau — vom Wächter übersprungen, in der Oberfläche nicht gezeigt. */
  geplant?: true;
}

export type BefehlsModus = 'business' | 'privat' | 'beide';
const B = 'business' as const;
const BEIDE = 'beide' as const;
const P = 'privat' as const;
/** Die Modi, in denen ein Befehl geht. */
export const befehlsModi = (b: Pick<Befehl, 'modus'>): readonly ('business' | 'privat')[] => (b.modus === 'beide' ? ['business', 'privat'] : [b.modus]);

export const BEFEHLS_KATALOG: readonly Befehl[] = [
  // ── Tag beginnen ──────────────────────────────────────────────────────────────────────────────────────────────────────────
  { id: 'tag-starten', gruppe: 'tag', satz: 'Tag starten', varianten: ['Lass uns den Tag starten', 'Starte meinen Tag'],
    werkzeuge: ['ablauf_starten', 'heute_lage'], runde: 'tag-starten', wirkung: 'runde', modus: B },
  { id: 'heute-wichtig', gruppe: 'tag', satz: 'Was steht heute an?', varianten: ['Was ist heute wichtig?', 'Was sind meine Top 3 für heute?'],
    werkzeuge: ['heute_lage', 'aufgaben_lage'], wirkung: 'lesen', modus: B },
  { id: 'lagebild', gruppe: 'tag', satz: 'Gib mir das Lagebild der Firma', varianten: ['Wie stehen wir?', 'Was brennt gerade?'],
    werkzeuge: ['was_haengt', 'business_index', 'sales_lage', 'pipeline'], wirkung: 'lesen', modus: B },
  { id: 'freigaben', gruppe: 'tag', satz: 'Freigaben durchgehen', varianten: ['Geh mit mir die Freigaben durch', 'Freigaben-Durchgang starten'],
    werkzeuge: ['ablauf_starten', 'freigaben_lage'], runde: 'freigaben-durchgang', wirkung: 'runde', modus: B },
  { id: 'inbox', gruppe: 'tag', satz: 'Inbox durchgehen', varianten: ['Posteingang durchgehen', 'Geh mit mir die Mails durch'],
    werkzeuge: ['ablauf_starten', 'inbox_lage'], runde: 'inbox-durchgang', wirkung: 'runde', modus: B },
  { id: 'woche-planen', gruppe: 'tag', satz: 'Woche planen', varianten: ['Lass uns die Woche planen', 'Plane meine Woche'],
    werkzeuge: ['ablauf_starten', 'planung_lage'], runde: 'woche-planen', wirkung: 'runde', modus: B },
  // 22.12. (MANNI_5X_PLAN A4): Morgen mit Manni — Welt, Tag, Sales-Top-3, Freigaben in einem Ablauf.
  { id: 'morgen', gruppe: 'tag', satz: 'Guten Morgen', varianten: ['Starte die Morgenrunde', 'Morgen mit Manni'],
    werkzeuge: ['ablauf_starten'], runde: 'morgen', wirkung: 'runde', modus: B },

  // ── Leads & Qualifizieren ─────────────────────────────────────────────────────────────────────────────────────────────────
  { id: 'qualifizieren', gruppe: 'leads', satz: 'Qualifizierungsrunde starten', varianten: ['Qualifiziere mit mir die neuen Leads', 'Leads qualifizieren'],
    werkzeuge: ['ablauf_starten', 'qualifizierung_lage'], runde: 'qualifizierung-runde', wirkung: 'runde', modus: B },
  { id: 'neue-leads', gruppe: 'leads', satz: 'Welche neuen Leads haben wir?', varianten: ['Zeig mir die Leads dieser Woche', 'Welche Leads sind gerade heiß?'],
    werkzeuge: ['qualifizierung_lage', 'crm_suche', 'crm_lage'], wirkung: 'lesen', modus: B },
  { id: 'lead-anlegen', gruppe: 'leads', satz: 'Leg einen neuen Kontakt an: Herr Muster von der Beispiel GmbH',
    varianten: ['Neuer Lead: Frau Beispiel, Geschäftsführerin der Muster AG', 'Nimm die Firma Beispiel GmbH als Lead auf'],
    werkzeuge: ['aktion_vorbereiten', 'crm_vorschlag', 'notiere_kontakt'], wirkung: 'karte', modus: B },
  { id: 'kontakt-akte', gruppe: 'leads', satz: 'Zeig mir die Kontakt-Akte von Herrn Muster',
    varianten: ['Was wissen wir über die Firma Beispiel GmbH?', 'Was ist der letzte Stand beim Kontakt Muster?'],
    werkzeuge: ['kontakt_akte', 'firma_akte', 'crm_suche', 'suche_kontakt'], wirkung: 'lesen', modus: B },
  { id: 'bis-sql', gruppe: 'leads', satz: 'Was fehlt dem Lead Beispiel GmbH noch bis SQL?', varianten: ['Ist der Lead Muster schon SQL?', 'Welche Leads sind bereit für ein Angebot?'],
    werkzeuge: ['qualifizierung_lage', 'kontakt_akte'], wirkung: 'lesen', modus: B },
  { id: 'liegende-leads', gruppe: 'leads', satz: 'Welche Leads sind liegen geblieben?', varianten: ['Welche Kontakte haben wir lange nicht angesprochen?', 'Zeig mir kalte Leads'],
    werkzeuge: ['crm_suche', 'qualifizierung_lage', 'was_haengt', 'netzwerk_lage'], wirkung: 'lesen', modus: B },
  { id: 'liste-importieren', gruppe: 'leads', satz: 'Importiere diese Tabelle mit Leads', varianten: ['Übernimm die CSV in die Kartei', 'Liste importieren'],
    werkzeuge: ['datei_importieren', 'datei_eingang'], wirkung: 'karte', modus: B },
  { id: 'firmensuche', gruppe: 'leads', satz: 'Starte eine Firmensuche für Restaurants in Berlin',
    varianten: ['Such neue Handwerksbetriebe in Potsdam', 'Firmensuche Einzelhandel starten'],
    werkzeuge: ['funde_suche_vorbereiten'], wirkung: 'karte', modus: B },
  { id: 'lead-fit', gruppe: 'leads', satz: 'Wie gut passt die Beispiel GmbH zu uns?', varianten: ['Welcher Fit hat der Lead Muster?'],
    werkzeuge: ['lead_fit'], wirkung: 'lesen', modus: B },
  { id: 'funde-sichten', gruppe: 'leads', satz: 'Zeig mir die neuen Funde der Firmensuche', varianten: ['Welche Firmen hat die Suche gefunden?'],
    werkzeuge: ['funde_stand'], wirkung: 'lesen', modus: B },
  // 23.12. (Lücke 9, Prospecting): Recherche-Datei übernehmen, Zielliste pflegen, Eintrag in die Kartei — alles als Karte.
  { id: 'funde-import', gruppe: 'leads', satz: 'Importier die Recherche-Liste aus dem Anhang', varianten: ['Übernimm die Recherche-Datei in die Funde'],
    werkzeuge: ['datei_eingang', 'datei_importieren', 'funde_stand'], wirkung: 'karte', modus: B },
  { id: 'zielliste', gruppe: 'leads', satz: 'Setz die Beispiel GmbH auf die Zielliste', varianten: ['Zeig mir die Zielliste', 'Setz Muster auf der Zielliste auf qualifiziert'],
    werkzeuge: ['aktion_vorbereiten', 'funde_stand'], wirkung: 'karte', modus: B },
  { id: 'prospect-kartei', gruppe: 'leads', satz: 'Übernimm die Beispiel GmbH von der Zielliste in die Kartei', varianten: ['Leg Muster aus dem Prospecting als Firma an'],
    werkzeuge: ['aktion_vorbereiten', 'funde_stand'], wirkung: 'karte', modus: B },
  // 22.12. (Manni bedient die Kundengewinnung wie die Oberfläche): Lead außerhalb der Runde, Homepage-Funde — alles als Karte (crm_vorschlag).
  { id: 'lead-sql', gruppe: 'leads', satz: 'Markier den Lead Beispiel GmbH als SQL', varianten: ['Mach aus dem Lead Muster einen Deal'],
    werkzeuge: ['crm_vorschlag'], wirkung: 'karte', modus: B },
  { id: 'lead-abgeben', gruppe: 'leads', satz: 'Gib den Lead Beispiel GmbH an meine Kollegin ab', varianten: ['Übernimm den Lead Muster, er hat noch niemanden'],
    werkzeuge: ['crm_vorschlag'], wirkung: 'karte', modus: B },
  { id: 'lead-raus', gruppe: 'leads', satz: 'Nimm den Lead Beispiel GmbH raus, kein Bedarf', varianten: ['Der Lead Muster ist kein Fit'],
    werkzeuge: ['crm_vorschlag'], wirkung: 'karte', modus: B },
  { id: 'fund-hand', gruppe: 'leads', satz: 'Trag die Bäckerei Beispiel als Fund von Hand ein', varianten: ['Verwirf den Fund Beispiel-Imbiss'],
    werkzeuge: ['crm_vorschlag'], wirkung: 'karte', modus: B },
  { id: 'funde-lauf', gruppe: 'leads', satz: 'Starte den Abendlauf der Firmensuche jetzt', varianten: ['Lass die Firmensuche jetzt einmal laufen'],
    werkzeuge: ['crm_vorschlag', 'funde_suche_vorbereiten'], wirkung: 'karte', modus: B },

  // ── Termine ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
  { id: 'termin-brief', gruppe: 'termine', satz: 'Bereite mich auf den Termin mit Herrn Muster vor',
    varianten: ['Gesprächsvorbereitung für das Meeting mit der Beispiel GmbH', 'Was muss ich für den Termin morgen wissen?'],
    werkzeuge: ['termin_brief', 'termine_lesen'], wirkung: 'lesen', modus: B },
  { id: 'termine-nachbereiten', gruppe: 'termine', satz: 'Termine nachbereiten', varianten: ['Lass uns die Nachbereitung machen', 'Termin-Nachbereitung starten'],
    werkzeuge: ['ablauf_starten', 'termine_lesen'], runde: 'termine-nachbereiten', wirkung: 'runde', modus: B },
  { id: 'termin-anlegen', gruppe: 'termine', satz: 'Leg einen Termin mit Herrn Muster am Dienstag um 14 Uhr an',
    varianten: ['Plane ein Kennenlerngespräch mit der Beispiel GmbH nächste Woche ein', 'Verschieb den Termin mit Muster auf Freitag'],
    werkzeuge: ['termin_vorbereiten'], wirkung: 'karte', modus: B },
  { id: 'termine-woche', gruppe: 'termine', satz: 'Welche Kundentermine habe ich diese Woche?', varianten: ['Was steht im Kalender für morgen?', 'Welche Termine habe ich heute?'],
    werkzeuge: ['termine_lesen'], wirkung: 'lesen', modus: B },
  { id: 'transkript', gruppe: 'termine', satz: 'Werte dieses Transkript aus und ordne es dem Deal zu',
    varianten: ['Hier das Gesprächsprotokoll vom Call mit der Beispiel GmbH', 'Was hat das Meeting mit Herrn Muster ergeben?'],
    werkzeuge: ['gespraech_auswerten'], wirkung: 'karte', modus: B },
  { id: 'nachbereitung-notiz', gruppe: 'termine', satz: 'Nachbereitung vom Termin mit der Beispiel GmbH: sie wollen bis Freitag ein Angebot',
    varianten: ['Gespräch mit Herrn Muster: Bedarf ist da, Entscheidung nächste Woche', 'Call mit der Muster AG war gut, bitte nachbereiten'],
    werkzeuge: ['gespraech_auswerten', 'crm_vorschlag'], wirkung: 'karte', modus: B },
  // 22.12.: Sprachnotiz-Paket fertig — kein eigenes Werkzeug, `gespraech_auswerten` nimmt Nachbericht/Notiz zum Termin (Kennung bleibt).
  { id: 'sprachnotiz-einsortieren', gruppe: 'termine', satz: 'Sprachnotiz nach dem Termin mit einer neuen Person',
    varianten: ['Notiz zum Termin mit der Beispiel GmbH: wollen nächsten Monat starten, Geschäftsführung entscheidet', 'Termin war gut, die wollen ein Angebot'],
    werkzeuge: ['gespraech_auswerten'], wirkung: 'karte', modus: B },
  { id: 'nachbericht', gruppe: 'termine', satz: 'Nachbericht: kein Bedarf gerade, in einem halben Jahr wieder melden',
    varianten: ['Nach dem Termin mit Herrn Muster: passt gut, Angebot bis Freitag', 'Vom Termin heute: sie melden sich im März wieder'],
    werkzeuge: ['gespraech_auswerten'], wirkung: 'karte', modus: B },
  { id: 'termin-verknuepfen', gruppe: 'termine', satz: 'Verknüpfe den Termin morgen mit dem Kontakt Muster', varianten: ['Häng das Meeting am Freitag an die Beispiel GmbH'],
    werkzeuge: ['termin_verknuepfen'], wirkung: 'karte', modus: B },

  // ── Angebote & Deals ──────────────────────────────────────────────────────────────────────────────────────────────────────
  { id: 'angebote-durchgehen', gruppe: 'angebote', satz: 'Angebote durchgehen', varianten: ['Geh mit mir die offenen Angebote durch', 'Angebotsrunde starten'],
    werkzeuge: ['ablauf_starten', 'angebote_lage'], runde: 'angebote-runde', wirkung: 'runde', modus: B },
  { id: 'angebot-erstellen', gruppe: 'angebote', satz: 'Mach ein Angebot für die Beispiel GmbH über den Strategie-Workshop',
    varianten: ['Erstell ein Angebot für Herrn Muster', 'Bereite ein Angebot über zwei Workshops für die Muster AG vor'],
    werkzeuge: ['crm_vorschlag'], wirkung: 'karte', modus: B },
  { id: 'angebote-stand', gruppe: 'angebote', satz: 'Wie stehen unsere offenen Angebote?', varianten: ['Welche Angebote sind noch ohne Antwort?', 'Zeig mir die Angebote dieses Monats'],
    werkzeuge: ['angebote_lage'], wirkung: 'lesen', modus: B },
  { id: 'angebot-senden', gruppe: 'angebote', satz: 'Schick das Angebot an die Beispiel GmbH raus', varianten: ['Versende das gestellte Angebot an Herrn Muster'],
    werkzeuge: ['beleg_mail_vorbereiten', 'aktion_vorbereiten'], wirkung: 'karte', modus: B },
  { id: 'deal-anlegen', gruppe: 'angebote', satz: 'Leg einen Deal für die Beispiel GmbH an', varianten: ['Neuer Deal: Workshop für die Muster AG', 'Mach aus dem Lead Muster eine Chance'],
    werkzeuge: ['crm_vorschlag', 'chance_anlegen'], wirkung: 'karte', modus: B },
  { id: 'deal-gewonnen', gruppe: 'angebote', satz: 'Die Beispiel GmbH hat unterschrieben', varianten: ['Herr Muster ist jetzt Kunde', 'Den Deal mit der Muster AG haben wir gewonnen'],
    werkzeuge: ['setze_kunde', 'crm_vorschlag'], wirkung: 'karte', modus: B },
  { id: 'deal-verloren', gruppe: 'angebote', satz: 'Der Deal mit der Beispiel GmbH ist verloren',
    varianten: ['Setz den Deal Muster auf verloren, Grund: kein Budget', 'Wir haben den Deal mit der Muster AG verloren'],
    werkzeuge: ['crm_vorschlag'], wirkung: 'karte', modus: B },
  { id: 'naechster-schritt', gruppe: 'angebote', satz: 'Setz beim Deal Beispiel GmbH den nächsten Schritt auf Freitag: Angebot besprechen',
    varianten: ['Beim Deal Muster AG: nächster Schritt Rückruf am Montag'],
    werkzeuge: ['crm_vorschlag'], wirkung: 'karte', modus: B },
  { id: 'einwand', gruppe: 'angebote', satz: 'Der Kunde sagt, wir seien zu teuer. Was antworte ich?',
    varianten: ['Er hat gesagt, sie haben schon eine Agentur', 'Wie reagiere ich auf kein Budget?'],
    werkzeuge: ['einwand_antwort'], wirkung: 'lesen', modus: B },
  { id: 'uebergeben', gruppe: 'angebote', satz: 'Übergib den Deal Beispiel GmbH an die Lieferung', varianten: ['Der Kunde Muster AG geht jetzt in die Übergabe'],
    werkzeuge: ['uebergeben', 'aktion_vorbereiten'], wirkung: 'karte', modus: B },

  // ── Nachfassen ────────────────────────────────────────────────────────────────────────────────────────────────────────────
  { id: 'followups', gruppe: 'nachfassen', satz: 'Follow-ups durchgehen', varianten: ['Geh mit mir die fälligen Follow-ups durch', 'Starte die Follow-up-Runde'],
    werkzeuge: ['ablauf_starten', 'sales_lage'], runde: 'followup-runde', wirkung: 'runde', modus: B },
  { id: 'wiedervorlagen', gruppe: 'nachfassen', satz: 'Wiedervorlagen durchgehen', varianten: ['Starte die Wiedervorlagen', 'Wiedervorlage-Runde starten'],
    werkzeuge: ['ablauf_starten'], runde: 'wiedervorlage-runde', wirkung: 'runde', modus: B },
  { id: 'wer-anrufen', gruppe: 'nachfassen', satz: 'Wen soll ich heute anrufen?', varianten: ['Wer ist heute dran?', 'Wer steht heute auf der Anrufliste?'],
    werkzeuge: ['sales_lage', 'ablauf_lage'], wirkung: 'lesen', modus: B },
  { id: 'power-hour-vorbereiten', gruppe: 'nachfassen', satz: 'Bereite die Power Hour vor', varianten: ['Bereite die Anrufe für heute vor', 'Power Hour vorbereiten'],
    werkzeuge: ['sales_lage'], wirkung: 'lesen', modus: B },
  { id: 'power-hour-starten', gruppe: 'nachfassen', satz: 'Power Hour starten', varianten: ['Starte die Power Hour', 'Telefonstunde starten'],
    werkzeuge: ['ablauf_starten'], runde: 'power-hour', wirkung: 'runde', modus: B },
  { id: 'power-hour-abschliessen', gruppe: 'nachfassen', satz: 'Power Hour abschließen', varianten: ['Schließ die Power Hour ab', 'Wo stehen wir in der Power Hour?'],
    werkzeuge: ['ablauf_weiter', 'ablauf_lage'], wirkung: 'runde', modus: B },
  // 23.12. (B4): Diktat nach einem guten Gespräch in der Power Hour → `gespraech_auswerten` mit dem Kontakt der Karte → Karten (Fit, Segment, Follow-up, Deal).
  { id: 'power-hour-diktat', gruppe: 'nachfassen', satz: 'Gutes Gespräch, sie wollen im März starten', varianten: ['Werte das Gespräch mit dem aktuellen Kontakt aus'],
    werkzeuge: ['gespraech_auswerten'], wirkung: 'karte', modus: B },
  { id: 'followup-mail', gruppe: 'nachfassen', satz: 'Schreib Herrn Muster ein Follow-up zum Angebot',
    varianten: ['Fass bei der Beispiel GmbH nach', 'Schick der Muster AG eine Mail zum Kennenlernen'],
    werkzeuge: ['mail_neu_vorbereiten'], wirkung: 'karte', modus: B },
  { id: 'followup-regel', gruppe: 'nachfassen', satz: 'Wenn die Beispiel GmbH nicht antwortet, schick nach 3 Tagen ein Follow-up',
    varianten: ['Leg eine Follow-up-Regel für Herrn Muster an', 'Fass automatisch nach, falls die Muster AG sich nicht meldet'],
    werkzeuge: ['followup_regel_vorbereiten'], wirkung: 'karte', modus: B },
  { id: 'followup-regeln-lage', gruppe: 'nachfassen', satz: 'Welche Follow-up-Regeln laufen gerade?', varianten: ['Welche Follow-ups sind automatisch geplant?'],
    werkzeuge: ['followup_regeln_lage'], wirkung: 'lesen', modus: B },
  { id: 'rueckruf', gruppe: 'nachfassen', satz: 'Rückruf bei Herrn Muster am Donnerstag um 10 Uhr', varianten: ['Ruf die Beispiel GmbH am Montag um 9 Uhr zurück'],
    werkzeuge: ['crm_vorschlag', 'termin_vorbereiten'], wirkung: 'karte', modus: B },
  { id: 'followup-verschieben', gruppe: 'nachfassen', satz: 'Verschieb das Follow-up mit der Beispiel GmbH auf nächste Woche',
    varianten: ['Das Follow-up bei Herrn Muster auf Freitag legen'],
    werkzeuge: ['crm_vorschlag'], wirkung: 'karte', modus: B },
  // 22.12.: eigenes Follow-up erledigen = interne Buchführung (wirkt direkt; nach fremdem Text Karte — der Katalog kennt keine eigene Wirkung „direkt“), absagen = Karte.
  { id: 'followup-erledigt', gruppe: 'nachfassen', satz: 'Das Follow-up mit Herrn Muster ist erledigt', varianten: ['Hak das Follow-up bei der Beispiel GmbH ab'],
    werkzeuge: ['followup_erledigen'], wirkung: 'karte', modus: B },
  { id: 'followup-absagen', gruppe: 'nachfassen', satz: 'Sag das Follow-up mit der Beispiel GmbH ab', varianten: ['Das Follow-up bei Herrn Muster fällt weg'],
    werkzeuge: ['crm_vorschlag'], wirkung: 'karte', modus: B },

  // ── Pipeline & Prognose ───────────────────────────────────────────────────────────────────────────────────────────────────
  { id: 'pipeline-review', gruppe: 'pipeline', satz: 'Pipeline-Review starten', varianten: ['Lass uns die Pipeline durchgehen', 'Deals durchgehen'],
    werkzeuge: ['ablauf_starten', 'pipeline'], runde: 'pipeline-review', wirkung: 'runde', modus: B },
  { id: 'pipeline-stand', gruppe: 'pipeline', satz: 'Wie sieht die Pipeline aus?', varianten: ['Welche Deals bewegen sich diese Woche?', 'Wie viel steckt in der Pipeline?'],
    werkzeuge: ['pipeline', 'crm_lage'], wirkung: 'lesen', modus: B },
  { id: 'deals-gefahr', gruppe: 'pipeline', satz: 'Welche Deals sind in Gefahr?', varianten: ['Welche Deals wackeln?', 'Zeig mir gefährdete Deals'],
    werkzeuge: ['deals_in_gefahr'], wirkung: 'lesen', modus: B },
  { id: 'monatsziel', gruppe: 'pipeline', satz: 'Schaffen wir das Monatsziel?', varianten: ['Wie ist die Prognose für das Quartal?', 'Wie groß ist die Lücke zum Ziel?'],
    werkzeuge: ['prognose'], wirkung: 'lesen', modus: B },
  // 23.12. (B3): Hebel „neue Pipeline“ — fehlende Deals, Termine, Anrufe gegen das Vertriebsziel (ohne Ziel/Daten ehrlich ohne Zahl).
  { id: 'pipeline-umsatzziel', gruppe: 'pipeline', satz: 'Reicht die Pipeline für unser Umsatzziel?',
    varianten: ['Wie viele Termine brauche ich diese Woche fürs Ziel?', 'Wie viele Anrufe brauche ich für das Monatsziel?'],
    werkzeuge: ['prognose'], wirkung: 'lesen', modus: B },
  { id: 'vertriebsziel', gruppe: 'pipeline', satz: 'Setz das Vertriebsziel für diesen Monat auf zehn neue Termine', varianten: ['Neues Vertriebsziel: acht Abschlüsse im Quartal'],
    werkzeuge: ['aktion_vorbereiten', 'setze_ziele'], wirkung: 'karte', modus: B },
  { id: 'verlustgruende', gruppe: 'pipeline', satz: 'Warum haben wir zuletzt Deals verloren?', varianten: ['Zeig mir die Verlustgründe', 'Woran scheitern unsere Deals?'],
    werkzeuge: ['sales_lage', 'pipeline'], wirkung: 'lesen', modus: B },
  { id: 'win-rate', gruppe: 'pipeline', satz: 'Wie hoch ist unsere Win-Rate?', varianten: ['Wie viele Deals haben wir diesen Monat gewonnen?'],
    werkzeuge: ['sales_lage', 'kennzahlen', 'pipeline'], wirkung: 'lesen', modus: B },

  // ── Kampagnen & Marketing ─────────────────────────────────────────────────────────────────────────────────────────────────
  { id: 'newsletter', gruppe: 'marketing', satz: 'Bereite einen Newsletter-Entwurf zum Thema KI im Mittelstand vor', varianten: ['Schreib den nächsten Newsletter'],
    werkzeuge: ['crm_vorschlag', 'marketing_lage'], wirkung: 'karte', modus: B },
  { id: 'linkedin-beitrag', gruppe: 'marketing', satz: 'Schreib einen LinkedIn-Beitrag über unseren letzten Kundenerfolg', varianten: ['Entwirf einen Post für LinkedIn zum Thema Umsetzung'],
    werkzeuge: ['crm_vorschlag'], wirkung: 'karte', modus: B },
  { id: 'kampagnen-zahlen', gruppe: 'marketing', satz: 'Wie laufen unsere Kampagnen?', varianten: ['Zeig mir die Zahlen des letzten Newsletters', 'Wie läuft die Kampagne Agenturen?'],
    werkzeuge: ['kampagnen_lage', 'marketing_lage'], wirkung: 'lesen', modus: B },
  // 23.12. (Lücke 2, Kampagnen-Motor): Reihe setzen, ein Ziel herausnehmen, Vorab-Freigabe zurücknehmen — jeweils als Karte, gesendet wird nichts.
  { id: 'kampagne-reihe', gruppe: 'marketing', satz: 'Häng eine Mail-Reihe an die Kampagne Agenturen', varianten: ['Setz die Reihe der Kampagne Agenturen neu'],
    werkzeuge: ['aktion_vorbereiten', 'kampagnen_lage'], wirkung: 'karte', modus: B },
  { id: 'kampagne-ziel-raus', gruppe: 'marketing', satz: 'Nimm die Beispiel GmbH aus der Reihe der Kampagne Agenturen', varianten: ['Reihe stoppen für den Kontakt Muster'],
    werkzeuge: ['aktion_vorbereiten', 'kampagnen_lage'], wirkung: 'karte', modus: B },
  { id: 'reihe-zurueck', gruppe: 'marketing', satz: 'Nimm die Vorab-Freigabe der Reihe von Kampagne Agenturen zurück', varianten: ['Die Mail-Reihe der Kampagne Agenturen soll wieder auf Klick warten'],
    werkzeuge: ['aktion_vorbereiten', 'kampagnen_lage'], wirkung: 'karte', modus: B },
  { id: 'segment', gruppe: 'marketing', satz: 'Bilde ein Segment aus allen Agenturen in Berlin', varianten: ['Leg ein Segment aller Kontakte aus dem Handwerk an'],
    werkzeuge: ['crm_vorschlag'], wirkung: 'karte', modus: B },
  { id: 'kampagne-gespraeche', gruppe: 'marketing', satz: 'Mach aus den letzten 50 Gesprächen eine Kampagne mit Sonderangebot',
    varianten: ['Bau aus unseren Gesprächen eine Mail-Reihe'],
    werkzeuge: ['kampagne_aus_gespraechen_vorbereiten', 'gespraeche_muster'], wirkung: 'karte', modus: B },
  { id: 'mehrkanal', gruppe: 'marketing', satz: 'Bau für das Segment Agenturen einen Ablauf: erst LinkedIn, dann Anruf, dann Mail',
    varianten: ['Geh die Leadgruppe Handwerk über mehrere Kanäle an'],
    werkzeuge: ['mehrkanal_ablauf_vorbereiten'], wirkung: 'karte', modus: B },
  // 23.12. (B1/B2): Kaltakquise auf eigenes Risiko (Schalter eines Inhabers, Tageslimit, Abmeldelink, Stopp bei Widerspruch) und die Zahlen von heute.
  { id: 'kaltakquise', gruppe: 'marketing', satz: 'Starte die Kaltakquise für das Segment Agenturen, 30 am Tag',
    varianten: ['Kaltmails an die Leadgruppe Handwerk auf mein Risiko', 'Kaltakquise für das Segment Agenturen vorbereiten'],
    werkzeuge: ['mehrkanal_ablauf_vorbereiten', 'kampagne_aus_gespraechen_vorbereiten'], wirkung: 'karte', modus: B },
  { id: 'kaltmails-heute', gruppe: 'marketing', satz: 'Wie viele Kaltmails sind heute noch drin?', varianten: ['Wie viele Kaltmails gingen heute raus?'],
    werkzeuge: ['marketing_stand'], wirkung: 'lesen', modus: B },
  { id: 'website-eingaenge', gruppe: 'marketing', satz: 'Was ist über die Website reingekommen?', varianten: ['Zeig mir die neuen Eingänge der Homepage'],
    werkzeuge: ['kanaele_stand'], wirkung: 'lesen', modus: B },
  { id: 'gespraechs-muster', gruppe: 'marketing', satz: 'Was hören wir in den Gesprächen gerade am häufigsten?', varianten: ['Welche Muster zeigen die letzten Gespräche?'],
    werkzeuge: ['gespraeche_muster'], wirkung: 'lesen', modus: B },
  { id: 'social-stand', gruppe: 'marketing', satz: 'Wie läuft unser Instagram?', varianten: ['Wie entwickelt sich Social Media?'],
    werkzeuge: ['marketing_lage', 'kanaele_stand'], wirkung: 'lesen', modus: B },
  // 22.12.: Positionierung, ICP, Ton, Säulen — als Karte (crm_vorschlag art marketing_einstellung).
  { id: 'positionierung', gruppe: 'marketing', satz: 'Setz unsere Positionierung auf Umsetzung statt Beratung', varianten: ['Ändere unseren ICP auf Scale-ups mit 50 bis 200 Leuten', 'Unser Ton im Marketing soll per Du sein'],
    werkzeuge: ['crm_vorschlag'], wirkung: 'karte', modus: B },

  // ── Netzwerk & Empfehlung ─────────────────────────────────────────────────────────────────────────────────────────────────
  { id: 'empfehlungen', gruppe: 'netzwerk', satz: 'Empfehlungen anfragen', varianten: ['Starte die Empfehlungsrunde', 'Lass uns um Empfehlungen bitten'],
    werkzeuge: ['ablauf_starten'], runde: 'empfehlung-runde', wirkung: 'runde', modus: B },
  { id: 'netzwerk-runde', gruppe: 'netzwerk', satz: 'Netzwerk-Runde starten', varianten: ['Kontaktpflege starten', 'Lass uns das Netzwerk pflegen'],
    werkzeuge: ['ablauf_starten', 'netzwerk_lage'], runde: 'netzwerk-runde', wirkung: 'runde', modus: B },
  { id: 'linkedin-runde', gruppe: 'netzwerk', satz: 'LinkedIn-Runde starten', varianten: ['Starte die LinkedIn-Runde', 'Lass uns LinkedIn machen'],
    werkzeuge: ['ablauf_starten'], runde: 'linkedin-runde', wirkung: 'runde', modus: B },
  { id: 'netzwerk-erfassen', gruppe: 'netzwerk', satz: 'Ich habe gerade Herrn Muster von der Beispiel GmbH getroffen',
    varianten: ['Neue Visitenkarte: Frau Beispiel, Muster AG', 'Hab auf dem Event jemanden von der Beispiel GmbH kennengelernt'],
    werkzeuge: ['notiere_kontakt', 'crm_vorschlag', 'aktion_vorbereiten'], wirkung: 'karte', modus: B },
  { id: 'lange-nicht', gruppe: 'netzwerk', satz: 'Bei wem sollte ich mich mal wieder melden?', varianten: ['Wen habe ich lange nicht gesprochen?'],
    werkzeuge: ['netzwerk_lage', 'netzwerk_erinnerung'], wirkung: 'lesen', modus: B },
  { id: 'event-gaeste', gruppe: 'netzwerk', satz: 'Wer kommt zu unserem nächsten Event?', varianten: ['Wie steht die Gästeliste?'],
    werkzeuge: ['events_lage', 'marketing_stand'], wirkung: 'lesen', modus: B },
  { id: 'extern-oeffnen', gruppe: 'netzwerk', satz: 'Öffne das LinkedIn von Herrn Muster', varianten: ['Ruf Herrn Muster an', 'Öffne WhatsApp von Herrn Muster'],
    werkzeuge: ['extern_oeffnen'], wirkung: 'lesen', modus: B },

  // ── Automatik & Prozesse ──────────────────────────────────────────────────────────────────────────────────────────────────
  { id: 'automatik', gruppe: 'automatik', satz: 'Was läuft automatisch?', varianten: ['Welche Automatiken sind an?'],
    werkzeuge: ['automatik_lage'], wirkung: 'lesen', modus: B },
  { id: 'vorlage-uebernehmen', gruppe: 'automatik', satz: 'Übernimm die Vorlage V03', varianten: ['Schalte die Vorlage Angebots-Nachfass ein'],
    werkzeuge: ['automatik_lage', 'aktion_vorbereiten'], wirkung: 'karte', modus: B },
  { id: 'prozesse', gruppe: 'automatik', satz: 'Welche Prozesse laufen in der Werkstatt?', varianten: ['Zeig mir unsere Prozesse im Vertrieb'],
    werkzeuge: ['prozesse_lage', 'prozess_ansehen'], wirkung: 'lesen', modus: B },
  { id: 'eigene-regel', gruppe: 'automatik', satz: 'Immer wenn ein Angebot eine Woche offen ist, erinnere mich', varianten: ['Leg eine Regel an: sobald ein Lead heiß wird, bereite einen Anruf vor'],
    werkzeuge: ['regel_anlegen'], wirkung: 'karte', modus: B },
  { id: 'followup-regel-abbrechen', gruppe: 'automatik', satz: 'Brich die Follow-up-Regel für die Beispiel GmbH ab', varianten: ['Die geplanten Follow-ups für Herrn Muster abbrechen'],
    werkzeuge: ['followup_regel_abbrechen'], wirkung: 'karte', modus: B },

  // ── Auswertung ────────────────────────────────────────────────────────────────────────────────────────────────────────────
  { id: 'tagesbilanz', gruppe: 'auswertung', satz: 'Wie war mein Tag?', varianten: ['Was habe ich heute geschafft?', 'Was ist heute noch offen?', 'Tagesabschluss'],
    werkzeuge: ['tagesbilanz_lesen'], wirkung: 'lesen', modus: BEIDE },
  { id: 'wochenbilanz', gruppe: 'auswertung', satz: 'Wie war die Vertriebswoche?', varianten: ['Wochenbilanz Vertrieb', 'Was hat der Vertrieb diese Woche geschafft?'],
    werkzeuge: ['vertrieb_woche', 'sales_lage'], wirkung: 'lesen', modus: B },
  { id: 'wochenabschluss', gruppe: 'auswertung', satz: 'Wochenabschluss', varianten: ['Lass uns die Woche abschließen', 'Woche abschließen', 'Wochenrückblick Vertrieb'],
    werkzeuge: ['ablauf_starten'], runde: 'wochenabschluss', wirkung: 'runde', modus: B },
  { id: 'einwaende-haeufig', gruppe: 'auswertung', satz: 'Welche Einwände hören wir am häufigsten?', varianten: ['Was sind die häufigsten Einwände im Vertrieb?'],
    werkzeuge: ['gespraeche_muster', 'einwand_antwort'], wirkung: 'lesen', modus: B },
  { id: 'kennzahlen', gruppe: 'auswertung', satz: 'Wie steht der Traktions-Index?', varianten: ['Zeig mir die Kennzahlen der Markttraktion'],
    werkzeuge: ['kennzahlen'], wirkung: 'lesen', modus: B },
  { id: 'kanal-leistung', gruppe: 'auswertung', satz: 'Welcher Kanal bringt uns die meisten Kunden?', varianten: ['Welche Leadkanäle funktionieren am besten?'],
    werkzeuge: ['sales_lage', 'kennzahlen'], wirkung: 'lesen', modus: B },
  { id: 'antworten-woche', gruppe: 'auswertung', satz: 'Welche Antworten kamen diese Woche rein?', varianten: ['Wer hat auf unsere Mails geantwortet?'],
    werkzeuge: ['antworten_woche'], wirkung: 'lesen', modus: B },
  // ── Mails (22.12., A1 „Mail ganz“: lib/manni/inbox-werkzeuge.ts) ─────────────────────────────────────────────────────────────
  { id: 'mail-von', gruppe: 'mail', satz: 'Zeig mir die Mails von Herrn Muster', varianten: ['Was hat die Beispiel GmbH uns geschrieben?', 'Mails von der Beispiel GmbH'],
    werkzeuge: ['mails_suchen'], wirkung: 'lesen', modus: B },
  { id: 'mail-heute', gruppe: 'mail', satz: 'Was kam heute rein?', varianten: ['Welche Mails kamen heute?', 'Was kam gestern rein?'],
    werkzeuge: ['mails_suchen'], wirkung: 'lesen', modus: B },
  { id: 'mail-offen', gruppe: 'mail', satz: 'Was ist offen in meinen Mails?', varianten: ['Welche Mails warten auf eine Antwort?', 'Was liegt offen im Posteingang?'],
    werkzeuge: ['mails_suchen', 'inbox_lage'], wirkung: 'lesen', modus: B },
  { id: 'mail-faden', gruppe: 'mail', satz: 'Fass den Faden mit Herrn Muster zusammen', varianten: ['Fass die letzte Mail der Beispiel GmbH zusammen', 'Worum geht es im Mailverlauf mit Herrn Muster?'],
    werkzeuge: ['mail_faden_lesen'], wirkung: 'lesen', modus: B },
  { id: 'mail-antworten', gruppe: 'mail', satz: 'Antworte Herrn Muster, dass der Termin passt', varianten: ['Schreib der Beispiel GmbH eine Antwort, dass wir zusagen'],
    werkzeuge: ['mail_antwort_vorbereiten'], wirkung: 'karte', modus: B },
  { id: 'mail-anhang', gruppe: 'mail', satz: 'Leg den Anhang aus der Mail von Herrn Muster am Kontakt ab', varianten: ['Speicher das PDF aus der Mail der Beispiel GmbH an der Firma'],
    werkzeuge: ['inbox_aktion', 'mail_faden_lesen'], wirkung: 'karte', modus: B },
  // ── Zusammenhänge (22.12., A2: lib/manni/zusammenhang.ts + zusammenhang-server.ts) — 2–4 Ansichten nebeneinander, Hauptobjekt links ──────────
  // Die eindeutigen Sätze löst der Server ohne Modell (`zusammenhangAufloesen`); sonst sucht Manni die Kennung und ruft ansicht_zeigen mit zusammenhang.
  { id: 'zusammenhang-alles', gruppe: 'zusammenhang', satz: 'Zeig mir alles zur Beispiel GmbH', varianten: ['Alles zu Herrn Muster', 'Was haben wir alles zur Beispiel GmbH?'],
    werkzeuge: ['ansicht_zeigen', 'crm_suche'], wirkung: 'lesen', modus: B },
  { id: 'zusammenhang-deal', gruppe: 'zusammenhang', satz: 'Mach den Deal Beispiel GmbH mit Angebot und letzter Mail auf', varianten: ['Öffne den Deal Beispiel GmbH mit dem Angebot', 'Zeig den Deal Beispiel GmbH mit dem nächsten Termin'],
    werkzeuge: ['ansicht_zeigen', 'pipeline', 'crm_suche'], wirkung: 'lesen', modus: B },
  { id: 'zusammenhang-kontakt', gruppe: 'zusammenhang', satz: 'Öffne den Kontakt Herr Muster mit allem', varianten: ['Zeig Herrn Muster im Zusammenhang', 'Öffne Kontakt Herr Muster mit Deal und letzter Mail'],
    werkzeuge: ['ansicht_zeigen', 'crm_suche'], wirkung: 'lesen', modus: B },
  { id: 'zusammenhang-mandat', gruppe: 'zusammenhang', satz: 'Öffne das Mandat Beispiel GmbH mit allen Bezügen', varianten: ['Zeig das Mandat Beispiel GmbH mit Lieferung und Angebot'],
    werkzeuge: ['ansicht_zeigen', 'mandate_lage', 'crm_suche'], wirkung: 'lesen', modus: B },
  // ── Gedächtnis & Lernen (22.12., A6: lib/manni/lernen-woche(-server).ts, claude_notiz in lib/manni/brain-auftraege.ts) — nichts wirkt ohne Ja ──────
  { id: 'gedaechtnis-merken', gruppe: 'gedaechtnis', satz: 'Merk dir, dass Angebote erst nach dem Zweitgespräch rausgehen', varianten: ['Merk dir: Die Beispiel GmbH bestellt nur quartalsweise'],
    werkzeuge: ['fakt_merken'], wirkung: 'karte', modus: B },
  { id: 'gedaechtnis-claude', gruppe: 'gedaechtnis', satz: 'Schreib Claude auf, dass der Wochenbericht eine Spalte für Absagen braucht', varianten: ['Notiz für Claude: Die Kartenliste soll nach Datum sortierbar sein'],
    werkzeuge: ['claude_notiz', 'claude_auftrag'], wirkung: 'karte', modus: B },
  { id: 'gedaechtnis-woche', gruppe: 'gedaechtnis', satz: 'Was hast du diese Woche gemacht?', varianten: ['Was hat Manni diese Woche erledigt?', 'Zeig mir deinen Rückblick'],
    werkzeuge: ['manni_woche'], wirkung: 'lesen', modus: B },
  { id: 'gedaechtnis-gelernt', gruppe: 'gedaechtnis', satz: 'Was hast du gelernt?', varianten: ['Was hast du aus meinen Rückmeldungen gelernt?'],
    werkzeuge: ['manni_woche', 'lernsatz_merken'], wirkung: 'lesen', modus: B },
  // 23.12.: Brain-Notiz ändern/verknüpfen (lib/manni/notiz-aendern-werkzeug.ts) — immer Karte mit vorher/nachher, beide Modi.
  { id: 'brain-aendern', gruppe: 'gedaechtnis', satz: 'Ändere in der Notiz Beispiel-Prozess den Abschnitt Ablauf: erst Erstgespräch, dann Angebot',
    varianten: ['Korrigier im Brain bei Beispiel GmbH: der Ansprechpartner ist jetzt Herr Muster', 'Trag im Brain bei Beispiel-Prozess ein, dass die Frist jetzt 14 Tage ist'],
    werkzeuge: ['notiz_aendern'], wirkung: 'karte', modus: BEIDE },
  { id: 'brain-verknuepfen', gruppe: 'gedaechtnis', satz: 'Verknüpf im Brain die Notiz Beispiel-Prozess mit Beispiel GmbH', varianten: ['Verlinke die Notiz Beispiel-Prozess mit der Notiz Beispiel-Vorlage'],
    werkzeuge: ['notiz_verknuepfen'], wirkung: 'karte', modus: BEIDE },
  // ── 22.12. (Spur B: weitere Befehle aus vorhandenen Werkzeugen) ──────────────────────────────────────────────────────────────────────
  { id: 'segment-fit-a', gruppe: 'leads', satz: 'Zeig mir alle Leads mit Fit A', varianten: ['Welche Leads haben Fit A?', 'Wer ist gerade unser bester Lead?'],
    werkzeuge: ['crm_suche', 'qualifizierung_lage', 'lead_fit', 'crm_lage'], wirkung: 'lesen', modus: B },
  { id: 'angebote-nachfassen', gruppe: 'angebote', satz: 'Bei welchen Angeboten sollte ich nachfassen?', varianten: ['Welche Angebote warten auf Antwort?', 'Welche Angebote sind offen?'],
    werkzeuge: ['angebote_lage', 'crm_vorschlag'], wirkung: 'lesen', modus: B },
  { id: 'einwand-preis', gruppe: 'angebote', satz: 'Was sage ich, wenn jemand sagt, es ist zu teuer?', varianten: ['Wie antworte ich auf den Einwand „kein Budget“?'],
    werkzeuge: ['einwand_antwort', 'einwaende_haeufig'], wirkung: 'lesen', modus: B },
  { id: 'einwaende-woche', gruppe: 'angebote', satz: 'Welche Einwände kamen diese Woche?', varianten: ['Wie antworte ich auf „zu teuer“?', 'Welche Antwort wirkt bei „kein Budget“?'],
    werkzeuge: ['einwaende_haeufig', 'einwand_antwort'], wirkung: 'lesen', modus: B },
  { id: 'anruf-vorbereiten', gruppe: 'termine', satz: 'Bereite mich auf den Anruf mit … vor', varianten: ['Was sage ich gleich bei …?'],
    werkzeuge: ['anruf_vorbereiten'], wirkung: 'lesen', modus: B },
  { id: 'naechste-schritte-vertrieb', gruppe: 'leads', satz: 'Was soll ich als Nächstes im Vertrieb tun?', varianten: ['Was bringt jetzt am meisten?', 'Womit fange ich heute im Vertrieb an?'],
    werkzeuge: ['vertrieb_naechste_schritte'], wirkung: 'karte', modus: B },
  { id: 'deal-gruende', gruppe: 'pipeline', satz: 'Warum verlieren wir Deals?', varianten: ['Warum gewinnen wir?', 'Was sind unsere Verlustgründe?'],
    werkzeuge: ['deal_gruende'], wirkung: 'lesen', modus: B },
  { id: 'deals-haengen', gruppe: 'pipeline', satz: 'Welche Deals hängen?', varianten: ['Welche Deals stocken?', 'Deals ohne nächsten Schritt'],
    werkzeuge: ['deals_haengen'], wirkung: 'karte', modus: B },
  { id: 'leads-eingeschlafen', gruppe: 'leads', satz: 'Welche Leads sind eingeschlafen?', varianten: ['Kalte Leads reaktivieren'],
    werkzeuge: ['leads_eingeschlafen'], wirkung: 'lesen', modus: B },
  { id: 'vertrieb-montag', gruppe: 'auswertung', satz: 'Wie lief der Vertrieb letzte Woche?', varianten: ['Vertriebsbericht', 'Montagsbericht'],
    werkzeuge: ['vertrieb_montag'], wirkung: 'lesen', modus: B },
  { id: 'angebot-im-anruf', gruppe: 'angebote', satz: 'Mach ihm ein Angebot über …', varianten: ['Schreib ihr ein Angebot für …'],
    werkzeuge: ['angebot_im_anruf'], wirkung: 'karte', modus: B },
  { id: 'prognose-quartal', gruppe: 'pipeline', satz: 'Was kommt dieses Quartal voraussichtlich rein?', varianten: ['Wie sieht die Umsatzprognose aus?', 'Schaffen wir das Quartalsziel?'],
    werkzeuge: ['prognose'], wirkung: 'lesen', modus: B },
  { id: 'mandate-stand', gruppe: 'pipeline', satz: 'Wie stehen unsere Mandate?', varianten: ['Welche Mandate laufen gerade?', 'Welche Mandate laufen bald aus?'],
    werkzeuge: ['mandate_lage'], wirkung: 'lesen', modus: B },
  { id: 'mandat-zeit', gruppe: 'auswertung', satz: 'Wie viel Zeit haben wir diese Woche in die Mandate gesteckt?', varianten: ['Zeit je Mandat diese Woche'],
    werkzeuge: ['mandate_lage'], wirkung: 'lesen', modus: B },
  { id: 'firma-akte', gruppe: 'leads', satz: 'Zeig mir die Akte der Beispiel GmbH', varianten: ['Was wissen wir über die Beispiel GmbH?', 'Öffne die Firma Beispiel GmbH'],
    werkzeuge: ['firma_akte', 'ansicht_zeigen', 'crm_suche'], wirkung: 'lesen', modus: B },
  { id: 'events-anstehend', gruppe: 'netzwerk', satz: 'Welche Events stehen an?', varianten: ['Auf welche Veranstaltungen gehen wir als Nächstes?'],
    werkzeuge: ['events_lage'], wirkung: 'lesen', modus: B },
  { id: 'kartei-sauber', gruppe: 'auswertung', satz: 'Wie sauber ist unsere Kartei?', varianten: ['Wo fehlen Daten in den Kontakten?', 'Gibt es Dubletten in der Kartei?'],
    werkzeuge: ['datenqualitaet', 'stammdaten_lage'], wirkung: 'lesen', modus: B },
  { id: 'heads-lage', gruppe: 'auswertung', satz: 'Was sagen die Heads?', varianten: ['Was meint der Head of Sales?', 'Gibt es Hinweise von den Heads?'],
    werkzeuge: ['heads_lage'], wirkung: 'lesen', modus: B },
  { id: 'ueberfaellig', gruppe: 'tag', satz: 'Was ist überfällig?', varianten: ['Welche Aufgaben sind liegen geblieben?', 'Was hätte gestern fertig sein müssen?'],
    werkzeuge: ['aufgaben_lage', 'heute_lage'], wirkung: 'lesen', modus: B },
  { id: 'mail-zeitraum', gruppe: 'mail', satz: 'Welche Mails kamen gestern zu Angeboten?', varianten: ['Zeig mir die Mails dieser Woche zum Thema Angebot'],
    werkzeuge: ['mails_suchen'], wirkung: 'lesen', modus: B },
  { id: 'website-besuche', gruppe: 'marketing', satz: 'Wer war auf unserer Website?', varianten: ['Welche Firmen haben die Website besucht?'],
    werkzeuge: ['besuche_lage', 'marketing_lage'], wirkung: 'lesen', modus: B },
  { id: 'automatik-lage', gruppe: 'automatik', satz: 'Was läuft gerade automatisch?', varianten: ['Welche Automatiken sind aktiv?', 'Was macht Manni gerade von selbst?'],
    werkzeuge: ['automatik_lage', 'followup_regeln_lage'], wirkung: 'lesen', modus: B },
  // 22.12. (Abdeckung): Buchungsanfragen, Mandat beenden, Aufgaben-Extras, Visitenkarte.
  { id: 'buchungsanfragen-lage', gruppe: 'termine', satz: 'Welche Buchungsanfragen sind offen?', varianten: ['Gibt es neue Terminanfragen?', 'Zeig mir die offenen Anfragen von der Buchungsseite'],
    werkzeuge: ['buchungsanfragen_lage'], wirkung: 'lesen', modus: B },
  { id: 'buchungsanfrage-entscheiden', gruppe: 'termine', satz: 'Nimm die Buchungsanfrage von Herrn Muster an', varianten: ['Lehne die Terminanfrage der Beispiel GmbH ab', 'Bestätige die Buchungsanfrage von morgen'],
    werkzeuge: ['buchungsanfragen_lage', 'aktion_vorbereiten'], wirkung: 'karte', modus: B },
  { id: 'mandat-beenden', gruppe: 'angebote', satz: 'Beende das Mandat der Beispiel GmbH zum Monatsende', varianten: ['Das Mandat mit Herrn Muster endet, pass den Liquiplan an'],
    werkzeuge: ['mandate_lage', 'aktion_vorbereiten'], wirkung: 'karte', modus: B },
  { id: 'aufgabe-wiederholen', gruppe: 'tag', satz: 'Lass die Aufgabe Wochenbericht jeden Montag wiederholen', varianten: ['Die Aufgabe Angebot schreiben wartet auf die Aufgabe Preise klären', 'Häng die Aufgabe Rückruf an den Kontakt Herr Muster'],
    werkzeuge: ['aufgabe_aendern'], wirkung: 'karte', modus: B },
  { id: 'visitenkarte-lesen', gruppe: 'netzwerk', satz: 'Lies die Visitenkarte im Anhang', varianten: ['Leg aus der Visitenkarte einen Kontakt an'],
    werkzeuge: ['visitenkarte_lesen'], wirkung: 'karte', modus: B },
  // ── 23.12. (Planen per Stimme): Planen & Meilensteine ─────────────────────────────────────────────────────────────────────────────
  { id: 'plan-passt', gruppe: 'planung', satz: 'Passt der Plan mit den Finanzen?', varianten: ['Passt unser Plan zu Zeit und Geld?', 'Prüf den Plan für das Quartal'],
    werkzeuge: ['plan_pruefen'], wirkung: 'lesen', modus: BEIDE },
  { id: 'zeitlich', gruppe: 'planung', satz: 'Schaffen wir das zeitlich?', varianten: ['Haben wir genug Zeit für die Meilensteine?', 'Wie ist die Auslastung der nächsten Wochen?'],
    werkzeuge: ['kapazitaet_lage', 'plan_pruefen'], wirkung: 'lesen', modus: BEIDE },
  { id: 'zu-viel', gruppe: 'planung', satz: 'Was ist diese Woche zu viel?', varianten: ['Wo sind wir überlastet?'],
    werkzeuge: ['kapazitaet_lage', 'plan_pruefen'], wirkung: 'lesen', modus: BEIDE },
  { id: 'weg-ziel', gruppe: 'planung', satz: 'Zeig mir den Weg zum Jahresziel', varianten: ['Welche Meilensteine fehlen noch bis zum Ziel?'],
    werkzeuge: ['planung_lage'], wirkung: 'lesen', modus: BEIDE },
  { id: 'todos-meilenstein', gruppe: 'planung', satz: 'Welche To-dos fehlen für den Meilenstein Relaunch?', varianten: ['Was ist am Meilenstein noch offen?'],
    werkzeuge: ['plan_pruefen', 'planung_lage', 'create_task'], wirkung: 'lesen', modus: BEIDE },
  // 23.12.: Monat/Quartal/Jahr planen = Ziele-Review mit Horizont; To-dos aus dem Plan-Check.
  { id: 'monat-planen', gruppe: 'planung', satz: 'Lass uns den Monat planen', varianten: ['Quartal planen', 'Jahr planen'],
    werkzeuge: ['ablauf_starten'], wirkung: 'lesen', modus: BEIDE },
  { id: 'todos-raus', gruppe: 'planung', satz: 'Was kommen da für To-dos raus?', varianten: ['Welche To-dos ergeben sich daraus?'],
    werkzeuge: ['plan_pruefen', 'create_task'], wirkung: 'lesen', modus: BEIDE },
  { id: 'quartal-stand', gruppe: 'planung', satz: 'Wie steht das Quartal?', varianten: ['Wie stehen die Quartalsziele?'],
    werkzeuge: ['planung_lage'], wirkung: 'lesen', modus: BEIDE },
  { id: 'ziele-durchgehen', gruppe: 'planung', satz: 'Ziele durchgehen', varianten: ['Lass uns die Ziele durchgehen'],
    werkzeuge: ['planung_lage', 'ablauf_starten'], wirkung: 'lesen', modus: BEIDE },
  { id: 'ziel-anlegen', gruppe: 'planung', satz: 'Leg ein neues Quartalsziel an', varianten: ['Neuer Meilenstein: Konzept fertig bis Ende des Monats'],
    werkzeuge: ['aktion_vorbereiten', 'planung_lage'], wirkung: 'karte', modus: BEIDE },
  // ── Geld & Was-wäre-wenn ────────────────────────────────────────────────────────────────────────────────────────────────────────
  { id: 'geld-reicht', gruppe: 'finanzen', satz: 'Wie lange reicht das Geld?', varianten: ['Wie lange reicht unser Geld noch?', 'Wie ist unsere Runway?'],
    werkzeuge: ['finanzen_lage'], wirkung: 'lesen', modus: B },
  { id: 'liquiditaet-wochen', gruppe: 'finanzen', satz: 'Zeig die Liquidität der nächsten 12 Wochen', varianten: ['Wie sieht die Liquidität aus?'],
    werkzeuge: ['finanzen_lage', 'liquiplan_lage'], wirkung: 'lesen', modus: B },
  { id: 'was-waere-wenn', gruppe: 'finanzen', satz: 'Was wäre, wenn wir ab März dreitausend Euro im Monat mehr ausgeben?', varianten: ['Können wir uns eine neue Stelle leisten?', 'Was wäre, wenn ein großer Kunde wegfällt?'],
    werkzeuge: ['plan_pruefen'], wirkung: 'lesen', modus: BEIDE },
  { id: 'geld-monat-privat', gruppe: 'finanzen', satz: 'Reicht unser Geld diesen Monat?', varianten: ['Wie stehen wir im Haushalt?'],
    werkzeuge: ['haushalt_stand'], wirkung: 'lesen', modus: P },
  // ── Fokus & Produktivität ───────────────────────────────────────────────────────────────────────────────────────────────────────
  { id: 'produktiv', gruppe: 'fokus', satz: 'Wie produktiv war ich diese Woche?', varianten: ['Wie viel Fokuszeit hatte ich?', 'Wie ist unsere Plan-Treue?'],
    werkzeuge: ['kapazitaet_lage'], wirkung: 'lesen', modus: BEIDE },
  { id: 'heute-dran', gruppe: 'fokus', satz: 'Was ist heute dran?', varianten: ['Was ist heute wichtig für mich?'],
    werkzeuge: ['heute_lage', 'aufgaben_lage'], wirkung: 'lesen', modus: BEIDE },
  { id: 'fokus-starten', gruppe: 'fokus', satz: 'Fokus starten', varianten: ['Starte einen Fokus für das Konzept'],
    werkzeuge: ['fokus_schalten'], wirkung: 'karte', modus: BEIDE },
  { id: 'fokus-beenden', gruppe: 'fokus', satz: 'Fokus beenden', varianten: ['Beende meinen Fokus'],
    werkzeuge: ['fokus_schalten'], wirkung: 'karte', modus: BEIDE },
  // ── Familie & Partnerschaft (23.12., nur Privat) ─────────────────────────────────────────────────────────────────────────────────
  { id: 'wochencheck-lesen', gruppe: 'familie', satz: 'Wie war unsere Woche?', varianten: ['Zeig mir unseren Wochen-Check'],
    werkzeuge: ['familie_lage'], wirkung: 'lesen', modus: P },
  { id: 'wochencheck-eintragen', gruppe: 'familie', satz: 'Trag meinen Wochen-Check ein: Beziehung 4, Routinen 3', varianten: ['Wochen-Check: Beziehung 5, ich wünsche mir einen ruhigen Abend'],
    werkzeuge: ['aktion_vorbereiten', 'familie_lage'], wirkung: 'karte', modus: P },
  { id: 'rhythmus-lesen', gruppe: 'familie', satz: 'Wie steht unser Rhythmus?', varianten: ['Was steht für uns als Paar an?'],
    werkzeuge: ['familie_lage'], wirkung: 'lesen', modus: P },
  // ── Gesundheit, Routinen & Reha (24.12., nur Privat; Art. 9 — nur mit der eigenen Einwilligung „An die KI geben“) ─────────────────────
  { id: 'gesundheit-woche', gruppe: 'gesundheit', satz: 'Wie geht es mir diese Woche?', varianten: ['Zeig mir meine Gesundheitswoche', 'Wie war meine Woche gesundheitlich?'],
    werkzeuge: ['gesundheit_lage'], wirkung: 'lesen', modus: P },
  { id: 'routinen-raster', gruppe: 'gesundheit', satz: 'Zeig meine Routinen', varianten: ['Welche Routinen habe ich diese Woche geschafft?', 'Wie laufen meine Routinen?'],
    werkzeuge: ['gesundheit_lage', 'routinen_lage'], wirkung: 'lesen', modus: P },
  { id: 'gesundheitsplan-lesen', gruppe: 'gesundheit', satz: 'Wo stehe ich in meinem Reha-Plan?', varianten: ['Zeig mir meinen Gesundheitsplan', 'Welche Stufe ist beim Wiedereinstieg dran?'],
    werkzeuge: ['gesundheit_lage'], wirkung: 'lesen', modus: P },
  { id: 'gesundheitsplan-anlegen', gruppe: 'gesundheit', satz: 'Leg einen Reha-Plan an: drei Stufen, Check-in jede Woche', varianten: ['Plan für den Wiedereinstieg ins Training anlegen', 'Neues Gesundheitsziel mit Meilensteinen'],
    werkzeuge: ['aktion_vorbereiten', 'gesundheit_lage'], wirkung: 'karte', modus: P },
  { id: 'gesundheitsplan-checkin', gruppe: 'gesundheit', satz: 'Check-in für meinen Reha-Plan: Befinden 4, Belastbarkeit 3', varianten: ['Trag meinen Check-in ein: mir geht es gut'],
    werkzeuge: ['aktion_vorbereiten', 'gesundheit_lage'], wirkung: 'karte', modus: P },
  { id: 'gesundheitsplan-stufe', gruppe: 'gesundheit', satz: 'Stufe 1 im Reha-Plan ist geschafft', varianten: ['Hak die erste Stufe im Gesundheitsplan ab'],
    werkzeuge: ['aktion_vorbereiten', 'gesundheit_lage'], wirkung: 'karte', modus: P },
  { id: 'behandlung-termin', gruppe: 'gesundheit', satz: 'Trag meinen nächsten Therapie-Termin am Donnerstag ein', varianten: ['Physio-Termin war heute, bitte abhaken'],
    werkzeuge: ['aktion_vorbereiten', 'gesundheit_lage'], wirkung: 'karte', modus: P },
  { id: 'leben-ueberblick', gruppe: 'gesundheit', satz: 'Wie läuft mein Leben?', varianten: ['Gib mir den Überblick', 'Was ist privat dran?'],
    werkzeuge: ['leben_lage'], wirkung: 'lesen', modus: P },
  { id: 'leben-woche', gruppe: 'gesundheit', satz: 'Wochenrückblick privat', varianten: ['Wie war meine Woche privat?'],
    werkzeuge: ['leben_lage'], wirkung: 'lesen', modus: P },
  { id: 'reha-woche', gruppe: 'gesundheit', satz: 'Wie läuft meine Reha diese Woche?', varianten: ['Wie viele Termine sind noch auf dem Rezept?'],
    werkzeuge: ['gesundheit_lage'], wirkung: 'lesen', modus: P },
  { id: 'reha-tagebuch', gruppe: 'gesundheit', satz: 'Trag ein: Übungen gemacht, Befinden 4', varianten: ['Reha heute: alles gemacht, Belastbarkeit 3'],
    werkzeuge: ['aktion_vorbereiten', 'gesundheit_lage'], wirkung: 'karte', modus: P },
  { id: 'reha-schub', gruppe: 'gesundheit', satz: 'Ich hab seit heute einen Schub, Stärke 6 von 10', varianten: ['Der Schub ist seit gestern abgeklungen', 'Übungen gemacht, Schmerz 3 von 10, Schwierigkeit 2'],
    werkzeuge: ['aktion_vorbereiten', 'gesundheit_lage'], wirkung: 'karte', modus: P },
  { id: 'reha-erinnerung', gruppe: 'gesundheit', satz: 'Erinner mich an meine Übungen um 8 Uhr', varianten: ['Erinnere mich am Vortag an meine Termine'],
    werkzeuge: ['aktion_vorbereiten'], wirkung: 'karte', modus: P },
  { id: 'reha-gespraechszettel', gruppe: 'gesundheit', satz: 'Bereite mich auf meinen Physio-Termin vor', varianten: ['Mach mir einen Gesprächszettel für den Arzt'],
    werkzeuge: ['aktion_vorbereiten', 'gesundheit_lage'], wirkung: 'karte', modus: P },
  { id: 'privat-notiz', gruppe: 'gesundheit', satz: 'Notier mir privat: …', varianten: ['Was steht in meinen privaten Notizen zu …?'],
    werkzeuge: ['privat_notizen', 'privat_notiz'], wirkung: 'karte', modus: P },
  { id: 'gesundheit-wirkung', gruppe: 'gesundheit', satz: 'Was hing mit meiner Erholung zusammen?', varianten: ['Was tut meiner Recovery gut?', 'Hängt meine Erholung mit den Übungen zusammen?'],
    werkzeuge: ['gesundheit_lage'], wirkung: 'lesen', modus: P },
  { id: 'gesundheit-jahr', gruppe: 'gesundheit', satz: 'Zeig mir mein Jahr', varianten: ['Wie regelmäßig war ich dieses Jahr?', 'Jahresübersicht meiner Übungen'],
    werkzeuge: ['gesundheit_lage'], wirkung: 'lesen', modus: P },
  { id: 'privat-rueckschau', gruppe: 'gesundheit', satz: 'Was war heute vor einem Jahr?', varianten: ['Zeig mir meine Rückschau'],
    werkzeuge: ['privat_notizen'], wirkung: 'lesen', modus: P },
  { id: 'gesundheit-heute', gruppe: 'gesundheit', satz: 'Wie fit bin ich heute?', varianten: ['Wie ist meine Recovery?', 'Wie ist meine Tagesform?'],
    werkzeuge: ['gesundheit_lage'], wirkung: 'lesen', modus: P },
  { id: 'gesundheit-koerper', gruppe: 'gesundheit', satz: 'Zeig mir meine WHOOP-Werte', varianten: ['Wie war mein Schlaf?', 'Wie ist mein HRV-Trend?', 'Wie viel hab ich trainiert?'],
    werkzeuge: ['gesundheit_lage'], wirkung: 'lesen', modus: P },
  { id: 'routine-anlegen-privat', gruppe: 'gesundheit', satz: 'Leg mir eine Routine an: jeden Morgen zehn Minuten Übungen', varianten: ['Neue Routine: abends dehnen'],
    werkzeuge: ['aktion_vorbereiten'], wirkung: 'karte', modus: P },
];

/** Die Befehle, die schon gehen (ohne `geplant`) — Oberfläche, Wächter, Export. */
export const befehleBereit = (): readonly Befehl[] => BEFEHLS_KATALOG.filter(b => !b.geplant);

/** Je Gruppe die Befehle in Katalog-Reihenfolge (leere Gruppen fallen weg). */
export function befehleNachGruppe(nurBereit = true, modus?: 'business' | 'privat'): { gruppe: BefehlsGruppe; titel: string; befehle: readonly Befehl[] }[] {
  const liste = (nurBereit ? befehleBereit() : BEFEHLS_KATALOG).filter(b => !modus || befehlsModi(b).includes(modus));
  return BEFEHLS_GRUPPEN
    .map(g => ({ gruppe: g.id, titel: g.titel, befehle: liste.filter(b => b.gruppe === g.id) }))
    .filter(g => g.befehle.length > 0);
}

/**
 * Der Katalog als Markdown (für das Brain; abgelegt wird vom Hauptlauf, nicht von hier). Ohne Namen, ohne Beträge — nur, was im Katalog steht.
 * `stand` = Datum in der Kopfzeile (Berliner Tag, vom Aufrufer).
 */
export function katalogAlsMarkdown(stand?: string): string {
  const zeilen: string[] = ['# Manni — Befehle für Vertrieb und Marketing', ''];
  if (stand) zeilen.push(`Stand: ${stand}`, '');
  zeilen.push(`${befehleBereit().length} Befehle bereit${BEFEHLS_KATALOG.some(b => b.geplant) ? `, ${BEFEHLS_KATALOG.filter(b => b.geplant).length} in Arbeit` : ''}. Jeder Satz geht im Modus Business, die mit „auch Privat“ auch im Modus Privat; was etwas verändert, kommt als Karte zum Ja.`, '');
  for (const g of befehleNachGruppe(false)) {
    zeilen.push(`## ${g.titel}`, '');
    for (const b of g.befehle) {
      const art = b.runde ? `${WIRKUNG_TEXT[b.wirkung]} (${b.runde})` : WIRKUNG_TEXT[b.wirkung];
      zeilen.push(`- **„${b.satz}“** — ${art}${b.modus === 'beide' ? ' · auch Privat' : b.modus === 'privat' ? ' · nur Privat' : ''}${b.geplant ? ' · in Arbeit' : ''}`);
      if (b.varianten.length) zeilen.push(`  - auch: ${b.varianten.map(v => `„${v}“`).join(' · ')}`);
      zeilen.push(`  - Werkzeuge: ${b.werkzeuge.map(w => `\`${w}\``).join(', ')}`);
    }
    zeilen.push('');
  }
  return zeilen.join('\n').trimEnd() + '\n';
}
