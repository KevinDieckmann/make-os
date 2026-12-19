// ─── Vision Control › Abläufe (18.12., Paket F1): geführte Abläufe mit Zustand auf dem Server ───────────────────────────────────────────────
// GET  ?space=business|privat → { ok, bereich, laufend, beendet, weitereBeendet, arten } — die laufenden und die letzten zehn beendeten
//      Abläufe DER PERSON im Modus (nie die einer anderen Person, nie die des anderen Bereichs). `?id=ab-…` → genau einer;
//      `?id=ab-…&schritt=…` → `{ ziel: { href, titel } }` (geprüfte Bühnen-Adresse des Schritts, F3b) oder 404.
//      `?id=ab-…&felder=<Zug>` → `{ felder }` (19.12.: Felder eines Zugs am aktuellen Datensatz) · `?id=ab-…&naechstes=1` → `{ naechstes }` (Vorschlag, startet nichts).
// POST { aktion: 'starten', space, art, … } · { aktion: 'weiter', space, id, schritt: { aktion, … }, stand? } · { aktion: 'abbrechen', space, id, stand? }
// Tor: Haushalt des Inhabers mit Person (Dienstweg ohne Person → 403). Der Bereich kommt IMMER aus `space` (Kopf-Schalter) — ohne ihn 400,
// denn die Bestände liegen je Bereich getrennt und werden nie gemischt gelesen. Ein Konto „nur Business“ bekommt Privat nie (403), ein
// Team-Konto ohne Manni nichts (403). Eine Art startet nur in ihrem Bereich. Geschrieben wird allein über lib/ablauf/server.ts (Stand/409);
// die Wirkungen der Schritte laufen über die bestehenden Routen bzw. als Karte im Freigabe-Stapel.
// Ein Klick aus der eigenen Sitzung zählt wie der Knopf der Seite (`sitzung`); über den Dienstweg (mit Person) gilt das nicht.
import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { etagAus, jsonAntwort, unveraendert } from '@/lib/http/json-antwort';
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { nurHaushalt } from '@/lib/zugang/tor';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { bauPruefen } from '@/lib/bau/pruefen';
import { sichtAus } from '@/lib/zugang/sicht-bereich';
import { leseZugriff } from '@/lib/store/leseprotokoll';
import { ablaeufeLesen, ablaufFelder, ablaufHolen, ablaufSchritt, ablaufStarten, ablaufZugang, naechsterAblaufFuer } from '@/lib/ablauf/server';
import { artenImBereich, artKurz } from '@/lib/ablauf/arten';
import { ABLAUF_GRENZEN, type AblaufBereich, type AblaufMitStand } from '@/lib/ablauf/typen';
import { buehnenAdresseFuer } from '@/lib/manni/buehne-datensatz-server';
import { DATENSATZ_NICHT_DA } from '@/lib/manni/buehne-datensatz';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const KEIN_BEREICH = 'space fehlt — Abläufe gibt es nur innerhalb eines Bereichs (privat oder business).';
const nein = (status: number, fehler: string, mehr: Record<string, unknown> = {}) => NextResponse.json({ ok: false, fehler, error: fehler, ...mehr }, { status });
/** Kennungen der Kontakte, deren Namen diese Antwort zeigt (Lese-Protokoll: nur Kennungen, nie Inhalte). */
const kontaktIds = (l: readonly AblaufMitStand[]): string[] => Array.from(new Set(l.flatMap(a => a.schritte.filter(s => s.ziel?.seite === 'kontakt' && s.ziel.kennung).map(s => s.ziel!.kennung!))));

export async function GET(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  const q = new URL(req.url).searchParams;
  const bereich = sichtAus(q.get('space'));
  if (!bereich) return nein(400, KEIN_BEREICH);
  const id = q.get('id');
  if (id) {
    const r = await ablaufHolen(zugang.person, bereich, id);
    if (!r.ok) return nein(r.status, r.fehler);
    // F3b (18.12.): `&schritt=` → die geprüfte Adresse seines Ziels für die Bühne (Schritt-Leiste). Dieselben Prüfungen wie `ansicht_zeigen`
    // (Existenz, Sicht, Rechte) über `buehnenAdresseFuer` — ohne Ziel oder nicht sichtbar immer derselbe Satz.
    const schrittId = q.get('schritt');
    if (schrittId) {
      const s = r.ablauf.schritte.find(x => x.id === schrittId);
      const ziel = s?.ziel ? await buehnenAdresseFuer(s.ziel, { person: zugang.person, sicht: bereich }) : null;
      if (!ziel) return nein(404, DATENSATZ_NICHT_DA);
      if (s?.ziel?.seite === 'kontakt' && s.ziel.kennung) leseZugriff(req, 'kontakte', { ids: [s.ziel.kennung], anzahl: 1 });
      return NextResponse.json({ ok: true, bereich, ziel: { href: ziel.href, titel: ziel.titel } });
    }
    // 19.12. (Assists): `&felder=<Zug>` → die Felder dieses Zugs am aktuellen Datensatz (Qualifizierung: Fragen + bisherige Antworten des Leads) —
    // nur der eigene laufende Ablauf, gelesen über die Sicht-Stelle der Art; die Antwort geht nur an die Oberfläche, nie an ein Modell.
    const zug = q.get('felder');
    if (zug) {
      const f = await ablaufFelder(zugang.person, bereich, id, zug);
      if (!f.ok) return nein(f.status, f.fehler);
      leseZugriff(req, 'kontakte', { anzahl: 1 });
      return NextResponse.json({ ok: true, bereich, felder: f.felder });
    }
    // 19.12. (Assists): `&naechstes=1` → EIN Vorschlag für den nächsten Ablauf nach diesem abgeschlossenen (reine Regel, lib/ablauf/naechstes.ts) —
    // nur Art, Titel, Zahl; gestartet wird erst per Klick (POST `starten`).
    if (q.get('naechstes')) {
      const n = await naechsterAblaufFuer(zugang.person, bereich, id);
      if (!n.ok) return nein(n.status, n.fehler);
      return NextResponse.json({ ok: true, bereich, naechstes: n.naechstes });
    }
    const ids = kontaktIds([r.ablauf]);
    if (ids.length) leseZugriff(req, 'kontakte', { ids, anzahl: ids.length });
    return NextResponse.json({ ok: true, bereich, ablauf: r.ablauf });
  }
  const r = await ablaeufeLesen(zugang.person, bereich);
  if (!r.ok) return nein(r.status, r.fehler);
  const ids = kontaktIds([...r.laufend, ...r.beendet]);
  if (ids.length) leseZugriff(req, 'kontakte', { ids, anzahl: ids.length });
  const daten = { ok: true, bereich, laufend: r.laufend, beendet: r.beendet, weitereBeendet: r.weitereBeendet, arten: artenImBereich(bereich).map(artKurz) };
  // 19.12.: ETag aus Person, Bereich und Inhalt — der 30-s-Abgleich der Schritt-Leiste bekommt 304, solange sich nichts geändert hat.
  // Das Lese-Protokoll steht schon oben (auch ein 304 ist ein Zugriff).
  const etag = etagAus('ablauf', zugang.person, bereich, createHash('sha256').update(JSON.stringify(daten)).digest('base64url').slice(0, 22));
  return unveraendert(req, etag) ?? jsonAntwort(req, daten, etag);
}

export async function POST(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  const alterBau = bauPruefen(req);
  if (alterBau) return alterBau;
  let b: { aktion?: unknown; space?: unknown; art?: unknown; id?: unknown; stand?: unknown; schritt?: unknown } & Record<string, unknown>;
  try { b = await jsonBegrenzt(req, ABLAUF_GRENZEN.koerper); } catch (e) { return jsonZuGross(e) ?? nein(400, 'Kein gültiges JSON.'); }
  const bereich = sichtAus(typeof b.space === 'string' ? b.space : new URL(req.url).searchParams.get('space')) as AblaufBereich | null | undefined;
  if (!bereich) return nein(400, KEIN_BEREICH);
  const z = await ablaufZugang(zugang.person, bereich);
  if (!z.ok) return nein(z.status, z.fehler);
  const stand = typeof b.stand === 'string' && b.stand ? b.stand : null;
  // Klick der Person in ihrer eigenen Sitzung — über den Dienstweg (auch mit Person) nie.
  const sitzung = !zugang.dienst;

  if (b.aktion === 'starten') {
    const { aktion: _a, space: _s, art, id: _i, stand: _st, schritt: _sc, ...eingabe } = b;
    const r = await ablaufStarten(z.person, bereich, art, eingabe);
    if (!r.ok) return nein(r.status, r.fehler, r.ablauf ? { ablauf: r.ablauf } : {});
    return NextResponse.json({ ok: true, bereich, ablauf: r.ablauf, meldung: r.meldung });
  }
  if (b.aktion === 'weiter' || b.aktion === 'abbrechen') {
    const schritt = b.aktion === 'abbrechen' ? { aktion: 'abbrechen' } : b.schritt;
    if (!schritt || typeof schritt !== 'object' || Array.isArray(schritt) || typeof (schritt as { aktion?: unknown }).aktion !== 'string') return nein(400, 'schritt mit aktion nötig.');
    const r = await ablaufSchritt(z.person, bereich, b.id, schritt as { aktion: string }, { stand, sitzung });
    if (!r.ok) return nein(r.status, r.fehler, r.ablauf ? { ablauf: r.ablauf, ...(r.status === 409 ? { konflikt: true } : {}) } : {});
    return NextResponse.json({ ok: true, bereich, ablauf: r.ablauf, meldung: r.meldung, ...(r.vorschlagId ? { vorschlagId: r.vorschlagId } : {}) });
  }
  return nein(400, 'aktion ist starten, weiter oder abbrechen.');
}
