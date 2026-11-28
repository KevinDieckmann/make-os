// ─── Sparziele zu zweit — Schnittstelle (28.11., private Instanz; gilt auch in voll) ─────────────────────────────────────────
// GET   → die Sparziele des Haushalts (aktive und archivierte), je Eintrag `geaendert` = Stand.
// PATCH { ops: [{ op: 'anlegen' | 'aendern' | 'einzahlen' | 'archivieren' | 'loeschen', id?, stand?, … }] }
//         → alles oder nichts in EINER Sperre; veralteter Stand → 409 mit dem aktuellen Bestand, Grenzen → 413.
// Tor: private Haushaltsfinanzen (`privatFinanzZugang`) — Konto „nur Business“ und ein anderer Haushalt bekommen 403.

import { NextResponse } from 'next/server';
import { privatFinanzZugang, keinFinanzZugang } from '@/lib/zugang/tor';
import { bauPruefen } from '@/lib/bau/pruefen';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { leseZugriff } from '@/lib/store/leseprotokoll';
import { localDay } from '@/lib/zeit';
import { ladeSparziele, sparzieleSchreiben } from '@/lib/finanzen/sparziele-server';
import { opsLesen, SparzielFehler, type SparzieleBestand } from '@/lib/finanzen/sparziele';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const antwort = (b: SparzieleBestand, status = 200, extra: Record<string, unknown> = {}) =>
  NextResponse.json({ ok: status === 200, heute: localDay(), ziele: b.ziele, ...extra }, { status });

export async function GET(req: Request) {
  const z = await privatFinanzZugang(req);
  if (!z) return keinFinanzZugang();
  leseZugriff(req, 'haushalt', { anzahl: 1 });
  return antwort(await ladeSparziele(z.haushalt));
}

export async function PATCH(req: Request) {
  const z = await privatFinanzZugang(req);
  if (!z) return keinFinanzZugang();
  const bau = bauPruefen(req);
  if (bau) return bau;
  let b: { ops?: unknown };
  try { b = await jsonBegrenzt(req, 64_000); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Kein gültiges JSON.' }, { status: 400 }); }
  try {
    const ops = opsLesen(b?.ops);
    return antwort(await sparzieleSchreiben(z.haushalt, ops, z.person));
  } catch (e) {
    if (!(e instanceof SparzielFehler)) {
      console.error('[sparziele PATCH]', e instanceof Error ? e.message : e);
      return NextResponse.json({ ok: false, fehler: 'Nicht gespeichert — unerwarteter Fehler beim Schreiben.' }, { status: 500 });
    }
    // Konflikt/fehlt: den aktuellen Bestand mitgeben, damit die Oberfläche neu zeigen kann.
    if (e.status === 409 || e.status === 404) return antwort(await ladeSparziele(z.haushalt), e.status, { fehler: e.message, konflikt: e.id ?? null });
    return NextResponse.json({ ok: false, fehler: e.message }, { status: e.status });
  }
}
