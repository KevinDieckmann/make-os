// ─── Schnellsuche (⌘K) — weitere Trefferquellen (25.12., Befehlspalette) ─────────────────────────────────────────────────────────
// GET ?q=<Text>&space=privat|business → { ok, treffer: [{ art, id, titel, unter?, href }] } — NUR Treffer der Sicht des Kopf-Schalters.
// Quellen (jede über ihren vorhandenen, schon gefilterten Lese-Weg):
//   termin    Termine der fragenden Person (`termineFuerManni`: andere Personen privat → „Belegt“, Konto „nur Business“ nur Business-Kalender),
//             Bereich über die Kalender-Zuordnung (`spaceVonKalender`); „Belegt“-Zeilen, abgesagte und (in Business) Gesundheitstermine nie.
//             Zeitraum: 30 Tage zurück bis 90 Tage voraus.
//   rechnung  nur Sicht Business, nur mit Finanz-Recht wie /api/rechnung (`planZugangVon` + Haushalt des Inhabers, operative Konten nie) —
//             Nummer, Kunde, Titel, Status. Keine Beträge.
//   produkt   nur Sicht Business: Produkte einer Business-Gesellschaft (`imBusiness`), ohne Papierkorb (`ladeCrm`).
//   notiz     Brain: nur TITEL (kein Inhalt gelesen), nur was die Person sehen darf (`darfSehen`), nur Notizen des Bereichs der Sicht
//             (Ordner „Business“ bzw. „Privat“ — gemeinsame Ordner wie Lage/Wissen/Protokolle bleiben in der Brain-Suche).
// Ohne `?space=` keine Antwort mit Inhalt (400) — die Sicht wird nie geraten. Operative Konten (Team) bekommen nichts (die Schnellsuche
// sucht für sie ohnehin nur in den eigenen Aufgaben). Geschrieben wird nichts (außer dem Lese-Protokoll für Rechnungen).

import { NextResponse } from 'next/server';
import { imHaushaltDesInhabers, nurHaushalt, personStreng, ohnePerson, planZugangVon } from '@/lib/zugang/tor';
import { haushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { kontoSicht } from '@/lib/zugang/konto-sicht-server';
import { bereichErlaubt } from '@/lib/zugang/konto-sicht';
import { sichtDerAnfrage, type Sicht } from '@/lib/zugang/sicht-bereich';
import { leseZugriff } from '@/lib/store/leseprotokoll';
import { merken } from '@/lib/store/memo';
import { suchPasst } from '@/lib/text/such-norm';
import { WEG } from '@/lib/wege';
import { localDay } from '@/lib/zeit';
import { tagPlus } from '@/lib/kalender/zeit';
import { termineFuerManni } from '@/lib/kalender/manni-sicht-server';
import { istGesundheitsTermin } from '@/lib/kalender/manni-sicht';
import { spaceVonKalender } from '@/lib/kalender/space';
import { ladeCrm } from '@/lib/crm/speicher';
import { imBusiness } from '@/lib/crm/treppe';
import { rechnungsStand } from '@/lib/finanzen/rechnung/server';
import type { RechnungStatus } from '@/lib/finanzen/finanzplan-bestand';
import { bestand as vaultBestand, darfSehen, sichtAufloesen } from '@/lib/manni/vault';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Ein Treffer — nur das, was die Zeile zeigt. */
interface Treffer { art: 'termin' | 'rechnung' | 'produkt' | 'notiz'; id: string; titel: string; unter?: string; href: string }

const FRAGE_MAX = 120;
const JE_QUELLE = 5;
const STATUS: Record<RechnungStatus, string> = { geplant: 'Entwurf', gestellt: 'gestellt', bezahlt: 'bezahlt', storniert: 'storniert' };
const datumDe = (tag: string) => `${tag.slice(8, 10)}.${tag.slice(5, 7)}.${tag.slice(0, 4)}`;
/** Eine Quelle, die scheitert, hält die anderen nicht auf — sie liefert dann einfach nichts. */
const sicher = <T,>(p: Promise<T[]>): Promise<T[]> => p.catch(() => []);

async function termine(person: string, sicht: Sicht, q: string): Promise<Treffer[]> {
  const heute = localDay();
  const k = await merken(`suche-termine:${person}:${heute}`, 30_000, () => termineFuerManni(person, tagPlus(heute, -30), tagPlus(heute, 90)));
  return k.termine
    .filter(t => !t.maskiert && !t.abgesagt && spaceVonKalender(k.einstellungen, t.kalender) === sicht && (sicht === 'privat' || !istGesundheitsTermin(t)))
    .filter(t => suchPasst([t.titel, t.ort], q))
    // Kommende zuerst (nächster oben), danach die vergangenen (jüngster oben).
    .sort((a, b) => { const ka = a.start.slice(0, 10) >= heute, kb = b.start.slice(0, 10) >= heute; return ka !== kb ? (ka ? -1 : 1) : ka ? a.start.localeCompare(b.start) : b.start.localeCompare(a.start); })
    .slice(0, JE_QUELLE)
    .map(t => ({ art: 'termin', id: t.id, titel: t.titel, unter: `${datumDe(t.start.slice(0, 10))}${t.ganztags ? ' · ganztägig' : ` · ${t.start.slice(11, 16)}`}`, href: WEG.termin(t.id, t.start.slice(0, 10)) }));
}

async function rechnungen(req: Request, q: string): Promise<Treffer[]> {
  const z = await planZugangVon(req);
  if (!z || z.haushalt !== (await haushaltDesInhabers())) return [];
  const stand = await rechnungsStand({ haushalt: z.haushalt, sicht: z.sicht, bereich: 'business' });
  const liste = stand.rechnungen.filter(r => suchPasst([r.nummer, r.kunde, r.titel], q)).slice(0, JE_QUELLE);
  if (liste.length) leseZugriff(req, 'rechnungen', { anzahl: liste.length });
  return liste.map(r => ({ art: 'rechnung', id: r.id, titel: r.nummer ? `Rechnung ${r.nummer}` : 'Rechnung (Entwurf)', unter: [r.kunde, r.titel, STATUS[r.status]].filter(Boolean).join(' · '), href: WEG.rechnung(r.id) }));
}

async function produkte(q: string): Promise<Treffer[]> {
  const crm = await ladeCrm();
  return crm.leistungen.filter(l => imBusiness(l) && suchPasst([l.name, l.linie], q)).slice(0, JE_QUELLE)
    .map(l => ({ art: 'produkt', id: l.id, titel: l.name, unter: l.status === 'aktiv' ? 'Produkt' : l.status === 'entwurf' ? 'Produkt · Entwurf' : 'Produkt · eingestellt', href: WEG.produkt(l.id) }));
}

async function notizen(person: string, sicht: Sicht, q: string): Promise<Treffer[]> {
  const s = await sichtAufloesen({ person });
  const b = await vaultBestand();
  const ordner = sicht === 'business' ? 'Business' : 'Privat';
  return b.notizen.filter(n => n.bereich === ordner && darfSehen(n, s) && suchPasst([n.titel, n.anzeige], q)).slice(0, JE_QUELLE)
    .map(n => ({ art: 'notiz', id: n.id, titel: n.anzeige || n.titel, unter: 'Brain', href: WEG.notiz(n.id) }));
}

export async function GET(req: Request) {
  const person = personStreng(req);
  if (!person) return ohnePerson();
  if (!(await imHaushaltDesInhabers(req))) return nurHaushalt();
  const sicht = sichtDerAnfrage(req);
  if (!sicht) return NextResponse.json({ ok: false, fehler: 'Bereich fehlt (?space=privat|business).', error: 'Bereich fehlt.' }, { status: 400 });
  const roh = (new URL(req.url).searchParams.get('q') ?? '').trim();
  if (roh.length > FRAGE_MAX) return NextResponse.json({ ok: false, fehler: `Suchtext zu lang (höchstens ${FRAGE_MAX} Zeichen).`, error: 'Suchtext zu lang.' }, { status: 413 });
  if (roh.length < 2) return NextResponse.json({ ok: true, treffer: [] });
  // Konto-Sicht fail-closed: unlesbar → nichts. „Nur Business“ sieht in der Sicht Privat nichts, operative Konten (Team) gar nichts.
  const konto = await kontoSicht(person).catch(() => null);
  if (!konto?.imHaushalt || konto.operativ || !bereichErlaubt(konto, sicht)) return NextResponse.json({ ok: true, treffer: [] });
  const quellen: Promise<Treffer[]>[] = [sicher(termine(person, sicht, roh)), sicher(notizen(person, sicht, roh))];
  if (sicht === 'business') quellen.push(sicher(produkte(roh)), sicher(rechnungen(req, roh)));
  const treffer = (await Promise.all(quellen)).flat();
  return NextResponse.json({ ok: true, treffer }, { headers: { 'Cache-Control': 'no-store' } });
}
