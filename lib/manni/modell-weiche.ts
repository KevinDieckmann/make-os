// ─── Modell-Weiche im Manni-Gespräch (23.12., Kosten-Paket Punkt 3) — rein, getestet in tests/manni-modell-weiche.test.ts ───────────────────
// Eine reine LESE-Frage („Wie steht die Pipeline?“, „Was steht heute an?“, „Wer hat geantwortet?“) braucht kein großes Modell: sie liest,
// fasst zusammen und zeigt. Sie geht an die Stufe „schnell“ (Haiku 5.5, rund ein Zwanzigstel des Preises). Alles, was schreibt, plant,
// entwirft, rät oder abwägt, bleibt bei der Gesprächsstufe (Sonnet). Im Zweifel IMMER die Gesprächsstufe — Qualität vor Kosten.
//
// Abschalten: `MAKE_OS_MANNI_WEICHE=aus` (Umgebung der Instanz). Caches gelten je Modell — der Wechsel kostet beim nächsten großen Zug einmal
// das Neuschreiben des Caches; das ist billiger als ein ungecachter Sonnet-Zug (Haiku-Eingabe 0,10 $ gegen Sonnet-Cache-Lesen 0,20 $ je Mio.).

export type GespraechsStufe = 'schnell' | 'gespraech';

export interface WeicheEingabe {
  text: string;
  /** Anhang, laufender Ablauf, mitgeschickter Kontext — dann nie „schnell“. */
  anhang?: boolean;
  ablauf?: boolean;
  /** Die getroffenen Bereiche der Werkzeug-Wahl. */
  bereiche?: readonly string[];
  umgebung?: string;
}

/** Bereiche, in denen auch eine Frage meist zu einem Entwurf oder einer Abwägung führt. */
const NIE_SCHNELL = new Set(['kampagne-gespraeche', 'mehrkanal', 'brain-aendern', 'lernen', 'meeting', 'liquiplan']);

const FRAGE = /^(wie|was|wer|wann|wo|welche[rsmn]?|wieviele?|wie viele?|zeig|liste|gibt es|habe ich|haben wir|hab ich|ist|sind|steht|stehen|hat|haben|kommt|kommen|läuft|laeuft)(?![\p{L}])/iu;
const HANDELN = new RegExp([
  'schreib', 'entw(u|ü|ue)rf', 'formulier', 'erstell', 'anleg', 'leg\\s.{0,80}\\san(?![\\p{L}])', 'plan', 'bereite', 'vorbereit', 'schick', 'send', 'mach',
  'änder', 'aender', 'trag', 'setz', 'verschieb', 'lösch', 'loesch', 'buch', 'start', 'merk', 'notier', 'erinner', 'antworte', 'beantwort',
  'warum', 'wieso', 'weshalb', 'analysier', 'bewert', 'vergleich', 'strategi', 'empfiehl', 'empfehl', 'rat(e|en)?(?![\\p{L}])', 'soll(te)? (ich|wir)',
  'würdest', 'wuerdest', 'idee', 'vorschlag', 'verbesser', 'prüf', 'pruef', 'kläre?', 'klaer', 'fass\\s.{0,30}zusammen', 'gib\\s.{0,20}ab', 'übernimm', 'uebernimm',
  // 23.12. (Prüfgespräche): Handlungswörter, die vorher fehlten — „Brich … ab“, „Block mir …“, „Übergib …“ liefen sonst an die Lesestufe.
  'brich', 'abbrech', 'abbruch', 'block', 'übergib', 'uebergib', 'übergeb', 'uebergeb', 'mahn', 'fass\\s.{0,40}\\snach', 'nachfass', 'hak', 'stopp', 'beend', 'erledig',
  'halt\\s.{0,40}\\sfest', 'festhalt', 'absag', 'sag\\s.{0,30}\\sab(?![\\p{L}])', 'verkn(ü|ue)pf', 'zuordn', 'ordne', 'schieb', 'freigeb', 'gib\\s.{0,30}\\sfrei', 'ruf\\s.{0,30}\\san(?![\\p{L}])', 'anruf', 'werte?\\s.{0,40}\\saus(?![\\p{L}])', 'auswert', 'bau', 'füll', 'fuell', 'zieh',
].map(w => `(?<![\\p{L}])${w}`).join('|'), 'iu');

/** Welche Stufe der Zug bekommt. Reine Lesefrage = kurz, als Frage gestellt, ohne Handlungswort, ohne Anhang/Ablauf. */
export function gespraechsStufe(e: WeicheEingabe): GespraechsStufe {
  if ((e.umgebung ?? '').trim().toLowerCase() === 'aus') return 'gespraech';
  const t = e.text.trim();
  if (!t || t.length > 160 || e.anhang || e.ablauf) return 'gespraech';
  if ((e.bereiche ?? []).some(b => NIE_SCHNELL.has(b))) return 'gespraech';
  if (t.split(/[.?!]\s/).length > 2) return 'gespraech';
  // 23.12.: eine Frage mit einem zweiten Satz dahinter („Welche …? Brich …“) ist nie eine reine Lesefrage.
  if (/[?!.]\s+\S/.test(t)) return 'gespraech';
  if (!(FRAGE.test(t) || t.endsWith('?'))) return 'gespraech';
  if (HANDELN.test(t)) return 'gespraech';
  return 'schnell';
}
