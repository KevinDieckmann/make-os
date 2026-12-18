// ─── Ablauf-Art „Prozess vorbereiten“ (18.12., Vision Control, Paket A4) — Bereich Business ────────────────────────────────────────────────
// Ein VORHANDENER Prozess der Werkstatt (`lib/prozesse`, pz-…) wird als Ablauf mit seinen Schritten angelegt — jeder Schritt in der Schritt-Leiste sichtbar,
// damit die Person ihn mit Manni Schritt für Schritt durchgeht und vorbereitet; am Ende der Start (von Hand).
//   starten (Ablauf)  `prozess` Pflicht. Gelesen wird die jüngste veröffentlichte Version (sonst der Entwurf) über GET /api/prozesse/werkstatt wie ein Klick;
//                     die Reihenfolge kommt aus `alleSchritte` (lib/prozesse/fluss.ts). In `daten` stehen nur Prozess-Kennung, Version, Knoten-Kennungen und
//                     Formen — Schritt-Titel entstehen beim Lesen (`anzeige`/`lage`, eigene Bezeichnungen der Werkstatt). Mehr als die Grenze → 413, nie gekürzt.
//   erledigt          Schritt vorbereitet (geht nur in Manni/Schritt-Leiste — der Prozess selbst ändert sich nicht).
//   ergebnis          Schritt vorbereitet mit kurzer eigener Notiz (`notiz`, ≤ 200 — steht als Zusatz am Schritt).
//   ueberspringen     zurückstellen.
//   starten           letzter Schritt: startet den Prozess von Hand — aus der eigenen Sitzung (Schritt-Leiste) direkt über POST /api/prozesse/laeufe, sonst
//                     als Karte `prozess_starten` (Katalog; auf das Ja über dieselbe Route). Danach „erledigt“ prüft, ob seit dem Start des Ablaufs ein Lauf entstand.
//   abschliessen      zählt (vorbereitet · übersprungen · gestartet ja/nein) — schreibt nichts.
// Antworten an Manni: Kennungen, Zahlen und feste Sätze — Schritt-Titel nur in `anzeige` (Schritt-Leiste) bzw. gekapselt über prozess_ansehen.

import { ABLAUF_GRENZEN, type Ablauf, type AblaufAnfang, type AblaufArt, type AblaufEingabe, type AblaufErgebnis, type AblaufKontext, type AblaufSchritt, type AblaufStart, type AblaufZug } from '../typen';

export const PROZESS_VORBEREITEN_ART = 'prozess-vorbereiten';
export const PV = { start: 'start', abschluss: 'abschluss', notizZeichen: 200 } as const;
const PROZESS = /^pz-[a-z0-9-]{4,80}$/;

export interface PvDaten { prozess: string; version: number | null; knoten: { id: string; form: string }[] }

const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });

export function pvDaten(a: Pick<Ablauf, 'daten'>): PvDaten {
  const d = a.daten as Partial<PvDaten>;
  return {
    prozess: typeof d.prozess === 'string' ? d.prozess : '',
    version: typeof d.version === 'number' ? d.version : null,
    knoten: Array.isArray(d.knoten) ? d.knoten.filter(k => k && typeof k.id === 'string').map(k => ({ id: k.id, form: typeof k.form === 'string' ? k.form : 'schritt' })) : [],
  };
}

/** Rein (getestet): Schritte des Ablaufs aus den Schritten des Prozesses — je Prozess-Schritt einer, dann „Start“ und „Abschluss“. */
export function pvSchritte(prozess: string, knoten: readonly { id: string; form: string }[]): AblaufAnfang['schritte'] | { fehler: string } {
  const max = ABLAUF_GRENZEN.schritte - 2;
  if (!knoten.length) return { fehler: 'Der Prozess hat noch keine Schritte — erst in der Werkstatt anlegen.' };
  if (knoten.length > max) return { fehler: `Der Prozess hat ${knoten.length} Schritte — ein Ablauf trägt höchstens ${max}. Nichts gestartet (in der Werkstatt in Phasen teilen).` };
  return [
    ...knoten.map((k, i) => ({ id: `p${i + 1}`, titel: `Schritt ${i + 1}`, zusatz: k.form, ziel: { seite: 'prozess', kennung: prozess } })),
    { id: PV.start, titel: 'Prozess starten', zusatz: 'von Hand — auf ein Ja', ziel: { seite: 'prozess', kennung: prozess } },
    { id: PV.abschluss, titel: 'Abschluss' },
  ];
}

async function definitionLesen(person: string, prozess: string) {
  const L = await import('@/lib/manni/lieferung-werkzeuge');
  const p = await L.prozessLesenKlick(person, prozess);
  if (!p.ok) return p;
  const { alleSchritte } = await import('@/lib/prozesse/fluss');
  const schritte = alleSchritte(p.definition) as unknown as { schritt: { id: string; titel: string; form?: string }; phase: { titel: string } }[];
  return { ...p, schritte };
}

async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
  const prozess = typeof start.eingabe.prozess === 'string' ? start.eingabe.prozess.trim() : '';
  if (!PROZESS.test(prozess)) return nein(400, 'Welcher Prozess? (prozess pz-… — aus prozess_ansehen)');
  const p = await definitionLesen(start.person, prozess);
  if (!p.ok) return nein(p.status, p.fehler);
  const knoten = p.schritte.map(x => ({ id: x.schritt.id, form: x.schritt.form ?? 'schritt' }));
  const schritte = pvSchritte(prozess, knoten);
  if ('fehler' in schritte) return nein(schritte.fehler.includes('höchstens') ? 413 : 409, schritte.fehler);
  const daten: PvDaten = { prozess, version: p.version, knoten };
  return { ok: true, titel: `Prozess vorbereiten · ${knoten.length} Schritte`, schritte, daten: daten as unknown as Record<string, unknown> };
}

/** Anzeige: die Schritt-Titel der Werkstatt (eigene Bezeichnungen) und der Prozess-Titel. */
async function anzeige(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt'>): Promise<AblaufSchritt[]> {
  const d = pvDaten(a);
  const p = await definitionLesen(k.person, d.prozess).catch(() => null);
  if (!p || !p.ok) return a.schritte;
  const je = new Map(p.schritte.map(x => [x.schritt.id, x]));
  return a.schritte.map((s, i) => {
    const kn = d.knoten[i];
    if (!kn) return s.id === PV.start ? { ...s, titel: `„${String(p.titel).slice(0, 90)}“ starten` } : s;
    const x = je.get(kn.id);
    return x ? { ...s, titel: String(x.schritt.titel).slice(0, 120) } : { ...s, titel: 'Schritt nicht mehr im Prozess' };
  });
}

/** Lief der Prozess seit dem Start des Ablaufs an? (wie ein Klick) */
async function gestartetSeit(person: string, prozess: string, seit: string): Promise<string | null> {
  const L = await import('@/lib/manni/lieferung-werkzeuge');
  const l = await L.laeufeLesenKlick(person, prozess);
  return l.find(x => x.start >= seit)?.id ?? null;
}

async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
  const d = pvDaten(a);
  if (e.aktion === 'abschliessen') {
    const vor = a.schritte.filter(s => /^p\d+$/.test(s.id) && s.zustand === 'fertig').length;
    const ueber = a.schritte.filter(s => /^p\d+$/.test(s.id) && s.zustand === 'uebersprungen').length;
    const lauf = await gestartetSeit(k.person, d.prozess, a.start).catch(() => null);
    return { ok: true, fertig: true, abschlussSchritt: PV.abschluss, meldung: `Prozess ${d.prozess} vorbereitet: ${vor} von ${d.knoten.length} Schritten durch, ${ueber} zurückgestellt; ${lauf ? `gestartet (Lauf ${lauf})` : 'nicht gestartet'}.` };
  }
  const i = a.stelle;
  const s = a.schritte[i];
  if (!s) return nein(409, 'Alle Schritte sind durch — jetzt nur noch „abschliessen“.');
  if (typeof e.prozess === 'string' && e.prozess && e.prozess !== d.prozess) return nein(409, `Dieser Ablauf bereitet Prozess ${d.prozess} vor — die Angabe gehört zu einem anderen. Nichts geändert.`);

  if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: s.zustand === 'wartet_ja' ? 'zurückgestellt — die Karte bleibt im Stapel' : 'zurückgestellt', meldung: `Schritt ${i + 1} zurückgestellt.` };

  if (s.id === PV.start) {
    if (e.aktion === 'erledigt') {
      const lauf = await gestartetSeit(k.person, d.prozess, a.start).catch(() => null);
      if (lauf) return { ok: true, schritt: 'fertig', zusatz: 'gestartet', meldung: `Prozess ${d.prozess} läuft (Lauf ${lauf}). Jetzt „abschliessen“.` };
      return nein(409, s.zustand === 'wartet_ja' ? `Der Start wartet noch auf das Ja (Karte ${s.vorschlagId ?? '—'}) — nichts gestartet.` : 'Der Prozess ist noch nicht gestartet — „starten“ oder „ueberspringen“.');
    }
    if (e.aktion !== 'starten') return nein(400, 'Hier gehen starten · erledigt · ueberspringen · abschliessen.');
    if (s.zustand === 'wartet_ja' && s.vorschlagId) return nein(409, `Für den Start liegt schon die Karte ${s.vorschlagId} im Stapel — erst ihr Ja oder Nein.`);
    const L = await import('@/lib/manni/lieferung-werkzeuge');
    if (k.sitzung && !k.fremdGelesen) {
      const r = await L.wieKlick('/api/prozesse/laeufe', 'POST', k.person, { body: { aktion: 'starten', prozess: d.prozess, anfrageId: `${a.id}-start`.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80) } });
      if (r.status >= 400 || r.json.ok === false) return nein(r.status >= 400 ? r.status : 409, `Nicht gestartet (${r.status}) — die Bühne zeigt den Prozess.`);
      return { ok: true, schritt: 'fertig', zusatz: 'gestartet', meldung: `Prozess ${d.prozess} gestartet${typeof r.json.lauf === 'string' ? ` (Lauf ${r.json.lauf})` : ''}. Jetzt „abschliessen“.` };
    }
    const karte = await L.lieferKarte('prozess_starten', { prozess: d.prozess, grund: 'Aus „Prozess vorbereiten“' }, k.person, { ...(k.fremdGelesen ? { fremdGelesen: true } : {}), begruendung: 'Prozess vorbereitet' });
    if (!karte.ok) return nein(karte.status, karte.fehler);
    return {
      ok: true, schritt: 'wartet_ja', vorschlagId: karte.vorschlagId, zusatz: 'Start wartet auf dein Ja',
      meldung: `VORGESCHLAGEN, NICHT AUSGEFÜHRT — der Start von Prozess ${d.prozess} liegt als Karte ${karte.vorschlagId} im Freigabe-Stapel; gestartet wird nur auf das Ja der Person. Danach „erledigt“.`,
    };
  }

  if (e.aktion === 'erledigt') return { ok: true, schritt: 'fertig', zusatz: 'vorbereitet', meldung: `Schritt ${i + 1} von ${d.knoten.length} vorbereitet.` };
  if (e.aktion === 'ergebnis') {
    const notiz = typeof e.notiz === 'string' ? e.notiz.trim() : '';
    if (!notiz) return nein(400, 'Notiz fehlt (notiz).');
    if (notiz.length > PV.notizZeichen) return nein(413, `Die Notiz ist länger als ${PV.notizZeichen} Zeichen — nichts festgehalten.`);
    return { ok: true, schritt: 'fertig', zusatz: notiz, meldung: `Schritt ${i + 1} von ${d.knoten.length} vorbereitet, Notiz festgehalten.` };
  }
  return nein(400, 'Hier gehen erledigt · ergebnis (notiz) · ueberspringen · abschliessen.');
}

async function lage(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt'>): Promise<AblaufErgebnis<{ text: string }>> {
  const d = pvDaten(a);
  const s = a.schritte[a.stelle];
  if (!s) return { ok: true, text: 'Alle Schritte sind durch — es fehlt nur noch „abschliessen“.' };
  if (s.id === PV.start) return { ok: true, text: `Prozess ${d.prozess}: alle Schritte durchgegangen. Jetzt „starten“ (aus dem Gespräch als Karte zum Ja) oder „ueberspringen“.` };
  // Gegenprüfung 18.12. (Punkt 1a): Schritt- und Phasen-Titel können importiert sein — die Lage nennt sie NICHT (ablauf_lage ist ein Leser ohne
  // Fremd-Quelle, der Kern weist gekapselte Lagen ab). Titel liest Manni gekapselt über prozess_ansehen, die Person sieht sie in der Schritt-Leiste.
  const p = await definitionLesen(k.person, d.prozess).catch(() => null);
  const kn = d.knoten[a.stelle];
  const da = !!(p && p.ok && kn && p.schritte.some(y => y.schritt.id === kn.id));
  return {
    ok: true,
    text: `Prozess ${d.prozess}${d.version ? ` (Version ${d.version})` : ' (Entwurf)'} · Schritt ${a.stelle + 1} von ${d.knoten.length}: [${kn?.id ?? '—'}]${da ? '' : ' nicht mehr im Prozess'} · Form ${kn?.form ?? '—'}. Titel und Phase: prozess_ansehen mit prozess (gekapselt). Möglich: erledigt · ergebnis (notiz) · ueberspringen · abschliessen.`,
  };
}

export const PROZESS_VORBEREITEN_AKTIONEN = ['erledigt', 'ergebnis', 'ueberspringen', 'starten', 'abschliessen'] as const;

export const PROZESS_VORBEREITEN: AblaufArt = {
  art: PROZESS_VORBEREITEN_ART,
  bereich: 'business',
  titel: 'Prozess vorbereiten',
  beschreibung: 'Einen Prozess der Werkstatt Schritt für Schritt durchgehen und vorbereiten — jeder Schritt sichtbar in der Schritt-Leiste; am Ende von Hand starten (aus dem Gespräch nur als Karte zum Ja).',
  aktionen: PROZESS_VORBEREITEN_AKTIONEN,
  kategorien: ['aufgaben'],
  schritteFuer, weiter, anzeige, lage,
};
