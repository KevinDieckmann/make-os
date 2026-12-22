// ─── Follow-up-Regel — Bestand, Stichtag und die EINE Sende-Funktion (nur Server, 19.12.2026) ───────────────────────────────────────
// Dokumentierte Ausnahme von der Eisernen Regel 3 (Inhaber 19.12., Wahl „Automatisch, Text vorab freigegeben“ — Kopf von lib/crm/followup-regel.ts):
// die Person gibt beim Anlegen der Regel den fertigen Mail-Text je Stufe per Karte frei (Klick aus der eigenen Sitzung); am Stichtag geht GENAU
// dieser Text von selbst hinaus. So eng wie lib/crm/angebot-versand.ts:
//   · nur `regelStufeAbarbeiten(regelId)` sendet — sie nimmt NUR die Kennung der Regel; Empfänger, Text, Postfach kann kein Aufrufer setzen
//   · nur der wörtlich freigegebene Text (Fingerabdruck beim Ja, am Stichtag verglichen); kein Modell, kein Platzhalter-Füllen
//   · nur mit belegter Freigabe (Karte „freigegeben“ von der Person der Regel), nur mit dem Instanz-Schalter „Automatische Follow-ups“ (Vorgabe AUS —
//     ohne ihn liegt am Stichtag eine Karte zum Klick), nie bei Not-Aus
//   · am Stichtag frisch geprüft: Kontakt da, Adresse unverändert, kein Art. 18, keine Werbesperre/rote Mail-Ampel (`empfaengerPruefen`), Postfach noch
//     eigen · Business · verbunden (`absenderPruefen`), KEINE Antwort seit dem Anlegen (Spiegel des Absender-Postfachs frisch, sonst fail-closed)
//   · höchstens EINMAL je Stufe: „sendet“ wird in der Sperre des Bestands gesetzt, BEVOR gesendet wird (dazu `einmalig`); ein Abbruch oder Fehler
//     danach sendet nie ein zweites Mal von selbst — die Stufe wird eine Karte zum Klick
//   · Sendefenster (Vorgabe werktags 8–18 Uhr Berlin), Tagesgrenze je Person
//   · gesendet über den vorhandenen Weg der Inbox (`inboxSenden`: § 7 UWG, Art. 18, Absender = Postfach, Spiegel) — keine zweite Sendelogik
// Danach: Follow-up im CRM erledigt (die Route schreibt die Aktivität am Kontakt), Änderungs- und Manni-Protokoll (nur Kennungen), Glocke ohne Inhalt.
// EINE Schreibstelle des Bestands `followup-regeln--<haushalt>` (Business). Wächter: tests/followup-regel-server.test.ts.

import { loadJson, updateJson } from '@/lib/store/local-db';
import { protokolliere } from '@/lib/store/aenderungsprotokoll';
import { localDay } from '@/lib/zeit';
import { wandzeit } from '@/lib/kalender/zeit';
import { neueKennung } from '@/lib/kennung';
import { karteiHaushalt } from './sperrliste';
import type { RueckKopf } from './kampagnen-post';
import {
  FOLLOWUP_REGEL, GRUND, REGEL_ID, vorherigeGesendet, anrufEntscheid, anrufFollowupText, istAnruf, type RegelAnker, antwortInKoepfen, faelligeStufe, haengendeStufe, leererRegelBestand, reaktionInAktivitaeten, regelBauen, regelBestandName, regelLage, regelnNachFrist,
  regelnVon, stufenEntscheid, stufenSendeId, type FollowupRegel, type RegelBestand, type RegelLage, type RegelStufe, type RegelZustand, type StichtagLage, type StufenEingabe,
} from './followup-regel';

type Nein = { ok: false; status: 400 | 403 | 404 | 409 | 413; fehler: string };
const nein = (status: Nein['status'], fehler: string): Nein => ({ ok: false, status, fehler });

export const regelHaushalt = (): Promise<string> => karteiHaushalt();

export async function ladeRegeln(h?: string): Promise<RegelBestand> {
  const roh = await loadJson<RegelBestand>(regelBestandName(h ?? await regelHaushalt()));
  return roh && Array.isArray(roh.regeln) ? { ...leererRegelBestand(), ...roh } : leererRegelBestand();
}

/** Die EINE Schreibstelle. Schreibt nicht, wenn `fn` denselben Stand zurückgibt. */
async function aendereRegeln(fn: (b: RegelBestand) => RegelBestand, h?: string): Promise<RegelBestand> {
  let neu = leererRegelBestand();
  await updateJson<RegelBestand>(regelBestandName(h ?? await regelHaushalt()), cur => {
    const alt = cur && Array.isArray(cur.regeln) ? { ...leererRegelBestand(), ...cur } : leererRegelBestand();
    neu = fn(alt);
    return neu === alt && cur ? cur : neu;
  });
  return neu;
}

const regelErsetzen = (b: RegelBestand, id: string, fn: (r: FollowupRegel) => FollowupRegel): RegelBestand => ({ ...b, regeln: b.regeln.map(r => (r.id === id ? fn(r) : r)) });
const stufeErsetzen = (r: FollowupRegel, nr: number, fn: (s: RegelStufe) => RegelStufe): FollowupRegel => ({ ...r, stufen: r.stufen.map(s => (s.nr === nr ? fn(s) : s)) });
/** Ist nichts mehr zu tun (keine wartende Stufe)? Dann ist die Regel fertig. */
const abschliessen = (r: FollowupRegel, am: string): FollowupRegel =>
  r.zustand === 'aktiv' && !r.stufen.some(s => s.zustand === 'wartet' || s.zustand === 'sendet') ? { ...r, zustand: 'fertig', ende: { am, grund: 'Alle Stufen sind durch.' } } : r;
const beenden = (r: FollowupRegel, zustand: RegelZustand, grund: string, am: string): FollowupRegel => ({
  ...r, zustand, ende: { am, grund }, stufen: r.stufen.map(s => (s.zustand === 'wartet' ? { ...s, zustand: 'entfaellt' as const } : s)),
});

// ── Schalter der Instanz ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Der Schalter „Automatische Follow-ups“ — Vorgabe AUS (ohne Eintrag). Ein Lesefehler wirft (der Aufrufer behandelt das als AUS). */
export async function schalterLesen(h?: string): Promise<{ an: boolean; seit?: string; von?: string }> {
  const s = (await ladeRegeln(h)).schalter;
  return s && s.an === true ? { an: true, seit: s.seit, von: s.von } : { an: false, ...(s ? { seit: s.seit, von: s.von } : {}) };
}

/** Schalter setzen — die Route lässt nur einen Inhaber aus seiner Sitzung herein. */
export async function schalterSetzen(an: boolean, person: string): Promise<{ an: boolean }> {
  const h = await regelHaushalt();
  const jetzt = new Date().toISOString();
  await aendereRegeln(b => (!!b.schalter?.an === an ? b : { ...b, schalter: { an, seit: jetzt, von: person } }), h);
  await protokolliere(regelBestandName(h), [{ op: 'geaendert', id: 'schalter', felder: [an ? 'automatik-an' : 'automatik-aus'] }], { art: 'person', person }).catch(() => { /* nur Protokoll */ });
  return { an };
}

// ── Anlegen (nur aus der Freigabe der Karte) und Abbrechen ──────────────────────────────────────────────────────────────────────────

export interface RegelAnlage {
  person: string; kontaktId: string; an: string; postfach: string; stufen: readonly StufenEingabe[]; nurWerktags: boolean; automatikLautKarte: boolean; karte: string;
  /** Tag, ab dem die Stichtage zählen — so, wie die Karte sie gezeigt hat (22.12.; fehlt = heute). */
  anker?: string;
  /** Angebot, ab dessen Versand gerechnet wird (22.12., optional). */
  ab?: RegelAnker;
}

/**
 * Die Regel anlegen — Aufrufer ist NUR die Stapel-Art „followup-regel“ nach dem Klick der Person (lib/manni/followup-regel-werkzeuge.ts). Idempotent
 * je Karte. `automatik` = die Karte hat „automatisch“ gesagt UND der Schalter ist jetzt an (sonst liegt am Stichtag eine Karte zum Klick).
 */
export async function regelAnlegen(e: RegelAnlage): Promise<{ ok: true; regel: FollowupRegel; followups: number } | Nein> {
  const h = await regelHaushalt();
  const schalterAn = await schalterLesen(h).then(s => s.an, () => false);
  const jetzt = new Date().toISOString();
  let regel: FollowupRegel | null = null, voll = false;
  await aendereRegeln(b => {
    const da = b.regeln.find(r => r.freigabe?.karte === e.karte);
    if (da) { regel = da; return b; }
    if (regelnVon(b, e.person).filter(r => r.zustand === 'aktiv').length >= FOLLOWUP_REGEL.laufendMax) { voll = true; return b; }
    regel = regelBauen({ id: neueKennung('fr'), person: e.person, kontaktId: e.kontaktId, an: e.an, postfach: e.postfach, stufen: e.stufen, nurWerktags: e.nurWerktags, automatik: e.automatikLautKarte && schalterAn, karte: e.karte, jetzt, heute: localDay(), ...(e.anker ? { anker: e.anker } : {}), ...(e.ab ? { ab: e.ab } : {}) });
    return { ...b, regeln: [...b.regeln, regel] };
  }, h);
  if (voll) return nein(413, `Es laufen schon ${FOLLOWUP_REGEL.laufendMax} Follow-up-Regeln — erst eine abbrechen oder auslaufen lassen. Nichts angelegt.`);
  const r = regel as FollowupRegel | null;
  if (!r) return nein(409, 'Die Regel ließ sich nicht anlegen.');
  await protokolliere(regelBestandName(h), [{ liste: 'regeln', op: 'neu', id: r.id, felder: ['freigabe', 'stufen'] }], { art: 'person', person: e.person }).catch(() => { /* nur Protokoll */ });
  // Follow-up je Mail-Stufe im CRM (Art „mail“, Fälligkeit = Stichtag) — über die offizielle Route, feste Kennung (idempotent). Scheitert es, läuft die Regel trotzdem.
  // Anruf-Stufen bekommen ihr Follow-up „Anrufen“ erst AM Stichtag (`regelStufeAbarbeiten`) — kommt vorher eine Antwort, entsteht gar keins.
  let followups = 0;
  const { innen } = await import('@/lib/manni/innen');
  for (const s of r.stufen) {
    if (istAnruf(s)) continue;
    const a = await innen('/api/crm/followup', 'POST', { aktion: 'anlegen', id: s.followupId, bezug: { art: 'kontakt', id: r.kontaktId }, kontaktId: r.kontaktId, art: 'mail', text: `Follow-up-Mail (Regel${r.automatik ? ', automatisch' : ''}): ${s.betreff}`.slice(0, 300), faellig: s.faellig, zustaendig: e.person, quelle: 'zoe' }, e.person).catch(() => null);
    if (a && a.status < 400 && a.json.ok !== false) followups++;
  }
  return { ok: true, regel: r, followups };
}

/** Die offenen CRM-Follow-ups einer Regel absagen (über die Route, als die Person). Wirft nie. */
async function followupsAbsagen(r: FollowupRegel): Promise<void> {
  const { innen } = await import('@/lib/manni/innen');
  // Gesendete Mails und schon angelegte Anruf-Erinnerungen bleiben; nie angelegte Anruf-Follow-ups gibt es nicht (Absagen ginge ins Leere).
  for (const s of r.stufen) if (s.zustand !== 'gesendet' && s.zustand !== 'erinnert' && !(istAnruf(s) && s.zustand === 'wartet')) await innen('/api/crm/followup', 'POST', { aktion: 'absagen', id: s.followupId }, r.person).catch(() => null);
}

/** Eine eigene Regel abbrechen — bis zum Senden jederzeit; eine Stufe, die gerade sendet, lässt sich nicht mehr aufhalten. Nur die Person der Regel. */
export async function regelAbbrechen(person: string, id: unknown): Promise<{ ok: true; lage: RegelLage; schon?: true } | Nein> {
  if (typeof id !== 'string' || !REGEL_ID.test(id)) return nein(400, 'regel ist keine gültige Kennung einer Follow-up-Regel (followup_regeln_lage).');
  const h = await regelHaushalt();
  const jetzt = new Date().toISOString();
  let ergebnis: FollowupRegel | null = null, schon = false, fremd = false;
  await aendereRegeln(b => {
    const r = b.regeln.find(x => x.id === id);
    // Eine fremde Regel gibt es für diese Person nicht (gleiche Antwort wie „unbekannt“).
    if (!r || r.person !== person) { fremd = true; return b; }
    if (r.zustand !== 'aktiv') { ergebnis = r; schon = true; return b; }
    ergebnis = beenden(r, 'abgebrochen', 'Von der Person abgebrochen.', jetzt);
    return regelErsetzen(b, id, () => ergebnis!);
  }, h);
  const r = ergebnis as FollowupRegel | null;
  if (fremd || !r) return nein(404, 'Diese Follow-up-Regel gibt es unter deinen Regeln nicht.');
  if (schon) return { ok: true, lage: regelLage(r), schon: true };
  await followupsAbsagen(r);
  await protokolliere(regelBestandName(h), [{ liste: 'regeln', op: 'geaendert', id: r.id, felder: ['abgebrochen'] }], { art: 'person', person }).catch(() => { /* nur Protokoll */ });
  return { ok: true, lage: regelLage(r) };
}

/** Die eigenen Regeln einer Person (Kennungen, Daten, Zustände, eigener Betreff) — nie die einer anderen Person, nie Mailtext. */
export async function regelnLageFuer(person: string, o: { kontaktId?: string; nurAktiv?: boolean } = {}): Promise<RegelLage[]> {
  return regelnVon(await ladeRegeln(), person).filter(r => (!o.kontaktId || r.kontaktId === o.kontaktId) && (!o.nurAktiv || r.zustand === 'aktiv')).map(regelLage);
}

// ── Der Stichtag ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const NICHT_PRUEFBAR = 'Ob eine Antwort kam, ließ sich nicht prüfen (das Postfach ist nicht lesbar bzw. der letzte Abgleich ist zu alt) — nichts von selbst gesendet, bitte an der Karte entscheiden.';

/**
 * „Keine Antwort seit dem Anlegen?“ — aus den EIGENEN Mail-Spiegeln der Person (Gmail/IMAP). Fail-closed: geprüft gilt nur, wenn der Spiegel des
 * Absender-Postfachs lesbar ist, keine abgelehnte Anmeldung trägt und sein letzter gelungener Abgleich frisch ist. Nur Köpfe (kein Mailtext).
 */
async function antwortPruefen(r: FollowupRegel, adressen: readonly string[], jetzt: Date): Promise<StichtagLage['antwort']> {
  const nicht = { geprueft: false as const, satz: NICHT_PRUEFBAR };
  try {
    const { ladePostfaecher } = await import('@/lib/postfach/register');
    const register = await ladePostfaecher(r.person);
    const p = register.find(x => x.id === r.postfach);
    if (!p || (p.quelle !== 'gmail' && p.quelle !== 'imap')) return nicht;
    const frisch = (at?: string) => !!at && jetzt.getTime() - Date.parse(at) <= FOLLOWUP_REGEL.spiegelMaxMin * 60_000;
    const koepfe: RueckKopf[] = [];
    const eigene: string[] = register.filter(x => x.quelle !== 'whatsapp' && x.adresse).map(x => x.adresse.toLowerCase());
    if (register.some(x => x.quelle === 'gmail')) {
      const { ladeGmailStand } = await import('@/lib/gmail/stand');
      const g = await ladeGmailStand(r.person);
      if (p.quelle === 'gmail' && (!g || g.fehlerAnmeldung || !frisch(g.at))) return nicht;
      if (g) { eigene.push(g.email.toLowerCase(), ...(g.aliase ?? []).map(a => a.email.toLowerCase())); koepfe.push(...Object.values(g.koepfe) as unknown as RueckKopf[]); }
    }
    if (register.some(x => x.quelle === 'imap')) {
      const { ladeImapStand } = await import('@/lib/postfach/spiegel');
      const s = await ladeImapStand(r.person);
      const z = s.postfaecher?.[p.id];
      if (p.quelle === 'imap' && (!z || z.fehlerAnmeldung || !frisch(z.at))) return nicht;
      koepfe.push(...Object.values(s.koepfe) as unknown as RueckKopf[]);
    }
    const gesendet = r.stufen.filter(s => s.zustand === 'gesendet' && s.gesendetAm).map(s => ({ am: s.gesendetAm!, ...(s.messageId ? { messageId: s.messageId } : {}), ...(s.threadId ? { threadId: s.threadId } : {}) }));
    return { geprueft: true, art: antwortInKoepfen(koepfe.sort((a, b) => a.am.localeCompare(b.am)), eigene, adressen, r.angelegt, gesendet) };
  } catch { return nicht; }
}

/** Alles, was der Entscheid am Stichtag braucht — frisch gelesen. Jeder Lesefehler zählt gegen das Senden. */
async function stichtagLage(r: FollowupRegel, b: RegelBestand, jetzt: Date, h: string): Promise<StichtagLage> {
  const heute = localDay(jetzt);
  const [{ empfaengerPruefen, absenderPruefen }, { darfSteuern }, { personImHaushaltDesInhabers }, { hole }, { karteiFuerPruefung }, { alleAdressen }, { auftragGesperrt }] = await Promise.all([
    import('@/lib/manni/mail-neu'), import('@/lib/zugang/steuern'), import('@/lib/zugang/haushalt-inhaber'), import('@/lib/manni/stapel'), import('@/lib/manni/crm-sicht'), import('./emails'), import('@/lib/agenten/einstellung'),
  ]);
  const personDarf = await Promise.all([personImHaushaltDesInhabers(r.person), darfSteuern(r.person)]).then(([a, c]) => a && c, () => false);
  // Freigabe belegt: die Karte steht im Stapel als „freigegeben“ (von der Person der Regel) — ist sie dort schon gekürzt, zählt der dauerhafte Eintrag
  // in den Manni-Entscheidungen (Hash-Kette) vom Tag der Freigabe. Eine Karte mit anderem Status belegt nie.
  const karte = r.freigabe?.karte ? await hole(r.freigabe.karte).catch(() => null) : null;
  let freigabeBelegt = !!karte && karte.status === 'freigegeben' && karte.person === r.person && (karte.entschiedenVon ?? r.person) === r.person && karte.bezug?.art === 'followup-regel';
  if (!karte && r.freigabe?.karte && r.freigabe.von === r.person) {
    freigabeBelegt = await import('@/lib/manni/entscheidungen').then(async m => (await m.entscheidungenAmTag(await m.haushaltFuer(r.person), localDay(new Date(r.freigabe.am))))
      .some(x => x.quelleId === r.freigabe.karte && x.entscheidung === 'freigegeben' && x.person === r.person)).catch(() => false);
  }
  const e = await empfaengerPruefen(r.kontaktId, { adresse: r.an, fest: true }).catch(() => null);
  const empfaenger: StichtagLage['empfaenger'] = !e ? { ok: false, art: 'weg', satz: 'Der Kontakt ließ sich nicht prüfen — die Regel endet, nichts gesendet.' }
    : e.ok ? { ok: true } : { ok: false, art: e.klasse === 'sperre' ? 'sperre' : e.klasse === 'nicht_gefunden' ? 'weg' : 'adresse', satz: `${e.fehler.replace(/\s*Nichts gesendet\.?$/i, '').replace(/\s*Bitte ablehnen und neu vorbereiten\.?$/i, '')} Die Follow-up-Regel endet — nichts gesendet.` };
  const a = personDarf ? await absenderPruefen(r.person, r.postfach).catch(() => null) : null;
  const absender: StichtagLage['absender'] = a?.ok ? { ok: true } : { ok: false, satz: `${a && !a.ok ? a.fehler : 'Das Absender-Postfach ließ sich nicht prüfen.'} Nichts von selbst gesendet — bitte an der Karte entscheiden.` };
  // Antwort: Aktivität/Gespräch am Kontakt seit dem Anlegen ODER eine eingegangene Mail im Spiegel.
  const k = empfaenger.ok ? (await karteiFuerPruefung().catch(() => [])).find(x => x.id === r.kontaktId) : undefined;
  let antwort: StichtagLage['antwort'];
  if (k && reaktionInAktivitaeten(k.aktivitaeten as never, r.angelegt)) antwort = { geprueft: true, art: 'antwort' };
  else antwort = await antwortPruefen(r, k ? alleAdressen(k) : [r.an], jetzt);
  const z = b.zaehler?.[r.person];
  // Regel ab einem Angebot: ist es noch offen? Lesefehler = nicht offen (fail-closed — dann endet die Regel, es geht nichts hinaus).
  const angebotOffen = r.ab ? await import('./speicher').then(async m => (await m.ladeCrm()).angebote?.some(x => x.id === r.ab!.id && x.status === 'gestellt' && !x.geloeschtAm) ?? false, () => false) : undefined;
  return {
    ...(angebotOffen !== undefined ? { angebotOffen } : {}),
    schalterAn: await schalterLesen(h).then(s => s.an, () => false),
    angehalten: await auftragGesperrt({ name: 'followup-regeln' }).then(s => !!s, () => true),
    wand: wandzeit(jetzt), freigabeBelegt, personDarf, empfaenger, absender, antwort, heuteGesendet: z && z.tag === heute ? z.n : 0,
  };
}

/** Die Stufe statt der Automatik als Karte zum Klick vorlegen (Stapel-Art „mail“ der neuen Mail — gesendet wird dort nur per Klick, mit allen Prüfungen). */
async function karteZumKlick(r: FollowupRegel, s: RegelStufe, grund: string): Promise<string | null> {
  try {
    const [{ empfaengerPruefen, absenderPruefen, mailNeuNachher, MAIL_NEU_WERKZEUG, MAIL_NEU_GRUPPE, MAIL_NEU_BEZUG }, { lege }] = await Promise.all([import('@/lib/manni/mail-neu'), import('@/lib/manni/stapel')]);
    const e = await empfaengerPruefen(r.kontaktId, { adresse: r.an, fest: true });
    if (!e.ok) return null; // gesperrt bzw. Adresse weg: keine Karte an diese Person
    const a = await absenderPruefen(r.person, r.postfach).catch(() => null);
    const v = await lege({
      werkzeug: MAIL_NEU_WERKZEUG, gruppe: MAIL_NEU_GRUPPE, titel: 'Prüfen · Follow-up senden (aus einer Follow-up-Regel)',
      nachher: mailNeuNachher(e.e, a?.ok ? a.a : { name: 'Postfach', adresse: '' }, s.betreff, s.text),
      eingabe: { betreff: s.betreff, text: s.text, _kontakt: r.kontaktId, _an: [e.e.adresse], _postfach: r.postfach, _art: 'neu' },
      person: r.person, quelle: 'lauf', anlass: grund.slice(0, 300), bezug: { art: 'mail', id: `${MAIL_NEU_BEZUG}${r.kontaktId}` }, rechte: 'aussen', einmalig: `followup-regel-karte:${stufenSendeId(r.id, s.nr)}`,
    }, { gespraech: 'business' });
    return v.id;
  } catch { return null; }
}

/** Glocke an die Person — Titel ohne Namen, Adresse und Inhalt; der Link führt in die Akte. */
async function glocke(r: FollowupRegel, titel: string): Promise<void> {
  const [{ melde }, { WEG }] = await Promise.all([import('@/lib/meldungen/melden'), import('@/lib/wege')]);
  await melde({ an: r.person, art: 'zoe', titel, link: WEG.kontakt(r.kontaktId) });
}

export type StufenErgebnis = { art: 'gesendet' | 'karte' | 'ende' | 'wartet' | 'nichts' | 'erinnert'; grund?: string };

/**
 * Die EINE Stelle, die eine Stufe abarbeitet — nimmt NUR die Kennung der Regel. Liest alles frisch, entscheidet (`stufenEntscheid`) und sendet
 * höchstens einmal. Aufrufer: der Takt (`followupRegelnImTakt`) und der Morgenlauf. Kein Modell.
 */
/** Grund der Karte, wenn kein Abmeldelink gebaut werden kann. */
export const OHNE_ABMELDELINK = 'Ohne Abmeldelink kein automatischer Versand (Adresse der Instanz bzw. Pepper fehlt) — bitte einzeln senden.';
/**
 * Der Abmelde-/Widerspruchshinweis unter einer automatischen Follow-up-Mail (Sicherheitsprüfung 20.12., gleicher Satz wie `mailFertig` im Kampagnen-Motor).
 * Wird erst BEIM Versand angehängt — der freigegebene Text und sein Fingerabdruck (`stufenAbdruck`) bleiben unverändert. Rein.
 */
export function mitAbmeldehinweis(text: string, link: string): string {
  return `${text.replace(/\s+$/, '')}\n\n—\nKeine weiteren Nachrichten von uns? Hier abmelden: ${link}`;
}

/** Regel beenden (Antwort, Sperre, Angebot zu) — für Mail- und Anruf-Stufen derselbe Weg. */
async function regelBeenden(r: FollowupRegel, zustand: Extract<RegelZustand, 'antwort' | 'gestoppt'>, grund: string, h: string, am: string): Promise<void> {
  let neu: FollowupRegel | null = null;
  await aendereRegeln(x => regelErsetzen(x, r.id, y => (y.zustand === 'aktiv' ? (neu = beenden(y, zustand, grund, am)) : y)), h);
  if (!neu) return;
  if (zustand === 'antwort') await antwortMarkieren([r.kontaktId], am).catch(() => 0);
  else await followupsAbsagen(neu);
  await glocke(r, zustand === 'antwort' ? 'Antwort kam — das geplante Follow-up entfällt' : 'Eine Follow-up-Regel wurde beendet — nichts gesendet');
  await protokolliere(regelBestandName(h), [{ liste: 'regeln', op: 'geaendert', id: r.id, felder: [zustand] }], { art: 'system' }).catch(() => { /* nur Protokoll */ });
}

/**
 * Anruf-Stufe am Stichtag: legt über `/api/crm/followup` (als die Person, feste Kennung — idempotent) ein Follow-up „Anrufen“ (Art `anruf`, heute,
 * optional mit Uhrzeit) an und vermerkt die Stufe als `erinnert`. Keine Mail, kein Anruf, kein Modell. Scheitert das Anlegen, bleibt die Stufe wartend
 * (der nächste Takt versucht es erneut — dieselbe Kennung legt nie doppelt an).
 */
async function anrufStufe(r: FollowupRegel, s: RegelStufe, e: ReturnType<typeof anrufEntscheid>, h: string, heute: string, am: string): Promise<StufenErgebnis> {
  if (e.art === 'warten') return { art: 'wartet', grund: e.grund };
  if (e.art === 'ende') { await regelBeenden(r, e.zustand, e.grund, h, am); return { art: 'ende', grund: e.grund }; }
  const { innen } = await import('@/lib/manni/innen');
  const a = await innen('/api/crm/followup', 'POST', {
    aktion: 'anlegen', id: s.followupId, bezug: { art: 'kontakt', id: r.kontaktId }, kontaktId: r.kontaktId, art: 'anruf', text: anrufFollowupText(s), faellig: heute,
    ...(s.uhrzeit ? { uhrzeit: s.uhrzeit } : {}), zustaendig: r.person, quelle: 'zoe',
  }, r.person).catch(() => null);
  if (!a || a.status >= 400 || a.json.ok === false) return { art: 'wartet', grund: 'Follow-up „Anrufen“ ließ sich nicht anlegen — nächster Versuch im nächsten Takt.' };
  await aendereRegeln(x => regelErsetzen(x, r.id, y => (y.zustand !== 'aktiv' ? y : abschliessen(stufeErsetzen(y, s.nr, t => (t.zustand === 'wartet' ? { ...t, zustand: 'erinnert' as const } : t)), am))), h);
  await glocke(r, 'Heute steht ein Anruf an (Follow-up-Regel)');
  await protokolliere(regelBestandName(h), [{ liste: 'regeln', op: 'geaendert', id: r.id, felder: ['stufe-anruf', `stufe-${s.nr}`] }], { art: 'system' }).catch(() => { /* nur Protokoll */ });
  return { art: 'erinnert' };
}

export async function regelStufeAbarbeiten(regelId: string, jetzt = new Date()): Promise<StufenErgebnis> {
  const h = await regelHaushalt();
  const b = await ladeRegeln(h);
  const r = b.regeln.find(x => x.id === regelId);
  if (!r || r.zustand !== 'aktiv') return { art: 'nichts' };
  const am = jetzt.toISOString();
  const heute = localDay(jetzt);

  /** Stufe als Karte vorlegen; `stopp` beendet die Regel (Text/Freigabe unklar, Versand unklar), sonst läuft sie mit der nächsten Stufe weiter. */
  const alsKarte = async (s: RegelStufe, grund: string, stopp: boolean): Promise<StufenErgebnis> => {
    const karteId = await karteZumKlick(r, s, grund);
    let neu: FollowupRegel | null = null;
    await aendereRegeln(x => regelErsetzen(x, r.id, y => {
      if (y.zustand !== 'aktiv') return y;
      const mit = stufeErsetzen(y, s.nr, z => ({ ...z, zustand: 'karte' as const, grund, ...(karteId ? { karteId } : {}) }));
      neu = stopp ? beenden(mit, 'gestoppt', grund, am) : abschliessen(mit, am);
      return neu;
    }), h);
    if (stopp && neu) await followupsAbsagen({ ...(neu as FollowupRegel), stufen: (neu as FollowupRegel).stufen.filter(z => z.nr !== s.nr) });
    await glocke(r, karteId ? 'Ein Follow-up wartet auf deinen Klick (nicht automatisch gesendet)' : 'Ein Follow-up wurde nicht gesendet — bitte ansehen');
    await protokolliere(regelBestandName(h), [{ liste: 'regeln', op: 'geaendert', id: r.id, felder: ['stufe-karte'] }], { art: 'system' }).catch(() => { /* nur Protokoll */ });
    return { art: 'karte', grund };
  };

  // Eine Stufe hängt in „sendet“ (Abbruch mitten im Versand, älter als 10 Minuten): nie von selbst noch einmal.
  const haengt = haengendeStufe(r);
  if (haengt) {
    if (haengt.begonnen && jetzt.getTime() - Date.parse(haengt.begonnen) < 10 * 60_000) return { art: 'wartet', grund: 'Versand läuft' };
    return alsKarte(haengt, GRUND.haengt, true);
  }
  const s = faelligeStufe(r, heute);
  if (!s) return { art: 'nichts' };

  const lage = await stichtagLage(r, b, jetzt, h);
  // Anruf-Stufe (22.12.): nie eine Mail, nie automatisch telefoniert — höchstens das Follow-up „Anrufen“ über die offizielle Route.
  if (istAnruf(s)) return anrufStufe(r, s, anrufEntscheid(r, s, lage), h, heute, am);
  const e = stufenEntscheid(r, s, lage);
  if (e.art === 'warten') return { art: 'wartet', grund: e.grund };
  if (e.art === 'ende') { await regelBeenden(r, e.zustand, e.grund, h, am); return { art: 'ende', grund: e.grund }; }
  if (e.art === 'karte') return alsKarte(s, e.grund, e.grund === GRUND.text || e.grund === GRUND.freigabe);
  if (!vorherigeGesendet(r, s.nr)) return alsKarte(s, GRUND.vorher, false);
  // Sicherheitsprüfung 20.12.: automatisch nur MIT Abmelde-/Widerspruchshinweis (derselbe Link wie im Kampagnen-Motor, lib/datenschutz/abmelden.ts);
  // ohne Link (Adresse der Instanz bzw. Pepper fehlt) kein automatischer Versand — Karte zum Klick, die Regel läuft weiter.
  const { abmeldeLink } = await import('@/lib/datenschutz/abmelden');
  const ab = abmeldeLink(r.an);
  if (!ab) return alsKarte(s, OHNE_ABMELDELINK, false);

  // ── Senden: erst in der Sperre „sendet“ setzen (und die Tagesgrenze zählen) — nur wer das schafft, sendet. ──
  let dran = false;
  await aendereRegeln(x => {
    const y = x.regeln.find(q => q.id === r.id);
    const st = y?.stufen.find(q => q.nr === s.nr);
    // Frisch in der Sperre: Regel noch aktiv (nicht abgebrochen), Stufe wartet noch, Text unverändert, Tagesgrenze frei.
    if (!y || y.zustand !== 'aktiv' || !st || st.zustand !== 'wartet' || st.abdruck !== s.abdruck || st.betreff !== s.betreff || st.text !== s.text) return x;
    const z = x.zaehler?.[y.person];
    const n = z && z.tag === heute ? z.n : 0;
    if (n >= FOLLOWUP_REGEL.jeTag) return x;
    dran = true;
    return { ...regelErsetzen(x, y.id, q => stufeErsetzen(q, s.nr, t => ({ ...t, zustand: 'sendet' as const, begonnen: am }))), zaehler: { ...(x.zaehler ?? {}), [y.person]: { tag: heute, n: n + 1 } } };
  }, h);
  if (!dran) return { art: 'wartet', grund: 'nicht mehr dran' };

  const [{ inboxSenden }, { einmalig }, { karteiFuerPruefung }, { anzeigename }] = await Promise.all([import('@/lib/inbox/senden-server'), import('@/lib/store/anfragen'), import('@/lib/manni/crm-sicht'), import('@/lib/make-one/crm')]);
  let antwort: { status: number; body: Record<string, unknown> } | null = null;
  try {
    const k = (await karteiFuerPruefung()).find(x => x.id === r.kontaktId);
    const name = k ? anzeigename(k).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 120) : '';
    const erg = await einmalig<Record<string, unknown>>('followup-regel', stufenSendeId(r.id, s.nr),
      () => inboxSenden(r.person, { neu: { postfach: r.postfach, betreff: s.betreff }, an: [{ email: r.an, ...(name ? { name } : {}) }], text: mitAbmeldehinweis(s.text, ab.link), uwgBestaetigt: false }, { art: 'zoe', person: r.person }, { automatisch: true, listeAbmelden: { link: ab.link } }),
      undefined, { wer: r.person });
    antwort = { status: erg.status, body: (erg.body ?? {}) as Record<string, unknown> };
  } catch { antwort = null; }
  // Unklar (Ausnahme) oder abgelehnt: nie ein zweiter automatischer Versuch — Karte zum Klick. Unklar beendet die Regel.
  if (!antwort) return alsKarte({ ...s, zustand: 'sendet' }, GRUND.haengt, true);
  if (antwort.status >= 400 || antwort.body.ok !== true) {
    // Abgelehnt = nicht rausgegangen: das Tageskontingent geht zurück (20.12., Gegenprüfung) — wie im Kampagnen-Motor.
    await aendereRegeln(x => {
      const z = x.zaehler?.[r.person];
      return z && z.tag === heute && z.n > 0 ? { ...x, zaehler: { ...(x.zaehler ?? {}), [r.person]: { tag: heute, n: z.n - 1 } } } : x;
    }, h);
    return alsKarte({ ...s, zustand: 'sendet' }, antwort.body.code === 'uwg' ? GRUND.uwg : GRUND.versand, false);
  }

  const messageId = typeof antwort.body.messageId === 'string' ? antwort.body.messageId : undefined;
  const threadId = typeof antwort.body.threadId === 'string' ? antwort.body.threadId : undefined;
  await aendereRegeln(x => regelErsetzen(x, r.id, y => abschliessen(stufeErsetzen(y, s.nr, t => {
    const { begonnen: _b, ...rest } = t;
    return { ...rest, zustand: 'gesendet' as const, gesendetAm: am, ...(messageId ? { messageId } : {}), ...(threadId ? { threadId } : {}) };
  }), am)), h);
  // Nach dem Senden (die Mail ist draußen — scheitert etwas hiervon, wird trotzdem nie ein zweites Mal gesendet):
  // Follow-up im CRM erledigen (die Route schreibt die Aktivität „E-Mail“ am Kontakt, als die Person), Protokolle, Glocke.
  const { innen } = await import('@/lib/manni/innen');
  await innen('/api/crm/followup', 'POST', { aktion: 'erledigen', id: s.followupId, notiz: 'Automatisch gesendet (Follow-up-Regel, Text vorab freigegeben).' }, r.person).catch(() => null);
  await protokolliere(regelBestandName(h), [{ liste: 'regeln', op: 'geaendert', id: r.id, felder: ['stufe-gesendet', `stufe-${s.nr}`] }], { art: 'zoe', person: r.person }).catch(() => { /* nur Protokoll */ });
  await import('@/lib/manni/protokoll').then(p => p.notiere({
    werkzeug: 'followup_regel_vorbereiten', gruppe: 'kontakte', risiko: 'freigabe', eingabe: { regel: r.id, stufe: s.nr, vorschlagId: r.freigabe.karte }, felder: ['automatisch-gesendet', 'freigegeben-von', 'freigegeben-am'],
    ergebnis: `Follow-up Stufe ${s.nr} automatisch gesendet (freigegeben von ${r.freigabe.von} am ${r.freigabe.am.slice(0, 10)}).`, ok: true, quelle: 'stapel', person: r.person, ruecknahme: null,
  })).catch(() => null);
  await glocke(r, 'Ein automatisches Follow-up ist rausgegangen');
  return { art: 'gesendet' };
}

// ── Eingehende Antwort (aus dem Verlauf der Inbox) ──────────────────────────────────────────────────────────────────────────────────

/**
 * Offene Follow-ups dieser Kontakte als „Antwort kam“ markieren (Anlass `antwort` + ein Satz in der Notiz) — nur markieren, nichts löschen oder
 * erledigen. Über `aendereCrm` (Sperre des CRM-Bestands). Liefert die Zahl der markierten.
 */
export async function antwortMarkieren(kontaktIds: readonly string[], am = new Date().toISOString()): Promise<number> {
  if (!kontaktIds.length) return 0;
  const ids = new Set(kontaktIds);
  const { ladeCrm, aendereCrm } = await import('./speicher');
  if (!((await ladeCrm()).followups ?? []).some(f => f.status === 'offen' && !!f.kontaktId && ids.has(f.kontaktId) && f.anlass !== 'antwort')) return 0;
  let n = 0;
  const satz = `Antwort eingegangen am ${localDay(new Date(am))} — bitte ansehen.`;
  await aendereCrm(c => {
    n = 0;
    const followups = (c.followups ?? []).map(f => {
      if (f.status !== 'offen' || !f.kontaktId || !ids.has(f.kontaktId) || f.anlass === 'antwort') return f;
      n++;
      const notiz = `${f.notiz ? `${f.notiz}\n` : ''}${satz}`;
      return { ...f, anlass: 'antwort' as const, ...(notiz.length <= 1000 ? { notiz } : {}), geaendert: am };
    });
    return n ? { ...c, followups } : c;
  }, { art: 'system' });
  return n;
}

/**
 * Eine Antwort dieser Kontakte ist eingegangen (lib/inbox/verlauf.ts schreibt gerade eine Aktivität `antwort`): laufende Regeln an diesen Kontakten
 * enden sofort als „Antwort kam“ (alle folgenden Stufen entfallen), offene Follow-ups werden markiert, die Person bekommt eine Glocke. Wirft nie.
 */
export async function antwortEingegangen(kontaktIds: readonly string[]): Promise<number> {
  try {
    if (!kontaktIds.length) return 0;
    const ids = new Set(kontaktIds);
    const h = await regelHaushalt();
    const am = new Date().toISOString();
    const beendet: FollowupRegel[] = [];
    if ((await ladeRegeln(h)).regeln.some(r => r.zustand === 'aktiv' && ids.has(r.kontaktId))) {
      await aendereRegeln(b => {
        beendet.length = 0;
        const regeln = b.regeln.map(r => {
          // Eine Stufe, die gerade sendet, bleibt unberührt (der Lauf schließt sie selbst ab).
          if (r.zustand !== 'aktiv' || !ids.has(r.kontaktId) || r.stufen.some(s => s.zustand === 'sendet')) return r;
          const neu = beenden(r, 'antwort', GRUND.antwort, am);
          beendet.push(neu);
          return neu;
        });
        return beendet.length ? { ...b, regeln } : b;
      }, h);
    }
    await antwortMarkieren(kontaktIds, am).catch(() => 0);
    for (const r of beendet) {
      await glocke(r, 'Antwort kam — das geplante Follow-up entfällt');
      await protokolliere(regelBestandName(h), [{ liste: 'regeln', op: 'geaendert', id: r.id, felder: ['antwort'] }], { art: 'system' }).catch(() => { /* nur Protokoll */ });
    }
    return beendet.length;
  } catch (e) {
    console.error('[followup-regel] Antwort nicht verarbeitet:', e instanceof Error ? e.message.slice(0, 160) : e);
    return 0;
  }
}

// ── Takt und Morgenlauf ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

let laeuft = false;
let zuletzt = 0;

/** Alle fälligen Stufen abarbeiten (eine nach der anderen). Liefert die Zahlen; wirft nie. Kein Modell. */
export async function regelnAbarbeiten(jetzt = new Date()): Promise<{ gesendet: number; karten: number; beendet: number; wartet: number; erinnert: number }> {
  const z = { gesendet: 0, karten: 0, beendet: 0, wartet: 0, erinnert: 0 };
  const heute = localDay(jetzt);
  let b: RegelBestand;
  // Fail-closed: ist der Bestand nicht lesbar, geschieht nichts.
  try { b = await ladeRegeln(); } catch (e) { console.error('[followup-regel] Bestand nicht lesbar — nichts gesendet:', e instanceof Error ? e.message.slice(0, 160) : e); return z; }
  for (const r of b.regeln) {
    if (r.zustand !== 'aktiv' || (!faelligeStufe(r, heute) && !haengendeStufe(r))) continue;
    try {
      const e = await regelStufeAbarbeiten(r.id, jetzt);
      if (e.art === 'gesendet') z.gesendet++; else if (e.art === 'karte') z.karten++; else if (e.art === 'ende') z.beendet++; else if (e.art === 'wartet') z.wartet++; else if (e.art === 'erinnert') z.erinnert++;
    } catch (e) { console.error('[followup-regel] Stufe nicht abgearbeitet:', e instanceof Error ? e.message.slice(0, 160) : e); }
  }
  // Einmal am Tag: beendete Regeln nach der Nachweisfrist entfernen.
  if (b.aufgeraeumt !== heute) await aendereRegeln(x => (x.aufgeraeumt === heute ? x : { ...regelnNachFrist(x, heute), aufgeraeumt: heute })).catch(() => null);
  return z;
}

/** Aus dem Takt (/api/manni/takt): höchstens alle 5 Minuten, ein Lauf je Prozess, nie blockierend. `sofort` = Morgenlauf bzw. Tests. */
export async function followupRegelnImTakt(jetzt = new Date(), o: { sofort?: boolean } = {}): Promise<void> {
  if (laeuft || (!o.sofort && jetzt.getTime() - zuletzt < 5 * 60_000)) return;
  laeuft = true; zuletzt = jetzt.getTime();
  try { await regelnAbarbeiten(jetzt); } finally { laeuft = false; }
}
/** Nur für Tests. */
export function _taktZuruecksetzen(): void { laeuft = false; zuletzt = 0; }
