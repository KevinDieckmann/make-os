// Nachgebautes Brevo (13.11., Paket A) — für `_fetchSetzen` aus lib/brevo/api.ts. Kein Netz, erfundene Daten.
// Form der Antworten nach der Doku (https://developers.brevo.com/reference/get-all-deals, …/get-all-tasks, …/get-all-pipelines,
// …/get-all-task-types, …/get-email-campaigns, …/get-list, …/get-contacts). Die Deals tragen absichtlich Namen und Kontakte —
// der Test prüft, dass davon nichts im Bestand landet.
// Paket C (13.11.): dazu einzelne Deals (GET /crm/deals/{id}), Firmen (GET /companies/{id}), Kontakte (GET /contacts/{id}) und POST /crm/notes
// (…/get-a-deal, …/get-a-company, …/get-contact-info, …/post-a-note). Jeder Aufruf hält Methode und (bei POST) den Körper fest.
// Paket E (13.11.): POST /contacts (201 neu, 204 bei vorhandener Adresse mit `updateEnabled`), POST /events (204), PATCH /crm/deals/{id} (204)
// — …/createcontact, …/createevent, …/patch_crm-deals-id.
// Newsletter-Entwurf (13.11.): GET /senders, POST /emailCampaigns (201 `{ id }`), GET/PUT /emailCampaigns/{id} — …/getsenders,
// …/createemailcampaign, …/getemailcampaign, …/updateemailcampaign.
// Newsletter-Versand (14.11.): POST /contacts/lists/{id}/contacts/add|remove (201 `{ contacts: { success, failure } }`, 404 ohne Liste),
// POST /emailCampaigns/{id}/sendTest (204, 400 bei gesperrten Adressen), POST /emailCampaigns/{id}/sendNow (204, 404 wenn nicht mehr Entwurf),
// GET /emailCampaigns/{id} mit `recipients` + `statistics.globalStats` — …/add-contact-to-list, …/remove-contact-from-list, …/send-test-email,
// …/send-email-campaign-now, …/getemailcampaign.

// Homepage-Leads (15.11.): GET /contacts/attributes (`{ attributes }`, 404 solange `attribute` nicht gesetzt ist — wie vorher), GET und PUT
// /contacts/{adresse} für Adressen in `kontaktStand` (sonst 404 — wie vorher) und der Konflikt bei `ext_id` (`extIdVergeben` → 400) —
// …/getattributes-1, …/getcontactinfo-1, …/update-contact, …/createcontact.

export const FAKE_SCHLUESSEL = 'xkeysib-' + 'a1b2c3d4'.repeat(8) + '-PruefSchluesselNurTest';

export interface BrevoFakeAufruf { pfad: string; query: Record<string, string>; schluessel: boolean; methode: string; koerper?: unknown }

export interface BrevoFake {
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  aufrufe: BrevoFakeAufruf[];
  /** Nächste Antworten erzwingen (Status) — der Reihe nach, dann wieder normal. */
  stoerung: { status: number; kopf?: Record<string, string> }[];
  deals: Record<string, unknown>[];
  tasksOffen: Record<string, unknown>[];
  tasksErledigt: Record<string, unknown>[];
  /** Firmen nach Brevo-Kennung (GET /companies/{id}). */
  firmen: Record<string, Record<string, unknown>>;
  /** Kontakte nach Brevo-Kennung (GET /contacts/{id}). */
  kontakte: Record<string, Record<string, unknown>>;
  /** Notizen, die per POST /crm/notes ankamen. */
  notizen: unknown[];
  /** Paket E: Körper von POST /contacts, POST /events, PATCH /crm/deals/{id} (mit `id`). */
  kontakteAngelegt: unknown[];
  ereignisse: unknown[];
  dealAenderungen: { id: string; koerper: unknown }[];
  /** Absender (GET /senders). */
  absender: Record<string, unknown>[];
  /** E-Mail-Kampagnen, die per POST angelegt wurden (Kennung → Status + letzter Körper). */
  kampagnen: Record<string, { status: string; koerper: unknown }>;
  /** Listen in Brevo (Kennung → Adressen darauf). Fehlt eine Kennung, antwortet add/remove mit 404. */
  listen: Record<string, Set<string>>;
  /** Adressen, die es in Brevo als Kontakt gibt (POST /contacts trägt ein) — nur sie lassen sich per add auf eine Liste setzen. */
  bekannte: Set<string>;
  /** Test-Mails (Kampagne + Empfänger). Adressen in `testGesperrt` → 400. */
  testMails: { id: string; an: string[] }[];
  testGesperrt: Set<string>;
  /** Kennzahlen je Kampagne (GET /emailCampaigns/{id}?statistics=globalStats). */
  statistik: Record<string, Record<string, number>>;
  /** Kontakt-Attribute des Kontos (GET /contacts/attributes) — null = der Fake kennt den Weg nicht (404, wie vor dem 15.11.). */
  attribute: unknown[] | null;
  /** Kontakte nach Adresse (GET/PUT /contacts/{adresse}): Attribute und Listen. POST /contacts trägt hier NICHT ein (Tests setzen den Stand bewusst). */
  kontaktStand: Record<string, { attributes: Record<string, unknown>; listIds?: number[]; emailBlacklisted?: boolean }>;
  /** Körper von PUT /contacts/{adresse} (nur für Adressen in `kontaktStand`). */
  kontaktAenderungen: { email: string; koerper: unknown }[];
  /** `ext_id`, die in Brevo schon ein anderer Kontakt trägt — POST /contacts damit → 400 `duplicate_parameter`. */
  extIdVergeben: Set<string>;
}

const json = (status: number, j: unknown, kopf: Record<string, string> = {}) =>
  new Response(JSON.stringify(j), { status, headers: { 'content-type': 'application/json', ...kopf } });

/** `deals`/`tasks` in beliebiger Zahl — die Seiten (`limit`, `offset`) schneidet der Fake wie Brevo. */
export function brevoFake(o: { deals?: Record<string, unknown>[]; tasksOffen?: Record<string, unknown>[]; tasksErledigt?: Record<string, unknown>[]; schluessel?: string; firmen?: Record<string, Record<string, unknown>>; kontakte?: Record<string, Record<string, unknown>> } = {}): BrevoFake {
  const f: BrevoFake = {
    aufrufe: [], stoerung: [],
    deals: o.deals ?? [], tasksOffen: o.tasksOffen ?? [], tasksErledigt: o.tasksErledigt ?? [],
    firmen: o.firmen ?? { 'c-1': firma('c-1') }, kontakte: o.kontakte ?? { '101': kontakt(101) }, notizen: [], kontakteAngelegt: [], ereignisse: [], dealAenderungen: [],
    absender: [{ id: 1, name: 'Alt', email: 'alt@example.invalid', active: false }, { id: 2, name: 'Beispiel Absender', email: 'news@example.invalid', active: true }], kampagnen: {},
    listen: { '12': new Set<string>() }, bekannte: new Set<string>(), testMails: [], testGesperrt: new Set<string>(), statistik: {},
    attribute: null, kontaktStand: {}, kontaktAenderungen: [], extIdVergeben: new Set<string>(),
    fetch: async (url, init) => {
      const u = new URL(url);
      const kopf = (init.headers ?? {}) as Record<string, string>;
      const schluessel = kopf['api-key'] === (o.schluessel ?? FAKE_SCHLUESSEL);
      const pfad = u.pathname.replace(/^\/v3/, '');
      const methode = (init.method ?? 'GET').toUpperCase();
      let koerper: unknown;
      if (typeof init.body === 'string') { try { koerper = JSON.parse(init.body); } catch { koerper = init.body; } }
      f.aufrufe.push({ pfad, query: Object.fromEntries(u.searchParams), schluessel, methode, ...(koerper !== undefined ? { koerper } : {}) });
      const s = f.stoerung.shift();
      if (s) return json(s.status, { code: 'fehler', message: 'Pruef-Stoerung' }, s.kopf);
      if (u.hostname !== 'api.brevo.com') return json(404, {});
      if (!schluessel) return json(401, { code: 'unauthorized', message: 'Key not found' });
      const limit = Number(u.searchParams.get('limit') ?? 50), offset = Number(u.searchParams.get('offset') ?? 0);
      const seite = (l: Record<string, unknown>[]) => l.slice(offset, offset + limit);
      if (methode === 'POST') {
        if (pfad === '/crm/notes') { f.notizen.push(koerper); return json(201, { id: `n-${f.notizen.length}` }); }
        if (pfad === '/contacts') {
          const k = koerper as { email?: unknown; updateEnabled?: unknown } | undefined;
          if (!k || typeof k.email !== 'string' || !k.email.includes('@')) return json(400, { code: 'invalid_parameter', message: 'email' });
          const ext = (koerper as { ext_id?: unknown }).ext_id;
          if (typeof ext === 'string' && f.extIdVergeben.has(ext)) return json(400, { code: 'duplicate_parameter', message: 'Unable to create contact, ext_id is already associated with another Contact' });
          const schonDa = f.kontakteAngelegt.some(x => (x as { email?: string }).email === k.email);
          if (schonDa && k.updateEnabled !== true) return json(400, { code: 'duplicate_parameter', message: 'Contact already exist' });
          f.kontakteAngelegt.push(koerper);
          f.bekannte.add(k.email);
          for (const l of ((koerper as { listIds?: number[] }).listIds ?? [])) f.listen[String(l)]?.add(k.email);
          return schonDa ? new Response(null, { status: 204 }) : json(201, { id: 900 + f.kontakteAngelegt.length });
        }
        if (pfad === '/events') { f.ereignisse.push(koerper); return new Response(null, { status: 204 }); }
        const lm = /^\/contacts\/lists\/(\d+)\/contacts\/(add|remove)$/.exec(pfad);
        if (lm) {
          const liste = f.listen[lm[1]];
          if (!liste) return json(404, { code: 'document_not_found', message: 'List ID does not exist' });
          const emails = ((koerper as { emails?: unknown })?.emails ?? []) as string[];
          const success: string[] = [], failure: string[] = [];
          for (const e of emails) {
            if (lm[2] === 'add') { if (f.bekannte.has(e)) { liste.add(e); success.push(e); } else failure.push(e); }
            else if (liste.delete(e)) success.push(e); else failure.push(e);
          }
          return json(201, { contacts: { success, failure } });
        }
        const test = /^\/emailCampaigns\/(\d+)\/sendTest$/.exec(pfad);
        if (test) {
          if (!f.kampagnen[test[1]]) return json(404, { code: 'document_not_found' });
          const an = ((koerper as { emailTo?: unknown })?.emailTo ?? []) as string[];
          if (an.some(e => f.testGesperrt.has(e))) return json(400, { code: 'invalid_parameter', message: 'blacklisted' });
          f.testMails.push({ id: test[1], an });
          return new Response(null, { status: 204 });
        }
        const jetzt = /^\/emailCampaigns\/(\d+)\/sendNow$/.exec(pfad);
        if (jetzt) {
          const k = f.kampagnen[jetzt[1]];
          if (!k) return json(404, { code: 'document_not_found' });
          if (k.status !== 'draft') return json(404, { code: 'campaign_sent', message: 'Campaign already sent' });
          k.status = 'sent';
          return new Response(null, { status: 204 });
        }
        if (pfad === '/emailCampaigns') { const id = 500 + Object.keys(f.kampagnen).length; f.kampagnen[String(id)] = { status: 'draft', koerper }; return json(201, { id }); }
        return json(404, { code: 'document_not_found' });
      }
      // Homepage-Leads (15.11.): Kontakt nach Adresse lesen bzw. ändern — nur für Adressen in `kontaktStand`.
      const nachAdresse = /^\/contacts\/([^/]+@[^/]+)$/.exec(decodeURIComponent(pfad));
      if (nachAdresse && (methode === 'GET' || methode === 'PUT') && f.kontaktStand[nachAdresse[1]]) {
        const stand = f.kontaktStand[nachAdresse[1]];
        if (methode === 'GET') return json(200, { email: nachAdresse[1], id: 1, emailBlacklisted: !!stand.emailBlacklisted, attributes: stand.attributes, listIds: stand.listIds ?? [] });
        f.kontaktAenderungen.push({ email: nachAdresse[1], koerper });
        const k = (koerper ?? {}) as { attributes?: Record<string, unknown>; emailBlacklisted?: boolean };
        f.kontaktStand[nachAdresse[1]] = { ...stand, attributes: { ...stand.attributes, ...(k.attributes ?? {}) }, ...(k.emailBlacklisted ? { emailBlacklisted: true } : {}) };
        return new Response(null, { status: 204 });
      }
      if (methode === 'GET' && pfad === '/contacts/attributes' && f.attribute) return json(200, { attributes: f.attribute });
      if (methode === 'PUT') {
        const k = /^\/emailCampaigns\/(\d+)$/.exec(pfad);
        if (k && f.kampagnen[k[1]]) { f.kampagnen[k[1]].koerper = koerper; return new Response(null, { status: 204 }); }
        return json(404, { code: 'document_not_found' });
      }
      if (pfad === '/senders') return json(200, { senders: f.absender });
      // GET /crm/notes (Prüfung 13.11., B4) — Filter `entity=deals` + `entityIds` (Annahme nach der Doku, siehe lib/brevo/notiz.ts), neueste zuerst.
      if (pfad === '/crm/notes') {
        const ids = (u.searchParams.get('entityIds') ?? '').split(',').filter(Boolean);
        const treffer = f.notizen.map((n, i): Record<string, unknown> => ({ id: `n-${i + 1}`, ...(n as Record<string, unknown>) }))
          .filter(n => u.searchParams.get('entity') !== 'deals' || ((n.dealIds as string[] | undefined) ?? []).some(d => ids.includes(d))).reverse();
        return json(200, seite(treffer));
      }
      const kampagne = /^\/emailCampaigns\/(\d+)$/.exec(pfad);
      if (kampagne) {
        const k = f.kampagnen[kampagne[1]];
        if (!k) return json(404, { code: 'document_not_found' });
        const st = f.statistik[kampagne[1]];
        return json(200, { id: Number(kampagne[1]), status: k.status, recipients: { lists: (k.koerper as { recipients?: { listIds?: number[] } } | undefined)?.recipients?.listIds ?? [], exclusionLists: [] },
          ...(u.searchParams.get('statistics') === 'globalStats' && st ? { statistics: { globalStats: st } } : {}) });
      }
      if (methode === 'PATCH') {
        const d = /^\/crm\/deals\/([A-Za-z0-9_-]+)$/.exec(pfad);
        if (d && f.deals.some(x => String(x.id) === d[1])) { f.dealAenderungen.push({ id: d[1], koerper }); return new Response(null, { status: 204 }); }
        return json(404, { code: 'document_not_found' });
      }
      const einzeln = /^\/(crm\/deals|companies|contacts)\/([A-Za-z0-9_-]+)$/.exec(pfad);
      if (einzeln && !(einzeln[1] === 'contacts' && einzeln[2] === 'lists')) {
        const [, art, id] = einzeln;
        const x = art === 'crm/deals' ? f.deals.find(d => String(d.id) === id) : art === 'companies' ? f.firmen[id] : f.kontakte[id];
        return x ? json(200, x) : json(404, { code: 'document_not_found' });
      }
      switch (pfad) {
        case '/crm/pipeline/details/all':
          return json(200, [{ pipeline: 'p1', pipeline_name: 'Vertrieb', stages: [
            { id: 's-offen', name: 'Neu' }, { id: 's-erst', name: 'Erstgespräch' }, { id: 's-sql', name: 'SQL' },
            { id: 's-ang', name: 'Angebot' }, { id: 's-gew', name: 'Gewonnen' }, { id: 's-ver', name: 'Verloren' }] }]);
        case '/crm/tasktypes':
          return json(200, [{ id: 'tt-call', title: 'Call' }, { id: 'tt-mail', title: 'Email' }, { id: 'tt-meet', title: 'Meeting' }]);
        case '/emailCampaigns':
          return json(200, { count: 1, campaigns: [{ id: 7, name: 'Ausgabe Oktober an Erika Beispiel', sentDate: '2026-11-01T09:00:00Z', statistics: { globalStats: { sent: 400, unsubscriptions: 2 } } }] });
        case '/contacts/lists/12':
          return json(200, { id: 12, name: 'Newsletter', totalSubscribers: 140, totalBlacklisted: 3 });
        case '/contacts':
          return json(200, { count: 9, contacts: [{ email: 'erika@example.invalid', attributes: { VORNAME: 'Erika' } }] });
        case '/crm/deals':
          return json(200, { items: seite(f.deals) });
        case '/crm/tasks':
          return json(200, { items: seite(u.searchParams.get('filter[status]') === 'done' ? f.tasksErledigt : f.tasksOffen) });
        default:
          return json(404, { code: 'document_not_found' });
      }
    },
  };
  return f;
}

/** Ein erfundener Deal in Brevo-Form (mit Namen, die nie gespeichert werden dürfen). */
export const deal = (id: string, stufe: string, betrag: number, angelegt: string, stufeSeit = angelegt) => ({
  id, attributes: { deal_name: `Auftrag Beispiel GmbH ${id}`, deal_owner: 'nutzer-1', deal_stage: stufe, pipeline: 'p1', amount: betrag,
    created_at: `${angelegt}T10:00:00Z`, stage_updated_at: `${stufeSeit}T10:00:00Z`, last_activity_date: `${stufeSeit}T10:00:00Z`, contact_email: 'erika@example.invalid' },
  linkedContactsIds: [101], linkedCompaniesIds: ['c-1'],
});

/** Ein erfundener Task in Brevo-Form. */
export const task = (id: string, o: { typ?: string; faellig: string; erledigt?: boolean; geaendert?: string; deals?: string[] }) => ({
  id, name: `Anruf bei Erika Beispiel ${id}`, taskTypeId: o.typ ?? 'tt-call', date: `${o.faellig}T09:00:00Z`, done: !!o.erledigt,
  updatedAt: o.geaendert ? `${o.geaendert}T12:00:00Z` : undefined, dealsIds: o.deals ?? [], contactsIds: [101],
});

/** Eine erfundene Firma in Brevo-Form (Anschrift in frei benannten Attributen — Annahme, siehe lib/brevo/gewonnen.ts). */
export const firma = (id: string, name = 'Beispiel GmbH') => ({
  id, attributes: { name, domain: 'beispiel.example', address: 'Beispielweg 1', zip: '12345', city: 'Musterstadt' }, linkedContactsIds: [101], linkedDealsIds: [],
});

/** Ein erfundener Kontakt in Brevo-Form. */
export const kontakt = (id: number, o: { vorname?: string; nachname?: string; email?: string } = {}) => ({
  id, email: o.email ?? 'erika@example.invalid', attributes: { FIRSTNAME: o.vorname ?? 'Erika', LASTNAME: o.nachname ?? 'Beispiel' }, listIds: [12],
});
