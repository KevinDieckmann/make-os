// ─── Antwort-Einordnung (22.12., Kundengewinnung 2.6 · C) — rein, ohne Modell, client-sicher ─────────────────────────────────────────────
// Eine eingehende Antwort auf eine Kampagne oder ein Follow-up wird per Regel in GENAU EINE Art eingeordnet:
//   abwesenheit · abmeldung · falscher_ansprechpartner · spaeter · einwand · interesse · unklar
// Rangfolge (erste Regel gewinnt): Abwesenheitsnotiz vor allem (automatisch, sagt nichts über das Interesse) → Abmeldung/Widerspruch (Art. 21,
// geht jedem Einwand vor — dieselbe Regel wie lib/crm/einwaende.ts) → falscher Ansprechpartner → „später“ → Einwand → Interesse → unklar.
// Gelesen wird nur der EIGENE Teil der Antwort (`eigenerTeil`: Zitate und „Am … schrieb …“ fallen weg), normalisiert wie die Einwand-Regeln.
// Ergebnis: nur die Art, die Einwand-Arten und die Kennungen der Regeln, die getroffen haben — NIE der Text oder ein Satz daraus. Wer das
// Ergebnis speichert oder meldet, speichert damit keinen Wortlaut Dritter. Die Wörterlisten sind Daten (`ANTWORT_REGELN`); neue Wendung =
// ein Eintrag dort + Testfall in tests/manni-kundengewinnung-luecken.test.ts.

import { eigenerTeil, einwaendeErkennen, einwandNorm, type EinwandArt } from './einwaende';

export const ANTWORT_ARTEN = ['interesse', 'einwand', 'spaeter', 'abmeldung', 'abwesenheit', 'falscher_ansprechpartner', 'unklar'] as const;
export type AntwortArt = typeof ANTWORT_ARTEN[number];
export const istAntwortArt = (x: unknown): x is AntwortArt => typeof x === 'string' && (ANTWORT_ARTEN as readonly string[]).includes(x);

export const ANTWORT_NAME: Readonly<Record<AntwortArt, string>> = {
  interesse: 'Interesse', einwand: 'Einwand', spaeter: 'später melden', abmeldung: 'Abmeldung', abwesenheit: 'Abwesenheit',
  falscher_ansprechpartner: 'falscher Ansprechpartner', unklar: 'unklar',
};

/** Was daraus folgt — nur als Karte, nie von selbst (Satz für Manni und die Oberfläche). */
export const ANTWORT_FOLGE: Readonly<Record<AntwortArt, string>> = {
  interesse: 'Deal anlegen bzw. nächsten Schritt setzen (Karte: crm_vorschlag deal_anlegen / deal_aendern)',
  einwand: 'Einwand beantworten (einwand_antwort) und Antwort entwerfen (mail_antwort_vorbereiten)',
  spaeter: 'Wiedervorlage setzen (Karte: crm_vorschlag followup zum genannten Zeitpunkt)',
  abmeldung: 'Werbesperre setzen (Karte: crm_vorschlag aktivitaet mit ergebnis sperre — nur per Klick) und keine weitere Ansprache',
  abwesenheit: 'nichts tun — nach der Rückkehr erneut nachfassen (Follow-up läuft weiter)',
  falscher_ansprechpartner: 'richtigen Ansprechpartner erfragen bzw. in der Firma suchen (crm_suche), Kontakt ergänzen (Karte)',
  unklar: 'selbst lesen (Inbox) — keine Regel hat sicher gegriffen',
};

/** Eine Regel: Kennung (stabil, nie ändern) + Muster auf dem normalisierten Satz (klein, Umlaute ausgeschrieben). */
export interface AntwortRegel { id: string; art: Exclude<AntwortArt, 'einwand' | 'abmeldung' | 'unklar'>; muster: readonly RegExp[] }

/** Die Wörterlisten als Daten. Abmeldung und Einwände kommen aus lib/crm/einwaende.ts (eine Regel für alle). */
export const ANTWORT_REGELN: readonly AntwortRegel[] = [
  { id: 'abw-auto', art: 'abwesenheit', muster: [/\bautomatische (antwort|nachricht|abwesenheits)/, /\bout of (the )?office\b/, /\bauto-?reply\b/, /\babwesenheitsnotiz\b/] },
  { id: 'abw-zeit', art: 'abwesenheit', muster: [/\bbin (ab|vom|bis|derzeit|zur zeit|momentan|aktuell)?.{0,30}(nicht im (buero|haus)|abwesend|im urlaub|in elternzeit)\b/, /\b(abwesend|im urlaub|nicht erreichbar) (bis|vom|ab|zum)\b/, /\bab dem \d{1,2}\.\d{1,2}\.? (wieder|bin ich wieder)\b/, /\bwieder (im buero|erreichbar|da) (ab|am)\b/] },
  { id: 'falsch-person', art: 'falscher_ansprechpartner', muster: [/\b(bin|ist) (dafuer )?nicht (der|die) richtige\b/, /\bnicht (der|die) richtige(n)? ansprechpartner/, /\bfalsche(n|r)? ansprechpartner/, /\b(wenden sie sich|wende dich) (bitte )?an\b/, /\bleite (das|ihre (mail|nachricht)|deine (mail|nachricht)) (gern(e)? )?weiter\b/, /\bnicht (mehr )?(fuer|in) (diesem|dem) bereich\b/, /\barbeite(t)? nicht mehr (bei|fuer|in)\b/, /\bnicht mehr im unternehmen\b/] },
  { id: 'spaeter-zeit', art: 'spaeter', muster: [/\b(melden sie sich|meld dich|melden sie sich gerne|kommen sie) (bitte )?(gern(e)? )?(nochmal |noch einmal |wieder )?(im|in|ab|nach|anfang|ende|mitte) /, /\b(aktuell|momentan|derzeit|gerade) (leider )?(kein(e)? (zeit|kapazitaet)|zu viel|voll)\b/, /\b(im|ab) (naechsten|kommenden) (jahr|quartal|monat|fruehjahr|sommer|herbst)\b/, /\b(nach|ab) (den feiertagen|dem urlaub|ostern|der sommerpause|q[1-4])\b/, /\bspaeter (nochmal|noch einmal|wieder|darauf zurueck)\b/, /\b(zu einem )?spaeteren zeitpunkt\b/] },
  { id: 'interesse-termin', art: 'interesse', muster: [/\b(gern(e)?|klingt (gut|spannend|interessant)|sehr gern(e)?)\b.{0,40}\b(termin|telefonat|gespraech|call|austausch|kennenlernen|treffen)\b/, /\b(wann|welche[rn]?) (passt|haetten sie|hast du|termin|tage?)\b/, /\b(schicken|senden) sie (mir )?(gern(e)?|bitte)? ?(ein )?(angebot|unterlagen|infos|informationen|preise)\b/, /\b(schick|sende) (mir )?(gern(e)?|bitte)? ?(ein )?(angebot|infos|unterlagen)\b/] },
  { id: 'interesse-allg', art: 'interesse', muster: [/\b(klingt|hoert sich) (gut|spannend|interessant)( an)?\b/, /\b(das )?interessiert (mich|uns)\b/, /\bwir haben interesse\b/, /\bich habe interesse\b/, /\blass(t)? uns (gern(e)? )?(sprechen|telefonieren|reden)\b/, /\bgern(e)? mehr (dazu|erfahren|infos)\b/, /\bruf(en sie)? (mich )?gern(e)? an\b/] },
];

export interface AntwortEinordnung {
  art: AntwortArt;
  /** Einwand-Arten (nur bei art „einwand“, sonst leer). */
  einwaende: EinwandArt[];
  /** Kennungen der getroffenen Regeln (für Nachvollziehbarkeit, ohne Text). */
  regeln: string[];
}

const satzListe = (text: string): string[] =>
  eigenerTeil(text).split(/(?<=[.!?…])\s+|\n+/).map(x => einwandNorm(x)).filter(Boolean);

/** Rein: eine Antwort einordnen. Leerer Text → „unklar“. Gibt NIE Text zurück. */
export function antwortEinordnen(text: string): AntwortEinordnung {
  const roh = String(text ?? '');
  if (!roh.trim()) return { art: 'unklar', einwaende: [], regeln: [] };
  const saetze = satzListe(roh);
  const gesamt = einwandNorm(eigenerTeil(roh));
  const trifft = (art: AntwortRegel['art']): string[] => ANTWORT_REGELN.filter(r => r.art === art && r.muster.some(m => m.test(gesamt) || saetze.some(s => m.test(s)))).map(r => r.id);

  // 1 · Abwesenheit (automatisch) — sagt nichts über das Interesse.
  const abw = trifft('abwesenheit');
  if (abw.length) return { art: 'abwesenheit', einwaende: [], regeln: abw };
  // 2 · Abmeldung/Widerspruch — dieselbe Regel wie die Einwand-Erkennung (geht jedem Einwand vor).
  const e = einwaendeErkennen(roh);
  if (e.abmeldung) return { art: 'abmeldung', einwaende: [], regeln: ['abmeldung'] };
  // 3 · Falscher Ansprechpartner (auch wenn „zuständig“ als Einwand erkannt wurde — das ist hier die genauere Art).
  const falsch = trifft('falscher_ansprechpartner');
  if (falsch.length) return { art: 'falscher_ansprechpartner', einwaende: [], regeln: falsch };
  // 4 · Später (Einwand „spaeter“ zählt mit, ist aber keine Absage).
  const spaeter = trifft('spaeter');
  const nurSpaeter = e.einwaende.length > 0 && e.einwaende.every(x => x.art === 'spaeter');
  if (spaeter.length || nurSpaeter) return { art: 'spaeter', einwaende: [], regeln: spaeter.length ? spaeter : ['einwand-spaeter'] };
  // 5 · Einwand — außer der Rest ist klar Interesse UND der Einwand ist nur eine Rückfrage nach Unterlagen/Referenzen.
  const interesse = trifft('interesse');
  const arten = e.einwaende.map(x => x.art);
  const nurRueckfrage = arten.length > 0 && arten.every(a => a === 'unterlagen' || a === 'referenzen');
  if (arten.length && !(interesse.length && nurRueckfrage)) return { art: 'einwand', einwaende: arten, regeln: arten.map(a => `einwand-${a}`) };
  // 6 · Interesse.
  if (interesse.length) return { art: 'interesse', einwaende: [], regeln: interesse };
  return { art: 'unklar', einwaende: [], regeln: [] };
}

/** Rein: Zahlen je Art (für „Antworten der Woche“). */
export function antwortenZaehlen(liste: readonly Pick<AntwortEinordnung, 'art'>[]): Record<AntwortArt, number> {
  const n = Object.fromEntries(ANTWORT_ARTEN.map(a => [a, 0])) as Record<AntwortArt, number>;
  for (const x of liste) n[x.art]++;
  return n;
}
