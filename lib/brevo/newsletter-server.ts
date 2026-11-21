// ─── Brevo — Newsletter „Als Entwurf an Brevo“ (Server, 13.11.2026) ─────────────────────────────────────────────────────────────────
// EIN Weg: `newsletterAnBrevo({ id, person })` legt die Ausgabe als ENTWURF einer E-Mail-Kampagne an (POST /emailCampaigns) bzw. aktualisiert
// den schon angelegten Entwurf (PUT /emailCampaigns/{id}), solange er in Brevo noch Entwurf ist. Versendet wird nur in Brevo (Kevin).
// Nur mit eingerichtetem Brevo UND `BREVO_SCHREIBEN=1`, nur mit Newsletter-Liste in den Brevo-Einstellungen und einem aktiven Absender — sonst 409
// mit Satz. Die Kennung der Kampagne merkt sich der Server an der Ausgabe (`brevoEntwurf`, nur über `aendereCrm`; der Bestand-Weg übernimmt sie nie
// aus dem Browser). Ein Lauf je Ausgabe gleichzeitig (Doppelklick → 409). Ins Änderungsprotokoll gehen nur Kennung und Feldname (aendereCrm).
// Regeln des Körpers: lib/brevo/newsletter.ts (rein, Quellen dort).

import { brevoAnfrage, brevoSchreiben, brevoSchreibenAn, kurzerFehler, neuerZaehler } from './api';
import { brevoKonfiguriert, type Umgebung } from './konfig';
import { ladeBrevoEinstellungen } from './einstellungen-server';
import { entwurfStand, ersterAbsender, kampagneIstEntwurf, kampagnenKoerper } from './newsletter';
import { aendereCrm, ladeCrm } from '@/lib/crm/speicher';

export type NewsletterAnBrevo =
  | { ok: true; kampagneId: number; neu: boolean; am: string }
  | { ok: false; status: number; fehler: string };

/** Anfragen je Klick: Absender, ggf. Status der Kampagne, POST/PUT. */
const ANFRAGEN_JE_KLICK = 4;
const laufend = new Set<string>();

const nein = (status: number, fehler: string): NewsletterAnBrevo => ({ ok: false, status, fehler });

export async function newsletterAnBrevo(o: { id: unknown; person: string; env?: Umgebung; jetzt?: string }): Promise<NewsletterAnBrevo> {
  const env = o.env ?? process.env;
  if (typeof o.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,79}$/i.test(o.id)) return nein(400, 'Ungültige Ausgabe.');
  if (!brevoKonfiguriert(env)) return nein(409, 'Brevo ist nicht eingerichtet — den Schlüssel trägt der Inhaber auf dem Server ein.');
  if (!brevoSchreibenAn(env)) return nein(409, 'Schreiben an Brevo ist aus (BREVO_SCHREIBEN) — der Text bleibt hier; „Ausgabe kopieren“ geht weiter.');
  const { einstellungen } = await ladeBrevoEinstellungen();
  const listId = einstellungen.newsletterListe;
  if (!listId) return nein(409, 'In den Brevo-Einstellungen ist keine Newsletter-Liste gewählt — zuerst dort wählen.');
  const crm = await ladeCrm();
  const a = crm.newsletter.find(x => x.id === o.id && !x.geloeschtAm);
  if (!a) return nein(404, 'Ausgabe nicht gefunden.');
  if (a.status === 'versendet') return nein(409, 'Diese Ausgabe ist schon versendet — für die nächste eine neue Ausgabe anlegen.');
  if (!a.inhalt.trim()) return nein(409, 'Die Ausgabe hat noch keinen Text.');
  if (laufend.has(a.id)) return nein(409, 'Wird gerade übertragen — einen Augenblick.');
  laufend.add(a.id);
  try {
    const zaehler = neuerZaehler(ANFRAGEN_JE_KLICK);
    const absender = ersterAbsender((await brevoAnfrage('/senders', {}, { zaehler, env })).json);
    if (!absender) return nein(409, 'In Brevo ist kein aktiver Absender eingerichtet — zuerst in Brevo einen Absender bestätigen.');
    const beitraege = a.beitragIds.map(id => crm.beitraege.find(b => b.id === id && !b.geloeschtAm)).filter((b): b is NonNullable<typeof b> => !!b);
    const koerper = kampagnenKoerper({ a, beitraege, absender, listId });
    let kampagneId: number | null = null, neu = false;
    const bisher = a.brevoEntwurf?.kampagneId;
    if (bisher) {
      const s = await brevoAnfrage(`/emailCampaigns/${bisher}`, {}, { zaehler, env });
      if (s.status !== 404) {
        if (!kampagneIstEntwurf(s.json)) return nein(409, 'Die Kampagne in Brevo ist kein Entwurf mehr (geplant oder versendet) — Änderungen nur noch in Brevo.');
        const r = await brevoSchreiben(`/emailCampaigns/${bisher}`, koerper, { zaehler, env, methode: 'PUT' });
        if (!r) return nein(409, 'Schreiben an Brevo ist aus (BREVO_SCHREIBEN).');
        kampagneId = bisher;
      }
      // 404: in Brevo gelöscht — dann neu anlegen (die alte Kennung wird ersetzt).
    }
    if (kampagneId === null) {
      const r = await brevoSchreiben<{ id?: unknown }>('/emailCampaigns', koerper, { zaehler, env });
      if (!r) return nein(409, 'Schreiben an Brevo ist aus (BREVO_SCHREIBEN).');
      const id = Number(r.json?.id);
      if (!Number.isSafeInteger(id) || id <= 0) return nein(502, 'Brevo hat keine Kennung der Kampagne zurückgegeben — bitte in Brevo nachsehen.');
      kampagneId = id; neu = true;
    }
    const am = o.jetzt ?? new Date().toISOString();
    const fertig = kampagneId;
    // `stand` (14.11.): was jetzt in der Kampagne steht — „Jetzt versenden“ prüft ihn gegen die Ausgabe (lib/brevo/newsletter-versand-server.ts).
    const stand = entwurfStand(a, beitraege, listId);
    await aendereCrm(b => ({ ...b, newsletter: b.newsletter.map(x => (x.id === a.id ? { ...x, brevoEntwurf: { kampagneId: fertig, am, stand } } : x)) }), { art: 'person', person: o.person });
    return { ok: true, kampagneId, neu, am };
  } catch (e) {
    const status = (e as { status?: unknown })?.status;
    return nein(typeof status === 'number' && status >= 400 && status < 600 ? (status === 401 ? 502 : status) : 502, kurzerFehler(e).replace('Abgleich mit Brevo gescheitert.', 'Übertragen an Brevo gescheitert.'));
  } finally {
    laufend.delete(a.id);
  }
}
