// ─── Ablauf-Kern: reine Regeln (18.12., Paket F1) — Zustandsübergänge, Grenzen, Sicht je Person. Keine Abhängigkeit außer den Typen. ─────────
// Der Kern kennt keine Fachlogik: eine Art liefert einen `AblaufZug`, hier wird er angewendet (Übergang prüfen, weiterrücken, abschließen).
// Nie still kürzen — über einer Grenze gibt es einen Satz mit Status (413), nichts wird abgeschnitten.

import { tagVon } from '@/lib/zeit';
import {
  ABLAUF_GRENZEN, ABLAUF_ID, type Ablauf, type AblaufAnfang, type AblaufArt, type AblaufBereich, type AblaufSchritt, type AblaufZug, type AblaufZustand,
  type SchrittZustand,
} from './typen';

export type Regel<T> = ({ ok: true } & T) | { ok: false; status: number; fehler: string };
const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });

// ── Übergänge ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Ablauf: `fertig` und `abgebrochen` sind endgültig. */
export const ABLAUF_UEBERGAENGE: Readonly<Record<AblaufZustand, readonly AblaufZustand[]>> = {
  laeuft: ['wartet', 'fertig', 'abgebrochen'],
  wartet: ['laeuft', 'fertig', 'abgebrochen'],
  fertig: [],
  abgebrochen: [],
};
/** Schritt: `fertig` und `uebersprungen` sind endgültig; ein Fehler lässt sich wiederholen, überspringen oder doch erledigen. */
export const SCHRITT_UEBERGAENGE: Readonly<Record<SchrittZustand, readonly SchrittZustand[]>> = {
  offen: ['laeuft', 'uebersprungen'],
  laeuft: ['wartet_ja', 'fertig', 'uebersprungen', 'fehler'],
  wartet_ja: ['laeuft', 'fertig', 'uebersprungen', 'fehler', 'wartet_ja'],
  fehler: ['laeuft', 'fertig', 'uebersprungen', 'wartet_ja', 'fehler'],
  fertig: [],
  uebersprungen: [],
};
export const ablaufUebergangErlaubt = (von: AblaufZustand, nach: AblaufZustand): boolean => ABLAUF_UEBERGAENGE[von].includes(nach);
export const schrittUebergangErlaubt = (von: SchrittZustand, nach: SchrittZustand): boolean => SCHRITT_UEBERGAENGE[von].includes(nach);

/** Läuft der Ablauf noch (zählt an der Grenze, nimmt Züge an)? */
export const istLaufend = (a: Pick<Ablauf, 'zustand'>): boolean => a.zustand === 'laeuft' || a.zustand === 'wartet';
const ENDE: ReadonlySet<SchrittZustand> = new Set(['fertig', 'uebersprungen']);

// ── Grenzen ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** „Höchstens 3 laufende je Person und Bereich“ — `liste` ist der Bestand EINES Bereichs. */
export function startErlaubt(liste: readonly Ablauf[], person: string, art: string): Regel<object> {
  const eigene = liste.filter(a => a.person === person && istLaufend(a));
  if (eigene.some(a => a.art === art)) return nein(409, 'Ein Ablauf dieser Art läuft schon — erst abschließen oder abbrechen, dann neu starten.');
  if (eigene.length >= ABLAUF_GRENZEN.laufendJePerson) {
    return nein(409, `Es laufen schon ${eigene.length} Abläufe in diesem Bereich (höchstens ${ABLAUF_GRENZEN.laufendJePerson}) — erst einen abschließen oder abbrechen.`);
  }
  return { ok: true };
}

/** Der schon laufende Ablauf derselben Art (für die Antwort „läuft schon“) — oder null. */
export const laufendDerArt = (liste: readonly Ablauf[], person: string, art: string): Ablauf | null => liste.find(a => a.person === person && a.art === art && istLaufend(a)) ?? null;

const zeichen = (v: unknown): number => { try { return JSON.stringify(v ?? null).length; } catch { return Infinity; } };

/** Form und Grenzen eines Ablaufs prüfen — über der Grenze ein Satz (413), nichts wird gekürzt. */
export function ablaufPruefen(a: Pick<Ablauf, 'titel' | 'schritte' | 'daten'>): Regel<object> {
  if (!a.titel.trim()) return nein(400, 'Der Ablauf braucht einen Titel.');
  if (a.titel.length > ABLAUF_GRENZEN.titel) return nein(413, `Der Titel ist zu lang (höchstens ${ABLAUF_GRENZEN.titel} Zeichen).`);
  if (!a.schritte.length) return nein(400, 'Der Ablauf hat keinen Schritt.');
  if (a.schritte.length > ABLAUF_GRENZEN.schritte) return nein(413, `Zu viele Schritte (${a.schritte.length}, höchstens ${ABLAUF_GRENZEN.schritte}) — nichts gestartet.`);
  const ids = new Set<string>();
  for (const s of a.schritte) {
    if (!s.id || ids.has(s.id)) return nein(400, 'Jeder Schritt braucht eine eigene Kennung.');
    ids.add(s.id);
    if (!s.titel.trim()) return nein(400, 'Jeder Schritt braucht einen Titel.');
    if (s.titel.length > ABLAUF_GRENZEN.titel) return nein(413, `Ein Schritt-Titel ist zu lang (höchstens ${ABLAUF_GRENZEN.titel} Zeichen).`);
    if ((s.zusatz ?? '').length > ABLAUF_GRENZEN.zusatz) return nein(413, `Ein Schritt-Zusatz ist zu lang (höchstens ${ABLAUF_GRENZEN.zusatz} Zeichen).`);
  }
  if (zeichen(a.daten) > ABLAUF_GRENZEN.datenZeichen) return nein(413, `Die Daten des Ablaufs sind zu groß (höchstens ${ABLAUF_GRENZEN.datenZeichen} Zeichen) — nichts gespeichert.`);
  return { ok: true };
}

// ── Bauen und Anwenden ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Ein neuer Ablauf aus dem Anfang der Art: der erste Schritt läuft, alle anderen sind offen. */
export function neuerAblauf(o: { id: string; art: Pick<AblaufArt, 'art' | 'titel'>; bereich: AblaufBereich; person: string; anfang: AblaufAnfang; jetzt: string }): Regel<{ ablauf: Ablauf }> {
  if (!ABLAUF_ID.test(o.id)) return nein(400, 'Kennung des Ablaufs ungültig.');
  const schritte: AblaufSchritt[] = o.anfang.schritte.map((s, i) => ({ id: s.id, titel: s.titel, ...(s.zusatz ? { zusatz: s.zusatz } : {}), zustand: i === 0 ? 'laeuft' : 'offen', ...(s.ziel ? { ziel: s.ziel } : {}) }));
  const ablauf: Ablauf = { id: o.id, art: o.art.art, bereich: o.bereich, person: o.person, titel: o.anfang.titel ?? o.art.titel, zustand: 'laeuft', schritte, stelle: 0, daten: o.anfang.daten, start: o.jetzt, geaendert: o.jetzt };
  const p = ablaufPruefen(ablauf);
  return p.ok ? { ok: true, ablauf } : p;
}

/** Der aktuelle Schritt — oder null (keiner mehr offen bzw. Ablauf beendet). */
export const aktuellerSchritt = (a: Pick<Ablauf, 'schritte' | 'stelle'>): AblaufSchritt | null => a.schritte[a.stelle] ?? null;

/** Index des nächsten offenen Schritts ab `ab` — sonst `schritte.length`. */
const naechsterOffen = (schritte: readonly AblaufSchritt[], ab: number): number => {
  for (let i = ab; i < schritte.length; i++) if (schritte[i].zustand === 'offen') return i;
  return schritte.length;
};

/**
 * Einen Zug der Art anwenden: Zustand des aktuellen Schritts setzen (Übergang geprüft), bei einem endgültigen Zustand zum nächsten offenen
 * Schritt weiterrücken (er läuft dann), `wartet_ja` hält den Ablauf auf `wartet`; `fertig` schließt ihn (offene Schritte → übersprungen).
 */
export function zugAnwenden(a: Ablauf, zug: AblaufZug, jetzt: string): Regel<{ ablauf: Ablauf }> {
  if (!istLaufend(a)) return nein(409, `Der Ablauf ist ${a.zustand === 'fertig' ? 'abgeschlossen' : 'abgebrochen'} — nichts geändert.`);
  let schritte = a.schritte.map(s => ({ ...s }));
  let stelle = a.stelle;
  let zustand: AblaufZustand = a.zustand;
  const s = schritte[stelle];
  if (zug.schritt) {
    if (!s) return nein(409, 'Kein offener Schritt mehr — der Ablauf wartet nur noch auf den Abschluss.');
    if (!schrittUebergangErlaubt(s.zustand, zug.schritt)) return nein(409, `Der Schritt ist „${s.zustand}“ und kann nicht „${zug.schritt}“ werden.`);
    s.zustand = zug.schritt;
    if (zug.schritt === 'wartet_ja') {
      if (!zug.vorschlagId) return nein(400, 'Ein wartender Schritt braucht die Kennung seiner Karte.');
      s.vorschlagId = zug.vorschlagId;
      zustand = 'wartet';
    } else {
      delete s.vorschlagId;
      zustand = 'laeuft';
    }
    if (ENDE.has(zug.schritt)) {
      stelle = naechsterOffen(schritte, stelle + 1);
      if (schritte[stelle]) schritte[stelle].zustand = 'laeuft';
    }
  }
  if (zug.zusatz !== undefined && s) { if (zug.zusatz) s.zusatz = zug.zusatz; else delete s.zusatz; }
  let ende: string | undefined;
  if (zug.fertig) {
    // Was noch nicht endgültig ist, gilt als übersprungen — außer dem Abschluss-Schritt der Art (`abschlussSchritt`) bzw. dem letzten, gerade laufenden Schritt.
    const letzter = schritte.length - 1;
    schritte = schritte.map((x, i) => {
      const { vorschlagId: _v, ...r } = x;
      if (ENDE.has(x.zustand)) return r;
      const erledigt = zug.abschlussSchritt ? x.id === zug.abschlussSchritt : i === letzter && i === stelle && x.zustand === 'laeuft';
      return { ...r, zustand: erledigt ? 'fertig' as const : 'uebersprungen' as const };
    });
    stelle = schritte.length;
    zustand = 'fertig';
    ende = jetzt;
  }
  const neu: Ablauf = { ...a, schritte, stelle, zustand, daten: zug.daten ?? a.daten, geaendert: jetzt, ...(ende ? { ende } : {}) };
  const p = ablaufPruefen(neu);
  return p.ok ? { ok: true, ablauf: neu } : p;
}

/** Abbrechen: der Ablauf endet, laufende/wartende/offene Schritte gelten als übersprungen; Erledigtes bleibt erledigt. */
export function abbrechen(a: Ablauf, jetzt: string): Regel<{ ablauf: Ablauf }> {
  if (!ablaufUebergangErlaubt(a.zustand, 'abgebrochen')) return nein(409, `Der Ablauf ist schon ${a.zustand === 'fertig' ? 'abgeschlossen' : 'abgebrochen'}.`);
  const schritte = a.schritte.map(s => { const { vorschlagId: _v, ...r } = s; return ENDE.has(s.zustand) ? r : { ...r, zustand: 'uebersprungen' as const }; });
  return { ok: true, ablauf: { ...a, schritte, stelle: schritte.length, zustand: 'abgebrochen', geaendert: jetzt, ende: jetzt } };
}

// ── Sicht ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Die Abläufe EINER Person aus dem Bestand eines Bereichs: laufende (jüngste zuerst) und die zuletzt beendeten (mit der Zahl der weiteren). */
export function sichtDerPerson(liste: readonly Ablauf[], person: string, zeigen: number = ABLAUF_GRENZEN.beendetZeigen): { laufend: Ablauf[]; beendet: Ablauf[]; weitereBeendet: number } {
  const eigene = liste.filter(a => a.person === person);
  const laufend = eigene.filter(istLaufend).sort((x, y) => y.geaendert.localeCompare(x.geaendert));
  const alle = eigene.filter(a => !istLaufend(a)).sort((x, y) => (y.ende ?? y.geaendert).localeCompare(x.ende ?? x.geaendert));
  return { laufend, beendet: alle.slice(0, zeigen), weitereBeendet: Math.max(0, alle.length - zeigen) };
}

/** Ein offener Vorschlag im Freigabe-Stapel, soweit der Ablauf-Kern ihn braucht. */
export interface OffeneKarte { id: string; werkzeug: string; eingabe?: Record<string, unknown> }

/**
 * Wartende Schritte gegen den Stapel abgleichen (rein, nur für die ANZEIGE — gespeichert wird hier nichts):
 *  · steht ein Schritt auf `wartet_ja`, aber seine Karte ist nicht mehr offen (abgelehnt, abgelaufen) → er läuft wieder;
 *  · liegt für den Ablauf eine offene Karte des Werkzeugs `ablauf_weiter` (die Hülle hat den Zug nach fremdem Text in den Stapel gelegt),
 *    zeigt der aktuelle Schritt `wartet_ja` mit ihrer Kennung.
 */
export function mitFreigaben(a: Ablauf, karten: readonly OffeneKarte[], werkzeug = 'ablauf_weiter'): Ablauf {
  if (!istLaufend(a)) return a;
  const s = a.schritte[a.stelle];
  if (!s) return a;
  const offen = new Set(karten.map(k => k.id));
  // Nur Karten zur aktuellen Stelle (Gegenprüfung 18.12., Befund 5): eine Karte mit Gegenprobe `schritt` eines anderen Schritts wartet nicht hier.
  const eigene = karten.find(k => k.werkzeug === werkzeug && k.eingabe?.ablauf === a.id && (typeof k.eingabe?.schritt !== 'string' || k.eingabe.schritt === s.id));
  if (s.zustand === 'wartet_ja' && s.vorschlagId && offen.has(s.vorschlagId)) return a;
  if (eigene) return { ...a, zustand: 'wartet', schritte: a.schritte.map((x, i) => (i === a.stelle ? { ...x, zustand: 'wartet_ja' as const, vorschlagId: eigene.id } : x)) };
  if (s.zustand === 'wartet_ja') {
    return { ...a, zustand: 'laeuft', schritte: a.schritte.map((x, i) => { if (i !== a.stelle) return x; const { vorschlagId: _v, ...r } = x; return { ...r, zustand: 'laeuft' as const }; }) };
  }
  return a;
}

// ── Gegenproben (Gegenprüfung 18.12., Befunde 2–4) ──────────────────────────────────────────────────────────────────────────────

/** Satz, wenn eine Karte bzw. ein Zug zu einem anderen Schritt gehört — nichts wird ausgeführt. */
export const ANDERER_SCHRITT = (gemeint: string, aktuell: string | null): string =>
  `Dieser Zug gehört zu Schritt ${gemeint}, der Ablauf steht inzwischen ${aktuell ? `bei Schritt ${aktuell}` : 'beim Abschluss'} — nichts ausgeführt (sonst träfe er den falschen Eintrag). Bei Bedarf am aktuellen Schritt neu anstoßen.`;

/**
 * Gegenprobe `schritt` (Kennung des Schritts, den Karte bzw. Zug meinen): weicht sie vom aktuellen Schritt ab, 409. Ohne Angabe: keine Prüfung
 * (Altbestand der Karten; die Arten prüfen ihre eigenen Kennungen zusätzlich).
 */
export function schrittGegenprobe(a: Pick<Ablauf, 'schritte' | 'stelle'>, eingabe: Record<string, unknown>): Regel<object> {
  const g = eingabe.schritt;
  if (g === undefined || g === null || g === '') return { ok: true };
  const aktuell = a.schritte[a.stelle]?.id ?? null;
  if (typeof g !== 'string' || g !== aktuell) return nein(409, ANDERER_SCHRITT(String(g).slice(0, 80), aktuell));
  return { ok: true };
}

/** So lange gilt dieselbe Eingabe ohne Gegenprobe als Wiederholung des letzten Zugs. */
export const WIEDERHOLUNG_MS = 15 * 60_000;

/**
 * Wiederholter Zug (Befund 4): kam GENAU diese Eingabe (Fingerabdruck) eben schon und hat an einem früheren Schritt gewirkt, ist die Wiederholung
 * kein neuer Zug für den nächsten Eintrag — 409 mit Satz. Mit Gegenprobe `schritt` (= aktueller Schritt) ist es ausdrücklich gemeint.
 */
export function wiederholterZug(a: Pick<Ablauf, 'schritte' | 'stelle' | 'letzterZug'>, fp: string, eingabe: Record<string, unknown>, jetzt: string): Regel<object> {
  const l = a.letzterZug;
  if (!l || l.fp !== fp || typeof eingabe.schritt === 'string') return { ok: true };
  const aktuell = a.schritte[a.stelle]?.id ?? null;
  if (l.schritt === aktuell) return { ok: true };
  const alter = Date.parse(jetzt) - Date.parse(l.at);
  if (!Number.isFinite(alter) || alter > WIEDERHOLUNG_MS) return { ok: true };
  return nein(409, `Dieser Zug wurde eben schon an Schritt ${l.schritt} ausgeführt — nichts doppelt. Ist er wirklich für den aktuellen Schritt ${aktuell ?? '(Abschluss)'} gemeint, mit schritt="${aktuell ?? ''}" noch einmal.`);
}

/** Lebt die Karte eines wartenden Schritts noch? offen · in_arbeit · freigegeben = ja; abgelehnt · fehlgeschlagen · fehlt = nein; unbekannt = ja (nie auf Verdacht lösen). */
export type KartenZustand = 'lebt' | 'weg' | 'unbekannt';

/**
 * Befund 3: steht der gespeicherte Schritt auf `wartet_ja`, seine Karte ist aber abgelehnt/verfallen/fehlt, läuft er wieder (Karte gelöst) —
 * damit derselbe Zug neu vorgeschlagen bzw. `erledigt` geprüft werden kann. Rein; der Kern schreibt das Ergebnis nur mit dem nächsten Zug fest.
 */
export function wartendLoesen(a: Ablauf, karte: KartenZustand): Ablauf {
  const s = a.schritte[a.stelle];
  if (!s || s.zustand !== 'wartet_ja' || karte !== 'weg') return a;
  return {
    ...a, zustand: 'laeuft',
    schritte: a.schritte.map((x, i) => { if (i !== a.stelle) return x; const { vorschlagId: _v, ...r } = x; return { ...r, zustand: 'laeuft' as const }; }),
  };
}

// ── Fristen, Konto ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Löschfrist: BEENDETE Abläufe, deren Ende vor `grenze` (Tag `JJJJ-MM-TT`) liegt, fallen weg — laufende nie. */
export function nachFrist(liste: readonly Ablauf[], grenze: string): { bleiben: Ablauf[]; weg: number } {
  const bleiben = liste.filter(a => istLaufend(a) || tagVon(a.ende ?? a.geaendert) >= grenze);
  return { bleiben, weg: liste.length - bleiben.length };
}

/** Konto löschen: die Abläufe der Person fallen ganz weg (sah nur sie). */
export function ohnePerson(liste: readonly Ablauf[], person: string): { bleiben: Ablauf[]; weg: number } {
  const bleiben = liste.filter(a => a.person !== person);
  return { bleiben, weg: liste.length - bleiben.length };
}
