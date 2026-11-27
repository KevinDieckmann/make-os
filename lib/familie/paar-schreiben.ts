// ─── Paar-Funktionen „Stufe 1“ — Schreibweg mit Stand (27.11.) ──────────────────────────────────────────────────────────────
// Nur Server (Fingerabdruck über node:crypto). EINE Stelle für Tagesfragen, gute Nachrichten, Stress-Checks und Fairness-Einschätzungen:
// - Änderungen an einem vorhandenen Eintrag nur mit dem Stand aus der letzten Antwort — sonst 409 mit dem aktuellen Eintrag (nie still überschreiben).
// - Texte über der Grenze → 413 (nie gekürzt), unbekannte Werte → 400, fremde Einträge → 403, ausgeschaltete Funktion → 409.
// - Alles oder nichts: ein Fehler wirft `PaarFehler`, die Route speichert dann gar nichts (auch nicht die übrigen Änderungen).
// - Einzige fremde Änderung: „nachgefragt“ an der guten Nachricht der anderen Person (Zeit + Person setzt der Server).
// Die Wertschätzung bleibt im allgemeinen Listenweg (speicher.ts, mit `warum`/„gesehen“).

import { fingerabdruck } from '@/lib/store/fingerabdruck';
import type { ListenOp } from '@/lib/sync';
import { PAAR_LISTEN, type Familie, type PaarFunktion, type PaarListe, type PaarEinstellungen, type Einstellungen } from './typen';
import { paarAn, istUhrzeit, PAAR_IDS } from './paar';
import { frageNachId } from './paar-fragen';

export class PaarFehler extends Error {
  constructor(message: string, public status: 400 | 403 | 409 | 413, public konflikte?: { liste: string; id: string; aktuell: unknown }[]) { super(message); this.name = 'PaarFehler'; }
}

/** Grenzen — darüber 413. */
export const PAAR_GRENZEN = { antwort: 2000, gute: 1000, notiz: 500, warum: 500, liste: 10_000 } as const;

const FUNKTION: Record<PaarListe, PaarFunktion> = { tagesfragen: 'tagesfrage', guteNachrichten: 'gute-nachrichten', stresschecks: 'stress', fairness: 'fairness' };
export const istPaarListe = (l: unknown): l is PaarListe => (PAAR_LISTEN as readonly unknown[]).includes(l);

const ID = /^[A-Za-z0-9_-]{1,60}$/;
type Roh = Record<string, unknown>;

function textFeld(v: unknown, grenze: number, name: string, pflicht: boolean): string | undefined {
  if (v === undefined || v === null || v === '') { if (pflicht) throw new PaarFehler(`${name} fehlt.`, 400); return undefined; }
  if (typeof v !== 'string') throw new PaarFehler(`${name} muss Text sein.`, 400);
  const t = v.trim();
  if (pflicht && !t) throw new PaarFehler(`${name} fehlt.`, 400);
  if (t.length > grenze) throw new PaarFehler(`${name} ist zu lang (höchstens ${grenze} Zeichen) — nicht gespeichert.`, 413);
  return t || undefined;
}
const wahl = <T,>(v: unknown, erlaubt: readonly T[], name: string): T => {
  if (!(erlaubt as readonly unknown[]).includes(v)) throw new PaarFehler(`${name} ist ungültig.`, 400);
  return v as T;
};

/** Säubert die Felder, die die Person an ihrem EIGENEN Eintrag setzen darf (neu oder Änderung). */
function eigeneFelder(liste: PaarListe, roh: Roh, alt: Roh | undefined, heute: string, jetzt: string): Roh {
  const aus: Roh = {};
  if ('archiviertAm' in roh) aus.archiviertAm = roh.archiviertAm ? (typeof alt?.archiviertAm === 'string' ? alt.archiviertAm : jetzt) : undefined;
  if (liste === 'tagesfragen') {
    if (!alt) {
      const datum = roh.datum ?? heute;
      if (datum !== heute) throw new PaarFehler('Die Tagesfrage beantwortest du am selben Tag.', 400);
      const frageId = typeof roh.frageId === 'string' ? roh.frageId : '';
      if (!frageNachId(frageId)) throw new PaarFehler('Diese Frage gibt es nicht.', 400);
      aus.datum = datum; aus.frageId = frageId;
    }
    if (!alt || 'antwort' in roh) aus.antwort = textFeld(roh.antwort, PAAR_GRENZEN.antwort, 'Die Antwort', true);
  }
  if (liste === 'guteNachrichten') {
    if (!alt) aus.datum = heute;
    if (!alt || 'text' in roh) aus.text = textFeld(roh.text, PAAR_GRENZEN.gute, 'Die gute Nachricht', true);
  }
  if (liste === 'stresschecks') {
    if (!alt) aus.datum = heute;
    if (!alt || 'belastung' in roh) aus.belastung = wahl(roh.belastung, [1, 2, 3] as const, 'Die Belastung');
    if (!alt || 'wunsch' in roh) aus.wunsch = wahl(roh.wunsch, ['zuhoeren', 'helfen', 'raum'] as const, 'Der Wunsch');
    if ('notiz' in roh) aus.notiz = textFeld(roh.notiz, PAAR_GRENZEN.notiz, 'Die Notiz', false);
    if ('sichtbarkeit' in roh || !alt) aus.sichtbarkeit = roh.sichtbarkeit === 'nur-ich' ? 'nur-ich' : 'paar';
    if ('rueckmeldung' in roh) {
      if (!alt) throw new PaarFehler('Die Rückmeldung kommt erst später.', 400);
      aus.rueckmeldung = roh.rueckmeldung === null ? undefined : wahl(roh.rueckmeldung, ['ja', 'teils', 'nein'] as const, 'Die Rückmeldung');
      aus.rueckmeldungAm = aus.rueckmeldung ? jetzt : undefined;
    }
  }
  if (liste === 'fairness') {
    if (!alt) {
      const monat = roh.monat ?? heute.slice(0, 7);
      if (monat !== heute.slice(0, 7)) throw new PaarFehler('Die Einschätzung gilt für den laufenden Monat.', 400);
      aus.monat = monat;
    }
    if (!alt || 'wert' in roh) aus.wert = wahl(roh.wert, [1, 2, 3, 4, 5] as const, 'Die Einschätzung');
    if ('notiz' in roh) aus.notiz = textFeld(roh.notiz, PAAR_GRENZEN.notiz, 'Die Notiz', false);
  }
  return aus;
}

const ohneLeere = (o: Roh) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

/**
 * Wendet die Paar-Änderungen an (alles oder nichts). `ops` sind nur die Ops auf PAAR_LISTEN; neue Einträge brauchen keine Stand-Angabe,
 * Änderungen und Löschungen den Stand des Eintrags. Gibt den neuen Bestand und die Kennungen NEUER Einträge zurück (für die Glocke).
 */
export function wendePaarAn(f: Familie, ops: readonly ListenOp[], person: string, heute: string, jetzt: string): { familie: Familie; neu: { liste: PaarListe; id: string }[]; angewandt: number } {
  const e = f.einstellungen?.paar;
  const n = { ...f } as Familie & Record<string, unknown>;
  const neu: { liste: PaarListe; id: string }[] = [];
  const konflikte: { liste: string; id: string; aktuell: unknown }[] = [];
  for (const op of ops) {
    const liste = op.liste;
    if (!istPaarListe(liste)) continue;
    if (!paarAn(e, FUNKTION[liste])) throw new PaarFehler('Diese Paar-Funktion ist ausgeschaltet — unter Rahmen › Paar-Funktionen wieder einschalten.', 409);
    const l = [...((n[liste] as Roh[] | undefined) ?? [])];
    const id = String(op.op === 'delete' ? op.id ?? '' : (op.op === 'teil' ? op.id ?? op.eintrag?.id : op.eintrag?.id) ?? '');
    if (!ID.test(id)) throw new PaarFehler('Kennung fehlt oder ist ungültig.', 400);
    const i = l.findIndex(x => x.id === id);
    const alt = i >= 0 ? l[i] : undefined;
    // Konflikt: der aktuelle Eintrag geht nur an seine Anlegerin zurück (eine fremde Antwort darf über 409 nie vor der eigenen sichtbar werden).
    if (alt && op.stand !== fingerabdruck(alt)) { konflikte.push({ liste, id, aktuell: alt.von === person ? { ...alt, stand: fingerabdruck(alt) } : null }); continue; }
    const roh = (op.op === 'teil' ? op.felder : op.eintrag) ?? {};
    if (op.op === 'delete') {
      if (!alt) continue;
      if (alt.von !== person) throw new PaarFehler('Nur wer den Eintrag angelegt hat, kann ihn löschen.', 403);
      l.splice(i, 1);
    } else if (alt && alt.von !== person) {
      // Einzige fremde Änderung: „nachgefragt“ an einer guten Nachricht der anderen Person.
      const keys = Object.keys(roh).filter(k => k !== 'id');
      if (liste !== 'guteNachrichten' || keys.length !== 1 || keys[0] !== 'nachgefragt' || roh.nachgefragt !== true) throw new PaarFehler('Fremde Einträge ändert nur ihre Anlegerin bzw. ihr Anleger.', 403);
      if (alt.sichtbarkeit === 'nur-ich') throw new PaarFehler('Fremde Einträge ändert nur ihre Anlegerin bzw. ihr Anleger.', 403);
      l[i] = { ...alt, nachgefragtAm: typeof alt.nachgefragtAm === 'string' ? alt.nachgefragtAm : jetzt, nachgefragtVon: typeof alt.nachgefragtVon === 'string' ? alt.nachgefragtVon : person };
    } else if (alt) {
      l[i] = ohneLeere({ ...alt, ...eigeneFelder(liste, roh, alt, heute, jetzt), id, von: alt.von, am: alt.am });
    } else {
      if (op.op === 'teil') throw new PaarFehler('Diesen Eintrag gibt es nicht mehr.', 409);
      if (l.length >= PAAR_GRENZEN.liste) throw new PaarFehler('Die Liste ist voll — bitte Älteres archivieren oder löschen.', 413);
      const felder = eigeneFelder(liste, roh, undefined, heute, jetzt);
      // Eine Antwort je Person und Tag (Tagesfrage) bzw. Monat (Fairness).
      if (liste === 'tagesfragen' && l.some(x => x.von === person && x.datum === felder.datum)) throw new PaarFehler('Du hast heute schon geantwortet — ändere deine Antwort.', 409);
      if (liste === 'fairness' && l.some(x => x.von === person && x.monat === felder.monat)) throw new PaarFehler('Für diesen Monat steht deine Einschätzung schon — ändere sie.', 409);
      l.push(ohneLeere({ ...felder, id, von: person, am: jetzt, sichtbarkeit: liste === 'stresschecks' ? felder.sichtbarkeit : 'paar' }));
      neu.push({ liste, id });
    }
    (n as Record<string, unknown>)[liste] = l;
  }
  if (konflikte.length) throw new PaarFehler('Inzwischen hat sich etwas geändert — bitte neu laden. Nichts gespeichert.', 409, konflikte);
  return { familie: n, neu, angewandt: ops.filter(o => istPaarListe(o.liste)).length };
}

/** Stand je sichtbarem Paar-Eintrag (für die Antwort) — verborgene Antworten bekommen keinen (nichts vom Inhalt nach außen). */
export function paarMitStand(s: Familie): Familie {
  const aus = { ...s } as Familie & Record<string, unknown>;
  for (const l of PAAR_LISTEN) {
    const liste = s[l] as Roh[] | undefined;
    if (liste) (aus as Record<string, unknown>)[l] = liste.map(x => (x.verborgen ? x : { ...x, stand: fingerabdruck(x) }));
  }
  return aus;
}

/**
 * Einstellungen der Paar-Funktionen (`felder.paar`): `aus` (jedes Haushaltsmitglied — eine Einstellung des Haushalts), `erinnerung`
 * (nur die eigene Uhrzeit, `null` = keine), `dateSlot`, `handyfrei` (`null` = keiner). Unbekanntes → 400.
 */
export function setzePaarEinstellungen(e: Einstellungen, roh: unknown, person: string): Einstellungen {
  if (!roh || typeof roh !== 'object') throw new PaarFehler('Paar-Einstellungen fehlen.', 400);
  const r = roh as Roh;
  const alt: PaarEinstellungen = e.paar ?? {};
  const p: PaarEinstellungen = { ...alt };
  if ('aus' in r) {
    if (!Array.isArray(r.aus) || r.aus.some(x => !(PAAR_IDS as readonly unknown[]).includes(x))) throw new PaarFehler('Unbekannte Paar-Funktion.', 400);
    p.aus = Array.from(new Set(r.aus as PaarFunktion[]));
  }
  if ('erinnerung' in r) {
    if (r.erinnerung !== null && !istUhrzeit(r.erinnerung)) throw new PaarFehler('Uhrzeit bitte als HH:MM.', 400);
    const m = { ...(alt.erinnerung ?? {}) };
    if (r.erinnerung === null) delete m[person]; else m[person] = r.erinnerung as string;
    p.erinnerung = m;
  }
  if ('dateSlot' in r) {
    const d = r.dateSlot as Roh | null;
    if (d === null) p.dateSlot = null;
    else if (!d || ![1, 2].includes(d.proMonat as number) || !Number.isInteger(d.wochentag) || (d.wochentag as number) < 0 || (d.wochentag as number) > 6 || !istUhrzeit(d.uhrzeit)) throw new PaarFehler('Date-Slot ungültig.', 400);
    else p.dateSlot = { proMonat: d.proMonat as 1 | 2, wochentag: d.wochentag as number, uhrzeit: d.uhrzeit as string };
  }
  if ('handyfrei' in r) {
    const h = r.handyfrei as Roh | null;
    if (h === null) p.handyfrei = null;
    else if (!h || !istUhrzeit(h.von) || !istUhrzeit(h.bis) || h.von === h.bis) throw new PaarFehler('Handyfreies Fenster ungültig.', 400);
    else p.handyfrei = { von: h.von as string, bis: h.bis as string };
  }
  return { ...e, paar: p };
}
