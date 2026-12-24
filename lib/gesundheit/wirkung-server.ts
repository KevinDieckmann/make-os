// ─── Wirkungs-Liste und Jahres-Raster — Leser (24.12.) ─────────────────────────────────────────────────────────────────────────────
// Liest NUR die eigenen Bestände der fragenden Person über die vorhandenen Leser (dieselben wie `gesundheit_lage`):
//   Routinen  `routinen` + `routinenSichtbarFuer` (eigene + gemeinsame, nur Privat) und das eigene Haken-Log `health-log--<person>`,
//   Erholung  `erholungLaden(person)` (Einheiten: mit Programm = Reha-Übungen, sonst je Erholungsart),
//   Körper    Recovery und Trainings kommen vom Aufrufer (lib/manni/gesundheit-werkzeuge.ts `koerperDaten` — WHOOP-Spiegel, sonst eigene Vitalwerte).
// Keine eigenen Rohdatei-Lesungen, nichts wird geschrieben. Aufrufer prüfen Sicht Privat und Einwilligung (b) VOR dem Aufruf.

import { tagPlus, wirkungFenster, jahrVon, type Verhalten } from './wirkung';

export interface KoerperEingabe {
  /** Tageswerte je Tag (WHOOP-Spiegel bzw. eigene Vitalwerte) — gelesen wird nur `rec`. */
  tage: Readonly<Record<string, { rec?: number } | Record<string, number> | undefined>>;
  trainings: readonly { tag: string }[];
}

/** Recovery je Tag (0–100) aus den Tageswerten. */
export function recoveryJeTag(tage: KoerperEingabe['tage']): Record<string, number> {
  const raus: Record<string, number> = {};
  for (const [t, w] of Object.entries(tage)) {
    const r = (w as { rec?: unknown } | undefined)?.rec;
    if (typeof r === 'number' && Number.isFinite(r) && r > 0) raus[t] = Math.min(100, r);
  }
  return raus;
}

const tageVon = (von: string, bis: string): string[] => { const a: string[] = []; for (let d = von; d <= bis; d = tagPlus(d, 1)) a.push(d); return a; };

/** Alle eigenen Ja/Nein-Verhalten der Person im Fenster der Wirkungs-Liste. */
export async function verhaltenLesen(person: string, heute: string, koerper: KoerperEingabe): Promise<Verhalten[]> {
  const [{ loadJson }, { speicherFuer }, { routinenSichtbarFuer }, { spaceVonRoutine, erledigtTage }, { geplanteTage }, { erholungLaden }, { erholungArtName }] = await Promise.all([
    import('@/lib/store/local-db'), import('@/lib/manni/raum'), import('@/lib/planung/bereich-sicht-server'), import('@/lib/planung/routinen'), import('@/lib/planung/rhythmus'),
    import('./erholung-server'), import('./erholung'),
  ]);
  type R = import('@/lib/planung/typen').Routine;
  const { von, bis } = wirkungFenster(heute);
  const alleTage = tageVon(von, bis);
  const raus: Verhalten[] = [];

  // Routinen: Ja = abgehakt, Nein = war dran (geplant) und blieb offen; vor dem Anlegen zählt nichts.
  const f = await loadJson<{ routinen?: R[] }>('routinen');
  const routinen = (await routinenSichtbarFuer((f?.routinen ?? []).filter(r => r && r.aktiv), person)).filter(r => spaceVonRoutine(r) === 'privat');
  const log = (await loadJson<Record<string, string[]>>(speicherFuer('health-log', person))) ?? {};
  for (const r of routinen) {
    const ab = typeof r.angelegtAm === 'string' && /^\d{4}-\d{2}-\d{2}/.test(r.angelegtAm) ? r.angelegtAm.slice(0, 10) : von;
    const start = ab > von ? ab : von;
    if (start > bis) continue;
    const erledigt = erledigtTage(log, r.id);
    const ja = erledigt.filter(d => d >= start && d <= bis);
    const jaSet = new Set(ja);
    const nein = geplanteTage(r, erledigt, start, bis).filter(d => !jaSet.has(d));
    raus.push({ art: 'routine', schluessel: r.id, wort: String(r.label ?? 'Routine').slice(0, 80), ja, nein });
  }

  // Erholung: je Tag mit Einheit Ja — ab der ersten Einheit dieser Sorte; davor nichts (sonst zählte die Zeit vor dem Anfangen als „Nein“).
  const { erholung } = await erholungLaden(person);
  const gruppen = new Map<string, { art: 'reha' | 'erholung'; wort: string; tage: Set<string> }>();
  for (const e of erholung?.einheiten ?? []) {
    if (!e || typeof e.tag !== 'string') continue;
    const k = e.programmId ? 'reha' : `erholung:${e.art}`;
    const g = gruppen.get(k) ?? { art: e.programmId ? 'reha' as const : 'erholung' as const, wort: e.programmId ? 'Reha-Übungen' : erholungArtName(e.art), tage: new Set<string>() };
    g.tage.add(e.tag);
    gruppen.set(k, g);
  }
  for (const [k, g] of gruppen) {
    const erster = [...g.tage].sort()[0];
    const ab = erster > von ? erster : von;
    raus.push({ art: g.art, schluessel: k === 'reha' ? 'reha' : k.slice('erholung:'.length), wort: g.wort, ja: alleTage.filter(d => d >= ab && g.tage.has(d)), nein: alleTage.filter(d => d >= ab && !g.tage.has(d)) });
  }

  // Training (WHOOP-Workouts + eigene): Ja = Tag mit Training, ab dem ersten erfassten Training.
  const tr = new Set(koerper.trainings.map(t => t.tag).filter(t => typeof t === 'string'));
  if (tr.size) {
    const erster = [...tr].sort()[0];
    const ab = erster > von ? erster : von;
    raus.push({ art: 'training', schluessel: 'training', wort: 'Training', ja: alleTage.filter(d => d >= ab && tr.has(d)), nein: alleTage.filter(d => d >= ab && !tr.has(d)) });
  }
  return raus;
}

/** Eigene Einheiten je Tag für das Jahres-Raster: Erholungs-/Reha-Einheiten + Trainings. */
export async function einheitenJeTag(person: string, heute: string, koerper: KoerperEingabe): Promise<Record<string, number>> {
  const { erholungLaden } = await import('./erholung-server');
  const von = jahrVon(heute);
  const { erholung } = await erholungLaden(person);
  const raus: Record<string, number> = {};
  for (const e of erholung?.einheiten ?? []) if (e && typeof e.tag === 'string' && e.tag >= von && e.tag <= heute) raus[e.tag] = (raus[e.tag] ?? 0) + 1;
  for (const t of koerper.trainings) if (typeof t.tag === 'string' && t.tag >= von && t.tag <= heute) raus[t.tag] = (raus[t.tag] ?? 0) + 1;
  return raus;
}
