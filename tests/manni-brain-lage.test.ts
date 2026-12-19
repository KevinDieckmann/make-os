// ─── Wächter: Brain-Grundlage für Manni (19.12.) ─────────────────────────────────────────────────────────────────────────────
// Identität aus `00_MANNI_AGENT` (Rückfall `00_ZOE_AGENT`, nie `00_JARVIS_AGENT`), Code-Kopien im Ordner „55. Code“ bleiben aus dem
// Bestand (nur die zwei Übersichten zählen), die tägliche Lage-Notiz kommt gekapselt als Daten. Erfundener Mini-Vault, eigener Datenordner.
import { describe, it, expect, vi, afterAll } from 'vitest';
import { promises as fs, rmSync } from 'node:fs';
import path from 'node:path';

const { wurzel, vault } = await vi.hoisted(async () => {
  const fsm = await import('node:fs');
  const os = await import('node:os');
  const { default: p } = await import('node:path');
  const wurzel = fsm.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-brain-lage-'));
  const vault = p.join(wurzel, 'Vault', 'Brain');
  Object.assign(process.env, {
    MAKE_OS_DATEN_DIR: p.join(wurzel, 'daten'), MAKE_VAULT_DIR: vault, MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_BRAIN_INDEX: 'aus',
    MAKE_OS_KEY: 'pruef-schluessel-manni-brain-lage', MAKE_OS_KI_VORGABE: 'kompatibel', MAKE_OS_EMBEDDINGS: 'aus',
  });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_API_KEY;
  return { wurzel, vault };
});
afterAll(() => rmSync(wurzel, { recursive: true, force: true }));

import { istCodeKopie, IDENTITAET_NOTIZEN, LAGE_NOTIZ } from '@/lib/manni/vault';

const schreib = async (rel: string, text: string) => {
  const voll = path.join(vault, rel);
  await fs.mkdir(path.dirname(voll), { recursive: true });
  await fs.writeFile(voll, text);
};

describe('Code-Ordner bleibt aus dem Bestand', () => {
  it('istCodeKopie: nur die zwei Übersichten direkt im Ordner zählen', () => {
    expect(istCodeKopie('55. Code', true)).toBe(false);
    expect(istCodeKopie('55. Code/00_Code_Index.md', false)).toBe(false);
    expect(istCodeKopie('55. Code/00_Code_Standards.md', false)).toBe(false);
    expect(istCodeKopie('55. Code/SICHERHEIT_DATENSTRUKTUR.md', false)).toBe(true);
    expect(istCodeKopie('55. Code/lib', true)).toBe(true);
    expect(istCodeKopie('55. Code/lib/00_Code_Index.md', false)).toBe(true);
    expect(istCodeKopie('20. Firma/Notiz.md', false)).toBe(false);
  });
});

describe('Identität und Lage aus dem Vault', () => {
  it('Reihenfolge: Manni zuerst, ZOE als Rückfall, Jarvis nie', () => {
    expect(IDENTITAET_NOTIZEN[0]).toBe('00_MANNI_AGENT');
    expect(IDENTITAET_NOTIZEN).toContain('00_ZOE_AGENT');
    expect(IDENTITAET_NOTIZEN as readonly string[]).not.toContain('00_JARVIS_AGENT');
    expect(LAGE_NOTIZ).toBe('Manni_Lage');
  });

  it('brainAnweisung nimmt 00_MANNI_AGENT, nicht die alte Jarvis-Notiz; Bestand ohne Code-Kopien; Lage gekapselt', async () => {
    await schreib('00. Fundament/00_MANNI_AGENT.md', '# Manni\nRolle: Stabschef dieser Instanz.\n');
    await schreib('00. Fundament/00_JARVIS_AGENT.md', '# Jarvis\nVERALTET-MARKE\n');
    await schreib('00. Fundament/Vertraulichkeitsregeln.md', '# Vertraulichkeit\nNichts Privates nach außen.\n');
    await schreib('10. Lage/Manni_Lage.md', '# Lage\nDrei Angebote offen.\n');
    await schreib('55. Code/00_Code_Index.md', '# Code-Index\n');
    await schreib('55. Code/SICHERHEIT_DATENSTRUKTUR.md', 'CODE-KOPIE-MARKE\n');
    await schreib('55. Code/lib/x.md', 'CODE-KOPIE-MARKE\n');
    const V = await import('@/lib/manni/vault');
    const a = await V.brainAnweisung('');
    expect(a).toContain('00_MANNI_AGENT');
    expect(a).toContain('Stabschef');
    expect(a).not.toContain('VERALTET-MARKE');
    const b = await V.bestand(true);
    const titel = [...b.notizen, ...(b.grosse ?? [])].map(n => n.titel);
    expect(titel).toContain('00_Code_Index');
    expect(titel).not.toContain('SICHERHEIT_DATENSTRUKTUR');
    expect(titel).not.toContain('x');
    const lage = await V.manniLage();
    expect(lage.startsWith('<daten quelle="brain:Manni_Lage"')).toBe(true);
    expect(lage).toContain('Drei Angebote offen');
    expect(lage.trim().endsWith('</daten>')).toBe(true);
  });
});
