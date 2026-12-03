// ─── Raum „Reden“ — Schnittstelle (30.11., KOMMUNIKATION_PLAN.md) ────────────────────────────────────────────────────────────────────
// GET  → die Sicht der Person (`redenMitStand`): Regeln, Redezeit (mit nächstem Termin), Anfragen, Pausen, Runden (nur die eigenen), Vereinbarungen,
//        Themenvorschläge (ohne Modell). Klein — die laufende Runde fragt alle 3 s nach.
// POST → { aktion, … } (lib/familie/reden-schreiben.ts). Änderungen mit Stand (409), Grenzen 413.
// Nur Haushaltsmitglieder per Sitzung (haushaltVon; „nur Business“ → 403), Dienstweg 403. Nichts geht an die KI. Glocke ohne Inhalt —
// nie das Thema einer Anfrage, nie wer pausiert hat; Telegram sagt nur „Neues in Reden“.

import { NextResponse } from 'next/server';
import { haushaltVon } from '@/lib/finanzen/haushalt/zugriff';
import { heuteBerlin } from '@/lib/finanzen/haushalt/monat';
import { istDienst } from '@/lib/zugang/dienst';
import { bauPruefen } from '@/lib/bau/pruefen';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { melde } from '@/lib/meldungen/melden';
import { WEG } from '@/lib/wege';
import { naechsteRedezeit, pauseAktiv, themenVorschlaege, giltFuer, aufnahmeGilt, BERATUNG_HINWEIS, type PaarReden } from '@/lib/familie/reden';
import { RedenFehler, redenMitStand } from '@/lib/familie/reden-schreiben';
import { ladeReden, redenSchreiben, redenMitglieder } from '@/lib/familie/reden-server';
import { abschriftLoeschen, zuhoerenMoeglich } from '@/lib/familie/reden-abschrift';
import { ladeGespraeche } from '@/lib/familie/gespraeche-server';
import { wocheDes } from '@/lib/familie/gespraeche';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function zugang(req: Request) {
  if (istDienst(req)) return { fehler: NextResponse.json({ ok: false, fehler: 'Reden ist nur für Menschen.' }, { status: 403 }) };
  const z = await haushaltVon(req);
  if (!z?.haushalt) return { fehler: z ? NextResponse.json({ ok: false, fehler: 'Reden gibt es nur für Konten mit Haushalt.' }, { status: 403 }) : NextResponse.json({ ok: false, fehler: 'Bitte anmelden.' }, { status: 401 }) };
  return { z: z as { person: string; haushalt: string } };
}

const mitglieder = redenMitglieder;

/** Berliner Uhrzeit „HH:MM“. */
const uhrBerlin = (d = new Date()) => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);

async function antwort(g: PaarReden, person: string, haushalt: string) {
  const mit = await mitglieder(haushalt);
  const personen = mit.map(m => m.person);
  const heute = heuteBerlin(), jetzt = new Date().toISOString();
  let vorhaben: string | null = null;
  try { vorhaben = (await ladeGespraeche(haushalt)).wochen.find(w => w.woche === wocheDes(heute))?.vorhaben?.text ?? null; } catch { /* ohne Wochengespräch keine Idee daraus */ }
  const sicht = redenMitStand(g, person, personen);
  const pause = pauseAktiv(g.pausen, jetzt);
  return NextResponse.json({
    ok: true, person, heute, jetzt, mitglieder: mit,
    ...sicht,
    redezeitNaechste: g.redezeit ? naechsteRedezeit(g.redezeit, heute, uhrBerlin()) : null,
    redezeitGilt: g.redezeit ? giltFuer(g.redezeit.zustimmung, personen) : false,
    pause: pause ? { ...pause, eigen: pause.von === person } : null,
    themen: themenVorschlaege(g, person, heute, vorhaben),
    beratung: BERATUNG_HINWEIS,
    zuhoeren: await zuhoerenMoeglich().catch(() => false),
  }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(req: Request) {
  const { z, fehler } = await zugang(req);
  if (!z) return fehler;
  return antwort(await ladeReden(z.haushalt), z.person, z.haushalt);
}

export async function POST(req: Request) {
  const { z, fehler } = await zugang(req);
  if (!z) return fehler;
  const bau = bauPruefen(req);
  if (bau) return bau;
  let b: Record<string, unknown>;
  try { b = await jsonBegrenzt(req, 16_000); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Ungültige Anfrage.' }, { status: 400 }); }
  if (!b || typeof b !== 'object' || Array.isArray(b)) return NextResponse.json({ ok: false, fehler: 'Ungültige Anfrage.' }, { status: 400 });
  const personen = (await mitglieder(z.haushalt)).map(m => m.person);
  try {
    const r = await redenSchreiben(z.haushalt, b, { person: z.person, personen, jetzt: new Date().toISOString() });
    const n = r.neu;
    // „Maki hört zu“: Zustimmung zurückgezogen, Runde beendet oder abgebrochen → die Abschrift ist im selben Zug weg; abgelaufene auch.
    const rid = typeof b.id === 'string' ? b.id : '';
    const rr = rid && String(b.aktion ?? '').startsWith('runde-') ? r.reden.runden.find(x => x.id === rid) : undefined;
    const jetzt = new Date().toISOString();
    if (rr && !aufnahmeGilt(rr)) await abschriftLoeschen(z.haushalt, rr.id, jetzt);
    else await abschriftLoeschen(z.haushalt, null, jetzt);
    if (n) {
      const link = n.art === 'runde' ? WEG.reden(n.id) : WEG.reden();
      const titel = n.art === 'anfrage' ? 'Eine Gesprächs-Anfrage' : n.art === 'antwort' ? 'Antwort auf deine Gesprächs-Anfrage'
        : n.art === 'pause' ? 'Kurze Pause — ihr redet später weiter' : n.art === 'runde' ? 'Einladung zu einer Gesprächsrunde' : 'Neues bei euren Gesprächsregeln';
      const an = Array.isArray(n.an) ? n.an : [n.an];
      for (const p of an) await melde({ an: p, art: 'familie', titel, link, von: z.person, bezug: { art: 'familie', id: 'id' in n ? n.id : 'reden-regeln' } });
    }
    return antwort(r.reden, z.person, z.haushalt);
  } catch (e) {
    if (e instanceof RedenFehler) return NextResponse.json({ ok: false, fehler: e.message }, { status: e.status });
    throw e;
  }
}
