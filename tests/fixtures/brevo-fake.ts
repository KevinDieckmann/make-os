// Nachgebautes Brevo (13.11., Paket A) — für `_fetchSetzen` aus lib/brevo/api.ts. Kein Netz, erfundene Daten.
// Form der Antworten nach der Doku (https://developers.brevo.com/reference/get-all-deals, …/get-all-tasks, …/get-all-pipelines,
// …/get-all-task-types, …/get-email-campaigns, …/get-list, …/get-contacts). Die Deals tragen absichtlich Namen und Kontakte —
// der Test prüft, dass davon nichts im Bestand landet.

export const FAKE_SCHLUESSEL = 'xkeysib-' + 'a1b2c3d4'.repeat(8) + '-PruefSchluesselNurTest';

export interface BrevoFakeAufruf { pfad: string; query: Record<string, string>; schluessel: boolean }

export interface BrevoFake {
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  aufrufe: BrevoFakeAufruf[];
  /** Nächste Antworten erzwingen (Status) — der Reihe nach, dann wieder normal. */
  stoerung: { status: number; kopf?: Record<string, string> }[];
  deals: Record<string, unknown>[];
  tasksOffen: Record<string, unknown>[];
  tasksErledigt: Record<string, unknown>[];
}

const json = (status: number, j: unknown, kopf: Record<string, string> = {}) =>
  new Response(JSON.stringify(j), { status, headers: { 'content-type': 'application/json', ...kopf } });

/** `deals`/`tasks` in beliebiger Zahl — die Seiten (`limit`, `offset`) schneidet der Fake wie Brevo. */
export function brevoFake(o: { deals?: Record<string, unknown>[]; tasksOffen?: Record<string, unknown>[]; tasksErledigt?: Record<string, unknown>[]; schluessel?: string } = {}): BrevoFake {
  const f: BrevoFake = {
    aufrufe: [], stoerung: [],
    deals: o.deals ?? [], tasksOffen: o.tasksOffen ?? [], tasksErledigt: o.tasksErledigt ?? [],
    fetch: async (url, init) => {
      const u = new URL(url);
      const kopf = (init.headers ?? {}) as Record<string, string>;
      const schluessel = kopf['api-key'] === (o.schluessel ?? FAKE_SCHLUESSEL);
      const pfad = u.pathname.replace(/^\/v3/, '');
      f.aufrufe.push({ pfad, query: Object.fromEntries(u.searchParams), schluessel });
      const s = f.stoerung.shift();
      if (s) return json(s.status, { code: 'fehler', message: 'Pruef-Stoerung' }, s.kopf);
      if (u.hostname !== 'api.brevo.com') return json(404, {});
      if (!schluessel) return json(401, { code: 'unauthorized', message: 'Key not found' });
      const limit = Number(u.searchParams.get('limit') ?? 50), offset = Number(u.searchParams.get('offset') ?? 0);
      const seite = (l: Record<string, unknown>[]) => l.slice(offset, offset + limit);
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
