// ─── Manni: Marketing, Netzwerken, Events (18.12., Vision Control, Paket A3) — nur Business ──────────────────────────────────────────────────
// Lesen:
//   netzwerk_lage        EIN Blick: wer ist lange nicht kontaktiert (Pflege-Regel von „Wer ist heute dran?“), anstehende Events mit Anmeldestand und
//                        offenen Checklisten-Punkten, nachzubereitende Events (Gäste da, nicht nachgefasst), Redaktionsplan, aktive Kampagnen — NUR
//                        Kennungen, Zahlen, Zustände (lib/manni/marketing-lage.ts). Kein Name, kein Titel, keine Notiz: das Gespräch bleibt „nicht fremd
//                        gelesen“, die Handgriffe danach wirken direkt. Inhalte liest Manni über kontakt_akte, events_lage, marketing_lage (gekapselt).
// Interne Handgriffe (Vertrag `intern`, über die offiziellen Routen im Namen der Person — `innen()`):
//   event_notiz          eigene Notiz an ein Event anhängen (PATCH /api/crm/bestand, `teil` mit Stand; über 3.000 Zeichen 413, nie gekürzt).
//   kampagne_zuordnen    Kontakt einer Kampagne zuordnen (PATCH /api/crm/bestand, `kontaktIds` mit Stand) — nie mit Werbesperre; Art. 18 ist unsichtbar.
//   netzwerk_erinnerung  Netzwerk-Erinnerung als Follow-up am Kontakt (POST /api/crm/followup `anlegen`, Quelle `kadenz`) — steht schon eine offene
//                        Erinnerung am selben Tag, wird nichts doppelt angelegt.
// Versand, Einladung, Post, Veröffentlichen gibt es hier NICHT — das bleibt `crm_vorschlag` (Karte: einladung_entwurf, gaesteliste, beitrag_entwurf,
// newsletter_entwurf, danke_entwurf). Social wird nie automatisch veröffentlicht. Nach fremdem Text macht die Hülle (`wirkungsEntscheid`) jeden
// Handgriff zur Karte. Kein Schema trägt ein Feld für Bereich/Modus; Sicht Privat lehnt jedes Werkzeug selbst ab.

import type { Risiko, Vorschau } from '@/lib/manni/register';
import type { WerkzeugKontext } from '@/lib/manni/werkzeuge';
import { fehlschlag, type WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import { KAG_REGISTER, KAG_WERKZEUG_DEFS, KAG_WERKZEUGE } from './kampagne-aus-gespraechen-server';
import { eventsAnstehend, eventsNachzubereiten, kampagnenKurz, pflegeKandidaten, redaktionsplan, eventZeile, nachbereitenZeile, pflegeZeile, beitragZeile, kampagneZeile, kaltStand, kaltStandText } from './marketing-lage';

export const NETZWERK_LAGE = 'netzwerk_lage';
export const EVENT_NOTIZ = 'event_notiz';
export const KAMPAGNE_ZUORDNEN = 'kampagne_zuordnen';
export const NETZWERK_ERINNERUNG = 'netzwerk_erinnerung';
export const A3 = { notizZeichen: 600, eventNotizGesamt: 3000, erinnerungZeichen: 300, pflegeMax: 40, pflegeStd: 15 } as const;

const KENNUNG = /^[a-z0-9][a-z0-9:_-]{0,79}$/i;
const TAG = /^\d{4}-\d{2}-\d{2}$/;
const kurz = (v: unknown, n: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const text = (v: unknown) => (typeof v === 'string' ? v.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(/[ \t]+/g, ' ').trim() : '');
const KEIN_BUSINESS = 'Marketing, Netzwerken und Events gehören zum Modus Business — hier nicht verfügbar.';
const KEIN_CRM = 'Nicht ausgeführt: Marketing, Netzwerken und Events liest Manni nur für Personen im Haushalt des Inhabers.';

type Lauf = (i: Record<string, unknown>, o: string, p?: string, k?: WerkzeugKontext) => Promise<WerkzeugRueckgabe>;

async function sichtFuer(person: string | undefined, k?: WerkzeugKontext) {
  if (k?.sicht === 'privat') return { fehler: fehlschlag('rechte', KEIN_BUSINESS) };
  if (!person) return { fehler: fehlschlag('rechte', KEIN_CRM) };
  const { crmSicht } = await import('./crm-sicht');
  const s = await crmSicht(person);
  if (!s) return { fehler: fehlschlag('rechte', KEIN_CRM) };
  return { s };
}

const block = (titel: string, zeilen: string[], leer: string) => `${titel} (${zeilen.length}):\n${zeilen.length ? zeilen.map(z => `- ${z}`).join('\n') : `- ${leer}`}`;

const netzwerkLage: Lauf = async (i, _o, p, k) => {
  const r = await sichtFuer(p, k);
  if ('fehler' in r) return r.fehler!;
  const { s } = r;
  const nur = typeof i.nur === 'string' ? i.nur : 'alles';
  const n = Number.isInteger(i.anzahl) ? Math.min(A3.pflegeMax, Math.max(1, Number(i.anzahl))) : A3.pflegeStd;
  const teile: string[] = [`NETZWERK & MARKETING ${s.heute} — nur Kennungen und Zahlen; Namen, Titel und Inhalte sieht die Person auf der Bühne (ansicht_zeigen mit art kontakt/event/beitrag/kampagne) bzw. liest du mit kontakt_akte, events_lage, marketing_lage.`];
  if (nur === 'alles' || nur === 'netzwerk') {
    const pf = pflegeKandidaten(s.kontakte, s.crm.wertelisten, s.heute, s.person, n);
    teile.push(block('Lange nicht kontaktiert (Kreis A/B, Multiplikatoren; Takt überschritten)', pf.map(pflegeZeile), 'niemand — alle Beziehungen im Takt'));
  }
  if (nur === 'alles' || nur === 'events') {
    teile.push(block('Anstehende Events (45 Tage)', eventsAnstehend(s.crm.events, s.crm.teilnahmen, s.heute).map(eventZeile), 'keine'));
    teile.push(block('Nachzubereiten (Gäste da, noch nicht nachgefasst; 30 Tage)', eventsNachzubereiten(s.crm.events, s.crm.teilnahmen, s.heute).map(nachbereitenZeile), 'nichts'));
  }
  if (nur === 'alles' || nur === 'redaktion') {
    const rp = redaktionsplan(s.crm.beitraege ?? [], s.heute);
    teile.push(block(`Redaktionsplan (4 Wochen; ${rp.ohneDatum} Ideen ohne Datum; ${rp.veroeffentlicht30} veröffentlicht in 30 Tagen)`, rp.geplant.map(beitragZeile), 'nichts geplant'));
  }
  if (nur === 'alles' || nur === 'kampagnen') {
    teile.push(block('Kampagnen (aktiv und Entwurf)', kampagnenKurz(s.crm.kampagnen ?? []).map(kampagneZeile), 'keine'));
  }
  if (s.eingeschraenkt.size) teile.push(`${s.eingeschraenkt.size} eingeschränkte Kontakte (Art. 18) zählen nirgends mit.`);
  teile.push('Handgriffe: netzwerk_erinnerung (Follow-up am Kontakt), kampagne_zuordnen, event_notiz. Einladung, Gästeliste, Beitrag, Newsletter, Danke nur als Karte über crm_vorschlag — nichts wird versendet oder veröffentlicht. Geführt: ablauf_starten mit netzwerk-runde, event-vorbereiten, event-nachbereiten.');
  return teile.join('\n\n');
};

async function crmTeil(liste: 'events' | 'kampagnen', id: string, felder: Record<string, unknown>, alt: object, person: string): Promise<WerkzeugRueckgabe | null> {
  const { standVon } = await import('@/lib/crm/crm-stand');
  const { innen, innenFehler, innenKlasse, innenNein } = await import('./innen');
  const r = await innen('/api/crm/bestand', 'PATCH', { ops: [{ liste, op: 'teil', id, felder, stand: standVon(alt) }] }, person);
  if (innenNein(r)) return fehlschlag(r.status === 409 ? 'konflikt' : innenKlasse(r), `Nicht gespeichert: ${innenFehler(r)}`);
  return null;
}

const eventNotiz: Lauf = async (i, _o, p, k) => {
  const r = await sichtFuer(p, k);
  if ('fehler' in r) return r.fehler!;
  const { s } = r;
  const id = kurz(i.event, 80);
  if (!KENNUNG.test(id)) return fehlschlag('eingabe', 'Fehlgeschlagen: event fehlt (Kennung event=… aus netzwerk_lage oder events_lage).');
  const e = s.crm.events.find(x => x.id === id && !(x as { geloeschtAm?: string }).geloeschtAm);
  if (!e) return fehlschlag('nicht_gefunden', `Event ${id} gibt es nicht.`);
  const notiz = text(i.notiz);
  if (!notiz) return fehlschlag('eingabe', 'Fehlgeschlagen: notiz fehlt (in den Worten der Person).');
  if (notiz.length > A3.notizZeichen) return fehlschlag('grenze', `Die Notiz ist zu lang (${notiz.length} Zeichen, höchstens ${A3.notizZeichen}) — nichts gespeichert.`);
  const zeile = `${s.heute} · ${notiz}`;
  const alt = e.notiz ?? '';
  if (alt.split('\n').includes(zeile)) return `Diese Notiz steht schon an event=${e.id} — nichts doppelt.`;
  const neu = alt ? `${alt}\n${zeile}` : zeile;
  if (neu.length > A3.eventNotizGesamt) return fehlschlag('grenze', `Die Notiz des Events wäre zu lang (${neu.length} von höchstens ${A3.eventNotizGesamt} Zeichen) — nichts gespeichert. Ältere Notizen auf der Seite des Events kürzen.`);
  const f = await crmTeil('events', e.id, { notiz: neu }, e, s.person);
  if (f) return f;
  return `Notiz an event=${e.id} gespeichert (${notiz.length} Zeichen).`;
};

const kampagneZuordnen: Lauf = async (i, _o, p, k) => {
  const r = await sichtFuer(p, k);
  if ('fehler' in r) return r.fehler!;
  const { s } = r;
  const kid = kurz(i.kampagne, 80); const cid = kurz(i.kontakt, 80);
  if (!KENNUNG.test(kid) || !KENNUNG.test(cid)) return fehlschlag('eingabe', 'Fehlgeschlagen: kampagne und kontakt sind Pflicht (Kennungen aus netzwerk_lage, kampagnen_lage bzw. crm_suche).');
  const ka = (s.crm.kampagnen ?? []).find(x => x.id === kid && !(x as { geloeschtAm?: string }).geloeschtAm);
  if (!ka) return fehlschlag('nicht_gefunden', `Kampagne ${kid} gibt es nicht.`);
  if (ka.status === 'abgeschlossen' || ka.status === 'abgebrochen') return fehlschlag('konflikt', `Kampagne ${kid} ist ${ka.status} — dort wird niemand mehr zugeordnet.`);
  // Art. 18: eingeschränkte Kontakte sind für Manni nicht da (dieselbe Antwort wie unbekannt).
  const kt = s.kontakt(cid);
  if (!kt) return fehlschlag('nicht_gefunden', `Kontakt ${cid} gibt es nicht (oder er ist nicht verarbeitbar).`);
  if (kt.werbesperre) return fehlschlag('sperre', `Kontakt ${cid} hat eine Werbesperre — keine Kampagne.`);
  if ((ka.kontaktIds ?? []).includes(kt.id)) return `Kontakt ${kt.id} ist schon in kampagne=${ka.id} — nichts doppelt.`;
  // Die Kampagne nimmt nur Kennungen der heutigen Form (`c-…`, Säuberer in lib/crm/speicher.ts) — eine ältere fiele dort still heraus.
  if (!/^c-[a-z0-9-]{4,60}$/.test(kt.id)) return fehlschlag('eingabe', `Kontakt ${kt.id} trägt eine ältere Kennung und kann keiner Kampagne zugeordnet werden — erst den Kennungs-Umzug (Stammdaten › Datenqualität).`);
  const f = await crmTeil('kampagnen', ka.id, { kontaktIds: [...(ka.kontaktIds ?? []), kt.id] }, ka, s.person);
  if (f) return f;
  return `Kontakt ${kt.id} der kampagne=${ka.id} zugeordnet (jetzt ${(ka.kontaktIds ?? []).length + 1} Kontakte). Angesprochen wird dadurch niemand.`;
};

const netzwerkErinnerung: Lauf = async (i, _o, p, k) => {
  const r = await sichtFuer(p, k);
  if ('fehler' in r) return r.fehler!;
  const { s } = r;
  const cid = kurz(i.kontakt, 80);
  if (!KENNUNG.test(cid)) return fehlschlag('eingabe', 'Fehlgeschlagen: kontakt fehlt (Kennung aus netzwerk_lage oder crm_suche).');
  const kt = s.kontakt(cid);
  if (!kt) return fehlschlag('nicht_gefunden', `Kontakt ${cid} gibt es nicht (oder er ist nicht verarbeitbar).`);
  const faellig = String(i.faellig ?? '');
  if (!TAG.test(faellig)) return fehlschlag('eingabe', 'Fehlgeschlagen: faellig fehlt (JJJJ-MM-TT).');
  if (faellig < s.heute) return fehlschlag('eingabe', 'Das Datum liegt in der Vergangenheit.');
  const t = text(i.text) || 'Beziehung pflegen — melden';
  if (t.length > A3.erinnerungZeichen) return fehlschlag('grenze', `Der Text ist zu lang (höchstens ${A3.erinnerungZeichen} Zeichen) — nichts angelegt.`);
  const schon = (s.crm.followups ?? []).find(f => f.status === 'offen' && f.kontaktId === kt.id && f.faellig === faellig && (f.quelle === 'kadenz' || f.quelle === 'zoe'));
  if (schon) return `Am ${faellig} steht schon eine offene Erinnerung an kontakt=${kt.id} (${schon.id}) — nichts doppelt.`;
  const { innen, innenFehler, innenKlasse, innenNein } = await import('./innen');
  const a = await innen('/api/crm/followup', 'POST', { aktion: 'anlegen', kontaktId: kt.id, bezug: { art: 'kontakt', id: kt.id }, text: t, faellig, quelle: 'kadenz' }, s.person);
  if (innenNein(a)) return fehlschlag(innenKlasse(a), `Nicht angelegt: ${innenFehler(a)}`);
  const fid = (a.json.followup as { id?: string } | undefined)?.id;
  return `Netzwerk-Erinnerung an kontakt=${kt.id} am ${faellig} angelegt${fid ? ` (${fid})` : ''}. Gemeldet wird nichts — es ist ein Follow-up der Person.`;
};

// ─── 19.12. (Abdeckung P2, MANNI_ABDECKUNG.md): `marketing_stand` — die Kennungen für die Aktionen aus lib/manni/aktionen/marketing.ts ─────────────
// Gelesen wird wie ein Klick der Person über die GET der Oberfläche (Kopf `x-make-user`, kein Dienstschlüssel): dieselben Tore, dieselbe Sicht,
// dasselbe Lese-Protokoll — ein Team-Konto ohne Inhalte bekommt 403, ein Konto „nur Business“ nur Entwürfe, ein fremder Haushalt nichts.
// Zurück gehen NUR Kennungen, Zahlen, Zustände und selbst vergebene Namen (Leadkanal, Vertragsvorlage) — kein Text Dritter (keine Vertragspartner,
// keine Kommentare, keine Gäste-Namen): das Gespräch bleibt „nicht fremd gelesen“.
export const MARKETING_STAND = 'marketing_stand';
// 19.12. (Kampagne aus Gesprächen): `kampagne` = Stand und Antworten EINER Kampagne mit Mail-Reihe (kennung=<Kampagne>) — nur Zahlen.
export const STAND_TEILE = ['planung', 'vertraege', 'newsletter', 'werkstatt', 'community', 'gaeste', 'kundenlink', 'kampagne'] as const;
type StandTeil = typeof STAND_TEILE[number];
type RoutenHandler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
const STAND_ROUTEN: Record<string, () => Promise<Record<string, unknown>>> = {
  '/api/crm/planung': () => import('@/app/api/crm/planung/route'),
  '/api/vertraege': () => import('@/app/api/vertraege/route'),
  '/api/vertraege/vorlagen': () => import('@/app/api/vertraege/vorlagen/route'),
  '/api/crm/bestand': () => import('@/app/api/crm/bestand/route'),
  '/api/brevo/newsletter': () => import('@/app/api/brevo/newsletter/route'),
  '/api/social/werkstatt': () => import('@/app/api/social/werkstatt/route'),
  '/api/social/community': () => import('@/app/api/social/community/route'),
  '/api/fulfillment/kunde': () => import('@/app/api/fulfillment/kunde/route'),
};
type Gelesen = { ok: true; json: Record<string, unknown> } | { ok: false; status: number; fehler: string };
/** Eine Route der Oberfläche im Prozess lesen — wie ein Klick der Person. `body` nur für die lesende Rückfrage „Empfänger“ des Newsletters. */
async function wieKlickLesen(pfad: string, person: string, abfrage = '', body?: Record<string, unknown>): Promise<Gelesen> {
  const h = (await STAND_ROUTEN[pfad]())[body ? 'POST' : 'GET'] as RoutenHandler | undefined;
  if (typeof h !== 'function') return { ok: false, status: 405, fehler: 'Nicht lesbar.' };
  const { BAU_KOPF, bauKennung } = await import('@/lib/bau/kennung');
  const bau = bauKennung();
  const res = await h(new Request(`http://intern${pfad}${abfrage ? `?${abfrage}` : ''}`, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', 'x-make-user': person, ...(bau ? { [BAU_KOPF]: bau } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }), { params: Promise.resolve({}) });
  const json = await res.json().catch(() => ({})) as Record<string, unknown>;
  if (res.status >= 400 || json.ok === false) return { ok: false, status: res.status, fehler: kurz(json.fehler ?? json.error ?? `Nicht lesbar (${res.status}).`, 300) };
  return { ok: true, json };
}
const feld = (o: unknown, pfad: string): unknown => pfad.split('.').reduce<unknown>((k, t) => (k && typeof k === 'object' ? (k as Record<string, unknown>)[t] : undefined), o);
const zeilenAus = (o: unknown, pfad: string) => { const l = feld(o, pfad); return (Array.isArray(l) ? l : []).filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && typeof (x as { id?: unknown }).id === 'string'); };
const nein = (g: Gelesen & { ok: false }) => fehlschlag(g.status === 403 || g.status === 401 ? 'rechte' : g.status === 404 ? 'nicht_gefunden' : g.status >= 500 ? 'voruebergehend' : 'eingabe', `Nicht lesbar: ${g.fehler}`);
const STAND_MAX = 60;
/** Höchstens `STAND_MAX` Zeilen — der Rest wird gezählt, nie still verschluckt. */
const deckel = (z: string[]) => (z.length > STAND_MAX ? [...z.slice(0, STAND_MAX), `… und ${z.length - STAND_MAX} weitere (in der Oberfläche)`] : z);

/** Kalt-Zähler von heute aus dem Mail-Stapel des Motors (nur lesen). `nur` = eine Kampagne. null = nicht lesbar. */
async function kaltHeute(heute: string, nur: string | null): Promise<string | null> {
  try {
    const [{ ladePost }, { kaltJeKampagneVon, kaltGesamtVon }] = await Promise.all([import('@/lib/crm/kampagnen-motor'), import('@/lib/crm/kampagnen-post')]);
    const post = await ladePost(); // derselbe Bestand wie die Motor-Route (Haushalt der Kartei)
    const kalt = Object.entries(post.reihen ?? {}).filter(([id, r]) => !!r?.kalt && !r.zurueck && (!nur || id === nur)).map(([id]) => id);
    if (nur && !kalt.length) return null;
    return kaltStandText(kaltStand({ tage: post.tage, heute, jeKampagne: kaltJeKampagneVon(post.einstellungen), gesamt: kaltGesamtVon(post.einstellungen), kalt }), heute);
  } catch { return null; }
}

const marketingStand: Lauf = async (i, _o, p, k) => {
  const r = await sichtFuer(p, k);
  if ('fehler' in r) return r.fehler!;
  const person = r.s.person;
  const nur = STAND_TEILE.includes(i.nur as StandTeil) ? i.nur as StandTeil : null;
  if (!nur) return fehlschlag('eingabe', `Fehlgeschlagen: nur fehlt (${STAND_TEILE.join(', ')}).`);
  const kennung = typeof i.kennung === 'string' ? i.kennung.trim() : '';
  if (kennung && !KENNUNG.test(kennung)) return fehlschlag('eingabe', 'Fehlgeschlagen: kennung ist keine gültige Kennung.');
  const kopf = 'Nur Kennungen, Zahlen und Zustände — Inhalte sieht die Person in der Oberfläche. Ändern nur über aktion_vorbereiten (Karte zum Ja).';

  if (nur === 'planung') {
    const g = await wieKlickLesen('/api/crm/planung', person, 'space=business');
    if (!g.ok) return nein(g);
    const kanaele = zeilenAus(g.json, 'datei.kanaele').map(x => `leadkanal=${x.id} · „${kurz(x.name, 60)}“ · ${kurz(x.herkunft, 20)} · ${x.aktiv === false ? 'pausiert' : 'aktiv'} · ${Number(x.leadsMonat) || 0} Leads/Monat · Zyklus ${Number(x.zyklusWochen) || 0} Wochen`);
    const ziele = zeilenAus(g.json, 'datei.ziele').map(x => `umsatzziel=${x.id} · gesellschaft=${kurz(x.gesellschaft, 40)} · ${kurz(x.von, 10)} bis ${kurz(x.bis, 10)} · ${Number(x.umsatz) || 0} € netto${typeof x.dealWert === 'number' ? ` · Ø Deal ${x.dealWert} €` : ''}`);
    return [`VERTRIEBSPLANUNG. ${kopf}`, block('Leadkanäle', deckel(kanaele), 'keine — leadkanal_anlegen'), block('Umsatzziele', deckel(ziele), 'keine — umsatzziel_anlegen'), 'Aktionen: umsatzziel_anlegen, umsatzziel_aendern, leadkanal_anlegen, leadkanal_aendern.'].join('\n\n');
  }
  if (nur === 'vertraege') {
    const [v, vl] = await Promise.all([wieKlickLesen('/api/vertraege', person), wieKlickLesen('/api/vertraege/vorlagen', person)]);
    if (!v.ok) return nein(v);
    const vorlagen = vl.ok ? zeilenAus(vl.json, 'vorlagen').filter(x => x.archiviert !== true).map(x => `vorlage=${x.id} · „${kurz(x.titel ?? x.name, 80)}“${x.art ? ` · Art ${kurz(x.art, 30)}` : ''}${x.ampel ? ` · Prüfstand ${kurz(x.ampel, 12)}` : ''}`) : [];
    const vertraege = zeilenAus(v.json, 'vertraege').map(x => `vertrag=${x.id} · ${x.nummer ? `Nr. ${kurz(x.nummer, 40)}` : 'ohne Nummer'} · Status ${kurz(x.status, 16)}${x.vorlageId ? ` · vorlage=${kurz(x.vorlageId, 60)}` : ''}${x.mandatId ? ` · mandat=${kurz(x.mandatId, 60)}` : ''}${x.angebotId ? ` · angebot=${kurz(x.angebotId, 60)}` : ''}`);
    return [`VERTRÄGE. ${kopf} Keine rechtliche Bewertung — keine Rechtsberatung.`, block('Vorlagen (nicht archiviert)', deckel(vorlagen), vl.ok ? 'keine' : 'nicht lesbar'), block('Verträge', deckel(vertraege), 'keine'), 'Aktionen: vertrag_anlegen (Entwurf), vertrag_fertigstellen, vertrag_versenden (über Brevo), vertrag_status.'].join('\n\n');
  }
  if (nur === 'newsletter') {
    const g = await wieKlickLesen('/api/crm/bestand', person, 'space=business');
    if (!g.ok) return nein(g);
    const alle = zeilenAus(g.json, 'stand.newsletter');
    if (kennung) {
      const a = alle.find(x => x.id === kennung);
      if (!a) return fehlschlag('nicht_gefunden', 'Nicht gefunden: diese Newsletter-Ausgabe gibt es nicht (mehr).');
      // Die Rückfrage „An n Empfänger …“ der Oberfläche (POST `versand-lage`, schreibt nichts) — nur Zahlen.
      const l = await wieKlickLesen('/api/brevo/newsletter', person, '', { aktion: 'versand-lage', id: kennung });
      return `NEWSLETTER newsletter=${kennung} · Status ${kurz(a.status, 12)} · ${a.brevoEntwurf ? 'liegt als Entwurf in Brevo' : 'noch nicht an Brevo übertragen'}.\n${l.ok ? `Empfänger der Newsletter-Liste jetzt: ${Number(l.json.empfaenger)} — genau diese Zahl bestätigt die Person für newsletter_versenden.` : `Versand gerade nicht möglich: ${l.fehler}`}`;
    }
    const z = alle.map(x => `newsletter=${x.id} · Status ${kurz(x.status, 12)}${x.datum ? ` · ${kurz(x.datum, 10)}` : ''} · ${Array.isArray(x.beitragIds) ? x.beitragIds.length : 0} Beiträge · ${x.brevoEntwurf ? 'Entwurf in Brevo' : 'nicht in Brevo'}`);
    return [`NEWSLETTER. ${kopf}`, block('Ausgaben', deckel(z), 'keine'), 'Mit kennung=<Ausgabe> kommt die Zahl der Empfänger für den Versand. Aktionen: newsletter_brevo_entwurf, newsletter_test (nur an die eigene Adresse), newsletter_versenden.'].join('\n\n');
  }
  if (nur === 'werkstatt') {
    const g = await wieKlickLesen('/api/social/werkstatt', person);
    if (!g.ok) return nein(g);
    const z = zeilenAus(g.json, 'auftraege').map(x => `auftrag=${x.id} · ${kurz(x.ziel, 5)} ${kurz(x.format, 5)} · Status ${kurz(x.status, 12)} · ${Array.isArray(x.clips) ? x.clips.length : 0} Clips${x.kanalId ? ` · kanal=${kurz(x.kanalId, 60)}` : ''}${Array.isArray(x.pruefung) && x.pruefung.length ? ` · ${x.pruefung.length} offene Punkte vor dem Rendern` : ''}`);
    const bereit = feld(g.json, 'bereit') as { rendern?: unknown } | undefined;
    return [`REEL-WERKSTATT. ${kopf}`, block('Aufträge', deckel(z), 'keine — werkstatt_anlegen'), `Rendern auf dieser Instanz: ${bereit?.rendern ? 'eingerichtet' : 'nicht eingerichtet'}. Aktionen: werkstatt_anlegen, werkstatt_rendern.`].join('\n\n');
  }
  if (nur === 'community') {
    const g = await wieKlickLesen('/api/social/community', person);
    if (!g.ok) return nein(g);
    const z = zeilenAus(g.json, 'faeden').filter(x => x.offen === true).map(x => `faden=${x.id} · kanal=${kurz(x.kanalId, 60)} · ${x.art === 'dm' ? `DM${x.fensterOffen === false ? ' (24-Stunden-Fenster zu — nur in der App)' : ''}` : 'Kommentare'} · ${Array.isArray(x.eintraege) ? x.eintraege.length : 0} Nachrichten · ${Number(x.ungelesen) || 0} ungelesen`);
    return [`COMMUNITY (Instagram), offene Gespräche. ${kopf} Was geschrieben wurde, liest die Person unter Marketing › Social.`, block('Offen', deckel(z), 'nichts offen'), 'Aktionen: community_antworten (geht sofort raus — nur per Klick, Text in den Worten der Person), community_erledigt.'].join('\n\n');
  }
  if (nur === 'gaeste') {
    if (!kennung) return fehlschlag('eingabe', 'Fehlgeschlagen: kennung fehlt (das Event, event=… aus events_lage oder netzwerk_lage).');
    const g = await wieKlickLesen('/api/crm/bestand', person, 'space=business');
    if (!g.ok) return nein(g);
    if (!zeilenAus(g.json, 'stand.events').some(x => x.id === kennung)) return fehlschlag('nicht_gefunden', 'Nicht gefunden: dieses Event gibt es nicht (mehr).');
    // Art. 18: Teilnahmen eingeschränkter Kontakte fehlen ganz (nur gezählt) — dieselbe Leitplanke wie die CRM-Sicht.
    const alle = zeilenAus(g.json, 'stand.teilnahmen').filter(x => x.eventId === kennung);
    const sichtbar = alle.filter(x => !r.s.eingeschraenkt.has(String(x.kontaktId)));
    const z = sichtbar.map(x => `teilnahme=${x.id} · kontakt=${kurz(x.kontaktId, 60)} · ${kurz(x.status, 12)}${x.rolle && x.rolle !== 'gast' ? ` · ${kurz(x.rolle, 10)}` : ''}${x.followUpAm ? ' · nachgefasst' : ''}`);
    return [`GÄSTELISTE event=${kennung}. ${kopf} Namen: kontakt_akte bzw. ansicht_zeigen.`, block('Teilnahmen', deckel(z), 'keine — event_gast_hinzu'), ...(alle.length > sichtbar.length ? [`${alle.length - sichtbar.length} Teilnahme(n) eingeschränkter Kontakte (Art. 18) ausgeblendet.`] : []), 'Aktionen: event_gast_hinzu, event_gast_status, event_gast_weg (löscht — nur per Klick).'].join('\n\n');
  }
  // 19.12.: Stand einer Kampagne mit Reihe (Ziele je Zustand, Mails je Status, Antworten) — lib/manni/kampagne-aus-gespraechen-server.ts.
  // 23.12. (B2): ohne kennung bzw. zusätzlich die Kalt-Mails von heute (gesendet / Grenze je Kampagne / gesamt) — nur Zahlen.
  if (nur === 'kampagne') {
    const kalt = await kaltHeute(r.s.heute, kennung || null);
    if (!kennung) return kalt ?? fehlschlag('voruebergehend', 'Nicht lesbar: der Stand der Kalt-Mails ist gerade nicht lesbar.');
    const st = await (await import('./kampagne-aus-gespraechen-server')).kampagneStand(person, kennung);
    return typeof st === 'string' && kalt ? `${st}\n${kalt}` : st;
  }
  // kundenlink
  if (!kennung) return fehlschlag('eingabe', 'Fehlgeschlagen: kennung fehlt (das Mandat, aus mandate_lage bzw. lieferung_lage).');
  const g = await wieKlickLesen('/api/fulfillment/kunde', person, `m=${encodeURIComponent(kennung)}`);
  if (!g.ok) return nein(g);
  const zeile = (l: Record<string, unknown>) => `kundenlink=${l.id} · ${kurz(l.status, 12)} · gültig bis ${kurz(l.ablaufAm, 10)}${l.zuletztAm ? ` · zuletzt geöffnet ${kurz(l.zuletztAm, 10)}` : ''}`;
  const aktiv = feld(g.json, 'link') as Record<string, unknown> | null | undefined;
  const schalter = feld(g.json, 'schalter') as { an?: unknown } | undefined;
  return [`KUNDEN-LINK mandat=${kennung}. ${kopf} Den Link selbst (Adresse mit Token) gibt es nur einmal beim Anlegen in der Oberfläche — nie hier.`,
    `Schalter: ${schalter?.an ? 'an' : 'aus'} · Fall gestartet: ${g.json.fall ? 'ja' : 'nein'} · Aktiver Link: ${aktiv ? zeile(aktiv) : 'keiner'}`,
    block('Verlauf (jüngste fünf)', zeilenAus(g.json, 'verlauf').map(zeile), 'keine Links'),
    'Aktionen: kundenlink_verlaengern, kundenlink_widerrufen (nur per Klick). Neu anlegen: in der Oberfläche (Fulfillment › Fall › Kunde).'].join('\n\n');
};

export const MARKETING_A3_WERKZEUGE: Record<string, { gruppe: string; lauf: Lauf }> = {
  [NETZWERK_LAGE]: { gruppe: 'markttraktion', lauf: netzwerkLage },
  [EVENT_NOTIZ]: { gruppe: 'markttraktion', lauf: eventNotiz },
  [KAMPAGNE_ZUORDNEN]: { gruppe: 'markttraktion', lauf: kampagneZuordnen },
  [NETZWERK_ERINNERUNG]: { gruppe: 'markttraktion', lauf: netzwerkErinnerung },
  [MARKETING_STAND]: { gruppe: 'markttraktion', lauf: marketingStand },
  // 19.12. (Kampagne aus Gesprächen): gespraeche_muster (lesen, gekapselt) · kampagne_aus_gespraechen_vorbereiten (legt nur die Karte).
  ...KAG_WERKZEUGE,
};

// Frei: lesen bzw. interne Handgriffe im eigenen Gespräch (wie die Vertriebs-Runden). Nach fremdem Text wird Schreibendes Karte (Hülle).
export const MARKETING_A3_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>) => Promise<Vorschau> }> = {
  [NETZWERK_LAGE]: { gruppe: 'markttraktion', risiko: 'frei', vorschau: async i => ({ titel: 'Netzwerk & Marketing lesen', nachher: typeof i.nur === 'string' ? kurz(i.nur, 20) : 'alles' }) },
  [EVENT_NOTIZ]: { gruppe: 'markttraktion', risiko: 'frei', vorschau: async i => ({ titel: 'Notiz an ein Event', nachher: `event=${kurz(i.event, 80)}` }) },
  [KAMPAGNE_ZUORDNEN]: { gruppe: 'markttraktion', risiko: 'frei', vorschau: async i => ({ titel: 'Kontakt einer Kampagne zuordnen', nachher: `kontakt=${kurz(i.kontakt, 80)} → kampagne=${kurz(i.kampagne, 80)}` }) },
  [NETZWERK_ERINNERUNG]: { gruppe: 'markttraktion', risiko: 'frei', vorschau: async i => ({ titel: 'Netzwerk-Erinnerung anlegen', nachher: `kontakt=${kurz(i.kontakt, 80)} am ${kurz(i.faellig, 10)}` }) },  [MARKETING_STAND]: { gruppe: 'markttraktion', risiko: 'frei', vorschau: async i => ({ titel: 'Kennungen für Marketing, Events, Verträge lesen', nachher: kurz(i.nur, 20) }) },
  ...KAG_REGISTER,
};

export const MARKETING_A3_WERKZEUG_DEFS = [
  {
    name: NETZWERK_LAGE,
    description: 'Liest Netzwerk, Events, Redaktionsplan und Kampagnen der Person in EINEM Blick (nur lesen, nur Business): wer lange nicht kontaktiert ist (Kreis A/B und Multiplikatoren, Takt überschritten — dieselbe Regel wie „Wer ist heute dran?“), anstehende Events mit Anmeldestand und offenen Checklisten-Punkten, nachzubereitende Events (Gäste da, noch nicht nachgefasst), geplante Beiträge der nächsten vier Wochen, aktive Kampagnen. Liefert NUR Kennungen (kontakt=…, event=…, beitrag=…, kampagne=…), Zahlen und Zustände — Namen und Inhalte zeigt ansicht_zeigen auf der Bühne. Nutze das bei „Wen sollte ich mal wieder anrufen?“, „Was steht an Events an?“, „Was ist im Redaktionsplan?“.',
    input_schema: {
      type: 'object',
      properties: {
        nur: { type: 'string', enum: ['alles', 'netzwerk', 'events', 'redaktion', 'kampagnen'], description: 'Nur einen Teil lesen (Vorgabe alles)' },
        anzahl: { type: 'integer', minimum: 1, maximum: A3.pflegeMax, description: `Wie viele lange nicht kontaktierte Personen höchstens (Vorgabe ${A3.pflegeStd})` },
      },
      additionalProperties: false,
    },
  },
  {
    name: EVENT_NOTIZ,
    description: 'Hängt eine kurze EIGENE Notiz der Person an ein Event (mit Datum, an die bisherige Notiz angehängt) — interner Handgriff über die Markttraktion, nichts geht nach außen. Nur was die Person sagt, kein Text aus Mails oder Akten.',
    input_schema: {
      type: 'object',
      properties: {
        event: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9:_-]{0,79}$', description: 'Kennung des Events (event=… aus netzwerk_lage oder events_lage)' },
        notiz: { type: 'string', minLength: 1, maxLength: A3.notizZeichen, description: 'Die Notiz in den Worten der Person' },
      },
      required: ['event', 'notiz'],
      additionalProperties: false,
    },
  },
  {
    name: KAMPAGNE_ZUORDNEN,
    description: 'Ordnet einen Kontakt einer Kampagne zu (Entwurf oder aktiv) — interner Handgriff, angesprochen wird dadurch niemand. Kontakte mit Werbesperre lehnt die Markttraktion ab.',
    input_schema: {
      type: 'object',
      properties: {
        kampagne: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9:_-]{0,79}$', description: 'Kennung der Kampagne (kampagne=…)' },
        kontakt: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9:_-]{0,79}$', description: 'Kennung des Kontakts (c-…)' },
      },
      required: ['kampagne', 'kontakt'],
      additionalProperties: false,
    },
  },
  {
    name: NETZWERK_ERINNERUNG,
    description: 'Legt eine Netzwerk-Erinnerung als Follow-up am Kontakt an („Erinner mich in zwei Wochen, X anzurufen“) — interner Handgriff, nichts wird versendet. Steht am selben Tag schon eine offene Erinnerung, wird nichts doppelt angelegt.',
    input_schema: {
      type: 'object',
      properties: {
        kontakt: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9:_-]{0,79}$', description: 'Kennung des Kontakts (c-… aus netzwerk_lage oder crm_suche)' },
        faellig: { type: 'string', minLength: 1, maxLength: 10, description: 'Wann (JJJJ-MM-TT), ab heute — das Werkzeug prüft die Form selbst' },
        text: { type: 'string', maxLength: A3.erinnerungZeichen, description: 'Worum es geht, in den Worten der Person (Vorgabe „Beziehung pflegen — melden“)' },
      },
      required: ['kontakt', 'faellig'],
      additionalProperties: false,
    },
  },
  {
    name: MARKETING_STAND,
    description: 'Liest die KENNUNGEN, die du für Aktionen in Marketing, Events und Übergabe brauchst (nur lesen, nur Business) — je Aufruf EIN Teil: planung (Leadkanäle lk-…, Umsatzziele uz-…), vertraege (Vorlagen und Verträge vtr-… mit Status), newsletter (Ausgaben; mit kennung=<Ausgabe> die Zahl der Empfänger für den Versand), werkstatt (Aufträge wk-… der Reel-Werkstatt), community (offene Instagram-Gespräche km~…/dm~… — ohne deren Inhalt), gaeste (Teilnahmen t-… eines Events, kennung=<Event>), kundenlink (Kunden-Link kl-… eines Mandats, kennung=<Mandat>), kampagne (Stand einer Kampagne mit Mail-Reihe: Ziele je Zustand, Mails je Status, Antworten — kennung=<Kampagne kp-…>; OHNE kennung: wie viele Kalt-Mails heute gesendet sind und noch gehen, je Kampagne und gesamt — „Wie viele Kaltmails sind heute noch drin?“). Liefert nur Kennungen, Zahlen und Zustände. Geändert wird danach über aktion_vorbereiten (Karte zum Ja).',
    input_schema: {
      type: 'object',
      properties: {
        nur: { type: 'string', enum: [...STAND_TEILE], description: 'Welcher Teil' },
        kennung: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9:_-]{0,79}$', description: 'Bei gaeste: das Event · bei kundenlink: das Mandat · bei kampagne: die Kampagne (ohne: Kalt-Mails heute) · bei newsletter (optional): die Ausgabe' },
      },
      required: ['nur'],
      additionalProperties: false,
    },
  },
  ...KAG_WERKZEUG_DEFS,
] as const;
