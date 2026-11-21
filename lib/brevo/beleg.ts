// ─── Angebot & Vertrag über Brevo — der reine Teil (client-sicher, 14.11.) ──────────────────────────────────────────────────────────
// Kevin 14.11.: „Abschlüsse bzw. Angebot und Vertragserstellung müssen über MAKE OS laufen und dann zu Brevo und die Mail wird geschickt.“
// Hier steht nur, was Server UND Oberfläche brauchen: Absender-Name, Dateiname, HTML aus unserem Text, die Spur am Verlauf, der Stand am Beleg.
// Der Versand selbst: lib/brevo/beleg-senden.ts (nur Server).

import { UG_NAME } from '@/lib/einheiten';
import { mailSpurSaeubern, type BrevoMailSpur } from './vorlagen';

export type BelegArt = 'angebot' | 'vertrag';
export const BELEG_ARTEN: readonly BelegArt[] = ['angebot', 'vertrag'];
export const BELEG_NAME: Record<BelegArt, string> = { angebot: 'Angebot', vertrag: 'Vertrag' };

/** Der Absender-Name jeder Beleg-Mail über Brevo — immer MAKE Innovation (Kevin 14.11.), auch für Belege einer anderen Gesellschaft. */
export const BELEG_ABSENDER_NAME = UG_NAME;
/** Höchstgröße des PDF-Anhangs (Brevo nimmt mehr — wir bleiben deutlich darunter). */
export const BELEG_PDF_MAX = 8 * 1024 * 1024;

/**
 * Stand des Versands über Brevo am Beleg (`Angebot.versand.brevo`, `Vertrag.versand.brevo`; nur der Server schreibt). `unklar` = die Anfrage ging
 * hinaus, Brevo antwortete nicht eindeutig (Zeitüberschreitung, 5xx) — ein zweiter Klick sendet erst mit „trotzdem“. `an` = Empfänger maskiert.
 */
export interface BelegBrevoStand {
  zustand: 'gesendet' | 'unklar';
  am: string;
  von: string;
  messageId?: string;
  an?: string;
  /**
   * Rückmeldungen von Brevo zu GENAU dieser Mail (14.11., Paket P4; lib/brevo/rueckmeldung-server.ts `belegeAnwenden`) — alle optional, nur
   * vorwärts: der erste Tag gewinnt, nichts wird zurückgenommen. Tage sind Berliner Tage (YYYY-MM-DD). Ein erneutes Senden ersetzt den ganzen
   * Stand (neue messageId) — die Rückmeldungen der alten Mail gelten dann nicht mehr. Der alte Stand kennt die Felder nicht und verwirft sie
   * beim nächsten Schreiben des Belegs (Rückweg: nur die Anzeige fehlt).
   */
  zugestelltAm?: string;
  geoeffnetAm?: string;
  geklicktAm?: string;
  /** Zustellung verzögert (Soft-Bounce) — Brevo versucht es weiter, kein Follow-up. */
  verzoegertAm?: string;
  /** Kam nicht an (Hard-Bounce, ungültige Adresse, blockiert) — legt EIN Follow-up „Adresse prüfen“ an (`fu-bb-<beleg>`). */
  kamNichtAn?: { am: string; art: BelegFehlerArt };
  /** Spam-Beschwerde bzw. Abmeldung über diese Mail — die Werbesperre setzt die Kartei (wie bei jeder Brevo-Mail), hier nur der Vermerk. */
  widerspruch?: { am: string; art: 'spam' | 'abmeldung' };
}

/** Warum eine Beleg-Mail nicht ankam. */
export type BelegFehlerArt = 'hard' | 'blockiert';
const FEHLER_ARTEN: readonly BelegFehlerArt[] = ['hard', 'blockiert'];
const TAG = /^\d{4}-\d{2}-\d{2}$/;

/** Kennung des Follow-ups „kam nicht an — Adresse prüfen“ je Beleg (fest — genau EINS je Beleg). */
export const belegBounceFollowupId = (belegId: string): string => `fu-bb-${belegId}`;

/** Name des Anhangs — „Angebot A-2026-0001.pdf“ (ohne Zeichen, die ein Dateisystem nicht mag). */
export const belegDateiname = (art: BelegArt, nummer: string): string => `${BELEG_NAME[art]} ${nummer}.pdf`.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-');

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Unser Text als HTML — jedes Zeichen maskiert, Absätze als `<p>`, Zeilen als `<br>`. Nie eine Brevo-Vorlage, nie fremdes HTML. */
export function belegMailHtml(text: string): string {
  const absaetze = text.replace(/\r\n?/g, '\n').replace(/\u0000/g, '').split(/\n{2,}/).map(a => a.trim()).filter(Boolean);
  return `<!doctype html><html><body style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#1a1a1a">${absaetze.map(a => `<p>${esc(a).replace(/\n/g, '<br>')}</p>`).join('')}</body></html>`;
}

/**
 * Die Spur einer Beleg-Mail am Verlauf: wie `BrevoMailSpur`, aber `vorlageId: 0` = „eigener Text, keine Brevo-Vorlage“. `mailSpurSaeubern`
 * (lib/brevo/vorlagen.ts) nimmt nur Vorlagen ≥ 1 — dieser Säuberer ergänzt ihn (lib/make-one/crm.ts `brevoSpurSaeubern`). Die Rückmeldungen
 * (zugestellt, geöffnet …) finden die Aktivität über die messageId — auch ohne Vorlage.
 */
export function belegSpurSaeubern(roh: unknown): BrevoMailSpur | undefined {
  if (!roh || typeof roh !== 'object') return undefined;
  const o = roh as Record<string, unknown>;
  if (o.vorlageId !== 0) return undefined;
  const s = mailSpurSaeubern({ ...o, vorlageId: 1, kuerzel: undefined });
  return s ? { ...s, vorlageId: 0 } : undefined;
}

/** Säuberer der Brevo-Spur am Verlauf: Vorlagen-Mail ODER Beleg-Mail (eigener Text). */
export const brevoSpurSaeubern = (roh: unknown): BrevoMailSpur | undefined => mailSpurSaeubern(roh) ?? belegSpurSaeubern(roh);

/** Säuberer für `versand.brevo` (Lesen aus fremden Quellen; der Server schreibt ihn selbst). */
export function belegBrevoStandSaeubern(roh: unknown): BelegBrevoStand | undefined {
  if (!roh || typeof roh !== 'object') return undefined;
  const o = roh as Record<string, unknown>;
  if ((o.zustand !== 'gesendet' && o.zustand !== 'unklar') || typeof o.am !== 'string' || Number.isNaN(Date.parse(o.am)) || typeof o.von !== 'string') return undefined;
  return {
    zustand: o.zustand, am: o.am.slice(0, 30), von: o.von.slice(0, 40),
    ...(typeof o.messageId === 'string' && /^[\x21-\x7e]{1,200}$/.test(o.messageId) ? { messageId: o.messageId } : {}),
    ...(typeof o.an === 'string' && o.an.length <= 200 ? { an: o.an } : {}),
    ...rueckmeldungSaeubern(o),
  };
}

/** Nur die Rückmeldungs-Felder (für den Säuberer oben). */
function rueckmeldungSaeubern(o: Record<string, unknown>): Partial<BelegBrevoStand> {
  const tag = (v: unknown) => (typeof v === 'string' && TAG.test(v) ? v : undefined);
  const r: Partial<BelegBrevoStand> = {};
  for (const k of ['zugestelltAm', 'geoeffnetAm', 'geklicktAm', 'verzoegertAm'] as const) { const t = tag(o[k]); if (t) r[k] = t; }
  const kn = o.kamNichtAn as Record<string, unknown> | undefined;
  if (kn && typeof kn === 'object' && tag(kn.am) && FEHLER_ARTEN.includes(kn.art as BelegFehlerArt)) r.kamNichtAn = { am: kn.am as string, art: kn.art as BelegFehlerArt };
  const w = o.widerspruch as Record<string, unknown> | undefined;
  if (w && typeof w === 'object' && tag(w.am) && (w.art === 'spam' || w.art === 'abmeldung')) r.widerspruch = { am: w.am as string, art: w.art };
  return r;
}

/** Rückmeldungs-Arten, die am Beleg etwas bewirken (Teilmenge von RmArt — hier als Text, damit die Datei client-sicher bleibt). */
export type BelegRueckArt = 'zugestellt' | 'geoeffnet' | 'geklickt' | 'soft' | 'hard' | 'blockiert' | 'spam' | 'abmeldung';

/**
 * Eine Rückmeldung am Stand anwenden (rein, nur vorwärts): der erste Tag je Feld gewinnt; eine Öffnung/ein Klick gilt auch als zugestellt
 * (Brevo meldet „delivered“ nicht immer vor „opened“). Gibt denselben Stand zurück, wenn sich nichts ändert. `blockiert` mit Widerspruch
 * (Abmeldung) kommt als `abmeldung` herein.
 */
export function belegRueckmeldungAnwenden(s: BelegBrevoStand, art: BelegRueckArt, tag: string): BelegBrevoStand {
  if (!TAG.test(tag)) return s;
  const n: BelegBrevoStand = { ...s };
  const setze = (k: 'zugestelltAm' | 'geoeffnetAm' | 'geklicktAm' | 'verzoegertAm') => { if (!n[k]) n[k] = tag; };
  if (art === 'zugestellt') setze('zugestelltAm');
  else if (art === 'geoeffnet') { setze('geoeffnetAm'); setze('zugestelltAm'); }
  else if (art === 'geklickt') { setze('geklicktAm'); setze('geoeffnetAm'); setze('zugestelltAm'); }
  else if (art === 'soft') setze('verzoegertAm');
  else if (art === 'hard' || art === 'blockiert') { if (!n.kamNichtAn) n.kamNichtAn = { am: tag, art }; }
  else if (art === 'spam' || art === 'abmeldung') { if (!n.widerspruch) n.widerspruch = { am: tag, art }; }
  const gleich = (Object.keys(n) as (keyof BelegBrevoStand)[]).every(k => n[k] === s[k]) && Object.keys(n).length === Object.keys(s).length;
  return gleich ? s : n;
}

/** Satz für die Anzeige am Beleg: „Über Brevo gesendet am 14.11.2026 an k***@beispiel.de“ bzw. „unklar“. */
export function belegBrevoText(s: BelegBrevoStand | undefined): string | null {
  if (!s) return null;
  const tag = new Date(s.am).toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric' });
  if (s.zustand !== 'gesendet') return `Versand über Brevo am ${tag} unklar — bitte im Brevo-Protokoll nachsehen`;
  const rueck = belegRueckText(s);
  return `Über Brevo gesendet am ${tag}${s.an ? ` an ${s.an}` : ''}${rueck ? ` · ${rueck.text}` : ''}`;
}

const tagDe = (t: string) => `${t.slice(8, 10)}.${t.slice(5, 7)}.${t.slice(0, 4)}`;

/**
 * Der jüngste Stand der Zustellung als kurzer Satz mit Bedeutung (für `Hinweis`/Farbe): „kam nicht an — Adresse prüfen“ (kritisch) vor
 * Widerspruch (achtung) vor „geöffnet“/„zugestellt“ (gut) vor „verzögert“ (info). null = noch keine Rückmeldung.
 */
export function belegRueckText(s: BelegBrevoStand | undefined): { text: string; art: 'gut' | 'achtung' | 'kritisch' | 'info' } | null {
  if (!s || s.zustand !== 'gesendet') return null;
  if (s.kamNichtAn) return { text: `kam nicht an (${tagDe(s.kamNichtAn.am)}) — Adresse prüfen`, art: 'kritisch' };
  if (s.widerspruch) return { text: s.widerspruch.art === 'spam' ? `als Spam gemeldet (${tagDe(s.widerspruch.am)}) — Werbesperre gesetzt` : `abgemeldet (${tagDe(s.widerspruch.am)}) — Werbesperre gesetzt`, art: 'achtung' };
  if (s.geoeffnetAm) return { text: `geöffnet am ${tagDe(s.geoeffnetAm)}`, art: 'gut' };
  if (s.zugestelltAm) return { text: `zugestellt am ${tagDe(s.zugestelltAm)}`, art: 'gut' };
  if (s.verzoegertAm) return { text: `Zustellung verzögert (${tagDe(s.verzoegertAm)}) — Brevo versucht es weiter`, art: 'info' };
  return null;
}
