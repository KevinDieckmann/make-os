// ─── Push aufs Handy — Abo je Person und Gerät (18.12., Vision Control als Handy-App) ───────────────────────────────────────────────
// GET  → { ok, eingerichtet, schluessel, abos: [{ id, geraet, angelegt }] } — ob die Instanz Push kann (VAPID-Schlüssel in der Umgebung), der
//        ÖFFENTLICHE Schlüssel fürs Abonnieren und die eigenen Geräte (nie Adresse, Schlüssel oder Geheimnis eines Abos). Lesen schreibt nie.
// POST { aktion: 'an', abo, geraet }      → dieses Gerät einschalten (Abo aus `PushSubscription.toJSON()`; nur bekannte Push-Dienste)
// POST { aktion: 'aus', id | endpoint }   → ein eigenes Gerät ausschalten
// POST { aktion: 'test' }                 → ein neutraler Test-Push an die EIGENEN Geräte
// Nur die Person selbst (Sitzung, Haushalt des Inhabers): kein Personen-Parameter, der Dienstweg bekommt 403 (`eigenePerson`). Ohne Schlüssel
// ist Push aus: `an`/`test` → 409 „Push nicht eingerichtet“, `aus` geht immer.

import { NextResponse } from 'next/server';
import { eigenePerson } from '@/lib/zugang/tor';
import { fehlschlag, pruefe } from '@/lib/zugang/drossel';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { aboAus as aboPruefen, aboSicht, PUSH_KOERPER_BYTES, PUSH_TEST } from '@/lib/push/regeln';
import { vapidAusUmgebung, vapidKontakt } from '@/lib/push/krypto';
import { aboAn, aboAus, abosVon } from '@/lib/push/speicher';
import { pushAnPerson, PUSH_NICHT_EINGERICHTET } from '@/lib/push/senden';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KEIN_CACHE = { 'Cache-Control': 'no-store' };
const fehler = (text: string, status: number) => NextResponse.json({ ok: false, fehler: text }, { status, headers: KEIN_CACHE });
const eingerichtet = () => !!vapidAusUmgebung() && !!vapidKontakt();

export async function GET(req: Request) {
  const z = await eigenePerson(req);
  if (z instanceof NextResponse) return z;
  const v = vapidAusUmgebung();
  const an = !!v && !!vapidKontakt();
  return NextResponse.json({ ok: true, eingerichtet: an, schluessel: an ? v!.oeffentlich : null, abos: (await abosVon(z.person)).map(aboSicht) }, { headers: KEIN_CACHE });
}

export async function POST(req: Request) {
  const z = await eigenePerson(req, true);
  if (z instanceof NextResponse) return z;
  let b: { aktion?: unknown; abo?: unknown; geraet?: unknown; id?: unknown; endpoint?: unknown };
  try { b = await jsonBegrenzt(req, PUSH_KOERPER_BYTES); } catch (e) { return jsonZuGross(e) ?? fehler('Kein gültiges JSON.', 400); }
  if (!b || typeof b !== 'object') return fehler('Kein gültiges JSON.', 400);

  if (b.aktion === 'aus') {
    const id = typeof b.id === 'string' && /^pa-[a-z0-9-]{4,60}$/.test(b.id) ? b.id : undefined;
    const endpoint = typeof b.endpoint === 'string' && b.endpoint.length <= 1024 ? b.endpoint : undefined;
    if (!id && !endpoint) return fehler('id oder endpoint fehlt.', 400);
    const entfernt = await aboAus(z.person, { id, endpoint });
    return NextResponse.json({ ok: true, entfernt, abos: (await abosVon(z.person)).map(aboSicht) }, { headers: KEIN_CACHE });
  }
  if (b.aktion === 'an') {
    if (!eingerichtet()) return fehler(`${PUSH_NICHT_EINGERICHTET} — auf dieser Instanz fehlen die Schlüssel. Nichts gespeichert.`, 409);
    const p = aboPruefen(b.abo, b.geraet);
    if (!p.ok) return fehler(p.fehler, p.status);
    const r = await aboAn(z.person, p.abo);
    if (!r.ok) return fehler(r.fehler, r.status);
    return NextResponse.json({ ok: true, abos: r.bestand.abos.map(aboSicht) }, { headers: KEIN_CACHE });
  }
  if (b.aktion === 'test') {
    if (!eingerichtet()) return fehler(`${PUSH_NICHT_EINGERICHTET}.`, 409);
    // Sicherheitsprüfung 19.12. (N8): Test-Pushes gedrosselt (je Person, 5 frei je Viertelstunde, danach wachsende Pause).
    const bremse = `push-test:${z.person}`;
    const d = pruefe(bremse);
    if (!d.erlaubt) return fehler(`Gerade genug getestet — bitte in ${Math.ceil(d.warteSek / 60)} Min. noch einmal.`, 429);
    fehlschlag(bremse, Date.now(), 5);
    const r = await pushAnPerson(z.person, PUSH_TEST);
    return NextResponse.json({ ok: r.ok, gesendet: r.gesendet, entfernt: r.entfernt, ...(r.grund ? { grund: r.grund } : {}) }, { headers: KEIN_CACHE });
  }
  return fehler('Unbekannte Aktion.', 400);
}
