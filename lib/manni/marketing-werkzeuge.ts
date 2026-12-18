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
import { eventsAnstehend, eventsNachzubereiten, kampagnenKurz, pflegeKandidaten, redaktionsplan, eventZeile, nachbereitenZeile, pflegeZeile, beitragZeile, kampagneZeile } from './marketing-lage';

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

export const MARKETING_A3_WERKZEUGE: Record<string, { gruppe: string; lauf: Lauf }> = {
  [NETZWERK_LAGE]: { gruppe: 'markttraktion', lauf: netzwerkLage },
  [EVENT_NOTIZ]: { gruppe: 'markttraktion', lauf: eventNotiz },
  [KAMPAGNE_ZUORDNEN]: { gruppe: 'markttraktion', lauf: kampagneZuordnen },
  [NETZWERK_ERINNERUNG]: { gruppe: 'markttraktion', lauf: netzwerkErinnerung },
};

// Frei: lesen bzw. interne Handgriffe im eigenen Gespräch (wie die Vertriebs-Runden). Nach fremdem Text wird Schreibendes Karte (Hülle).
export const MARKETING_A3_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>) => Promise<Vorschau> }> = {
  [NETZWERK_LAGE]: { gruppe: 'markttraktion', risiko: 'frei', vorschau: async i => ({ titel: 'Netzwerk & Marketing lesen', nachher: typeof i.nur === 'string' ? kurz(i.nur, 20) : 'alles' }) },
  [EVENT_NOTIZ]: { gruppe: 'markttraktion', risiko: 'frei', vorschau: async i => ({ titel: 'Notiz an ein Event', nachher: `event=${kurz(i.event, 80)}` }) },
  [KAMPAGNE_ZUORDNEN]: { gruppe: 'markttraktion', risiko: 'frei', vorschau: async i => ({ titel: 'Kontakt einer Kampagne zuordnen', nachher: `kontakt=${kurz(i.kontakt, 80)} → kampagne=${kurz(i.kampagne, 80)}` }) },
  [NETZWERK_ERINNERUNG]: { gruppe: 'markttraktion', risiko: 'frei', vorschau: async i => ({ titel: 'Netzwerk-Erinnerung anlegen', nachher: `kontakt=${kurz(i.kontakt, 80)} am ${kurz(i.faellig, 10)}` }) },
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
] as const;
