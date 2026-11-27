// Head of IT (27.09.): Befunde aus innen, Host und außen — Schwellen, Gesamtampel, Kurzbericht.
import { describe, it, expect } from 'vitest';
import { befundeAus, gesamt, kurzbericht, einrichtungBefunde, prozesseBefunde, brevoBefunde, type InnenLage, type HostLage, type AussenLage, type ProzesseLageHoi } from '../lib/hoi/lage';

const JETZT = '2026-09-27T06:30:00.000Z';
const innen: InnenLage = {
  zeit: JETZT, prozess: { laufzeitStunden: 30, heapMb: 200, rssMb: 620, node: 'v22' },
  bestaende: { anzahl: 40, gesamtMb: 6.2, groesste: [{ name: 'grundlage', mb: 1.5 }, { name: 'kontakte', mb: 0.9 }] },
  takt: { letzterLaufMinuten: 2, fehlerquote24h: 4, wartend: 1, laufend: 0 },
  fehler: { client24h: 0 }, anmeldungen: { fehl24h: 1, neueNetze7d: 0 }, csp: { meldungen7d: 0 }, verschluesselt: true, ki: { schluessel: true, guthabenLeerSeit: null },
};
const host: HostLage = {
  zeit: '2026-09-27T06:27:00.000Z', platte: { frei_gb: 18, belegt_prozent: 41 }, speicher: { frei_mb: 620, gesamt_mb: 1900, swap_belegt_mb: 300 }, last: { m5: 0.4, kerne: 1 },
  container: [{ name: 'app-app-1', status: 'Up 5 hours', gesund: 'healthy', neustarts: 0 }, { name: 'app-arbeiter-1', status: 'Up 5 hours', neustarts: 4 }],
  fail2ban: { gesperrt: 3, versuche_24h: 120 }, zertifikat: { tage: 61 }, sicherung: { alter_stunden: 3.2, groesse_mb: 4 }, vault: { letzter_commit_stunden: 1, konflikt: false },
};
const aussen: AussenLage = { zeit: '2026-09-27T06:00:00.000Z', status: 200, ms: 410, tlsTage: 61, kopfzeilen: { 'strict-transport-security': true, 'content-security-policy': true, 'x-content-type-options': true, 'referrer-policy': true, 'x-frame-options': true, 'permissions-policy': false } };

describe('HOI · Lage', () => {
  it('ohne Host und Außen bleiben diese Teile grau, die App wird trotzdem bewertet', () => {
    const b = befundeAus(innen, null, null, JETZT);
    expect(b.find(x => x.id === 'host')?.ampel).toBe('grau');
    expect(b.find(x => x.id === 'aussen')?.ampel).toBe('grau');
    expect(b.find(x => x.id === 'takt')?.ampel).toBe('gruen');
    expect(b.find(x => x.id === 'verschluesselt')?.ampel).toBe('gruen');
    expect(b.find(x => x.id === 'ki')?.ampel).toBe('gruen');
    expect(befundeAus({ ...innen, ki: { schluessel: true, guthabenLeerSeit: '2026-09-27T09:00:00.000Z' } }, null, null, JETZT).find(x => x.id === 'ki')?.ampel).toBe('rot');
    expect(befundeAus({ ...innen, ki: { schluessel: false, guthabenLeerSeit: null } }, null, null, JETZT).find(x => x.id === 'ki')?.ampel).toBe('grau');
    expect(gesamt(b).ampel).toBe('gruen');
  });
  it('bewertet Host und Außen mit Schwellen', () => {
    const b = befundeAus(innen, host, aussen, JETZT);
    expect(b.find(x => x.id === 'platte')).toMatchObject({ ampel: 'gruen' });
    expect(b.find(x => x.id === 'container:app-arbeiter-1')).toMatchObject({ ampel: 'gelb' });
    expect(b.find(x => x.id === 'sicherung')).toMatchObject({ ampel: 'gruen' });
    expect(b.find(x => x.id === 'kopfzeilen')).toMatchObject({ ampel: 'gelb', wert: 'fehlt: permissions-policy' });
    expect(gesamt(b).ampel).toBe('gelb');
  });
  it('rot schlägt durch: alte Sicherung, toter Container, Klartext, Außen 502', () => {
    const b = befundeAus({ ...innen, verschluesselt: false }, { ...host, sicherung: { alter_stunden: 80 }, container: [{ name: 'app-app-1', status: 'Exited (1)' }] }, { ...aussen, status: 502 }, JETZT);
    expect(b.find(x => x.id === 'sicherung')?.ampel).toBe('rot');
    expect(b.find(x => x.id === 'container:app-app-1')?.ampel).toBe('rot');
    expect(b.find(x => x.id === 'verschluesselt')?.ampel).toBe('rot');
    expect(b.find(x => x.id === 'aussen')?.ampel).toBe('rot');
    const g = gesamt(b);
    expect(g.ampel).toBe('rot');
    expect(g.rot).toBeGreaterThanOrEqual(4);
    const text = kurzbericht(b, JETZT);
    expect(text.split('\n')[0]).toContain('ROT');
    expect(text).toContain('Letzte Sicherung');
  });
  it('alte Meldungen werden gelb, nicht grün', () => {
    const b = befundeAus(innen, { ...host, zeit: '2026-09-27T04:00:00.000Z' }, { ...aussen, zeit: '2026-09-26T06:00:00.000Z' }, JETZT);
    expect(b.find(x => x.id === 'host')?.ampel).toBe('rot');
    expect(b.find(x => x.id === 'aussen')?.ampel).toBe('gelb');
  });
});

describe('HOI: iCloud-Verbindungen je Person (07.10.)', async () => {
  const { icloudPersonenBefunde } = await import('../lib/hoi/lage');
  it('niemand verbunden → kein Befund; frisch → grün; still → gelb/rot; App-Passwort abgelehnt → rot mit „Verbindung erneuern“', () => {
    expect(icloudPersonenBefunde(null)).toEqual([]);
    expect(icloudPersonenBefunde({ personen: 0, vorMin: null, veraltet: 0, anmeldung: 0 })).toEqual([]);
    expect(icloudPersonenBefunde({ personen: 1, vorMin: 4, veraltet: 0, anmeldung: 0 })[0].ampel).toBe('gruen');
    expect(icloudPersonenBefunde({ personen: 2, vorMin: 40, veraltet: 1, anmeldung: 0 })[0].ampel).toBe('gelb');
    expect(icloudPersonenBefunde({ personen: 1, vorMin: null, veraltet: 1, anmeldung: 0 })[0].ampel).toBe('rot');
    const rot = icloudPersonenBefunde({ personen: 2, vorMin: 3, veraltet: 0, anmeldung: 1 })[0];
    expect(rot.ampel).toBe('rot');
    expect(rot.satz).toContain('Verbindung erneuern');
    // nie Namen oder Adressen — nur Zähler
    expect(JSON.stringify(rot)).not.toMatch(/@|malin|kevin/i);
  });
});

describe('Einrichtung der Verbindungen (08.10. spät, L23): graue Hinweise statt Schweigen', () => {
  it('nicht eingerichtet → je Anschluss ein grauer Befund mit Weg; eingerichtet, aber niemand verbunden → grau „noch niemand verbunden“', () => {
    const nichts = einrichtungBefunde({ google: false, whatsapp: false, whoop: false });
    expect(nichts.map(b => b.id)).toEqual(['einrichtung-google', 'einrichtung-whoop', 'einrichtung-whatsapp']);
    expect(nichts.every(b => b.ampel === 'grau')).toBe(true);
    expect(nichts.find(b => b.id === 'einrichtung-google')!.satz).toContain('deploy/google-verbinden.sh');
    const eingerichtet = einrichtungBefunde({ google: true, whatsapp: true, whoop: true });
    expect(eingerichtet.map(b => [b.id, b.wert])).toEqual([['einrichtung-google', 'eingerichtet · noch niemand verbunden'], ['einrichtung-whoop', 'eingerichtet · noch niemand verbunden']]);
    const verbunden = einrichtungBefunde({ google: true, whatsapp: true, whoop: true }, {
      gmail: { personen: 1 } as InnenLage['gmail'], kalenderGoogle: null, whoop: { personen: 2 } as InnenLage['whoop'],
    });
    expect(verbunden).toEqual([]);
    expect(einrichtungBefunde(null)).toEqual([]);
  });
  it('grau zählt nicht in die Gesamtampel und nennt nie Personen', () => {
    const b = einrichtungBefunde({ google: false, whatsapp: false, whoop: false });
    expect(gesamt(b).ampel).toBe('grau');
    expect(JSON.stringify(b)).not.toMatch(/@|malin|kevin/i);
  });
});

describe('Prozesse (21.10., C1, Punkt 88): Läufe des Motors — nur Zähler', () => {
  const p = (x: Partial<ProzesseLageHoi> = {}): ProzesseLageHoi => ({ laeufe: 10, offen: 3, wartend: 2, fehler: 0, haengend: 0, freigabenUeberfaellig: 0, zurueckgehalten: 0, abgelehnt: 0, laeufe7d: 8, fehler7d: 0, pausiertNotbremse: 0, pausiertBudget: 0, ...x });
  it('ohne Läufe kein Befund; ruhig → grün; hängend, überfällige Freigabe, zurückgehalten, Budget-Pause → gelb', () => {
    expect(prozesseBefunde(null)).toEqual([]);
    expect(prozesseBefunde(p())[0]).toMatchObject({ id: 'prozesse', ampel: 'gruen' });
    for (const x of [{ haengend: 1 }, { freigabenUeberfaellig: 1 }, { zurueckgehalten: 2 }, { pausiertBudget: 1 }, { fehler: 1 }]) expect(prozesseBefunde(p(x))[0].ampel, JSON.stringify(x)).toBe('gelb');
  });
  it('Notbremse, abgelehnte Starts (Bestand voll) oder Fehlerquote ≥ 25 % (ab 4 Läufen) → rot; nie Kennungen oder Namen', () => {
    for (const x of [{ pausiertNotbremse: 1 }, { abgelehnt: 3 }, { laeufe7d: 8, fehler7d: 2 }]) expect(prozesseBefunde(p(x))[0].ampel, JSON.stringify(x)).toBe('rot');
    expect(prozesseBefunde(p({ laeufe7d: 3, fehler7d: 1 }))[0].ampel).toBe('gruen');
    expect(JSON.stringify(prozesseBefunde(p({ fehler: 2, haengend: 1 })))).not.toMatch(/pl-|pz-|@|kevin|malin/i);
    expect(befundeAus({ ...innen, prozesse: p({ pausiertNotbremse: 1 }) }, null, null, JETZT).some(b => b.id === 'prozesse' && b.ampel === 'rot')).toBe(true);
  });
});

describe('Brevo (13.11., Paket A)', () => {
  it('nicht eingerichtet → kein Befund', () => {
    expect(brevoBefunde(null)).toEqual([]);
    expect(brevoBefunde({ eingerichtet: false, zustand: 'nie', erfolgVorMin: null, anfragen: null })).toEqual([]);
  });
  it('Schlüssel abgelehnt → rot', () => {
    const [b] = brevoBefunde({ eingerichtet: true, zustand: 'abgelehnt', erfolgVorMin: 30, anfragen: 1 });
    expect(b.ampel).toBe('rot');
    expect(b.satz).toMatch(/Schlüssel/);
  });
  it('letzter Erfolg älter als 3 h → gelb, frisch → grün, eingerichtet ohne Lauf → grün', () => {
    expect(brevoBefunde({ eingerichtet: true, zustand: 'fehler', erfolgVorMin: 181, anfragen: 3 })[0].ampel).toBe('gelb');
    expect(brevoBefunde({ eingerichtet: true, zustand: 'pause', erfolgVorMin: null, anfragen: null })[0].ampel).toBe('gelb');
    expect(brevoBefunde({ eingerichtet: true, zustand: 'ok', erfolgVorMin: 50, anfragen: 12 })[0].ampel).toBe('gruen');
    expect(brevoBefunde({ eingerichtet: true, zustand: 'nie', erfolgVorMin: null, anfragen: null })[0].ampel).toBe('gruen');
  });
  it('geht über befundeAus ins Lagebild — ohne Werte oder Schlüssel', () => {
    const b = befundeAus({ ...innen, brevo: { eingerichtet: true, zustand: 'ok', erfolgVorMin: 5, anfragen: 9 } }, null, null, JETZT).find(x => x.id === 'brevo');
    expect(b?.ampel).toBe('gruen');
    expect(JSON.stringify(b)).not.toMatch(/api-key|xkeysib/i);
  });
});

describe('HOI · Private Instanz (Host-Zähler)', () => {
  const id = (h: HostLage) => befundeAus(innen, h, aussen, JETZT).find(x => x.id === 'privat-instanz');
  it('nicht eingerichtet → kein Befund', () => {
    expect(id(host)).toBeUndefined();
    expect(id({ ...host, privat: null })).toBeUndefined();
  });
  it('läuft mit frischer Sicherung → grün', () => {
    expect(id({ ...host, privat: { container_laeuft: true, platte_belegt_prozent: 41, sicherung_alter_stunden: 5, abholung_alter_stunden: 6 } })?.ampel).toBe('gruen');
  });
  it('Container tot, Sicherung fehlt/alt, Platte voll → gelb mit Grund', () => {
    expect(id({ ...host, privat: { container_laeuft: false, sicherung_alter_stunden: 5 } })).toMatchObject({ ampel: 'gelb', wert: expect.stringContaining('Container') });
    expect(id({ ...host, privat: { container_laeuft: true, sicherung_alter_stunden: null } })?.wert).toMatch(/keine Sicherung/);
    expect(id({ ...host, privat: { container_laeuft: true, sicherung_alter_stunden: 40 } })?.ampel).toBe('gelb');
    expect(id({ ...host, privat: { container_laeuft: true, sicherung_alter_stunden: 2, platte_belegt_prozent: 92 } })?.wert).toMatch(/92 %/);
  });
});
