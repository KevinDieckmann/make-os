// ─── Raum „Reden“ — Schreibregeln mit Stand (30.11.) ─────────────────────────────────────────────────────────────────────────────────
// Nur Server (Fingerabdruck über node:crypto). EINE Stelle für alle Änderungen am Bestand `paar-reden--<haushalt>`:
//   • Neue Einträge ohne Stand; Änderungen an vorhandenen nur mit dem Stand aus der letzten Antwort → sonst 409.
//   • Texte über der Grenze → 413 (nie gekürzt), Unbekanntes → 400, Fremdes → 403, nicht sichtbar → 404.
//   • Gleiche Macht: Regeln/Redezeit gelten erst mit Zustimmung aller; eine Änderung setzt die Zustimmung auf die ändernde Person zurück.
//   • Runde: nur die beiden Beteiligten; jeder darf jederzeit abbrechen; Schritte nur von der Person, die gerade dran ist.
// Wirft `RedenFehler`; die Route speichert dann nichts.

import { fingerabdruck } from '@/lib/store/fingerabdruck';
import {
  GRENZEN, PAUSE_MINUTEN, MINUTEN_JE_VORGABE, UHR, WANDZEIT, andere, offeneRunde, redenFuerPerson, rundeOffen, pauseAktiv, aufnahmeGilt,
  type PaarReden, type Regel, type Anfrage, type Runde, type Vorschlag, type Schwere,
} from './reden';

export class RedenFehler extends Error {
  constructor(message: string, public status: 400 | 403 | 404 | 409 | 413) { super(message); this.name = 'RedenFehler'; }
}

const ID = /^[A-Za-z0-9_-]{1,80}$/;
export const redenStand = (x: unknown) => fingerabdruck(x as Record<string, unknown>);

function text(v: unknown, grenze: number, name: string): string {
  if (typeof v !== 'string') throw new RedenFehler(`${name} fehlt.`, 400);
  const t = v.normalize('NFC').trim();
  if (!t) throw new RedenFehler(`${name} fehlt.`, 400);
  if (t.length > grenze) throw new RedenFehler(`${name} ist zu lang (höchstens ${grenze} Zeichen) — nicht gespeichert.`, 413);
  return t;
}
const id = (v: unknown) => { if (typeof v !== 'string' || !ID.test(v)) throw new RedenFehler('Kennung fehlt oder ist ungültig.', 400); return v; };
const voll = (l: readonly unknown[], grenze: number = GRENZEN.liste) => { if (l.length >= grenze) throw new RedenFehler('Die Liste ist voll — bitte Älteres löschen.', 413); };
function standPruefen(alt: unknown, roh: Record<string, unknown>) {
  if (roh.stand !== redenStand(alt)) throw new RedenFehler('Inzwischen hat sich etwas geändert — bitte neu laden. Nichts gespeichert.', 409);
}
const schwere = (v: unknown): Schwere => { if (v !== 'leicht' && v !== 'schwer') throw new RedenFehler('Bitte „leicht“ oder „schwer“ wählen.', 400); return v; };

export interface RedenKontext {
  person: string;
  /** Speichernamen der Personen im Haushalt (nicht „nur Business“). */
  personen: readonly string[];
  jetzt: string;
}

/** Was neu ist — für die Glocke (Titel ohne Inhalt). */
export type RedenNeu =
  | { art: 'anfrage'; id: string; an: string }
  | { art: 'antwort'; id: string; an: string }
  | { art: 'pause'; id: string; an: string[] }
  | { art: 'runde'; id: string; an: string }
  | { art: 'regel'; an: string[] }
  | null;

const zeit = (v: unknown, name: string) => { if (typeof v !== 'string' || !WANDZEIT.test(v)) throw new RedenFehler(`${name}: bitte Datum und Uhrzeit wählen.`, 400); return v; };

function runde(g: PaarReden, roh: Record<string, unknown>, person: string): Runde {
  const r = g.runden.find(x => x.id === id(roh.id));
  if (!r || !r.personen.includes(person)) throw new RedenFehler('Diese Runde gibt es nicht (mehr).', 404);
  return r;
}
const ersetze = (g: PaarReden, r: Runde): PaarReden => ({ ...g, runden: g.runden.map(x => (x.id === r.id ? r : x)) });

/** Wendet EINE Änderung an. Gibt den neuen Bestand und — für die Glocke — was neu ist. */
export function redenAnwenden(g: PaarReden, roh: Record<string, unknown>, k: RedenKontext): { reden: PaarReden; neu: RedenNeu } {
  const { person, personen, jetzt } = k;
  if (!personen.includes(person)) throw new RedenFehler('Reden gibt es nur für Personen im Haushalt.', 403);
  const uebrige = personen.filter(p => p !== person);
  switch (roh.aktion) {
    // ── Gesprächsregeln ──
    case 'regel-neu': {
      voll(g.regeln, GRENZEN.regeln);
      const rid = id(roh.id);
      if (g.regeln.some(r => r.id === rid)) return { reden: g, neu: null };
      const r: Regel = { id: rid, text: text(roh.text, GRENZEN.regel, 'Die Regel'), von: person, am: jetzt, zustimmung: [person] };
      return { reden: { ...g, regeln: [...g.regeln, r] }, neu: { art: 'regel', an: uebrige } };
    }
    case 'regel-zustimmen':
    case 'regel-aendern':
    case 'regel-weg': {
      const alt = g.regeln.find(r => r.id === id(roh.id));
      if (!alt) throw new RedenFehler('Diese Regel gibt es nicht (mehr).', 404);
      standPruefen(alt, roh);
      if (roh.aktion === 'regel-weg') return { reden: { ...g, regeln: g.regeln.filter(r => r.id !== alt.id) }, neu: null };
      if (roh.aktion === 'regel-zustimmen') {
        if (alt.zustimmung.includes(person)) return { reden: g, neu: null };
        return { reden: { ...g, regeln: g.regeln.map(r => (r.id === alt.id ? { ...r, zustimmung: [...r.zustimmung, person] } : r)) }, neu: null };
      }
      const t = text(roh.text, GRENZEN.regel, 'Die Regel');
      if (t === alt.text) return { reden: g, neu: null };
      // Eine geänderte Regel braucht wieder die Zustimmung aller — keiner ändert still, was beide vereinbart haben.
      return { reden: { ...g, regeln: g.regeln.map(r => (r.id === alt.id ? { ...r, text: t, zustimmung: [person], geaendertAm: jetzt } : r)) }, neu: { art: 'regel', an: uebrige } };
    }
    // ── Feste Redezeit ──
    case 'redezeit': {
      if (g.redezeit) standPruefen(g.redezeit, roh);
      const tag = Number(roh.tag), minuten = Number(roh.minuten);
      if (!Number.isInteger(tag) || tag < 1 || tag > 7) throw new RedenFehler('Bitte einen Wochentag wählen.', 400);
      if (typeof roh.uhr !== 'string' || !UHR.test(roh.uhr)) throw new RedenFehler('Bitte eine Uhrzeit wählen.', 400);
      if (!Number.isInteger(minuten) || minuten < 15 || minuten > 120) throw new RedenFehler('Die Redezeit dauert 15 bis 120 Minuten.', 400);
      return { reden: { ...g, redezeit: { tag, uhr: roh.uhr, minuten, von: person, am: jetzt, zustimmung: [person] } }, neu: { art: 'regel', an: uebrige } };
    }
    case 'redezeit-zustimmen':
    case 'redezeit-weg': {
      if (!g.redezeit) throw new RedenFehler('Es gibt noch keine Redezeit.', 404);
      standPruefen(g.redezeit, roh);
      if (roh.aktion === 'redezeit-weg') { const { redezeit: _weg, ...rest } = g; void _weg; return { reden: rest, neu: null }; }
      if (g.redezeit.zustimmung.includes(person)) return { reden: g, neu: null };
      return { reden: { ...g, redezeit: { ...g.redezeit, zustimmung: [...g.redezeit.zustimmung, person] } }, neu: null };
    }
    // ── Gesprächs-Anfrage ──
    case 'anfrage-neu': {
      voll(g.anfragen);
      const aid = id(roh.id);
      if (g.anfragen.some(a => a.id === aid)) return { reden: g, neu: null };
      const an = typeof roh.an === 'string' ? roh.an : uebrige[0];
      if (!an || an === person || !personen.includes(an)) throw new RedenFehler('Mit wem möchtest du reden?', 400);
      const a: Anfrage = { id: aid, von: person, an, am: jetzt, thema: text(roh.thema, GRENZEN.thema, 'Das Thema'), schwere: schwere(roh.schwere),
        ...(roh.wann ? { wann: zeit(roh.wann, 'Wunschzeit') } : {}) };
      return { reden: { ...g, anfragen: [...g.anfragen, a] }, neu: { art: 'anfrage', id: aid, an } };
    }
    case 'anfrage-antwort':
    case 'anfrage-erledigt':
    case 'anfrage-weg': {
      const alt = g.anfragen.find(a => a.id === id(roh.id));
      if (!alt || (alt.von !== person && alt.an !== person)) throw new RedenFehler('Diese Anfrage gibt es nicht (mehr).', 404);
      standPruefen(alt, roh);
      if (roh.aktion === 'anfrage-weg') {
        if (alt.von !== person) throw new RedenFehler('Zurückziehen kann nur, wer gefragt hat.', 403);
        return { reden: { ...g, anfragen: g.anfragen.filter(a => a.id !== alt.id) }, neu: null };
      }
      if (roh.aktion === 'anfrage-erledigt') return { reden: { ...g, anfragen: g.anfragen.map(a => (a.id === alt.id ? { ...a, erledigtAm: jetzt } : a)) }, neu: null };
      if (alt.an !== person) throw new RedenFehler('Antworten kann nur, wer gefragt wurde.', 403);
      const art = roh.art;
      if (art !== 'jetzt' && art !== 'zeit' && art !== 'redezeit') throw new RedenFehler('Bitte „jetzt“, eine Zeit oder die Redezeit wählen.', 400);
      const antwort = { art, am: jetzt, ...(art === 'zeit' ? { wann: zeit(roh.wann, 'Zeit') } : {}) } as Anfrage['antwort'];
      return { reden: { ...g, anfragen: g.anfragen.map(a => (a.id === alt.id ? { ...a, antwort } : a)) }, neu: { art: 'antwort', id: alt.id, an: alt.von } };
    }
    // ── Stopp-Knopf ──
    case 'pause-start': {
      voll(g.pausen);
      const pid = id(roh.id);
      if (g.pausen.some(p => p.id === pid)) return { reden: g, neu: null };
      const minuten = Number(roh.minuten);
      if (!PAUSE_MINUTEN.includes(minuten)) throw new RedenFehler('Die Pause dauert 20, 30, 45 oder 60 Minuten.', 400);
      const start = Date.parse(jetzt);
      const zurueck = typeof roh.zurueck === 'string' ? Date.parse(roh.zurueck) : start + minuten * 60_000;
      if (!Number.isFinite(zurueck) || zurueck < start + GRENZEN.pauseMin * 60_000 - 60_000 || zurueck > start + GRENZEN.rueckkehrStunden * 3600_000)
        throw new RedenFehler('Zurück frühestens nach 20 Minuten und spätestens nach 24 Stunden.', 400);
      const offen = offeneRunde(g, person);
      // Laufende eigene Pausen enden mit der neuen (nie zwei gleichzeitig).
      const pausen = g.pausen.map(p => (p.von === person && !p.beendetAm ? { ...p, beendetAm: jetzt } : p));
      // Stopp heißt auch: Maki hört sofort nicht mehr zu (das Gerät hört auf, der Server nimmt nichts mehr an).
      const ohneAufnahme = offen?.aufnahme?.laeuftBei ? ersetze(g, { ...offen, aufnahme: { zustimmung: offen.aufnahme.zustimmung, teile: offen.aufnahme.teile, ...(offen.aufnahme.makiAm ? { makiAm: offen.aufnahme.makiAm } : {}) } }) : g;
      return {
        reden: { ...ohneAufnahme, pausen: [...pausen, { id: pid, von: person, am: jetzt, minuten, zurueck: new Date(zurueck).toISOString(), ...(offen ? { runde: offen.id } : {}) }] },
        neu: { art: 'pause', id: pid, an: uebrige },
      };
    }
    case 'pause-ende': {
      const alt = g.pausen.find(p => p.id === id(roh.id));
      if (!alt) throw new RedenFehler('Diese Pause gibt es nicht (mehr).', 404);
      if (alt.beendetAm) return { reden: g, neu: null };
      return { reden: { ...g, pausen: g.pausen.map(p => (p.id === alt.id ? { ...p, beendetAm: jetzt } : p)) }, neu: null };
    }
    // ── Moderierte Runde ──
    case 'runde-neu': {
      voll(g.runden);
      const rid = id(roh.id);
      if (g.runden.some(r => r.id === rid)) return { reden: g, neu: null };
      if (offeneRunde(g, person)) throw new RedenFehler('Es läuft schon eine Runde — erst beenden oder abbrechen.', 409);
      const an = typeof roh.an === 'string' ? roh.an : uebrige[0];
      if (!an || an === person || !personen.includes(an)) throw new RedenFehler('Mit wem möchtest du reden?', 400);
      const anfrage = typeof roh.anfrage === 'string' ? g.anfragen.find(a => a.id === roh.anfrage && (a.von === person || a.an === person)) : undefined;
      const thema = roh.thema ? text(roh.thema, GRENZEN.thema, 'Das Thema') : anfrage?.thema;
      const mj = roh.minutenJe === undefined ? MINUTEN_JE_VORGABE : Number(roh.minutenJe);
      if (!Number.isInteger(mj) || mj < GRENZEN.minutenJe[0] || mj > GRENZEN.minutenJe[1]) throw new RedenFehler('Redezeit je Beitrag: 2 bis 10 Minuten.', 400);
      const r: Runde = { id: rid, von: person, am: jetzt, personen: [person, an], ...(thema ? { thema } : {}), ...(anfrage ? { anfrage: anfrage.id } : {}),
        bereit: [], phase: 'bereit', minutenJe: mj, mitnehmen: [], vorschlaege: [] };
      return { reden: { ...g, runden: [...g.runden, r] }, neu: { art: 'runde', id: rid, an } };
    }
    case 'runde-bereit': {
      const r = runde(g, roh, person);
      if (r.phase !== 'bereit') throw new RedenFehler('Die Runde läuft schon.', 409);
      if (roh.nurZuZweit !== true) throw new RedenFehler('Bitte bestätigen, dass nur ihr zwei im Raum seid.', 400);
      if (r.bereit.some(b => b.person === person)) return { reden: g, neu: null };
      const bereit = [...r.bereit, { person, am: jetzt }];
      const alle = r.personen.every(p => bereit.some(b => b.person === p));
      // Wer das Thema mitbringt, beginnt (die anfragende Person bzw. wer die Runde gestartet hat).
      const erster = (r.anfrage && g.anfragen.find(a => a.id === r.anfrage)?.von) || r.von;
      return { reden: ersetze(g, { ...r, bereit, ...(alle ? { phase: 'laeuft' as const, zug: { sprecher: r.personen.includes(erster) ? erster : r.von, schritt: 'sprechen' as const, seit: jetzt, runde: 1 } } : {}) }), neu: null };
    }
    case 'runde-schritt': {
      const r = runde(g, roh, person);
      standPruefen(r, roh);
      if (r.phase !== 'laeuft' || !r.zug) throw new RedenFehler('Die Runde läuft gerade nicht.', 409);
      const { sprecher, schritt } = r.zug;
      const zuhoerer = andere(r, sprecher);
      const was = roh.schritt;
      if (was === 'abschluss') return { reden: ersetze(g, { ...r, phase: 'abschluss', zug: undefined }), neu: null };
      if (schritt === 'sprechen') {
        // Sprecher ist fertig („Ich bin fertig“) — jetzt fasst der Zuhörer zusammen.
        if (was !== 'zusammenfassen' || person !== sprecher) throw new RedenFehler('Gerade ist die andere Person dran.', 403);
        return { reden: ersetze(g, { ...r, zug: { ...r.zug, schritt: 'zusammenfassen', seit: jetzt } }), neu: null };
      }
      // Zusammenfassen: der Sprecher bestätigt („passt“ → Wechsel) oder bittet um ein zweites Mal („nochmal“ → bleibt beim Zuhörer).
      if (person !== sprecher) throw new RedenFehler('Ob es passt, sagt die Person, die gesprochen hat.', 403);
      if (was === 'nochmal') return { reden: ersetze(g, { ...r, zug: { ...r.zug, seit: jetzt } }), neu: null };
      if (was !== 'passt') throw new RedenFehler('Unbekannter Schritt.', 400);
      return { reden: ersetze(g, { ...r, zug: { sprecher: zuhoerer, schritt: 'sprechen', seit: jetzt, runde: r.zug.runde + 1 } }), neu: null };
    }
    case 'runde-mitnehmen': {
      const r = runde(g, roh, person);
      if (r.phase !== 'abschluss') throw new RedenFehler('Das kommt am Ende der Runde.', 409);
      const t = text(roh.text, GRENZEN.mitnehmen, 'Dein Satz');
      const mitnehmen = [...r.mitnehmen.filter(m => m.person !== person), { person, text: t, am: jetzt }];
      return { reden: ersetze(g, { ...r, mitnehmen }), neu: null };
    }
    case 'runde-vorschlag': {
      const r = runde(g, roh, person);
      if (r.phase !== 'abschluss') throw new RedenFehler('Vereinbarungen kommen am Ende der Runde.', 409);
      voll(r.vorschlaege, 50);
      const vid = id(roh.vid);
      if (r.vorschlaege.some(v => v.id === vid)) return { reden: g, neu: null };
      const art = roh.art ?? 'vereinbarung';
      if (art !== 'vereinbarung' && art !== 'nachfrage' && art !== 'wertschaetzung') throw new RedenFehler('Unbekannte Art.', 400);
      const v: Vorschlag = { id: vid, art, text: text(roh.text, GRENZEN.vorschlag, 'Die Vereinbarung'), von: person, am: jetzt, freigabe: [person] };
      return { reden: ersetze(g, { ...r, vorschlaege: [...r.vorschlaege, v] }), neu: null };
    }
    case 'runde-freigeben':
    case 'runde-verwerfen': {
      const r = runde(g, roh, person);
      const v = r.vorschlaege.find(x => x.id === id(roh.vid));
      if (!v) throw new RedenFehler('Diesen Vorschlag gibt es nicht (mehr).', 404);
      if (roh.aktion === 'runde-verwerfen') {
        // Verworfen ist verworfen — von jeder Person, ohne Begründung (gleiche Macht).
        return { reden: ersetze(g, { ...r, vorschlaege: r.vorschlaege.map(x => (x.id === v.id ? { ...x, verworfenAm: jetzt } : x)) }), neu: null };
      }
      if (v.verworfenAm || v.freigabe.includes(person)) return { reden: g, neu: null };
      const freigabe = [...v.freigabe, person];
      const n = ersetze(g, { ...r, vorschlaege: r.vorschlaege.map(x => (x.id === v.id ? { ...x, freigabe } : x)) });
      // Beide haben freigegeben → wird eine Vereinbarung (nur Vereinbarungen; Nachfragen/Wertschätzung bleiben in der Runde sichtbar).
      if (v.art === 'vereinbarung' && r.personen.every(p => freigabe.includes(p)) && !g.vereinbarungen.some(x => x.id === `vb-${v.id}`)) {
        voll(g.vereinbarungen);
        return { reden: { ...n, vereinbarungen: [...n.vereinbarungen, { id: `vb-${v.id}`, text: v.text, von: v.von, am: jetzt, runde: r.id, freigabe }] }, neu: null };
      }
      return { reden: n, neu: null };
    }
    // ── „Maki hört zu“ (R3): Zustimmung je Runde und Person, nur auf dem eigenen Gerät; zurückziehen geht jederzeit ──
    case 'runde-aufnahme': {
      const r = runde(g, roh, person);
      if (!rundeOffen(r)) throw new RedenFehler('Die Runde ist schon vorbei.', 409);
      const alt = r.aufnahme ?? { zustimmung: [], teile: 0 };
      if (roh.ja === true) {
        if (alt.zustimmung.includes(person)) return { reden: g, neu: null };
        return { reden: ersetze(g, { ...r, aufnahme: { ...alt, zustimmung: [...alt.zustimmung, person] } }), neu: null };
      }
      // Zurückgezogen: Aufnahme stoppt, die Abschrift löscht die Route im selben Zug (aufnahmeGilt ist dann falsch).
      return { reden: ersetze(g, { ...r, aufnahme: { zustimmung: alt.zustimmung.filter(p => p !== person), teile: 0 } }), neu: null };
    }
    case 'runde-aufnahme-start':
    case 'runde-aufnahme-stop': {
      const r = runde(g, roh, person);
      if (roh.aktion === 'runde-aufnahme-stop') {
        if (!r.aufnahme?.laeuftBei) return { reden: g, neu: null };
        const { laeuftBei: _weg, ...rest } = r.aufnahme;
        return { reden: ersetze(g, { ...r, aufnahme: rest }), neu: null };
      }
      if (!aufnahmeGilt(r)) throw new RedenFehler('Maki hört nur zu, wenn ihr beide auf eurem Gerät zugestimmt habt.', 409);
      if (r.phase !== 'laeuft') throw new RedenFehler('Aufgenommen wird nur, während die Runde läuft.', 409);
      if (pauseAktiv(g.pausen, jetzt)) throw new RedenFehler('Gerade ist Pause — da hört Maki nicht zu.', 409);
      if (r.aufnahme!.laeuftBei && r.aufnahme!.laeuftBei !== person) throw new RedenFehler('Es nimmt schon ein anderes Gerät auf.', 409);
      return { reden: ersetze(g, { ...r, aufnahme: { ...r.aufnahme!, laeuftBei: person } }), neu: null };
    }
    case 'runde-ende':
    case 'runde-abbrechen': {
      const r = runde(g, roh, person);
      if (!rundeOffen(r)) return { reden: g, neu: null };
      const phase = roh.aktion === 'runde-ende' ? 'fertig' as const : 'abgebrochen' as const;
      // Eine Anfrage, über die die Runde ging, ist mit dem Ende besprochen.
      const anfragen = phase === 'fertig' && r.anfrage ? g.anfragen.map(a => (a.id === r.anfrage && !a.erledigtAm ? { ...a, erledigtAm: jetzt } : a)) : g.anfragen;
      return { reden: { ...ersetze(g, { ...r, phase, zug: undefined, endeAm: jetzt }), anfragen }, neu: null };
    }
    // ── Vereinbarungen von Hand ──
    case 'vereinbarung-neu': {
      voll(g.vereinbarungen);
      const vid = id(roh.id);
      if (g.vereinbarungen.some(v => v.id === vid)) return { reden: g, neu: null };
      return { reden: { ...g, vereinbarungen: [...g.vereinbarungen, { id: vid, text: text(roh.text, GRENZEN.vereinbarung, 'Die Vereinbarung'), von: person, am: jetzt, freigabe: [person] }] }, neu: { art: 'regel', an: uebrige } };
    }
    case 'vereinbarung-zustimmen':
    case 'vereinbarung-weg': {
      const alt = g.vereinbarungen.find(v => v.id === id(roh.id));
      if (!alt) throw new RedenFehler('Diese Vereinbarung gibt es nicht (mehr).', 404);
      standPruefen(alt, roh);
      if (roh.aktion === 'vereinbarung-weg') return { reden: { ...g, vereinbarungen: g.vereinbarungen.filter(v => v.id !== alt.id) }, neu: null };
      if (alt.freigabe.includes(person)) return { reden: g, neu: null };
      return { reden: { ...g, vereinbarungen: g.vereinbarungen.map(v => (v.id === alt.id ? { ...v, freigabe: [...v.freigabe, person] } : v)) }, neu: null };
    }
    default:
      throw new RedenFehler('Unbekannte Aktion.', 400);
  }
}

/** Antwort-Form: die Sicht der Person, jeder Eintrag mit Stand. */
export function redenMitStand(g: PaarReden, person: string, personen: readonly string[]) {
  const s = redenFuerPerson(g, person, personen);
  return {
    regeln: s.regeln.map(r => ({ ...r, stand: redenStand(r) })),
    redezeit: s.redezeit ? { ...s.redezeit, stand: redenStand(s.redezeit) } : null,
    anfragen: s.anfragen.map(a => ({ ...a, stand: redenStand(a) })),
    pausen: s.pausen.slice(-20).map(p => ({ ...p, stand: redenStand(p) })),
    // Abgeschlossene Runden nur kurz (letzte 10, ohne Mitschrift — es gibt keine): kein Archiv zum Nachschlagen.
    runden: s.runden.slice(-10).map(r => ({ ...r, stand: redenStand(r) })),
    vereinbarungen: s.vereinbarungen.map(v => ({ ...v, stand: redenStand(v) })),
  };
}
