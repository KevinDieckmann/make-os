// ─── Brevo — Rückmeldungen ohne Kontakt, Server (14.11., N1) ─────────────────────────────────────────────────────────────────
// EINE Schreibstelle für `brevo-unzugeordnet`. Zuordnen und anlegen laufen über die Kartei-Schreibstelle (`aendereKontakte`, Protokoll ohne Werte);
// erst die Kartei, dann der Eintrag (nie verschachtelt). Antworten tragen nie die Adresse.

import { loadJson, updateJson } from '@/lib/store/local-db';
import { hmacHex, shaHex } from '@/lib/datenschutz/pepper';
import { adresseMaskiert } from '@/lib/zugang/konten';
import { adresseNorm, adresseAnhaengen, alleAdressen } from '@/lib/crm/emails';
import type { Kontakt } from '@/lib/make-one/crm';
import type { RmArt } from './rueckmeldung-text';
import {
  UNZUGEORDNET, unzugeordnetSaeubern, unzugeordnetAufnehmenRein, unzugeordnetFrist, unzugeordnetZeilen, leerUnzugeordnet,
  type UnzugeordnetBestand, type UnzugeordnetZeile,
} from './unzugeordnet';

export const fingerabdruck = (adresse: string): string => (hmacHex('brevo-unzugeordnet', adresseNorm(adresse)) ?? shaHex(`brevo-unzugeordnet|${adresseNorm(adresse)}`)).slice(0, 32);

export async function unzugeordnetAufnehmen(neu: readonly { adresse: string; art: RmArt; am: string; mehrdeutig: boolean }[], _jetztIso?: string): Promise<void> {
  const l = neu.filter(x => adresseNorm(x.adresse));
  if (!l.length) return;
  await updateJson<UnzugeordnetBestand>(UNZUGEORDNET, cur => unzugeordnetAufnehmenRein(unzugeordnetSaeubern(cur), l.map(x => ({ ...x, adresse: adresseNorm(x.adresse) })), fingerabdruck));
}

/** Auch eingeschränkte Kontakte (Art. 18): ihre Adresse ist bekannt, der Eintrag gehört nicht in die Liste „ohne Kontakt“. Nur Adressen, nie Verarbeitung. */
async function bekannteAdressen(): Promise<Set<string>> {
  const { kontakteFuerVerarbeitung } = await import('@/lib/crm/verarbeitung');
  return new Set((await kontakteFuerVerarbeitung({ mitEingeschraenkten: true })).flatMap(x => alleAdressen(x)));
}

export async function unzugeordnetLesen(): Promise<{ zeilen: UnzugeordnetZeile[]; verworfen: number }> {
  const b = unzugeordnetSaeubern(await loadJson(UNZUGEORDNET));
  if (!b.eintraege.length) return { zeilen: [], verworfen: b.verworfen };
  return { zeilen: unzugeordnetZeilen(b, await bekannteAdressen(), adresseMaskiert), verworfen: b.verworfen };
}

export class UnzugeordnetFehler extends Error { constructor(public status: number, msg: string) { super(msg); this.name = 'UnzugeordnetFehler'; } }

/** „ignorieren“ — bleibt bis zur Frist liegen, zeigt sich nicht mehr. */
export async function unzugeordnetIgnorieren(h: string, jetztIso: string): Promise<void> {
  let gefunden = false;
  await updateJson<UnzugeordnetBestand>(UNZUGEORDNET, cur => {
    const b = unzugeordnetSaeubern(cur);
    const eintraege = b.eintraege.map(e => (e.h === h ? (gefunden = true, { ...e, ignoriertAm: jetztIso }) : e));
    return gefunden ? { ...b, eintraege } : (cur ?? leerUnzugeordnet());
  });
  if (!gefunden) throw new UnzugeordnetFehler(404, 'Diesen Eintrag gibt es nicht (mehr).');
}

/**
 * „Kontakt suchen“ → die Adresse an einen vorhandenen Kontakt hängen (als weitere Adresse) bzw. „anlegen“ → neuer Kontakt nur mit der Adresse über
 * den EINEN Anlege-Weg (`personAnlegen`, Weg „kartei“: Art. 18, Dubletten, Sperrliste wie überall). Danach fällt der Eintrag weg. Ein eingeschränkter
 * Kontakt (Art. 18) wird nicht bearbeitet (409).
 */
export async function unzugeordnetUebernehmen(h: string, ziel: { kontaktId: string } | { anlegen: { vorname?: string; nachname?: string; firma?: string } }, wer: string, heute: string): Promise<{ kontaktId: string; hinweise?: string[] }> {
  const e = unzugeordnetSaeubern(await loadJson(UNZUGEORDNET)).eintraege.find(x => x.h === h);
  if (!e) throw new UnzugeordnetFehler(404, 'Diesen Eintrag gibt es nicht (mehr).');
  let kontaktId = '';
  let hinweise: string[] | undefined;
  if ('kontaktId' in ziel) {
    const { aendereKontakte } = await import('@/lib/crm/kartei-schreiben');
    await aendereKontakte(k => {
      const kontakte = Array.isArray(k?.kontakte) ? k!.kontakte : [];
      const i = kontakte.findIndex(x => x.id === ziel.kontaktId);
      if (i < 0) throw new UnzugeordnetFehler(404, 'Diesen Kontakt gibt es nicht (mehr).');
      if (kontakte[i].eingeschraenkt) throw new UnzugeordnetFehler(409, 'Dieser Kontakt ist eingeschränkt (Art. 18) — er wird nicht bearbeitet.');
      kontaktId = kontakte[i].id;
      if (alleAdressen(kontakte[i]).includes(e.adresse)) return k!;
      const neu = [...kontakte];
      neu[i] = { ...adresseAnhaengen(kontakte[i], e.adresse, 'sonstig'), geaendertAm: heute };
      return { ...k!, kontakte: neu };
    }, { art: 'person', person: wer });
  } else {
    const { personAnlegen } = await import('@/lib/crm/person-anlegen-server');
    // Ein Kontakt braucht Name oder Firma (Säuberer) — die Person tippt ihn; aus der Adresse wird nichts erfunden.
    const { vorname, nachname, firma } = ziel.anlegen;
    if (!vorname && !nachname && !firma) throw new UnzugeordnetFehler(400, 'Bitte einen Namen oder eine Firma angeben.');
    const r = await personAnlegen({ ...(vorname ? { vorname } : {}), ...(nachname ? { nachname } : {}), ...(firma ? { firma } : {}), email: e.adresse, quelleText: 'Brevo-Rückmeldung', anlass: 'Aus einer Brevo-Rückmeldung ohne Kontakt angelegt' }, { weg: 'kartei', person: wer, wer: { art: 'person', person: wer } });
    if (!r.ok) throw new UnzugeordnetFehler(r.status, r.fehler);
    kontaktId = r.kontaktId;
    if (r.hinweise.length) hinweise = r.hinweise;
  }
  await updateJson<UnzugeordnetBestand>(UNZUGEORDNET, cur => { const b = unzugeordnetSaeubern(cur); return { ...b, eintraege: b.eintraege.filter(x => x.h !== h) }; });
  return { kontaktId, ...(hinweise ? { hinweise } : {}) };
}

/** Löschfristen-Lauf: 90 Tage nach dem letzten Ereignis. */
export async function unzugeordnetFristLauf(jetzt: Date): Promise<number> {
  let entfernt = 0;
  if (!(await loadJson(UNZUGEORDNET))) return 0;
  await updateJson<UnzugeordnetBestand>(UNZUGEORDNET, cur => { const r = unzugeordnetFrist(unzugeordnetSaeubern(cur), jetzt.getTime()); entfernt = r.entfernt; return entfernt ? r.bestand : (cur ?? leerUnzugeordnet()); });
  return entfernt;
}
