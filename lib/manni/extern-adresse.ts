// ─── Manni: „öffne LinkedIn / WhatsApp / ruf an“ — die erlaubten Ziele (19.12.; Wächter `tests/manni-extern-oeffnen.test.ts`) ───────────────
// Rein, ohne Imports — Server UND Browser. EINE Stelle entscheidet, welche Adresse als Knopf unter einer Manni-Antwort stehen darf:
//   · https://www.linkedin.com/in/<profil> (bzw. /pub/…) und die Personensuche https://www.linkedin.com/search/results/people/?keywords=…
//   · https://wa.me/<nur Ziffern> mit höchstens `text`
//   · tel:+<Ziffern>
//   · mailto:<EINE Adresse> mit höchstens `subject` und `body` (nie cc/bcc/to, nie mehrere Empfänger)
// Alles andere fällt weg — auch wenn es aus einem Werkzeug-Ergebnis kommt. Eine Adresse wird NIE aus Text Dritter gebaut (die Bausteine kommen
// aus der Kartei: gespeichertes Profil, Nummer, Mail-Adresse — lib/manni/extern-oeffnen.ts), und auch dann prüft diese Stelle noch einmal:
// im Werkzeug, in /api/kimmi und im Dock vor dem Zeichnen.

export const EXTERN_KANAELE = ['linkedin', 'linkedin-suche', 'whatsapp', 'telefon', 'mail'] as const;
export type ExternKanal = typeof EXTERN_KANAELE[number];
export const istExternKanal = (x: unknown): x is ExternKanal => typeof x === 'string' && (EXTERN_KANAELE as readonly string[]).includes(x);

/** Ein Knopf unter der Antwort: öffnet per Klick (neuer Tab bzw. die App am Handy) — es wird nichts gesendet. */
export interface ExternKnopf {
  kanal: ExternKanal;
  /** Beschriftung („LinkedIn öffnen · Erika Beispiel“). */
  titel: string;
  href: string;
  /** Kurzer Hinweis unter dem Knopf (z. B. Werbesperre). */
  hinweis?: string;
}

/** Höchstens so viele Knöpfe je Antwort. */
export const EXTERN_MAX = 4;
/** Vorausgefüllter Text (WhatsApp/Mail) — höchstens so viele Zeichen (Schema des Werkzeugs; darüber abgelehnt, nie gekürzt). */
export const EXTERN_TEXT_MAX = 1000;

const LINKEDIN_HOSTS = new Set(['www.linkedin.com', 'linkedin.com']);
const MAIL_ADRESSE = /^[A-Za-z0-9._+'-]{1,64}@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,63}$/;
const NUR_PARAMS = (u: URL, erlaubt: readonly string[]) => [...u.searchParams.keys()].every(k => erlaubt.includes(k)) && new Set(u.searchParams.keys()).size === [...u.searchParams.keys()].length;

/** Ist eine Mail-Adresse so schlicht, dass sie ohne Kodierung in einen mailto-Link darf (keine ? & = % / , ; Leerzeichen)? */
export const mailAdresseLinkfaehig = (a: string): boolean => MAIL_ADRESSE.test(a) && !a.includes('..');

/**
 * Welcher Kanal ist diese Adresse — oder `null`, wenn sie nicht erlaubt ist. Die EINE Allowlist (rein, Server und Browser).
 */
export function externArt(href: unknown): 'linkedin' | 'whatsapp' | 'telefon' | 'mail' | null {
  if (typeof href !== 'string' || href.length > 4000 || /[\s\u0000-\u001f\u007f]/.test(href)) return null;
  if (href.startsWith('tel:')) return /^tel:\+[1-9]\d{5,14}$/.test(href) ? 'telefon' : null;
  if (href.startsWith('mailto:')) {
    const [adresse, rest, ...mehr] = href.slice(7).split('?');
    if (mehr.length || !mailAdresseLinkfaehig(adresse)) return null;
    if (rest === undefined) return 'mail';
    try { return NUR_PARAMS(new URL(`https://x.invalid/?${rest}`), ['subject', 'body']) ? 'mail' : null; } catch { return null; }
  }
  let u: URL;
  try { u = new URL(href); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port || u.hash) return null;
  if (LINKEDIN_HOSTS.has(u.hostname)) {
    if (/^\/(in|pub)\/[^/]+\/?$/.test(u.pathname) && !u.search) return 'linkedin';
    if (u.pathname === '/search/results/people/' && NUR_PARAMS(u, ['keywords'])) return 'linkedin';
    return null;
  }
  if (u.hostname === 'wa.me') return /^\/[1-9]\d{6,14}$/.test(u.pathname) && NUR_PARAMS(u, ['text']) ? 'whatsapp' : null;
  return null;
}

export const externErlaubt = (href: unknown): href is string => externArt(href) !== null;

const KANAL_ART: Readonly<Record<ExternKanal, ReturnType<typeof externArt>>> = { linkedin: 'linkedin', 'linkedin-suche': 'linkedin', whatsapp: 'whatsapp', telefon: 'telefon', mail: 'mail' };
const zeile = (s: unknown, n: number) => String(s ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

/** Ein Knopf aus unbekannter Quelle (Antwort des Servers) → geprüfter Knopf oder `null`. Kanal und Adresse müssen zusammenpassen. */
export function externKnopfAus(x: unknown): ExternKnopf | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  if (!istExternKanal(o.kanal) || externArt(o.href) !== KANAL_ART[o.kanal]) return null;
  const titel = zeile(o.titel, 120);
  if (!titel) return null;
  const hinweis = zeile(o.hinweis, 200);
  return { kanal: o.kanal, titel, href: o.href as string, ...(hinweis ? { hinweis } : {}) };
}

/** Liste aus unbekannter Quelle → höchstens `EXTERN_MAX` geprüfte Knöpfe (die letzten). */
export function externKnoepfeAus(x: unknown): ExternKnopf[] {
  if (!Array.isArray(x)) return [];
  return x.map(externKnopfAus).filter((k): k is ExternKnopf => !!k).slice(-EXTERN_MAX);
}

/** Öffnet der Knopf eine Webseite (neuer Tab) oder eine App des Geräts (tel:/mailto:, gleicher Tab)? */
export const externNeuerTab = (href: string): boolean => href.startsWith('https://');
