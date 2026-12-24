// ─── MAKE OS — Demo: erfundener WHOOP-Spiegel (24.12.) ────────────────────────────────────────────────────────────────────────────
// Rein: baut einen vollständig ERFUNDENEN 60-Tage-Spiegel in der Form von `WhoopStand` (lib/whoop/abgleich.ts), damit die Körperwerte und die
// Tagesform von Manni (`gesundheit_lage` Teile „koerper“/„heute“) in der Demo sichtbar sind. Keine echten Werte, keine Person — glatte Wellen
// aus dem Tagesindex. Geschrieben wird er in lib/demo/saat.ts (begründete Ausnahme: der Spiegel entsteht im Browser nur über den OAuth-Abgleich).

import { SPIEGEL_FELDER, type WhoopStand } from '@/lib/whoop/abgleich';
import type { WRecovery, WSchlaf, WWorkout, WZyklus } from '@/lib/whoop/abbilden';

const zwei = (n: number) => String(n).padStart(2, '0');
function tagPlus(tag: string, n: number): string { const d = new Date(`${tag}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return `${d.getUTCFullYear()}-${zwei(d.getUTCMonth() + 1)}-${zwei(d.getUTCDate())}`; }
/** Feste Pseudo-UUID aus Art + Index (nur Form, keine Bedeutung). */
const kennung = (art: number, i: number) => `${zwei(art)}000000-0000-4000-8000-${String(i).padStart(12, '0')}`;

/** Erfundener Spiegel über `tage` Tage bis `heute` (heute eingeschlossen). */
export function beispielWhoopSpiegel(heute: string, tage = 60, jetzt = `${heute}T07:30:00.000Z`): WhoopStand {
  const recovery: Record<string, WRecovery> = {}, schlaf: Record<string, WSchlaf> = {}, zyklen: Record<string, WZyklus> = {}, workouts: Record<string, WWorkout> = {};
  for (let i = tage - 1; i >= 0; i--) {
    const tag = tagPlus(heute, -i), vortag = tagPlus(heute, -i - 1);
    const welle = Math.sin(i / 3.1), welle2 = Math.cos(i / 5.3);
    const schlafH = 7.2 + 0.6 * welle - (i % 9 === 0 ? 1.1 : 0);
    const sid = kennung(1, i);
    const gesamtMs = Math.round(schlafH * 3_600_000);
    schlaf[sid] = {
      id: sid, start: `${vortag}T22:45:00.000Z`, ende: `${tag}T06:${zwei(20 + (i % 30))}:00.000Z`, tz: '+01:00', nap: false, state: 'SCORED',
      leichtMs: Math.round(gesamtMs * 0.52), tiefMs: Math.round(gesamtMs * 0.22), remMs: gesamtMs - Math.round(gesamtMs * 0.52) - Math.round(gesamtMs * 0.22),
      wachMs: 1_800_000, leistung: Math.round(80 + 8 * welle), effizienz: 90, bedarfMs: Math.round((7.8 + 0.3 * welle2) * 3_600_000),
    };
    recovery[sid] = { sleepId: sid, am: `${tag}T06:40:00.000Z`, state: 'SCORED', rec: Math.round(62 + 18 * welle - (i % 9 === 0 ? 20 : 0)), hrv: Math.round(52 + 9 * welle), rhr: Math.round(55 - 3 * welle), spo2: 96 };
    zyklen[String(1000 + i)] = { id: 1000 + i, start: `${tag}T05:${zwei(30 + (i % 20))}:00.000Z`, ende: `${tagPlus(tag, 1)}T05:30:00.000Z`, tz: '+01:00', state: 'SCORED', strain: Math.round((10 + 3 * welle2) * 10) / 10, kj: 9000, schritte: 7000 + (i % 7) * 600 };
    if (i % 2 === 0) {
      const wid = kennung(2, i);
      const minuten = 35 + (i % 4) * 10;
      workouts[wid] = { id: wid, start: `${tag}T16:00:00.000Z`, ende: new Date(Date.parse(`${tag}T16:00:00.000Z`) + minuten * 60_000).toISOString(), tz: '+01:00', sport: ['running', 'functional-fitness', 'cycling'][i % 3], state: 'SCORED', strain: Math.round((8 + (i % 5)) * 10) / 10 };
    }
  }
  return { v: 1, abTag: tagPlus(heute, -(tage - 1)), recovery, schlaf, zyklen, workouts, letzterErfolg: jetzt, letzterVoll: jetzt, felder: SPIEGEL_FELDER };
}
