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
}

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
  };
}

/** Satz für die Anzeige am Beleg: „Über Brevo gesendet am 14.11.2026 an k***@beispiel.de“ bzw. „unklar“. */
export function belegBrevoText(s: BelegBrevoStand | undefined): string | null {
  if (!s) return null;
  const tag = new Date(s.am).toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric' });
  return s.zustand === 'gesendet'
    ? `Über Brevo gesendet am ${tag}${s.an ? ` an ${s.an}` : ''}`
    : `Versand über Brevo am ${tag} unklar — bitte im Brevo-Protokoll nachsehen`;
}
