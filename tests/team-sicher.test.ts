// ─── Wächter „Team-Konten: Sicherheit nachgeschärft“ (14.11., Branch brevo-teamsicher) ──────────────────────────────────────────────────────
// Sicht X (Team-Konto mit Freigabe `ug`) bekommt nichts aus Y (andere Gesellschaft, Kartei außerhalb der Freigabe) — auch nicht über Umwege:
//   (1) „Projekt starten“ verknüpft nur innerhalb der Freigabe; ein Treffer außerhalb → 409 ohne Namen, nichts angelegt, Glocke an die Inhaber
//   (2) ein Team-Start schreibt nie in den Liquiplan — die Inhaber bekommen „Liquiplan-Eintrag … prüfen“ (ohne Betrag)
//   (8) geteilte Kontakte: kein nächster Schritt, keine Notiz in der Sicht; eine Team-Aktivität überschreibt sie am Kontakt nicht (eigenes Follow-up)
//   (7) Rückläufer und letzte Brevo-Stufe stehen in der Team-Sicht
//   (4) zweiter Deal: ein offener Deal außerhalb der Sicht wird nie genannt — der Deal entsteht, die Inhaber bekommen eine neutrale Glocke
//   (5) weitergereichte Rückmeldungen nennen nie Namen außerhalb der Freigabe
//   (3) Brevo-Vorlagen: ein Team-Konto sieht und sendet nur Vorlagen mit einer Gesellschaft seiner Freigabe, nie `von`
//   (6) „+ Person“ trifft eine Person außerhalb der Freigabe: Vorschlag an die Inhaber (EINE Glocke ohne Namen), das Team-Konto liest nur „weitergegeben“
// Eigener Datenordner, erfundene Werte, kein Netz.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { promises as fs } from 'fs';
import os from 'os';
import path from 'path';

const wurzel = await fs.mkdtemp(path.join(os.tmpdir(), 'make-os-team-sicher-'));
const daten = path.join(wurzel, 'daten');
process.env.MAKE_VAULT_DIR = path.join(wurzel, 'vault');
process.env.MAKE_OS_DOKU_WURZEL = 'aus';
process.env.MAKE_OS_BRAIN_INDEX = 'aus';
process.env.MAKE_OS_EMBEDDINGS = 'aus';
process.env.MAKE_OS_DATEN_DIR = daten;
process.env.MAKE_OS_OHNE_APPLE = '1';
process.env.MAKE_OS_KEY = 'pruef-schluessel-team-sicher-nur-test';
process.env.SESSION_SECRET = 'pruef-sitzungsgeheimnis-team-sicher-nur-test-00000';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;

const HAUS = 'haus-ts';
const T0 = '2026-10-01T08:00:00.000Z';

// Künftige Tage relativ zu heute — feste Daten laufen ab (Deal-/Follow-up-Regel: nächster Schritt liegt vor uns).
const kuenftig = (tage: number) => new Date(Date.now() + tage * 86_400_000).toISOString().slice(0, 10);
/** Was das Team-Konto (Freigabe ug) nie zu sehen bekommt. */
const GEHEIM = {
  firmaKdv: 'TS-KARTEI-FIRMA-KDV', kontaktKdvVor: 'TS-KARTEI-VORNAME-KDV', kontaktKdvNach: 'TS-KARTEI-NACHNAME-KDV', dealKdv: 'TS-DEAL-KDV', honorar: '987651',
};

type Handler = (r: Request) => Promise<Response>;
const konto = (id: string, sp: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}) =>
  ({ id, speicher: sp, email: `${sp}@example.invalid`, name: `${sp[0].toUpperCase()}${sp.slice(1)} Beispiel`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: HAUS, ...extra });
const KONTEN = () => [
  konto('k1', 'inhaberin', 'inhaber'),
  konto('k2', 'zweite', 'mitglied'),
  konto('k3', 'team', 'mitglied', { finanzRecht: 'business', operativ: true, freigabe: { gesellschaften: ['ug'], module: ['crm', 'fulfillment'] } }),
  konto('k4', 'teamb', 'mitglied', { finanzRecht: 'business', operativ: true, freigabe: { gesellschaften: ['kdv'], module: ['crm'] } }),
];

async function rufe(pfad: string, methode: string, person: string, body?: unknown, query = '') {
  const m = (await import(`@/app/api/${pfad}/route`)) as Record<string, Handler>;
  const r = await m[methode](new Request(`http://test/api/${pfad}${query}`, { method: methode, headers: { 'content-type': 'application/json', 'x-make-user': person }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) }));
  const text = await r.text();
  return { status: r.status, text, json: () => JSON.parse(text) };
}

const echtesFetch = globalThis.fetch;
let db: typeof import('@/lib/store/local-db');

beforeAll(async () => {
  globalThis.fetch = (async () => { throw new Error('Netz im Test gesperrt'); }) as typeof fetch;
  delete process.env.ANTHROPIC_API_KEY;
  await fs.mkdir(daten, { recursive: true });
  db = await import('@/lib/store/local-db');
  await db.saveJson('konten', { konten: KONTEN(), einladungen: [] });
  const { leererBestand } = await import('@/lib/crm/speicher');
  const deal = (id: string, titel: string, gesellschaft: string, kontaktIds: string[], firmaId: string) => ({
    id, titel, kontaktIds, firmaId, art: 'projekt', wert: { betrag: Number(GEHEIM.honorar), basis: 'einmal' }, stufe: 'bedarf', historie: [{ stufe: 'bedarf', am: T0, von: 'inhaberin' }],
    qualifizierung: { schmerz: 'ja', entscheider: 'ja', budget: 'offen', zeitpunkt: 'offen', wirkung: 'offen', alternative: 'offen' }, gesellschaft, besitzer: 'inhaberin', angelegt: T0, geaendert: T0,
    naechsterSchritt: { text: 'Termin', datum: '2026-12-01' },
  });
  await db.saveJson('crm', {
    ...leererBestand(),
    firmen: [
      { id: 'f-ug', name: 'TS Firma Frei GmbH', rolle: 'interessent', angelegt: T0, geaendert: T0 },
      { id: 'f-kdv', name: `${GEHEIM.firmaKdv} GmbH`, brevoId: 'b-fremd', rolle: 'interessent', angelegt: T0, geaendert: T0 },
    ],
    chancen: [deal('ch-ug', 'TS Deal UG', 'ug', ['c-ug'], 'f-ug'), deal('ch-kdv', GEHEIM.dealKdv, 'kdv', ['c-kdv'], 'f-kdv')],
  });
  const k = (id: string, vorname: string, nachname: string, x: Record<string, unknown> = {}) =>
    ({ id, vorname, nachname, email: `${id}@example.invalid`, stufe: 'gespraech', aktivitaeten: [], importiertAm: '2026-09-01', geaendertAm: '2026-09-01', ...x });
  await db.saveJson('kontakte', { kontakte: [
    k('c-ug', 'Frieda', 'Frei', { firmaId: 'f-ug', besitzer: 'inhaberin' }),
    k('c-kdv', GEHEIM.kontaktKdvVor, GEHEIM.kontaktKdvNach, { firmaId: 'f-kdv', besitzer: 'inhaberin' }),
  ] });
}, 120_000);
afterAll(async () => {
  globalThis.fetch = echtesFetch;
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => {});
  await fs.rm(wurzel, { recursive: true, force: true, maxRetries: 3 });
});

const lecks = (text: string) => Object.entries(GEHEIM).filter(([, m]) => text.includes(m)).map(([n]) => n);
const meldungen = async (p: string) => (await db.loadJson<{ eintraege: { art: string; titel: string; bezug?: { art: string; id: string } }[] }>(`meldungen--${p}`))?.eintraege ?? [];

describe('(1)(2) „Projekt starten“ durch ein Team-Konto', () => {
  let S: typeof import('@/lib/brevo/gewonnen-server');
  const karte = (dealId: string, firma: Record<string, unknown>, kontakt: Record<string, unknown>) => ({
    id: S.kartenId(HAUS, dealId), dealId, stufe: 's-gew', dealName: `TS Auftrag ${dealId}`, betrag: Number(GEHEIM.honorar), firma, kontakt,
    zustaendig: 'team', status: 'offen', erkanntAm: T0, geaendert: T0,
  });
  const stand = async (dealId: string) => (await db.loadJson<{ karten: Record<string, { geaendert: string }> }>((await import('@/lib/brevo/gewonnen')).gewonnenBestand(HAUS)))!.karten[S.kartenId(HAUS, dealId)].geaendert;
  const starten = async (dealId: string, person = 'team') => rufe('brevo/gewonnen', 'POST', person, { aktion: 'starten', id: S.kartenId(HAUS, dealId), stand: await stand(dealId), gesellschaft: 'ug' });
  const mandat = async (dealId: string) => ((await db.loadJson<{ mandate: { id: string; firmaId?: string; kontaktIds?: string[] }[] }>('crm'))!.mandate ?? []).find(m => m.id === S.mandatIdFuer(HAUS, dealId));

  beforeAll(async () => {
    S = await import('@/lib/brevo/gewonnen-server');
    const { gewonnenBestand } = await import('@/lib/brevo/gewonnen');
    await db.saveJson('brevo-einstellungen', { pipelineId: 'p1', newsletterListe: 12, anfragenListe: 34, marketingWerte: [], gespraechTypen: [], crmQuelle: 'brevo', nutzer: {}, gesellschaft: 'ug', stufen: {} });
    const karten = [
      karte('d-name', { name: `${GEHEIM.firmaKdv} GmbH` }, { vorname: 'Neu', nachname: 'Person', email: 'neu-name@example.invalid' }),
      karte('d-brevo', { name: 'TS Ganz Anderer Name GmbH', brevoId: 'b-fremd' }, { vorname: 'Neu', nachname: 'Brevo', email: 'neu-brevo@example.invalid' }),
      karte('d-kontakt', { name: 'TS Neue Firma Eins GmbH' }, { vorname: 'Anders', nachname: 'Benannt', email: 'c-kdv@example.invalid' }),
      karte('d-frei', { name: 'TS Firma Frei GmbH' }, { vorname: 'Frieda', nachname: 'Frei', email: 'c-ug@example.invalid' }),
      karte('d-neu', { name: 'TS Neue Firma Zwei GmbH' }, { vorname: 'Ganz', nachname: 'Neu', email: 'ganz-neu@example.invalid' }),
    ];
    await db.saveJson(gewonnenBestand(HAUS), { karten: Object.fromEntries(karten.map(x => [x.id, x])), gesehen: {} });
  });

  it('Firma außerhalb der Freigabe (gleicher Name oder Brevo-Kennung) → 409 ohne Namen, nichts angelegt, Vermerk + Glocke an die Inhaber', async () => {
    for (const d of ['d-name', 'd-brevo']) {
      const r = await starten(d);
      expect(r.status, d).toBe(409);
      // Beim Namens-Treffer trägt die Karte (aus Brevo) denselben Namen — sonst darf nichts aus der Kartei in der Antwort stehen.
      expect(lecks(r.text).filter(n => !(d === 'd-name' && n === 'firmaKdv')), d).toEqual([]);
      expect(r.json().karte.uebergabe.grund).toBe('firma');
      expect(r.json().karte.status).toBe('offen');
      expect(await mandat(d), d).toBeUndefined();
    }
    const m = await meldungen('inhaberin');
    expect(m.some(x => x.art === 'team' && x.bezug?.id === S.kartenId(HAUS, 'd-brevo'))).toBe(true);
    expect(m.filter(x => x.art === 'team').every(x => lecks(x.titel).length === 0)).toBe(true);
    // Nie an die auslösende Person selbst, nie an das Team-Konto der anderen Gesellschaft.
    expect((await meldungen('team')).some(x => x.art === 'team')).toBe(false);
    expect((await meldungen('teamb')).some(x => x.art === 'team')).toBe(false);
    // Das Team-Konto sieht die fremde Firma auch danach nicht.
    expect(lecks((await rufe('team/crm', 'GET', 'team')).text)).toEqual([]);
  });

  it('Ansprechperson außerhalb der Freigabe (gleiche Mail) → 409, kein Name der vorhandenen Person, nichts angelegt', async () => {
    const r = await starten('d-kontakt');
    expect(r.status).toBe(409);
    expect(lecks(r.text)).toEqual([]);
    expect(r.json().karte.uebergabe.grund).toBe('kontakt');
    expect(await mandat('d-kontakt')).toBeUndefined();
    expect(((await db.loadJson<{ firmen: { name: string }[] }>('crm'))!.firmen).some(f => f.name === 'TS Neue Firma Eins GmbH')).toBe(false);
  });

  it('Treffer innerhalb der Freigabe wird verknüpft wie bisher (Gegenprobe)', async () => {
    const r = await starten('d-frei');
    expect(r.status).toBe(200);
    const m = await mandat('d-frei');
    expect(m?.firmaId).toBe('f-ug');
    expect(m?.kontaktIds).toContain('c-ug');
  });

  it('(2) Team-Start schreibt nie in den Liquiplan — die Inhaber bekommen „Liquiplan-Eintrag … prüfen“ ohne Betrag', async () => {
    const r = await starten('d-neu');
    expect(r.status).toBe(200);
    expect(r.text).not.toContain(GEHEIM.honorar);
    const mId = S.mandatIdFuer(HAUS, 'd-neu');
    const posten = (await db.loadJson<{ posten: { mandatId?: string; id: string }[] }>('liquiplan'))?.posten ?? [];
    expect(posten.some(p => p.mandatId === mId || p.id.includes(mId))).toBe(false);
    const g = (await meldungen('inhaberin')).find(x => x.art === 'team' && x.bezug?.id === `liq-${mId}`);
    expect(g?.titel).toMatch(/Liquiplan-Eintrag/);
    expect(g?.titel).not.toContain(GEHEIM.honorar);
  });

  it('Gegenprobe: die Inhaberin startet die übergebene Karte selbst und verknüpft die vorhandene Firma', async () => {
    const r = await starten('d-brevo', 'inhaberin');
    expect(r.status).toBe(200);
    expect((await mandat('d-brevo'))?.firmaId).toBe('f-kdv');
  });

  it('rein: teamStartKonflikt — Papierkorb-Firma zählt als Treffer außerhalb, eine neue Firma nicht', async () => {
    const { teamStartKonflikt } = await import('@/lib/brevo/gewonnen-team');
    const leer = { firmen: new Set<string>(), kontakte: new Set<string>() };
    const korb = [{ id: 'f-k', name: 'TS Korb GmbH', rolle: 'interessent', angelegt: T0, geaendert: T0, geloeschtAm: T0 }] as never[];
    expect(teamStartKonflikt({ firmaName: 'TS Korb GmbH' }, korb, [], leer, '2026-11-14', T0)).toBe('firma');
    expect(teamStartKonflikt({ firmaName: 'TS Ganz Neu GmbH' }, korb, [], leer, '2026-11-14', T0)).toBeNull();
  });
});

describe('(8)(7) geteilte Kontakte und Brevo-Stand in der Team-Sicht', () => {
  const NOTIZ = 'TS-NOTIZ-DER-BEZIEHUNG';
  const SCHRITT = 'TS-SCHRITT-DER-BEZIEHUNG';
  beforeAll(async () => {
    // c-gt hängt an einem ug-Deal (sichtbar) UND an einem kdv-Deal (nicht sichtbar) → geteilt.
    await db.updateJson<{ chancen: { id: string; kontaktIds: string[] }[] }>('crm', cur => {
      for (const c of cur!.chancen) if (c.id === 'ch-ug' || c.id === 'ch-kdv') c.kontaktIds = [...c.kontaktIds, 'c-gt'];
      return cur!;
    });
    await db.updateJson<{ kontakte: Record<string, unknown>[] }>('kontakte', cur => {
      cur!.kontakte.push({
        id: 'c-gt', vorname: 'Gerda', nachname: 'Geteilt', email: 'c-gt@example.invalid', firmaId: 'f-ug', besitzer: 'inhaberin', stufe: 'gespraech',
        notiz: NOTIZ, naechsterSchritt: { text: SCHRITT, datum: '2026-12-20' }, wiedervorlage: '2026-12-21',
        mailUnzustellbar: [{ adresse: 'c-gt@example.invalid', seit: '2026-11-10' }],
        aktivitaeten: [{ am: '2026-11-09T10:00:00.000Z', art: 'mail', text: 'Mail über Vorlage', von: 'inhaberin', bezug: 'ch-ug',
          brevo: { messageId: '<ts-1@brevo>', vorlageId: 7, ereignisse: [{ art: 'zugestellt', am: '2026-11-09T10:01:00.000Z' }, { art: 'bounce', am: '2026-11-10T08:00:00.000Z' }] } }],
        importiertAm: '2026-09-01', geaendertAm: '2026-09-01',
      });
      return cur!;
    });
  });
  const sicht = async () => {
    const r = await rufe('team/crm', 'GET', 'team');
    expect(r.status).toBe(200);
    return r.json() as { kontakte: { id: string; geteilt?: boolean; naechsterSchritt?: unknown; notiz?: unknown; wiedervorlage?: unknown; mailUnzustellbar?: string; letzteMail?: { stufe: string } }[]; powerHour?: unknown };
  };

  it('Sicht: geteilter Kontakt ohne nächsten Schritt, Wiedervorlage und Notiz — mit Rückläufer und letzter Mail-Stufe', async () => {
    const s = await sicht();
    const k = s.kontakte.find(x => x.id === 'c-gt')!;
    expect(k.geteilt).toBe(true);
    expect(k.naechsterSchritt).toBeUndefined();
    expect(k.wiedervorlage).toBeUndefined();
    expect(k.notiz).toBeUndefined();
    expect(k.mailUnzustellbar).toBe('2026-11-10');
    expect(k.letzteMail?.stufe).toBe('bounce');
    const roh = JSON.stringify(s);
    expect(roh).not.toContain(NOTIZ);
    expect(roh).not.toContain(SCHRITT);
  });

  it('Aktivität mit nächstem Schritt am geteilten Kontakt: Kontakt unverändert, stattdessen ein Follow-up des Team-Kontos', async () => {
    const r = await rufe('team/crm', 'POST', 'team', { aktion: 'aktivitaet', id: 'c-gt', art: 'notiz', text: 'Kurz gesprochen', naechster: { text: 'Unterlagen schicken', datum: kuenftig(14) }, wiedervorlage: kuenftig(15) });
    expect(r.status).toBe(200);
    expect(r.json().hinweis).toMatch(/Follow-up/);
    const k = ((await db.loadJson<{ kontakte: { id: string; naechsterSchritt?: { text: string }; wiedervorlage?: string; aktivitaeten?: { text?: string }[] }[] }>('kontakte'))!.kontakte).find(x => x.id === 'c-gt')!;
    expect(k.naechsterSchritt?.text).toBe(SCHRITT);
    expect(k.wiedervorlage).toBe('2026-12-21');
    expect((k.aktivitaeten ?? []).some(a => a.text === 'Kurz gesprochen')).toBe(true);
    const fu = ((await db.loadJson<{ followups?: { kontaktId?: string; text: string; faellig: string; zustaendig?: string }[] }>('crm'))!.followups ?? []).find(f => f.kontaktId === 'c-gt' && f.text === 'Unterlagen schicken');
    expect(fu?.faellig).toBe(kuenftig(14));
    expect(fu?.zustaendig).toBe('team');
  });

  it('Gegenprobe: an einem nicht geteilten Kontakt setzt die Aktivität den nächsten Schritt wie bisher', async () => {
    const r = await rufe('team/crm', 'POST', 'team', { aktion: 'aktivitaet', id: 'c-ug', art: 'notiz', text: 'Kurz notiert', naechster: { text: 'TS Rückruf', datum: kuenftig(16) } });
    expect(r.status).toBe(200);
    const k = ((await db.loadJson<{ kontakte: { id: string; naechsterSchritt?: { text: string } }[] }>('kontakte'))!.kontakte).find(x => x.id === 'c-ug')!;
    expect(k.naechsterSchritt?.text).toBe('TS Rückruf');
  });
});

describe('(4)(5) zweiter Deal und weitergereichte Texte', () => {
  beforeAll(async () => {
    // c-nur gehört dem Team-Konto (sichtbar) und hängt NUR an einem offenen kdv-Deal (außerhalb der Sicht).
    await db.updateJson<{ chancen: Record<string, unknown>[] }>('crm', cur => {
      const vorlage = cur!.chancen.find(c => c.id === 'ch-kdv')!;
      cur!.chancen.push({ ...vorlage, id: 'ch-kdv2', titel: `${GEHEIM.dealKdv} ZWEI`, kontaktIds: ['c-nur'], firmaId: undefined });
      (cur as unknown as { firmen: Record<string, unknown>[] }).firmen.push({ id: 'f-fremd2', name: 'TS-FREMDFIRMA-NUR-KDV GmbH', rolle: 'interessent', angelegt: T0, geaendert: T0 });
      return cur!;
    });
    await db.updateJson<{ kontakte: Record<string, unknown>[] }>('kontakte', cur => {
      cur!.kontakte.push({ id: 'c-nur', vorname: 'Nina', nachname: 'Nurteam', email: 'c-nur@example.invalid', besitzer: 'team', stufe: 'gespraech', aktivitaeten: [], importiertAm: '2026-09-01', geaendertAm: '2026-09-01' });
      return cur!;
    });
  });

  it('(4) offener Deal nur außerhalb der Sicht: Deal entsteht, Antwort ohne fremden Titel, Glocke an die Inhaber ohne Namen', async () => {
    const r = await rufe('team/crm', 'POST', 'team', { aktion: 'deal-neu', gesellschaft: 'ug', kontaktIds: ['c-nur'], titel: 'TS Neuer Deal', schritt: { text: 'Termin', datum: kuenftig(20) } });
    expect(r.status).toBe(200);
    expect(r.text).not.toContain(GEHEIM.dealKdv);
    expect(r.text).not.toMatch(/offener Deal/);
    const id = r.json().id as string;
    const crm = (await db.loadJson<{ chancen: { id: string; gesellschaft: string }[] }>('crm'))!;
    expect(crm.chancen.find(c => c.id === id)?.gesellschaft).toBe('ug');
    const g = (await meldungen('inhaberin')).find(x => x.art === 'team' && x.bezug?.id === `dz-${id}`);
    expect(g?.titel).toMatch(/weiterer offener Deal/);
    expect(JSON.stringify(g)).not.toContain(GEHEIM.dealKdv);
  });

  it('(4) offener Deal IN der Sicht: 409 mit seinem Titel wie bisher (Gegenprobe)', async () => {
    const r = await rufe('team/crm', 'POST', 'team', { aktion: 'deal-neu', gesellschaft: 'ug', kontaktIds: ['c-ug'], schritt: { text: 'Termin', datum: kuenftig(20) } });
    expect(r.status).toBe(409);
    expect(r.json().offen?.id).toBe('ch-ug');
    expect(r.text).not.toContain(GEHEIM.dealKdv);
  });

  it('(5) fremdeNamen kennt die Kartei außerhalb der Sicht (nicht die sichtbare) — ein Text damit wird neutral', async () => {
    const { teamUmfang, fremdeNamen, ohneFremdeNamen, RUECKMELDUNG_NEUTRAL } = await import('@/lib/crm/team-sicht');
    const crm = (await db.loadJson('crm')) as never;
    const kartei = ((await db.loadJson<{ kontakte: never[] }>('kontakte'))!.kontakte);
    const u = teamUmfang(crm, kartei, { gesellschaften: ['ug'] } as never, 'team');
    const namen = fremdeNamen(crm, kartei, u);
    const satz = `Es gibt schon einen offenen Deal: „${GEHEIM.dealKdv}“.`;
    expect(ohneFremdeNamen(satz, namen)).toBe(RUECKMELDUNG_NEUTRAL);
    expect(ohneFremdeNamen(`Diese Person heißt ${GEHEIM.kontaktKdvVor} ${GEHEIM.kontaktKdvNach}.`, namen)).toBe(RUECKMELDUNG_NEUTRAL);
    expect(ohneFremdeNamen('Firma TS-Fremdfirma-nur-KDV schon vorhanden.', namen)).toBe(RUECKMELDUNG_NEUTRAL);
    expect(ohneFremdeNamen('Gespeichert bei Frieda Frei (TS Firma Frei GmbH).', namen)).toBe('Gespeichert bei Frieda Frei (TS Firma Frei GmbH).');
  });
});

describe('(3) Brevo-Vorlagen je Gesellschaft', () => {
  beforeAll(async () => {
    const v = (id: number, name: string, gesellschaften?: string[]) => ({ id, name, betreff: `Betreff ${id}`, aktiv: true, platzhalter: [], ...(gesellschaften ? { gesellschaften } : {}) });
    await db.saveJson('brevo-vorlagen', { vorlagen: [v(1, 'ALLE-01 ohne Angabe'), v(2, 'UG-01 nur ug', ['ug']), v(3, 'KDV-01 nur kdv', ['kdv']), v(4, 'BEIDE-01', ['kdv', 'ug'])], abgeholtAm: T0, vollstaendig: true, stand: 's1', von: 'inhaberin' });
  });
  const liste = async (p: string) => { const r = await rufe('brevo/vorlagen', 'GET', p); expect(r.status).toBe(200); return r.json() as { von?: string; vorlagen: { id: number; gesellschaften?: string[] }[] }; };

  it('GET: Team-Konto nur Vorlagen seiner Gesellschaft (ohne Angabe nie), ohne `von`; volles Mitglied alle', async () => {
    const t = await liste('team');
    expect(t.vorlagen.map(v => v.id).sort()).toEqual([2, 4]);
    expect(t.von).toBeUndefined();
    expect(t.vorlagen.find(v => v.id === 4)?.gesellschaften).toEqual(['ug']);
    expect((await liste('teamb')).vorlagen.map(v => v.id).sort()).toEqual([3, 4]);
    const i = await liste('inhaberin');
    expect(i.vorlagen).toHaveLength(4);
    expect(i.von).toBe('inhaberin');
  });

  it('Senden: Vorlage ohne Freigabe → 403 (auch im Prüfmodus); freigegebene nicht an dieser Stelle abgelehnt', async () => {
    const NICHT = 'Diese Vorlage ist für deine Freigabe nicht vorgesehen.';
    for (const vorlageId of [1, 3]) {
      const r = await rufe('brevo/senden', 'POST', 'team', { pruefen: true, kontaktId: 'c-ug', vorlageId });
      expect(r.status).toBe(403);
      expect(r.json().fehler).toBe(NICHT);
    }
    const ok = await rufe('brevo/senden', 'POST', 'team', { pruefen: true, kontaktId: 'c-ug', vorlageId: 2 });
    expect(ok.text).not.toContain(NICHT);
  });

  it('Gesellschaften setzen nur volle Mitglieder; leer = für Team-Konten keine; „Aus Brevo holen“ behält sie (rein geprüft)', async () => {
    expect((await rufe('brevo/vorlagen', 'POST', 'team', { aktion: 'gesellschaften', id: 1, gesellschaften: ['ug'] })).status).toBe(403);
    expect((await rufe('brevo/vorlagen', 'POST', 'zweite', { aktion: 'gesellschaften', id: 1, gesellschaften: ['nix'] })).status).toBe(400);
    expect((await rufe('brevo/vorlagen', 'POST', 'zweite', { aktion: 'gesellschaften', id: 1, gesellschaften: ['ug'], stand: 'alt' })).status).toBe(409);
    expect((await rufe('brevo/vorlagen', 'POST', 'zweite', { aktion: 'gesellschaften', id: 1, gesellschaften: ['ug'] })).status).toBe(200);
    expect((await liste('team')).vorlagen.map(v => v.id).sort()).toEqual([1, 2, 4]);
    expect((await rufe('brevo/vorlagen', 'POST', 'zweite', { aktion: 'gesellschaften', id: 2, gesellschaften: [] })).status).toBe(200);
    expect((await liste('team')).vorlagen.map(v => v.id).sort()).toEqual([1, 4]);
    const { bestandSaeubern, vorlagenFuerTeam } = await import('@/lib/brevo/vorlagen');
    const b = bestandSaeubern({ vorlagen: [{ id: 9, name: 'X', aktiv: true, platzhalter: [], gesellschaften: ['ug', 'ug', 'fremd'] }], abgeholtAm: null, stand: '', von: 'jemand' });
    expect(b.vorlagen[0].gesellschaften).toEqual(['ug']);
    expect(vorlagenFuerTeam(b, ['kdv']).vorlagen).toHaveLength(0);
    expect('von' in vorlagenFuerTeam(b, ['ug'])).toBe(false);
  });
});

describe('(6) Team-Dublette außerhalb der Freigabe → Vorschlag an die Inhaber', () => {
  const VOR = 'TS-TV-VORNAME', NACH = 'TS-TV-NACHNAME';
  const name = `team-vorschlaege--${HAUS}`;
  const bestand = async () => (await db.loadJson<{ eintraege: { id: string; status: string; trefferId: string; von: string; eingabe: Record<string, string> }[] }>(name))?.eintraege ?? [];
  const kartei = async () => (await db.loadJson<{ kontakte: { id: string; email?: string; telefon?: string; besitzer?: string; position?: string }[] }>('kontakte'))!.kontakte;
  const anlegen = (extra: Record<string, unknown> = {}) => rufe('team/crm', 'POST', 'team', { aktion: 'kontakt-neu', vorname: 'Ganz', nachname: 'Anders', email: 'c-tv@example.invalid', ...extra });

  beforeAll(async () => {
    await db.updateJson<{ kontakte: Record<string, unknown>[] }>('kontakte', cur => ({ kontakte: [...(cur?.kontakte ?? []), { id: 'c-tv', vorname: VOR, nachname: NACH, email: 'c-tv@example.invalid', stufe: 'gespraech', aktivitaeten: [], besitzer: 'inhaberin', importiertAm: '2026-09-01', geaendertAm: '2026-09-01' }] }));
  });

  it('Team-Konto: 409 „weitergegeben“ ohne Namen/Kennung, nichts angelegt, Vorschlag abgelegt, EINE Glocke ohne Namen', async () => {
    const vorher = (await kartei()).length;
    const r = await anlegen({ telefon: '+49 30 1234567', position: 'TS Leitung' });
    expect(r.status).toBe(409);
    expect(r.json().weitergegeben).toBe(true);
    expect(r.text).toContain('weitergegeben');
    for (const m of [VOR, NACH, 'c-tv"', 'tv-']) expect(r.text).not.toContain(m);
    expect((await kartei()).length).toBe(vorher);
    const b = await bestand();
    expect(b).toHaveLength(1);
    expect(b[0]).toMatchObject({ status: 'offen', trefferId: 'c-tv', von: 'team' });
    const g = (await meldungen('inhaberin')).filter(m => m.art === 'team' && m.bezug?.id === b[0].id);
    expect(g).toHaveLength(1);
    expect(g[0].titel).not.toContain(VOR);
    expect(g[0].titel).not.toContain('Ganz');
    // Noch einmal: derselbe offene Vorschlag wird ersetzt, kein zweiter.
    await anlegen({ telefon: '+49 30 1234567', position: 'TS Leitung' });
    expect(await bestand()).toHaveLength(1);
  });

  it('Lesen und Entscheiden nur Inhaber per Sitzung (Team-Konto, Mitglied 403)', async () => {
    for (const p of ['team', 'teamb', 'zweite']) {
      expect((await rufe('team/vorschlaege', 'GET', p)).status, p).toBe(403);
      expect((await rufe('team/vorschlaege', 'POST', p, { id: (await bestand())[0].id, aktion: 'verwerfen' })).status, p).toBe(403);
    }
    const r = await rufe('team/vorschlaege', 'GET', 'inhaberin');
    expect(r.status).toBe(200);
    const v = r.json().vorschlaege as { id: string; treffer: string | null }[];
    expect(v).toHaveLength(1);
    expect(v[0].treffer).toContain(VOR);
    expect((await rufe('team/vorschlaege', 'POST', 'inhaberin', { id: 'tv-gibt-es-nicht', aktion: 'verwerfen' })).status).toBe(404);
    expect((await rufe('team/vorschlaege', 'POST', 'inhaberin', { id: v[0].id, aktion: 'quatsch' })).status).toBe(400);
  });

  it('anhängen füllt nur leere Felder (nie überschreiben); danach entschieden → 409', async () => {
    const id = (await bestand())[0].id;
    const r = await rufe('team/vorschlaege', 'POST', 'inhaberin', { id, aktion: 'anhaengen' });
    expect(r.status).toBe(200);
    const k = (await kartei()).find(x => x.id === 'c-tv')!;
    expect(k.position).toBe('TS Leitung');
    expect(k.telefon).toBeTruthy();
    expect(k.besitzer).toBe('inhaberin');
    expect((await bestand())[0].status).toBe('angehaengt');
    expect((await rufe('team/vorschlaege', 'POST', 'inhaberin', { id, aktion: 'verwerfen' })).status).toBe(409);
    // Die Person bleibt unsichtbar für das Team-Konto.
    expect((await rufe('team/crm', 'GET', 'team')).text).not.toContain(VOR);
  });

  it('Team-Konto zuordnen: die vorhandene Person steht danach in seiner Sicht', async () => {
    await anlegen();
    const offen = (await bestand()).find(x => x.status === 'offen')!;
    expect(offen).toBeTruthy();
    expect((await rufe('team/vorschlaege', 'POST', 'inhaberin', { id: offen.id, aktion: 'freigeben' })).status).toBe(200);
    expect((await kartei()).find(x => x.id === 'c-tv')!.besitzer).toBe('team');
    const s = (await rufe('team/crm', 'GET', 'team')).json() as { kontakte: { id: string }[] };
    expect(s.kontakte.some(x => x.id === 'c-tv')).toBe(true);
    // Ein anderes Team-Konto sieht sie weiterhin nicht.
    expect((await rufe('team/crm', 'GET', 'teamb')).text).not.toContain(VOR);
  });

  it('Art. 15/17 und Frist (rein)', async () => {
    const T = await import('@/lib/crm/team-vorschlaege');
    expect((await T.teamVorschlaegeVon('c-tv', [])).length).toBeGreaterThan(0);
    expect((await T.teamVorschlaegeVon('c-niemand', ['c-tv@example.invalid'])).length).toBeGreaterThan(0);
    const weg = await T.teamVorschlaegeOhne('c-tv', []);
    expect(weg.n).toBeGreaterThan(0);
    expect(await bestand()).toHaveLength(0);
    const jetzt = '2026-12-01T00:00:00.000Z';
    expect(T.vorschlagGilt({ am: '2026-11-01T00:00:00.000Z', status: 'offen' }, jetzt)).toBe(true);
    expect(T.vorschlagGilt({ am: '2026-08-01T00:00:00.000Z', status: 'offen' }, jetzt)).toBe(false);
    expect(T.vorschlagGilt({ am: '2026-08-01T00:00:00.000Z', status: 'verworfen', entschiedenAm: '2026-11-20T00:00:00.000Z' }, jetzt)).toBe(true);
    expect(T.vorschlagGilt({ am: '2026-08-01T00:00:00.000Z', status: 'verworfen', entschiedenAm: '2026-10-01T00:00:00.000Z' }, jetzt)).toBe(false);
    expect(T.luekenAusEingabe({ id: 'x', position: 'Alt' } as never, { position: 'Neu', telefon: '+49 1' })).toEqual({ telefon: '+49 1' });
  });
});
