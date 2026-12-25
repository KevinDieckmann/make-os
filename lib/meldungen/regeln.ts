// ─── Meldungen (Glocke) — die reinen Regeln (28.09. abends, Paket B2) ─────────
// Ohne Platte, ohne Netz, ohne Uhr: alles, was entscheidet, WAS in der Glocke steht,
// steht hier und ist prüfbar (tests/meldungen.test.ts). Der Speicher (speicher.ts)
// liest/schreibt nur und ruft diese Regeln in EINER Sperre (updateJson).
//
// Regeln:
//  1. Nie an sich selbst: `von === an` wird nicht abgelegt.
//  2. Entdoppeln: je (Art, Bezug) höchstens EINE ungelesene Meldung — eine neuere ersetzt
//     die ältere ungelesene (Kevin weist dieselbe Aufgabe zweimal zu → eine Meldung).
//     Gelesene mit demselben Bezug bleiben als Verlauf stehen.
//  3. Grenze je Person `MELDUNGEN_MAX` (500): zuerst fallen die ältesten GELESENEN weg.
//     Ungelesene gehen nie still verloren — reicht das nicht, werden die ältesten
//     ungelesenen zu EINER Sammelmeldung „+N weitere Meldungen“ zusammengefasst
//     (Zähler `anzahl`, eine vorhandene Sammelmeldung wird mitgezählt).
//  4. Fällig/überfällig werden nie gespeichert, sondern beim Lesen aus den Aufgaben
//     abgeleitet (keine Dauer-Schreibläufe, Tempo-Befund 27.09.). Ihr Gelesen-Merker
//     gilt je Berliner Tag: morgen meldet sich eine noch offene überfällige Aufgabe neu.
//  5. Zuständig „both“ (gemeinsam) zählt für jede Person, die die Glocke sehen darf
//     (der Zugang ist schon auf den Haushalt des Inhabers begrenzt).
//  6. Business-frei (08.10., Lücke 7, lib/arbeitsrahmen/regel.ts): eine Meldung, die in einer Business-freien Zeit der
//     Empfängerin abgelegt wird, trägt `freiBis` (Ende des Fensters, ISO). Ist sie Business (`istBusinessMeldung`: Markttraktion,
//     Netzwerken, Buchungen, Verträge, Aufgaben im Business-Space, Business-Fristen), ruht sie bis dahin (nicht gezeigt, nicht
//     gezählt, „alle gelesen“ fasst sie nicht an) und kommt danach als EINE Meldung „n Business-Hinweise aus der freien Zeit“
//     (`businessfrei:<freiBis>`, mit allen Meldungen darin). Abgeleitete Business-Meldungen (fällig, Follow-up …) erscheinen
//     während des Fensters gar nicht — sie werden danach ohnehin neu abgeleitet. Nichts geht verloren, nichts wird gelöscht.
//     Sicherheit, Verbindungen, Postfach, Kalender-Hinweise, Termine und Privates kommen immer sofort.

import type { MeldungArt, MeldungBezug, MeldungEingabe } from './melden';
import { ruheSaeubern, ruhtNoch, type Ruhezeit } from './ruhe';
import { hinweisEinstellungenSaeubern, hinweiseFalten, hinweiseId, hinweiseTitel, istHinweisArt, type HinweisArt, type HinweisEinstellungen } from './hinweis-budget';
import { geburtstagFuer } from '@/lib/kalender/geburtstag';
// Restpunkte 29.09.: Datum mit Jahreszahl nur außerhalb des laufenden Jahres — dieselbe Regel wie Agenda/Heute.
import { tagKurz } from '@/lib/zeit/kalender-kern';
import { WEG } from '@/lib/wege';
import { vorschlagOrt } from '@/lib/heute/anstehend';

export const MELDUNGEN_MAX = 500;
/** Längster Titel — länger wird abgelehnt, nicht gekürzt (Regel „nie abschneiden“). */
export const TITEL_MAX = 300;
/** Höchstens so viele Kennungen je „gelesen“-Aufruf — mehr → 413. */
export const GELESEN_IDS_MAX = 2000;

export const PERSON_OK = /^[a-z0-9-]{1,40}$/;
const BEZUG_ID_OK = /^[A-Za-z0-9_-]{1,80}$/;
const BEZUG_ARTEN: readonly unknown[] = ['aufgabe', 'buchung', 'buchung-termin', 'buchung-bestaetigung', 'netzwerken', 'kunden-link', 'prozess', 'team', 'familie', 'waechter'];
export const MELDUNG_ID_OK = /^[A-Za-z0-9:_.-]{1,160}$/;
export const ARTEN: readonly MeldungArt[] = ['zuweisung', 'kommentar', 'erwaehnung', 'faellig', 'ueberfaellig', 'zoe', 'buchung', 'kalender', 'netzwerken', 'sicherheit', 'vertrag', 'postfach', 'verbindung', 'agenten', 'medien', 'gesundheit', 'produkte', 'prozess', 'angebot', 'team', 'familie', 'warteliste'];

/** Gespeicherte Arten: die fünf der Schnittstelle + die Sammelmeldung der Grenze. */
export type GespeicherteArt = MeldungArt | 'sammel';
/**
 * Nur abgeleitet, nie gespeichert (29.09., K2): Geburtstag am Vortag und am Tag (lib/kalender/quellen-geburtstage).
 * K6a (29.09.): Termin gleich (≤ 2 h), Nachbereitung offen, Frist (heute/morgen, Kündigung mit Vorlauf), Follow-up
 * heute/überfällig, Kalender-Vorschläge von Manni im Stapel — alle aus lib/heute/anstehend.ts (`anstehendAbleiten`).
 * Offene Buchungsanfragen meldet die Glocke schon beim Eingang (gespeicherte Art „buchung“) — hier nicht doppelt.
 */
export type AbgeleiteteArt = 'geburtstag' | 'termin' | 'nachbereiten' | 'frist' | 'followup' | 'vorschlag' | 'danke' | 'businessfrei' | 'routine' | 'kampagne' | 'hinweise';
// `hinweise` (25.12., lib/meldungen/hinweis-budget.ts): die gesammelten Hinweise eines Tages („+N weitere Hinweise von Manni“) — nur in der Sicht gefaltet, nie gespeichert.
// `kampagne` (02.11., Prüfung D): „n Kampagnen-Mails warten auf Freigabe“ · „n Briefe drucken“ · „n Funde prüfen“ — aus Mail-Stapel und Homepage-Funden
// abgeleitet (lib/crm/motor-dran.ts), nie gespeichert, die Zahl steckt in der Kennung (wie `danke`), immer Business.
// `routine` (10.10., Routinen 2): eine Routine mit „Erinnerung“ ist jetzt dran (Uhrzeit bzw. Tageszeit erreicht, noch nicht erledigt) —
// aus Routinen + eigenem Log abgeleitet (lib/planung/routinen-erinnerung.ts), nie gespeichert; ein älterer Stand leitet sie einfach nicht ab.
// `danke` (02.10., Netzwerken): „n Danke-Mails bereit“ — ab dem Folgetag eines Events, aus Teilnahme + Kartei abgeleitet.

export interface Meldung {
  id: string;
  art: GespeicherteArt | AbgeleiteteArt;
  titel: string;
  link: string;
  von?: string;
  bezug?: MeldungBezug;
  /** ISO-Zeitpunkt. */
  am: string;
  gelesen?: boolean;
  /** Nur bei `sammel`: wie viele Meldungen darin stecken. */
  anzahl?: number;
  /** Abgeleitet (fällig/überfällig), nicht gespeichert. */
  virtuell?: boolean;
  /** Business-frei (Regel 6): in einer Business-freien Zeit der Empfängerin abgelegt — Ende des Fensters (ISO). */
  freiBis?: string;
  /** Ruhezeit (28.11., paar-rhythmus): in der Ruhezeit der Empfängerin abgelegt — bis dahin still gesammelt (zählt nicht), nie Telegram. */
  ruheBis?: string;
  /** Abgeleitet und Business (z. B. eine Business-Frist) — ruht während einer Business-freien Zeit (Regel 6). */
  business?: true;
  /** Nur bei `businessfrei` und `hinweise`: die gesammelten Meldungen (nichts geht verloren). */
  enthalten?: Meldung[];
  /** Hinweis von selbst (25.12.): seine Art — dann steht „Weniger davon“ an der Meldung. */
  hinweis?: HinweisArt;
  /** Dringender Hinweis (zählt nicht ins Tagesbudget). */
  dringend?: true;
  /** Über dem Tagesbudget bzw. „weniger“: am Berliner Tag gesammelt abgelegt (gefaltet in `hinweise:<tag>`, nie Telegram/Push). */
  gesammelt?: string;
}

export interface MeldungEinstellungen {
  /** Auch per Telegram melden — vorgesehen, standardmäßig aus; es wird noch NICHTS versendet. */
  telegram: boolean;
  /** Ruhezeit (28.11., optional, Vorgabe aus) — nur die Person selbst stellt sie ein (lib/meldungen/ruhe.ts). */
  ruhe?: Ruhezeit;
  /** Hinweis-Budget und „Weniger davon“ (25.12., optional — ohne Feld gilt die Vorgabe). */
  hinweise?: HinweisEinstellungen;
}

export interface MeldungenBestand {
  eintraege: Meldung[];
  einstellungen: MeldungEinstellungen;
  /** Gelesen-Merker der abgeleiteten Meldungen — gilt nur für diesen Berliner Tag. */
  faelligGelesen?: { tag: string; ids: string[] };
}

export const leererBestand = (): MeldungenBestand => ({ eintraege: [], einstellungen: { telegram: false } });

const istText = (v: unknown): v is string => typeof v === 'string';
const istArt = (v: unknown): v is GespeicherteArt => v === 'sammel' || (ARTEN as readonly unknown[]).includes(v);
const istLink = (v: unknown): v is string => istText(v) && v.length <= 500 && /^\/(?!\/)/.test(v);

/** Was von der Platte kommt, tolerant lesen — Unbrauchbares fällt weg, nie der ganze Bestand. */
export function bestandSaeubern(roh: unknown): MeldungenBestand {
  const o = (roh && typeof roh === 'object' ? roh : {}) as Partial<MeldungenBestand>;
  const eintraege = (Array.isArray(o.eintraege) ? o.eintraege : []).filter((e): e is Meldung => {
    const m = e as Partial<Meldung> | null;
    return !!m && istText(m.id) && istArt(m.art) && istText(m.titel) && istText(m.link) && istText(m.am);
  });
  const fg = o.faelligGelesen;
  return {
    eintraege,
    einstellungen: einstellungenSaeubern(o.einstellungen),
    ...(fg && istText(fg.tag) && Array.isArray(fg.ids) ? { faelligGelesen: { tag: fg.tag, ids: fg.ids.filter(istText) } } : {}),
  };
}

/** Einstellungen tolerant lesen — eine Ruhezeit nur, wenn sie gültig ist (ohne sie bleibt der Bestand bit-gleich). */
export function einstellungenSaeubern(e: Partial<MeldungEinstellungen> | undefined): MeldungEinstellungen {
  const ruhe = ruheSaeubern(e?.ruhe);
  const hinweise = hinweisEinstellungenSaeubern(e?.hinweise);
  return { telegram: e?.telegram === true, ...(ruhe ? { ruhe } : {}), ...(hinweise ? { hinweise } : {}) };
}

/** Eingabe der Schnittstelle prüfen. Nie kürzen — Unpassendes wird abgelehnt (mit Grund fürs Protokoll). */
export function pruefeEingabe(m: MeldungEingabe): { ok: true } | { ok: false; grund: string } {
  if (!m || typeof m !== 'object') return { ok: false, grund: 'keine Meldung' };
  if (!istText(m.an) || !PERSON_OK.test(m.an)) return { ok: false, grund: 'Empfänger ungültig' };
  if (m.von !== undefined && (!istText(m.von) || !PERSON_OK.test(m.von))) return { ok: false, grund: 'Auslöser ungültig' };
  if (m.von === m.an) return { ok: false, grund: 'nie an sich selbst' };
  if (!(ARTEN as readonly unknown[]).includes(m.art)) return { ok: false, grund: 'Art unbekannt' };
  if (!istText(m.titel) || !m.titel.trim()) return { ok: false, grund: 'Titel fehlt' };
  if (m.titel.length > TITEL_MAX) return { ok: false, grund: `Titel länger als ${TITEL_MAX} Zeichen` };
  if (!istLink(m.link)) return { ok: false, grund: 'Link muss ein Weg in MAKE OS sein' };
  if (m.bezug !== undefined && (!BEZUG_ARTEN.includes(m.bezug?.art) || !istText(m.bezug.id) || !BEZUG_ID_OK.test(m.bezug.id))) return { ok: false, grund: 'Bezug ungültig' };
  if (m.hinweis !== undefined && !istHinweisArt(m.hinweis)) return { ok: false, grund: 'Hinweis-Art unbekannt' };
  if (m.dringend !== undefined && m.dringend !== true) return { ok: false, grund: 'dringend nur als true' };
  return { ok: true };
}

/** Aus der geprüften Eingabe den gespeicherten Eintrag bauen. */
export function eintragAus(m: MeldungEingabe, id: string, am: string): Meldung {
  return {
    id, art: m.art, titel: m.titel.trim(), link: m.link, am,
    ...(m.von ? { von: m.von } : {}),
    ...(m.bezug ? { bezug: { art: m.bezug.art, id: m.bezug.id } } : {}),
    ...(m.hinweis ? { hinweis: m.hinweis } : {}),
    ...(m.hinweis && m.dringend ? { dringend: true as const } : {}),
  };
}

const schluessel = (e: Meldung): string | null => (e.bezug ? `${e.art}|${e.bezug.art}:${e.bezug.id}` : null);
const neuesteZuerst = (a: Meldung, b: Meldung) => (a.am < b.am ? 1 : a.am > b.am ? -1 : 0);

/** Regel 2 + 3: einfügen, gleiche ungelesene (Art + Bezug) ersetzen, dann begrenzen. */
export function einfuegen(bestand: MeldungenBestand, neu: Meldung, max = MELDUNGEN_MAX): MeldungenBestand {
  const k = schluessel(neu);
  const rest = bestand.eintraege.filter(e => !(k && !e.gelesen && schluessel(e) === k));
  return { ...bestand, eintraege: begrenzen([neu, ...rest], max) };
}

/**
 * Regel 3: höchstens `max` Einträge. Erst die ältesten gelesenen weg; reicht das nicht,
 * die ältesten ungelesenen zu einer Sammelmeldung zusammenfassen — nie still löschen.
 */
export function begrenzen(eintraege: Meldung[], max = MELDUNGEN_MAX): Meldung[] {
  const liste = [...eintraege].sort(neuesteZuerst);
  if (liste.length <= max) return liste;
  let zuViel = liste.length - max;
  const weg = new Set<number>();
  for (let i = liste.length - 1; i >= 0 && zuViel > 0; i--) {
    if (liste[i].gelesen) { weg.add(i); zuViel--; }
  }
  const bleibt = liste.filter((_, i) => !weg.has(i));
  if (zuViel <= 0) return bleibt;
  // Nur noch Ungelesene übrig: die ältesten (zuViel + 1) werden EINE Sammelmeldung.
  const grenze = Math.max(1, max - 1);
  const oben = bleibt.filter((_, i) => i < grenze);
  const gefaltet = bleibt.filter((_, i) => i >= grenze);
  const anzahl = gefaltet.reduce((s, e) => s + (e.art === 'sammel' ? Math.max(1, e.anzahl ?? 1) : 1), 0);
  const am = gefaltet[0]?.am ?? new Date(0).toISOString();
  const sammel: Meldung = {
    id: `sammel-${Date.parse(am) || 0}-${anzahl}`, art: 'sammel', anzahl, am,
    titel: `+${anzahl} weitere Meldungen`, link: '/os/aufgaben',
  };
  return [...oben, sammel];
}

// ── Fällig / überfällig (abgeleitet) ────────────────────────────────────────

const TAG = /^(\d{4})-(\d{2})-(\d{2})$/;
/** Tag einer Deadline: „YYYY-MM-DD“ direkt, ein Zeitstempel über `tagVon` (Berlin) des Aufrufers. */
function deadlineTag(roh: unknown, tagVonIso: (iso: string) => string): string | null {
  if (!istText(roh) || !roh) return null;
  if (TAG.test(roh)) return roh;
  if (/^\d{4}-\d{2}-\d{2}T/.test(roh) && !Number.isNaN(Date.parse(roh))) return tagVonIso(roh);
  return null;
}

/** Ist die Person zuständig? `assignee` (heute) oder `zustaendig` (Umbau), je Wert oder Liste; „both“ = gemeinsam. */
export function istZustaendig(t: Record<string, unknown>, person: string): boolean {
  const werte: unknown[] = [];
  for (const feld of ['assignee', 'zustaendig']) {
    const v = t[feld];
    if (Array.isArray(v)) werte.push(...v); else if (v !== undefined) werte.push(v);
  }
  return werte.some(v => v === person || v === 'both');
}


export interface FaelligOptionen {
  person: string;
  /** Berliner Tag „YYYY-MM-DD“. */
  heute: string;
  /** ISO-Zeitpunkt, den abgeleitete Meldungen tragen (Beginn des Berliner Tages). */
  am: string;
  /** Aufgaben-Link (WEG.aufgabe). */
  link: (id: string) => string;
  /** ISO-Zeitstempel → Berliner Tag. */
  tagVonIso: (iso: string) => string;
  /** Gelesen-Merker des Bestands. */
  gelesen?: { tag: string; ids: string[] };
}

/** Kennung einer abgeleiteten Meldung — trägt den Tag, damit der Merker je Tag gilt. */
export const faelligId = (art: 'faellig' | 'ueberfaellig', heute: string, aufgabeId: string) => `${art}:${heute}:${aufgabeId}`;

/**
 * Regel 4 + 5: eigene, offene Aufgaben mit Deadline heute (fällig) oder früher (überfällig). Abgebrochene zählen nicht
 * (29.09.). Wartet die Aufgabe noch auf eine andere (`abhaengigVon`, nicht erledigt), heißt es „wartet auf …“ statt
 * „überfällig“ (#36) — wer nicht anfangen kann, soll nicht gemahnt werden.
 */
export function faelligAbleiten(aufgaben: unknown[], o: FaelligOptionen): Meldung[] {
  const merker = o.gelesen?.tag === o.heute ? new Set(o.gelesen.ids) : new Set<string>();
  const raus: (Meldung & { tag: string })[] = [];
  const nachId = new Map<string, Record<string, unknown>>();
  for (const roh of aufgaben) if (roh && typeof roh === 'object' && istText((roh as Record<string, unknown>).id)) nachId.set((roh as Record<string, unknown>).id as string, roh as Record<string, unknown>);
  for (const roh of aufgaben) {
    if (!roh || typeof roh !== 'object') continue;
    const t = roh as Record<string, unknown>;
    if (!istText(t.id) || !BEZUG_ID_OK.test(t.id) || !istText(t.title)) continue;
    if (t.status === 'done' || t.status === 'cancelled' || (istText(t.completedAt) && t.completedAt)) continue;
    if (!istZustaendig(t, o.person)) continue;
    const tag = deadlineTag(t.dueDate, o.tagVonIso);
    if (!tag || tag > o.heute) continue;
    const art = tag === o.heute ? 'faellig' : 'ueberfaellig';
    const id = faelligId(art, o.heute, t.id);
    const name = t.title.trim() || 'Ohne Titel';
    const wartet = (Array.isArray(t.abhaengigVon) ? t.abhaengigVon : []).map(x => (istText(x) ? nachId.get(x) : undefined)).filter((x): x is Record<string, unknown> => !!x && x.status !== 'done');
    const aufWen = wartet.length ? `„${istText(wartet[0].title) ? wartet[0].title.trim() : 'eine Aufgabe'}“${wartet.length > 1 ? ` und ${wartet.length - 1} weitere` : ''}` : '';
    raus.push({
      id, art, tag, am: o.am, link: o.link(t.id), virtuell: true, gelesen: merker.has(id),
      bezug: { art: 'aufgabe', id: t.id },
      titel: wartet.length ? `„${name}“ wartet auf ${aufWen} (fällig ${art === 'faellig' ? 'heute' : `seit ${tagKurz(tag, o.heute)}`})`
        : art === 'faellig' ? `„${name}“ ist heute fällig` : `„${name}“ ist überfällig — fällig seit ${tagKurz(tag, o.heute)}`,
    });
  }
  // Überfällige zuerst, darin die älteste Deadline zuerst.
  raus.sort((a, b) => (a.art === b.art ? a.tag.localeCompare(b.tag) : a.art === 'ueberfaellig' ? -1 : 1));
  return raus.map(({ tag: _t, ...m }) => m);
}

// ── Geburtstage (29.09., K2) ────────────────────────────────────────────────
// Regel 4 gilt genauso: nie gespeichert, beim Lesen aus `geburtstageIm` abgeleitet — am Vortag („morgen“) und am Tag
// („heute“); der Gelesen-Merker gilt je Berliner Tag. Wer: Familie = wer den Eintrag sieht, CRM = wer die Beziehung
// hält (`zustaendig`, „beide“ = beide). Eingeschränkte Kontakte (Art. 18) kommen gar nicht erst an.

export const geburtstagId = (heute: string, gid: string) => `geburtstag:${heute}:${gid}`;

export function geburtstagAbleiten(
  liste: readonly { id: string; name: string; tag: string; alter?: number; href: string; zustaendig?: string }[],
  o: { person: string; heute: string; morgen: string; am: string; gelesen?: { tag: string; ids: string[] } },
): Meldung[] {
  const merker = o.gelesen?.tag === o.heute ? new Set(o.gelesen.ids) : new Set<string>();
  const raus: Meldung[] = [];
  for (const g of liste) {
    if (g.tag !== o.heute && g.tag !== o.morgen) continue;
    if (!geburtstagFuer(g, o.person)) continue; // eine Sichtregel mit Heute (F2 M2)
    if (!istLink(g.href)) continue;
    const id = geburtstagId(o.heute, g.id.replace(/[^A-Za-z0-9_.-]/g, '_').slice(0, 120));
    const wann = g.tag === o.heute ? 'heute' : 'morgen';
    const alter = g.alter !== undefined && g.alter > 0 ? ` (wird ${g.alter})` : '';
    raus.push({ id, art: 'geburtstag', titel: `${g.name} hat ${wann} Geburtstag${alter}`.slice(0, TITEL_MAX), link: g.href, am: o.am, virtuell: true, gelesen: merker.has(id) });
  }
  // Heute vor morgen.
  return raus.sort((a, b) => Number(b.titel.includes(' heute ')) - Number(a.titel.includes(' heute ')));
}

// ── Was ansteht (29.09., K6a) ───────────────────────────────────────────────
// Regel 4 gilt genauso: nie gespeichert, beim Lesen aus lib/heute/anstehend.ts abgeleitet, Gelesen-Merker je Berliner Tag.
// Termine melden sich erst, wenn sie in ≤ 2 Stunden beginnen (oder laufen) — nicht schon morgens alle auf einmal.

/** So lange vor Beginn meldet die Glocke einen Termin. */
export const TERMIN_VORLAUF_MIN = 120;
const kennung = (s: string) => s.replace(/[^A-Za-z0-9:_.-]/g, '_').slice(0, 100);
const minutenBis = (vonWand: string, bisWand: string) => {
  const m = (w: string) => Date.UTC(Number(w.slice(0, 4)), Number(w.slice(5, 7)) - 1, Number(w.slice(8, 10)), Number(w.slice(11, 13)), Number(w.slice(14, 16)));
  return Math.round((m(bisWand) - m(vonWand)) / 60_000);
};

export interface AnstehendFuerGlocke {
  termine: readonly { id: string; titel: string; start: string; ganztags: boolean; href: string; laeuft: boolean }[];
  nachbereiten: readonly { kontaktId: string; name: string; titel: string; href: string }[];
  fristen: readonly { id: string; titel: string; tag: string; href: string; inTagen: number; kuendigung?: true; business?: true }[];
  followups: readonly { id: string; text: string; name: string; tageUeber: number; href: string }[];
  /** Offene Kalender-Vorschläge von Manni im Freigabe-Stapel (nur die Zahl; je Bereich für den Link, 09.10. spät). */
  vorschlaege?: { kalender: number; jeBereich?: { privat: { kalender: number }; business: { kalender: number } } };
  /** Danke-Mails, die bereitliegen (Netzwerken, 02.10.) — je Event eine Zeile mit der Zahl. */
  danke?: readonly { id: string; n: number; eventTitel: string; href: string }[];
  /** Offene Terminanfragen der eigenen Seiten (02.11., Prüfung A Fund 1) — erinnert wird nur bei `lange` (> 24 h) bzw. `bald` (Termin < 24 h). */
  buchungen?: readonly { id: string; titel: string; start: string; href: string; lange?: true; bald?: true; fremd?: true }[];
  /** Kundengewinnung (02.11.): Mail-Stapel, Druckliste, Funde — je Art eine Zeile mit der Zahl. */
  motor?: readonly { id: string; n: number; titel: string; href: string }[];
}

/**
 * Link in den Stapel für die Kalender-Vorschläge (09.10. spät): in den Bereich, in dem sie alle stehen (lib/manni/bereich.ts), sonst ohne Sicht —
 * damit Manni › Freigaben zeigt, was die Glocke verspricht, auch wenn der Kopf gerade auf dem anderen Bereich steht.
 */
function stapelLink(v: NonNullable<AnstehendFuerGlocke['vorschlaege']>): string {
  const z = (x?: { kalender: number }) => ({ kalender: x?.kalender ?? 0, gesamt: 0 });
  return WEG.freigaben(undefined, vorschlagOrt({ kalender: v.kalender, gesamt: 0, ...(v.jeBereich ? { jeBereich: { privat: z(v.jeBereich.privat), business: z(v.jeBereich.business) } } : {}) }));
}

export function anstehendAbleiten(a: AnstehendFuerGlocke, o: { heute: string; jetztWand: string; am: string; gelesen?: { tag: string; ids: string[] } }): Meldung[] {
  const merker = o.gelesen?.tag === o.heute ? new Set(o.gelesen.ids) : new Set<string>();
  const raus: Meldung[] = [];
  const dazu = (art: AbgeleiteteArt, schluessel: string, titel: string, link: string, business?: boolean) => {
    if (!istLink(link)) return;
    const id = `${art}:${o.heute}:${kennung(schluessel)}`;
    raus.push({ id, art, titel: titel.slice(0, TITEL_MAX), link, am: o.am, virtuell: true, gelesen: merker.has(id), ...(business ? { business: true as const } : {}) });
  };
  for (const t of a.termine) {
    if (t.ganztags) continue;
    const bis = minutenBis(o.jetztWand, t.start);
    if (!t.laeuft && bis > TERMIN_VORLAUF_MIN) continue;
    dazu('termin', kurzSchluessel(t.id), t.laeuft ? `Läuft gerade: ${t.titel}` : `Um ${t.start.slice(11, 16)}: ${t.titel}${bis <= 30 ? ` (in ${Math.max(0, bis)} Min.)` : ''}`, t.href);
  }
  for (const n of a.nachbereiten) dazu('nachbereiten', n.kontaktId, `Wie lief „${n.titel}“ mit ${n.name}? — Ergebnis festhalten`, n.href);
  for (const f of a.fristen) dazu('frist', f.id, f.inTagen <= 0 ? `Heute: ${f.titel}` : f.inTagen === 1 ? `Morgen: ${f.titel}` : `In ${f.inTagen} Tagen (${tagKurz(f.tag, o.heute)}): ${f.titel}`, f.href, f.business === true);
  // Die Zahl steckt in der Kennung: kommt ein neuer Vorschlag dazu, meldet sich die Glocke wieder.
  if (a.vorschlaege?.kalender) dazu('vorschlag', `kalender-${a.vorschlaege.kalender}`, `${a.vorschlaege.kalender} Kalender-Vorschl${a.vorschlaege.kalender === 1 ? 'ag' : 'äge'} von Manni ${a.vorschlaege.kalender === 1 ? 'wartet' : 'warten'} auf Freigabe`, stapelLink(a.vorschlaege));
  // Die Zahl steckt in der Kennung: wird eine Danke-Mail verschickt oder kommt eine dazu, meldet sich die Glocke neu.
  for (const d of a.danke ?? []) if (d.n > 0) dazu('danke', `${d.id}-${d.n}`, `${d.n} Danke-Mail${d.n === 1 ? '' : 's'} bereit — ${d.eventTitel}`, d.href);
  // Terminanfragen, die zu lange warten (Prüfung A, Fund 1): die gespeicherte Glocke „Neue Terminanfrage“ kam beim Eingang — hier die Erinnerung,
  // ohne Namen (nur Titel der Buchungsseite und Zeit). Eine Kennung je Anfrage und Anlass: „bald“ meldet sich auch nach „lange“ noch einmal.
  for (const b of a.buchungen ?? []) {
    const wann = `${b.start.slice(8, 10)}.${b.start.slice(5, 7)}. ${b.start.slice(11, 16)}`;
    if (b.bald) dazu('frist', `buchung-${b.id}-bald`, `Terminanfrage „${b.titel}“ am ${wann} noch nicht beantwortet — der Termin ist in unter 24 Stunden`, b.href, true);
    else if (b.lange) dazu('frist', `buchung-${b.id}-lange`, `Terminanfrage „${b.titel}“ (${wann}) wartet seit über 24 Stunden auf ${b.fremd ? 'eine' : 'deine'} Entscheidung`, b.href, true);
  }
  // Die Zahl steckt in der Kennung: kommt eine Mail/ein Fund dazu oder wird freigegeben, meldet sich die Glocke neu. Immer Business (ruht in einer Business-freien Zeit).
  for (const m of a.motor ?? []) if (m.n > 0) dazu('kampagne', `${m.id}-${m.n}`, m.titel, m.href, true);
  for (const f of a.followups) dazu('followup', f.id, `${f.tageUeber > 0 ? `Überfällig seit ${f.tageUeber} ${f.tageUeber === 1 ? 'Tag' : 'Tagen'}` : 'Heute'}: ${f.text}${f.name && !f.text.includes(f.name) ? ` (${f.name})` : ''}`, f.href);
  return raus;
}

/** Routinen-Erinnerungen für die Glocke (Routinen 2, 10.10.): je offener Routine EINE Meldung, Kennung je Tag und Uhrzeit — erledigt verschwindet
 *  sie, die nächste Uhrzeit (mehrmals täglich) meldet sich neu. Der Name der Routine steht nur in der EIGENEN Glocke. */
export interface RoutineFuerGlocke { schluessel: string; label: string; uhr: string; ist: number; ziel: number; business: boolean; link: string }
export function routinenAbleiten(liste: readonly RoutineFuerGlocke[], o: { heute: string; am: string; gelesen?: { tag: string; ids: string[] } }): Meldung[] {
  const merker = o.gelesen?.tag === o.heute ? new Set(o.gelesen.ids) : new Set<string>();
  return liste.filter(r => istLink(r.link)).map(r => {
    const id = `routine:${o.heute}:${kennung(r.schluessel)}`;
    const titel = `Routine um ${r.uhr}: ${r.label}${r.ziel > 1 ? ` (${r.ist} von ${r.ziel})` : ''}`;
    return { id, art: 'routine' as const, titel: titel.slice(0, TITEL_MAX), link: r.link, am: o.am, virtuell: true as const, gelesen: merker.has(id), ...(r.business ? { business: true as const } : {}) };
  });
}

/**
 * Vertriebler-Links ohne aktives Produkt (02.11., Prüfung R2-3 Fund 7): je aktivem Link, auf dem kein freigegebenes Produkt mehr erscheint, EINE Meldung an die
 * Steuernden (Inhaber, volle Mitglieder — der Aufrufer liest nur für sie), nie gespeichert, immer Business. Kennung je Tag und Link.
 */
export function formularLinksAbleiten(liste: readonly { id: string; name: string; href: string }[], o: { heute: string; am: string; gelesen?: { tag: string; ids: string[] } }): Meldung[] {
  const merker = o.gelesen?.tag === o.heute ? new Set(o.gelesen.ids) : new Set<string>();
  return liste.filter(l => istLink(l.href)).map(l => {
    const id = `angebot:${o.heute}:link-${kennung(l.id)}`;
    return { id, art: 'angebot' as const, titel: `Link „${l.name}“ zeigt kein aktives Produkt mehr — Produkte am Link neu wählen`.slice(0, TITEL_MAX), link: l.href, am: o.am, virtuell: true as const, gelesen: merker.has(id), business: true as const };
  });
}

/** Kurzer, stabiler Schlüssel aus einer langen Kennung (Termin `kalender|uid::RID`) — FNV-1a. */
function kurzSchluessel(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}

// ── Business-frei (08.10., Lücke 7) ─────────────────────────────────────────

/**
 * Arten, die immer Business sind (Markttraktion, Netzwerken, Buchungsseiten, Verträge der Gesellschaften; Paket 4c: `medien` — Freigaben fürs Marketing
 * und KI-Videos aus dem Agenten-Bereich, beides nur im Business).
 */
export const BUSINESS_ARTEN: ReadonlySet<string> = new Set(['netzwerken', 'vertrag', 'buchung', 'followup', 'nachbereiten', 'danke', 'medien', 'produkte', 'prozess', 'angebot', 'kampagne', 'team']);

/**
 * Ist eine Meldung Business? Arten aus `BUSINESS_ARTEN`, Buchungs-Bezüge, abgeleitete Business-Fristen (`business`) und alles mit
 * Aufgaben-Bezug, dessen Aufgabe im Business liegt (`bereichVonAufgabe`). Sicherheit, Verbindungen, Postfach, Kalender-Hinweise,
 * Termine, Geburtstage, Sammelmeldungen — nie.
 */
export function istBusinessMeldung(m: Pick<Meldung, 'art' | 'bezug' | 'business'>, bereichVonAufgabe: (id: string) => 'privat' | 'business' | null = () => null): boolean {
  if (m.art === 'sammel' || m.art === 'businessfrei') return false;
  if (BUSINESS_ARTEN.has(m.art)) return true;
  if (m.business) return true;
  if (m.bezug?.art === 'buchung' || m.bezug?.art === 'buchung-termin' || m.bezug?.art === 'buchung-bestaetigung' || m.bezug?.art === 'netzwerken') return true;
  if (m.bezug?.art === 'aufgabe') return bereichVonAufgabe(m.bezug.id) === 'business';
  // Kennzahl-Wächter (25.12.): der Bereich steht in der Kennung (`wb-` Business, `wp-` Privat).
  if (m.bezug?.art === 'waechter') return m.bezug.id.startsWith('wb-');
  return false;
}

/**
 * Sicht Privat · Business (Entscheidung 10.10.: „Business-Themen sind Business-Themen und Privat Privat“): der Bereich einer GESPEICHERTEN Meldung —
 * Business wie oben (`istBusinessMeldung`), Privat: Gesundheit und Aufgaben im Privat-Bereich; alles übrige (Sicherheit, Verbindungen, Postfach,
 * Manni, Kalender-Hinweise, Sammelmeldungen) gehört keinem Bereich und steht in beiden Sichten. Abgeleitete Meldungen (fällig, Geburtstage, was
 * ansteht) filtert die Sicht schon an ihren Quellen (lib/meldungen/speicher.ts `meldungenSicht`).
 */
export function meldungBereich(m: Pick<Meldung, 'art' | 'bezug' | 'business'>, bereichVonAufgabe: (id: string) => 'privat' | 'business' | null = () => null): 'privat' | 'business' | null {
  if (istBusinessMeldung(m, bereichVonAufgabe)) return 'business';
  if (m.art === 'gesundheit' || m.art === 'familie') return 'privat';
  if (m.bezug?.art === 'aufgabe' && bereichVonAufgabe(m.bezug.id) === 'privat') return 'privat';
  if (m.bezug?.art === 'waechter' && m.bezug.id.startsWith('wp-')) return 'privat';
  return null;
}

export interface BusinessFreiLage {
  /** Jetzt (ISO). */
  jetzt: string;
  /** Ist die Person JETZT Business-frei? (Abgeleitete Business-Meldungen ruhen dann.) */
  frei: boolean;
  istBusiness: (m: Meldung) => boolean;
}
export interface BusinessFreiErgebnis {
  meldungen: Meldung[];
  /** Kennungen, die gerade ruhen (Fenster noch offen) — „alle gelesen“ fasst sie nicht an. */
  ruhen: Set<string>;
  /** Sammelmeldung → die Kennungen darin. */
  gruppen: Map<string, string[]>;
}

/** Kennung der Sammelmeldung eines Fensters (das Ende steht darin — eine je Fenster). */
export const businessFreiId = (freiBis: string) => `businessfrei:${freiBis}`;

/**
 * Regel 6, rein: gespeicherte, ungelesene Business-Meldungen mit `freiBis` ruhen bis dahin und kommen danach gesammelt; abgeleitete
 * Business-Meldungen fehlen, solange die Person Business-frei ist. Alles andere bleibt, wie es ist.
 */
export function businessFreiSammeln(liste: readonly Meldung[], o: BusinessFreiLage): BusinessFreiErgebnis {
  const ruhen = new Set<string>();
  const gruppen = new Map<string, Meldung[]>();
  const raus: Meldung[] = [];
  for (const m of liste) {
    if (m.virtuell) { if (o.frei && o.istBusiness(m)) continue; raus.push(m); continue; }
    if (!m.freiBis || m.gelesen || !o.istBusiness(m)) { raus.push(m); continue; }
    if (o.jetzt < m.freiBis) { ruhen.add(m.id); continue; }
    const id = businessFreiId(m.freiBis);
    gruppen.set(id, [...(gruppen.get(id) ?? []), m]);
  }
  for (const [id, drin] of gruppen) {
    const n = drin.length;
    const sortiert = [...drin].sort(neuesteZuerst);
    raus.push({
      id, art: 'businessfrei', am: sortiert[0].freiBis!, link: sortiert[0].link, gelesen: false, anzahl: n,
      titel: `${n} Business-Hinweis${n === 1 ? '' : 'e'} aus der freien Zeit`,
      enthalten: sortiert,
    });
  }
  return { meldungen: raus, ruhen, gruppen: new Map([...gruppen].map(([k, v]) => [k, v.map(x => x.id)])) };
}

/**
 * Hinweis-Budget (25.12.): gesammelte Hinweise je Tag zu EINER Meldung „+N weitere Hinweise von Manni“ falten — aufklappbar über `enthalten`,
 * gelesen erst, wenn alle darin gelesen sind. Ohne gesammelte Hinweise bleibt die Liste, wie sie ist.
 */
export function hinweiseInSicht(liste: Meldung[]): Meldung[] {
  if (!liste.some(m => m.gesammelt)) return liste;
  return hinweiseFalten(liste, (tag, drin) => {
    const offen = drin.filter(m => !m.gelesen).length;
    return {
      id: hinweiseId(tag), art: 'hinweise' as const, am: drin[0].am, link: drin[0].link, gelesen: offen === 0, anzahl: drin.length,
      titel: hinweiseTitel(drin.length), enthalten: drin,
    };
  }).meldungen;
}

/** „gelesen“ für die gefalteten Hinweise auflösen: `hinweise:<tag>` → die Hinweise dieses Tages im eigenen Bestand (25.12.). */
export function hinweiseIdsAufloesen(ids: readonly string[], eintraege: readonly Meldung[]): string[] {
  return Array.from(new Set(ids.flatMap(id => (id.startsWith('hinweise:') ? [id, ...eintraege.filter(e => e.gesammelt && hinweiseId(e.gesammelt) === id).map(e => e.id)] : [id]))));
}

/** „gelesen“ für Sammelmeldungen auflösen: `businessfrei:…` → die Meldungen darin (Regel 6). */
export function businessFreiIdsAufloesen(ids: readonly string[], gruppen: ReadonlyMap<string, readonly string[]>): string[] {
  return Array.from(new Set(ids.flatMap(id => (gruppen.has(id) ? [id, ...gruppen.get(id)!] : [id]))));
}

// ── Sicht und „gelesen“ ─────────────────────────────────────────────────────

export interface MeldungenSicht {
  meldungen: Meldung[];
  /** Zahl an der Glocke — eine Sammelmeldung zählt mit ihrer Anzahl. */
  ungelesen: number;
  einstellungen: MeldungEinstellungen;
  heute: string;
}

export function ungelesenZahl(liste: Meldung[], jetztIso: string = new Date().toISOString()): number {
  // Ruhezeit (28.11.): still gesammelte Meldungen zählen erst nach ihrem Ende.
  return liste.reduce((s, m) => s + (m.gelesen || ruhtNoch(m, jetztIso) ? 0 : m.art === 'sammel' ? Math.max(1, m.anzahl ?? 1) : 1), 0);
}

/**
 * Gespeichertes + Abgeleitetes zu einer Liste, neueste zuerst (abgeleitete stehen am Tagesbeginn). Mit `frei` (Regel 6) ruhen
 * Business-Meldungen der freien Zeit und kommen danach gesammelt — ohne `frei` wie bisher.
 */
export function sichtBauen(bestand: MeldungenBestand, abgeleitet: Meldung[], heute: string, frei?: BusinessFreiLage): MeldungenSicht {
  const gespeichert = bestand.eintraege.map(e => ({ ...e, gelesen: !!e.gelesen }));
  const alle = [...abgeleitet, ...gespeichert];
  const liste = hinweiseInSicht(frei ? businessFreiSammeln(alle, frei).meldungen : alle);
  // Stabil sortieren: die Reihenfolge der abgeleiteten (überfällig vor fällig) bleibt erhalten.
  const meldungen = liste.map((m, i) => ({ m, i })).sort((a, b) => neuesteZuerst(a.m, b.m) || a.i - b.i).map(x => x.m);
  return { meldungen, ungelesen: ungelesenZahl(meldungen), einstellungen: bestand.einstellungen, heute };
}

/** Was `buchungenErledigen` über die Buchungen wissen muss — null = Bestand nicht lesbar (dann bleibt alles, wie es ist). */
export interface BuchungenLage {
  /** Buchungen, die noch auf eine Entscheidung warten (vorläufig/angefragt). */
  offen: ReadonlySet<string>;
  /** Buchungen mit Termin-Verweis, dessen Termin (soweit bekannt) noch im Kalender steht. */
  mitTermin: ReadonlySet<string>;
}

/**
 * Meldungen zu einer Buchung gelten als erledigt (gelesen) — nur in der Sicht (rein), der Bestand bleibt:
 *  · Bezug `buchung` (Nachtrag F1, „Neue Terminanfrage“): sobald die Buchung nicht mehr in `offen` steht — freigegeben,
 *    abgelehnt, abgesagt oder abgelaufen.
 *  · Bezug `buchung-termin` (Restpunkte 29.09., „Termin entfernen?“) — Regel „Termin gelöst“: sobald die Buchung nicht
 *    mehr in `mitTermin` steht — Verweis gelöst („Termin entfernen“), Termin in Apple gelöscht oder Buchung weg.
 * `lage` null (Bestand nicht lesbar) → nichts ändern.
 */
export function buchungenErledigen(bestand: MeldungenBestand, lage: BuchungenLage | null): MeldungenBestand {
  if (!lage) return bestand;
  const erledigt = (e: Meldung) => (e.bezug?.art === 'buchung' && !lage.offen.has(e.bezug.id)) || (e.bezug?.art === 'buchung-termin' && !lage.mitTermin.has(e.bezug.id));
  const eintraege = bestand.eintraege.map(e => (!e.gelesen && erledigt(e) ? { ...e, gelesen: true } : e));
  return { ...bestand, eintraege };
}

export interface GelesenAuswahl { ids?: string[]; alle?: boolean }

/**
 * „Gelesen“ setzen — nur auf eigene Einträge (der Bestand gehört der Person) und nur auf
 * abgeleitete Kennungen, die es heute wirklich gibt (`abgeleiteteIds`); fremde Kennungen
 * ändern nichts. Der Tages-Merker wird beim Tageswechsel ersetzt, nicht fortgeschrieben.
 */
export function gelesenSetzen(bestand: MeldungenBestand, auswahl: GelesenAuswahl, heute: string, abgeleiteteIds: string[], ruhen: ReadonlySet<string> = new Set()): MeldungenBestand {
  const ids = new Set(auswahl.ids ?? []);
  const alle = auswahl.alle === true;
  // Regel 6: was gerade ruht (Business-frei, Fenster offen), fasst „alle gelesen“ nicht an — es kommt danach gesammelt.
  const eintraege = bestand.eintraege.map(e => (!e.gelesen && ((alle && !ruhen.has(e.id)) || ids.has(e.id)) ? { ...e, gelesen: true } : e));
  const vorher = bestand.faelligGelesen?.tag === heute ? bestand.faelligGelesen.ids : [];
  const neu = abgeleiteteIds.filter(id => alle || ids.has(id));
  const merker = Array.from(new Set([...vorher.filter(id => abgeleiteteIds.includes(id)), ...neu]));
  return { ...bestand, eintraege, ...(merker.length || bestand.faelligGelesen ? { faelligGelesen: { tag: heute, ids: merker } } : {}) };
}

// ── Anzeige ─────────────────────────────────────────────────────────────────

/** „gerade eben“, „vor 5 Min“, „vor 3 Std“, „gestern“, „vor 4 Tagen“, sonst „am 12.09.“. */
export function vorZeit(am: string, jetzt: number): string {
  const t = Date.parse(am);
  if (Number.isNaN(t)) return '';
  const min = Math.floor((jetzt - t) / 60_000);
  if (min < 1) return 'gerade eben';
  if (min < 60) return `vor ${min} Min`;
  const std = Math.floor(min / 60);
  if (std < 24) return `vor ${std} Std`;
  const tage = Math.floor(std / 24);
  if (tage === 1) return 'gestern';
  if (tage < 7) return `vor ${tage} Tagen`;
  const d = new Date(t);
  return `am ${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.`;
}

/**
 * Team-Freigaben (13.11.): die Glocke eines operativen Kontos zeigt NUR Meldungen zu Aufgaben, die es sehen darf, und Sicherheits-Meldungen zum
 * eigenen Konto. Alles andere (Termine, Fristen, Follow-ups, Geburtstage, Buchungen, Kampagnen, Sammelmeldungen …) fällt weg — rein, wird in der
 * Route nach jeder Sicht angewandt. Seit 14.11. (Prüfung) POSITIV gefiltert: `frei` = die Aufgaben, die es gibt UND die für die Person frei sind
 * (Aufgaben-Sicht der Person) — eine Meldung zu einer gelöschten oder unbekannten Aufgabe zeigt nichts mehr (Titel in der Meldung!).
 */
export const TEAM_MELDUNG_ARTEN: readonly string[] = ['zuweisung', 'kommentar', 'erwaehnung', 'faellig', 'ueberfaellig', 'sicherheit'];
export function nurTeamMeldungen(s: MeldungenSicht, frei: ReadonlySet<string>): MeldungenSicht {
  const meldungen = s.meldungen.filter(m => TEAM_MELDUNG_ARTEN.includes(m.art)
    && (m.art === 'sicherheit' ? !m.bezug : m.bezug?.art === 'aufgabe' && frei.has(m.bezug.id)));
  return { ...s, meldungen, ungelesen: ungelesenZahl(meldungen) };
}
