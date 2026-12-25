// ─── Heute: Die nächsten 14 Tage — Server (25.12.) ───────────────────────────────────────────────────────────────────────────────
// Liest NUR die vorhandenen, schon gefilterten Wege (nie Kopien, nie ein Netzaufruf) und rechnet über lib/heute/ausblick.ts:
//   Termine   `termineLesen` (gespeicherter Stand) → `maskieren` für die Person; ohne Maskiertes („Belegt“ der anderen), Abgesagtes, Arbeitsort,
//             Routinen-Blöcke; NUR Kalender des Bereichs (`spaceVonKalender`).
//   Fristen   `fristenLesen` (dieselbe Stelle wie Kalender und Glocke), nur eigene/ohne Zuständigkeit, nur der Bereich, ohne Mandats-Reviews.
//   Aufgaben  `ladeAufgabenSicht(person)` (nie fremdes „nur ich“), eigene offene mit Datum, nur der Bereich (`spaceVonAufgabe`).
// Konto „nur Business“ bekommt Privat nie (`privatAusgeblendetFuer`, fail-closed). Wirft nie — eine Quelle, die fehlt, fehlt einfach.

import { ladeEinstellungen } from '@/lib/kalender/einstellungen';
import { spaceVonKalender } from '@/lib/kalender/space';
import { termineLesen } from '@/lib/kalender/termine-lesen';
import { maskieren } from '@/lib/kalender/bezug';
import { wandzeit, tagPlus, tagVon } from '@/lib/kalender/zeit';
import { fristenLesen } from '@/lib/kalender/fristen-server';
import { ladeAufgabenSicht, orgZuordnung } from '@/lib/aufgaben/sicht';
import { spaceVonAufgabe } from '@/lib/make-one/space-regeln';
import { istOffen } from './top3';
import { betrifftPerson, istRoutinenBlock } from './anstehend';
import { WEG } from '@/lib/wege';
import { merken } from '@/lib/store/memo';
import { privatAusgeblendetFuer } from '@/lib/zugang/konto-sicht-server';
import { ausblickRechnen, AUSBLICK_TAGE, type Ausblick } from './ausblick';

const sicher = async <T>(p: Promise<T>, sonst: T): Promise<T> => { try { return await p; } catch { return sonst; } };

export async function ausblickLesen(person: string, bereich: 'privat' | 'business', jetzt: Date = new Date()): Promise<Ausblick | null> {
  const heute = tagVon(wandzeit(jetzt));
  if (bereich === 'privat' && await sicher(privatAusgeblendetFuer(person), true)) return null;
  return merken(`heute-ausblick:${person}:${bereich}:${heute}`, 60_000, async () => {
    const bis = tagPlus(heute, AUSBLICK_TAGE);
    const einst = await sicher(ladeEinstellungen(), null);
    const [gelesen, fristen, sicht, orgs] = await Promise.all([
      einst ? sicher(termineLesen(einst, heute, bis), null) : Promise.resolve(null),
      sicher(fristenLesen(heute, bis, heute, person), []),
      sicher(ladeAufgabenSicht(person), null),
      sicher(orgZuordnung(), {} as Record<string, string>),
    ]);
    const termine = (gelesen?.termine ?? []).map(t => maskieren(t, person))
      .filter(t => !t.abgesagt && !t.maskiert && t.art !== 'arbeitsort' && !istRoutinenBlock(t) && betrifftPerson(t, person))
      .filter(t => !einst || spaceVonKalender(einst, t.kalender) === bereich)
      .map(t => ({ start: t.start, ende: t.ende, ganztags: t.ganztags }));
    const eigeneFristen = fristen
      .filter(f => !f.erledigt && !f.review && f.bereich === bereich && (!f.fuer || f.fuer === person || f.fuer === 'beide'))
      .map(f => ({ id: f.id, art: f.art, tag: f.tag, titel: f.titel, href: f.href, ...(f.kuendigung ? { kuendigung: true as const } : {}) }));
    const aufgaben = (sicht?.tasks ?? [])
      .filter(t => istOffen(t) && t.assignee === person && !!t.dueDate && spaceVonAufgabe(t, orgs) === bereich)
      .map(t => ({ id: t.id, titel: t.title, faellig: t.dueDate!.slice(0, 10), kritisch: t.priority === 'critical', href: WEG.aufgabe(t.id) }));
    return ausblickRechnen({ heute, termine, fristen: eigeneFristen, aufgaben });
  });
}
