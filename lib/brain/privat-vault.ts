// ─── Privat-Vault: reine Regeln (24.12., PLAN_2412_REHA_VAULT.md › Block A) ──────────────────────────────────────────────────────
// Inhaber 24.12.: „In Obsidian einen eigenen privaten Bereich, der niemals mit Business kollidieren darf.“
// Aufbau (Ziel `privatVaultZiel` in lib/brain/vault-ziel.ts, Server lib/brain/privat-vault-server.ts):
//   <MAKE_VAULT_PRIVAT_DIR>/<speicher>/…   die Notizen EINER Person (Speichername aus dem Konto, nie feste Namen)
//   <MAKE_VAULT_PRIVAT_DIR>/Gemeinsam/…    die gemeinsamen Notizen des Haushalts
// Eine Person sieht NUR ihren Ordner + `Gemeinsam/`. Ein Ordner `Gesundheit/` (an beliebiger Stelle) bzw. das Stichwort `gesundheit` im Kopf
// = Gesundheitsbezug (Art. 9): an Manni nur mit der Einwilligung (b).
// Pfade sieht die Person relativ: „Reha/Tagebuch.md“ = eigener Ordner, „Gemeinsam/Einkauf.md“ = gemeinsam. Keine `..`, keine absoluten Pfade,
// keine versteckten Teile, nur `.md`, Längen begrenzt — alles hier rein geprüft; Symlinks prüft der Server an der Platte.
// Keine Namen, keine Gesundheitsangaben im Code (Plattform-Regel).

export const PRIVAT_GEMEINSAM = 'Gemeinsam';
export const PRIVAT_GESUNDHEIT = 'Gesundheit';

/** Grenzen — darüber Fehler mit Text, nie still gekürzt. */
export const PRIVAT_GRENZEN = {
  /** Zeichen des ganzen relativen Pfads. */
  pfad: 240,
  /** Zeichen je Ordner-/Dateiname. */
  segment: 100,
  /** Ordnertiefe unter dem Personen- bzw. Gemeinsam-Ordner (Datei eingeschlossen). */
  tiefe: 8,
  /** Zeichen je neuem Text (anlegen bzw. anhängen). */
  text: 20_000,
  /** Bytes je Notiz nach dem Schreiben — größere Notizen bleiben in Obsidian. */
  datei: 1_000_000,
  /** Zeichen, die eine gelesene Notiz an Manni gibt (darüber sichtbar „gekürzt“ mit Hinweis). */
  lesen: 12_000,
  /** Dateien, die eine Suche höchstens ansieht (darüber gezählt „nicht durchsucht“). */
  dateien: 5_000,
  /** Treffer je Suche. */
  treffer: 8,
  /** Einträge der Liste „neueste“. */
  liste: 30,
  /** Zeichen der Suchfrage. */
  frage: 200,
} as const;

const SPEICHERNAME = /^[a-z0-9-]{1,40}$/;
// Steuerzeichen, Pfad-/Laufwerkszeichen und was Obsidian in Namen nicht mag.
const VERBOTEN = /[\u0000-\u001f\u007f\\:*?"<>|#^[\]]/;

/** Der eigene Ordnername einer Person — oder null (ungültig, oder kollidiert mit „Gemeinsam“ auf Dateisystemen ohne Groß/Klein). */
export function privatOrdnerName(person: unknown): string | null {
  if (typeof person !== 'string' || !SPEICHERNAME.test(person)) return null;
  if (person.toLowerCase() === PRIVAT_GEMEINSAM.toLowerCase()) return null;
  return person;
}

export const istGesundheitSegment = (s: string) => s.normalize('NFC').toLowerCase() === PRIVAT_GESUNDHEIT.toLowerCase();

export interface PrivatOrt {
  ok: true;
  wurzel: 'eigen' | 'gemeinsam';
  /** Teile unter dem Personen- bzw. Gemeinsam-Ordner (letzter = Dateiname mit `.md`). */
  teile: string[];
  /** So sieht die Person den Pfad (eigener Ordner ohne Vorsatz, gemeinsam mit „Gemeinsam/“). */
  anzeige: string;
  /** Liegt die Notiz in einem Ordner `Gesundheit/`? */
  gesundheit: boolean;
}
export type PrivatPfad = PrivatOrt | { ok: false; fehler: string };

/** Relativen Pfad einer Person prüfen und zerlegen (rein). */
export function privatPfadPruefen(roh: unknown, person: string): PrivatPfad {
  if (typeof roh !== 'string') return { ok: false, fehler: 'Pfad fehlt.' };
  const p = roh.trim().normalize('NFC');
  if (!p) return { ok: false, fehler: 'Pfad fehlt.' };
  if (p.length > PRIVAT_GRENZEN.pfad) return { ok: false, fehler: `Pfad zu lang (höchstens ${PRIVAT_GRENZEN.pfad} Zeichen).` };
  if (p.startsWith('/') || p.startsWith('~') || /^[a-zA-Z]:/.test(p)) return { ok: false, fehler: 'Nur relative Pfade im privaten Bereich (kein absoluter Pfad).' };
  if (VERBOTEN.test(p)) return { ok: false, fehler: 'Der Pfad enthält Zeichen, die im privaten Bereich nicht erlaubt sind.' };
  const teile = p.split('/');
  for (const t of teile) {
    if (!t.trim()) return { ok: false, fehler: 'Leerer Ordnername im Pfad.' };
    if (t === '.' || t === '..') return { ok: false, fehler: 'Pfade mit „.“ oder „..“ sind nicht erlaubt.' };
    if (t.startsWith('.')) return { ok: false, fehler: 'Versteckte Ordner/Dateien sind nicht erlaubt.' };
    if (t !== t.trim()) return { ok: false, fehler: 'Ordner-/Dateinamen dürfen nicht mit Leerzeichen beginnen oder enden.' };
    if (t.length > PRIVAT_GRENZEN.segment) return { ok: false, fehler: `Name zu lang (höchstens ${PRIVAT_GRENZEN.segment} Zeichen je Teil).` };
  }
  let wurzel: PrivatOrt['wurzel'] = 'eigen';
  let rest = teile;
  if (rest[0].toLowerCase() === PRIVAT_GEMEINSAM.toLowerCase()) { wurzel = 'gemeinsam'; rest = rest.slice(1); }
  else if (rest[0] === person) rest = rest.slice(1);
  if (!rest.length) return { ok: false, fehler: 'Welche Notiz? Der Pfad endet bei einem Ordner.' };
  if (rest.length > PRIVAT_GRENZEN.tiefe) return { ok: false, fehler: `Zu tief verschachtelt (höchstens ${PRIVAT_GRENZEN.tiefe} Ebenen).` };
  const datei = rest[rest.length - 1];
  if (!datei.endsWith('.md') || datei.length <= 3) return { ok: false, fehler: 'Nur Markdown-Notizen (Dateiname endet auf .md).' };
  return {
    ok: true, wurzel, teile: rest,
    anzeige: (wurzel === 'gemeinsam' ? `${PRIVAT_GEMEINSAM}/` : '') + rest.join('/'),
    gesundheit: rest.slice(0, -1).some(istGesundheitSegment),
  };
}

/** Kopf (YAML) bzw. `#gesundheit` im Text = Gesundheitsbezug, auch außerhalb des Ordners (rein). */
export function textGesundheit(text: string): boolean {
  const kopf = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? '';
  if (/^\s*(tags?|type|typ|kategorie|bereich)\s*:.*\bgesundheit\b/im.test(kopf) || /^\s*-\s*gesundheit\s*$/im.test(kopf)) return true;
  return /(^|\s)#gesundheit\b/i.test(text);
}

/** Ist diese (geprüfte) Notiz gesundheitsbezogen — Ordner ODER Text? */
export const istGesundheitNotiz = (ort: Pick<PrivatOrt, 'gesundheit'>, text = ''): boolean => ort.gesundheit || textGesundheit(text);

/** Was der Lauf mitbringen muss, damit Manni den Privat-Vault überhaupt anfasst (rein). */
export interface PrivatLauf {
  person?: string | null;
  /** Sicht des Gesprächs bzw. Bereich der Karte bei der Freigabe. */
  sicht?: 'privat' | 'business' | null;
  /** Aufruf eines Agenten/Heads (`WerkzeugKontext.herkunft`) — nie. */
  herkunft?: string | null;
  /** Hintergrundlauf des Takts — nie. */
  hintergrund?: boolean;
  /** Konto-Sicht: im Haushalt, nicht „nur Business“/Team. */
  konto?: { imHaushalt: boolean; privat: boolean; operativ?: boolean } | null;
}

export const PRIVAT_NUR_PRIVAT = 'Den privaten Bereich im Brain gibt es nur im Modus Privat — oben auf Privat wechseln.';
export const PRIVAT_KEINE_PERSON = 'Nicht ausgeführt: Der private Bereich braucht eine angemeldete Person (kein Systemlauf).';
export const PRIVAT_KEIN_LAUF = 'Nicht ausgeführt: Der private Bereich ist nie Teil eines Agenten- oder Hintergrundlaufs.';
export const PRIVAT_KEIN_KONTO = 'Den privaten Bereich gibt es nur für volle Mitglieder des Haushalts mit Bereich Privat.';

/** Warum dieser Lauf den Privat-Vault nicht anfassen darf — oder null (rein, fail-closed). */
export function privatLaufSperre(l: PrivatLauf): { klasse: 'rechte' | 'sperre'; text: string } | null {
  if (!l.person) return { klasse: 'rechte', text: PRIVAT_KEINE_PERSON };
  if (l.hintergrund || l.herkunft) return { klasse: 'sperre', text: PRIVAT_KEIN_LAUF };
  if (l.sicht !== 'privat') return { klasse: 'sperre', text: PRIVAT_NUR_PRIVAT };
  if (!l.konto || !l.konto.imHaushalt || !l.konto.privat || l.konto.operativ) return { klasse: 'rechte', text: PRIVAT_KEIN_KONTO };
  if (!privatOrdnerName(l.person)) return { klasse: 'rechte', text: PRIVAT_KEIN_KONTO };
  return null;
}

/** Kopf einer neu angelegten Notiz — Abwehr in der Tiefe: landete sie je im Business-Vault, sähe sie dort nur die Person (rein). */
export function neuerKopf(person: string, wurzel: PrivatOrt['wurzel'], heute: string): string {
  return wurzel === 'eigen'
    ? `---\nscope: privat\nowner: ${person}\nangelegt: ${heute}\n---\n`
    : `---\nscope: privat\nbereich: gemeinsam\nangelegt: ${heute}\n---\n`;
}

/** Text für „anlegen“ bzw. „anhängen“ prüfen (rein). */
export function privatTextPruefen(text: unknown): { ok: true; text: string } | { ok: false; fehler: string } {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, fehler: 'Der Text fehlt.' };
  if (text.length > PRIVAT_GRENZEN.text) return { ok: false, fehler: `Text zu lang (${text.length} Zeichen, höchstens ${PRIVAT_GRENZEN.text}) — bitte in mehreren Teilen.` };
  return { ok: true, text: text.replace(/\r\n/g, '\n').trimEnd() };
}

/** Anhängen an vorhandenen Inhalt (rein): Leerzeile dazwischen, Zeilenende am Schluss. */
export function angehaengt(alt: string, text: string): string {
  const basis = alt.endsWith('\n') ? alt : `${alt}\n`;
  return `${basis}\n${text}\n`;
}
