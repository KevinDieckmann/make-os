// ─── Morgen-Briefing über der Welt › Feeds lesen (18.12., Vision Control Paket B1) — rein, Browser UND Server ─────────────────────────────
// Liest öffentliche Nachrichten-Feeds (RSS 2.0, RSS 1.0/RDF, Atom) OHNE XML-Bibliothek und OHNE fremde Abhängigkeit — linear, mit Grenzen:
//   · nur Titel, Link (http/https), Zeit — Beschreibung, Inhalt, Bilder werden nie gelesen;
//   · CDATA, Entitäten und eingebettete Tags im Titel werden zu reinem Text, Steuerzeichen raus, Länge gedeckelt (Titel 240 Zeichen);
//   · höchstens `MAX_EINTRAEGE` je Feed, das Ganze höchstens `FEED_MAX_ZEICHEN` (der Abruf deckelt die Bytes schon vorher).
// Was hier herauskommt, ist FREMDER TEXT (Regel 6): an ein Modell nur über `fremd()`, nie als Anweisung.

export const MAX_EINTRAEGE = 30;
export const TITEL_MAX = 240;
export const FEED_MAX_ZEICHEN = 600_000;

export interface FeedEintrag { titel: string; link: string; zeit: string | null }

const ENTITAETEN: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', laquo: '«', raquo: '»', bdquo: '„', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', sbquo: '‚', euro: '€', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß' };

/** Entitäten auflösen (benannt, dezimal, hex) — unbekannte bleiben stehen. */
export function entitaetenAus(s: string): string {
  return s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 31 && n < 0x110000 && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : '';
    }
    return ENTITAETEN[e] ?? m;
  });
}

/** Ein Textfeld zu reinem, kurzem Text: CDATA auspacken, Tags raus, Entitäten auf, Leerraum zusammen, Steuerzeichen raus. */
export function reinerText(roh: string, max = TITEL_MAX): string {
  let s = roh.replace(/<!\[CDATA\[/g, '').replace(/\]\]>/g, '');
  // Zweimal: zuerst die maskierten Tags (`&lt;b&gt;`), dann echte — ohne Rückverweise, linear.
  s = entitaetenAus(s).replace(/<[^<>]{0,400}>/g, ' ');
  // Sicherheitsprüfung 19.12. (d3): doppelt maskiertes Markup (`&amp;lt;img …&amp;gt;`) wird erst in der zweiten Runde zum Tag — danach noch
  // einmal Tags entfernen und übrige spitze Klammern neutral machen. Der Titel enthält nie ein „<“ oder „>“.
  s = entitaetenAus(s).replace(/<[^<>]{0,400}>/g, ' ').replace(/</g, '‹').replace(/>/g, '›');
  s = s.replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, ' ').replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

/** Nur http/https, ohne Zugangsdaten, höchstens 600 Zeichen — sonst null. */
export function linkSauber(roh: string | null | undefined): string | null {
  const s = entitaetenAus(String(roh ?? '').replace(/<!\[CDATA\[|\]\]>/g, '').trim());
  if (!s || s.length > 600) return null;
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (u.username || u.password) return null;
    return u.toString();
  } catch { return null; }
}

/** Zeit aus RFC 822 (RSS) oder ISO 8601 (Atom, dc:date) → ISO; Unsinn → null. Zukunft über einen Tag hinaus → null. */
export function zeitAus(roh: string | null | undefined, jetzt = Date.now()): string | null {
  const s = reinerText(String(roh ?? ''), 80);
  if (!s) return null;
  const ms = Date.parse(s);
  if (!Number.isFinite(ms)) return null;
  if (ms > jetzt + 86_400_000 || ms < Date.UTC(2000, 0, 1)) return null;
  return new Date(ms).toISOString();
}

/** Inhalt des ersten Tags `name` (mit Namensraum-Vorsatz erlaubt) in `block` — linear über indexOf. */
function tagInhalt(block: string, namen: readonly string[]): string | null {
  const klein = block.toLowerCase();
  for (const name of namen) {
    let von = 0;
    while (von < klein.length) {
      const i = klein.indexOf(`<${name}`, von);
      if (i < 0) break;
      const nach = klein[i + name.length + 1];
      if (nach !== '>' && nach !== ' ' && nach !== '\t' && nach !== '\n' && nach !== '\r' && nach !== '/') { von = i + 1; continue; }
      const kopfEnde = klein.indexOf('>', i);
      if (kopfEnde < 0) return null;
      if (klein[kopfEnde - 1] === '/') return block.slice(i, kopfEnde + 1); // leeres Tag — den Kopf zurück (Atom-Link)
      const ende = klein.indexOf(`</${name}`, kopfEnde);
      if (ende < 0) return null;
      return block.slice(kopfEnde + 1, ende);
    }
  }
  return null;
}

/** Atom: `<link href="…"/>` mit rel=alternate (oder ohne rel). */
function atomLink(block: string): string | null {
  const klein = block.toLowerCase();
  let von = 0, ersatz: string | null = null;
  while (von < klein.length) {
    const i = klein.indexOf('<link', von);
    if (i < 0) break;
    const ende = klein.indexOf('>', i);
    if (ende < 0) break;
    const kopf = block.slice(i, ende + 1);
    const href = /href\s*=\s*["']([^"']{1,700})["']/i.exec(kopf)?.[1] ?? null;
    const rel = /rel\s*=\s*["']([^"']{1,40})["']/i.exec(kopf)?.[1]?.toLowerCase() ?? null;
    if (href && (!rel || rel === 'alternate')) return href;
    if (href && !ersatz && rel !== 'self') ersatz = href;
    von = ende + 1;
  }
  if (ersatz) return ersatz;
  // RSS: <link>…</link> als Text
  const t = tagInhalt(block, ['link']);
  return t && !t.startsWith('<') ? t : null;
}

/** Die Blöcke `<item>…</item>` bzw. `<entry>…</entry>` — linear. */
function bloecke(xml: string, name: 'item' | 'entry'): string[] {
  const klein = xml.toLowerCase(), raus: string[] = [];
  let von = 0;
  while (raus.length < MAX_EINTRAEGE * 2) {
    const i = klein.indexOf(`<${name}`, von);
    if (i < 0) break;
    const nach = klein[i + name.length + 1];
    if (nach !== '>' && nach !== ' ' && nach !== '\n' && nach !== '\r' && nach !== '\t') { von = i + 1; continue; }
    const ende = klein.indexOf(`</${name}>`, i);
    if (ende < 0) break;
    raus.push(xml.slice(i, ende));
    von = ende + name.length + 3;
  }
  return raus;
}

/** Einen Feed lesen (RSS 2.0 · RSS 1.0/RDF · Atom). Fehlerhafte Einträge fallen weg, nie ein Wurf. */
export function feedLesen(xml: string, jetzt = Date.now()): FeedEintrag[] {
  const text = String(xml ?? '').slice(0, FEED_MAX_ZEICHEN);
  if (!text.includes('<')) return [];
  const atom = !text.toLowerCase().includes('<item') && text.toLowerCase().includes('<entry');
  const raus: FeedEintrag[] = [];
  const gesehen = new Set<string>();
  for (const b of bloecke(text, atom ? 'entry' : 'item')) {
    const titel = reinerText(tagInhalt(b, ['title']) ?? '');
    const link = linkSauber(atom ? atomLink(b) : (tagInhalt(b, ['link']) ?? atomLink(b)));
    if (!titel || !link || gesehen.has(link)) continue;
    gesehen.add(link);
    const zeit = zeitAus(tagInhalt(b, atom ? ['published', 'updated'] : ['pubdate', 'dc:date', 'published', 'updated']), jetzt);
    raus.push({ titel, link, zeit });
    if (raus.length >= MAX_EINTRAEGE) break;
  }
  return raus;
}
