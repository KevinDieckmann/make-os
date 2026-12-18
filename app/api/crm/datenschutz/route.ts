// ─── CRM — Betroffenenrechte ────────────────────────────────────────────────
// GET  ?id=…[&format=html] → Auskunft nach Art. 15: alles, was wir über die Person haben — seit 05.10. mit den Angaben nach
//              Art. 15 Abs. 1 a–h (`art15`, lib/datenschutz/art15.ts) und als druckbares HTML (`format=html`); Lese-Protokoll.
//              (Kartei, Firma, alle CRM-Listen, Dateiablage nur als Metadaten,
//              Import-Konflikte, Head-Vorschläge, Termine, Aufgaben) als JSON-Datei —
//              seit U2 mit den Einwilligungs-Nachweisen vollständig (Zeitpunkt, wer,
//              Wortlaut, Beleg, Widerruf, was fehlt), Einschränkung, „geprüft“, Löschfrist.
// GET  ?loeschfristen=1 → die Löschfristen-Tabelle (Standard, wirksam, gespeichert) + letzter Lauf
// POST { id, grund } → Löschen nach Art. 17: Person raus aus ALLEN Speichern
//              (lib/crm/person-bestaende.ts, 28.09.; weitere Speicher seit 29.09. lib/crm/person-weitere.ts).
//              Ins Löschprotokoll kommt nur eine Protokoll-ID (`lp-…`, nie die Kennung — sie trägt die
//              E-Mail), Tag, Grund, wer und der Status (läuft/vollständig/unvollständig, Paket D-C #21 — Absichtsprotokoll
//              lib/store/absichten.ts, Wiederaufnahme lib/store/absichten-fortsetzen.ts) (lib/crm/loeschprotokoll.ts). Dazu ein Grabstein AUSSERHALB
//              des Datenordners (lib/datenschutz/grabsteine.ts) — ein Restore holt die Person nicht zurück. Eine Werbesperre ist
//              meist die bessere Wahl (Art. 21): dann bleibt „nicht anschreiben“
//              erhalten. Deshalb fragt die Oberfläche das vorher ab. Eine eingeschränkte
//              Person (Art. 18) wird aufbewahrt — erst aufheben, dann löschen (409).
//              Antwort: `speicher` (was wo), `aufgabenPruefen` (Aufgaben, die nur den Namen nennen) und
//              `dealsOhnePerson` ({ id, titel }: Deals, an denen nur diese Person hing — W3, 28.09.).
// POST { aktion: 'einschraenken', id, grund, antragId? }        → Art. 18 setzen (U2 #51)
// POST { aktion: 'einschraenkung-aufheben', id, grund }          → nur mit Grund
// POST { aktion: 'frist-verlaengern', id, bis, grund }           → Löschfrist der Person verlängern (U2 #52)
// POST { aktion: 'datenschutz-informiert', id }                 → Datenschutzhinweis (Art. 13) persönlich gegeben, Tag heute (netz-recht, 03.10.;
//              für Personen ohne Mail oder ohne Gespräch — bei der Danke-Mail setzt der Server den Tag selbst)
// POST { aktion: 'adresse-freigeben', id, adresse? }      → Rückläufer-Vermerk einer Adresse (Standard: Hauptadresse) nach Prüfung aufheben (14.11.):
//              `mailUnzustellbar` + eigene „ungültig“-Liste der Kampagnen; Vermerk in der Akte (wer/wann, ohne Adresse); nie Dienstweg (403).
// POST { aktion: 'fristen', fristen: { <art>: Zahl | null } }    → Löschfristen anpassen (Standard nie gespeichert)
// POST { aktion: 'art14-entwurf', id }  → Information nach Art. 14 als Entwurf { betreff, text, an, mailto, frist } — versendet NICHTS (05.10.)
// POST { aktion: 'art14-raus', id }     → die Information ist (im Mail-Programm, Einzelklick) raus: `art14InformiertAm` = heute + Verlauf
// POST { aktion: 'grabsteine' }  (Dienstweg, auch ohne Person)    → Grabsteine erzwungen anwenden — ruft das
//              Restore-Skript (deploy/wiederherstellen.sh) nach jedem Zurückspielen ZWINGEND auf (29.09., #70).
// Alle Schreibwege nur mit ausdrücklicher Person (Regel 5) — sie steht im Vermerk.

import { istBetreiberInstanz } from '@/lib/betrieb/betreiber-server';
import { jsonBegrenzt, jsonZuGross, JSON_GROSS } from '@/lib/zugang/json-grenze';
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { NextResponse } from 'next/server';
import { loadJson, updateJson } from '@/lib/store/local-db';
import { personStreng } from '@/lib/finanzen/haushalt/zugriff';
import { localDay } from '@/lib/zeit';
import type { Kontakt } from '@/lib/make-one/crm';
import { stationenVon } from '@/lib/crm/stationen';
import { ladeCrm } from '@/lib/crm/speicher';
import { fuerPerson } from '@/lib/make-one/crm';
import { zahlungMaskiert } from '@/lib/crm/zahlung';
import { personAufzaehlen, personEntfernen } from '@/lib/crm/person-bestaende';
import { nachweisAuskunft } from '@/lib/crm/einwilligung';
import { einschraenkungSetzen, einschraenkungAufheben } from '@/lib/crm/einschraenkung';
import { SICHERUNG_SATZ, LOESCHFRISTEN, LOESCHFRISTEN_SPEICHER, fristenWirksam, fristText, fristenSpeichern, verlaengerungPruefen, type LoeschfristenBestand } from '@/lib/crm/loeschfristen';
import { protokolliere, werAus } from '@/lib/store/aenderungsprotokoll';
import { istDienst } from '@/lib/zugang/dienst';
import { bauPruefen } from '@/lib/bau/pruefen';
import { verantwortlicherAuskunft, empfaengerAuskunft } from '@/lib/datenschutz/einrichtung';
import { verantwortlicherLaden, empfaengerLaden } from '@/lib/datenschutz/einrichtung-server';
import { leseZugriff } from '@/lib/store/leseprotokoll';
import { auskunftAngaben } from '@/lib/datenschutz/auskunft-server';
import { auskunftHtml, kontaktBereiche, HTML_KOPF } from '@/lib/datenschutz/art15';
import { herkunftSatz, anredeSatz, art14Fuellen, art14Frist, ART14_STANDARD } from '@/lib/datenschutz/art14';
import { ladeEinrichtung } from '@/lib/datenschutz/einrichtung-server';
import { verantwortlicherWirksam, verantwortlicherText, empfaengerWirksam } from '@/lib/datenschutz/einrichtung';
import { mailtoLink } from '@/lib/crm/angebote';
import { adresseNorm } from '@/lib/crm/emails';
import { unzustellbarFreigeben } from '@/lib/crm/ruecklaeufer';
import { ungueltigAendern } from '@/lib/crm/kampagnen-motor';
import { freigabeAus, nichtFreigegeben } from '@/lib/zugang/freigabe-server';
import { modulFrei } from '@/lib/zugang/freigabe';
import { teamUmfang } from '@/lib/crm/team-sicht';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Bestand = { kontakte: Kontakt[] };

export async function GET(req: Request) {
  if (!(await imHaushaltDesInhabers(req))) return NextResponse.json({ ok: false, fehler: 'Nur im Haushalt des Inhabers.' }, { status: 403 });
  const url = new URL(req.url);
  if (url.searchParams.has('loeschfristen')) {
    const b = (await loadJson<LoeschfristenBestand>(LOESCHFRISTEN_SPEICHER)) ?? {};
    return NextResponse.json({ ok: true, tabelle: LOESCHFRISTEN, wirksam: fristenWirksam(b.fristen), gespeichert: b.fristen ?? {}, lauf: b.lauf ?? null });
  }
  const id = url.searchParams.get('id') ?? '';
  const k = ((await loadJson<Bestand>('kontakte'))?.kontakte ?? []).find(x => x.id === id);
  if (!k) return NextResponse.json({ ok: false, fehler: 'Nicht gefunden.' }, { status: 404 });
  // Lese-Protokoll (05.10., Betroffenenrechte v2): die Auskunft liest die ganze Akte — notiert (Kennung nur als Fingerabdruck).
  leseZugriff(req, 'kontakte', { ids: [id] });
  const crm = await ladeCrm();
  const auskunft = {
    // Verantwortlicher (05.10.): aus der Einrichtung (System › Datenschutz) bzw. der Umgebung — nie fest im Code; fehlt er, steht es deutlich da.
    erstellt: new Date().toISOString(), verantwortlich: verantwortlicherAuskunft((await verantwortlicherLaden()).v),
    // Private Notizen sieht nur, wer sie schrieb — auch in der Auskunft (26.09.).
    // IBAN (Entscheidung 28.09., H4): Die Auskunft nach Art. 15 enthält die volle IBAN, wenn sie zur Person
    // gehört (Kontakt.zahlung — nur bei Personen ohne Firma). Die IBAN einer Firma ist kein Datum der Person:
    // sie steht hier nur maskiert, wie überall sonst im Browser.
    person: fuerPerson(k, personStreng(req) ?? '', { ibanVoll: true }), firma: (() => { const f = k.firmaId ? crm.firmen.find(x => x.id === k.firmaId) : undefined; return f ? { ...f, ...(f.zahlung ? { zahlung: zahlungMaskiert(f.zahlung) } : {}) } : null; })(),
    // Stationen (28.09.): alle Firmen, in denen die Person stand oder steht — nur Kennung, Name und die Station selbst.
    stationen: stationenVon(k).map(st => ({ ...st, firma: crm.firmen.find(x => x.id === st.firmaId)?.name ?? null })),
    // U2 (28.09.): Einwilligungen mit vollem Nachweis (Art. 7 Abs. 1) — auch widerrufene, mit dem, was am Nachweis fehlt.
    einwilligungsNachweise: nachweisAuskunft(k.einwilligungen),
    einschraenkung: k.eingeschraenkt ?? null,
    werbesperre: k.werbesperre ?? null,
    geprueft: k.geprueftAm ? { am: k.geprueftAm, von: k.geprueftVon ?? null } : null,
    hinweisBeiErhebung: k.hinweisBeiErhebung ?? null,
    loeschfristVerlaengert: k.loeschfristVerlaengert ?? null,
    // 05.10.: wie lange Daten nach dem Löschen noch in Sicherungen stehen können (wahrheitsgemäß, deploy/generationen.sh).
    sicherungen: SICHERUNG_SATZ,
    // Art. 15 Abs. 1 lit. c (05.10.): Empfänger und Auftragsverarbeiter in Gebrauch, bei denen Daten Dritter ankommen — aus dem Register
    // unter System › Datenschutz (EINE Quelle, ohne interne Notizen und AVV-Unterlagen).
    empfaenger: empfaengerAuskunft(await empfaengerLaden()),
    // Alle Speicher aus einer Stelle (28.09., lib/crm/person-bestaende.ts): CRM-Listen, Dateiablage (nur Metadaten),
    // Import-Konflikte, Head-Vorschläge, kommender Termin, eindeutig zugeordnete Aufgaben.
    ...(await personAufzaehlen(id)),
  };
  // Art. 15 Abs. 1 a–h (05.10., Betroffenenrechte v2): Zwecke, Kategorien, Empfänger (Register, mit Drittland + Garantie), Speicherdauer,
  // Rechte, Beschwerde, Herkunft, automatisierte Entscheidungen — aus Verzeichnis, Einrichtung und Löschfristen (lib/datenschutz/art15.ts).
  const art15 = await auskunftAngaben('kontakt', { bereiche: kontaktBereiche(auskunft as unknown as Record<string, unknown>), herkunft: kontaktHerkunft(k) });
  const dateiName = `Auskunft-Art15-${localDay()}`;
  if (url.searchParams.get('format') === 'html') {
    return new Response(auskunftHtml({ titel: 'Auskunft nach Art. 15 DSGVO', erstellt: auskunft.erstellt, angaben: art15, daten: auskunft, hinweis: 'Kopie Ihrer Daten — maschinenlesbar zusätzlich als JSON-Datei' }), { headers: HTML_KOPF });
  }
  // Dateiname ohne Kennung (05.10.): die Kontakt-Kennung trägt die E-Mail-Adresse.
  return new Response(JSON.stringify({ ...auskunft, art15 }, null, 2), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Disposition': `attachment; filename="${dateiName}.json"` } });
}

/** Herkunft der Daten (Art. 15 Abs. 1 lit. g) — aus Herkunft, Quelle, Netzwerken und Aufnahme. */
function kontaktHerkunft(k: Kontakt): string[] {
  const z = [`Aufgenommen am ${k.importiertAm.slice(0, 10)}: ${herkunftSatz(k)}`];
  if (k.rechtsgrundlageNotiz || k.kennengelerntFuer?.length) z.push('Persönlich auf einer Veranstaltung erhalten (Visitenkarte bzw. Gespräch).');
  if (k.hubspotId) z.push('Übernommen aus unserem früheren CRM.');
  if (k.fremddaten) z.push(`Nicht bei Ihnen selbst erhoben${k.art14InformiertAm ? ` — informiert am ${k.art14InformiertAm} (Art. 14)` : ''}.`);
  return z;
}

type Body = { aktion?: string; id?: string; grund?: string; antragId?: string; bis?: string; fristen?: unknown; adresse?: unknown };

/** Eine Person in der Kartei ändern — in der Sperre, mit Protokoll (nur Feldnamen). */
async function kontaktAendern(req: Request, id: string, felder: string[], f: (k: Kontakt) => Kontakt | { fehler: string; status: number }): Promise<NextResponse> {
  let raus: { status: number; body: Record<string, unknown> } = { status: 404, body: { ok: false, fehler: 'Nicht gefunden.' } };
  let geaendert = false;
  await updateJson<Bestand>('kontakte', cur => {
    const b = cur ?? { kontakte: [] };
    const i = b.kontakte.findIndex(k => k.id === id);
    if (i < 0) return b;
    const r = f(b.kontakte[i]);
    if ('fehler' in r) { raus = { status: r.status, body: { ok: false, fehler: r.fehler } }; return b; }
    raus = { status: 200, body: { ok: true } };
    if (r === b.kontakte[i]) return b;
    geaendert = true;
    const kontakte = [...b.kontakte]; kontakte[i] = r;
    return { ...b, kontakte };
  });
  if (geaendert) await protokolliere('kontakte', [{ op: 'geaendert', id, felder }], werAus(req));
  return NextResponse.json(raus.body, { status: raus.status });
}

export async function POST(req: Request) {
  // Grabsteine nach einem Restore (29.09., #70): Dienstweg (Restore-Skript), auch ohne Person — vor allen anderen Prüfungen.
  if (istDienst(req) && !req.headers.get('x-make-person')) {
    let roh: { aktion?: string } = {};
    try { roh = await req.clone().json(); } catch { /* unten: 400 */ }
    if (roh.aktion === 'grabsteine') {
      try {
        const { grabsteineAnwenden } = await import('@/lib/datenschutz/grabsteine');
        const r = await grabsteineAnwenden({ erzwingen: true });
        return NextResponse.json({ ok: true, ...r });
      } catch (e) {
        return NextResponse.json({ ok: false, fehler: `Grabsteine nicht anwendbar: ${e instanceof Error ? e.message.slice(0, 200) : 'Fehler'}` }, { status: 500 });
      }
    }
  }
  if (!(await imHaushaltDesInhabers(req))) return NextResponse.json({ ok: false, fehler: 'Nur im Haushalt des Inhabers.' }, { status: 403 });
  // S1 #19: Löschen, Einschränken, Fristen — nur aus dem aktuellen Bau (Dienstweg ausgenommen).
  const alterBau = bauPruefen(req); if (alterBau) return alterBau;
  // Regel 5 (28.09., K1): Löschprotokoll und Vermerke nennen, WER — nur mit ausdrücklicher Person, nie „kevin“ als Rückfall.
  const von = personStreng(req);
  if (!von) return NextResponse.json({ ok: false, fehler: 'Nur mit angemeldeter Person.' }, { status: 401 });
  let b: Body;
  try { b = await jsonBegrenzt(req, JSON_GROSS); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Kein JSON.' }, { status: 400 }); }
  const heute = localDay();
  const jetzt = new Date().toISOString();
  const id = String(b.id ?? '');
  const grund = String(b.grund ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);

  if (b.aktion === 'fristen') {
    let fehler: string | null = null;
    await updateJson<LoeschfristenBestand>(LOESCHFRISTEN_SPEICHER, cur => {
      const r = fristenSpeichern(cur?.fristen, b.fristen);
      if (!r.ok) { fehler = r.fehler; return cur ?? {}; }
      const { fristen: _alt, ...rest } = cur ?? {};
      return Object.keys(r.fristen).length ? { ...rest, fristen: r.fristen } : rest;
    });
    if (fehler) return NextResponse.json({ ok: false, fehler }, { status: 400 });
    const neu = (await loadJson<LoeschfristenBestand>(LOESCHFRISTEN_SPEICHER)) ?? {};
    return NextResponse.json({ ok: true, wirksam: fristenWirksam(neu.fristen), gespeichert: neu.fristen ?? {} });
  }

  if (!id || id.length > 80) return NextResponse.json({ ok: false, fehler: 'id fehlt.' }, { status: 400 });

  // Art. 14 (05.10., Betroffenenrechte v2): Information als ENTWURF — Text aus der Vorlage der Einrichtung, Werte der Person. Nichts wird
  // versendet: die Oberfläche öffnet das Mail-Programm (Einzelklick); erst „ist raus“ setzt `art14InformiertAm` (Server-Tag).
  if (b.aktion === 'art14-entwurf') {
    const k = ((await loadJson<Bestand>('kontakte'))?.kontakte ?? []).find(x => x.id === id);
    if (!k) return NextResponse.json({ ok: false, fehler: 'Nicht gefunden.' }, { status: 404 });
    if (k.eingeschraenkt) return NextResponse.json({ ok: false, fehler: 'Verarbeitung eingeschränkt (Art. 18) — kein Entwurf.' }, { status: 409 });
    leseZugriff(req, 'kontakte', { ids: [id] });
    const e = await ladeEinrichtung();
    const v = verantwortlicherWirksam(e).v;
    if (!v) return NextResponse.json({ ok: false, fehler: 'Verantwortlicher fehlt — erst unter Einstellungen › Datenschutz eintragen.' }, { status: 409 });
    const fristen = fristenWirksam(((await loadJson<LoeschfristenBestand>(LOESCHFRISTEN_SPEICHER)) ?? {}).fristen);
    const r = art14Fuellen(e.art14 ?? ART14_STANDARD, {
      anrede: anredeSatz(k), name: [k.vorname, k.nachname].filter(Boolean).join(' '), herkunft: herkunftSatz(k), verantwortlicher: verantwortlicherText(v),
      kontakt: v.dsb?.mail || v.mail, datenschutzseite: v.seite ?? '',
      empfaenger: empfaengerAuskunft(empfaengerWirksam(e, await istBetreiberInstanz())).map(x => (x.drittland ? `${x.name} (${x.drittland}; ${x.garantie})` : x.name)).join('; ') || 'keine',
      frist: `${fristText('kontakte', fristen.kontakte)} nach unserem letzten Kontakt, sofern keine Geschäftsbeziehung entsteht; danach löschen wir`,
    });
    return NextResponse.json({ ok: true, an: k.email ?? null, ...r, mailto: k.email ? mailtoLink(k.email, r.betreff, r.text) : null, frist: art14Frist(k, heute) }, { headers: { 'Cache-Control': 'no-store' } });
  }
  if (b.aktion === 'art14-raus') {
    return kontaktAendern(req, id, ['art14InformiertAm', 'aktivitaeten'], k => (k.eingeschraenkt ? { fehler: 'Verarbeitung eingeschränkt (Art. 18) — nichts vermerkt.', status: 409 } : k.art14InformiertAm ? k : {
      ...k, art14InformiertAm: heute,
      aktivitaeten: [...(k.aktivitaeten ?? []), { am: jetzt, art: 'system' as const, von, text: 'Information nach Art. 14 DSGVO gegeben (Mail selbst gesendet)' }],
    }));
  }
  if (b.aktion === 'einschraenken') {
    if (grund.length < 3) return NextResponse.json({ ok: false, fehler: 'Einschränken nur mit Grund.' }, { status: 400 });
    const antragId = typeof b.antragId === 'string' && b.antragId ? b.antragId : undefined;
    if (antragId) {
      const a = (await ladeCrm()).antraege.find(x => x.id === antragId);
      if (!a || a.art !== 'einschraenkung') return NextResponse.json({ ok: false, fehler: 'Antrag unbekannt oder keine Einschränkung.' }, { status: 400 });
    }
    return kontaktAendern(req, id, ['eingeschraenkt', 'aktivitaeten'], k => (k.eingeschraenkt ? k : einschraenkungSetzen(k, { grund, von, antragId }, heute, jetzt)));
  }
  if (b.aktion === 'einschraenkung-aufheben') {
    if (grund.length < 3) return NextResponse.json({ ok: false, fehler: 'Aufheben nur mit Grund.' }, { status: 400 });
    return kontaktAendern(req, id, ['eingeschraenkt', 'aktivitaeten'], k => {
      if (!k.eingeschraenkt) return k;
      return einschraenkungAufheben(k, { grund, von }, heute, jetzt) ?? { fehler: 'Aufheben nur mit Grund.', status: 400 };
    });
  }
  if (b.aktion === 'datenschutz-informiert') {
    // Art. 18: an einer eingeschränkten Person wird nichts festgehalten.
    return kontaktAendern(req, id, ['datenschutzInformiertAm', 'aktivitaeten'], k => (k.eingeschraenkt ? { fehler: 'Verarbeitung eingeschränkt (Art. 18) — nichts vermerkt.', status: 409 } : k.datenschutzInformiertAm ? k : {
      ...k, datenschutzInformiertAm: heute,
      aktivitaeten: [...(k.aktivitaeten ?? []), { am: jetzt, art: 'system' as const, von, text: 'Datenschutzhinweis (Art. 13) persönlich gegeben' }],
    }));
  }
  if (b.aktion === 'adresse-freigeben') {
    // „Adresse geprüft, wieder freigeben“ (14.11., Kevin): nur eine Person per Sitzung — nie Dienstweg/Manni/Takt. Ein Team-Konto (operativ) nur für
    // Kontakte seiner Freigabe (dieselbe Filterstelle wie /api/team/crm); die Middleware lässt es hier ohnehin nicht herein — das ist die zweite Schicht.
    if (istDienst(req)) return NextResponse.json({ ok: false, fehler: 'Nur von Hand — nicht über den Dienstweg.' }, { status: 403 });
    const f = await freigabeAus(req);
    if (f) {
      if (!modulFrei(f, 'crm')) return nichtFreigegeben();
      const kartei = (await loadJson<Bestand>('kontakte'))?.kontakte ?? [];
      if (!teamUmfang(await ladeCrm(), kartei, f, von).kontakte.has(id)) return nichtFreigegeben();
    }
    const vorherK = ((await loadJson<Bestand>('kontakte'))?.kontakte ?? []).find(x => x.id === id);
    if (!vorherK) return NextResponse.json({ ok: false, fehler: 'Nicht gefunden.' }, { status: 404 });
    const adresse = adresseNorm(typeof b.adresse === 'string' && b.adresse ? b.adresse : vorherK.email);
    if (!adresse) return NextResponse.json({ ok: false, fehler: 'Keine Adresse.' }, { status: 400 });
    if (![vorherK.email, ...(vorherK.emails ?? []).map(e => e.adresse)].some(x => adresseNorm(x) === adresse)) return NextResponse.json({ ok: false, fehler: 'Die Adresse gehört nicht zu dieser Person.' }, { status: 400 });
    const antwort = await kontaktAendern(req, id, ['mailUnzustellbar', 'aktivitaeten'], k => (k.eingeschraenkt ? { fehler: 'Verarbeitung eingeschränkt (Art. 18) — nichts geändert.', status: 409 } : unzustellbarFreigeben(k, adresse, von, jetzt)));
    if (antwort.status !== 200) return antwort;
    // Auch die eigene „ungültig“-Liste des Kampagnen-Motors (Rückläufer aus dem Postfach) — sonst bliebe die Adresse dort gesperrt.
    await ungueltigAendern({ weg: [adresse], wer: werAus(req) });
    return antwort;
  }
  if (b.aktion === 'frist-verlaengern') {
    const v = verlaengerungPruefen({ bis: b.bis, grund: b.grund }, heute);
    if (!v.ok) return NextResponse.json({ ok: false, fehler: v.fehler }, { status: 400 });
    return kontaktAendern(req, id, ['loeschfristVerlaengert', 'aktivitaeten'], k => ({
      ...k, loeschfristVerlaengert: { bis: v.bis, grund: v.grund, von, am: heute },
      aktivitaeten: [...(k.aktivitaeten ?? []), { am: jetzt, art: 'system' as const, von, text: `Löschfrist verlängert bis ${v.bis} — ${v.grund}` }],
    }));
  }
  if (b.aktion !== undefined) return NextResponse.json({ ok: false, fehler: 'aktion unbekannt.' }, { status: 400 });

  // Art. 17 — eine eingeschränkte Person (Art. 18) wird aufbewahrt: erst aufheben.
  const vorher = ((await loadJson<Bestand>('kontakte'))?.kontakte ?? []).find(k => k.id === id);
  if (vorher?.eingeschraenkt) return NextResponse.json({ ok: false, fehler: 'Die Verarbeitung ist eingeschränkt (Art. 18) — die Person wird aufbewahrt. Erst die Einschränkung mit Grund aufheben.' }, { status: 409 });
  // Aus ALLEN Speichern — eine Stelle kennt sie (lib/crm/person-bestaende.ts, 28.09.). Idempotent: ein zweiter Lauf
  // (etwa nach einem Abbruch) räumt Reste auf, auch wenn die Kartei die Person schon nicht mehr kennt.
  // Ablaufprüfung W3 (28.09.): Deals, an denen NUR diese Person hing, stehen danach ohne Person da — vorher merken,
  // danach mit dem Titel melden (gelesen NACH dem Löschen: ein Titel mit dem Namen ist dann schon bereinigt).
  const nurSie = new Set((await ladeCrm()).chancen.filter(c => c.kontaktIds.length === 1 && c.kontaktIds[0] === id).map(c => c.id));
  // Paket D-C (#17/#21): ein Vorgang mit Absichtsprotokoll — Löschprotokoll (nur Protokoll-ID, Tag, Grund, Person, nie
  // die Kennung) steht VOR der ersten Wirkung auf „läuft“; scheitert ein Bestand, laufen die anderen weiter, das
  // Protokoll steht auf „unvollständig“ und die Wiederaufnahme holt es nach. Die Antwort nennt jeden Schritt.
  // Ein zweiter Lauf (Reste) protokolliert nur, wenn die Kartei die Person noch hatte.
  const bericht = await personEntfernen(id, undefined, { protokoll: { datum: heute, grund: (grund || 'Art. 17 DSGVO').slice(0, 200), von }, person: von });
  if (!Object.keys(bericht.speicher).length && bericht.vollstaendig !== false && !bericht.protokollId) return NextResponse.json({ ok: false, fehler: 'Nicht gefunden.' }, { status: 404 });
  const dealsOhnePerson = nurSie.size ? (await ladeCrm()).chancen.filter(c => nurSie.has(c.id) && !c.kontaktIds.length).map(c => ({ id: c.id, titel: c.titel })) : [];
  return NextResponse.json({
    ok: true, vollstaendig: bericht.vollstaendig !== false, schritte: bericht.schritte ?? {}, speicher: bericht.speicher, aufgabenPruefen: bericht.aufgabenPruefen, dealsOhnePerson, protokollId: bericht.protokollId ?? null,
    // Art. 19 (03.10.): an wen wurde die Person übergeben — dort ebenfalls informieren (nur Text, nie die Person).
    ...(bericht.uebergaben?.length ? { uebergaben: bericht.uebergaben } : {}),
    // K2 (29.09.): Apple-Spiegel werden nicht getilgt (der Abgleich baut sie neu) — die Löschung geschieht in Apple.
    ...(bericht.nurInApple && Object.keys(bericht.nurInApple).length ? { inApple: Object.values(bericht.nurInApple).reduce((a, n) => a + n, 0) } : {}),
    // 14.11. (H2): Brevo — in Brevo gelöscht bzw. noch zu löschen (der Ausgang versucht es weiter). Nur Zahlen.
    ...(bericht.brevo ? { brevo: bericht.brevo } : {}),
    ...(bericht.grabstein === false ? { warnung: 'Grabstein nicht geschrieben — ein Restore könnte die Person zurückholen. Wird automatisch nachgeholt; bitte den Head of IT prüfen.' } : {}),
    ...(bericht.vollstaendig === false ? { nachzuholen: bericht.fehler ?? [], hinweis: `Nicht alle Bestände bestätigt (${(bericht.fehler ?? []).join(', ')}) — das Löschprotokoll steht auf „unvollständig“, MAKE OS holt es automatisch nach (Head of IT zeigt den Stand).` } : {}),
  });
}
