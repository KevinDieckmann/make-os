// ─── Ablauf-Art „Angebote durchgehen“ (22.12., Vertrieb geschärft) — Bereich Business ──────────────────────────────────────────────────────
// Die offenen, gestellten Angebote (dieselbe Quelle wie `angebote_lage`: `crm.angebote`, Status „gestellt“, nicht archiviert/gelöscht), gelesen NUR über
// `crmSicht` (Angebote an eingeschränkten Kontakten fehlen ganz). Reihenfolge: zuerst die bald ablaufenden, dann die am längsten unbeantworteten.
// Start friert je Angebot nur Kennungen (Angebot, Kontakt, Deal) und Tage ein; je Angebot ein Schritt mit `ziel` Kontakt bzw. Deal.
//   verschieben  „Nachfassen am“ → Follow-up über POST /api/crm/followup `anlegen` (feste Kennung je Ablauf und Angebot — eine Wiederholung legt nichts doppelt an).
//   entwurf      Nachfass-Mail als Karte (crm_vorschlag `nachricht_entwurf`, nur Text zum Kopieren — nichts wird versendet); der Schritt läuft weiter.
//   raus         Angebot als abgelehnt/verloren mit Grund → POST /api/crm/angebot `ablehnen` mit Stand; kaum umkehrbar → nur aus der eigenen Sitzung, sonst Karte.
//   ueberspringen · abschliessen (schreibt nichts).
// Neue Version und die Follow-up-Regel (`followup_regel_vorbereiten` mit `ab: angebot:<id>`) gehen über Manni — beides legt dort eine Karte.

import { anzeigename } from '@/lib/make-one/crm';
import { nichtsZuTun } from '../typen';
import type { Ablauf, AblaufAnfang, AblaufArt, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufSchritt, AblaufStart, AblaufZug } from '../typen';
import type { Angebot, Chance } from '@/lib/crm/typen';
import { brauchtKarte, zugAlsKarte } from '../zug-karte';

export const ANGEBOTE_RUNDE_ART = 'angebote-runde';
export const AR = { anzahl: 15, anzahlMin: 1, anzahlMax: 40, grundZeichen: 300, entwurfZeichen: 3000, betreffZeichen: 160, baldTage: 7, abschluss: 'abschluss' } as const;
export const ANGEBOTE_RUNDE_AKTIONEN = ['verschieben', 'entwurf', 'raus', 'ueberspringen', 'abschliessen'] as const;
const TAG = /^\d{4}-\d{2}-\d{2}$/;

export interface ArEintrag { angebotId: string; kontaktId?: string; dealId?: string; gueltigBis: string; seitTagen: number; ergebnis?: 'nachfassen' | 'verloren'; entwurf?: number; entfallen?: boolean }
export interface ArDaten { datum: string; eintraege: ArEintrag[] }

const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });
const text = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const tage = (von: string, bis: string) => Math.round((Date.parse(`${bis.slice(0, 10)}T12:00:00Z`) - Date.parse(`${von.slice(0, 10)}T12:00:00Z`)) / 86_400_000);

export function arDaten(a: Pick<Ablauf, 'daten'>): ArDaten {
  const d = a.daten as Partial<ArDaten>;
  return { datum: typeof d.datum === 'string' ? d.datum : '', eintraege: Array.isArray(d.eintraege) ? (d.eintraege as ArEintrag[]).filter(x => x && typeof x.angebotId === 'string') : [] };
}

/** Letzter Kontakt mit dem Angebot: zuletzt versendet, sonst gestellt. */
const zuletzt = (a: Pick<Angebot, 'versendet' | 'gestelltAm' | 'angelegt'>) => (a.versendet ?? []).map(v => v.am).sort().at(-1) ?? a.gestelltAm ?? a.angelegt;

/**
 * Welche Angebote in die Runde gehören (rein): gestellt, nicht archiviert/gelöscht, nie an einem eingeschränkten Kontakt; zuständig ist die Person des Deals,
 * sonst wer es gestellt hat (ohne Angabe: beide sehen es). Bald ablaufende (≤ `AR.baldTage`) zuerst, dann am längsten ohne Bewegung.
 */
export function arRunde(angebote: readonly Angebot[], chancen: readonly Pick<Chance, 'id' | 'besitzer'>[], person: string, eingeschraenkt: ReadonlySet<string>, heute: string, n: number): ArEintrag[] {
  return angebote
    .filter(a => a.status === 'gestellt' && !a.archiviertAm && !a.geloeschtAm && !(a.kontaktId && eingeschraenkt.has(a.kontaktId)))
    .filter(a => {
      const wer = (a.dealId ? chancen.find(c => c.id === a.dealId)?.besitzer : undefined) ?? a.gestelltVon ?? a.angelegtVon;
      return !wer || wer === person || wer === 'beide';
    })
    .map(a => ({ a, bis: tage(heute, a.gueltigBis), seit: Math.max(0, tage(zuletzt(a), heute)) }))
    .sort((x, y) => Number(x.bis > AR.baldTage) - Number(y.bis > AR.baldTage) || (x.bis <= AR.baldTage ? x.bis - y.bis : y.seit - x.seit) || x.a.id.localeCompare(y.a.id))
    .slice(0, n)
    .map(({ a, seit }) => ({ angebotId: a.id, ...(a.kontaktId ? { kontaktId: a.kontaktId } : {}), ...(a.dealId ? { dealId: a.dealId } : {}), gueltigBis: a.gueltigBis, seitTagen: seit }));
}

export function arBilanz(d: Pick<ArDaten, 'eintraege'>) {
  const n = (x: string) => d.eintraege.filter(y => y.ergebnis === x).length;
  return { angebote: d.eintraege.length, nachfassen: n('nachfassen'), verloren: n('verloren'), entwuerfe: d.eintraege.reduce((s, y) => s + (y.entwurf ?? 0), 0), offen: d.eintraege.filter(y => !y.ergebnis && !y.entfallen).length };
}

/** Feste Follow-up-Kennung je Ablauf und Angebot (Muster `fu-v-…` der Route). */
export const arFollowupId = (ablaufId: string, i: number) => `fu-v-${ablaufId.replace(/[^a-z0-9]/g, '').slice(-32)}a${i + 1}`;

async function sicht(person: string) {
  const { crmSicht } = await import('@/lib/manni/crm-sicht');
  return crmSicht(person);
}
const KEIN_CRM = 'Angebote durchgehen gehört zur Markttraktion im Haushalt des Inhabers — für dieses Konto nicht verfügbar.';
const zielVon = (e: ArEintrag): AblaufSchritt['ziel'] | undefined =>
  e.dealId ? { seite: 'deal', kennung: e.dealId } : e.kontaktId ? { seite: 'kontakt', kennung: e.kontaktId } : undefined;

async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
  const roh = start.eingabe.anzahl;
  if (roh !== undefined && roh !== null && (!Number.isInteger(roh) || Number(roh) < AR.anzahlMin || Number(roh) > AR.anzahlMax)) return nein(400, `anzahl ist eine ganze Zahl von ${AR.anzahlMin} bis ${AR.anzahlMax}.`);
  const s = await sicht(start.person);
  if (!s) return nein(403, KEIN_CRM);
  const eintraege = arRunde(s.crm.angebote ?? [], s.crm.chancen, start.person, s.eingeschraenkt, s.heute, typeof roh === 'number' ? roh : AR.anzahl);
  if (!eintraege.length) return nichtsZuTun('Kein gestelltes Angebot ist offen — nichts gestartet.');
  return {
    ok: true,
    schritte: [
      ...eintraege.map((e, i) => { const z = zielVon(e); return { id: `a${i + 1}`, titel: `Angebot ${i + 1}`, zusatz: `gültig bis ${e.gueltigBis} · seit ${e.seitTagen} T. ohne Bewegung`, ...(z ? { ziel: z } : {}) }; }),
      { id: AR.abschluss, titel: 'Abschluss', zusatz: 'Angebote-Runde abschließen' },
    ],
    daten: { datum: start.heute, eintraege } as unknown as Record<string, unknown>,
  };
}

async function anzeige(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt'>): Promise<AblaufSchritt[]> {
  const s = await sicht(k.person);
  if (!s) return a.schritte;
  const d = arDaten(a);
  return a.schritte.map((x, i) => {
    const e = d.eintraege[i];
    if (!e || x.id === AR.abschluss) return x;
    if (e.kontaktId && s.eingeschraenkt.has(e.kontaktId)) return { ...x, titel: 'Eingeschränkter Kontakt' };
    const an = s.crm.angebote?.find(y => y.id === e.angebotId);
    const kt = e.kontaktId ? s.kontakt(e.kontaktId) : undefined;
    return { ...x, titel: [an?.nummer, an?.titel].filter(Boolean).join(' · ').slice(0, 120) || x.titel, zusatz: [kt ? anzeigename(kt) : undefined, `gültig bis ${e.gueltigBis}`].filter(Boolean).join(' · ').slice(0, 200) };
  });
}

async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
  const d = arDaten(a);
  const i = a.stelle;
  const x = d.eintraege[i];
  const rest = Math.max(0, d.eintraege.length - i - 1);
  const mit = (patch: Partial<ArEintrag>) => ({ ...d, eintraege: d.eintraege.map((y, j) => (j === i ? { ...y, ...patch } : y)) }) as unknown as Record<string, unknown>;

  if (e.aktion === 'abschliessen') {
    const b = arBilanz(d);
    return { ok: true, fertig: true, abschlussSchritt: AR.abschluss, daten: { ...a.daten, bilanz: b } as Record<string, unknown>,
      meldung: `Angebote-Runde abgeschlossen. Bilanz: ${b.angebote} Angebote — ${b.nachfassen} mit Nachfass-Termin, ${b.verloren} als verloren markiert, ${b.offen} offen geblieben; ${b.entwuerfe} Entwürfe als Karte.${b.offen ? ' Für morgen: die offenen ohne nächsten Schritt zuerst.' : ''}` };
  }
  if (!x) return nein(409, 'Alle Angebote sind durch — jetzt nur noch „abschliessen“.');
  if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: 'übersprungen', meldung: `Angebot ${i + 1} übersprungen — noch ${rest} offen.` };

  const s = await sicht(k.person);
  if (!s) return nein(403, KEIN_CRM);
  const an = s.crm.angebote?.find(y => y.id === x.angebotId);
  const weg = x.kontaktId && s.eingeschraenkt.has(x.kontaktId) ? 'Verarbeitung eingeschränkt (Art. 18)' : !an || an.geloeschtAm ? 'Angebot gibt es nicht mehr' : an.status !== 'gestellt' ? `Angebot ist inzwischen ${an.status}` : '';
  if (weg) return { ok: true, schritt: 'uebersprungen', zusatz: weg, daten: mit({ entfallen: true }), meldung: `Angebot ${i + 1} übersprungen: ${weg} — nichts geändert. Noch ${rest} offen.` };

  if (e.aktion === 'entwurf') {
    if (!x.kontaktId) return nein(409, 'Dieses Angebot hängt an keiner Person — ein Entwurf braucht eine Person.');
    const t = typeof e.text === 'string' ? e.text.trim() : '';
    if (!t) return nein(400, 'entwurf braucht „text“ (die Nachfass-Mail in den Worten, die die Person freigeben soll).');
    if (t.length > AR.entwurfZeichen) return nein(413, `Der Entwurf ist zu lang (höchstens ${AR.entwurfZeichen} Zeichen) — nichts vorbereitet.`);
    const betreff = text(e.betreff);
    if (betreff.length > AR.betreffZeichen) return nein(413, `Der Betreff ist zu lang (höchstens ${AR.betreffZeichen} Zeichen) — nichts vorbereitet.`);
    const { crmVorschlag } = await import('@/lib/manni/crm-vorschlag');
    const { istWerkzeugErgebnis } = await import('@/lib/werkzeuge/vertrag');
    const r = await crmVorschlag({ art: 'nachricht_entwurf', kontakt: x.kontaktId, kanal: e.kanal === 'linkedin' ? 'linkedin' : 'mail', text: t, ...(betreff ? { betreff } : {}) }, '', k.person, { sicht: 'business', zoe: { fremdGelesen: !!k.fremdGelesen } });
    const id = istWerkzeugErgebnis(r) ? r.vorschlagId : undefined;
    if (!id) return nein(409, `Kein Entwurf vorbereitet (Werbesperre, Kanal-Ampel rot oder Angabe fehlt — ${istWerkzeugErgebnis(r) ? r.klasse ?? 'eingabe' : 'eingabe'}). Die Gründe sieht die Person in der Akte.`);
    return { ok: true, zusatz: 'Entwurf liegt als Karte', daten: mit({ entwurf: (x.entwurf ?? 0) + 1 }), vorschlagId: id,
      meldung: `VORGESCHLAGEN, NICHT VERSENDET — Nachfass-Entwurf zu Angebot ${x.angebotId} liegt als Karte ${id} im Freigabe-Stapel (nur Text zum Kopieren). Das Angebot bleibt offen.` };
  }

  if (e.aktion === 'verschieben') {
    const auf = String(e.faellig ?? '');
    if (!TAG.test(auf)) return nein(400, 'verschieben braucht „faellig“ (JJJJ-MM-TT): wann nachgefasst wird.');
    if (auf < k.heute) return nein(400, 'Nicht in die Vergangenheit.');
    if (!x.kontaktId && !x.dealId) return nein(409, 'Dieses Angebot hängt weder an einer Person noch an einem Deal — ein Follow-up braucht einen Bezug.');
    if (brauchtKarte(k)) return zugAlsKarte(k, {
      ablaufId: a.id, titel: 'Angebote-Runde · nachfassen', nachher: `Angebot ${x.angebotId}: Follow-up „nachfassen“ am ${auf}.`, eingabe: { aktion: 'verschieben', faellig: auf },
      zusatz: 'Nachfassen wartet auf dein Ja', meldung: v => `VORGESCHLAGEN, NICHT ANGELEGT — Nachfassen zu Angebot ${x.angebotId} am ${auf} liegt als Karte ${v} im Freigabe-Stapel.`,
    });
    const { innen, innenFehler, innenNein } = await import('@/lib/manni/innen');
    const r = await innen('/api/crm/followup', 'POST', {
      aktion: 'anlegen', id: arFollowupId(a.id, i), art: 'mail', faellig: auf, quelle: 'zoe',
      text: `Angebot ${an!.nummer ?? x.angebotId} nachfassen${text(e.notiz) ? ` — ${text(e.notiz).slice(0, 200)}` : ''}`,
      bezug: x.dealId ? { art: 'chance', id: x.dealId } : { art: 'kontakt', id: x.kontaktId },
      ...(x.kontaktId ? { kontaktId: x.kontaktId } : {}),
    }, k.person);
    if (innenNein(r)) return nein(r.status >= 400 ? r.status : 400, `Nicht angelegt: ${innenFehler(r)}`);
    return { ok: true, schritt: 'fertig', zusatz: `nachfassen am ${auf}`, wirkt: true, daten: mit({ ergebnis: 'nachfassen' }), meldung: `Steht — nachfassen am ${auf}${r.json.schonDa ? ' (war schon angelegt)' : ''}. Noch ${rest} offen.` };
  }

  if (e.aktion !== 'raus') return nein(400, 'Aktion unbekannt.');
  const grund = text(e.grund);
  if (!grund) return nein(400, '„raus“ (verloren) braucht einen Grund (grund) — frag die Person danach.');
  if (grund.length > AR.grundZeichen) return nein(413, `Der Grund ist zu lang (höchstens ${AR.grundZeichen} Zeichen) — nichts geändert.`);
  const wv = e.wiedervorlage === undefined || e.wiedervorlage === null || e.wiedervorlage === '' ? '' : String(e.wiedervorlage);
  if (wv && (!TAG.test(wv) || wv < k.heute)) return nein(400, 'wiedervorlage ist ein Tag ab heute (JJJJ-MM-TT).');
  // Abgelehnt ist kaum umkehrbar (der Deal geht auf verloren) — außerhalb der eigenen Sitzung immer eine Karte.
  if (brauchtKarte(k, true)) return zugAlsKarte(k, {
    ablaufId: a.id, titel: 'Angebote-Runde · als verloren markieren', nachher: `Angebot ${x.angebotId} wird abgelehnt (Grund: in den Worten der Person)${x.dealId ? `, Deal ${x.dealId} geht auf verloren` : ''}${wv ? ` · Wiedervorlage ${wv}` : ''}.`,
    eingabe: { aktion: 'raus', grund, ...(wv ? { wiedervorlage: wv } : {}) },
    zusatz: 'Verloren wartet auf dein Ja', meldung: v => `VORGESCHLAGEN, NICHT GEÄNDERT — Angebot ${x.angebotId} als verloren liegt als Karte ${v} im Freigabe-Stapel und wartet auf das Ja der Person.`,
  });
  const [{ ladeCrm }, { standVon }, { innen, innenFehler, innenNein }] = await Promise.all([import('@/lib/crm/speicher'), import('@/lib/crm/crm-stand'), import('@/lib/manni/innen')]);
  const roh = (await ladeCrm()).angebote.find(y => y.id === x.angebotId);
  if (!roh) return { ok: true, schritt: 'uebersprungen', zusatz: 'Angebot gibt es nicht mehr', daten: mit({ entfallen: true }), meldung: `Angebot ${i + 1} übersprungen: das Angebot gibt es nicht mehr — nichts geändert.` };
  if (roh.status === 'abgelehnt') return { ok: true, schritt: 'fertig', zusatz: 'war schon abgelehnt', daten: mit({ ergebnis: 'verloren' }), meldung: `Angebot ${x.angebotId} war schon abgelehnt — nichts doppelt. Noch ${rest} offen.` };
  const r = await innen('/api/crm/angebot', 'POST', { aktion: 'ablehnen', id: x.angebotId, stand: standVon(roh), grund, ...(wv ? { wiedervorlage: wv } : {}) }, k.person);
  if (innenNein(r)) return nein(r.status >= 400 ? r.status : 400, `Nicht geändert: ${innenFehler(r)}`);
  return { ok: true, schritt: 'fertig', zusatz: 'verloren', wirkt: true, daten: mit({ ergebnis: 'verloren' }), meldung: `Als verloren markiert — Angebot ${x.angebotId}${x.dealId ? `, Deal ${x.dealId} verloren` : ''}. Noch ${rest} offen.` };
}

/** Lage für Manni — nur Kennungen, Tage, Zähler; kein Titel, kein Name, kein Betrag. */
async function lage(a: Ablauf): Promise<AblaufErgebnis<{ text: string }>> {
  const d = arDaten(a);
  const b = arBilanz(d);
  const stand = `Zähler: ${b.nachfassen} nachfassen · ${b.verloren} verloren · ${d.eintraege.length} in der Runde`;
  const x = d.eintraege[a.stelle];
  if (!x) return { ok: true, text: `Alle Angebote sind durch — es fehlt nur noch „abschliessen“. ${stand}` };
  return { ok: true, text: [
    `Aktuell Angebot ${a.stelle + 1} von ${d.eintraege.length} · ${x.angebotId} · gültig bis ${x.gueltigBis} · seit ${x.seitTagen} Tagen ohne Bewegung${x.kontaktId ? ` · Kontakt ${x.kontaktId}` : ''}${x.dealId ? ` · Deal ${x.dealId}` : ''}`,
    stand,
    'Titel, Betrag und Namen sieht die Person auf der Bühne. Aktionen: verschieben (faellig = nachfassen am) · entwurf (text, kanal, betreff — nur Karte) · raus (grund, optional wiedervorlage — als verloren) · ueberspringen. Neue Version: angebot_version; automatisch nachfassen: followup_regel_vorbereiten mit ab „angebot:<Kennung>“.',
  ].join('\n') };
}

export const ANGEBOTE_RUNDE: AblaufArt = {
  art: ANGEBOTE_RUNDE_ART, bereich: 'business', titel: 'Angebote durchgehen',
  beschreibung: 'Die offenen, gestellten Angebote nacheinander: Nachfassen terminieren, eine Nachfass-Mail als Karte vorbereiten, eine neue Version oder Follow-up-Regel anstoßen oder das Angebot mit Grund als verloren markieren.',
  aktionen: ANGEBOTE_RUNDE_AKTIONEN, kategorien: ['crm'],
  schritteFuer, weiter, anzeige, lage,
};
