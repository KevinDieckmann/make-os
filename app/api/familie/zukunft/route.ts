// ─── Ziele & Zukunft zu zweit — Schnittstelle (29.11., Private App Etappe C) ─────────────────────────────────────────────────────
// GET   → Zielkarten, Traumkarten (Visionboard), Grenzkarte, „Woher wir kommen“, Briefe in der SICHT der Person (lib/familie/zukunft.ts
//         `zukunftFuerPerson`: persönliche Ziele anderer nur geteilt, Traum-Entwürfe anderer nie, versiegelte Briefe ohne Text), je Eintrag
//         `stand`, dazu Konflikte, Überschneidungen, Fälliges, nächste Schritte und Makis Interview (Regelwerk).
// PATCH → { ops: [{ bereich, op: 'upsert'|'weg', eintrag?, id?, stand? }] } — veralteter Stand 409 mit `konflikte`, zu lang/zu viele 413.
// Nur Haushaltsmitglieder (haushaltVon, streng; „nur Business“ hat keinen Haushaltszugang), ohne Haushalt 403, ohne Sitzung 401.

import { NextResponse } from 'next/server';
import { haushaltVon, personStreng } from '@/lib/finanzen/haushalt/zugriff';
import { bauPruefen } from '@/lib/bau/pruefen';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { localDay } from '@/lib/zeit';
import { ZukunftFehler } from '@/lib/familie/zukunft-grund';
import { zukunftFuerPerson, type Zukunft, type ZukunftOp } from '@/lib/familie/zukunft';
import { INTERVIEW } from '@/lib/familie/traumkarte';
import { ladeZukunft, zukunftSchreiben, mitgliederVon, fp } from '@/lib/familie/zukunft-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const kein = (req: Request) => personStreng(req)
  ? NextResponse.json({ ok: false, fehler: 'Ziele & Zukunft gibt es nur für Konten mit Haushalt.' }, { status: 403 })
  : NextResponse.json({ ok: false, fehler: 'Bitte anmelden.' }, { status: 401 });

async function antwort(z: Zukunft, person: string, haushalt: string) {
  const heute = localDay();
  return NextResponse.json({ ok: true, person, heute, mitglieder: await mitgliederVon(haushalt), interview: INTERVIEW, ...zukunftFuerPerson(z, person, heute, fp) });
}

export async function GET(req: Request) {
  const z = await haushaltVon(req);
  if (!z?.haushalt) return kein(req);
  return antwort(await ladeZukunft(z.haushalt), z.person, z.haushalt);
}

export async function PATCH(req: Request) {
  const z = await haushaltVon(req);
  if (!z?.haushalt) return kein(req);
  const bau = bauPruefen(req);
  if (bau) return bau;
  let b: { ops?: unknown };
  try { b = await jsonBegrenzt(req, 120_000); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Ungültige Anfrage.' }, { status: 400 }); }
  try {
    const neu = await zukunftSchreiben(z.haushalt, (Array.isArray(b.ops) ? b.ops : []) as ZukunftOp[], z.person);
    return antwort(neu, z.person, z.haushalt);
  } catch (e) {
    if (e instanceof ZukunftFehler) {
      // 409: der aktuelle Stand in der Sicht der Person geht mit — die eigene Fassung bleibt im Browser stehen.
      const extra = e.status === 409 ? { konflikte: e.konflikte ?? [], aktuell: zukunftFuerPerson(await ladeZukunft(z.haushalt), z.person, localDay(), fp) } : {};
      return NextResponse.json({ ok: false, fehler: e.message, ...extra }, { status: e.status });
    }
    throw e;
  }
}
