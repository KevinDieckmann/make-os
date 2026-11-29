// ─── Maki spielt mit uns — Schnittstelle (28.11.) ───────────────────────────
// GET  → Spiele des Haushalts in der Sicht der Person (Wahl der anderen erst nach dem eigenen Eintrag), Ergebnisse, Mutprobe der Woche,
//        Stand der Frage des Tages (nur ja/nein — der Inhalt bleibt im Familien-Weg).
// POST → { aktion } kennen-neu · kennen-spielen · mutprobe-neu · mutprobe-erledigt · rad-neu · rad-drehen.
//        „…-neu“: Maki erfindet per KI (KI-Tor, Kategorie allgemein, keine Daten des Haushalts im Prompt); gesperrt/fehlgeschlagen → Vorrat.
// Nur Haushaltsmitglieder (haushaltVon, streng), Dienstweg ohne Person → 401. Eingeplant wird ein Date über den vorhandenen Familien-Weg.

import { NextResponse } from 'next/server';
import { haushaltVon } from '@/lib/finanzen/haushalt/zugriff';
import { heuteBerlin } from '@/lib/finanzen/haushalt/monat';
import { bauPruefen } from '@/lib/bau/pruefen';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { modellSchranke } from '@/lib/zugang/umfang';
import { kiAus } from '@/lib/datenschutz/ki-lauf';
import { ladeKonten } from '@/lib/zugang/konten';
import { neueKennung } from '@/lib/kennung';
import { ladeFamilie } from '@/lib/familie/speicher';
import { paarAn } from '@/lib/familie/paar';
import { frageHeute, stressAktiv } from '@/lib/familie/gespraeche';
import { ladeGespraeche } from '@/lib/familie/gespraeche-server';
import { ladeSpiele, spielSchreiben } from '@/lib/familie/spiele-server';
import { makiKennen, makiMutprobe, makiRad } from '@/lib/familie/spiele-ki';
import {
  spieleFuerPerson, kennenErgebnis, kennenQuote, wocheVon, ausVorrat, SpielFehler,
  KENNEN_VORRAT, MUTPROBEN_VORRAT, RAD_VORRAT, type MakiSpiele, type SpielOp,
} from '@/lib/familie/spiele';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KEIN = NextResponse.json({ ok: false, fehler: 'Spielen gibt es nur für Konten mit Haushalt.' }, { status: 403 });

async function mitglieder(haushalt: string) {
  const k = await ladeKonten();
  return k.konten.filter(x => x.haushalt === haushalt).map(x => ({ person: x.speicher, name: x.name.split(' ')[0] || x.speicher }));
}

async function antwort(s: MakiSpiele, person: string, haushalt: string, extra: Record<string, unknown> = {}) {
  const mit = await mitglieder(haushalt);
  const personen = mit.map(m => m.person);
  const heute = heuteBerlin();
  const woche = wocheVon(heute);
  let tagesfrage: { text: string; selbst: boolean; andere: boolean } | null = null;
  try {
    const f = await ladeFamilie(haushalt);
    if (paarAn(f.einstellungen.paar, 'tagesfrage')) {
      const heutige = (f.tagesfragen ?? []).filter(a => a.datum === heute);
      // Seit 29.11. dieselbe Frage wie in „Wir“ (Rotation nach Tiefe, Tageswahl, Stressmodus — lib/familie/gespraeche.ts).
      const g = await ladeGespraeche(haushalt);
      const frage = frageHeute(g, (f.tagesfragen ?? []).map(a => ({ datum: a.datum, frageId: a.frageId })), stressAktiv(g.stressphasen, f.stresschecks, heute), heute);
      tagesfrage = { text: frage.text, selbst: heutige.some(a => a.von === person), andere: heutige.some(a => a.von !== person) };
    }
  } catch { tagesfrage = null; }
  const sicht = spieleFuerPerson(s, person);
  return NextResponse.json({
    ok: true, person, mitglieder: mit, heute, woche,
    spiele: { ...sicht, kennen: sicht.kennen.slice(-30).reverse() },
    ergebnisse: Object.fromEntries(s.kennen.slice(-30).map(r => [r.id, kennenErgebnis(r, personen)])),
    quote: kennenQuote(s.kennen, personen),
    mutprobe: s.mutproben.find(m => m.woche === woche) ?? null,
    tagesfrage,
    ...extra,
  });
}

export async function GET(req: Request) {
  const z = await haushaltVon(req);
  if (!z?.haushalt) return z ? KEIN : NextResponse.json({ ok: false, fehler: 'Bitte anmelden.' }, { status: 401 });
  return antwort(await ladeSpiele(z.haushalt), z.person, z.haushalt);
}

export async function POST(req: Request) {
  const z = await haushaltVon(req);
  if (!z?.haushalt) return z ? KEIN : NextResponse.json({ ok: false, fehler: 'Bitte anmelden.' }, { status: 401 });
  const bau = bauPruefen(req);
  if (bau) return bau;
  let b: Record<string, unknown>;
  try { b = await jsonBegrenzt(req, 16_000); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Ungültige Anfrage.' }, { status: 400 }); }
  const { person, haushalt } = z;
  const personen = (await mitglieder(haushalt)).map(m => m.person);
  const alt = await ladeSpiele(haushalt);
  const ki = () => kiAus(req, ['allgemein']);
  let op: SpielOp;
  let quelle: 'maki' | 'vorrat' = 'vorrat';
  try {
    switch (b.aktion) {
      case 'kennen-neu': {
        const schon = alt.kennen.map(r => r.frage);
        const gesperrt = modellSchranke(req);
        const v = gesperrt ? null : await makiKennen(schon, ki());
        if (v) quelle = 'maki';
        const w = v ?? ausVorrat(KENNEN_VORRAT, x => x.frage, schon, Math.random());
        op = { art: 'kennen-neu', id: neueKennung('kr'), frage: w.frage, optionen: w.optionen, quelle };
        break;
      }
      case 'kennen-spielen':
        op = { art: 'kennen-spielen', id: String(b.id ?? ''), selbst: Number(b.selbst), tipp: Number(b.tipp) };
        break;
      case 'mutprobe-neu': {
        const schon = alt.mutproben.map(m => m.text);
        const gesperrt = modellSchranke(req);
        const t = gesperrt ? null : await makiMutprobe(schon, ki());
        if (t) quelle = 'maki';
        op = { art: 'mutprobe-neu', woche: wocheVon(heuteBerlin()), text: t ?? ausVorrat(MUTPROBEN_VORRAT, x => x, schon, Math.random()), quelle };
        break;
      }
      case 'mutprobe-erledigt':
        op = { art: 'mutprobe-erledigt', woche: wocheVon(heuteBerlin()), erledigt: b.erledigt === true };
        break;
      case 'rad-neu': {
        const schon = alt.rad?.ideen.map(i => i.titel) ?? [];
        const gesperrt = modellSchranke(req);
        const ideen = gesperrt ? null : await makiRad(schon, ki());
        if (ideen) quelle = 'maki';
        op = { art: 'rad-neu', ideen: (ideen ?? RAD_VORRAT).map(i => ({ id: neueKennung('ri'), ...i })), quelle };
        break;
      }
      case 'rad-drehen':
        op = { art: 'rad-drehen', zufall: Math.random() };
        break;
      default:
        return NextResponse.json({ ok: false, fehler: 'Unbekannte Aktion.' }, { status: 400 });
    }
    const neu = await spielSchreiben(haushalt, op, person, personen);
    return antwort(neu, person, haushalt, { quelle });
  } catch (e) {
    if (e instanceof SpielFehler) return NextResponse.json({ ok: false, fehler: e.message }, { status: e.status });
    throw e;
  }
}
