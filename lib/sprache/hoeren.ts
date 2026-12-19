// ─── Zuhören über unseren Server — der gemeinsame Kern der Hör-Routen (14.12.) ───────────────────────────────────────────────────────────
// Benutzt von `/api/manni/hoeren` (Vision Control, Business, mit Weckwort) und `/api/sprache/hoeren` (Diktat überall, ohne Weckwort). Das Tor
// (Person, Haushalt, nie Dienstweg) prüft die Route SELBST, bevor sie hierher ruft. Hier: Ton lesen (≤ 8 MB), abschreiben (whisper.cpp, Ton
// sofort gelöscht — lib/sprache/abschrift.ts), Antwort bauen. Gespeichert, protokolliert oder an ein Modell gegeben wird NICHTS.
import { NextResponse } from 'next/server';
import { zuGross, ZU_GROSS } from '@/lib/zugang/umfang';
import { AnfrageZuGross, bytesBegrenzt } from '@/lib/zugang/json-grenze';
import { weckwortBefehl } from '@/lib/manni/stimme';

export const HOEREN_TON_MAX = 8 * 1024 * 1024;
const laeuft = new Set<string>();
const nein = (fehler: string, status: number) => NextResponse.json({ ok: false, fehler }, { status });

export async function hoerenMoeglichAntwort(): Promise<Response> {
  const { zuhoerenMoeglich } = await import('@/lib/sprache/abschrift');
  return NextResponse.json({ ok: true, moeglich: await zuhoerenMoeglich() }, { headers: { 'Cache-Control': 'no-store' } });
}

/** Ton → Text. Mit `weckName`: ohne den Namen vorne { geweckt: false } OHNE Text. Eine Äußerung je Person gleichzeitig (sonst 429). */
export async function hoerenAntwort(req: Request, person: string, weckName?: string): Promise<Response> {
  if (zuGross(req, HOEREN_TON_MAX)) return ZU_GROSS(HOEREN_TON_MAX);
  const { tonAbschreiben, zuhoerenMoeglich } = await import('@/lib/sprache/abschrift');
  if (!(await zuhoerenMoeglich())) return nein('Zuhören ist auf diesem Server noch nicht eingerichtet.', 503);
  if (laeuft.has(person)) return nein('Ich höre gerade noch das Letzte ab — einen Moment.', 429);
  laeuft.add(person);
  try {
    // Sicherheitsprüfung 19.12. (N1): als Strom mit Grenze lesen, nie erst alles in den Speicher.
    let ton: Uint8Array;
    try { ton = await bytesBegrenzt(req, HOEREN_TON_MAX); } catch (e) { if (e instanceof AnfrageZuGross) return ZU_GROSS(HOEREN_TON_MAX); throw e; }
    if (ton.byteLength < 200) return NextResponse.json(weckName ? { ok: true, geweckt: false } : { ok: true, text: '' });
    const t = await tonAbschreiben(ton);
    if (!t.ok) return nein(t.fehler, 502);
    const kopf = { headers: { 'Cache-Control': 'no-store' } };
    if (!weckName) return NextResponse.json({ ok: true, text: t.text }, kopf);
    const befehl = weckwortBefehl(t.text, weckName);
    return NextResponse.json(befehl === null ? { ok: true, geweckt: false } : { ok: true, geweckt: true, befehl }, kopf);
  } finally {
    laeuft.delete(person);
  }
}
