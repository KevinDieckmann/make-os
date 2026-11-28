// ─── Warteliste der privaten App — Server (28.11., Landingpage `/willkommen`) ─────────────────────────────────────────────────────────
// Formular-Stempel (eigener Zweck), „bereit?“ (Landing an UND ein Verantwortlicher eingerichtet), Eintragen (EINE Sperre, doppelte Adresse =
// derselbe Eintrag) mit Glocke an alle Inhaber (Titel ohne Namen/Adresse), Lesen/Löschen für die Ansicht des Inhabers, Löschfrist im Morgenlauf.
// Nichts geht automatisch raus: keine Mail, kein Modellaufruf, keine Weitergabe.

import { createHmac, timingSafeEqual } from 'node:crypto';
import { loadJson, updateJson } from '@/lib/store/local-db';
import { sitzungsGeheimnis } from '@/lib/zugang/sitzung';
import { neueKennung } from '@/lib/kennung';
import { landingAn } from '@/lib/instanz/landing';
import { WEG } from '@/lib/wege';
import { BESTAND, eintragen, entfernen, fristAufraeumen, hinweisZeilen, neuesteZuerst, type WartelisteBestand, type WartelisteEingabe, type WartelisteEintrag } from './regeln';

// ── Formular-Stempel (Mindestzeit wie Buchung, Check, Kontaktformular — eigener Zweck) ───────────────────────────────────────────────

const stempelSig = (ms: number) => createHmac('sha256', `${sitzungsGeheimnis()}|warteliste`).update(String(ms)).digest('base64url');
/** „<ms>.<signatur>“ — beim Laden der Seite ausgegeben; zu schnell (< 3 s) oder zu alt (> 2 h) zählt nicht (`ausfuellZeitOk`). */
export const wartelisteStempel = (ms = Date.now()): string => `${ms}.${stempelSig(ms)}`;
/** Zeit aus einem Stempel — null, wenn gefälscht oder kaputt. */
export function stempelZeit(stempel: unknown): number | null {
  if (typeof stempel !== 'string' || stempel.length > 80) return null;
  const [ms, sig] = stempel.split('.');
  const n = Number(ms);
  if (!Number.isInteger(n) || !sig) return null;
  const soll = Buffer.from(stempelSig(n)), ist = Buffer.from(sig);
  return soll.length === ist.length && timingSafeEqual(soll, ist) ? n : null;
}

// ── Bereit? ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface WartelisteBereit {
  /** Die Zeilen des Datenschutzhinweises (Verantwortlicher aus der Einrichtung). */
  hinweis: string[];
}

/** Nimmt die Warteliste Anfragen an? Landing an UND ein Verantwortlicher eingerichtet — sonst null (Seite ohne Formular, POST 404). */
export async function wartelisteBereit(): Promise<WartelisteBereit | null> {
  if (!landingAn()) return null;
  const { verantwortlicherLaden } = await import('@/lib/datenschutz/einrichtung-server');
  const { verantwortlicherText } = await import('@/lib/datenschutz/einrichtung');
  const { v } = await verantwortlicherLaden();
  if (!v) return null;
  return { hinweis: hinweisZeilen(verantwortlicherText(v), v.mail) };
}

// ── Bestand ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function ladeWarteliste(): Promise<WartelisteEintrag[]> {
  const b = await loadJson<WartelisteBestand>(BESTAND);
  return neuesteZuerst(Array.isArray(b?.eintraege) ? b!.eintraege : []);
}

/** Eintragen bzw. aktualisieren (EINE Sperre); danach eine Glocke an alle Inhaber — nur bei einem NEUEN Eintrag. Wirft bei voller Liste. */
export async function wartelisteEintragen(e: WartelisteEingabe, jetzt = new Date()): Promise<{ neu: boolean; id: string }> {
  let erg: { neu: boolean; id: string } = { neu: false, id: '' };
  await updateJson<WartelisteBestand>(BESTAND, cur => {
    const r = eintragen(cur, e, jetzt.toISOString(), () => neueKennung('wl'));
    erg = { neu: r.neu, id: r.id };
    return r.bestand;
  });
  if (erg.neu) await inhaberMelden(erg.id);
  return erg;
}

async function inhaberMelden(id: string): Promise<void> {
  try {
    const { alleInhaberSpeicher } = await import('@/lib/zugang/haushalt-inhaber');
    const { melde } = await import('@/lib/meldungen/melden');
    for (const an of await alleInhaberSpeicher()) {
      await melde({ an, art: 'warteliste', titel: 'Neue Anfrage auf der Warteliste', link: WEG.warteliste() });
    }
  } catch (x) {
    void id;
    console.warn('[warteliste] Meldung:', x instanceof Error ? x.message.slice(0, 120) : 'Fehler');
  }
}

/** Einen Eintrag löschen (Ansicht des Inhabers). */
export async function wartelisteLoeschen(id: string): Promise<boolean> {
  let entfernt = false;
  await updateJson<WartelisteBestand>(BESTAND, cur => {
    const r = entfernen(cur, id);
    entfernt = r.entfernt;
    return r.bestand;
  });
  return entfernt;
}

/** Löschfrist (Morgenlauf): Einträge 12 Monate nach der letzten Änderung. Schreibt nur, wenn etwas wegfällt. */
export async function wartelisteFristLauf(jetzt = new Date()): Promise<number> {
  const b = await loadJson<WartelisteBestand>(BESTAND);
  if (!b?.eintraege?.length) return 0;
  if (!fristAufraeumen(b, jetzt).entfernt) return 0;
  let entfernt = 0;
  await updateJson<WartelisteBestand>(BESTAND, cur => {
    const r = fristAufraeumen(cur, jetzt);
    entfernt = r.entfernt;
    return r.bestand;
  });
  return entfernt;
}
