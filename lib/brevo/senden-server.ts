// ─── Brevo — EINE Mail aus einer Vorlage an EINEN Kontakt (Server, 13.11.2026 spät) ─────────────────────────────────────────────────────────
// Kevin 13.11. spät: „Brevo ist nur noch Versand über die Schnittstelle“ — gesendet wird vorerst NUR per Klick (Akte bzw. Werkstatt-Freigabe →
// derselbe Weg). Später docken Automatik (Werkstatt) und Webhook (Ereignisse per messageId, `mailEreignisAnhaengen` in lib/brevo/vorlagen.ts) an.
//
// Prüfungen VOR dem Senden (alle serverseitig; der Browser fragt vorher nur zurück):
//   · Brevo eingerichtet und `BREVO_SCHREIBEN=1` (sonst 409 mit Satz)
//   · Vorlage gemerkt und in Brevo aktiv (sonst 409 „in Brevo inaktiv — dort aktivieren“); Name mit „Anwalt“ → `anwaltBestaetigt` Pflicht (409)
//   · Kontakt: Art. 18 (409, `EINGESCHRAENKT_FEHLER`), Werbesperre (409), Mail-Ampel rot (409 mit Grund), eine Adresse
//   · Die ZIELADRESSE (14.11., Sackgassen): trägt eine ANDERE Akte dieselbe Adresse mit Werbesperre oder Art. 18, oder steht die Adresse auf der
//     Sperrliste (Abmeldung/Spam ohne Akte, Löschung) → 409. Die Sperre gilt der Adresse, nicht nur der einen Akte (`zielAdresseGesperrt`).
//   · Platzhalter-Werte nur für Platzhalter der Vorlage (400/413-artig, nie kürzen)
//   · Stundenbudget aller Schreibaufrufe (lib/brevo/schreibbudget.ts über `brevoSchreiben`) — voll → 429, nichts gesendet
//   · Doppelklick: die Route läuft über `einmalig` (anfrageId); dazu hier ein Riegel je Kontakt+Vorlage während des Laufs
//   · Unklar (14.11., M7, lib/brevo/unklar.ts): antwortet Brevo nicht eindeutig (Zeitüberschreitung, 5xx — `sicherUngesendet` false), steht am
//     Kontakt EINE System-Aktivität „Vorlage gesendet? unklar“ (nur `brevoUnklar.vorlageId`); ein neuer Klick derselben Vorlage binnen 24 h → 409
//     `unklar`, außer die Person sagt ausdrücklich `trotzdem`. Eine Rückmeldung von Brevo (Webhook) klärt es (rueckmeldung-server.ts).
// Danach: Aktivität `mail` am Kontakt mit Betreff als Text und der Spur `brevo` (messageId, Vorlage, Kürzel) — NIE der Mailtext.
// Ins Änderungsprotokoll gehen nur Kennung und Feldnamen (aendereKontakte).

import { brevoSchreiben, brevoSchreibenAn, kurzerFehler } from './api';
import { sicherUngesendet } from './automatik';
import { UNKLAR_TEXT, unklarOffen } from './unklar';
import { brevoKonfiguriert, type Umgebung } from './konfig';
import { ladeVorlagen } from './vorlagen-server';
import { brauchtAnwaltBestaetigung, INAKTIV_HINWEIS, MESSAGE_ID_FORM, paramsPruefen, paramsVorbelegen, type BrevoMailSpur, type BrevoVorlage } from './vorlagen';
import { kontakteFuerVerarbeitung, eingeschraenkteKennungen } from '@/lib/crm/verarbeitung';
import { EINGESCHRAENKT_FEHLER } from '@/lib/crm/einschraenkung';
import { kanalStatus, type KanalStatus } from '@/lib/crm/recht';
import { ladeCrm } from '@/lib/crm/speicher';
import { OFFENE_STUFEN } from '@/lib/crm/pipeline';
import { aendereKontakte } from '@/lib/crm/kartei-schreiben';
import { alleAdressen } from '@/lib/crm/emails';
import { sperrlisteLaden, sperrTreffer } from '@/lib/crm/sperrliste';
import { wendeAktivitaetAn, type Kontakt } from '@/lib/make-one/crm';
import { localDay, tagePlus } from '@/lib/zeit';

export type SendenErgebnis =
  | { ok: true; messageId: string; betreff: string; an: string; ampel: KanalStatus }
  | { ok: false; status: number; fehler: string; eingeschraenkt?: true; anwalt?: true; inaktiv?: true; unklar?: true };

type Nein = Extract<SendenErgebnis, { ok: false }>;
const nein = (status: number, fehler: string, extra: Partial<Nein> = {}): Nein => ({ ok: false, status, fehler, ...extra });
const laufend = new Set<string>();
const KONTAKT_ID = /^c-[a-z0-9-]{4,60}$/;
const ADRESSE = /^[^\s@<>"',;]{1,64}@[^\s@<>"',;]{1,190}\.[A-Za-z]{2,24}$/;

/** Der Empfängername — Vor- und Nachname, ohne Steuerzeichen. */
const nameVon = (k: Pick<Kontakt, 'vorname' | 'nachname'>): string => `${k.vorname ?? ''} ${k.nachname ?? ''}`.replace(/[\u0000-\u001f\u007f"<>]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);

/** Prüfen ohne zu senden (auch für die Rückfrage im Browser: Empfänger, Ampel, Vorlage). */
export async function sendenPruefen(o: { kontaktId: unknown; vorlageId: unknown; params?: unknown; anwaltBestaetigt?: unknown; env?: Umgebung }): Promise<
  | { ok: true; kontakt: Kontakt; vorlage: BrevoVorlage; params: Record<string, string>; ampel: KanalStatus }
  | Nein> {
  const env = o.env ?? process.env;
  if (typeof o.kontaktId !== 'string' || !KONTAKT_ID.test(o.kontaktId)) return nein(400, 'Ungültiger Kontakt.');
  if (!brevoKonfiguriert(env)) return nein(409, 'Brevo ist nicht eingerichtet — den Schlüssel trägt der Inhaber auf dem Server ein.');
  if (!brevoSchreibenAn(env)) return nein(409, 'Senden über Brevo ist aus (BREVO_SCHREIBEN) — nichts gesendet.');
  const id = Number(o.vorlageId);
  const vorlage = (await ladeVorlagen()).vorlagen.find(v => v.id === id);
  if (!vorlage) return nein(404, 'Vorlage nicht gefunden — zuerst unter Markttraktion › Mail-Vorlagen „Aus Brevo holen“.');
  if (!vorlage.aktiv) return nein(409, INAKTIV_HINWEIS, { inaktiv: true });
  if (brauchtAnwaltBestaetigung(vorlage) && o.anwaltBestaetigt !== true) return nein(409, 'Diese Vorlage trägt „Anwalt“ im Namen — bitte ausdrücklich bestätigen, dass der Text so raus darf.', { anwalt: true });
  const p = paramsPruefen(vorlage, o.params);
  if (!p.ok) return nein(400, p.fehler);
  const kontakt = (await kontakteFuerVerarbeitung()).find(k => k.id === o.kontaktId);
  if (!kontakt) {
    // Art. 18: eingeschränkte Personen fehlen in der Kartei für die Verarbeitung — sagen, warum.
    if ((await eingeschraenkteKennungen()).has(o.kontaktId)) return nein(409, EINGESCHRAENKT_FEHLER, { eingeschraenkt: true });
    return nein(404, 'Kontakt nicht gefunden.');
  }
  if (kontakt.werbesperre) return nein(409, `Werbesperre seit ${kontakt.werbesperre.seit} — keine Mail.`);
  const crm = await ladeCrm();
  const ampel = kanalStatus(kontakt, 'mail', {
    hatMandat: crm.mandate.some(m => m.status === 'aktiv' && m.kontaktIds.includes(kontakt.id)),
    hatChance: crm.chancen.some(c => OFFENE_STUFEN.includes(c.stufe) && c.kontaktIds.includes(kontakt.id)),
    firma: crm.firmen.find(f => f.id === kontakt.firmaId),
  });
  if (ampel.farbe === 'rot') return nein(409, `Mail-Ampel rot: ${ampel.grund} — nichts gesendet.`);
  if (!kontakt.email || !ADRESSE.test(kontakt.email.trim())) return nein(409, 'Der Kontakt hat keine gültige E-Mail-Adresse.');
  const gesperrt = await zielAdresseGesperrt(kontakt);
  if (gesperrt) return nein(409, gesperrt, gesperrt === EINGESCHRAENKT_FEHLER ? { eingeschraenkt: true } : {});
  // Vorbelegt aus der Akte (Vorname, Nachname, Firma …), was die Person eingibt, gewinnt.
  const firma = kontakt.firmaId ? crm.firmen.find(f => f.id === kontakt.firmaId)?.name : kontakt.firma;
  const params = { ...paramsVorbelegen(vorlage, { vorname: kontakt.vorname, nachname: kontakt.nachname, firma: firma ?? undefined }), ...p.params };
  return { ok: true, kontakt, vorlage, params, ampel };
}

/**
 * Gilt für die Zieladresse eine Sperre, die NICHT an dieser Akte steht? Andere Akten mit derselben Adresse (ganze Kartei, auch Art. 18) und die
 * Sperrliste (Fingerabdrücke, auch ohne Akte). Antwort nur als Satz — nie die Adresse oder die andere Akte.
 */
async function zielAdresseGesperrt(kontakt: Kontakt): Promise<string | null> {
  const adressen = new Set(alleAdressen(kontakt));
  const andere = (await kontakteFuerVerarbeitung({ mitEingeschraenkten: true }))
    .filter(k => k.id !== kontakt.id && alleAdressen(k).some(a => adressen.has(a)));
  if (andere.some(k => k.eingeschraenkt)) return EINGESCHRAENKT_FEHLER;
  if (andere.some(k => k.werbesperre)) return 'Für diese Adresse gilt eine Werbesperre (an einer anderen Akte mit derselben Adresse) — nichts gesendet.';
  // Nur über die Adressen (nicht Name/Firma — sonst sperrt eine gleichnamige Person die andere).
  const sperre = await sperrlisteLaden();
  if ([...adressen].some(email => sperrTreffer(sperre, { email }))) return 'Diese Adresse steht auf der Sperrliste (Abmeldung, Spam-Meldung oder Löschung) — nichts gesendet.';
  return null;
}

/** Senden (nach der Rückfrage im Browser). `person` = Speichername der Sitzung — er steht als `von` an der Aktivität. */
export async function vorlageSenden(o: { person: string; kontaktId: unknown; vorlageId: unknown; params?: unknown; anwaltBestaetigt?: unknown; trotzdem?: unknown; env?: Umgebung; jetzt?: string }): Promise<SendenErgebnis> {
  const env = o.env ?? process.env;
  const g = await sendenPruefen(o);
  if (!g.ok) return g;
  const { kontakt, vorlage, params, ampel } = g;
  const riegel = `${kontakt.id}|${vorlage.id}`;
  if (laufend.has(riegel)) return nein(409, 'Wird gerade gesendet — einen Augenblick.');
  const jetztIso = o.jetzt ?? new Date().toISOString();
  // Ein früherer Versand derselben Vorlage blieb unklar (≤ 24 h, ungeklärt): nicht still doppelt senden — nur mit ausdrücklichem „trotzdem“.
  if (o.trotzdem !== true && unklarOffen(kontakt.aktivitaeten, vorlage.id, Date.parse(jetztIso))) {
    return nein(409, 'Diese Vorlage ging an diesen Kontakt vor Kurzem womöglich schon raus (Brevo antwortete nicht eindeutig) — nur mit „trotzdem senden“ noch einmal.', { unklar: true });
  }
  laufend.add(riegel);
  try {
    const an = kontakt.email!.trim();
    const name = nameVon(kontakt);
    let messageId: string;
    try {
      const r = await brevoSchreiben<{ messageId?: unknown }>('/smtp/email', {
        templateId: vorlage.id,
        to: [{ email: an, ...(name ? { name } : {}) }],
        ...(Object.keys(params).length ? { params } : {}),
      }, { env });
      if (!r) return nein(409, 'Senden über Brevo ist aus (BREVO_SCHREIBEN) — nichts gesendet.');
      const mid = r.json?.messageId;
      // Annahme: 201 mit `messageId` (Referenz). Fehlt sie, war der Versand angenommen — wir vermerken ihn trotzdem, ohne Spur für den Webhook.
      messageId = typeof mid === 'string' && MESSAGE_ID_FORM.test(mid) ? mid : '';
    } catch (e) {
      if (!sicherUngesendet(e)) {
        // Unklar: vermerken (nie Betreff, nie Text, nie Adresse) — ein Fehler beim Vermerk geht ins Log, der Versand bleibt „unklar“ gemeldet.
        await aendereKontakte<{ kontakte: Kontakt[] }>(cur => {
          const f = cur ?? { kontakte: [] };
          const i = f.kontakte.findIndex(x => x.id === kontakt.id);
          if (i < 0) return f;
          f.kontakte[i] = { ...f.kontakte[i], aktivitaeten: [...(f.kontakte[i].aktivitaeten ?? []), { am: jetztIso, art: 'system', text: 'Vorlage gesendet? unklar', von: o.person, brevoUnklar: { vorlageId: vorlage.id } }] };
          return f;
        }, { art: 'person', person: o.person }).catch(err => console.error('[brevo] Vermerk „unklar“ nicht geschrieben:', kurzerFehler(err)));
        return nein(504, UNKLAR_TEXT, { unklar: true });
      }
      const status = (e as { status?: number }).status;
      return nein(status === 429 ? 429 : status === 400 ? 409 : 502, kurzerFehler(e));
    }
    const jetzt = jetztIso;
    const heute = localDay();
    const spur: BrevoMailSpur | undefined = messageId ? { messageId, vorlageId: vorlage.id, ...(vorlage.kuerzel ? { kuerzel: vorlage.kuerzel } : {}) } : undefined;
    const text = `${vorlage.kuerzel ? `${vorlage.kuerzel} · ` : ''}${vorlage.betreff || vorlage.name}`.slice(0, 300);
    await aendereKontakte<{ kontakte: Kontakt[] }>(cur => {
      const f = cur ?? { kontakte: [] };
      const i = f.kontakte.findIndex(x => x.id === kontakt.id);
      if (i < 0) return f;
      f.kontakte[i] = wendeAktivitaetAn(f.kontakte[i], { art: 'mail', text, von: o.person, ...(spur ? { brevo: spur } : {}) }, heute, jetzt, tagePlus);
      return f;
    }, { art: 'person', person: o.person });
    return { ok: true, messageId, betreff: vorlage.betreff, an: name || 'Kontakt', ampel };
  } finally {
    laufend.delete(riegel);
  }
}
