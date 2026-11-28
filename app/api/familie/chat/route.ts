// ─── Chat zu zweit — Schnittstelle (28.11.) ─────────────────────────────────────────────────────────────────────────────────
// GET              → jüngste zwei Monate { nachrichten, mitglieder, gelesen, aelter, stand }
// GET ?vor=JJJJ-MM → zwei Monate davor (ältere laden)
// GET ?warte=<stand> → wartet höchstens 25 s auf eine Änderung (kein Abfragen im Sekundentakt), dann wie GET
// POST { aktion: 'senden', id: 'ch-<uuid>', text, antwortAuf? } | { aktion: 'aendern', id, text, monat? } | { aktion: 'entfernen', id, monat? }
//      | { aktion: 'gelesen', bis }
// Nur Haushaltsmitglieder (haushaltVon), ohne Sitzung 401, Dienstweg/ZOE nie (keine Person aus dem Kopf ohne Sitzung).
// Nach dem Senden: Glocke an die anderen — Titel ohne Inhalt, Telegram neutral über die Art „familie“.

import { NextResponse } from 'next/server';
import { haushaltVon } from '@/lib/finanzen/haushalt/zugriff';
import { istDienst } from '@/lib/zugang/dienst';
import { bauPruefen } from '@/lib/bau/pruefen';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { ladeKonten } from '@/lib/zugang/konten';
import { melde } from '@/lib/meldungen/melden';
import { WEG } from '@/lib/wege';
import { chatLesen, chatSchreiben, chatGelesen, chatWarten } from '@/lib/familie/chat-server';
import { ChatFehler, ungelesen, type ChatOp } from '@/lib/familie/chat';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KEIN = () => NextResponse.json({ ok: false, fehler: 'Den Chat gibt es nur für Konten mit Haushalt.' }, { status: 403 });
const ANMELDEN = () => NextResponse.json({ ok: false, fehler: 'Bitte anmelden.' }, { status: 401 });
const WARTE_MS = 25_000;

async function zugang(req: Request) {
  if (istDienst(req)) return { fehler: NextResponse.json({ ok: false, fehler: 'Den Chat lesen und schreiben nur Menschen.' }, { status: 403 }) };
  const z = await haushaltVon(req);
  if (!z?.haushalt) return { fehler: z ? KEIN() : ANMELDEN() };
  return { z };
}

async function mitglieder(haushalt: string) {
  const konten = (await ladeKonten()).konten;
  return konten.filter(k => k.haushalt === haushalt && k.finanzRecht !== 'business').map(k => ({ person: k.speicher, name: k.name.split(' ')[0] || k.speicher }));
}

async function antwort(haushalt: string, person: string, vor?: string, extra: Record<string, unknown> = {}) {
  const s = await chatLesen(haushalt, vor);
  return NextResponse.json({
    ok: true, person, mitglieder: await mitglieder(haushalt),
    nachrichten: s.nachrichten, gelesen: s.kopf.gelesen, aelter: s.aelter, stand: s.stand,
    ungelesen: ungelesen(s.nachrichten, person, s.kopf.gelesen[person]),
    ...extra,
  }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(req: Request) {
  const { z, fehler } = await zugang(req);
  if (!z) return fehler;
  const u = new URL(req.url);
  const warte = u.searchParams.get('warte');
  const vor = u.searchParams.get('vor') ?? undefined;
  if (warte && !vor) {
    const jetzt = await chatLesen(z.haushalt);
    if (jetzt.stand === warte) await chatWarten(z.haushalt, WARTE_MS, req.signal);
  }
  return antwort(z.haushalt, z.person, vor);
}

export async function POST(req: Request) {
  const { z, fehler } = await zugang(req);
  if (!z) return fehler;
  const bau = bauPruefen(req);
  if (bau) return bau;
  let b: Record<string, unknown>;
  try { b = await jsonBegrenzt(req, 16_000); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Ungültige Anfrage.' }, { status: 400 }); }
  try {
    if (b.aktion === 'gelesen') {
      const bis = typeof b.bis === 'string' && !Number.isNaN(Date.parse(b.bis)) ? new Date(Math.min(Date.parse(b.bis), Date.now())).toISOString() : new Date().toISOString();
      await chatGelesen(z.haushalt, z.person, bis);
      return antwort(z.haushalt, z.person);
    }
    if (b.aktion !== 'senden' && b.aktion !== 'aendern' && b.aktion !== 'entfernen') return NextResponse.json({ ok: false, fehler: 'Unbekannte Aktion.' }, { status: 400 });
    const op = { aktion: b.aktion, id: String(b.id ?? ''), text: b.text, antwortAuf: b.antwortAuf } as ChatOp;
    const r = await chatSchreiben(z.haushalt, op, z.person, b.monat);
    if (op.aktion === 'senden' && !r.schonDa) {
      for (const m of await mitglieder(z.haushalt)) {
        if (m.person === z.person) continue;
        // Eine ungelesene Meldung je Person reicht — dieselbe Art + Bezug ersetzt die vorige.
        try { await melde({ an: m.person, art: 'familie', titel: 'Neue Nachricht im Chat', link: WEG.chat(), von: z.person, bezug: { art: 'familie', id: `chat-${z.haushalt}` } }); } catch { /* Glocke bricht nichts ab */ }
      }
    }
    return antwort(z.haushalt, z.person, undefined, { nachricht: r.nachricht });
  } catch (e) {
    if (e instanceof ChatFehler) return NextResponse.json({ ok: false, fehler: e.message }, { status: e.status });
    throw e;
  }
}
