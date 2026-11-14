// ─── Brevo als Versand — Newsletter-Liste abgleichen (Server, 14.11.2026) ───────────────────────────────────────────────────────
// Regeln rein in lib/brevo/newsletter-liste.ts. Hier: Kartei lesen (`kontakteFuerVerarbeitung` — eingeschränkte fehlen), Sperrliste, Vorschau
// (nur Zahlen), Abgleich per Klick (legt Aufträge im Ausgang ab — gesendet wird im Takt, gebündelt, mit Budget und Backoff) und der Takt-Schritt,
// der Abgemeldete, Gesperrte und Eingeschränkte wieder herunternimmt (nie hinzufügt, nie in einer Anfrage).
// Wer den Abgleich anstößt, prüft die Route (nur volle Haushaltsmitglieder per Sitzung).

import { loadJson, updateJson } from '@/lib/store/local-db';
import type { Kontakt } from '@/lib/make-one/crm';
import { brevoKonfiguriert, type Umgebung } from './konfig';
import { brevoSchreibenAn } from './api';
import { ladeBrevoEinstellungen } from './einstellungen-server';
import { AUSGANG_MAX, BREVO_AUSGANG, ausgangLesen } from './ausgang';
import {
  BREVO_NEWSLETTER_LISTE, LISTE_MAX, abgleichFrisch, abgleichPlanen, listeAuftraege, listeLesen, listeOffen, newsletterEmpfaenger, planZahlen,
  runterImTakt, eintragFuer, type ListenAbgleich, type ListenBestand,
} from './newsletter-liste';

export const ladeListe = async (): Promise<ListenBestand> => listeLesen(await loadJson<unknown>(BREVO_NEWSLETTER_LISTE));

/** Kartei + Sperrliste → Empfänger nach der EINEN Regel. */
async function empfaengerJetzt(): Promise<{ r: ReturnType<typeof newsletterEmpfaenger>; kartei: number }> {
  const [{ kontakteFuerVerarbeitung }, { sperrlisteLaden, sperrTreffer }] = await Promise.all([import('@/lib/crm/verarbeitung'), import('@/lib/crm/sperrliste')]);
  const kontakte = await kontakteFuerVerarbeitung();
  const sperre = await sperrlisteLaden();
  return { r: newsletterEmpfaenger(kontakte as Kontakt[], { gesperrt: k => !!sperrTreffer(sperre, k) }), kartei: kontakte.length };
}

/** Warum (noch) nicht abgeglichen werden kann — null = geht. */
async function hindernis(env?: Umgebung): Promise<{ status: 409; fehler: string } | null> {
  if (!brevoKonfiguriert(env)) return { status: 409, fehler: 'Brevo ist nicht eingerichtet.' };
  if (!brevoSchreibenAn(env)) return { status: 409, fehler: 'Das Schreiben nach Brevo ist am Server aus (BREVO_SCHREIBEN=1 fehlt).' };
  const { einstellungen } = await ladeBrevoEinstellungen();
  if (!einstellungen.newsletterListe) return { status: 409, fehler: 'Erst die Newsletter-Liste in den Brevo-Einstellungen wählen.' };
  return null;
}

export interface EmpfaengerLage {
  ok: boolean; fehler?: string;
  vorschau?: ReturnType<typeof planZahlen>;
  /** Auf der Liste (von MAKE OS gesetzt). */
  drauf: number;
  offen: number;
  letzterAbgleich: Omit<ListenAbgleich, 'von'> | null;
  frisch: boolean;
}

/** Vorschau: nur Zahlen — wer dazukäme, wer herunter müsste, warum andere fehlen. Nie Adressen, nie Kennungen. */
export async function empfaengerVorschau(o: { env?: Umgebung; jetzt?: Date } = {}): Promise<EmpfaengerLage> {
  const lb = await ladeListe();
  const ausgang = ausgangLesen(await loadJson<unknown>(BREVO_AUSGANG));
  const basis = {
    drauf: Object.keys(lb.eintraege).length, offen: listeOffen(ausgang),
    letzterAbgleich: lb.letzterAbgleich ? { am: lb.letzterAbgleich.am, liste: lb.letzterAbgleich.liste, empfaenger: lb.letzterAbgleich.empfaenger, hinzu: lb.letzterAbgleich.hinzu, runter: lb.letzterAbgleich.runter } : null,
  };
  const h = await hindernis(o.env);
  if (h) return { ok: false, fehler: h.fehler, frisch: false, ...basis };
  const { einstellungen } = await ladeBrevoEinstellungen();
  const liste = einstellungen.newsletterListe!;
  const { r } = await empfaengerJetzt();
  return { ok: true, vorschau: planZahlen(abgleichPlanen(lb, r, liste)), frisch: abgleichFrisch(lb, liste, (o.jetzt ?? new Date()).getTime()), ...basis };
}

export type AbgleichErgebnis = { ok: true; vorschau: ReturnType<typeof planZahlen>; auftraege: number } | { ok: false; status: 409 | 413 | 503; fehler: string };

/**
 * Abgleichen (per Klick): Aufträge hinzu/herunter im Ausgang ablegen und den Abgleich festhalten (Zeitpunkt, Person, nur Zahlen). Gesendet wird
 * im Takt. Über `LISTE_MAX` Empfänger → 413 (nie still gekürzt); Ausgang voll → 503 (nichts festgehalten, die Abgelegten bleiben).
 */
export async function empfaengerAbgleichen(o: { person: string; env?: Umgebung; jetzt?: Date }): Promise<AbgleichErgebnis> {
  const h = await hindernis(o.env);
  if (h) return { ok: false, ...h };
  const { einstellungen } = await ladeBrevoEinstellungen();
  const liste = einstellungen.newsletterListe!;
  const jetzt = (o.jetzt ?? new Date()).toISOString();
  const { r } = await empfaengerJetzt();
  if (r.empfaenger.length > LISTE_MAX) return { ok: false, status: 413, fehler: `Mehr als ${LISTE_MAX} Empfänger — der Abgleich nimmt so viele nicht auf einmal. Nichts geändert.` };
  const lb = await ladeListe();
  const plan = abgleichPlanen(lb, r, liste);
  let neu = 0, voll = false;
  await updateJson<unknown>(BREVO_AUSGANG, cur => {
    const x = listeAuftraege(ausgangLesen(cur), plan, jetzt, AUSGANG_MAX);
    neu = x.neu; voll = x.voll;
    return x.neu || x.voll ? x.bestand : cur;
  });
  if (voll) return { ok: false, status: 503, fehler: 'Der Ausgang nach Brevo ist voll — bitte später erneut abgleichen.' };
  const z = planZahlen(plan);
  await updateJson<unknown>(BREVO_NEWSLETTER_LISTE, cur => ({ ...listeLesen(cur), letzterAbgleich: { am: jetzt, von: o.person, liste, empfaenger: z.empfaenger, hinzu: z.hinzu, runter: z.runter } }));
  return { ok: true, vorschau: z, auftraege: neu };
}

/** Ist die Liste bereit zum Versenden? Abgleich ≤ 24 h für DIESE Liste und kein Listen-Auftrag mehr offen. */
export async function listeBereit(liste: number, jetztMs = Date.now()): Promise<{ ok: true; empfaenger: number } | { ok: false; fehler: string }> {
  const lb = await ladeListe();
  if (!abgleichFrisch(lb, liste, jetztMs)) return { ok: false, fehler: 'Erst Empfänger abgleichen — der letzte Abgleich ist älter als 24 Stunden (oder fehlt).' };
  if (listeOffen(ausgangLesen(await loadJson<unknown>(BREVO_AUSGANG)))) return { ok: false, fehler: 'Erst Empfänger abgleichen — der Abgleich läuft noch (Aufträge an Brevo offen). Bitte in ein paar Minuten erneut.' };
  return { ok: true, empfaenger: Object.values(lb.eintraege).filter(x => x.liste === liste).length };
}

/**
 * Unmittelbar vor „Jetzt versenden“ (14.11., Newsletter-Nachprüfung): wie viele Einträge DIESER Liste gehören seit dem Abgleich nicht mehr darauf
 * (Abmeldung/Widerruf, Werbesperre, Art. 18, Sperrliste, Adresse geändert, gelöscht)? Dieselbe Regel wie der Takt (`runterImTakt`). `null` =
 * die Kartei ist leer bei vorhandenen Einträgen (Lesefehler — dann wird nicht versendet).
 */
export async function listeNachpruefen(liste: number): Promise<number | null> {
  const lb = await ladeListe();
  const auf = Object.values(lb.eintraege).filter(x => x.liste === liste).length;
  const { r, kartei } = await empfaengerJetzt();
  // Leere Kartei bei gefüllter Liste = nicht lesbar, nie „alle weg“ (wie im Takt). Gezählt wird die GANZE Kartei — sind alle eingeschränkt
  // (Art. 18), ist sie lesbar und die Eingeschränkten gehören nicht mehr auf die Liste.
  if (!kartei && auf) {
    const { kontakteFuerVerarbeitung } = await import('@/lib/crm/verarbeitung');
    if (!(await kontakteFuerVerarbeitung({ mitEingeschraenkten: true })).length) return null;
  }
  const passt = new Map(r.empfaenger.map(x => [x.kontaktId, x.email]));
  return runterImTakt(lb, passt, liste).filter(k => eintragFuer(lb, k)?.liste === liste).length;
}

// ── Takt: Abgemeldete, Gesperrte, Eingeschränkte herunter ──────────────────────────────────────────────────────────────────────

/** Abstand zwischen zwei Prüfungen im Takt. */
export const LISTE_TAKT_MS = 10 * 60_000;
let letzteTaktPruefung = 0;
export const _listeTaktZuruecksetzen = (): void => { letzteTaktPruefung = 0; };

/**
 * Im Takt: wer von MAKE OS auf die Liste gesetzt wurde und nicht mehr dazugehört (Abmeldung/Widerruf, Werbesperre, Art. 18, Sperrliste,
 * Adresse geändert, gelöscht — Art. 17 über `ausstehend`), bekommt einen Herunter-Auftrag. Fügt nie hinzu. Ohne Einträge: nichts gelesen außer
 * dem eigenen Bestand, nichts geschrieben (bit-gleich). Eine leere Kartei bei vorhandenen Einträgen nimmt niemanden herunter (Schutz bei Lesefehlern).
 */
export async function newsletterListeImTakt(jetzt = Date.now(), env?: Umgebung): Promise<number> {
  try {
    if (jetzt - letzteTaktPruefung < LISTE_TAKT_MS) return 0;
    letzteTaktPruefung = jetzt;
    if (!brevoKonfiguriert(env) || !brevoSchreibenAn(env)) return 0;
    const lb = await ladeListe();
    if (!Object.keys(lb.eintraege).length && !Object.keys(lb.ausstehend ?? {}).length) return 0;
    const { r, kartei } = await empfaengerJetzt();
    if (!kartei && Object.keys(lb.eintraege).length) return 0;
    const { einstellungen } = await ladeBrevoEinstellungen();
    const passt = new Map(r.empfaenger.map(x => [x.kontaktId, x.email]));
    const runter = runterImTakt(lb, passt, einstellungen.newsletterListe);
    if (!runter.length) return 0;
    // Je Eintrag die Liste, auf der er steht (bei Listenwechsel die alte).
    const jeListe = new Map<number, string[]>();
    for (const k of runter) { const l = (lb.eintraege[k] ?? lb.ausstehend?.[k])?.liste; if (l) jeListe.set(l, [...(jeListe.get(l) ?? []), k]); }
    let neu = 0;
    const iso = new Date(jetzt).toISOString();
    await updateJson<unknown>(BREVO_AUSGANG, cur => {
      let b = ausgangLesen(cur), geaendert = false;
      for (const [liste, kennungen] of jeListe) {
        const x = listeAuftraege(b, { liste, hinzu: [], runter: kennungen }, iso, AUSGANG_MAX);
        b = x.bestand; neu += x.neu; geaendert ||= x.neu > 0 || x.voll;
      }
      return geaendert ? b : cur;
    });
    return neu;
  } catch (x) {
    console.warn(`[brevo] Newsletter-Liste: Takt gescheitert (${x instanceof Error ? x.name : 'Fehler'})`);
    return 0;
  }
}
