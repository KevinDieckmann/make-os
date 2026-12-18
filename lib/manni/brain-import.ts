// ─── Brain-Übernahme: offene Punkte einer Aufgaben-Notiz aus Obsidian einmal in die Aufgaben von MAKE OS holen (14.12., MANNI_PLAN.md › 14 A5) ──
// Entscheidung des Inhabers 13.12.: „MAKE OS führt“ Aufgaben, Fristen und Entscheidungen; „Obsidian gewinnt“ beim Wissen. Diese Übernahme LIEST
// eine Aufgaben-Notiz (Markdown mit `- [ ]`-Punkten unter `##`-Abschnitten) und schlägt je offenem Punkt eine Aufgabe vor. Die Notiz wird nie
// geschrieben oder abgehakt. Rein (Server und Browser), Wächter tests/manni-brain-import.test.ts.
//
// Form (wie im Vault üblich, aber nichts davon ist Pflicht):
//   ## 🔴 Abschnitt            → Ampel des Abschnitts = Priorität; der Abschnittstitel ist der „Firma“-Wert für die Zuordnung
//   - [ ] **Titel** Text · Wer → Titel = fett gesetzter Teil (sonst der Text bis „ — “), „· Wer“ am Ende = Zuständige(r)
//   - [x] …                    → erledigt, kommt nicht
// Kennung `bn-<schlüssel(Datei|Titel)>`: dieselbe Notiz zweimal übernommen = dieselben Aufgaben, nie doppelt.
// Instanz-neutral: Abschnitt → Business-Space und Wer → Person legt die Person in der Vorschau fest (`Zuordnung` der Cockpit-Übernahme).

import type { Priority } from '@/types/common';
import { COCKPIT_GRENZEN, prioAus, schluessel, type CockpitZeile, type Zuordnung } from './cockpit-import';

export const BRAIN_GRENZEN = { zeichen: 400_000, zeilen: 300 } as const;
/** Wo im Vault die monatlichen Aufgaben-Notizen liegen (Vault-Konvention, nicht Instanz-Inhalt) und wie sie heißen. */
export const BRAIN_AUFGABEN_ORDNER = ['10. Lage', 'Aufgaben'] as const;
export const BRAIN_AUFGABEN_DATEI = /^Aufgaben_(\d{4})-(\d{2})\.md$/;

export interface BrainVorschau {
  quelle: string;
  zeilen: CockpitZeile[];
  uebersprungen: { zeileNr: number; grund: string }[];
  /** Abschnitte (= „Firma“-Werte für die Zuordnung) und Wer-Werte. */
  firmen: string[];
  wers: string[];
  fehler?: string;
}

/** Die jüngste Aufgaben-Notiz aus einer Liste von Dateinamen (nach Jahr-Monat im Namen, nie nach Dateizeit). */
export function juengsteAufgabenNotiz(namen: readonly string[]): string | null {
  return [...namen].filter(n => BRAIN_AUFGABEN_DATEI.test(n)).sort().pop() ?? null;
}

const sauber = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Obsidian-Markup zu Klartext: [[Ziel|Anzeige]] → Anzeige, [[Ziel]] → Ziel, **fett** → fett, `code` → code, Pfeile/🔒 bleiben. */
export function klartext(s: string): string {
  return sauber(s
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(^|\s)_([^_]+)_(?=\s|$)/g, '$1$2')
    .replace(/`([^`]+)`/g, '$1'));
}

/** Datum aus „bis 14.12.“, „bis 14.12.2026“ oder „fällig 01.09.“ — Jahr ohne Angabe aus `jahr`. Nur bei „bis/fällig/Frist“, nie aus Fließtext. */
export function fristAus(text: string, jahr: number): string | undefined {
  const m = /(?:\bbis\b|\bfällig\b|\bfaellig\b|\bFrist\b:?)\s*(?:zum\s+|am\s+)?(\d{1,2})\.(\d{1,2})\.(\d{4})?/i.exec(text);
  if (!m) return undefined;
  const iso = `${m[3] ?? jahr}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const d = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso ? undefined : iso;
}

/** Einen `- [ ]`-Punkt zerlegen: Titel, Wer (letztes „· …“), Rest. */
export function punktZerlegen(roh: string): { titel: string; wer: string; text: string } {
  let rest = roh.trim();
  let wer = '';
  const w = /\s·\s([^·]{1,60})$/.exec(rest);
  // „· Wer“ nur am Ende und nur außerhalb von fettem Text (ein „·“ in **…** ist Aufzählung, kein Wer).
  const fettOffen = (t: string) => ((t.match(/\*\*/g)?.length ?? 0) % 2) === 1;
  if (w && !/\d{2}\./.test(w[1]) && !w[1].includes('**') && !fettOffen(rest.slice(0, w.index)) && w[1].split(/\s+/).length <= 5) {
    wer = klartext(w[1]); rest = rest.slice(0, w.index).trim();
  }
  const fett = /^\*\*(.+?)\*\*/.exec(rest);
  let titel = fett ? fett[1] : rest.split(/\s[—–-]\s/)[0];
  titel = klartext(titel).replace(/[:\s]+$/, '');
  return { titel, wer, text: klartext(rest) };
}

/** Die Vorschau einer Aufgaben-Notiz (rein). `quelle` = Dateiname, `jahr` für Daten ohne Jahr; `person` übernimmt; `bekannt` = Speichernamen. */
export function brainVorschau(markdown: string, quelle: string, jahr: number, zuordnung: Zuordnung, person: string, bekannt: readonly string[]): BrainVorschau {
  const leer: BrainVorschau = { quelle, zeilen: [], uebersprungen: [], firmen: [], wers: [] };
  if (!markdown.trim()) return { ...leer, fehler: 'Die Notiz ist leer.' };
  if (markdown.length > BRAIN_GRENZEN.zeichen) return { ...leer, fehler: 'Die Notiz ist zu groß für eine Übernahme.' };
  const zeilen: CockpitZeile[] = [];
  const uebersprungen: BrainVorschau['uebersprungen'] = [];
  const firmen = new Set<string>(), wers = new Set<string>(), gesehen = new Set<string>();
  let abschnitt = '', prio: Priority = 'medium', imKopf = false;
  const alle = markdown.replace(/^﻿/, '').split('\n');
  for (let i = 0; i < alle.length; i++) {
    const z = alle[i];
    if (i === 0 && z.trim() === '---') { imKopf = true; continue; }
    if (imKopf) { if (z.trim() === '---') imKopf = false; continue; }
    const h = /^#{2,3}\s+(.+)$/.exec(z);
    if (h) { prio = prioAus(h[1]); abschnitt = klartext(h[1].replace(/[🔴🟠🟡🟢⚪️]/gu, '')).slice(0, 80); continue; }
    const p = /^\s*[-*]\s+\[( |x|X)\]\s+(.+)$/.exec(z);
    if (!p) continue;
    if (p[1] !== ' ') continue; // erledigt
    if (zeilen.length >= BRAIN_GRENZEN.zeilen) { uebersprungen.push({ zeileNr: i + 1, grund: `Mehr als ${BRAIN_GRENZEN.zeilen} offene Punkte — Rest nicht übernommen.` }); break; }
    const { titel, wer, text } = punktZerlegen(p[2]);
    if (!titel) { uebersprungen.push({ zeileNr: i + 1, grund: 'Kein Titel erkennbar.' }); continue; }
    const id = `bn-${schluessel(`${quelle}|${titel}`)}`;
    if (gesehen.has(id)) { uebersprungen.push({ zeileNr: i + 1, grund: 'Doppelt in der Notiz.' }); continue; }
    gesehen.add(id);
    if (abschnitt) firmen.add(abschnitt);
    if (wer) wers.add(wer);
    const spaceId = (abschnitt && zuordnung.firma[abschnitt]) || zuordnung.vorgabeSpace;
    const zugeordnet = wer ? zuordnung.wer[wer] : undefined;
    const assignee = zugeordnet && bekannt.includes(zugeordnet) ? zugeordnet : person;
    const dueDate = fristAus(text, jahr);
    const beschreibung = [`Übernommen aus Obsidian: ${quelle}${abschnitt ? ` › ${abschnitt}` : ''}.`, text !== titel ? text : '',
      wer && assignee === person && zugeordnet !== person ? `Wer laut Notiz: ${wer}` : ''].filter(Boolean).join('\n').slice(0, COCKPIT_GRENZEN.beschreibung);
    zeilen.push({ id, zeileNr: i + 1, titel: titel.slice(0, COCKPIT_GRENZEN.titel), beschreibung, status: 'todo', priority: prio,
      ...(dueDate ? { dueDate } : {}), spaceId, assignee, firmaRoh: abschnitt, werRoh: wer });
  }
  if (!zeilen.length && !uebersprungen.length) return { ...leer, fehler: 'Keine offenen Punkte („- [ ] …“) in der Notiz.' };
  return { quelle, zeilen, uebersprungen, firmen: [...firmen], wers: [...wers].sort() };
}
