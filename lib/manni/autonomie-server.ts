// Autonomie — Speicher und Ausführung (24.12., MANNI_AUTONOMIE_PLAN.md › Phase A). Regeln rein in ./autonomie.ts.
// Bestände je Person: `manni-autonomie--<person>` (Stufen) und `manni-selbst--<person>` (was Manni selbst erledigt hat, nur Kennungen + eigener Titel).
// Ausführung genau wie ein Klick im Stapel: beanspruchen → fuehreAus → entscheiden — kein zweiter Schreibweg.

import { loadJson, updateJson } from '@/lib/store/local-db';
import { localDay } from '@/lib/zeit';
import { neueKennung } from '@/lib/kennung';
import { hole, beanspruche, loslassen, entscheide, liesFuer } from '@/lib/manni/stapel';
import { fuehreAus } from '@/lib/manni/ausfuehren';
import { bereichAus } from '@/lib/manni/bereich';
import { risikoFuerAufruf } from '@/lib/manni/register';
import {
  darfSelbst, stufenSaeubern, vertrauenRechnen, SELBST_JE_TAG,
  type AutonomieEinstellung, type SelbstEintrag, type VertrauenZeile,
} from '@/lib/manni/autonomie';

const STUFEN = (person: string) => `manni-autonomie--${person}`;
const SELBST = (person: string) => `manni-selbst--${person}`;
/** So viele Tage bleibt das Protokoll „selbst gemacht“ (danach fallen ältere beim Schreiben heraus). */
export const SELBST_TAGE_BEHALTEN = 30;

interface SelbstDatei { eintraege: SelbstEintrag[] }

function fingerabdruck(e: AutonomieEinstellung['stufen']): string {
  return Object.entries(e).sort(([a], [b]) => a.localeCompare(b)).map(([k, w]) => `${k}=${w}`).join('|') || 'leer';
}

export async function autonomieLesen(person: string): Promise<AutonomieEinstellung & { stand: string }> {
  const d = await loadJson<AutonomieEinstellung>(STUFEN(person));
  const stufen = d?.stufen && typeof d.stufen === 'object' ? d.stufen : {};
  return { stufen, stand: fingerabdruck(stufen) };
}

/** Stufen setzen — nur die Person selbst (Route), mit Stand (409). */
export async function autonomieSetzen(person: string, roh: unknown, stand: string | null): Promise<{ ok: true; stand: string } | { ok: false; status: 400 | 409; fehler: string }> {
  const neu = stufenSaeubern(roh);
  if ('fehler' in neu) return { ok: false, status: 400, fehler: neu.fehler };
  let konflikt = false;
  const raus = await updateJson<AutonomieEinstellung>(STUFEN(person), alt => {
    const bisher = alt?.stufen ?? {};
    if (stand !== null && stand !== fingerabdruck(bisher)) { konflikt = true; return alt ?? { stufen: {} }; }
    return { stufen: { ...bisher, ...neu } };
  });
  if (konflikt) return { ok: false, status: 409, fehler: 'Inzwischen geändert — bitte neu laden.' };
  return { ok: true, stand: fingerabdruck(raus.stufen) };
}

export async function selbstHeute(person: string, tag = localDay()): Promise<SelbstEintrag[]> {
  const d = await loadJson<SelbstDatei>(SELBST(person));
  return (d?.eintraege ?? []).filter(e => e.tag === tag);
}

async function selbstVermerken(person: string, e: SelbstEintrag): Promise<void> {
  const grenze = new Date(Date.now() - SELBST_TAGE_BEHALTEN * 86_400_000).toISOString();
  await updateJson<SelbstDatei>(SELBST(person), alt => ({
    eintraege: [...(alt?.eintraege ?? []).filter(x => x.zeit >= grenze), e],
  }));
}

/**
 * Nach einem Gesprächszug: Karten dieses Zugs, die die Person für ihren Bereich auf „selbst“ gestellt hat, sofort erledigen.
 * Wirft nie — scheitert etwas, bleibt die Karte einfach im Stapel.
 */
export async function selbstErledigen(person: string, vorschlagIds: string[], origin: string): Promise<{ id: string; ok: boolean; text: string }[]> {
  if (!person || vorschlagIds.length === 0) return [];
  const ergebnis: { id: string; ok: boolean; text: string }[] = [];
  try {
    const einstellung = await autonomieLesen(person);
    if (!Object.values(einstellung.stufen).includes('selbst')) return [];
    let schon = (await selbstHeute(person)).length;
    for (const id of vorschlagIds) {
      if (schon >= SELBST_JE_TAG) break;
      const v = await hole(id);
      if (!v || !darfSelbst(v, einstellung, person)) continue;
      // Was das Register für DIESEN Aufruf als Freigabe führt (z. B. Aufgabe für eine andere Person), bleibt immer eine Karte.
      if (risikoFuerAufruf(v.werkzeug, (v.eingabe ?? {}) as Record<string, unknown>, person) === 'freigabe') continue;
      const a = await beanspruche(id, person, x => (x.person === person ? null : { status: 404, fehler: 'nicht gefunden' }));
      if (!a.ok) continue;
      let lauf: Awaited<ReturnType<typeof fuehreAus>>;
      try {
        lauf = await fuehreAus(a.v.werkzeug, a.v.eingabe, origin, { erzwingen: true, person, freigegebenVon: person, vorschlagId: a.v.id, bereich: bereichAus(a.v.bereich) });
      } catch { await loslassen(id); continue; }
      if (!lauf.ok && lauf.ergebnis.klasse === 'eingabe') { await loslassen(id); continue; }
      await entscheide(id, lauf.ok ? 'freigegeben' : 'fehlgeschlagen', { ergebnis: lauf.text, grund: 'selbst (Autonomie-Stufe)', von: person, ausArbeit: true });
      await selbstVermerken(person, {
        id: neueKennung('ms'), zeit: new Date().toISOString(), tag: localDay(), vorschlagId: id,
        werkzeug: a.v.werkzeug, titel: a.v.titel.slice(0, 200), space: a.v.bereich === 'privat' ? 'privat' : 'business', ok: lauf.ok,
      });
      schon++;
      ergebnis.push({ id, ok: lauf.ok, text: lauf.text });
    }
  } catch { /* nie werfen — die Karten bleiben im Stapel */ }
  return ergebnis;
}

/** Vertrauen der letzten 30 Tage je Bereich (Annahmequote der eigenen Karten). */
export async function vertrauenFuer(person: string): Promise<VertrauenZeile[]> {
  const [einstellung, karten] = await Promise.all([autonomieLesen(person), liesFuer(person)]);
  return vertrauenRechnen(karten, person, localDay(), einstellung);
}
