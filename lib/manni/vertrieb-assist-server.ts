// ─── Manni: Vertriebs-Assistenten (23.12.) — nur Server ───────────────────────────────────────────────────────────────────────────
// Regeln rein in lib/crm/vertrieb-assist.ts. Hier: lesen über `crmSicht` (Art. 18 fehlt, private Notizen der anderen weg, IBAN maskiert), Karten NUR
// über `crmVorschlag` (dieselben Prüfungen wie im Gespräch: Werbesperre, Kanal-Ampel, Stände) bzw. `lege`, Glocke NUR über `melde()` (Art „prozess“ —
// eine neue Art bräche den Rückweg; Telegram neutral über `telegramText`). Nichts geht nach außen: ein Angebot wird nur als Entwurf-Karte vorbereitet.
//   1  `angebotAmAnruf`     „Mach ihm ein Angebot über …“ in der laufenden Power Hour → Karte `angebot_entwurf` für den Kontakt des Schritts + Bühne.
//   2  `montagsbericht`     letzte Woche in Zahlen gegen das Ziel, drei Fokus-Punkte (optional als Aufgaben-Karten).
//   3  `kalteLeadsLesen`    eingeschlafene Leads; Karten `followup` je Kontakt und Monat einmal (`einmalig`).
//   4  `vertriebBriefingLesen` der Vertriebs-Block im Morgen-Briefing (nur Business).
//   5  `haengenLesen`       hängende Deals; Karten `deal_aendern` (nächster Schritt) je Deal und Woche einmal; Glocke je Deal und Woche einmal.
//   +  `vertriebMorgenlauf` Morgenlauf: Glocke hängende Deals, Reaktivierungs-Karten, montags der Hinweis auf den Bericht.

import { localDay } from '@/lib/zeit';
import { WEG } from '@/lib/wege';
import {
  VERTRIEB_ASSIST, dealsHaengen, fokusPunkte, gespraecheHeute, isoWocheKennung, kalteLeads, letzteWoche, reaktivierungFollowup, schrittVorschlag,
  tageszielGespraeche, wochenZahlen, type FokusPunkt, type HaengenderDeal, type KalterLead, type VertriebBriefing, type WochenZahlen,
} from '@/lib/crm/vertrieb-assist';
import type { WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import type { BuehnenZiel } from './buehne';

type Sicht = NonNullable<Awaited<ReturnType<typeof import('./crm-sicht').crmSicht>>>;
const sicht = async (person: string | null | undefined): Promise<Sicht | null> => (person ? (await import('./crm-sicht')).crmSicht(person) : null);
const vid = (r: WerkzeugRueckgabe): string | undefined => (typeof r === 'object' && r.ok && r.art === 'braucht_freigabe' ? r.vorschlagId : undefined);
const satz = (r: WerkzeugRueckgabe): string => (typeof r === 'string' ? r : r.meldung);

/** Merker-Kennungen (Glocke und Karten) — nur Kennungen, Woche bzw. Monat. */
export const MERKER = {
  dealWoche: (deal: string, tag: string) => `vd-${deal}-${isoWocheKennung(tag)}`.slice(0, 80),
  dealMehr: (tag: string) => `vd-mehr-${isoWocheKennung(tag)}`,
  dealKarte: (deal: string, tag: string) => `dn-${deal}-${isoWocheKennung(tag)}`,
  reaktKarte: (kontakt: string, tag: string) => `reakt-${kontakt}-${tag.slice(0, 7)}`,
  reaktGlocke: (tag: string) => `vk-${tag.slice(0, 7)}`,
  montag: (tag: string) => `vm-${isoWocheKennung(tag)}`,
} as const;

// ── 1 Angebot am Anruf ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type AngebotAmAnruf =
  | { ok: true; reply: string; vorschlagIds: string[]; buehnen: (BuehnenZiel & { rolle: 'haupt' | 'bezug' })[] }
  | { ok: false; reply: string; grund: 'privat' | 'kein-anruf' | 'abgelehnt' };

export const ANGEBOT_KEIN_ANRUF = 'Gerade läuft keine Power Hour mit einem Kontakt im aktuellen Schritt — sag mir, für wen das Angebot ist, dann bereite ich den Entwurf vor.';
export const ANGEBOT_NUR_BUSINESS = 'Angebote gehören zum Vertrieb (Business) — im Modus Privat gibt es das nicht. Wechsle oben auf Business, dann geht es.';

/**
 * „Mach ihm ein Angebot über <X>“ während einer laufenden Power Hour: ein ENTWURF für den Kontakt (und Deal) des aktuellen Schritts als Karte im
 * Freigabe-Stapel; die Bühne zeigt Kontakt (haupt) und Freigaben (bezug) nebeneinander. Gestellt und versendet wird nur über die Karte bzw. das
 * Angebots-Tool per Klick — hier nie.
 */
/** Rein (23.12.): offene Angebots-Entwurfs-Karte derselben Person für denselben Kontakt und dasselbe Produkt (Groß/Klein egal) — ihre Kennung. */
export function angebotsKarteSchonDa(offen: readonly { id: string; werkzeug: string; person?: string; eingabe?: Record<string, unknown> }[], person: string, kontakt: string, produkt: string): string | null {
  const p = produkt.trim().toLowerCase();
  const v = offen.find(x => x.werkzeug === 'crm_vorschlag' && (x.person ?? null) === person && x.eingabe?.art === 'angebot_entwurf' && x.eingabe?.kontakt === kontakt
    && Array.isArray(x.eingabe?.positionen) && (x.eingabe!.positionen as { produkt?: unknown }[]).some(q => String(q?.produkt ?? '').trim().toLowerCase() === p));
  return v?.id ?? null;
}

export async function angebotAmAnruf(person: string, produkt: string, o: { sicht: 'business' | 'privat' | null; fremdGelesen?: boolean }): Promise<AngebotAmAnruf> {
  if (o.sicht !== 'business') return { ok: false, reply: ANGEBOT_NUR_BUSINESS, grund: 'privat' };
  const { ablaufBezugFuer } = await import('./ablauf-bezug');
  const b = await ablaufBezugFuer(person, 'business');
  if (!b || b.art !== 'power-hour' || b.bezug.art !== 'kontakt' || !b.bezug.id) return { ok: false, reply: ANGEBOT_KEIN_ANRUF, grund: 'kein-anruf' };
  // 23.12. (Prüf-Schleife): liegt für diesen Kontakt schon ein offener Angebots-Entwurf über dasselbe Produkt, kommt keine zweite Karte dazu.
  const { liesFuer } = await import('./stapel');
  const da = angebotsKarteSchonDa(await liesFuer(person, 'offen', { space: 'business' }).catch(() => []), person, b.bezug.id, produkt);
  if (da) return { ok: true, vorschlagIds: [da], reply: `Der Angebots-Entwurf über „${produkt.slice(0, 80)}“ liegt schon als Karte bereit — ein Ja genügt, nichts ist verschickt.`, buehnen: [] };
  const { crmVorschlag } = await import('./crm-vorschlag');
  const r = await crmVorschlag({ art: 'angebot_entwurf', kontakt: b.bezug.id, ...(b.dealId ? { deal: b.dealId } : {}), positionen: [{ produkt: produkt.slice(0, 120) }] }, '', person,
    { sicht: 'business', ...(o.fremdGelesen ? { zoe: { fremdGelesen: true } } : {}) });
  const id = vid(r);
  if (!id) return { ok: false, reply: satz(r).replace(/^Fehlgeschlagen:\s*/, ''), grund: 'abgelehnt' };
  const { buehnenZielAusEingabe } = await import('./buehne-datensatz-server');
  const wer = { person, sicht: 'business' as const, nurBusiness: null };
  const [kontakt, stapel] = await Promise.all([
    buehnenZielAusEingabe({ art: 'kontakt', kennung: b.bezug.id, warum: 'Im Anruf' }, wer).catch(() => null),
    buehnenZielAusEingabe({ seite: 'stapel', warum: 'Angebots-Entwurf zum Ja' }, wer).catch(() => null),
  ]);
  return {
    ok: true, vorschlagIds: [id],
    reply: `Angebots-Entwurf über „${produkt.slice(0, 80)}“ liegt als Karte neben dem Anruf — nichts ist verschickt. Gestellt und gesendet wird erst mit deinem Klick.`,
    buehnen: [...(kontakt ? [{ ...kontakt.ziel, rolle: 'haupt' as const }] : []), ...(stapel ? [{ ...stapel.ziel, rolle: 'bezug' as const }] : [])],
  };
}

// ── 5 hängende Deals ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Hängende Deals in der Sicht der Person (`eigene`: nur die, für die sie zuständig ist, bzw. ohne Zuständige). */
export function haengenAus(s: Sicht, eigene = false): HaengenderDeal[] {
  const alle = dealsHaengen(s.crm.chancen, s.heute);
  return eigene ? alle.filter(d => !d.besitzer || d.besitzer === s.person || d.besitzer === 'beide') : alle;
}

/** Je hängendem Deal (die dringendsten, höchstens `kartenMax`) eine Karte „nächster Schritt“ — einmal je Deal und Woche. */
export async function haengenKarten(person: string, liste: readonly HaengenderDeal[], heute: string): Promise<{ ids: string[]; abgelehnt: number }> {
  const { crmVorschlag } = await import('./crm-vorschlag');
  const ids: string[] = []; let abgelehnt = 0;
  for (const d of liste.slice(0, VERTRIEB_ASSIST.kartenMax)) {
    const r = await crmVorschlag({ art: 'deal_aendern', deal: d.id, ...schrittVorschlag(d, heute), begruendung: d.gruende.map(g => g.satz).join('; ') }, '', person,
      { sicht: 'business', einmalig: MERKER.dealKarte(d.id, heute) });
    const id = vid(r);
    if (id) ids.push(id); else abgelehnt++;
  }
  return { ids, abgelehnt };
}

// ── 3 eingeschlafene Leads ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export function kalteAus(s: Sicht, eigene = false): KalterLead[] {
  const alle = kalteLeads({ kontakte: s.kontakte, chancen: s.crm.chancen, followups: s.crm.followups ?? [], heute: s.heute });
  if (!eigene) return alle;
  return alle.filter(l => { const k = s.kontakt(l.id); return !k?.besitzer || k.besitzer === s.person || k.besitzer === 'beide'; });
}

/** Karten zur Reaktivierung (Follow-up Anruf am nächsten Werktag) — einmal je Kontakt und Monat; Werbesperre/rote Ampel lehnt `crmVorschlag` ab. */
export async function kalteKarten(person: string, liste: readonly KalterLead[], heute: string, max: number = VERTRIEB_ASSIST.kartenMax): Promise<{ ids: string[]; abgelehnt: number }> {
  const { crmVorschlag } = await import('./crm-vorschlag');
  const ids: string[] = []; let abgelehnt = 0;
  for (const l of liste.slice(0, Math.max(0, Math.min(max, VERTRIEB_ASSIST.listeMax)))) {
    const r = await crmVorschlag({ art: 'followup', kontakt: l.id, ...(l.dealId ? { deal: l.dealId } : {}), ...reaktivierungFollowup(l, heute), begruendung: `eingeschlafen: seit ${l.tage} Tagen kein Kontakt` }, '', person,
      { sicht: 'business', einmalig: MERKER.reaktKarte(l.id, heute) });
    const id = vid(r);
    if (id) ids.push(id); else abgelehnt++;
  }
  return { ids, abgelehnt };
}

// ── 2 Montagsbericht ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface Montagsbericht {
  von: string; bis: string; zahlen: WochenZahlen; zielGespraeche: number | null;
  monat: { gewonnen: number; ziel: number | null; name: string } | null;
  fokus: FokusPunkt[]; haengen: string[]; kalt: number; offeneAngebote: number;
}

export async function montagsbericht(person: string, heute: string = localDay()): Promise<Montagsbericht | null> {
  const s = await sicht(person);
  if (!s) return null;
  const [{ istGespraech }, { gesamtwert }, { prognoseZeitraum }] = await Promise.all([import('@/lib/crm/gespraeche-muster'), import('@/lib/crm/pipeline'), import('@/lib/crm/prognose')]);
  const w = letzteWoche(heute);
  const zahlen = wochenZahlen({ kontakte: s.kontakte, chancen: s.crm.chancen, angebote: s.crm.angebote ?? [], von: w.von, bis: w.bis, istGespraech, wertVon: gesamtwert });
  const zielGespraeche = s.crm.wertelisten?.ziele?.gespraecheWoche ?? null;
  const pr = prognoseZeitraum(s.crm.chancen, heute, { art: 'monat', eigene: s.crm.wahrscheinlichkeiten, zielMonat: s.crm.wertelisten?.ziele?.umsatzNeuMonat ?? null });
  const haengen = haengenAus(s, true);
  const kalt = kalteAus(s, true).length;
  const offeneAngebote = (s.crm.angebote ?? []).filter(a => !a.geloeschtAm && a.status === 'gestellt').length;
  return {
    ...w, zahlen, zielGespraeche, monat: { gewonnen: pr.gewonnen, ziel: pr.ziel, name: pr.name },
    fokus: fokusPunkte({ zahlen, zielGespraeche, haengen: haengen.length, kalt, offeneAngebote }), haengen: haengen.map(d => d.id), kalt, offeneAngebote,
  };
}

/** Die Fokus-Punkte als Aufgaben-Karten (Werkzeug `create_task`, Business, fällig Freitag dieser Woche) — einmal je Person, Woche und Punkt. */
export async function fokusKarten(person: string, fokus: readonly FokusPunkt[], heute: string): Promise<string[]> {
  const { lege } = await import('./stapel');
  const { tagePlus } = await import('@/lib/zeit');
  const wt = (new Date(`${heute}T12:00:00Z`).getUTCDay() + 6) % 7;
  const freitag = tagePlus(heute, Math.max(0, 4 - wt));
  const ids: string[] = [];
  for (const [i, f] of fokus.slice(0, VERTRIEB_ASSIST.fokusPunkte).entries()) {
    const v = await lege({
      werkzeug: 'create_task', gruppe: 'aufgaben', titel: 'Fokus der Woche · Aufgabe anlegen', nachher: `„${f.titel}“ · fällig ${freitag}`,
      eingabe: { title: f.titel, why: f.warum, priority: 'high', faellig: freitag, space: 'business' }, person, quelle: 'gespraech', rechte: 'intern',
      einmalig: `vmf-${person}-${isoWocheKennung(heute)}-${i + 1}`,
    }, { gespraech: 'business' });
    ids.push(v.id);
  }
  return ids;
}

// ── 4 Vertriebs-Block im Morgen-Briefing ───────────────────────────────────────────────────────────────────────────────────────────

/**
 * Der Vertriebs-Block für eine Person — NUR Business (Sicht Privat → null, ohne Kartei-Zugang → null). Termine und Follow-ups aus `anstehendLesen`
 * (dieselbe Quelle wie das Briefing), wartende Karten = offene Karten der Gruppe CRM im Business-Stapel.
 */
export async function vertriebBriefingLesen(person: string, bereich: 'privat' | 'business', jetzt: Date = new Date()): Promise<VertriebBriefing | null> {
  if (bereich !== 'business') return null;
  const s = await sicht(person).catch(() => null);
  if (!s) return null;
  const sicher = async <T>(p: Promise<T>, sonst: T): Promise<T> => { try { return await p; } catch { return sonst; } };
  const [{ anstehendLesen }, { anstehendFuerSpace }, { vorschlaegeFuer }, { istGespraech }] = await Promise.all([
    import('@/lib/heute/anstehend-server'), import('@/lib/heute/anstehend'), import('./stapel'), import('@/lib/crm/gespraeche-muster'),
  ]);
  const [anst, offen] = await Promise.all([
    sicher(anstehendLesen(person, jetzt).then(a => anstehendFuerSpace(a, 'business')), null),
    sicher(vorschlaegeFuer(person, 'offen', 'business'), []),
  ]);
  const mitKontakt = (anst?.termine ?? []).filter(t => t.mitKontakt);
  const erster = mitKontakt.find(t => !t.ganztags);
  const haengen = haengenAus(s, true);
  return {
    termine: { anzahl: mitKontakt.length, ...(erster ? { erster: erster.start.slice(11, 16) } : {}) },
    followups: anst?.followups.length ?? 0,
    wartend: offen.filter(v => v.gruppe === 'crm' || v.werkzeug === 'crm_vorschlag').length,
    haengen: { anzahl: haengen.length, top: haengen.slice(0, VERTRIEB_ASSIST.briefingDeals).map(d => ({ id: d.id, grund: d.gruende[0]?.satz ?? '' })) },
    tagesziel: { gespraeche: tageszielGespraeche(s.crm.wertelisten?.ziele?.gespraecheWoche), heute: gespraecheHeute(s.kontakte, s.heute, person, istGespraech) },
  };
}

// ── Morgenlauf ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Steht schon eine Meldung mit diesem Bezug (gelesen oder nicht)? Dann nicht noch einmal — „einmal je Deal und Woche“ auch nach dem Lesen. */
async function schonGemeldet(person: string, id: string): Promise<boolean> {
  const [{ loadJson }, { meldungenSpeicher }, { bestandSaeubern }] = await Promise.all([import('@/lib/store/local-db'), import('@/lib/meldungen/speicher'), import('@/lib/meldungen/regeln')]);
  const b = bestandSaeubern(await loadJson(meldungenSpeicher(person)));
  return b.eintraege.some(m => m.bezug?.id === id || (m.enthalten ?? []).some(x => x.bezug?.id === id));
}

export const GLOCKE = {
  deal: 'Ein Deal hängt — nächster Schritt fehlt, ist überfällig oder die Stufe dauert zu lange',
  dealMehr: (n: number) => `${n} weitere Deals hängen — frag Manni „Welche Deals hängen?“`,
  kalt: (n: number) => `${n} ${n === 1 ? 'eingeschlafener Lead wartet' : 'eingeschlafene Leads warten'} — Karten zum Wiedermelden liegen bereit`,
  montag: 'Dein Vertriebsbericht der letzten Woche liegt bereit — frag Manni „Wie lief der Vertrieb letzte Woche?“',
} as const;

/** Rein: braucht der Morgen eine Meldung „Bericht liegt bereit“? Nur montags. */
export const istMontag = (tag: string): boolean => new Date(`${tag}T12:00:00Z`).getUTCDay() === 1;

/**
 * Morgenlauf (Business, je Person mit Business-Sicht im Haushalt, ohne Team-Konten; Sperre der Instanz fail-closed): Glocke für eigene hängende Deals (je Deal und Woche einmal, höchstens
 * `warnungenMax`, darüber eine Sammelmeldung), Reaktivierungs-Karten für eigene eingeschlafene Leads (je Kontakt und Monat einmal) + eine Glocke,
 * montags der Hinweis auf den Bericht. Wirft nie; eine Person hält die anderen nicht auf. Rückgabe: Zahlen für die Schrittmeldung.
 */
export async function vertriebMorgenlauf(heute: string = localDay()): Promise<{ deals: number; karten: number; montag: number; sperre?: string }> {
  const { melde } = await import('@/lib/meldungen/melden');
  const z = { deals: 0, karten: 0, montag: 0 };
  // 23.12. (Sicherheits-Audit): derselbe fail-closed Riegel wie der Manni-Auslöser — Not-Aus, unlesbare Agenten-Einstellung, Budget, Instanz privat
  // legen keine Karten und läuten keine Glocke. Und nur Personen mit Business-Sicht im Haushalt, nie ein Team-Konto (vorher: alle Haushaltspersonen).
  const { sperreDerInstanz, businessPersonen } = await import('./ausloeser-server');
  const sperre = await sperreDerInstanz().catch(() => 'unlesbar' as const);
  if (sperre) return { ...z, sperre };
  const personen = await businessPersonen().catch(() => new Set<string>());
  for (const speicher of personen) {
    const p = { speicher };
    try {
      const s = await sicht(p.speicher);
      if (!s) continue;
      const haengen = haengenAus(s, true);
      let gemeldet = 0, uebrig = 0;
      for (const d of haengen) {
        const id = MERKER.dealWoche(d.id, heute);
        if (await schonGemeldet(p.speicher, id)) continue;
        if (gemeldet >= VERTRIEB_ASSIST.warnungenMax) { uebrig++; continue; }
        await melde({ an: p.speicher, art: 'prozess', titel: GLOCKE.deal, link: WEG.deal(d.id), bezug: { art: 'prozess', id }, hinweis: 'vertrieb' });
        gemeldet++;
      }
      if (uebrig && !(await schonGemeldet(p.speicher, MERKER.dealMehr(heute)))) {
        await melde({ an: p.speicher, art: 'prozess', titel: GLOCKE.dealMehr(uebrig), link: WEG.manni('business'), bezug: { art: 'prozess', id: MERKER.dealMehr(heute) }, hinweis: 'vertrieb' });
      }
      z.deals += gemeldet;
      const kalt = kalteAus(s, true);
      if (kalt.length) {
        const k = await kalteKarten(p.speicher, kalt, heute);
        z.karten += k.ids.length;
        if (k.ids.length && !(await schonGemeldet(p.speicher, MERKER.reaktGlocke(heute)))) {
          await melde({ an: p.speicher, art: 'prozess', titel: GLOCKE.kalt(kalt.length), link: WEG.freigaben(), bezug: { art: 'prozess', id: MERKER.reaktGlocke(heute) }, hinweis: 'vertrieb' });
        }
      }
      if (istMontag(heute) && !(await schonGemeldet(p.speicher, MERKER.montag(heute)))) {
        await melde({ an: p.speicher, art: 'prozess', titel: GLOCKE.montag, link: WEG.manni('business'), bezug: { art: 'prozess', id: MERKER.montag(heute) }, hinweis: 'vertrieb' });
        z.montag++;
      }
    } catch { /* eine Person hält die anderen nicht auf */ }
  }
  return z;
}
