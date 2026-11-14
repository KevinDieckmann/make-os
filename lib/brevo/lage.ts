// ─── Brevo — Lage für den Head of IT (13.11.2026, Paket A + C) ──────────────────────────────────────────────────────────
// Nur der eigene Zustand aus `brevo-kennzahlen`, `brevo-gewonnen--<haushalt>` und `brevo-ausgang` (Paket E) — kein Aufruf bei Brevo, nie der Schlüssel, nie Werte,
// nie Firmen/Deals (nur Zähler). Befund rein in lib/hoi/lage.ts.

import type { BrevoLage } from '@/lib/hoi/lage';
import { brevoKonfig, brevoKonfiguriert } from './konfig';
import { ladeBrevoStand } from './abgleich';
import { ladeBrevoEinstellungen } from './einstellungen-server';
import { erkennenAn, gewonnenZaehler } from './gewonnen-server';
import { webhookZaehler } from './webhook';
import { ausgangLage } from './ausgang-server';
import { schreibBudgetLesen } from './schreibbudget';

export async function brevoLage(jetzt = Date.now()): Promise<BrevoLage | null> {
  if (!brevoKonfiguriert()) {
    // Schalter an, Schlüssel fehlt (Prüfung 13.11.) → gelber Befund statt Schweigen.
    const { schalterLesen } = await import('./quelle-server');
    return (await schalterLesen()) ? { eingerichtet: false, zustand: 'nie', erfolgVorMin: null, anfragen: null, quelleOhneEinrichtung: true } : null;
  }
  const s = await ladeBrevoStand();
  const erfolg = s.letzterErfolg ? Date.parse(s.letzterErfolg) : NaN;
  return {
    eingerichtet: true,
    zustand: s.zustand,
    erfolgVorMin: Number.isFinite(erfolg) ? Math.max(0, Math.round((jetzt - erfolg) / 60_000)) : null,
    anfragen: typeof s.anfragen === 'number' ? s.anfragen : null,
    gewonnen: await gewonnenLage(jetzt).catch(() => null),
    ausgang: await ausgangLage(jetzt).catch(() => null),
    schreibBudget: await schreibBudgetLesen(jetzt),
    rueckmeldung: await rueckmeldungLageHoi(jetzt).catch(() => null),
  };
}

/** Rückmeldungen (13.11.): nur Zahlen. „Zuletzt“ = jüngster angenommener Aufruf im Prozess, sonst die letzte verarbeitete Rückmeldung im Bestand. */
async function rueckmeldungLageHoi(jetzt: number): Promise<BrevoLage['rueckmeldung']> {
  const k = brevoKonfig();
  if (!k?.webhookToken) return { eingerichtet: false, letzteVorMin: null, wartend: 0, abgelehnt: 0 };
  const { rueckmeldungLage, rmAufrufe } = await import('./rueckmeldung-server');
  const [l, a] = [await rueckmeldungLage(jetzt), rmAufrufe()];
  const bestand = l.letzteAm ? Date.parse(l.letzteAm) : NaN;
  const letzte = Math.max(a.letzterAngenommen ?? 0, Number.isFinite(bestand) ? bestand : 0);
  return { eingerichtet: true, letzteVorMin: letzte ? Math.max(0, Math.round((jetzt - letzte) / 60_000)) : null, wartend: l.wartend, abgelehnt: a.abgelehnt, nacharbeit: l.nacharbeit };
}

async function gewonnenLage(jetzt: number): Promise<BrevoLage['gewonnen']> {
  const { einstellungen } = await ladeBrevoEinstellungen();
  if (!erkennenAn(einstellungen)) return { an: false, offen: 0, uebergangen: 0, fehlversuche: 0, webhookAbgelehnt: 0, pingVorMin: null };
  const z = await gewonnenZaehler();
  const ping = z.letzterPing ? Date.parse(z.letzterPing) : NaN;
  return {
    an: true, offen: z.offen, uebergangen: z.uebergangen, fehlversuche: z.fehlversuche, webhookAbgelehnt: webhookZaehler().abgelehnt,
    pingVorMin: Number.isFinite(ping) ? Math.max(0, Math.round((jetzt - ping) / 60_000)) : null,
  };
}
