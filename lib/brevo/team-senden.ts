// ─── Brevo-Vorlagen für Team-Konten (14.11., Kevins Klickrunde: „Team-Konten dürfen Brevo-Vorlagen-Mails aus der Akte senden“) ───────────────
// EINE Stelle, an der entschieden wird, ob ein OPERATIVES Konto eine Vorlagen-Mail an einen Kontakt senden darf:
//   · nur mit dem Modul `crm` in seiner Freigabe (sonst bleibt es bei 403 wie bisher)
//   · nur an Kontakte seiner Team-CRM-Sicht — dieselbe Filterstelle wie GET /api/team/crm (`teamUmfang` + `darfAktivitaet` Art „mail“).
//     Ein fremder Kontakt → 403 `NICHT_SICHTBAR`, bevor irgendetwas an Brevo geht.
// Alle übrigen Prüfungen (Werbesperre, Art. 18, Kanal-Ampel, Vorlage aktiv, Anwalt-Haken, einmalig/Riegel, Schreibbudget) laufen danach
// unverändert in lib/brevo/senden-server.ts. Newsletter (Kampagnen) senden Team-Konten nie — die Kampagnen-Routen bleiben gesperrt.
// Kein Modell, kein ZOE — der Versand geht nur per Klick der Person.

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
