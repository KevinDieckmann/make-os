// ─── Brevo — Job im Takt (Server, 13.11.2026, Paket A + C) ───────────────────────────────────────────────────────────────
// Der Takt (app/api/manni/takt, jede Minute) hält die Kennzahlen frisch: höchstens stündlich ein Abgleich, nur wenn Brevo eingerichtet ist,
// nie in einer Pause nach Fehler/429, nie bei abgelehntem Schlüssel (bis er sich ändert). Nie blockierend: im Hintergrund gestartet;
// Fehler als EINE Zeile `[brevo] …` ohne Werte. Nichts im Seitenpfad. Vorbild: lib/whoop/takt.ts.
// Paket C: dazu alle 15 Min. „Deal gewonnen?“ (Rückfall ohne Webhook, `gewonnenAbgleich`) — nur mit Schalter „CRM in Brevo“ und einer
// Stufe mit Bedeutung „gewonnen“; höchstens `BUDGET_JE_LAUF` Anfragen je Lauf.
// Paket E: der Ausgang MAKE OS → Brevo (`ausgangImTakt`) — nur mit allen Schaltern, höchstens alle 2 Min., Budget je Stunde (lib/brevo/ausgang.ts).
// Newsletter-Liste (14.11.): Abgemeldete/Gesperrte/Eingeschränkte herunter (höchstens alle 10 Min., nur wenn MAKE OS jemanden auf die Liste gesetzt
// hat) und Kennzahlen versendeter Newsletter (stündlich in den ersten 7 Tagen) — lib/brevo/newsletter-liste-server.ts, newsletter-versand-server.ts.
// Rückmeldungen (13.11.): Rückfall für die Eingangs-Schlange der Mail-Rückmeldungen (lib/brevo/rueckmeldung-server.ts) — jede Minute, nur wenn etwas liegt.

import { brevoKonfiguriert } from './konfig';
import { brevoAbgleichen, brevoAbgleichLaeuft, brevoFaellig, ladeBrevoStand } from './abgleich';
import { ladeBrevoEinstellungen } from './einstellungen-server';
import { ausgangImTakt } from './ausgang-server';
import { newsletterListeImTakt } from './newsletter-liste-server';
import { erkennenAn, gewonnenAbgleich, gewonnenAbgleichLaeuft, gewonnenFaellig, ladeGewonnen } from './gewonnen-server';

export async function brevoJobsImTakt(jetzt = Date.now()): Promise<{ gestartet: boolean; gewonnen?: boolean; ausgang?: boolean }> {
  if (!brevoKonfiguriert()) return { gestartet: false };
  const gewonnen = await gewonnenImTakt(jetzt).catch(() => false);
  // Erst herunter vormerken, dann senden — so geht eine Abmeldung im selben Takt raus.
  await newsletterListeImTakt(jetzt).catch(() => 0);
  const ausgang = await ausgangImTakt(jetzt);
  // Kennzahlen versendeter Newsletter (nur lesen, höchstens 3 Anfragen alle 10 Min.) — im Hintergrund, wirft nie.
  void import('./newsletter-versand-server').then(m => m.newsletterKennzahlenImTakt(jetzt)).catch(() => 0);
  // Rückmeldungen (13.11.): liegt etwas in der Eingangs-Schlange (z. B. `after` lief nicht), jetzt abarbeiten — im Hintergrund, wirft nie.
  void import('./rueckmeldung-server').then(m => m.rueckmeldungenImTakt(new Date(jetzt))).catch(() => false);
  if (brevoAbgleichLaeuft()) return { gestartet: false, gewonnen, ausgang };
  const s = await ladeBrevoStand().catch(() => null);
  if (!brevoFaellig(s, jetzt)) return { gestartet: false, gewonnen, ausgang };
  void brevoAbgleichen({ jetzt }).then(r => { if (!r.ok && (r.grund === 'fehler' || r.grund === 'abgelehnt')) console.warn(`[brevo] Abgleich: ${r.fehler ?? 'Fehler'}`); }).catch(e => console.warn(`[brevo] Abgleich: ${e instanceof Error ? e.name : 'Fehler'}`));
  return { gestartet: true, gewonnen, ausgang };
}

/** Paket C: „Deal gewonnen?“ im Hintergrund anstoßen, wenn fällig. Liefert, ob ein Lauf gestartet wurde. */
async function gewonnenImTakt(jetzt: number): Promise<boolean> {
  if (gewonnenAbgleichLaeuft()) return false;
  const { einstellungen } = await ladeBrevoEinstellungen();
  if (!erkennenAn(einstellungen)) return false;
  if (!gewonnenFaellig(await ladeGewonnen(), jetzt)) return false;
  void gewonnenAbgleich({ jetzt }).then(r => { if (!r.ok && r.grund === 'fehler') console.warn(`[brevo] Gewonnen: ${r.fehler ?? 'Fehler'}`); }).catch(e => console.warn(`[brevo] Gewonnen: ${e instanceof Error ? e.name : 'Fehler'}`));
  return true;
}
