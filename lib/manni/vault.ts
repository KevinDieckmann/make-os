// ─── MAKE OS — Das Gehirn: der Obsidian-Vault der Instanz ───────────────────
// 24.09.: „Obsidian soll Nummer eins Wissensbank sein."
//
// Nummer eins ist das kuratierte Brain im Obsidian-Vault der Instanz
// (MAKE_VAULT_DIR; am Mac ohne Variable der gewohnte Ort). Dessen eigene
// Regeln stehen in AGENTS.md und 00. Fundament/Vertraulichkeits-
// regeln.md — diese Datei setzt sie um, wie sie die Cowork-Sitzung vom 06.09.
// schon einmal gebaut hatte (lib/store/vault.ts in der alten Kopie):
//   • LESEN nur das Brain, ohne 99. Archiv (früher _Archiv), _Vorlagen, Kopien und Exporte —
//     und ohne das, was in Obsidian selbst ausgeblendet ist
//     (.obsidian/app.json › userIgnoreFilters) — und ohne die eigenen Ordner der
//     anderen Personen des Haushalts (`istPrivat`, Ordner-Regel aus den Konten).
//   • SEHEN nach `scope` (AGENTS.md §3), EINE Stelle `darfSehen` (09.10.: Personen aus den Konten, nie feste Namen):
//     `privat` nur für die Eigentümerin/den Eigentümer (`owner`, ohne Angabe: der Haupt-Inhaber) — seit 29.09.
//     SYMMETRISCH, auch Inhaber sehen fremde private Notizen nie (Paket D-B #92) · sonst volle Mitglieder des Haushalts
//     der Inhaber alles · andere nur familie/oeffentlich · Agenten/Systemläufe nie `privat` (ohne Person: Sicht des Haushalts).
//   • SCHREIBEN (AGENTS.md §4.2): anhängen nur an Offene_Fragen_Brain,
//     Taskmanagement_Brain, Zoe_Log; neu anlegen nur Protokolle.
//     Überschreiben oder Löschen gibt es nicht.
// Zweite Quelle, nachrangig: die MAKE-OS-Doku im iCloud-Vault (Weg, Bau, Plan).
//
// Bewusst keine Vektor-Datenbank: bei einigen hundert Notizen schlägt
// Volltextsuche mit gutem Ranking jede RAG-Maschinerie — weniger Teile,
// nichts zu indexieren, immer aktuell.

import { readdir, readFile, lstat, appendFile, writeFile, mkdir, access, open } from 'node:fs/promises';
import { join, basename, relative, sep, dirname } from 'node:path';
import { homedir } from 'node:os';
import { existsSync, readdirSync } from 'node:fs';
import { KERN_EINHEITEN, BEREICH_JE_EINHEIT } from '@/lib/einheiten';
import { createHash } from 'node:crypto';
import { notizAnzeigeTitel } from '@/lib/brain/notiz-titel';
import { wikiVerweise, mdVerweise, textTags } from '@/lib/brain/obsidian-text';
import { ladeKonten } from '@/lib/zugang/konten';
import { hauptInhaber, kontenImHaushaltDerInhaber, type InhaberStand } from '@/lib/zugang/inhaber';
import { kontoSichtAus } from '@/lib/zugang/konto-sicht';

const HEIM = homedir();
const ausHeim = (p: string) => p.replace(/^~(?=$|\/)/, HEIM);

/**
 * Das Brain — Nummer eins. Ohne MAKE_VAULT_DIR: am Mac zuerst der neue Ort außerhalb von iCloud (`~/Vaults/MAKE`,
 * VAULT_UMZUG_ANLEITUNG.md, 29.09.), sonst der alte auf dem Schreibtisch. Nur gelesen — schreiben darf die App dort nie
 * (lib/brain/vault-ziel.ts).
 */
const MAC_VAULT_NEU = join(HEIM, 'Vaults', 'MAKE', 'Make.Claude');
export const BRAIN = process.env.MAKE_VAULT_DIR?.trim() ? ausHeim(process.env.MAKE_VAULT_DIR.trim()) : existsSync(MAC_VAULT_NEU) ? MAC_VAULT_NEU : join(HEIM, 'Desktop', 'MAKE', 'Make.Claude');
/**
 * Die Doku der Software (Obsidian-Ordner mit Karte, Entscheidungen und den Selbstbild-Notizen von Manni). Ort aus
 * `MAKE_OS_DOKU_WURZEL` (Pfad; „aus“ = keine Doku-Wurzel, so in Tests und Demo). Ohne Variable am Mac: der erste Ordner
 * „MAKE OS“ auf oberster Ebene eines Ordners im iCloud Drive — 09.10.: kein privater Ordnername mehr im Code. Auf dem Server
 * gibt es den Ort nicht (keine Doku-Wurzel).
 */
function dokuWurzel(): string | null {
  const v = process.env.MAKE_OS_DOKU_WURZEL?.trim();
  if (v === 'aus') return null;
  if (v) return ausHeim(v);
  const drive = join(HEIM, 'Library/Mobile Documents/com~apple~CloudDocs');
  try {
    for (const n of readdirSync(drive).sort()) { const p = join(drive, n, 'MAKE OS'); if (existsSync(p)) return p; }
  } catch { /* kein iCloud Drive (Server, Linux) */ }
  return null;
}
const DOKU = dokuWurzel();
/** Gibt es eine Doku-Wurzel (iCloud „MAKE OS“ bzw. MAKE_OS_DOKU_WURZEL)? Ohne sie hat das Selbstbild keinen Ort (Server, Demo). */
export const dokuWurzelEingerichtet = (): boolean => DOKU !== null;

export interface Wurzel {
  id: string; name: string;
  /** Wo gelesen wird. */
  pfad: string;
  /** Der Obsidian-Vault (Ordner mit .obsidian) — Basis für Kennungen und „In Obsidian öffnen". */
  vault: string;
  /** Name des Vaults in Obsidian (= Ordnername). */
  obsidian: string;
}

/** Reihenfolge = Rang: bei inhaltsgleichen Notizen gewinnt die erste Wurzel. */
export const WURZELN: Wurzel[] = [
  { id: 'make', name: 'Obsidian · MAKE Brain', pfad: BRAIN, vault: dirname(BRAIN), obsidian: basename(dirname(BRAIN)) },
  // Tests und Proben mit eigenem Vault (MAKE_OS_DOKU_WURZEL=aus) lesen die Doku nicht mit (27.09.).
  ...(DOKU ? [{ id: 'makeos', name: 'MAKE OS · Doku', pfad: DOKU, vault: DOKU, obsidian: basename(DOKU) }] : []),
];

/** Technischer Ballast — nichts davon ist Wissen. */
const TECHNIK = new Set(['node_modules', '.git', '.next', '_build', 'dist', '.obsidian', '.claude', 'build', 'scripts']);
/** Aus AGENTS.md §5: Archiv, Vorlagen, Kopien und Exporte sind keine Quellen. */
// _inbox (27.09.): Vorschläge von Manni sind kein Wissen, bis jemand sie annimmt (lib/brain/inbox.ts).
// _App (29.09.): der generierte Spiegel der App (lib/brain/app-spiegel.ts) — gesucht wird er über `app_chunks`
// (lib/brain/app-index.ts, mit Haushalts-Sicht); im Vault-Index stünde er doppelt.
// 99. Archiv (03.12., Ordnerstruktur v4): das frühere _Archiv — keine Quelle. `_Archiv` bleibt für noch nicht umgebaute Vaults.
const AUSGESCHLOSSEN = ['99. Archiv', '_Archiv', '_Vorlagen', '_to_delete', '_inbox', '_App', 'MakeOS-Blueprint', 'OneDrive_Export', 'KEMA_Brain Kopie'];
export const istAusgeschlossen = (name: string) => TECHNIK.has(name) || AUSGESCHLOSSEN.some(a => name.startsWith(a));
/**
 * Ordner mit Code-Kopien (19.12.): rund 350 Dateien ohne Frontmatter, verwässern Suche und Antworten. Aus dem Ordner zählen nur die
 * Übersichten in `CODE_ERLAUBT` (direkt darin); alles andere bleibt draußen.
 */
export const CODE_ORDNER = '55. Code';
export const CODE_ERLAUBT = new Set(['00_Code_Index.md', '00_Code_Standards.md']);
/** `rel` = Pfad relativ zur Vault-Wurzel (mit `/`). Wahr, wenn die Datei/der Unterordner im Code-Ordner liegt und nicht erlaubt ist. */
export const istCodeKopie = (rel: string, istOrdner: boolean): boolean => {
  const teile = rel.split('/').filter(Boolean);
  const i = teile.indexOf(CODE_ORDNER);
  if (i < 0) return false;
  const rest = teile.slice(i + 1);
  if (rest.length === 0) return false;              // der Ordner selbst — betreten, um die Übersichten zu finden
  if (istOrdner) return true;                       // Unterordner: Code-Kopien
  return !(rest.length === 1 && CODE_ERLAUBT.has(rest[0]));
};

// ── Personen der Instanz (09.10., Plattform-Regel „nichts Persönliches fest einbauen“) ─────────────────────────────
// Wer im Vault was sieht, hängt an den KONTEN der Instanz — nie an festen Namen. EINE Stelle für Sicht und Ordner-Regel:
//   • Eigentümer des Vaults = der Haupt-Inhaber (lib/zugang/inhaber.ts `hauptInhaber`): Rückfall für Notizen ohne `owner`.
//   • Haushalt = die vollen Mitglieder des Haushalts der Inhaber (Konten im Haushalt, ohne „nur Business“ — wie die privaten
//     Finanzen und der Nordstern); der Haupt-Inhaber gehört immer dazu.
// Altbestand bleibt gültig: `owner`, `gilt_fuer` und `privat-<x>` tragen Speichernamen (Kennungen) — nichts wird umgeschrieben.

const SPEICHERNAME = /^[a-z0-9-]{1,40}$/;
/** Ist das ein gültiger Speichername (Kennung eines Kontos)? */
export const istSpeichername = (p: unknown): p is string => typeof p === 'string' && SPEICHERNAME.test(p);

/** Was die Vault-Sicht aus den Konten braucht — rein, aus `vaultPersonenAus`. */
export interface VaultPersonen {
  /** Speichername des Haupt-Inhabers (Eigentümer des Vaults) — oder null ohne Konten. */
  eigentuemer: string | null;
  /** Speichernamen der vollen Haushaltsmitglieder (Haupt-Inhaber zuerst, dann Reihenfolge der Konten). */
  haushalt: string[];
  /** Anzeigename (Vorname aus dem Konto) je Speichername des Haushalts. */
  namen: Record<string, string>;
}

const vorname = (roh: unknown): string => String(roh ?? '').replace(/[\u0000-\u001f<>{}`]/g, ' ').trim().split(/\s+/)[0]?.slice(0, 40) ?? '';

/** Die Personen der Vault-Sicht aus einem Konten-Stand (rein). */
export function vaultPersonenAus(st: InhaberStand): VaultPersonen {
  const haupt = hauptInhaber(st);
  // „nur Business“ über die EINE Konto-Sicht (09.10., E4, lib/zugang/konto-sicht.ts).
  const voll = kontenImHaushaltDerInhaber(st).filter(k => k.speicher === haupt?.speicher || !kontoSichtAus(st, k.speicher).nurBusiness);
  const reihe = haupt ? [haupt, ...voll.filter(k => k.speicher !== haupt.speicher)] : voll;
  return {
    eigentuemer: haupt?.speicher ?? null,
    haushalt: reihe.map(k => k.speicher),
    namen: Object.fromEntries(reihe.map(k => [k.speicher, vorname(k.name) || k.speicher])),
  };
}

/** Die Personen der Vault-Sicht aus den Konten der Instanz. Unlesbare Konten werfen (fail-closed — nie „alle“). */
export async function vaultPersonen(): Promise<VaultPersonen> {
  return vaultPersonenAus(await ladeKonten());
}

/**
 * Ordner, die gar nicht erst geöffnet werden (06.09.: die eigenen Ordner der zweiten Person bleiben draußen — Ausschluss, nicht
 * Erlaubnis; nur das gemeinsame Brain kommt herein). Seit 09.10. aus den Konten: ein Ordner, der eine ANDERE Person des
 * Haushalts nennt (Speichername oder Vorname), ist ihrer — außer er nennt sie zusammen mit dem Eigentümer des Vaults in der
 * Form „<andere> & <Eigentümer>“ bzw. „<andere>_<Eigentümer>_Brain“ (dieselben zwei Muster wie bisher). Namen ab vier Zeichen
 * gelten als Wortteil (wie bisher), kürzere nur als ganzes Wort (sonst fiele „Projekte“ unter „jo“).
 */
export interface OrdnerRegel { eigentuemer: string[]; andere: string[] }

const marke = (t: string) => t.toLowerCase().normalize('NFC');
const ALS_MARKE = /^[a-z0-9äöüß][a-z0-9äöüß-]+$/;
const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Die Ordner-Regel aus den Personen (rein). Ohne Eigentümer: keine Regel. */
export function ordnerRegel(p: VaultPersonen): OrdnerRegel {
  const marken = (sp: string) => Array.from(new Set([marke(sp), marke(p.namen[sp] ?? '')].filter(m => ALS_MARKE.test(m))));
  if (!p.eigentuemer) return { eigentuemer: [], andere: [] };
  const eigen = marken(p.eigentuemer);
  return { eigentuemer: eigen, andere: Array.from(new Set(p.haushalt.filter(sp => sp !== p.eigentuemer).flatMap(marken))).filter(m => !eigen.includes(m)) };
}

const nennt = (klein: string, m: string) => (m.length >= 4 ? klein.includes(m) : new RegExp(`(^|[^a-z0-9äöüß])${esc(m)}([^a-z0-9äöüß]|$)`).test(klein));

/** Gehört der Ordner (bzw. die Datei) einer anderen Person des Haushalts? Dann wird er nicht geöffnet. Rein. */
export function istPrivat(segment: string, regel: OrdnerRegel): boolean {
  const klein = marke(segment);
  return regel.andere.some(a => {
    if (!nennt(klein, a)) return false;
    const roh = segment.normalize('NFC');
    const gemeinsam = regel.eigentuemer.some(e => new RegExp(`${esc(a)}[_\\s]*(&|und)?[_\\s]*${esc(e)}[_\\s]*brain`, 'i').test(roh)
      || new RegExp(`${esc(a)}\\s*(&|und)\\s*${esc(e)}`, 'i').test(roh));
    return !gemeinsam;
  });
}

// ── Kopf einer Notiz ────────────────────────────────────────────────────────

export interface Kopf {
  typ?: string; scope?: string; owner?: string; stand?: string; tags: string[];
  /** Stichworte über `KOPF_TAGS_MAX` (19.12.: nie still gekürzt — gezählt). Fehlt, wenn alle in `tags` stehen. */
  tagsMehr?: number;
  /** alle Felder roh (Regeln, Vorschläge, Provenienz — 27.09.) */ felder: Record<string, string | string[]>;
}

/** Höchstzahl der Stichworte aus dem Kopf (bis 19.12. still 12; darüber werden sie gezählt, `Kopf.tagsMehr`). */
export const KOPF_TAGS_MAX = 200;

/** Eine Inline-Liste `a, "b, c", 'd'` an Kommas AUSSERHALB von Anführungszeichen teilen (19.12.: `aliases: ["Berlin, Mitte", X]`). */
function inlineListe(innen: string): string[] {
  const aus: string[] = [];
  let teil = '', zitat: string | null = null;
  for (const z of innen) {
    if (zitat) { if (z === zitat) zitat = null; teil += z; continue; }
    if ((z === '"' || z === "'") && !teil.trim()) { zitat = z; teil += z; continue; }
    if (z === ',') { aus.push(teil); teil = ''; continue; }
    teil += z;
  }
  aus.push(teil);
  return aus;
}

/** Warnungen des Kopf-Parsers (29.09.): was er nicht versteht, wird abgelehnt — nie still falsch gelesen. */
export interface KopfWarnung { feld: string; grund: string }

/**
 * YAML-Kopf, die Untermenge „key: value", „key: [a, b]" und (seit 29.09., Paket D-B #100) mehrzeilige Listen
 * („key:" + Zeilen „  - a") — ohne Zusatzpaket. Anderes Verschachteltes (eingerückte Schlüssel, Blocktext mit | oder >)
 * wird NICHT geraten: das Feld fällt weg und steht in `warnungen`.
 */
export function leseKopf(text: string): { kopf: Kopf; rumpf: string; warnungen?: KopfWarnung[] } {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { kopf: { tags: [], felder: {} }, rumpf: text };
  const roh: Record<string, string | string[]> = {};
  const warnungen: KopfWarnung[] = [];
  const zeilen = m[1].split(/\r?\n/);
  for (let i = 0; i < zeilen.length; i++) {
    const kv = zeilen[i].match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (!kv) continue;
    const wert = kv[2].trim();
    if (wert === '' || wert === '|' || wert === '>' || wert === '|-' || wert === '>-') {
      // Eingerückte Folgezeilen einsammeln.
      const folge: string[] = [];
      while (i + 1 < zeilen.length && /^\s+\S/.test(zeilen[i + 1])) folge.push(zeilen[++i]);
      if (!folge.length) { roh[kv[1]] = ''; continue; }
      if (wert === '' && folge.every(z => /^\s+-\s+/.test(z))) {
        roh[kv[1]] = folge.map(z => z.replace(/^\s+-\s+/, '').trim().replace(/^["'#]|["']$/g, '')).filter(Boolean);
        continue;
      }
      warnungen.push({ feld: kv[1], grund: wert ? 'Blocktext (| oder >) wird nicht gelesen' : 'verschachtelter Wert wird nicht gelesen' });
      continue;
    }
    roh[kv[1]] = wert.startsWith('[') && wert.endsWith(']')
      ? inlineListe(wert.slice(1, -1)).map(s => s.trim().replace(/^["'#]|["']$/g, '')).filter(Boolean)
      : wert.replace(/^["']|["']$/g, '');
  }
  const s = (k: string) => (typeof roh[k] === 'string' ? (roh[k] as string) : undefined);
  const tags = Array.isArray(roh.tags) ? roh.tags : s('tags') ? s('tags')!.split(/[,\s]+/).filter(Boolean) : [];
  const mehr = Math.max(0, tags.length - KOPF_TAGS_MAX);
  return { kopf: { typ: s('type'), scope: s('scope')?.toLowerCase(), owner: s('owner')?.toLowerCase(), stand: s('stand'), tags: tags.slice(0, KOPF_TAGS_MAX), ...(mehr ? { tagsMehr: mehr } : {}), felder: roh }, rumpf: text.slice(m[0].length), ...(warnungen.length ? { warnungen } : {}) };
}

/** Höchstzahl der Aliasse je Notiz (darüber gezählt — die Auflösung nimmt die ersten). */
export const ALIASSE_MAX = 50;

/**
 * Aliasse wie Obsidian (19.12.): `aliases:` (Liste, mehrzeilige Liste oder EIN Wert) bzw. das ältere `alias:` — `[[Alias]]` zeigt dann auf die Notiz
 * (aufgelöst in lib/brain/kugel-server.ts `notizZiele`, ein gleichnamiger Dateiname gewinnt). Ein einzelner Wert ist EIN Alias (nicht an Kommas geteilt). Rein.
 */
export function aliasseAus(felder: Record<string, string | string[]>): string[] {
  const roh = [felder.aliases, felder.alias].flatMap(v => (Array.isArray(v) ? v : typeof v === 'string' && v.trim() ? [v] : []));
  const aus = new Map<string, string>();
  for (const a of roh) {
    const t = a.normalize('NFC').replace(/^\[\[|\]\]$/g, '').trim();
    if (t && t.length <= 200 && !aus.has(t.toLowerCase())) aus.set(t.toLowerCase(), t);
    if (aus.size >= ALIASSE_MAX) break;
  }
  return [...aus.values()];
}

/** Der gültige Stand: erster „## 🔴 UPDATE"-Block bis zur nächsten ##-Überschrift. */
export function obersterBlock(rumpf: string): string {
  const z = rumpf.split(/\r?\n/);
  const start = z.findIndex(l => /^##\s+🔴/.test(l));
  if (start < 0) return '';
  let ende = z.length;
  for (let i = start + 1; i < z.length; i++) if (/^##\s/.test(z[i])) { ende = i; break; }
  return z.slice(start, ende).join('\n').trim();
}

// ── Wer darf was sehen (AGENTS.md §3, Vertraulichkeitsregeln §1 und §4) ─────
// EINE Stelle. Die Sicht kommt roh herein (`Sicht`: Person + ob ein Agent/Hintergrundlauf fragt) und wird VOR jeder Prüfung
// aus den Konten aufgelöst (`sichtAus`/`sichtAufloesen` → `VaultSicht`); `darfSehen` selbst ist rein und nimmt nur die
// aufgelöste Sicht — so kann kein Lesepfad die Konten „vergessen“. Gilt vor dem Ranking (Suche, Index, Kugel, Regeln, Inbox).

/** Wer fragt: Speichername der Person; `agent` = Hintergrundlauf/Agent (sieht nie `privat`). */
export interface Sicht { person: string; agent?: boolean }
/** Aus den Konten aufgelöst: gehört die Person zum Haushalt (bzw. Systemlauf ohne Person), wem gehört der Vault. */
export interface VaultSicht extends Sicht { haushalt: boolean; eigentuemer: string | null }
/** Ohne Person (Hintergrundlauf eines Agenten): Sicht des Haushalts — `intern` ja, nie Privates. */
export const AGENT: Sicht = { person: '', agent: true };

/** Schon aufgelöst? */
export const istAufgeloest = (s: Sicht | VaultSicht): s is VaultSicht => typeof (s as VaultSicht).haushalt === 'boolean' && 'eigentuemer' in s;

/**
 * Die Sicht aus den Personen der Instanz auflösen (rein). Ein Speichername → Haushalt nach den Konten; ohne Person (`''`)
 * mit `agent` = Systemlauf (`AGENT`) → Sicht des Haushalts; eine ungültige Angabe → keine Person, kein Haushalt (fail-closed).
 */
export function sichtAus(s: Sicht, p: VaultPersonen): VaultSicht {
  const gueltig = istSpeichername(s.person);
  const person = gueltig ? s.person : '';
  const haushalt = gueltig ? p.haushalt.includes(person) : !!s.agent && s.person === '';
  return { person, ...(s.agent ? { agent: true } : {}), haushalt, eigentuemer: p.eigentuemer };
}

/** Wie `sichtAus`, lädt die Konten selbst (eine schon aufgelöste Sicht bleibt, wie sie ist). */
export async function sichtAufloesen(s: Sicht | VaultSicht): Promise<VaultSicht> {
  return istAufgeloest(s) ? s : sichtAus(s, await vaultPersonen());
}

/** Darf diese (aufgelöste) Sicht die Notiz sehen? Rein. */
export function darfSehen(n: { scope?: string; owner?: string }, s: VaultSicht): boolean {
  const scope = n.scope || 'intern';           // ohne Kennzeichnung mindestens intern
  if (s.agent && scope === 'privat') return false;
  // Symmetrisch (29.09., #92): Privates sieht NUR, wem es gehört — auch kein Inhaber fremdes. Ohne owner: der Vault-Eigentümer.
  if (scope === 'privat') return !!s.person && (n.owner || s.eigentuemer) === s.person;
  if (s.haushalt) return true;
  return scope === 'familie' || scope === 'oeffentlich';
}

/**
 * Bereiche der Ordnerstruktur v4 (03.12.2026, 00. Fundament/Brain_Entwicklung/Brain_Zielbild_v4_2026-12-03.md): die Nummer
 * vorn am obersten Ordner bestimmt den Bereich — nie der Firmenname (09.10.). 20/30/40 (Gesellschaft, Mandate, Holding) = Business.
 */
const BEREICH_JE_NUMMER: Readonly<Record<string, string>> = {
  '00': 'Fundament', '10': 'Lage', '20': 'Business', '30': 'Business', '40': 'Business', '50': 'MAKE OS',
  '60': 'Wissen', '70': 'Netzwerk', '80': 'Privat', '90': 'Protokolle', '95': 'Quellen',
};
/** Alle Bereiche, die `bereichVon` liefern kann — für Filter und die Suche im Brain-Chat. */
export const BRAIN_BEREICHE = ['Fundament', 'Lage', 'Business', 'MAKE OS', 'Wissen', 'Netzwerk', 'Privat', 'Protokolle', 'Quellen', 'Sonstiges'] as const;

/** Grober Bereich aus dem Ordner — für Filter und Anzeige. */
export function bereichVon(id: string): string {
  if (id.startsWith('makeos/')) return 'MAKE OS';
  const teil = id.split('/')[2] ?? '';
  const nr = teil.match(/^(\d{2})\.\s/)?.[1];
  if (nr && BEREICH_JE_NUMMER[nr]) return BEREICH_JE_NUMMER[nr];
  // Ältere Ordnerstruktur (bis 03.12.: 01. …, 02. MAKE Brain privat, 03. Protokolle, 04. Quellen) — so liest ein Vault, der
  // noch nicht umgebaut ist (Server-Spiegel), weiter richtig.
  // Ordner, die eine Business-Gesellschaft der Instanz nennen (Namen aus lib/einheiten.ts — 09.10.: kein Firmenname im Code).
  if (KERN_EINHEITEN.some(e => BEREICH_JE_EINHEIT[e.id] === 'business' && teil.toLocaleLowerCase('de-DE').includes(e.label.toLocaleLowerCase('de-DE')))) return 'Business';
  if (/privat/i.test(teil)) return 'Privat';
  if (/Protokolle/i.test(teil)) return 'Protokolle';
  if (/Quellen/i.test(teil)) return 'Quellen';
  return 'Sonstiges';
}

// ── Bestand ─────────────────────────────────────────────────────────────────

export interface Notiz {
  /** Eindeutig über alle Wurzeln, relativ zum Obsidian-Vault: „make/Make.Claude/01. …/X.md". */
  id: string;
  wurzel: string;
  pfad: string;
  /** Dateiname ohne `.md` — Schlüssel für [[Wikilinks]] (wie Obsidian). */
  titel: string;
  /** Anzeigename (Abnahme 15.10. C19): `title:` aus dem Kopf, sonst erste Überschrift, sonst der Dateiname lesbar — lib/brain/notiz-titel.ts. */
  anzeige: string;
  groesse: number;
  geaendert: string;
  bereich: string;
  typ?: string; scope?: string; owner?: string; stand?: string;
  /** Aus dem YAML-Kopf. */
  stichworte: string[];
  /** Die Überschriften — sagen, worum es geht, ohne den Text zu laden. */
  ueberschriften: string[];
  /** [[Wikilinks]] als Nachbarschaft (19.12.: wie Obsidian — ohne Code/Kommentare, `[[X\|Anzeige]]` in Tabellen; lib/brain/obsidian-text.ts). */
  verweise: string[];
  /** Markdown-Links auf Notizen (`[Text](Pfad.md)`), Pfad wie geschrieben (relativ zur Notiz oder zum Vault) — 19.12., optional. */
  mdVerweise?: string[];
  /** Stichworte aus dem Text (`#tag`), zusätzlich zu denen im Kopf (`stichworte`) — 19.12., optional. */
  textTags?: string[];
  /** Stichworte des Kopfs über `KOPF_TAGS_MAX` (gezählt, nicht still weg) — 19.12., optional. */
  tagsMehr?: number;
  /** Aliasse aus dem Kopf (`aliases:`/`alias:`, `aliasseAus`) — 19.12., optional. */
  aliase?: string[];
  /**
   * Große Notiz (über `NOTIZ_GROSS_AB` Byte, 19.12.): Kopf und Stichworte gelesen, Verknüpfungen NICHT ausgewertet (`verweise` leer) — der Graph zeigt
   * sie als Knoten mit Hinweis. Steht nur in `Bestand.grosse`, nie in `Bestand.notizen` (Suche, Index und Regeln lesen sie wie bisher nicht).
   */
  gross?: true;
}

export interface Bestand {
  notizen: Notiz[]; gelesen: number; dubletten: number; privatUebersprungen: number; dauerMs: number;
  /**
   * Große Notizen (19.12.; bis dahin still übersprungen) — nur für den Graph (lib/brain/kugel-server.ts). Optional, damit ältere Leser/Tests gleich bleiben.
   */
  grosse?: Notiz[];
  /** Große Notizen, die nicht sicher gelesen werden konnten (über `NOTIZ_GROSS_MAX` oder Kopf nicht geschlossen) — gezählt, nie still weg. */
  grossUngelesen?: number;
}

/** Ab dieser Größe (Byte) gilt eine Notiz als groß: Kopf ja, Verknüpfungen nein (seit 24.09. die Grenze, über der sie übersprungen wurde). */
export const NOTIZ_GROSS_AB = 400_000;
/** Über dieser Größe wird eine Notiz gar nicht gelesen (gezählt in `grossUngelesen`). */
export const NOTIZ_GROSS_MAX = 32 * 1024 * 1024;
/** So viele Zeichen vom Anfang einer großen Notiz gelten als Kopf (YAML + Titel). */
const GROSS_KOPF_ZEICHEN = 256 * 1024;
const GROSS_STUECK = 1 << 20;
const GROSS_TAGS_MAX = 2000;

/**
 * Eine große Notiz lesen, ohne sie ganz zu halten (19.12.): der Anfang (≤ `GROSS_KOPF_ZEICHEN`) für Kopf, Titel und Aliasse; die Stichworte im Text über den
 * GANZEN Rumpf in Stücken an Zeilengrenzen (`textTags` je Stück) — damit ein `#gesundheit` tief im Text die Notiz auch hier aus dem Graph hält (Art. 9).
 * Code-Blöcke über eine Stückgrenze hinweg werden dabei nicht erkannt (eher ein Stichwort zu viel als eines zu wenig). `null` = nicht sicher lesbar:
 * über `NOTIZ_GROSS_MAX` oder ein Kopf (`---`), der im Anfang nicht schließt — dann ist die Sicht (`scope`/`owner`) unbekannt.
 */
async function grosseNotizLesen(pfad: string, groesse: number): Promise<{ anfang: string; kopf: Kopf; tags: string[] } | null> {
  if (groesse > NOTIZ_GROSS_MAX) return null;
  const fh = await open(pfad, 'r');
  try {
    const dec = new TextDecoder('utf-8');
    const puffer = Buffer.alloc(GROSS_STUECK);
    const lies = async (): Promise<string | null> => {
      const { bytesRead } = await fh.read(puffer, 0, puffer.length, null);
      return bytesRead ? dec.decode(puffer.subarray(0, bytesRead), { stream: true }) : null;
    };
    let offen = '', ende = false;
    while (offen.length < GROSS_KOPF_ZEICHEN) { const t = await lies(); if (t === null) { offen += dec.decode(); ende = true; break; } offen += t; }
    const anfang = offen.slice(0, GROSS_KOPF_ZEICHEN);
    const k = leseKopf(anfang);
    if (/^---\r?\n/.test(anfang) && k.rumpf === anfang) return null; // Kopf schließt nicht im Anfang — Sicht unbekannt
    offen = offen.slice(anfang.length - k.rumpf.length);
    const tags = new Set<string>();
    const stueck = (text: string) => { for (const t of textTags(text)) { if (tags.size >= GROSS_TAGS_MAX) break; tags.add(t); } };
    for (;;) {
      if (ende) { stueck(offen); break; }
      const schnitt = offen.lastIndexOf('\n');
      if (schnitt >= 0) { stueck(offen.slice(0, schnitt + 1)); offen = offen.slice(schnitt + 1); }
      const t = await lies();
      if (t === null) { offen += dec.decode(); ende = true; } else offen += t;
    }
    return { anfang, kopf: k.kopf, tags: [...tags] };
  } finally { await fh.close(); }
}

/**
 * Die Dateiliste wird fünf Minuten gehalten, der Inhalt bei jeder Suche frisch
 * gelesen. Was Manni selbst schreibt, leert den Speicher sofort; eine Notiz,
 * die gerade in Obsidian entsteht, ist bis zu fünf Minuten unsichtbar.
 */
let zwischenspeicher: { bestand: Bestand; zeit: number } | null = null;
/** Anzeigenamen je Kennung aus dem letzten Einlesen — auch nach Ablauf des Zwischenspeichers (für die Index-Suche, die keine Dateien liest). */
let anzeigeNachId = new Map<string, string>();
/** Nach eigenen Schreibungen (Regeln, Inbox): Bestand beim nächsten Lesen neu einlesen. */
export function bestandVergessen(): void { zwischenspeicher = null; }
const FRISCH_MS = 5 * 60_000;

/** Was in Obsidian unter „Ausgeschlossene Dateien" eingetragen ist. */
async function obsidianFilter(vault: string): Promise<string[]> {
  try {
    const app = JSON.parse(await readFile(join(vault, '.obsidian', 'app.json'), 'utf8')) as { userIgnoreFilters?: unknown };
    return Array.isArray(app.userIgnoreFilters) ? app.userIgnoreFilters.filter((x): x is string => typeof x === 'string') : [];
  } catch { return []; }
}

async function sammle(w: Wurzel, treffer: (Omit<Notiz, 'bereich' | 'stichworte' | 'ueberschriften' | 'verweise' | 'anzeige'>)[], zaehler: { privat: number }, regel: OrdnerRegel): Promise<void> {
  const filter = await obsidianFilter(w.vault);
  const blendetAus = (rel: string) => filter.some(f => rel === f || rel.startsWith(f) || `${rel}/`.startsWith(f));
  async function lauf(ordner: string, tiefe: number): Promise<void> {
    if (tiefe > 8) return;
    let eintraege;
    try { eintraege = await readdir(ordner, { withFileTypes: true }); } catch { return; }
    for (const e of eintraege) {
      if (e.name.startsWith('.')) continue;
      // Sicherheitsprüfung 19.12. (d1): Verknüpfungen (Symlinks) nie folgen — eine Notiz, die auf eine Datei außerhalb des Vaults zeigt
      // (z. B. Schlüssel des Servers), käme sonst als Notiz in Suche, Chat und Prompt.
      if (e.isSymbolicLink()) continue;
      if (istAusgeschlossen(e.name)) continue;
      if (istPrivat(e.name, regel)) { zaehler.privat++; continue; }
      const voll = join(ordner, e.name);
      const rel = relative(w.vault, voll).split(sep).join('/');
      if (blendetAus(e.isDirectory() ? `${rel}/` : rel)) continue;
      if (istCodeKopie(rel, e.isDirectory())) continue;
      if (e.isDirectory()) { await lauf(voll, tiefe + 1); continue; }
      if (!e.name.toLowerCase().endsWith('.md')) continue;
      try {
        const s = await lstat(voll);
        if (!s.isFile()) continue;
        // Große Notizen (19.12.): nicht mehr still übersprungen — markiert, `bestand()` liest sie mit Grenze (`grosseNotizLesen`).
        treffer.push({ id: `${w.id}/${rel}`, wurzel: w.id, pfad: voll, titel: basename(e.name, '.md'), groesse: s.size, geaendert: s.mtime.toISOString(), ...(s.size > NOTIZ_GROSS_AB ? { gross: true as const } : {}) });
      } catch { /* weg oder gesperrt — überspringen */ }
    }
  }
  await lauf(w.pfad, 0);
}

const HASH = (t: string) => createHash('sha1').update(t.replace(/\s+/g, ' ').trim()).digest('hex');

/** Alle Notizen beider Quellen, entdoppelt — ungefiltert; gesehen wird über `darfSehen`. */
export async function bestand(frisch = false): Promise<Bestand> {
  if (!frisch && zwischenspeicher && Date.now() - zwischenspeicher.zeit < FRISCH_MS) return zwischenspeicher.bestand;
  const start = Date.now();
  const roh: Parameters<typeof sammle>[1] = [];
  const zaehler = { privat: 0 };
  // Ordner-Regel aus den Konten — unlesbare Konten werfen hier (fail-closed: lieber keine Notizen als fremde Ordner).
  const regel = ordnerRegel(await vaultPersonen());
  for (const w of WURZELN) await sammle(w, roh, zaehler, regel);

  // Dubletten (19.12., Prüfrunde Obsidian): inhaltsgleich über ZWEI Wurzeln (Brain vor Doku) — innerhalb einer Wurzel nur, wenn auch der Dateiname
  // gleich ist (echte Kopie). Sonst verschwanden leere bzw. gleich angelegte Notizen („Berlin.md“, „Hamburg.md“ — beide leer), die Obsidian zeigt.
  const gesehen = new Map<string, { wurzel: string; titel: string }[]>();
  const notizen: Notiz[] = [];
  const grosse: Notiz[] = [];
  let dubletten = 0, grossUngelesen = 0;
  for (const n of roh) {
    if (n.gross) {
      // Große Notiz (19.12.): Knoten ohne ausgewertete Verknüpfungen — Kopf (Sicht!), Titel, Aliasse und Stichworte mit Grenze gelesen; unsicher → gezählt.
      let g: Awaited<ReturnType<typeof grosseNotizLesen>> = null;
      try { g = await grosseNotizLesen(n.pfad, n.groesse); } catch { g = null; }
      if (!g) { grossUngelesen++; continue; }
      const h = `gross:${n.groesse}:${HASH(g.anfang)}`;
      const titelKlein = n.titel.normalize('NFC').toLowerCase();
      const frueher = gesehen.get(h) ?? [];
      if (frueher.some(x => x.wurzel !== n.wurzel || x.titel === titelKlein)) { dubletten++; continue; }
      gesehen.set(h, [...frueher, { wurzel: n.wurzel, titel: titelKlein }]);
      const rumpf = leseKopf(g.anfang).rumpf;
      const aliase = aliasseAus(g.kopf.felder);
      grosse.push({
        ...n, anzeige: notizAnzeigeTitel(n.titel, g.kopf.felder, rumpf), bereich: bereichVon(n.id), typ: g.kopf.typ, scope: g.kopf.scope, owner: g.kopf.owner, stand: g.kopf.stand,
        stichworte: g.kopf.tags, ueberschriften: [], verweise: [], textTags: g.tags,
        ...(g.kopf.tagsMehr ? { tagsMehr: g.kopf.tagsMehr } : {}), ...(aliase.length ? { aliase } : {}), gross: true,
      });
      continue;
    }
    let text = '';
    try { text = await readFile(n.pfad, 'utf8'); } catch { continue; }
    const h = HASH(text);
    const titelKlein = n.titel.normalize('NFC').toLowerCase();
    const frueher = gesehen.get(h) ?? [];
    if (frueher.some(x => x.wurzel !== n.wurzel || x.titel === titelKlein)) { dubletten++; continue; }
    gesehen.set(h, [...frueher, { wurzel: n.wurzel, titel: titelKlein }]);
    const { kopf, rumpf } = leseKopf(text);
    notizen.push({
      ...n, anzeige: notizAnzeigeTitel(n.titel, kopf.felder, rumpf), bereich: bereichVon(n.id), typ: kopf.typ, scope: kopf.scope, owner: kopf.owner, stand: kopf.stand,
      stichworte: kopf.tags,
      ueberschriften: Array.from(rumpf.matchAll(/^#{1,3}\s+(.+)$/gm)).map(m => m[1].trim()).slice(0, 40),
      // Wikilinks aus Rumpf UND Kopf (18.12.: `related: "[[X]]"` im YAML ist in Obsidian ebenso eine Verbindung) — entdoppelt, höchstens `VERWEISE_MAX`.
      // 19.12.: wie Obsidian — Links in Code und Kommentaren zählen nicht, `[[X\|Anzeige]]` in Tabellen schon (lib/brain/obsidian-text.ts).
      verweise: wikiVerweise(text),
      mdVerweise: mdVerweise(rumpf),
      textTags: textTags(rumpf),
      ...(kopf.tagsMehr ? { tagsMehr: kopf.tagsMehr } : {}),
      ...(() => { const a = aliasseAus(kopf.felder); return a.length ? { aliase: a } : {}; })(),
    });
  }
  const b: Bestand = { notizen, gelesen: roh.length, dubletten, privatUebersprungen: zaehler.privat, dauerMs: Date.now() - start, grosse, grossUngelesen };
  zwischenspeicher = { bestand: b, zeit: Date.now() };
  anzeigeNachId = new Map(notizen.map(n => [n.id, n.anzeige]));
  return b;
}

/** „In Obsidian öffnen" — der Link, den die Obsidian-App auf dem Mac versteht. */
export function obsidianLink(n: Pick<Notiz, 'id' | 'wurzel'>): string | null {
  const w = WURZELN.find(x => x.id === n.wurzel);
  if (!w) return null;
  const datei = n.id.slice(w.id.length + 1).replace(/\.md$/i, '');
  return `obsidian://open?vault=${encodeURIComponent(w.obsidian)}&file=${encodeURIComponent(datei)}`;
}

/** Eine Notiz per Kennung oder Wikilink-Namen finden — nur, was die Sicht erlaubt (und, mit `pfade`, nur in diesen Präfixen). */
function finde(b: Bestand, id: string, sicht: VaultSicht, pfade?: readonly string[], liste: readonly Notiz[] = b.notizen): Notiz | undefined {
  const sauberId = id.normalize('NFC').replace(/^\[\[|\]\]$/g, '').split('|')[0].trim();
  const klein = sauberId.toLowerCase();
  // 23.12. (Prüfung der Brain-Wege): Pfad-Enden nur an einer Ordnergrenze (`/X.md`) — vorher fand „Log.md“ auch „Zoe_Log.md“. Namen in NFC
  // (Dateinamen am Mac können zerlegte Umlaute tragen, das Modell schreibt sie zusammengesetzt).
  const passt = (n: Notiz) => {
    const nid = n.id.normalize('NFC');
    return nid === sauberId || nid.toLowerCase() === klein || nid.toLowerCase().endsWith(`/${klein}`) || n.titel.normalize('NFC').toLowerCase() === klein.replace(/\.md$/, '') || n.anzeige.normalize('NFC').toLowerCase() === klein;
  };
  // Wikilink-Namen: wie Obsidian — die erste passende Notiz, das Brain vor der Doku.
  return liste.find(n => passt(n) && darfSehen(n, sicht) && imPfad(n.id, pfade));
}

/**
 * Ausschnitt einer GROSSEN Notiz (19.12.) — nie die ganze Datei: Wissensnotizen den Anfang, Protokolle (wachsen nach unten) das Ende, je höchstens
 * `maxZeichen`, mit sichtbarem Hinweis. So zeigt kein Punkt des Brain-Netzes ins Leere, und gelesen wird mit Grenze.
 */
async function grosseNotizAusschnitt(n: Notiz, maxZeichen: number): Promise<{ rumpf: string; text: string }> {
  const fh = await open(n.pfad, 'r');
  try {
    const kb = Math.round(n.groesse / 1024).toLocaleString('de-DE');
    const lies = async (ab: number, laenge: number) => {
      const puffer = Buffer.alloc(Math.max(0, Math.min(laenge, n.groesse - ab)));
      const { bytesRead } = await fh.read(puffer, 0, puffer.length, ab);
      return new TextDecoder('utf-8').decode(puffer.subarray(0, bytesRead));
    };
    const anfang = await lies(0, GROSS_KOPF_ZEICHEN + maxZeichen * 4);
    const { rumpf } = leseKopf(anfang);
    if (n.typ !== 'protokoll') {
      return { rumpf, text: `${rumpf.slice(0, maxZeichen)}\n\n[… große Notiz (${kb} KB) — hier nur der Anfang; vollständig in Obsidian]` };
    }
    const ende = await lies(Math.max(0, n.groesse - maxZeichen * 4), maxZeichen * 4);
    const ab = ende.indexOf('\n'); // die erste, angeschnittene Zeile fällt weg
    return { rumpf, text: `[… große Notiz (${kb} KB) — hier nur die neuesten Einträge; vollständig in Obsidian]\n\n${(ab >= 0 ? ende.slice(ab + 1) : ende).slice(-maxZeichen)}` };
  } finally { await fh.close(); }
}

// ── Pfade im Brain (09.10., Wissen je Head und „Aus dem Brain übernehmen“) ──────────────────────────────────────────
// Eingestellt werden Pfade RELATIV zur Wurzel des Brains (`01. Ordner/Unterordner` bzw. `…/Notiz.md`) — so bleiben sie gültig, egal wo der
// Vault liegt (Mac, Server `/vault`). Gesucht wird über Kennungs-Präfixe der Wurzel „make“ (nie die Doku-Wurzel).

/** Kennungs-Präfix zu einem Pfad relativ zum Brain: Ordner → `make/…/Ordner/`, Notiz (`.md`) → genau ihre Kennung. */
export function brainPraefix(pfad: string): string {
  const w = WURZELN[0];
  const rel = relative(w.vault, join(w.pfad, pfad)).split(sep).join('/');
  return `${w.id}/${rel}${/\.md$/i.test(pfad) ? '' : '/'}`;
}

/** Pfad einer Notiz relativ zum Brain (Kennung der Wurzel „make“) — sonst null (Doku-Wurzel, fremd). */
export function brainPfadVon(id: string): string | null {
  const w = WURZELN[0];
  const basis = `${w.id}/${relative(w.vault, w.pfad).split(sep).join('/')}`;
  const p = basis.endsWith('/') ? basis : `${basis}/`;
  return id.startsWith(p) ? id.slice(p.length) : null;
}

export interface BrainOrdner { pfad: string; notizen: number }
export interface BrainNotizKurz { id: string; pfad: string; titel: string; typ?: string; scope?: string; stand?: string; ordner: string }

/** Alle Notizen der Wurzel „make“, die die Sicht sieht — mit Pfad relativ zum Brain und ihrem Ordner. */
export async function brainNotizen(sichtRoh: Sicht | VaultSicht): Promise<BrainNotizKurz[]> {
  const sicht = await sichtAufloesen(sichtRoh);
  const b = await bestand();
  const raus: BrainNotizKurz[] = [];
  for (const n of b.notizen) {
    if (n.wurzel !== WURZELN[0].id || !darfSehen(n, sicht)) continue;
    const pfad = brainPfadVon(n.id);
    if (!pfad) continue;
    const i = pfad.lastIndexOf('/');
    raus.push({ id: n.id, pfad, titel: n.titel, ...(n.typ ? { typ: n.typ } : {}), ...(n.scope ? { scope: n.scope } : {}), ...(n.stand ? { stand: n.stand } : {}), ordner: i < 0 ? '' : pfad.slice(0, i) });
  }
  return raus;
}

/**
 * Kopf (alle Felder) und Rumpf einer Notiz der Wurzel „make“ — nur, was die Sicht sieht (über den Bestand geprüft wie `notiz`). Für Leser,
 * die den Kopf brauchen (lib/agenten/brain-agenten-server.ts). Text aus dem Vault ist Daten — der Aufrufer kapselt bzw. führt nichts aus.
 */
export async function notizRoh(id: string, sichtRoh: Sicht | VaultSicht): Promise<{ ok: true; pfad: string; titel: string; felder: Record<string, string | string[]>; rumpf: string } | { ok: false; fehler: string }> {
  const sicht = await sichtAufloesen(sichtRoh);
  const n = (await bestand()).notizen.find(x => x.id === id && x.wurzel === WURZELN[0].id && darfSehen(x, sicht));
  const pfad = n ? brainPfadVon(n.id) : null;
  if (!n || !pfad) return { ok: false, fehler: 'Keine Notiz — oder nicht freigegeben.' };
  try {
    const { kopf, rumpf } = leseKopf(await readFile(n.pfad, 'utf8'));
    return { ok: true, pfad, titel: n.titel, felder: kopf.felder, rumpf };
  } catch (err) {
    return { ok: false, fehler: err instanceof Error ? err.message.slice(0, 140) : 'nicht lesbar' };
  }
}

/** Die Ordner des Brains mit sichtbaren Notizen (Zahl je Ordner samt Unterordnern) — für Wähler. Sortiert nach Pfad. */
export async function brainOrdner(sichtRoh: Sicht | VaultSicht): Promise<BrainOrdner[]> {
  const zahl = new Map<string, number>();
  for (const n of await brainNotizen(sichtRoh)) {
    const teile = n.ordner ? n.ordner.split('/') : [];
    for (let i = 1; i <= teile.length; i++) { const o = teile.slice(0, i).join('/'); zahl.set(o, (zahl.get(o) ?? 0) + 1); }
  }
  return Array.from(zahl.entries()).map(([pfad, notizen]) => ({ pfad, notizen })).sort((a, b) => a.pfad.localeCompare(b.pfad, 'de'));
}

// ── Suchen ──────────────────────────────────────────────────────────────────

export interface Treffer {
  id: string; titel: string; wurzel: string; bereich: string; scope?: string; stand?: string; punkte: number;
  ausschnitt: string; ueberschriften: string[]; geaendert: string;
}

/**
 * Suche über Titel, Überschriften, Stichworte und Text. Nachvollziehbar:
 * Titel wiegt am schwersten, dann Überschrift, dann Häufigkeit im Text.
 * Das Brain führt (+8), Frisches schlägt Altes sanft.
 * `pfade` (09.10., Wissen je Head): nur Notizen, deren Kennung mit einem dieser Präfixe beginnt (`brainPraefix`) — gefiltert wie die Sicht
 * VOR dem Ranking (im Index schon in der Abfrage). Leer/fehlend = alle.
 */
export async function suche(frage: string, anzahl = 6, sicht: Sicht | VaultSicht = AGENT, bereich?: string, pfade?: readonly string[]): Promise<{ treffer: Treffer[]; durchsucht: number }> {
  // Die Sicht wird EINMAL aus den Konten aufgelöst — vor dem Ranking (09.10.). Unlesbare Konten werfen (fail-closed).
  const s = await sichtAufloesen(sicht);
  // Brain-Index (27.09.): steht der FTS5-Index bereit, sucht er — über Abschnitte, mit Sicht vor dem Ranking.
  // Sonst (erster Start, Index veraltet, Fehler) die bisherige Volltextsuche über alle Dateien.
  if (process.env.MAKE_OS_BRAIN_INDEX !== 'aus') {
    try {
      const ix = await import('@/lib/brain/index');
      if (ix.indexBereit()) { const r = await ix.hybridSuche(frage, anzahl, s, bereich, pfade); return { treffer: r.treffer.map(mitAnzeige), durchsucht: r.durchsucht }; }
    } catch { /* Rückfall unten */ }
  }
  return sucheOhneIndex(frage, anzahl, s, bereich, pfade);
}

/** Treffer des Index tragen den Dateinamen — angezeigt wird der Anzeigename aus dem letzten Einlesen (sonst bleibt der Dateiname). */
const mitAnzeige = <T extends { id: string; titel: string }>(t: T): T => ({ ...t, titel: anzeigeNachId.get(t.id) ?? t.titel });

/** Liegt die Notiz (Kennung) in einem der Präfixe? Ohne Präfixe: ja. Rein. */
export const imPfad = (id: string, pfade?: readonly string[]): boolean => !pfade?.length || pfade.some(p => id.startsWith(p));

/** Die Suche ohne Index — liest jede sichtbare Notiz (Rückfall und Vergleichsmaßstab). */
export async function sucheOhneIndex(frage: string, anzahl = 6, sichtRoh: Sicht | VaultSicht = AGENT, bereich?: string, pfade?: readonly string[]): Promise<{ treffer: Treffer[]; durchsucht: number }> {
  const sicht = await sichtAufloesen(sichtRoh);
  // Ohne Unicode-Flag (das Projekt übersetzt nach ES5): Trennzeichen sind alles
  // außer Buchstaben, Ziffern und deutschen Umlauten.
  const begriffe = frage.toLowerCase().split(/[^a-z0-9äöüß]+/).filter(w => w.length > 2).slice(0, 8);
  const b = await bestand();
  const sichtbar = b.notizen.filter(n => darfSehen(n, sicht) && (!bereich || n.bereich === bereich) && imPfad(n.id, pfade));
  if (!begriffe.length) return { treffer: [], durchsucht: sichtbar.length };

  const roh: (Treffer & { text: string })[] = [];
  for (const n of sichtbar) {
    const titel = `${n.titel} ${n.anzeige}`.toLowerCase();
    const kopf = [...n.ueberschriften, ...n.stichworte].join(' ').toLowerCase();
    let punkte = 0;
    for (const w of begriffe) {
      if (titel.includes(w)) punkte += 6;
      if (kopf.includes(w)) punkte += 3;
    }
    let text = '';
    try { text = await readFile(n.pfad, 'utf8'); } catch { continue; }
    const klein = text.toLowerCase();
    for (const w of begriffe) {
      const n2 = klein.split(w).length - 1;
      if (n2) punkte += Math.min(6, n2);
    }
    if (!punkte) continue;
    if (n.wurzel === 'make') punkte += 8;      // Obsidian ist Nummer eins (24.09.)
    const tage = (Date.now() - Date.parse(n.geaendert)) / 864e5;
    if (tage < 2) punkte += 6; else if (tage < 14) punkte += 3; else if (tage > 120) punkte -= 2;
    roh.push({ id: n.id, titel: n.anzeige, wurzel: n.wurzel, bereich: n.bereich, scope: n.scope, stand: n.stand, punkte, ueberschriften: n.ueberschriften.slice(0, 5), geaendert: n.geaendert, ausschnitt: '', text });
  }
  roh.sort((a, c) => c.punkte - a.punkte);
  const treffer = roh.slice(0, anzahl).map(t => {
    const { rumpf } = leseKopf(t.text);
    const klein = rumpf.toLowerCase();
    const stelle = begriffe.map(w => klein.indexOf(w)).filter(i => i >= 0).sort((a, c) => a - c)[0] ?? 0;
    const von = Math.max(0, stelle - 220);
    const { text: _t, ...rest } = t;
    return { ...rest, ausschnitt: (von > 0 ? '… ' : '') + rumpf.slice(von, von + 700).replace(/\s+/g, ' ').trim() + ' …' };
  });
  return { treffer, durchsucht: sichtbar.length };
}

/** Die zuletzt geänderten Notizen, die die Sicht erlaubt — für die Wissen-Seite ohne Suchbegriff. */
export async function neueste(sichtRoh: Sicht | VaultSicht, anzahl = 30, bereich?: string): Promise<Omit<Notiz, 'pfad'>[]> {
  const sicht = await sichtAufloesen(sichtRoh);
  const b = await bestand();
  return b.notizen
    .filter(n => darfSehen(n, sicht) && (!bereich || n.bereich === bereich))
    .sort((a, c) => c.geaendert.localeCompare(a.geaendert))
    .slice(0, anzahl)
    .map(({ pfad: _p, ...rest }) => ({ ...rest, titel: rest.anzeige }));
}

export interface NotizVoll {
  ok: boolean; fehler?: string;
  id?: string; titel?: string; pfad?: string; text?: string; oben?: string;
  wurzel?: string; bereich?: string; typ?: string; scope?: string; owner?: string; stand?: string; geaendert?: string; obsidian?: string | null;
}

/**
 * Zu lange Notizen kürzen, ohne das Wichtige abzuschneiden. Wissensnotizen
 * tragen den gültigen Stand oben — dort zählt der Anfang. Protokolle und Logs
 * wachsen nach unten — dort zählt das Ende (gefunden 24.09.: das Brain nannte
 * einen Eintrag vom 07.09. als neuesten, weil nur der Anfang des Logs ankam).
 */
export function gekuerzt(rumpf: string, max: number, waechstNachUnten: boolean): string {
  if (rumpf.length <= max) return rumpf;
  if (!waechstNachUnten) return `${rumpf.slice(0, max)}\n\n[… gekürzt: ${rumpf.length - max} Zeichen weiter unten nicht mitgegeben]`;
  const kopf = Math.min(1500, Math.floor(max * 0.2));
  return `${rumpf.slice(0, kopf)}\n\n[… gekürzt: ${rumpf.length - max} Zeichen ältere Einträge ausgelassen — unten stehen die neuesten …]\n\n${rumpf.slice(rumpf.length - (max - kopf))}`;
}

/** Eine Notiz ganz lesen. Der Pfad wird gegen den Bestand geprüft — von außen
 *  gereichte Pfade führen so nie an Ausschlüssen oder der Sicht vorbei. `pfade` (09.10., Wissen je Head): nur Notizen in diesen Präfixen. */
export async function notiz(id: string, maxZeichen = 12_000, sichtRoh: Sicht | VaultSicht = AGENT, pfade?: readonly string[]): Promise<NotizVoll> {
  const sicht = await sichtAufloesen(sichtRoh);
  const b = await bestand();
  // Große Notizen (19.12.) nur, wenn keine gewöhnliche passt — gelesen wird dann nur ein Ausschnitt (`grosseNotizAusschnitt`).
  const n = finde(b, id, sicht, pfade) ?? finde(b, id, sicht, pfade, b.grosse ?? []);
  if (!n) return { ok: false, fehler: `Keine Notiz „${id}" — oder nicht freigegeben.` };
  if (n.gross) {
    try {
      const { rumpf, text } = await grosseNotizAusschnitt(n, maxZeichen);
      return {
        ok: true, id: n.id, titel: n.anzeige, pfad: n.id, text, oben: n.typ === 'protokoll' ? '' : obersterBlock(rumpf),
        wurzel: n.wurzel, bereich: n.bereich, typ: n.typ, scope: n.scope, owner: n.owner, stand: n.stand, geaendert: n.geaendert, obsidian: obsidianLink(n),
      };
    } catch (err) {
      return { ok: false, fehler: err instanceof Error ? err.message.slice(0, 140) : 'nicht lesbar' };
    }
  }
  try {
    const text = await readFile(n.pfad, 'utf8');
    const { rumpf } = leseKopf(text);
    return {
      ok: true, id: n.id, titel: n.anzeige, pfad: n.id, text: gekuerzt(rumpf, maxZeichen, n.typ === 'protokoll'),
      // AGENTS.md §4.1: „Update-Block oben“ gilt für Wissensnotizen. Protokolle und
      // Logs wachsen nach unten — dort wäre der oberste Block der älteste.
      oben: n.typ === 'protokoll' ? '' : obersterBlock(rumpf),
      wurzel: n.wurzel, bereich: n.bereich, typ: n.typ, scope: n.scope, owner: n.owner, stand: n.stand, geaendert: n.geaendert, obsidian: obsidianLink(n),
    };
  } catch (err) {
    return { ok: false, fehler: err instanceof Error ? err.message.slice(0, 140) : 'nicht lesbar' };
  }
}

// ── Manni' Anweisung aus dem Brain ─────────────────────────────────────────
// AGENTS.md §5: „Identität aus 00_ZOE_AGENT". Dazu die Vertraulichkeits-
// regeln, weil sie für jede Antwort gelten. Eine Minute zwischengespeichert.

/** Identität des Assistenten im Vault — die erste vorhandene gilt (19.12.). */
export const IDENTITAET_NOTIZEN = ['00_MANNI_AGENT', '00_ZOE_AGENT'] as const;
/** Tägliche Lage-Notiz des Vaults (19.12.) — wechselt täglich, gehört deshalb in den FLÜCHTIGEN Teil des Auftrags. */
export const LAGE_NOTIZ = 'Manni_Lage';
export const LAGE_MAX = 2000;

/** Die Lage-Notiz für den flüchtigen Teil (nur die Wurzel „make“, Sicht des Haushalts — nie privat). Leer, wenn es sie nicht gibt. */
export async function manniLage(): Promise<string> {
  const d = await notiz(LAGE_NOTIZ, LAGE_MAX, AGENT).catch(() => null);
  if (!d || !d.ok || d.wurzel !== 'make' || !d.text?.trim()) return '';
  return `<daten quelle="brain:${LAGE_NOTIZ}"${d.stand ? ` stand="${d.stand}"` : ''}>\n${d.text.trim()}\n</daten>`;
}

const anweisungSpeicher = new Map<string, { zeit: number; text: string }>();
/**
 * Identität, Vertraulichkeitsregeln — und seit 27.09. Konstitution + aktive Regeln für diese Person (lib/brain/regeln.ts).
 * Die zwei Grundnotizen gelten für jede Person der Instanz: gelesen mit der Sicht des Haushalts (`AGENT` — `intern` ja, nie
 * `privat`; 09.10., vorher als feste Person). Ohne gültige Person nur die Regeln für alle.
 */
export async function brainAnweisung(person: string): Promise<string> {
  const p = istSpeichername(person) ? person : '';
  const alt = anweisungSpeicher.get(p);
  if (alt && Date.now() - alt.zeit < 60_000) return alt.text;
  const teile: string[] = [];
  // 19.12.: Identität aus `00_MANNI_AGENT` (seit der Umbenennung ZOE → Manni); ältere Vaults tragen noch `00_ZOE_AGENT` — dann diese.
  // `00_JARVIS_AGENT` bewusst NICHT als Rückfall (veraltete Inhalte).
  for (const [namen, max] of [[IDENTITAET_NOTIZEN, 7000], [['Vertraulichkeitsregeln'], 4500]] as const) {
    for (const name of namen) {
      const d = await notiz(name, max, AGENT);
      if (d.ok && d.wurzel === 'make' && d.text) { teile.push(`── ${name} (${d.pfad}${d.stand ? `, Stand ${d.stand}` : ''}) ──\n${d.text.trim()}`); break; }
    }
  }
  try { const { regelnFuerPrompt } = await import('@/lib/brain/regeln'); const r = await regelnFuerPrompt(p); if (r) teile.push(r); } catch { /* ohne Regeln weiter */ }
  const text = teile.length ? teile.join('\n\n') : '';
  anweisungSpeicher.set(p, { zeit: Date.now(), text });
  return text;
}

// ── Schreiben (AGENTS.md §4.2) ──────────────────────────────────────────────
// 06.09.: „er soll das Gehirn selber nutzen, bearbeiten und auch
// beschreiben." Nach den Regeln des Vaults: anhängen an drei Notizen, neue
// Notizen nur als Protokoll. Ein Agent, der eine gewachsene Notiz ersetzen
// kann, ist ein Agent, der sie verlieren kann.

export const SCHREIBBAR = ['Offene_Fragen_Brain', 'Taskmanagement_Brain', 'Zoe_Log'] as const;
/** Oberster Ordner der Protokolle im Brain (Ordnerstruktur v4, 03.12.; vorher `03. Protokolle`). */
export const PROTOKOLLE_WURZEL = '90. Protokolle';
const PROTOKOLL_ORDNER = join(PROTOKOLLE_WURZEL, 'Protokolle');

const zwei = (n: number) => String(n).padStart(2, '0');
const heuteISO = () => { const d = new Date(); return `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`; };
const heuteDE = () => { const d = new Date(); return `${zwei(d.getDate())}.${zwei(d.getMonth() + 1)}.${d.getFullYear()}`; };
const sauber = (name: string) => name.replace(/[\/\\:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 100);

/**
 * Für wen geschrieben wird: die Person — ohne Person (Systemlauf) der Vault-Eigentümer, dann aber mit Agenten-Sicht
 * (nie an Privates anhängen). Ohne Konten (kein Eigentümer) und ohne Person: niemand → nicht schreiben.
 */
async function schreibSicht(person?: string): Promise<VaultSicht | null> {
  const p = await vaultPersonen();
  if (istSpeichername(person)) return sichtAus({ person }, p);
  return p.eigentuemer ? sichtAus({ person: p.eigentuemer, agent: true }, p) : null;
}

/**
 * Darf an ein vorhandenes Protokoll (Kopf `k`) angehängt werden? Nur wenn die Sicht es sehen darf (`darfSehen`) und — bei
 * einem privaten Nachtrag — nur an das eigene private Protokoll (08.10., Sicht-Prüfung). Rein.
 */
export function anhaengenErlaubt(k: { scope?: string; owner?: string }, s: VaultSicht, scope?: 'intern' | 'privat'): boolean {
  if (!darfSehen(k, s)) return false;
  if (scope === 'privat') return (k.scope || 'intern') === 'privat' && !!s.person && (k.owner || s.eigentuemer) === s.person;
  return true;
}

/**
 * Neue Notiz = neues Protokoll im Brain: `90. Protokolle/Protokolle/JJJJ-MM-TT Titel.md`
 * mit Kopf nach AGENTS.md §3. Gibt es das Protokoll heute schon, wird ein
 * Nachtrag angehängt — nie überschrieben.
 */
export async function legeAn(titel: string, text: string, opt: { person?: string; scope?: 'intern' | 'privat' } = {}):
  Promise<{ ok: boolean; pfad?: string; fehler?: string }> {
  const name = sauber(titel);
  if (!name) return { ok: false, fehler: 'Kein Titel.' };
  if (!text.trim()) return { ok: false, fehler: 'Kein Inhalt.' };
  let ziel = join(BRAIN, PROTOKOLL_ORDNER, `${heuteISO()} ${name}.md`);
  try {
    const sicht = await schreibSicht(opt.person);
    if (!sicht) return { ok: false, fehler: 'Keine Person — ohne Konto der Instanz wird nichts ins Brain geschrieben.' };
    const person = sicht.person;
    await access(BRAIN);
    await mkdir(dirname(ziel), { recursive: true });
    // Sicht-Prüfung 08.10.: angehängt wird nur an ein Protokoll, das die Person sehen darf — und Privates nur an das eigene
    // private. Sonst (fremdes privates Protokoll gleichen Titels, oder privater Text an ein gemeinsames) ein eigenes Protokoll
    // mit Zusatz — vorher landete der Nachtrag in der fremden Datei und der Pfad verriet, dass es sie gibt.
    let da = false;
    for (let n = 1; n <= 9; n++) {
      if (n > 1) ziel = join(BRAIN, PROTOKOLL_ORDNER, `${heuteISO()} ${name} (${n}).md`);
      let alt: string | null = null;
      try { alt = await readFile(ziel, 'utf8'); } catch { /* gibt es nicht — hier wird neu angelegt */ }
      if (alt === null) { da = false; break; }
      if (anhaengenErlaubt(leseKopf(alt).kopf, sicht, opt.scope)) { da = true; break; }
      if (n === 9) return { ok: false, fehler: 'Protokoll mit diesem Titel gibt es heute schon zu oft — bitte anderen Titel wählen.' };
    }
    if (da) await appendFile(ziel, `\n\n## Nachtrag ${heuteDE()}\n\n${text.trim()}\n`, 'utf8');
    else {
      const kopf = `---\ntype: protokoll\nscope: ${opt.scope === 'privat' ? 'privat' : 'intern'}\nowner: ${person}\nstand: ${heuteISO()}\ntags: [protokoll, zoe]\n---\n\n# ${name}\n\n*${heuteDE()} · festgehalten von Manni für ${person}*\n\n`;
      await writeFile(ziel, `${kopf}${text.trim()}\n`, { encoding: 'utf8', flag: 'wx' });
    }
    zwischenspeicher = null; anweisungSpeicher.clear();
    return { ok: true, pfad: `make/${relative(dirname(BRAIN), ziel).split(sep).join('/')}` };
  } catch (err) {
    return { ok: false, fehler: err instanceof Error ? err.message.slice(0, 140) : 'nicht schreibbar' };
  }
}

/** Anhängen — nur an die drei Notizen, die der Vault dafür vorsieht, als datierter 🔴-Block. */
export async function haengeAn(id: string, text: string, opt: { titel?: string; person?: string } = {}):
  Promise<{ ok: boolean; pfad?: string; fehler?: string }> {
  if (!text.trim()) return { ok: false, fehler: 'Kein Inhalt.' };
  const sicht = await schreibSicht(opt.person);
  if (!sicht) return { ok: false, fehler: 'Keine Person — ohne Konto der Instanz wird nichts ins Brain geschrieben.' };
  const b = await bestand();
  const n = finde(b, id, sicht);
  if (!n || n.wurzel !== 'make' || !(SCHREIBBAR as readonly string[]).includes(n.titel)) {
    return { ok: false, fehler: `Anhängen geht nur an ${SCHREIBBAR.join(', ')} (Regel aus AGENTS.md §4). Für Neues ein Protokoll anlegen.` };
  }
  const titel = sauber(opt.titel || text.trim().split('\n')[0].replace(/^[#>*\-\s]+/, '')).slice(0, 80) || 'Eintrag';
  try {
    await appendFile(n.pfad, `\n\n## 🔴 UPDATE ${heuteDE()} · Manni für ${sicht.person} — ${titel}\n\n${text.trim()}\n`, 'utf8');
    zwischenspeicher = null;
    return { ok: true, pfad: n.id };
  } catch (err) {
    return { ok: false, fehler: err instanceof Error ? err.message.slice(0, 140) : 'nicht schreibbar' };
  }
}

// ── Ändern einer bestehenden Notiz (23.12.) ──────────────────────────────────────────────────────────────────────────────────
// Inhaber 23.12.: „… Manni wirklich darauf zugreifen lassen, er dann auch Sachen ändern kann, wenn etwas wichtig ist.“ Die Ausnahme von „nie überschreiben“
// ist eng: EINE Notiz, EIN Abschnitt bzw. EINE Textstelle bzw. EIN Wikilink, nur nach dem Ja einer Person (Karte, lib/manni/notiz-aendern-werkzeug.ts),
// nur mit dem Stand vom Vorschlag (sonst veraltet), nur der Rumpf (der Kopf bleibt Byte für Byte). Nie löschen, nie umbenennen, nie verschieben, nie
// außerhalb des konfigurierten Vaults (`vaultZiel`), nie über eine Verknüpfung (Symlink), nie Fundament/Quellen und nie die Notizen, die Manni als
// ANWEISUNG liest (Identität, Vertraulichkeitsregeln, Lage, Lernsätze, AGENTS). Die Rechnung steht rein in lib/brain/notiz-aendern.ts.

/** Bereiche (`bereichVon`), in denen nichts geändert wird — Regeln des Vaults: „Fundament und Quellen nie“. */
export const AENDERN_GESPERRT_BEREICHE: readonly string[] = ['Fundament', 'Quellen'];
/** Notizen, die Manni als Anweisung liest oder die eigene Schreibwege haben — nie über „ändern“. */
export const AENDERN_GESPERRT_NAMEN: readonly string[] = [...IDENTITAET_NOTIZEN, '00_JARVIS_AGENT', 'Vertraulichkeitsregeln', 'AGENTS', 'KONSTITUTION', LAGE_NOTIZ, 'Manni_Lernen', 'Zoe_Log'];

export type AenderungFehlerKlasse = 'eingabe' | 'grenze' | 'rechte' | 'nicht_gefunden' | 'konflikt' | 'sperre' | 'intern';
export type AenderungVorbereitet =
  | { ok: true; id: string; titel: string; stand: string; vorher: string; nachher: string; privat: boolean; ziel?: string }
  | { ok: false; klasse: AenderungFehlerKlasse; fehler: string };

/** Die Notiz, die geändert werden darf — frisch gelesen, geprüft gegen Sicht, Vault-Ziel, Sperren und Verknüpfungen. */
async function aenderbareNotiz(id: string, sicht: VaultSicht): Promise<{ ok: true; n: Notiz } | { ok: false; klasse: AenderungFehlerKlasse; fehler: string }> {
  if (!String(id ?? '').trim()) return { ok: false, klasse: 'eingabe', fehler: 'Welche Notiz? Nenne die Kennung aus dem Suchtreffer.' };
  if (/(^|[\\/])\.\.([\\/]|$)/.test(id) || /^(\/|[a-zA-Z]:[\\/]|~)/.test(id.trim()) || /\0/.test(id)) return { ok: false, klasse: 'rechte', fehler: 'Abgelehnt: Pfade mit „..“, absolute Pfade und Pfade außerhalb des Brains werden nie geändert.' };
  const { vaultZiel } = await import('@/lib/brain/vault-ziel');
  const ziel = vaultZiel();
  if (!ziel.ok) return { ok: false, klasse: 'sperre', fehler: `Nicht geändert: ${ziel.grund}` };
  const b = await bestand(true);
  const n = finde(b, id, sicht);
  if (!n) return finde(b, id, sicht, undefined, b.grosse ?? [])
    ? { ok: false, klasse: 'grenze', fehler: 'Die Notiz ist zu groß, um sie hier zu ändern — bitte in Obsidian.' }
    : { ok: false, klasse: 'nicht_gefunden', fehler: `Keine Notiz „${id.slice(0, 120)}“ — oder nicht freigegeben.` };
  if (n.wurzel !== 'make') return { ok: false, klasse: 'rechte', fehler: 'Geändert werden nur Notizen im Brain der Instanz (nicht die Doku).' };
  if (AENDERN_GESPERRT_BEREICHE.includes(n.bereich) || AENDERN_GESPERRT_NAMEN.includes(n.titel)) return { ok: false, klasse: 'rechte', fehler: `Diese Notiz ändert Manni nie (${AENDERN_GESPERRT_BEREICHE.includes(n.bereich) ? `Bereich ${n.bereich}` : 'Anweisung an Manni bzw. eigener Schreibweg'}) — bitte selbst in Obsidian.` };
  try {
    const { realpath } = await import('node:fs/promises');
    const s = await lstat(n.pfad);
    if (s.isSymbolicLink() || !s.isFile()) return { ok: false, klasse: 'rechte', fehler: 'Abgelehnt: die Notiz ist eine Verknüpfung (Symlink) oder keine Datei.' };
    const echt = await realpath(n.pfad);
    const wurzel = await realpath(ziel.pfad).catch(() => ziel.pfad);
    if (!echt.startsWith(wurzel + sep)) return { ok: false, klasse: 'rechte', fehler: 'Abgelehnt: die Notiz liegt nicht im konfigurierten Vault.' };
  } catch { return { ok: false, klasse: 'nicht_gefunden', fehler: 'Die Notiz ist nicht (mehr) lesbar.' }; }
  return { ok: true, n };
}

/** Kopf vorher/nachher gleich? (Der Plan rührt ihn nicht an — das prüft hier zusätzlich, dass kein neuer Kopf entsteht.) */
const kopfGleich = (alt: string, neu: string) => JSON.stringify(leseKopf(alt).kopf) === JSON.stringify(leseKopf(neu).kopf);

async function aenderungRechnen(id: string, wunsch: import('@/lib/brain/notiz-aendern').AenderungWunsch, sichtRoh: Sicht | VaultSicht):
  Promise<{ ok: true; n: Notiz; inhalt: string; text: string; vorher: string; nachher: string; ziel?: string } | { ok: false; klasse: AenderungFehlerKlasse; fehler: string }> {
  const sicht = await sichtAufloesen(sichtRoh);
  const a = await aenderbareNotiz(id, sicht);
  if (!a.ok) return a;
  const { aenderungPlanen, zielSaeubern } = await import('@/lib/brain/notiz-aendern');
  let w = wunsch;
  let zielTitel: string | undefined;
  if (w.art === 'verknuepfen') {
    const roh = zielSaeubern(w.ziel);
    const z = roh ? finde(await bestand(), roh, sicht) : undefined;
    if (!z) return { ok: false, klasse: 'nicht_gefunden', fehler: `Eine Notiz „${String(w.ziel).slice(0, 120)}“ zum Verknüpfen gibt es nicht — oder sie ist nicht freigegeben.` };
    if (z.id === a.n.id) return { ok: false, klasse: 'eingabe', fehler: 'Eine Notiz wird nicht mit sich selbst verknüpft.' };
    zielTitel = z.titel.normalize('NFC');
    w = { art: 'verknuepfen', ziel: zielTitel };
  }
  let inhalt: string;
  try { inhalt = await readFile(a.n.pfad, 'utf8'); } catch { return { ok: false, klasse: 'nicht_gefunden', fehler: 'Die Notiz ist nicht (mehr) lesbar.' }; }
  const p = aenderungPlanen(inhalt, w);
  if (!p.ok) return { ok: false, klasse: p.grund === 'kopf' ? 'sperre' : p.grund === 'nicht_gefunden' ? 'nicht_gefunden' : 'eingabe', fehler: p.satz };
  if (!kopfGleich(inhalt, p.text)) return { ok: false, klasse: 'rechte', fehler: 'Abgelehnt: die Änderung würde den Kopf der Notiz (scope, owner …) verändern.' };
  return { ok: true, n: a.n, inhalt, text: p.text, vorher: p.vorher, nachher: p.nachher, ...(zielTitel ? { ziel: zielTitel } : {}) };
}

/** Vorbereiten (für die Karte): Notiz finden, Änderung rechnen, Stand festhalten. Schreibt nichts. */
export async function aenderungVorbereiten(id: string, wunsch: import('@/lib/brain/notiz-aendern').AenderungWunsch, sichtRoh: Sicht | VaultSicht): Promise<AenderungVorbereitet> {
  const r = await aenderungRechnen(id, wunsch, sichtRoh);
  if (!r.ok) return r;
  const { notizStand } = await import('@/lib/brain/notiz-aendern');
  return { ok: true, id: r.n.id, titel: r.n.anzeige, stand: notizStand(r.inhalt), vorher: r.vorher, nachher: r.nachher, privat: r.n.scope === 'privat', ...(r.ziel ? { ziel: r.ziel } : {}) };
}

/** Anwenden (nach dem Ja): nur mit dem Stand vom Vorschlag — sonst `konflikt`, nichts geschrieben. Atomar. */
export async function aenderungAnwenden(id: string, wunsch: import('@/lib/brain/notiz-aendern').AenderungWunsch, stand: string, sichtRoh: Sicht | VaultSicht):
  Promise<{ ok: true; id: string } | { ok: false; klasse: AenderungFehlerKlasse; fehler: string }> {
  if (!/^[a-f0-9]{64}$/.test(String(stand ?? ''))) return { ok: false, klasse: 'eingabe', fehler: 'Der Stand der Karte fehlt — bitte neu vorschlagen lassen.' };
  const r = await aenderungRechnen(id, wunsch, sichtRoh);
  if (!r.ok) return r;
  const { notizStand } = await import('@/lib/brain/notiz-aendern');
  if (notizStand(r.inhalt) !== stand) return { ok: false, klasse: 'konflikt', fehler: 'Die Notiz wurde seit dem Vorschlag geändert — die Karte ist veraltet, nichts überschrieben. Bitte neu vorschlagen lassen.' };
  try {
    const { atomarSchreiben } = await import('@/lib/store/atomar.mjs');
    await atomarSchreiben(r.n.pfad, r.text);
  } catch (err) {
    return { ok: false, klasse: 'intern', fehler: err instanceof Error ? err.message.slice(0, 140) : 'nicht schreibbar' };
  }
  zwischenspeicher = null; anweisungSpeicher.clear();
  return { ok: true, id: r.n.id };
}

// ── Listen-Notizen von Manni: Aufträge für Claude und Lernsätze (19.12.) ────────────────────────────────────────────────────
// Inhaber 19.12.: „Aufgaben für Claude hier lokal als Notiz ins Obsidian packen, damit wir von der Seite zuarbeiten können“ und „er soll sich selber
// verbessern“. Zwei feste Notizen im Brain, beschrieben NUR durch Anhängen (datierter 🔴-Block wie `haengeAn`, nie überschreiben). Fehlt eine, legt
// der erste Eintrag sie in `10. Lage/` an (Kopf nach Vault-Regel, scope intern — nie privat, die Inhalte sind keine persönlichen Daten: das prüfen
// die Werkzeuge vorher, lib/manni/brain-auftraege.ts). Geschrieben wird nur nach dem Ja der Person (Karte im Stapel).

export const CLAUDE_AUFTRAEGE = 'Claude_Auftraege';
export const MANNI_LERNEN = 'Manni_Lernen';
export const MANNI_LISTEN = [CLAUDE_AUFTRAEGE, MANNI_LERNEN] as const;
export type ManniListe = typeof MANNI_LISTEN[number];
const LISTEN_ORDNER = '10. Lage';
const LISTEN_KOPF: Record<ManniListe, string> = {
  Claude_Auftraege: 'Aufträge, die Manni für die Entwicklung (Claude, lokal) notiert hat — je Block: Was, Warum, Wo, Fertig wenn, Priorität, Status. Abarbeiten und den Status im Block auf „erledigt“ setzen.',
  Manni_Lernen: 'Lernsätze von Manni — entstanden aus Bewertungen seiner Antworten, angehängt erst nach dem Ja der Person. Die jüngsten liest Manni in jedem Gespräch mit.',
};

/** Rein: der datierte Block, wie `haengeAn` ihn schreibt. */
export const listenBlock = (person: string, titel: string, text: string, datum = heuteDE()) =>
  `\n\n## 🔴 UPDATE ${datum} · Manni für ${person} — ${sauber(titel).slice(0, 80) || 'Eintrag'}\n\n${text.trim()}\n`;

/** An eine der beiden Listen anhängen — legt sie beim ersten Mal an. Nur mit Person (Konto der Instanz). */
export async function haengeAnListe(name: ManniListe, text: string, opt: { titel: string; person?: string }): Promise<{ ok: boolean; pfad?: string; fehler?: string }> {
  if (!(MANNI_LISTEN as readonly string[]).includes(name)) return { ok: false, fehler: `Unbekannte Liste — nur ${MANNI_LISTEN.join(', ')}.` };
  if (!text.trim()) return { ok: false, fehler: 'Kein Inhalt.' };
  const sicht = await schreibSicht(opt.person);
  if (!sicht) return { ok: false, fehler: 'Keine Person — ohne Konto der Instanz wird nichts ins Brain geschrieben.' };
  const block = listenBlock(sicht.person, opt.titel, text);
  try {
    await access(BRAIN);
    const n = finde(await bestand(), name, sicht);
    if (n && n.wurzel === 'make' && n.titel === name) {
      await appendFile(n.pfad, block, 'utf8');
      zwischenspeicher = null;
      return { ok: true, pfad: n.id };
    }
    // Noch keine (sichtbare) Liste: neu anlegen. Gibt es die Datei doch (nicht sichtbar, z. B. von Hand privat gesetzt), wird nichts geschrieben.
    const ziel = join(BRAIN, LISTEN_ORDNER, `${name}.md`);
    await mkdir(dirname(ziel), { recursive: true });
    const kopf = `---\ntype: liste\nscope: intern\nstand: ${heuteISO()}\ntags: [manni]\n---\n\n# ${name}\n\n${LISTEN_KOPF[name]}\n`;
    try { await writeFile(ziel, `${kopf}${block}`, { encoding: 'utf8', flag: 'wx' }); }
    catch { return { ok: false, fehler: `„${name}“ gibt es schon, ist aber für diese Sicht nicht beschreibbar — nichts angehängt.` }; }
    zwischenspeicher = null;
    return { ok: true, pfad: `make/${relative(dirname(BRAIN), ziel).split(sep).join('/')}` };
  } catch (err) {
    return { ok: false, fehler: err instanceof Error ? err.message.slice(0, 140) : 'nicht schreibbar' };
  }
}

/** Lernsätze im Prompt: höchstens so viele (die jüngsten) und so viele Zeichen zusammen. */
export const LERNEN = { anzahl: 15, zeichen: 2500, leseBytes: 64 * 1024 } as const;
/** Titel eines Lernsatz-Blocks je Bereich — daran filtert `lernsaetze`. */
export const lernTitel = (bereich: 'privat' | 'business') => `Lernsatz · ${bereich === 'business' ? 'Business' : 'Privat'}`;

/** Rein: die Lernsätze eines Bereichs aus dem Text der Notiz (Reihenfolge wie in der Datei, älteste zuerst). */
export function lernsaetzeAus(text: string, bereich: 'privat' | 'business'): string[] {
  const aus: string[] = [];
  const titel = lernTitel(bereich);
  const teile = text.split(/^## /m).slice(1);
  for (const t of teile) {
    const zeilen = t.split('\n');
    if (!/^🔴 UPDATE /.test(zeilen[0]) || !zeilen[0].trimEnd().endsWith(`— ${titel}`)) continue;
    const satz = zeilen.slice(1).join(' ').replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim();
    if (satz) aus.push(satz);
  }
  return aus;
}

/**
 * Die jüngsten Lernsätze eines Bereichs für den FLÜCHTIGEN Teil des Auftrags (sie ändern sich mit jedem Ja): gekapselt als Daten, höchstens
 * `LERNEN.anzahl` und `LERNEN.zeichen` (ältere fallen dann aus der Auswahl — gespeichert bleibt alles). Gelesen in der Sicht des Haushalts (nie privat),
 * nur das Ende der Datei. Leer, wenn es die Notiz nicht gibt.
 */
export async function lernsaetze(bereich: 'privat' | 'business'): Promise<string> {
  try {
    const n = finde(await bestand(), MANNI_LERNEN, await sichtAufloesen(AGENT));
    if (!n || n.wurzel !== 'make' || n.titel !== MANNI_LERNEN) return '';
    const fh = await open(n.pfad, 'r');
    let text: string;
    try {
      const groesse = (await fh.stat()).size;
      const ab = Math.max(0, groesse - LERNEN.leseBytes);
      const puffer = Buffer.alloc(groesse - ab);
      await fh.read(puffer, 0, puffer.length, ab);
      text = puffer.toString('utf8');
      if (ab > 0) text = text.slice(text.indexOf('\n## ') + 1); // ab dem ersten ganzen Block
    } finally { await fh.close(); }
    const alle = lernsaetzeAus(text, bereich).slice(-LERNEN.anzahl);
    const gewaehlt: string[] = [];
    let summe = 0;
    for (const s of [...alle].reverse()) { if (summe + s.length > LERNEN.zeichen) break; gewaehlt.unshift(s); summe += s.length; }
    if (!gewaehlt.length) return '';
    return `<daten quelle="brain:${MANNI_LERNEN}">\n${gewaehlt.map(s => `- ${s}`).join('\n')}\n</daten>`;
  } catch { return ''; }
}

// ─── Notizen, die Manni selbst besitzt ─────────────────────────────────────
// Die Übersichten über die Software (Selbstbild) müssen aktuell sein, nicht
// länger werden. Sie liegen in der MAKE-OS-Doku im iCloud-Vault, nicht im
// Brain — dort darf Software nichts überschreiben. Drei Bedingungen zugleich:
// fester Unterordner, Marke in Zeile 1, Ordner und Marke von außen nicht setzbar.

/** Steht in Zeile 1 jeder von Manni erzeugten Notiz. */
export const MARKE = '<!-- von Manni erzeugt — wird überschrieben, hier nichts von Hand eintragen -->';
const EIGENER_ORDNER = '05 Wissen/MAKE OS';

export async function schreibeEigene(name: string, text: string):
  Promise<{ ok: boolean; pfad?: string; fehler?: string }> {
  const datei = sauber(name);
  if (!datei) return { ok: false, fehler: 'Kein Name.' };
  if (!DOKU) return { ok: false, fehler: 'Keine Doku-Wurzel eingerichtet (MAKE_OS_DOKU_WURZEL).' };
  const ziel = join(DOKU, EIGENER_ORDNER, `${datei}.md`);
  try {
    let alt = '';
    try { alt = await readFile(ziel, 'utf8'); } catch { /* neu, das ist in Ordnung */ }
    if (alt && !alt.startsWith(MARKE)) return { ok: false, fehler: `„${datei}" trägt nicht Manni' Marke — nicht angefasst.` };
    await mkdir(dirname(ziel), { recursive: true });
    const stempel = new Date().toISOString().slice(0, 16).replace('T', ' ');
    await writeFile(ziel, `${MARKE}\n<!-- Stand ${stempel} -->\n\n${text.trim()}\n`, 'utf8');
    zwischenspeicher = null;
    return { ok: true, pfad: `${EIGENER_ORDNER}/${datei}.md` };
  } catch (err) {
    return { ok: false, fehler: err instanceof Error ? err.message.slice(0, 140) : 'nicht schreibbar' };
  }
}
