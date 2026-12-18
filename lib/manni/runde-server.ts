// ─── Manni von selbst — die Runde „Was hängt“, Server (14.12., MANNI_PLAN.md › Von selbst) ────────────────────────────────────────────────
// EINE Stelle für Route (`/api/manni/runde`, beim Öffnen von Vision Control) und Morgenlauf (Glocke). Nur Business: Business-Aufgaben der
// Person (eigene oder „beide“), offene Deals, Follow-ups und Fristen über `anstehendFuerSpace(…, 'business')`. Rein lesend, ohne KI.
// Jede Quelle für sich — fällt eine aus, zählt der Rest (nie ein Fehler über allem).
import { localDay } from '@/lib/zeit';
import { RUNDE_MAX, rundePunkte, rundeSatz, type RundeAufgabe, type RundeDeal, type RundePunkt } from './runde';
import { WEG } from '@/lib/wege';

export interface RundeLage { satz: string; punkte: RundePunkt[]; gesamt: number }

export async function rundeLesen(person: string, heute = localDay()): Promise<RundeLage> {
  const [{ ladeAufgabenSicht }, { bereichVonSpace }, { spaceVonAufgabe }, { ladeCrm }, { OFFENE_STUFEN }, { anstehendLesen }, { anstehendFuerSpace }] = await Promise.all([
    import('@/lib/aufgaben/sicht'), import('@/lib/aufgaben/struktur'), import('@/lib/make-one/space-regeln'), import('@/lib/crm/speicher'),
    import('@/lib/crm/pipeline'), import('@/lib/heute/anstehend-server'), import('@/lib/heute/anstehend'),
  ]);
  const [stand, crm, anstehend] = await Promise.all([
    ladeAufgabenSicht(person).catch(() => null),
    ladeCrm().catch(() => null),
    anstehendLesen(person).then(a => anstehendFuerSpace(a, 'business')).catch(() => null),
  ]);
  const aufgaben: RundeAufgabe[] = (stand?.tasks ?? [])
    .filter(t => t.status !== 'done' && t.status !== 'cancelled' && !!t.dueDate && (t.assignee === person || t.assignee === 'both'))
    .filter(t => (t.spaceId ? bereichVonSpace(t.spaceId) : spaceVonAufgabe(t, {})) === 'business')
    .map(t => ({ id: t.id, titel: t.title, faellig: t.dueDate, prioritaet: t.priority, href: WEG.aufgabe(t.id) }));
  const deals: RundeDeal[] = (crm?.chancen ?? [])
    .filter(c => OFFENE_STUFEN.includes(c.stufe))
    .map(c => ({ id: c.id, titel: c.titel, schrittDatum: c.naechsterSchritt?.datum || undefined, schritt: c.naechsterSchritt?.text || undefined, href: WEG.deal(c.id) }));
  const alle = rundePunkte({
    heute, aufgaben, deals,
    followups: (anstehend?.followups ?? []).map(f => ({ id: f.id, text: f.text, name: f.name, tageUeber: f.tageUeber, href: f.href })),
    fristen: (anstehend?.fristen ?? []).map(f => ({ id: f.id, titel: f.titel, inTagen: f.inTagen, href: f.href })),
  }, Number.POSITIVE_INFINITY);
  const punkte = alle.slice(0, RUNDE_MAX);
  return { satz: rundeSatz(punkte, alle.length), punkte, gesamt: alle.length };
}

/** Glocken-Satz ohne Namen, Titel und Beträge (geht auch neutral über Telegram). */
export const rundeGlockenTitel = (gesamt: number) => (gesamt === 1 ? 'Manni: eine Sache hängt — er hat sie bereit' : `Manni: ${gesamt} Dinge hängen — er hat sie bereit`);
export const RUNDE_BEZUG = { art: 'prozess', id: 'manni-runde' } as const;

/**
 * Morgenlauf (14.12.): je Person im Haushalt der Inhaber EINE Glocke, wenn etwas hängt (Art `prozess` = Business, Bezug `manni-runde` —
 * eine ungelesene je Person, die neuere ersetzt). Hängt nichts, meldet er nichts. Wirft nie; Rückgabe = Zahl der Meldungen.
 */
export async function rundeMorgenlauf(heute = localDay()): Promise<number> {
  const { haushaltPersonen } = await import('@/lib/aufgaben/speicher');
  const { melde } = await import('@/lib/meldungen/melden');
  let n = 0;
  for (const k of await haushaltPersonen().catch(() => [] as { speicher: string }[])) {
    try {
      const r = await rundeLesen(k.speicher, heute);
      if (!r.gesamt) continue;
      await melde({ an: k.speicher, art: 'prozess', titel: rundeGlockenTitel(r.gesamt), link: '/os/manni', bezug: { ...RUNDE_BEZUG } });
      n++;
    } catch { /* eine Person hält die anderen nicht auf */ }
  }
  return n;
}
