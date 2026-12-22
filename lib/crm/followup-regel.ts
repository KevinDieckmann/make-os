// ─── Follow-up-Regel — Regeln, rein (19.12.2026) ────────────────────────────────────────────────────────────────────────────────────
// Entscheidung des Inhabers vom 19.12. (Klickrunde, Wahl „Automatisch, Text vorab freigegeben“): sagt die Person „schick ihm nach 3 Tagen ein
// Follow-up, falls er nicht antwortet“, legt Manni eine Follow-up-Regel an. Die Person gibt beim ANLEGEN den fertigen Mail-Text je Stufe per Karte
// frei (Klick aus der eigenen Sitzung); am Stichtag sendet das System GENAU diesen Text von selbst — aber nur, wenn alle Leitplanken stimmen.
// Das ist eine dokumentierte Ausnahme von der Eisernen Regel 3 (neben „Angebot anfordern“ und der Newsletter-Bestätigung); sie ist so eng wie
// lib/crm/angebot-versand.ts: EINE Sende-Funktion (`regelStufeSenden` in followup-regel-server.ts), die nur die Kennung der Regel nimmt.
//
// Diese Datei rechnet nur (kein Bestand, kein Netz, kein Modell): Form der Regel, Fingerabdruck des freigegebenen Textes, Stichtag und
// Sendefenster, „Antwort seit dem Anlegen?“ aus Spiegel-Köpfen und Aktivitäten, der Entscheid je fälliger Stufe (`stufenEntscheid`).
// Wächter: tests/followup-regel.test.ts (rein) und tests/followup-regel-server.test.ts (von Ende zu Ende).

import { createHash } from 'node:crypto';
import { istWerktag, werktagAbOder } from '@/lib/aufgaben/feiertage';
import { rueckflussArt, type RueckKopf } from './kampagnen-post';

export const FOLLOWUP_REGEL = {
  /** Höchstens so viele Stufen je Regel (jede mit eigenem freigegebenem Text). */
  stufenMax: 3,
  tageMin: 1,
  tageMax: 60,
  /** Automatische Mails je Person und Berliner Tag. */
  jeTag: 20,
  /** Laufende Regeln je Person. */
  laufendMax: 100,
  /** Sendefenster (Berliner Wandzeit), wenn „nur werktags“ gewählt ist: 8 bis vor 18 Uhr. */
  von: 8,
  bis: 18,
  /** So alt darf der letzte gelungene Abgleich des Absender-Postfachs höchstens sein, damit „keine Antwort“ als geprüft gilt. */
  spiegelMaxMin: 90,
  /** Beendete Regeln bleiben so lange als Nachweis, dann räumt der Tageslauf sie weg. */
  nachweisTage: 180,
  betreffMax: 200,
  textMax: 4000,
  /** Notiz einer Anruf-Stufe (steht im Follow-up „Anrufen“). */
  anrufNotizMax: 200,
} as const;

export type RegelZustand = 'aktiv' | 'fertig' | 'antwort' | 'abgebrochen' | 'gestoppt';
/** `erinnert` (22.12.) = Anruf-Stufe: am Stichtag lag das Follow-up „Anrufen“ bei der Person (nie telefoniert, nie eine Mail). */
export type StufeZustand = 'wartet' | 'sendet' | 'gesendet' | 'karte' | 'entfaellt' | 'erinnert';
/**
 * Art einer Stufe (22.12., additiv — fehlt = `mail` wie bisher). `anruf` = am Stichtag legt der Lauf über die Follow-up-Route ein Follow-up
 * „Anrufen“ an (Art `anruf`, optional mit Uhrzeit) — es wird nie automatisch telefoniert und nie eine Mail gesendet.
 */
export type StufenArt = 'mail' | 'anruf';
export const ANRUF_BETREFF = 'Anrufen';
export const istAnruf = (s: { art?: StufenArt }): boolean => s.art === 'anruf';
/** Anker der Stichtage (22.12., optional — fehlt = ab dem Tag des Vorbereitens wie bisher): ab dem Versand eines Angebots. */
export interface RegelAnker { art: 'angebot'; id: string; /** Tag des Versands (Berliner Tag). */ tag: string; nummer?: string }

export interface RegelStufe {
  nr: number;
  /** Fehlt = `mail` (Altbestand). */
  art?: StufenArt;
  /** Nur Anruf-Stufe: Uhrzeit HH:MM des Follow-ups (optional). */
  uhrzeit?: string;
  /** Tage nach dem Anlegen. */
  tage: number;
  /** Stichtag (Berliner Tag, YYYY-MM-DD) — frühestens dann, im Sendefenster. */
  faellig: string;
  betreff: string;
  text: string;
  /** Fingerabdruck über Betreff + Text + Kontakt-Kennung + Empfänger-Adresse + Postfach — festgehalten beim Ja der Person. */
  abdruck: string;
  zustand: StufeZustand;
  /** „sendet“ seit — ein Abbruch danach sendet nie ein zweites Mal von selbst (Karte zum Klick). */
  begonnen?: string;
  gesendetAm?: string;
  messageId?: string;
  threadId?: string;
  /** Karte im Freigabe-Stapel, wenn die Stufe statt der Automatik zum Klick vorgelegt wurde. */
  karteId?: string;
  /** Warum die Stufe nicht automatisch ging (fester Satz ohne Inhalte). */
  grund?: string;
  /** Das CRM-Follow-up dieser Stufe (`fu-v-…`). */
  followupId: string;
}

export interface FollowupRegel {
  id: string;
  /** Wem die Regel gehört — nur sie sieht, bricht ab und hat freigegeben. */
  person: string;
  kontaktId: string;
  /** Empfänger-Adresse, wie die Karte sie gezeigt hat (klein geschrieben). */
  an: string;
  /** Eigenes Absender-Postfach der Person (Business-Bereich). */
  postfach: string;
  angelegt: string;
  /** Die Freigabe: wer (immer die Person selbst), wann, welche Karte. Ohne sie wird nie gesendet. */
  freigabe: { von: string; am: string; karte: string };
  /** Stand des Instanz-Schalters beim Ja — so, wie die Karte es gesagt hat. Automatisch gesendet wird nur, wenn er damals UND heute an ist. */
  automatik: boolean;
  nurWerktags: boolean;
  zustand: RegelZustand;
  ende?: { am: string; grund: string };
  /** Stichtage ab dem Versand dieses Angebots (22.12., optional). Wird das Angebot angenommen/abgelehnt, endet die Regel. */
  ab?: RegelAnker;
  stufen: RegelStufe[];
}

export interface RegelBestand {
  v: 1;
  regeln: FollowupRegel[];
  /** Schalter der Instanz „Automatische Follow-ups“ — Vorgabe AUS; setzt nur ein Inhaber aus seiner Sitzung. */
  schalter?: { an: boolean; seit: string; von: string };
  /** Tageszähler je Person (automatisch gesendete Mails). */
  zaehler?: Record<string, { tag: string; n: number }>;
  /** Tagesmarke des Aufräumens. */
  aufgeraeumt?: string;
}

export const leererRegelBestand = (): RegelBestand => ({ v: 1, regeln: [] });
export const regelBestandName = (haushalt: string): string => `followup-regeln--${haushalt}`;
export const REGEL_ID = /^fr-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Kennung des CRM-Follow-ups einer Stufe — fest aus der Regel abgeleitet (idempotent, Form `fu-v-…` der Follow-up-Route). */
export const stufenFollowupId = (regelId: string, nr: number): string => `fu-v-fr${regelId.slice(3).replace(/-/g, '')}-${nr}`;
/** Kennung des einmaligen Versands einer Stufe (`einmalig`). */
export const stufenSendeId = (regelId: string, nr: number): string => `${regelId}-s${nr}`;

const klein = (v: unknown) => String(v ?? '').normalize('NFC').trim().toLowerCase();

/** Der Fingerabdruck dessen, was die Person freigegeben hat. Jede Abweichung (ein Zeichen im Text, andere Adresse, anderes Postfach) ändert ihn. */
export function stufenAbdruck(e: { betreff: string; text: string; kontaktId: string; an: string; postfach: string }): string {
  return createHash('sha256').update(JSON.stringify(['followup-regel-1', e.betreff, e.text, e.kontaktId, klein(e.an), e.postfach])).digest('hex');
}

/** Stimmt der gespeicherte Text der Stufe noch mit dem freigegebenen überein? */
export const abdruckStimmt = (r: Pick<FollowupRegel, 'kontaktId' | 'an' | 'postfach'>, s: Pick<RegelStufe, 'betreff' | 'text' | 'abdruck'>): boolean =>
  !!s.abdruck && stufenAbdruck({ betreff: s.betreff, text: s.text, kontaktId: r.kontaktId, an: r.an, postfach: r.postfach }) === s.abdruck;

const tagPlus = (tag: string, n: number): string => {
  const [j, m, t] = tag.split('-').map(Number);
  return new Date(Date.UTC(j, m - 1, t + n)).toISOString().slice(0, 10);
};

/** Stichtag einer Stufe: Tag des Anlegens + n Tage; mit „nur werktags“ der nächste Werktag, wenn er auf Wochenende/Feiertag fällt. */
export function stichtag(angelegtTag: string, tage: number, nurWerktags: boolean): string {
  const roh = tagPlus(angelegtTag, tage);
  return nurWerktags ? werktagAbOder(roh) : roh;
}

/** Darf JETZT gesendet werden? `wand` = Berliner Wandzeit „YYYY-MM-DDTHH:MM:SS“. Ohne „nur werktags“ jederzeit zwischen 7 und 22 Uhr (Takt-Fenster). */
export function imSendefenster(wand: string, nurWerktags: boolean): boolean {
  const h = Number(wand.slice(11, 13));
  if (!nurWerktags) return h >= 7 && h < 22;
  return istWerktag(wand.slice(0, 10)) && h >= FOLLOWUP_REGEL.von && h < FOLLOWUP_REGEL.bis;
}

/** Eine Stufe aus der Eingabe. Anruf-Stufe: `betreff` ist immer „Anrufen“, `text` die optionale Notiz, `uhrzeit` optional. */
export type StufenEingabe = { tage: number; betreff: string; text: string; art?: StufenArt; uhrzeit?: string };

/** Uhrzeit HH:MM (00:00–23:59) oder null. Rein. */
export const uhrzeitOk = (v: unknown): string | null => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v.trim()) ? v.trim() : null);
export type StufenFehler = { ok: false; status: 400 | 413; fehler: string };

/** Die Stufen aus der Eingabe prüfen (1–3, Tage aufsteigend in den Grenzen, Betreff eine Zeile, Text nicht leer) — nie still gekürzt. */
export function stufenPruefen(roh: unknown): { ok: true; stufen: StufenEingabe[] } | StufenFehler {
  if (!Array.isArray(roh) || !roh.length) return { ok: false, status: 400, fehler: 'stufen fehlt — mindestens eine Stufe mit tage, betreff und text.' };
  if (roh.length > FOLLOWUP_REGEL.stufenMax) return { ok: false, status: 413, fehler: `Höchstens ${FOLLOWUP_REGEL.stufenMax} Stufen je Regel.` };
  const raus: StufenEingabe[] = [];
  let davor = 0;
  for (const [i, x] of roh.entries()) {
    const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    const tage = typeof o.tage === 'number' ? o.tage : NaN;
    if (!Number.isInteger(tage) || tage < FOLLOWUP_REGEL.tageMin || tage > FOLLOWUP_REGEL.tageMax) return { ok: false, status: 400, fehler: `Stufe ${i + 1}: tage ist eine ganze Zahl von ${FOLLOWUP_REGEL.tageMin} bis ${FOLLOWUP_REGEL.tageMax}.` };
    if (tage <= davor) return { ok: false, status: 400, fehler: `Stufe ${i + 1}: die Tage müssen von Stufe zu Stufe steigen.` };
    davor = tage;
    const art = o.art === undefined || o.art === null || o.art === 'mail' ? 'mail' : o.art === 'anruf' ? 'anruf' : null;
    if (!art) return { ok: false, status: 400, fehler: `Stufe ${i + 1}: art ist „mail“ oder „anruf“.` };
    if (art === 'anruf') {
      // Anruf: nie eine Mail, nie automatisch telefoniert — nur das Follow-up „Anrufen“ am Stichtag. Notiz optional, Uhrzeit optional.
      const rohNotiz = typeof o.text === 'string' ? o.text : typeof o.notiz === 'string' ? o.notiz : '';
      const notiz = rohNotiz.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
      if (notiz.length > FOLLOWUP_REGEL.anrufNotizMax) return { ok: false, status: 413, fehler: `Stufe ${i + 1}: die Notiz zum Anruf ist länger als ${FOLLOWUP_REGEL.anrufNotizMax} Zeichen.` };
      let uhrzeit: string | undefined;
      if (o.uhrzeit !== undefined && o.uhrzeit !== null && o.uhrzeit !== '') {
        const u = uhrzeitOk(o.uhrzeit);
        if (!u) return { ok: false, status: 400, fehler: `Stufe ${i + 1}: uhrzeit hat die Form HH:MM (z. B. 10:00).` };
        uhrzeit = u;
      }
      raus.push({ tage, betreff: ANRUF_BETREFF, text: notiz, art: 'anruf', ...(uhrzeit ? { uhrzeit } : {}) });
      continue;
    }
    if (o.uhrzeit !== undefined && o.uhrzeit !== null && o.uhrzeit !== '') return { ok: false, status: 400, fehler: `Stufe ${i + 1}: eine Uhrzeit gibt es nur bei einer Anruf-Stufe — Mails gehen im Sendefenster hinaus.` };
    if (typeof o.betreff !== 'string' || typeof o.text !== 'string') return { ok: false, status: 400, fehler: `Stufe ${i + 1}: betreff und text fehlen.` };
    const betreff = o.betreff.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
    const text = o.text.replace(/\r\n?/g, '\n').replace(/\u0000/g, '').trim();
    if (!betreff || !text) return { ok: false, status: 400, fehler: `Stufe ${i + 1}: betreff und text dürfen nicht leer sein.` };
    if (betreff.length > FOLLOWUP_REGEL.betreffMax) return { ok: false, status: 413, fehler: `Stufe ${i + 1}: der Betreff ist länger als ${FOLLOWUP_REGEL.betreffMax} Zeichen.` };
    if (text.length > FOLLOWUP_REGEL.textMax) return { ok: false, status: 413, fehler: `Stufe ${i + 1}: der Text ist länger als ${FOLLOWUP_REGEL.textMax} Zeichen.` };
    // Kein Platzhalter-Füllen am Stichtag: ein offener Platzhalter ginge wörtlich hinaus — deshalb gar nicht erst annehmen.
    if (/\{\{[^}]*\}\}|\[\[[^\]]*\]\]/.test(`${betreff}\n${text}`)) return { ok: false, status: 400, fehler: `Stufe ${i + 1}: der Text enthält einen Platzhalter ({{…}} bzw. [[…]]) — am Stichtag wird nichts eingesetzt; bitte den Text fertig ausschreiben.` };
    raus.push({ tage, betreff, text });
  }
  // Nur Anrufe? Dafür braucht es keine Regel mit Empfänger-Adresse und Postfach — ein Follow-up „Anruf“ reicht.
  if (!raus.some(x => !istAnruf(x))) return { ok: false, status: 400, fehler: 'Eine Follow-up-Regel braucht mindestens eine Mail-Stufe. Nur eine Anruf-Erinnerung? Dafür ein Follow-up der Art „Anruf“ anlegen.' };
  return { ok: true, stufen: raus };
}

/** Felder der Karte je Stufe („Ändern & freigeben“ ändert nur sie): Stufe 1 `betreff`/`text`, danach `betreff_2`/`text_2` … */
export const stufenFeld = (was: 'betreff' | 'text', nr: number): string => (nr === 1 ? was : `${was}_${nr}`);

/** Die Regel aus den geprüften Angaben bauen (rein — die Kennung und die Zeit kommen vom Aufrufer). */
export function regelBauen(e: {
  id: string; person: string; kontaktId: string; an: string; postfach: string; stufen: readonly StufenEingabe[]; nurWerktags: boolean; automatik: boolean;
  karte: string; jetzt: string; heute: string;
  /** Tag, ab dem die Stichtage zählen (22.12.) — fehlt = `heute`. Die Karte gibt ihn vor (Tag des Vorbereitens bzw. Versand des Angebots). */
  anker?: string;
  ab?: RegelAnker;
}): FollowupRegel {
  const an = klein(e.an);
  const basis = e.anker ?? e.heute;
  return {
    id: e.id, person: e.person, kontaktId: e.kontaktId, an, postfach: e.postfach, angelegt: e.jetzt, freigabe: { von: e.person, am: e.jetzt, karte: e.karte },
    automatik: e.automatik, nurWerktags: e.nurWerktags, zustand: 'aktiv', ...(e.ab ? { ab: e.ab } : {}),
    stufen: e.stufen.map((s, i) => ({
      nr: i + 1, ...(istAnruf(s) ? { art: 'anruf' as const, ...(s.uhrzeit ? { uhrzeit: s.uhrzeit } : {}) } : {}),
      tage: s.tage, faellig: stichtag(basis, s.tage, e.nurWerktags), betreff: s.betreff, text: s.text,
      abdruck: stufenAbdruck({ betreff: s.betreff, text: s.text, kontaktId: e.kontaktId, an, postfach: e.postfach }), zustand: 'wartet' as const, followupId: stufenFollowupId(e.id, i + 1),
    })),
  };
}

/** Die nächste Stufe, die dran ist: die erste wartende — nur wenn alle davor gesendet sind und ihr Stichtag erreicht ist. */
export function faelligeStufe(r: FollowupRegel, heute: string): RegelStufe | null {
  if (r.zustand !== 'aktiv') return null;
  for (const s of r.stufen) {
    // Erledigt ist eine Stufe, die gesendet wurde oder als Karte zum Klick bei der Person liegt.
    if (s.zustand === 'gesendet' || s.zustand === 'karte' || s.zustand === 'entfaellt' || s.zustand === 'erinnert') continue;
    return s.zustand === 'wartet' && s.faellig <= heute ? s : null;
  }
  return null;
}

/** Hängt eine Stufe in „sendet“ fest (Abbruch mitten im Versand)? Dann nie von selbst noch einmal — Karte zum Klick. */
export const haengendeStufe = (r: FollowupRegel): RegelStufe | null => (r.zustand === 'aktiv' ? r.stufen.find(s => s.zustand === 'sendet') ?? null : null);

// ── „Keine Antwort“ ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Hat der Kontakt seit `seit` geschrieben? Dieselbe Erkennung wie der Rückfluss des Kampagnen-Motors (`rueckflussArt`: eine eingehende Mail von einer
 * seiner Adressen bzw. im Bezug auf unsere gesendete Stufe; Abwesenheitsnotizen und Rundschreiben zählen nicht). `bounce` = unsere Mail kam zurück.
 */
export function antwortInKoepfen(koepfe: readonly RueckKopf[], eigene: readonly string[], adressen: readonly string[], seit: string, gesendet: readonly { messageId?: string; threadId?: string; am: string }[] = []): 'antwort' | 'bounce' | null {
  let bounce = false;
  for (const adresse of adressen) {
    const pseudo = [{ an: { email: klein(adresse), name: '' }, gesendet: { am: seit } }, ...gesendet.map(g => ({ an: { email: klein(adresse), name: '' }, gesendet: g }))];
    for (const e of pseudo) for (const k of koepfe) {
      const art = rueckflussArt(e as Parameters<typeof rueckflussArt>[0], k, eigene);
      if (art === 'antwort') return 'antwort';
      if (art === 'bounce') bounce = true;
    }
  }
  return bounce ? 'bounce' : null;
}

/** Arten einer Aktivität, die als Reaktion bzw. Gespräch zählen — steht eine davon seit dem Anlegen am Kontakt, wird nicht mehr nachgefasst. */
export const REAKTION_ARTEN: readonly string[] = ['antwort', 'gespraech', 'meeting', 'termin'];

/** Steht seit `seit` eine Antwort bzw. ein Gespräch am Kontakt? Zeit = Ereigniszeit (`wann`), sonst der Eintrag (`am`). */
export function reaktionInAktivitaeten(aktivitaeten: readonly { art?: string; am?: string; wann?: string; ergebnis?: string }[] | undefined, seit: string): boolean {
  const seitTag = seit.slice(0, 10);
  return (aktivitaeten ?? []).some(a => {
    const zaehlt = REAKTION_ARTEN.includes(String(a.art ?? '')) || (a.art === 'anruf' && (a.ergebnis === 'gespraech' || a.ergebnis === 'termin'));
    if (!zaehlt) return false;
    const zeit = String(a.wann ?? a.am ?? '');
    // Reine Tagesangaben: nur NACH dem Tag des Anlegens (am selben Tag ist nicht entscheidbar, ob davor oder danach — dann zählt der Zeitstempel `am`).
    if (zeit.length <= 10) return zeit > seitTag || (zeit === seitTag && String(a.am ?? '') > seit);
    return zeit > seit;
  });
}

// ── Der Entscheid am Stichtag ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** Alles, was am Stichtag FRISCH gelesen wurde — der Entscheid selbst ist rein. */
export interface StichtagLage {
  /** Instanz-Schalter „Automatische Follow-ups“ jetzt. */
  schalterAn: boolean;
  /** Not-Aus der Agenten gesetzt bzw. nicht lesbar (fail-closed). */
  angehalten: boolean;
  wand: string;
  /** Die Karte der Freigabe steht im Stapel als „freigegeben“, entschieden von der Person der Regel. */
  freigabeBelegt: boolean;
  /** Die Person darf (noch) versenden: im Haushalt, Inhaber oder volles Mitglied. */
  personDarf: boolean;
  /** Empfänger frisch geprüft: ok, gesperrt (Art. 18, Werbesperre, rote Ampel, Kontakt weg) oder Adresse geändert. */
  empfaenger: { ok: true } | { ok: false; art: 'sperre' | 'adresse' | 'weg'; satz: string };
  /** Absender-Postfach frisch geprüft. */
  absender: { ok: true } | { ok: false; satz: string };
  /** Antwort-Prüfung: geprüft (mit Ergebnis) oder nicht möglich (Postfach nicht lesbar, Abgleich zu alt). */
  antwort: { geprueft: true; art: 'antwort' | 'bounce' | null } | { geprueft: false; satz: string };
  /** Heute schon automatisch gesendet (diese Person). */
  heuteGesendet: number;
  /** Nur bei Regeln ab einem Angebot (22.12.): ist das Angebot noch offen (gestellt)? Fehlt = kein Anker. Lesefehler zählen als `false`. */
  angebotOffen?: boolean;
}

export type StufenEntscheid =
  | { art: 'senden' }
  | { art: 'warten'; grund: string }
  /** Nicht automatisch — die Stufe wird als Karte zum Klick vorgelegt. */
  | { art: 'karte'; grund: string }
  /** Die Regel endet (Antwort kam, gesperrt, Adresse weg) — nichts wird gesendet, die Person bekommt eine Glocke. */
  | { art: 'ende'; zustand: Extract<RegelZustand, 'antwort' | 'gestoppt'>; grund: string };

export const GRUND = {
  antwort: 'Antwort kam — kein Follow-up mehr.',
  bounce: 'Eine Mail an diese Adresse kam zurück — kein weiteres Follow-up.',
  schalter: 'Automatische Follow-ups sind in dieser Instanz ausgeschaltet — die Mail liegt als Karte zum Klick bereit.',
  ohneAutomatik: 'Die Regel wurde ohne Automatik freigegeben — die Mail liegt als Karte zum Klick bereit.',
  text: 'Der gespeicherte Text weicht vom freigegebenen ab — nichts gesendet, bitte an der Karte prüfen.',
  freigabe: 'Die Freigabe der Regel ist nicht (mehr) belegt — nichts gesendet, bitte an der Karte entscheiden.',
  person: 'Die Person der Regel darf nicht (mehr) automatisch versenden — die Regel endet.',
  haengt: 'Ein früherer Sendeversuch ist nicht sauber zu Ende gegangen — nicht noch einmal von selbst; bitte an der Karte entscheiden.',
  uwg: 'Der Text klingt werblich, und für diese Person fehlt die Grundlage für Werbung (§ 7 UWG) — bitte an der Karte selbst entscheiden.',
  versand: 'Der Versand ist gescheitert — nicht noch einmal von selbst; bitte an der Karte entscheiden.',
  vorher: 'Eine frühere Mail dieser Regel ist nicht automatisch rausgegangen — diese Mail geht deshalb auch nicht von selbst; bitte an der Karte entscheiden.',
  angebot: 'Das Angebot, an dem die Regel hängt, ist nicht mehr offen (angenommen, abgelehnt, abgelaufen oder ersetzt) — kein Follow-up mehr.',
} as const;

/** 20.12. (Gegenprüfung): automatisch nur, wenn ALLE früheren Stufen wirklich gesendet sind — nie Mail 2 vor Mail 1. */
/** Eine frühere Anruf-Stufe zählt als erledigt, sobald ihr Follow-up „Anrufen“ angelegt ist (`erinnert`) — sie sendet ja nie. */
export const vorherigeGesendet = (r: Pick<FollowupRegel, 'stufen'>, nr: number): boolean => r.stufen.every(q => q.nr >= nr || q.zustand === 'gesendet' || (istAnruf(q) && q.zustand === 'erinnert'));

/**
 * Was geschieht mit dieser fälligen Stufe? Reihenfolge = Strenge: erst alles, was die Regel BEENDET (Antwort, Sperre), dann alles, was NIE
 * automatisch geht (Freigabe, Text, Schalter → Karte), dann das Warten (Not-Aus, Fenster, Tagesgrenze), zuletzt „senden“.
 */
export function stufenEntscheid(r: FollowupRegel, s: RegelStufe, l: StichtagLage): StufenEntscheid {
  if (r.zustand !== 'aktiv' || s.zustand !== 'wartet') return { art: 'warten', grund: 'nicht dran' };
  if (!l.personDarf) return { art: 'ende', zustand: 'gestoppt', grund: GRUND.person };
  if (!l.empfaenger.ok) return { art: 'ende', zustand: 'gestoppt', grund: l.empfaenger.satz };
  if (l.antwort.geprueft && l.antwort.art === 'antwort') return { art: 'ende', zustand: 'antwort', grund: GRUND.antwort };
  if (l.antwort.geprueft && l.antwort.art === 'bounce') return { art: 'ende', zustand: 'gestoppt', grund: GRUND.bounce };
  if (r.ab && l.angebotOffen !== true) return { art: 'ende', zustand: 'gestoppt', grund: GRUND.angebot };
  // Anruf-Stufen gehen nie über diesen Entscheid (sie senden nie) — Schutz, falls ein Aufrufer es doch versucht.
  if (istAnruf(s)) return { art: 'warten', grund: 'Anruf-Stufe — siehe anrufEntscheid' };
  if (!l.freigabeBelegt || r.freigabe?.von !== r.person || !r.freigabe.karte) return { art: 'karte', grund: GRUND.freigabe };
  if (!abdruckStimmt(r, s)) return { art: 'karte', grund: GRUND.text };
  if (!r.automatik) return { art: 'karte', grund: GRUND.ohneAutomatik };
  if (!l.schalterAn) return { art: 'karte', grund: GRUND.schalter };
  if (!l.absender.ok) return { art: 'karte', grund: l.absender.satz };
  // Fail-closed: ohne geprüfte „keine Antwort“ geht nichts von selbst.
  if (!l.antwort.geprueft) return { art: 'karte', grund: l.antwort.satz };
  if (l.angehalten) return { art: 'warten', grund: 'Not-Aus' };
  if (!imSendefenster(l.wand, r.nurWerktags)) return { art: 'warten', grund: 'außerhalb des Sendefensters' };
  if (l.heuteGesendet >= FOLLOWUP_REGEL.jeTag) return { art: 'warten', grund: 'Tagesgrenze erreicht' };
  return { art: 'senden' };
}

export type AnrufEntscheid =
  | { art: 'erinnern' }
  | { art: 'warten'; grund: string }
  | { art: 'ende'; zustand: Extract<RegelZustand, 'antwort' | 'gestoppt'>; grund: string };

/**
 * Anruf-Stufe am Stichtag (22.12.): es wird NIE telefoniert und NIE eine Mail gesendet — höchstens ein Follow-up „Anrufen“ angelegt. Die Regel endet wie
 * bei einer Mail-Stufe, wenn die Person nicht mehr darf, der Kontakt gesperrt/weg ist (Art. 18, Werbesperre), eine Antwort kam oder das Angebot nicht
 * mehr offen ist. Eine geänderte Mail-Adresse hält eine Anruf-Erinnerung nicht auf. Ohne prüfbare Antwort erinnert sie trotzdem (sie schickt nichts).
 */
export function anrufEntscheid(r: FollowupRegel, s: RegelStufe, l: Pick<StichtagLage, 'personDarf' | 'empfaenger' | 'antwort' | 'angehalten' | 'angebotOffen'>): AnrufEntscheid {
  if (r.zustand !== 'aktiv' || s.zustand !== 'wartet' || !istAnruf(s)) return { art: 'warten', grund: 'nicht dran' };
  if (!l.personDarf) return { art: 'ende', zustand: 'gestoppt', grund: GRUND.person };
  if (!l.empfaenger.ok && l.empfaenger.art !== 'adresse') return { art: 'ende', zustand: 'gestoppt', grund: l.empfaenger.satz };
  if (l.antwort.geprueft && l.antwort.art === 'antwort') return { art: 'ende', zustand: 'antwort', grund: GRUND.antwort };
  if (r.ab && l.angebotOffen !== true) return { art: 'ende', zustand: 'gestoppt', grund: GRUND.angebot };
  if (l.angehalten) return { art: 'warten', grund: 'Not-Aus' };
  return { art: 'erinnern' };
}

/** Text des Follow-ups „Anrufen“ einer Anruf-Stufe (ohne Namen; die Notiz schrieb die Person selbst). Rein. */
export const anrufFollowupText = (s: Pick<RegelStufe, 'nr' | 'text'>): string => `Anrufen (Follow-up-Regel, Stufe ${s.nr})${s.text ? `: ${s.text}` : ''}`;

// ── Anker: ab dem Versand eines Angebots ────────────────────────────────────────────────────────────────────────────────────────────

/** `ab` aus der Eingabe: fehlt/„heute“ → null, `angebot:<kennung>` → die Kennung; sonst Fehler. Rein. */
export function abAusEingabe(v: unknown): { ok: true; angebot: string | null } | { ok: false; fehler: string } {
  if (v === undefined || v === null || v === '' || v === 'heute') return { ok: true, angebot: null };
  const m = typeof v === 'string' ? /^angebot:([A-Za-z0-9][A-Za-z0-9-]{0,79})$/.exec(v.trim()) : null;
  return m ? { ok: true, angebot: m[1] } : { ok: false, fehler: 'ab ist „heute“ (Vorgabe) oder „angebot:<Kennung>“ (angebote_lage bzw. kontakt_akte) — die Stichtage zählen dann ab dem Versand dieses Angebots.' };
}

type AnkerAngebot = { id: string; status: string; kontaktId?: string; firmaId?: string; nummer?: string; gestelltAm?: string; versendet?: { am: string }[]; geloeschtAm?: string };

/**
 * Den Anker aus dem Angebot rechnen (rein): das Angebot gehört zum Kontakt (bzw. seiner Firma), ist gestellt und offen; Tag = letzter Versand aus
 * MAKE OS (`versendet`), sonst der Tag des Stellens. `tagVon` rechnet den Berliner Tag eines Zeitstempels.
 */
export function angebotAnker(a: AnkerAngebot | undefined, k: { id: string; firmaId?: string }, tagVon: (iso: string) => string): { ok: true; anker: RegelAnker } | { ok: false; status: 404 | 409; fehler: string } {
  if (!a || a.geloeschtAm) return { ok: false, status: 404, fehler: 'Dieses Angebot gibt es nicht (mehr) — Kennung aus angebote_lage bzw. kontakt_akte nehmen, oder ohne ab (ab heute).' };
  const gehoert = a.kontaktId ? a.kontaktId === k.id : !!a.firmaId && a.firmaId === k.firmaId;
  if (!gehoert) return { ok: false, status: 409, fehler: 'Dieses Angebot gehört nicht zu diesem Kontakt (bzw. seiner Firma) — nichts vorbereitet.' };
  if (a.status !== 'gestellt') return { ok: false, status: 409, fehler: a.status === 'entwurf' ? 'Das Angebot ist noch ein Entwurf (nicht gestellt/versendet) — Stichtage ab dem Versand gehen erst danach.' : `Das Angebot ist nicht mehr offen (${a.status}) — dazu nachzufassen ergibt keinen Sinn. Nichts vorbereitet.` };
  const versand = (a.versendet ?? []).map(x => x.am).filter(x => typeof x === 'string' && x.length >= 10).sort();
  const quelle = versand.length ? versand[versand.length - 1] : a.gestelltAm;
  if (!quelle) return { ok: false, status: 409, fehler: 'Am Angebot steht kein Versand- bzw. Stelldatum — ohne ab (ab heute) vorbereiten.' };
  return { ok: true, anker: { art: 'angebot', id: a.id, tag: tagVon(quelle), ...(a.nummer ? { nummer: a.nummer } : {}) } };
}

// ── Anzeige ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const tagDe = (tag: string): string => { const [j, m, t] = tag.split('-'); return `${t}.${m}.${j}`; };

/** Der unübersehbare Kopfsatz der Karte. */
export function automatikSatz(faellig: readonly string[], automatik: boolean, nurWerktags: boolean): string {
  const wann = faellig.map(tagDe).join(' und am ');
  const fenster = nurWerktags ? `werktags zwischen ${FOLLOWUP_REGEL.von} und ${FOLLOWUP_REGEL.bis} Uhr` : 'tagsüber';
  return automatik
    ? `WIRD AM ${wann} AUTOMATISCH GESENDET, wenn bis dahin keine Antwort da ist — ohne weiteren Klick (${fenster}, frühestens am genannten Tag). Abbrechen geht bis zum Senden jederzeit.`
    : `WIRD AM ${wann} ALS KARTE ZUM KLICK VORGELEGT, wenn bis dahin keine Antwort da ist — automatische Follow-ups sind in dieser Instanz ausgeschaltet, gesendet wird dann erst auf deinen Klick.`;
}

/** Was die Karte zeigt: der Kopfsatz, Empfänger, Absender und je Stufe der GANZE Text (Anruf-Stufen: Erinnerung, nie Mail, nie automatisch telefoniert). */
export function regelNachher(e: {
  name: string; adresse: string; absender: string; absenderAdresse: string; stufen: readonly { tage: number; faellig: string; betreff: string; text: string; art?: StufenArt; uhrzeit?: string }[];
  automatik: boolean; nurWerktags: boolean; ab?: Pick<RegelAnker, 'tag' | 'nummer'>;
}): string {
  const mails = e.stufen.filter(s => !istAnruf(s));
  const anrufe = e.stufen.filter(s => istAnruf(s));
  const kopf = automatikSatz(mails.map(s => s.faellig), e.automatik, e.nurWerktags);
  const anrufKopf = anrufe.length ? ` · ANRUF-ERINNERUNG am ${anrufe.map(s => `${tagDe(s.faellig)}${s.uhrzeit ? ` um ${s.uhrzeit} Uhr` : ''}`).join(' und am ')}: dann liegt ein Follow-up „Anrufen“ bei dir — es wird nie automatisch telefoniert und keine Mail gesendet.` : '';
  const ab = e.ab ? ` · Stichtage gerechnet ab dem Versand des Angebots${e.ab.nummer ? ` ${e.ab.nummer}` : ''} am ${tagDe(e.ab.tag)}.` : '';
  const einheit = e.ab ? 'nach dem Angebot' : '';
  const stufen = e.stufen.map((s, i) => istAnruf(s)
    ? `Stufe ${i + 1} (nach ${s.tage} Tagen${einheit ? ` ${einheit}` : ''}, ${tagDe(s.faellig)}${s.uhrzeit ? `, ${s.uhrzeit} Uhr` : ''}) · ANRUF — Follow-up „Anrufen“${s.text ? ` · Notiz: ${s.text}` : ''}`
    : `Stufe ${i + 1} (nach ${s.tage} Tagen${einheit ? ` ${einheit}` : ''}, ${tagDe(s.faellig)}) · Betreff: ${s.betreff} · Text: ${s.text}`).join(' ‖ ');
  return `${kopf}${anrufKopf}${ab} · An: ${e.name} <${e.adresse}> · Von: ${e.absender}${e.absenderAdresse ? ` <${e.absenderAdresse}>` : ''} · Eine Antwort stoppt alle folgenden Stufen. ‖ ${stufen}`;
}

export interface RegelLage {
  id: string; kontakt: string; zustand: RegelZustand; angelegt: string; automatik: boolean; nurWerktags: boolean; ende?: { am: string; grund: string };
  ab?: RegelAnker;
  stufen: { nr: number; art: StufenArt; tage: number; faellig: string; uhrzeit?: string; zustand: StufeZustand; betreff: string; gesendetAm?: string; grund?: string; karte?: string }[];
}

/** Die Regel, wie die Person sie in der Liste bzw. Manni sie liest: Kennungen, Daten, Zustände, der EIGENE Betreff — nie Mailtext, nie die Adresse. */
export function regelLage(r: FollowupRegel): RegelLage {
  return {
    id: r.id, kontakt: r.kontaktId, zustand: r.zustand, angelegt: r.angelegt.slice(0, 10), automatik: r.automatik, nurWerktags: r.nurWerktags, ...(r.ende ? { ende: r.ende } : {}), ...(r.ab ? { ab: r.ab } : {}),
    stufen: r.stufen.map(s => ({ nr: s.nr, art: istAnruf(s) ? 'anruf' as const : 'mail' as const, tage: s.tage, faellig: s.faellig, ...(s.uhrzeit ? { uhrzeit: s.uhrzeit } : {}), zustand: s.zustand, betreff: s.betreff, ...(s.gesendetAm ? { gesendetAm: s.gesendetAm } : {}), ...(s.grund ? { grund: s.grund } : {}), ...(s.karteId ? { karte: s.karteId } : {}) })),
  };
}

/** Nur die eigenen Regeln einer Person. */
export const regelnVon = (b: Pick<RegelBestand, 'regeln'>, person: string): FollowupRegel[] => b.regeln.filter(r => r.person === person);

/** Beendete Regeln, deren Nachweisfrist um ist (rein). */
export function regelnNachFrist(b: RegelBestand, heute: string): RegelBestand {
  const grenze = tagPlus(heute, -FOLLOWUP_REGEL.nachweisTage);
  const regeln = b.regeln.filter(r => r.zustand === 'aktiv' || !r.ende || r.ende.am.slice(0, 10) >= grenze);
  return regeln.length === b.regeln.length ? b : { ...b, regeln };
}

// ── Konto und Kontakt (Art. 15/17) ──────────────────────────────────────────────────────────────────────────────────────────────────

/** Konto-Export: die eigenen Regeln (Kennung, Zeit) und der eigene Stempel am Schalter. Rein. */
export function regelEintraegeVon(b: RegelBestand, speicher: string): { art: string; id: string; am?: string }[] {
  return [
    ...regelnVon(b, speicher).map(r => ({ art: 'followup-regel', id: r.id, am: r.angelegt })),
    ...(b.schalter?.von === speicher ? [{ art: 'schalter', id: 'schalter', am: b.schalter.seit }] : []),
  ];
}

/** Konto gelöscht: die Regeln der Person fallen ganz weg (es sind ihre Anweisungen samt Mailtext — ohne sie sendet nichts mehr), ihr Zähler auch; der Stempel am Schalter wird „[gelöscht]“. Rein. */
export function regelnOhnePerson(b: RegelBestand, speicher: string): { neu: RegelBestand; n: number } {
  const regeln = b.regeln.filter(r => r.person !== speicher);
  let n = b.regeln.length - regeln.length;
  const zaehler = { ...(b.zaehler ?? {}) };
  if (speicher in zaehler) { delete zaehler[speicher]; n++; }
  let schalter = b.schalter;
  if (schalter && schalter.von === speicher) { schalter = { an: schalter.an, seit: schalter.seit, von: '[gelöscht]' }; n++; }
  return { neu: n ? { ...b, regeln, ...(b.zaehler ? { zaehler } : {}), ...(schalter ? { schalter } : {}) } : b, n };
}

