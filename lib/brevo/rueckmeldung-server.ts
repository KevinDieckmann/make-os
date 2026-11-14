// ─── Brevo — Rückmeldungen annehmen und anwenden (Server, 13.11.2026) — Regeln rein in ./rueckmeldung.ts ─────────────────────────────
// Ablauf: die Route säubert den Körper und legt die Ereignisse in die Eingangs-Schlange `brevo-rueckmeldung-eingang` (verschlüsselt) — erst
// DANN antwortet sie 200. Abgearbeitet wird danach (`after`) und im Takt (Rückfall): in EINER Sperre des Zähler-Bestands `brevo-rueckmeldungen`
// (Idempotenz über `gesehen`) wird die Kartei über `aendereKontakte` geändert (Werbesperre, Rückläufer), danach Sperrliste und die Werbesperre
// einer Firma mit genau dieser Adresse (wie der Abmeldelink), zuletzt werden die erledigten Ereignisse aus der Schlange genommen.
// Sperr-Reihenfolge: `brevo-rueckmeldungen` → `kontakte`, danach (nicht darin) `brevo-rueckmeldungen` → `newsletter-anmeldungen` (Rückläufer der
// Bestätigungsmail); Sperrliste und `crm` erst NACH dieser Sperre (nie verschachtelt umgekehrt).
// Nie eine Adresse ins Log, ins Protokoll (das Änderungsprotokoll nennt nur Kennung + Feldnamen) oder in eine Antwort.

import { loadJson, updateJson, updateJsonAsync } from '@/lib/store/local-db';
import { aendereKontakte } from '@/lib/crm/kartei-schreiben';
import { sperren } from '@/lib/crm/sperrliste';
import { abmeldungAnwenden } from '@/lib/datenschutz/abmelden-server';
import { adresseNorm } from '@/lib/crm/emails';
import { localDay } from '@/lib/zeit';
import type { Kontakt } from '@/lib/make-one/crm';
import { mailEreignisAnhaengen, type MailEreignis } from './vorlagen';
import {
  leererStand, standSaeubern, standAufraeumen, rueckmeldungAnwenden, sperreAusBrevo, unzustellbarSetzen, unzustellbarAufheben,
  rueckmeldungZaehler, mailStandFuer, type RmEreignis, type RueckmeldungStand, type RmWirkung, type MailStand, type RmArt,
} from './rueckmeldung';

export const RM_EINGANG = 'brevo-rueckmeldung-eingang';
export const RM_STAND = 'brevo-rueckmeldungen';
/** Mehr wartende Ereignisse nimmt die Schlange nicht an → 429 (Brevo wiederholt dann; nie still verwerfen). */
export const EINGANG_MAX = 20_000;
/** So viele Ereignisse arbeitet ein Lauf höchstens ab (der Rest im nächsten Lauf). */
const JE_LAUF = 2_000;

interface Eingang { eingang: RmEreignis[] }

export class EingangVoll extends Error { constructor() { super('Eingang voll'); this.name = 'EingangVoll'; } }

const eingangSaeubern = (roh: unknown): RmEreignis[] =>
  roh && typeof roh === 'object' && Array.isArray((roh as Eingang).eingang) ? (roh as Eingang).eingang.filter(e => e && typeof e.s === 'string' && typeof e.adresse === 'string') : [];

/** Ereignisse in die Schlange legen (ohne Doppelte). Voll → `EingangVoll` (die Route antwortet 429). */
export async function einreihen(ereignisse: readonly RmEreignis[]): Promise<number> {
  if (!ereignisse.length) return 0;
  let neu = 0;
  await updateJson<Eingang>(RM_EINGANG, cur => {
    const l = eingangSaeubern(cur);
    const da = new Set(l.map(e => e.s));
    const dazu = ereignisse.filter(e => !da.has(e.s));
    if (!dazu.length) return cur ?? { eingang: [] };
    if (l.length + dazu.length > EINGANG_MAX) throw new EingangVoll();
    neu = dazu.length;
    return { eingang: [...l, ...dazu] };
  });
  return neu;
}

export async function ladeRueckmeldungen(): Promise<RueckmeldungStand> {
  return standSaeubern(await loadJson<RueckmeldungStand>(RM_STAND));
}

export async function eingangAnzahl(): Promise<number> {
  return eingangSaeubern(await loadJson<Eingang>(RM_EINGANG)).length;
}

const G = globalThis as unknown as { __brevoRmLauf?: Promise<{ verarbeitet: number }> | null };

/** Die Schlange abarbeiten — höchstens ein Lauf je Prozess (ein zweiter Aufruf wartet auf den laufenden). */
export function rueckmeldungenAbarbeiten(jetzt = new Date()): Promise<{ verarbeitet: number }> {
  if (G.__brevoRmLauf) return G.__brevoRmLauf;
  const lauf = abarbeiten(jetzt).finally(() => { G.__brevoRmLauf = null; });
  G.__brevoRmLauf = lauf;
  return lauf;
}

async function abarbeiten(jetzt: Date): Promise<{ verarbeitet: number }> {
  const offen = eingangSaeubern(await loadJson<Eingang>(RM_EINGANG)).slice(0, JE_LAUF); // nur dieser Lauf — der Rest bleibt in der Schlange
  if (!offen.length) return { verarbeitet: 0 };
  const heute = localDay(jetzt), iso = jetzt.toISOString();
  let wirkung: RmWirkung | null = null;
  const gesperrt: Kontakt[] = [];
  const anmeldungenGeaendert: string[] = [];
  await updateJsonAsync<RueckmeldungStand>(RM_STAND, async cur => {
    const stand = standSaeubern(cur);
    let w: RmWirkung | null = null;
    gesperrt.length = 0;
    await aendereKontakte(k => {
      const kontakte = Array.isArray(k?.kontakte) ? k!.kontakte : [];
      w = rueckmeldungAnwenden(stand, offen, kontakte, ms => localDay(new Date(ms)), iso);
      const sperr = new Map(w.sperren.map(x => [x.id, x.art] as const));
      const unz = new Map(w.unzustellbar.map(x => [x.id, x.adresse] as const));
      const wieder = new Map(w.wiederZugestellt.map(x => [x.id, x.adresse] as const));
      const spur = new Map<string, RmWirkung['spuren']>();
      for (const x of w.spuren) spur.set(x.id, [...(spur.get(x.id) ?? []), x]);
      if (!sperr.size && !unz.size && !wieder.size && !spur.size) return k ?? { kontakte: [] };
      let anders = false;
      const neu = kontakte.map(kt => {
        let n = kt;
        const art = sperr.get(kt.id);
        if (art) n = sperreAusBrevo(n, art, heute, iso, abmeldungAnwenden);
        const u = unz.get(kt.id); if (u) n = unzustellbarSetzen(n, u, heute, iso);
        const z = wieder.get(kt.id); if (z) n = unzustellbarAufheben(n, z);
        const sp = spur.get(kt.id); if (sp) n = mailSpurAnhaengen(n, sp);
        if (n !== kt) { anders = true; if (art && !kt.werbesperre) gesperrt.push(n); }
        return n;
      });
      return anders ? { ...k!, kontakte: neu } : k!;
    }, { art: 'system' });
    // Rückläufer der Newsletter-Bestätigungsmail (14.11.) — in DIESER Sperre (nach der Kartei, nie darin), damit `gesehen` und die Anmeldung
    // zusammen gelten; die Regel ist idempotent, eine Wiederholung ändert nichts.
    const zu = w ? (w as RmWirkung).zustellung : [];
    if (zu.length) anmeldungenGeaendert.push(...await anmeldungRuecklaeufer(zu));
    wirkung = w;
    return standAufraeumen(w ? (w as RmWirkung).stand : stand, heute);
  });
  const w = wirkung as RmWirkung | null;
  if (!w) return { verarbeitet: 0 };
  if (anmeldungenGeaendert.length) {
    const { protokolliere } = await import('@/lib/store/aenderungsprotokoll');
    const { ANMELDUNGEN } = await import('@/lib/newsletter/regeln');
    await protokolliere(ANMELDUNGEN, anmeldungenGeaendert.map(id => ({ liste: 'anmeldungen', op: 'geaendert' as const, id, felder: ['mailZurueck'] })), { art: 'system' }).catch(() => { /* nur Protokoll */ });
  }
  // Sperrliste (Fingerabdrücke) — damit kein Import die Person wieder werblich anlegt.
  if (gesperrt.length) await sperren(gesperrt, 'werbesperre', heute).catch(e => console.error('[brevo] Rückmeldung Sperrliste:', e instanceof Error ? e.name : 'Fehler'));
  // Betriebe ohne Ansprechpartner (wie der Abmeldelink): Firma mit genau dieser Adresse bekommt die Werbesperre.
  if (w.sperrAdressen.length) await firmenSperren(w.sperrAdressen, heute, iso).catch(e => console.error('[brevo] Rückmeldung Firmen:', e instanceof Error ? e.name : 'Fehler'));
  // Hard-Bounce an die Adresse einer Firma ohne Kontakt (14.11.): Firmen-Kampagnen nehmen sie nicht mehr; eine spätere Zustellung gibt sie frei.
  if (w.ohneKontaktZustellung.length) await firmenRuecklaeufer(w.ohneKontaktZustellung).catch(e => console.error('[brevo] Rückmeldung Firmen-Rückläufer:', e instanceof Error ? e.name : 'Fehler'));
  const erledigt = new Set(w.erledigt);
  await updateJson<Eingang>(RM_EINGANG, cur => {
    const l = eingangSaeubern(cur);
    const rest = l.filter(e => !erledigt.has(e.s));
    return rest.length === l.length ? (cur ?? { eingang: [] }) : { eingang: rest };
  });
  return { verarbeitet: w.erledigt.length };
}

/**
 * Andock-Stelle (Branch `brevo-vorlagen`, noch nicht zusammengeführt): Stufen an der Aktivität mit genau dieser Brevo-message-id vermerken —
 * dort `Aktivitaet.brevo` (`BrevoMailSpur`) und `mailEreignisAnhaengen(aktivitaeten, messageId, art, am)` (lib/brevo/vorlagen.ts, idempotent,
 * unbekannte message-id → null). Beim Zusammenführen hier einsetzen:
 *   let a = k.aktivitaeten; for (const s of spuren) a = mailEreignisAnhaengen(a, s.messageId, s.art, s.am) ?? a;
 *   return a === k.aktivitaeten ? k : { ...k, aktivitaeten: a };
 * (ggf. die Art auf die Wörter der Spur abbilden). Bis dahin: unverändert — die Stufen stehen im Bestand `brevo-rueckmeldungen` und in der Akte.
 */
/** Rückmeldung → Spur an der Aktivität der gesendeten Mail (`Aktivitaet.brevo`, gefunden über die message-id). Ohne passende Aktivität bleibt der
 *  Kontakt unverändert (die Zähler je Kontakt stehen trotzdem im Bestand `brevo-rueckmeldungen`). */
const SPUR_ART: Partial<Record<RmArt, MailEreignis>> = { zugestellt: 'zugestellt', geoeffnet: 'geoeffnet', geklickt: 'geklickt', hard: 'bounce', spam: 'abgemeldet', abmeldung: 'abgemeldet' };
function mailSpurAnhaengen(k: Kontakt, spuren: RmWirkung['spuren']): Kontakt {
  let akt = k.aktivitaeten ?? [];
  let anders = false;
  for (const sp of spuren) {
    const art = SPUR_ART[sp.art];
    if (!art) continue;
    const n = mailEreignisAnhaengen(akt, sp.messageId, art, sp.am);
    if (n && (n.length !== akt.length || n.some((a, i) => a !== akt[i]))) { akt = n; anders = true; }
  }
  return anders ? { ...k, aktivitaeten: akt } : k;
}

/**
 * Rückläufer der Bestätigungsmail an die Newsletter-Anmeldung (`mailBrevo.messageId` → `mailZurueck`). Erst ohne Sperre nachsehen, ob überhaupt eine
 * unbestätigte Anmeldung eine dieser message-ids trägt (die meisten Zustellungen gehören zu anderen Mails) — nur dann die Anmeldungen sperren.
 * Gibt die geänderten Kennungen zurück (für das Protokoll; nie Adressen).
 */
async function anmeldungRuecklaeufer(zu: RmWirkung['zustellung']): Promise<string[]> {
  const { ladeAnmeldungen, aendereAnmeldungen } = await import('@/lib/newsletter/speicher');
  const { ruecklaeuferAnwenden } = await import('@/lib/newsletter/regeln');
  const norm = (m: string) => m.trim().replace(/^<|>$/g, '');
  const offen = new Set((await ladeAnmeldungen()).anmeldungen.flatMap(a => (a.mailBrevo?.messageId && !a.bestaetigt ? [norm(a.mailBrevo.messageId)] : [])));
  const passend = zu.filter(x => offen.has(norm(x.messageId)));
  if (!passend.length) return [];
  let geaendert: string[] = [];
  await aendereAnmeldungen(b => { const r = ruecklaeuferAnwenden(b, passend); geaendert = r.geaendert; return r.bestand; });
  return geaendert;
}

async function firmenSperren(adressen: readonly string[], heute: string, iso: string): Promise<void> {
  const set = new Set(adressen);
  const { aendereCrm } = await import('@/lib/crm/speicher');
  await aendereCrm(b => {
    let n = 0;
    const firmen = b.firmen.map(f => (!f.werbesperre && f.email && set.has(adresseNorm(f.email)) ? (n++, { ...f, werbesperre: { seit: heute, grund: 'Abmeldung/Spam-Beschwerde über Brevo (Widerspruch, Art. 21)' }, geaendert: iso }) : f));
    return n ? { ...b, firmen } : b;
  }, { art: 'system' });
}

/**
 * Rückläufer an eine Firmen-Adresse (kein Kontakt trägt sie): kleinste Lösung ohne neues Firmen-Feld — die Adresse kommt in die „ungültig“-Liste
 * des Kampagnen-Motors (`ungueltigAendern`, nur Fingerabdrücke, Protokoll nur Feldname). Nur Adressen, die eine Firma wirklich trägt.
 */
async function firmenRuecklaeufer(liste: RmWirkung['ohneKontaktZustellung']): Promise<void> {
  const { ladeCrm } = await import('@/lib/crm/speicher');
  const firmenAdressen = new Set((await ladeCrm()).firmen.map(f => adresseNorm(f.email)).filter(Boolean));
  const treffer = liste.filter(x => firmenAdressen.has(x.adresse));
  if (!treffer.length) return;
  const { ungueltigAendern } = await import('@/lib/crm/kampagnen-motor');
  await ungueltigAendern({ hinzu: treffer.filter(x => x.art === 'hard').map(x => x.adresse), weg: treffer.filter(x => x.art === 'zugestellt').map(x => x.adresse), wer: { art: 'system' } });
}

/** Rückmeldungen des Takts: Schlange abarbeiten, wenn etwas liegt (Rückfall, falls `after` nicht lief). Wirft nie. */
export async function rueckmeldungenImTakt(jetzt = new Date()): Promise<boolean> {
  try {
    if (!(await eingangAnzahl())) return false;
    await rueckmeldungenAbarbeiten(jetzt);
    return true;
  } catch (e) { console.warn(`[brevo] Rückmeldung: ${e instanceof Error ? e.name : 'Fehler'}`); return false; }
}

/** Für die Akte (nur eigene Kennungen, nie Adressen). */
export async function mailStandLesen(kontaktId: string, messageId?: string): Promise<MailStand[]> {
  return mailStandFuer(await ladeRueckmeldungen(), kontaktId, messageId);
}

/** Für Karte und HOI — nur Zahlen. */
export async function rueckmeldungLage(): Promise<ReturnType<typeof rueckmeldungZaehler> & { wartend: number }> {
  const [s, wartend] = await Promise.all([ladeRueckmeldungen().catch(() => leererStand()), eingangAnzahl().catch(() => 0)]);
  return { ...rueckmeldungZaehler(s), wartend };
}

// ── Zähler im Prozess (nur Zahlen, für Karte und Head of IT) ──────────────────────────────────────────────────────────────────

interface RmAufrufe { abgelehnt: number; angenommen: number; letzterAngenommen?: number; letzterAbgelehnt?: number; seit: number }
const Z = globalThis as unknown as { __brevoRmAufrufe?: RmAufrufe };
const aufrufe = (): RmAufrufe => (Z.__brevoRmAufrufe ??= { abgelehnt: 0, angenommen: 0, seit: Date.now() });
export const rmAufrufe = (): RmAufrufe => ({ ...aufrufe() });
export function rmAbgelehnt(jetzt = Date.now()): void { const a = aufrufe(); a.abgelehnt++; a.letzterAbgelehnt = jetzt; }
export function rmAngenommen(jetzt = Date.now()): void { const a = aufrufe(); a.angenommen++; a.letzterAngenommen = jetzt; }
/** Nur für Tests. */
export function _rmZuruecksetzen(): void { delete Z.__brevoRmAufrufe; G.__brevoRmLauf = null; }
