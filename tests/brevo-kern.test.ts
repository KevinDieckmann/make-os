// Brevo Paket A (13.11.) — reine Teile: Konfiguration, Pausen, Einstellungen (prüfen, Stand, Konto löschen), Kennzahlen aus schlanken
// Formen und ihre Anzeige. Erfundene Zahlen, kein Netz, kein Speicher.
import { describe, it, expect } from 'vitest';
import { brevoFehlt, brevoHost, brevoKonfig } from '@/lib/brevo/konfig';
import { pauseSekunden } from '@/lib/brevo/api';
import { einstellungenLeer, einstellungenLesen, einstellungenOhneKonto, einstellungenPruefen, einstellungenStand, quoteVon, type BrevoEinstellungen } from '@/lib/brevo/einstellungen';
import { alsKpis, brevoKennzahlen, BREVO_KENNZAHLEN, type BrevoRoh, type DealKurz, type TaskKurz } from '@/lib/brevo/kennzahlen';

const HEUTE = '2026-11-13';
const tagMinus = (n: number) => { const d = new Date(`${HEUTE}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const iso = (t: string) => `${t}T10:00:00Z`;

const EIN: BrevoEinstellungen = {
  ...einstellungenLeer(), pipelineId: 'p1',
  stufen: { 's-offen': { kategorie: 'offen' }, 's-erst': { kategorie: 'erstgespraech' }, 's-sql': { kategorie: 'sql' }, 's-ang': { kategorie: 'angebot' }, 's-gew': { kategorie: 'gewonnen' }, 's-ver': { kategorie: 'verloren' } },
  herkunftFeld: 'herkunft', marketingWerte: ['kampagne'],
};
const d = (id: string, stufe: string, betrag: number, angelegt: string, seit = angelegt, marketing = false): DealKurz =>
  ({ id, stufe, betrag, angelegt: iso(angelegt), stufeSeit: iso(seit), letzteAktivitaet: iso(seit), marketing });
const t = (id: string, faellig: string, o: Partial<TaskKurz> = {}): TaskKurz => ({ id, typ: 'tt-call', faellig: iso(faellig), erledigt: false, geaendert: null, deals: [], ...o });
const roh = (o: Partial<BrevoRoh> = {}): BrevoRoh => ({
  deals: null, tasksOffen: { liste: [], vollstaendig: true }, tasksErledigt: { liste: [], vollstaendig: true },
  taskTypen: [{ id: 'tt-call', titel: 'Call' }, { id: 'tt-mail', titel: 'Email' }], kampagnen: [], abonnenten: null, abonnentenVor30: null, anfragen90: null, ...o,
});

describe('Konfiguration', () => {
  it('ohne Schlüssel aus — nur der NAME fehlt, nie ein Wert', () => {
    expect(brevoKonfig({})).toBeNull();
    expect(brevoFehlt({})).toEqual(['BREVO_API_KEY']);
    expect(brevoFehlt({ BREVO_API_KEY: 'xkeysib-abc123def456ghi789' })).toEqual([]);
  });
  it('Schlüssel mit Leerzeichen/Steuerzeichen gilt nicht; Webhook-Token erst ab 24 Zeichen', () => {
    expect(brevoKonfig({ BREVO_API_KEY: 'mit leerzeichen' })).toBeNull();
    expect(brevoKonfig({ BREVO_API_KEY: 'k'.repeat(30), BREVO_WEBHOOK_TOKEN: 'kurz' })?.webhookToken).toBeNull();
    expect(brevoKonfig({ BREVO_API_KEY: 'k'.repeat(30), BREVO_WEBHOOK_TOKEN: 'w'.repeat(24) })?.webhookToken).toBe('w'.repeat(24));
  });
  it('der Schlüssel geht nur an https://api.brevo.com', () => {
    expect(brevoHost('https://api.brevo.com/v3/crm/deals')).toBe(true);
    expect(brevoHost('http://api.brevo.com/v3/crm/deals')).toBe(false);
    expect(brevoHost('https://api.brevo.com.evil.test/v3')).toBe(false);
    expect(brevoHost('https://x:y@api.brevo.com/v3')).toBe(false);
  });
  it('Pause nach 429: Reset-Kopf, sonst Retry-After, sonst 60 s (Annahme), höchstens eine Stunde', () => {
    expect(pauseSekunden(new Headers({ 'x-sib-ratelimit-reset': '42' }))).toBe(42);
    expect(pauseSekunden(new Headers({ 'retry-after': '7' }))).toBe(7);
    expect(pauseSekunden(new Headers())).toBe(60);
    expect(pauseSekunden(new Headers({ 'x-sib-ratelimit-reset': '99999' }))).toBe(3600);
  });
});

describe('Einstellungen', () => {
  it('gültig → gesäubert; Doppelte fallen weg, leere Felder auch', () => {
    const p = einstellungenPruefen({ pipelineId: ' p1 ', stufen: { 's-sql': { kategorie: 'sql', quote: '40' } }, marketingWerte: ['Kampagne', 'Kampagne', ' '], newsletterListe: '12', anfragenListe: '' });
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.wert).toMatchObject({ pipelineId: 'p1', marketingWerte: ['Kampagne'], newsletterListe: 12, crmQuelle: 'make' });
    expect(p.wert.anfragenListe).toBeUndefined();
    expect(quoteVon(p.wert, 's-sql')).toBe(40);
  });
  it('Ungültiges → 400, zu viel → 413 (nie kürzen)', () => {
    expect(einstellungenPruefen({ stufen: { a: { kategorie: 'unbekannt' } } })).toMatchObject({ ok: false, status: 400 });
    expect(einstellungenPruefen({ stufen: { a: { kategorie: 'sql', quote: 120 } } })).toMatchObject({ ok: false, status: 400 });
    expect(einstellungenPruefen({ newsletterListe: -3 })).toMatchObject({ ok: false, status: 400 });
    const viele = Object.fromEntries(Array.from({ length: 61 }, (_, i) => [`s${i}`, { kategorie: 'offen' }]));
    expect(einstellungenPruefen({ stufen: viele })).toMatchObject({ ok: false, status: 413 });
    expect(einstellungenPruefen({ marketingWerte: ['x'.repeat(81)] })).toMatchObject({ ok: false, status: 413 });
  });
  it('Nutzer-Zuordnung nur auf bekannte Konten', () => {
    expect(einstellungenPruefen({ nutzer: { 'u-1': 'jemand' } }, ['kevin'])).toMatchObject({ ok: false, status: 400 });
    expect(einstellungenPruefen({ nutzer: { 'u-1': 'kevin' } }, ['kevin'])).toMatchObject({ ok: true });
  });
  it('Beschädigtes liest als leer; der Stand hängt nicht an der Reihenfolge der Schlüssel', () => {
    expect(einstellungenLesen('kaputt')).toEqual(einstellungenLeer());
    const a = einstellungenLesen({ pipelineId: 'p1', stufen: { x: { kategorie: 'sql' }, y: { kategorie: 'angebot' } } });
    const b = einstellungenLesen({ stufen: { y: { kategorie: 'angebot' }, x: { kategorie: 'sql' } }, pipelineId: 'p1' });
    expect(einstellungenStand(a)).toBe(einstellungenStand(b));
    expect(einstellungenStand(a)).not.toBe(einstellungenStand({ ...a, pipelineId: 'p2' }));
  });
  it('Konto gelöscht → seine Nutzer-Zuordnung fällt weg, die anderen bleiben', () => {
    const e = { ...einstellungenLeer(), nutzer: { 'u-1': 'kevin', 'u-2': 'malin', 'u-3': 'malin' } };
    const r = einstellungenOhneKonto(e, 'malin');
    expect(r.n).toBe(2);
    expect(r.neu.nutzer).toEqual({ 'u-1': 'kevin' });
    expect(einstellungenOhneKonto(e, 'niemand').neu).toBe(e);
  });
});

describe('Kennzahlen', () => {
  it('ohne Pipeline: alle Deal-Kennzahlen null MIT Grund; Power Hours und Motor immer null', () => {
    const w = brevoKennzahlen(roh(), einstellungenLeer(), HEUTE);
    for (const id of ['sql_30', 'pipeline', 'win_rate', 'zyklus', 'marketing_anteil']) {
      expect(w.werte[id]).toBeNull();
      expect(w.gruende[id]).toMatch(/Pipeline/);
    }
    for (const id of ['power_hours', 'motor_gesendet', 'motor_antworten']) { expect(w.werte[id]).toBeNull(); expect(w.gruende[id]).toBeTruthy(); }
    expect(Object.keys(w.werte).sort()).toEqual([...BREVO_KENNZAHLEN].sort());
  });
  it('ohne Stufen-Zuordnung rät nichts', () => {
    const w = brevoKennzahlen(roh({ deals: { liste: [d('1', 's-sql', 1000, tagMinus(3))], vollstaendig: true } }), { ...einstellungenLeer(), pipelineId: 'p1' }, HEUTE);
    expect(w.werte.sql_30).toBeNull();
    expect(w.gruende.sql_30).toMatch(/zugeordnet/);
  });
  it('Pipeline gewichtet, SQL und Erstgespräche aus angelegten Deals', () => {
    const deals = [d('1', 's-sql', 10_000, tagMinus(5)), d('2', 's-ang', 20_000, tagMinus(10)), d('3', 's-erst', 5_000, tagMinus(2)), d('4', 's-offen', 8_000, tagMinus(40)), d('5', 's-ver', 9_000, tagMinus(4))];
    const w = brevoKennzahlen(roh({ deals: { liste: deals, vollstaendig: true } }), EIN, HEUTE);
    expect(w.werte.pipeline).toBe(10_000 * 0.3 + 20_000 * 0.75);
    expect(w.werte.sql_30).toBe(2);
    expect(w.werte.erstgespraeche).toBe(3);
  });
  it('Win Rate erst ab 10 Entscheidungen, Zyklus ab 5 gewonnenen (Median)', () => {
    const gew = [5, 10, 20, 30, 40, 60].map((tage, i) => d(`g${i}`, 's-gew', 1000, tagMinus(tage + 10), tagMinus(10)));
    const ver = Array.from({ length: 3 }, (_, i) => d(`v${i}`, 's-ver', 1000, tagMinus(50), tagMinus(20)));
    const w9 = brevoKennzahlen(roh({ deals: { liste: [...gew, ...ver], vollstaendig: true } }), EIN, HEUTE);
    expect(w9.werte.win_rate).toBeNull();
    expect(w9.werte.zyklus).toBe(30);
    const w = brevoKennzahlen(roh({ deals: { liste: [...gew, ...ver, d('v9', 's-ver', 1000, tagMinus(50), tagMinus(20))], vollstaendig: true } }), EIN, HEUTE);
    expect(w.werte.win_rate).toBe(60);
  });
  it('unvollständig gelesen → die Quelle sagt es', () => {
    const w = brevoKennzahlen(roh({ deals: { liste: [d('1', 's-sql', 1000, tagMinus(3))], vollstaendig: false } }), EIN, HEUTE);
    expect(w.quellen.sql_30).toMatch(/unvollständig/);
  });
  it('Tasks: überfällig, ohne nächsten Schritt, Gespräche nach Typ-Titel', () => {
    const deals = [d('1', 's-sql', 1000, tagMinus(3)), d('2', 's-ang', 1000, tagMinus(3))];
    const offen = [t('a', tagMinus(2), { deals: ['1'] }), t('b', tagMinus(-3))];
    const erledigt = [t('c', tagMinus(1), { erledigt: true, geaendert: tagMinus(1) }), t('d', tagMinus(2), { erledigt: true, geaendert: tagMinus(2), typ: 'tt-mail' })];
    const w = brevoKennzahlen(roh({ deals: { liste: deals, vollstaendig: true }, tasksOffen: { liste: offen, vollstaendig: true }, tasksErledigt: { liste: erledigt, vollstaendig: true } }), EIN, HEUTE);
    expect(w.werte.ueberfaellig).toBe(1);
    expect(w.werte.ohne_schritt).toBe(1);
    expect(w.werte.gespraeche).toBe(1);
    expect(w.werte.haengt_wert).toBe(50);
  });
  it('Marketing: Abmeldequote der letzten Kampagne, Newsletter netto erst mit Vergleichswert', () => {
    const k = [{ gesendetAm: '2026-10-01T09:00:00Z', gesendet: 100, abmeldungen: 5 }, { gesendetAm: '2026-11-01T09:00:00Z', gesendet: 400, abmeldungen: 2 }];
    const ohne = brevoKennzahlen(roh({ kampagnen: k, abonnenten: 140 }), { ...EIN, newsletterListe: 12 }, HEUTE);
    expect(ohne.werte.abmeldequote).toBe(2 / 400);
    expect(ohne.werte.newsletter_netto).toBeNull();
    expect(ohne.roh).toEqual({ abonnenten: 140 });
    const mit = brevoKennzahlen(roh({ abonnenten: 140, abonnentenVor30: 130, anfragen90: 9 }), EIN, HEUTE);
    expect(mit.werte.newsletter_netto).toBe(10);
    expect(mit.werte.anfragen_90).toBe(9);
  });
  it('als Kpi: dieselben Kennungen, ohne Wert „—“ und grau, Quelle mit Grund', () => {
    const w = brevoKennzahlen(roh({ abonnenten: 140, abonnentenVor30: 130 }), einstellungenLeer(), HEUTE);
    const k = alsKpis(w);
    expect(k.map(x => x.id)).toEqual([...BREVO_KENNZAHLEN]);
    const ph = k.find(x => x.id === 'power_hours')!;
    expect(ph).toMatchObject({ wert: null, anzeige: '—', ampel: 'grau' });
    expect(ph.quelle).toMatch(/^Brevo · /);
    expect(k.find(x => x.id === 'newsletter_netto')).toMatchObject({ wert: 10, anzeige: '+10', ampel: 'gruen' });
  });
});
