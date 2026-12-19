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
