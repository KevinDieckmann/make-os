// ─── Brevo — Rückmeldungen annehmen und anwenden (Server, 13.11.2026) — Regeln rein in ./rueckmeldung.ts ─────────────────────────────
// Ablauf: die Route säubert den Körper und legt die Ereignisse in die Eingangs-Schlange `brevo-rueckmeldung-eingang` (verschlüsselt) — erst
// DANN antwortet sie 200. Abgearbeitet wird danach (`after`) und im Takt (Rückfall): in EINER Sperre des Zähler-Bestands `brevo-rueckmeldungen`
// (Idempotenz über `gesehen`) wird die Kartei über `aendereKontakte` geändert (Werbesperre, Rückläufer), danach Sperrliste und die Werbesperre
// einer Firma mit genau dieser Adresse (wie der Abmeldelink), zuletzt werden die erledigten Ereignisse aus der Schlange genommen.
// 14.11. (M1): Sperrliste, Firmen-Werbesperre, Firmen-Rückläufer, Liste „ohne Kontakt“ und die Klärung „Vorlage gesendet? unklar“ stehen als
// NACHARBEIT in der Schlange (`nacharbeit`, in derselben Sperre, in der die Ereignisse dort fallen) — erst ein gelungener Schritt nimmt sie heraus;
// ein gescheiterter bleibt für den nächsten Lauf (Takt), der Head of IT meldet ihn (`rueckmeldungLage().nacharbeit`).
// Sperr-Reihenfolge: `brevo-rueckmeldungen` → `kontakte`, danach (nicht darin) `brevo-rueckmeldungen` → `newsletter-anmeldungen` (Rückläufer der
// Bestätigungsmail); Sperrliste und `crm` erst NACH dieser Sperre (nie verschachtelt umgekehrt).
// 14.11. (P4): Rückmeldungen zu Beleg-Mails (Angebot, Vertrag) finden ihren Beleg (message-id, sonst unser Tag; Index `belegIndexLaden` VOR der
// Sperre, nur lesend) und stehen als Nacharbeit `belege` an: Stand am Beleg (`versand.brevo`, nur vorwärts), bei „kam nicht an“ EIN Follow-up
// `fu-bb-<beleg>` „… kam nicht an — Adresse prüfen“ an die zuständige Person + Meldung. Spam/Abmeldung sperrt wie bei jeder Brevo-Mail über die
// Kartei (oben) — am Beleg nur der Vermerk, keine zweite Sperre.
// Nie eine Adresse ins Log, ins Protokoll (das Änderungsprotokoll nennt nur Kennung + Feldnamen) oder in eine Antwort.

import { loadJson, updateJson, updateJsonAsync } from '@/lib/store/local-db';
import { aendereKontakte } from '@/lib/crm/kartei-schreiben';
import { ohneBrevoSpiegel } from './aenderung-freigabe';
import { sperren } from '@/lib/crm/sperrliste';
import { abmeldungAnwenden } from '@/lib/datenschutz/abmelden-server';
import { adresseNorm } from '@/lib/crm/emails';
import { localDay } from '@/lib/zeit';
import type { Kontakt } from '@/lib/make-one/crm';
import { mailEreignisAnhaengen, type MailEreignis } from './vorlagen';
import { unklarKlaeren } from './unklar';
import {
  leererStand, standSaeubern, standAufraeumen, rueckmeldungAnwenden, sperreAusBrevo, unzustellbarSetzen, unzustellbarAufheben,
  rueckmeldungZaehler, mailStandFuer, nacharbeitAus, nacharbeitVereinen, nacharbeitOhne, nacharbeitSaeubern, nacharbeitAnzahl,
  belegIndex, messageIdNorm,
  type RmEreignis, type RueckmeldungStand, type RmWirkung, type MailStand, type RmArt, type RmNacharbeit, type NacharbeitSchritt, type RmBeleg, type RmBelegIndex,
  type RmBelegRueck,
} from './rueckmeldung';
import { WEG } from '@/lib/wege';
import { BELEG_NAME, belegBounceFollowupId, belegRueckmeldungAnwenden, type BelegArt, type BelegBrevoStand } from './beleg';

export const RM_EINGANG = 'brevo-rueckmeldung-eingang';
export const RM_STAND = 'brevo-rueckmeldungen';
/** Mehr wartende Ereignisse nimmt die Schlange nicht an → 429 (Brevo wiederholt dann; nie still verwerfen). */
export const EINGANG_MAX = 20_000;
/** So viele Ereignisse arbeitet ein Lauf höchstens ab (der Rest im nächsten Lauf). */
const JE_LAUF = 2_000;

interface Eingang { eingang: RmEreignis[]; nacharbeit?: RmNacharbeit | null }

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
    return { ...(cur ?? {}), eingang: [...l, ...dazu] };
  });
  return neu;
}

export async function ladeRueckmeldungen(): Promise<RueckmeldungStand> {
  return standSaeubern(await loadJson<RueckmeldungStand>(RM_STAND));
}

export async function eingangAnzahl(): Promise<number> {
  return eingangSaeubern(await loadJson<Eingang>(RM_EINGANG)).length;
}

/** Offene Nacharbeit (M1) — null, wenn nichts. */
export async function nacharbeitLesen(): Promise<RmNacharbeit | null> {
  return nacharbeitSaeubern((await loadJson<Eingang>(RM_EINGANG))?.nacharbeit);
}

const G = globalThis as unknown as { __brevoRmLauf?: Promise<{ verarbeitet: number }> | null };

/** Die Schlange abarbeiten — höchstens ein Lauf je Prozess (ein zweiter Aufruf wartet auf den laufenden). */
export function rueckmeldungenAbarbeiten(jetzt = new Date()): Promise<{ verarbeitet: number }> {
  if (G.__brevoRmLauf) return G.__brevoRmLauf;
  // P5 (14.11.): Sperren, die aus einer Rückmeldung AUS Brevo entstehen (Abmeldung, Rückläufer), gehen nicht nach Brevo zurück (kein Ping-Pong).
  const lauf = ohneBrevoSpiegel(() => abarbeiten(jetzt)).finally(() => { G.__brevoRmLauf = null; });
  G.__brevoRmLauf = lauf;
  return lauf;
}

async function abarbeiten(jetzt: Date): Promise<{ verarbeitet: number }> {
  const offen = eingangSaeubern(await loadJson<Eingang>(RM_EINGANG)).slice(0, JE_LAUF); // nur dieser Lauf — der Rest bleibt in der Schlange
  const heute = localDay(jetzt), iso = jetzt.toISOString();
  if (!offen.length) { await nacharbeitAusfuehren(heute, iso); return { verarbeitet: 0 }; }
  let wirkung: RmWirkung | null = null;
  const gesperrt: Kontakt[] = [];
  // Beleg-Index VOR der Sperre (nur lesend, nie `crm` in der Sperre des Zähler-Bestands). Scheitert das Laden, gilt der Tag allein (null).
  const belege = await belegIndexLaden().catch(e => { console.warn(`[brevo] Rückmeldung Belege: ${e instanceof Error ? e.name : 'Fehler'}`); return null; });
  const anmeldungenGeaendert: string[] = [];
  await updateJsonAsync<RueckmeldungStand>(RM_STAND, async cur => {
    const stand = standSaeubern(cur);
    let w: RmWirkung | null = null;
    gesperrt.length = 0;
    await aendereKontakte(k => {
      const kontakte = Array.isArray(k?.kontakte) ? k!.kontakte : [];
      w = rueckmeldungAnwenden(stand, offen, kontakte, ms => localDay(new Date(ms)), iso, belege);
      const sperr = new Map(w.sperren.map(x => [x.id, x.art] as const));
      const gruppe = (l: { id: string; adresse: string }[]) => { const m = new Map<string, string[]>(); for (const x of l) m.set(x.id, [...(m.get(x.id) ?? []), x.adresse]); return m; };
      const unz = gruppe(w.unzustellbar), wieder = gruppe(w.wiederZugestellt);
      const spur = new Map<string, RmWirkung['spuren']>();
      for (const x of w.spuren) spur.set(x.id, [...(spur.get(x.id) ?? []), x]);
      if (!sperr.size && !unz.size && !wieder.size && !spur.size) return k ?? { kontakte: [] };
      let anders = false;
      const neu = kontakte.map(kt => {
        let n = kt;
        const art = sperr.get(kt.id);
        if (art) n = sperreAusBrevo(n, art, heute, iso, abmeldungAnwenden);
        for (const u of unz.get(kt.id) ?? []) n = unzustellbarSetzen(n, u, heute, iso);
        for (const z of wieder.get(kt.id) ?? []) n = unzustellbarAufheben(n, z);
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
    // Nacharbeit festhalten und die erledigten Ereignisse aus der Schlange nehmen — in EINEM Schreiben (M1: nichts fällt weg, bevor die Folge-
    // schritte gesichert sind). Ein anderer Bestand als der gesperrte (erlaubt: außen updateJsonAsync, innen updateJson).
    if (w) {
      const ww = w as RmWirkung;
      const neuArbeit = nacharbeitAus(ww, gesperrt.map(x => x.id), iso);
      const erledigt = new Set(ww.erledigt);
      await updateJson<Eingang>(RM_EINGANG, c => {
        const l = eingangSaeubern(c);
        const rest = l.filter(e => !erledigt.has(e.s));
        const na = nacharbeitVereinen(nacharbeitSaeubern(c?.nacharbeit), neuArbeit);
        if (rest.length === l.length && !neuArbeit) return c ?? { eingang: [] };
        return { eingang: rest, ...(na ? { nacharbeit: na } : {}) };
      });
    }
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
  await nacharbeitAusfuehren(heute, iso);
  return { verarbeitet: w.erledigt.length };
}

/**
 * Die Nacharbeit ausführen (M1). Jeder Schritt für sich: gelingt er, fällt er heraus; scheitert er, bleibt er (nur der Fehlername ins Log, nie eine
 * Adresse). Schritte:
 *  · Sperrliste der neu gesperrten Kontakte (Merkmale frisch aus der Kartei — ein inzwischen gelöschter Kontakt steht über Art. 17 schon darauf);
 *  · Sperrliste über die Adresse ohne Kontakt (H1) — ein späterer Import, ein Formular oder Netzwerken legt sie nicht werblich neu an;
 *  · Werbesperre einer Firma mit genau dieser Adresse (wie der Abmeldelink); Firmen-Rückläufer (Kampagnen-Motor);
 *  · Liste „ohne Kontakt“ (maskiert, N1); Klärung „Vorlage gesendet? unklar“ (M7).
 */
async function nacharbeitAusfuehren(heute: string, iso: string): Promise<void> {
  const n = await nacharbeitLesen();
  if (!n) return;
  const ok = new Set<NacharbeitSchritt>();
  const schritt = async (name: NacharbeitSchritt, liste: readonly unknown[] | undefined, fn: () => Promise<unknown>) => {
    if (!liste?.length) { ok.add(name); return; }
    try { await fn(); ok.add(name); } catch (e) { console.error(`[brevo] Rückmeldung Nacharbeit ${name}:`, e instanceof Error ? e.name : 'Fehler'); }
  };
  await schritt('sperrKontakte', n.sperrKontakte, async () => {
    const ids = new Set(n.sperrKontakte);
    const { kontakteFuerVerarbeitung } = await import('@/lib/crm/verarbeitung');
    await sperren((await kontakteFuerVerarbeitung({ mitEingeschraenkten: true })).filter(k => ids.has(k.id)), 'werbesperre', heute);
  });
  await schritt('sperrAdressen', n.sperrAdressen, () => sperren(n.sperrAdressen!.map(email => ({ email })), 'werbesperre', heute));
  await schritt('firmenSperren', n.firmenSperren, () => firmenSperren(n.firmenSperren!, heute, iso));
  await schritt('firmenZustellung', n.firmenZustellung, () => firmenRuecklaeufer(n.firmenZustellung!));
  await schritt('unzugeordnet', n.unzugeordnet, async () => { const { unzugeordnetAufnehmen } = await import('./unzugeordnet-server'); await unzugeordnetAufnehmen(n.unzugeordnet!, iso); });
  await schritt('unklarKlaeren', n.unklarKlaeren, () => unklarAnwenden(n.unklarKlaeren!));
  await schritt('belege', n.belege, () => belegeAnwenden(n.belege!, heute, iso));
  await updateJson<Eingang>(RM_EINGANG, cur => {
    const na = nacharbeitOhne(nacharbeitSaeubern(cur?.nacharbeit), ok, iso);
    const { nacharbeit: _alt, ...rest } = cur ?? { eingang: [] };
    return { ...rest, eingang: eingangSaeubern(cur), ...(na ? { nacharbeit: na } : {}) };
  });
}

// ── Belege (P4) ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Index der Belege mit ihrer message-id (Angebote aus dem CRM, Verträge des Haushalts des Inhabers) — nur Kennungen. */
export async function belegIndexLaden(): Promise<RmBelegIndex> {
  const [{ ladeCrm }, { vertraegeLaden }, { haushaltDesInhabers }] = await Promise.all([
    import('@/lib/crm/speicher'), import('@/lib/vertraege/server'), import('@/lib/zugang/haushalt-inhaber'),
  ]);
  const h = await haushaltDesInhabers();
  const [crm, vertraege] = await Promise.all([ladeCrm(), h ? vertraegeLaden(h) : Promise.resolve([])]);
  const l: RmBeleg[] = [];
  const mit = (art: BelegArt, x: { id: string; kontaktId?: string; versand?: { brevo?: BelegBrevoStand } }) =>
    l.push({ art, id: x.id, ...(x.kontaktId ? { kontaktId: x.kontaktId } : {}), ...(x.versand?.brevo?.messageId ? { messageId: x.versand.brevo.messageId } : {}) });
  for (const a of crm.angebote ?? []) mit('angebot', a);
  for (const v of vertraege) mit('vertrag', v);
  return belegIndex(l);
}

/**
 * Rückmeldungen am Stand EINES Belegs anwenden (rein): nur, wenn sie zur zuletzt gesendeten Mail passen (gleiche message-id; ohne message-id bei
 * Brevo gilt der Tag). Ein „unklar“ ohne message-id wird durch jede Rückmeldung geklärt (die Mail ist offenbar hinaus) — erst dann zählt sie.
 * `bounce` = „kam nicht an“ wurde JETZT erstmals gesetzt (→ Follow-up).
 */
export function belegStandFortschreiben(s: BelegBrevoStand | undefined, liste: readonly RmBelegRueck[]): { stand: BelegBrevoStand | undefined; bounce: boolean } {
  if (!s) return { stand: s, bounce: false };
  let n = s;
  for (const x of [...liste].sort((a, b) => a.am.localeCompare(b.am))) {
    if (n.zustand === 'unklar' && !n.messageId && x.messageId) n = { ...n, zustand: 'gesendet', messageId: x.messageId };
    if (x.messageId && n.messageId && messageIdNorm(x.messageId) !== messageIdNorm(n.messageId)) continue; // Rückmeldung einer früheren Mail
    if (n.zustand !== 'gesendet') continue;
    n = belegRueckmeldungAnwenden(n, x.ereignis, x.am);
  }
  return { stand: n, bounce: !s.kamNichtAn && !!n.kamNichtAn };
}

const mitStand = <T extends { versand?: { brevo?: BelegBrevoStand } }>(x: T, neu: BelegBrevoStand): T => ({ ...x, versand: { ...(x.versand ?? {}), brevo: neu } });

/**
 * Nacharbeit `belege`: Stand am Angebot (in derselben CRM-Sperre wie das Follow-up — beides oder nichts) bzw. am Vertrag (erst das Follow-up im CRM,
 * dann der Vertrag; ein Wiederholungslauf sieht „kam nicht an“ noch nicht am Vertrag und findet das Follow-up schon offen — nichts doppelt).
 * Idempotent: dieselbe Rückmeldung ändert nichts mehr (nur vorwärts), das Follow-up hat eine feste Kennung.
 */
async function belegeAnwenden(liste: readonly RmBelegRueck[], heute: string, iso: string): Promise<void> {
  const je = new Map<string, RmBelegRueck[]>();
  for (const x of liste) je.set(`${x.art}:${x.id}`, [...(je.get(`${x.art}:${x.id}`) ?? []), x]);
  const angebote = [...je].filter(([k]) => k.startsWith('angebot:')).map(([, l]) => l);
  const vertraege = [...je].filter(([k]) => k.startsWith('vertrag:')).map(([, l]) => l);
  const [{ aendereCrm }, { kontakteFuerVerarbeitung }, { inhaberSpeicher }] = await Promise.all([import('@/lib/crm/speicher'), import('@/lib/crm/verarbeitung'), import('@/lib/zugang/haushalt-inhaber')]);
  const inhaber = (await inhaberSpeicher()) ?? undefined;
  // Art. 18: an einer eingeschränkten Person wird nichts vorbereitet (die verarbeitbare Kartei kennt sie nicht) — der Stand am Beleg gilt trotzdem.
  const verarbeitbar = new Set((await kontakteFuerVerarbeitung()).map(k => k.id));
  const zuMelden: BounceMeldung[] = [];

  if (angebote.length) {
    await aendereCrm(b => {
      let anders = false;
      let followups = b.followups ?? [];
      const neu = (b.angebote ?? []).map(a => {
        const l = angebote.find(x => x[0].id === a.id);
        if (!l) return a;
        const r = belegStandFortschreiben(a.versand?.brevo, l);
        if (!r.stand || r.stand === a.versand?.brevo) return a;
        anders = true;
        if (r.bounce) {
          const f = bounceFollowup(b, { art: 'angebot', id: a.id, nummer: a.nummer, kontaktId: a.kontaktId, firmaId: a.firmaId, dealId: a.dealId, von: r.stand.von }, verarbeitbar, inhaber, heute, iso);
          if (f) { followups = f.liste; zuMelden.push(f.melden); }
        }
        return mitStand(a, r.stand);
      });
      return anders ? { ...b, angebote: neu, followups } : b;
    }, { art: 'system' });
  }

  if (vertraege.length) {
    const { haushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
    const h = await haushaltDesInhabers();
    if (!h) throw new Error('Kein Haushalt des Inhabers');
    const { vertraegeLaden, vertragAendernIntern } = await import('@/lib/vertraege/server');
    const alle = await vertraegeLaden(h);
    for (const l of vertraege) {
      const v = alle.find(x => x.id === l[0].id);
      if (!v) continue; // gelöscht — die Rückmeldung steht in der Spur am Kontakt bzw. in den Zählern
      const r = belegStandFortschreiben(v.versand?.brevo, l);
      if (!r.stand || r.stand === v.versand?.brevo) continue;
      if (r.bounce) {
        let melden: BounceMeldung | null = null;
        await aendereCrm(b => {
          const f = bounceFollowup(b, { art: 'vertrag', id: v.id, nummer: v.nummer, kontaktId: v.kontaktId, firmaId: v.firmaId, dealId: v.dealId, von: r.stand!.von }, verarbeitbar, inhaber, heute, iso);
          if (!f) return b;
          melden = f.melden;
          return { ...b, followups: f.liste };
        }, { art: 'system' });
        if (melden) zuMelden.push(melden);
      }
      // Im Schreibweg frisch fortschreiben (zwischen Lesen und Sperre kann ein Senden den Stand ersetzt haben — dann passt die message-id nicht mehr).
      await vertragAendernIntern(h, v.id, cur => { const x = belegStandFortschreiben(cur.versand?.brevo, l); return x.stand && x.stand !== cur.versand?.brevo ? mitStand(cur, x.stand) : cur; }, { art: 'system' });
    }
  }
  // Melden wirft nie; „beide“ bzw. niemand → keine Meldung (das Follow-up steht trotzdem in beiden Listen).
  const { melde } = await import('@/lib/meldungen/melden');
  for (const m of zuMelden) if (m.an && m.an !== 'beide') await melde(m);
}

interface BounceMeldung { an: string; art: 'angebot' | 'vertrag'; titel: string; link: string }

/**
 * Das EINE Follow-up „<Beleg> kam nicht an — Adresse prüfen“ (rein über dem CRM-Bestand). Feste Kennung `fu-bb-<beleg>`: offen → nichts (schon da);
 * erledigt/abgesagt → wieder offen (eine NEUE Mail kam nicht an — `bounce` gilt nur beim ersten Setzen je gesendeter Mail). Bezug Deal → Kontakt →
 * Firma; zuständig = Besitzer des Deals, sonst wer gesendet hat, sonst der Inhaber. Nie für eine eingeschränkte Person (Art. 18). Keine Werbung
 * (`keineWerbung` kennt `fu-bb-`; der Vertrag trägt zusätzlich den Anlass „vertrag“).
 */
function bounceFollowup(
  b: import('@/lib/crm/typen').CrmBestand,
  x: { art: BelegArt; id: string; nummer?: string; kontaktId?: string; firmaId?: string; dealId?: string; von?: string },
  verarbeitbar: ReadonlySet<string>, inhaber: string | undefined, heute: string, iso: string,
): { liste: import('@/lib/crm/typen').FollowUp[]; melden: BounceMeldung } | null {
  if (x.kontaktId && !verarbeitbar.has(x.kontaktId)) return null;
  const id = belegBounceFollowupId(x.id);
  const liste = b.followups ?? [];
  const alt = liste.find(f => f.id === id);
  if (alt?.status === 'offen') return null;
  const deal = x.dealId ? b.chancen.find(c => c.id === x.dealId) : undefined;
  const bezug = deal ? { art: 'chance' as const, id: deal.id } : x.kontaktId ? { art: 'kontakt' as const, id: x.kontaktId } : x.firmaId ? { art: 'firma' as const, id: x.firmaId } : null;
  if (!bezug) return null;
  const zustaendig = deal?.besitzer || x.von || inhaber || 'beide';
  const name = `${BELEG_NAME[x.art]}${x.nummer ? ` ${x.nummer}` : ''}`;
  const text = `${name} kam nicht an — Adresse prüfen`;
  const f: import('@/lib/crm/typen').FollowUp = {
    ...(alt ?? {}), id, bezug, ...(x.kontaktId ? { kontaktId: x.kontaktId } : {}), art: 'mail', text, faellig: heute, zustaendig, status: 'offen', quelle: 'deal',
    ...(x.art === 'vertrag' ? { anlass: 'vertrag' as const } : {}), angelegt: alt?.angelegt ?? iso, geaendert: iso,
  };
  if (alt) { delete f.erledigtAm; delete f.ergebnis; }
  return {
    liste: alt ? liste.map(y => (y.id === id ? f : y)) : [...liste, f],
    melden: { an: zustaendig, art: x.art, titel: text.slice(0, 200), link: x.art === 'angebot' ? WEG.angebot({ angebotId: x.id }) : WEG.vertrag({ vertragId: x.id }) },
  };
}

/** „Vorlage gesendet? unklar“ klären (M7): Aktivität derselben Vorlage am Kontakt → `geklaert`. Idempotent. */
async function unklarAnwenden(liste: NonNullable<RmNacharbeit['unklarKlaeren']>): Promise<void> {
  const je = new Map<string, typeof liste>();
  for (const x of liste) je.set(x.id, [...(je.get(x.id) ?? []), x]);
  await aendereKontakte(k => {
    const kontakte = Array.isArray(k?.kontakte) ? k!.kontakte : [];
    let anders = false;
    const neu = kontakte.map(kt => {
      const r = je.get(kt.id);
      if (!r || !kt.aktivitaeten?.length) return kt;
      const a = unklarKlaeren(kt.aktivitaeten, r);
      if (a === kt.aktivitaeten) return kt;
      anders = true;
      return { ...kt, aktivitaeten: [...a] };
    });
    return anders ? { ...k!, kontakte: neu } : (k ?? { kontakte: [] });
  }, { art: 'system' });
}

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
    if (!(await eingangAnzahl()) && !(await nacharbeitLesen())) return false;
    await rueckmeldungenAbarbeiten(jetzt);
    return true;
  } catch (e) { console.warn(`[brevo] Rückmeldung: ${e instanceof Error ? e.name : 'Fehler'}`); return false; }
}

/** Für die Akte (nur eigene Kennungen, nie Adressen). */
export async function mailStandLesen(kontaktId: string, messageId?: string): Promise<MailStand[]> {
  return mailStandFuer(await ladeRueckmeldungen(), kontaktId, messageId);
}

/** Für Karte und HOI — nur Zahlen. */
export async function rueckmeldungLage(jetzt = Date.now()): Promise<ReturnType<typeof rueckmeldungZaehler> & { wartend: number; nacharbeit: { offen: number; versuche: number; seitMin: number } | null }> {
  const [s, wartend, na] = await Promise.all([ladeRueckmeldungen().catch(() => leererStand()), eingangAnzahl().catch(() => 0), nacharbeitLesen().catch(() => null)]);
  const seit = na ? Date.parse(na.seit) : NaN;
  return {
    ...rueckmeldungZaehler(s), wartend,
    nacharbeit: na ? { offen: nacharbeitAnzahl(na), versuche: na.versuche, seitMin: Number.isFinite(seit) ? Math.max(0, Math.round((jetzt - seit) / 60_000)) : 0 } : null,
  };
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
