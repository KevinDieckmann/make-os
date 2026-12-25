// ─── Manni: höchstens 20 Werkzeuge je Zug (09.10., Paket 4a; Entscheidung, Fragerunde Teil 1 Nr. 13: „Manni ≤ 20 Werkzeuge, Rest zu den Heads“) ──
// Vorher gingen rund 66 Werkzeuge in JEDEN Prompt — ab 30–40 wählt ein Modell schlechter (AGENTEN_KONZEPT.md B3). Jetzt bekommt Manni je Zug:
//   (1) den festen KERN — lesen (Arbeitssuche über Brain und App, Notiz), Aufgaben-Lage, freie Zeit, Aufgabe anlegen und die
//       Heads (`an_head`, `head_fragen`); das Gedächtnis (`fakt_merken`, `frag_gedaechtnis`) seit 18.12. im Bereich „wissen“ (sonst passten
//       Kern + Vertrieb nicht unter 20);
//   (2) die Werkzeuge des BEREICHS, auf den der Zug zielt — per Regelwerk aus Frage, letzten Fragen des Gesprächs und dem Bezug („Manni
//       fragen“ aus der Markttraktion), NIE per Modell; mehrere Bereiche teilen sich die Plätze reihum.
// Alles andere erreicht Manni über den zuständigen Head (Katalog lib/agenten/katalog.ts) — Fach-Werkzeuge laufen über die Heads.
// Rein und getestet (tests/agenten-p4a-werkzeuge.test.ts: kein Zug > 20; jedes bisherige Werkzeug über Kern, Bereich oder einen Head).
// Doku der Zuordnung: AGENTEN_KONZEPT.md › „Paket 4 — so verdrahtet“.

import { werkzeugBereichImModus } from './modus';
import { zusammenhangWunsch } from './zusammenhang';
import { aktionenFuerSicht, OHNE_KATALOG } from './aktionen';
import { liestAusVon } from './aktionen/liest-aus';
import { VERTRIEB_ASSIST_FRAGEN } from './vertrieb-assist-satz';

export const MANNI_GRENZE = 20;

/** Immer dabei (sofern die Person sie haben darf — KI-Schalter, Haushalt). Reihenfolge = Vorrang. */
export const MANNI_KERN = ['an_head', 'head_fragen', 'suche_arbeit', 'lies_notiz', 'create_task', 'meine_aufgaben', 'freie_zeit'] as const;

/**
 * Werkzeuge der OBERFLÄCHE, nicht des Fachs (13.12., Vision Control, Paket A1): sie kommen zusätzlich zu den 20 Fachwerkzeugen — sonst
 * verdrängt das Öffnen einer Ansicht die Lese-Werkzeuge eines Bereichs (Angebote, Firmenakte, Mandate fielen aus dem Vertrieb).
 * `ansicht_zeigen` ist nur verfügbar, wenn die Oberfläche eine Bühne hat — sonst fällt es still heraus. `aktion_vorbereiten` (13.12., F1: Manni
 * handelt über den Aktions-Katalog, lib/manni/aktionen.ts) ist immer dabei, wenn die Person es haben darf — es legt nur eine Karte zum Ja ab.
 */
// 23.12.: `bereich_anfordern` ist Steuerung wie `ansicht_zeigen` (holt Werkzeuge eines Bereichs nach) — zählt nicht in die 20 und verdrängt nichts. 25.12.: ebenso `rueckfrage_stellen`.
export const MANNI_BUEHNE = ['ansicht_zeigen', 'aktion_vorbereiten', 'bereich_anfordern', 'rueckfrage_stellen'] as const;

export interface ManniBereich {
  id: string;
  /** Woran das Regelwerk den Bereich erkennt (Frage, letzte Fragen, Bezug). */
  muster: RegExp;
  /** Werkzeuge des Bereichs — Reihenfolge = Vorrang, wenn die Plätze knapp sind. */
  werkzeuge: readonly string[];
}

/**
 * Wortanfang (Buchstaben inkl. Umlaute — `\b` kennt nur ASCII, „übergeben“ fiele sonst durch). Endungen bleiben offen
 * („Rechnung“ trifft „Rechnungen“); kurze, mehrdeutige Wörter schließen mit `E` ab („Post“ ≠ „Postfach“, „Event“ ≠ „eventuell“).
 */
const W = (...alt: string[]) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${alt.join('|')})`, 'iu');
const E = '(?![\\p{L}\\p{N}])';
/** Irgendwo im Wort (19.12.): Zusammensetzungen wie „Fokusblock“, „Jahresziele“, „Sportblock“ — `W` verlangt den Wortanfang. */
const T = (...alt: string[]) => new RegExp(`(?:${alt.join('|')})`, 'iu');
/** Eines von mehreren Mustern. */
const ODER = (...r: RegExp[]) => new RegExp(r.map(x => `(?:${x.source})`).join('|'), 'iu');

/**
 * Ein Einwand im Verkaufsgespräch (19.12., `einwand_antwort`): ausdrücklich („Einwand“, „was antworte ich“) oder ein typischer Satz, der berichtet wird
 * („er hat gesagt …“, „zu teuer“, „kein Budget“, „schon einen Anbieter“, „schicken Sie Unterlagen“). Nur zum Wählen des Werkzeugs — die Einordnung
 * selbst macht lib/crm/einwaende.ts.
 */
const EINWAND = ODER(
  W('einw(a|ä)nd', 'was (antworte|sage|entgegne|erwidere) ich', 'wie (antworte|reagiere|kontere) ich', 'was soll ich (darauf |dazu )?(antworten|sagen)',
    'zu teuer', 'kein(en)? budget', 'kein interesse', 'schon (einen|eine) (anbieter|agentur|dienstleister|partner)', 'schicken sie (mir )?(mal )?(infos|unterlagen)',
    'woher haben sie (meine|unsere|die)'),
  W('(er|sie) (hat )?(gesagt|sagt|meint|meinte)', 'hat (er|sie) gesagt', '(der|die) (kunde|kundin|interessent|interessentin) (hat )?(gesagt|sagt|meint)'),
);

/**
 * 22.12.: „Was läuft automatisch?“, „Übernimm die Vorlage V09“, „schalte <Vorlage> ein“ → `automatik_lage` (und darüber `prozess_aus_vorlage`).
 * „Welche Deals sind in Gefahr?“ → `deals_in_gefahr`; „Schaffen wir den Monat?“, Monats-/Quartalsziel, Prognose → `prognose`.
 */
export const AUTOMATIK_FRAGE = ODER(
  W('automati', 'läuft (alles )?(von selbst|automatisch)', 'macht .{0,30}von selbst', 'vorlagen?\\s.{0,30}?(übernehm|uebernehm|einschalt|anlegen)', `v(0?[1-9]|1[0-8])${E}`),
  W('(übernimm|uebernimm|schalte?)\\s.{0,40}?vorlage', 'schalte?\\s.{1,40}?\\sein(?![\\p{L}])'),
);
export const GEFAHR_FRAGE = W('in gefahr', 'gefährdet', 'gefaehrdet', 'deal-?gesundheit', 'wackel');
/**
 * 22.12. (Kundengewinnung 2.6): „Such mir Firmen wie X in Y“ / „Wie weit ist die Suche?“ → `funde_stand` (+ `funde_suche_vorbereiten` als Karte);
 * „Wer hat geantwortet?“, „Antworten der Woche“ → `antworten_woche`; „Welche Einwände hören wir am häufigsten?“ → `einwaende_haeufig`.
 */
export const FUNDE_FRAGE = W('such(e)? (mir |uns )?(neue )?(firmen|betriebe|unternehmen|kunden)', 'finde? (mir |uns )?(neue )?(firmen|betriebe|unternehmen)', '(firmen|betriebe|unternehmen) wie', 'wie weit ist die suche', 'stand der suche', 'homepage-?funde', `funde${E}`, 'firmensuche', 'firmen-?suche', 'such(e)? (mir |uns )?(neue )?[\\p{L}-]*(betriebe|firmen|unternehmen)', 'welche firmen hat die suche', 'die suche gefunden',
  // 23.12. (Lücke 9): Zielliste des Prospectings und Recherche-Datei.
  'ziel-?liste', `prospect(s|ing)?${E}`, 'recherche-?(liste|datei)');
export const ANTWORTEN_FRAGE = W('antworten der woche', 'wer hat (uns |mir )?geantwortet', 'wer hat (sich )?zur(ü|ue)ckgemeldet', 'wer hat (sich )?.{0,30}(geantwortet|gemeldet|zur(ü|ue)ckgemeldet)', 'antworten (auf|von|aus) (die |der |den |unsere[nmr]? )?(kampagne|mail|follow)', 'eingegangene antworten', 'neue antworten', 'r(ü|ue)ckmeldungen (der|dieser|diese) woche', 'wer hat auf unsere (mails?|nachrichten|angebote) geantwortet', 'welche antworten kamen', 'antworten (kamen|sind) (diese|in dieser) woche');
export const EINWAND_HAEUFIG_FRAGE = W('h(ä|ae)ufigst(e|en)? einw', 'einw(ä|a)nde .{0,30}h(ä|ae)ufig', 'einwand-?bibliothek', 'welche einw(ä|a)nde (h(ö|oe)ren|bekommen|kriegen)');
export const LEAD_FIT_FRAGE = W('wie gut passt', 'passt .{1,60} zu uns', 'welche[nr]? fit', `lead-?fit${E}`, 'fit (a|b|c)\\b');
// 22.12. (Manni bedient die Kundengewinnung): „Das Follow-up … ist erledigt“ / „Hak das Follow-up … ab“ — und die Karten der Kundengewinnung
// (Lead als SQL/abgeben/übernehmen/raus, Fund von Hand/verwerfen, Abendlauf, Positionierung/ICP/Ton, Follow-up absagen).
// 23.12. (Prüfung): nur mit einer Verbform der Handlung (hak … ab, gib … ab, ist erledigt, erledige) und nie in einer Lesefrage — „Welche Follow-ups
// stehen ab Montag an?“, „Welche Leads kamen ab Montag?“, „Welche Follow-ups sind nicht erledigt?“ ziehen kein schreibendes Werkzeug nach vorn.
// `KEINE_LESEFRAGE` steht vor jeder Alternative: kein Fragewort (bzw. „zeig“/„liste“/„gibt es“) irgendwo davor im Satz.
const KEINE_LESEFRAGE = '(?<!^[\\s\\S]*(?<![\\p{L}])(?:welche[nrsm]?|wer|was|wie|wieviele?|wann|wo|zeig\\p{L}*|liste\\p{L}*|gibt es)(?![\\p{L}])[\\s\\S]*)';
const HANDLUNG = (...alt: string[]) => W(...alt.map(a => `${KEINE_LESEFRAGE}${a}`));
export const FOLLOWUP_ERLEDIGT_FRAGE = HANDLUNG('follow-?up.{0,60}(ist|sind) erledigt', 'hak(e|t)? (das |den |die )?follow-?up', 'follow-?up.{0,60}abhaken', 'erledige.{0,40}follow-?up');
export const KG_KARTE_FRAGE = HANDLUNG('lead.{0,60}(als )?sql', 'gib.{0,60}lead.{0,60}(?<![\\p{L}])ab(?![\\p{L}])', 'lead.{0,60}abgeben', '(übernimm|uebernimm|übernehme).{0,40}lead', 'lead.{0,60}raus', 'lead.{0,60}kein fit', `fund${E}.{0,40}von hand`, 'von hand.{0,40}fund', 'verwirf.{0,40}fund', 'fund.{0,40}verwerf', 'abendlauf', 'firmensuche.{0,40}(jetzt|einmal) laufen', 'positionierung', `icp${E}`,
  '(marketing|positionierung|content).{0,60}s(ä|ae)ulen', 's(ä|ae)ulen.{0,60}(marketing|positionierung|content)', 'sag.{0,60}follow-?up.{0,20}ab', 'follow-?up.{0,60}(sagen|setzen) wir ab', 'follow-?up.{0,60}fällt weg');
// 23.12. (Planen per Stimme): „schaffen/packen wir“ nur mit Umsatz-, Monats-, Quartals- oder Zielbezug — „Schaffen wir das zeitlich?“ ist Planung, nicht Prognose.
export const PROGNOSE_FRAGE = W('(schaffen|packen) wir .{0,30}(monat|quartal|umsatz|ziel|zahl|vertrieb)', 'monatsziel', 'quartalsziel', 'vertriebsziel', 'prognose', 'forecast', 'ziel (diesen|den|im) (monat|quartal)', 'lücke zum ziel', 'luecke zum ziel', 'umsatzprognose', 'voraussichtlich rein', 'quartal .{0,40}rein',
  // 23.12. (B3): Bedarf an neuer Pipeline bzw. Aktivitäten fürs Ziel.
  'umsatzziel', 'reicht (die|unsere|meine) pipeline', 'wie ?viele (termine|anrufe|gespr(ä|ae)che|deals) brauch');

/** 23.12. (B2): „Wie viele Kaltmails sind heute noch drin?“ — Zähler der Kalt-Mails (marketing_stand nur=kampagne ohne kennung). */
export const KALT_STAND_FRAGE = W('wie ?viele kalt-?(e-?)?mails', 'kalt-?(e-?)?mails? .{0,40}(heute|noch|drin|übrig|uebrig|limit|grenze)', 'kalt-?(limit|grenze|kontingent)');
/** 23.12. (B1): Kaltakquise/Kalt-Mail — Mehrkanal-Ablauf bzw. Kampagne mit `kalt`. */
const KALT_WORTE = ['kalt-?(akquise|ansprache|kampagne|mails?|e-?mails?)'];

/** 23.12. (Planen per Stimme): die Prüfung „Plan gegen Zeit, Geld und To-dos“ samt Was-wäre-wenn (plan_pruefen). */
export const PLAN_FRAGE = W('passt (der|unser|mein|die) plan', 'plan (prüfen|pruefen|checken)', 'pr(ü|ue)fe? (den|unseren|meinen) plan', 'was w(ä|ae)re,? wenn', 'szenario', 'k(ö|oe)nnen wir uns .{0,40}leisten', 'neue stelle', 'mehr ausgeben', 'geht .{0,30}(finanziell|zeitlich) auf', 'to-?dos? (raus|daraus|ergeben|fehlen)');

/** Ein Aufgaben-Wort (Aufgabe, To-do, Serie, Task) höchstens 40 Zeichen vor oder nach dem Muster. */
const AUFGABE_WORT = '(aufgabe|to-?dos?|serie|task)';
const MIT_AUFGABE = (...m: string[]) => m.flatMap(x => [`${AUFGABE_WORT}.{0,40}(?<![\\p{L}\\p{N}])(?:${x})`, `(?:${x}).{0,40}(?<![\\p{L}\\p{N}])${AUFGABE_WORT}`]);

export const MANNI_BEREICHE: readonly ManniBereich[] = [
  // Vision Control (13.12.): das Lagebild der Firma — je Bereich das wichtigste Lese-Werkzeug, damit Manni alles in EINER Runde parallel holt.
  { id: 'lagebild', muster: W('lagebild', 'lage der firma', 'was ist los', 'wie stehen wir', 'wie steht die firma', 'überblick', 'ueberblick', 'gesamtbild', 'was ist dran', 'was brennt', 'was hängt', 'was haengt', 'liegen geblieben'),
    // 22.12.: Deal-Gesundheit und Prognose gehören ins Lagebild („was brennt“, „wie stehen wir“).
    werkzeuge: ['was_haengt', 'business_index', 'aufgaben_lage', 'rechnungen_lage', 'angebote_lage', 'mandate_lage', 'sales_lage', 'vertrieb_woche', 'pipeline', 'deals_in_gefahr', 'prognose', 'heads_lage', 'prozesse_lage'] },
  // 19.12. (Prüfung „Was kann Manni“): das Lagebild im Modus Privat — der Satz, den die Bühne selbst vorschlägt („Wie war meine Woche?“), ging ins Leere.
  { id: 'lagebild-privat', muster: W('wie war (meine|unsere|die) woche', 'wie war (mein|unser|der) tag', 'wie geht.s uns', 'wie stehen wir', 'was ist los', 'überblick', 'ueberblick', 'was steht an', 'was liegt an', 'wie läuft', 'wie laeuft', 'privat-?score', 'was ist dran', 'mein(em)? leben', 'gib mir den (ü|ue)berblick', 'privat dran', 'wochenr(ü|ue)ckblick privat', 'privater? wochenr(ü|ue)ckblick', 'meine woche privat'),
    werkzeuge: ['leben_lage', 'heute_lage', 'routinen_lage', 'aufgaben_lage', 'termine_lesen', 'haushalt_stand', 'familie_lage', 'einkauf_lage', 'gesundheits_index', 'planung_lage'] },
  // 19.12.: Produkte & Leistungen lesen (Katalog über die Stammdaten) — „Welche Produkte haben wir?“ bekam vorher kein Werkzeug.
  { id: 'produkte', muster: W('produkt(?!iv)', 'leistung', 'preisliste', `preise?${E}`, `pakete?${E}`, 'sortiment', 'portfolio', 'angebotspalette'),
    werkzeuge: ['stammdaten_lage', 'angebote_lage', 'mandate_lage', 'crm_vorschlag'] },
  // 19.12.: Meeting nachbereiten — was ein Gespräch ergeben hat (Meeting-Agent über run_agent, Termin dazu, Wissen).
  { id: 'meeting', muster: W('meeting', 'transkript', 'protokoll vo[mn]', 'gespr(ä|ae)chsprotokoll', 'gespr(ä|ae)chsnotiz', 'was hat .{1,60} ergeben', 'nachbereit', 'call mit', 'gespräch mit', 'gespraech mit',
    // 22.12. (Paket 2.2): diktierter Nachbericht nach einem Termin (Sprachnotiz unterwegs) → gespraech_auswerten mit text.
    'nachbericht', 'notiz zum termin', 'termin war', 'nach dem termin', 'vom termin', 'sprachnotiz', 'beim kunden war',
    // 23.12. (B4): Diktat in der Power Hour („Gutes Gespräch, sie wollen im März starten“) → gespraech_auswerten mit text.
    'diktat', 'gutes gespr(ä|ae)ch', 'werte das gespr(ä|ae)ch',
    // 23.12. (Funktionsprüfung): Nachbericht in Alltagssprache.
    'war (gerade|eben) bei', 'update zu(m|r)? (termin|gespr(ä|ae)ch|call)', 'lief gut', 'zusammenfassung de[sr] gespr', 'kam (dabei )?(raus|heraus)'),
    // 19.12.: termin_brief (Gesprächsvorbereitung per Regel, nur Business) direkt nach termine_lesen.
    // 19.12. (Gespräch → Kontakt): gespraech_auswerten vorn — Transkript/Protokoll → Bündel Karten an Kontakt/Deal (nur Business, in Privat nicht im Angebot).
    werkzeuge: ['gespraech_auswerten', 'termine_lesen', 'termin_brief', 'run_agent', 'termin_verknuepfen', 'suche_wissen', 'notiz_anlegen'] },
  // 22.12. (Abdeckung): Buchungsanfragen von der Buchungsseite — lesen (buchungsanfragen_lage), annehmen/ablehnen/übernehmen als Karte (Aktionen, Sitzung).
  { id: 'buchungsanfragen', muster: W('buchungsanfrage', 'terminanfrage', 'buchungsseite', 'gebucht', 'angefragte[nr]? termin', 'anfrage (annehmen|ablehnen|best(ä|ae)tigen)', 'anfragen (annehmen|ablehnen|best(ä|ae)tigen)', 'termin(e)? best(ä|ae)tigen', 'inbound'),
    werkzeuge: ['buchungsanfragen_lage', 'termine_lesen', 'kontakt_akte'] },
  // 22.12. (Abdeckung): Visitenkarte als Foto im Chat → lesen (visitenkarte_lesen), Kontakt/Event-Person als Karte (aktion_vorbereiten).
  { id: 'visitenkarte', muster: W('visitenkarte', 'visiten-?karte', 'business ?card'),
    werkzeuge: ['visitenkarte_lesen', 'crm_suche', 'besuche_lage', 'kontakt_akte'] },
  // 22.12. (Abdeckung): Wiederholung, „wartet auf“, Bezug zur Markttraktion an einer Aufgabe (aufgabe_aendern/create_task mit den neuen Feldern).
  // 23.12. (Prüfung): Rhythmus-, Abhängigkeits- und Bezugs-Wörter nur zusammen mit einem Aufgaben-Wort (≤ 40 Zeichen, beide Richtungen) — „Was geben wir
  // jeden Monat aus?“ ist eine Geld-Frage, „Mach die Aufgabe X monatlich“ ein Aufgaben-Extra.
  { id: 'aufgaben-extras', muster: W(...MIT_AUFGABE('wiederhol', 'jede[nr]? (woche|monat|tag|montag|dienstag|mittwoch|donnerstag|freitag)', 'w(ö|oe)chentlich', 'monatlich', 'abh(ä|ae)ngig', 'bezug zu[mr]? '), 'serie beenden', 'wartet auf', 'h(ä|ae)ng .{1,40} an (den|die|das) (kontakt|deal|mandat|firma)'),
    werkzeuge: ['aufgabe_aendern', 'aufgaben_lage', 'create_task', 'crm_suche', 'mandate_lage'] },
  // 23.12. (Vertrieb 10/10): Vertrieb steuern — Anruf vorbereiten, nächste Schritte, Deal-Gründe, hängende Deals, eingeschlafene Leads, Montagsbericht,
  // Angebot im Anruf. Eigener Bereich, damit die Werkzeuge erreichbar sind (die Liste „vertrieb“ ist voll); die Muster stehen auch in VERTRIEB_VORNE.
  { id: 'vertrieb-steuern', muster: ODER(VERTRIEB_ASSIST_FRAGEN.haengen, VERTRIEB_ASSIST_FRAGEN.kalt, VERTRIEB_ASSIST_FRAGEN.montag,
      W('(bereite?|vorbereit)\\S*\\s.{0,30}?(auf )?(den |das )?(anruf|telefonat|gespr(ä|ae)ch|call)\\S*\\s(mit|bei)\\s', '(anruf|telefonat|call)\\S*\\s(mit|bei)\\s.{1,60}?vorbereit', 'was sage ich (gleich |nachher )?(bei|zu)\\s',
        'was soll ich (als n(ä|ae)chstes|jetzt|heute) (im )?(vertrieb|sales)', 'n(ä|ae)chste(n)? schritte? im (vertrieb|sales)', 'was bringt (jetzt|gerade|heute) am meisten', 'womit fange ich (heute )?(im )?(vertrieb|sales)',
        'warum (verlieren|gewinnen) wir', 'verlustgr(ü|ue)nde', 'gewinngr(ü|ue)nde', 'woran scheiter', 'win[- ]?loss', 'deal-?gr(ü|ue)nde',
        '(mach|schreib|erstell|bereite)\\w* (mal )?(ihm|ihr|ihnen) .{0,20}angebot')),
    werkzeuge: ['vertrieb_naechste_schritte', 'anruf_vorbereiten', 'angebot_im_anruf', 'deals_haengen', 'leads_eingeschlafen', 'vertrieb_montag', 'deal_gruende', 'kontakt_akte', 'crm_vorschlag', 'sales_lage', 'pipeline'] },
  { id: 'vertrieb', muster: ODER(EINWAND, GEFAHR_FRAGE, PROGNOSE_FRAGE, LEAD_FIT_FRAGE, FUNDE_FRAGE, ANTWORTEN_FRAGE, EINWAND_HAEUFIG_FRAGE, W(`leads?${E}`, `deals?${E}`, 'pipeline', 'angebot', 'power ?hour', 'kund', 'kontakt', 'firm', 'anruf', 'telefon', `crm${E}`, 'markttraktion', 'vertrieb', `sales${E}`, 'akquise', 'qualifizier',
      // 23.12. (Funktionsprüfung): Kennzahlen- und Anruf-Ergebnis-Fragen ohne die üblichen Wörter.
      'abschlussquote', 'conversion', 'termine? (gelegt|vereinbart)', 'nicht erreich', 'mailbox', 'nochmal (anrufen|versuchen)', 'nachfass', 'follow[- ]?up', 'mandat', 'ansprache', 'übergeb', 'chance', `sql${E}`, `mql${E}`, 'win ?rate', 'brevo', 'wer ist (heute |gerade |jetzt )?dran', 'gesprächsvorbereitung', 'gespraechsvorbereitung', 'r(ü|ue)ckruf', 'zur(ü|ue)ckruf', 'anzurufen', 'archivier', 'papierkorb', 'visitenkarte', 'kennengelernt', 'vernetz', 'danke-?mail', 'formular-?link', 'vertriebler',
      // 19.12. (Handy, Netzwerken unterwegs): „Ich habe gerade <Name> von <Firma> getroffen …“ nennt weder „Kontakt“ noch „Firma“ — ohne diese Wörter
      // bekam Manni die Kartei gar nicht (Wiedererkennung, Notiz, Einordnung, Follow-up als Karten). „Entscheidung getroffen“ u. Ä. zählt nicht.
      '(?<!(?:entscheidung|entscheidungen|vereinbarung|vereinbarungen|absprache|absprachen|ma(?:ß|ss)nahme|ma(?:ß|ss)nahmen|wahl|auswahl|regelung|vorkehrung|vorkehrungen)\\s)getroffen', 'kennen ?gelernt', 'begegnet', 'unterhalten mit', 'gesprochen mit', 'vorgestellt worden',
      // 19.12. (Runde 2, Paket PR): Stammdaten der Markttraktion — Scoring, Wertelisten, Takt, Wahrscheinlichkeit, Kundennummer (Kennungen: prozess_ansehen teil=einstellungen).
      'scoring', 'schwelle', 'werteliste', 'verlustgr', 'stammdaten', 'kundennummer', 'wahrscheinlichkeit', 'kontakt-?takt', 'kadenz', 'pflichtangabe', 'firmen-?abgleich',
      // 22.12. (Befehls-Katalog, lib/manni/befehls-katalog.ts): „Die <Firma> hat unterschrieben“ nennt kein Vertriebs-Wort; Traktions-Index/Kennzahlen.
      'unterschrieben', 'zusage', 'traktions', 'kennzahl')),
    // Die ersten 13 passen neben den Kern — darunter alle, die es NUR bei Manni gibt (notieren, Deal, übergeben, Kontakt suchen, Wochenbericht);
    // was danach kommt, haben auch die Heads (Sales, Kundenerfolg) und rückt nur nach, wenn Platz ist (genannte Gegenstände: VERTRIEB_VORNE).
    // 19.12.: einwand_antwort am Ende (höchstens 20 je Bereich); genannt rückt es über VERTRIEB_VORNE nach vorn, ebenso termin_brief (steht in kalender/meeting).
    werkzeuge: ['crm_lage', 'crm_suche', 'kontakt_akte', 'pipeline', 'notiere_kontakt', 'sales_lage', 'crm_vorschlag', 'chance_anlegen', 'uebergeben', 'suche_kontakt', 'firma_akte', 'entwurf_ansprache', 'vertrieb_woche', 'angebote_lage', 'mandate_lage', 'fulfillment_lage', 'setze_kunde', 'qualifizierung_lage', 'brevo_lage', 'einwand_antwort'] },
  // 18.12.: `brevo_lage` (Zustand der Brevo-Anbindung, nur Zahlen) — Wörter brevo, mailing, formular dazu.
  { id: 'marketing', muster: W('kampagne', 'newsletter', 'beitr(ag|äge)', 'linkedin', `posts?${E}`, 'posting', 'marketing', 'segment', 'content', 'sichtbarkeit', `social${E}`, 'brevo', 'mailing', 'formular', 'redaktion',
      // 19.12. (Abdeckung P2): Vertriebsplanung, Verträge, Werkstatt, Community, Kunden-Link — die Kennungen dafür liest marketing_stand.
      'leadkan(al|äle)', 'umsatzziel', 'vertriebsplanung', 'vertr(ag|äge)', 'werkstatt', `reels?${E}`, 'community', 'kommentar', 'kunden-?link',
      // 19.12. (Runde 2 „Schärfen“): „Schick den Vertrag raus“ in gebeugter Form, Zugang des Kunden, Übergabe an die Lieferung.
      'vertrags', 'kundenzugang', 'kunden-?portal', 'übergabe', 'uebergabe',
      // 19.12. (Runde 2, Paket PR): Playbooks, Event- und Vertragsvorlagen.
      'playbook', 'vorlage',
      // 23.12. (Lücke 2, Kampagnen-Motor): Reihe setzen, ein Ziel aus der Reihe nehmen, Vorab-Freigabe zurücknehmen (Kennungen aus kampagnen_lage).
      'mail-?reihe', 'sequenz', 'vorab-?freigabe', 'reihe (stopp|anh|setz|zur(ü|ue)ck|beend)', 'aus der reihe', '(stopp|beend)\\w* (die |der )?reihe'),
    // 18.12. (A3): netzwerk_lage (Redaktionsplan, Kampagnen nur als Kennungen/Zahlen), kampagne_zuordnen (interner Handgriff).
    werkzeuge: ['marketing_lage', 'kampagnen_lage', 'netzwerk_lage', 'marketing_stand', 'kampagne_zuordnen', 'brevo_lage', 'kennzahlen', 'crm_vorschlag', 'qualifizierung_lage', 'entwurf_ansprache'] },
  // 18.12. (A3): Netzwerk-Pflege dazu (netzwerk_lage, netzwerk_erinnerung, event_notiz); Wörter netzwerk, lange nicht, kontaktpflege, melden bei.
  { id: 'event', muster: W(`events?${E}`, 'veranstaltung', 'gäste', 'gaeste', 'einladung', 'netzwerk', 'make\\.one', 'lange nicht', 'kontaktpflege', 'beziehungen pflegen', 'mal wieder (anrufen|melden)', 'nachbereit',
      // 19.12. (Runde 2 „Schärfen“): die Gästeliste in der Einzahl („Nimm den Gast von der Liste“, „Trag die Teilnahme ein“).
      `gast${E}`, 'website besucht', 'auf unsere[rn]? (website|webseite|homepage)', 'gästeliste', 'gaesteliste', 'teilnahme', 'teilgenommen', 'vormerk',
      // 24.12. (Prüfgespräche): „Setz … auf die Zielliste für die Messe“ fand den Bereich nicht — Messe und Zielliste gehören zum Event.
      `messen?${E}`, 'zielliste'),
    // 19.12. (Abdeckung P2): marketing_stand (nur=gaeste) liefert die Kennungen der Teilnahmen für event_gast_status/event_gast_weg.
    werkzeuge: ['events_lage', 'netzwerk_lage', 'besuche_lage', 'event_notiz', 'netzwerk_erinnerung', 'marketing_stand', 'crm_vorschlag', 'kennzahlen'] },
  { id: 'crm-pflege', muster: W('dublette', 'datenqualit', 'kartei .{0,20}sauber', 'sauber .{0,20}kartei', 'fehlen daten', 'daten fehlen', 'stammdaten', 'import', 'verbindungsprüf', 'ablage', `pdf${E}`, 'anhang', 'angehängt', 'angehaengt', 'hochgeladen', 'tabelle', `csv${E}`, 'in die akte'),
    // 19.12. (Runde 2 · D): Datei aus dem Chat-Anhang — Vorschau (datei_eingang), Tabelle übernehmen, Unterlage in eine Akte.
    werkzeuge: ['datenqualitaet', 'stammdaten_lage', 'crm_datei_lesen', 'crm_vorschlag', 'datei_eingang', 'datei_importieren', 'datei_ablegen'] },
  // 20.12. (Liquiplanung mit Manni): eigener Bereich VOR finanzen — sonst stehen Lese- und Schreibwerkzeug der Planung bei vielen Treffern hinten.
  { id: 'liquiplan', muster: W('liquiplan', 'liquiditätsplan', 'liquiditaetsplan', 'liquiditätsvorschau', 'planposten', 'fixkosten', 'laufende kosten', 'wiederkehrende',
      // 23.12. (Funktionsprüfung): weitere Wörter der Planung.
      'kostenposten', 'einnahme', 'ausgabe .{0,30}(ein)?plan'),
    werkzeuge: ['liquiplan_lage', 'erfasse_planposten', 'finanzen_lage', 'mandate_lage', 'setze_kontostand'] },
  { id: 'finanzen', muster: W('rechnung', 'zahlung', 'kontostand', `konto${E}`, 'liquidit', 'umsatz', 'kosten', 'planposten', `abos?${E}`, 'miete', 'gehalt', 'monatsabschluss', `bwa${E}`, `cash${E}`, 'runway', 'finanz', 'business-index', `dso${E}`, 'gewinn', 'jahresziel', 'controlling',
      'mahn', 'bezahlt', 'offene[nr]? posten', 'forderung', 'schuld', 'außenstä', 'aussenstae', `geld${E}`, 'nicht gezahlt', 'zahlt nicht', 'überweis', 'ueberweis', 'liquiplan', 'zahlungseingang',
      // 19.12. (Abdeckung P3 Finanzen): Buchhaltung, Storno, Beleg, Steuern — buchhaltung_lage liefert die Kennungen für die Finanz-Aktionen.
      'buchung', 'buchhalt', 'storn', 'beleg', 'quittung', 'steuer', 'kategorisier',
      // 23.12. (Planen per Stimme): „Reicht das Geld?“, „Können wir uns … leisten?“, „Was wäre, wenn wir mehr ausgeben?“ — Szenario über plan_pruefen.
      'reicht (das|unser) geld', 'geld reicht', 'wie lange reicht', `leisten${E}`, 'mehr ausgeben', '(jemanden|mitarbeiter(in)?|wen) einstellen', 'neue stelle', 'stelle (schaffen|besetzen)', 'was w(ä|ae)re,? wenn', 'szenario', 'passt (der|unser|mein) plan',
      // 23.12. (Prüfung): „Was geben wir jeden Monat aus?“, „Was kostet uns das monatlich?“ — Geld-Fragen ohne die Wörter oben.
      `kostet${E}`, 'ausgaben', 'ausgeben', 'geben wir .{0,40}aus(?![\\p{L}])'),
    // 18.12.: rechnungen_lage zuerst (Kennungen für stellen/mahnen/bezahlt), mandate_lage für den Rechnungsentwurf aus einem Mandat.
    // 18.12. (A2): finanzen_lage direkt danach — Kasse, Liquidität, Forderungen, Fälligkeiten, Monatsstand in EINEM Aufruf, alles gerechnet.
    werkzeuge: ['rechnungen_lage', 'finanzen_lage', 'business_index', 'mandate_lage', 'setze_kontostand', 'buchhaltung_lage', 'erfasse_rechnung', 'erfasse_zahlung', 'erfasse_planposten', 'monatsabschluss_erfassen', 'setze_ziele', 'gesellschaften_lesen', 'plan_pruefen'] },
  // 19.12.: Geld-Wörter dazu (Rechnung, Konto, Abo, Miete …) — im Modus Privat fällt `finanzen` weg, sonst erreichte kein Satz die Haushalts-Werkzeuge.
  // Im Modus Business fällt `haushalt` weg (./modus.ts) — dort bleiben diese Wörter beim Bereich finanzen.
  { id: 'haushalt', muster: W('haushalt', 'sparziel', 'zur(ü|ue)cklegen', 'privat', 'buchung', 'ausgaben', 'sparquote', 'lebensmittel', 'lieferdienst', 'einkommen', 'fixkosten', 'budget',
      'rechnung', `geld${E}`, 'kontostand', `konto${E}`, `abos?${E}`, 'abonnement', 'miete', 'bezahl', 'finanz', 'kosten', 'kostet', 'überweis', 'ueberweis', 'versicherung', 'strom', 'nebenkosten', 'sparen', 'gespart', 'monat (finanziell|im geld)'),
    werkzeuge: ['haushalt_stand', 'haushalt_buchungen', 'haushalt_zuordnen', 'haushalt_rechnung_bezahlt', 'haushalt_rechnung_erfassen'] },
  { id: 'gesundheit', muster: W('gesundheit', 'erholung', `reha${E}`, 'k(ö|oe)rper-?profil', 'beschwerde', 'aufsteh', 'mobility', 'dehn', 'schlaf', 'geschlafen', 'recovery', `hrv${E}`, 'ruhepuls', `puls${E}`, 'training', `sport${E}`, 'routine', 'journal', `haut${E}`, 'juck', `schub${E}`, 'streak', 'sauber', 'rückfall', 'verlangen', 'vital', 'tagesform', 'dankbar', 'stimmung', 'energie', 'müde', 'trainingsplan', 'wettkampf', 'marathon', 'hyrox', 'taper', 'laufen gehen', 'war laufen', 'gehe laufen', 'lauftraining', 'joggen', 'gym',
      // 24.12.: eigene Gesundheit (gesundheit_lage) — Wochenbild, Pläne mit Stufen und Check-ins, Behandlungen.
      'wie geht.s mir', 'wie geht es mir', 'gesundheitsplan', 'wiedereinstieg', 'check-?in', 'behandlung', 'therapie', 'physio', 'zur(ü|ue)ck ins training', 'meine woche',
      // 24.12.: Körperwerte & Tagesform aus WHOOP (gesundheit_lage teil „koerper“/„heute“).
      'whoop', `fit${E}`, 'fitness', 'k(ö|oe)rperwerte', `strain${E}`, 'trainiert', 'schlafschuld', 'schlafbedarf', 'ausgeschlafen',
      // 24.12. (Reha betreuen): Erinnerungen, Tagebuch per Sprache, Verordnung/Rezept-Rest, Gesprächszettel.
      'erinner', 'tagebuch', 'verordnung', '(ü|ue)bungen gemacht', 'befinden', 'belastbar', 'termin(e)? (bei|beim) (arzt|ärztin|physio|therapie)', 'gespr(ä|ae)chszettel', 'zusammenh(a|ä)ng', 'hing .{0,30}zusammen', 'was tut .{0,20}gut', 'tut mir gut', 'mein jahr', 'zeig .{0,20}jahr', 'jahres(ü|ue)bersicht', 'wie regelm(ä|ae)(ß|ss)ig', 'heatmap', 'arzttermin', 'arztgespr(ä|ae)ch', 'auf dem rezept', 'rezept-?rest', 'noch .{0,20}termine? .{0,20}rezept',
      // 24.12. (Schmerz & Schübe): Schmerz je Einheit 0–10, Schwierigkeit, Schub-Protokoll.
      'schmerz', 'tut weh', 'weh getan', '\\d{1,2} von 10', 'schwierigkeit', 'schwer gefallen', 'abgeklungen'),
    // 18.12. (A7): routinen_lage (was heute offen ist) vor hake_routine, training_eintragen (Einheit von Hand) nach dem Trainingsplan.
    werkzeuge: ['gesundheit_lage', 'gesundheits_index', 'routinen_lage', 'hake_routine', 'trainingsplan_lesen', 'training_eintragen', 'trainingsplan_vorschlagen', 'setze_vitalwerte', 'journal_eintrag', 'haut_eintrag', 'streak_eintrag', 'plan_block'] },
  { id: 'ernaehrung', muster: W('einkauf', 'eingekauft', 'gekauft', `essen${E}`, 'ernährung', 'rezept', 'kochen', 'auf die liste', 'wir brauchen', 'essensplan', 'gericht', 'mahlzeit', 'abendessen', 'mittagessen', 'frühstück', 'fruehstueck'),
    // 18.12. (A7): Liste/Plan/Gerichte lesen zuerst, dann draufsetzen bzw. eine Mahlzeit einplanen.
    werkzeuge: ['einkauf_lage', 'einkauf_setzen', 'essen_planen'] },
  // 18.12. (A7): Familie & Partnerschaft — nur im Modus Privat (lib/manni/modus.ts); „Partner“ meint hier die Partnerschaft.
  { id: 'familie', muster: W('familie', 'wertsch(ä|ae)tz', 'w(u|ü)nsch', 'zielkarte', 'familienrunde', 'menschen', 'freund', 'kontakte? privat', 'thema f(ü|ue)r', 'partnerschaft', 'partner(in)?', 'vereinbarung', `dates?${E}`, 'date-idee', `paar${E}`, 'beziehung', 'geburtstag', 'jahrestag', 'wir zwei', 'zweisamkeit', 'paar-?gespräch', 'paargespräch',
      // 23.12.: Wochen-Check, Monats-Check-up und „Unser Rhythmus“ (familie_lage teil wochencheck · rhythmus; eintragen als Karte über aktion_vorbereiten).
      'wochen-?check', 'monats-?check', 'check-?up', 'wie war unsere woche', 'wie geht es uns', 'unser(en)? rhythmus', 'ritual'),
    werkzeuge: ['familie_lage', 'familie_eintrag'] },
  // 24.12.: eigener Privat-Vault (nur Modus Privat) — private Notizen lesen, anlegen, ergänzen.
  { id: 'privat-notizen', muster: W('meine notiz', 'private notiz', 'private[nm]? notizen', 'meine[nm]? (privaten )?notizen', 'privat notier', 'notier (mir|das)', 'schreib (mir|das) auf', 'aufschreiben', 'tagebuch', 'journal', 'privat-?vault', 'mein vault', 'in obsidian', 'in meinen notizen', 'gespr(ä|ae)chszettel', 'heute vor einem jahr', 'vor einem jahr', 'vor (drei|3) monaten', 'r(ü|ue)ckschau', 'was war (damals|vor)'),
    werkzeuge: ['privat_notizen', 'privat_notiz'] },
  { id: 'kalender', muster: ODER(W('termin', 'kalender', `block${E}`, `block(e|en|st|t)${E}`, 'reservier', 'blöcke', 'einplan', `plane?n?${E}`, 'fokuszeit', 'zeitfenster', `uhr${E}`, 'übermorgen', 'nachmittag', 'vormittag', 'absag', 'einlad', 'meeting', 'treffen', 'zeit blocken', 'zeit für', 'zeit fuer',
      // 19.12. (Paket „Kette“): „Anruf am Dienstag um 14:30“, „Rückruf“, „Telefonat“ — der Termin als Karte (termin_vorbereiten mit kontakt) steht dann mit im Zug.
      'um \\d{1,2}([:.]\\d{2})?', 'r(ü|ue)ckruf', 'zur(ü|ue)ckruf', 'telefonat',
      // 24.12. (Ausbau Kalender & Planung): Wochenvorschlag/-plan, Serie, Fokuszeit, Abwesenheit, Arbeitsort.
      'wochen-?vorschlag', 'wochen-?plan', 'woche planen', 'serie', 'jeden (montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|tag|morgen)', 'arbeitsort', 'home-?office'),
      // 19.12.: „Fokusblock“, „Sportblock“, „Arbeitsblock“, „Kundentermin“ — Zusammensetzungen.
      T('\\p{L}{2,}block', '\\p{L}{2,}termin')),
    // 18.12.: Termine lesen und als Karte vorbereiten (anlegen · verschieben · absagen); Wörter absag, einlad, meeting, treffen dazu.
    // 19.12.: termin_brief (Gesprächsvorbereitung per Regel, nur Business — in Privat lehnt die Hülle es ab) direkt nach termine_lesen.
    // 24.12. (Ausbau Kalender & Planung): Kalender-Zuordnung und Wochenvorschlag lesen (Aktionen kalender_zuordnen · woche_planen · woche_uebernehmen).
    werkzeuge: ['termin_vorbereiten', 'termine_lesen', 'termin_brief', 'plan_block', 'kapazitaet_lage', 'termin_verknuepfen'] },
  // 24.12.: Kalender-Zuordnung und Wochenvorschlag als eigener Bereich — im Kalender-Bereich verdrängten sie bei drei Bereichen ein Werkzeug je nach Wortfolge.
  { id: 'kalender-planen', muster: W('wochen-?vorschlag', 'wochen-?plan', 'woche planen', 'woche (ü|ue)bernehm', 'kalender zuordn', 'zuordnung', 'welche[rns]? kalender', 'ordne .{0,30}kalender', 'kalender .{0,30}zu(ordnen)?\\b'),
    werkzeuge: ['kalender_zuordnung_lage', 'wochenvorschlag_lage'] },
  { id: 'aufgaben', muster: W('aufgabe', 'todo', 'to-do', 'erledig', 'projekt', 'unterlage', 'datei', 'dokument', 'überfällig', 'ueberfaellig', 'verschieb', 'priorit', 'zuweis', 'zuständig', 'was steht an', 'abhak', `hak${E}`, 'umhäng', 'umhaeng', 'archivier', 'papierkorb',
      // 19.12.: getrennte Verbform „Hake die Meditation ab“, „Hak das mal ab“.
      `hak(e|t|en)?\\s.{1,60}?\\sab${E}`),
    // A5b (18.12.): Projekt-Struktur lesen, umhängen, Projekt/Listen anlegen.
    // 19.12. (Abdeckung P4): archivieren / Papierkorb als Karte (aufgabe_ablegen) — Wörter archiv, papierkorb, ableg, lösch dazu.
    werkzeuge: ['aufgaben_lage', 'aufgabe_aendern', 'projekt_struktur', 'aufgabe_verschieben', 'was_haengt', 'projekt_anlegen', 'aufgabe_ablegen', 'aufgabe_an_zoe', 'projekt_unterlagen', 'datei_lesen'] },
  // 24.12. (Aufgaben je Firma): Lage je Gesellschaft/Space (nur Business, MODUS_INHALT) — „wie stehen die Firmen?“, „wer hat was?“.
  { id: 'firmen-aufgaben', muster: W('wer hat was', 'je (firma|gesellschaft)', 'pro (firma|gesellschaft)', 'in welcher (firma|gesellschaft)',
      '(aufgaben?|projekte?|to-?dos?).{0,40}(firmen|firma|gesellschaft|holding)', '(firmen|firma|gesellschaft|holding).{0,40}(aufgabe|projekt|to-?do)'),
    werkzeuge: ['firmen_aufgaben_lage', 'aufgaben_lage', 'projekt_struktur', 'projekt_anlegen', 'create_task'] },
  // 24.12.: Projekt/Liste pflegen (umbenennen, Ende, Zuständige, Farbe, Reihenfolge) und Projekt-Dateien umbenennen/entfernen — alles Karte.
  { id: 'projekt-pflege', muster: W('umbenenn', 'benenn', 'umsortier', 'reihenfolge', 'farbe', 'projektende', 'enddatum', 'ende des projekts', 'zuständige', 'zustaendige', 'mitglied',
      'datei.{0,40}(entfern|weg|umbenenn|beschreib)', '(entfern|lösch|loesch).{0,40}datei', 'liste.{0,40}(ganz )?nach (oben|unten)', 'schieb.{0,60}liste'),
    werkzeuge: ['projekt_aendern', 'datei_bearbeiten', 'datei_entfernen', 'projekt_struktur', 'projekt_unterlagen'] },
  // A5b (18.12.): „Heute“ — Top 3 und Briefing lesen, Top 3 festlegen.
  { id: 'heute', muster: W('top ?-?3', 'top drei', 'briefing', 'tagesstart', 'tag starten', 'mein(en)? tag', 'heute (an|dran|wichtig)', 'was steht heute', 'prioritäten (für )?heute', 'prioritaeten (fuer )?heute'),
    werkzeuge: ['heute_lage', 'top3_festlegen', 'aufgaben_lage'] },
  // 19.12.: „Jahresziele“, „Quartalsziel“ — Ziele auch in Zusammensetzungen (vorher traf nur „Ziel…“ am Wortanfang, Privat las gar keine Ziele).
  { id: 'planung', muster: ODER(W('ziel', 'meilenstein', `fokus${E}`, `okr${E}`, 'quartal', 'kapazit', 'routine', 'nordstern', 'vision', 'fokus-?zähler', 'fokus-?zaehler', 'fokus-?soll', 'umbuch', 'zeit-?block',
      // 19.12. (Runde 2 „Schärfen“): Urlaub und Abwesenheit (kapazitaet_ausnahme), Stunden je Woche (kapazitaet_grundwert), Zeit zuordnen.
      // 23.12. (Monat/Quartal/Jahr planen): die geführten Planungen und der Jahresplan.
      '(monat|quartal|jahr) planen', 'jahresplan',
      'urlaub', 'abwesen', 'einheit', 'business-?frei', 'arbeitsrahmen', 'erinnerung(en)? (aufs|auf das) handy', 'frei ?nehmen', 'freie[rn]? tag', 'feiertag', 'stunden (je|pro|die) woche', 'wochenstunden', 'arbeitszeit', 'zeit (zuordnen|umbuchen|buchen)',
      // 23.12. (Planen per Stimme): Last, Zeit und Produktivität — „Was ist diese Woche zu viel?“, „Schaffen wir das zeitlich?“, „Wie produktiv war ich?“.
      'zu viel', 'überlast', 'ueberlast', 'zeitlich', 'schaffen wir das', 'auslastung', 'produktiv', 'fokuszeit', 'wie viel zeit', 'plan-?treue'), PLAN_FRAGE, T('\\p{L}{2,}ziel')),
    // A5a (18.12.): Planung und Kapazität lesen.
    // 19.12. (Abdeckung P4): Fokus-Zähler starten/beenden (fokus_schalten, Karte); Ziel/Routine/Kapazität/Soll/Zeit ändern = aktion_vorbereiten.
    // 23.12.: setze_ziele (Controlling-Umsatzziele) gehört zu finanzen — hier verwechselte es sich mit Planungszielen (ziel_anlegen über aktion_vorbereiten).
    // 24.12.: meilenstein_austausch nach vorn — Notiz/Verlauf/Link am Meilenstein (sonst fiel es bei „Meilenstein … Notiz“ hinter die Grenze 20).
    werkzeuge: ['setze_meilenstein', 'meilenstein_austausch', 'setze_fokus', 'planung_lage', 'kapazitaet_lage', 'plan_pruefen', 'fokus_schalten'] },
  // 18.12.: das Gedächtnis (fakt_merken, frag_gedaechtnis) wohnt hier statt im Kern.
  { id: 'wissen', muster: W('notiz', `brain${E}`, 'vault', 'obsidian', 'protokoll', 'wissen', 'offene frage', 'merk', 'gedächtnis', 'gedaechtnis', 'erinner'),
    // 20.12. (Prüfgespräche): notiz_anlegen an zweiter Stelle — trifft ein Satz vier Bereiche, bekommt jeder nur drei Plätze, und „Leg im Brain eine Notiz an“
    // fand das Werkzeug sonst nicht (Manni antwortete, er könne nicht ins Brain schreiben).
    werkzeuge: ['suche_wissen', 'notiz_anlegen', 'fakt_merken', 'frag_gedaechtnis', 'notiz_ergaenzen'] },
  // 23.12.: eine bestehende Brain-Notiz ÄNDERN oder verknüpfen (lib/manni/notiz-aendern-werkzeug.ts, nur Karte) — „ändere in der Notiz X …“, „korrigier im
  // Brain …“, „trag im Brain bei X ein, dass …“, „verknüpf die Notiz X mit Y“. Eigener Bereich, damit notiz_aendern auch in einem Satz über vieles einen Platz hat.
  { id: 'brain-aendern', muster: T(
      // 23.12. (Wächter Handy): „Gesprächsnotiz … ein Follow-up“ ist kein Brain-Wunsch — „Notiz“ nur als eigenes Wort, „ein“ nur als „trag … ein“.
      '(änder|aender|korrigier|berichtig|aktualisier|ersetz|verbesser|trag|verknüpf|verknuepf|verlink)\\p{L}*[^.?!]{0,60}(?<![\\p{L}])(notiz|brain|obsidian|vault)',
      '(?<![\\p{L}])(notiz|brain|obsidian|vault)[^.?!]{0,80}(änder|aender|korrigier|berichtig|aktualisier|ersetz|verknüpf|verknuepf|verlink|trag\\p{L}*[^.?!]{0,40}(?<![\\p{L}])ein(?![\\p{L}]))'),
    werkzeuge: ['notiz_aendern', 'notiz_verknuepfen', 'suche_wissen'] }, // 23.12.: verknüpfen vor suche_wissen (das kommt auch über „wissen“)
  // 19.12. spät: Korrektur an Mannis Verhalten → EIN Lernsatz als Karte (lib/manni/brain-auftraege.ts) — „künftig“, „mach das nie wieder so“, „antworte kürzer“.
  { id: 'lernen', muster: W('künftig', 'kuenftig', 'in zukunft', 'nie wieder', 'nicht mehr so', 'mach das (nie|nicht mehr)', 'antworte (kürzer|kuerzer|knapper)', 'frag (nicht|nie) (erst|vorher)', 'lern(e|satz)', 'merk dir,? (dass )?du',
      // 22.12. (MANNI_5X_PLAN A6): Wochen-Rückblick und „Was hast du gelernt?“ (manni_woche, nur lesen).
      'was hast du (diese|in dieser|letzte|die letzte|der letzten|vorige) woche', 'was hast du (alles |denn )?gelernt', 'was hat manni', 'rückblick', 'rueckblick', 'rückmeldungen', 'rueckmeldungen'),
    werkzeuge: ['lernsatz_merken', 'manni_woche'] },
  // 23.12.: Tagesbilanz — „Wie war mein Tag?“, „Was habe ich heute geschafft?“, „Tagesabschluss“ (nur lesen).
  { id: 'tagesbilanz', muster: W('wie war (mein|der|unser) tag', 'wie läuft (mein|der) tag', 'wie laeuft (mein|der) tag', 'was (habe|hab) ich heute', 'was haben wir heute', 'heute geschafft', 'heute erledigt',
      'was ist heute (noch )?offen', 'tagesbilanz', 'tagesabschluss', 'tag abschließen', 'tag abschliessen', 'feierabend'),
    werkzeuge: ['tagesbilanz_lesen'] },
  // 23.12.: Buchungslink in Mail/Nachricht — „mit meinem Buchungslink“, „Link zum Termin buchen“.
  { id: 'buchungslink', muster: W('buchungs-?(link|seite|kalender)', 'link zum (termin|buchen|terminbuchen)', 'termin(e)? (selbst )?buchen', 'calendly', 'terminlink'),
    werkzeuge: ['buchungslinks_lesen'] },
  // 23.12.: „Schick ihm den Buchungslink“ — die Mail dazu nur im Modus Business (Regel `buchungslink-mail`, Liste in lib/manni/modus.ts).
  { id: 'buchungslink-mail', muster: W('buchungs-?(link|seite)', 'link zum (termin|buchen|terminbuchen)', 'terminlink', 'calendly'),
    werkzeuge: ['buchungslinks_lesen', 'mail_neu_vorbereiten'] },
  { id: 'inbox', muster: W('e-?mails?', `mails?${E}`, 'postfach', 'whats-?app', `chats?${E}`, 'inbox', 'posteingang', 'nachricht', 'geschrieben', 'antwort', 'zurückschreib', 'zurueckschreib',
    'faden', 'mailverlauf', 'kam (heute|gestern) (rein|herein)'),
    // 18.12.: Antwort als Entwurf per Satz (Karte im Stapel); Wörter antwort, zurückschreib dazu.
    // A5b (18.12.): Inbox-Lage ohne Text Dritter und Handgriffe (erledigen · später · in Aufgabe …).
    // 22.12. (A1 „Mail ganz“): suchen (Kontakt/Firma/Zeitraum/offen) und Faden ganz lesen; Wörter faden, mailverlauf, „kam heute/gestern rein“ dazu.
    werkzeuge: ['mails_suchen', 'mail_faden_lesen', 'inbox_lage', 'lies_postfach', 'inbox_aktion', 'mail_antwort_vorbereiten'] },
  // 19.12.: NEUE Mail an einen Kontakt als Karte (lib/manni/mail-neu.ts: Follow-up, Nachfassen nach einem Angebot, Mahn-Mail) — ein eigener kleiner
  // Bereich, damit das Werkzeug nur bei dieser Absicht einen Platz nimmt (im Bereich inbox verdrängte es in gemischten Zügen ein Fachwerkzeug). Nur im
  // Modus Business (lib/manni/modus.ts); die Sicht Privat lehnt das Werkzeug zusätzlich selbst ab.
  // 19.12. (lib/manni/kampagne-aus-gespraechen-server.ts): „Mach aus den letzten 50 Gesprächen eine Kampagne mit Sonderangebot und Mail-Reihe“ — ein
  // eigener kleiner Bereich (wie mail-neu), damit die zwei Werkzeuge nur bei dieser Absicht einen Platz nehmen: Muster lesen (gekapselt) und EINE Karte
  // vorbereiten; den Stand liest danach marketing_stand (nur=kampagne). Nur im Modus Business (lib/manni/modus.ts).
  { id: 'kampagne-gespraeche', muster: W(...KALT_WORTE, '(letzten|aus den|aus unseren|basis der|basis von)\\s.{0,40}?gespr(ä|ae)ch', 'gespr(ä|ae)chs?-?muster', '(e-?)?mail-?(reihe|serie|strecke|sequenz)', 'sonderangebot', 'sonderaktion',
      'kampagne\\s.{0,80}?(gespr(ä|ae)ch|follow[- ]?up|reihe|losschalt|starten|freigeben)', 'gespr(ä|ae)ch\\S*\\s.{0,80}?kampagne', 'n(ä|ae)chsten? mails? der (reihe|kampagne)', 'was h(ö|oe)ren wir'),
    // Die Karte zuerst: das erste Werkzeug eines Bereichs weicht nie einem nachgezogenen Lese-Werkzeug (siehe `manniWerkzeugWahl`).
    werkzeuge: ['kampagne_aus_gespraechen_vorbereiten', 'gespraeche_muster', 'marketing_stand'] },
  { id: 'mail-neu', muster: W(`schreib(e|st|t|en)?\\s.{0,60}?(e-?mails?${E}|mails?${E}|follow[- ]?up|nachricht)`, `schick(e|st|t|en)?\\s.{0,60}?(e-?mails?${E}|mails?${E}|follow[- ]?up)`, `(e-?)?mail an${E}`,
      '(e-?)?mail (schreiben|schicken|senden|vorbereiten|aufsetzen)', 'follow[- ]?up-?(e-?)?mail', 'nachfass', 'nachhak', `fass(e|en|t)?\\s.{1,60}?\\snach${E}`, 'anschreib', 'mahn-?(e-?)?mail', 'zahlungserinnerung',
      // 19.12. (Versand über das Postfach der Gesellschaft): Angebot/Rechnung verschicken, „welche Postfächer“, „aus welchem Postfach“.
      `(angebot|rechnung)\\S*\\s.{0,60}?(schick|send|verschick|versend|rausschick|rausgeh|raus${E})`, `(schick|send|verschick|versend)\\S*\\s.{0,60}?(angebot|rechnung)`, 'postfächer', 'postfaecher', '(welche[sm]?|aus (welchem|dem)|über (welches|das)) postfach', 'absender-?(postfach|adresse)'),
    werkzeuge: ['mail_neu_vorbereiten', 'beleg_mail_vorbereiten', 'postfaecher_lage'] },
  // 19.12.: Follow-up-REGEL (lib/manni/followup-regel-werkzeuge.ts: „schick ihm nach 3 Tagen ein Follow-up, falls er nicht antwortet“) — ein eigener kleiner
  // Bereich mit engem Muster (Bedingung „falls/wenn … nicht antwortet“, „nach/in n Tagen“ zusammen mit Follow-up/Mail, „Follow-up-Regel“, laufende Follow-ups
  // ansehen/abbrechen). Nur im Modus Business (lib/manni/modus.ts); die Sicht Privat lehnen die Werkzeuge zusätzlich selbst ab.
  { id: 'followup-regel', muster: W('follow[- ]?up-?regel', '(falls|wenn|sofern)\\s.{0,60}?(nicht|keine?)\\s.{0,20}?(antwort|meld|reagier|rückmeld|rueckmeld)', '(nach|in)\\s(\\d{1,2}|zwei|drei|vier|fünf|fuenf|sieben)\\s(werk)?tagen?\\s.{0,60}?(follow[- ]?up|nachfass|mail|nachhak)',
      '(follow[- ]?up|nachfass|mail|nachhak).{0,60}?(nach|in)\\s(\\d{1,2}|zwei|drei|vier|fünf|fuenf|sieben)\\s(werk)?tagen?', 'automatisch(e|es|en)?\\s(follow[- ]?up|nachfass)', 'follow[- ]?ups?\\s.{0,30}?(abbrech|stopp|laufen|geplant)'),
    werkzeuge: ['followup_regel_vorbereiten', 'followup_regeln_lage', 'followup_regel_abbrechen', 'crm_suche'] },
  // 19.12. spät: Mehrkanal-Ablauf je Leadgruppe (lib/manni/mehrkanal-server.ts: „Leadgruppe X über LinkedIn, Anruf und Mail angehen“, „Touchpoints“) —
  // eine Karte, der Klick legt die Kampagne mit Schrittfolge an. `extern_oeffnen` kommt mit (Touchpoints: Profil/Nummer öffnen, nie automatisch).
  // Nur im Modus Business (lib/manni/modus.ts); die Sicht Privat lehnt das Werkzeug zusätzlich selbst ab.
  { id: 'mehrkanal', muster: W(...KALT_WORTE, `mehr-?kanal`, `multi-?channel`, `touch-?points?${E}`, `lead-?gruppen?${E}`, `(linkedin|anruf|anrufen|mail|telefon)\\S*\\s*(,|→|->|und|dann|danach)\\s.{0,40}?(linkedin|anruf|anrufen|mail|telefon)\\S*\\s*(,|→|->|und|dann|danach)`,
      `(über|ueber)\\s(linkedin|mehrere\\skanäle|mehrere\\skanaele)`, `linkedin\\s(vernetzen|anfrage)\\S*\\s.{0,40}?(dann|danach|→|->)`),
    werkzeuge: ['mehrkanal_ablauf_vorbereiten', 'extern_oeffnen', 'crm_suche'] },
  // 19.12. (Runde 2, Paket K, lib/manni/kanaele-werkzeuge.ts): Website-Inhalte und -Eingänge, Social (Kanäle, Formate, Folgen), Mail aus einer Brevo-Vorlage,
  // WhatsApp an einen Kontakt, Rückmeldungen ohne Kontakt — ein eigener kleiner Bereich (wie mail-neu). `kanaele_stand` liefert die Kennungen
  // (`liestAus` der Aktionen aus lib/manni/aktionen/kanaele.ts), gesendet wird nur als Karte. Nur im Modus Business (lib/manni/modus.ts).
  { id: 'kanaele', muster: W('website', 'webseite', 'homepage', `faq${E}`, 'text-?baustein', `social${E}`, 'instagram', 'tiktok', 'youtube', `folgen?${E}`, 'serienformat', 'not-?aus', 'follower',
      'whats-?app', 'brevo-?vorlage', 'mail-?vorlage', 'vorlagen-?mail', 'rückmeldung', 'rueckmeldung', 'ohne kontakt', 'eing(ang|änge)'),
    werkzeuge: ['kanaele_stand', 'kanal_nachricht_vorbereiten', 'crm_suche'] },
  // 22.12. Kundengewinnung: Funde, Antworten der Woche, häufige Einwände, Lead-Fit — eigener kleiner Bereich, damit sie neben dem vollen
  // Vertriebs-Bereich sicher Platz haben (der Head of Sales bleibt bei 15 eigenen Werkzeugen). Nur im Modus Business (lib/manni/modus.ts).
  { id: 'kundengewinnung', muster: ODER(FUNDE_FRAGE, ANTWORTEN_FRAGE, EINWAND_HAEUFIG_FRAGE, LEAD_FIT_FRAGE, FOLLOWUP_ERLEDIGT_FRAGE, KG_KARTE_FRAGE),
    werkzeuge: ['funde_stand', 'funde_suche_vorbereiten', 'antworten_woche', 'einwaende_haeufig', 'lead_fit', 'crm_suche',
      // 22.12. (Manni bedient die Kundengewinnung): eigenes Follow-up abhaken, Karten (Fund von Hand, Abendlauf, Lead, Positionierung) über crm_vorschlag.
      'followup_erledigen', 'crm_vorschlag'] },
  // 19.12. (lib/manni/extern-oeffnen.ts): „öffne LinkedIn/WhatsApp von …“, „öffne sein Profil“, „ruf … an“ — EIN Knopf, die Person öffnet selbst. Nur im Modus
  // Business (lib/manni/modus.ts); ohne Namen nimmt das Werkzeug den Kontakt des aktuellen Ablauf-Schritts.
  { id: 'extern', muster: W('linked-?in', 'whats-?app', `wa\\.me${E}`, `(ö|oe)ffne\\s.{0,60}?profil`, `ruf(e|st|t)?\\s.{1,60}?\\san${E}`, 'anrufen', 'telefonnummer', `nummer (von|für|fuer)${E}`, 'personensuche',
      // 19.12. spät (Mehrkanal): Instagram-Profil des Kontakts bzw. das eigene der Personenmarke — nur öffnen, nie automatisch.
      `insta(gram)?${E}`),
    werkzeuge: ['extern_oeffnen', 'crm_suche'] },
  // 10.10. (Fulfillment C3): Lieferung je Mandat — Fall, Onboarding, Wert-Konto, Dossier der Analyse.
  { id: 'fulfillment', muster: W('fulfillment', 'dossier', 'onboarding', 'wert-?konto', 'quick ?wins?', 'kick-?off', 'diagnose', 'lieferung', 'kund', 'mandat',
      // 19.12. (Runde 2 „Schärfen“): Lieferschritt abhaken, Mitschrift zum Mandat (fall_schritt · fall_notiz).
      'lieferschritt', 'mitschrift',
      // 19.12. (Runde 2, Paket L): Leistungstreppe/Fortschritt, Report, Analyse-Läufe, Wirkungsbericht, Bibliothek, „Neuer Kunde“ aus Brevo.
      'leistungstreppe', 'treppe', 'lieferobjekt', 'fortschritt', 'report', 'wirkungsbericht', 'fallstudie', 'analyse', 'tiefenbericht', 'interessenabwägung', 'baustein', 'ritual', 'nachsorge', 'neuer kunde', 'neukund', 'projekt starten'),
    // 18.12. (A4): lieferung_lage — Lieferstand je Mandat (Kennungen, Zahlen), Grundlage für fall_schritt/fall_starten/fall_notiz.
    werkzeuge: ['fulfillment_lage', 'mandate_lage', 'lieferung_lage'] },
  // Unternehmen (13.12. Nacht, V3): Fristen, Pflichten, Verträge, Beschlüsse — Manni liest das Register selbst und fragt für das Schild den Head of Recht (`head_fragen`, immer dabei).
  // 22.12.: `automatik_lage` (was läuft automatisch, Vorlagen V01–V18 für `prozess_aus_vorlage`) — Wörter automatisch/Automatik, Vorlage übernehmen, V01–V18.
  { id: 'prozesse', muster: ODER(AUTOMATIK_FRAGE, W('prozess', 'werkstatt', 'automation', 'ablauf', 'abläufe', 'workflow', `läufe?${E}`, 'auslöser', 'ausloeser', 'probelauf', 'stellschraub', 'veröffentlich', 'veroeffentlich')), werkzeuge: ['prozesse_lage', 'automatik_lage', 'prozess_ansehen', 'heads_lage'] },
  { id: 'business', muster: W('gesellschaft', 'holding', 'gründung', 'wem gehört', 'beteiligung', 'business', 'unternehmen', 'pflicht', 'fristen?', 'vertr(ag|äge)', 'beschluss', 'beschlüsse', 'satzung', 'compliance', 'handelsregister',
      // 19.12. (Abdeckung P5): Schild und Register bedienen — Risiken, Pflichtdokumente, Marken/Domains/Versicherungen, Cap-Table, Organe.
      'risik', 'pflichtdokument', 'versicherung', 'markenschutz', 'wortmarke', 'bildmarke', 'marke eintragen', 'domain', 'gesellschafter', 'geschäftsführ', 'prokura', 'beirat', 'cap-?table', 'stammkapital', 'steckbrief', 'abstimmung',
      // 19.12. (Runde 2 „Schärfen“): „Trag die Marke ein“, „Halte das Ereignis fest“.
      `marken?${E}`, 'schutzrecht', 'ereignis', 'pflicht-?vermerk'),
    // 18.12. (A6): unternehmen_lage zuerst — Ampel, Pflichten & Fristen, Risiken als Zahlen, offene Eintragungen (lib/manni/unternehmen-werkzeuge.ts).
    // 19.12. (P5): unternehmen_akte — die Kennungen der Einträge einer Gesellschaft, Grundlage für schild_…/register_…/beschluss_… (aktion_vorbereiten).
    werkzeuge: ['unternehmen_lage', 'unternehmen_akte', 'business_index', 'gesellschaften_lesen'] },
  // 19.12. spät: was nur Programmieren löst, als Auftrag für Claude ins Brain (lib/manni/brain-auftraege.ts, Karte) — „kannst du nicht“, „bau ein“, „für Claude“.
  // 24.12.: Aufgaben-Vorschläge aus der eigenen Inbox holen bzw. „automatisch vorschlagen“ schalten (inbox_aktion holen/automatisch; der Schalter immer Karte).
  { id: 'inbox-vorschlaege', muster: W('automatisch.{0,30}vorschl', 'vorschl.{0,40}(inbox|posteingang)', '(inbox|posteingang).{0,40}auf aufgaben'),
    werkzeuge: ['inbox_aktion', 'inbox_lage'] },
  // 24.12.: Brain-Vorschläge (_inbox) lesen/entscheiden und Brain-Regeln anlegen/ändern — entscheiden und Regeln nur als Karte.
  { id: 'brain-vorschlaege', muster: W('brain-?vorschl', 'vorschläge (im|aus dem|fürs) brain', 'vorschlaege (im|aus dem|fuers) brain', 'brain-?regel', 'arbeitsregel', 'regel(n)? (im|fürs|fuers) brain'),
    werkzeuge: ['brain_vorschlaege', 'brain_vorschlag_entscheiden', 'brain_regel_vorbereiten'] },
  { id: 'bauplan', muster: W('bauplan', 'software', 'feature', 'funktion', 'fehler', `bug${E}`, 'kaputt', `idee${E}`, 'verbesser', 'nervt',
      'claude', 'programmier', 'entwickl', 'einbau', 'bau (mir |uns )?(ein|das|so)', 'kannst du (das )?(noch )?nicht', 'geht (das )?(noch )?nicht', 'auftrag für die entwicklung'),
    // 22.12. (A6): „Schreib Claude auf, dass …“ → claude_notiz (Vorschlag in _inbox/, „für Claude“).
    werkzeuge: ['bauplan_notieren', 'claude_auftrag', 'claude_notiz'] },
  { id: 'agenten', muster: W('agent', `lauf${E}`, 'läufe',
      // 23.12. (Funktionsprüfung): „starte“ nur mit Agent/Lauf/Recherche, „öffne“ gar nicht mehr (zog sonst die Agenten in jeden Öffnen-Wunsch).
      'starte?n?\\s.{0,20}(agent|lauf|recherch|research|auftr)', 'recherch', 'research', `board${E}`, 'wochenlage', 'parallel', 'hintergrund', 'lage über alles', 'transkript', 'zielliste', 'prospect', 'outreach',
      // 18.12. (A6): Freigaben und laufende Aufträge lesen (freigaben_lage).
      'freigabe', 'freigeben', 'stapel', 'was (meint|sagt|sagen) (der|die) heads?', 'hinweise von den heads', 'was wartet', 'wartet auf mich', 'genehmig', 'aufträge', 'auftraege'),
    werkzeuge: ['run_agent', 'starte_auftraege', 'open_agent', 'heads_lage', 'freigaben_lage'] },
  // 18.12.: Vorgangs-Gedächtnis (ein früheres eigenes Gespräch nachlesen) und eigene Regeln in Worten (Karte zum Ja, lib/manni/vorgang-werkzeuge.ts).
  { id: 'vorgaenge', muster: W('frühere[snr]? gespräch', 'fruehere[snr]? gespraech', 'letztes mal', 'neulich', 'wie besprochen', 'schon besprochen', `regeln?${E}`, 'immer wenn', 'jedes ?mal,? wenn', 'sobald ein', 'wenn ein(e|er)? .{2,60} (ist|sind|liegt|bleibt|wird),? (dann )?(bereite|erinner|leg|schlag|mach|schreib)'),
    werkzeuge: ['fruehere_gespraeche', 'regel_anlegen'] },
  // 25.12. (lib/manni/waechter-werkzeuge.ts): „Sag mir Bescheid, wenn …“ — eigene Kennzahl-Wächter (beide Modi; Kennzahlen nur aus dem Index der Sicht).
  // 25.12. (12/10): „Was kommt auf mich zu?“ — die nächsten 14 Tage des Bereichs als Bild.
  { id: 'ausblick', muster: W('was kommt (da )?auf (mich|uns) zu', 'n(ä|ae)chsten (zwei|2|14) (wochen|tage)', 'was brennt bald', 'ausblick', 'vorausschau', 'die n(ä|ae)chste zeit'),
    werkzeuge: ['ausblick_lesen', 'termine_lesen', 'aufgaben_lage'] },
  { id: 'waechter', muster: W('sag (mir )?bescheid', 'gib (mir )?bescheid', 'melde? dich,? (wenn|sobald|falls)', 'meld dich,? (wenn|sobald|falls)', 'warn(e)? mich', 'w(ä|ae)chter', 'schwelle', 'alarm,? (wenn|sobald|falls)', `unter .{1,30} f(ä|ae)llt${E}`, `(ü|ue)ber .{1,30} steigt${E}`),
    werkzeuge: ['waechter_anlegen', 'waechter_liste', 'waechter_entfernen'] },
  // 18.12. (Vision Control F1): geführte Abläufe (lib/ablauf) — starten, weiter, Lage. Läuft schon einer, kommen sie über `WahlEingabe.ablauf` sicher mit.
  // A1 (18.12.): Vertriebs-Runden als Ablauf — „Wer ist heute dran?“, „Geh mit mir die Follow-ups durch“, „Lass uns die Pipeline durchgehen“, „Qualifiziere die
  // neuen Leads mit mir“ (Arten followup-runde · pipeline-review · qualifizierung-runde).
  { id: 'ablauf', muster: W('power ?hour', 'forderungs-?lauf', 'mahnlauf', 'rechnungs-?lauf', 'monatsabschluss (machen|durchgehen|starten)', 'wochen-?abschluss', 'woche abschlie(ss|ß)en', 'ablauf starten', 'nächste karte', 'naechste karte', 'nächster schritt', 'naechster schritt', 'überspring', 'ueberspring', 'wo stehen wir',
      'wer ist (heute |gerade |jetzt )?dran', 'follow[- ]?ups? (mit mir )?durch', 'durchgehen', 'durchgeh', 'geh(en)? mit mir', 'pipeline[- ]?review', 'qualifiziere', 'qualifizierungsrunde', 'runde starten', 'nächster deal', 'naechster deal', 'nächster lead', 'naechster lead', 'follow[- ]?up-?runde', 'im laufenden (ablauf|follow|deal|lead|review)',
      // 18.12. (A7): Privat-Abläufe (tages-check-in · wochen-rueckblick-privat).
      'check-?in', 'abendrunde', 'tagesrückblick', 'tagesrueckblick', 'wochen-?rückblick', 'wochen-?rueckblick', 'rückblick', 'rueckblick',
      // 18.12. (A5a): Planungs-Abläufe (woche-planen · woche-privat · ziele-review(-privat) · termin-vorbereiten).
      'woche (planen|durchplanen)', 'plan(e|en)? (die|meine|unsere) woche', 'ziele-?review', 'ziele durchgehen', 'termine? vorbereiten',
      // 23.12.: Monat/Quartal/Jahr planen = ziele-review mit Horizont.
      '(monat|quartal|jahr) planen', 'jahresplan(ung)?', 'monatsplanung', 'quartalsplanung',
      // 18.12. (A6): fristen-durchgang · freigaben-durchgang.
      'fristen-?durchgang', 'freigaben-?durchgang', 'fristen (mit mir )?durch', 'freigaben (mit mir )?durch',
      // 18.12. (A4): Lieferung und Prozesse (mandat-start · lieferwoche · prozess-vorbereiten).
      'liefer-?woche', 'lieferung (durchgehen|der woche)', 'mandat (starten|anlaufen)', 'onboarding (starten|durchgehen)', 'prozess(e)? vorbereiten', 'bereite? (den |einen )?prozess',
      // 18.12. (A3): netzwerk-runde · event-vorbereiten · event-nachbereiten.
      'netzwerk-?runde', 'kontakte pflegen', 'events? (vor|nach)bereiten', '(vor|nach)bereitung (des|vom|für das) event',
      // 18.12. (A5b): inbox-durchgang(-privat) · tag-starten(-privat).
      // 19.12.: Absicht = Verb + Gegenstand, egal in welcher Reihenfolge („Mach den Monatsabschluss“, „Lass uns die Mahnungen machen“, „Bereite das Event morgen vor“).
      '(mach|starte?|lass uns|machen wir|bereite?)\\s.{0,40}?(monatsabschluss|mahnung|mahnlauf|power ?hour|follow[- ]?ups|pipeline|wochenplanung|check-?in)',
      '(monatsabschluss|mahnungen|follow[- ]?ups|power ?hour)\\s.{0,30}?(machen|starten|durchgehen)',
      'bereite?\\s.{0,40}?events?\\s.{0,30}?vor', 'events?\\s.{0,30}?(vorbereiten|nachbereiten)',
      // 22.12. (A4): Morgen mit Manni („Guten Morgen“, „Starte die Morgenrunde“, „Morgen mit Manni“).
      'guten morgen', 'morgen-? ?runde', 'morgen mit manni',
      'inbox[- ]?(durchgang|zero)', 'inbox (mit mir )?durch', 'mails? (mit mir )?durch', 'posteingang (mit mir )?durch', 'tag starten', 'starte?n? (den|meinen|unseren) tag', 'tagesstart', 'top ?-?3 festlegen',
      // 22.12. (Befehls-Katalog): „Starte die Nachbereitung der Termine“, „Lass uns die Termine von heute nachbereiten“ (termine-nachbereiten).
      'nachbereitung\\s.{0,30}?termin', 'termine\\s.{0,30}?nachbereit',
      // 22.12. (Befehls-Katalog): „Starte die Empfehlungsrunde“, „Empfehlungen anfragen“ (empfehlung-runde).
      'empfehlungs-?runde', 'empfehlungen\\s.{0,20}?(anfragen|bitten|einholen)'),
    // 19.12.: einwand_antwort — der Einwand mitten in der Power Hour (Antwortvorschläge per Regel, nur lesen).
    werkzeuge: ['ablauf_lage', 'ablauf_weiter', 'ablauf_starten', 'einwand_antwort'] },
];

export interface WahlEingabe {
  /** Die Nachricht dieses Zugs. */
  text: string;
  /** Die letzten Fragen des Gesprächs (Folgefragen wie „und für Juli?“ zielen auf denselben Bereich). */
  frueher?: readonly string[];
  /** Bezug aus „Manni fragen“ (Markttraktion) — der Vertrieb kommt dann zuerst, das passende Lese-Werkzeug vorneweg. */
  bezug?: { art: string } | null;
  /** Werkzeuge, die die Person überhaupt haben darf (KI-Schalter, Einwilligung, Haushalt) — nur daraus wird gewählt. */
  verfuegbar: ReadonlySet<string>;
  grenze?: number;
  /**
   * Die Frage nennt eine Firma oder Person aus der Markttraktion (Namen aus dem Bestand, vom Server erkannt — lib/manni/bereich-server.ts
   * `textNenntCrm`, 09.10. spät): der Vertrieb kommt dazu, damit Manni einen Fakt dort vorschlagen kann (crm_vorschlag) statt nur zu merken.
   */
  crmGenannt?: boolean;
  /** Die Nachricht trägt eine Datei aus der Aufgaben-Ablage (18.12., Dateien im Chat): `datei_lesen` kommt sicher mit — direkt nach dem Kern. */
  anhang?: boolean;
  /**
   * Modus von Vision Control (18.12., ./modus.ts): nur Bereiche, die in diesem Modus zählen (`MODUS_INHALT[modus].werkzeugBereiche`) — im Modus
   * Privat nie Lagebild/Vertrieb/Finanzen der Firma, im Business nie Haushalt/Gesundheit/Ernährung. Ohne Angabe (Chat außerhalb) wie bisher.
   */
  modus?: 'business' | 'privat' | null;
  /** Für die Person läuft im Bereich des Gesprächs ein Ablauf (18.12., lib/ablauf): die drei Ablauf-Werkzeuge kommen sicher mit — direkt nach dem Kern. */
  ablauf?: boolean;
  /** 22.12.: Art des laufenden Ablaufs (z. B. 'angebote-runde') — zieht die Werkzeuge der Runde nach vorn (`ABLAUF_ART_WERKZEUGE`). */
  ablaufArt?: string | null;
}

/** Bezug → das Werkzeug, mit dem Manni zuerst nachsieht (wie crmBezugHinweis). */
const BEZUG_WERKZEUG: Readonly<Record<string, string>> = {
  kontakt: 'kontakt_akte', firma: 'firma_akte', deal: 'pipeline', angebot: 'angebote_lage', mandat: 'mandate_lage', event: 'events_lage',
  markttraktion: 'kennzahlen', sales: 'sales_lage', marketing: 'marketing_lage', 'event-welt': 'events_lage', qualifizierung: 'qualifizierung_lage', stammdaten: 'stammdaten_lage',
};

/**
 * Nennt die Frage einen bestimmten Gegenstand des Vertriebs, rückt sein Lese-Werkzeug nach vorn (wie beim Bezug) — so ist „Wie stehen
 * die Angebote?“ nie ohne `angebote_lage`, auch wenn die Plätze knapp sind (13.12., Paket A1).
 */
/** 24.12. (Prüfgespräch „Chance anlegen“): Person über den letzten Termin beschrieben („der Kontakt aus dem letzten Erstgespräch“). */
export const LETZTER_TERMIN_FRAGE = /(letzte[nmrs]?|aus dem)\s+(termin|erstgespr(ä|ae)ch|call|meeting)/i;
const CHANCE_ANLEGEN_FRAGE = /(chance|deal|opportunity)\s.{0,40}?(an(legen)?\b|anleg|eintrag|aufnehm)|(leg|trag)\w*\s.{0,60}?(chance|deal)/i;
export const VERTRIEB_VORNE: readonly { muster: RegExp; werkzeug: string }[] = [
  // 24.12.: Kontakt über den letzten Termin → termine_lesen vorn (Bezug am Termin); Chance anlegen genannt → chance_anlegen vorn
  // (bei drei Bereichen fiel es sonst über die Grenze).
  { muster: LETZTER_TERMIN_FRAGE, werkzeug: 'termine_lesen' },
  { muster: CHANCE_ANLEGEN_FRAGE, werkzeug: 'chance_anlegen' },
  // 22.12.: Deals in Gefahr, Prognose, Automatik — genannt rücken sie nach vorn (die Liste des Vertriebs ist voll).
  { muster: GEFAHR_FRAGE, werkzeug: 'deals_in_gefahr' },
  { muster: PROGNOSE_FRAGE, werkzeug: 'prognose' },
  { muster: AUTOMATIK_FRAGE, werkzeug: 'automatik_lage' },
  // 22.12. (Kundengewinnung 2.6): Firmen-Suche (Stand + Karte), Antworten der Woche, Einwand-Bibliothek.
  { muster: FUNDE_FRAGE, werkzeug: 'funde_stand' },
  { muster: FUNDE_FRAGE, werkzeug: 'funde_suche_vorbereiten' },
  { muster: ANTWORTEN_FRAGE, werkzeug: 'antworten_woche' },
  { muster: ANTWORTEN_FRAGE, werkzeug: 'crm_vorschlag' },
  { muster: EINWAND_HAEUFIG_FRAGE, werkzeug: 'einwaende_haeufig' },
  // 22.12.: „Wie gut passt X zu uns?“ / „Welchen Fit hat …“ → Lead-Fit vorn.
  { muster: LEAD_FIT_FRAGE, werkzeug: 'lead_fit' },
  // 22.12. (Manni bedient die Kundengewinnung): eigenes Follow-up erledigt → direkt abhaken; Lead/Fund/Positionierung/Absage → die Karte (crm_vorschlag).
  { muster: FOLLOWUP_ERLEDIGT_FRAGE, werkzeug: 'followup_erledigen' },
  { muster: KG_KARTE_FRAGE, werkzeug: 'crm_vorschlag' },
  { muster: W('angebot'), werkzeug: 'angebote_lage' },
  // 18.12. („Mach ein Angebot für … über …“): der Weg zum Entwurf als Karte steht dann sicher mit im Zug (Produkte löst crm_vorschlag selbst auf).
  { muster: W('angebot'), werkzeug: 'crm_vorschlag' },
  { muster: W('firm'), werkzeug: 'firma_akte' },
  { muster: W('mandat'), werkzeug: 'mandate_lage' },
  { muster: W('qualifizier', `sql${E}`, `mql${E}`), werkzeug: 'qualifizierung_lage' },
  // 19.12. (Paket „Kette“): „Anruf/Rückruf/Telefonat am <Tag> um <Uhrzeit>“ → das Follow-up mit Uhrzeit als Karte (crm_vorschlag) steht sicher im Zug.
  { muster: W('anruf', 'anzurufen', 'r(ü|ue)ckruf', 'zur(ü|ue)ckruf', 'telefonat', 'telefonier', 'ruf(e|st|t)? .{1,40} an'), werkzeug: 'crm_vorschlag' },
  { muster: W('power ?hour', 'anruf', 'telefon', 'wen soll', 'wer ist (heute |gerade |jetzt )?dran'), werkzeug: 'sales_lage' },
  // 19.12.: ein berichteter Einwand → einwand_antwort; Gesprächsvorbereitung → termin_brief.
  { muster: EINWAND, werkzeug: 'einwand_antwort' },
  { muster: W('gesprächsvorbereitung', 'gespraechsvorbereitung', 'auf (den|das|unser|mein) (termin|gespräch|gespraech|meeting)'), werkzeug: 'termin_brief' },
  // 22.12. (Sales führen): „ist jetzt Kunde“, „zum Kunden machen“, „hat unterschrieben“ → setze_kunde sicher im Zug (sonst nur, wenn Platz ist).
  { muster: W('(ist|wird|als) (jetzt |nun |ab sofort )?kund', 'zum kunden', `kunde${E}\\s.{0,20}?(machen|setzen|eintragen|markieren)`, 'hat unterschrieben', 'unterschrieben hat', 'auftrag erteilt', 'zusage bekommen'), werkzeug: 'setze_kunde' },
  // 22.12. (Befehls-Katalog): Traktions-Index und Kennzahlen genannt → `kennzahlen` vorn (steht sonst nur im Marketing).
  { muster: W('kennzahl', 'traktions'), werkzeug: 'kennzahlen' },
  // 22.12. (Befehls-Katalog): Entwurf für Beitrag, Newsletter oder Segment → die Karte (`crm_vorschlag`) sicher im Zug, auch wenn viele Bereiche treffen.
  { muster: W('beitr(ag|äge)', 'newsletter-?entwurf', 'segment'), werkzeug: 'crm_vorschlag' },
  // 23.12. (Vertrieb 10/10): Anruf vorbereiten, nächste Schritte, Deal-Gründe, hängende Deals, eingeschlafene Leads, Montagsbericht, Angebot im Anruf,
  // Einwand-Training — genannt rücken sie nach vorn (die Liste des Vertriebs ist voll).
  { muster: W('(bereite?|vorbereit)\\S*\\s.{0,30}?(auf )?(den |das )?(anruf|telefonat|gespr(ä|ae)ch|call)\\S*\\s(mit|bei)\\s', '(anruf|telefonat|call)\\S*\\s(mit|bei)\\s.{1,60}?vorbereit', 'was sage ich (gleich |nachher )?(bei|zu)\\s'), werkzeug: 'anruf_vorbereiten' },
  { muster: W('was soll ich (als n(ä|ae)chstes|jetzt|heute) (im )?(vertrieb|sales)', 'n(ä|ae)chste(n)? schritte? im (vertrieb|sales)', 'was bringt (jetzt|gerade|heute) am meisten', 'womit fange ich (heute )?(im )?(vertrieb|sales)'), werkzeug: 'vertrieb_naechste_schritte' },
  { muster: W('warum (verlieren|gewinnen) wir', 'verlustgr(ü|ue)nde', 'gewinngr(ü|ue)nde', 'woran scheiter', 'win[- ]?loss', 'deal-?gr(ü|ue)nde'), werkzeug: 'deal_gruende' },
  { muster: VERTRIEB_ASSIST_FRAGEN.haengen, werkzeug: 'deals_haengen' },
  { muster: VERTRIEB_ASSIST_FRAGEN.kalt, werkzeug: 'leads_eingeschlafen' },
  { muster: VERTRIEB_ASSIST_FRAGEN.montag, werkzeug: 'vertrieb_montag' },
  // 23.12. (Funktionsprüfung): `\b` kennt keine Umlaute — „Angebot über …“ traf nie. Wortgrenzen über \p{L}.
  { muster: T('(?<![\\p{L}])angebot(?![\\p{L}]).*(?<![\\p{L}])(über|ueber|für|fuer|zu)(?![\\p{L}])'), werkzeug: 'angebot_im_anruf' },
  { muster: /\b(wie antworte ich|was (sage|antworte) ich)\b.*\b(einwand|zu teuer|kein budget|anbieter|unterlagen|später)\b|\bwelche antwort (wirkt|funktioniert)\b/i, werkzeug: 'einwand_antwort' },
  { muster: /\bwelche einw(ä|ae)nde\b.*\b(diese|letzte) woche\b/i, werkzeug: 'einwaende_haeufig' },
];

/**
 * 22.12. (Sales führen): „Bereite die Power Hour / die Telefonate / die Anrufe vor“ heißt VORBEREITEN, nicht starten — Manni soll zuerst nachsehen, wer
 * dran ist und warum (`sales_lage`), statt sofort einen Ablauf zu starten. `sales_lage` kommt dann direkt nach dem Kern, `ablauf_starten` rückt ans Ende
 * seines Bereichs (bleibt verfügbar, falls die Person danach „Starte sie“ sagt).
 */
export const VORBEREITEN_VERTRIEB = ODER(
  W(`bereite?n?\\s.{0,40}?(power ?hour|telefonat|anruf|calls?${E})\\S*\\s.{0,30}?vor${E}`),
  W('(power ?hour|telefonat|anruf)\\S*\\s.{0,30}?vorbereit', 'vorbereitung\\s.{0,30}?(power ?hour|telefonat|anruf)'),
);

/**
 * 22.12. (Sales führen): Kern-Werkzeuge, die im Modus Business weichen dürfen, sobald der Vertrieb das Thema ist (einer der ersten zwei getroffenen
 * Bereiche) — sie kommen nur noch, wenn nach den
 * Bereichen Platz bleibt. Dafür rücken die Vertriebs-Werkzeuge `VERTRIEB_PLATZ` direkt hinter die ersten 13 des Vertriebs. Die Gesamtgrenze bleibt.
 */
export const KERN_WEICHT_VERTRIEB = ['meine_aufgaben', 'freie_zeit'] as const;
/** Reihenfolge = Vorrang auf den zwei frei gewordenen Plätzen; `setze_kunde` rückt zusätzlich über `VERTRIEB_VORNE` nach vorn, wenn es genannt ist. */
/** 22.12. (Runden-Agent): je laufender Vertriebs-Runde die Werkzeuge, die ihr Schritt braucht (Karten/Lesen — nie Versand). */
export const ABLAUF_ART_WERKZEUGE: Readonly<Record<string, readonly string[]>> = {
  'termine-nachbereiten': ['gespraech_auswerten', 'crm_vorschlag'],
  'angebote-runde': ['followup_regel_vorbereiten', 'angebote_lage', 'crm_vorschlag'],
  'linkedin-runde': ['extern_oeffnen', 'netzwerk_status'],
  'empfehlung-runde': ['crm_vorschlag'],
  'wiedervorlage-runde': ['crm_vorschlag', 'kontakt_akte'],
  'pipeline-review': ['deals_in_gefahr', 'prognose', 'deals_haengen'],
  // 23.12.: in der Power Hour das Angebot per Stimme und die Anruf-Vorbereitung zur Karte.
  'power-hour': ['angebot_im_anruf', 'anruf_vorbereiten', 'gespraech_auswerten', 'termin_vorbereiten'], // termin_vorbereiten 23.12.: Folgetermin im Anruf
};

export const VERTRIEB_PLATZ = ['qualifizierung_lage', 'einwand_antwort', 'setze_kunde'] as const;

/** Welche Bereiche ein Zug trifft — in der Reihenfolge, in der sie im Text vorkommen (die aktuelle Frage vor den früheren). */
export function bereicheFuer(text: string, frueher: readonly string[] = [], bezug?: { art: string } | null): string[] {
  const raus: string[] = [];
  if (bezug) raus.push(bezug.art === 'marketing' ? 'marketing' : bezug.art === 'event' || bezug.art === 'event-welt' ? 'event' : bezug.art === 'stammdaten' ? 'crm-pflege' : 'vertrieb');
  for (const t of [text, ...frueher.slice(-2).reverse()]) {
    const treffer = MANNI_BEREICHE.map(b => ({ id: b.id, i: t.search(b.muster) })).filter(x => x.i >= 0).sort((a, b) => a.i - b.i);
    for (const x of treffer) if (!raus.includes(x.id)) raus.push(x.id);
  }
  return raus;
}

/**
 * 19.12. (Runde 2 „Schärfen“): die Lese-Werkzeuge, die in diesem Bereich die Kennungen für Aktionen des Katalogs liefern (`liestAus`) — nur für
 * Aktionen, die es in der Sicht gibt, und nur Werkzeuge, die in diesem Bereich wohnen. Das Lagebild liefert nichts (`OHNE_KATALOG`).
 */
export function leseWerkzeugeFuer(bereich: string, modus?: 'business' | 'privat' | null): string[] {
  const b = MANNI_BEREICHE.find(x => x.id === bereich);
  if (!b || OHNE_KATALOG.has(bereich)) return [];
  const raus: string[] = [];
  for (const a of aktionenFuerSicht(modus ?? 'alle')) {
    const n = liestAusVon(a);
    if (n && b.werkzeuge.includes(n) && !raus.includes(n)) raus.push(n);
  }
  return raus;
}

/** Die Werkzeuge dieses Zugs: Kern, dann die Bereiche reihum — höchstens `grenze` (20) Fachwerkzeuge, dazu die der Bühne; nur Verfügbares, ohne Doppelte. */
export function manniWerkzeugWahl(e: WahlEingabe): { namen: string[]; bereiche: string[] } {
  const grenze = Math.min(e.grenze ?? MANNI_GRENZE, MANNI_GRENZE);
  const namen: string[] = [];
  const nimm = (n: string) => { if (namen.length < grenze && e.verfuegbar.has(n) && !namen.includes(n)) namen.push(n); };
  const getroffen = bereicheFuer(e.text, e.frueher ?? [], e.bezug);
  const bereiche = (e.crmGenannt && !getroffen.includes('vertrieb') ? [...getroffen, 'vertrieb'] : getroffen).filter(id => werkzeugBereichImModus(id, e.modus) && (id !== 'lagebild-privat' || e.modus === 'privat'));
  // 19.12. (Prüfung „Was kann Manni“): trifft nichts, nie nur den Kern — im Vision-Modus das Lagebild des Modus, damit Manni wenigstens nachsehen kann.
  if (!bereiche.length && e.modus) bereiche.push(e.modus === 'privat' ? 'lagebild-privat' : 'lagebild');
  // 22.12.: im Modus Business mit Vertrieb als Thema (unter den ersten zwei getroffenen Bereichen) weichen Aufgaben-Lage und freie Zeit aus dem Kern
  // (kommen nur bei freiem Platz nach den Bereichen). Steht der Vertrieb nur weit hinten in einem Satz über vieles, bleibt der Kern, wie er ist.
  const vertriebVorrang = e.modus === 'business' && bereiche.slice(0, 2).includes('vertrieb');
  const weicht: readonly string[] = vertriebVorrang ? KERN_WEICHT_VERTRIEB : [];
  for (const k of MANNI_KERN) if (!weicht.includes(k)) nimm(k);
  if (e.anhang) nimm('datei_lesen');
  // 19.12. (Abdeckung Runde 2 · D): mit Anhang im Modus Business auch die Vorschau für Beleg/Import/Unterlage und die zwei Karten-Werkzeuge dazu.
  if (e.anhang && e.modus !== 'privat') for (const n of ['datei_eingang', 'datei_importieren', 'datei_ablegen', 'gespraech_auswerten']) nimm(n);
  // 22.12. (Abdeckung): Foto + „Visitenkarte“ im Modus Business → die Lesestelle der Visitenkarte gleich dazu.
  if (e.anhang && e.modus !== 'privat' && /visiten-?karte|business ?card/i.test(e.text)) nimm('visitenkarte_lesen');
  if (e.ablauf) for (const n of ['ablauf_weiter', 'ablauf_lage', 'ablauf_starten']) nimm(n);
  if (e.ablauf && e.ablaufArt) for (const n of ABLAUF_ART_WERKZEUGE[e.ablaufArt] ?? []) nimm(n);
  // 22.12.: „Bereite die Power Hour vor“ → erst nachsehen (sales_lage), nicht starten.
  const vorbereiten = e.modus !== 'privat' && VORBEREITEN_VERTRIEB.test(e.text);
  if (vorbereiten) nimm('sales_lage');
  // 22.12. (A2 Zusammenhänge): „alles zu …“, „Deal … mit Angebot und letzter Mail“ → erst die Kennung nachsehen (crm_suche), dann ansicht_zeigen mit zusammenhang.
  if (e.modus !== 'privat' && zusammenhangWunsch(e.text)) nimm('crm_suche');
  // 23.12. (B2): „Wie viele Kaltmails sind heute noch drin?“ → die Zähler (marketing_stand) sicher im Zug.
  if (e.modus !== 'privat' && KALT_STAND_FRAGE.test(e.text)) nimm('marketing_stand');
  const vorneAlle: string[] = [];
  const listen = bereiche.map(id => {
    const b = MANNI_BEREICHE.find(x => x.id === id)!;
    // Vorne: das Lese-Werkzeug des Bezugs; nennt die Frage einen Eintrag der Markttraktion, danach crm_vorschlag (der Weg „dort festhalten“).
    const genannt = id === 'vertrieb' ? VERTRIEB_VORNE.filter(v => [e.text, ...(e.frueher ?? []).slice(-1)].some(t => v.muster.test(t))).map(v => v.werkzeug) : [];
    // 22.12.: Nennt der Satz den Kontostand ausdrücklich, steht das Werkzeug dafür vorn im Bereich Finanzen (sonst fiel es bei drei Bereichen über die Grenze).
    const vorne = id === 'vertrieb' ? [...(e.bezug ? [BEZUG_WERKZEUG[e.bezug.art]] : []), ...(e.crmGenannt ? ['crm_vorschlag'] : []), ...genannt].filter(Boolean)
      : id === 'finanzen' && /kontostand/i.test(e.text) ? ['setze_kontostand']
      // 23.12. (Prüfgespräche): „Trag die Zahlung … ein“ / „Rechnung erfassen“ — das Erfassungs-Werkzeug fiel bei drei Bereichen über die Grenze.
      : id === 'finanzen' && /(?<![\p{L}])(zahlung|überweisung|ueberweisung|eingang)(?![\p{L}])/iu.test(e.text) && /(?<![\p{L}])(trag|erfass|verbuch|buch)/iu.test(e.text) ? ['erfasse_zahlung']
      : id === 'finanzen' && /(?<![\p{L}])rechnung(?![\p{L}])/iu.test(e.text) && /(trag|erfass|buch|verbuch|neue)/i.test(e.text) ? ['erfasse_rechnung']
      // 23.12. (Planen per Stimme): Liquidität → finanzen_lage + liquiplan_lage vorn; „Passt der Plan …?“ / Was-wäre-wenn → plan_pruefen vorn.
      : (id === 'finanzen' || id === 'planung') && PLAN_FRAGE.test(e.text) ? ['plan_pruefen']
      // 23.12. (Prüfrunde): „Starte einen Fokus … für das Angebot an X“ zog vier Bereiche — fokus_schalten fiel über die Grenze. Fokus-Satz → vorn.
      : id === 'planung' && /fokus\s*(starten|beenden|stoppen|an\b|aus\b|von\s+\d)|(starte|beende|stopp\w*)\s+(einen|den|meinen)?\s*fokus/i.test(e.text) ? ['fokus_schalten']
      : id === 'finanzen' && /liquidit|reicht .{0,20}geld|geld .{0,20}reicht/i.test(e.text) ? ['finanzen_lage', 'liquiplan_lage'] : [];
    vorneAlle.push(...vorne);
    let werkzeuge: readonly string[] = b.werkzeuge;
    // Vertrieb mit Vorrang: die Plätze aus dem Kern gehen an Qualifizierung, Einwand, Kunde setzen — direkt hinter die ersten 13.
    if (id === 'vertrieb' && vertriebVorrang) {
      const ohne = werkzeuge.filter(n => !(VERTRIEB_PLATZ as readonly string[]).includes(n));
      werkzeuge = [...ohne.slice(0, 13), ...VERTRIEB_PLATZ, ...ohne.slice(13)];
    }
    // Vorbereiten ist nicht starten: ablauf_starten ans Ende des Bereichs.
    if (id === 'ablauf' && vorbereiten) werkzeuge = [...werkzeuge.filter(n => n !== 'ablauf_starten'), 'ablauf_starten'];
    return Array.from(new Set([...vorne, ...werkzeuge])).filter(n => e.verfuegbar.has(n) && !namen.includes(n));
  });
  // Reihum: jeder getroffene Bereich bekommt erst sein wichtigstes Werkzeug, dann das zweite … (so verdrängt kein Bereich die anderen).
  for (let i = 0; namen.length < grenze && listen.some(l => l.length > i); i++) for (const l of listen) if (l[i]) nimm(l[i]);
  // Gewichene Kern-Werkzeuge nur, wenn noch Platz ist.
  for (const k of weicht) nimm(k);
  // 19.12. (Runde 2 „Schärfen“): die Lese-Werkzeuge der Aktionen (`liestAus`) der getroffenen Bereiche kommen mit. Ohne sie riet Manni Kennungen oder
  // musste nachfragen („Gast von der Liste nehmen“ ohne das Werkzeug, das die Teilnahmen nennt). Ist kein Platz mehr, weicht dafür das hinterste
  // Werkzeug eines SPÄTER getroffenen Bereichs (ab dem dritten; nie dessen erstes, nie Kern, nie ein genanntes, nie selbst ein Lese-Werkzeug) — die
  // Grenze bleibt, und die beiden vorderen Bereiche verlieren nichts. Gibt es nichts zu weichen (ein, zwei Bereiche und alles voll — der Vertrieb
  // allein füllt alle Plätze), bleibt die Wahl, wie sie ist; dort bringt der genannte Gegenstand sein Lese-Werkzeug nach vorn (`VERTRIEB_VORNE`).
  if (e.verfuegbar.has('aktion_vorbereiten')) {
    const lese = bereiche.flatMap(id => leseWerkzeugeFuer(id, e.modus)).filter((n, i, a) => a.indexOf(n) === i && e.verfuegbar.has(n));
    // Geschützt: alles der beiden vorderen Bereiche, das erste Werkzeug jedes Bereichs, Genanntes — und die Lese-Werkzeuge selbst.
    const vorn = new Set<string>([...listen.slice(0, 2).flat(), ...listen.map(l => l[0]).filter(Boolean), ...lese, ...vorneAlle]);
    const hinten = new Set<string>(listen.slice(2).flat().filter(n => !vorn.has(n)));
    for (const n of lese) {
      if (namen.includes(n)) continue;
      if (namen.length < grenze) { namen.push(n); continue; }
      let i = namen.length - 1;
      while (i >= 0 && !hinten.has(namen[i])) i--;
      if (i >= 0) namen[i] = n;
    }
  }
  for (const b of MANNI_BUEHNE) if (e.verfuegbar.has(b) && !namen.includes(b)) namen.push(b);
  return { namen, bereiche };
}

/** Alle Werkzeuge, die Manni überhaupt direkt bekommen kann (Kern + alle Bereiche) — für den Wächter „über einen Head erreichbar“. */
export const MANNI_DIREKT: ReadonlySet<string> = new Set([...MANNI_KERN, ...MANNI_BUEHNE, ...MANNI_BEREICHE.flatMap(b => b.werkzeuge)]);
