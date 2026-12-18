// ─── Brevo — Kennzahlen aus dem CRM Brevo (13.11.2026, Paket A; BREVO_PLAN.md 1, 2, 4, 10) ───────────────────────────────────
// MAKE OS holt aus Brevo NUR Summen je Tag (keine Personen, keine Namen, keine Inhalte). Diese Route zeigt den Zustand und die
// Tageswerte, stößt einen Abgleich an und speichert die Einstellungen (Stufen-Zuordnung, Listen, Nutzer-Zuordnung).
//   GET ?nur=quelle                      Haushalt des Inhabers — nur der Schalter `crmQuelle` (Paket B) und (14.11.) ob der Newsletter-Weg
//                                        über Brevo geht (`newsletter: { entwurf, versand }`, nur ja/nein).
//   GET ?nur=auswahl                     nur ein Inhaber per SITZUNG (Paket B) — Auswahl für die Brevo-Karte: Pipelines/Stufen/Task-Typen/
//                                        Nutzer-Kennungen aus dem letzten Abgleich, Listen + Deal-Felder frisch aus Brevo (2 Anfragen), Konten
//                                        des Haushalts nur als Speichername + Vorname. Nie Kontakte, nie Adressen.
//   GET                                  Haushalt des Inhabers (wie /api/crm/traktion) — Zustand, Tageswerte, Kennzahlen, Einstellungen.
//                                        Liest nur, nie der Schlüssel (nur die NAMEN fehlender Variablen).
//   POST { aktion: 'abgleichen' }        Person im Haushalt (Dienstweg nur mit Person) — Lauf jetzt (nie in einer 429-/Fehler-Pause).
//   POST { aktion: 'einstellungen', einstellungen, stand }   nur ein Inhaber per SITZUNG (Dienstweg 403) — Stand → 409. Darin (P5, 14.11.) die
//                                        Schalter der Brevo-Änderungen (`aenderungen`, lib/brevo/aenderung-freigabe.ts) — Team-Konten nie.
//   GET ?nur=probelauf                   (P5) volles Mitglied per SITZUNG — der Probelauf „würde an Brevo gehen“ (nur Kennungen + Feldnamen);
//                                        Team-Konten sehen ihn nur über /api/team/angebot, gefiltert auf ihre Gesellschaften.
//   GET ?nur=lead-daten[&frisch=1]       (15.11.) volles Mitglied per SITZUNG — Vorschau der Homepage-Leads je Kanal (lib/brevo/lead-daten-server.ts);
//                                        sendet nichts, `frisch` liest die Attribut-Liste neu aus Brevo (nur lesend).
//   POST { aktion: 'probelauf-leeren' }  (P5) nur ein Inhaber per SITZUNG (Dienstweg 403).
//   POST { aktion: 'ausgang-erneut', id }  (14.11., M4) ein gescheiterter Ausgang-Auftrag wieder offen — volles Mitglied per Sitzung (Dienstweg 403).

import { NextResponse } from 'next/server';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { imHaushaltDesInhabers, nurInhaber, personDerSitzung, nurHaushalt, ohnePerson, nurDerInhaber } from '@/lib/zugang/tor';
import { bauPruefen } from '@/lib/bau/pruefen';
import { ladeKonten } from '@/lib/zugang/konten';
import { imHaushaltDerInhaber } from '@/lib/zugang/inhaber';
import { ladeCrm } from '@/lib/crm/speicher';
import { brevoFehlt, brevoKonfig, brevoKonfiguriert } from '@/lib/brevo/konfig';
import { rueckmeldungLage, rmAufrufe } from '@/lib/brevo/rueckmeldung-server';
import { ladeBrevoStand, brevoAbgleichen, brevoAbgleichLaeuft, type BrevoTag } from '@/lib/brevo/abgleich';
import { ladeBrevoEinstellungen, speichereBrevoEinstellungen } from '@/lib/brevo/einstellungen-server';
import { brevoSchreibenAn } from '@/lib/brevo/api';
import { ausgangLeer, ausgangNichtGesendet, ausgangZaehler, loeschenOffen } from '@/lib/brevo/ausgang';
import { ausgangErneut, ladeAusgang } from '@/lib/brevo/ausgang-server';
import { kontoSichtLaden } from '@/lib/zugang/konto-sicht-server';
import { schreibBudgetLesen } from '@/lib/brevo/schreibbudget';
import { alsKpis } from '@/lib/brevo/kennzahlen';
import { crmQuelleLesen } from '@/lib/brevo/quelle-server';
import { newsletterVersandAn } from '@/lib/brevo/einstellungen';
import { brevoAuswahlLaden } from '@/lib/brevo/auswahl';
import { istDienst } from '@/lib/zugang/tor';
import { ladeProbelauf, probelaufLeeren } from '@/lib/brevo/aenderung-freigabe';
import { leseZugriff } from '@/lib/store/leseprotokoll';
import { probeFuer, PROBELAUF_MAX } from '@/lib/brevo/probelauf';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** So viele Tage gehen höchstens an den Browser (der Bestand behält 400). */
const TAGE_ANTWORT = 90;

/** Zustand nicht lesbar (z. B. beschädigter Bestand) — die Karte zeigt einen Fehlerzustand statt still leer zu bleiben (Prüfung 13.11., B6). */
const LAGE_NICHT_LESBAR = 'Der Brevo-Zustand ist gerade nicht lesbar — nichts geändert. Bitte gleich noch einmal laden; bleibt es so, zeigt der Head of IT die Ursache.';

async function lage(): Promise<Record<string, unknown> & { ok: boolean }> {
  try { return await lageRoh(); } catch (e) {
    console.error('[brevo] Lage nicht lesbar:', e instanceof Error ? e.name : 'Fehler');
    return { ok: false, lageFehler: true, konfiguriert: brevoKonfiguriert(), fehlt: brevoFehlt(), fehler: LAGE_NICHT_LESBAR };
  }
}

async function lageRoh() {
  const [stand, { einstellungen, stand: einstellungenStand }] = await Promise.all([ladeBrevoStand(), ladeBrevoEinstellungen()]);
  const tage: BrevoTag[] = Object.keys(stand.tage).sort().slice(-TAGE_ANTWORT).map(t => stand.tage[t]);
  const letzter = tage[tage.length - 1] ?? null;
  const wertelisten = letzter ? await ladeCrm().then(c => c.wertelisten).catch(() => null) : null;
  return {
    ok: true,
    konfiguriert: brevoKonfiguriert(),
    fehlt: brevoFehlt(),
    laeuft: brevoAbgleichLaeuft(),
    zustand: stand.zustand,
    letzterVersuch: stand.letzterVersuch ?? null,
    letzterErfolg: stand.letzterErfolg ?? null,
    fehler: stand.fehler ?? null,
    pauseBis: stand.pauseBis ?? null,
    anfragen: stand.anfragen ?? null,
    aufbau: stand.aufbau ?? null,
    tage,
    kennzahlen: letzter ? alsKpis(letzter, wertelisten) : [],
    einstellungen,
    stand: einstellungenStand,
    // Paket E (13.11.): ob Schreiben am Server an ist (`BREVO_SCHREIBEN=1`) und die Zähler des Ausgangs — nur Zahlen, nie Inhalte.
    schreiben: brevoSchreibenAn(),
    ...(await (async () => {
      const b = await ladeAusgang().catch(() => ausgangLeer());
      // 14.11. (M4/H2): was nicht gesendet wurde — Art, Grund, Zeit (nie Adressen, nie Kontakte) — und offene Art.-17-Löschungen in Brevo (nur Zahl).
      return { ausgang: ausgangZaehler(b), ausgangNichtGesendet: ausgangNichtGesendet(b), loeschenOffen: loeschenOffen(b) };
    })()),
    // Prüfung 13.11. (B5): das gemeinsame Stundenfenster aller schreibenden Aufrufe — nur Zahlen.
    schreibBudget: await schreibBudgetLesen(),
    // Rückmeldungen zu versendeten Mails (13.11.) — nur Zähler je Art, Kontakte mit Rückmeldung, ohne Kontakt, wartend, letzte (Zeit + Art). Nie Adressen.
    rueckmeldung: { ...(await rueckmeldungLage()), tokenGesetzt: !!brevoKonfig()?.webhookToken, abgelehnt: rmAufrufe().abgelehnt },
  };
}

export async function GET(req: Request) {
  if (!(await imHaushaltDesInhabers(req))) return nurHaushalt();
  // Paket B (13.11.): nur der Schalter — für Leiste und Seiten (keine Werte, keine Einstellungen).
  const nur = new URL(req.url).searchParams.get('nur');
  if (nur === 'quelle') {
    // 14.11. (Brevo als Versand): nur ja/nein — Entwurf geht mit Einrichtung, Schreib-Schalter und Newsletter-Liste; Versand dazu mit dem Schalter.
    const e = await ladeBrevoEinstellungen().then(x => x.einstellungen).catch(() => null);
    const entwurf = brevoKonfiguriert() && brevoSchreibenAn() && !!e?.newsletterListe;
    const newsletter = { entwurf, versand: entwurf && !!e && newsletterVersandAn(e) };
    return NextResponse.json({ ok: true, crmQuelle: await crmQuelleLesen(), newsletter }, { headers: { 'Cache-Control': 'no-store' } });
  }
  if (nur === 'auswahl') {
    if (!personDerSitzung(req)) return ohnePerson();
    if (!(await nurInhaber(req))) return nurDerInhaber();
    const [stand, auswahl, st] = await Promise.all([
      ladeBrevoStand(),
      brevoKonfiguriert() ? brevoAuswahlLaden() : Promise.resolve({ listen: [], dealFelder: [], fehler: 'Brevo ist nicht eingerichtet.' }),
      ladeKonten(),
    ]);
    const konten = st.konten.filter(k => imHaushaltDerInhaber(st, k.speicher)).map(k => ({ id: k.speicher, name: (k.name ?? '').trim().split(/\s+/)[0] || k.speicher }));
    return NextResponse.json({ ok: true, aufbau: stand.aufbau ?? null, ...auswahl, konten }, { headers: { 'Cache-Control': 'no-store' } });
  }
  if (nur === 'lead-daten') {
    // Homepage-Leads (15.11.): die Vorschau „was ginge je Kanal an Brevo“ — sendet nichts, liest in Brevo höchstens die Attribut-Liste. Nur volle
    // Mitglieder per Sitzung (die Vorschau rechnet echte Probelauf-Einträge aus der Akte; Team-Konten und der Dienstweg bekommen 403).
    const person = personDerSitzung(req);
    if (!person || istDienst(req)) return NextResponse.json({ ok: false, fehler: 'Nur mit eigener Anmeldung.' }, { status: 403 });
    if (!(await kontoSichtLaden(person)).vollesMitglied) return NextResponse.json({ ok: false, fehler: 'Nur volle Mitglieder des Haushalts.' }, { status: 403 });
    const { leadVorschauLaden } = await import('@/lib/brevo/lead-daten-server');
    const v = await leadVorschauLaden({ frisch: new URL(req.url).searchParams.get('frisch') === '1' });
    if (v.probelauf.length) leseZugriff(req, 'kontakte', { anzahl: v.probelauf.length });
    return NextResponse.json(v, { headers: { 'Cache-Control': 'no-store' } });
  }
  if (nur === 'probelauf') {
    const person = personDerSitzung(req);
    if (!person || istDienst(req)) return NextResponse.json({ ok: false, fehler: 'Nur mit eigener Anmeldung.' }, { status: 403 });
    if (!(await kontoSichtLaden(person)).vollesMitglied) return NextResponse.json({ ok: false, fehler: 'Nur volle Mitglieder des Haushalts.' }, { status: 403 });
    const eintraege = probeFuer(await ladeProbelauf(), { alles: true });
    return NextResponse.json({ ok: true, eintraege, max: PROBELAUF_MAX }, { headers: { 'Cache-Control': 'no-store' } });
  }
  const l = await lage();
  // P5: die Zahl des Probelaufs nur für volle Mitglieder (Team-Konten sehen keinen Probelauf fremder Gesellschaften).
  const p = personDerSitzung(req);
  if (l.ok && p && !istDienst(req) && (await kontoSichtLaden(p).catch(() => null))?.vollesMitglied) {
    l.probelauf = { anzahl: Object.keys((await ladeProbelauf().catch(() => ({ eintraege: {} }))).eintraege).length, max: PROBELAUF_MAX };
  }
  return NextResponse.json(l, { status: l.ok ? 200 : 503, headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try { body = (await jsonBegrenzt(req, 64 * 1024)) as Record<string, unknown>; }
  catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Ungültige Anfrage.' }, { status: 400 }); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ ok: false, fehler: 'Ungültige Anfrage.' }, { status: 400 });

  if (body.aktion === 'abgleichen') {
    if (!(await imHaushaltDesInhabers(req))) return nurHaushalt();
    const bau = bauPruefen(req); if (bau) return bau;
    if (!brevoKonfiguriert()) return NextResponse.json({ ok: false, fehler: 'Brevo ist nicht eingerichtet.', fehlt: brevoFehlt() }, { status: 409 });
    const r = await brevoAbgleichen({ erzwingen: true });
    const l = await lage();
    return NextResponse.json({ ...l, lauf: r }, { status: l.ok ? 200 : 503 });
  }

  if (body.aktion === 'einstellungen' || body.aktion === 'probelauf-leeren') {
    // P5: die Schalter (und das Leeren des Probelaufs) nie über den Dienstweg — Manni, Takt, Skripte bekommen 403.
    if (istDienst(req)) return NextResponse.json({ ok: false, fehler: 'Brevo-Schalter nur aus einer eigenen Sitzung.' }, { status: 403 });
  }

  if (body.aktion === 'probelauf-leeren') {
    const person = personDerSitzung(req);
    if (!person || !(await imHaushaltDesInhabers(req))) return person ? nurHaushalt() : ohnePerson();
    if (!(await nurInhaber(req))) return nurDerInhaber();
    const bau = bauPruefen(req); if (bau) return bau;
    const n = await probelaufLeeren();
    return NextResponse.json({ ok: true, geleert: n });
  }

  if (body.aktion === 'einstellungen') {
    const person = personDerSitzung(req);
    if (!person || !(await imHaushaltDesInhabers(req))) return person ? nurHaushalt() : ohnePerson();
    if (!(await nurInhaber(req))) return nurDerInhaber();
    const bau = bauPruefen(req); if (bau) return bau;
    const st = await ladeKonten();
    const konten = st.konten.filter(k => imHaushaltDerInhaber(st, k.speicher)).map(k => k.speicher);
    const r = await speichereBrevoEinstellungen(body.einstellungen, body.stand, konten);
    if (!r.ok) return NextResponse.json({ ok: false, fehler: r.fehler, error: r.fehler, einstellungen: r.einstellungen, stand: r.stand }, { status: r.status });
    return NextResponse.json({ ok: true, einstellungen: r.einstellungen, stand: r.stand });
  }

  if (body.aktion === 'ausgang-erneut') {
    const person = personDerSitzung(req);
    if (!person) return ohnePerson();
    const tor = await imHaushaltDesInhabers(req);
    if (!tor) return nurHaushalt();
    if (tor.dienst) return NextResponse.json({ ok: false, fehler: 'Nur mit eigener Anmeldung.' }, { status: 403 });
    if (!(await kontoSichtLaden(person)).vollesMitglied) return NextResponse.json({ ok: false, fehler: 'Nur volle Mitglieder des Haushalts.' }, { status: 403 });
    const bau = bauPruefen(req); if (bau) return bau;
    const id = typeof body.id === 'string' && /^ba-[0-9a-f]{16}$/.test(body.id) ? body.id : null;
    if (!id) return NextResponse.json({ ok: false, fehler: 'Unbekannter Auftrag.' }, { status: 400 });
    if (!(await ausgangErneut(id))) return NextResponse.json({ ok: false, fehler: 'Diesen gescheiterten Auftrag gibt es nicht (mehr).' }, { status: 404 });
    const l = await lage();
    return NextResponse.json(l, { status: l.ok ? 200 : 503 });
  }

  return NextResponse.json({ ok: false, fehler: 'Unbekannte Aktion.' }, { status: 400 });
}
