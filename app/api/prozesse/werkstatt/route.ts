// ─── Prozesse — die Werkstatt: Prozesse aller Business-Bereiche als Entwurf bauen, veröffentlichen, aktiv schalten (Etappe B1, 21.10.) ─────────────────
// GET              Liste aller Prozesse (Werkstatt + Paket-Vorlagen des Fulfillments, die nur lesend) mit den Rechten der Person.
// GET ?vorlagen=1  die Galerie der Vorlagen (Kundengewinnung, 22.10.) — Kurzform + welche schon übernommen sind; `?vorlage=<id>` eine mit Vorschau.
// GET ?paket=<fp-…> ein Paket des Fulfillments für die Werkstatt (22.10., Etappe 1 „Öffnen & Rundweg“ — lib/prozesse/fulfillment-modus-server.ts): das Paket aus
//                  `fulfillment--<h>` (keine Kopie), Stand, Befunde des Fulfillment-Modus, Bausteine mit der Kunden-Regel, Zahl der laufenden Kunden, Produkte. Nur lesen.
// GET ?id=&datei=1 (26.10.) der Entwurf als Datei `make-os/prozess` (ohne Personen, attachment) — lib/prozesse/datei-import.ts.
// GET ?id=         ein Prozess: Entwurf mit Stand, Versionen (kurz), Befunde (alle — die Werkstatt zeigt sie am Knoten), Kanten des Flusses, Webhook (ohne
//                  Schlüssel), Produkte, die auf ihn zeigen (22.10., nur Kennung + Name). `&version=<nr>` eine Version ganz; `&vergleich=<a>,<b>` (Nummer oder „entwurf“) der Vergleich (nur Feldnamen, nie Werte).
//                  `&datum=<Knoten>` (22.10.) die nächsten Starts eines Datums-Auslösers (nur Tage + Anzahlen).
// POST { aktion }  paket-entwurf { paketId, stand, vorlage } · paket-verwerfen { paketId } — der Entwurf eines Fulfillment-Pakets (22.10., E2; nur volle Mitglieder)
//                  · paket-neu { titel, phase?, anfrageId } (E4) — „Neuer Ablauf“ aus der Werkstatt: Paket des Fulfillments mit Marke `werkstatt:`
//                  anlegen (anfrageId) · steckbrief · entwurf · veroeffentlichen · version-uebernehmen · status (lib/prozesse/bestand.ts `werkstattAnwenden`)
//                  · datei-vorschau { datei } (liest nur) · datei-import { datei, dateiName?, anfrageId } (26.10.) — Werkstatt-Prozesse aus einer Datei als Entwurf
//                  · aus-vorlage { vorlageId, eigner?, anfrageId } (22.10.) · webhook-schluessel · webhook-scharf · webhook-entfernen (lib/prozesse/webhook-server.ts). Stand je Prozess → 409 mit der aktuellen Fassung.
//                  · Kopieren und eigene Vorlagen (22.10., lib/prozesse/kopie.ts): kopieren { id, anfrageId } · als-vorlage { id, titel?, beschreibung?, anfrageId }
//                    · vorlage-loeschen { vorlageId } · aus-vorlage mit `ev-…` (eigene Vorlage) — Bestand `prozess-vorlagen--<h>`, ohne Personen und Fall-Daten.
//                  · Überführung (22.10., Paket Ü — lib/prozesse/ueberfuehrung-server.ts): ueberfuehren { sp, anfrageId } (System-Prozess → neuer Prozess im Schatten,
//                    höchstens einer je `sp-…`, sonst 409) · umschalten { id, stand } (erst ab N gleichen Läufen / M Tagen, sonst 409) · ueberfuehrung-zurueck { id, stand }
//                    (zurück in den Schatten) — nur volle Mitglieder per Sitzung; der Dienstweg schreibt nie (Manni und Takt schalten nie um).
//                  GET ?id= trägt dann `ueberfuehrung` (Phase, Vergleich nur als Zähler und Kennungen, ob Umschalten geht).
// Tor: `werkstattZugang` — Haushalt des Inhabers, Sicht Privat 403; schreiben nur per Sitzung (Dienstweg 403) mit Bau-Kennung; veröffentlichen, Status und
// Webhook nur volle Mitglieder (Konto „nur Business“ baut Entwürfe). Keine Personendaten Dritter (Lese-Protokoll nicht nötig); Lesen schreibt nie.

import { NextResponse } from 'next/server';
import { werkstattZugang } from '@/lib/prozesse/werkstatt-zugang';
import { prozesseAendern, prozesseLesen, pruefKontextFuer, standVon, webhooksLesen } from '@/lib/prozesse/werkstatt-server';
import { werkstattAnwenden, type WerkstattErgebnis } from '@/lib/prozesse/bestand';
import { definitionPruefen } from '@/lib/prozesse/definition-pruefen';
import { kantenVon } from '@/lib/prozesse/fluss';
import { entwurfGeaendert, versionKurz, versionenVergleichen } from '@/lib/prozesse/versionen';
import { webhookKurz } from '@/lib/prozesse/webhook';
import { webhookVerwalten } from '@/lib/prozesse/webhook-server';
import { inWerkstatt } from '@/lib/fulfillment/prozesse/werkstatt-marke';
import { fulfillmentProzesse, kurzAusEintrag, kurzAusFulfillment } from '@/lib/prozesse/fulfillment-bruecke';
import { PROZESS_GRENZEN, PROZESS_KENNUNG, type ProzessDefinition, type ProzessEintrag } from '@/lib/prozesse/definition';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { werAus } from '@/lib/store/aenderungsprotokoll';
import { einmalig } from '@/lib/store/anfragen';
import { neueKennung } from '@/lib/kennung';
import { leseZugriff } from '@/lib/store/leseprotokoll';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Ein Entwurf mit allen Kanten ist groß (bis 400 Knoten) — 2 MB Körper. */
const KOERPER_MAX = 2 * 1024 * 1024;
const nein = (status: number, fehler: string, extra: Record<string, unknown> = {}) => NextResponse.json({ ok: false, fehler, ...extra }, { status });
const ansicht = (e: ProzessEintrag) => ({ eintrag: { ...e, versionen: e.versionen.map(versionKurz) }, stand: standVon(e), entwurfGeaendert: entwurfGeaendert(e) });

export async function GET(req: Request) {
  const z = await werkstattZugang(req);
  if (z instanceof Response) return z;
  const q = new URL(req.url).searchParams;
  const id = q.get('id');
  const d = await prozesseLesen(z.haushalt);
  // Vorlagen der Kundengewinnung (22.10.): die Galerie (Kurzform + „schon übernommen“) bzw. eine Vorlage mit Vorschau — reine Daten, nichts Persönliches.
  // B2 (22.10.): `&gruppe=begleitung` bzw. `&gruppe=alle` zeigt die Kunden-Begleitung (Fulfillment) — ohne Angabe wie bisher die 18 der Kundengewinnung.
  if (q.get('vorlagen') === '1') {
    const [{ vorlagenDerGruppe, vorlageKurz }, { uebernommene }] = await Promise.all([import('@/lib/prozesse/kundengewinnung/bibliothek'), import('@/lib/prozesse/kundengewinnung/uebernehmen')]);
    const g = q.get('gruppe');
    const gruppe = g === 'begleitung' || g === 'alle' ? g : 'kundengewinnung';
    // Eigene Vorlagen des Haushalts (22.10.) — nur Kurzform (Name, Bereich, Zahl der Schritte).
    const [{ eigeneVorlagenLesen }, { eigeneVorlageKurz }] = await Promise.all([import('@/lib/prozesse/eigene-vorlagen-server'), import('@/lib/prozesse/kopie')]);
    const eigene = (await eigeneVorlagenLesen(z.haushalt)).vorlagen.map(eigeneVorlageKurz);
    return NextResponse.json({ ok: true, rechte: z.rechte, vorlagen: vorlagenDerGruppe(gruppe).map(vorlageKurz), eigene, uebernommen: uebernommene(d) });
  }
  const vid = q.get('vorlage');
  if (vid?.startsWith('ev-')) {
    const [{ eigeneVorlagenLesen }, { eigeneVorlageKurz }, { vorlageVorschau }] = await Promise.all([import('@/lib/prozesse/eigene-vorlagen-server'), import('@/lib/prozesse/kopie'), import('@/lib/prozesse/kundengewinnung/bibliothek')]);
    const v = (await eigeneVorlagenLesen(z.haushalt)).vorlagen.find(x => x.id === vid);
    if (!v) return nein(404, 'Diese Vorlage gibt es nicht (mehr).');
    return NextResponse.json({ ok: true, vorlage: { ...eigeneVorlageKurz(v), eigen: true, vorschau: vorlageVorschau(v.definition) } });
  }
  if (vid) {
    const { vorlageVon, vorlageKurz, vorlageVorschau } = await import('@/lib/prozesse/kundengewinnung/bibliothek');
    const v = vorlageVon(vid);
    if (!v) return nein(404, 'Diese Vorlage gibt es nicht.');
    return NextResponse.json({
      ok: true, vorlage: { ...vorlageKurz(v), recht: v.recht, kennzahlen: v.kennzahlen, einstellbar: v.einstellbar, demo: v.demo, vorschau: vorlageVorschau(v.definition),
        teileVorschau: v.teile.map(t => ({ titel: t.titel, vorschau: vorlageVorschau(t.definition) })) },
    });
  }
  const paketId = q.get('paket');
  if (paketId !== null) {
    const [{ KENNUNG }, { paketFuerWerkstatt }] = await Promise.all([import('@/lib/fulfillment/grenzen'), import('@/lib/prozesse/fulfillment-modus-server')]);
    if (!KENNUNG.vorlage.test(paketId)) return nein(400, 'Welches Paket? (?paket=fp-…)');
    const p = await paketFuerWerkstatt(z.haushalt, paketId, { privat: z.privat });
    if (!p) return nein(404, 'Dieses Paket gibt es nicht (mehr).');
    // E3: die Antwort nennt laufende Kunden (Mandate) — Lese-Protokoll wie das Cockpit des Fulfillments (nur Zahlen).
    leseZugriff(req, 'fulfillment', { anzahl: p.kunden.length });
    // E2 (22.10.): bearbeiten wie im Editor des Fulfillments — nur volle Mitglieder (`darfVorlagenBearbeiten`); mit `&bibliothek=1` die ganze Bibliothek in Kürze.
    const [{ darfVorlagenBearbeiten }, { bibliothekKurz }] = await Promise.all([import('@/lib/fulfillment/zugang'), import('@/lib/prozesse/fulfillment-modus-server')]);
    return NextResponse.json({ ok: true, rechte: z.rechte, ...p, bearbeiten: !z.dienst && await darfVorlagenBearbeiten(z.person), ...(q.get('bibliothek') === '1' ? { bibliothekAlle: await bibliothekKurz(z.haushalt) } : {}) });
  }
  // 26.10. (Werkstatt-Import): `?id=&datei=1` — der Entwurf als Datei `make-os/prozess`, ohne Personen und Fall-Daten (lib/prozesse/datei-import.ts).
  if (id && q.get('datei') === '1') {
    const e = d.prozesse.find(p => p.id === id);
    if (!e) return nein(404, 'Diesen Prozess gibt es nicht (mehr).');
    const { prozessAlsDatei, prozessDateiName } = await import('@/lib/prozesse/datei-import');
    return new NextResponse(JSON.stringify(prozessAlsDatei(e).datei, null, 1), { headers: {
      'content-type': 'application/json; charset=utf-8', 'content-disposition': `attachment; filename="${prozessDateiName(e.entwurf.titel)}"`,
      'x-content-type-options': 'nosniff', 'cache-control': 'no-store',
    } });
  }
  if (!id) {
    const { fulfillmentLesen } = await import('@/lib/fulfillment/speicher');
    const ff = await fulfillmentLesen('vorlagen', z.haushalt).catch(() => null);
    return NextResponse.json({
      ok: true, rechte: z.rechte, grenzen: PROZESS_GRENZEN,
      // 19.12.: je Werkstatt-Prozess sein Stand (derselbe wie `?id=`) — eine vorbereitete Aktion (veröffentlichen, Status) hält ihn fest, geändert → 409.
      prozesse: [...d.prozesse.map(e => ({ ...kurzAusEintrag(e, !z.rechte.entwurf), stand: standVon(e) })), ...(ff ? fulfillmentProzesse(ff.prozesse).map(v => kurzAusFulfillment(v, inWerkstatt(ff, v.id))) : [])],
    });
  }
  if (!PROZESS_KENNUNG.test(id)) return nein(400, 'Welcher Prozess? (?id=pz-…)');
  const e = d.prozesse.find(x => x.id === id);
  if (!e) return nein(404, 'Diesen Prozess gibt es nicht (mehr).');
  const nr = q.get('version');
  if (nr) {
    const v = e.versionen.find(x => String(x.nr) === nr);
    return v ? NextResponse.json({ ok: true, version: v }) : nein(404, 'Diese Version gibt es nicht.');
  }
  const vg = q.get('vergleich');
  if (vg) {
    const seite = (s: string): ProzessDefinition | null => (s === 'entwurf' ? e.entwurf : e.versionen.find(x => String(x.nr) === s)?.definition ?? null);
    const [a, b] = vg.split(',').map(s => seite(s.trim()));
    return a && b ? NextResponse.json({ ok: true, vergleich: versionenVergleichen(a, b) }) : nein(400, 'Vergleich: zwei Versionen (Nummer oder „entwurf“).');
  }
  // Datums-Start (22.10.): Vorschau der nächsten Starts eines Datums-Auslösers im (gespeicherten) Entwurf — nur Tage und Anzahlen, nie Namen; liest nur.
  const datumKnoten = q.get('datum');
  if (datumKnoten) {
    if (!/^[a-z0-9-]{1,80}$/.test(datumKnoten)) return nein(400, 'Welcher Auslöser? (?datum=<Knoten>)');
    const { datumVorschau } = await import('@/lib/prozesse/lauf-server');
    const v = await datumVorschau(e.id, datumKnoten, z.haushalt).catch(() => null);
    return v ? NextResponse.json({ ok: true, datumVorschau: v }) : nein(404, 'Dieser Knoten ist (noch) kein gespeicherter Datums-Auslöser.');
  }
  const kx = await pruefKontextFuer(z.haushalt, z.person, d);
  const w = (await webhooksLesen(z.haushalt)).webhooks.find(x => x.prozessId === e.id);
  // Prozesse × Fulfillment (22.10.): die Produkte, die auf diesen Prozess zeigen (`Leistung.prozessId`) — nur Kennung und Name, für „gehört zu Produkt …“.
  const produkte = await (async () => {
    try { const [{ ladeCrm }, { produkteVonProzess }] = await Promise.all([import('@/lib/crm/speicher'), import('@/lib/prozesse/produkt-bindung')]); return produkteVonProzess((await ladeCrm()).leistungen, e.id); } catch { return []; }
  })();
  // Überführung (Paket Ü): ersetzt dieser Prozess einen System-Ablauf — Phase, Vergleich (Zähler, Kennungen), ob Umschalten schon geht.
  const ueberfuehrung = e.ersetzt ? await (await import('@/lib/prozesse/ueberfuehrung-server')).ueberfuehrungAnsicht(e, z.haushalt).catch(() => null) : null;
  return NextResponse.json({
    ok: true, rechte: z.rechte, ...ansicht(e), befunde: definitionPruefen(e.entwurf, kx), kanten: kantenVon(e.entwurf),
    webhook: w ? webhookKurz(w) : null, produkte, ...(ueberfuehrung ? { ueberfuehrung } : {}),
  });
}

export async function POST(req: Request) {
  const z = await werkstattZugang(req, { schreiben: true });
  if (z instanceof Response) return z;
  let b: Record<string, unknown>;
  try { b = await jsonBegrenzt(req, KOERPER_MAX); } catch (e) { return jsonZuGross(e) ?? nein(400, 'Kein JSON.'); }
  const aktion = typeof b.aktion === 'string' ? b.aktion : '';
  // Fulfillment in die Werkstatt (22.10., E2): der Entwurf eines Pakets — im Bestand `fulfillment--<h>` (keine Kopie), nur volle Mitglieder (wie der Editor des
  // Fulfillments), Stand/409, Fulfillment-Modus + Verlust-Wächter + Struktur (lib/prozesse/fulfillment-entwurf.ts). Laufende Fälle sehen einen Entwurf nie.
  // E3: `paket-veroeffentlichen` { paketId, stand, name?, notiz?, trotzdem? } — der Entwurf wird die neue Fassung des Pakets; laufende Fälle übernehmen je Kunde per Klick.
  if (aktion === 'paket-entwurf' || aktion === 'paket-verwerfen' || aktion === 'paket-veroeffentlichen') {
    const { darfVorlagenBearbeiten } = await import('@/lib/fulfillment/zugang');
    if (!(await darfVorlagenBearbeiten(z.person))) return nein(403, 'Pakete bearbeiten nur volle Mitglieder des Haushalts.');
    const { paketEntwurfSchreiben } = await import('@/lib/prozesse/fulfillment-modus-server');
    const r = await paketEntwurfSchreiben(z.haushalt, z.person, aktion === 'paket-entwurf' ? 'speichern' : aktion === 'paket-verwerfen' ? 'verwerfen' : 'veroeffentlichen', b);
    return NextResponse.json(r.body, { status: r.status });
  }
  // E4 (22.10.): „Neuer Ablauf“ aus der Werkstatt — ein Paket des Fulfillments mit Marke `werkstatt:` (nur volle Mitglieder, einmalig über `anfrageId`).
  if (aktion === 'paket-neu') {
    const { darfVorlagenBearbeiten } = await import('@/lib/fulfillment/zugang');
    if (!(await darfVorlagenBearbeiten(z.person))) return nein(403, 'Pakete legen nur volle Mitglieder des Haushalts an.');
    const { paketNeuSchreiben } = await import('@/lib/prozesse/fulfillment-modus-server');
    const a = await einmalig<Record<string, unknown>>('prozess-paket-neu', b.anfrageId, () => paketNeuSchreiben(z.haushalt, z.person, b), undefined, { wer: z.person });
    return NextResponse.json(a.body, { status: a.status });
  }
  if (aktion.startsWith('webhook-')) {
    const r = await webhookVerwalten(z.person, z.rechte, b, z.haushalt);
    if (!r.ok) return nein(r.status, r.fehler);
    // Der Schlüssel steht genau EINMAL in dieser Antwort — gespeichert ist nur sein Fingerabdruck.
    return NextResponse.json({ ok: true, webhook: r.eintrag ? webhookKurz(r.eintrag) : null, ...(r.geheim ? { geheim: r.geheim } : {}) }, { headers: { 'Cache-Control': 'no-store' } });
  }
  const wer = werAus(req);
  // Überführung (22.10., Paket Ü): nur volle Mitglieder (die Funktionen prüfen `rechte.status`), Tor und Dienstweg schon oben (`schreiben: true`).
  if (aktion === 'ueberfuehren' || aktion === 'umschalten' || aktion === 'ueberfuehrung-zurueck') {
    const ue = await import('@/lib/prozesse/ueberfuehrung-server');
    const a = aktion === 'ueberfuehren'
      ? await einmalig<Record<string, unknown>>('prozess-ueberfuehren', b.anfrageId, () => ue.ueberfuehren({ sp: b.sp, person: z.person, rechte: z.rechte, h: z.haushalt, wer }), undefined, { wer: z.person })
      : aktion === 'umschalten'
        ? await ue.umschalten({ prozessId: b.id, stand: b.stand, person: z.person, rechte: z.rechte, h: z.haushalt, wer })
        : await ue.zurueckInDenSchattenServer({ prozessId: b.id, stand: b.stand, person: z.person, rechte: z.rechte, h: z.haushalt, wer });
    return NextResponse.json(a.body, { status: a.status });
  }
  const ausfuehren = async (): Promise<{ status: number; body: Record<string, unknown> }> => {
    const kx = await pruefKontextFuer(z.haushalt, z.person);
    const r = await prozesseAendern<Extract<WerkstattErgebnis, { ok: true }>>(
      dd => werkstattAnwenden(dd, b, { person: z.person, jetzt: new Date().toISOString(), rechte: z.rechte, standVon, neueKennung: p => neueKennung(p), pruef: kx }) as never,
      wer, z.haushalt,
    ) as WerkstattErgebnis;
    if (!r.ok) {
      const aktuell = r.konflikt ? (await prozesseLesen(z.haushalt)).prozesse.find(x => x.id === r.konflikt!.id) : undefined;
      return { status: r.status, body: { ok: false, fehler: r.fehler, ...(r.befunde ? { befunde: r.befunde } : {}), ...(r.konflikt ? { konflikt: r.konflikt } : {}), ...(aktuell ? ansicht(aktuell) : {}) } };
    }
    return { status: 200, body: { ok: true, geaendert: r.geaendert, ...ansicht(r.eintrag), befunde: r.befunde, ...(r.version ? { version: versionKurz(r.version) } : {}) } };
  };
  // „Aus Vorlage anlegen“ (22.10., Kundengewinnung): Teile + Hauptprozess mit neuen Kennungen, Eigner aus dem Team, Version 1 und Probelauf, wenn nichts
  // offen ist (lib/prozesse/kundengewinnung/uebernehmen.ts) — EINE Sperre, alles oder nichts, einmalig über `anfrageId`.
  const ausVorlage = async (): Promise<{ status: number; body: Record<string, unknown> }> => {
    const kx = await pruefKontextFuer(z.haushalt, z.person);
    const eigner = typeof b.eigner === 'string' && b.eigner ? b.eigner : undefined;
    if (eigner && kx.team && !kx.team.some(t => t.id === eigner && t.aktiv)) return { status: 400, body: { ok: false, fehler: 'Eigner: eine aktive Person aus dem Team.' } };
    // B3 (22.10.): „+ Begleit-Prozess“ am Paket — Paket (und Schritt bzw. Phase) müssen im Fulfillment-Bestand stehen; gelesen wird nur.
    let andocken: { paket: string; knoten?: string } | undefined;
    if (b.andocken !== undefined) {
      const ad = (b.andocken && typeof b.andocken === 'object' ? b.andocken : {}) as { paket?: unknown; knoten?: unknown };
      if (typeof ad.paket !== 'string') return { status: 400, body: { ok: false, fehler: 'Andocken: welches Paket?' } };
      const { fulfillmentLesen } = await import('@/lib/fulfillment/speicher');
      const pk = (await fulfillmentLesen('vorlagen', z.haushalt)).prozesse.find(x => x.id === ad.paket && x.art === 'paket');
      if (!pk) return { status: 400, body: { ok: false, fehler: 'Dieses Paket gibt es nicht (mehr).' } };
      if (ad.knoten !== undefined && (typeof ad.knoten !== 'string' || !pk.knoten.some(k => k.id === ad.knoten && !!k.elternId))) return { status: 400, body: { ok: false, fehler: 'Diesen Schritt gibt es im Paket nicht.' } };
      andocken = { paket: pk.id, ...(typeof ad.knoten === 'string' ? { knoten: ad.knoten } : {}) };
    }
    const { ausVorlageAnwenden } = await import('@/lib/prozesse/kundengewinnung/uebernehmen');
    type Ok = Extract<ReturnType<typeof ausVorlageAnwenden>, { ok: true }>;
    const r = await prozesseAendern<Omit<Ok, 'ok' | 'datei'>>(
      dd => ausVorlageAnwenden(dd, b.vorlageId, { person: z.person, jetzt: new Date().toISOString(), rechte: z.rechte, neueKennung: p => neueKennung(p), ...(eigner ? { eigner } : {}), ...(andocken ? { andocken } : {}), pruef: kx }) as never,
      wer, z.haushalt,
    ) as ReturnType<typeof ausVorlageAnwenden>;
    if (!r.ok) return { status: r.status, body: { ok: false, fehler: r.fehler, ...(r.befunde ? { befunde: r.befunde } : {}) } };
    // B3 (22.10.): Wiedereintritt je Fall aus der Vorlage (Begleit-Prozesse: jede Etappe, jeder Report …) — über den vorhandenen Weg der Läufe-Einstellungen,
    // nur für volle Mitglieder (wie Läufe › Einstellungen); sonst ein Hinweis.
    const hinweise = [...r.hinweise];
    const { vorlageVon } = await import('@/lib/prozesse/kundengewinnung/bibliothek');
    const erneut = typeof b.vorlageId === 'string' ? vorlageVon(b.vorlageId)?.erneutNachTagen : undefined;
    // 29.10. (Kreislauf W-B5): Ziel-Kriterium der Vorlage (z. B. „Angebot entschieden“) — derselbe Weg der Läufe-Einstellungen, nur für volle Mitglieder.
    const ziel = typeof b.vorlageId === 'string' ? vorlageVon(b.vorlageId)?.ziel : undefined;
    if (ziel) {
      if (z.rechte.status && (await (await import('@/lib/prozesse/lauf-server')).einstellungSetzen(r.haupt.id, z.person, { ziel })).ok) hinweise.push('Ein Lauf endet von selbst, sobald sein Ziel erreicht ist (Läufe › Einstellungen › Ziel).');
      else hinweise.push('Das Ziel-Kriterium der Vorlage setzt ein volles Mitglied unter Läufe › Einstellungen.');
    }
    if (erneut) {
      if (z.rechte.status && (await (await import('@/lib/prozesse/lauf-server')).einstellungSetzen(r.haupt.id, z.person, { erneutNachTagen: erneut })).ok) hinweise.push(`Läuft je Mandat erneut, frühestens nach ${erneut === 1 ? 'einem Tag' : `${erneut} Tagen`} (Läufe › Einstellungen).`);
      else hinweise.push(`Läuft je Mandat nur einmal — „erneut nach ${erneut} Tagen“ setzt ein volles Mitglied unter Läufe › Einstellungen.`);
    }
    return { status: 200, body: { ok: true, ...ansicht(r.haupt), teile: r.teile.map(t => ({ id: t.id, titel: t.entwurf.titel, status: t.status })), befunde: r.befunde, hinweise, probelauf: r.probelauf } };
  };
  // Kopieren, als eigene Vorlage speichern, eigene Vorlage übernehmen bzw. löschen (22.10., lib/prozesse/kopie.ts) — eigene Stelle, derselbe Rahmen.
  // 26.10. (Werkstatt-Import): Datei lesen (Vorschau, schreibt nichts) bzw. ihre Prozesse als Entwurf anlegen (einmalig über `anfrageId`).
  if (aktion === 'datei-vorschau' || aktion === 'datei-import') {
    const { dateiAktion } = await import('@/lib/prozesse/kopie-server');
    const k = aktion === 'datei-vorschau'
      ? await dateiAktion(aktion, b, { person: z.person, rechte: z.rechte, haushalt: z.haushalt, wer })
      : await einmalig<Record<string, unknown>>('prozess-datei-import', b.anfrageId, () => dateiAktion(aktion, b, { person: z.person, rechte: z.rechte, haushalt: z.haushalt, wer }), undefined, { wer: z.person });
    return NextResponse.json(k.body, { status: k.status });
  }
  if (aktion === 'kopieren' || aktion === 'als-vorlage' || aktion === 'vorlage-loeschen' || (aktion === 'aus-vorlage' && typeof b.vorlageId === 'string' && b.vorlageId.startsWith('ev-'))) {
    const { kopieAktion } = await import('@/lib/prozesse/kopie-server');
    const ausfuehrenKopie = () => kopieAktion(aktion, b, { person: z.person, rechte: z.rechte, haushalt: z.haushalt, wer });
    const k = aktion === 'vorlage-loeschen' ? await ausfuehrenKopie() : await einmalig<Record<string, unknown>>(`prozess-${aktion}`, b.anfrageId, ausfuehrenKopie, undefined, { wer: z.person });
    return NextResponse.json(k.body, { status: k.status });
  }
  const a = aktion === 'anlegen'
    ? await einmalig<Record<string, unknown>>('prozess-anlegen', b.anfrageId, ausfuehren, undefined, { wer: z.person })
    : aktion === 'aus-vorlage'
      ? await einmalig<Record<string, unknown>>('prozess-aus-vorlage', b.anfrageId, ausVorlage, undefined, { wer: z.person })
      : await ausfuehren();
  return NextResponse.json(a.body, { status: a.status });
}
