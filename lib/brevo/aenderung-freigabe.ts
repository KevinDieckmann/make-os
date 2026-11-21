// ─── Brevo P5 — EINE Stelle für Änderungen in Brevo, die keine Mail sind (Server, 14.11.2026) ───────────────────────────────────────
// Kevin 14.11.: „Immer nur testen und ich gebe dann frei, dann kann es direkt raus. Jede Änderung in Brevo bedarf der Freigabe.“
// Je Funktion ein Schalter in den Brevo-Einstellungen (`aenderungen`, lib/brevo/einstellungen.ts), Vorgabe AUS, ändern nur der Inhaber per
// Sitzung (POST /api/brevo `einstellungen`; Dienstweg 403). Entscheidung je Änderung (`wegFuer`):
//   · Brevo nicht eingerichtet                      → nichts (dort stand nie etwas aus MAKE OS; kein Bestand).
//   · Schalter AN und `BREVO_SCHREIBEN=1`           → Auftrag im Ausgang (lib/brevo/ausgang.ts) — der Takt sendet (≤ 2 Min.), mit Wiederholung
//                                                     (Backoff, Pause bei 429/401), der Schalter wird beim Senden NOCH EINMAL geprüft.
//   · sonst                                         → Probelauf `brevo-probelauf` („würde an Brevo gehen“, lib/brevo/probelauf.ts): nur
//                                                     Kennungen + Feldnamen, nie Adressen; voll → abgelehnt (`voll`, 413 auf Routen), nie gekürzt.
//
// Funktionen dieser Stelle:
//   gewonnen  Angebot angenommen (auch durch ein Team-Konto) bzw. Deal gewonnen → Kontakt-Attribute „Status gewonnen“ + Datum
//             (`gewonnenAttribute`, ANNAHME: eigene Attribute, Namen einstellbar). EINMAL je Deal und Kontakt (Kennung + Grabstein im Ausgang).
//             Ausgelöst NUR aus `crmSchreiben` (lib/crm/speicher.ts) beim Übergang einer Chance nach „gewonnen“ — ein angenommenes Angebot setzt
//             seinen Deal über denselben Weg auf gewonnen (`angebotAnnehmen`), deshalb gibt es keinen zweiten Auslöser.
//             Brevo-Deal-Status: bewusst NICHT. Deals in MAKE OS tragen keine Brevo-Kennung; Deals aus Brevo kommen über „Projekt starten“
//             (lib/brevo/gewonnen-server.ts) und stehen dort schon auf gewonnen — ein Zurückschreiben wäre Ping-Pong mit `gewonnen-team`/Webhook.
//   sperre    Werbesperre bzw. Einschränkung (Art. 18) an einem Kontakt → `emailBlacklisted: true` für jede seiner Adressen. Ausgelöst aus
//             `aendereKontakte` (lib/crm/kartei-schreiben.ts) beim Setzen; Rückmeldungen AUS Brevo (Abmeldung, Rückläufer) laufen unter
//             `ohneBrevoSpiegel` — sie kommen von dort und gehen nicht zurück. In Brevo wird nie entsperrt.
//
// Die übrigen Brevo-Schreibwege — eingeordnet (Stand 14.11.):
//   eingang / ergebnis / fulfillment   eigene Schalter `automatik` (Paket E, lib/brevo/ausgang-server.ts) — Vorgabe aus, wie hier.
//   Newsletter-Liste (hinzu/runter)    hängt am Schalter `eingang` und der Einwilligung (lib/brevo/newsletter-liste.ts).
//   Notiz/Deal „Projekt starten“       nur per Klick einer Person (lib/brevo/gewonnen-server.ts) — der Klick ist die Freigabe.
//   Mails (Angebot, Vertrag, Newsletter-Versand) — keine Änderung am Kontakt; Versand nur per Klick bzw. Schalter `newsletterVersand`.
//   Art.-17-Löschung (`loeschen`)      OHNE Schalter: Löschen ist eine Pflicht (Art. 17 Abs. 1 und 2 DSGVO — wer Daten an einen Dienst gegeben
//                                       hat, muss sie dort löschen lassen); ein „aus“ ließe Daten einer gelöschten Person liegen.

import { AsyncLocalStorage } from 'node:async_hooks';
import { loadJson, updateJson } from '@/lib/store/local-db';
import { brevoKonfiguriert, type Umgebung } from './konfig';
import { brevoSchreibenAn } from './api';
import { ladeBrevoEinstellungen } from './einstellungen-server';
import { aenderungAn, gewonnenAttribute, type BrevoAenderung, type BrevoEinstellungen } from './einstellungen';
import { BREVO_AUSGANG, auftragAblegen, auftragNeu, ausgangLesen, type SperrGrund } from './ausgang';
import { BREVO_PROBELAUF, probeAblegen, probeAufraeumen, probeLesen, probeOhneKontakt, type ProbeBestand, type ProbeEintrag, type ProbeGrund } from './probelauf';

export type AenderungEingabe =
  | { funktion: 'gewonnen'; kontaktId: string; dealId: string; tag: string; gesellschaft?: string }
  | { funktion: 'sperre'; kontaktId: string; grund: SperrGrund };

export interface VormerkErgebnis { ausgang: number; probelauf: number; voll?: true }

/** Welcher Weg gilt gerade (rein bis auf die Umgebung)? */
export function wegFuer(e: BrevoEinstellungen, f: BrevoAenderung, env?: Umgebung): 'ausgang' | ProbeGrund {
  if (!aenderungAn(e, f)) return 'schalter-aus';
  return brevoSchreibenAn(env) ? 'ausgang' : 'schreiben-aus';
}

const felderFuer = (e: BrevoEinstellungen, x: AenderungEingabe): string[] => {
  if (x.funktion === 'sperre') return ['emailBlacklisted'];
  const a = gewonnenAttribute(e);
  return [a.status, a.datum];
};

// ── Rückmeldungen aus Brevo nicht zurückspiegeln ────────────────────────────────────────────────────────────────────────────────────
const ohneSpiegel = new AsyncLocalStorage<true>();
/** Läuft `fn` unter dieser Marke, legt eine Sperre KEINEN Auftrag an (die Rückmeldung kam aus Brevo — kein Ping-Pong). */
export const ohneBrevoSpiegel = <T>(fn: () => T): T => ohneSpiegel.run(true, fn);
export const brevoSpiegelAus = (): boolean => ohneSpiegel.getStore() === true;

/**
 * Ablegen — Ausgang oder Probelauf. Wirft nie (Aufrufer liegen NACH dem Speichern in MAKE OS); `null` = Brevo nicht eingerichtet bzw. nichts zu tun.
 * `voll`: der Probelauf ist voll — nichts abgelegt (die Glocke sagt es den Inhabern; die Route, die es weiß, antwortet 413).
 */
export async function brevoAenderungVormerken(eingaben: readonly AenderungEingabe[], o: { env?: Umgebung; jetzt?: Date } = {}): Promise<VormerkErgebnis | null> {
  try {
    if (!eingaben.length || !brevoKonfiguriert(o.env)) return null;
    const { einstellungen: e } = await ladeBrevoEinstellungen();
    const jetzt = (o.jetzt ?? new Date()).toISOString();
    const ausgang: AenderungEingabe[] = [], probe: { x: AenderungEingabe; grund: ProbeGrund }[] = [];
    for (const x of eingaben) {
      const w = wegFuer(e, x.funktion, o.env);
      if (w === 'ausgang') ausgang.push(x); else probe.push({ x, grund: w });
    }
    const r: VormerkErgebnis = { ausgang: 0, probelauf: 0 };
    if (ausgang.length) {
      let voll = false;
      await updateJson<unknown>(BREVO_AUSGANG, cur => {
        let b = ausgangLesen(cur), neu = false;
        for (const x of ausgang) {
          const a = auftragNeu(x.funktion === 'gewonnen' ? { art: 'gewonnen', kontaktId: x.kontaktId, dealId: x.dealId, tag: x.tag } : { art: 'sperre', kontaktId: x.kontaktId, grund: x.grund }, jetzt);
          if (!a) continue;
          const z = auftragAblegen(b, a);
          b = z.bestand; neu ||= z.neu; voll ||= !!z.voll;
          if (z.neu) r.ausgang++;
        }
        return neu ? b : cur;
      });
      if (voll) { console.warn('[brevo] Ausgang voll — Änderung nicht abgelegt.'); r.voll = true; }
    }
    if (probe.length) {
      await updateJson<unknown>(BREVO_PROBELAUF, cur => {
        let b = probeLesen(cur), neu = false;
        for (const { x, grund } of probe) {
          const a = auftragNeu(x.funktion === 'gewonnen' ? { art: 'gewonnen', kontaktId: x.kontaktId, dealId: x.dealId, tag: x.tag } : { art: 'sperre', kontaktId: x.kontaktId, grund: x.grund }, jetzt);
          if (!a) continue;
          const eintrag: ProbeEintrag = {
            id: a.id, funktion: x.funktion, am: jetzt, grund, kontaktId: x.kontaktId, felder: felderFuer(e, x),
            ...(x.funktion === 'gewonnen' ? { dealId: x.dealId, ...(x.gesellschaft ? { gesellschaft: x.gesellschaft } : {}) } : {}),
          };
          const z = probeAblegen(b, eintrag);
          b = z.bestand; neu ||= z.neu;
          if (z.voll) r.voll = true;
          if (z.neu) r.probelauf++;
        }
        return neu ? b : cur;
      });
    }
    if (r.voll) await vollMelden();
    return r;
  } catch (x) {
    console.warn(`[brevo] Änderung: vormerken gescheitert (${x instanceof Error ? x.name : 'Fehler'})`);
    return null;
  }
}

export async function vollMelden(): Promise<void> {
  try {
    const [{ melde }, { alleInhaberSpeicher }, { WEG }] = await Promise.all([import('@/lib/meldungen/melden'), import('@/lib/zugang/haushalt-inhaber'), import('@/lib/wege')]);
    for (const an of await alleInhaberSpeicher().catch(() => [] as string[])) {
      await melde({ an, art: 'verbindung', titel: 'Brevo: Probelauf bzw. Ausgang voll — eine Änderung wurde nicht festgehalten. Bitte in der Brevo-Karte ansehen.', link: WEG.verbindungen() });
    }
  } catch { /* Hinweis — der Zustand steht in der Karte */ }
}

// ── Auslöser ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

interface ChanceKurz { id: string; stufe: string; kontaktIds?: string[]; gesellschaft?: string; historie?: { stufe: string; am: string }[] }

/** Rein: welche Chancen sind zwischen `vorher` und `nachher` nach „gewonnen“ gewechselt (neu angelegt als gewonnen zählt mit)? */
export function neuGewonnen(vorher: readonly ChanceKurz[], nachher: readonly ChanceKurz[]): ChanceKurz[] {
  const alt = new Map(vorher.map(c => [c.id, c.stufe]));
  return nachher.filter(c => c.stufe === 'gewonnen' && alt.get(c.id) !== 'gewonnen');
}

/** Aus `crmSchreiben` nach dem Speichern: gewonnene Deals → „gewonnen“ an Brevo (je Kontakt des Deals). Wirft nie. */
export async function gewonnenAusCrm(vorher: readonly ChanceKurz[], nachher: readonly ChanceKurz[], o: { env?: Umgebung; jetzt?: Date } = {}): Promise<VormerkErgebnis | null> {
  const neu = neuGewonnen(vorher, nachher);
  if (!neu.length || !brevoKonfiguriert(o.env)) return null;
  const { localDay } = await import('@/lib/zeit');
  const tagHeute = localDay(o.jetzt ?? new Date());
  // Art. 18: eingeschränkte Personen nie (auch nicht im Probelauf — es ginge ja nichts raus).
  const { kontakteFuerVerarbeitung } = await import('@/lib/crm/verarbeitung');
  const erlaubt = new Set((await kontakteFuerVerarbeitung()).map(k => k.id));
  const eingaben: AenderungEingabe[] = [];
  for (const c of neu) {
    const am = [...(c.historie ?? [])].reverse().find(h => h.stufe === 'gewonnen')?.am;
    const tag = am && /^\d{4}-\d{2}-\d{2}/.test(am) ? localDay(new Date(am)) : tagHeute;
    for (const kontaktId of new Set(c.kontaktIds ?? [])) {
      if (erlaubt.has(kontaktId)) eingaben.push({ funktion: 'gewonnen', kontaktId, dealId: c.id, tag, ...(c.gesellschaft ? { gesellschaft: c.gesellschaft } : {}) });
    }
  }
  return brevoAenderungVormerken(eingaben, o);
}

interface KontaktKurz { id: string; werbesperre?: unknown; eingeschraenkt?: unknown }

/** Rein: welche Kontakte haben die Werbesperre bzw. Einschränkung NEU bekommen? */
export function neuGesperrt(vorher: readonly KontaktKurz[], nachher: readonly KontaktKurz[]): { kontaktId: string; grund: SperrGrund }[] {
  const alt = new Map(vorher.map(k => [k.id, k]));
  const r: { kontaktId: string; grund: SperrGrund }[] = [];
  for (const k of nachher) {
    const a = alt.get(k.id);
    if (k.eingeschraenkt && !a?.eingeschraenkt) r.push({ kontaktId: k.id, grund: 'eingeschraenkt' });
    else if (k.werbesperre && !a?.werbesperre) r.push({ kontaktId: k.id, grund: 'werbesperre' });
  }
  return r;
}

/** Aus `aendereKontakte` nach dem Speichern: neue Sperren → Brevo sperren. Nicht unter `ohneBrevoSpiegel`. Wirft nie. */
export async function sperreAusKartei(vorher: readonly KontaktKurz[], nachher: readonly KontaktKurz[], o: { env?: Umgebung; jetzt?: Date } = {}): Promise<VormerkErgebnis | null> {
  if (brevoSpiegelAus() || !brevoKonfiguriert(o.env)) return null;
  const neu = neuGesperrt(vorher, nachher);
  if (!neu.length) return null;
  // Homepage-Leads (15.11.): das Feld „Werbesperre“ und das Ereignis — eigener Schalter `leadSperre`; nur die Werbesperre (Art. 18 geht gar nicht).
  for (const x of neu) if (x.grund === 'werbesperre') await import('./lead-quellen').then(m => m.leadAusSperre(x.kontaktId, o.jetzt)).catch(() => undefined);
  return brevoAenderungVormerken(neu.map(x => ({ funktion: 'sperre' as const, ...x })), o);
}

// ── Probelauf lesen, leeren, Frist, Art. 17 ────────────────────────────────────────────────────────────────────────────────────────────

export const ladeProbelauf = async (): Promise<ProbeBestand> => probeLesen(await loadJson<unknown>(BREVO_PROBELAUF));

/** Nur der Inhaber (die Route prüft). Liefert die Zahl der entfernten Einträge. */
export async function probelaufLeeren(): Promise<number> {
  let n = 0;
  await updateJson<unknown>(BREVO_PROBELAUF, cur => { const b = probeLesen(cur); n = Object.keys(b.eintraege).length; return n ? { eintraege: {} } : cur; });
  return n;
}

/** Morgenlauf (Löschfrist „brevo-probelauf“). */
export async function probelaufFristLauf(jetzt = new Date()): Promise<number> {
  let n = 0;
  await updateJson<unknown>(BREVO_PROBELAUF, cur => { if (!cur) return cur; const r = probeAufraeumen(probeLesen(cur), jetzt.getTime()); n = r.n; return r.n ? r.bestand : cur; });
  return n;
}

/** Art. 17 (rein, für lib/crm/person-weitere.ts). */
export function probelaufOhne(roh: unknown, kontaktIds: readonly string[]): { neu: unknown; n: number } {
  if (!roh) return { neu: roh, n: 0 };
  const r = probeOhneKontakt(probeLesen(roh), kontaktIds);
  return { neu: r.n ? r.bestand : roh, n: r.n };
}
