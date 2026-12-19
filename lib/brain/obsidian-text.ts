// ─── MAKE OS — Verknüpfungen und Stichworte einer Obsidian-Notiz lesen wie Obsidian (rein, 19.12.2026) ─────────────────────────────
// Prüfrunde „Hirn-Visualisierung ↔ Obsidian“ (Auftrag des Inhabers 19.12.): das Netz in Vision Control soll zeigen, was Obsidians Graph zeigt.
// Bis hierher las lib/manni/vault.ts Wikilinks mit EINEM Muster — das zählte Links in Code und Kommentaren mit, brach `[[X\|Anzeige]]` in Tabellen
// (der Rückstrich blieb am Namen) und kannte weder Markdown-Links auf Notizen noch Stichworte im Text. Hier steht NUR Text → Liste (kein Dateizugriff):
//   · `ohneCode`     — Code-Blöcke (``` / ~~~, auch offen bis zum Ende), Inline-Code, %%Kommentare%% und <!-- … --> fallen weg (Obsidian verlinkt dort nicht),
//   · `wikiVerweise` — [[Ziel]], [[Ziel|Anzeige]], [[Ziel#Überschrift]], [[Ziel#^block]], ![[Einbettung]], [[Ziel\|Anzeige]]; [[#Überschrift]] (eigene Notiz) zählt nicht,
//   · `mdVerweise`   — [Text](Pfad.md), [Text](<Pfad mit Leerzeichen.md>), %20 kodiert; Adressen mit Schema (https:, mailto:, obsidian:) und Nicht-Notizen nicht,
//   · `textTags`     — #tag und #verschachtelt/tag im Text (nach Leerzeichen/Zeilenanfang, mindestens ein Zeichen, das keine Ziffer ist — wie Obsidian).
// Die Auflösung „Name → Notiz“ steht in lib/brain/kugel-server.ts (`notizZiele`), weil nur dort die sichtbaren Notizen bekannt sind.

/** Höchstzahl der Verknüpfungen, die je Notiz gelesen werden — weit über dem Deckel der Auslieferung (`NOTIZ_LINKS_MAX`), damit der dort gezählt wird. */
export const VERWEISE_MAX = 2000;

/** Code (Blöcke und Inline) und Kommentare entfernen — Zeilen bleiben erhalten (für spätere Muster mit Zeilenanfang). */
export function ohneCode(text: string): string {
  const zeilen = String(text ?? '').split(/\r?\n/);
  const aus: string[] = [];
  let zaun: string | null = null;
  for (const z of zeilen) {
    // Auch eingerückt (Code-Block in einer Liste) — 19.12., Runde 2.
    const m = z.match(/^\s*(`{3,}|~{3,})/);
    if (zaun) { if (m && m[1][0] === zaun[0] && m[1].length >= zaun.length) zaun = null; aus.push(''); continue; }
    if (m) { zaun = m[1]; aus.push(''); continue; }
    aus.push(z);
  }
  return aus.join('\n')
    .replace(/`[^`\n]*`/g, ' ')
    .replace(/%%[\s\S]*?(?:%%|$)/g, ' ')
    .replace(/<!--[\s\S]*?(?:-->|$)/g, ' ');
}

const einmal = (l: readonly string[]) => Array.from(new Set(l));

/** Ziele der Wikilinks (ohne Anzeige, Überschrift, Block), entdoppelt, in der Reihenfolge des Texts. */
export function wikiVerweise(text: string): string[] {
  const aus: string[] = [];
  for (const m of ohneCode(text).matchAll(/\[\[([^[\]\n]+?)\]\]/g)) {
    const inner = m[1];
    const schnitt = [inner.indexOf('|'), inner.indexOf('#')].filter(i => i >= 0);
    const ziel = (schnitt.length ? inner.slice(0, Math.min(...schnitt)) : inner).replace(/\\+$/, '').trim();
    if (ziel) aus.push(ziel);
    if (aus.length >= VERWEISE_MAX * 2) break;
  }
  return einmal(aus).slice(0, VERWEISE_MAX);
}

/** Ziele der Markdown-Links auf Notizen (`.md`), dekodiert, ohne Sprungmarke — Adressen mit Schema nie. */
export function mdVerweise(text: string): string[] {
  const aus: string[] = [];
  for (const m of ohneCode(text).matchAll(/\[[^\]\n]*\]\(\s*(<[^>\n]+>|[^)\s]+)(?:\s+"[^"\n]*")?\s*\)/g)) {
    let ziel = m[1].replace(/^<|>$/g, '').trim();
    if (!ziel || /^[a-z][a-z0-9+.-]*:/i.test(ziel) || ziel.startsWith('#')) continue;
    ziel = ziel.replace(/[#?].*$/, '');
    try { ziel = decodeURIComponent(ziel); } catch { /* nicht kodiert — so lassen */ }
    if (/\.md$/i.test(ziel)) aus.push(ziel);
    if (aus.length >= VERWEISE_MAX * 2) break;
  }
  return einmal(aus).slice(0, VERWEISE_MAX);
}

/** Stichworte im Text (ohne `#`), entdoppelt — nicht aus Code, Kommentaren, Adressen (`…/seite#anker`) oder reinen Zahlen (`#123`). */
export function textTags(text: string): string[] {
  const aus: string[] = [];
  // Ziele von Markdown-Links zuerst weg (19.12., Runde 2): `[Zum Abschnitt](#ziele)` ist eine Sprungmarke, kein Stichwort.
  for (const m of ohneCode(text).replace(/\]\([^)\n]*\)/g, ']').matchAll(/(?:^|[\s(,;])#([\p{L}\p{N}_/-]+)/gu)) {
    const t = m[1].replace(/\/+$/, '');
    if (t && /[^\d]/.test(t)) aus.push(t);
  }
  return einmal(aus);
}
