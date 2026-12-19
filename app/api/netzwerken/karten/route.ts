// ─── Netzwerken · Meine Visitenkarten (02.10., Paket B) ─────────────────────────
// GET   → { ok, karten (mit `stand`), gesellschaften (Firma-Vorschläge), konto { name, email } }
// PATCH { ops: [{ op: 'upsert', eintrag, stand? } | { op: 'teil', id, felder, stand? } | { op: 'delete', id, stand? }] }
//       → { ok, karten } · 409 mit `konflikte` und dem aktuellen Stand, wenn inzwischen jemand geändert hat
//         (zweites Gerät!) · 400 mit einem Satz je ungültigem Feld · 413 bei zu vielen Änderungen/Profilen (nie gekürzt).
// Je Person ein Bestand (`visitenkarten--<person>`): die Person kommt aus der Sitzung, nie aus dem Body — fremde Profile
// sind nicht erreichbar. AUSNAHME (Kevin 02.10.): `?fuer=<person>` — die Inhaberin/der Inhaber des Haushalts darf Profile für eine
// andere Person DES HAUSHALTS anlegen und bearbeiten (für eine Person ohne eigene Pflege); alle anderen bekommen 403, auch wer nur im
// Haushalt ist. Seit 09.10. (R9 — mehrere gleichwertige Inhaber): nie für einen ANDEREN Inhaber — der pflegt seine Karten selbst
// (Inhaber heißt Verwaltung für Mitglieder, nicht Einsicht in die persönlichen Bestände des anderen Inhabers).
// Das Protokoll (listePatchen) nennt Kennung + Feldnamen und `wer` = die schreibende Person, nie Werte. Zugang nur mit Haushalt
// (wie Familie) UND nur von Hand angemeldet: der Dienstweg (Manni, Takt, Skripte) bekommt 403 — wie /api/netzwerken (03.10.); ein
// Visitenkarten-Profil ist eine persönliche Angabe (Name, Rolle, Kontakt) und gehört nie in einen Hintergrundlauf. Schreibend zusätzlich `bauPruefen`. Logos: SVG wird gesäubert (lib/netzwerken/svg.ts), alles Weitere in
// `pruefeKarte`. Firmen-Vorschläge: Name, Anschrift, Web — nie Bank/Steuer.

import { textBegrenzt, AnfrageZuGross } from '@/lib/zugang/json-grenze';
import { NextResponse } from 'next/server';
import { bauPruefen } from '@/lib/bau/pruefen';
import { haushaltVon, haushaltFuer, personStreng, type HaushaltZugang } from '@/lib/finanzen/haushalt/zugriff';
import { businessHaushaltFuer } from '@/lib/zugang/konto-sicht-server';
import { istDienst } from '@/lib/zugang/dienst';
import { istInhaber } from '@/lib/zugang/haushalt-inhaber';
import { loadJson } from '@/lib/store/local-db';
import { listePatchen, opsLesen, opsFehler } from '@/lib/store/patch-liste';
import { werAus } from '@/lib/store/aenderungsprotokoll';
import { ladeKonten } from '@/lib/zugang/konten';
import { alleGesellschaften, gesellschaftenName, mitVorgaben, type GesellschaftenDatei } from '@/lib/crm/gesellschaften';
import { einheitenSichtFuer } from '@/lib/gesellschaften/sicht-server';
import { nurSichtbareKennungen } from '@/lib/gesellschaften/sicht';
import { MAX_KARTEN, LOGO_MAX, pruefeKarte, KARTEN_TEXTFELDER, type Visitenkarte } from '@/lib/netzwerken/karte';
import { zuGross } from '@/lib/zugang/umfang';
import { fuerBrowser, ladeKarten, visitenkartenName, type KartenDatei } from '@/lib/netzwerken/karte-speicher';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KEIN = { ok: false, fehler: 'Visitenkarten gibt es nur für Konten mit Haushalt. Der Inhaber schaltet das unter Einstellungen › Konto frei.' };
/** Höchstens so viele Änderungen je Anruf — darüber 413, nie still gekürzt. */
const OPS_MAX = 40;
/** Ganzer Körper einer Änderung: höchstens OPS_MAX Profile mit je einem Logo am Limit (LOGO_MAX Zeichen) plus Text — darüber 413, bevor irgendetwas gelesen oder geparst wird. */
const KARTEN_KOERPER_MAX = OPS_MAX * LOGO_MAX + 400_000;
const ZU_GROSS_KARTEN = () => NextResponse.json({ ok: false, fehler: `Die Änderung ist zu groß (höchstens ${Math.round(KARTEN_KOERPER_MAX / 1_000_000)} MB) — bitte weniger Profile oder kleinere Logos auf einmal.` }, { status: 413 });

/** Die eigene Person mit Haushalt — nur von Hand angemeldet, nie über den Dienstweg (auch nicht mit `x-make-person`). */
async function eigene(req: Request): Promise<HaushaltZugang | null> {
  if (istDienst(req)) return null;
  // Visitenkarten sind Business (eigene Profile je Person): auch ein Konto „nur Business“ im Haushalt der Inhaber (Gesamtprüfung 12.10. — vorher 403).
  return (await haushaltVon(req)) ?? businessHaushaltFuer(personStreng(req));
}

/**
 * Firmen-Vorschläge aus den Gesellschaften des Haushalts: nur Name und öffentliche Kontaktangaben — nur, was die Person sieht (15.10., Abnahme 2
 * A1: ein Konto „nur Business“ bekommt die Selbstständigkeit nicht als Absender; EINE Regel lib/gesellschaften/sicht.ts).
 */
async function gesellschaften(haushalt: string, person: string) {
  const [d, es] = await Promise.all([loadJson<GesellschaftenDatei>(gesellschaftenName(haushalt)).catch(() => null), einheitenSichtFuer(person)]);
  return nurSichtbareKennungen(alleGesellschaften(d), es).map(mitVorgaben).map(g => ({
    id: g.id, firma: g.name, strasse: g.strasse ?? '', plz: g.plz ?? '', ort: g.ort ?? '', land: g.land ?? '', web: g.web ?? '', telefon: g.telefon ?? '', email: g.email ?? '',
  }));
}

/**
 * Wessen Profile? Standard: die der anfragenden Person. Mit `?fuer=<person>` die einer anderen Person des Haushalts — nur für
 * den Inhaber (Rolle am Konto) und nur, wenn die andere Person im SELBEN Haushalt ist. Sonst die fertige 403-Antwort.
 */
async function zielPerson(req: Request, z: { person: string; haushalt: string }): Promise<{ person: string; fuerAndere: boolean } | NextResponse> {
  const fuer = new URL(req.url).searchParams.get('fuer');
  if (!fuer || fuer === z.person) return { person: z.person, fuerAndere: false };
  if (!/^[a-z0-9-]{1,40}$/.test(fuer)) return NextResponse.json({ ok: false, fehler: 'Ungültige Person.' }, { status: 400 });
  if (!(await istInhaber(z.person))) return NextResponse.json({ ok: false, fehler: 'Profile für andere anlegen darf nur die Inhaberin oder der Inhaber des Haushalts.' }, { status: 403 });
  const ziel = (await haushaltFuer(fuer)) ?? (await businessHaushaltFuer(fuer));
  if (!ziel || ziel.haushalt !== z.haushalt) return NextResponse.json({ ok: false, fehler: 'Diese Person gehört nicht zu eurem Haushalt.' }, { status: 403 });
  if (await istInhaber(fuer)) return NextResponse.json({ ok: false, fehler: 'Ein anderer Inhaber pflegt seine Visitenkarten selbst.' }, { status: 403 });
  return { person: fuer, fuerAndere: true };
}

async function antwort(ziel: { person: string; fuerAndere: boolean }, z: { person: string; haushalt: string }, karten: Visitenkarte[]) {
  const konten = (await ladeKonten()).konten;
  const ich = konten.find(k => k.speicher === ziel.person);
  // Die Inhaberin/der Inhaber sieht, für wen sich Profile anlegen lassen (nur Haushalt, nur Namen).
  // Andere Inhaber stehen nicht zur Wahl (09.10.) — sie pflegen ihre Karten selbst.
  const personen = (await istInhaber(z.person)) ? konten.filter(k => k.haushalt === z.haushalt && (k.speicher === z.person || k.rolle !== 'inhaber')).map(k => ({ person: k.speicher, name: k.name, ich: k.speicher === z.person })) : [];
  return { ok: true, person: ziel.person, fuerAndere: ziel.fuerAndere, personen, karten: fuerBrowser(karten), gesellschaften: await gesellschaften(z.haushalt, z.person), konto: ich ? { name: ich.name, email: ich.email } : null };
}

export async function GET(req: Request) {
  const z = await eigene(req);
  if (!z) return NextResponse.json(KEIN, { status: 403 });
  const ziel = await zielPerson(req, z);
  if (ziel instanceof NextResponse) return ziel;
  return NextResponse.json(await antwort(ziel, z, await ladeKarten(ziel.person)), { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function PATCH(req: Request) {
  const z = await eigene(req);
  if (!z) return NextResponse.json(KEIN, { status: 403 });
  const alterBau = bauPruefen(req); if (alterBau) return alterBau;
  if (zuGross(req, KARTEN_KOERPER_MAX)) return ZU_GROSS_KARTEN();   // Content-Length zuerst — ohne etwas zu puffern
  const ziel = await zielPerson(req, z);
  if (ziel instanceof NextResponse) return ziel;
  let body: { ops?: unknown };
  // Auch ohne Content-Length (chunked) gilt die Grenze: den Text lesen, messen, dann erst parsen.
  let text: string;
  try { text = await textBegrenzt(req, KARTEN_KOERPER_MAX); } catch (e) { if (e instanceof AnfrageZuGross) return ZU_GROSS_KARTEN(); return NextResponse.json({ ok: false, fehler: 'Kein gültiges JSON.' }, { status: 400 }); }
  try { body = JSON.parse(text); } catch { return NextResponse.json({ ok: false, fehler: 'Kein gültiges JSON.' }, { status: 400 }); }
  const jetzt = new Date().toISOString();

  // Jede Karte wird geprüft, BEVOR etwas geschrieben wird — ein Fehler benennt das Feld, nichts wird halb gespeichert.
  let pruefFehler: string | null = null;
  const saeubern = (roh: unknown): Visitenkarte | null => {
    const r = pruefeKarte(roh, jetzt);
    if (r.ok) return r.karte;
    pruefFehler ??= r.fehler;
    return null;
  };
  const ops = opsLesen<Visitenkarte>(body.ops, saeubern, OPS_MAX);
  if (!ops) return NextResponse.json({ ok: false, fehler: opsFehler(body.ops, OPS_MAX) ?? 'ops muss eine Liste sein.' }, { status: Array.isArray(body.ops) ? 413 : 400 });
  if (pruefFehler) return NextResponse.json({ ok: false, fehler: pruefFehler }, { status: 400 });
  if (!ops.length) return NextResponse.json({ ok: false, fehler: 'Keine gültigen Änderungen.' }, { status: 400 });

  const r = await listePatchen<Visitenkarte, KartenDatei & Record<string, unknown>>(visitenkartenName(ziel.person), 'karten', ops, 10, undefined, {
    wer: werAus(req),
    // Teiländerung: Felder auf das gespeicherte Profil legen und neu prüfen — die Kennung bleibt.
    teil: (alt, felder) => {
      const roh: Record<string, unknown> = { ...alt, ...felder, id: alt.id };
      // Ein geleertes Feld (leerer Text/null) fällt weg.
      for (const f of [...KARTEN_TEXTFELDER, 'farbe', 'hintergrund', 'textfarbe', 'schrift', 'logo'] as const) if (roh[f] === '' || roh[f] === null) delete roh[f];
      return saeubern(roh);
    },
    pruefen: (liste, o) => {
      const ids = new Set(liste.map(k => k.id));
      for (const x of o) if (x.op === 'upsert' && x.eintrag) ids.add(x.eintrag.id);
      for (const x of o) if (x.op === 'delete' && x.id) ids.delete(x.id);
      return ids.size > MAX_KARTEN ? `Höchstens ${MAX_KARTEN} Profile — bitte erst eines löschen.` : null;
    },
  });
  if (!r.ok) {
    const karten = await ladeKarten(ziel.person);
    // Ein ungültiges Feld in einer Teiländerung (erst innerhalb der Sperre geprüft) ist ein 400 mit Satz, kein Konflikt.
    if (pruefFehler) return NextResponse.json({ ok: false, fehler: pruefFehler }, { status: 400 });
    const status = r.konflikte?.length ? 409 : r.fehler?.startsWith('Höchstens') ? 413 : 400;
    return NextResponse.json({ ...(await antwort(ziel, z, karten)), ok: false, fehler: r.fehler, ...(r.konflikte ? { konflikte: r.konflikte } : {}) }, { status });
  }
  return NextResponse.json({ ...(await antwort(ziel, z, r.next?.karten ?? [])), angewandt: r.angewandt });
}
