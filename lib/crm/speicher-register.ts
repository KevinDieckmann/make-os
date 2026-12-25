// ─── Register ALLER Bestände: Personenbezug und Art.-17-Behandlung (29.09., Paket D-B #69/#74) ─
// Jeder Bestandsname, den der Code liest oder schreibt (`loadJson/updateJson/saveJson/updateJsonAsync/updateGeschuetzt`
// mit Literal), MUSS hier stehen — der Wächtertest `tests/datenschutz-register.test.ts` scannt den Code und wird rot bei
// jedem unbekannten Namen. Damit kann kein neuer Speicher mit Personenbezug still an Art. 15/17 vorbeiwachsen.
//
//   bezug        'dritte'   Personen außerhalb des Haushalts (CRM-Kontakte, Absender, Teilnehmende) — Art. 15/17 gilt
//                'haushalt' Kevin/Malin selbst (Konto, Gesundheit, Finanzen) — Art. 17 über das Konto, nicht über das CRM
//                'kein'     keine Personendaten (Einstellungen, Riegel, Zahlen)
//   behandlung   'entfernen'  Einträge der Person fallen weg (person-bestaende.ts / person-weitere.ts)
//                'tilgen'     Eintrag bleibt, Kennung/Adresse/Name/Fingerabdruck → „[gelöscht]“
//                'pseudonym'  nur Fingerabdrücke (HMAC v2), keine Klartexte — bewusst so (Sperrliste, Löschprotokoll)
//                'ausgenommen' mit Grund (Aufbewahrungspflicht, eigene Daten des Haushalts, kein Personenbezug)
//   muster       Name oder Muster mit `*` (z. B. `heads-replay-*`).
// Seit der DSGVO-Prüfung 04.10. (Teil 2) zusätzlich — für JEDEN neuen Speicher mit Personenbezug Pflicht (Wächter: die Zahl der
// Altbestände ohne diese Angaben darf nur sinken, tests/datenschutz-register.test.ts):
//   rechtsgrundlage  Art. 6 (und Art. 9 Abs. 2 bei besonderen Kategorien), ggf. BDSG/HGB
//   art15            wo die Person ihre Daten bekommt (Auskunft/Export)
//   loeschfrist      Frist als Satz (zusätzlich zu `frist` = Kennung einer einstellbaren Löschfrist)
//   kategorie        'art9' (Gesundheit), 'beschaeftigte' (Arbeitszeit/Urlaub, § 26 BDSG), 'vertraulich' (Geschäftsgeheimnisse, Cap-Table)
// Der Zweck steht wie bisher in `grund`.
// Seit 09.10. spät (Kevin: „Firma und Privat müssen immer getrennt liegen, auch von den Daten“; Plan TRENNUNG_PRIVAT_BUSINESS.md)
// trägt JEDER Eintrag seinen Bereich — gesetzt nicht im Eintrag selbst, sondern in der Tabelle `BEREICH_JE_MUSTER` unten:
//   bereich      'privat'   nur Privat-Bereich des Haushalts (Familie, Ernährung, Kompass, Nordstern) — nie in eine Firmen-Instanz
//                'business' nur Business (Kartei-Pflichtbestände, Heads, Business-Medien, Gmail/Google, WhatsApp Business …)
//                'person'   gehört EINER Kontoperson und ist ihre eigene Sache (Gesundheit, Zugänge, eigene Einstellungen) — wandert
//                           mit dem Konto, nie mit einem Bereich
//                'instanz'  Betrieb/Einstellungen der Instanz (Konten, Riegel, Protokoll-Siegel, Schalter) — keine Bereichsdaten
//                'gemischt' enthält Privat UND Business, getrennt nur über ein Feld (space, bereich, einheit, ort, Gesellschaft …)
//                           oder gar nicht — `trennung` sagt, was heute trennt. Die Liste darf nur KÜRZER werden, ein NEUER Bestand
//                           ist nie gemischt (Wächter tests/trennung-bereiche.test.ts): je Bereich ein eigener Bestand.
// Rein, ohne Abhängigkeiten — der Test und die Doku lesen es direkt.

export type Bezug = 'dritte' | 'haushalt' | 'kein';
export type Behandlung = 'entfernen' | 'tilgen' | 'pseudonym' | 'ausgenommen';
export type Kategorie = 'art9' | 'beschaeftigte' | 'vertraulich';
/** Wohin ein Bestand gehört (TRENNUNG_PRIVAT_BUSINESS.md) — Werte siehe Kopf. */
export type SpeicherBereich = 'privat' | 'business' | 'person' | 'instanz' | 'gemischt';
export const SPEICHER_BEREICHE: readonly SpeicherBereich[] = ['privat', 'business', 'person', 'instanz', 'gemischt'];
export interface Angaben { rechtsgrundlage: string; art15: string; loeschfrist: string; kategorie?: Kategorie[] }
export interface SpeicherEintrag extends Partial<Angaben> {
  muster: string; bezug: Bezug; behandlung: Behandlung; grund: string; frist?: string;
  /** Bereich des Bestands (aus `BEREICH_JE_MUSTER`, 09.10. spät). */
  bereich?: SpeicherBereich;
  /** Nur bei `gemischt`: welches Feld heute Privat und Business trennt (bzw. dass keins trennt). */
  trennung?: string;
  /** In welche Instanz der Bestand gehört (27.11., Private App — PRIVAT_APP_BESTAENDE.md), aus `instanzArtVon`. */
  instanz?: InstanzZuordnung;
}
/** Instanz-Art eines Bestands (27.11.): privat = zieht in die private App · business = bleibt · gemischt = wird geteilt · system = je Instanz eigen. */
export type InstanzZuordnung = 'privat' | 'business' | 'gemischt' | 'system';
export const INSTANZ_ZUORDNUNGEN: readonly InstanzZuordnung[] = ['privat', 'business', 'gemischt', 'system'];
/** Einen Eintrag um die Pflicht-Angaben ergänzen (neue Speicher, besondere Kategorien). */
const mit = (e: SpeicherEintrag, a: Angaben): SpeicherEintrag => ({ ...e, ...a });
/** Gesundheitsdaten der Person selbst (Art. 9): Grundlage und Wege — eine Formulierung für alle Gesundheits-Bestände. */
const GESUNDHEIT: Angaben = {
  rechtsgrundlage: 'Art. 9 Abs. 2 lit. a DSGVO — ausdrückliche Einwilligung der Person, getrennt je Zweck (05.10., `gesundheit-einwilligungen`): (a) verarbeiten, (b) an die KI, (c) mit dem Partner teilen inkl. dessen Manni; an andere Konten nur über „Teilen“ (Konto › teilt.gesundheit), an Manni/KI-Läufe nur mit (b), an den Manni des Partners nur mit (b)+(c)',
  art15: 'die Person sieht und exportiert ihre Werte selbst (Gesundheit); andere Konten sehen sie nur bei „Teilen“',
  loeschfrist: 'bis die Person sie löscht bzw. ihr Konto entfernt wird',
  kategorie: ['art9'],
};
/** Körper-Profil (08.10. abends): wie GESUNDHEIT, aber auch bei „Teilen“ nie für andere Konten. */
const KOERPER: Angaben = {
  ...GESUNDHEIT,
  art15: 'nur die Person selbst sieht, pflegt und exportiert ihr Körper-Profil (Gesundheit › Körper, Konto-Export) — auch bei „Teilen“ nie andere Konten',
};

/** Tageslauf je Person (08.10. spät): Ausrichtung mit Tagesform (Art. 9 nur mit Einwilligung) — nur die Person selbst. */
const TAGESLAUF: Angaben = {
  rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Nutzung der Software durch die Kontoperson); soweit die Tagesform einfließt Art. 9 Abs. 2 lit. a — nur mit Einwilligung (b) „An die KI geben“',
  art15: 'die Person sieht ihre Läufe unter Tageslauf/Ritual (GET /api/tageslauf liefert nur die eigenen); Konto › Meine Daten exportiert sie',
  loeschfrist: 'rollend: nur die letzten Läufe (MAX_LAEUFE); Konto löschen entfernt den Bestand',
  kategorie: ['art9'],
};
/** Arbeits-Schalter je Person (08.10. spät): nur Uhrzeiten an/aus — Arbeitszeit. */
const ARBEITSZEIT: Angaben = {
  rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO / § 26 BDSG — die Person misst ihre eigene Arbeitszeit selbst',
  art15: 'die Person sieht ihre Zeiten unter Ritual (GET /api/state/arbeitsmodus liefert nur die eigenen); Konto › Meine Daten exportiert sie',
  loeschfrist: 'rollend 60 Tage; Konto löschen entfernt den Bestand',
  kategorie: ['beschaeftigte'],
};

const E = (muster: string, grund: string, frist?: string): SpeicherEintrag => ({ muster, bezug: 'dritte', behandlung: 'entfernen', grund, ...(frist ? { frist } : {}) });
const T = (muster: string, grund: string, frist?: string): SpeicherEintrag => ({ muster, bezug: 'dritte', behandlung: 'tilgen', grund, ...(frist ? { frist } : {}) });
const H = (muster: string, grund: string): SpeicherEintrag => ({ muster, bezug: 'haushalt', behandlung: 'ausgenommen', grund });
const K = (muster: string, grund: string): SpeicherEintrag => ({ muster, bezug: 'kein', behandlung: 'ausgenommen', grund });
/** Spiegel einer Apple-Quelle mit Dritten: ausgenommen — Löschung nur in Apple (der Löschlauf meldet, wo). */
const A = (muster: string, grund: string, frist?: string): SpeicherEintrag => ({ muster, bezug: 'dritte', behandlung: 'ausgenommen', grund, ...(frist ? { frist } : {}) });

const REGISTER_EINTRAEGE: readonly SpeicherEintrag[] = [
  // ── CRM-Kern (lib/crm/person-bestaende.ts) ──
  E('kontakte', 'Die Kartei — Eintrag raus (personEntfernen), mit allen Feldern inkl. Geburtstag (K2, 29.09.).', 'kontakte'),
  E('crm', 'Kennung raus (person-verweise.ts) — auch aus den Zielpersonen besuchter Events (Event.zielpersonen, 03.10.) und aus dem Übergabe-Protokoll (Event.uebergaben[].kontaktIds, netz-recht); voller Name in Deal-Titeln/Kundennamen → „[gelöscht]“.'),
  E('crm-dateien--*', 'Dateiablage: nur Personen-Bezug → Eintrag + Datei weg; mit Geschäftsbezug nur der Personen-Bezug.'),
  E('crm-import-konflikte', 'Konflikte und mögliche Dubletten der Person raus.', 'import-konflikte'),
  E('crm-import-laeufe--*', 'Vorher-Stände der Person raus (laufOhne), auch Zusammenführ-Läufe; Namen getilgt.', 'import-laeufe'),
  E('head-*', 'Head-Vorschläge der Person raus, Berichte, die sie nennen, raus.'),
  E('heads-replay-*', 'Replay-Fälle mit der Person raus.', 'heads-replay'),
  // F3 (29.09.): `kommend` ist abgelöst (der nächste Termin kommt aus dem Kalender über den Bezug) — der Signal-Lauf schreibt
  // nur noch Zeitpunkt + Zahl; ein alter `kommend` bleibt bis zum nächsten Lauf und fällt bis dahin hier mit.
  E('crm-signale', 'Altbestand: kommender Termin der Person raus (seit F3 nicht mehr geschrieben, der Lauf überschreibt ohne).', 'signale'),
  E('tasks', 'Nur eindeutig zugeordnete Aufgaben: Name → „[gelöscht]“, Link und bezug.kontaktId raus — die Aufgabe bleibt.'),
  { muster: 'crm-sperrliste--*', bezug: 'dritte', behandlung: 'pseudonym', grund: 'Person KOMMT HINZU (Grund „loeschung“) — nur HMAC-Fingerabdrücke, damit ein Import sie nie neu anlegt.' },
  { muster: 'crm-loeschprotokoll', bezug: 'dritte', behandlung: 'pseudonym', frist: 'loeschprotokoll', grund: 'Nur Protokoll-ID `lp-…`, Tag, Grund, wer — nie die Kennung (lib/crm/loeschprotokoll.ts); abgeschlossene Einträge nach 36 Monaten weg (Frist „loeschprotokoll“, 05.10.).' },
  // ── Weitere Speicher (lib/crm/person-weitere.ts, 29.09.) ──
  E('netzwerk', 'Altbestand vor der Kartei — Datensätze der Person (Adresse/Name) samt Chancen raus; wird stillgelegt.', 'netzwerk'),
  E('kunden', 'Altbestand Kunden — Privatkunde mit dem Namen der Person raus, Rest getilgt.'),
  E('stammdaten', 'Alte Stammdaten-Listen (Personen/Partner) — Datensätze der Person raus, Rest getilgt.'),
  T('prospects', 'Zielliste (Firmen) — Nennungen in Begründung/Aufhänger getilgt.'),
  E('inbox-absender', 'Screener: Entscheidung zur Adresse der Person fällt weg.'),
  E('inbox-triage', 'Einstufungen von Mails, die die Person nennen, raus.', 'postfach-caches'),
  E('apple-mail-cache', 'Mail-Zwischenspeicher — Mails der Person raus (Postfach selbst beim Anbieter).', 'postfach-caches'),
  E('m365-postfach', 'Mail-Zwischenspeicher (Microsoft 365) — Mails der Person raus.', 'postfach-caches'),
  E('microsoft-inbox', 'Mail-Zwischenspeicher (Anzeige) — Mails der Person raus.', 'postfach-caches'),
  // Apple-Spiegel (29.09., K2 — Verbindungskarte Befund 3): Tilgen im Zwischenspeicher wäre Schein, der Abgleich baut
  // ihn alle 5 Min. aus Apple neu. Deshalb „ausgenommen: Löschung nur in Apple“ — der Löschlauf zählt die Einträge, die
  // die Person nennen, und meldet „n Einträge in Apple nennen die Person — dort löschen“ (person-weitere.ts `nurInApple`).
  A('calendar-cache', 'Kalender-Spiegel aus Apple (Mac-Zulieferung/iCloud) — Löschung nur in Apple; der Löschlauf meldet die Termine, die die Person nennen.', 'kalender-caches'),
  // Mac-Zulieferer abschaltbar (08.10., Lücke 10): solange er läuft, wie oben (Löschung nur in Apple). Ist er aus, liest niemand
  // mehr den Spiegel (lib/mac.ts `vomMac`, Kalender), Art. 17 entfernt die Einträge der Person darin wirklich (`macSpiegelRaus` —
  // eingefroren ist er die einzige Kopie), und der Inhaber löscht ihn ganz über Einstellungen › Verbindungen › Mac-Zulieferer.
  A('apple-reminders-cache', 'Erinnerungen-Spiegel vom Mac — Löschung nur in Apple, solange der Zulieferer läuft; danach eingefroren: Art. 17 entfernt die Einträge, die die Person nennen, und „Spiegel löschen“ (Inhaber) entfernt ihn ganz (lib/zulieferer/server.ts).'),
  A('apple-contacts-cache', 'Kontakte-Spiegel vom Mac (Adressbuch) — Löschung nur in Apple, solange der Zulieferer läuft; danach eingefroren und von niemandem mehr gelesen: Art. 17 entfernt die Einträge der Person, „Spiegel löschen“ (Inhaber) entfernt ihn ganz.'),
  // Google Kalender (03.10.2026): ein Spiegel je Person — Wahrheit ist Google, Löschung nur dort (wie die Apple-Spiegel; der Löschlauf zählt die Termine, die die Person nennen).
  A('kalender-google--*', 'Spiegel des Google Kalenders je Person (Termine, Teilnehmer-Adressen Dritter) — Wahrheit ist Google, Löschung nur dort; der Abgleich holt ihn neu, der Löschlauf meldet die Termine, die die Person nennen (person-weitere.ts).', 'kalender-caches'),
  // Gmail in der Inbox (03.10.2026): Spiegel je Person — Nachrichten, die die Person nennen, raus (Art. 17), das Original bleibt in Gmail (der Löschlauf zählt es als „dort löschen“).
  E('gmail-stand--*', 'Gmail-Spiegel je Person (Köpfe: Absender, Empfänger, Betreff, Ausschnitt, Labels, Anhang-Metadaten) — Nachrichten, die die Person nennen, raus (person-weitere.ts); das Original bleibt in Gmail (Hinweis „dort löschen“); Aufbewahrung: Frist Mail-Spiegel (180 Tage).', 'mail-spiegel'),
  E('gmail-text--*', 'Gmail-Spiegel je Person (Textkörper, nur Text) — Texte, die die Person nennen (Adresse oder Name), raus; Aufbewahrung wie der Spiegel.', 'mail-spiegel'),
  // Inbox 2 (06.10.2026): Postfächer je Person über IMAP/SMTP (iCloud, IONOS, beliebige Anbieter) — Register, Zugang, Spiegel, Inbox-Zustand.
  mit(E('imap-stand--*', 'IMAP-Spiegel je Person × Postfach (Köpfe: Absender, Empfänger, Betreff, Ausschnitt, Anhang-Metadaten, Ordner/UID) — Nachrichten, die die Person nennen, raus (person-weitere.ts); das Original bleibt beim Anbieter (Hinweis „dort löschen“).', 'mail-spiegel'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO — die eigene Korrespondenz lesen, ordnen und beantworten (Geschäftspostfächer zusätzlich lit. b: Anbahnung/Vertrag)',
    art15: 'Kontakt: Auskunft nennt die gespiegelten Nachrichten (Kopf, Betreff); Konto: Konto › Meine Daten exportiert den eigenen Spiegel',
    loeschfrist: 'Frist „Mail-Spiegel“ (Standard 180 Tage) und höchstens 1.500 Nachrichten je Postfach; „Trennen“ löscht sofort',
  }),
  mit(E('imap-text--*', 'IMAP-Spiegel je Person (Textkörper, nur Text, nie HTML/Anhänge) — Texte, die die Person nennen, raus; Aufbewahrung wie der Spiegel.', 'mail-spiegel'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO — die eigene Korrespondenz lesen und beantworten',
    art15: 'wie imap-stand (Kontakt-Auskunft bzw. Konto-Export)',
    loeschfrist: 'wie imap-stand',
  }),
  mit(H('postfaecher--*', 'Postfach-Register je Person (Anbieter, Server, Anmeldename, Adresse, Bereich, Absendername, Signatur) — keine Dritten, keine Passwörter.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO — Nutzung der Software durch die Kontoperson',
    art15: 'die Person sieht und ändert es unter Inbox › Postfächer; Konto › Meine Daten exportiert es',
    loeschfrist: 'bis die Person das Postfach trennt bzw. ihr Konto löscht',
  }),
  mit(H('postfach-zugang--*', 'Zugangsdaten der Postfächer je Person (App-/Postfach-Passwörter) — verschlüsselt, nur serverseitig, nie in einer Antwort, nie im Export, nie im Protokoll.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO — von der Person selbst hinterlegt, um ihr Postfach abzuholen',
    art15: 'nur der Hinweis, DASS ein Zugang hinterlegt ist (Inbox › Postfächer) — das Passwort selbst wird nie ausgegeben',
    loeschfrist: '„Trennen“ bzw. Konto löschen entfernt es sofort',
    kategorie: ['vertraulich'],
  }),
  mit(T('inbox-zustand--*', 'Inbox-Zustand je Person: Wiedervorlagen und „erledigt bis“ je Gespräch (nur Kennungen — bei WhatsApp trägt die Kennung die Nummer der Gegenseite), bestätigte Zuordnung (Kontakt-Kennung), Screener-Entscheidungen je Absender-Adresse bzw. WhatsApp-Nummer („+<Ziffern>“) — Adresse und Nummer der Person fallen weg (samt Zustand ihrer WhatsApp-Gespräche), Kennungen werden getilgt.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO — die eigene Post ordnen (Screener, Wiedervorlage)',
    art15: 'Kontakt: Auskunft nennt Screener-Entscheidung und Zuordnung; Konto: Konto › Meine Daten',
    loeschfrist: 'mit dem Konto bzw. „Trennen“ (Gespräche dieses Postfachs); Absender-Entscheidungen bis die Person sie zurücknimmt',
  }),
  // Inbox teilen (08.10.2026, Lücke 6): Übergaben (freigegebene Kopien) und der gemeinsame Zustand der Team-Postfächer — je Haushalt.
  mit(E('inbox-uebergaben--*', 'Übergaben je Haushalt: freigegebene KOPIE eines Gesprächs (Köpfe: Absender, Empfänger, Betreff; Texte; Anhänge als Liste — als Datei nur die ausdrücklich angehakten, verschlüsselt in der Ablage `inbox-uebergaben/ua-<uuid>.bin`, seit 10.10.) von einer Person des Haushalts an eine andere, mit Notiz, „wer kümmert sich“, Kennzeichen Werbesperre/Art. 18 und Verlauf (nur Schritte, nie Text). Art. 17: Übergaben, die die Person nennen, fallen ganz weg (person-weitere.ts), ihre Dateien mit dem nächsten Löschfristen-Lauf; das Original bleibt im Postfach (dort löschen).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO — die eigene Korrespondenz im Haushalt/Team weitergeben, damit sich jemand kümmert (Geschäftspostfächer zusätzlich lit. b: Anbahnung/Vertrag); geteilt nur ausdrücklich per Klick, Privat nur an volle Mitglieder',
    art15: 'Kontakt: Auskunft zählt die Übergaben, die die Person nennen; Konto: Konto › Meine Daten (eigene gegebene und erhaltene Übergaben)',
    loeschfrist: 'erledigte Übergaben 90 Tage nach „Erledigt“ (täglicher Löschfristen-Lauf und jeder Schreibvorgang räumen sie weg); jede Kopie höchstens so lange wie der Mail-Spiegel (Frist „mail-spiegel“, gemessen an der jüngsten kopierten Nachricht); „Zurückziehen“ entfernt die Kopie sofort; Konto löschen entfernt alle Übergaben der Person; mitgegebene Dateien fallen mit ihrer Übergabe weg (verwaiste räumt der tägliche Lauf)',
  }),
  // Datei-Ordner der Übergaben (Prüf-Fund 11.10., Muster `fulfillment-unterlagen`): kein Bestand, die Dateien folgen ihrer Übergabe.
  mit({ muster: 'inbox-uebergaben', bezug: 'dritte', behandlung: 'ausgenommen', grund: 'Dateien der Übergaben (<daten>/inbox-uebergaben, verschlüsselt über die Bild-Ablage, Name ua-<uuid>.bin) — kein Bestand; Verweis, Art. 15/17 und Frist über die Übergabe in inbox-uebergaben--*: fällt sie weg (Zurückziehen, Aufbewahrung, Mail-Frist, Art. 17, Konto löschen), geht die Datei mit (verwaiste räumt der tägliche Lauf).' }, {
    rechtsgrundlage: 'wie die Übergabe (inbox-uebergaben--*): Art. 6 Abs. 1 lit. f DSGVO, bei Geschäftspostfächern zusätzlich lit. b',
    art15: 'über die Übergabe (Anhänge als Liste in der Kopie); die Datei selbst nur als Download für die beiden beteiligten Personen',
    loeschfrist: 'so lange wie ihre Übergabe — erledigt 90 Tage, höchstens wie der Mail-Spiegel; Konto löschen entfernt sie mit der Übergabe',
  }),
  mit(T('inbox-geteilt--*', 'Gemeinsamer Zustand der Team-Postfächer je Haushalt: Wiedervorlage und „erledigt bis“ je Gespräch (nur Kennungen — bei WhatsApp trägt die Kennung die Nummer der Gegenseite), bestätigte Zuordnung (Kontakt-Kennung), „wer kümmert sich“ (Person des Haushalts) — Kennungen und Nummer der Person fallen weg bzw. werden getilgt.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO — gemeinsame Post des Teams ordnen (wer kümmert sich, Wiedervorlage)',
    art15: 'Kontakt: Auskunft nennt die Zuordnung; Konto: Konto › Meine Daten (Gespräche, um die sich die Person kümmert)',
    loeschfrist: 'mit dem Postfach („Trennen“, „Teilen aus“ gibt ihn dem Besitzer zurück) bzw. dem Konto des Besitzers; „wer kümmert sich“ einer gelöschten Person fällt weg',
  }),
  // Inbox (10.10., Roadmap Phase 1): Merker der Aufgaben-Vorschläge je Person — nur Fingerabdrücke geprüfter Nachrichten, keine Dritten.
  mit(H('inbox-vorschlaege--*', 'Aufgaben-Vorschläge aus der Inbox je Person: Fingerabdrücke (SHA-256, gekürzt) der schon geprüften Nachrichten mit Tag, Schalter „automatisch“, letzter Lauf — kein Text, keine Adresse, keine Nummer, keine Kennung. Die Vorschläge selbst liegen im Freigabe-Stapel (zoe-stapel).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO — die eigene Post ordnen (Vorschläge nur für die Person selbst, angelegt erst per Klick)',
    art15: 'Konto › Meine Daten (nur Merker, keine Inhalte)',
    loeschfrist: 'Merker nach 60 Tagen; der Bestand mit dem Konto',
  }),
  A('kalender-umzug-sicherung--*', 'Sicherung der iCloud-Texte beim Umzug Business → Google (Notizen können Dritte nennen) — verschlüsselt, 30 Tage, dann räumt der Takt sie weg (lib/kalender/google/umzug.ts); Wahrheit ist der Termin in Google.', 'kalender-caches'),
  // Verbindung zu Google (03.10.): Token-Bestand und Anmelde-Zustand — gehören der Person des Haushalts, keine Dritten.
  H('google-verbindung--*', 'Google-Verbindung je Person (Adresse des Google-Kontos, verschlüsselte Token) — nur serverseitig, Trennen widerruft bei Google und löscht den Inhalt; Art. 17 über das Konto.'),
  // Weitere Google-Konten je Person (30.10.2026, lib/google/zusatz.ts + lib/kalender/google/zusatz.ts): nur Kalender, nur lesen.
  mit(H('google-zusatz--*', 'Weitere Google-Konten je Person (nur Kalender lesen): Kennung, Adresse des Kontos, eigene Bezeichnung, gewählte Kalender, verschlüsselte Token, Zustand — nur serverseitig, nie an den Browser/ins Log; „Trennen“ widerruft bei Google und löscht ihn (das letzte Konto: Bestand samt Tageskopien).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (die Person verbindet ihre eigenen Arbeitskalender selbst) bzw. lit. f (Doppelbuchungen vermeiden)',
    art15: 'Kalender › Einstellungen › Weitere Kalender zeigt die Konten (Adresse maskiert), Bezeichnung, Kalender und Zustand; Token gehen nie heraus (auch nicht im Export)',
    loeschfrist: 'bis die Person trennt bzw. ihr Konto entfernt wird (dann Widerruf bei Google)',
  }),
  mit(A('kalender-google-zusatz--*', 'Spiegel der gewählten Kalender der weiteren Google-Konten einer Person (Termine, Teilnehmer-Adressen Dritter) — nur lesen, Wahrheit ist Google, Löschung nur dort; der Abgleich holt ihn alle 5 Minuten neu, der Löschlauf meldet die Termine, die die Person nennen (person-weitere.ts). Andere Konten sehen nur „Belegt“.', 'kalender-caches'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (die Person selbst: eigene Arbeitskalender) bzw. lit. f für Gäste und Organisatoren in ihren Terminen (Doppelbuchungen vermeiden)',
    art15: 'die Person sieht ihre Termine im Kalender; Dritte erfahren über die Auskunft, dass Termine sie in Google nennen (Zählung im Löschlauf)',
    loeschfrist: 'Spiegel ab heute − 90 Tage; „Trennen“ oder Konto löschen entfernt ihn sofort (samt Tageskopien)',
  }),
  // „Belegt“-Spiegel in den eigenen Google-Hauptkalender (01.11.2026, lib/kalender/google/belegt-spiegel.ts): nur Kennungen.
  mit(H('kalender-belegt-spiegel--*', 'Welche neutralen „Belegt“-Blöcke MAKE OS in den eigenen Google-Hauptkalender einer Person geschrieben hat: je Block nur Kennungen (Quelle, Google-ID, ETag) und ein Fingerabdruck — keine Titel, keine Zeiten, keine Gäste. Wahrheit sind die Blöcke bei Google; Trennen löscht sie dort und den Bestand.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (die Person spiegelt ihre eigenen Arbeitszeiten in ihren eigenen Kalender, Schalter je Konto)',
    art15: 'Kalender › Einstellungen › Weitere Kalender zeigt je Konto, wie viele Blöcke im Google-Kalender stehen',
    loeschfrist: 'Blöcke heute − 1 bis + 60 Tage; Schalter aus, Konto trennen oder Google trennen löscht die Blöcke bei Google und den Bestand',
  }),
  K('google-zusatz-zustand', 'Kurzlebiger Anmelde-Zustand der weiteren Google-Konten (state-Hash, PKCE-Verifier, 15 Minuten) — keine Personendaten.'),
  // iCloud je Person (06.10.2026, lib/kalender/icloud-person.ts): Zugang und Spiegel je Person — wie Google, Wahrheit ist Apple.
  mit(A('kalender-icloud--*', 'Spiegel der EIGENEN iCloud-Kalender einer Person (Termine, Teilnehmer-Adressen Dritter) — Wahrheit ist iCloud, Löschung nur in Apple; der Abgleich holt ihn alle 5 Minuten neu, der Löschlauf meldet die Termine, die die Person nennen (person-weitere.ts). Andere Konten sehen nur „Belegt“.', 'kalender-caches'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (die Person selbst: eigener Kalender) bzw. lit. f für Gäste und Organisatoren in ihren Terminen (Termine abstimmen)',
    art15: 'die Person sieht ihre Termine im Kalender; Dritte erfahren über die Auskunft, dass Termine sie in Apple nennen (Zählung im Löschlauf)',
    loeschfrist: 'Spiegel −90 … +400 Tage; „Trennen“ oder Konto löschen entfernt ihn sofort (samt Tageskopien)',
  }),
  mit(H('icloud-verbindung--*', 'iCloud-Verbindung je Person (Apple-ID, app-spezifisches Passwort, gezeigte Kalender) — nur serverseitig im verschlüsselten Bestand, nie an den Browser oder ins Log; „Trennen“ löscht ihn samt Tageskopien.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (die Person verbindet ihren eigenen Kalender selbst)',
    art15: 'Kalender › Einstellungen › iCloud zeigt die verbundene Apple-ID (maskiert); das Passwort geht nie heraus (auch nicht im Export)',
    loeschfrist: 'bis die Person trennt bzw. ihr Konto entfernt wird',
  }),
  // WHOOP je Person (08.10., lib/whoop/*): Zugang und Spiegel je Person — Gesundheitsdaten der Person selbst (Art. 9), keine Dritten.
  mit(H('whoop-verbindung--*', 'WHOOP-Verbindung je Person (WHOOP-Kennung, Adresse des WHOOP-Kontos, verschlüsselte Token) — nur serverseitig, nie an den Browser/ins Log; „Trennen“ widerruft bei WHOOP und löscht ihn samt Tageskopien (Grabstein `v: 0`).'), {
    rechtsgrundlage: 'Art. 9 Abs. 2 lit. a DSGVO — die Person verbindet ihr eigenes WHOOP-Konto selbst, nur mit Einwilligung (a) in die Verarbeitung ihrer Gesundheitsdaten',
    art15: 'Gesundheit › WHOOP zeigt Verbindung (Adresse maskiert), seit wann und den letzten Abgleich; Token gehen nie heraus (auch nicht im Export)',
    loeschfrist: 'bis die Person trennt bzw. ihr Konto entfernt wird (dann Widerruf bei WHOOP)',
    kategorie: ['art9'],
  }),
  mit(H('whoop-stand--*', 'WHOOP-Spiegel je Person: Recovery (inkl. SpO2, Hauttemperatur), Schlaf (Phasen, Bedarf, Atemfrequenz, Konsistenz, Störungen), Zyklen (Strain, Energie, Puls, Schritte), Workouts (inkl. Herzfrequenz-Zonen, Höhenmeter) — Zahlen und Zeiten, keine Namen; dazu Abgleich-Zustand und die trace_id der letzten Webhooks. Abgebildet in vitals--*/sport--* (Handwert gewinnt).'), {
    ...GESUNDHEIT,
    loeschfrist: 'Einträge älter als 400 Tage fallen beim nächsten Abgleich heraus; „Trennen“ oder Konto löschen entfernt den Spiegel sofort (samt Tageskopien). Übernommene Werte in vitals/sport bleiben bei der Person',
  }),
  K('whoop-oauth-zustand', 'Kurzlebiger Anmelde-Zustand der WHOOP-Verbindung (state → Person, 15 Minuten) — keine Gesundheitsdaten.'),
  K('google-oauth-zustand', 'Kurzlebiger Anmelde-Zustand der Google-Verbindung (state-Hash, PKCE-Verifier, 15 Minuten) — keine Personendaten.'),
  // WhatsApp Business (07.10., lib/whatsapp/*): die Business-Nummer der Instanz über die Cloud API von Meta (Auftragsverarbeiter).
  mit(E('whatsapp-spiegel', 'WhatsApp-Spiegel der Business-Nummer (je Instanz): Nachrichten (WAMID, wa_id der Gegenseite, Zeit, Art, Text/Bildunterschrift, Standort, geteilte Kontakte, Medien-Metadaten, Zustellstand, wer gesendet hat) und Gesprächspartner (wa_id, Profilname, letzte eingehende Nachricht, gelesen bis). Art. 17: Nachrichten mit einer Nummer der Person bzw. die sie nennen raus (lib/whatsapp/art17.ts), ihre Medien löscht der nächste Takt. Anders als Mail die EINZIGE dauerhafte Kopie (Meta hält Nachrichten höchstens 30 Tage).', 'whatsapp-spiegel'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Anfragen und Verträge über WhatsApp) bzw. lit. f (Geschäftsbetrieb); Antworten nur 1:1 auf Klick, außerhalb des 24-h-Fensters nur genehmigte Vorlagen; Werbe-Vorlagen nie bei Werbesperre; Art. 18 → nichts senden',
    art15: 'Kontakt-Auskunft (Art. 15) zählt die Einträge über die Telefonnummer der Akte; die Nachrichten selbst sieht der Haushalt in der Inbox (Business-Bereich); Konto-Export: selbst gesendete Nachrichten',
    loeschfrist: 'Frist „WhatsApp-Spiegel“ (Vorgabe 180 Tage, einstellbar 30–3650 — Aufbewahrung von Handelsbriefen nach § 257 HGB prüfen); Art. 17 sofort; Konto gelöscht → „wer gesendet hat“ wird „[gelöscht]“',
  }),
  K('whatsapp-zustand', 'Zustand der WhatsApp-Verbindung (je Instanz): Webhook zuletzt/Zähler, Angaben der eigenen Business-Nummer (Cache), Vorlagen-Liste des Kontos (Cache), Zustand des Zugriffsschlüssels (nur Zeitpunkte) — keine Personendaten Dritter, nie der Schlüssel selbst.'),
  mit({ muster: 'whatsapp-medien', bezug: 'dritte', behandlung: 'ausgenommen', frist: 'whatsapp-medien', grund: 'Medien der WhatsApp-Nachrichten (Dateien <daten>/whatsapp-medien, verschlüsselt wie die Dateiablage, Name = Fingerabdruck der WAMID): Bilder, Dokumente, Audio/Sprachnachrichten Dritter. Kein Bestand und nicht durchsuchbar — Art. 17 wirkt über die Nachricht (whatsapp-spiegel): fällt sie weg, löscht der nächste Takt die Datei ohne Nachricht (lib/whatsapp/medien.ts `medienWaisenEntfernen`).' }, {
    rechtsgrundlage: 'wie whatsapp-spiegel (Art. 6 Abs. 1 lit. b/f DSGVO)',
    art15: 'über die Nachricht in der Inbox (Download auf Klick); in der Kontakt-Auskunft über die Nachricht gezählt',
    loeschfrist: 'Frist „WhatsApp-Medien“ (Vorgabe 90 Tage, einstellbar 7–365) — danach nur noch der Hinweis an der Nachricht; größer als 25 MB wird nie abgelegt',
  }),
  // Manni auf WhatsApp (08.10., lib/manni-whatsapp/*): die eigene Manni-Nummer der Instanz (Meta, Auftragsverarbeiter) — Kanal JE PERSON, nur die
  // Personen des Haushalts selbst; fremde Nummern werden nur gezählt (`zoe-whatsapp-zustand`), nie gespeichert.
  mit(H('zoe-kanal--*', 'Manni-Kanal auf WhatsApp je Person: eigene Handynummer (nur solange verbunden), Nachweis der Einwilligung und der Ausnahme „Inhalte senden“ (Ereignisse, nur anhängend, ohne Nummer), 24-h-Fenster, was die Vorlage „Briefing bereit“ angekündigt hat, kurzlebiger Eingang (Nachrichten bis zur Verarbeitung), Verweise auf eigene Vorschläge, Sprachnachrichten (Metadaten; Dateien in zoe-whatsapp-medien).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. a DSGVO — Einwilligung der Person (Wortlaut + Fassung als Nachweis), jederzeit widerrufbar mit „STOP“ oder „Trennen“; Inhalte (Gesundheit, Finanzen, Kontakte) nur mit der gesonderten Ausnahme „Inhalte senden“, Gesundheitswerte zusätzlich nur über die Art.-9-Wege',
    art15: 'Konto › Manni auf WhatsApp zeigt Verbindung (Nummer maskiert), Nachweise und Sprachnachrichten; Konto › Meine Daten exportiert den Bestand',
    loeschfrist: '„Trennen“/„STOP“ entfernt Nummer, Eingang, Ausstehendes und Sprachnachrichten sofort (der Nachweis der Einwilligung bleibt); Sprachnachrichten nach 30 Tagen; Konto löschen entfernt alles',
  }),
  K('zoe-whatsapp-zustand', 'Zustand der Manni-Nummer (je Instanz): Webhook zuletzt/Zähler, Nachrichten fremder Nummern NUR als Zahl, verworfene Nachrichten (Zahl), Zustand des Zugriffsschlüssels, Vorlagen- und Telefon-Cache der eigenen Nummer, Zeitpunkte „nicht zugestellt“ — keine Personendaten, nie der Schlüssel.'),
  mit({ muster: 'zoe-whatsapp-medien', bezug: 'haushalt', behandlung: 'ausgenommen', grund: 'Sprachnachrichten der Personen des Haushalts an die Manni-Nummer (Dateien <daten>/zoe-whatsapp-medien, verschlüsselt wie die Dateiablage, Name = Fingerabdruck der WAMID). Kein Bestand — der Verweis steht im Kanal der Person (zoe-kanal--*); Dateien ohne Verweis entfernt der Takt (lib/manni-whatsapp/medien.ts).' }, {
    rechtsgrundlage: 'wie zoe-kanal--* (Art. 6 Abs. 1 lit. a DSGVO, Einwilligung der Person)',
    art15: 'Konto › Manni auf WhatsApp: nur die Person selbst hört ihre Sprachnachrichten (Download auf Klick)',
    loeschfrist: '30 Tage; „Trennen“/„STOP“ und Konto löschen sofort; ohne Verweis entfernt der nächste Takt die Datei',
  }),
  T('kemaris-calendar', 'Alter Kalender-Zwischenspeicher (M365-Snapshot, seit 09.10. ohne Leser) — Termin bleibt, Name/Adresse getilgt.', 'kalender-caches'),
  // Kalender K1 (29.09., KALENDER_VERBINDUNGEN.md 4a/4f):
  E('kalender-bezug', 'Bezüge der Termine zu MAKE OS (nur Kennungen: Kontakt, Firma, Mandat, Deal, Aufgabe, Event) — die Kontakt-Kennung der Person fällt weg, der Eintrag bleibt (lib/crm/person-weitere.ts kalenderBezugOhne).'),
  { muster: 'kalender-icloud', bezug: 'dritte', behandlung: 'ausgenommen', grund: 'Spiegel der iCloud-Objekte (auch Teilnehmer-Adressen Dritter) — Wahrheit ist iCloud, Löschung nur in Apple; der Abgleich holt den Spiegel alle 5 Minuten neu.' },
  // Kalender R-K1 #K5 (29.09.): tägliche Sicherung je Kalender. Der Bestand selbst trägt nur Dateinamen, Zeitpunkte,
  // Anzahlen und Fehlertexte; die .ics-Inhalte (Termine im Fenster −400 … +800 Tage, auch Teilnehmer-Adressen Dritter)
  // liegen VERSCHLÜSSELT im Archiv (`kalender-export-<kalender>-<tag>.json`, lib/store/archiv.ts) und fallen nach 14 Tagen
  // von selbst weg. Seit U1 H2 gehen sie NICHT ins Nachtarchiv (deploy/sicherung.sh schließt `archiv/kalender-export-*`
  // aus) — Art. 17 wirkt in Apple und ist spätestens nach 14 Tagen auch aus den Kalender-Sicherungen verschwunden
  // (die Hetzner-Abbilder des ganzen Servers halten 7 Tage).
  // Archivkopien vor Umzügen (03.10.): `archiv/crm-vor-*.json` — auch die Sicherung vor „Firmen zusammenführen“
  // (`crm-vor-firmen-zusammenfuehren-<zeit>.json`, lib/crm/firma-umhaengen-server.ts) — liegen VERSCHLÜSSELT im Archiv, sind keine
  // Bestände im Sinne dieses Registers (eigener Archiv-Ordner), fallen nach 30 Tagen von selbst weg (Löschfrist „archiv-umzug“,
  // lib/crm/loeschfristen-lauf.ts) und Art. 17 nimmt die Person auch daraus heraus (lib/crm/person-weitere.ts `archivTilgen`).
  // Getestet: tests/firma-archiv.test.ts (Sicherung vor dem ersten Schritt, 30 Tage, Art. 17), tests/datenschutz-art17-weitere.test.ts.
  { muster: 'kalender-sicherung', bezug: 'dritte', behandlung: 'ausgenommen', grund: 'Stand der täglichen Kalender-Sicherung (nur Dateinamen/Zahlen); die verschlüsselten Tagesdateien im Archiv enthalten Termine (−400 … +800 Tage) samt Teilnehmern, gehen nicht ins Nachtarchiv und laufen nach 14 Tagen ab — Löschung in Apple, danach spätestens nach 14 Tagen auch in der Kalender-Sicherung (Hetzner-Abbilder: 7 Tage).' },
  T('meetings', 'Meeting-Protokolle — bleiben, Name/Adresse getilgt.'),
  T('zoe-verlauf', 'Gespräche mit Manni — bleiben, die Person getilgt.', 'zoe-verlauf'),
  E('zoe-gedaechtnis', 'Fakten, die die Person nennen, raus.', 'zoe-gedaechtnis'),
  E('zoe-protokoll', 'Einträge, die die Person nennen, raus (seit 29.09. ohnehin nur Kennungen + Feldnamen).', 'zoe-arbeitslisten'),
  E('zoe-stapel', 'Vorschläge, die die Person nennen, raus (offene und entschiedene). Seit 18.12. nur noch Altbestand (gelesen, nicht mehr neu beschrieben) — neue Vorschläge liegen je Haushalt und Bereich in zoe-stapel--*--business|privat|unklar.', 'zoe-arbeitslisten'),
  // Freigabe-Stapel getrennt nach Haushalt und Bereich (18.12., Audit „Firma und Privat getrennt — auch in der Datenhaltung“; lib/manni/stapel-ablage.ts).
  mit(E('zoe-stapel--*--business', 'Freigabe-Stapel je Haushalt, Fach Business: Vorschläge von Manni, Heads und Läufen mit Bereich Business (offen und entschieden) — Vorschläge, die die Person nennen, raus.', 'zoe-arbeitslisten'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO (Nutzung der Software; Freigabe vor jeder Wirkung, Human-in-the-Loop)',
    art15: 'Kontakte: personAufzaehlen (Zeit, Werkzeug, Status, Titel); Konten: Konto-Export (eigene Vorschläge)',
    loeschfrist: 'Frist „zoe-arbeitslisten“ (90 Tage nach der Entscheidung, nur dauerhaft Festgehaltenes); offene nie; Konto löschen entfernt die eigenen',
  }),
  mit(E('zoe-stapel--*--privat', 'Freigabe-Stapel je Haushalt, Fach Privat: Vorschläge mit Bereich Privat (offen und entschieden) — Vorschläge, die die Person nennen, raus.', 'zoe-arbeitslisten'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Nutzung der Software durch den Haushalt; Freigabe vor jeder Wirkung)',
    art15: 'Kontakte: personAufzaehlen (Zeit, Werkzeug, Status, Titel); Konten: Konto-Export (eigene Vorschläge)',
    loeschfrist: 'Frist „zoe-arbeitslisten“ (90 Tage nach der Entscheidung, nur dauerhaft Festgehaltenes); offene nie; Konto löschen entfernt die eigenen',
  }),
  mit(E('zoe-stapel--*--unklar', 'Freigabe-Stapel je Haushalt, Klärfach: Vorschläge, deren Bereich Manni nicht sicher erkannt hat — bis „Bereich wählen“ sie nach --privat bzw. --business verschiebt (in der Sperre beider Fächer). Freigeben geht erst danach; Ablehnen jederzeit.', 'zoe-arbeitslisten'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO (Nutzung der Software; Freigabe vor jeder Wirkung)',
    art15: 'Kontakte: personAufzaehlen (Zeit, Werkzeug, Status, Titel); Konten: Konto-Export (eigene Vorschläge)',
    loeschfrist: 'Frist „zoe-arbeitslisten“ (90 Tage nach der Entscheidung — abgelehnte); offene nie; Konto löschen entfernt die eigenen',
  }),
  T('zoe-entscheidungen--*', 'Dauerhafte Entscheidungen — bleiben (Rechenschaft), Fingerabdruck → c#geloescht, Name getilgt.', 'zoe-entscheidungen'),
  T('zoe-auftraege', 'Warteschlange der Läufe — Aufträge/Ergebnisse getilgt.'),
  T('zoe-empfang', 'Begrüßungstext der Stunde — getilgt.'),
  // Weitere Manni-Bestände getrennt nach Haushalt und Bereich (18.12., lib/manni/ablagen.ts) — der Altbestand ohne Suffix wird nur noch gelesen.
  mit(E('zoe-gedaechtnis--*--business', 'Manni-Gedächtnis (Merksätze, Fakten, die die Person nennen, raus) je Haushalt, Fach Business.', 'zoe-gedaechtnis'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO (Nutzung der Software; sichtbar und jederzeit löschbar)',
    art15: 'Kontakte: personAufzaehlen; Konten: Konto-Export (eigener Raum)',
    loeschfrist: 'Frist „zoe-gedaechtnis“ (Monate seit dem Merken); Vergessen löscht den Text sofort; Konto löschen entfernt den eigenen Raum',
  }),
  mit(E('zoe-gedaechtnis--*--privat', 'Manni-Gedächtnis (Merksätze, Fakten, die die Person nennen, raus) je Haushalt, Fach Privat.', 'zoe-gedaechtnis'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO (Nutzung der Software; sichtbar und jederzeit löschbar)',
    art15: 'Kontakte: personAufzaehlen; Konten: Konto-Export (eigener Raum)',
    loeschfrist: 'Frist „zoe-gedaechtnis“ (Monate seit dem Merken); Vergessen löscht den Text sofort; Konto löschen entfernt den eigenen Raum',
  }),
  mit(E('zoe-gedaechtnis--*--neutral', 'Manni-Gedächtnis (Merksätze, Fakten, die die Person nennen, raus) je Haushalt, Fach neutral (Merksätze ohne Bereich — gelten in beiden Sichten).', 'zoe-gedaechtnis'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO (Nutzung der Software; sichtbar und jederzeit löschbar)',
    art15: 'Kontakte: personAufzaehlen; Konten: Konto-Export (eigener Raum)',
    loeschfrist: 'Frist „zoe-gedaechtnis“ (Monate seit dem Merken); Vergessen löscht den Text sofort; Konto löschen entfernt den eigenen Raum',
  }),
  mit(E('zoe-protokoll--*--business', 'Manni-Protokoll (nur Kennungen und Feldnamen; Einträge, die die Person nennen, raus) je Haushalt, Fach Business.', 'zoe-arbeitslisten'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. c/f i. V. m. Art. 5 Abs. 2 DSGVO (Nachweis, was Manni getan hat; Rücknahme)',
    art15: 'Kontakte: personAufzaehlen; Konten: Konto-Export (eigene Einträge)',
    loeschfrist: 'Frist „zoe-arbeitslisten“ (90 Tage, nur dauerhaft Festgehaltenes); Konto löschen entfernt die eigenen',
  }),
  mit(E('zoe-protokoll--*--privat', 'Manni-Protokoll (nur Kennungen und Feldnamen; Einträge, die die Person nennen, raus) je Haushalt, Fach Privat.', 'zoe-arbeitslisten'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. c/f i. V. m. Art. 5 Abs. 2 DSGVO (Nachweis, was Manni getan hat; Rücknahme)',
    art15: 'Kontakte: personAufzaehlen; Konten: Konto-Export (eigene Einträge)',
    loeschfrist: 'Frist „zoe-arbeitslisten“ (90 Tage, nur dauerhaft Festgehaltenes); Konto löschen entfernt die eigenen',
  }),
  mit(E('zoe-protokoll--*--unklar', 'Manni-Protokoll (nur Kennungen und Feldnamen; Einträge, die die Person nennen, raus) je Haushalt, Fach unklar (Werkzeug-Gruppen ohne festen Bereich).', 'zoe-arbeitslisten'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. c/f i. V. m. Art. 5 Abs. 2 DSGVO (Nachweis, was Manni getan hat; Rücknahme)',
    art15: 'Kontakte: personAufzaehlen; Konten: Konto-Export (eigene Einträge)',
    loeschfrist: 'Frist „zoe-arbeitslisten“ (90 Tage, nur dauerhaft Festgehaltenes); Konto löschen entfernt die eigenen',
  }),
  // Abläufe (18.12., Vision Control F1, lib/ablauf): geführte Abläufe je Haushalt und Bereich — nur Kennungen (Kontakt je Schritt), Zustände, kurze eigene Notizen.
  mit(T('ablaeufe--*--business', 'Geführte Abläufe (Vision Control) je Haushalt, Bereich Business: Schritte mit Zustand, Kennungen der Datensätze, kurze eigene Notizen — Kennung der Person getilgt.', 'zoe-arbeitslisten'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO (Nutzung der Software: geführte Arbeitsabläufe der Person)',
    art15: 'Kontakte: personAufzaehlen (Kennung in Schritten); Konten: Konto-Export (eigene Abläufe)',
    loeschfrist: 'Frist „zoe-arbeitslisten“ (90 Tage nach dem Ende; laufende nie); Konto löschen entfernt die eigenen',
  }),
  mit(T('ablaeufe--*--privat', 'Geführte Abläufe (Vision Control) je Haushalt, Bereich Privat: Schritte mit Zustand, Kennungen, kurze eigene Notizen — Kennung der Person getilgt.', 'zoe-arbeitslisten'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO (Nutzung der Software: geführte Abläufe der Person)',
    art15: 'Kontakte: personAufzaehlen (Kennung in Schritten); Konten: Konto-Export (eigene Abläufe)',
    loeschfrist: 'Frist „zoe-arbeitslisten“ (90 Tage nach dem Ende; laufende nie); Konto löschen entfernt die eigenen',
  }),
  mit(T('zoe-auftraege--*--business', 'Warteschlange der Läufe (Aufträge/Ergebnisse getilgt) je Haushalt, Fach Business.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO (Ausführung beauftragter Läufe)',
    art15: 'Konten: Konto-Export (eigene Aufträge, ohne Pacht)',
    loeschfrist: 'erledigte nach 7 Tagen (aufraeumen); Konto löschen tilgt die Person',
  }),
  mit(T('zoe-auftraege--*--privat', 'Warteschlange der Läufe (Aufträge/Ergebnisse getilgt) je Haushalt, Fach Privat.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO (Ausführung beauftragter Läufe)',
    art15: 'Konten: Konto-Export (eigene Aufträge, ohne Pacht)',
    loeschfrist: 'erledigte nach 7 Tagen (aufraeumen); Konto löschen tilgt die Person',
  }),
  mit(T('zoe-auftraege--*--unklar', 'Warteschlange der Läufe (Aufträge/Ergebnisse getilgt) je Haushalt, Fach unklar (Systemläufe beider Bereiche, z. B. Morgenlauf).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO (Ausführung beauftragter Läufe)',
    art15: 'Konten: Konto-Export (eigene Aufträge, ohne Pacht)',
    loeschfrist: 'erledigte nach 7 Tagen (aufraeumen); Konto löschen tilgt die Person',
  }),
  mit(T('zoe-empfang--*--business', 'Begrüßungstext der Stunde (getilgt) je Haushalt, Fach Business.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Begrüßung im Empfang)',
    art15: 'keine (nur Zwischenspeicher der laufenden Stunde)',
    loeschfrist: 'nur die laufende Stunde bleibt (jedes Schreiben verwirft ältere)',
  }),
  mit(T('zoe-empfang--*--privat', 'Begrüßungstext der Stunde (getilgt) je Haushalt, Fach Privat.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Begrüßung im Empfang)',
    art15: 'keine (nur Zwischenspeicher der laufenden Stunde)',
    loeschfrist: 'nur die laufende Stunde bleibt (jedes Schreiben verwirft ältere)',
  }),
  mit(T('zoe-empfang--*--beide', 'Begrüßungstext der Stunde (getilgt) je Haushalt, Fach beide (Begrüßung ohne Sicht).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Begrüßung im Empfang)',
    art15: 'keine (nur Zwischenspeicher der laufenden Stunde)',
    loeschfrist: 'nur die laufende Stunde bleibt (jedes Schreiben verwirft ältere)',
  }),
  T('aenderungsprotokoll--*', 'Änderungsprotokoll — bleibt (nur Feldnamen), Fingerabdruck der Person → c#geloescht. Seit 05.10. mit Hash-Kette und Siegel (lib/store/protokoll-kette.ts).', 'aenderungsprotokoll'),
  // Lese-Protokoll (05.10., lib/store/leseprotokoll.ts): wer Gesundheit/Erholung, Finanzen, Kontakt-/Firmenakten und das
  // Gesellschafts-Register gelesen hat — nur Metadaten, Kennungen als Fingerabdruck, mit Hash-Kette.
  mit(T('leseprotokoll--*', 'Lese-Protokoll je Haushalt und Monat — wer (Konto/Manni/System), wann, welcher Bereich, wessen Daten (Konto), Umfang und Kennungen nur als Fingerabdruck; nie Inhalte. Art. 17: Fingerabdruck der Person → c#geloescht, der Zugriff bleibt belegt.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. c i. V. m. Art. 5 Abs. 2 und Art. 32 Abs. 1 lit. b/d DSGVO (Nachweis- und Sicherheitspflicht: Zugriffe auf besonders schutzwürdige Daten nachvollziehbar)',
    art15: 'Konten: Einstellungen › Datenschutz › Nachweise (Inhaber) bzw. auf Anfrage beim Inhaber; Kontakte: Fingerabdrücke über die Auskunft auflösbar',
    loeschfrist: '12 Monate (ältere Monate leert die nächtliche Durchsicht, Vermerk mit Anzahl bleibt), in Sicherungen bis zu 12 Monate länger',
  }),
  T('agent-log', 'Agenten-Log — Titel/Texte getilgt (Art. 17 Kontakt); je Lauf optional `person` (wer ihn ausgelöst hat, 08.10.): gelesen nur eigene + Systemläufe, Konto löschen nimmt die Läufe der Person heraus.'),
  T('client-fehler', 'Fehlermeldungen der Oberfläche — getilgt, falls sie die Person nennen.'),
  T('meldungen--*', 'Glocke je Person — Texte getilgt.'),
  // ── Agenten-Bereich (08.10. spät, Paket 0 „Vertrag“; Namen: lib/agenten/typen.ts, AGENTEN_KONZEPT.md C4/C11) ──
  // Threads, Skills, Hintergrundaufgaben können Text Dritter tragen (Kontaktnamen, Mails, Web) → Art. 17 tilgt Nennungen (person-weitere.ts),
  // der Eintrag bleibt. Bestände je Person gehören zu Konto-Export/-Löschen (lib/datenschutz/konto-daten.ts PERSON_BESTAENDE).
  mit(T('agenten-faeden--*', 'Index der Threads je Person mit Manni, Heads und Mitarbeitern (seit E3, 09.10.: je Thread nur der Kopf — Titel, Agent, Status, Lauf-Fortschritt, Kosten, Zähler — und das Gedächtnis „Persönlich“; seit 10.10. die eigene Wahl des Chats unten „passender Head“/„immer Manni“, keine Inhalte; Altbestand: alle Threads ganz) — auch Business-Threads gehören der Person (Antwort 13); Nennungen Dritter getilgt, der Thread bleibt.', 'zoe-verlauf'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Nutzung der Software durch die Kontoperson); Daten Dritter darin Art. 6 Abs. 1 lit. f (eigene Arbeit organisieren); Gesundheitswerte nur über die Art.-9-Wege mit Einwilligung (b)',
    art15: 'die Person sieht ihre Threads im Agenten-Bereich; Konto › Meine Daten exportiert den Bestand; Kontakte: die Auskunft nennt Threads, die sie nennen',
    loeschfrist: 'Frist „zoe-verlauf“ (Vorgabe 12 Monate nach der letzten Nachricht, Stammdaten › Datenschutz): der tägliche Löschfristen-Lauf entfernt abgelaufene Threads und persönliche Merksätze je Person (laufende Threads bleiben bis zum Ende des Laufs; 09.10., Agenten-Datenschicht); vorher löscht die Person den Thread bzw. ihr Konto',
  }),
  // E3 (09.10., „Gesprächs-Ablage teilen“): je Thread eine Datei — der Index (oben) trägt nur Köpfe. Geschrieben nur in der Sperre des Index
  // (lib/agenten/faeden-ablage.ts); Art. 17 tilgt hier in derselben Sperre (person-weitere.ts `aussen`).
  mit(T('agenten-faden--*', 'EIN Thread je Datei (agenten-faden--<person>--<id>): Nachrichten, Berichte, Arbeitsstand (Bretter), Plan-Freigaben, Lauf-Fortschritt, Kosten — gehört der Person (auch Business-Threads, Antwort 13); Nennungen Dritter getilgt, der Thread bleibt.', 'zoe-verlauf'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Nutzung der Software durch die Kontoperson); Daten Dritter darin Art. 6 Abs. 1 lit. f (eigene Arbeit organisieren); Gesundheitswerte nur über die Art.-9-Wege mit Einwilligung (b)',
    art15: 'die Person sieht ihre Threads im Agenten-Bereich; Konto › Meine Daten exportiert jeden Thread; Kontakte: die Auskunft nennt Threads, die sie nennen',
    loeschfrist: 'Frist „zoe-verlauf“ wie der Index: fällt der Kopf aus dem Index (Löschfrist, Löschen, Konto löschen), geht die Datei samt Tagessicherungen; Dateien ohne Kopf räumt der Löschfristen-Lauf (09.10., E3)',
  }),
  mit(T('agenten-skills--*', 'Werkstatt der Heads je Haushalt (Business-Heads, Familie): Skills (Anleitung, Beispiele, Tests, Erfolgsquote), eigene Mitarbeiter, Gedächtnis (Merksätze) — wer angelegt/freigegeben hat (Speichername); Anleitungen können Dritte nennen → getilgt.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO — die Arbeitsweise der Agenten des Haushalts festhalten',
    art15: 'jedes Mitglied sieht die Skills der Heads, die es sehen darf (Agenten-Bereich); Konto › Meine Daten exportiert die eigenen Einträge (angelegt/freigegeben)',
    loeschfrist: 'solange der Skill bzw. Mitarbeiter besteht; beim Konto-Löschen wird der Speichername „[gelöscht]“ (Paket 3)',
  }),
  mit(T('agenten-skills-privat--*', 'Werkstatt der Privat-Heads je Person: Skills, eigene Mitarbeiter, Gedächtnis — nur die Person selbst sieht sie.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Nutzung der Software durch die Kontoperson); Gesundheitsbezug nur mit Einwilligung (b)',
    art15: 'die Person sieht und exportiert sie (Agenten-Bereich, Konto › Meine Daten)',
    loeschfrist: 'bis die Person sie bzw. ihr Konto löscht (Konto löschen entfernt den Bestand)',
  }),
  mit(T('agenten-plan--*', 'Geplante und wiederkehrende Hintergrundaufgaben je Person (Auftragstext, Zeitplan, Kostengrenze) — Nennungen Dritter getilgt.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Nutzung der Software durch die Kontoperson)',
    art15: 'die Person sieht ihre Aufgaben unter „Hintergrund“ im Agenten-Bereich; Konto › Meine Daten exportiert den Bestand',
    loeschfrist: 'bis die Person die Aufgabe bzw. ihr Konto löscht',
  }),
  mit(H('agenten-einstellung--*', 'Einstellungen der Heads je Haushalt: an/aus, Modell, Aufwand, Budget, Autonomie-Stufe, Not-Aus, zuständige Person (Speichername), Foto (Kennung eines Mediums), eigener Auftrag an den Head (Freitext, 09.10.) — dazu je Person der Abschnitt ihrer Privat-Heads (nur sie selbst liest ihn; der Auftrag an den Gesundheits-Head kann Gesundheitsangaben tragen: gespeichert nur mit Einwilligung (a), an die KI nur mit (b)).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO — Betrieb der Software im Haushalt; der Auftrag an einen Head mit Gesundheitsbezug Art. 9 Abs. 2 lit. a (Einwilligung (a) zum Speichern, (b) an die KI)',
    art15: 'jedes Mitglied sieht die Einstellungen der Heads, die es sehen darf (Privat-Heads nur die eigenen); der eigene Abschnitt (mit Aufträgen), selbst geschriebene Aufträge an Heads des Haushalts und der eigene Speichername (zuständig, Not-Aus) stehen im Konto-Export',
    loeschfrist: 'solange die Instanz läuft bzw. bis der Auftrag geleert wird; beim Konto-Löschen fällt der eigene Abschnitt weg (samt Aufträgen an Privat-Heads) und der Speichername wird „[gelöscht]“ (Paket 4b)',
    kategorie: ['art9'],
  }),
  // Wissen der Business-Heads im Brain (09.10., „Aus dem Brain übernehmen“; Kevin: „Firma und Privat liegen getrennt — auch in der Datenhaltung“):
  // NUR Business — je Business-Head Ordner/Notizen des Vaults (Pfade, keine Inhalte) und der Agenten-Ordner des Firmen-Brains.
  mit(H('agenten-wissen--*', 'Wissen der Business-Heads je Haushalt: Pfade von Ordnern/Notizen im Brain (keine Inhalte), Modus, wer zuletzt geändert hat (Speichername); dazu der Agenten-Ordner des Brains für „Aus dem Brain übernehmen“. Nur Business — Privat-Heads haben hier nie einen Eintrag.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO — Betrieb der Software im Haushalt (Arbeitsweise der Business-Agenten)',
    art15: 'jedes Mitglied sieht das Wissen der Business-Heads, die es sehen darf; selbst gesetzte Einträge (mit Zeit) stehen im Konto-Export',
    loeschfrist: 'solange die Instanz läuft bzw. bis das Wissen entfernt wird; beim Konto-Löschen wird der Speichername „[gelöscht]“',
  }),
  // Medien unterwegs (09.10., Paket 5 V1; Kevins Antworten Fragerunde Teil 2): Kataloge (Metadaten, Personen im Bild, Freigaben, Einwilligungen) —
  // die Dateien liegen NIE im Datenordner-Bestand, sondern verschlüsselt je Segment im Medienspeicher (Hetzner Object Storage, ohne Einrichtung
  // `<daten>/medien`, von der Nachtsicherung ausgenommen). Bilder können Personen zeigen (Recht am Bild); Gesichtserkennung gibt es nicht.
  mit(T('medien--*', 'Medien des Business je Haushalt: Alben, Bild/Video-Metadaten (wer, wann, Album, Personen im Bild als Kennung, Freigabe fürs Marketing mit Kanälen/bis-Datum, an welche Heads mit Auftrag) und Einwilligungen abgebildeter Personen (Wortlaut, Fassung, Unterschrift verschlüsselt im Medienspeicher, Widerruf nur anhängend). Art. 17: Kennung „[gelöscht]“ → Medium sofort gesperrt + Prüf-Aufgabe (lib/medien/pflege.ts); die Dateien selbst liegen verschlüsselt im Medienspeicher.', 'medien-papierkorb'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO (Dokumentation und Öffentlichkeitsarbeit des Business, KUG-Wertungen § 23); Porträts, nicht öffentliche Veranstaltungen, Minderjährige (Sorgeberechtigte) und Beschäftigte nur mit Einwilligung (Art. 6 Abs. 1 lit. a, Art. 7) — Freigabe nur per Klick eines Menschen, Vier-Augen bei erkennbaren Personen',
    art15: 'Mitglieder sehen die Business-Medien (Fotos & Videos); Konto › Meine Daten: die selbst aufgenommenen, abgebildeten und bewerteten Medien als Metadaten mit Download-Weg und die eigenen Einwilligungen (lib/medien/export.ts); Kontakte: die Auskunft nennt Medien, auf denen sie markiert sind, und ihre Einwilligungen (lib/medien/datenschutz.ts `medienAuskunft`)',
    loeschfrist: 'Papierkorb 30 Tage (Frist „medien-papierkorb“), dann samt Dateien endgültig; Rohmaterial mit erkennbaren Personen, das 12 Monate nicht freigegeben wurde → Prüf-Aufgabe (Frist „medien-roh“, nie automatisch gelöscht); Freigaben enden am bis-Datum (gesperrt + Aufgabe); Konto löschen: Medien bleiben, Stempel der Person „[gelöscht]“',
  }),
  mit(T('medien-privat--*', 'Private Medien je Person (Alben „nur ich“ oder „Haushalt“, Bild/Video-Metadaten) — „nur ich“ sieht nur die Person, „Haushalt“ nur volle Mitglieder; Bezüge auf Dritte getilgt.', 'medien-papierkorb'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Nutzung der Software durch die Kontoperson); Familienfotos im Haushalt überwiegend persönlich-familiär (Art. 2 Abs. 2 lit. c) — nie ins Marketing ohne Umzug nach Business mit neuer Prüfung',
    art15: 'die Person sieht und exportiert sie (Fotos & Videos, Konto › Meine Daten)',
    loeschfrist: 'Papierkorb 30 Tage; sonst bis die Person sie bzw. ihr Konto löscht (Konto löschen entfernt Bestand und Dateien — lib/medien/datenschutz.ts)',
  }),
  mit(K('medien-uploads', 'Offene Upload-Sitzungen der Instanz (lib/medien/upload-server.ts): Speichername, Kennung, Größe, Prüfsummen und Salze der Stücke, gewickelter Schlüssel, Angaben zum Medium (Name, Aufnahmezeit, Album) bis zum Abschluss — keine Inhalte (die Stücke liegen verschlüsselt im Medienspeicher).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Hochladen auf Wunsch der Person)',
    art15: 'die Person sieht ihre laufenden Uploads in Fotos & Videos (Warteschlange)',
    loeschfrist: '7 Tage (Frist „medien-upload“) bzw. mit dem Abschluss; Konto löschen entfernt die Sitzungen der Person',
  }),
  mit({ muster: 'medien', bezug: 'dritte', behandlung: 'ausgenommen', frist: 'medien-papierkorb', grund: 'Dateien der Medien (Ordner <daten>/medien bzw. Hetzner Object Storage): nur Chiffrat je Segment unter zufälligen Namen, Schlüssel je Medium im Katalog — kein Bestand, nicht durchsuchbar. Art. 17 wirkt über den Katalog (medien--*): Medium gesperrt + Prüfung; endgültig gelöscht werden Dateien nur zusammen mit dem Eintrag (Papierkorb, Konto löschen). Von der Nachtsicherung ausgenommen.' }, {
    rechtsgrundlage: 'wie medien--* bzw. medien-privat--*',
    art15: 'über den Katalog (Fotos & Videos; Auskunft nennt die Medien, auf denen eine Person markiert ist)',
    loeschfrist: 'mit dem Eintrag im Katalog (Papierkorb 30 Tage); Zuschnitte sind eigene Medien „abgeleitet von“; Ende der Instanz: das Löschen der Instanz nimmt die Objekte im Speicher bzw. den Ordner mit (der Probelauf zeigt Anzahl und Größe)',
  }),
  // ── Paket D-C (29.09.) ──
  T('absichten--*', 'Absichtsprotokoll (lib/store/absichten.ts) — andere Absichten getilgt; die eigene Art.-17-Absicht behält Name/Adressen bis zum letzten Schritt, beim Abschluss werden die Daten geleert (fertige nach 30 Tagen weg).'),
  // ── Kalender (29.09., K4) ──
  E('buchung--*', 'Buchungsseiten + Terminbuchungen (Name, E-Mail, Firma, Anliegen, Einwilligungs-Nachweis): Buchungen der Person raus (person-weitere.ts); nicht bestätigte/abgelehnte/abgesagte/abgelaufene nach der Frist, bestätigte die Frist nach dem Termin (Löschfristen-Lauf). Im CRM bleiben Anfrage und Aktivität.', 'buchungen'),
  // ── Innovations-Check der Website (24.10., lib/check/*) ──
  mit(E('check-sitzungen', 'Sitzungen des öffentlichen Innovations-Checks (je Instanz): Antworten (Klicks, Beleg- und Freitexte), freiwillige Kontaktdaten nach dem Kurzcheck (Vorname, E-Mail, Firma, Telefon, Newsletter-Wunsch, Fassung des Hinweises), Ergebnis-Stand, CRM-Verweis; Token nur als SHA-256. Art. 17: Sitzungen mit einer Adresse der Person raus (person-weitere.ts).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (vom Teilnehmer angefragte Auswertung, Bericht und Gespräch); Newsletter nur mit eigener Checkbox und Double-Opt-in; keine Antwort geht an ein KI-Modell (Beta, feste Texte)',
    art15: 'Kontakt-Auskunft (Art. 15) zählt die Sitzungen mit einer Adresse der Akte; der Haushalt sieht sie unter Markttraktion › Marketing › Innovations-Check',
    loeschfrist: 'ohne Kontaktdaten 30 Tage, mit Kontaktdaten 24 Monate nach der letzten Änderung (lib/check/fristen.ts, Morgenlauf); Art. 17 sofort; einzeln löschbar im Haushalt',
  }),
  H('check-einstellungen', 'Schalter des Innovations-Checks, Adresse der Buchungsseite und Speichername des Gastgebers (ein Konto der Instanz) — kein Bezug zu Dritten.'),
  // ── Newsletter-Anmeldung über die Website (30.10., lib/newsletter/*) ──
  mit(E('newsletter-anmeldungen', 'Anmeldungen zum Newsletter über die öffentliche Seite (je Instanz): E-Mail, Vorname (freiwillig), Wortlaut und Fassung der Einwilligung, Zeitpunkte (angemeldet, Bestätigungsmail, bestätigt), Rückläufer der Bestätigungsmail (Art + Tag, aus dem Brevo-Webhook), Übernahme ins CRM; Token nur als SHA-256 und nur bis zur Bestätigung. Art. 17: Zeilen mit einer Adresse der Person raus (person-weitere.ts).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. a DSGVO (Einwilligung per Double-Opt-in); die Zeile ist der Nachweis nach Art. 7 Abs. 1 (Wortlaut, Fassung, Zeitpunkte); gesperrte Adressen (Werbesperre, Sperrliste) nur zum Klären',
    art15: 'Kontakt-Auskunft (Art. 15) zählt die Anmeldungen mit einer Adresse der Akte; der Haushalt sieht sie maskiert unter Markttraktion › Marketing › Newsletter',
    loeschfrist: 'unbestätigt (auch gesperrt oder nicht übernommen) 30 Tage nach der letzten Änderung; bestätigte Nachweise, solange die Einwilligung am Kontakt besteht (danach trägt die Kartei den Nachweis) — Morgenlauf (lib/newsletter/server.ts); Art. 17 sofort; einzeln löschbar durch den Inhaber',
  }),
  // ── Warteliste der privaten Landingpage (28.11., lib/warteliste/*) ──
  mit(E('warteliste', 'Anfragen der Warteliste von der öffentlichen Landingpage einer privaten Instanz (/willkommen): Name(n), E-Mail, optional „Wer seid ihr?“, Kenntnisnahme des Datenschutzhinweises (Zeit + Fassung), angelegt/geändert. Eine Adresse = ein Eintrag. Art. 17: Zeilen mit einer Adresse oder dem Namen der Person raus (person-weitere.ts).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Anfrage der Person, vorvertragliche Maßnahme) — keine Einwilligung, kein Newsletter, keine Weitergabe',
    art15: 'der Inhaber sieht jeden Eintrag vollständig unter Einstellungen › Warteliste und gibt ihn auf Anfrage heraus; Art. 17 über den Löschlauf bzw. „Löschen“ dort',
    loeschfrist: '12 Monate nach der letzten Änderung — Morgenlauf (lib/warteliste/server.ts `wartelisteFristLauf`); früher auf Wunsch, einzeln löschbar durch den Inhaber',
  }),
  // ── Kontaktformular der Website (31.10., lib/kontaktformular/*) — der Eingang selbst liegt in der Kartei (Anfrage-Weg), kein eigener Bestand mit Personen ──
  H('kontaktformular-einstellungen', 'Schalter des Kontaktformulars der Website (an/aus, wer zuletzt umschaltete — Speichername eines Inhabers) — kein Bezug zu Dritten.'),
  // ── Bausteine bestellen (31.10., lib/bausteine/*) — Bestellungen der Website auf Rechnung ──
  // ── Website-Inhalte (31.10., lib/website/*) — nur Inhalte der Instanz (Angebote, Preise, FAQ, Texte, Verweise auf eigene Events und freigegebene Medien), keine Personen ──
  mit(H('website-inhalt', 'Inhalte der Website der Instanz (Markttraktion › Website): Angebote mit Preis und Produkt-Bezug, Überlagerung des Bausteine-Katalogs, Verweise auf eigene Events (Kennung, Anmeldelink — nie Gäste), FAQ, Fakten, Text-Bausteine, Verweise auf freigegebene Medien mit Alt-Text, Einstellungen (Bereiche, Buchungsseite), Zeitpunkt der letzten Änderung — keine Person (wer änderte, steht nur im Änderungsprotokoll), kein Bezug zu Dritten.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO — eigene Inhalte der Website pflegen und veröffentlichen',
    art15: 'entfällt — der Bestand trägt keine Personendaten (Änderungen nur im Änderungsprotokoll)',
    loeschfrist: 'solange die Instanz läuft; Einträge löscht ihr selbst',
  }),
  H('bausteine-einstellungen', 'Schalter des Bestellwegs der Bausteine, welche Business-Gesellschaft die Rechnung stellt (Kennung), Zahlungsziel, eigener Text der Bestellbedingungen, wer zuletzt änderte (Speichername eines Inhabers) — kein Bezug zu Dritten.'),
  mit(T('baustein-bestellungen', 'Bestellungen von Bausteinen über die Website (lib/bausteine/server.ts): Name, Firma, Rechnungsanschrift, USt-IdNr. (freiwillig), E-Mail, Telefon (freiwillig), bestellter Baustein mit Preis, Bestätigung „Unternehmer“ und Fassung + Zeitpunkt der Bestellbedingungen, Status (neu · geliefert · abgelehnt), Kennungen von Kontakt, Firma und Rechnung, wer freigab bzw. ablehnte, Versand-Vermerk (Postfach maskiert). Art. 17 (person-weitere.ts): nicht gelieferte Bestellungen fallen ganz weg; gelieferte (Rechnung gestellt) behalten die Rechnungsdaten, Telefon und Kartei-Bezug werden getilgt.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Vertrag auf Bestellung der Person); nach der Lieferung Art. 6 Abs. 1 lit. c (Aufbewahrung von Handelsbriefen und Buchungsbelegen, § 257 HGB, § 147 AO — die Rechnung selbst steht im Finanzplan)',
    art15: 'Kontakt-Auskunft (Art. 15) listet die Bestellungen der Person (Kennung oder Adresse, `bestellungenAuskunft`) samt Rechnungsnummer und Fassung der Bedingungen; der Haushalt sieht sie unter Markttraktion › Marketing › Anfragen › Bausteine',
    loeschfrist: 'abgelehnt 90 Tage nach der Entscheidung, geliefert 6 Jahre ab Ende des Lieferjahres (§ 257 Abs. 4 HGB) — rollend bei jeder neuen Bestellung (`nachFrist`); offene bleiben bis zur Entscheidung; Art. 17 sofort (gelieferte nur ohne Telefon und Kartei-Bezug)',
  }),
  // ── Website-Eingänge (02.11., Prüfung A, lib/oeffentlich/eingang*.ts) — die Eingangszeile VOR der Antwort (Unterlage, Newsletter) ──
  mit(E('website-eingang', 'Eingangszeilen der öffentlichen Website-Wege (je Instanz): Unterlage anfordern und Newsletter-Anmeldung — E-Mail, Vorname, Firma (freiwillig), Kennung der Unterlage, Newsletter-Wunsch, feste Kennungen der Anfrage im CRM, abgehakte Schritte (nur Wörter), Versuche, technischer Grund ohne Adresse. Die Daten nur, bis die Zeile verarbeitet ist (dann geleert). Art. 17: Zeilen, die die Person nennen, raus (person-weitere.ts).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (die Person fordert selbst eine Unterlage an) bzw. lit. a (Newsletter-Anmeldung, Double-Opt-in im eigenen Bestand) — die Zeile sichert nur, dass die Anforderung nicht verloren geht',
    art15: 'entfällt eigens — die Anforderung steht nach der Verarbeitung als Anfrage an der Akte bzw. als Anmeldung (dort die Auskunft); offene Zeilen stehen bis zur Entscheidung in Marketing › Anfragen (Art. 17 nimmt sie heraus)',
    loeschfrist: 'Daten mit der Verarbeitung geleert; fertige Zeilen (ohne Daten) nach 7 Tagen. Nie fertig gewordene seit 02.11. (R2-4) nicht mehr still nach 30 Tagen, sondern sichtbar in Marketing › Anfragen mit fester Aufgabe an die Marketing-Verantwortliche, bis jemand übernimmt oder verwirft (dann sofort geleert); Art. 17 sofort',
  }),
  H('newsletter-einstellungen', 'Schalter der Newsletter-Anmeldung, Absender-Postfach (Speichername eines Inhabers + Postfach-Kennung), Name, Einwilligungstext und Fassung, Adresse der Website, Abweichungen zum Verantwortlichen — kein Bezug zu Dritten.'),
  E('kennung-alias--*', 'Weiterleitung alter Kontakt-Kennungen (Kennungs-Umzug, lib/crm/kennung-alias.ts) — Zeilen der Person raus (aliasOhnePerson); ihre alten Kennungen bekommen vorher einen eigenen Grabstein.'),
  // ── Netzwerken (02.10., Erfassen) ──
  K('netzwerken-erfassungen--*', 'Journal der Netzwerken-Erfassungen (lib/crm/netzwerken-server.ts): nur Zufalls-Kennung, abgehakte Schrittnamen, Zeiten — bis zum Abschluss dazu die Kennung der Person bzw. des Termins, beim Abschluss geleert (nie fertig gewordene nach 60 Tagen weg); keine Namen, Adressen oder Texte. Fotos/Sprachnotizen liegen in `crm-dateien--*`, Teilnahme und Info in `crm`, Verlauf in `kontakte` — dort greift Art. 17.'),
  // Übergabe-Journal (03.10., netz-recht): Nachweis der Übermittlungen an Kunden nach dem Löschen eines Events (Art. 5 Abs. 2, 15, 19).
  // Gesellschafts-Register (04.10.): eigene Gesellschaften; Gesellschafter, Vertragsparteien und Beteiligungen können CRM-Kontakte/-Firmen
  // NUR per Kennung nennen — Art. 17 tilgt die Kennung der Person („[gelöscht]“), Cap-Table und Vertrag bleiben (eigene Geschäftsunterlagen).
  mit(T('gesellschaften--*', 'Gesellschafts-Register des Haushalts (lib/gesellschaften): Firmendaten, Nummernkreise, Steckbrief, Gesellschafter, Organe, Beschluss-Buch (seit 10.10.: Nummer, Gremium, Beteiligte und Abstimmung NUR als Kennung eines Gesellschafter-/Organ-Eintrags mit festgehaltenem Gewicht, Wirkung, Verweise, Änderungen), Fassungen von Gegenstand & Satzung (Historie, `von` = Speichername eines Kontos), Beteiligungen, Verträge, Vermerke endgültig gelöschter Gesellschaften/Verträge (`geloescht`: Kennung, Name/Titel, Tag, Datei-Kennungen — damit der Bezug der aufbewahrten Unterlagen lesbar bleibt) — Dritte nur als Kontakt-/Firmen-Kennung; deren Kennung wird getilgt (auch in Papierkorb/Archiv/Vermerken), der Eintrag bleibt.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. c DSGVO (Gesellschafterliste § 40 GmbHG, Aufbewahrung § 257 HGB / § 147 AO), lit. b (Verträge mit der Person), lit. f (Führung der eigenen Gesellschaften)',
    art15: 'Auskunft der Kontaktakte (GET /api/crm/datenschutz › gesellschaften: Gesellschafter, Organ, Vertragspartei, Beschluss-Beteiligung mit eigener Stimme — auch Papierkorb/Archiv, lib/gesellschaften/auskunft.ts)',
    loeschfrist: 'Papierkorb 30 Tage (Morgenlauf); sonst bis zur Löschung durch den Haushalt — Verträge/Beschlüsse als Geschäftsunterlagen 6 bzw. 10 Jahre (§ 257 HGB); Unterlagen in crm-dateien--* bleiben auch nach dem endgültigen Löschen einer Gesellschaft bzw. eines Vertrags (Aufbewahrungspflicht, Rückfrage mit Link „ansehen“)',
    kategorie: ['vertraulich'],
  }),
  // Unternehmen › Schild (10.10.): eigener Business-Bestand neben dem (gemischten) Register — nur Business-Gesellschaften, Personen nur als
  // Speichername eines Kontos des Haushalts (`von`, `verantwortlich`), keine Dritten, keine Passwörter.
  mit(H('unternehmen-schild--*', 'Unternehmen › Schild je Haushalt (lib/gesellschaften/schild): Profil der Business-Gesellschaften (Beschäftigte, Umsatz, Größenklasse, Tragfähigkeit), Pflichtdokumente (Status, Fassung, Ablauf, Datei-Kennungen der verschlüsselten Ablage), Vermerke „erledigt am“, Ereignisse, Risiko-Register mit Bewertungs-Verlauf, Marken, Domains (nie Zugangsdaten), Versicherungen, Entwürfe aus Vorlagen. Personen nur als Speichername eines Kontos des Haushalts.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. c DSGVO (Organisations- und Aufbewahrungspflichten der Gesellschaft, § 257 HGB / § 147 AO), lit. f (Führung und Risikofrüherkennung der eigenen Gesellschaften, § 1 StaRUG)',
    art15: 'die Personen des Haushalts sehen alles unter Unternehmen; „wer“ (Vermerk, Bewertung, Entwurf, verantwortlich) steht dort mit Namen',
    loeschfrist: 'Papierkorb 30 Tage (Morgenlauf); sonst bis zur Löschung durch den Haushalt — Belege in crm-dateien--* nach § 257 HGB; Konto löschen tilgt „wer“ („[gelöscht]“)',
    kategorie: ['vertraulich'],
  }),
  // Head of Recht (10.10., lib/recht): letzter Wochen-Check (Fristen, Ampeln, „was fehlt“ — aus Schild/Register gerechnet), vorbereitete Risikorunden,
  // Marken gegen Wiederholung, Checklisten-Riegel je Datei-Kennung, Kennungen erstellter Anwalts-Mappen. Keine Personen, keine Vertragstexte.
  mit(H('recht-check--*', 'Head of Recht je Haushalt (lib/recht): letzter Wochen-Check (Fristen, Pflichten-Ampel, was fehlt, Datenschutz-Zähler — nur Business-Gesellschaften), vorbereitete Risikorunden, Marken der Vorschläge, Riegel je Datei-Kennung der Vertrags-Checklisten, Datei-Kennungen erstellter Anwalts-Mappen. Keine Personen-Felder und keine Vertragstexte (die liegen verschlüsselt in der Ablage bzw. als Entwurf im Schild); Titel aus dem Schild (Risiken, Dokumente, Marken) stehen im Bericht, wie sie dort eingetragen sind.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. c DSGVO (Organisations- und Aufbewahrungspflichten der Gesellschaft), lit. f (Risikofrüherkennung der eigenen Gesellschaften, § 1 StaRUG) — keine Personen-Felder',
    art15: 'keine Personen-Felder — die Personen des Haushalts sehen den Check unter Unternehmen › Überblick (Titel wie im Schild)',
    loeschfrist: 'der Wochen-Check wird jede Woche ersetzt, Risikorunden je Quartal; Marken und Riegel rollend (höchstens 500); mit der Instanz gelöscht',
  }),
  // Gesundheits-Verlauf des Schilds (11.10., lib/gesellschaften/schild/verlauf.ts): je Tag Ton + vier Dimensionen je Business-Gesellschaft — nur Zahlen.
  K('unternehmen-verlauf--*', 'Gesundheits-Verlauf des Schilds je Haushalt (lib/gesellschaften/schild/verlauf.ts, Morgenlauf): je Tag Ton und vier ganze Prozentzahlen (Dokumente, Pflichten, Risiken, Schutz) je Business-Gesellschaft, nur deren Kennung — keine Personen, keine Titel; rollend 400 Tage, mit der Instanz gelöscht.'),
  // Formulare „Angebot anfordern“ (25.10., lib/crm/formulare-speicher.ts): Einstellungen, externe Links (Name/Adresse des Vertrieblers, Token nur als
  // Fingerabdruck), Eingänge (nur Kennungen von Kontakt/Firma/Deal/Angebot, Empfänger als Fingerabdruck + maskiert, Status, Gründe ohne Kundendaten).
  // Vertrieb › Verträge (01.11., lib/vertraege): Vorlagen (Wortlaut der Instanz, Felder, Prüfvermerk mit Speichername) und Verträge (Kennungen von
  // Kontakt/Firma/Deal/Mandat/Angebot, Werte der Felder, beim Fertigstellen festgeschriebener Absender, Vertragspartner und gefüllter Wortlaut).
  mit(H('vertrag-vorlagen--*', 'Vertragsvorlagen je Haushalt (lib/vertraege): Titel, Art, Fassung, Paragraphen mit Platzhaltern, eigene Felder, Vermerk „anwaltlich geprüft am“ (Speichername eines Kontos), eigene Arten. Keine Dritten.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO (eigene Vertragsmuster der Gesellschaften) — Personen nur als Speichername eines Kontos des Haushalts',
    art15: 'die Personen des Haushalts sehen die Vorlagen unter Unternehmen › Verträge › Vorlagen (mit „geprüft von“)',
    loeschfrist: 'bis die Vorlage gelöscht bzw. die Instanz aufgelöst wird; Konto löschen tilgt „von“',
    kategorie: ['vertraulich'],
  }),
  mit(T('vertraege--*', 'Verträge je Haushalt (lib/vertraege): Entwürfe und fertige Verträge mit Kennungen von Kontakt/Firma/Deal/Mandat/Angebot, Feldwerten, festgeschriebenem Absender, Vertragspartner (Name, Anschrift, Ansprechpartner) und gefülltem Wortlaut, Nummer, Prüfsumme, Datei-Kennungen. Art. 17: Entwürfe der Person fallen weg, fertige Verträge bleiben als Geschäftsunterlage (§ 257 HGB) mit gelöstem Personenbezug.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Vertrag bzw. Vertragsanbahnung), lit. c (Aufbewahrung § 257 HGB / § 147 AO)',
    art15: 'Auskunft der Kontaktakte (personAufzaehlen › vertraege: Nummer, Titel, Status — ohne PDF-Inhalt)',
    loeschfrist: 'Entwürfe bis zur Löschung durch den Haushalt bzw. Art. 17; fertige Verträge 6 bzw. 10 Jahre (§ 257 HGB), PDFs in crm-dateien--* als Beleg',
    kategorie: ['vertraulich'],
  }),
  // Follow-up-Regeln (19.12., lib/crm/followup-regel.ts): je Regel Kontakt-Kennung, Empfänger-Adresse, Absender-Postfach (Kennung), je Stufe Stichtag,
  // Betreff, Text und Fingerabdruck der Freigabe, Zustände; dazu der Schalter der Instanz und Tageszähler je Person.
  mit(E('followup-regeln--*', 'Follow-up-Regeln je Haushalt: zeitversetzte Nachfass-Mail an EINEN Kontakt mit vorab freigegebenem Text (Kennung und Adresse des Kontakts, Betreff/Text je Stufe mit Fingerabdruck der Freigabe, Stichtage, Zustände, wer freigegeben hat), Schalter „Automatische Follow-ups“ der Instanz, Tageszähler. Art. 17 eines Kontakts entfernt seine Regeln ganz (person-weitere.ts) — danach sendet nichts mehr.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Anbahnung/Durchführung eines Vertrags) bzw. lit. f (persönliche geschäftliche Korrespondenz); nie bei Werbesperre oder Art. 18; werbliche Inhalte nur mit Grundlage nach § 7 UWG',
    art15: 'Kontakte: die Regeln an der Person zählen in der Auskunft nach Art. 15 (weitere Speicher, person-weitere.ts; Verarbeitung vv-followup-regel); Konten: die eigenen Regeln im Konto-Export',
    loeschfrist: 'Laufende Regeln bis zum letzten Stichtag (höchstens 60 Tage); beendete 180 Tage als Nachweis, dann entfernt der tägliche Lauf sie (`regelnNachFrist`); Art. 17 und Konto-Löschen sofort',
  }),
  mit(T('angebot-formular--*', 'Formular „Angebot anfordern“: Einstellungen (Absender-Postfach als Kennung, Mail-Vorlage), externe Links (Name und optional Adresse des Vertrieblers, freigegebene Produkte, Ablauf, Fingerabdruck des Tokens), Eingänge (Kennungen von Kontakt/Firma/Deal/Angebot, Empfänger nur als Fingerabdruck und maskiert, Status, Leitplanken-Gründe, Versand-Vermerk). Art. 17 eines Kontakts tilgt seine Kennung am Eingang (person-weitere.ts), der Nachweis der Sendung bleibt.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Anbahnung eines Vertrags auf Anfrage des Kunden über den Vertrieb); für die Vertriebler-Angaben Art. 6 Abs. 1 lit. b/f (Zusammenarbeit im Vertrieb)',
    art15: 'Kontakte: die Eingänge der Person zählen in der Auskunft nach Art. 15 (weitere Speicher, person-weitere.ts); Vertriebler: unter Markttraktion › Formulare (Inhaber) — auf Anfrage über den Inhaber',
    loeschfrist: 'Eingänge 24 Monate (rollend beim Schreiben und im Löschfristen-Lauf, `EINGANG_FRIST_MONATE`); Links bis der Inhaber sie entfernt; die Angebote selbst als Geschäftsunterlage im CRM (§ 257 HGB)',
  }),
  // Kampagne „Homepage“ (30.10., lib/funde): Betriebe aus OpenStreetMap bzw. von Hand (Name, Adresse, Branche, Website, geschäftliche Mail/Telefon,
  // Bewertung, Vorschau-Texte, Mail-Entwurf), Einstellungen (Absender-Kennung, Gebiete), bekannte OSM-Kennungen. Bei Einzelunternehmen personenbezogen.
  mit(E('kampagne-funde--*', 'Homepage-Funde: Betriebe aus öffentlichen Quellen (OpenStreetMap, von Hand) mit Bewertung der Website, Vorschau-Texten und Mail-Entwurf; Token der öffentlichen Vorschau nur als Fingerabdruck. Art. 17 entfernt die Funde der Person (Mail, Name, Kennung), die OSM-Kennung bleibt als „bekannt“.', 'kampagne-funde'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO (Direktwerbung gegenüber Betrieben, ErwG 47; Interessenabwägung dokumentiert) — die Ansprache selbst nur nach Freigabe; Mail/Anruf ohne Einwilligung nur auf eigenes Risiko des Inhabers (§ 7 UWG)',
    art15: 'Funde der Person zählen in der Auskunft (weitere Speicher, person-weitere.ts); nach der Übernahme stehen die Angaben in der Kartei (Herkunft „Recherche“, Art.-14-Uhr)',
    loeschfrist: 'Nicht übernommen: Vorgabe 21 Tage (höchstens 30, Art. 14 Abs. 3 lit. a), übernommen: 60 Tage (Gültigkeit der Vorschau) — Morgenlauf-Schritt „kampagne-funde“',
  }),
  // Kampagnen-Motor (31.10., lib/crm/kampagnen-motor.ts): Mail-Stapel + Druckliste je Ziel (Empfänger-Adresse, Name, Ort, Betreff, Text des Entwurfs),
  // Freigabe (wer, wann, Postfach-Kennung, ggf. „eigenes Risiko“), Versand-Kennungen (Message-/Thread-ID), Rückfluss-Art; Zähler der Tagesgrenze,
  // Fingerabdrücke unzustellbarer Adressen, Stand der Willkommensstrecke je Kontakt (nur Kennung + Stufen); Einstellungen der Instanz.
  mit(E('kampagnen-post--*', 'Kampagnen-Motor: Mail-Entwürfe und Druckliste je Ziel einer Kampagne (Adresse, Name, Ort, Betreff, Text), Freigabe und Versand-Kennungen; unzustellbare Adressen nur als Fingerabdruck. Art. 17 entfernt die Einträge der Person (Kennung, Adresse, Name) und ihren Stand der Willkommensstrecke.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO (Direktwerbung, ErwG 47) bzw. lit. a (Einwilligung — Willkommensstrecke); versendet wird nur nach Freigabe je Stapel, mit Abmeldelink (Art. 21) und Art.-14-Hinweis bei Fremddaten; Kanal-Ampel rot nur im Playbook „eigenes Risiko“ des Inhabers (§ 7 UWG)',
    art15: 'Einträge der Person zählen in der Auskunft (weitere Speicher, person-weitere.ts); gesendete Mails stehen zusätzlich als Aktivität (Betreff) in der Akte',
    loeschfrist: 'Gesendet, verworfen, gesperrt, unzustellbar oder gedruckt: 12 Monate nach der letzten Änderung (Motor-Lauf `postAufraeumen`); Entwürfe, solange die Kampagne läuft',
  }),
  K('prozesse-motor-lauf', 'Herzschlag des Lauf-Motors der Prozesse (R2-2 Fund 4, 02.11., lib/prozesse/lauf-server.ts `prozesseImTakt`): Zeit des letzten Takts, Fehler in Folge, Fehler je Ereignis bzw. Lauf, wegen Alter übersprungene Ereignisse je Tag, Zahlen des Takts und ein Fingerabdruck des Stands von Kartei/CRM — nur Zeiten und Zähler, keine Personen, keine Inhalte. HOI-Befund „Prozess-Motor“.'),
  K('lead-mql-stand', 'Letzter Blick „Lead wird MQL“ (R2-2 Fund 7, 02.11., lib/ereignisse/quellen.ts `mqlBlick`): nur nicht umkehrbare Fingerabdrücke der Lead-Kennungen, die MQL sind, und die Zeit — damit ein Neustart keinen Wechsel verschluckt. Keine Kennungen, Namen oder Inhalte.'),
  K('kampagnen-motor-lauf', 'Herzschlag des Kampagnen-Motors (B-Prüfung, 02.11., lib/crm/kampagnen-motor.ts `motorImTakt`): Zeit des letzten Laufs und je Teil der letzte gute Lauf bzw. die Fehler in Folge — nur Zeiten und Zähler, keine Personen, keine Inhalte. HOI-Befund „Kampagnen-Motor“.'),
  T('uebergabe-journal--*', 'Übergaben an Kunden (lib/crm/uebergabe-journal.ts): Event, Empfänger, Tag, Anzahl, Dateiname, Kennungen der Personen — keine Namen/Mails/Inhalte. Die Kennung der gelöschten Person wird getilgt, der Nachweis bleibt; 36 Monate, dann weg (Löschfristen-Lauf).', 'uebergabe-protokolle'),
  K('events-geloescht', 'Kennungen gelöschter Events + Tag der Löschung, 90 Tage (lib/crm/events-geloescht.ts, Praxis-Prüfung M2): verhindert, dass eine wartende Erfassung ein bewusst gelöschtes Event neu anlegt. Nur Kennung und Tag — kein Titel, keine Personen; räumt sich beim Schreiben selbst auf.'),
  // Netzwerken — BROWSER-Speicher (kein Bestand, vom Wächter nicht gescannt, hier der Vollständigkeit halber, 03.10.):
  //   IndexedDB `make-os-netzwerken` (Speicher `warteschlange`) = die Offline-Warteschlange der Erfassungen (lib/netzwerken/warteschlange.ts).
  //   Sie trägt bis zum erfolgreichen Senden den GANZEN Körper der Erfassung — Daten Dritter (Name, Firma, Mail, Telefon, Foto der
  //   Visitenkarte als Base64, Sprachnotiz). Seit dem 03.10. (netz-recht) liegt dieser Körper dort NUR VERSCHLÜSSELT: AES-GCM mit einem NICHT
  //   exportierbaren WebCrypto-Schlüssel, der selbst in IndexedDB (Speicher `schluessel`) steckt — wer die Datenbank kopiert, hat ohne den Browser
  //   nichts; ohne WebCrypto (kein sicherer Kontext) geht die Erfassung in den Arbeitsspeicher, nie unverschlüsselt auf die Platte. Je Erfassung
  //   wird sie gelöscht, sobald der Server sie gespeichert hat (Art. 5 Abs. 1 lit. e: kein Vorrat); ab 14 Tagen warnt die Oberfläche („senden oder
  //   verwerfen“), nach 30 Tagen wird sie AUTOMATISCH verworfen (mit Anzeige); der Server nimmt Zeitpunkte nur bis 14 Tage zurück
  //   (`ERFASSUNG_ALTER_TAGE`). ABMELDEN räumt: warten noch Erfassungen, fragt es zuerst, ob gesendet werden soll; „trotzdem abmelden“ LÖSCHT
  //   sie samt Datenbank und Schlüssel vom Gerät (klare Warnung) — nur die Erfassung einer anderen Person auf demselben Gerät bleibt für sie
  //   liegen. Fällt IndexedDB aus (privates Fenster, Speicher voll), liegt die Erfassung nur im Arbeitsspeicher der Seite (`ausfallsicher`) und
  //   verschwindet beim Schließen — die Oberfläche sagt dann „Bitte Seite offen lassen, bis gesendet“. Auf der Server-Seite gilt für das, was
  //   ankommt, `crm`/`crm-dateien--*` (oben) und Art. 17 wie für jede Person der Kartei.
  //   localStorage `make-os-netzwerken-*` hält nur Merker (Event-Wahl, „wer bin ich“, Zähler, Hinweis „nach 30 Tagen verworfen“ mit Name/Datum der
  //   verworfenen Erfassung) — die Merker räumt das Abmelden; `make-karten-cache` ist das Offline-Abbild der EIGENEN Visitenkarten.
  // ── Haushalt / Geschäft: bewusst ausgenommen ──
  mit({ muster: 'finanzplan', bezug: 'dritte', behandlung: 'ausgenommen', grund: 'Rechnungen/Buchungen — Aufbewahrungspflicht § 147 AO / § 257 HGB (Kundenname auf der Rechnung bleibt). Seit 08.10. tragen Rechnungen mit PDF eine Momentaufnahme des Empfängers (Name, Anschrift, USt-IdNr., Referenz) und optional die Kontakt-Kennung; das PDF liegt als Beleg in crm-dateien--* (fester Bezug, nicht löschbar).' }, {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Vertrag mit dem Kunden) und lit. c i. V. m. § 14 UStG, § 147 AO, § 257 HGB (Rechnungspflicht, Aufbewahrung)',
    art15: 'Rechnungen an eine Person (Kontakt-Kennung) nennt die Auskunft (`personAufzaehlen` › rechnungen); sonst Finanzen › Rechnungen & Zahlungen bzw. Kontakt › Umsatz',
    loeschfrist: '10 Jahre ab Ende des Jahres der Rechnung (§ 147 AO); Art. 17 löscht in dieser Zeit nicht (Art. 17 Abs. 3 lit. b) — Entwürfe ohne Nummer löscht der Haushalt selbst',
  }),
  mit(K('rechnungswesen', 'Nummernkreise der Rechnungen (je Gesellschaft und Jahr die zuletzt vergebene laufende Nummer), die Mahnstufen-Tage und seit 29.10. der Kreislauf (Stellschraube und Merker „Rechnungen vorbereiten“ je Mandat und Monat, automatisch angelegte Mandate je Angebot) — nur Kennungen, keine Personen.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. c DSGVO i. V. m. § 14 Abs. 4 Nr. 4 UStG (fortlaufende Nummer) — enthält keine personenbezogenen Daten',
    art15: 'keine Personendaten',
    loeschfrist: 'solange Rechnungen gestellt werden (Zähler je Jahr)',
  }),
  { muster: 'finanzen-plan--*', bezug: 'dritte', behandlung: 'ausgenommen', grund: 'Finanzplan des Haushalts — Rechnungen: Aufbewahrungspflicht § 147 AO / § 257 HGB.' },
  { muster: 'liquiplan', bezug: 'dritte', behandlung: 'ausgenommen', grund: 'Planposten/Zahlungen — Geschäftsunterlage, Aufbewahrungspflicht § 147 AO.' },
  { muster: 'buchungen', bezug: 'dritte', behandlung: 'ausgenommen', grund: 'Buchungen — Aufbewahrungspflicht § 147 AO / § 257 HGB.' },
  { muster: 'finance', bezug: 'dritte', behandlung: 'ausgenommen', grund: 'Controlling-Zahlen, Rechnungen — Aufbewahrungspflicht § 147 AO.' },
  { muster: 'grundlage', bezug: 'dritte', behandlung: 'ausgenommen', grund: 'Finanz-Export aus dem früheren Finanz-Dashboard (Original, nur gelesen) — Buchführung, Aufbewahrungspflicht.' },
  K('business-abschluesse', 'Monatszahlen der Gesellschaften — keine Personen.'),
  // Daten-Assistenten (09.10., B9 a/c): Lauf-Protokolle für „Rückgängig“ — nur Kennungen, Fingerabdrücke, Gesellschaft, Monate und Zahlen der
  // Gesellschaften (alte/neue Werte der eingefügten Felder); keine Namen, keine Personen (wer eingefügt hat, steht im Abschluss bzw. Änderungsprotokoll).
  K('abschluss-laeufe', 'Lauf-Protokoll der aus Excel/BWA eingefügten Monatsabschlüsse (Rückgängig): Gesellschaft, Monate, alte/neue Zahlen — keine Personen.'),
  K('mandate-tabelle-laeufe', 'Lauf-Protokoll der aus einer Tabelle eingefügten Mandate (Rückgängig): Kennungen, Fingerabdrücke, alte Zahlenwerte — keine Namen, keine Personen.'),
  // 0-Punkt (05.10.): Eröffnung je Gesellschaft — offene Posten tragen Namen von Kunden/Gläubigern (wie Rechnungen im Finanzplan).
  mit({ muster: 'business-eroeffnung', bezug: 'dritte', behandlung: 'ausgenommen', grund: 'Eröffnung (0-Punkt) der Gesellschaften: Stichtag, Kontostand, offene Forderungen/Verbindlichkeiten mit Namen von Kunden/Gläubigern — Buchführung, Aufbewahrungspflicht § 147 AO / § 257 HGB; Historie bleibt (Rückgängig markiert nur).' }, {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. c DSGVO i. V. m. § 147 AO / § 257 HGB (Buchführung); Art. 6 Abs. 1 lit. b für Kunden/Lieferanten',
    art15: 'Auskunft über den Inhaber (Finanzen › Business › Überblick › 0-Punkt zeigt jede Zeile mit Namen)',
    loeschfrist: 'Ablauf der Aufbewahrungsfrist (10 Jahre nach Ende des Geschäftsjahres)',
  }),
  // Familie & Partnerschaft (29.09., K2 — Name dynamisch `familie--<haushalt>`, der Scanner sieht ihn nicht; hier trotzdem
  // eingetragen): „Unsere Menschen“ tragen Name und Geburtstag Dritter — persönlich-familiär (Art. 2 Abs. 2 lit. c DSGVO),
  // gepflegt nur vom Haushalt, nie im CRM, nie in einem Agentenpaket außer dem eigenen Manni-Kontext. Eine verknüpfte
  // CRM-Person (`kontaktId`) verliert bei Art. 17 nur die Verknüpfung (Kennung zeigt ins Leere, der Kalender zeigt dann
  // allein den Familien-Eintrag).
  // Angaben 29.11. (Go-live privat): Art. 15 über `familieVonPerson`, Art. 17 über `familieOhnePerson` (lib/familie/ohne-person.ts).
  mit(H('familie--*', 'Familie des Haushalts (Paar, Rituale, Menschen mit Geburtstag) — eigene Daten des Haushalts.'), {
    rechtsgrundlage: 'Art. 2 Abs. 2 lit. c DSGVO (persönlich-familiär); im Übrigen Art. 6 Abs. 1 lit. b (Nutzung der eigenen App); Stress-Checks soweit Angaben zur Gesundheit Art. 9 Abs. 2 lit. a (Einwilligung der Person)',
    art15: 'Konto-Export (eigene Einträge, eigenes Profil, eigene Reflexionen, Träume, Ziele und Stress-Checks — `familieVonPerson`); beide sehen das Gemeinsame in Familie & Partnerschaft, „nur ich“ nur die Anlegerin',
    loeschfrist: 'solange der Haushalt die Familie nutzt; beim Konto-Löschen bleiben gemeinsame Einträge ohne Namen, „nur ich“-Einträge, ungeteilte Reflexionen und das Profil der Person fallen weg (`familieOhnePerson`)',
  }),
  // Maki spielt mit uns (28.11.): Spielrunden des Paares („Wie gut kennst du mich?“ mit Wahl und Tipp je Person, Mutprobe der Woche mit
  // Häkchen je Person, Date-Glücksrad) — keine Dritten, keine Gesundheit; die Wahl der anderen Person sieht man erst nach dem eigenen Eintrag.
  mit(H('maki-spiele--*', 'Spiele des Paares je Haushalt (Antworten, Tipps, Mutproben, Rad) — eigene Daten des Haushalts.'), {
    rechtsgrundlage: 'Art. 2 Abs. 2 lit. c DSGVO (persönlich-familiär); im Übrigen Art. 6 Abs. 1 lit. b (Nutzung der eigenen App)',
    art15: 'Konto-Export (eigene Antworten und erledigte Mutproben); beide sehen die Spiele in Familie › Maki spielt',
    loeschfrist: 'solange der Haushalt die Spiele nutzt; beim Konto-Löschen fallen die Einträge der Person weg',
  }),
  // Wochen-Check zu zweit (28.11.): je Woche und Person Selbsteinschätzung Gesundheit · Sport · Routinen · Beziehung (1–5), Wunsch, Dank —
  // Gesundheit/Sport sind Angaben zur Gesundheit (Art. 9): gespeichert nur mit Einwilligung (a), an die andere Person nur, wenn geteilt.
  mit(H('wochen-check--*', 'Wochen-Check des Paares je Haushalt (Einschätzung je Bereich, Wunsch, Dank) — eigene Daten des Haushalts.'), {
    rechtsgrundlage: 'Art. 2 Abs. 2 lit. c DSGVO (persönlich-familiär); Gesundheit/Sport Art. 9 Abs. 2 lit. a (Einwilligung der Person)',
    art15: 'Konto-Export (eigene Einträge); beide sehen den Wochen-Check auf Heute',
    loeschfrist: 'solange der Haushalt den Check nutzt; beim Konto-Löschen fallen die Einträge der Person weg',
    kategorie: ['art9'],
  }),
  // Monats-Check-up zu zweit (28.11., paar-rhythmus): je Monat und Person Antworten auf vier feste Fragen (gut, Dank, Wunsch, Thema).
  mit(H('monats-check--*', 'Monats-Check-up des Paares je Haushalt (Antworten auf vier feste Fragen) — eigene Daten des Haushalts.'), {
    rechtsgrundlage: 'Art. 2 Abs. 2 lit. c DSGVO (persönlich-familiär)',
    art15: 'Konto-Export (eigene Antworten); beide sehen den Check-up in Familie › Wir zwei',
    loeschfrist: 'solange der Haushalt den Check-up nutzt; beim Konto-Löschen fallen die Antworten der Person weg',
  }),
  // Gespräche zu zweit (29.11., Etappe B der privaten App): Antwort-Schritte auf Tagesfrage/gute Nachricht, Tiefe der Fragen, Tageswahl,
  // Stressphasen (eigener Tipp, keine Gesundheitswerte), Wochengespräch (Fortschritt, Vorhaben), Konflikt-Reflexion (geteilt oder nur für sich).
  // Nie an die KI, nie an Dritte; Glocke ohne Inhalt; ungeteilte Phasen/Reflexionen sieht nur, wer sie schrieb (serverseitig).
  mit(H('paar-gespraeche--*', 'Gespräche des Paares je Haushalt (Antworten auf Antworten, Fragen-Tiefe, Stressphasen, Wochengespräch, Reflexionen) — eigene Daten des Haushalts.'), {
    rechtsgrundlage: 'Art. 2 Abs. 2 lit. c DSGVO (persönlich-familiär); im Übrigen Art. 6 Abs. 1 lit. b (Nutzung der eigenen App)',
    art15: 'Konto-Export (eigene Antworten, Phasen, Wochen-Einträge, Reflexionen); beide sehen die Gespräche in „Wir“',
    loeschfrist: 'solange der Haushalt die Gespräche nutzt; eigene Einträge löschen jederzeit, beim Konto-Löschen fallen die Einträge der Person weg',
    kategorie: ['vertraulich'],
  }),
  // Raum „Reden“ (30.11., KOMMUNIKATION_PLAN.md): Gesprächsregeln, Redezeit, Gesprächs-Anfragen, Pausen (Stopp-Knopf), moderierte Runden,
  // Vereinbarungen. Kein Ton, keine Mitschrift; nie an die KI (außer später die Abschrift einer Runde mit Zustimmung beider); Glocke ohne Inhalt.
  mit(H('paar-reden--*', 'Raum „Reden“ des Paares je Haushalt (Regeln, Redezeit, Anfragen, Pausen, Runden, Vereinbarungen) — eigene Daten des Haushalts.'), {
    rechtsgrundlage: 'Art. 2 Abs. 2 lit. c DSGVO (persönlich-familiär); im Übrigen Art. 6 Abs. 1 lit. b (Nutzung der eigenen App)',
    art15: 'Konto-Export (`redenVonPerson`: Regeln, Anfragen, Pausen, Runden, Vereinbarungen der Person); beide sehen sie im Raum „Reden“',
    loeschfrist: 'solange der Haushalt die Funktion nutzt; Anfragen und Vereinbarungen löschen beide jederzeit; beim Konto-Löschen fallen Anfragen, Pausen und Runden der Person weg (`redenOhnePerson`)',
    kategorie: ['vertraulich'],
  }),
  mit(H('paar-reden-abschrift--*', 'Raum „Reden“ › „Maki hört zu“ (30.11.): Abschrift einer laufenden Runde (auf dem Server erkannt, Ton sofort gelöscht) — nur bis Maki die Vorschläge gemacht hat.'), {
    rechtsgrundlage: 'Art. 2 Abs. 2 lit. c DSGVO (persönlich-familiär); Einwilligung BEIDER je Runde (auch § 201 StGB), jederzeit widerrufbar — dann sofort gelöscht',
    art15: 'nicht im Export — niemand liest die Abschrift in der App nach; sie lebt höchstens 6 Stunden',
    loeschfrist: 'sofort nach Makis Vorschlägen, beim Ende/Abbruch der Runde, beim Zurückziehen der Zustimmung, spätestens 6 Stunden nach dem ersten Stück; beim Konto-Löschen ganz',
    kategorie: ['vertraulich'],
  }),
  // Ziele & Zukunft (29.11., Private App Etappe C — lib/familie/zukunft.ts): Zielkarten, Traumkarten (Visionboard), Grenzkarte Geschäft &
  // Familie, „Woher wir kommen“, Briefe an uns. Persönliche Ziele und Traum-Entwürfe sieht nur die Anlegerin (serverseitig, `zukunftFuerPerson`).
  mit(H('paar-zukunft--*', 'Ziele & Zukunft des Paares je Haushalt (Zielkarten, Traumkarten mit Foto-Verweis, Grenzkarte, Zeitleiste, versiegelte Briefe) — eigene Daten des Haushalts.'), {
    rechtsgrundlage: 'Art. 2 Abs. 2 lit. c DSGVO (persönlich-familiär); im Übrigen Art. 6 Abs. 1 lit. b (Nutzung der eigenen App)',
    art15: 'Konto-Export (eigene Karten ganz, an gemeinsamen die eigenen Zeilen, Zeitleiste, mitgeschriebene Briefe — versiegelte ohne Text bis zum Datum, `zukunftVonPerson`); beide sehen das Gemeinsame unter Wir › Ziele & Zukunft',
    loeschfrist: 'solange der Haushalt die Funktion nutzt; beim Konto-Löschen fallen persönliche Ziele, Traum-Entwürfe und die eigenen Fotos weg, Gemeinsames bleibt ohne Namen (`zukunftOhnePerson`)',
  }),
  mit({ muster: 'traumkarten-bilder', bezug: 'haushalt', behandlung: 'ausgenommen', grund: 'Fotos der Traumkarten (<daten>/traumkarten-bilder, verschlüsselt über die Bild-Ablage, Name tb-<uuid>.jpg|png|webp) — kein Bestand; zugeordnet NUR über `paar-zukunft--<haushalt>` (Karte → Foto, `bild.von` = wer es hochgeladen hat).' }, {
    rechtsgrundlage: 'wie paar-zukunft--*: Art. 2 Abs. 2 lit. c DSGVO (persönlich-familiär)',
    art15: 'über die Karte: jedes Foto lädt, wer die Karte sieht; der Konto-Export nennt die eigenen Fotos (Download über die Karte)',
    loeschfrist: 'mit der Karte bzw. beim Entfernen des Fotos; beim Konto-Löschen fallen die selbst hochgeladenen Fotos weg',
  }),
  // Familienrunde (29.11., Etappe C, Rang 13): Highlight + Wunsch je Person am Tisch (auch Kinder, Vorname/Spitzname frei) — eigener Bestand,
  // nie in Paarfragen, Index oder KI; keine Zähler.
  mit(H('familienrunde--*', 'Familienrunde je Haushalt (Datum, wer am Tisch saß, Highlight und Wunsch, Notiz) — eigene Daten des Haushalts, auch Angaben der Kinder.'), {
    rechtsgrundlage: 'Art. 2 Abs. 2 lit. c DSGVO (persönlich-familiär)',
    art15: 'Konto-Export (selbst mitgeschriebene Runden); beide Eltern sehen die Runden unter Wir › Ziele & Zukunft › Familienrunde',
    loeschfrist: 'solange der Haushalt die Runde nutzt; jede Runde jederzeit entfernbar; beim Konto-Löschen bleiben die Runden, „mitgeschrieben von“ wird leer',
  }),
  // Chat zu zweit (28.11., private Instanz): Textnachrichten zwischen den Personen eines Haushalts — Kopf + je Monat ein Bestand.
  // Nie an die KI, nie an Dritte, Glocke/Telegram ohne Inhalt.
  mit(H('paar-chat--*', 'Chat zu zweit je Haushalt (Nachrichten, gelesen-bis) — eigene Daten des Haushalts.'), {
    rechtsgrundlage: 'Art. 2 Abs. 2 lit. c DSGVO (persönlich-familiär)',
    art15: 'Konto-Export (eigene Nachrichten); beide sehen den Chat in der App',
    loeschfrist: 'solange der Haushalt den Chat nutzt; eigene Nachrichten entfernen jederzeit, beim Konto-Löschen fallen die Nachrichten der Person weg',
    kategorie: ['vertraulich'],
  }),
  // Sparziele zu zweit (28.11., private Instanz): gemeinsame Sparziele des Paares (Titel, Zielbetrag, bisher gespart, bis wann, Rate) —
  // private Haushaltsfinanzen, nie im Business, ohne Score/Index/Head of Finance; am Ziel steht nur der Speichername der anlegenden Person.
  mit(H('sparziele--*', 'Sparziele des Haushalts (Titel, Zielbetrag, bisher, bis wann, Rate) — eigene Daten des Haushalts.'), {
    rechtsgrundlage: 'Art. 2 Abs. 2 lit. c DSGVO (persönlich-familiär); im Übrigen Art. 6 Abs. 1 lit. b (Nutzung der eigenen App)',
    art15: 'Konto-Export (selbst angelegte Ziele); beide sehen die Sparziele in Finanzen › Privat › Überblick',
    loeschfrist: 'solange der Haushalt die Ziele führt (Löschen jederzeit); beim Konto-Löschen bleiben die Ziele, der Speichername wird „[gelöscht]“',
  }),
  // „Euer Start“ (28.11., private Instanz): nur Zeitpunkte des geführten Paar-Einstiegs (Rituale gewählt, Karte ausgeblendet) — keine Person, kein Inhalt.
  mit(H('paar-start--*', 'Start zu zweit je Haushalt (nur zwei Zeitpunkte: Rituale gewählt, Karte ausgeblendet) — keine Personen, keine Inhalte.'), {
    rechtsgrundlage: 'Art. 2 Abs. 2 lit. c DSGVO (persönlich-familiär); im Übrigen Art. 6 Abs. 1 lit. b (Nutzung der eigenen App)',
    art15: 'enthält keine Angaben zu einer Person (nur Zeitpunkte des Haushalts)',
    loeschfrist: 'solange der Haushalt besteht; enthält nichts, was beim Konto-Löschen wegfallen müsste',
  }),
  // Netzwerken (02.10., Paket B): die EIGENEN Visitenkarten je Person — Name, Rolle, Firma, Erreichbarkeit, die die Person
  // selbst eintippt und freiwillig weitergibt (QR/vCard). Keine Daten Dritter. Art. 15: Auskunft über das Konto, die Person
  // sieht und exportiert alles selbst (Netzwerken › Meine Visitenkarte, „vCard teilen“). Art. 17: jedes Profil einzeln
  // löschbar (löscht im Bestand, kein Zweitspeicher); beim Entfernen des Kontos fällt der ganze Bestand `visitenkarten--<person>`
  // mit. Im Browser liegt nur ein Offline-Abbild (localStorage `make-karten-cache`) — das Abmelden räumt es weg. Das
  // Änderungsprotokoll nennt Kennung + Feldnamen, nie Werte.
  H('visitenkarten--*', 'Eigene Visitenkarten je Person (Netzwerken) — eigene Daten der Person, nie Dritte; Art. 17 = Profil löschen bzw. Konto entfernen.'),
  // Angaben 29.11. (Go-live privat): die Konto-Profile (Bedarf, Unverträgliches, Ziel) sind Art.-9-nah — wie die Gesundheits-Bestände.
  mit(H('ernaehrung', 'Eigene Daten des Haushalts (Essen, Einkauf); Fotos zu Gerichten liegen seit 05.10. verschlüsselt unter bilder-gerichte/ (lib/store/bild-ablage.ts).'), {
    rechtsgrundlage: 'Einkauf, Plan, Gerichte: Art. 2 Abs. 2 lit. c DSGVO (persönlich-familiär) bzw. Art. 6 Abs. 1 lit. b; Konto-Profile (Bedarf, Unverträgliches, Ziel): Art. 9 Abs. 2 lit. a — Einwilligung der Person, an die KI nur mit Einwilligung (b)',
    art15: 'Konto-Export (das eigene Konto-Profil, `ernaehrungVonPerson`); Konto-Profile sieht nur die Person selbst, außer sie teilt ihre Gesundheit',
    loeschfrist: 'solange der Haushalt den Bereich nutzt; beim Konto-Löschen fällt das eigene Profil weg (`ernaehrungOhnePerson`), Einkauf/Plan/Gerichte bleiben',
    kategorie: ['art9'],
  }),
  H('ernaehrung-vorschlag', 'Essens-Vorschlag des Haushalts.'),
  // Seit 29.09. (K2) findet der Wächter auch Namen aus Konstanten, Namens-Funktionen und speicherFuer() — diese
  // Bestände standen schon im Code, fehlten aber hier:
  H('zeit', 'Zeit & Fokus (Erstkonto) — eigene Messung des Haushalts.'),
  H('zeit--*', 'Zeit & Fokus je Person — eigene Messung des Haushalts.'),
  H('fokus-laufend--*', 'Laufender Fokus-Block je Person.'),
  H('wochenplan--*', 'Alter Wochenplan je Person (bis 29.09., K5) — nur noch Archiv; liest allein die Übernahme in den Kalender.'),
  H('wochenplan-uebernahme', 'Stand der Übernahme alter Wochenplan-Blöcke in den Kalender (K5): nur Block-Kennung → Termin-UID, keine Titel.'),
  K('zulieferer-uebernahme', 'Stand der einmaligen Übernahme der Apple-Erinnerungen als Aufgaben (08.10., Lücke 10, lib/zulieferer/server.ts): nur Zeitpunkte und Zahlen (wann bestätigt, wie viele neu/schon da, wann der Spiegel gelöscht wurde) — keine Titel, keine Namen, keine Person; die Aufgaben selbst liegen in `tasks`.'),
  mit(H('sport', 'Sport (Erstkonto) — eigene Gesundheitsdaten.'), GESUNDHEIT),
  mit(H('sport--*', 'Sport je Person — eigene Gesundheitsdaten.'), GESUNDHEIT),
  mit(H('vitals', 'Körperwerte (Erstkonto, Whoop) — eigene Gesundheitsdaten.'), GESUNDHEIT),
  // Kapazität (04.10.) liest daraus NUR den Ø-Recovery-Wert, NUR mit eigener Einwilligung der Person und wenn sie mit allen Konten teilt, und nur als
  // Team-Faktor (lib/kapazitaet/server.ts); nie in Business-Index, Manni oder Protokolle (`ohneGesundheit`, Test kapazitaet-route).
  mit(H('vitals--*', 'Körperwerte je Person — eigene Gesundheitsdaten.'), GESUNDHEIT),
  // 10.10. (Inventur Trennung): der Name entsteht über speicherFuer('gesundheit-index', person) — der Scanner sah ihn nicht.
  mit(H('gesundheit-index', 'Gesundheits-Index (Erstkonto) — Verlauf und Schwellen aus eigenen Gesundheitswerten.'), GESUNDHEIT),
  mit(H('gesundheit-index--*', 'Gesundheits-Index je Person — Verlauf und Schwellen aus eigenen Gesundheitswerten.'), GESUNDHEIT),
  // Die zwei Scores (21.10.): der Privat-Score je Person — ein Schnappschuss am Tag (Index, Säulen, Kennzahl-Werte, Ampeln) und eigene Schwellen.
  // Er trägt den eigenen Gesundheits-Index als Säule (Art. 9) — darum wie die Gesundheit; nur die Person selbst sieht ihn (GET /api/scores).
  mit(H('privat-score--*', 'Privat-Score je Person (Zahlen je Tag: Gesundheits-Index, Privat-Index, Planung, Pflege-Rhythmus) — nur die Person selbst, auch bei „Teilen“ nie andere Konten.'), {
    ...GESUNDHEIT,
    art15: 'nur die Person selbst sieht ihren Privat-Score (Heute, /os/score); Konto › Meine Daten exportiert den Bestand — auch bei „Teilen“ nie andere Konten',
    loeschfrist: 'rollend 400 Tage (ältere Tage fallen beim Schreiben heraus); Konto löschen entfernt den Bestand samt Tageskopien',
  }),
  mit(H('haut', 'Symptom-Tagebuch (Erstkonto; Modul je Person, 09.10.) — eigene Gesundheitsdaten.'), GESUNDHEIT),
  mit(H('haut--*', 'Symptom-Tagebuch je Person (Modul) — eigene Gesundheitsdaten.'), GESUNDHEIT),
  // Körper-Profil (08.10. abends, Fragebogen Teil 3): Leitsatz, Beschwerden, Hebel, Stufenplan, Zusammenhänge, Anzeige-Einstellungen —
  // NUR die Person selbst (auch bei „Teilen“ nicht), an die KI nur über eigenerGesundheitsKontext mit Einwilligung (b).
  mit(H('gesundheit-koerper', 'Körper-Profil (Erstkonto) — eigene Gesundheitsdaten, nur die Person selbst.'), KOERPER),
  mit(H('gesundheit-koerper--*', 'Körper-Profil je Person — eigene Gesundheitsdaten, nur die Person selbst.'), KOERPER),
  // Erholung je Person (10.10., lib/gesundheit/erholung*.ts): eigene Programme, erledigte Einheiten, Behandlungsserien (Termin-Verweise nur als
  // Kennung, Unterlagen nur als `gu-…`), Erholungs-Ziele, Fokus-Satz, Pausen-Einstellung — IMMER mit Suffix. Andere Konten nur bei „Teilen“ (lesen,
  // ohne Unterlagen-/Termin-Verweise), an die KI nur mit Einwilligung (b) über gatherBrain.
  mit(H('erholung--*', 'Erholung je Person (Programme, Einheiten, Behandlungsserien, Erholungs-Ziele, Fokus-Satz, Pausen) — eigene Gesundheitsdaten (Art. 9).'), {
    ...GESUNDHEIT,
    art15: 'die Person sieht, pflegt und exportiert ihre Erholung selbst (Gesundheit › Erholung, Konto › Meine Daten); andere Konten nur lesend bei „Teilen“ (ohne Unterlagen- und Kalender-Verweise)',
  }),
  // Gesundheits-Unterlagen (09.10., lib/gesundheit/unterlagen*.ts): Metadaten je Person, Dateien verschlüsselt im Ordner `gesundheit-unterlagen`.
  mit(H('gesundheit-unterlagen--*', 'Gesundheits-Unterlagen je Person (Metadaten: Name, Art, Größe, Zeitpunkt, Prüfsumme, eigene Notiz) — die Dateien (Arztbrief, Laborwerte, Trainingsplan; können Ärztinnen/Ärzte nennen) liegen verschlüsselt in <daten>/gesundheit-unterlagen. Nur die Person selbst, auch bei „Teilen“ nie andere Konten; der Text geht nur an IHREN Gesundheits-Head und nur mit Einwilligung (b).'), {
    ...KOERPER,
    art15: 'nur die Person selbst sieht, lädt herunter und löscht ihre Unterlagen (Gesundheit › Unterlagen, Agenten › Gesundheit › Info); Konto › Meine Daten exportiert die Liste, die Dateien einzeln über den Download',
    loeschfrist: 'bis die Person sie löscht bzw. ihr Konto entfernt wird (dann samt Dateien); nach Widerruf von (a) kommt nichts Neues hinzu, nach Widerruf von (b) liest kein Agent sie mehr',
  }),
  mit({ muster: 'gesundheit-unterlagen', bezug: 'haushalt', behandlung: 'ausgenommen', grund: 'Dateien der Gesundheits-Unterlagen (<daten>/gesundheit-unterlagen, verschlüsselt wie die Dateiablage, Name gu-<uuid>.bin) — kein Bestand; Verweis und Art. 15/17 über gesundheit-unterlagen--<person>.' }, {
    ...KOERPER,
    art15: 'über die Metadaten (gesundheit-unterlagen--<person>) — Download nur durch die Person selbst',
    loeschfrist: 'mit dem Eintrag (Löschen der Unterlage bzw. Konto löschen entfernt die Datei)',
  }),
  // Zähler „Sauber geblieben“ (Modul `serie`, 09.10.): Gesundheitsdaten wie das Symptom-Tagebuch (Schreiben nur mit Einwilligung (a)).
  mit(H('streak', 'Zähler „Sauber geblieben“ (Erstkonto; Modul je Person) — eigene Gesundheitsdaten.'), GESUNDHEIT),
  mit(H('streak--*', 'Zähler „Sauber geblieben“ je Person (Modul) — eigene Gesundheitsdaten.'), GESUNDHEIT),
  mit(H('health-log--*', 'Gesundheits-Log je Person — eigene Gesundheitsdaten.'), GESUNDHEIT),
  // Routinen 2 (10.10., lib/planung/routinen-person.ts): je Person Zähler je Tag und Routine („5 von 8 Gläsern“), die eigene Einstellung
  // „Erinnerungen aufs Handy“, der Riegel gesendeter Erinnerungen (nur die letzten Tage) und die Kennungen der Kalender-Blöcke, die MAKE OS für
  // ihre Routinen angelegt hat — IMMER mit Suffix. Zähler von Gesundheits-Routinen sind Gesundheitsdaten (wie der Gesundheits-Log).
  mit(H('routinen-person--*', 'Routinen je Person: Zähler je Tag (z. B. Gläser Wasser), Einstellung „Erinnerung aufs Handy“, Riegel der Erinnerungen, Kennungen eigener Routinen-Blöcke im Kalender — eigene Gesundheitsdaten (Art. 9).'), {
    ...GESUNDHEIT,
    art15: 'die Person sieht ihre Zähler in Gesundheit › Heute, Planung › Routinen und auf Heute; Konto › Meine Daten exportiert den Bestand; andere Konten sehen die Zähler nur bei „Teilen“',
  }),
  // Journal (09.10.): trägt jetzt auch den Tages-Check „wie im WHOOP-Journal“ (Alkohol, Koffein spät … — Gesundheitsdaten) — seitdem mit den
  // Angaben für Gesundheitsdaten (die Route nahm schon vorher Einwilligung (a) und das Teilen-Tor).
  mit(H('journal--*', 'Journal je Person — Abendfragen, Stimmung/Energie/Anspannung und Tages-Check (Frage → ja/nein); eigene Gesundheitsdaten.'), GESUNDHEIT),
  // Gesundheit im Alltag (09.10., lib/gesundheit/alltag.ts): Einstellungen der Schlaf-Hilfe (Aufstehzeit heute/Ziel, Schrittweite, Schlafziel,
  // Erinnerung), gewählte Check-Fragen, Orientierung an/aus, welche eigenen Routinen aus einer Ergänzungs-Vorlage stammen; Riegel der
  // Abend-Erinnerung. NUR die Person selbst (auch bei „Teilen“ nie andere Konten).
  mit(H('gesundheit-alltag', 'Gesundheit im Alltag (Erstkonto): Einstellungen der Schlaf-Hilfe, des Tages-Checks und der Essens-Orientierung — nur die Person selbst.'), {
    ...KOERPER,
    art15: 'nur die Person selbst sieht und ändert ihre Einstellungen (Gesundheit › Schlaf-Hilfe, Tages-Check, Essen & Trinken); Konto › Meine Daten exportiert sie',
  }),
  mit(H('gesundheit-alltag--*', 'Gesundheit im Alltag je Person: Einstellungen der Schlaf-Hilfe, des Tages-Checks und der Essens-Orientierung — nur die Person selbst.'), {
    ...KOERPER,
    art15: 'nur die Person selbst sieht und ändert ihre Einstellungen (Gesundheit › Schlaf-Hilfe, Tages-Check, Essen & Trinken); Konto › Meine Daten exportiert sie',
  }),
  H('steuern', 'Eigene Steuern des Haushalts (Einstellungen, Vorauszahlungen).'),
  H('haushalt-*--*', 'Haushaltsfinanzen (Konten, Buchungen, Rechnungen) — eigene Daten des Haushalts.'),
  // Konten-Register (08.10.): EIN Ort für Konten und Kontostände (Gesellschaften, privat, gemeinsam) — Name, Art, Bank, IBAN (nur maskiert ausgeliefert),
  // Stände mit Datum und „erfasst von“. Keine Dritten. Konto löschen: Konten bleiben (Daten des Haushalts), die Personen-Kennung wird „[gelöscht]“.
  mit(H('konten--*', 'Konten-Register je Haushalt (Konten der Gesellschaften, private und gemeinsame Konten, Kontostände mit Datum) — eigene Daten des Haushalts; IBAN verschlüsselt im Bestand, nach außen nur maskiert.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO — die eigenen Finanzen des Haushalts führen; für die Konten der Gesellschaften zusätzlich lit. c i. V. m. § 147 AO / § 257 HGB (Buchführung)',
    art15: 'jede berechtigte Person sieht die Konten unter Finanzen › Privat › Konten & Buchungen bzw. Business › Liquidität; Konto › Meine Daten exportiert die eigenen Konten (IBAN maskiert)',
    loeschfrist: 'solange der Haushalt das Konto führt; Stände werden nie gelöscht, nur zurückgenommen (Nachweis); Konto löschen tilgt die Personen-Kennung',
    kategorie: ['vertraulich'],
  }),
  // Kontoauszug einlesen (09.10., B9 d): je Lauf NUR Kennungen der angelegten Buchungen + Fingerabdrücke, Zahlen, Zeitraum und wer eingelesen hat —
  // nie Namen der Gegenseite, Verwendungszwecke oder IBANs (die stehen in den Buchungen selbst; die Datei wird nie gespeichert).
  mit(H('kontoauszug-laeufe--*', 'Lauf-Protokoll der eingelesenen Kontoauszüge je Haushalt (für „Rückgängig“): Kennungen, Fingerabdrücke, Zahlen, Zeitraum, Speichername der Person — keine Daten Dritter.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO — die eigenen Finanzen des Haushalts führen und Übernahmen nachvollziehbar zurücknehmen können; für Gesellschafts-Konten zusätzlich lit. c i. V. m. § 147 AO (Buchführung)',
    art15: 'die Person sieht die Läufe am Konto (Konten › Kontoauszug einlesen › Verlauf); Konto › Meine Daten exportiert die selbst ausgelösten',
    loeschfrist: 'abgeschlossene Läufe 400 Tage (danach kein Rückgängig mehr, die Buchungen bleiben); Konto löschen tilgt den Speichernamen („[gelöscht]“)',
    kategorie: ['vertraulich'],
  }),
  // Buchhaltung (02.11.): Regeln „Empfänger/Zweck → Kategorie“ je Gesellschaft + eigene Kategorien des Haushalts. Das Muster ist ein Teiltext aus der
  // Gegenseite bzw. dem Verwendungszweck (kann einen Firmen- oder Personennamen enthalten); kein Personen-Feld, wer geändert hat steht nur im Änderungsprotokoll.
  mit(H('buchungs-regeln--*', 'Buchungs-Regeln je Haushalt: Muster (Teiltext der Gegenseite/des Verwendungszwecks), Kategorie, Gesellschaft, Notiz — eigene Arbeitsregeln der Buchhaltung.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. c DSGVO i. V. m. § 238 HGB / § 147 AO (Buchführung der Gesellschaften) und lit. f (eigene Finanzen ordnen)',
    art15: 'Muster mit dem Namen einer Person findet die Auskunft nicht automatisch — die Regel steht unter Finanzen › Buchungen › Regeln (bearbeiten/löschen)',
    loeschfrist: 'solange die Regel gebraucht wird; Löschen der Regel entfernt sie sofort (die Buchungen behalten ihre Kategorie)',
    kategorie: ['vertraulich'],
  }),
  mit(H('buchungs-regeln-privat--*', 'Private Buchungs-Regeln je Haushalt (getrennt vom Business-Bestand): Muster (Teiltext der Gegenseite/des Verwendungszwecks), Kategorie, Gesellschaft, Notiz — eigene Arbeitsregeln der Buchhaltung.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. c DSGVO i. V. m. § 238 HGB / § 147 AO (Buchführung der Gesellschaften) und lit. f (eigene Finanzen ordnen)',
    art15: 'Muster mit dem Namen einer Person findet die Auskunft nicht automatisch — die Regel steht unter Finanzen › Buchungen › Regeln (bearbeiten/löschen)',
    loeschfrist: 'solange die Regel gebraucht wird; Löschen der Regel entfernt sie sofort (die Buchungen behalten ihre Kategorie)',
    kategorie: ['vertraulich'],
  }),
  H('haushalt-umzug--*', 'Umzugs-Kopie der Haushaltsfinanzen — eigene Daten des Haushalts.'),
  H('telegram', 'Telegram-Verknüpfung der Personen des Haushalts (Chat-Kennungen).'),
  // Betroffenenrechte v2 (05.10.): mit Frist und Angaben — 12 Monate (FRIST_MONATE, lib/zugang/anmeldungen.ts), nicht mehr „300 Einträge“.
  mit(H('anmeldungen', 'Anmeldungen der Konten (Zeit, Art, ok, gekürzte Netzadresse; bei Änderungen der Anmelde-Adressen die betroffene Adresse nur maskiert; seit 05.10. auch Datenexport, Konto löschen, Instanz-Export) — mit Hash-Kette (rollend).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO (Schutz der Konten vor Missbrauch) i. V. m. Art. 32 Abs. 1 lit. b, Art. 5 Abs. 2',
    art15: 'Konto › Meine Daten (Export `protokolle.anmeldungen`, GET /api/konto/daten); die letzten Anmeldungen zeigt Konto › Name & Passwort',
    loeschfrist: '12 Monate (rollend bei jedem neuen Eintrag, Notbremse 50 000); Konto gelöscht: die Einträge bleiben als Nachweis, die Kennung der Person wird „[gelöscht]“',
  }),
  H('content-entwuerfe', 'Eigene Marketing-Entwürfe (Manni) — Themen und Texte des Haushalts, keine Kartei-Daten.'),
  H('delegation-runde', 'Delegations-Vorschläge an Personen des Haushalts (Aufgaben-Titel).'),
  { muster: 'anfragen-ergebnis', bezug: 'dritte', behandlung: 'ausgenommen', grund: 'Idempotenz-Ablage (lib/store/anfragen.ts): Antworten höchstens 24 h, danach automatisch weg — kein eigener Löschlauf nötig.' },
  mit(H('gesundheit-takt', 'Eigene Gesundheitsdaten des Haushalts.'), GESUNDHEIT),
  // Je Person seit 08.10. spät (Datenschutz vor dem Upload): Altbestand ohne Suffix nur beim Inhaber (lib/manni/raum.ts `eigenerSpeicher`).
  mit(H('gesundheitszeit', 'Gesundheits-Zeit (Schalter an/aus, nur Uhrzeiten) — Altbestand ohne Suffix, gehört dem Inhaber.'), GESUNDHEIT),
  mit(H('gesundheitszeit--*', 'Gesundheits-Zeit je Person (Schalter an/aus, nur Uhrzeiten) — liest und schaltet nur die Person selbst.'), GESUNDHEIT),
  mit(H('health-log', 'Eigene Gesundheitsdaten des Haushalts.'), GESUNDHEIT),
  mit(H('journal', 'Journal (Erstkonto) — Abendfragen, Stimmung/Energie/Anspannung und Tages-Check; eigene Gesundheitsdaten.'), GESUNDHEIT),
  H('routinen', 'Eigene Routinen des Haushalts.'),
  H('ziele', 'Eigene Ziele/Fokus des Haushalts.'),
  H('ziele-eigen', 'Persönliche Ziele der ersten Person (Altname ohne Suffix) — eigene Planung, keine Dritten (gelesen u. a. von den Lichtfäden).'),
  H('ziele-eigen--*', 'Persönliche Ziele je Person — eigene Planung, keine Dritten.'),
  // Nordstern je Haushalt (08.10. abends, Fragebogen Teil 3): ein Freitext, den die Mitglieder selbst pflegen (Planung › Jahr) — kein
  // Personen-FELD (wer geändert hat, steht nur im Änderungsprotokoll), keine Dritten; der Text selbst kann aber Vornamen der Mitglieder
  // nennen. Konto löschen tilgt im Freitext nicht automatisch. Dazu die Marken der früheren einmaligen
  // Übernahme des Altbestands (nur Tage; das Übernahme-Modul ist seit 23.11. entfernt).
  mit(H('nordstern--*', 'Nordstern des Haushalts — gemeinsames Ziel, von den Mitgliedern selbst gepflegt; Freitext ohne Personen-Feld (kann Vornamen der Mitglieder nennen), keine Dritten.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO — Nutzung der Planung durch die Mitglieder des Haushalts',
    art15: 'alle Konten des Haushalts sehen ihn unter Planung › Jahr (Business-Konten lesend); als Freitext kann er Vornamen der Mitglieder nennen',
    loeschfrist: 'bis der Haushalt ihn leert bzw. die Instanz gelöscht wird; Art. 17 (Konto löschen) tilgt im Freitext nicht automatisch — einen Namen darin entfernen die übrigen Mitglieder unter Planung › Jahr (Text bearbeiten)',
  }),
  // Fokus je Bereich (09.10., Kevin: „Firma und Privat müssen immer getrennt liegen — auch von den Daten“): Unser Fokus je Haushalt getrennt
  // nach Privat und Business, Mein Fokus je Person (Privat und Business getrennt) — Freitext der Mitglieder, keine Dritten (lib/planung/fokus.ts).
  mit(H('fokus-privat--*', 'Unser Fokus · Privat je Haushalt — ein Satz je Horizont, von den Mitgliedern selbst gepflegt; Freitext ohne Personen-Feld, keine Dritten.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO — Nutzung der Planung durch die Mitglieder des Haushalts',
    art15: 'die vollen Mitglieder des Haushalts sehen ihn auf der Fokus-Seite (Knopf oben rechts) und auf Heute (Privat)',
    loeschfrist: 'bis der Haushalt ihn leert bzw. die Instanz gelöscht wird; Konto löschen tilgt im Freitext nicht automatisch — die übrigen Mitglieder ändern ihn auf der Fokus-Seite (Knopf oben rechts)',
  }),
  mit(H('fokus-business--*', 'Unser Fokus · Business je Haushalt und Gesellschaft — ein Satz je Horizont; Freitext ohne Personen-Feld, keine Dritten.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO — Planung der Gesellschaften durch die Mitglieder des Haushalts',
    art15: 'alle Konten des Haushalts sehen ihn auf der Fokus-Seite (Business) und auf Heute (Business-Konten lesend)',
    loeschfrist: 'bis der Haushalt ihn leert bzw. die Instanz gelöscht wird',
  }),
  mit(H('fokus-eigen--*', 'Mein Fokus · Privat je Person — eigene Sätze je Horizont, einzelne mit den anderen Mitgliedern geteilt (`geteilt`); keine Dritten.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO — die Person plant für sich selbst',
    art15: 'Konto-Export (PERSON_BESTAENDE); sichtbar nur der Person selbst und, je Satz geteilt, den anderen vollen Mitgliedern des Haushalts',
    loeschfrist: 'mit dem Konto (Konto löschen entfernt den Bestand)',
  }),
  mit(H('fokus-eigen-business--*', 'Mein Fokus · Business je Person — eigene Sätze je Horizont, einzelne geteilt (`geteilt`); keine Dritten.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO / § 26 BDSG — die Person plant ihre Arbeit selbst',
    art15: 'Konto-Export (PERSON_BESTAENDE); sichtbar nur der Person selbst und, je Satz geteilt, den anderen vollen Mitgliedern des Haushalts',
    loeschfrist: 'mit dem Konto (Konto löschen entfernt den Bestand)',
  }),
  // Fokus-Steuerung (10.10., Entscheidung: „Prio und Fokus geben wir im Fokus-Bereich … Zeit — Privat wie Business einzeln“): Themen je Haushalt
  // getrennt nach Privat und Business, Soll-Zeit je Person getrennt nach Privat und Business — nur Themen-Namen, Gewichte, Stunden (lib/fokus/steuerung.ts).
  mit(H('fokus-steuerung-privat--*', 'Prioritäten · Privat je Haushalt — Themen (Name, Rang, Gewicht, Zeit-Quellen), von den Mitgliedern gepflegt; keine Dritten, kein Personen-Feld.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO — Planung des Haushalts durch seine Mitglieder',
    art15: 'die vollen Mitglieder des Haushalts sehen sie unter Fokus › Prioritäten (Privat)',
    loeschfrist: 'bis der Haushalt sie ändert bzw. die Instanz gelöscht wird',
  }),
  mit(H('fokus-steuerung-business--*', 'Prioritäten · Business je Haushalt — Themen (Name, Rang, Gewicht, Zeit-Quellen, je Business-Gesellschaft); keine Dritten, kein Personen-Feld.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO — Planung der Gesellschaften durch die Mitglieder des Haushalts',
    art15: 'alle Konten des Haushalts sehen sie unter Fokus › Prioritäten (Business), Konten „nur Business“ lesend',
    loeschfrist: 'bis der Haushalt sie ändert bzw. die Instanz gelöscht wird',
  }),
  mit(H('fokus-soll-privat--*', 'Soll-Zeit · Privat je Person — Stunden je Woche und Thema (nur Zahlen, Kennung des Themas); sieht nur die Person selbst.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO — die Person plant ihre Zeit selbst',
    art15: 'Konto-Export (PERSON_BESTAENDE); sichtbar nur der Person selbst (Fokus › Zeit)',
    loeschfrist: 'mit dem Konto (Konto löschen entfernt den Bestand)',
  }),
  mit(H('fokus-soll-business--*', 'Soll-Zeit · Business je Person — Stunden je Woche und Thema (nur Zahlen, Kennung des Themas); sieht nur die Person selbst.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO / § 26 BDSG — die Person plant ihre Arbeitszeit selbst',
    art15: 'Konto-Export (PERSON_BESTAENDE); sichtbar nur der Person selbst (Fokus › Zeit)',
    loeschfrist: 'mit dem Konto (Konto löschen entfernt den Bestand)',
  }),
  H('meilensteine', 'Eigene Meilensteine des Haushalts.'),
  // Eigene Meilensteine an eigenen Zielen (10.10., Kevin: „Ja, eigene Meilensteine“ — lib/planung/eigene-meilensteine.ts): je Person, immer
  // Privat, Titel/Datum/Fortschritt der eigenen Planung; keine Dritten, kein Personen-Feld.
  mit(H('meilensteine-eigen--*', 'Eigene Meilensteine je Person an ihren eigenen Zielen (Titel, Datum, Fortschritt) — immer Privat; sichtbar nur der Person selbst und, je Ziel geteilt, den anderen vollen Mitgliedern des Haushalts; keine Dritten.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO — die Person plant für sich selbst',
    art15: 'Konto-Export (PERSON_BESTAENDE); sichtbar nur der Person selbst und, je eigenem Ziel geteilt, den anderen vollen Mitgliedern des Haushalts (Planung › Ziele)',
    loeschfrist: 'bis die Person sie löscht bzw. mit dem Konto (Konto löschen entfernt den Bestand)',
  }),
  // Austausch am Meilenstein (30.09.): Verlauf, Notiz, Links — Texte können Dritte nennen (Kunden, Partner) → getilgt.
  T('meilenstein-raum--*', 'Verlauf/Notiz/Links je Meilenstein — bleiben, Namen/Adressen der Person getilgt (lib/crm/person-weitere.ts).'),
  H('kompass', 'Eigener Kompass des Haushalts.'),
  H('wochenplan', 'Alter Wochenplan (bis 29.09., K5) — nur noch Archiv; liest allein die Übernahme in den Kalender.'),
  H('anwesenheit', 'Wer vom Haushalt gerade online ist.'),
  H('nutzung', 'Nutzung der Oberfläche durch den Haushalt (Zähler).'),
  H('aenderungen', 'Altes Browser-Änderungsprotokoll (nur Person des Haushalts, Bestand, Seite) — nur gelesen.'),
  // Arbeits-Schalter je Person seit 08.10. spät — Altbestand ohne Suffix nur beim Inhaber.
  mit(H('arbeitsmodus', 'Arbeits-Schalter (an/aus, nur Uhrzeiten) — Altbestand ohne Suffix, gehört dem Inhaber.'), ARBEITSZEIT),
  mit(H('arbeitsmodus--*', 'Arbeits-Schalter je Person (an/aus, nur Uhrzeiten) — liest und schaltet nur die Person selbst.'), ARBEITSZEIT),
  // Business-frei (08.10., Lücke 7): eigene Ergänzung des Arbeitsrahmens — nur Wochentage und Uhrzeiten, keine Inhalte, keine Dritten.
  mit(H('arbeitsrahmen--*', 'Eigene Business-freie Zeitfenster je Person (Wochentage + Uhrzeiten, Zeitpunkt der letzten Änderung) — ergänzen die gemeinsamen Zeiten der Familie, nur die Person selbst liest und schreibt sie.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO / § 26 BDSG — die Person legt ihren eigenen Arbeitsrahmen selbst fest',
    art15: 'die Person sieht und ändert ihre Zeiten unter Familie › Rahmen (GET /api/arbeitsrahmen liefert nur die eigenen); Konto › Meine Daten exportiert sie',
    loeschfrist: 'bis die Person sie leert; Konto löschen entfernt den Bestand',
    kategorie: ['beschaeftigte'],
  }),
  H('arbeitsplatz', 'Arbeitsplatz-Einstellungen des Haushalts.'),
  mit(H('konten', 'Konten der Nutzer (Name, Hauptadresse und bis zu drei weitere Anmelde-Adressen, Passwort-Hash, zweiter Faktor samt gemerkter Geräte — je Gerät nur Hash des Tokens, grobe Beschreibung aus dem Browser, angelegt/zuletzt/Ablauf, höchstens 10, je 90 Tage, nie die IP) — Art. 15: die Person sieht ihre Adressen unter Einstellungen › Konto › Anmelde-Adressen und ihre gemerkten Geräte unter Konto › Zweiter Faktor, Art. 16/17 über das Konto (Adressen selbst ändern bzw. entfernen, Geräte vergessen; Konto löschen nimmt beides mit).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Bereitstellung der Anwendung) bzw. § 26 BDSG für Beschäftigte; lit. f (Sicherheit)',
    art15: 'Konto › Meine Daten: Auskunft (HTML), „Meine Daten herunterladen“ (JSON, alle Bestände laut Register — lib/datenschutz/konto-daten.ts); nie Hash, Salz, zweiter Faktor',
    loeschfrist: 'bis die Person „Mein Konto löschen“ wählt (Konto › Meine Daten; Inhaber erst ohne andere Konten) bzw. die Instanz endet (Löschen der Instanz); Grabstein (nur Fingerabdruck der Konto-Kennung) 13 Monate',
  }),
  mit(H('begruessungen', 'Persönliche Begrüßungs-Links (03.12.): je Link nur der SHA-256-Fingerabdruck des Tokens, Speichername des Kontos, wer ihn erzeugt hat, angelegt/Ablauf (14 Tage)/zuerst benutzt — nie Adresse oder Name. Der Link meldet niemanden an, das Passwort bleibt Pflicht.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Bereitstellung der Anwendung), lit. f (sichere, persönliche Einladung)',
    art15: 'nur Kennungen und Zeiten; die Person sieht ihn als Link, den ihr ein Inhaber geschickt hat',
    loeschfrist: 'abgelaufene Links fallen beim nächsten Schreiben weg (höchstens 14 Tage); Konto löschen nimmt seine Links mit',
  }),
  H('team--*', 'Team des Haushalts (Rollen/Namen der Mitglieder; `deaktiviertAm` = Beginn der 30-Tage-Frist für die Kapazitätsdaten, setzt nur der Server).'),
  mit(H('kapazitaet--*', 'Kapazität je Haushalt (04.10.): Grundwert und Ausnahmen (Urlaub, feste Blöcke) je Team-Person, Zuweisungen Person × Mandat/Kunde (nur CRM-Kennungen, keine Namen Dritter) — eigene Planung des Haushalts. Gespeichert wird KEIN Gesundheitswert (die Erholung wird beim Rechnen aus vitals--* gelesen, nur mit Einwilligung + Teilen, nur als Team-Faktor); `erholungAm` = Zeitpunkt der Einwilligung (Nachweis).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO / § 26 BDSG (Planung der Arbeitszeit im Beschäftigungs- bzw. Auftragsverhältnis), lit. f (realistische Planung); Erholung: Art. 9 Abs. 2 lit. a — eigene Einwilligung der Person (`erholungAm`, Schalter in der Kapazität, Vorgabe aus) UND Teilen mit allen Konten (siehe vitals--*)',
    art15: 'GET /api/kapazitaet zeigt der Person ihre Werte samt eigener Ausnahme-Titel; als Datei GET /api/kapazitaet?auskunft=<person> (Konto: nur die Person selbst; Team-Person ohne Konto: der Inhaber, auch deaktiviert) und in der Kontakt-Auskunft (`personAufzaehlen.kapazitaet`, Zuordnung über die E-Mail der Team-Person) — lib/kapazitaet/aufraeumen.ts',
    loeschfrist: 'Ausnahmen/Zuweisungen bis zur Löschung durch Person bzw. Inhaber (Planung › Kapazität); Team-Person ohne Konto: 30 Tage nach dem Deaktivieren automatisch (Morgenlauf `kapaDeaktivierteAufraeumen`, Zeitpunkt `deaktiviertAm` am Team-Eintrag, Reaktivieren davor erhält alles); Konto entfernt: beim nächsten Morgenlauf (`kapaEntfernteKontenAufraeumen`, 05.10.)',
    kategorie: ['beschaeftigte'],
  }),
  mit(H('kapazitaet-plan--*', 'Festgehaltene Wochenpläne je Haushalt (seit 05.10.): montags je Person verfügbare Zeit (Netto, OHNE Erholungs-Faktor), geplante Stunden und gebundene Stunden, je Meilenstein/Ziel und Zuweisung nur als Kennung — Grundlage der Plan-Treue „geplant vs. Ist“ (lib/kapazitaet/plan.ts). Kein Gesundheitswert, keine Namen.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO / § 26 BDSG (Arbeitszeitplanung im Beschäftigungs- bzw. Auftragsverhältnis), lit. f (Vergleich Plan gegen Umsetzung)',
    art15: 'in der Kapazitäts-Auskunft `wochenplaene` (GET /api/kapazitaet?auskunft=<person>, Rechte wie dort; Kontakt-Auskunft für Team-Personen ohne Konto) — lib/kapazitaet/aufraeumen.ts',
    loeschfrist: '24 Monate je Woche (Morgenlauf „Wochenplan festhalten“, `PLAN_LOESCHEN_NACH_MONATEN`); Team-Person ohne Konto: ihre Zeilen 30 Tage nach dem Deaktivieren mit den übrigen Kapazitätsdaten (`kapaDeaktivierteAufraeumen`). Konto entfernt: beim nächsten Morgenlauf (`kapaEntfernteKontenAufraeumen`, 05.10.)',
    kategorie: ['beschaeftigte'],
  }),
  H('oauth-tokens', 'Zugangsschlüssel des Inhabers (Microsoft 365; ein alter WHOOP-Eintrag wird seit 08.10. einmal in whoop-verbindung--<inhaber> übernommen und hier gelöscht) — keine Dritten.'),
  H('oauth-states', 'Kurzlebige OAuth-Zustände — keine Dritten.'),
  H('ki-verbrauch', 'Kosten der Modellaufrufe je Person des Haushalts.'),
  // ── KI, Gesundheit, Telegram (05.10., DSGVO-Paket; lib/datenschutz/) ──
  mit(H('gesundheit-einwilligungen', 'Nachweis der Art.-9-Einwilligungen Gesundheit je Person (Zweck a/b/c, an/aus, Zeitpunkt, Fassung, Fingerabdruck des Wortlauts, wer) — nur anhängend, nie geändert (lib/datenschutz/gesundheit-einwilligung.ts). Keine Gesundheitswerte.'), {
    rechtsgrundlage: 'Art. 7 Abs. 1 DSGVO (Nachweis der Einwilligung) i. V. m. Art. 6 Abs. 1 lit. c',
    art15: 'GET /api/datenschutz/gesundheit (eigener Nachweis), Einstellungen › Datenschutz',
    loeschfrist: 'solange das Konto besteht; danach 3 Jahre (Nachweis, Verjährung § 195 BGB) — automatisches Löschen nach Kontoende noch offen',
  }),
  mit(H('ki-einstellungen', 'KI-Schalter der Instanz (Inhaber) und je Person (Hintergrund-KI, Web-Suche, Bereiche) und die Telegram-Ausnahme je Person (Zeitpunkt, Fassung des Hinweises) — keine Inhalte (lib/datenschutz/ki-einstellungen.ts).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. c/f DSGVO (Datenschutz durch Technikgestaltung, Art. 25); Telegram-Ausnahme: Art. 6 Abs. 1 lit. a',
    art15: 'GET /api/datenschutz/ki (eigene Schalter), Einstellungen › Datenschutz',
    loeschfrist: 'solange das Konto bzw. die Instanz besteht',
  }),
  mit(H('ki-protokoll--*', 'KI-Protokoll je Tag (seit E3, 09.10.: ki-protokoll--JJJJ-MM-TT; Altbestand je Monat ki-protokoll--JJJJ-MM, weiter gelesen): je Modell-Aufruf NUR Metadaten — Zeit, Zweck, Lauf-Art, Person (Konto), Datenkategorien, Anzahl, pseudonymisiert ja/nein, gesperrt mit Grund. Nie Inhalte, nie Kennungen oder Namen Dritter (lib/datenschutz/ki-protokoll.ts).'), {
    rechtsgrundlage: 'Art. 5 Abs. 2, Art. 30 DSGVO (Rechenschaft), Art. 6 Abs. 1 lit. c/f',
    art15: 'GET /api/datenschutz/ki-protokoll?auskunft=1 (Empfänger, Kategorien, Zeitraum, eigene Zeilen); Kontakte: Kategorie „crm“ in der Kontakt-Auskunft',
    loeschfrist: '12 Monate (Tagesdateien älter als die Aufbewahrung entfernt das Protokoll einmal am Tag samt Tagessicherungen; alte Monatsdateien werden geleert, Marke „bereinigt“)',
  }),
  // Lauf-Spur (10.10., Paket V1 „Messen & sparen“, Entscheidung 10.10.: eigene Spur im Server, nur Metadaten, Hash-Kette): je Abschnitt einer
  // Agenten-Kette (Manni-Zug, Head-/Mitarbeiter-Lauf, Modellaufruf über einen Sprung) EIN Eintrag — getrennt je Bereich (lib/agenten/spur.ts).
  mit(H('lauf-spur--privat--*', 'Lauf-Spur des Privat-Bereichs je Berliner Monat: je Abschnitt Kette/Lauf-Kennung, Art, Agent (Kennwort), Person (Speichername), Start/Dauer, Zeit bis zum ersten Wort, Modell, Token inkl. Cache, geschätzte Kosten, Zahl der Werkzeug- und Modellaufrufe, Ergebnis-Klasse — NIE Inhalte, Prompts, Antworten, Titel oder Namen (lib/agenten/spur-server.ts, Hash-Kette).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO (Betrieb, Kostenkontrolle und Fehlersuche der Agenten), Art. 5 Abs. 2 und Art. 32 (Nachvollziehbarkeit)',
    art15: 'GET /api/agenten/kosten (eigene Abschnitte, Agenten › ⋯ › Kosten je Auftrag); Konto-Export (eigene Einträge unter „protokolle“)',
    loeschfrist: '12 Monate (ältere Monate leert die nächtliche Durchsicht, Vermerk mit Anzahl bleibt); Konto löschen: Speichername → „[gelöscht]“',
  }),
  mit(H('lauf-spur--business--*', 'Lauf-Spur des Business-Bereichs je Berliner Monat — dieselben Felder wie im Privat-Bereich, nur Metadaten (lib/agenten/spur-server.ts, Hash-Kette).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO (Betrieb, Kostenkontrolle und Fehlersuche der Agenten), Art. 5 Abs. 2 und Art. 32 (Nachvollziehbarkeit)',
    art15: 'GET /api/agenten/kosten (eigene Abschnitte, Agenten › ⋯ › Kosten je Auftrag); Konto-Export (eigene Einträge unter „protokolle“)',
    loeschfrist: '12 Monate (ältere Monate leert die nächtliche Durchsicht, Vermerk mit Anzahl bleibt); Konto löschen: Speichername → „[gelöscht]“',
  }),
  // Anbieter-Tor (09.10., Paket 6a, lib/ki/): erzeugte Medien je Haushalt, Tiefenberichte je Person, Zähler laufender Aufträge.
  mit(T('ki-medien--*', 'Von der KI erzeugte Bilder und Videos je Haushalt (Metadaten): Art, Anbieter, Modell, eigener Auftragstext der auslösenden Person (keine Daten Dritter — die Medien-Zugänge nehmen nur die Kategorien „allgemein“/„web“), Kennzeichnung (SynthID/C2PA), Kosten, wer ausgelöst hat, Sichtbarkeit (Haushalt oder nur ich), Papierkorb. Dateien in <daten>/ki-medien (lib/ki/medien.ts). Seit Paket 4c (09.10.) nur noch Auftragsbuch laufender Video-Aufträge und Altbestand: fertige KI-Medien liegen als Medien (urheber „ki“) in medien--*/medien-privat--* (lib/medien/ki-ablage.ts, Marke uebernommenAls).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO (eigene Arbeitsmittel des Haushalts, Marketing-Material)',
    art15: 'die Medien sieht der Haushalt (bzw. bei „nur ich“ die Person selbst) unter den KI-Medien; Konto-Export über NICHT_PERSOENLICH (Bestand je Haushalt)',
    loeschfrist: 'bis zur Löschung durch den Haushalt; Papierkorb 30 Tage, danach Datei und Eintrag endgültig',
  }),
  mit({ muster: 'ki-medien', bezug: 'haushalt', behandlung: 'ausgenommen', grund: 'Dateien der KI-Medien (<daten>/ki-medien, verschlüsselt wie die Dateiablage, Name km-<uuid>.bin) — kein Bestand; Bytes unverändert vom Anbieter (Kennzeichnung bleibt). Wirkt über ki-medien--<haushalt>: Papierkorb nach 30 Tagen löscht Datei und Eintrag.' }, {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO',
    art15: 'über die Metadaten (ki-medien--<haushalt>)',
    loeschfrist: 'mit dem Eintrag (Papierkorb 30 Tage)',
  }),
  mit(T('ki-tiefenbericht--*', 'Tiefenberichte zum Lesen (Gemini Deep Research über Vertex) je Person: eigene Frage, Bericht, Quellen, Suchvorschläge. NUR die fragende Person liest ihn — nie Brain, nie Manni/Agenten, nie Suche (Google-Bedingungen, lib/ki/tiefenbericht.ts).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Nutzung durch die Kontoperson)',
    art15: 'die Person sieht ihre Berichte selbst; Konto › Meine Daten exportiert sie (PERSON_BESTAENDE)',
    loeschfrist: '30 Tage nach Fertigstellung (eng gefasster „Verlauf“ nach den Bedingungen des Anbieters); Konto löschen entfernt den Bestand',
  }),
  K('ki-auftraege-offen', 'Zähler laufender KI-Aufträge (Video, Tiefenbericht) für den Takt — nur eine Zahl und ein Zeitpunkt (lib/ki/aufruf.ts).'),
  K('demo-instanz', 'Demo-Marke (05.10., lib/demo/schutz.ts): Saat-Version, Zeitpunkt, Haushalt-Kennung und Zählungen — nur in einer Demo-Instanz, keine Personendaten.'),
  // Bauplan (05.10., DSGVO-Grundlagen): vorher „kein Personenbezug“ — falsch: Karten nennen, wer sie schrieb, und die Bildschirmfotos
  // (Dateien in <daten>/bauplan-bilder, kein Bestand — hier der Vollständigkeit halber) können Personendaten Dritter zeigen.
  mit(H('backlog', 'Bauplan der Software (Karten: Titel, Beschreibung, Kommentare, wer; Etappen) — Personen des Haushalts; Namen Dritter höchstens im Freitext.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO (Weiterentwicklung und Fehlerbehebung der eigenen Software)',
    art15: 'die Karten sieht der Haushalt im Bauplan (/os/bauplan); Art. 15/17 einer Person über das Konto',
    loeschfrist: 'bis zur Löschung durch den Haushalt; angehängte Bildschirmfotos nach der Frist „bauplan-bilder“ (siehe bauplan-bilder)',
  }),
  mit({ muster: 'bauplan-bilder', bezug: 'dritte', behandlung: 'ausgenommen', frist: 'bauplan-bilder', grund: 'Bildschirmfotos an Bauplan-Karten (Dateien <daten>/bauplan-bilder, verschlüsselt wie die Dateiablage): können Personendaten Dritter zeigen (Listen, Mails) — eine Suche nach der Person in Bildern ist nicht möglich, deshalb kurze Frist statt Art.-17-Suche: fertige/verworfene Karten 90 Tage, verwaiste 7 Tage (lib/bauplan/bilder-frist.ts).' }, {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO (Fehlerbehebung; Bildschirmfoto von Hand angehängt — vor dem Anhängen Personendaten möglichst schwärzen)',
    art15: 'nur über den Bauplan (Karte öffnen, Bild ansehen); in der Kontakt-Auskunft nicht auffindbar (Bildinhalt ist nicht durchsuchbar) — deshalb die kurze Frist',
    loeschfrist: '90 Tage nach Abschluss der Karte (fertig/verworfen, Frist einstellbar 7–365), nicht zugeordnete nach 7 Tagen; offene Karten: solange offen',
  }),
  K('protokoll-siegel', 'Siegel der Protokoll-Kette (05.10., lib/store/protokoll-kette.ts): je Protokolldatei Anzahl der Einträge und letzter Hash — keine Inhalte, keine Personen.'),
  K('protokoll-pruefung', 'Ergebnis der letzten Kettenprüfung (Zahlen, Dateinamen, Befunde) — keine Inhalte.'),
  K('bauzeit', 'Bauzeiten der Software.'),
  K('agents-config', 'Agenten-Schalter.'),
  K('brain-konsolidierung', 'Riegel der Brain-Konsolidierung.'),
  K('crm-loeschfristen', 'Fristen und Tagesmarke — keine Kennungen.'),
  K('dashboard', 'Anordnung der Startfläche.'),
  K('filter', 'Gespeicherte Filter.'),
  K('fokus-regler', 'Regler-Stand.'),
  K('hoi-meldung', 'Riegel des Head of IT.'),
  K('hoi-durchsicht', 'Nächtliche Durchsicht der Bestände (lib/store/durchsicht.ts) — nur Zähler je Bestand.'),
  K('inbox-status', 'Altbestand der alten Inbox (bis 06.10.): Gelesen/erledigt je Mail-Kennung — keine Inhalte, keine Adressen. Wird nicht mehr geschrieben; Gmail-Wiedervorlagen übernimmt `inbox-zustand--<person>` beim ersten Schreiben (lib/inbox/zustand.ts).'),
  K('kalender-einstellungen', 'Kalender-Einstellungen.'),
  K('labels', 'Beschriftungen.'),
  // Onboarding „Einrichtung“ (08.10. spät, Paket B0/B2): gemeinsame Häkchen mit dem Speichernamen, wer abgehakt hat; persönliche je Person.
  mit(H('onboarding', 'Gemeinsame Häkchen der Einrichtung (Schritt-Kennung, Zeitpunkt, Speichername der Person, die abgehakt hat) — keine Inhalte, keine Dritten.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO — Einrichtung und Nutzung der Software durch die Kontopersonen',
    art15: 'Konto › Meine Daten exportiert die eigenen Häkchen; die Einrichtung (Einstellungen › Onboarding) zeigt sie',
    loeschfrist: 'solange die Instanz läuft; beim Löschen eines Kontos wird der Speichername zu „[gelöscht]“',
  }),
  // Ankommen (29.11., private App): je Person nur, welche Schritte des ersten Starts gesehen/übersprungen sind und wann fertig — keine Inhalte.
  mit(H('ankommen--*', 'Spur des geführten ersten Starts der privaten App je Person (Schritt-Kennung, Zeitpunkt, „übersprungen“) — nur die Person selbst liest und schreibt sie.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO — die eigene Einrichtung der Software',
    art15: 'Konto › Meine Daten exportiert den Bestand',
    loeschfrist: 'mit dem Konto (Konto löschen entfernt den Bestand samt Tageskopien)',
  }),
  mit(H('onboarding--*', 'Persönliche Häkchen der Einrichtung je Person (Schritt-Kennung, Zeitpunkt) — nur die Person selbst liest und schreibt sie.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO — die eigene Einrichtung der Software',
    art15: 'Konto › Meine Daten exportiert den Bestand; die eigene Spur der Einrichtung zeigt ihn',
    loeschfrist: 'mit dem Konto (Konto löschen entfernt den Bestand samt Tageskopien)',
  }),
  // Was ist neu (18.10.): je Person nur die Kennung des zuletzt gesehenen Updates und der Zeitpunkt — keine Inhalte, keine Dritten.
  mit(H('neuigkeiten--*', 'Was ist neu je Person (Kennung des zuletzt gesehenen Updates, Zeitpunkt) — nur die Person selbst liest und schreibt sie.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO — Nutzung der Software (Hinweis auf neue Funktionen)',
    art15: 'Konto › Meine Daten exportiert den Bestand',
    loeschfrist: 'mit dem Konto (Konto löschen entfernt den Bestand samt Tageskopien)',
  }),
  // Web-Push aufs Handy (18.12.): je Gerät die Adresse beim Push-Dienst des Browser-Herstellers, der Schlüssel des Geräts und sein Geheimnis —
  // keine Inhalte, keine Dritten. Immer mit Suffix, nur die Person selbst (GET/POST /api/push); der Versand liest ihn nur für die Empfängerin.
  mit(H('push-abos--*', 'Push-Abos je Person und Gerät (Adresse beim Push-Dienst, Geräte-Schlüssel, grobe Geräte-Art, Zeitpunkt) — nur die Person selbst schaltet sie ein und aus.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. a DSGVO — die Person schaltet Push je Gerät selbst ein (Widerruf: ausschalten)',
    art15: 'Konto › Meine Daten exportiert den Bestand; Einstellungen › Bedienung zeigt die eigenen Geräte',
    loeschfrist: 'bis zum Ausschalten bzw. bis der Push-Dienst das Abo als erloschen meldet; sonst mit dem Konto (Konto löschen entfernt den Bestand samt Tageskopien)',
  }),
  // Heute › Top 3 (10.10., Branch `heute-top3`): die eigene Auswahl der drei wichtigsten Aufgaben je Tag und Bereich — nur Aufgaben-Kennungen und der
  // Zeitpunkt, keine Titel, keine Dritten. Immer mit Suffix, nur die Person selbst (GET/PUT /api/heute/top3 liefern nur die eigenen).
  // Planung mit Manni (31.10.): der bereitgelegte Wochenvorschlag je Woche und Bereich — Blöcke mit Zeiten, Kennungen und Titeln der EIGENEN Aufgaben/
  // Meilensteine, Sätze des Regelwerks. Immer mit Suffix, nur die Person selbst (GET/POST /api/planung/wochenvorschlag).
  mit(H('wochenvorschlag--*', 'Wochenvorschlag je Person (vorgeschlagene Fokus-Blöcke mit Zeiten, Aufgaben-Kennungen und -Titeln, Begründungen, was übernommen ist) — nur die Person selbst liest und schreibt ihn.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO — die eigene Wochenplanung in der Software',
    art15: 'Konto › Meine Daten exportiert den Bestand; Kalender › Planen zeigt den Vorschlag',
    loeschfrist: 'rollend 6 Wochen (ältere Wochen fallen beim Schreiben heraus); Konto löschen entfernt den Bestand samt Tageskopien',
  }),
  mit(H('heute-top3--*', 'Top 3 des Tages je Person (Aufgaben-Kennungen je Tag und Bereich, Zeitpunkt, ob von Manni vorgeschlagen oder von Hand) — nur die Person selbst liest und schreibt sie.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO — die eigene Tagesplanung in der Software',
    art15: 'Konto › Meine Daten exportiert den Bestand; Heute › Top 3 zeigt die Festlegung des Tages',
    loeschfrist: 'rollend 45 Tage (ältere Tage fallen beim Schreiben heraus); Konto löschen entfernt den Bestand samt Tageskopien',
  }),
  mit(H('manni-autonomie-privat--*', 'Autonomie-Stufen · Privat je Person (je Bereich: Vorschlag oder selbst) — nur die Person selbst liest und schreibt sie.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO — die eigene Einstellung der Software',
    art15: 'Konto › Meine Daten exportiert den Bestand; Vision Control › Mehr zeigt die Stufen',
    loeschfrist: 'solange das Konto besteht; Konto löschen entfernt den Bestand',
  }),
  mit(H('manni-selbst-privat--*', 'Was Manni im Bereich Privat selbst erledigt hat, je Person (Karten-Kennung, Werkzeug, eigener Titel, Tag) — nur die Person selbst liest sie.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO — Nachvollziehbarkeit der eigenen Assistenz',
    art15: 'Konto › Meine Daten exportiert den Bestand; Vision Control › Heute selbst gemacht zeigt ihn',
    loeschfrist: 'rollend 30 Tage (ältere Einträge fallen beim Schreiben heraus); Konto löschen entfernt den Bestand',
  }),
  mit(H('manni-autonomie-business--*', 'Autonomie-Stufen · Business je Person (je Bereich: Vorschlag oder selbst) — nur die Person selbst liest und schreibt sie.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO — die eigene Einstellung der Software',
    art15: 'Konto › Meine Daten exportiert den Bestand; Vision Control › Mehr zeigt die Stufen',
    loeschfrist: 'solange das Konto besteht; Konto löschen entfernt den Bestand',
  }),
  // Kennzahl-Wächter (25.12., lib/manni/waechter-server.ts): „Sag mir Bescheid, wenn …“ — je Person UND Bereich getrennt, nur Kennungen, Schwellen, Zustand.
  mit(H('manni-waechter-business--*', 'Kennzahl-Wächter · Business je Person (Kennzahl des Business-Index, Richtung, Schwelle, zuletzt gemessener Zustand) — nur die Person selbst liest und schreibt sie.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO — die eigene Erinnerung in der Software',
    art15: 'Konto › Meine Daten exportiert den Bestand; Manni nennt die eigenen Wächter (waechter_liste)',
    loeschfrist: 'solange das Konto besteht oder bis die Person den Wächter entfernt; Konto löschen entfernt den Bestand',
  }),
  mit(H('manni-waechter-privat--*', 'Kennzahl-Wächter · Privat je Person (Kennzahl des Privat-Index, Richtung, Schwelle, zuletzt gemessener Zustand; nie Gesundheit) — nur die Person selbst liest und schreibt sie.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO — die eigene Erinnerung in der Software',
    art15: 'Konto › Meine Daten exportiert den Bestand; Manni nennt die eigenen Wächter (waechter_liste)',
    loeschfrist: 'solange das Konto besteht oder bis die Person den Wächter entfernt; Konto löschen entfernt den Bestand',
  }),
  mit(H('manni-selbst-business--*', 'Was Manni im Bereich Business selbst erledigt hat, je Person (Karten-Kennung, Werkzeug, eigener Titel, Tag) — nur die Person selbst liest sie.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO — Nachvollziehbarkeit der eigenen Assistenz',
    art15: 'Konto › Meine Daten exportiert den Bestand; Vision Control › Heute selbst gemacht zeigt ihn',
    loeschfrist: 'rollend 30 Tage (ältere Einträge fallen beim Schreiben heraus); Konto löschen entfernt den Bestand',
  }),
  // Vision Control › Morgen-Briefing (18.12., Paket B1): je Person nur der Berliner Tag, an dem das Welt-Briefing zuletzt lief — keine Inhalte.
  mit(H('welt-briefing-gesehen--*', 'Welt-Briefing je Person: nur der Tag, an dem es zuletzt lief (damit es einmal am Tag von selbst startet) — nur die Person selbst schreibt ihn.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO — Nutzung der Software',
    art15: 'Konto › Meine Daten exportiert den Bestand',
    loeschfrist: 'wird jeden Tag überschrieben (nur ein Tag); Konto löschen entfernt den Bestand samt Tageskopien',
  }),
  K('ordnung', 'Sortierung/Ordnung von Listen.'),
  K('performance', 'Wachstums-Score (Zahlen) — Altbestand, wird seit 21.10. nicht mehr geschrieben (nur noch zwei Scores, lib/scores).'),
  K('planung-einheiten--*', 'Einheiten der Planung je Haushalt.'),
  K('spaces', 'Space-Einstellungen.'),
  // Tageslauf je Person seit 08.10. spät (Datenschutz vor dem Upload): die Ausrichtung entsteht mit dem Gesundheitskontext der Person
  // (nur mit Einwilligung (b)) — vorher lag sie in einem Bestand, den jedes Konto lesen konnte. Altbestand ohne Suffix nur beim Inhaber.
  mit(H('tageslauf', 'Tagesläufe (Kurzfassung je Schritt, Ausrichtung mit Tagesform und Prioritäten) — Altbestand ohne Suffix, gehört dem Inhaber.'), TAGESLAUF),
  mit(H('tageslauf--*', 'Tagesläufe je Person (Kurzfassung je Schritt, Ausrichtung mit Tagesform und Prioritäten) — nur die Person selbst liest sie.'), TAGESLAUF),
  K('tagesstart', 'Riegel des Morgenlaufs.'),
  K('willkommen', 'Willkommens-Hinweise.'),
  // Markttraktion-Planung (10.10., Schnellknopf „Planung“, lib/crm/planung-daten.ts): Leadkanäle, Umsatzziele, Wochen-Challenges, Zeiten je Aktivität,
  // abgehakte Schritte „nach der Leistung“ je Mandat (nur Kennung + Tag + Team-Kürzel) — keine Daten Dritter, Personen nur als Team-Kürzel.
  // Social (26.10., Markttraktion › Social, lib/social/): Kanäle mit Markenprofil und Leitplanken, Serienformate, Folgen (Skript, Hooks, Quellen),
  // Veröffentlichungen und Messungen aus den Plattform-Insights — Zahlen je Video, keine Personendaten Dritter (Kommentare/DMs kommen erst mit den
  // Plattform-Anbindungen in einen eigenen Bestand). Personen nur als Speichername (geändert/freigegeben von, seit 27.10. auch die Person einer
  // Personenmarke). Ein Kanal „nur die Person der Marke“ geht nur an sie (Server-Filter `socialFuerPerson`).
  mit(H('social--*', 'Social des Haushalts: Kanäle (Art Faceless/Personenmarke/Firmenaccount, Name, Handle, Markenprofil, Persona, Absender-Gesellschaft, Person der Marke als Speichername, Sichtbarkeit, Leitplanken, Ziele, Follower-Stände), Serienformate, Folgen (Skript, Hooks, Quellen, Personen im Bild ja/nein, Werbung ja/nein), Veröffentlichungen und Messungen (Aufrufe, Haltequote, Shares …); wer zuletzt geändert bzw. freigegeben hat (Speichername).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO — eigene Marketingarbeit des Haushalts; Personenmarke: Art. 6 Abs. 1 lit. a/b (die Person führt ihre Marke selbst)',
    art15: 'die Konten des Haushalts sehen sie unter Markttraktion › Social (GET /api/social) — einen Kanal „nur die Person der Marke“ nur diese Person; Dritte stehen hier nicht (gezeigte Personen nur als „Einwilligung liegt vor/fehlt“, ohne Namen)',
    loeschfrist: 'bis der Haushalt Kanäle und Folgen entfernt bzw. die Instanz gelöscht wird; Konto löschen setzt den Speichernamen auf „[gelöscht]“ und löst die Personenmarke von der Person',
  }),
  // Social-Automatik (27.10.): Verbindungen je Kanal und Plattform (Token verschlüsselt, nie an den Browser), Stand der Läufe, offene LinkedIn-Anmeldungen.
  mit(H('social-verbindungen--*', 'Verbindungen der Social-Kanäle: Kanal, Plattform, Anbieter, Zustand, Anzeige-Name des Plattform-Kontos, Zugangstoken (verschlüsselt, nur Server), wer verbunden hat (Speichername), wann.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO — die Person verbindet ihr eigenes Plattform-Konto für die eigene Marketingarbeit',
    art15: 'Status ohne Zugangsdaten unter Markttraktion › Social › Automatik (GET /api/social); das Token selbst wird nie herausgegeben',
    loeschfrist: 'bis zum Trennen (dann ohne Token als „getrennt“) bzw. Konto löschen (Verbindungen der Person fallen weg)',
  }),
  K('social-lauf--*', 'Stand der automatischen Social-Läufe (Zeit, Zahlen, Grund) — keine Inhalte.'),
  K('social-linkedin-zustand', 'Offene LinkedIn-Anmeldungen (state, Speichername, Kanal, 15 Minuten) — wird beim Rückruf eingelöst.'),
  // Malin-Paket (28.10.): Instagram-Anmeldung, kurzlebige Medien-Links, Kommentare/DMs, Reel-Werkstatt.
  K('social-instagram-zustand', 'Offene Instagram-Anmeldungen (state, Speichername, Kanal, 15 Minuten) — wird beim Rückruf eingelöst.'),
  K('social-medien-links', 'Kurzlebige öffentliche Links für EIN Medium (nur Fingerabdruck des Tokens, Medium-Kennung, Ablauf 60 Min.) — Instagram holt Bild/Video darüber ab; abgelaufene räumt der Takt weg.'),
  mit(E('social-community--*', 'Kommentare und Direktnachrichten von Instagram je Haushalt (Kennung und Benutzername des Gegenübers, Text, Zeit, Beitrag; eigene Antworten mit Speichername) und je Gespräch „gelesen/erledigt bis“. Art. 17: Einträge, die die Person nennen, raus (person-weitere.ts); das Original bleibt bei Instagram.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO (Antworten auf Nachrichten an den eigenen Account) bzw. lit. b (Anfragen); Antworten nur per Klick, DMs nur im 24-h-Fenster',
    art15: 'Kontakt-Auskunft über den Namen; die Einträge sehen die Konten, die den Kanal sehen (Markttraktion › Social › Kommentare & DMs)',
    loeschfrist: 'Einträge älter als 180 Tage fallen beim Abholen und im Löschfristen-Lauf (Morgenlauf, auch ohne Verbindung) weg (lib/social/community.ts `COMMUNITY_TAGE`, `communityFrist`); Art. 17 sofort; Kanal ohne Verbindung: kein neues Abholen',
  }),
  mit({ muster: 'social-werkstatt--*', bezug: 'haushalt', behandlung: 'tilgen', grund: 'Aufträge der Reel-Werkstatt je Haushalt: Clips (nur Medien-Kennungen), Transkripte der Tonspur (Spracherkennung lokal), Einblendungen, Ergebnis-Kennung, wer angelegt/geändert hat (Speichername). Transkripte können Namen Dritter enthalten — Art. 17 tilgt sie (person-weitere.ts).' }, {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO — eigene Marketingarbeit; Ton nur von Videos, deren Ton beim Hochladen bewusst behalten wurde (§ 201 StGB-Hinweis der Ablage)',
    art15: 'die Konten des Haushalts sehen die Aufträge unter Markttraktion › Social › Werkstatt (Kanal „nur die Person“: nur diese Person)',
    loeschfrist: 'bis der Auftrag entfernt wird; das Ergebnis ist ein Medium der Ablage und folgt deren Fristen; Konto löschen → Speichername „[gelöscht]“',
  }),
  mit(H('markttraktion-planung--*', 'Vertriebsplanung des Haushalts: Leadkanäle (Name, Herkunft, Bezug Kampagne/Eventreihe als Kennung, Plan-Leads, Sales Cycle, Plan-Quoten, Kosten/Zeit je Lead, verantwortlich = Team-Kürzel), Umsatzziele je Business-Gesellschaft, Wochen-Challenges (Team-Kürzel, Ziel, Rückblick), Minuten je Aktivität, Schritte nach der Leistung je Mandat-Kennung; wer zuletzt geändert hat (Speichername).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO — Planung der eigenen Vertriebsarbeit durch die Mitglieder des Haushalts (§ 26 BDSG, soweit Wochenziele je Person)',
    art15: 'alle Konten des Haushalts sehen sie unter Markttraktion › Planung (GET /api/crm/planung); Kontakte Dritter stehen hier nicht — Mandate nur als Kennung',
    loeschfrist: 'bis der Haushalt Kanäle, Ziele und Challenges entfernt bzw. die Instanz gelöscht wird; Konto löschen tilgt den Speichernamen nicht automatisch — die übrigen Mitglieder ändern die Einträge',
    kategorie: ['beschaeftigte'],
  }),
  // Produkte · Leistungstreppe (10.10., lib/crm/treppe-daten.ts): Stufen, Kundenreise, Roadmap, Positionierung des Haushalts; je Mandat (nur Kennung)
  // Stufe, erledigte Lieferobjekte, nächster Schritt, Report-Vermerk — keine Kontaktdaten Dritter, Personen nur als Speichername.
  mit(H('produkt-treppe--*', 'Leistungstreppe des Haushalts: Stufen (Name, Ebene, Aufgabe, Ergebnis, Lieferobjekte, Kennzahl, Dauer, Aufwand, Preis, Regeln, verknüpfte Leistungen, Ziel), Kundenreise (Stationen, Messgröße, Ziel), Roadmap (Pakete, Zeitplan), Positionierung (Claim, Zielgruppe, Problem, Versprechen, Story); je Mandat-Kennung Stufe, erledigte Lieferobjekte, nächster Schritt (Freitext + Datum), Report-Vermerk (Tag, Datei-Kennung); Marken der Vorschläge; wer zuletzt geändert hat (Speichername).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO — Planung und Erbringung der eigenen Leistungen durch die Mitglieder des Haushalts; Mandate nur als Kennung',
    art15: 'alle Konten des Haushalts sehen sie unter Produkte & Mandate (GET /api/crm/treppe); Kontakte Dritter stehen hier nicht — Mandate nur als Kennung, Report-PDFs in der Dateiablage am Mandat',
    loeschfrist: 'bis der Haushalt Stufen, Stationen und Pakete entfernt bzw. die Instanz gelöscht wird; der Fortschritt je Mandat bleibt so lange wie das Mandat; Konto löschen tilgt den Speichernamen nicht automatisch',
    kategorie: ['beschaeftigte'],
  }),
  // Fulfillment (10.10., FULFILLMENT_KONZEPT.md 8.1, lib/fulfillment/speicher.ts): fünf Einträge, alle Bereich Business, Haushalt des Inhabers.
  mit(H('fulfillment--*', 'Fulfillment des Haushalts: Prozess-Vorlagen (Landkarte, Pakete, Abläufe), Bibliothek der Bausteine (Skripte, Workbooks, Checklisten, Mail-Vorlagen, Kennzahl-Definitionen), Rituale, Zuordnung Produkt → Vorlage, Zusatz-Aufträge der Analyse-Agenten, Einstellungen (Kunden-Link-Schalter, Puls-Schwelle), Import-Läufe (Vorher-Stände), Marken. Geschäftswissen, keine Daten Dritter; Personen nur als Speichername eines Kontos.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO — Planung und Erbringung der eigenen Leistungen durch die Mitglieder des Haushalts; Personen nur als Speichername',
    art15: 'alle Konten des Haushalts sehen den Bestand unter Produkte & Mandate › Fulfillment (GET /api/fulfillment); Daten Dritter stehen hier nicht',
    loeschfrist: 'bis der Haushalt Vorlagen und Bausteine entfernt bzw. die Instanz gelöscht wird; Import-Läufe 30 Tage (Rückgängig); Konto löschen tilgt den Speichernamen („[gelöscht]“)',
    kategorie: ['vertraulich'],
  }),
  mit(T('fulfillment-faelle--*', 'Je Mandat der laufende Fall: Kopie der Prozess-Struktur mit Status, Freigaben, Onboarding, Zusammenarbeits-Vereinbarung, Stakeholder-Karte (nur Kontakt-Kennung + Rolle, Einfluss, Haltung, Notiz), Entscheidungs-Log, Rituale (Termin-Kennungen), Mitschriften im 4-Zeilen-Standard, Quick Wins, Kick-off-Fragen, Wert-Konto, Befähigung, Wirkungsbericht, Marken. Art. 17: Kennung der Person → „[gelöscht]“, ihre Notiz leer, der Fall bleibt (person-weitere.ts).', 'fulfillment-mandatsdaten'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Vertrag mit dem Kunden) und lit. f (Führung des Mandats: wer entscheidet, wer unterstützt)',
    art15: 'Kontakt: die Auskunft nennt die Stakeholder-Einträge der Person (Rolle, Einfluss, Haltung, Notiz — lib/fulfillment/auskunft.ts); Konten des Haushalts sehen den Fall unter Fulfillment',
    loeschfrist: 'Haltung und Notiz der Stakeholder 12 Monate nach Mandatsende (Frist „fulfillment-mandatsdaten“, einstellbar); sonst so lange wie das Mandat — wird es endgültig gelöscht, fällt der Fall im Fristen-Lauf weg',
  }),
  mit(E('fulfillment-kunde--*', 'Kunden-Links (nur Hash des Tokens), Formular-Antworten (Playbook, Workbooks), Puls-Anfragen (nur Hash) und Puls-Antworten (Wert, Satz), Metadaten der Unterlagen (Name, Typ, Größe, Status). Art. 17: Einträge, die die Person nennen, fallen weg (person-weitere.ts).', 'fulfillment-mandatsdaten'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Durchführung des Mandats); Information nach Art. 13 durch den Hinweis auf der Kunden-Seite',
    art15: 'Kontakt: die Auskunft nennt Antworten, Puls-Sätze und Unterlagen-Metadaten, die die Person nennen (lib/fulfillment/auskunft.ts); der Kunde sieht seine eigenen Antworten über seinen Link',
    loeschfrist: 'Antworten und Puls-Sätze 12 Monate nach Mandatsende (Frist „fulfillment-mandatsdaten“); Unterlagen 90 Tage nach Mandatsende (Frist „fulfillment-unterlagen“), außer sie wurden als Beleg übernommen',
  }),
  mit(T('fulfillment-dossiers--*', 'Je Mandat das Dossier der Analyse: Eingaben (Firma, Domains, Register), Abschnitte mit Aussagen (Quelle + Datum je Aussage), Quellen, Läufe der Analyse-Agenten mit Kosten und Entwürfen, Freigaben F1/F2, Interessenabwägung, Prüfbericht, Diagnose-Entwurf. Personen nur als Verweis auf eine Personenkarte (`pp-…`); Art. 17: Nennungen getilgt (person-weitere.ts).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Analyse im Mandat) und lit. f (öffentlich zugängliche Firmenangaben, Interessenabwägung je Dossier)',
    art15: 'Kontakt: Nennungen der Person stehen in den Personenkarten (fulfillment-personen--*, Auskunft dort); Konten des Haushalts sehen das Dossier unter Fall › Analyse',
    loeschfrist: 'Entwürfe von Läufen 90 Tage nach dem Lauf; sonst so lange wie das Mandat — wird es endgültig gelöscht, fällt das Dossier im Fristen-Lauf weg',
    kategorie: ['vertraulich'],
  }),
  mit(E('fulfillment-personen--*', 'Berufliche Personenkarten je Mandat (Funktion, Name, optional Kontakt-Kennung, Werdegang/Themen/Auftritte — je Angabe Quelle und Datum, nur beruflich), Stand der Information nach Art. 14, Löschtag, Vermerke gelöschter Karten nur als Anzahl. Art. 17: Karten der Person fallen weg (person-weitere.ts).', 'fulfillment-personen'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO — berufliche Recherche im Mandat, Interessenabwägung je Dossier dokumentiert; Information nach Art. 14 durch den Verantwortlichen (Einrichtung › Datenschutz; Hinweis, keine Rechtsberatung)',
    art15: 'Kontakt: die Auskunft nennt die Karten, die die Person nennen (Name oder Kontakt-Kennung — lib/fulfillment/auskunft.ts); sehen dürfen sie nur der Inhaber und Mitglieder mit vollem Zugang',
    loeschfrist: '90 Tage nach Mandatsende (Frist „fulfillment-personen“, einstellbar 30–365 Tage) — dann fällt die Karte weg, nur der Vermerk (Anzahl) bleibt',
  }),
  mit({ muster: 'fulfillment-unterlagen', bezug: 'dritte', behandlung: 'ausgenommen', frist: 'fulfillment-unterlagen', grund: 'Dateien der Fulfillment-Unterlagen (<daten>/fulfillment-unterlagen, verschlüsselt über die Bild-Ablage, Name ud-<uuid>.bin) — kein Bestand; Verweis, Art. 15/17 und Frist über die Metadaten in fulfillment-kunde--*.' }, {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Durchführung des Mandats)',
    art15: 'über die Metadaten der Unterlage (fulfillment-kunde--*); Download nur intern als Anhang',
    loeschfrist: '90 Tage nach Mandatsende (Frist „fulfillment-unterlagen“), außer als Beleg übernommen; fällt die Metadaten-Zeile weg, entfernt der Fristen-Lauf die Datei',
  }),
  // Prozesse (21.10., Etappe B1, lib/prozesse/werkstatt-server.ts): zwei Bestände je Haushalt des Inhabers, nur Business.
  mit(H('prozesse--*', 'Prozesse aller Business-Bereiche (Werkstatt): je Prozess Entwurf, veröffentlichte Versionen, Status — Ablauf, Bausteine, Masken-Werte (Textvorlagen mit Platzhaltern, nie eingesetzte Daten), Notiz-Zettel. Geschäftswissen, keine Daten Dritter; Personen nur als Team-Kennung (Eigner) bzw. Speichername (wer angelegt/geändert/veröffentlicht, „läuft als“). Seit 22.10. optional Testdaten für den Probelauf: nur erfundene Werte (Adressen unter „.invalid“, Platzhalter-Telefon, nie eine IBAN — geprüft im Schreibweg und beim Lesen) und „Weg annehmen“ als Kennungen von Knoten.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO — Organisation der eigenen Abläufe durch die Mitglieder des Haushalts; Personen nur als Kennung bzw. Speichername',
    art15: 'alle Konten des Haushalts sehen die Prozesse unter Prozesse › Werkstatt (GET /api/prozesse/werkstatt); Daten Dritter stehen hier nicht',
    loeschfrist: 'bis der Haushalt den Prozess archiviert bzw. die Instanz gelöscht wird; Konto löschen tilgt den Speichernamen und die Team-Kennung des Kontos („[gelöscht]“)',
    kategorie: ['vertraulich'],
  }),
  // Prozesse · Landkarte anpassen (22.10., lib/prozesse/landkarte-anpassung-server.ts): NUR die Abweichungen der Landkarte von der Vorgabe je Haushalt.
  mit(H('prozesse-landkarte--*', 'Landkarte der Prozesse angepasst: Namen, Sätze und Töne der Bereiche, eigene Bereiche, je Kachel (Prozess-Kennung) Bereich, Beschriftung, ausgeblendet, Reihenfolge je Bereich — nur Abweichungen von der Vorgabe. Geschäftswissen, keine Daten Dritter; Person nur als Speichername (wer zuletzt geändert hat).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO — Organisation der eigenen Abläufe durch die Mitglieder des Haushalts; Person nur als Speichername',
    art15: 'alle Konten des Haushalts sehen die angepasste Landkarte unter Prozesse (GET /api/prozesse/landkarte); Daten Dritter stehen hier nicht',
    loeschfrist: 'bis „Auf Vorgabe zurück“ bzw. die Instanz gelöscht wird; Konto löschen tilgt den Speichernamen („[gelöscht]“)',
    kategorie: ['vertraulich'],
  }),
  // Prozesse · Stellschrauben der festen Prozesse (22.10., lib/prozesse/stellschrauben-werte-server.ts): NUR Abweichungen von der Vorgabe je Haushalt.
  mit(H('prozesse-stellschrauben--*', 'Stellschrauben der festen System-Prozesse: Uhrzeit/Wochentag/an-aus je Head-Modus, Fenster des Monatsabschlusses, Haltezeit und Gültigkeit des Mail-Links der Buchung, Schwellen der Kapazität, Abstand der Fortschritts-Reports — nur Zahlen und Schalter, nur Abweichungen von der Vorgabe. Keine Daten Dritter; Person nur als Speichername (wer zuletzt geändert hat).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO — Organisation der eigenen Abläufe durch die Mitglieder des Haushalts; Person nur als Speichername',
    art15: 'alle Konten des Haushalts sehen die Werte im Steckbrief der Prozesse (GET /api/prozesse/landkarte, /api/prozesse/stellschrauben); Daten Dritter stehen hier nicht',
    loeschfrist: 'bis ein Wert auf die Vorgabe zurückgesetzt bzw. die Instanz gelöscht wird; Konto löschen tilgt den Speichernamen („[gelöscht]“)',
    kategorie: ['vertraulich'],
  }),
  // Prozesse · eigene Vorlagen (22.10., lib/prozesse/eigene-vorlagen-server.ts): Struktur und Texte eines Prozesses als Vorlage des Haushalts — ohne Personen, ohne Fall-Daten.
  mit(H('prozess-vorlagen--*', 'Eigene Vorlagen der Prozesse je Haushalt: Name, Beschreibung, Bereich, Fall-Art und die Definition (Phasen, Bausteine, Masken-Werte als Textvorlagen mit Platzhaltern, Zettel ohne Verfasser) — Personen nur als Rolle („Zuständig im Fall“), kein Eigner, kein „läuft als“, keine Versionen, keine Läufe, keine Fall-Daten. Wer sie gespeichert hat: Speichername.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO — Organisation der eigenen Abläufe durch die Mitglieder des Haushalts; Person nur als Speichername',
    art15: 'alle Konten des Haushalts sehen die eigenen Vorlagen in der Galerie „Aus Vorlage anlegen“ (GET /api/prozesse/werkstatt?vorlagen=1); Daten Dritter stehen hier nicht',
    loeschfrist: 'bis der Haushalt die Vorlage löscht bzw. die Instanz gelöscht wird; Konto löschen tilgt den Speichernamen („[gelöscht]“)',
    kategorie: ['vertraulich'],
  }),
  mit(E('prozesse-webhook--*', 'Webhooks der Prozesse: je Prozess die öffentliche Adresse (pw-…) und NUR der Fingerabdruck (SHA-256) des Schlüssels, scharf ja/nein, Zähler; dazu die angenommenen Eingänge (nur die Felder des Schemas am Auslöser — fremder Text, kann Personen nennen, z. B. ein Formular). Art. 17: Eingänge, die die Person nennen, fallen weg (person-weitere.ts).', 'ereignisse'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO — Anfragen und Meldungen, die ein Fremdsystem im Auftrag des Haushalts schickt (z. B. Formular der eigenen Website); nur die Felder des Schemas, der Rest wird verworfen',
    art15: 'Kontakt: die Auskunft zählt die Eingänge, die die Person nennen (weitere Speicher); Konten des Haushalts sehen Adresse und Zähler in der Werkstatt, nie den Schlüssel',
    loeschfrist: 'Eingänge nach der Frist „ereignisse“ (Vorgabe 30 Tage, Stammdaten › Datenschutz) im täglichen Löschfristen-Lauf; Adresse und Fingerabdruck bis „Webhook entfernen“ bzw. Archivieren des Prozesses',
  }),
  // Prozesse · Läufe (21.10., Etappe C1, lib/prozesse/lauf-server.ts): je Haushalt des Inhabers, nur Business. Je Lauf NUR Kennungen und Status (Punkt 98).
  mit(T('prozess-laeufe--*', 'Läufe der Prozesse: je Lauf Prozess, Version, Fall (Kennung: Lead/Deal/Mandat/Firma/Event/Kampagne), Kennungen aus dem auslösenden Ereignis (Kontakt, Firma, Deal …), je besuchtem Schritt Status, Zeitpunkte, Kosten und die Kennungen der Wirkungen (Aufgabe, Vorschlag, Teil-Lauf) — nie Texte, Namen oder Adressen (die stehen in Aufgabe, Vorschlag bzw. Akte). Dazu je Prozess Einstellungen (Budget, Flutschutz, Ziel/Abbruch), Zähler, der Verlauf (wer schaltete scharf, Gründe von Hand) und die Testfälle (22.10.: Kennung des Falls bzw. „Beispiel“ und die erwartete Statusfolge je Knoten — kein Name, kein Inhalt, kein „von“). Art. 17: Kennung der Person → „[gelöscht]“, der Lauf endet (Fall weg); Konto löschen: Speichername → „[gelöscht]“.', 'prozess-laeufe'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO — Durchführung der Geschäftsabläufe (Kundengewinnung, Übergabe, Fulfillment) durch die Mitglieder des Haushalts; Dritte nur als Kennung',
    art15: 'Kontakt: die Auskunft zählt die Läufe, die seine Kennung tragen (weitere Speicher); Konten des Haushalts sehen die Läufe unter Prozesse (GET /api/prozesse/laeufe) — nur Kennungen und Status',
    loeschfrist: 'beendete Läufe nach der Frist „prozess-laeufe“ (Vorgabe 12 Monate ab Ende, Stammdaten › Datenschutz) im täglichen Löschfristen-Lauf; offene Läufe bleiben, bis sie enden (Art. 18/Werbesperre beenden sie sofort)',
  }),
  K('crm-scoring', 'Scoring-Einstellungen des CRM (Kriterien, Stufen, Schwellen MQL/SQL) samt früheren Fassungen und Vermerk wer/wann — keine Personendaten (Leads tragen ihre Antworten selbst, in crm/kontakte).'),
  // Restpunkte (24.10., lib/crm/vorlagen-anpassung-server.ts): Vorlagen der Markttraktion je Haushalt — nur Abweichungen von den Vorgaben im Code und eigene Kopien.
  K('kampagnen-vorlagen--*', 'Playbooks der Kampagnen je Haushalt: Abweichungen von den Vorgaben (Name, Texte, Kanal, Segment-Vorschlag als Kennung, Nachfass-Schritte) und eigene Kopien — Geschäftswissen, keine Personendaten (wer geändert hat, steht nur im Änderungsprotokoll); Rechtshinweise bleiben im Code.'),
  // Vertrieb mit Manni (19.12., lib/crm/einwaende-server.ts): eigene Antworten je Einwand-Art — gelesen mit Vorgabe aus dem Code, nie Personendaten.
  mit(K('einwand-antworten--*', 'Eigene Antwortvorschläge je Einwand-Art (Preis, Budget, Anbieter …) des Haushalts — ersetzen die Vorgaben im Code; nur eigene Sätze, keine Personendaten, keine Texte Dritter.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO (eigene Vertriebsunterlagen) — enthält keine personenbezogenen Daten',
    art15: 'keine Personendaten',
    loeschfrist: 'solange der Haushalt eigene Antworten pflegt (Einstellung, wird beim Entfernen der Instanz gelöscht)',
  }),
  // Kundengewinnung 2.6 · D (22.12., lib/crm/einwand-statistik-server.ts): wie oft welche Einwand-Art bzw. Antwort-Art vorkam — nur Kategorien und
  // Zahlen je Monat plus pseudonyme Marken (HMAC der Gesprächs-Kennung) gegen Doppelzählung; nie Wortlaut, Namen, Adressen oder Kontakt-Kennungen.
  mit(K('einwand-statistik--*', 'Einwand-Bibliothek des Haushalts: Häufigkeit je Einwand-Art (Preis, Budget, Anbieter …) und je Antwort-Art (Interesse, später, Abmeldung …) je Monat, gezählt aus eingeordneten Antworten und Gesprächs-Auswertungen — nur Kategorien und Zahlen, keine Wortlaute Dritter; Marken gegen Doppelzählung nur als HMAC-Fingerabdruck der Gesprächs-Kennung.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO (Auswertung der eigenen Vertriebsarbeit) — Zahlen je Kategorie, keine Inhalte',
    art15: 'keine Personendaten (Marken sind nicht auf eine Person rückführbar ohne den Pepper und die Gesprächs-Kennung)',
    loeschfrist: 'Monate älter als 24 Monate fallen beim nächsten Schreiben weg (Zahlen und Marken)',
  }),
  // Meeting-Automatik (23.12., lib/manni/meeting-automatik.ts): welche Protokolle Manni schon im Hintergrund ausgewertet hat — nur Protokoll-Kennung,
  // Zeitpunkt, Ergebnis-Art, Anzahl Karten. Kein Wortlaut, keine Namen, keine Kontakt-Kennungen.
  mit(K('meeting-auswertung--*', 'Meeting-Automatik des Haushalts: Merker je Protokoll-Kennung (mt-…), wann Manni es im Hintergrund ausgewertet hat, mit Ergebnis-Art (Karten · nichts · übersprungen · Fehler) und Anzahl der Karten — keine Inhalte, keine Personendaten; die Karten selbst liegen im Freigabe-Stapel.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO (eigene Vertriebsarbeit nachbereiten) — nur technische Merker',
    art15: 'keine Personendaten',
    loeschfrist: 'Einträge älter als 30 Tage fallen beim nächsten Schreiben weg',
  }),
  K('event-vorlagen--*', 'Vorlagen eigener Abende je Haushalt: Abweichungen von den Vorgaben (Name, Beschreibung, Uhrzeit, Plätze, Soll-Mischung, Ablauf, Checkliste, Budget-Posten ohne Beträge) und eigene Kopien — keine Personendaten.'),
  K('traktion-verlauf', 'Markttraktion-Kennzahlen je Tag (nur Zahlen).'),
  // Brevo (13.11., Paket A, lib/brevo/): MAKE OS holt aus Brevo NUR Summen je Tag — keine Kontakte, keine Namen, keine Inhalte.
  K('brevo-kennzahlen', 'Kennzahlen aus Brevo je Tag (nur Zahlen und Gründe „keine Daten“, 400 Tage), Abgleich-Zustand (Zeitpunkte, kurzer Fehlertext, Pause, Zahl der Anfragen, 8 Zeichen Fingerabdruck eines abgelehnten Schlüssels — nie der Schlüssel) und der Aufbau in Brevo (Kennungen und Bezeichnungen der Pipelines, Stufen und Task-Typen) für die Zuordnung — keine Personendaten.'),
  K('brevo-vorlagen', 'Angaben zu den transaktionalen Mail-Vorlagen in Brevo (13.11. spät, lib/brevo/vorlagen-server.ts): Kennung, Name, Kürzel/Gruppe aus dem Namensanfang, Betreff, aktiv, Namen der Platzhalter, Zeitpunkt der letzten Änderung in Brevo, Stand und wer zuletzt geholt hat (Speichername) — nie der Mailtext, keine Empfänger, keine Personendaten Dritter.'),
  K('brevo-attribute', 'Die Kontakt-Attribute des Brevo-Kontos (15.11., lib/brevo/lead-daten-server.ts, Homepage-Leads): je Attribut Name, Art und die Bezeichnungen der Auswahl-Werte, dazu der Zeitpunkt des Lesens — Zwischenspeicher für sechs Stunden, damit nur gesendet wird, was Brevo kennt. Keine Kontakte, keine Personendaten.'),
  K('brevo-schreibbudget', 'Gemeinsames Stundenfenster aller schreibenden Aufrufe an Brevo (Prüfung 13.11., lib/brevo/schreibbudget.ts): Beginn des Fensters, Zahl der genommenen und der abgewiesenen Plätze — nur Zahlen und ein Zeitpunkt, keine Personendaten.'),
  mit(H('brevo-einstellungen', 'Einstellungen der Brevo-Anbindung (je Instanz, schreibt nur ein Inhaber): Pipeline, Zuordnung der Brevo-Stufen zu unseren Kategorien mit Quote, Herkunfts-Feld und Marketing-Werte, Gesprächs-Task-Typen, Listen-Kennungen, CRM-Quelle und die Zuordnung Brevo-Nutzer (Kennung) → Konto (Speichername) — nur Kennungen, keine Namen oder Adressen.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO (Beschäftigtendaten: § 26 BDSG) — Zuordnung der eigenen Brevo-Nutzer zu den Konten für Kennzahlen je Person; Dritte kommen nicht vor',
    art15: 'Konten des Haushalts sehen die Zuordnung unter Markttraktion (GET /api/brevo); Konto löschen nimmt das Konto aus der Zuordnung (kontoLoeschen › einstellungenOhneKonto)',
    loeschfrist: 'bis der Inhaber die Zuordnung ändert bzw. die Brevo-Anbindung entfernt (das Entfernen der Anbindung am Server lässt den Bestand stehen; Löschen von Hand)',
    kategorie: ['beschaeftigte'],
  }),
  // Brevo Paket C (13.11., lib/brevo/gewonnen-server.ts): Karten „Neuer Kunde: Projekt starten“ — bis zum Klick die EINZIGE Stelle mit Firma/Kontakt des Deals.
  mit(E('brevo-gewonnen--*', 'Karten „Neuer Kunde: Projekt starten“ je Haushalt: je gewonnenem Brevo-Deal Deal-Kennung, Stufe, Deal-Name, Betrag, Firma (Name, Webseite, Adresse, Brevo-Kennung), Ansprechpartner (nur Vorname, Nachname, E-Mail und Brevo-Kennung — kein Telefon, keine Position), zuständiges Konto, Status und nach dem Start die Kennungen von Mandat/Firma/Kontakt/Projekt; dazu `gesehen` (nur Deal-Kennungen → Stufe), Abgleich-Zustand und Zähler. Art. 17: Karten, die die Person nennen, raus (lib/crm/person-weitere.ts).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO — Durchführung des gewonnenen Auftrags (Projekt, Mandat, Fulfillment); die Daten kommen aus dem eigenen CRM (Brevo), Art. 14 ist dort erfüllt',
    art15: 'Kontakt-Auskunft (Art. 15) zählt die Karten, die die Person nennen (weitere Speicher); Konten des Haushalts sehen die Karten unter Markttraktion (GET /api/brevo/gewonnen, „nur Business“ nur die eigenen)',
    loeschfrist: 'offene Karten bis „Projekt starten“ oder „Verwerfen“; entschiedene Karten 90 Tage nach der letzten Änderung (fallen beim nächsten Abgleich heraus, `entschiedeneAufraeumen`); Art. 17 sofort; `gesehen` (nur Kennungen) bleibt',
  }),
  // Team-Konten (14.11., M8, lib/crm/team-vorschlaege.ts): „+ Person“ eines Team-Kontos traf eine vorhandene Person außerhalb seiner Freigabe.
  mit(E('team-vorschlaege--*', 'Vorschläge von Team-Konten je Haushalt: die Eingabe „+ Person“ (Vor-/Nachname, Mail, Telefon, Position, LinkedIn, Anrede, nächster Schritt), Kartei-Kennung der vorhandenen Person, Speichername des Team-Kontos, Status, Zeitpunkte, entscheidendes Konto. Art. 17: Vorschläge, die die Person betreffen (Kennung oder Adresse), raus (lib/crm/person-bestaende.ts, Schritt „weitere“).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO — die Inhaber entscheiden, ob eine schon erfasste Person dem Team-Konto zugeordnet oder um dessen Angaben ergänzt wird (Pflege der eigenen Kartei, Vertraulichkeit gegenüber Team-Konten)',
    art15: 'Kontakt-Auskunft (Art. 15) listet die Vorschläge der Person (`teamVorschlaege`: Tag, Status, Eingabe); lesen und entscheiden nur Inhaber (GET/POST /api/team/vorschlaege) — das Team-Konto sieht nur „an Inhaber weitergegeben“',
    loeschfrist: 'offene Vorschläge 90 Tage nach Anlage, entschiedene 30 Tage nach der Entscheidung (bereinigt bei jedem Schreiben und im Löschfristen-Lauf, `teamVorschlaegeAufraeumen`); Art. 17 sofort',
  }),
  // Brevo Paket E (13.11., lib/brevo/ausgang.ts): Ausgang MAKE OS → Brevo — Aufträge tragen nur Kennungen (Kontakt, Deal, Mandat), die Formular-Art und
  // erlaubte Ereignis-Merkmale (Check-Art, Datum, Link-Typ); Name/Adresse liest der Takt erst beim Senden frisch aus der Kartei.
  mit(E('brevo-ausgang', 'Ausgang MAKE OS → Brevo (Warteschlange je Instanz): je Auftrag Art (Kontakt anlegen/aktualisieren, Ereignis, Abschluss am Deal, seit 15.11. Homepage-Lead), Kontakt-Kennung, Formular-Art, Ereignis-Name mit Merkmalen Check-Art/Datum/Link-Typ, bei Homepage-Leads die Fakten des Ereignisses (wie im Probelauf: Kennungen, Zahlen, Tage, Bezeichnungen aus den eigenen Katalogen), Brevo-Deal-Kennung und Mandats-Kennung, Status, Versuche, Zeitpunkte, kurzer Grund; nach dem Senden nur noch Kennungen und Status. Nie Antworten, Ergebnistexte, Beträge oder Adressen. Art. 17: Aufträge der Person raus (lib/crm/person-weitere.ts).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Anfrage, Buchung, Auftrag) bzw. lit. a (Newsletter- oder Marketing-Liste nur mit Einwilligung mit vollem Nachweis) — Übermittlung an das eigene CRM (Brevo, Auftragsverarbeiter); Art. 18, Werbesperre und Sperrliste verhindern das Senden',
    art15: 'Kontakt-Auskunft (Art. 15) zählt die Aufträge der Person (weitere Speicher); was in Brevo liegt, zeigt Brevo',
    loeschfrist: '30 Tage nach Erledigung bzw. Anlage (Morgenlauf, Schritt „brevo-ausgang“, `ausgangFristLauf`); Art. 17 sofort',
  }),
  // Brevo P5 (14.11., lib/brevo/probelauf.ts): Probelauf „würde an Brevo gehen“ — Änderungen in Brevo, deren Schalter aus ist (Lead gewonnen, Sperre).
  mit(E('brevo-probelauf', 'Probelauf der Brevo-Änderungen (je Instanz): je Eintrag Funktion (Lead gewonnen · Sperre · seit 15.11. die Homepage-Leads je Kanal), Zeitpunkt, Grund (Schalter aus · Schreiben aus), Kontakt-Kennung, Deal-Kennung, Gesellschaft und die Namen der Felder, die in Brevo gesetzt würden; bei Homepage-Leads dazu die Fakten des Ereignisses (Check: Art, Stufe, Punkte, Bereichswerte, Lead-Bewertung, Bezeichnungen der gewählten Profil-Antworten; Termin: Tag, Titel der Buchungsseite, Status; Vorlage/Baustein: Kennung und Titel aus dem Katalog; Newsletter: Tag der Bestätigung; Nachricht: Kennung des Anlasses). Nie Adressen, Namen, Beträge, freie Texte oder einzelne Antworten. Art. 17: Einträge der Person raus (lib/crm/person-weitere.ts).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO — Nachweis, was ohne Freigabe der Inhaber an Brevo gegangen wäre; es geht nichts an Brevo',
    art15: 'Kontakt-Auskunft (Art. 15) zählt die Einträge der Person (weitere Speicher)',
    loeschfrist: '90 Tage nach Anlage (Morgenlauf, Schritt „brevo-probelauf“, `probelaufFristLauf`), Leeren durch den Inhaber jederzeit; Art. 17 sofort',
  }),
  // Brevo als Versand (14.11., lib/brevo/newsletter-liste.ts): wen MAKE OS auf die Newsletter-Liste in Brevo gesetzt hat — nur dafür, ihn wieder herunterzunehmen.
  mit(E('brevo-newsletter-liste', 'Newsletter-Liste in Brevo, soweit MAKE OS sie führt: je Kontakt-Kennung die E-Mail-Adresse, die Brevo-Listen-Kennung und seit wann; `ausstehend` = nach Art. 17 nur noch die Adresse unter einem Fingerabdruck, bis der Takt sie in Brevo von der Liste genommen hat; dazu der letzte Abgleich (Zeitpunkt, Speichername der Person, Liste, nur Zahlen). Keine Namen, keine Inhalte. Art. 17: Eintrag der Person → ausstehend (lib/crm/person-weitere.ts).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. a DSGVO — Newsletter nur mit Einwilligung mit vollem Nachweis (Double-Opt-in); Übermittlung an Brevo (Auftragsverarbeiter) als Versand; Widerruf, Werbesperre, Art. 18 und Sperrliste nehmen die Person im nächsten Takt herunter (Art. 7 Abs. 3, Art. 21 Abs. 3 DSGVO)',
    art15: 'Kontakt-Auskunft (Art. 15) zählt den Eintrag der Person (weitere Speicher); was in Brevo liegt, zeigt Brevo',
    loeschfrist: 'solange die Person auf der Liste steht — fällt weg, sobald der Takt sie in Brevo heruntergenommen hat (Widerruf, Werbesperre, Art. 18, Sperrliste, Art. 17)',
  }),
  // Brevo-Rückmeldungen (13.11., lib/brevo/rueckmeldung*.ts): Webhook Brevo → MAKE OS (zugestellt, geöffnet, geklickt, Bounce, Spam, Abmeldung).
  mit(E('brevo-rueckmeldungen', 'Rückmeldungen aus Brevo je Kontakt-Kennung: die jüngsten Mails (höchstens 30) mit Brevo-Message-/Kampagnen-/Vorlagen-Kennung, Kampagnen-Name und dem ersten Tag je Stufe (zugestellt, geöffnet, geklickt, verzögert, unzustellbar, blockiert, Spam, abgemeldet); dazu Zähler je Art (nur Zahlen) und `gesehen` (nur Fingerabdrücke der Ereignisse, 30 Tage, Idempotenz). Nie Adressen, Betreff, Links oder IP. Art. 17: Eintrag der Person raus (lib/crm/person-weitere.ts).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO (Zustellbarkeit und Wirkung der eigenen Mails prüfen, Rückläufer erkennen) bzw. lit. c i. V. m. Art. 21 Abs. 3 DSGVO und § 7 UWG (Abmeldung/Spam-Beschwerde sofort als Werbesperre beachten)',
    art15: 'Kontakt-Auskunft (Art. 15) zählt den Eintrag der Person (weitere Speicher); die Akte zeigt die Stufen der jüngsten Mails (GET /api/brevo/rueckmeldung/kontakt)',
    loeschfrist: 'Mails 365 Tage nach dem ersten Ereignis, `gesehen` 30 Tage (bei jedem Abarbeiten, `standAufraeumen`); Art. 17 sofort',
  }),
  mit(E('brevo-rueckmeldung-eingang', 'Eingangs-Schlange der Brevo-Rückmeldungen: je Ereignis Fingerabdruck, Art, E-Mail-Adresse (zum Zuordnen), Brevo-Message-/Kampagnen-/Vorlagen-Kennung, Kampagnen-Name, Zeitpunkt — nur bis zum Abarbeiten (Sekunden bis wenige Minuten, Rückfall Takt). Art. 17: wartende Ereignisse der Person raus.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO bzw. lit. c i. V. m. Art. 21 Abs. 3 DSGVO (wie brevo-rueckmeldungen) — Zwischenablage, damit keine Meldung von Brevo verloren geht',
    art15: 'Kontakt-Auskunft (Art. 15) zählt wartende Ereignisse der Person (weitere Speicher)',
    loeschfrist: 'bis zum Abarbeiten (nach `after` bzw. im nächsten Takt); seit 14.11. auch die Nacharbeit (Sperrliste, Firmen, Liste „ohne Kontakt“, Klärung „unklar“) bis zum gelungenen Schritt; Art. 17 sofort',
  }),
  // Brevo — Rückmeldungen ohne Kontakt (14.11., N1, lib/brevo/unzugeordnet.ts): damit keine Rückmeldung ins Leere läuft.
  mit(E('brevo-unzugeordnet', 'Rückmeldungen aus Brevo an Adressen ohne (eindeutigen) Kontakt: je Adresse die Adresse (nur im Bestand, Antworten zeigen sie maskiert), ein Fingerabdruck als Schlüssel, Zähler je Art (zugestellt, Rückläufer, Abmeldung …), erstes/letztes Ereignis, „mehrdeutig“, ggf. „ignoriert am“; dazu die Zahl der über der Obergrenze verworfenen. Keine Namen, keine Inhalte. Art. 17: Einträge mit einer Adresse der Person raus (lib/crm/person-weitere.ts).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO (Zustellbarkeit und Widersprüche nachhalten, damit eine Abmeldung auch ohne Kontakt wirkt) bzw. lit. c i. V. m. Art. 21 Abs. 3 DSGVO',
    art15: 'Kontakt-Auskunft (Art. 15) zählt Einträge mit einer Adresse der Person (weitere Speicher); die Brevo-Karte zeigt die Liste nur maskiert (GET /api/brevo/unzugeordnet)',
    loeschfrist: '90 Tage nach dem letzten Ereignis (Morgenlauf, Schritt „brevo-unzugeordnet“, `unzugeordnetFristLauf`); zugeordnet/angelegt sofort; Art. 17 sofort',
  }),
  K('finanzchef-einstellung', 'Einstellungen des Finanzchefs.'),
  K('performance--*', 'Wachstums-Score je Person (Zahlen) — Altbestand, wird seit 21.10. nicht mehr geschrieben.'),
  K('flaeche', 'Anordnung der Flächen (Erstkonto).'),
  K('flaeche--*', 'Anordnung der Flächen je Person.'),
  K('hoi-aussen', 'Außenprüfung des Head of IT (Zeiten, Status).'),
  K('hoi-csp', 'CSP-Meldungen des Browsers (Adressen der App, keine Personen).'),
  K('ki-stand', 'Stand der Modell-Anbindung (Guthaben, Fehlerzeit).'),
  K('stimme-verbrauch', 'Mannis Stimme aus der Wolke (21.12.): nur Monat und Zahl der vorgelesenen Zeichen für die Monatsgrenze — nie Text (lib/sprache/stimme-wolke-server.ts).'),
  K('welt-briefing', 'Morgen-Briefing über der Welt (18.12., B1): Feed-Adressen der Instanz und die Überschriften des letzten Abrufs öffentlicher Nachrichten (Titel, Link, Zeit, Quelle, Ort) — jeder Abruf ersetzt sie, nur 36 h; kein Personenbezug.'),
  K('brain-bruecke--*', 'Einstellung der App → Brain-Brücke je Haushalt.'),
  mit(K('brain-loops--*', 'Wissens-Loops des Brains je Haushalt (22.12., lib/brain/wissens-loops-server.ts): Schalter an/aus und Takt je Loop, Tagesbudget, optional eine Region, Laufstand (Zeitraum, Status, Kennungen der abgelegten Inbox-Vorschläge, Fehlerzähler) und wer die Einstellung zuletzt geändert hat (Speichername) — keine Inhalte, keine Personen Dritter.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. f DSGVO (Betrieb der eigenen Wissensbank; nur Speichername der ändernden Person als Nachweis)',
    art15: 'Brain › Loops zeigt dem Haushalt den ganzen Stand (GET /api/brain/loops)',
    loeschfrist: 'solange die Instanz betrieben wird; der Laufstand wird bei jedem Lauf je Loop überschrieben, „geändert von“ bei jeder Änderung',
  }),
  K('brain-app-spiegel', 'Riegel des _App-Spiegels (Tag + Stände).'),
  K('business-einstellungen', 'Einstellungen des Business-Index.'),
  K('business-verlauf', 'Verlauf des Business-Index (Zahlen).'),
  K('zoe-chargen--*', 'Manni-Chargen: nur Kennungen von Aufgaben/Vorschlägen und Feldstände, keine Texte.'),
  K('aufgaben-dateien--*', 'Aufgaben-Ablage (Dateien zu Aufgaben, lib/dateien/aufgaben-ablage.ts) — Kontakt-Dateien liegen in crm-dateien--*.'),
  // Datenschutz-Einrichtung der Instanz (05.10., lib/datenschutz/einrichtung.ts): Verantwortlicher (Name/Firma, Anschrift, Kontakt, ggf.
  // Datenschutzbeauftragter — Pflichtangabe nach Art. 13/30) und das Empfänger-/AVV-Register (Firmen, keine Personen Dritter).
  mit(H('datenschutz-einrichtung', 'Datenschutz-Einrichtung: Verantwortlicher (Name/Firma, Anschrift, Kontakt-Mail, optional Telefon, Vertretung, Datenschutzbeauftragter) und Empfänger/Auftragsverarbeiter mit AVV-Nachweis — schreibt nur der Inhaber (Einstellungen › Datenschutz), Protokoll nur mit Feldnamen.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. c DSGVO (Pflichtangaben Art. 13 Abs. 1 lit. a/b, Art. 30 Abs. 1 lit. a, Nachweis Art. 5 Abs. 2, Art. 28)',
    art15: 'Einstellungen › Datenschutz zeigt dem Haushalt des Inhabers alles; die Angaben stehen in jeder Auskunft (GET /api/crm/datenschutz › verantwortlich) und im Verzeichnis-Export',
    loeschfrist: 'solange die Instanz betrieben wird; der Inhaber ändert bzw. leert die Angaben jederzeit (frühere Fassungen nur in den Sicherungen, bis zu 12 Monate)',
  }),
  // Ereignisse (09.10., E1 „Ereignisstelle“, lib/ereignisse): NUR Kennungen (Mail-, Buchungs-, Deal-, Aufgaben-Kennung, Kontakt-/Firmen-Kennung im
  // Bezug), Art, Bereich, für wen sichtbar, Zeitpunkt — nie Betreff, Text, Beträge, Namen oder Adressen. Rollend nach Frist „ereignisse“.
  mit(E('ereignisse--*', 'Ereignisse für die Agenten je Haushalt (neue Mail, Zahlungseingang, Deal-Stufe, Anfrage, Absage, An Manni gegeben) — Art. 17: Einträge mit der Kennung der Person fallen weg (person-weitere.ts); Konto löschen: Einträge NUR dieser Person fallen weg.', 'ereignisse'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Nutzung der Software durch die Kontoperson: Agenten reagieren auf eigene Daten); Kennungen Dritter Art. 6 Abs. 1 lit. f (eigene Arbeit organisieren, nur Kennungen)',
    art15: 'nur Kennungen — die Auskunft eines Kontakts zählt die Einträge, die seine Kennung tragen (weitere Speicher); Inhalte stehen in der Quelle (Postfach, Kartei, Finanzen)',
    loeschfrist: 'Frist „ereignisse“ (Vorgabe 30 Tage, Stammdaten › Datenschutz): ältere Einträge fallen beim nächsten Ereignis und im täglichen Löschfristen-Lauf weg; ein Agent reagiert höchstens 72 Stunden darauf',
  }),
  // Pannen-Register (05.10., Zusatz; Art. 33 Abs. 5): nur Kategorien/Anzahl Betroffener, keine Namen; nur der Inhaber.
  mit(H('datenschutz-pannen', 'Pannen-Register (lib/datenschutz/pannen.ts): Kenntnis, Beschreibung, Art, Betroffene nur als Kategorien/Anzahl, Datenkategorien, Risiko, Meldung an die Behörde, Benachrichtigung, Maßnahmen, Abschluss, wer — liest und schreibt nur der Inhaber.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. c DSGVO i. V. m. Art. 33 Abs. 5 (Dokumentationspflicht)',
    art15: 'Einstellungen › Datenschutz › Pannen-Register (nur Inhaber); Betroffene sind dort nicht namentlich geführt',
    loeschfrist: 'abgeschlossene Pannen 36 Monate ab Abschluss (Frist „pannen“, einstellbar 12–120 Monate); offene bleiben',
  }),
  K('datenschutz-grabsteine', 'Marke „Grabsteine zuletzt angewendet“ (Fingerabdruck der Grabstein-Datei, Zahl).'),
  K('datenschutz-migration', 'Marke der Umrechnung v1 → v2 je Pepper (nur Zahlen).'),
  // ── Lücken aus der Bestandsaufnahme der privaten App (27.11., PRIVAT_APP_BESTAENDE.md): Namen entstehen über Funktionen oder sind Ordner/Dateien,
  // der Scanner sah sie nicht. Keine neuen Bestände — sie liegen schon in `.data`, jetzt mit Behandlung, Bereich und Instanz-Art.
  K('privat-index--*', 'Privat-Index je Haushalt (lib/privat/speicher.ts über indexName() in lib/kennzahlen/speicher.ts): Rücklage, Schwellen, Verlauf — nur Zahlen.'),
  K('traktion-index', 'Traktions-Index (lib/crm/traktion-index.ts über indexName()): Schwellen und Verlauf der Markttraktion — nur Zahlen.'),
  mit(H('planung-neustart--*', 'Läufe „Neu anfangen“ je Haushalt (lib/planung/neustart.ts, lib/aufgaben/neustart-server.ts): archivierte Ziele (Titel, Fokus-Sätze) und Meilensteine des Haushalts, Aufgaben-Kennungen — zum Zurückholen.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Nutzung der Software durch die Kontopersonen des Haushalts)',
    art15: 'Aufgaben › Archiv › „Neu angefangen“ zeigt dem Haushalt jeden Lauf; zurückholen ganz oder einzeln',
    loeschfrist: 'solange der Haushalt die Läufe behält; Konto löschen tilgt die Person in den Einträgen (Speichername)',
  }),
  mit(H('finanzchef', 'Head of Finance Business (lib/finanzen/chef/stand.ts `standName`): Läufe, Freigabe-Liste der Vorschläge zu den Business-Gesellschaften, Einordnung.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO (eigene Buchführung und Planung der Gesellschaften)',
    art15: 'Finanzen › Head of Finance zeigt dem Haushalt des Inhabers Läufe und Vorschläge',
    loeschfrist: 'rollend: nur die letzten Läufe und offenen/entschiedenen Vorschläge (Dedup); angenommene Vorschläge leben als Aufgabe weiter',
  }),
  K('startflaeche', 'Altbestand der früheren Startfläche (Anordnung von Karten) — nur Kennungen, wird nicht mehr geschrieben.'),
  K('umgezogen', 'Marke `.data/umgezogen.json` (start.sh öffnet sonst den Server): Zeitpunkt und Ziel des Umzugs — keine Daten.'),
  mit(H('import-kd-finanz-*', 'Import-Kopien der Finanzen der Selbstständigkeit (Dateien in `.data`): Konten, Buchungen, Rechnungen des Einzelunternehmens zum einmaligen Übernehmen.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/c DSGVO (eigene Buchführung, § 257 HGB / § 147 AO für Belege)',
    art15: 'nur der Inhaber im Datenordner; übernommene Werte zeigt Finanzen › Privat › Selbstständigkeit',
    loeschfrist: 'nach der Übernahme entbehrlich — von Hand löschen; Aufbewahrungspflichten gelten für die übernommenen Werte',
  }),
  mit(H('bilder-gerichte', 'Ordner `<daten>/bilder-gerichte` (lib/ernaehrung/bilder.ts, BILD_ORDNER): Fotos zu Gerichten des Haushalts, verschlüsselt (AAD bilder-gerichte/<name>).'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b DSGVO (Nutzung der Software durch den Haushalt)',
    art15: 'Gesundheit › Ernährung › Gericht zeigt jedes Foto; der Haushalt entfernt es dort',
    loeschfrist: 'bis das Gericht bzw. das Foto entfernt wird',
  }),
  mit(H('dateien', 'Ordner `<daten>/dateien/<haushalt>/<kennung>.bin`: Inhalte der Dateiablagen (CRM, Aufgaben, Belege), verschlüsselt — zugeordnet NUR über die Metadaten crm-dateien--* und aufgaben-dateien--*.'), {
    rechtsgrundlage: 'wie der jeweilige Metadaten-Bestand (crm-dateien--*, aufgaben-dateien--*)',
    art15: 'über den Metadaten-Bestand (Akte, Aufgabe, Projekt) — der Ordner selbst wird nie direkt ausgeliefert',
    loeschfrist: 'mit dem Eintrag im Metadaten-Bestand (Art. 17 entfernt Datei und Eintrag zusammen); Belege § 257 HGB',
  }),
  mit(H('archiv', 'Ordner `<daten>/archiv` (lib/store/archiv.ts): Sicherheitskopien vor Umbauten, Umzügen und Zusammenführungen, verschlüsselt wie die Bestände.'), {
    rechtsgrundlage: 'Art. 6 Abs. 1 lit. b/f DSGVO (Datensicherheit, Art. 32; Rückweg nach Umbauten)',
    art15: 'Inhalte stehen in den Ausgangsbeständen; Art. 17 tilgt die Person auch in den Archiv-Kopien (archivTilgen)',
    loeschfrist: 'Frist „archiv-umzug“ (30 Tage) für Umzugs-Kopien; übrige Kopien von Hand',
  }),
  K('system', 'Ordner `<daten>/system`: Betriebsdateien der Instanz (Host-Lagebild, Sicherungs-Stand, Einrichtungs-Code) — nur Zähler und Zustände.'),
];

// ─── Bereich je Bestand (09.10. spät, Inventur in TRENNUNG_PRIVAT_BUSINESS.md) ─────────────────────────────────────────────
// Regel „im Zweifel gemischt“: was heute Privat und Business in EINEM Bestand hält — auch nur abgeleitet oder als Verweis —, steht
// unten in GEMISCHT mit dem Feld, das heute trennt. Eine Entscheidung oder ein Umbau nimmt einen Bestand heraus (Liste wird kürzer);
// ein neuer Bestand kommt nie dazu. Die Selbstständigkeit (kdc) gehört seit 05.10. zum Bereich Privat (lib/einheiten.ts) — deshalb
// sind Bestände gemischt, die sie zusammen mit den Business-Gesellschaften führen.

const IN_PRIVAT: readonly string[] = [
  // Warteliste der privaten Landingpage (28.11.) — gibt es nur in der privaten Instanz
  'warteliste',
  'familie--*', 'maki-spiele--*', 'wochen-check--*', 'monats-check--*', 'paar-chat--*', 'paar-gespraeche--*', 'paar-reden--*', 'paar-reden-abschrift--*', 'paar-zukunft--*', 'familienrunde--*', 'traumkarten-bilder', 'paar-start--*', 'sparziele--*', 'ernaehrung', 'ernaehrung-vorschlag', 'kompass', 'nordstern--*', 'gesundheit-takt',
  // Lauf-Spur des Privat-Bereichs (10.10., je Bereich ein Bestand — nie gemischt)
  'lauf-spur--privat--*',
  // Freigabe-Stapel, Fach Privat je Haushalt (18.12., lib/manni/stapel-ablage.ts) — ebenso Gedächtnis, Protokoll, Aufträge, Empfang (lib/manni/ablagen.ts)
  'zoe-stapel--*--privat', 'zoe-gedaechtnis--*--privat', 'zoe-protokoll--*--privat', 'zoe-auftraege--*--privat', 'zoe-empfang--*--privat',
  // Geführte Abläufe, Bereich Privat je Haushalt (18.12., lib/ablauf)
  'ablaeufe--*--privat',
  // Fokus · Privat je Haushalt (10.10.), Prioritäten · Privat je Haushalt (10.10., Fokus-Steuerung)
  'fokus-privat--*', 'fokus-steuerung-privat--*',
  // Buchhaltung (02.11.): Regeln privat, der Privat-Einheit und ohne Gesellschaft (getrennt von buchungs-regeln--*)
  'buchungs-regeln-privat--*',
  // Lücken der Bestandsaufnahme (27.11.): Privat-Index, Fotos der Gerichte, Import-Kopien der Selbstständigkeit
  'privat-index--*', 'bilder-gerichte', 'import-kd-finanz-*',
  // Kennzahl-Wächter · Privat je Person (25.12.; Business liegt getrennt in IN_BUSINESS).
  'manni-waechter-privat--*',
];
const IN_BUSINESS: readonly string[] = [
  // Kampagne „Homepage“ und Kampagnen-Motor (31.10./01.11.): Funde und Mail-Stapel gehören zur Kundengewinnung.
  'kampagne-funde--*', 'kampagnen-post--*', 'kampagnen-motor-lauf', 'prozesse-motor-lauf', 'lead-mql-stand',
  // Follow-up-Regeln (19.12.): Nachfass-Mails an Kontakte der Markttraktion.
  'followup-regeln--*',
  // Manni-Autonomie · Business je Person (24.12.; Privat liegt getrennt in JE_PERSON — nie ein Bestand für beide).
  'manni-autonomie-business--*', 'manni-selbst-business--*',
  // Kennzahl-Wächter · Business je Person (25.12.; Privat liegt getrennt in IN_PRIVAT).
  'manni-waechter-business--*',
  // Einwand-Bibliothek (22.12., Kundengewinnung 2.6 · D): nur Kategorien und Zahlen je Monat.
  'einwand-statistik--*',
  // Meeting-Automatik (23.12.): Merker je Protokoll-Kennung, nur Zahlen.
  'meeting-auswertung--*',
  // Buchhaltung (02.11.): Regeln der Business-Gesellschaften — die übrigen liegen getrennt in buchungs-regeln-privat--* (lib/finanzen/buchhaltung/server.ts)
  'buchungs-regeln--*',
  // Kartei-Pflicht und Markttraktion (die Kartei selbst steht unter GEMISCHT — Entscheidungsfrage 2 im Plan)
  'crm-import-konflikte', 'crm-import-laeufe--*', 'crm-sperrliste--*', 'crm-loeschprotokoll', 'kennung-alias--*', 'datenschutz-migration',
  'netzwerk', 'kunden', 'stammdaten', 'prospects', 'crm-signale', 'crm-scoring', 'kampagnen-vorlagen--*', 'event-vorlagen--*', 'einwand-antworten--*', 'markttraktion-planung--*', 'social--*', 'social-verbindungen--*', 'social-lauf--*', 'social-linkedin-zustand', 'social-instagram-zustand', 'social-medien-links', 'social-community--*', 'social-werkstatt--*', 'produkt-treppe--*', 'traktion-verlauf', 'brevo-kennzahlen', 'brevo-einstellungen', 'brevo-gewonnen--*', 'brevo-ausgang', 'brevo-probelauf', 'brevo-attribute', 'brevo-schreibbudget', 'brevo-vorlagen', 'brevo-rueckmeldungen', 'brevo-rueckmeldung-eingang', 'brevo-unzugeordnet', 'brevo-newsletter-liste', 'uebergabe-journal--*', 'events-geloescht', 'team-vorschlaege--*',
  'netzwerken-erfassungen--*', 'visitenkarten--*', 'buchung--*', 'angebot-formular--*', 'vertrag-vorlagen--*', 'vertraege--*', 'check-sitzungen', 'check-einstellungen', 'newsletter-anmeldungen', 'website-eingang', 'newsletter-einstellungen', 'kontaktformular-einstellungen', 'bausteine-einstellungen', 'website-inhalt', 'baustein-bestellungen', 'head-*', 'heads-replay-*', 'content-entwuerfe', 'delegation-runde',
  // Wissen der Business-Heads, Fokus · Business je Haushalt und je Person (10.10.)
  'agenten-wissen--*', 'fokus-business--*', 'fokus-eigen-business--*',
  // Lauf-Spur des Business-Bereichs (10.10., je Bereich ein Bestand — nie gemischt)
  'lauf-spur--business--*',
  // Freigabe-Stapel, Fach Business je Haushalt (18.12., lib/manni/stapel-ablage.ts) — ebenso Gedächtnis, Protokoll, Aufträge, Empfang (lib/manni/ablagen.ts)
  'zoe-stapel--*--business', 'zoe-gedaechtnis--*--business', 'zoe-protokoll--*--business', 'zoe-auftraege--*--business', 'zoe-empfang--*--business',
  // Geführte Abläufe, Bereich Business je Haushalt (18.12., lib/ablauf)
  'ablaeufe--*--business',
  // Fokus-Steuerung · Business (10.10.): Themen je Haushalt, Soll-Zeit je Person
  'fokus-steuerung-business--*', 'fokus-soll-business--*',
  // Business-Postfächer und -Kalender (Google Workspace mit Domain-Prüfung, Microsoft 365, WhatsApp-Nummer nur im Business)
  'gmail-stand--*', 'gmail-text--*', 'kalender-google--*', 'kalender-umzug-sicherung--*', 'm365-postfach', 'microsoft-inbox', 'kemaris-calendar',
  'whatsapp-spiegel', 'whatsapp-zustand', 'whatsapp-medien',
  // Business-Medien, Team, Planungs-Einheiten, Business-Finanzen ohne Privat-Einheit
  'medien--*', 'team--*', 'planung-einheiten--*', 'finance', 'business-eroeffnung',
  // Unternehmen › Schild (10.10.): nur Business-Gesellschaften — getrennt vom gemischten Register; Head of Recht (10.10.) ebenso
  'unternehmen-schild--*', 'recht-check--*',
  // Gesundheits-Verlauf des Schilds (11.10.): nur Zahlen je Business-Gesellschaft
  'unternehmen-verlauf--*',
  // Fulfillment (10.10.): Vorlagen, Fälle, Kunde (Links/Antworten/Puls), Dossiers, Personenkarten und der Datei-Ordner — nur Business
  'fulfillment--*', 'fulfillment-faelle--*', 'fulfillment-kunde--*', 'fulfillment-dossiers--*', 'fulfillment-personen--*', 'fulfillment-unterlagen',
  // Prozesse (21.10., B1): Werkstatt und Webhooks — nur Business
  'prozesse--*', 'prozesse-webhook--*', 'prozesse-landkarte--*', 'prozess-vorlagen--*', 'prozesse-stellschrauben--*',
  // Prozesse · Läufe (21.10., C1) — nur Business
  'prozess-laeufe--*',
  // Lücken der Bestandsaufnahme (27.11.)
  'traktion-index', 'finanzchef',
];
const JE_PERSON: readonly string[] = [
  // Gesundheit (Art. 9) — Altbestand ohne Suffix gehört dem Inhaber
  'sport', 'sport--*', 'vitals', 'vitals--*', 'gesundheit-index', 'gesundheit-index--*', 'privat-score--*', 'haut', 'haut--*', 'streak', 'streak--*', 'health-log', 'health-log--*', 'journal', 'journal--*',
  'gesundheit-alltag', 'gesundheit-alltag--*', 'gesundheit-koerper', 'gesundheit-koerper--*', 'gesundheit-unterlagen', 'gesundheit-unterlagen--*', 'gesundheitszeit', 'gesundheitszeit--*',
  'gesundheit-einwilligungen', 'whoop-stand--*', 'whoop-verbindung--*', 'erholung--*',
  // Routinen 2 (10.10.): Zähler, Erinnerungs-Einstellung und Riegel je Person — wie der Gesundheits-Log
  'routinen-person--*',
  // Mein Fokus · Privat (10.10.), eigene Soll-Zeit · Privat (10.10., Fokus-Steuerung)
  'fokus-eigen--*', 'fokus-soll-privat--*',
  // Eigene Meilensteine an eigenen Zielen (10.10.) — immer Privat, je Person
  'meilensteine-eigen--*',
  // Zugänge und Kanäle der Person
  'google-verbindung--*', 'icloud-verbindung--*', 'kalender-icloud--*', 'postfaecher--*', 'postfach-zugang--*', 'oauth-tokens',
  // Weitere Google-Konten je Person (30.10.): Zugang und Spiegel gehören der Person
  'google-zusatz--*', 'kalender-google-zusatz--*',
  // „Belegt“-Spiegel (01.11.): nur Kennungen der eigenen Blöcke im eigenen Google-Kalender
  'kalender-belegt-spiegel--*',
  'zoe-kanal--*', 'zoe-whatsapp-medien',
  // eigene Einstellungen und eigene Ablagen
  'arbeitsmodus', 'arbeitsmodus--*', 'arbeitsrahmen--*', 'flaeche', 'flaeche--*', 'onboarding--*', 'ankommen--*', 'fokus-laufend--*',
  // Heute › Top 3 (10.10.): die eigene Festlegung des Tages — nur Aufgaben-Kennungen
  'heute-top3--*',
  // Manni-Autonomie (24.12.): eigene Stufen und das Protokoll der selbst erledigten Karten · Privat (Business liegt getrennt in IN_BUSINESS)
  'manni-autonomie-privat--*', 'manni-selbst-privat--*',
  // Planung mit Manni (31.10.): der eigene Wochenvorschlag
  'wochenvorschlag--*',
  // Was ist neu (18.10.): das zuletzt gesehene Update je Person
  'neuigkeiten--*',
  // Welt-Briefing (18.12., B1): nur der Tag, an dem es zuletzt lief
  'welt-briefing-gesehen--*',
  // Web-Push (18.12.): Abos je Person und Gerät — keine Inhalte
  'push-abos--*',
  // Inbox › Aufgaben-Vorschläge (10.10.): Merker je Person (nur Fingerabdrücke), Schalter „automatisch“
  'inbox-vorschlaege--*',
  'agenten-skills-privat--*', 'medien-privat--*', 'ki-tiefenbericht--*',
];
const INSTANZ: readonly string[] = [
  'konten', 'begruessungen', 'anmeldungen', 'telegram', 'oauth-states', 'google-oauth-zustand', 'google-zusatz-zustand', 'whoop-oauth-zustand', 'zoe-whatsapp-zustand',
  'ki-verbrauch', 'ki-einstellungen', 'ki-protokoll--*', 'ki-auftraege-offen', 'ki-stand', 'stimme-verbrauch', 'demo-instanz', 'backlog', 'bauplan-bilder',
  'protokoll-siegel', 'protokoll-pruefung', 'bauzeit', 'agents-config', 'brain-konsolidierung', 'brain-bruecke--*', 'brain-loops--*', 'brain-app-spiegel',
  'crm-loeschfristen', 'dashboard', 'filter', 'fokus-regler', 'labels', 'spaces', 'arbeitsplatz', 'kalender-einstellungen', 'kalender-sicherung',
  'onboarding', 'tagesstart', 'willkommen', 'anwesenheit', 'nutzung', 'client-fehler', 'absichten--*', 'anfragen-ergebnis',
  'wochenplan-uebernahme', 'zulieferer-uebernahme', 'hoi-meldung', 'hoi-durchsicht', 'hoi-aussen', 'hoi-csp',
  'datenschutz-einrichtung', 'datenschutz-pannen', 'datenschutz-grabsteine',
  // Lücken der Bestandsaufnahme (27.11.)
  'startflaeche', 'umgezogen', 'archiv', 'system',
  // Klärfach des Freigabe-Stapels je Haushalt (18.12.): Vorschläge ohne erkennbaren Bereich, bis „Bereich wählen“ sie ins Fach Privat bzw. Business
  // verschiebt — gehört keiner Seite (Instanz-Art „gemischt“ unten: wandert bei einer Teilung nie automatisch mit).
  // Morgen-Briefing über der Welt (18.12., B1): Quellen + Überschriften öffentlicher Feeds — keine Seite, kein Personenbezug
  'welt-briefing',
  'zoe-stapel--*--unklar',
  // ebenso die Fächer ohne Bereich der übrigen Manni-Bestände (18.12., lib/manni/ablagen.ts)
  'zoe-gedaechtnis--*--neutral', 'zoe-protokoll--*--unklar', 'zoe-auftraege--*--unklar', 'zoe-empfang--*--beide',
];
/** Gemischte Bestände (Stand 09.10.) → was heute trennt. Nur kürzer werden lassen (tests/trennung-bereiche.test.ts). */
export const GEMISCHT: Readonly<Record<string, string>> = {
  // ── Kartei und Markttraktion ──
  kontakte: 'kein Feld — Bereich einer Person nur abgeleitet (Firma → Deals/Mandate ihrer Gesellschaft, lib/manni/crm-sicht.ts); Kunden der Selbstständigkeit liegen in derselben Kartei',
  crm: 'Deal/Mandat/Angebot.gesellschaft (Selbstständigkeit = Privat), Event.fuer; Bereich einer Firma abgeleitet (bereichVonGesellschaft)',
  'crm-dateien--*': 'Bezug je Eintrag (Kontakt, Firma, Mandat, Rechnung, Angebot, Gesellschaft) → Gesellschaft; auch Rechnungs-PDFs der Selbstständigkeit',
  'gesellschaften--*': 'je Gesellschaft (Selbstständigkeit = Privat, kdv/ug/g-… = Business) — Steckbrief, Absender, Cap-Table, Verträge',
  'mandate-tabelle-laeufe': 'Lauf-Protokoll eingefügter Mandate (Mandat → Gesellschaft)',
  // ── Aufgaben und Planung ──
  tasks: 'Task/Project.spaceId (privat · kdc · kdv · ug · m-<firma>), eigene Status je Space; Vorlagen, Serien und Papierkorb über alle Spaces',
  'aufgaben-dateien--*': 'Feld bereich (privat/business, aus dem Space der Aufgabe) je Datei; die Dateien liegen im selben Ordner wie die CRM-Ablage',
  ordnung: 'orgs: Aufgabe → Ort (privat oder Gesellschaft) von Hand; Themen-Reihenfolge',
  'zoe-chargen--*': 'Kennungen von Aufgaben/Vorschlägen beider Bereiche',
  ziele: 'Ziel.space + einheit je Horizont; Fokus-Sätze je Space (privat:jahr / business:jahr)',
  'ziele-eigen': 'persönliche Ziele mit space je Horizont (Altname Erstkonto)',
  'ziele-eigen--*': 'persönliche Ziele mit space je Horizont',
  meilensteine: 'Meilenstein.space + einheit/mandatId (Bereich über wirksamerSpace)',
  'meilenstein-raum--*': 'Austausch je Meilenstein (Meilenstein → space)',
  routinen: 'Routine.space und Block.art (privat/business) + einheit',
  wochenplan: 'Altbestand (nur Archiv der Übernahme): Blöcke mit art privat/business',
  'wochenplan--*': 'Altbestand (nur Archiv der Übernahme): Blöcke mit art privat/business',
  'kapazitaet--*': 'zählt Arbeit, nicht Bereich: Zuweisungen Person × Mandat/Kunde auch der Selbstständigkeit (Privat-Einheit)',
  'kapazitaet-plan--*': 'Wochenpläne der Arbeit inkl. Selbstständigkeit (Posten nur als Kennung)',
  zeit: 'Schlüssel space:bereich je Tag; Fokus-Blöcke mit Einheit/Mandat',
  'zeit--*': 'Schlüssel space:bereich je Tag; Fokus-Blöcke mit Einheit/Mandat',
  performance: 'Altbestand (bis 21.10.): Wachstums-Score je Tag — Säulen Gesundheit/Familie (privat) und Business/Finanzen in einem Eintrag; seitdem getrennt (privat-score--*, business-verlauf)',
  'performance--*': 'Altbestand (bis 21.10.): Wachstums-Score je Tag — Säulen Gesundheit/Familie (privat) und Business/Finanzen in einem Eintrag; seitdem getrennt (privat-score--*, business-verlauf)',
  tageslauf: 'Tagesläufe: Ausrichtung mit Tagesform (Art. 9) und Business-Prioritäten in einem Text',
  'tageslauf--*': 'Tagesläufe: Ausrichtung mit Tagesform (Art. 9) und Business-Prioritäten in einem Text',
  // ── Kalender ──
  'calendar-cache': 'Kategorie/Kalender je Termin (privat, gemeinsam, holding, Google je Person) — Space über kalender-einstellungen',
  'kalender-icloud': 'iCloud-Spiegel des Haushalts — Space je Kalender aus kalender-einstellungen (privat, gemeinsam, Business)',
  'kalender-bezug': 'Bezug je Termin: Kontakt/Firma/Mandat/Deal/Event (Business) und Aufgabe (beide); der Termin liegt im privaten oder geschäftlichen Kalender',
  meetings: 'kein Feld — Bereich nur über den Termin (Kalender → Space)',
  'apple-reminders-cache': 'Altbestand: Erinnerungen-Listen vom Mac ohne Bereich (eingefroren, als Aufgaben übernommen)',
  'apple-contacts-cache': 'Altbestand: Adressbuch vom Mac ohne Bereich (eingefroren)',
  // ── Postfächer ──
  'imap-stand--*': 'mehrere Postfächer je Person in einem Bestand — postfachId → Bereich im Register postfaecher--*',
  'imap-text--*': 'mehrere Postfächer je Person in einem Bestand — postfachId → Bereich im Register postfaecher--*',
  'inbox-zustand--*': 'je Gespräch (Kennung → Postfach → Bereich) und Screener je Absender',
  'inbox-uebergaben--*': 'je Übergabe das Gespräch → Postfach → Bereich',
  'inbox-uebergaben': 'Datei-Ordner der Übergaben — je Datei die Übergabe → Gespräch → Postfach → Bereich',
  'inbox-geteilt--*': 'je Gespräch → Postfach → Bereich',
  'inbox-absender': 'Altbestand: Screener aller Postfächer ohne Bereich (abgelöst durch inbox-zustand--*)',
  'inbox-triage': 'Altbestand: Einstufungen von Mails aller Postfächer ohne Bereich',
  'inbox-status': 'Altbestand der alten Inbox: Zustand je Mail aller Postfächer ohne Bereich',
  'apple-mail-cache': 'Altbestand: Mail-Zwischenspeicher vom Mac (private und geschäftliche Postfächer, ohne Bereich)',
  // ── Finanzen und Steuern ──
  finanzplan: 'Rechnungen/Zahlungen/Merkposten/Konten je firmaId (Selbstständigkeit = Privat, kdv/ug = Business)',
  rechnungswesen: 'Nummernkreise je Gesellschaft (auch Selbstständigkeit)',
  'finanzen-plan--*': 'EIN Dokument je Haushalt, Pfade privat/business (businessSicht, privatTeil); Selbstständigkeit unter Privat',
  liquiplan: 'Planposten je Firma bzw. ausdrücklich privat (ohnePrivatPosten)',
  buchungen: 'Feld ort (privat · kdc · kdv · ug)',
  grundlage: 'V1-Export: Teile p (privat, Kredite), s (Selbstständigkeit), u (UG), b (Belege)',
  'business-abschluesse': 'Monatsabschlüsse je Firma — Selbstständigkeit (Privat) und Business-Gesellschaften, getrennt über bereichVonFirma',
  'abschluss-laeufe': 'Lauf-Protokoll je Gesellschaft (auch Selbstständigkeit)',
  'business-einstellungen': 'je Sicht — gespeicherte Werte der Selbstständigkeit (kdc) bleiben liegen',
  'business-verlauf': 'je Sicht — gespeicherter Verlauf der Selbstständigkeit (kdc) bleibt liegen',
  'finanzchef-einstellung': 'Steuer- und Rechtsform-Einstellungen für kdv UND kdc (Selbstständigkeit)',
  steuern: 'Einstellungen je Steuer-Firma (kdc, kdv) und die private Einkommensteuer',
  'haushalt-*--*': 'Haushaltsfinanzen: Posten/Belege je einheit (privat · kdc · kdv · ug); dazu haushalt-chef--* (Head of Finance Business + Haushalt)',
  'haushalt-umzug--*': 'Umzugskopie der Haushaltsfinanzen (wie haushalt-*--*)',
  'konten--*': 'Konten je Inhaber (Gesellschaft, privat, gemeinsam)',
  'kontoauszug-laeufe--*': 'je Lauf das Konto → Gesellschaft bzw. privat',
  // ── Manni, Agenten, KI, Medien ──
  'zoe-verlauf': 'kein Feld — Gespräche mit Manni über beide Bereiche',
  'zoe-gedaechtnis': 'Altbestand (seit 18.12. nur gelesen): Merksätze beider Bereiche (Fakt.bereich) — neue in zoe-gedaechtnis--<haushalt>--business|privat|neutral',
  'zoe-protokoll': 'Altbestand (seit 18.12. nur gelesen): Werkzeug-Aufrufe beider Bereiche — neue in zoe-protokoll--<haushalt>--business|privat|unklar',
  'zoe-stapel': 'Altbestand (seit 18.12. nur gelesen): Vorschläge beider Bereiche (Bereich je Vorschlag) — neue liegen in zoe-stapel--<haushalt>--business|privat|unklar',
  'zoe-entscheidungen--*': 'Entscheidungen zu Vorschlägen beider Bereiche (Bereich des Vorschlags)',
  'zoe-auftraege': 'Altbestand (seit 18.12. nur gelesen/abgearbeitet): Warteschlange beider Bereiche — neue in zoe-auftraege--<haushalt>--business|privat|unklar',
  'zoe-empfang': 'Altbestand (seit 18.12. nur gelesen): Begrüßung — neue in zoe-empfang--<haushalt>--business|privat|beide',
  'agenten-faeden--*': 'Threads je Person mit Manni, Business-Heads und Privat-Heads (Agent → Bereich)',
  'agenten-faden--*': 'ein Thread je Datei — Agent → Bereich (Manni, Business-Head oder Privat-Head)',
  'agenten-skills--*': 'Werkstatt je Haushalt: Business-Heads und Familie-Head (Head → Bereich)',
  'agenten-plan--*': 'Hintergrundaufgaben je Person für beliebige Agenten (Agent → Bereich)',
  'agenten-einstellung--*': 'Business-Heads je Haushalt UND Abschnitte der Privat-Heads je Person (Auftrag an den Gesundheits-Head, Art. 9)',
  'agent-log': 'Läufe aller Agenten (Bereich über den Agenten)',
  'meldungen--*': 'Glocke je Person: Meldungen beider Bereiche mit Titeln (Art/Bezug → Bereich)',
  'ereignisse--*': 'Feld bereich je Ereignis',
  'ki-medien--*': 'Auftragsbuch/Altbestand der KI-Medien — Ziel medien--* (Business) oder medien-privat--* (privat)',
  'ki-medien': 'Dateien der KI-Medien beider Ablagen',
  medien: 'Dateien von medien--* (Business) und medien-privat--* (privat) im selben Speicher — Schlüssel je Medium',
  'medien-uploads': 'offene Uploads für Business- und private Alben (Album → Katalog)',
  // ── Protokolle, deren Einträge je einem Bestand/Bereich gehören ──
  'aenderungsprotokoll--*': 'Feld bestand je Eintrag → Bereich des Bestands',
  'leseprotokoll--*': 'Feld bereich je Eintrag (gesundheit, finanzen, kontakte, gesellschaften …)',
  aenderungen: 'Altbestand (nur gelesen): Browser-Änderungen je Bestand',
  // ── Lücken der Bestandsaufnahme (27.11.) — keine neuen Bestände, nur bisher nicht eingetragen ──
  'planung-neustart--*': 'Ziele/Meilensteine im Lauf nach wirksamerSpace, Aufgaben-Kennungen nach tasks (Space)',
  dateien: 'Ordner der Dateiablagen — je Datei über ihren Metadaten-Eintrag (crm-dateien--*, aufgaben-dateien--*)',
};

const BEREICH_JE_MUSTER: ReadonlyMap<string, SpeicherBereich> = new Map<string, SpeicherBereich>([
  ...IN_PRIVAT.map(m => [m, 'privat'] as const),
  ...IN_BUSINESS.map(m => [m, 'business'] as const),
  ...JE_PERSON.map(m => [m, 'person'] as const),
  ...INSTANZ.map(m => [m, 'instanz'] as const),
  ...Object.keys(GEMISCHT).map(m => [m, 'gemischt'] as const),
]);
/** Wie oft ein Muster in den Bereichs-Listen steht — für den Wächter (genau einmal). */
export function bereichNennungen(muster: string): number {
  return [IN_PRIVAT, IN_BUSINESS, JE_PERSON, INSTANZ, Object.keys(GEMISCHT)].reduce((n, l) => n + l.filter(x => x === muster).length, 0);
}
/** Alle Muster der Bereichs-Listen (Wächter: keine toten Einträge). */
export const BEREICH_MUSTER: readonly string[] = [...IN_PRIVAT, ...IN_BUSINESS, ...JE_PERSON, ...INSTANZ, ...Object.keys(GEMISCHT)];

// ─── Instanz-Art je Bestand (27.11., Private App Etappe 1 — Tabellen in PRIVAT_APP_BESTAENDE.md) ──────────────────────────────────
// Abgeleitet aus dem Bereich: privat → privat, business → business, gemischt → gemischt, instanz → system, person → privat (Gesundheit,
// Journal, eigene Fokus-/Routinen-Bestände). Wo die Bestandsaufnahme anders entscheidet, gilt `INSTANZ_ABWEICHUNG` (nur hier, mit Grund).
// Nur eine Zuordnung, noch ohne Wirkung — das Umzug-Werkzeug (Etappe 2) liest sie. Wächter tests/instanz-art.test.ts.
const INSTANZ_ABWEICHUNG: Readonly<Record<string, InstanzZuordnung>> = {
  // gemischt laut Trennung, aber ganz privat: Tagesform, Mac-Zulieferer, iCloud-Haushalt, Haushaltsfinanzen, V1-Export (kdc + private Kredite)
  tageslauf: 'privat', 'tageslauf--*': 'privat', 'apple-reminders-cache': 'privat', 'apple-contacts-cache': 'privat', 'kalender-icloud': 'privat',
  'haushalt-*--*': 'privat', 'haushalt-umzug--*': 'privat', grundlage: 'privat',
  // gemischt laut Trennung, aber bleibt Business (Zuweisungen auf die Selbstständigkeit fallen heraus) bzw. Altbestand der Firmen-Postfächer
  'kapazitaet--*': 'business', 'kapazitaet-plan--*': 'business', 'business-einstellungen': 'business', 'business-verlauf': 'business',
  'inbox-zustand--*': 'business', 'inbox-status': 'business', 'inbox-absender': 'business', 'inbox-triage': 'business',
  // gemischt laut Trennung, aber je Instanz eigen (entsteht neu, Nachweis bleibt in der alten Instanz)
  'calendar-cache': 'system', performance: 'system', 'performance--*': 'system', ordnung: 'system', 'agent-log': 'system',
  'aenderungsprotokoll--*': 'system', 'leseprotokoll--*': 'system', aenderungen: 'system',
  // Business-Bestand laut Trennung, aber je Instanz eigen
  'datenschutz-migration': 'system',
  // Instanz-Bestand laut Trennung, aber Business (Bauplan der Software, UIDs der Wochenplan-Übernahme)
  backlog: 'business', 'bauplan-bilder': 'business', 'wochenplan-uebernahme': 'business',
  // je Person: Zugänge und Kanäle des Business (Google Workspace, Manni über die WhatsApp-Business-Nummer, Inbox-Vorschläge)
  'google-verbindung--*': 'business', 'google-zusatz--*': 'business', 'kalender-google-zusatz--*': 'business', 'kalender-belegt-spiegel--*': 'business',
  'zoe-kanal--*': 'business', 'zoe-whatsapp-medien': 'business', 'inbox-vorschlaege--*': 'business',
  // Klärfach des Freigabe-Stapels (18.12.): Bereich noch offen — entscheidet sich je Eintrag, nie automatisch einer Instanz zugeschlagen
  'zoe-stapel--*--unklar': 'gemischt',
  'zoe-gedaechtnis--*--neutral': 'gemischt', 'zoe-protokoll--*--unklar': 'gemischt', 'zoe-auftraege--*--unklar': 'gemischt', 'zoe-empfang--*--beide': 'gemischt',
  // je Person, aber Privat und Business in einem Bestand
  'postfaecher--*': 'gemischt', 'postfach-zugang--*': 'gemischt', 'oauth-tokens': 'gemischt', flaeche: 'gemischt', 'flaeche--*': 'gemischt',
  'heute-top3--*': 'gemischt', 'wochenvorschlag--*': 'gemischt', 'ki-tiefenbericht--*': 'gemischt',
  // je Person, flüchtig bzw. je Instanz eigen
  arbeitsmodus: 'system', 'arbeitsmodus--*': 'system', 'onboarding--*': 'system', 'ankommen--*': 'system', 'fokus-laufend--*': 'system', 'neuigkeiten--*': 'system', 'push-abos--*': 'system', 'welt-briefing-gesehen--*': 'system',
};
const INSTANZ_AUS_BEREICH: Readonly<Record<SpeicherBereich, InstanzZuordnung>> = {
  privat: 'privat', business: 'business', gemischt: 'gemischt', instanz: 'system', person: 'privat',
};
/** Instanz-Art eines Musters (Abweichung vor Ableitung aus dem Bereich) — oder null ohne Bereich. */
export function instanzArtVon(muster: string, bereich: SpeicherBereich | undefined): InstanzZuordnung | null {
  return INSTANZ_ABWEICHUNG[muster] ?? (bereich ? INSTANZ_AUS_BEREICH[bereich] : null);
}
/** Muster der Abweichungs-Tabelle (Wächter: keine toten Einträge). */
export const INSTANZ_ABWEICHUNG_MUSTER: readonly string[] = Object.keys(INSTANZ_ABWEICHUNG);

export const SPEICHER_REGISTER: readonly SpeicherEintrag[] = REGISTER_EINTRAEGE.map(e => {
  const bereich = BEREICH_JE_MUSTER.get(e.muster);
  const instanz = instanzArtVon(e.muster, bereich);
  const mitArt = instanz ? { ...e, instanz } : e;
  if (!bereich) return mitArt;
  return bereich === 'gemischt' ? { ...mitArt, bereich, trennung: GEMISCHT[e.muster] } : { ...mitArt, bereich };
});

/** Dynamische Namen im Code, deren Präfix aus einer Konstante kommt (`${KONSTANTE}${…}` → „**“) — mit ihrem Muster. */
export const DYNAMISCHE_NAMEN: Readonly<Record<string, { datei: string; muster: string }>> = {
  '**': { datei: 'lib/crm/verbindungen-laden.ts', muster: 'aufgaben-dateien--*' },
};

const alsRegex = (muster: string) => new RegExp(`^${muster.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`);

/** Der Register-Eintrag für einen Bestandsnamen (auch ein Code-Muster wie `heads-replay-*`) — oder null. */
export function registerEintrag(name: string): SpeicherEintrag | null {
  return SPEICHER_REGISTER.find(e => e.muster === name || alsRegex(e.muster).test(name)) ?? null;
}

/** Bereich eines Bestandsnamens laut Register — oder null (unbekannt). Noch ohne Wirkung; Grundlage der Stufen 2–4 im Plan. */
export function bereichVonBestand(name: string): SpeicherBereich | null {
  return registerEintrag(name)?.bereich ?? null;
}
