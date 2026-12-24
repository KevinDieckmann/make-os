// ─── Reha-Erinnerungen im Takt (24.12.) — Vorbild: Abend-Erinnerung in alltag-server.ts ───────────────────────────────────────────
// Je Person mit eingeschalteter Reha-Erinnerung: ist sie jetzt dran (Uhrzeit im Fenster, Anlass da, Riegel noch nicht für heute gesetzt), setzt der Takt
// den Riegel `erinnert[art]` im EIGENEN Bestand `erholung--<person>` (zählt nicht zum Stand) und meldet über `melde()` NUR an die Person selbst — fester,
// neutraler Titel ohne Werte, ohne Behandlungsart, ohne Uhrzeit. Kein Push, kein Telegram: lib/push/regeln.ts kennt keine Gesundheits-Art (nie als Push).
// Ohne Einwilligung (a) „verarbeiten“ der Person wird nichts gelesen-und-gemeldet und kein Riegel gesetzt.

import { loadJson, updateJson } from '@/lib/store/local-db';
import { wandzeit } from '@/lib/kalender/zeit';
import { erholungName, erholungSaeubern, type RehaErinnerungArt } from './erholung';
import { REHA_ERINNERUNG_TITEL, REHA_LINK, rehaErinnerungAn, rehaErinnerungenFaellig } from './reha';

/** Riegel setzen — true nur, wenn DIESER Aufruf ihn gesetzt hat (zwei Takte gleichzeitig melden nie doppelt). */
export async function rehaRiegelSetzen(person: string, art: RehaErinnerungArt, tag: string): Promise<boolean> {
  let gesetzt = false;
  await updateJson<unknown>(erholungName(person), cur => {
    if (!cur || typeof cur !== 'object') return cur;
    const roh = cur as Record<string, unknown>;
    const alt = roh.erinnert && typeof roh.erinnert === 'object' ? (roh.erinnert as Record<string, unknown>) : {};
    if (alt[art] === tag) return cur;
    gesetzt = true;
    return { ...roh, erinnert: { ...alt, [art]: tag } };
  });
  return gesetzt;
}

export async function rehaErinnerungenImTakt(jetzt = new Date()): Promise<{ erinnert: number }> {
  const { alleSpeicher } = await import('@/lib/zugang/konten');
  const wand = wandzeit(jetzt);
  let erinnert = 0;
  for (const person of await alleSpeicher().catch(() => [] as string[])) {
    try {
      const s = erholungSaeubern(await loadJson<unknown>(erholungName(person)));
      if (!rehaErinnerungAn(s)) continue;
      const faellig = rehaErinnerungenFaellig(s!, wand);
      if (!faellig.length) continue;
      const { gesundheitVerarbeitungErlaubt } = await import('@/lib/datenschutz/gesundheit-einwilligung');
      if (!(await gesundheitVerarbeitungErlaubt(person))) continue;
      const { melde } = await import('@/lib/meldungen/melden');
      for (const f of faellig) {
        if (!(await rehaRiegelSetzen(person, f.art, f.tag))) continue;
        await melde({ an: person, art: 'gesundheit', titel: REHA_ERINNERUNG_TITEL[f.art], link: REHA_LINK });
        erinnert++;
      }
    } catch (e) {
      console.warn(`[reha] Erinnerung übersprungen: ${e instanceof Error ? e.name : 'Fehler'}`);
    }
  }
  return { erinnert };
}
