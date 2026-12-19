// ─── Manni handelt: Werkzeug `aktion_vorbereiten`, Stapel-Art „manni“, Ausführer (13.12., MANNI_PLAN.md › 12, F1) ──────────
// Der Katalog (rein) steht in lib/manni/aktionen.ts. Hier:
//   1. `aktion_vorbereiten` prüft die Felder gegen den Katalog und legt EINE Karte in den Freigabe-Stapel (bezug art „manni“).
//      Es ändert nichts — wie `crm_vorschlag`; deshalb Risiko „frei“. Die feste Kennung (Ziel-/Meilenstein-Kennung bzw. `anfrageId`)
//      wird jetzt vergeben: ein wiederholtes Ja wirkt nur einmal.
//   2. Die Stapel-Art „manni“ führt auf ein Ja aus — über DIESELBE Route, die ein Klick in der Oberfläche trifft:
//      · Ja aus der eigenen Sitzung (`opt.sitzung`) → die Route wird im Prozess mit `x-make-user` der Person aufgerufen, OHNE
//        Dienstschlüssel — die Route sieht genau, was ein Klick sieht (Rechte, „nur von Hand“, Stand/409, Grenzen, Protokoll).
//      · Ja über den Dienstweg (z. B. Telegram) → nur `intern` und nur über `innen()` (lib/manni/innen.ts); `aussen`/`geld` → 403.
//      Das Ja ist bewusst KEIN Werkzeug: kein eingeschleuster Aufruf gibt eine Karte selbst frei.

import type { Risiko, Vorschau } from '@/lib/manni/register';
import type { StapelArtFreigabe } from '@/lib/manni/stapel-arten';
import type { WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import { brauchtFreigabe, fehlschlag } from '@/lib/werkzeuge/vertrag';
import { neueKennung } from '@/lib/kennung';
import { AKTION, aktionPruefen, katalogText, nurMitSitzung, type AktionDef } from './aktionen';
import { brauchtGeldZeile, geldZeile, GELD_ROUTEN } from './aktion-geld';
import { GELD_NUR_BUSINESS, GELD_SATZ_AKTIONEN, geldAufloesen, type GeldLesen } from './geld-satz';
import { localDay } from '@/lib/zeit';

export const AKTION_WERKZEUG = 'aktion_vorbereiten';
const KEINE_PERSON = 'Keine Person — Aktionen bereitet Manni nur für eine angemeldete Person vor.';

type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;

/** Routen, die eine Aktion auf ein Ja aus der Sitzung treffen darf (dynamisch geladen). Neue Katalog-Route → Zeile hier (Wächter prüft). */
export const AKTION_ROUTEN: Record<string, () => Promise<Record<string, unknown>>> = {
  '/api/state/ziele': () => import('@/app/api/state/ziele/route'),
  '/api/state/meilensteine': () => import('@/app/api/state/meilensteine/route'),
  '/api/rechnung': () => import('@/app/api/rechnung/route'),
  '/api/crm/angebot': () => import('@/app/api/crm/angebot/route'),
  '/api/crm/bestand': () => import('@/app/api/crm/bestand/route'),
  // 18.12.: Prozess von Hand starten (Aktion prozess_starten).
  '/api/prozesse/laeufe': () => import('@/app/api/prozesse/laeufe/route'),
  // 18.12. (A4): Lieferung im Fulfillment (fall_starten · fall_schritt · fall_notiz) — die Route schreibt nur per Sitzung.
  '/api/fulfillment/fall': () => import('@/app/api/fulfillment/fall/route'),
  // 19.12. (Funktions-Check): Beschluss-Entwurf ins Beschluss-Buch (Aktion beschluss_entwurf) — die Route nimmt nur volle Mitglieder im Haushalt der Inhaber.
  '/api/gesellschaften': () => import('@/app/api/gesellschaften/route'),
};

/** Eine Route im Prozess aufrufen — wie ein Klick der Person (Kopf `x-make-user`, kein Dienstschlüssel). */
async function wieKlick(route: string, methode: 'GET' | 'POST' | 'PATCH' | 'PUT', person: string, body?: unknown, abfrage?: string): Promise<AktionAntwort> {
  const laden = AKTION_ROUTEN[route];
  if (!laden) return { status: 404, json: { ok: false, fehler: 'Für diese Aktion ist keine Route freigeschaltet.' } };
  const handler = (await laden())[methode] as Handler | undefined;
  if (typeof handler !== 'function') return { status: 405, json: { ok: false, fehler: 'Methode nicht vorhanden.' } };
  const req = new Request(`http://intern${route}${abfrage ? `?${abfrage}` : ''}`, { method: methode, headers: { 'content-type': 'application/json', 'x-make-user': person }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
  const res = await handler(req, { params: Promise.resolve({}) });
  let json: Record<string, unknown> = {};
  try { json = await res.json() as Record<string, unknown>; } catch { /* leer */ }
  return { status: res.status, json };
}

/** Den Eintrag aus der Liste der Route lesen, wie ihn die Oberfläche sieht — oder einen Fehlersatz. */
async function eintragLesen(route: string, liste: string, id: unknown, person: string, abfrage?: string): Promise<{ ok: true; e: Record<string, unknown> } | { ok: false; fehler: string }> {
  const r = await wieKlick(route, 'GET', person, undefined, abfrage);
  if (r.status >= 400) return { ok: false, fehler: String(r.json.fehler ?? r.json.error ?? `Nicht lesbar (${r.status}).`) };
  // Pfad mit Punkt (`state.tasks`) — die Liste, wie die Oberfläche sie bekommt.
  let knoten: unknown = r.json;
  for (const teil of liste.split('.')) knoten = knoten && typeof knoten === 'object' ? (knoten as Record<string, unknown>)[teil] : undefined;
  const l = Array.isArray(knoten) ? knoten as Record<string, unknown>[] : [];
  const e = l.find(x => x.id === id);
  return e ? { ok: true, e } : { ok: false, fehler: `Nicht gefunden: ${String(id)} — prüf die Kennung (Lese-Werkzeug des Bereichs).` };
}

/** Den Stand des Eintrags lesen, wie ihn die Oberfläche sieht — oder einen Fehlersatz. 18.12.: dazu der Eintrag selbst (Geld-Zeile der Karte). */
async function standLesen(def: AktionDef, felder: Record<string, unknown>, person: string): Promise<{ ok: true; stand: string; titel?: string; eintrag: Record<string, unknown> } | { ok: false; fehler: string }> {
  if (!def.stand) return { ok: false, fehler: 'Kein Stand nötig.' };
  const g = await eintragLesen(def.route, def.stand.liste, felder[def.stand.idFeld], person, def.stand.abfrage);
  if (!g.ok) return g;
  const e = g.e;
  const s = e[def.stand.feld];
  // Der Name des Eintrags für die Karte (nur Anzeige): so steht dort „Angebot X“ statt einer Kennung.
  const roh = e.titel ?? e.title ?? e.nummer ?? e.name;
  const titel = typeof roh === 'string' && roh.trim() ? roh.trim().slice(0, 120) : undefined;
  return typeof s === 'string' && s ? { ok: true, stand: s, ...(titel ? { titel } : {}), eintrag: e } : { ok: false, fehler: 'Eintrag ohne Stand.' };
}

/**
 * 18.12. („per Satz“, lib/manni/geld-satz.ts): die Listen zum Nachschlagen von Mandat, Angebot und Rechnung — gelesen wie ein Klick der Person über
 * die Route (ihre Rechte, ihre Sicht: ein Konto „nur Business“ sieht keine Privat-Einheit, ein fremder Haushalt nichts).
 */
function geldLesen(person: string): GeldLesen {
  const liste = async <T>(route: string, pfad: string, abfrage?: string): Promise<{ ok: true; liste: T[] } | { ok: false; fehler: string }> => {
    const r = await wieKlick(route, 'GET', person, undefined, abfrage);
    if (r.status >= 400) return { ok: false, fehler: `Nicht lesbar (${r.status}): ${String(r.json.fehler ?? r.json.error ?? 'für dieses Konto nicht freigegeben')}`.slice(0, 300) };
    let knoten: unknown = r.json;
    for (const teil of pfad.split('.')) knoten = knoten && typeof knoten === 'object' ? (knoten as Record<string, unknown>)[teil] : undefined;
    return { ok: true, liste: (Array.isArray(knoten) ? knoten : []).filter((x): x is T => !!x && typeof (x as { id?: unknown }).id === 'string') };
  };
  return {
    rechnungen: () => liste('/api/rechnung', 'rechnungen', 'bereich=business'),
    mandate: () => liste('/api/crm/bestand', 'stand.mandate', 'space=business'),
    angebote: () => liste('/api/crm/angebot', 'angebote'),
  };
}

/** Antwort, wenn im Modus Privat eine Business-Aktion vorbereitet werden soll. */
export const AKTION_NUR_BUSINESS = 'Das gehört zum Business — im Modus Privat bereite ich es nicht vor. Wechsle oben auf Business, dann geht es.';

const praefix = (id: string) => (id === 'ziel_anlegen' ? 'z' : id === 'meilenstein_anlegen' ? 'ms' : 'mk');

async function vorbereiten(input: Record<string, unknown>, _origin: string, person?: string, kontext?: { zoe?: { fremdGelesen?: boolean }; sicht?: 'privat' | 'business' }): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
  if (!(await personImHaushaltDesInhabers(person))) return fehlschlag('rechte', 'Nur im Haushalt des Inhabers.');
  // 18.12. („per Satz“): Angebot/Rechnung/Mahnung — Name bzw. Nummer → Kennung, nächste Mahnstufe, „Wofür · Betrag aus dem Bestand“ für die Karte.
  // In Sicht Privat gar nicht (kein Name, keine Nummer, kein Betrag aus dem Business in einem Privat-Gespräch).
  let aktionEin: unknown = input.aktion;
  let felderEin: unknown = input.felder;
  let wofuer = '';
  let wechsel = '';
  if (typeof input.aktion === 'string' && GELD_SATZ_AKTIONEN.has(input.aktion)) {
    if (kontext?.sicht === 'privat') return fehlschlag('rechte', GELD_NUR_BUSINESS);
    let a: Awaited<ReturnType<typeof geldAufloesen>>;
    try { a = await geldAufloesen(input.aktion, input.felder, geldLesen(person), localDay()); }
    catch { return fehlschlag('voruebergehend', 'Fehlgeschlagen: Die Aktion konnte gerade nicht vorbereitet werden.'); }
    if (!a.ok) return fehlschlag(a.klasse, a.fehler);
    aktionEin = a.aktion; felderEin = a.felder; wofuer = a.zusatz ?? ''; wechsel = a.hinweis ?? '';
  }
  const p = aktionPruefen(aktionEin, felderEin);
  if (!p.ok) return fehlschlag('eingabe', p.fehler);
  // 19.12. (Prüfung „Was kann Manni“): im Modus Privat nur Aktionen der Planung — Vertrieb, Finanzen, Prozesse gehören zum Business (Trennung auf dem Server).
  if (kontext?.sicht === 'privat' && p.def.bereich !== 'planung') return fehlschlag('rechte', AKTION_NUR_BUSINESS);
  // 19.12. (Funktions-Check): der Bereich eines Ziels/Meilensteins kommt NUR aus dem Modus des Gesprächs, nie vom Modell — ein Ziel aus dem
  // Privat-Modus landet nie im Business (und umgekehrt).
  if ('space' in p.def.felder) p.felder.space = kontext?.sicht === 'privat' ? 'privat' : 'business';
  const kennung = neueKennung(praefix(p.def.id));
  // Stand JETZT festhalten: geändert bis zum Ja → die Route antwortet 409, nie wird ein anderer Stand freigegeben.
  let stand: string | undefined;
  let eintragTitel: string | undefined;
  let eintrag: Record<string, unknown> | undefined;
  if (p.def.stand) {
    const s = await standLesen(p.def, p.felder, person);
    if (!s.ok) return fehlschlag('eingabe', s.fehler);
    stand = s.stand;
    eintragTitel = s.titel;
    eintrag = s.eintrag;
  }
  // 18.12. (Bank-Härtung): Geld/Außenwirkung auf Rechnung oder Angebot → Betrag, Empfänger, Nummer, Fälligkeit an die Karte — aus demselben
  // Datensatz (mit Stand: dessen Stand gilt beim Ja). Nicht lesbar → keine Karte.
  let geld = '';
  if (brauchtGeldZeile(p.def)) {
    if (!eintrag) {
      const g = await eintragLesen(p.def.route, GELD_ROUTEN[p.def.route].liste, p.felder.id, person);
      if (!g.ok) return fehlschlag('nicht_gefunden', g.fehler);
      eintrag = g.e;
    }
    const z = geldZeile(p.def, eintrag);
    if (!z.ok) return fehlschlag('nicht_gefunden', z.fehler);
    geld = ` — ${z.zeile}`;
  }
  const { lege } = await import('@/lib/manni/stapel');
  // Karte: Was (Titel) · Wofür · Betrag aus dem Bestand · Link (nur über WEG).
  const ziel = p.def.zeigen?.(p.felder, kennung);
  const nachher = `${eintragTitel ? `„${eintragTitel}“: ` : ''}${p.def.vorschau(p.felder)}${geld}${wofuer ? ` — ${wofuer}` : ''}${ziel && GELD_SATZ_AKTIONEN.has(p.def.id) ? ` · ${ziel}` : ''}`;
  const anlass = typeof input.begruendung === 'string' && input.begruendung.trim() ? input.begruendung.trim().slice(0, 400) : undefined;
  // Rechte-Prüfung 13.12.: im Gespräch stand schon Text Dritter (Mail, Web, Notiz …) — die Karte sagt es sichtbar, und eine Aktion nach außen
  // bzw. mit Geld nimmt dann kein Ja per Wort an (`jaPerWort`), nur den Klick auf genau diese Karte.
  const fremd = kontext?.zoe?.fremdGelesen === true;
  const v = await lege({
    werkzeug: AKTION_WERKZEUG, gruppe: 'manni', titel: fremd ? `Prüfen · ${p.def.titel}` : p.def.titel, nachher,
    eingabe: { aktion: p.def.id, felder: p.felder, kennung, ...(stand ? { stand } : {}), ...(fremd ? { fremd: true, wirkung: p.def.wirkung } : {}) },
    person, quelle: 'gespraech', bezug: { art: 'manni', id: kennung },
    ...(anlass ? { anlass } : {}),
  });
  const wie = nurMitSitzung(p.def) ? 'Das geht nach außen bzw. betrifft Geld: ausgeführt wird nur auf das Ja der Person in ihrer eigenen Sitzung (Vision Control oder Stapel).' : 'Ausgeführt wird auf das Ja der Person.';
  return brauchtFreigabe(`VORBEREITET, NICHT AUSGEFÜHRT — ${p.def.titel}: ${nachher}. Karte ${v.id} wartet im Freigabe-Stapel. ${wechsel ? `${wechsel} ` : ''}${wie} Sag knapp, was du vorbereitet hast, und frag nach dem Ja — behaupte NICHT, es sei erledigt oder versendet.`, v.id);
}

export type AktionAntwort = { status: number; json: Record<string, unknown> };

/** Eine geprüfte Aktion ausführen — Sitzung: Route mit der Person wie ein Klick; sonst nur `intern` über den internen Hop. */
export async function aktionAusfuehren(def: AktionDef, felder: Record<string, unknown>, kennung: string, person: string, sitzung: boolean, stand?: string): Promise<AktionAntwort> {
  if (!sitzung && nurMitSitzung(def)) return { status: 403, json: { ok: false, fehler: 'Nach außen und bei Geld nur auf ein Ja aus der eigenen Sitzung — über den Dienstweg wird nichts ausgeführt.' } };
  if (def.stand && !stand) return { status: 409, json: { ok: false, fehler: 'Ohne festgehaltenen Stand wird nichts ausgeführt — bitte neu vorbereiten.' } };
  const body = def.anfrage(felder, kennung, stand);
  if (!sitzung) {
    const { innen } = await import('@/lib/manni/innen');
    type Pfad = Parameters<typeof innen>[0];
    try { return await innen(def.route as Pfad, def.methode, body, person); }
    catch { return { status: 403, json: { ok: false, fehler: 'Diese Aktion geht nur auf ein Ja aus der eigenen Sitzung.' } }; }
  }
  // Wie ein Klick: die Person der Sitzung im Kopf (die Middleware hat sie für DIESE Freigabe-Anfrage geprüft), kein Dienstschlüssel.
  return wieKlick(def.route, def.methode, person, body);
}

/** Abgelehnt? Auch wenn die Route „ok“ antwortet, aber einzelne Änderungen mit Grund zurückweist (CRM: `fehler[]` bei Stufenregeln). */
const abgelehnt = (a: AktionAntwort) => a.status >= 400 || a.json.ok === false || (Array.isArray(a.json.fehler) && a.json.fehler.length > 0);
const fehlerText = (a: AktionAntwort) => {
  const f = a.json.fehler ?? a.json.error;
  return Array.isArray(f) ? f.map(String).join(' · ') : String(f ?? `Abgelehnt (${a.status}).`);
};
const statusAus = (s: number): 400 | 403 | 404 | 409 | 413 => (s === 403 || s === 404 || s === 409 || s === 413 ? s : s === 401 ? 403 : 400);

export const MANNI_STAPEL_ART: StapelArtFreigabe = {
  freigeben: async (vIn, person, opt) => {
    const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
    if (!person || !(await personImHaushaltDesInhabers(person))) return { ok: false, status: 403, fehler: 'Nur im Haushalt des Inhabers.' };
    const { beanspruche, entscheide, loslassen } = await import('@/lib/manni/stapel');
    const a = await beanspruche(vIn.id, person, v => {
      if (v.bezug?.art !== 'manni' || v.werkzeug !== AKTION_WERKZEUG) return { status: 404, fehler: 'Karte nicht gefunden.' };
      if (v.person && v.person !== person) return { status: 403, fehler: 'Nur die Person, für die Manni sie vorbereitet hat, gibt sie frei.' };
      return null;
    });
    if (!a.ok) return { ok: false, status: a.status, fehler: a.fehler };
    const v = a.v;
    // Übernommen wird genau, was vorbereitet wurde — erneut gegen den HEUTIGEN Katalog geprüft.
    const p = aktionPruefen(v.eingabe.aktion, v.eingabe.felder);
    const kennung = typeof v.eingabe.kennung === 'string' ? v.eingabe.kennung : '';
    if (!p.ok || !kennung) { await loslassen(v.id); return { ok: false, status: 400, fehler: p.ok ? 'Kennung fehlt.' : p.fehler }; }
    let r: AktionAntwort;
    const stand = typeof v.eingabe.stand === 'string' ? v.eingabe.stand : undefined;
    // 18.12. (Bank-Härtung): bei Geld/Außenwirkung den Stand des Datensatzes JETZT gegen den der Karte prüfen — auch dort, wo die Route ihn nicht nimmt
    // (Mahnung). Geändert seit dem Vorbereiten → 409, nichts ausgeführt (Betrag/Empfänger an der Karte wären sonst nicht mehr wahr).
    if (stand && p.def.stand && brauchtGeldZeile(p.def)) {
      const jetzt = await standLesen(p.def, p.felder, person).catch(() => null);
      if (!jetzt?.ok || jetzt.stand !== stand) { await loslassen(v.id); return { ok: false, status: 409, fehler: 'Der Datensatz hat sich seit dem Vorbereiten geändert — Betrag oder Empfänger stimmen evtl. nicht mehr. Nichts ausgeführt; bitte neu vorbereiten.' }; }
    }
    try { r = await aktionAusfuehren(p.def, p.felder, kennung, person, opt?.sitzung === true, stand); }
    catch (e) { await loslassen(v.id); throw e; }
    if (abgelehnt(r)) { await loslassen(v.id); return { ok: false, status: statusAus(r.status >= 400 ? r.status : 409), fehler: fehlerText(r) }; }
    const ziel = p.def.zeigen?.(p.felder, kennung);
    // 18.12. („per Satz“): „Stell die Rechnung für Mandat X“ ohne Entwurf — der Entwurf steht jetzt; die Karte „Rechnung stellen“ (Klasse geld, mit
    // Stand, Betrag und Empfänger aus dem Entwurf) kommt dazu. Sie ist ein EIGENES Ja per Klick — hier wird nichts gestellt.
    let folge = '';
    if (p.def.id === 'rechnung_entwurf' && p.felder.stellen === true) {
      const rid = (r.json.rechnung as { id?: unknown } | undefined)?.id;
      try {
        const f = typeof rid === 'string' ? await vorbereiten({ aktion: 'rechnung_stellen', felder: { id: rid }, begruendung: 'Folgt auf den eben angelegten Rechnungsentwurf.' }, '', person, v.eingabe.fremd === true ? { zoe: { fremdGelesen: true } } : undefined) : null;
        folge = f && typeof f !== 'string' && f.art === 'braucht_freigabe' ? ' · Die Karte „Rechnung stellen“ liegt jetzt bereit (eigenes Ja).' : ` · Die Karte zum Stellen konnte nicht vorbereitet werden${f && typeof f !== 'string' ? `: ${f.meldung.slice(0, 200)}` : ''} — bitte den Entwurf prüfen.`;
      } catch { folge = ' · Die Karte zum Stellen konnte nicht vorbereitet werden — bitte den Entwurf prüfen.'; }
    }
    // 19.12. (lib/manni/mail-neu.ts): die Mahnstufe ist vermerkt — die Mahn-Mail (Empfänger = Kontakt der Rechnung, Text = der Mahntext dieser
    // Stufe) kommt als ZWEITE Karte dazu. Kein neuer Sendeweg: sie geht erst mit eigenem Klick über die Sende-Stelle der Inbox hinaus. Fehlt
    // Kontakt, Adresse oder Postfach, bleibt es beim Mahntext an der Rechnung — der Grund steht im Ergebnis (ohne Namen).
    if (p.def.id === 'rechnung_mahnen') {
      try {
        const m = await (await import('./mail-neu')).mahnMailVorbereiten(person, String(p.felder.id), { fremd: v.eingabe.fremd === true });
        folge = m.ok ? ' · Die Karte „Mahn-Mail senden“ liegt jetzt bereit (eigener Klick).' : ` · Keine Mahn-Mail-Karte: ${m.fehler.slice(0, 220)}`;
      } catch { folge = ' · Die Mahn-Mail-Karte konnte nicht vorbereitet werden — der Mahntext steht an der Rechnung.'; }
    }
    const text = `Erledigt: ${p.def.titel} — ${p.def.vorschau(p.felder)}${ziel ? ` (${ziel})` : ''}${folge}`;
    await entscheide(v.id, 'freigegeben', { ergebnis: text, von: person, ausArbeit: true });
    const { notiere } = await import('@/lib/manni/protokoll');
    await notiere({ werkzeug: AKTION_WERKZEUG, gruppe: 'manni', risiko: 'freigabe', eingabe: { aktion: p.def.id }, ergebnis: text, ok: true, quelle: 'stapel', person, ruecknahme: null });
    return { ok: true, text };
  },
};

export const AKTION_WERKZEUGE: Record<string, { gruppe: string; lauf: typeof vorbereiten }> = {
  [AKTION_WERKZEUG]: { gruppe: 'manni', lauf: vorbereiten },
};

export const AKTION_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>) => Promise<Vorschau> }> = {
  // Frei, weil es NUR eine Karte in den Stapel legt (wie crm_vorschlag) — ausgeführt wird erst auf das Ja.
  [AKTION_WERKZEUG]: {
    gruppe: 'manni', risiko: 'frei',
    vorschau: async i => {
      const def = typeof i.aktion === 'string' ? AKTION.get(i.aktion) : undefined;
      return { titel: def ? `Vorbereiten: ${def.titel}` : 'Aktion vorbereiten', nachher: def ? def.vorschau((i.felder ?? {}) as Record<string, unknown>) : String(i.aktion ?? '') };
    },
  },
};

export const AKTION_WERKZEUG_DEFS = [
  {
    name: AKTION_WERKZEUG,
    description: `Bereitet EINE Aktion in MAKE OS vor (Business) und legt sie als Karte zum Ja in den Freigabe-Stapel — es ändert selbst nichts. Nutze das, wenn die Person etwas angelegt, gestellt oder verschickt haben will, wofür du kein eigenes Werkzeug hast. Nenne danach in einem Satz, was genau passiert (bei „aussen“/„geld“: Empfänger bzw. Betrag), und frag nach dem Ja. Felder mit * sind Pflicht. Katalog:\n${katalogText()}`,
    input_schema: {
      type: 'object',
      properties: {
        aktion: { type: 'string', enum: [...AKTION.keys()], description: 'Kennung aus dem Katalog' },
        felder: { type: 'object', description: 'Die Felder der Aktion laut Katalog', additionalProperties: true },
        begruendung: { type: 'string', maxLength: 400, description: 'Warum — ein Satz, steht an der Karte (optional)' },
      },
      required: ['aktion', 'felder'],
    },
  },
];
