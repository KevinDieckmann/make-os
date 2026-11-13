// ─── Brevo — Newsletter „Als Entwurf an Brevo“ (13.11.2026, rein) ─────────────────────────────────────────────────────────────────────
// Kevin 13.11.: Inhalte bleiben in MAKE OS, versendet wird über Brevo. Eine Newsletter-Ausgabe (Titel, Text, Beiträge) wird auf Klick als ENTWURF
// einer E-Mail-Kampagne in Brevo angelegt bzw. aktualisiert — dieser Körper plant und versendet NIE (kein `scheduledAt`, kein `sendNow`). Versendet wird seit 14.11. nur per Klick mit
// Schalter über lib/brevo/newsletter-versand-server.ts (der einzige Ort mit `sendNow`).
//
// Belegt aus der offiziellen Doku (abgerufen 13.11.2026), Felder unten — was nicht wörtlich dort steht, ist als Annahme markiert:
//   · POST /v3/emailCampaigns — `name`, `subject`, `sender` ({ name, email } oder { id }), `htmlContent`, `recipients.listIds` → 201 `{ id }` —
//     https://developers.brevo.com/reference/createemailcampaign
//   · PUT /v3/emailCampaigns/{campaignId} — dieselben Felder → 204 — https://developers.brevo.com/reference/updateemailcampaign
//   · GET /v3/emailCampaigns/{campaignId} — `status` (draft · sent · archive · queued · suspended · in_process) —
//     https://developers.brevo.com/reference/getemailcampaign
//   · GET /v3/senders — `senders[]` mit `id`, `name`, `email`, `active` — https://developers.brevo.com/reference/getsenders
//   Annahme: Ein PUT auf eine Kampagne, die nicht mehr `draft` ist, ändert eine schon geplante/versendete Kampagne — deshalb nur bei `draft`.
//   Annahme: Ohne `scheduledAt` und ohne Aufruf von `sendNow` bleibt eine neu angelegte Kampagne ein Entwurf (Status `draft`).

import type { Beitrag, NewsletterAusgabe } from '@/lib/crm/typen';

import { fnv16 } from './ausgang';

export interface BrevoAbsender { name: string; email: string }

/** Text sicher für HTML (Inhalt kommt aus MAKE OS, aber kann alles enthalten). */
export const htmlSicher = (t: string): string =>
  t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Nur http(s)-Adressen werden zu Links — alles andere bleibt Text. */
const linkOk = (u: string | undefined): string | null => {
  if (!u) return null;
  try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.toString() : null; } catch { return null; }
};

/** Der Text der Ausgabe als schlichtes HTML: Absätze an Leerzeilen, Zeilenumbrüche als <br>, darunter die gewählten Beiträge. Kein Skript, keine Bilder. */
export function newsletterHtml(a: Pick<NewsletterAusgabe, 'titel' | 'inhalt'>, beitraege: readonly Pick<Beitrag, 'titel' | 'link'>[] = []): string {
  const absaetze = a.inhalt.replace(/\r\n?/g, '\n').split(/\n{2,}/).map(p => p.trim()).filter(Boolean)
    .map(p => `<p>${htmlSicher(p).replace(/\n/g, '<br>')}</p>`);
  const liste = beitraege.length
    ? [`<ul>${beitraege.map(b => { const l = linkOk(b.link); return `<li>${l ? `<a href="${htmlSicher(l)}">${htmlSicher(b.titel)}</a>` : htmlSicher(b.titel)}</li>`; }).join('')}</ul>`]
    : [];
  return ['<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>', `<h1>${htmlSicher(a.titel)}</h1>`, ...absaetze, ...liste, '</body></html>'].join('\n');
}

/**
 * Der Körper für POST/PUT /emailCampaigns. Bewusst NUR diese Felder — nie `scheduledAt`, nie `sendNow`, keine Empfänger aus MAKE OS
 * (die Liste liegt in Brevo; MAKE OS nennt nur ihre Kennung).
 */
export function kampagnenKoerper(o: { a: Pick<NewsletterAusgabe, 'titel' | 'inhalt'>; beitraege?: readonly Pick<Beitrag, 'titel' | 'link'>[]; absender: BrevoAbsender; listId: number }): Record<string, unknown> {
  return {
    name: o.a.titel.slice(0, 200),
    subject: o.a.titel.slice(0, 200),
    sender: { name: o.absender.name, email: o.absender.email },
    htmlContent: newsletterHtml(o.a, o.beitraege ?? []),
    recipients: { listIds: [o.listId] },
  };
}

/** Erster aktiver Absender aus GET /senders (ohne Adresse zählt keiner). */
export function ersterAbsender(json: unknown): BrevoAbsender | null {
  const l = (json as { senders?: unknown } | null)?.senders;
  if (!Array.isArray(l)) return null;
  for (const s of l as Record<string, unknown>[]) {
    if (s && s.active === true && typeof s.email === 'string' && s.email.includes('@')) return { name: typeof s.name === 'string' && s.name.trim() ? s.name.trim().slice(0, 120) : s.email, email: s.email };
  }
  return null;
}

/** Status einer Kampagne aus GET /emailCampaigns/{id} — nur „draft“ darf MAKE OS überschreiben. */
/**
 * Fingerabdruck dessen, was in der Kampagne steht (14.11.): Betreff, HTML und Liste — ohne Absender. „Jetzt versenden“ prüft ihn gegen die Ausgabe in
 * MAKE OS: wer nach dem Übertragen den Text ändert, muss den Entwurf in Brevo erst aktualisieren (es geht nie etwas anderes raus als hier steht).
 */
export function entwurfStand(a: Pick<NewsletterAusgabe, 'titel' | 'inhalt'>, beitraege: readonly Pick<Beitrag, 'titel' | 'link'>[], listId: number): string {
  return fnv16(`${a.titel.slice(0, 200)}\u0000${newsletterHtml(a, beitraege)}\u0000${listId}`);
}

export const kampagneIstEntwurf = (json: unknown): boolean => (json as { status?: unknown } | null)?.status === 'draft';
