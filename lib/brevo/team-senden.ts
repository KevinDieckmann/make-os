// ─── Brevo-Vorlagen für Team-Konten (14.11., Kevins Klickrunde: „Team-Konten dürfen Brevo-Vorlagen-Mails aus der Akte senden“) ───────────────
// EINE Stelle, an der entschieden wird, ob ein OPERATIVES Konto eine Vorlagen-Mail an einen Kontakt senden darf:
//   · nur mit dem Modul `crm` in seiner Freigabe (sonst bleibt es bei 403 wie bisher)
//   · nur an Kontakte seiner Team-CRM-Sicht — dieselbe Filterstelle wie GET /api/team/crm (`teamUmfang` + `darfAktivitaet` Art „mail“).
//     Ein fremder Kontakt → 403 `NICHT_SICHTBAR`, bevor irgendetwas an Brevo geht.
//   · nur Vorlagen, die eine Gesellschaft seiner Freigabe nennen (`teamDarfVorlage`, 14.11.) — ohne Angabe an der Vorlage nie (403).
// Alle übrigen Prüfungen (Werbesperre, Art. 18, Kanal-Ampel, Vorlage aktiv, Anwalt-Haken, einmalig/Riegel, Schreibbudget) laufen danach
// unverändert in lib/brevo/senden-server.ts. Newsletter (Kampagnen) senden Team-Konten nie — die Kampagnen-Routen bleiben gesperrt.
// Kein Modell, kein Manni — der Versand geht nur per Klick der Person.

import { freigabeFuer } from '@/lib/zugang/freigabe-server';
import { modulFrei, type FreigabeGesellschaft } from '@/lib/zugang/freigabe';
import { teamUmfang, darfAktivitaet, type Pruefung } from '@/lib/crm/team-sicht';

/** null = kein operatives Konto mit Modul CRM (dann gilt die alte Regel: nur volle Mitglieder). */
export async function teamSendenFreigabe(person: string): Promise<{ person: string; gesellschaften: FreigabeGesellschaft[] } | null> {
  const f = await freigabeFuer(person);
  if (!f || f.person !== person || !modulFrei(f, 'crm')) return null;
  return { person, gesellschaften: f.gesellschaften };
}

/** Darf dieses Team-Konto an genau diesen Kontakt eine Vorlagen-Mail senden? (Sicht wie GET /api/team/crm.) */
export async function teamDarfSendenAn(frei: { person: string; gesellschaften: FreigabeGesellschaft[] }, kontaktId: unknown): Promise<Pruefung> {
  if (typeof kontaktId !== 'string' || !kontaktId) return { ok: false, status: 400, fehler: 'Ungültiger Kontakt.' };
  const [{ ladeCrm }, { kontakteFuerVerarbeitung }] = await Promise.all([import('@/lib/crm/speicher'), import('@/lib/crm/verarbeitung')]);
  const [crm, kartei] = await Promise.all([ladeCrm(), kontakteFuerVerarbeitung()]);
  return darfAktivitaet(teamUmfang(crm, kartei, frei, frei.person), kontaktId, 'mail', undefined);
}

/** Darf dieses Team-Konto genau diese Vorlage senden? (14.11.) Nur mit einer Gesellschaft seiner Freigabe an der Vorlage — sonst 403. */
export async function teamDarfVorlageSenden(frei: { gesellschaften: readonly string[] }, vorlageId: unknown): Promise<Pruefung> {
  const id = Number(vorlageId);
  if (!Number.isInteger(id) || id < 1) return { ok: false, status: 400, fehler: 'Ungültige Vorlage.' };
  const [{ ladeVorlagen }, { teamDarfVorlage }] = await Promise.all([import('./vorlagen-server'), import('./vorlagen')]);
  const v = (await ladeVorlagen()).vorlagen.find(x => x.id === id);
  if (!v || !teamDarfVorlage(v, frei.gesellschaften)) return { ok: false, status: 403, fehler: 'Diese Vorlage ist für deine Freigabe nicht vorgesehen.' };
  return { ok: true };
}
