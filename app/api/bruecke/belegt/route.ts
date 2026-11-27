// ─── Brücke „Belegt“ — die Route der PRIVATEN Instanz (27.11., Private App Etappe 4; Plan PRIVAT_APP_PLAN.md) ────────────────────────
// `GET /api/bruecke/belegt?von=JJJJ-MM-TT&bis=JJJJ-MM-TT&person=<speichername>` — wann ist die Person belegt? Die Business-Instanz liest das in
// ihre Verfügbarkeit (Kapazität, Buchungsseiten, Planen, freie Zeit) und zeigt „Belegt“. Antwort NUR Zeitfenster (von/bis/ganztags, Berliner
// Wandzeit, zusammengefasst) — nie Titel, Ort, Art, Kalender, Notiz, UID.
// Zugang NUR mit dem eigenen eingeschränkten Schlüssel `MAKE_OS_BRUECKE_KEY` (lib/zugang/bruecke.ts, Vorbild HOI/Zulieferer): die Middleware
// prüft ihn zeitkonstant und setzt die Marke; er öffnet nie den Dienstweg und keine andere Route. Ohne Schlüssel gibt es die Route nicht (404),
// in einer Business-Instanz auch nicht (404 über das Register `arten`). Bis ist EXKLUSIV (wie `verfuegbarkeitFuer`), höchstens 62 Tage.
// Keine Schreibwege. Gedrosselt je Netz; Lese-Protokoll (`bruecke`) nur mit Zähler.

import { NextResponse } from 'next/server';
import { istBruecke } from '@/lib/zugang/tor';
import { BRUECKE_ANTWORT_MARKE as ANTWORT_MARKE } from '@/lib/zugang/bruecke';
import { instanzArt } from '@/lib/instanz/art';
import { ladeKonten } from '@/lib/zugang/konten';
import { pruefe, fehlschlag, adresseNetz } from '@/lib/zugang/drossel';
import { verfuegbarkeitFuer } from '@/lib/kalender/verfuegbarkeit';
import { zeitraumPruefen, fensterAusVerfuegbarkeit, antwortBauen } from '@/lib/bruecke/belegt';
import { leseZugriff } from '@/lib/store/leseprotokoll';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Die Marke an jeder echten Antwort (lib/zugang/bruecke.ts): der Leser unterscheidet damit „Person unbekannt“ von „Route gibt es nicht“ (404 ohne Marke = Ausfall).
const BUDGET = 600; // Aufrufe je 15 Minuten und Netz — die Business-Instanz cacht 5 Minuten je Person und Zeitraum

const nichtDa = (mitMarke = false) => NextResponse.json({ ok: false, error: 'Nicht gefunden', fehler: 'Nicht gefunden' }, { status: 404, ...(mitMarke ? { headers: { [ANTWORT_MARKE]: '1' } } : {}) });

export async function GET(req: Request) {
  if (!istBruecke(req)) return nichtDa();
  if (instanzArt() === 'business') return nichtDa();
  const netz = `bruecke:${adresseNetz(req)}`;
  const zu = pruefe(netz);
  if (!zu.erlaubt) return NextResponse.json({ ok: false, error: 'Zu viele Anfragen.', fehler: 'Zu viele Anfragen.' }, { status: 429, headers: { 'Retry-After': String(zu.warteSek) } });
  fehlschlag(netz, Date.now(), BUDGET);

  const u = new URL(req.url).searchParams;
  const z = zeitraumPruefen(u.get('person'), u.get('von'), u.get('bis'));
  if (!z.ok) return NextResponse.json({ ok: false, error: z.fehler, fehler: z.fehler }, { status: 400 });
  // Nur Konten dieser Instanz — sonst 404 ohne Hinweis (nur die Marke sagt dem Leser „Route da, Person nicht“).
  if (!(await ladeKonten()).konten.some(k => k.speicher === z.person)) return nichtDa(true);

  const v = await verfuegbarkeitFuer(z.person, z.von, z.bis);
  const belegt = fensterAusVerfuegbarkeit(v);
  leseZugriff(req, 'bruecke', { betroffen: z.person, anzahl: belegt.length });
  return NextResponse.json(antwortBauen(z, belegt, new Date()), { headers: { [ANTWORT_MARKE]: '1', 'Cache-Control': 'no-store' } });
}
