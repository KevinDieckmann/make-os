// ─── Follow-up-Regel — Regeln, rein (19.12., lib/crm/followup-regel.ts) ─────────────────────────────────────────────────────────────
// Geprüft: Fingerabdruck (jede Abweichung ändert ihn), Stichtag und Sendefenster (werktags 8–18 Uhr), Stufen-Prüfung (nie gekürzt, keine Platzhalter),
// „Antwort seit dem Anlegen“ aus Köpfen und Aktivitäten, und der Entscheid am Stichtag in seiner Strenge-Reihenfolge. Erfundene Daten (@example.invalid).
import { describe, it, expect } from 'vitest';
import {
  FOLLOWUP_REGEL, GRUND, abdruckStimmt, antwortInKoepfen, automatikSatz, faelligeStufe, imSendefenster, reaktionInAktivitaeten, regelBauen, regelEintraegeVon, regelLage, regelNachher,
  regelnNachFrist, regelnOhnePerson, stichtag, stufenAbdruck, stufenEntscheid, stufenFollowupId, stufenPruefen, type FollowupRegel, type StichtagLage,
} from '@/lib/crm/followup-regel';

const ID = 'fr-11111111-1111-4111-8111-111111111111';
const PF = 'pf-11111111-1111-4111-8111-111111111111';
const regel = (x: Partial<Parameters<typeof regelBauen>[0]> = {}): FollowupRegel => regelBauen({
  id: ID, person: 'anna', kontaktId: 'c-erika1', an: 'Erika@Example.invalid', postfach: PF, nurWerktags: true, automatik: true, karte: 'v-karte1',
  stufen: [{ tage: 3, betreff: 'Kurze Rückfrage', text: 'Guten Tag,\n\npasst das Angebot?\n\nGruß' }, { tage: 7, betreff: 'Noch einmal', text: 'Guten Tag,\n\nein letzter Anlauf.\n\nGruß' }],
  jetzt: '2026-10-05T09:00:00.000Z', heute: '2026-10-05', ...x,
});
const lage = (x: Partial<StichtagLage> = {}): StichtagLage => ({
  schalterAn: true, angehalten: false, wand: '2026-10-08T10:00:00', freigabeBelegt: true, personDarf: true, empfaenger: { ok: true }, absender: { ok: true },
  antwort: { geprueft: true, art: null }, heuteGesendet: 0, ...x,
});
const kopf = (x: Record<string, unknown>) => ({ id: 'k1', threadId: 't1', am: '2026-10-06T08:00:00.000Z', von: { email: 'erika@example.invalid' }, betreff: 'Re: Angebot', ausschnitt: '', labels: ['INBOX'], ...x }) as never;

describe('Fingerabdruck', () => {
  it('ändert sich mit jedem Zeichen im Text, mit Betreff, Kontakt, Adresse, Postfach — Groß/Klein der Adresse zählt nicht', () => {
    const basis = { betreff: 'B', text: 'T', kontaktId: 'c-a', an: 'a@example.invalid', postfach: PF };
    const a = stufenAbdruck(basis);
    expect(stufenAbdruck({ ...basis, an: 'A@Example.invalid' })).toBe(a);
    for (const anders of [{ text: 'T.' }, { betreff: 'B ' }, { kontaktId: 'c-b' }, { an: 'b@example.invalid' }, { postfach: 'pf-22222222-2222-4222-8222-222222222222' }]) expect(stufenAbdruck({ ...basis, ...anders })).not.toBe(a);
  });
  it('die gebaute Regel trägt je Stufe den Abdruck; ein geänderter Text bzw. Empfänger stimmt nicht mehr', () => {
    const r = regel();
    expect(r.an).toBe('erika@example.invalid');
    expect(r.stufen.every(s => abdruckStimmt(r, s))).toBe(true);
    expect(abdruckStimmt(r, { ...r.stufen[0], text: `${r.stufen[0].text}\nPS: jetzt 20 % Rabatt` })).toBe(false);
    expect(abdruckStimmt({ ...r, an: 'jemand@anders.invalid' }, r.stufen[0])).toBe(false);
    expect(abdruckStimmt({ ...r, kontaktId: 'c-anderer' }, r.stufen[0])).toBe(false);
    expect(abdruckStimmt(r, { ...r.stufen[0], abdruck: '' })).toBe(false);
  });
  it('feste Kennung des Follow-ups je Stufe in der Form der Follow-up-Route', () => {
    expect(stufenFollowupId(ID, 2)).toMatch(/^fu-v-[a-z0-9-]{4,40}$/);
    expect(stufenFollowupId(ID, 1)).not.toBe(stufenFollowupId(ID, 2));
  });
});

describe('Stichtag und Sendefenster', () => {
  it('Stichtag = Tag + n; aufs Wochenende gefallen → nächster Werktag (nur mit „nur werktags“)', () => {
    expect(stichtag('2026-10-05', 3, true)).toBe('2026-10-08'); // Montag + 3 = Donnerstag
    expect(stichtag('2026-10-07', 3, true)).toBe('2026-10-12'); // Mittwoch + 3 = Samstag → Montag
    expect(stichtag('2026-10-07', 3, false)).toBe('2026-10-10');
  });
  it('gesendet wird werktags 8 bis vor 18 Uhr — nie nachts, nie am Wochenende', () => {
    expect(imSendefenster('2026-10-08T08:00:00', true)).toBe(true);
    expect(imSendefenster('2026-10-08T17:59:00', true)).toBe(true);
    expect(imSendefenster('2026-10-08T07:59:00', true)).toBe(false);
    expect(imSendefenster('2026-10-08T18:00:00', true)).toBe(false);
    expect(imSendefenster('2026-10-10T10:00:00', true)).toBe(false); // Samstag
    expect(imSendefenster('2026-10-10T10:00:00', false)).toBe(true);
    expect(imSendefenster('2026-10-10T23:00:00', false)).toBe(false);
  });
  it('die nächste Stufe ist erst am Stichtag dran, die zweite erst nach der ersten; beendet → nichts', () => {
    const r = regel();
    expect(faelligeStufe(r, '2026-10-07')).toBeNull();
    expect(faelligeStufe(r, '2026-10-08')?.nr).toBe(1);
    expect(faelligeStufe(r, '2026-10-20')?.nr).toBe(1);
    const nach1 = { ...r, stufen: r.stufen.map(s => (s.nr === 1 ? { ...s, zustand: 'gesendet' as const } : s)) };
    expect(faelligeStufe(nach1, '2026-10-09')).toBeNull();
    expect(faelligeStufe(nach1, '2026-10-12')?.nr).toBe(2);
    expect(faelligeStufe({ ...r, zustand: 'abgebrochen' }, '2026-10-20')).toBeNull();
    // Eine Stufe, die gerade sendet, hält alles dahinter an.
    expect(faelligeStufe({ ...r, stufen: r.stufen.map(s => (s.nr === 1 ? { ...s, zustand: 'sendet' as const } : s)) }, '2026-10-20')).toBeNull();
  });
});

describe('Stufen prüfen — nie gekürzt', () => {
  it('nimmt 1–3 Stufen mit steigenden Tagen; lehnt leer, zu viele, falsche Tage, Überlänge und Platzhalter ab', () => {
    expect(stufenPruefen([{ tage: 3, betreff: ' Hallo\n ', text: 'Text' }])).toMatchObject({ ok: true, stufen: [{ tage: 3, betreff: 'Hallo', text: 'Text' }] });
    expect(stufenPruefen([])).toMatchObject({ ok: false, status: 400 });
    expect(stufenPruefen('x')).toMatchObject({ ok: false, status: 400 });
    expect(stufenPruefen([1, 2, 3, 4].map(n => ({ tage: n, betreff: 'b', text: 't' })))).toMatchObject({ ok: false, status: 413 });
    expect(stufenPruefen([{ tage: 0, betreff: 'b', text: 't' }])).toMatchObject({ ok: false, status: 400 });
    expect(stufenPruefen([{ tage: 61, betreff: 'b', text: 't' }])).toMatchObject({ ok: false, status: 400 });
    expect(stufenPruefen([{ tage: 2.5, betreff: 'b', text: 't' }])).toMatchObject({ ok: false, status: 400 });
    expect(stufenPruefen([{ tage: 5, betreff: 'b', text: 't' }, { tage: 5, betreff: 'b', text: 't' }])).toMatchObject({ ok: false, status: 400 });
    expect(stufenPruefen([{ tage: 3, betreff: 'b', text: '' }])).toMatchObject({ ok: false, status: 400 });
    expect(stufenPruefen([{ tage: 3, betreff: 'b'.repeat(FOLLOWUP_REGEL.betreffMax + 1), text: 't' }])).toMatchObject({ ok: false, status: 413 });
    expect(stufenPruefen([{ tage: 3, betreff: 'b', text: 't'.repeat(FOLLOWUP_REGEL.textMax + 1) }])).toMatchObject({ ok: false, status: 413 });
    // Am Stichtag wird nichts eingesetzt — ein Platzhalter ginge wörtlich hinaus.
    expect(stufenPruefen([{ tage: 3, betreff: 'b', text: 'Hallo {{vorname}}' }])).toMatchObject({ ok: false, status: 400 });
    expect(stufenPruefen([{ tage: 3, betreff: 'Für [[firma]]', text: 't' }])).toMatchObject({ ok: false, status: 400 });
  });
});

describe('„Keine Antwort“', () => {
  const eigene = ['anna@example.invalid'];
  it('eine eingegangene Mail des Kontakts NACH dem Anlegen zählt — davor, von uns, Abwesenheit und Rundschreiben nicht', () => {
    const seit = '2026-10-05T09:00:00.000Z';
    expect(antwortInKoepfen([kopf({})], eigene, ['erika@example.invalid'], seit)).toBe('antwort');
    expect(antwortInKoepfen([kopf({ von: { email: 'ERIKA@example.invalid' } })], eigene, ['erika@example.invalid'], seit)).toBe('antwort');
    expect(antwortInKoepfen([kopf({ am: '2026-10-04T08:00:00.000Z' })], eigene, ['erika@example.invalid'], seit)).toBeNull();
    expect(antwortInKoepfen([kopf({ labels: ['SENT'] })], eigene, ['erika@example.invalid'], seit)).toBeNull();
    expect(antwortInKoepfen([kopf({ von: { email: 'anna@example.invalid' } })], eigene, ['erika@example.invalid'], seit)).toBeNull();
    expect(antwortInKoepfen([kopf({ automatisch: true, betreff: 'Abwesenheitsnotiz' })], eigene, ['erika@example.invalid'], seit)).toBeNull();
    expect(antwortInKoepfen([kopf({ liste: true })], eigene, ['erika@example.invalid'], seit)).toBeNull();
    expect(antwortInKoepfen([kopf({ von: { email: 'jemand@anders.invalid' } })], eigene, ['erika@example.invalid'], seit)).toBeNull();
    // Antwort von der ZWEITEN Adresse der Akte zählt.
    expect(antwortInKoepfen([kopf({ von: { email: 'e.beispiel@example.invalid' } })], eigene, ['erika@example.invalid', 'e.beispiel@example.invalid'], seit)).toBe('antwort');
  });
  it('ein Rückläufer wird als solcher erkannt', () => {
    expect(antwortInKoepfen([kopf({ von: { email: 'mailer-daemon@example.invalid' }, betreff: 'Undeliverable', ausschnitt: 'erika@example.invalid could not be delivered' })], eigene, ['erika@example.invalid'], '2026-10-05T09:00:00.000Z')).toBe('bounce');
  });
  it('Aktivität „antwort“ bzw. ein Gespräch seit dem Anlegen zählt — eine eigene Mail oder Notiz nicht, Älteres nicht', () => {
    const seit = '2026-10-05T09:00:00.000Z';
    expect(reaktionInAktivitaeten([{ art: 'antwort', am: '2026-10-06T10:00:00.000Z' }], seit)).toBe(true);
    expect(reaktionInAktivitaeten([{ art: 'gespraech', am: '2026-10-06' }], seit)).toBe(true);
    expect(reaktionInAktivitaeten([{ art: 'anruf', ergebnis: 'gespraech', am: '2026-10-06T10:00:00.000Z' }], seit)).toBe(true);
    expect(reaktionInAktivitaeten([{ art: 'anruf', ergebnis: 'mailbox', am: '2026-10-06T10:00:00.000Z' }], seit)).toBe(false);
    expect(reaktionInAktivitaeten([{ art: 'mail', am: '2026-10-06T10:00:00.000Z' }, { art: 'notiz', am: '2026-10-06T10:00:00.000Z' }], seit)).toBe(false);
    expect(reaktionInAktivitaeten([{ art: 'antwort', am: '2026-10-04T10:00:00.000Z' }], seit)).toBe(false);
    // Ereigniszeit geht vor: gestern erfasst, aber „wann“ nach dem Anlegen.
    expect(reaktionInAktivitaeten([{ art: 'antwort', am: '2026-10-07T10:00:00.000Z', wann: '2026-10-04T10:00:00.000Z' }], seit)).toBe(false);
    expect(reaktionInAktivitaeten(undefined, seit)).toBe(false);
  });
});

describe('Der Entscheid am Stichtag', () => {
  const r = regel();
  const s = r.stufen[0];
  it('alles stimmt → senden', () => { expect(stufenEntscheid(r, s, lage())).toEqual({ art: 'senden' }); });
  it('Antwort da → Regel endet als „antwort“; Rückläufer → gestoppt', () => {
    expect(stufenEntscheid(r, s, lage({ antwort: { geprueft: true, art: 'antwort' } }))).toMatchObject({ art: 'ende', zustand: 'antwort', grund: GRUND.antwort });
    expect(stufenEntscheid(r, s, lage({ antwort: { geprueft: true, art: 'bounce' } }))).toMatchObject({ art: 'ende', zustand: 'gestoppt' });
  });
  it('Art. 18 / Werbesperre / Adresse geändert / Kontakt weg → Regel endet, nie eine Karte, nie ein Versand', () => {
    for (const art of ['sperre', 'adresse', 'weg'] as const) expect(stufenEntscheid(r, s, lage({ empfaenger: { ok: false, art, satz: 'x' } }))).toMatchObject({ art: 'ende', zustand: 'gestoppt' });
  });
  it('Antwort-Prüfung nicht möglich → fail-closed: Karte, kein Versand', () => {
    expect(stufenEntscheid(r, s, lage({ antwort: { geprueft: false, satz: 'nicht prüfbar' } }))).toEqual({ art: 'karte', grund: 'nicht prüfbar' });
  });
  it('ohne belegte Freigabe, mit fremdem Freigeber oder ohne Karte → Karte, kein Versand', () => {
    expect(stufenEntscheid(r, s, lage({ freigabeBelegt: false }))).toEqual({ art: 'karte', grund: GRUND.freigabe });
    expect(stufenEntscheid({ ...r, freigabe: { ...r.freigabe, von: 'ben' } }, s, lage())).toEqual({ art: 'karte', grund: GRUND.freigabe });
    expect(stufenEntscheid({ ...r, freigabe: { ...r.freigabe, karte: '' } }, s, lage())).toEqual({ art: 'karte', grund: GRUND.freigabe });
    expect(stufenEntscheid({ ...r, freigabe: undefined as never }, s, lage())).toEqual({ art: 'karte', grund: GRUND.freigabe });
  });
  it('geänderter Text, Betreff, Empfänger oder Postfach → Karte, kein Versand', () => {
    expect(stufenEntscheid(r, { ...s, text: `${s.text} ` }, lage())).toEqual({ art: 'karte', grund: GRUND.text });
    expect(stufenEntscheid(r, { ...s, betreff: 'Anderer Betreff' }, lage())).toEqual({ art: 'karte', grund: GRUND.text });
    expect(stufenEntscheid({ ...r, an: 'jemand@anders.invalid' }, s, lage())).toEqual({ art: 'karte', grund: GRUND.text });
    expect(stufenEntscheid({ ...r, postfach: 'pf-22222222-2222-4222-8222-222222222222' }, s, lage())).toEqual({ art: 'karte', grund: GRUND.text });
  });
  it('Schalter aus (heute oder beim Ja) → Karte statt Versand', () => {
    expect(stufenEntscheid(r, s, lage({ schalterAn: false }))).toEqual({ art: 'karte', grund: GRUND.schalter });
    expect(stufenEntscheid({ ...r, automatik: false }, s, lage())).toEqual({ art: 'karte', grund: GRUND.ohneAutomatik });
  });
  it('Postfach nicht mehr nutzbar → Karte; Person darf nicht mehr → Regel endet', () => {
    expect(stufenEntscheid(r, s, lage({ absender: { ok: false, satz: 'Postfach weg' } }))).toEqual({ art: 'karte', grund: 'Postfach weg' });
    expect(stufenEntscheid(r, s, lage({ personDarf: false }))).toMatchObject({ art: 'ende', zustand: 'gestoppt', grund: GRUND.person });
  });
  it('Not-Aus, außerhalb des Fensters, Tagesgrenze → warten (nichts gesendet, keine Karte)', () => {
    expect(stufenEntscheid(r, s, lage({ angehalten: true })).art).toBe('warten');
    expect(stufenEntscheid(r, s, lage({ wand: '2026-10-08T19:00:00' })).art).toBe('warten');
    expect(stufenEntscheid(r, s, lage({ wand: '2026-10-10T10:00:00' })).art).toBe('warten');
    expect(stufenEntscheid(r, s, lage({ heuteGesendet: FOLLOWUP_REGEL.jeTag })).art).toBe('warten');
    expect(stufenEntscheid(r, s, lage({ heuteGesendet: FOLLOWUP_REGEL.jeTag - 1 })).art).toBe('senden');
  });
  it('Strenge-Reihenfolge: eine Antwort beendet auch dann, wenn der Schalter aus ist; eine Sperre schlägt alles', () => {
    expect(stufenEntscheid(r, s, lage({ schalterAn: false, antwort: { geprueft: true, art: 'antwort' } })).art).toBe('ende');
    expect(stufenEntscheid(r, s, lage({ schalterAn: false, freigabeBelegt: false, empfaenger: { ok: false, art: 'sperre', satz: 'x' } })).art).toBe('ende');
    // Not-Aus macht aus „Karte“ kein „senden“ und aus „senden“ ein „warten“.
    expect(stufenEntscheid(r, s, lage({ angehalten: true, schalterAn: false })).art).toBe('karte');
  });
  it('eine abgebrochene Regel bzw. eine Stufe, die nicht wartet, sendet nie', () => {
    expect(stufenEntscheid({ ...r, zustand: 'abgebrochen' }, s, lage()).art).toBe('warten');
    for (const zustand of ['sendet', 'gesendet', 'karte', 'entfaellt'] as const) expect(stufenEntscheid(r, { ...s, zustand }, lage()).art).toBe('warten');
  });
});

describe('Anzeige, Lage, Fristen', () => {
  it('die Karte sagt unübersehbar, was am Stichtag geschieht, und zeigt den ganzen Text je Stufe', () => {
    expect(automatikSatz(['2026-10-08'], true, true)).toContain('WIRD AM 08.10.2026 AUTOMATISCH GESENDET, wenn bis dahin keine Antwort da ist');
    expect(automatikSatz(['2026-10-08'], false, true)).toContain('ALS KARTE ZUM KLICK');
    expect(automatikSatz(['2026-10-08'], false, true)).not.toContain('AUTOMATISCH GESENDET');
    const r = regel();
    const n = regelNachher({ name: 'Erika Beispiel', adresse: r.an, absender: 'Probe Business', absenderAdresse: 'probe@example.invalid', stufen: r.stufen, automatik: true, nurWerktags: true });
    for (const s of r.stufen) { expect(n).toContain(s.betreff); expect(n).toContain(s.text); }
    expect(n).toContain('08.10.2026');
    expect(n).toContain('12.10.2026');
    expect(n).toContain('Eine Antwort stoppt alle folgenden Stufen');
  });
  it('die Lage trägt Kennungen, Daten, Zustände und den eigenen Betreff — nie Mailtext, nie die Adresse', () => {
    const l = JSON.stringify(regelLage(regel()));
    expect(l).toContain('Kurze Rückfrage');
    expect(l).toContain('c-erika1');
    expect(l).not.toMatch(/passt das Angebot|erika@example\.invalid|abdruck/);
  });
  it('beendete Regeln fallen nach der Nachweisfrist weg, laufende nie', () => {
    const laufend = regel();
    const alt = { ...regel({ id: 'fr-22222222-2222-4222-8222-222222222222' }), zustand: 'fertig' as const, ende: { am: '2026-01-01T10:00:00.000Z', grund: 'x' } };
    const frisch = { ...regel({ id: 'fr-33333333-3333-4333-8333-333333333333' }), zustand: 'antwort' as const, ende: { am: '2026-10-01T10:00:00.000Z', grund: 'x' } };
    const b = { v: 1 as const, regeln: [laufend, alt, frisch] };
    expect(regelnNachFrist(b, '2026-10-10').regeln.map(r => r.id)).toEqual([laufend.id, frisch.id]);
    expect(regelnNachFrist({ v: 1, regeln: [laufend] }, '2030-01-01').regeln).toHaveLength(1);
  });
  it('Konto: Export nennt nur die eigenen Regeln; Löschen nimmt sie ganz heraus, fremde bleiben', () => {
    const b = { v: 1 as const, regeln: [regel(), regel({ id: 'fr-22222222-2222-4222-8222-222222222222', person: 'ben' })], schalter: { an: true, seit: '2026-10-01T10:00:00.000Z', von: 'anna' }, zaehler: { anna: { tag: '2026-10-08', n: 2 } } };
    expect(regelEintraegeVon(b, 'anna').map(e => e.art)).toEqual(['followup-regel', 'schalter']);
    expect(regelEintraegeVon(b, 'ben')).toHaveLength(1);
    const ohne = regelnOhnePerson(b, 'anna');
    expect(ohne.neu.regeln.map(r => r.person)).toEqual(['ben']);
    expect(ohne.neu.schalter).toMatchObject({ an: true, von: '[gelöscht]' });
    expect(ohne.neu.zaehler).toEqual({});
    expect(regelnOhnePerson(b, 'niemand').n).toBe(0);
  });
});

// ─── 22.12.: Anruf-Stufen und Anker „ab dem Versand eines Angebots“ ─────────────────────────────────────────────────────────────────
describe('Anruf-Stufe und Anker (22.12.)', () => {
  it('stufenPruefen: Anruf mit Uhrzeit und Notiz; Betreff immer „Anrufen“; nur Anrufe, Uhrzeit an einer Mail, falsche Uhrzeit, zu lange Notiz, fremde Art → abgelehnt', async () => {
    const { ANRUF_BETREFF } = await import('@/lib/crm/followup-regel');
    const ok = stufenPruefen([{ tage: 3, betreff: 'Rückfrage', text: 'Guten Tag,\n\nkurz nachgefragt.\n\nGruß' }, { tage: 7, art: 'anruf', uhrzeit: '10:30', text: 'Budget klären', betreff: 'egal' }]);
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.stufen[1]).toEqual({ tage: 7, betreff: ANRUF_BETREFF, text: 'Budget klären', art: 'anruf', uhrzeit: '10:30' });
    expect(stufenPruefen([{ tage: 3, art: 'anruf' }])).toMatchObject({ ok: false, status: 400 });
    expect(stufenPruefen([{ tage: 3, betreff: 'B', text: 'T', uhrzeit: '10:00' }])).toMatchObject({ ok: false, status: 400 });
    expect(stufenPruefen([{ tage: 3, betreff: 'B', text: 'T' }, { tage: 5, art: 'anruf', uhrzeit: '25:00' }])).toMatchObject({ ok: false, status: 400 });
    expect(stufenPruefen([{ tage: 3, betreff: 'B', text: 'T' }, { tage: 5, art: 'anruf', text: 'x'.repeat(FOLLOWUP_REGEL.anrufNotizMax + 1) }])).toMatchObject({ ok: false, status: 413 });
    expect(stufenPruefen([{ tage: 3, betreff: 'B', text: 'T', art: 'fax' }])).toMatchObject({ ok: false, status: 400 });
    // Anruf zuerst, Mail danach ist erlaubt (Tage steigen).
    expect(stufenPruefen([{ tage: 2, art: 'anruf' }, { tage: 5, betreff: 'B', text: 'T' }]).ok).toBe(true);
  });
  it('regelBauen: Stichtage ab dem Anker; die Anruf-Stufe trägt Art und Uhrzeit; ohne Anker wie bisher ab heute', () => {
    const stufen = [{ tage: 3, betreff: 'B', text: 'T' }, { tage: 7, betreff: 'Anrufen', text: '', art: 'anruf' as const, uhrzeit: '09:15' }];
    const ohne = regel({ stufen });
    expect(ohne.stufen.map(s => s.faellig)).toEqual([stichtag('2026-10-05', 3, true), stichtag('2026-10-05', 7, true)]);
    expect(ohne.ab).toBeUndefined();
    const mit = regel({ stufen, anker: '2026-10-01', ab: { art: 'angebot', id: 'ang-1', tag: '2026-10-01' } });
    expect(mit.stufen.map(s => s.faellig)).toEqual([stichtag('2026-10-01', 3, true), stichtag('2026-10-01', 7, true)]);
    expect(mit.ab).toEqual({ art: 'angebot', id: 'ang-1', tag: '2026-10-01' });
    expect(mit.stufen[0].art).toBeUndefined();
    expect(mit.stufen[1]).toMatchObject({ art: 'anruf', uhrzeit: '09:15', zustand: 'wartet' });
    expect(regelLage(mit).stufen.map(s => s.art)).toEqual(['mail', 'anruf']);
  });
  it('anrufEntscheid: erinnert nur — endet bei Sperre, Antwort, geschlossenem Angebot, Person ohne Recht; wartet bei Not-Aus; geänderte Adresse hält nicht auf', async () => {
    const { anrufEntscheid } = await import('@/lib/crm/followup-regel');
    const r = regel({ stufen: [{ tage: 3, betreff: 'B', text: 'T' }, { tage: 7, betreff: 'Anrufen', text: '', art: 'anruf' }] });
    const s = r.stufen[1];
    expect(anrufEntscheid(r, s, lage())).toEqual({ art: 'erinnern' });
    // Fehlende Automatik, Schalter aus, Spiegel nicht prüfbar: für eine Erinnerung egal (es geht nichts hinaus).
    expect(anrufEntscheid({ ...r, automatik: false }, s, lage({ schalterAn: false, antwort: { geprueft: false, satz: 'x' } }))).toEqual({ art: 'erinnern' });
    expect(anrufEntscheid(r, s, lage({ empfaenger: { ok: false, art: 'adresse', satz: 'x' } }))).toEqual({ art: 'erinnern' });
    expect(anrufEntscheid(r, s, lage({ empfaenger: { ok: false, art: 'sperre', satz: 'gesperrt' } }))).toMatchObject({ art: 'ende', zustand: 'gestoppt' });
    expect(anrufEntscheid(r, s, lage({ antwort: { geprueft: true, art: 'antwort' } }))).toMatchObject({ art: 'ende', zustand: 'antwort' });
    expect(anrufEntscheid(r, s, lage({ personDarf: false }))).toMatchObject({ art: 'ende' });
    expect(anrufEntscheid(r, s, lage({ angehalten: true }))).toMatchObject({ art: 'warten' });
    const mitAb = { ...r, ab: { art: 'angebot' as const, id: 'ang-1', tag: '2026-10-01' } };
    expect(anrufEntscheid(mitAb, s, lage({ angebotOffen: false }))).toMatchObject({ art: 'ende', grund: GRUND.angebot });
    expect(anrufEntscheid(mitAb, s, lage({ angebotOffen: true }))).toEqual({ art: 'erinnern' });
    // Eine Mail-Stufe ist nie „erinnern“, eine Anruf-Stufe nie „senden“.
    expect(anrufEntscheid(r, r.stufen[0], lage()).art).toBe('warten');
    expect(stufenEntscheid(r, s, lage()).art).toBe('warten');
  });
  it('stufenEntscheid: Regel ab einem Angebot endet, wenn es nicht mehr offen ist (fehlt die Angabe, gilt es als nicht offen)', () => {
    const r = { ...regel(), ab: { art: 'angebot' as const, id: 'ang-1', tag: '2026-10-01' } };
    expect(stufenEntscheid(r, r.stufen[0], lage({ angebotOffen: true }))).toEqual({ art: 'senden' });
    expect(stufenEntscheid(r, r.stufen[0], lage({ angebotOffen: false }))).toMatchObject({ art: 'ende', zustand: 'gestoppt', grund: GRUND.angebot });
    expect(stufenEntscheid(r, r.stufen[0], lage())).toMatchObject({ art: 'ende', grund: GRUND.angebot });
    // Ohne Anker ändert sich nichts.
    expect(stufenEntscheid(regel(), regel().stufen[0], lage())).toEqual({ art: 'senden' });
  });
  it('faelligeStufe überspringt eine erinnerte Anruf-Stufe; vorherigeGesendet zählt sie als erledigt', async () => {
    const { vorherigeGesendet } = await import('@/lib/crm/followup-regel');
    const r = regel({ stufen: [{ tage: 3, betreff: 'Anrufen', text: '', art: 'anruf' }, { tage: 7, betreff: 'B', text: 'T' }] });
    expect(faelligeStufe(r, '2026-12-31')!.nr).toBe(1);
    expect(vorherigeGesendet(r, 2)).toBe(false);
    const erinnert = { ...r, stufen: r.stufen.map(s => (s.nr === 1 ? { ...s, zustand: 'erinnert' as const } : s)) };
    expect(faelligeStufe(erinnert, '2026-12-31')!.nr).toBe(2);
    expect(vorherigeGesendet(erinnert, 2)).toBe(true);
    // Eine Mail-Stufe, die nur „karte“ ist, zählt weiter nicht als gesendet.
    const karte = regel({ stufen: [{ tage: 3, betreff: 'B', text: 'T' }, { tage: 7, betreff: 'B2', text: 'T2' }] });
    expect(vorherigeGesendet({ stufen: karte.stufen.map(s => (s.nr === 1 ? { ...s, zustand: 'karte' as const } : s)) }, 2)).toBe(false);
  });
  it('abAusEingabe und angebotAnker: nur „heute“ oder „angebot:<Kennung>“; Angebot muss zum Kontakt (bzw. seiner Firma) gehören, gestellt sein; Tag = letzter Versand, sonst Stelltag', async () => {
    const { abAusEingabe, angebotAnker } = await import('@/lib/crm/followup-regel');
    expect(abAusEingabe(undefined)).toEqual({ ok: true, angebot: null });
    expect(abAusEingabe('heute')).toEqual({ ok: true, angebot: null });
    expect(abAusEingabe('angebot:ang-123')).toEqual({ ok: true, angebot: 'ang-123' });
    for (const x of ['gestern', 'angebot:', 'angebot:../x', 3]) expect(abAusEingabe(x).ok).toBe(false);
    const tag = (iso: string) => iso.slice(0, 10);
    const k = { id: 'c-erika1', firmaId: 'f-probe' };
    const a = { id: 'ang-1', status: 'gestellt', kontaktId: 'c-erika1', nummer: 'BSP-A-2026-0001', gestelltAm: '2026-10-01T09:00:00.000Z', versendet: [{ am: '2026-10-03T09:00:00.000Z' }, { am: '2026-10-02T09:00:00.000Z' }] };
    expect(angebotAnker(a, k, tag)).toEqual({ ok: true, anker: { art: 'angebot', id: 'ang-1', tag: '2026-10-03', nummer: 'BSP-A-2026-0001' } });
    expect(angebotAnker({ ...a, versendet: undefined }, k, tag)).toMatchObject({ ok: true, anker: { tag: '2026-10-01' } });
    expect(angebotAnker({ ...a, kontaktId: undefined, firmaId: 'f-probe' }, k, tag).ok).toBe(true);
    expect(angebotAnker({ ...a, kontaktId: 'c-anderer' }, k, tag)).toMatchObject({ ok: false, status: 409 });
    expect(angebotAnker({ ...a, kontaktId: undefined, firmaId: 'f-andere' }, k, tag)).toMatchObject({ ok: false, status: 409 });
    for (const status of ['entwurf', 'angenommen', 'abgelehnt', 'abgelaufen', 'ersetzt']) expect(angebotAnker({ ...a, status }, k, tag), status).toMatchObject({ ok: false, status: 409 });
    expect(angebotAnker(undefined, k, tag)).toMatchObject({ ok: false, status: 404 });
    expect(angebotAnker({ ...a, geloeschtAm: '2026-10-04' }, k, tag)).toMatchObject({ ok: false, status: 404 });
    expect(angebotAnker({ ...a, versendet: undefined, gestelltAm: undefined }, k, tag)).toMatchObject({ ok: false, status: 409 });
  });
  it('regelNachher: Anruf-Stufen als Erinnerung („nie automatisch telefoniert“), Mail-Stufen im Kopfsatz, Anker mit Angebotsnummer und Tag', () => {
    const t = regelNachher({
      name: 'Erika Beispiel', adresse: 'erika@example.invalid', absender: 'Probe', absenderAdresse: 'p@example.invalid', automatik: true, nurWerktags: true, ab: { tag: '2026-10-01', nummer: 'BSP-A-2026-0001' },
      stufen: [{ tage: 3, faellig: '2026-10-05', betreff: 'Rückfrage', text: 'Text 1' }, { tage: 7, faellig: '2026-10-08', betreff: 'Anrufen', text: 'Budget', art: 'anruf', uhrzeit: '10:00' }],
    });
    expect(t).toMatch(/^WIRD AM 05\.10\.2026 AUTOMATISCH GESENDET/);
    expect(t).toContain('ANRUF-ERINNERUNG am 08.10.2026 um 10:00 Uhr');
    expect(t).toContain('nie automatisch telefoniert');
    expect(t).toContain('ab dem Versand des Angebots BSP-A-2026-0001 am 01.10.2026');
    expect(t).toContain('Stufe 2 (nach 7 Tagen nach dem Angebot, 08.10.2026, 10:00 Uhr) · ANRUF');
  });
});
