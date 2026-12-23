import { describe, it, expect } from 'vitest';
import { gespraechsStufe } from '@/lib/manni/modell-weiche';

const s = (text: string, x: Partial<Parameters<typeof gespraechsStufe>[0]> = {}) => gespraechsStufe({ text, ...x });

describe('Modell-Weiche: nur reine Lesefragen gehen an die schnelle Stufe', () => {
  it('Lesefragen → schnell', () => {
    for (const t of ['Wie steht die Pipeline?', 'Was steht heute an?', 'Wer hat diese Woche geantwortet?', 'Welche Angebote sind offen?', 'Zeig mir die offenen Rechnungen', 'Wie viele Leads haben wir?', 'Termine morgen?'])
      expect(s(t), t).toBe('schnell');
  });
  it('Handeln, Entwerfen, Abwägen → Gesprächsstufe', () => {
    for (const t of ['Schreib Elif eine Mail', 'Was soll ich als Nächstes tun?', 'Warum verlieren wir Deals?', 'Wie würdest du das Angebot formulieren?', 'Leg einen Termin am Dienstag an',
      'Plane meine Woche', 'Bereite die Power Hour vor', 'Was ist deine Empfehlung?', 'Ist das Angebot gut? Prüf es bitte', 'Wie sieht die Liquidität aus, und erstell mir einen Plan'])
      expect(s(t), t).toBe('gespraech');
  });
  it('Anhang, Ablauf, lange Texte, Bereiche mit Entwurf → Gesprächsstufe', () => {
    expect(s('Was steht drin?', { anhang: true })).toBe('gespraech');
    expect(s('Wer ist dran?', { ablauf: true })).toBe('gespraech');
    expect(s('Was ' + 'x '.repeat(100) + '?')).toBe('gespraech');
    expect(s('Wie war das Gespräch?', { bereiche: ['meeting'] })).toBe('gespraech');
    expect(s('Was ist der Stand?', { bereiche: ['liquiplan'] })).toBe('gespraech');
  });
  it('Schalter der Instanz: aus = nie schnell', () => {
    expect(s('Wie steht die Pipeline?', { umgebung: 'aus' })).toBe('gespraech');
    expect(s('Wie steht die Pipeline?', { umgebung: 'AUS ' })).toBe('gespraech');
  });
  it('Aussagen ohne Frage → Gesprächsstufe', () => {
    expect(s('Elif hat zugesagt')).toBe('gespraech');
    expect(s('Gutes Gespräch heute')).toBe('gespraech');
  });
  it('23.12.: Frage mit Handlungssatz dahinter und fehlende Handlungswörter bleiben bei der Gesprächsstufe', () => {
    for (const text of [
      'Welche Follow-up-Regeln laufen gerade? Brich die für die Beispiel GmbH ab.',
      'Welche Rechnungen sind überfällig? Leg mir für jede eine Aufgabe zum Nachhaken an.',
      'Zeig mir den Ausblick und block mir die Power Hour für Dienstag und Donnerstag.',
      'Wer ist der Kontakt von der Messe – übergib ihn an den Vertrieb?',
      'Was hat die Beispiel GmbH gesagt, fass bitte nach?',
    ]) expect(gespraechsStufe({ text }), text).toBe('gespraech');
    expect(gespraechsStufe({ text: 'Wie steht die Pipeline?' })).toBe('schnell');
    expect(gespraechsStufe({ text: 'Was steht heute an?' })).toBe('schnell');
  });
});
