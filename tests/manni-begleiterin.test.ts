// ─── Zoe-Begleiterin auf den öffentlichen Seiten (31.10., Website-Anbau): feste Texte, KEINE KI, nichts nach außen ─────────────────────
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { begleiterSaetze, SCHRITTE, vorstellung, type BegleiterOrt } from '@/lib/oeffentlich/manni-begleiterin-texte';

const DATEIEN = ['components/oeffentlich/ManniBegleiterin.tsx', 'lib/oeffentlich/manni-begleiterin-texte.ts', 'components/kontaktformular/Kontaktformular.tsx', 'app/api/anfrage/route.ts', 'lib/kontaktformular/regeln.ts', 'lib/kontaktformular/server.ts'];
const ohneKommentare = (q: string) => q.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('Zoe-Begleiterin', () => {
  it('jeder Schritt hat einen festen Text; der erste Satz sagt, dass Zoe eine KI ist (Art. 50 KI-VO)', () => {
    const k = { marke: 'Probe Marke', gastgeber: 'Petra' };
    for (const ort of Object.keys(SCHRITTE) as BegleiterOrt[]) for (const s of SCHRITTE[ort]) {
      const t = begleiterSaetze(ort, s, k);
      expect(t.length, `${ort}/${s}`).toBeGreaterThan(1);
      expect(t[0]).toBe(vorstellung(k));
      expect(t[0]).toMatch(/KI-Assistenz von Probe Marke/);
    }
  });
  it('ohne Vornamen des Gastgebers in der Wir-Form', () => {
    expect(begleiterSaetze('kontakt', 'formular', { marke: 'M', gastgeber: 'uns' }).join(' ')).toMatch(/Wir lesen jede Nachricht/);
    expect(begleiterSaetze('kontakt', 'formular', { marke: 'M', gastgeber: 'Petra' }).join(' ')).toMatch(/Petra liest jede Nachricht/);
  });
  it('keine Modellaufrufe, kein Abruf aus der Begleiterin, nichts gespeichert', () => {
    for (const d of DATEIEN) {
      const q = ohneKommentare(readFileSync(d, 'utf8'));
      expect(q, d).not.toMatch(/askText|askJson|@\/lib\/anthropic|anthropic|openai|modellSchranke|kiAus/i);
    }
    const komp = ohneKommentare(readFileSync('components/oeffentlich/ManniBegleiterin.tsx', 'utf8'));
    expect(komp).not.toMatch(/fetch\(|localStorage|sessionStorage|XMLHttpRequest|sendBeacon|WebSocket/);
    const texte = ohneKommentare(readFileSync('lib/oeffentlich/manni-begleiterin-texte.ts', 'utf8'));
    expect(texte).not.toMatch(/^import /m);
  });
  it('im Check eingehängt: seit 11.12. als Hilfe der Figur auf der Bühne, mit denselben festen Sätzen', () => {
    expect(readFileSync('components/check/InnovationsCheck.tsx', 'utf8')).toMatch(/begleiterSaetze\('check'/);
  });
  it('der Name der Figur kommt aus der Instanz (ohne Angabe „Zoe“) und steht im ersten Satz', () => {
    expect(vorstellung({ marke: 'M', gastgeber: 'uns' })).toMatch(/^Ich bin Zoe, die KI-Assistenz von M\./);
    expect(vorstellung({ marke: 'M', gastgeber: 'uns', name: 'Probina' })).toMatch(/^Ich bin Probina, die KI-Assistenz von M\./);
  });
  it('die Figur ist reine Anzeige: kein Modell, kein Abruf, nichts gespeichert, kein fester Name', () => {
    for (const d of ['components/oeffentlich/Begleitfigur.tsx', 'lib/oeffentlich/figur-zeichnung.ts']) {
      const q = ohneKommentare(readFileSync(d, 'utf8'));
      expect(q, d).not.toMatch(/askText|askJson|@\/lib\/anthropic|anthropic|openai|modellSchranke|kiAus/i);
      expect(q, d).not.toMatch(/fetch\(|localStorage|sessionStorage|XMLHttpRequest|sendBeacon|WebSocket/);
    }
    // Im Check steht kein Name der Figur fest im Code: er kommt als Angabe `figur.name` herein.
    expect(ohneKommentare(readFileSync('components/check/InnovationsCheck.tsx', 'utf8'))).not.toMatch(/Zoe|Manni/);
  });
});
