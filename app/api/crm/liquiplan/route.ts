// ─── CRM → Liquiditätsplan ──────────────────────────────────────────────────
// Ein unterschriebenes Mandat ist Geld, das kommt — aber es wird nicht
// automatisch geschrieben: Einige Eingänge (einzelne Kunden) stehen schon von Hand
// im Plan, und doppelt gezählt ist schlimmer als gar nicht. Deshalb:
// GET  → je Mandat der Posten, den es erzeugen würde, und ob er schon da ist
// POST { mandatId, aktion: 'anlegen' | 'verknuepfen' | 'beenden' | 'mandat-beenden', postenId?, ende?, nurBusiness?, stand? (Pflicht bei mandat-beenden) } — „beenden“ gleicht die Posten an das Ende des beendeten Mandats an.
// 18.10. (Nachprüfung N4/N14): EIN Zahlplan mit der Monatsrechnung (lib/crm/mandat-laufzeit.ts) — angebrochene Monate als einmalige Posten
// `lp-mandat-<id>~JJJJ-MM`, die vollen Monate ein Monatsposten; Lage und Angleichen rein in lib/crm/kunden.ts (`mandatLiquiLage`, `postenAngleichen`).
// 19.10. (P3): Zusatzmodule bringen eigene Posten `lp-mandat-<id>~z-<Modul>…` (lib/crm/mandat-zusatz.ts) — „Plan angleichen“ (`anlegen`) kennt sie;
// alte Posten bleiben, bis jemand angleicht. Die Anrechnung eines gekauften Produkts (P3b) ist ein eigener einmaliger Posten `lp-mandat-<id>~anrechnung`
// — dieselbe Regel wie die Monatsrechnung (lib/crm/mandat-zusatz.ts `anrechnungLiquiditaet`).

import { jsonBegrenzt, jsonZuGross, JSON_GROSS } from '@/lib/zugang/json-grenze';
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { NextResponse } from 'next/server';
import { loadJson } from '@/lib/store/local-db';
import { localDay } from '@/lib/zeit';
import type { Planposten } from '@/lib/make-one/liquiditaet';
import { ladeCrm, aendereCrm } from '@/lib/crm/speicher';
import { planpostenAus, mandatLiquiLage, postenVomMandat } from '@/lib/crm/kunden';
import { liquiplanAnsEnde, mandatBeenden } from '@/lib/crm/mandat-beenden-server';
import { werAus } from '@/lib/store/aenderungsprotokoll';
import { anrechnungBestand, mandatLiquiplanEintragen } from '@/lib/crm/mandat-automatik-server';
import { kontoSicht } from '@/lib/zugang/konto-sicht-server';
import { privatAusblenden } from '@/lib/zugang/konto-sicht';
import { bereichVonFirma, bereichVonGesellschaft } from '@/lib/einheiten';
import { firmenFinanzenGesperrt, nurOperativ } from '@/lib/zugang/operativ';
import { bauPruefen } from '@/lib/bau/pruefen';
import { standVon } from '@/lib/crm/crm-stand';

// 31.10. (Kreislauf-Rest): Mandate der Selbstständigkeit (Privat) stehen mit ihren Posten im Liquiplan — ein Konto „nur Business“ bekommt sie hier
// NIE (serverseitig, nicht nur ausgeblendet): weder das Mandat noch seine Posten noch freie Posten einer Privat-Firma; Schreiben darauf → 403.
const NUR_BUSINESS = 'Dieses Konto sieht nur den Business-Bereich — Mandate der Selbstständigkeit gehören zu Privat.';
const privatAus = async (person: string) => privatAusblenden(await kontoSicht(person));

// Was die Anrechnung im Plan braucht (P3b): alle Mandate und die Rechnungen des Finanzplans — nur zum Rechnen, nichts davon geht an den Browser
// (`anrechnungBestand`, seit 29.10. in lib/crm/mandat-automatik-server.ts).

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  if (await firmenFinanzenGesperrt(req)) return nurOperativ(); // operative Konten: keine Firmenfinanzen/kein Management (05.11.)
  const z = await imHaushaltDesInhabers(req);
  if (!z) return NextResponse.json({ ok: false, fehler: 'Nur im Haushalt des Inhabers.' }, { status: 403 });
  const heute = localDay();
  const nurBusiness = await privatAus(z.person);
  const crm0 = await ladeCrm();
  const crm = nurBusiness ? { ...crm0, mandate: crm0.mandate.filter(m => bereichVonGesellschaft(m.gesellschaft) === 'business') } : crm0;
  const alle = (await loadJson<{ posten: Planposten[] }>('liquiplan'))?.posten ?? [];
  const posten = nurBusiness ? alle.filter(p => bereichVonFirma(p.firmaId) === 'business') : alle;
  const anrechnung = await anrechnungBestand(crm);
  return NextResponse.json({
    ok: true,
    mandate: crm.mandate.map(m => {
      const l = mandatLiquiLage(m, posten, heute, crm.leistungen, anrechnung);
      return {
        // 23.12. (Härtung 3): `stand` = Fingerabdruck des gespeicherten Mandats (wie GET /api/crm/bestand) — „Mandat beenden“ hält ihn fest.
        id: m.id, stand: standVon(m), kunde: m.kunde, titel: m.titel, status: m.status, gesellschaft: m.gesellschaft, vorschlag: planpostenAus(m, heute, crm.leistungen), soll: l.soll,
        vorhanden: l.vorhanden, lage: l.lage, ...(l.grund ? { grund: l.grund } : {}), ...(l.letzteZahlung ? { letzteZahlung: l.letzteZahlung } : {}),
      };
    }),
    // Kandidaten zum Verknüpfen: Einnahmen der Kategorie Mandat ohne Mandat (auch kein Teilmonat eines Mandats).
    freiePosten: posten.filter(p => p.betrag > 0 && (p.kategorie === 'mandat' || !p.kategorie) && !crm.mandate.some(m => postenVomMandat(p.id, m))).map(p => ({ id: p.id, titel: p.titel, betrag: p.betrag, rhythmus: p.rhythmus })),
  });
}

export async function POST(req: Request) {
  if (await firmenFinanzenGesperrt(req)) return nurOperativ(); // operative Konten: keine Firmenfinanzen/kein Management (05.11.)
  const z = await imHaushaltDesInhabers(req);
  if (!z) return NextResponse.json({ ok: false, fehler: 'Nur im Haushalt des Inhabers.' }, { status: 403 });
  const alterBau = bauPruefen(req); // 23.12. (Härtung 3): alter Tab nach dem Hochladen — wie die anderen Schreibwege der Markttraktion
  if (alterBau) return alterBau;
  let b: { mandatId?: string; aktion?: string; postenId?: string; ende?: unknown; nurBusiness?: unknown; stand?: unknown };
  try { b = await jsonBegrenzt(req, JSON_GROSS); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Kein JSON.' }, { status: 400 }); }
  const crm = await ladeCrm();
  const m = crm.mandate.find(x => x.id === b.mandatId);
  if (!m) return NextResponse.json({ ok: false, fehler: 'Mandat nicht gefunden.' }, { status: 404 });
  const nurBusiness = await privatAus(z.person);
  if (nurBusiness && bereichVonGesellschaft(m.gesellschaft) !== 'business') return NextResponse.json({ ok: false, fehler: NUR_BUSINESS }, { status: 403 });
  if (b.aktion === 'verknuepfen') {
    const posten = (await loadJson<{ posten: Planposten[] }>('liquiplan'))?.posten ?? [];
    if (nurBusiness && posten.some(p => p.id === b.postenId && bereichVonFirma(p.firmaId) !== 'business')) return NextResponse.json({ ok: false, fehler: NUR_BUSINESS }, { status: 403 });
    if (!posten.some(p => p.id === b.postenId)) return NextResponse.json({ ok: false, fehler: 'Posten nicht im Liquiditätsplan.' }, { status: 404 });
    await aendereCrm(cur => ({ ...cur, mandate: cur.mandate.map(x => (x.id === m.id ? { ...x, planpostenId: b.postenId, geaendert: new Date().toISOString() } : x)) }));
    return NextResponse.json({ ok: true, verknuepft: b.postenId });
  }
  if (b.aktion === 'anlegen') {
    // Anlegen bzw. „Plan angleichen“: Monatsposten und Teilmonate wie der Zahlplan (ein vorhandener Monatsposten übernimmt die Werte des Mandats).
    // 29.10. (Kreislauf Geld): EINE Stelle — dieselbe, die „Angebot angenommen“ automatisch nutzt (lib/crm/mandat-automatik-server.ts).
    const r = await mandatLiquiplanEintragen(m, crm, localDay());
    if (!r.ok) return NextResponse.json({ ok: false, fehler: r.fehler }, { status: r.status });
    return NextResponse.json({ ok: true, posten: r.haupt ?? r.soll[0], soll: r.soll });
  }
  if (b.aktion === 'beenden') {
    // Beendetes Mandat (17.10., L1 A2; 18.10. N4): die Posten enden mit dem Mandat — der letzte Monat anteilig wie die Rechnung. Am Monatsposten
    // ändern sich nur Beginn und Ende (Betrag, Titel, Sicherheit bleiben, wie sie im Plan stehen). 22.12.: EINE Stelle (lib/crm/mandat-beenden-server.ts).
    if (m.status !== 'beendet') return NextResponse.json({ ok: false, fehler: 'Das Mandat ist nicht beendet.' }, { status: 400 });
    const r = await liquiplanAnsEnde(m, crm, localDay());
    if (!r.gefunden) return NextResponse.json({ ok: false, fehler: 'Posten nicht im Liquiditätsplan.' }, { status: 404 });
    return NextResponse.json({ ok: true, ...(r.letzteZahlung ? { letzteZahlung: r.letzteZahlung, bis: r.letzteZahlung } : {}) });
  }
  if (b.aktion === 'mandat-beenden') {
    // 22.12. (Manni-Abdeckung): Ende setzen UND Posten angleichen in EINEM Vorgang (Absichtsprotokoll, Art `mandat-beenden`). `nurBusiness` (Manni im
    // Business) lehnt ein Mandat einer Privat-Einheit ab — zusätzlich zur Rolle „nur Business“ oben.
    // 23.12. (Härtung 3): nur von Hand (Sitzung bzw. Manni-Karte per Klick wie ein Klick) — nie über den Dienstweg; und nur auf den Stand, den die
    // Person beim Vorbereiten gesehen hat (geändert → 409, nichts ausgeführt).
    if (z.dienst) return NextResponse.json({ ok: false, fehler: 'Das geht nur von Hand, nicht über den Dienstweg.' }, { status: 403 });
    if (typeof b.stand !== 'string' || !b.stand) return NextResponse.json({ ok: false, fehler: 'Ohne Stand des Mandats wird nichts beendet — bitte neu vorbereiten.' }, { status: 409 });
    if (b.stand !== standVon(m)) return NextResponse.json({ ok: false, fehler: 'Das Mandat hat sich seit dem Vorbereiten geändert — nichts beendet; bitte neu vorbereiten.' }, { status: 409 });
    const ende = typeof b.ende === 'string' ? b.ende.trim() : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ende)) return NextResponse.json({ ok: false, fehler: 'ende als Datum JJJJ-MM-TT.' }, { status: 400 });
    const r = await mandatBeenden({
      mandatId: m.id, ende, heute: localDay(), person: z.person, wer: werAus(req),
      nurBusiness: b.nurBusiness === true, istBusiness: x => bereichVonGesellschaft(x.gesellschaft) === 'business',
    });
    if (!r.ok) return NextResponse.json({ ok: false, fehler: r.fehler }, { status: r.status });
    return NextResponse.json({ ok: true, mandatId: r.mandatId, ende: r.ende, posten: r.posten, hinweise: r.hinweise, ...(r.letzteZahlung ? { letzteZahlung: r.letzteZahlung } : {}), ...(r.schon ? { schon: true } : {}) });
  }
  return NextResponse.json({ ok: false, fehler: 'aktion: anlegen, verknuepfen, beenden oder mandat-beenden.' }, { status: 400 });
}
