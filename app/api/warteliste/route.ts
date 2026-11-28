// ─── Warteliste der privaten App — die Schnittstelle (28.11., Landingpage `/willkommen`) ────────────────────────────────────────────
// POST (ohne Sitzung, middleware.ts `landingOffen`): { namen, email, wer?, kenntnisnahme: true, stempel, webseite (Honigtopf, leer) }
//        → { ok: true, text } — dieselbe Antwort, ob neu oder schon auf der Liste (dann aktualisiert). Handelt nie als Person.
//        Schutz: Drossel je Netz, Honigtopf + signierter Formular-Stempel (≥ 3 s, ≤ 2 h), Körper ≤ 8 KB (413), Felder nie gekürzt (413).
//        Landing aus (lib/instanz/landing.ts) oder kein Verantwortlicher eingerichtet → 404. Keine Mail, kein Modellaufruf.
// GET    nur Inhaber (Sitzung): { ok, eintraege } — für Einstellungen › Warteliste.
// DELETE nur Inhaber (Sitzung): { id } → entfernt den Eintrag.

import { NextResponse } from 'next/server';
import { pruefe, fehlschlag, adresseNetz } from '@/lib/zugang/drossel';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { nurInhaber, nurDerInhaber } from '@/lib/zugang/tor';
import { bauPruefen } from '@/lib/bau/pruefen';
import { ausfuellZeitOk } from '@/lib/kalender/buchung';
import { landingAn } from '@/lib/instanz/landing';
import { DANKE_TEXT, GRENZEN, NICHT_ANGENOMMEN, WartelisteVoll, eingabePruefen } from '@/lib/warteliste/regeln';
import { ladeWarteliste, stempelZeit, wartelisteBereit, wartelisteEintragen, wartelisteLoeschen } from '@/lib/warteliste/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KOPF = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };
const antwort = (body: Record<string, unknown>, status = 200, extra: Record<string, string> = {}) => NextResponse.json(body, { status, headers: { ...KOPF, ...extra } });
const NICHT_DA = { ok: false, fehler: 'Die Warteliste gibt es hier gerade nicht.' };
/** Anfragen je Netz und Viertelstunde frei, danach wächst die Wartezeit. */
const SENDEN_FREI = 6;
const ID_OK = /^wl-[a-z0-9-]{1,60}$/;

export async function POST(req: Request) {
  const netz = adresseNetz(req);
  if (!(await wartelisteBereit())) return antwort(NICHT_DA, 404);
  let b: Record<string, unknown>;
  try { b = await jsonBegrenzt(req, GRENZEN.koerper); } catch (x) { return jsonZuGross(x) ?? antwort({ ok: false, fehler: 'Kein JSON.' }, 400); }
  if (!b || typeof b !== 'object' || Array.isArray(b)) return antwort({ ok: false, fehler: 'Kein JSON.' }, 400);

  const schluessel = `warteliste:${netz}`;
  const p = pruefe(schluessel);
  if (!p.erlaubt) return antwort({ ok: false, fehler: `Zu viele Anfragen auf einmal — bitte in ${Math.max(1, Math.ceil(p.warteSek / 60))} Min. noch einmal.` }, 429, { 'Retry-After': String(p.warteSek) });
  fehlschlag(schluessel, Date.now(), SENDEN_FREI);

  if (typeof b.webseite === 'string' && b.webseite.trim()) return antwort({ ok: false, fehler: NICHT_ANGENOMMEN }, 400);
  const geladen = stempelZeit(b.stempel);
  if (geladen === null || !ausfuellZeitOk(geladen, Date.now())) return antwort({ ok: false, fehler: NICHT_ANGENOMMEN }, 400);
  const e = eingabePruefen(b);
  if (!e.ok) return antwort({ ok: false, fehler: e.fehler }, e.status);

  try { await wartelisteEintragen(e.eingabe); } catch (x) {
    if (x instanceof WartelisteVoll) return antwort({ ok: false, fehler: 'Die Warteliste ist gerade voll. Bitte später noch einmal versuchen.' }, 413);
    console.error('[warteliste] Eintragen:', x instanceof Error ? x.message.slice(0, 120) : 'Fehler');
    return antwort({ ok: false, fehler: 'Eure Anfrage ließ sich gerade nicht speichern. Bitte in ein paar Minuten noch einmal versuchen.' }, 503);
  }
  return antwort({ ok: true, text: DANKE_TEXT });
}

export async function GET(req: Request) {
  if (!(await nurInhaber(req))) return nurDerInhaber();
  return antwort({ ok: true, an: landingAn(), eintraege: await ladeWarteliste() });
}

export async function DELETE(req: Request) {
  if (!(await nurInhaber(req))) return nurDerInhaber();
  const bau = bauPruefen(req);
  if (bau) return bau;
  let b: Record<string, unknown>;
  try { b = await jsonBegrenzt(req, 1024); } catch (x) { return jsonZuGross(x) ?? antwort({ ok: false, fehler: 'Kein JSON.' }, 400); }
  const id = typeof b?.id === 'string' ? b.id : '';
  if (!ID_OK.test(id)) return antwort({ ok: false, fehler: 'Unbekannter Eintrag.' }, 400);
  if (!(await wartelisteLoeschen(id))) return antwort({ ok: false, fehler: 'Eintrag nicht gefunden.' }, 404);
  return antwort({ ok: true });
}
