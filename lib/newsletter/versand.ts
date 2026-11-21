// ─── Newsletter-Anmeldung — die EINE Bestätigungsmail (nur Server, 30.10., Branch `newsletter-anmeldung`) ──────────────────────────────
// Eiserne Regel 3 („nichts verlässt das System ohne Freigabe“) hat dafür eine zweite dokumentierte Ausnahme neben „Angebot anfordern“
// (lib/crm/angebot-versand.ts) — und genauso eng:
//   · die Freigabe ist die Wahl des Absender-Postfachs durch einen Inhaber (Markttraktion › Marketing › Newsletter › „Anmeldung über die Website“);
//     ohne Absender ist die Anmeldung aus und nichts geht raus
//   · nur die Bestätigungsmail (fester Text aus lib/newsletter/regeln.ts `bestaetigungsMail`: Bitte um Bestätigung, Link, „wenn Sie das nicht waren“,
//     Datenschutz — KEINE Werbung, keine KI, nichts vom Aufrufer)
//   · nur an die Adresse, die die Person selbst eingetragen hat (aus der gespeicherten Anmeldung, nie aus dem Aufruf), höchstens `MAILS_JE_TAG` je Tag
//   · nur mit dem Token GENAU dieser Anmeldung (der Hash muss passen)
//   · gesendet über den vorhandenen Weg der Inbox (`inboxSenden`: Absender = das gewählte Postfach, Art. 18 dort, Spiegel, Protokoll ohne Text)
// Die Funktion nimmt nur die Kennung der Anmeldung, das frische Token und die geprüfte Lage der Instanz. Aufrufer: lib/newsletter/server.ts.

import { adresseMaskiert } from '@/lib/zugang/konten';
import { protokolliere } from '@/lib/store/aenderungsprotokoll';
import { bestaetigungsMail } from './regeln';
import { ANMELDUNGEN, aendereAnmeldung, ladeAnmeldungen, tokenHash } from './speicher';
import type { Bereit } from './server';
import type { NewsletterAnmeldung } from './regeln';

/**
 * Zustell-Vermerke einer früheren Bestätigungsmail (Spur `mailBrevo`, Rückläufer `mailZurueck`, „unklar“ `mailUnklar`, `versandFehler`) fallen beim neuen
 * Versand weg — welche Felder es WIRKLICH waren, steht im Änderungsprotokoll (14.11., nur Feldnamen, nie Werte). `ersetzt`: Felder, die der neue Versand
 * selbst wieder setzt (Brevo: `mailBrevo`) — die stehen ohnehin im Protokoll. Rein.
 */
export function zustellVermerkeWeg(a: NewsletterAnmeldung, ersetzt: readonly string[] = []): string[] {
  return (['versandFehler', 'mailBrevo', 'mailZurueck', 'mailUnklar'] as const).filter(f => a[f] !== undefined && !ersetzt.includes(f));
}

export type VersandErgebnis = { ok: true; ueber: string } | { ok: false; grund: string; /** Brevo-Antwort unklar — nichts nachholen. */ unklar?: true };

export async function bestaetigungsmailSenden(id: string, token: string, b: Bereit): Promise<VersandErgebnis> {
  const a = (await ladeAnmeldungen()).anmeldungen.find(x => x.id === id);
  if (!a || a.bestaetigt || a.gesperrt || !a.tokenHash || a.tokenHash !== tokenHash(token)) return { ok: false, grund: 'Diese Anmeldung wartet nicht (mehr) auf eine Mail.' };
  const link = `${b.website}/newsletter#t=${token}`;
  // Paket 2 (13.11. spät): mit `BREVO_AUTOMATIK=1` geht die Bestätigung über die Brevo-Vorlage (Vorgabe EINW-01, lib/brevo/automatik.ts) — nur,
  // wenn die Vorlage taugt (aktiv, nicht „Anwalt“, Platzhalter `params.link`) und der Empfänger nicht eingeschränkt/gesperrt ist. Sonst, und wenn
  // Brevo die Mail ablehnt, der bisherige Weg über das Postfach (ohne Schalter bit-gleich wie vorher).
  // Ohne Schalter wird das Modul gar nicht erst geladen (bit-gleich, auch im Ablauf).
  const auto = process.env.BREVO_AUTOMATIK === '1' ? await import('@/lib/brevo/automatik') : null;
  if (auto?.automatikAn()) {
    const r = await auto.automatikSenden({
      zweck: 'doi', email: a.email, ...(a.vorname ? { name: a.vorname } : {}), ampel: false, person: 'system',
      werte: { link, vorname: a.vorname, marke: b.marke, verantwortlich: b.verantwortlich, datenschutz_link: b.datenschutzLink ?? undefined },
    }).catch(() => null);
    if (r?.ok) {
      const am = new Date().toISOString();
      const neuFelder = ['mailGesendet', ...(r.messageId ? ['mailBrevo'] : [])];
      let weg: string[] = [];
      await aendereAnmeldung(id, x => { weg = zustellVermerkeWeg(x, neuFelder); const { versandFehler: _v, mailBrevo: _mb, mailZurueck: _mz, mailUnklar: _mu, ...rest } = x; return { ...rest, mailGesendet: am, ...(r.messageId ? { mailBrevo: { messageId: r.messageId, vorlageId: r.vorlage.id } } : {}) }; });
      await protokolliere(ANMELDUNGEN, [{ liste: 'anmeldungen', op: 'geaendert', id, felder: [...neuFelder, ...weg] }], { art: 'system' }).catch(() => { /* nur Protokoll */ });
      return { ok: true, ueber: 'Brevo' };
    }
    // Prüfung 14.11.: Brevo hat die Anfrage bekommen, aber nicht eindeutig geantwortet (5xx, Zeitüberschreitung) — die Mail kann raus sein.
    // Dann KEIN Postfach-Rückfall und kein Nachholen (beides schickte eine zweite Mail mit neuem Link); die Anmeldung zeigt „unklar“.
    // `mailBrevo` bleibt, wie es war. Nur der Rückfall bei SICHER nicht Gesendetem (`ungesendet: true`) bzw. ohne Ergebnis (Fehler vor dem Senden).
    if (r && !r.ok && !r.ungesendet) {
      const grund = `Unklar, ob die Bestätigungsmail ankam — Brevo antwortete nicht eindeutig${r.fehler ? ` (${r.fehler.slice(0, 120)})` : ''}. Nicht noch einmal gesendet; in Brevo prüfen.`;
      await aendereAnmeldung(id, x => { const { versandFehler: _v, ...rest } = x; return { ...rest, mailUnklar: { am: new Date().toISOString(), grund } }; });
      await protokolliere(ANMELDUNGEN, [{ liste: 'anmeldungen', op: 'geaendert', id, felder: ['mailUnklar'] }], { art: 'system' }).catch(() => { /* nur Protokoll */ });
      return { ok: false, grund, unklar: true };
    }
  }
  const mail = bestaetigungsMail({ marke: b.marke, ...(a.vorname ? { vorname: a.vorname } : {}), link, verantwortlich: b.verantwortlich, datenschutzLink: b.datenschutzLink });
  const { inboxSenden } = await import('@/lib/inbox/senden-server');
  let r: { status: number; body: Record<string, unknown> };
  try {
    // `uwgBestaetigt`: die Mail ist die Antwort auf die eigene Anmeldung der Person, fester Text ohne Werbung — die Rückfrage zu § 7 UWG (für
    // frei geschriebene Mails) gilt hier nicht. Art. 18 prüft der Sendeweg trotzdem (eingeschränkte Personen bekommen nie etwas).
    r = await inboxSenden(b.absender.person, {
      neu: { postfach: b.absender.postfach, betreff: mail.betreff }, an: [{ email: a.email, ...(a.vorname ? { name: a.vorname } : {}) }], text: mail.text, uwgBestaetigt: true,
    }, { art: 'system' }, { automatisch: true });
  } catch (err) { r = { status: 502, body: { fehler: err instanceof Error ? err.message.slice(0, 200) : 'Versand gescheitert.' } }; }
  if (r.status !== 200 || r.body.ok !== true) {
    const grund = `Bestätigungsmail nicht verschickt: ${String(r.body.fehler ?? 'unbekannter Fehler').slice(0, 200)}`;
    await aendereAnmeldung(id, x => ({ ...x, versandFehler: grund }));
    return { ok: false, grund };
  }
  const ueber = adresseMaskiert(String(r.body.von ?? ''));
  const am = new Date().toISOString();
  // Über das Postfach: die Spur einer früheren Brevo-Mail (und ihr Rückläufer) gehört nicht zu dieser Mail.
  // Welche Vermerke wegfielen, nennt das Änderungsprotokoll (14.11., nur Feldnamen).
  let weg: string[] = [];
  await aendereAnmeldung(id, x => { weg = zustellVermerkeWeg(x); const { versandFehler: _v, mailBrevo: _mb, mailZurueck: _mz, mailUnklar: _mu, ...rest } = x; return { ...rest, mailGesendet: am }; });
  await protokolliere(ANMELDUNGEN, [{ liste: 'anmeldungen', op: 'geaendert', id, felder: ['mailGesendet', ...weg] }], { art: 'system' }).catch(() => { /* nur Protokoll */ });
  return { ok: true, ueber };
}
