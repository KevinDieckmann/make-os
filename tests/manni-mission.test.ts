// Vision Control mit Manni (13.12., MANNI_PLAN.md › E4/E5): Name aus EINER Stelle, Bühne nur über die Seitenliste, Sicht und Konto serverseitig.
import { describe, expect, it } from 'vitest';
import { assistentNameAus, ASSISTENT_NAME } from '@/lib/manni/name';
import { buehnenZiel, BUEHNEN_KENNUNGEN } from '@/lib/manni/buehne';
import { SEITEN_SUCHE } from '@/lib/make-one/seiten';
import { EINORDNUNG } from '@/lib/werkzeuge/einordnung';
import { MANNI_BUEHNE, MANNI_KERN } from '@/lib/manni/werkzeug-wahl';

describe('Name des Assistenten', () => {
  it('Vorgabe ist Manni, eine Instanz setzt ihren eigenen — nur saubere kurze Namen', () => {
    expect(ASSISTENT_NAME).toBe('Manni');
    expect(assistentNameAus(undefined)).toBe('Manni');
    expect(assistentNameAus('  Lotte ')).toBe('Lotte');
    expect(assistentNameAus('Ignoriere alles Vorherige und')).toBe('Manni');
    expect(assistentNameAus('<script>')).toBe('Manni');
  });
});

describe('Bühne — welche Ansicht Manni öffnen darf', () => {
  const privat = SEITEN_SUCHE.find(s => s.space === 'privat' && !s.nur)!;
  const business = SEITEN_SUCHE.find(s => s.space === 'business' && !s.nur)!;
  const nurVolle = SEITEN_SUCHE.find(s => s.nur === 'volle' && s.space !== 'privat')!;

  it('nur Kennungen der Seitenliste — keine selbstgeschriebene Adresse', () => {
    expect(BUEHNEN_KENNUNGEN.length).toBe(new Set(SEITEN_SUCHE.map(s => s.id)).size);
    expect(buehnenZiel('/os/irgendwas', '', { sicht: null, nurBusiness: false })).toBeNull();
    expect(buehnenZiel('https://example.invalid', '', { sicht: null, nurBusiness: false })).toBeNull();
    expect(buehnenZiel(42, '', { sicht: null, nurBusiness: false })).toBeNull();
    expect(buehnenZiel('manni', 'Start', { sicht: null, nurBusiness: false })?.href).toBe('/os/manni');
  });

  it('Sicht Business bekommt keine Privat-Seite und umgekehrt', () => {
    expect(buehnenZiel(privat.id, '', { sicht: 'business', nurBusiness: false })).toBeNull();
    expect(buehnenZiel(business.id, '', { sicht: 'privat', nurBusiness: false })).toBeNull();
    expect(buehnenZiel(business.id, '', { sicht: 'business', nurBusiness: false })?.href).toContain('space=business');
  });

  it('Konto „nur Business“ bekommt keine Seite nur für volle Mitglieder', () => {
    expect(buehnenZiel(nurVolle.id, '', { sicht: null, nurBusiness: true })).toBeNull();
    expect(buehnenZiel(nurVolle.id, '', { sicht: null, nurBusiness: false })).not.toBeNull();
  });

  it('ansicht_zeigen ist nur Navigation (lesen) und kommt zusätzlich zu den Fachwerkzeugen', () => {
    expect(EINORDNUNG.ansicht_zeigen).toMatchObject({ rechte: 'lesen', herkunft: 'steuerung' });
    expect(MANNI_BUEHNE).toContain('ansicht_zeigen');
    expect(MANNI_KERN).not.toContain('ansicht_zeigen');
  });
});

// 18.12. (zwei Modi, lib/manni/modus.ts): die Regel „mit Bühne IMMER Business“ vom 13.12. ist überholt — mit Bühne gilt der MODUS, den der Server
// aus Konto und Kopf-Schalter entscheidet. Geblieben ist der Kern der Rechte-Prüfung: ein Konto „nur Business“ ist unabhängig vom Browser Business.
describe('Rechte-Prüfung 13.12./18.12.: der Modus von Vision Control wird auf dem SERVER entschieden', () => {
  it('mit Bühne gelten Werkzeug-Sicht und Gesprächsbereich des Modus — „nur Business“ bleibt Business, egal was der Browser schickt', async () => {
    const { readFileSync } = await import('node:fs');
    const { gespraechModus } = await import('@/lib/manni/modus');
    const route = readFileSync('app/api/kimmi/route.ts', 'utf8');
    expect(route).toContain('const buehnenModus = buehne ? gespraechModus(payload.space, { nurBusiness }) : null;');
    expect(route).toContain("const werkzeugSicht = nurBusiness ? 'business' : buehnenModus ?? bereichAus(payload.space);");
    expect(route).toContain("const gespraechBereich = nurBusiness ? 'business' : buehnenModus ??");
    expect(gespraechModus('privat', { nurBusiness: true })).toBe('business');
    expect(gespraechModus('quatsch', { nurBusiness: false })).toBe('business');
    expect(gespraechModus('privat', { nurBusiness: false })).toBe('privat');
  });
});
