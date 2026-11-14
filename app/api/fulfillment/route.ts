// ─── Fulfillment — Vorlagen, Bibliothek, Rituale, Zuordnung, Einstellungen (Paket C1, 10.10.; FULFILLMENT_KONZEPT.md Abschnitt 9) ─────
// GET  → Übersicht: Vorlagen (mit Stand je Kopf/Knoten), Bibliothek in Kurzform (lange Texte nur mit `?baustein=<id>`), Rituale, Zuordnung
//        Produkt → Vorlage, Einstellungen, Onboarding-Kandidaten, Fälle (Kurzform), „welcher Kunde steht wo“, Kennzahlen (1.4), Import-Läufe.
//        `?nur=kurz` → nur Kandidaten, Zuordnung, Vorlagen-Titel und Fälle (für die Einhänger in Produkte & Mandate), seit 17.10. spät dazu gewonnene
//        Deals ohne Mandat (`deals`, für „Heute im Fulfillment“). Seit 24.10. in beiden `produktProzesse` (je Produkt sein Werkstatt-Prozess: Kennung, Titel,
//        Lage) und am Kandidaten `prozess` — der Ablauf des Falls. Lesen schreibt nie.
// PATCH { ops } → Einzel-Ops mit Stand (lib/fulfillment/prozesse/vorlagen-anwenden.ts), alles oder nichts: 400/403/404/409/413. Ops an Abläufen
//        (Vorlage, Knoten, Übergänge, Muster) nur volle Mitglieder (Rolle „nur Business“ 403, 17.10.) — den Editor im Miro-Stil bedient /api/fulfillment/editor.
//        Kunden-Link-Schalter und Puls-Schwelle NICHT hier (400) — EIN Weg: POST /api/fulfillment/kunde (C2). Nur per Sitzung (Dienstweg 403), Bau-Kennung. `?space=privat` → 403 (Business only).
// Tor: `fulfillmentZugang` (Routen-Register, Modul fulfillment).

import { darfSteuern } from '@/lib/zugang/steuern';
import { NextResponse } from 'next/server';
import { fulfillmentZugang, darfVorlagenBearbeiten, mandatAusserSicht, mandatFuerTor, teamOhneBetraege, VORLAGEN_NUR_LESEN } from '@/lib/fulfillment/zugang';
import { fulfillmentAendern, fulfillmentLesen, eintragStand } from '@/lib/fulfillment/speicher';
import { kundenJeKnoten } from '@/lib/fulfillment/regeln';
import { vorlagenAnwenden, mitStaenden, vorlagenMitBaustein, MUSTER_WAHL, musterFehlt } from '@/lib/fulfillment/prozesse/vorlagen-anwenden';
import { fallUmfeld, ableitungFuer } from '@/lib/fulfillment/prozesse/fall-server';
import { faelleKurz, kandidatenAnsicht } from '@/lib/fulfillment/prozesse/server';
import { fallWirksam, imOnboarding } from '@/lib/fulfillment/prozesse/onboarding';
import { ffKennzahlenRechnen, kickoffTag } from '@/lib/fulfillment/prozesse/kennzahlen';
import { istKickoff } from '@/lib/fulfillment/prozesse/onboarding';
import { nurIntern, urheberGeprueft, rechtOffen, vorVerkaufOffen } from '@/lib/fulfillment/prozesse/bausteine';
import { mandatsEnde, unterschriftAm, tageZwischen } from '@/lib/fulfillment/regeln';
import { gewonneneOhneMandat } from '@/lib/fulfillment/prozesse/heute';
import { MUSTER_LANDKARTE, MUSTER_P1, MUSTER_P2, MUSTER_P3 } from '@/lib/fulfillment/muster';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { werAus } from '@/lib/store/aenderungsprotokoll';
import { neueKennung } from '@/lib/kennung';
import { localDay } from '@/lib/zeit';
import { MANDAT_ID, KENNUNG } from '@/lib/fulfillment/grenzen';
import { mandatInSicht, bereichsKennzeichen } from '@/lib/fulfillment/regeln';
import { leseZugriff } from '@/lib/store/leseprotokoll';
import { paketeInWerkstatt } from '@/lib/fulfillment/prozesse/werkstatt-marke';
import { reportTageWirksam } from '@/lib/prozesse/stellschrauben-werte-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Ops, die einen Ablauf (Prozess-Vorlage) oder seine Struktur ändern — nur volle Mitglieder (`darfVorlagenBearbeiten`). */
const VORLAGEN_OPS: ReadonlySet<string> = new Set(['aus-muster', 'vorlage', 'vorlage-weg', 'kopie', 'knoten', 'knoten-weg', 'knoten-rang', 'uebergang', 'uebergang-weg']);
const MUSTER_IDS: Record<string, string> = { landkarte: MUSTER_LANDKARTE.id, p1: MUSTER_P1.id, p2: MUSTER_P2.id, p3: MUSTER_P3.id };

export async function GET(req: Request) {
  const z = await fulfillmentZugang(req);
  if (z instanceof Response) return z;
  const url = new URL(req.url);
  const jetzt = new Date(), iso = jetzt.toISOString(), heute = localDay(jetzt);
  const bid = url.searchParams.get('baustein');
  if (bid) {
    if (!KENNUNG.baustein.test(bid)) return NextResponse.json({ ok: false, fehler: 'Unbekannter Baustein.' }, { status: 400 });
    const d = await fulfillmentLesen('vorlagen', z.haushalt);
    const b = d.bausteine.find(x => x.id === bid);
    if (!b) return NextResponse.json({ ok: false, fehler: 'Diesen Baustein gibt es nicht (mehr).' }, { status: 404 });
    return NextResponse.json({ ok: true, baustein: { ...b, stand: eintragStand(b) }, steckt: vorlagenMitBaustein(d, b.id), imOnboarding: imOnboarding(b, d), urheberGeprueft: urheberGeprueft(d, b.id) });
  }
  const nurKurz = url.searchParams.get('nur') === 'kurz';
  const { crm, vorlagen, faelle: faelleRoh, kunde, termine } = await fallUmfeld(undefined, { termine: !nurKurz });
  // Prüf-Fund 11.10.: nur Mandate, die Fulfillment bekommen — seit 25.10. Business UND die Privat-Arbeits-Einheit (Selbstständigkeit), diese aber NUR für eine Sicht
  // mit Privat-Recht (`z.privat`: nie ein Konto „nur Business“, nie `?space=business`) — serverseitig, die Oberfläche blendet nie bloß aus. Fälle, deren Mandat
  // inzwischen zu einer Privat-Einheit ohne Arbeit gehört, fallen heraus. Ein Fall ohne Mandat im CRM bleibt als „Mandat (gelöscht)“ (ohne Namen).
  const mandatVon = new Map(crm.mandate.map(m => [m.id, m] as const));
  // Team-Konten (13.11.): zusätzlich nur Mandate der freigegebenen Gesellschaften (`mandatFuerTor`).
  const sichtbar = z.team ? await mandatFuerTor(z) : (g: unknown): boolean => mandatInSicht(g, z.privat);
  // Prüfung 14.11.: ein Team-Konto bekommt den Fall eines gelöschten Mandats nicht — ohne Mandat ist die Gesellschaft unbekannt, also nicht freigegeben.
  const imFulfillment = (mandatId: string): boolean => { const m = mandatVon.get(mandatId); return m ? sichtbar(m.gesellschaft) : !z.team; };
  const faelle = { ...faelleRoh, faelle: Object.fromEntries(Object.entries(faelleRoh.faelle).filter(([id]) => imFulfillment(id))) };
  const kurz = await faelleKurz(Object.keys(faelle.faelle));
  const mandate = Object.fromEntries(crm.mandate.filter(m => sichtbar(m.gesellschaft) && (faelle.faelle[m.id] || !m.geloeschtAm)).map(m => [m.id, { kunde: m.kunde, titel: m.titel, leistungId: m.leistungId ?? null, status: m.status, ...(bereichsKennzeichen(m.gesellschaft) ?? {}) }]));
  const faelleAnsicht = Object.fromEntries(Object.values(faelle.faelle).map(f => [f.mandatId, { ...kurz[f.mandatId], vorlageId: f.vorlageId, ...(f.zusaetze?.length ? { zusaetze: f.zusaetze.map(z => z.vorlageId) } : {}), kunde: mandate[f.mandatId]?.kunde ?? 'Mandat (gelöscht)', titel: mandate[f.mandatId]?.titel ?? '', ...(bereichsKennzeichen(mandatVon.get(f.mandatId)?.gesellschaft) ?? {}) }]));
  // Prozesse × Fulfillment (22.10., Entscheidung „dort ausblenden“): läuft für ein Mandat schon der Werkstatt-Prozess seines Produkts, ist es kein Kandidat „noch kein Fall“.
  const { mandateMitProduktLaufLesen, produktProzesseLesen } = await import('@/lib/prozesse/produkt-laeufe-server');
  // 24.10. (Bau-Test Kern): je Produkt sein Werkstatt-Prozess (Kennung, Titel, Lage) — er ist der Ablauf des Falls (Vorbelegung von „Fall starten“).
  // Produkte einer Privat-Arbeits-Einheit (und ihr Prozess) nur für eine Sicht mit Privat-Recht (25.10.).
  const leistungSichtbar = (l: { gesellschaft?: string | null }) => sichtbar(l.gesellschaft ?? null);
  const produktProzesse = Object.fromEntries(Object.entries(await produktProzesseLesen(crm)).filter(([id]) => { const l = crm.leistungen.find(x => x.id === id); return l ? leistungSichtbar(l) : !z.team; }));
  const kandidaten = kandidatenAnsicht(crm, vorlagen, faelle.faelle, heute, iso, await mandateMitProduktLaufLesen(crm), produktProzesse)
    .filter(k => { const m = mandatVon.get(k.mandatId); return !!m && sichtbar(m.gesellschaft); })
    .map(k => ({ ...k, ...(bereichsKennzeichen(mandatVon.get(k.mandatId)?.gesellschaft) ?? {}) }));
  // „Heute im Fulfillment“ (17.10. spät): gewonnene Deals ohne Mandat — „Mandat anlegen & Fall starten“ direkt in der Liste. Seit 25.10. auch Deals der
  // Privat-Arbeits-Einheit (Selbstständigkeit), nur in einer Sicht mit Privat-Recht.
  const dealVon = new Map(crm.chancen.map(c => [c.id, c] as const));
  // Gewonnene Deals ohne Mandat sind CRM — ein Team-Konto bekommt sie nicht.
  const deals = z.team ? [] : gewonneneOhneMandat(crm, heute, sichtbar, tageZwischen).map(d => ({ ...d, ...(bereichsKennzeichen(dealVon.get(d.chanceId)?.gesellschaft) ?? {}) }));
  // Firmen-/Kundennamen gehen raus → Lese-Protokoll (Prüf-Fund 11.10.), nur die Anzahl.
  leseZugriff(req, 'fulfillment', { anzahl: Object.keys(mandate).length + kandidaten.length + deals.length });
  if (nurKurz) {
    return NextResponse.json(await teamOhneBetraege(z, {
      ok: true, kandidaten, deals, zuordnung: vorlagen.zuordnung, produktProzesse, faelle: faelleAnsicht,
      prozesse: vorlagen.prozesse.filter(p => p.art === 'paket').map(p => ({ id: p.id, titel: p.titel, art: p.art, ...(p.zusatz ? { zusatz: true } : {}) })),
      // E4 (22.10.): Pakete, die in der Werkstatt bearbeitet werden (Links führen dorthin).
      werkstatt: paketeInWerkstatt(vorlagen),
    }));
  }
  // Welcher Kunde steht wo (je Vorlage, wirksame Fälle).
  const wirksam = Object.values(faelle.faelle).map(f => fallWirksam(f, ableitungFuer(f, crm.mandate.find(m => m.id === f.mandatId), crm, vorlagen, kunde[f.mandatId], iso, termine[f.mandatId])));
  const zaehler = Object.fromEntries(vorlagen.prozesse.map(p => [p.id, kundenJeKnoten(p, wirksam)]));
  const kickoffIds = vorlagen.rituale.filter(istKickoff).map(r => r.id);
  const treppe = await import('@/lib/crm/treppe-server').then(t => t.ladeTreppe(heute)).catch(() => null);
  const dossiers = await import('@/lib/fulfillment/analyse/server').then(a => a.dossierKurzFuer(Object.keys(faelle.faelle))).catch(() => ({} as Record<string, never>));
  // Die erstellten Fortschritts-Reports je Mandat (nur Tag) — dieselbe Quelle wie die Report-Zeitachse im Fall (GET /api/fulfillment/fall `reports`).
  const reportListe = await import('@/lib/dateien/ablage').then(a => a.ablageListe(z.haushalt)).then(l => l.filter(e => e.mandatId && e.bericht === 'fortschritt').map(e => ({ mandatId: e.mandatId!, am: e.hochgeladenAm }))).catch(() => null);
  const kennzahlen = ffKennzahlenRechnen(wirksam.map(f => {
    const m = crm.mandate.find(x => x.id === f.mandatId);
    const r = treppe?.reports[f.mandatId];
    const u = m ? unterschriftAm(m, crm, f.gestartetAm) : null;
    const kt = kickoffTag(f, kickoffIds);
    return {
      fall: f, kunde: m?.kunde ?? '', ...(u ? { unterschrift: u.am } : {}), ...(kt ? { kickoffTag: kt } : {}),
      ...(r?.gesendetAm ? { reportLetzter: r.gesendetAm } : {}), ...(reportListe ? { reports: reportListe.filter(x => x.mandatId === f.mandatId) } : {}),
      ...(kunde[f.mandatId]?.letzterPuls ? { puls: kunde[f.mandatId].letzterPuls } : {}),
      ...(dossiers[f.mandatId] ? { dossier: dossiers[f.mandatId] } : {}), mandatsEnde: m ? mandatsEnde(m) : null,
    };
  }), { heute, jetzt: iso, willkommenStunden: vorlagen.einstellungen.willkommenStunden, reportTage: await reportTageWirksam() });
  const st = mitStaenden(vorlagen, eintragStand);
  return NextResponse.json(await teamOhneBetraege(z, {
    ok: true, inhaber: await darfSteuern(z.person), darfBearbeiten: await darfVorlagenBearbeiten(z.person),
    prozesse: st.prozesse, werkstatt: paketeInWerkstatt(vorlagen),
    // Bibliothek in Kurzform: ohne Langtext und Fragen (die holt `?baustein=`), mit Marken und „steckt in …“.
    bausteine: st.bausteine.map(({ text: _t, fragen, gliederung, ...b }) => ({
      ...b, gliederungAnzahl: gliederung.length, fragenAnzahl: fragen?.length ?? 0, nurIntern: nurIntern(b), rechtOffen: rechtOffen(b), vorVerkaufOffen: vorVerkaufOffen(b, vorlagen),
      steckt: vorlagenMitBaustein(vorlagen, b.id).length, imOnboarding: imOnboarding(b, vorlagen),
    })),
    rituale: st.rituale, zuordnung: vorlagen.zuordnung, produktProzesse, einstellungen: vorlagen.einstellungen, agentZusatz: vorlagen.agentZusatz,
    importLaeufe: vorlagen.importLaeufe.map(l => ({ id: l.id, am: l.am, von: l.von, datei: l.datei, neu: l.neu.length, geaendert: l.geaendert.length })),
    musterOffen: MUSTER_WAHL.filter(w => musterFehlt(vorlagen, MUSTER_IDS[w.id])).map(w => w.id),
    kandidaten, faelle: faelleAnsicht, zaehler, mandate, kennzahlen,
    leistungen: crm.leistungen.filter(l => !l.geloeschtAm && leistungSichtbar(l)).map(l => ({ id: l.id, name: l.name, status: l.status })),
    ...(z.team ? { importLaeufe: [] } : {}),
  }));
}

export async function PATCH(req: Request) {
  const z = await fulfillmentZugang(req, { schreiben: true });
  if (z instanceof Response) return z;
  let b: { ops?: unknown };
  try { b = await jsonBegrenzt(req, 2 * 1024 * 1024); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Kein JSON.' }, { status: 400 }); }
  const jetzt = new Date();
  const ops = Array.isArray(b.ops) ? b.ops : [];
  // Abläufe (Vorlagen und ihre Struktur) bearbeiten nur volle Mitglieder — dieselbe Regel wie der Prozess-Editor (17.10.); Bibliothek, Rituale, Zuordnung wie bisher.
  if (ops.some(o => !!o && typeof o === 'object' && VORLAGEN_OPS.has(String((o as { op?: unknown }).op))) && !(await darfVorlagenBearbeiten(z.person))) {
    return NextResponse.json({ ok: false, fehler: VORLAGEN_NUR_LESEN }, { status: 403 });
  }
  const crm = await import('@/lib/crm/speicher').then(c => c.ladeCrm());
  // Zuordnung nur auf Produkte des Katalogs; „onboarding-aus“ nur für Mandate, die es gibt.
  for (const o of ops) if (o && typeof o === 'object' && (o as { op?: unknown }).op === 'onboarding-aus' && !(typeof (o as { mandatId?: unknown }).mandatId === 'string' && MANDAT_ID.test((o as { mandatId: string }).mandatId) && crm.mandate.some(m => m.id === (o as { mandatId: string }).mandatId))) {
    return NextResponse.json({ ok: false, fehler: 'Dieses Mandat gibt es nicht (mehr).' }, { status: 404 });
  }
  // Ein Mandat einer Privat-Arbeits-Einheit nur mit Privat-Recht (25.10.) — sonst 403, nichts geschrieben.
  for (const o of ops) if (o && typeof o === 'object' && (o as { op?: unknown }).op === 'onboarding-aus') { const nein = await mandatAusserSicht(z, (o as { mandatId?: unknown }).mandatId, 'schreiben'); if (nein) return nein; }
  const r = await fulfillmentAendern('vorlagen', d => vorlagenAnwenden(d, b.ops, {
    person: z.person, jetzt: jetzt.toISOString(), heute: localDay(jetzt), standVon: eintragStand, neueId: p => neueKennung(p),
    leistungen: crm.leistungen.filter(l => !l.geloeschtAm).map(l => l.id),
  }), werAus(req), z.haushalt);
  if (!r.ok) return NextResponse.json({ ok: false, fehler: r.fehler, ...(r.konflikte ? { konflikte: r.konflikte } : {}) }, { status: r.status });
  const st = mitStaenden(r.datei, eintragStand);
  return NextResponse.json({ ok: true, geaendert: r.geaendert, prozesse: st.prozesse, rituale: st.rituale, zuordnung: r.datei.zuordnung, einstellungen: r.datei.einstellungen });
}
