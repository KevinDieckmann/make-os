// ─── „Unser Rhythmus“ + „Unser Jahr“ — nur lesen (28.11., paar-rhythmus) ─────
// GET → { rhythmus (vier Ebenen, lib/familie/rhythmus.ts), rueckblick: { monat, vormonat, jahr } (lib/familie/rueckblick.ts) }.
// Alles abgeleitet aus Beständen in der Sicht der Person (`familieFuerPerson` — die EINE Filterstelle; „nur ich“ zählt im Rückblick nie),
// dazu nur „hast du im Wochen-/Monats-Check schon geantwortet?“. Liest nur, schreibt nie (auch ohne Familien-Bestand).
// Nur Haushaltsmitglieder (haushaltVon, streng): ohne Haushalt 403, ohne Sitzung 401.

import { NextResponse } from 'next/server';
import { haushaltVon, personStreng } from '@/lib/finanzen/haushalt/zugriff';
import { heuteBerlin } from '@/lib/finanzen/haushalt/monat';
import { loadJson } from '@/lib/store/local-db';
import { familieName, startBestand } from '@/lib/familie/speicher';
import { familieFuerPerson } from '@/lib/familie/logik';
import { ladeCheck } from '@/lib/familie/wochen-check-server';
import { ladeMonatsCheck } from '@/lib/familie/monats-check-server';
import { wocheVon } from '@/lib/familie/spiele';
import { rhythmusBauen } from '@/lib/familie/rhythmus';
import { monatsRueckblick, jahresRueckblick } from '@/lib/familie/rueckblick';
import { WEG } from '@/lib/wege';
import type { Familie } from '@/lib/familie/typen';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const vormonat = (m: string) => { const [j, mo] = m.split('-').map(Number); return mo === 1 ? `${j - 1}-12` : `${j}-${String(mo - 1).padStart(2, '0')}`; };

export async function GET(req: Request) {
  const z = await haushaltVon(req);
  if (!z?.haushalt) return personStreng(req) ? NextResponse.json({ ok: false, fehler: 'Den Rhythmus gibt es nur für Konten mit Haushalt.' }, { status: 403 })
    : NextResponse.json({ ok: false, fehler: 'Bitte anmelden.' }, { status: 401 });
  const jetzt = new Date();
  const heute = heuteBerlin(jetzt);
  const roh = await loadJson<Familie>(familieName(z.haushalt));
  const f = familieFuerPerson({ ...startBestand(jetzt.toISOString()), ...(roh ?? {}) }, z.person);
  const woche = wocheVon(heute);
  const monat = heute.slice(0, 7);
  const [wc, mc] = await Promise.all([ladeCheck(z.haushalt), ladeMonatsCheck(z.haushalt)]);
  const rhythmus = rhythmusBauen({
    familie: f, person: z.person, heute, jetzt: jetzt.toISOString(), wirLink: WEG.familie('wir'),
    wochenCheckEigen: !!wc.wochen.find(w => w.woche === woche)?.eintraege.some(e => e.person === z.person),
    monatsCheckEigen: !!mc.monate.find(m => m.monat === monat)?.eintraege.some(e => e.person === z.person),
  });
  return NextResponse.json({
    ok: true, heute, rhythmus,
    rueckblick: { monat: monatsRueckblick(f, monat), vormonat: monatsRueckblick(f, vormonat(monat)), jahr: { jahr: Number(heute.slice(0, 4)), monate: jahresRueckblick(f, Number(heute.slice(0, 4))) } },
  });
}
