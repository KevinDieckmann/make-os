// ─── Gespräche zu zweit — Schreibregeln mit Stand (29.11.) ──────────────────────────────────────────────────────────────────────────
// Nur Server (Fingerabdruck über node:crypto). EINE Stelle für alle Änderungen am Bestand `paar-gespraeche--<haushalt>`:
//   • Neue Einträge ohne Stand; jede Änderung/Löschung eines vorhandenen Eintrags nur mit dem Stand aus der letzten Antwort → sonst 409
//     (der aktuelle Eintrag geht nur an seine Anlegerin zurück).
//   • Texte über der Grenze → 413 (nie gekürzt), Unbekanntes → 400, Fremdes → 403.
//   • „Erst nach dir“: eine Reaktion auf eine Tagesfrage-Antwort nur, wenn die Antwort für die Person aufgedeckt ist (`paarFuerPerson`).
//   • „Nur ich“: fremde ungeteilte Phasen/Reflexionen gibt es für die Person nicht (404 wie unbekannt).
// Wirft `GespraechFehler`; die Route speichert dann nichts.

import { fingerabdruck } from '@/lib/store/fingerabdruck';
import type { Familie, TagesAntwort } from './typen';
import { frageNachId, type TagesFrage } from './paar-fragen';
import {
  GRENZEN, TIEFE_VORGABE, istAnstoss, ebene4Offen, frageWechseln, tertialVon, gespraecheFuerPerson,
  type PaarGespraeche, type Reaktion, type Stressphase, type Reflexion, type Wochengespraech,
} from './gespraeche';

export class GespraechFehler extends Error {
  constructor(message: string, public status: 400 | 403 | 404 | 409 | 413, public aktuell?: unknown) { super(message); this.name = 'GespraechFehler'; }
}

const ID = /^[A-Za-z0-9_-]{1,80}$/;
const stand = (x: unknown) => fingerabdruck(x as Record<string, unknown>);

function text(v: unknown, grenze: number, name: string, pflicht: boolean): string | undefined {
  if (v === undefined || v === null || v === '') { if (pflicht) throw new GespraechFehler(`${name} fehlt.`, 400); return undefined; }
  if (typeof v !== 'string') throw new GespraechFehler(`${name} muss Text sein.`, 400);
  const t = v.normalize('NFC').trim();
  if (pflicht && !t) throw new GespraechFehler(`${name} fehlt.`, 400);
  if (t.length > grenze) throw new GespraechFehler(`${name} ist zu lang (höchstens ${grenze} Zeichen) — nicht gespeichert.`, 413);
  return t || undefined;
}
const id = (v: unknown) => { if (typeof v !== 'string' || !ID.test(v)) throw new GespraechFehler('Kennung fehlt oder ist ungültig.', 400); return v; };
const voll = (l: readonly unknown[]) => { if (l.length >= GRENZEN.liste) throw new GespraechFehler('Die Liste ist voll — bitte Älteres löschen.', 413); };

/** Stand prüfen: veraltet → 409, der aktuelle Eintrag nur für die Anlegerin. */
function standPruefen(alt: { von?: string }, roh: Record<string, unknown>, person: string) {
  if (roh.stand !== stand(alt)) throw new GespraechFehler('Inzwischen hat sich etwas geändert — bitte neu laden. Nichts gespeichert.', 409, alt.von === person ? { ...alt, stand: stand(alt) } : null);
}

export interface SchreibKontext {
  person: string;
  /** Speichernamen der Personen im Haushalt. */
  personen: readonly string[];
  heute: string; jetzt: string;
  /** Die Familie in der SICHT der Person (familieFuerPerson + paarFuerPerson) — für Antwort-Schritte. */
  sicht: Familie;
  /** Alle Antworten auf Tagesfragen (roh, nur Datum/Kennung) — für „heute schon beantwortet?“ und die Rotation. */
  antworten: readonly Pick<TagesAntwort, 'datum' | 'frageId'>[];
  /** Die Frage, die gerade für heute gilt (vom Server gerechnet). */
  frage: TagesFrage;
  stress: boolean;
}

export type Neu = { art: 'reaktion'; id: string; an: string } | { art: 'stress'; id: string } | null;

/** Wendet EINE Änderung an. Gibt den neuen Bestand und — für die Glocke — was neu ist. */
export function gespraechAnwenden(g: PaarGespraeche, roh: Record<string, unknown>, k: SchreibKontext): { gespraeche: PaarGespraeche; neu: Neu } {
  const { person, heute, jetzt } = k;
  const n: PaarGespraeche = { ...g };
  switch (roh.aktion) {
    // ── 1. Antwort-Schritt ──
    case 'reaktion': {
      const rid = id(roh.id);
      const alt = g.reaktionen.find(r => r.id === rid);
      if (alt) {
        if (alt.von !== person) throw new GespraechFehler('Diese Antwort hat jemand anderes geschrieben.', 403);
        standPruefen(alt, roh, person);
        const t = text(roh.text, GRENZEN.reaktion, 'Deine Antwort', true)!;
        n.reaktionen = g.reaktionen.map(r => (r.id === rid ? { ...r, text: t, geaendertAm: jetzt } : r));
        return { gespraeche: n, neu: null };
      }
      const b = (roh.bezug ?? {}) as Record<string, unknown>;
      if (!istAnstoss(roh.anstoss)) throw new GespraechFehler('Bitte einen der drei Anstöße wählen.', 400);
      const bid = id(b.id);
      let an: string;
      if (b.art === 'tagesfrage') {
        const a = (k.sicht.tagesfragen ?? []).find(x => x.id === bid) as (TagesAntwort & { verborgen?: boolean }) | undefined;
        // „Erst nach dir“: nur eine aufgedeckte Antwort einer anderen Person (die Sicht trägt verborgene ohne Text).
        if (!a || a.verborgen || a.von === person) throw new GespraechFehler('Auf diese Antwort kannst du erst nach deiner eigenen eingehen.', 403);
        an = a.von;
      } else if (b.art === 'gute') {
        const gn = (k.sicht.guteNachrichten ?? []).find(x => x.id === bid);
        if (!gn || gn.von === person || gn.sichtbarkeit === 'nur-ich' || gn.archiviertAm) throw new GespraechFehler('Diese gute Nachricht gibt es nicht (mehr).', 404);
        an = gn.von;
      } else throw new GespraechFehler('Unbekannter Bezug.', 400);
      if (!k.personen.includes(an)) throw new GespraechFehler('Diese Person gehört nicht zum Haushalt.', 403);
      if (g.reaktionen.some(r => r.von === person && r.bezug.art === b.art && r.bezug.id === bid)) throw new GespraechFehler('Du hast darauf schon geantwortet — ändere deine Antwort.', 409);
      voll(g.reaktionen);
      const r: Reaktion = { id: rid, von: person, an, am: jetzt, bezug: { art: b.art as 'tagesfrage' | 'gute', id: bid }, anstoss: roh.anstoss, text: text(roh.text, GRENZEN.reaktion, 'Deine Antwort', true)! };
      n.reaktionen = [...g.reaktionen, r];
      return { gespraeche: n, neu: { art: 'reaktion', id: rid, an } };
    }
    case 'reaktion-weg': {
      const alt = g.reaktionen.find(r => r.id === roh.id);
      if (!alt || (alt.von !== person && alt.an !== person)) throw new GespraechFehler('Diese Antwort gibt es nicht.', 404);
      if (alt.von !== person) throw new GespraechFehler('Nur wer die Antwort schrieb, kann sie löschen.', 403);
      standPruefen(alt, roh, person);
      n.reaktionen = g.reaktionen.filter(r => r.id !== alt.id);
      return { gespraeche: n, neu: null };
    }
    case 'reaktion-gesehen': {
      const alt = g.reaktionen.find(r => r.id === roh.id);
      if (!alt || alt.an !== person) throw new GespraechFehler('Diese Antwort gibt es nicht.', 404);
      if (!alt.gesehenAm) n.reaktionen = g.reaktionen.map(r => (r.id === alt.id ? { ...r, gesehenAm: jetzt } : r));
      return { gespraeche: n, neu: null };
    }
    // ── 2. Tiefe ──
    case 'tiefe': {
      const t = g.tiefe ?? TIEFE_VORGABE;
      if (g.tiefe && roh.stand !== stand(g.tiefe)) throw new GespraechFehler('Inzwischen hat sich etwas geändert — bitte neu laden. Nichts gespeichert.', 409, { ...g.tiefe, stand: stand(g.tiefe) });
      const neu = { ...t, ebene4: [...t.ebene4] };
      if ('hoechste' in roh) {
        if (![1, 2, 3].includes(roh.hoechste as number)) throw new GespraechFehler('Tiefe bitte 1, 2 oder 3.', 400);
        neu.hoechste = roh.hoechste as 1 | 2 | 3;
      }
      // Ebene 4 lädt jede Person nur für sich ein (oder nimmt die Einladung zurück).
      if ('ebene4' in roh) {
        if (typeof roh.ebene4 !== 'boolean') throw new GespraechFehler('Einladung bitte ja oder nein.', 400);
        neu.ebene4 = roh.ebene4 ? Array.from(new Set([...neu.ebene4, person])) : neu.ebene4.filter(p => p !== person);
      }
      n.tiefe = neu;
      return { gespraeche: n, neu: null };
    }
    case 'frage-weiter':
    case 'frage-tiefe': {
      // Der Stand ist die Kennung der Frage, die die Person gerade sieht — doppelt tippen überspringt nicht zweimal.
      if (roh.statt !== k.frage.id) throw new GespraechFehler('Die Frage hat sich inzwischen geändert — bitte neu laden.', 409);
      if (k.antworten.some(a => a.datum === heute)) throw new GespraechFehler('Heute hat schon jemand geantwortet — die Frage bleibt, damit ihr beide dieselbe habt.', 409);
      let ebene = k.frage.tiefe;
      if (roh.aktion === 'frage-tiefe') {
        if (![1, 2, 3, 4].includes(roh.tiefe as number)) throw new GespraechFehler('Tiefe bitte 1 bis 4.', 400);
        ebene = roh.tiefe as TagesFrage['tiefe'];
        if (ebene === 4 && !ebene4Offen(g.tiefe, k.personen)) throw new GespraechFehler('Grundsätzliche Fragen gibt es erst, wenn ihr beide sie eingeladen habt.', 409);
      }
      const f = frageWechseln(g, k.antworten, k.stress, heute, k.frage, ebene);
      voll(g.wahlen);
      n.wahlen = [...g.wahlen, { datum: heute, frageId: f.id, von: person, am: jetzt, grund: roh.aktion === 'frage-weiter' ? 'weiter' : 'tiefe' }];
      return { gespraeche: n, neu: null };
    }
    // ── 4. Stressmodus ──
    case 'stress-an': {
      const pid = id(roh.id);
      if (g.stressphasen.some(p => p.id === pid)) throw new GespraechFehler('Diese Phase gibt es schon.', 409);
      const tage = roh.tage;
      if (!Number.isInteger(tage) || (tage as number) < 1 || (tage as number) > GRENZEN.stressTage) throw new GespraechFehler(`Bitte 1 bis ${GRENZEN.stressTage} Tage.`, 400);
      if (g.stressphasen.some(p => p.von === person && !p.beendetAm && p.bis >= heute)) throw new GespraechFehler('Du hast schon eine laufende Phase — beende sie oder lass sie auslaufen.', 409);
      voll(g.stressphasen);
      const d = new Date(`${heute}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + (tage as number) - 1);
      const p: Stressphase = { id: pid, von: person, am: jetzt, ab: heute, bis: d.toISOString().slice(0, 10), sichtbarkeit: roh.sichtbarkeit === 'nur-ich' ? 'nur-ich' : 'paar' };
      n.stressphasen = [...g.stressphasen, p];
      return { gespraeche: n, neu: p.sichtbarkeit === 'paar' ? { art: 'stress', id: pid } : null };
    }
    case 'stress-aus': {
      const alt = g.stressphasen.find(p => p.id === roh.id && (p.von === person || p.sichtbarkeit === 'paar'));
      if (!alt) throw new GespraechFehler('Diese Phase gibt es nicht.', 404);
      if (alt.von !== person) throw new GespraechFehler('Eine Phase beendet nur, wer sie angelegt hat.', 403);
      standPruefen(alt, roh, person);
      n.stressphasen = g.stressphasen.map(p => (p.id === alt.id ? { ...p, beendetAm: p.beendetAm ?? jetzt } : p));
      return { gespraeche: n, neu: null };
    }
    // ── 3. Wochengespräch ──
    case 'woche-fortschritt':
    case 'woche-vorhaben': {
      const woche = String(roh.woche ?? '');
      if (!/^\d{4}-W\d{2}$/.test(woche)) throw new GespraechFehler('Woche ungültig.', 400);
      const fragen = Array.isArray(roh.fragen) ? (roh.fragen as unknown[]).filter((x): x is string => typeof x === 'string' && !!frageNachId(x)).slice(0, 3) : [];
      const da = g.wochen.find(w => w.woche === woche);
      if (!da && (fragen.length !== 3 || typeof roh.datum !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(roh.datum))) throw new GespraechFehler('Bitte neu laden — die Vorbereitung fehlt.', 409);
      if (!da) voll(g.wochen);
      // Die Fragen der Woche frieren beim ersten Eintrag ein (beide sehen danach dieselben).
      const w: Wochengespraech = da ?? { woche, datum: roh.datum as string, fragen, eintraege: [] };
      let neuW: Wochengespraech;
      if (roh.aktion === 'woche-fortschritt') {
        const t = text(roh.fortschritt, GRENZEN.fortschritt, 'Dein Fortschritt', false);
        const rest = w.eintraege.filter(e => e.person !== person);
        neuW = { ...w, eintraege: t ? [...rest, { person, am: jetzt, fortschritt: t }] : rest };
      } else {
        // Gemeinsames Feld: nur mit dem Stand der Woche (beide können es setzen; nie still überschreiben).
        if (da && roh.stand !== stand(da)) throw new GespraechFehler('Inzwischen hat sich etwas geändert — bitte neu laden. Nichts gespeichert.', 409, { ...da, stand: stand(da) });
        const t = text(roh.text, GRENZEN.vorhaben, 'Die Sache für nächste Woche', false);
        const { vorhaben: _v, ...ohne } = w;
        neuW = t ? { ...ohne, vorhaben: { text: t, von: person, am: jetzt } } : ohne;
      }
      n.wochen = da ? g.wochen.map(x => (x.woche === woche ? neuW : x)) : [...g.wochen, neuW].sort((a, b) => a.woche.localeCompare(b.woche));
      return { gespraeche: n, neu: null };
    }
    // ── 7. Konflikt-Reflexion ──
    case 'reflexion': {
      const rid = id(roh.id);
      const alt = g.reflexionen.find(r => r.id === rid);
      if (alt) {
        if (alt.von !== person) throw new GespraechFehler(alt.geteilt ? 'Eine Reflexion ändert nur, wer sie schrieb.' : 'Diese Reflexion gibt es nicht.', alt.geteilt ? 403 : 404);
        standPruefen(alt, roh, person);
        const t = 'text' in roh ? text(roh.text, GRENZEN.reflexion, 'Die Reflexion', true)! : alt.text;
        const geteilt = 'geteilt' in roh ? roh.geteilt === true : alt.geteilt;
        const r: Reflexion = { ...alt, text: t, geteilt, geaendertAm: jetzt };
        if (geteilt && !alt.geteiltAm) r.geteiltAm = jetzt;
        if (!geteilt) delete r.geteiltAm;
        n.reflexionen = g.reflexionen.map(x => (x.id === rid ? r : x));
        return { gespraeche: n, neu: null };
      }
      const tertial = tertialVon(heute);
      if (g.reflexionen.some(r => r.von === person && r.tertial === tertial)) throw new GespraechFehler('Für dieses Drittel des Jahres steht deine Reflexion schon — ändere sie.', 409);
      voll(g.reflexionen);
      const geteilt = roh.geteilt === true;
      const r: Reflexion = { id: rid, von: person, am: jetzt, tertial, text: text(roh.text, GRENZEN.reflexion, 'Die Reflexion', true)!, geteilt, ...(geteilt ? { geteiltAm: jetzt } : {}) };
      n.reflexionen = [...g.reflexionen, r];
      return { gespraeche: n, neu: null };
    }
    case 'reflexion-weg': {
      const alt = g.reflexionen.find(r => r.id === roh.id && (r.von === person || r.geteilt));
      if (!alt) throw new GespraechFehler('Diese Reflexion gibt es nicht.', 404);
      if (alt.von !== person) throw new GespraechFehler('Eine Reflexion löscht nur, wer sie schrieb.', 403);
      standPruefen(alt, roh, person);
      n.reflexionen = g.reflexionen.filter(r => r.id !== alt.id);
      return { gespraeche: n, neu: null };
    }
    default:
      throw new GespraechFehler('Unbekannte Aktion.', 400);
  }
}

/** Die Sicht mit Stand je Eintrag (für die nächste Änderung) — Reaktionen, Phasen, Wochen, Reflexionen, Tiefe. */
export function gespraecheMitStand(g: PaarGespraeche, person: string) {
  const s = gespraecheFuerPerson(g, person);
  const tiefe = s.tiefe ?? TIEFE_VORGABE;
  return {
    reaktionen: s.reaktionen.map(r => ({ ...r, stand: stand(r) })),
    tiefe: { ...tiefe, stand: s.tiefe ? stand(s.tiefe) : null },
    stressphasen: s.stressphasen.map(p => ({ ...p, stand: stand(p) })),
    wochen: s.wochen.map(w => ({ ...w, stand: stand(w) })),
    reflexionen: s.reflexionen.map(r => ({ ...r, stand: stand(r) })),
  };
}
