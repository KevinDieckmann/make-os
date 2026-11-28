// ─── Ruhezeit je Person (28.11., paar-rhythmus) — rein, client-/server-sicher ──
// Eine Person stellt SELBST ein Fenster ein (z. B. 21:30–07:00, Berliner Wandzeit, auch über Mitternacht). Vorgabe: aus.
// Wirkung an EINER Stelle (`meldungAblegen`, lib/meldungen/speicher.ts): Familien-/Chat-Meldungen, die in der Ruhezeit kommen, tragen
// `ruheBis` — sie werden still gesammelt (Glocke zählt sie erst danach) und nie per Telegram zugestellt. Dringende Chat-Nachrichten
// (Bezug `chat-dringend-…`) kommen immer durch.

export interface Ruhezeit { von: string; bis: string }

const UHR = /^([01]\d|2[0-3]):[0-5]\d$/;
export const istUhr = (v: unknown): v is string => typeof v === 'string' && UHR.test(v);

/** Gültiges Fenster oder null (gleich = kein Fenster). */
export function ruheSaeubern(roh: unknown): Ruhezeit | null {
  const r = roh as Partial<Ruhezeit> | null;
  if (!r || !istUhr(r.von) || !istUhr(r.bis) || r.von === r.bis) return null;
  return { von: r.von, bis: r.bis };
}

/** Meldungen, die die Ruhezeit betrifft: Familie & Chat — außer dringenden Chat-Nachrichten. */
export function ruhtInRuhezeit(m: { art: string; bezug?: { art?: string; id?: string } }): boolean {
  if (m.art !== 'familie') return false;
  return !(m.bezug?.id ?? '').startsWith('chat-dringend-');
}

const teile = (jetzt: Date) => {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(jetzt).reduce<Record<string, string>>((a, p) => (a[p.type] = p.value, a), {});
  return { tag: `${f.year}-${f.month}-${f.day}`, uhr: `${f.hour}:${f.minute}` };
};
const minuten = (u: string) => Number(u.slice(0, 2)) * 60 + Number(u.slice(3, 5));

/**
 * Liegt `jetzt` in der Ruhezeit? Dann das Ende als ISO (so genau wie nötig: jetzt + Minuten bis „bis“ — Zeitumstellung verschiebt höchstens
 * um eine Stunde, das ist für „still sammeln“ unkritisch). Sonst null.
 */
export function ruheBisFuer(ruhe: Ruhezeit | null | undefined, jetzt: Date): string | null {
  if (!ruhe) return null;
  const { uhr } = teile(jetzt);
  const u = minuten(uhr), v = minuten(ruhe.von), b = minuten(ruhe.bis);
  const drin = v < b ? u >= v && u < b : u >= v || u < b;
  if (!drin) return null;
  const rest = (b - u + 1440) % 1440 || 1440;
  const ende = new Date(jetzt.getTime() + rest * 60_000);
  ende.setUTCSeconds(0, 0);
  return ende.toISOString();
}

/** Ruht diese gespeicherte Meldung noch (still gesammelt)? */
export const ruhtNoch = (m: { ruheBis?: string; gelesen?: boolean }, jetztIso: string): boolean => !!m.ruheBis && !m.gelesen && jetztIso < m.ruheBis;
