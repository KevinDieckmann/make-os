// ─── Manni-Auslöser im Takt — lesen, prüfen, Karte/Meldung ablegen (22.12.; Regeln rein in lib/manni/ausloeser-regeln.ts) ──────────────────
// Aufgerufen aus dem Takt (app/api/manni/takt, POST) als Feuer-und-vergessen. Ohne Modell — die Karten entstehen aus Vorlagen und über die
// vorhandenen Prüfwege (`crmVorschlagPlanen` = dieselben Prüfungen wie `crm_vorschlag`: Art. 18, Werbesperre, Kanal-Ampel, Stände;
// `followup_regel_vorbereiten` = Empfänger-/Absender-Prüfung, Anker am Angebot). Nichts verlässt das System: es entstehen NUR Stapel-Karten
// (Freigabe per Klick der Person) und Meldungen über `melde()` (Telegram/Push nur über deren neutrale Wege).
//
// Leitplanken:
//   · Fail-closed: Agenten-Einstellung nicht lesbar, Not-Aus für alle oder Instanz-Budget gesperrt → der Lauf tut gar nichts (`sperre`).
//     Hintergrund-KI aus spielt keine Rolle, weil kein Modell läuft.
//   · Nur Business: Ereignisse mit Bereich `business`, Personen mit Business-Sicht im Haushalt der Inhaber (kein Team-Konto), Instanz nicht „privat“.
//   · Person = Eigentümer des Bezugs im Haushalt (Postfach, Deal-Besitzer, Kontakt-Zuständige, Steller des Angebots; Rückfall Haupt-Inhaber).
//   · Idempotent: feste Kennungen je Bezug (`einmalig`), Termin-Meldung an ihrem Link erkannt; die Ereignisse werden nur gelesen (kein Cursor).

import { AUSLOESER, AUSLOESER_TITEL, ANTWORT_SCHRITT, antwortKanal, LEAD_ANTWORT, angebotStufen, ausloeserKennung, ereignisFrisch, istWebsiteLead, terminImFenster, terminVorMinAus, zustaendigAus, type AusloeserArt } from './ausloeser-regeln';
import type { Ereignis } from '@/lib/ereignisse/typen';
import type { Vorschlag } from './stapel';
import type { CrmSicht } from './crm-sicht';
import { tagVon } from '@/lib/kalender/zeit';

export interface AusloeserBericht {
  gelaufen: boolean;
  sperre?: 'unlesbar' | 'not-aus' | 'budget' | 'privat-instanz' | 'laeuft' | 'zu-frueh';
  karten: Record<AusloeserArt, number>;
  meldungen: number;
}

const leer = (gelaufen: boolean, sperre?: AusloeserBericht['sperre']): AusloeserBericht => ({ gelaufen, ...(sperre ? { sperre } : {}), karten: { termin: 0, angebot: 0, antwort: 0, lead: 0 }, meldungen: 0 });

type Lauf = { laeuft: boolean; zuletzt: number };
const LAUF_SCHLUESSEL = '__makeManniAusloeser';
const lauf = (): Lauf => ((globalThis as Record<string, unknown>)[LAUF_SCHLUESSEL] ??= { laeuft: false, zuletzt: 0 }) as Lauf;

/** Sperren der Instanz — fail-closed wie die Ereignisstelle (lib/ereignisse/takt.ts): Instanz privat, Agenten-Einstellung unlesbar, Not-Aus, Budget. Auch für den Vertriebs-Morgenlauf (vertrieb-assist-server.ts). */
export async function sperreDerInstanz(): Promise<AusloeserBericht['sperre'] | null> {
  try {
    const { instanzArt } = await import('@/lib/instanz/art');
    if (instanzArt() === 'privat') return 'privat-instanz'; // zweite Sicherung neben laufInArt (direkter Aufruf/Tests)
    const { agentenEinstellungLesbar } = await import('@/lib/agenten/einstellung');
    if (!(await agentenEinstellungLesbar().catch(() => false))) return 'unlesbar';
    const [{ ladeKonten }, { haushaltDerInhaber }, { loadJson }, { einstellungBestand }] = await Promise.all([
      import('@/lib/zugang/konten'), import('@/lib/zugang/inhaber'), import('@/lib/store/local-db'), import('@/lib/agenten/typen'),
    ]);
    const h = haushaltDerInhaber(await ladeKonten());
    if (h) {
      const einst = await loadJson<{ notAus?: unknown }>(einstellungBestand(h));
      if (einst?.notAus) return 'not-aus';
    }
    if (await import('@/lib/ki/tor').then(m => m.budgetSperre())) return 'budget';
    return null;
  } catch {
    return 'unlesbar';
  }
}

/** Personen im Haushalt der Inhaber mit Business-Sicht, ohne Team-Konten. Auch für den Vertriebs-Morgenlauf. */
export async function businessPersonen(): Promise<Set<string>> {
  const [{ ladeKonten }, { kontenImHaushaltDerInhaber }, { kontoSicht }] = await Promise.all([
    import('@/lib/zugang/konten'), import('@/lib/zugang/inhaber'), import('@/lib/zugang/konto-sicht-server'),
  ]);
  const raus = new Set<string>();
  for (const k of kontenImHaushaltDerInhaber(await ladeKonten())) {
    const s = await kontoSicht(k.speicher).catch(() => null);
    if (s?.imHaushalt && s.business && !s.operativ) raus.add(k.speicher);
  }
  return raus;
}

/** Alle `einmalig`-Kennungen und die Angebots-Anker schon vorbereiteter Follow-up-Regel-Karten (jeder Status). */
async function stapelMarken(): Promise<{ einmalig: Set<string>; regelAb: Set<string> }> {
  const { lies } = await import('./stapel');
  const alle: Vorschlag[] = await lies();
  const { FOLLOWUP_REGEL_WERKZEUG } = await import('./followup-regel-werkzeuge');
  return {
    einmalig: new Set(alle.map(v => v.einmalig).filter((x): x is string => typeof x === 'string')),
    regelAb: new Set(alle.filter(v => v.werkzeug === FOLLOWUP_REGEL_WERKZEUG && typeof v.eingabe?._ab === 'string').map(v => v.eingabe._ab as string)),
  };
}

/** Eine geplante CRM-Karte ablegen (Stapel-Art „crm“, dieselbe Freigabe wie `crm_vorschlag`) — mit fester Kennung. */
async function crmKarteLegen(person: string, eingabe: Record<string, unknown>, bezugId: string, einmalig: string, anlass: string, rechte?: 'loeschen'): Promise<boolean> {
  const { crmVorschlagPlanen, CRM_VORSCHLAG_WERKZEUG } = await import('./crm-vorschlag');
  const p = await crmVorschlagPlanen(eingabe, person);
  if ('fehler' in p) return false;
  const { lege } = await import('./stapel');
  await lege({
    werkzeug: CRM_VORSCHLAG_WERKZEUG, gruppe: 'crm', titel: p.plan.titel, ...(p.plan.vorher ? { vorher: p.plan.vorher } : {}), nachher: p.plan.nachher,
    eingabe: p.plan.eingabe, person, quelle: 'lauf', bezug: { art: 'crm', id: bezugId }, anlass, einmalig,
    // 22.12. (Kundengewinnung 2.6 · C): eine Werbesperre ist kaum umkehrbar — nur der Klick aus der eigenen Sitzung gibt sie frei (wie die Power Hour).
    ...(rechte ? { rechte } : {}),
  }, { gespraech: 'business' });
  return true;
}

const kontaktFrei = (s: CrmSicht, id: string | undefined) => {
  const k = id ? s.kontakt(id) : undefined;
  return k && !k.werbesperre && !s.eingeschraenkt.has(k.id) ? k : null;
};

// ── 1. Termin-Push ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────

async function terminPush(personen: ReadonlySet<string>, jetzt: Date, b: AusloeserBericht): Promise<void> {
  const [{ businessTermineMitBezug, terminBriefe }, { wandzeit }, { localDay }, { meldungenSicht }, { melde }, { WEG }] = await Promise.all([
    import('@/lib/crm/termin-brief-server'), import('@/lib/kalender/zeit'), import('@/lib/zeit'), import('@/lib/meldungen/speicher'),
    import('@/lib/meldungen/melden'), import('@/lib/wege'),
  ]);
  const vorMin = terminVorMinAus(process.env.MAKE_OS_TERMIN_PUSH_MIN);
  const jetztWand = wandzeit(jetzt);
  const heute = localDay();
  for (const person of personen) {
    const termine = await businessTermineMitBezug(person, heute, 1).catch(() => []);
    const bald = termine.filter(t => terminImFenster(t, jetztWand, vorMin));
    if (!bald.length) continue;
    // Ohne lesbare Glocke keine Meldung (sonst käme sie bei jedem Lauf neu) — fail-closed.
    const glocke = await meldungenSicht(person, jetzt).catch(() => null);
    if (!glocke) continue;
    const schon = new Set(glocke.meldungen.map(m => m.link));
    for (const t of bald) {
      const link = WEG.termin(t.schluessel, t.tag);
      if (schon.has(link)) continue;
      // Den Brief rechnet `terminBriefe` (rein, ohne Modell, Art. 18 ausgeblendet) — nur, wenn er sich rechnen lässt, kündigt die Glocke ihn an.
      const r = await terminBriefe(person, { termin: t.schluessel, tage: 1 }).catch(() => null);
      if (!r?.ok || !r.eintraege.some(x => x.ergebnis.ok)) continue;
      await melde({ an: person, art: 'kalender', titel: AUSLOESER_TITEL.termin(t.uhr, vorMin), link });
      schon.add(link);
      b.meldungen += 1; b.karten.termin += 1;
    }
  }
}

// ── 2.–4. Ereignisse ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

async function ereignisseFrisch(jetzt: Date): Promise<Ereignis[]> {
  const { ereignisseLaden, ereignisHaushalt } = await import('@/lib/ereignisse/server');
  const bestand = await ereignisseLaden(await ereignisHaushalt());
  const t = jetzt.getTime();
  return bestand.eintraege.filter(e => e.bereich === 'business' && ereignisFrisch(e.am, t));
}

async function angebotGestellt(e: Ereignis, personen: ReadonlySet<string>, rueckfall: string | null, marken: Awaited<ReturnType<typeof stapelMarken>>, b: AusloeserBericht): Promise<void> {
  const angebotId = e.bezug.angebotId, kontaktId = e.bezug.kontaktId;
  if (!angebotId || !kontaktId || marken.regelAb.has(angebotId)) return;
  const { crmSicht } = await import('./crm-sicht');
  const pruef = rueckfall ? await crmSicht(rueckfall) : null;
  const a = pruef?.crm.angebote?.find(x => x.id === angebotId);
  if (!pruef || !a || a.status !== 'gestellt') return;
  const deal = a.dealId ? pruef.crm.chancen.find(c => c.id === a.dealId) : undefined;
  const person = zustaendigAus([deal?.besitzer, a.gestelltVon], personen, rueckfall);
  if (!person) return;
  const s = await crmSicht(person);
  if (!s || !kontaktFrei(s, kontaktId)) return;
  // Gibt es schon eine Regel an diesem Angebot (auch beendet)? Dann nichts.
  const { regelnLageFuer } = await import('@/lib/crm/followup-regel-server');
  if ((await regelnLageFuer(person, { kontaktId })).some(r => r.ab?.id === angebotId)) return;

  const basis = tagVon(a.versendet?.length ? a.versendet[a.versendet.length - 1].am : (a.gestelltAm ?? e.am));
  const { FOLLOWUP_REGEL_WERKZEUGE, FOLLOWUP_REGEL_WERKZEUG } = await import('./followup-regel-werkzeuge');
  const r = await FOLLOWUP_REGEL_WERKZEUGE[FOLLOWUP_REGEL_WERKZEUG].lauf({ kontakt: kontaktId, ab: `angebot:${angebotId}`, stufen: angebotStufen(basis) }, '', person, { sicht: 'business' });
  const { istWerkzeugErgebnis } = await import('@/lib/werkzeuge/vertrag');
  // Nur eine wirklich gelegte Karte zählt (Art. 18, Werbesperre, rote Ampel, kein Postfach, Angebot nicht offen → abgelehnt, nichts gelegt).
  if (!istWerkzeugErgebnis(r) || r.art !== 'braucht_freigabe') return;
  marken.regelAb.add(angebotId);
  b.karten.angebot += 1;
}

// 22.12. (Kundengewinnung 2.6 · C, additiv): der Ausschnitt der Antwort (eigene Spiegel der Person, Sicht Business) — nur zum Einordnen per Regel,
// nie gespeichert, nie in Karten/Meldungen. Je Lauf und Person einmal gelesen.
const ausschnitte = new WeakMap<AusloeserBericht, Map<string, Promise<Map<string, string>>>>();
async function antwortAusschnitt(person: string, gespraech: string | undefined, b: AusloeserBericht, waKontakt?: string, ab?: string): Promise<string | null> {
  // 23.12.: WhatsApp-Ereignisse tragen kein Gespräch (nur Kennungen) — dann das jüngste eingehende WhatsApp-Gespräch dieses Kontakts.
  if (!gespraech && !waKontakt) return null;
  const schluessel = gespraech ?? `wa-kontakt:${waKontakt}`;
  let je = ausschnitte.get(b);
  if (!je) { je = new Map(); ausschnitte.set(b, je); }
  let karte = je.get(person);
  if (!karte) {
    karte = import('@/lib/inbox/strom-server').then(async m => {
      const st = await m.stromFuer(person, { space: 'business' });
      const frei = st.gespraeche.filter(g => !g.vonUns && g.fach !== 'geblockt' && !g.zuordnung?.sperre);
      const tabelle = new Map(frei.map(g => [g.id, g.ausschnitt ?? ''] as [string, string]));
      for (const g of [...frei].filter(g => g.quelle === 'whatsapp' && g.zuordnung?.kontaktId).sort((x, y) => (x.am < y.am ? -1 : 1))) { tabelle.set(`wa-kontakt:${g.zuordnung!.kontaktId}`, g.ausschnitt ?? ''); tabelle.set(`wa-am:${g.zuordnung!.kontaktId}`, g.am ?? ''); }
      return tabelle;
    }).catch(() => new Map<string, string>());
    je.set(person, karte);
  }
  const t = await karte;
  // 23.12. (Sicherheitsprüfung): eine ältere WhatsApp darf nicht für eine neue eingeordnet werden — nur ein Gespräch, das höchstens 10 Min. vor dem
  // Ereignis zuletzt bewegt wurde, zählt (sonst nichts einordnen; die Karte „Antwort bearbeiten“ bleibt).
  if (!gespraech && waKontakt && ab) {
    const am = t.get(`wa-am:${waKontakt}`) ?? '';
    if (!am || Date.parse(am) < Date.parse(ab) - 10 * 60_000) return null;
  }
  return t.get(schluessel) ?? null;
}

async function antwortKam(e: Ereignis, personen: ReadonlySet<string>, rueckfall: string | null, heute: string, marken: Awaited<ReturnType<typeof stapelMarken>>, b: AusloeserBericht): Promise<void> {
  const kanal = antwortKanal(e.art);
  if (!kanal) return;
  // Mail: die Person des Postfachs. WhatsApp (Nummer = Instanz): die freigegebenen Personen der Nummer, sonst der Inhaber.
  const person = e.person ?? (e.art === 'neue-whatsapp' ? zustaendigAus(e.personen ?? [], personen, rueckfall) : null);
  const kontaktId = e.bezug.kontaktId;
  if (!person || !personen.has(person) || !kontaktId) return;
  const { crmSicht } = await import('./crm-sicht');
  const s = await crmSicht(person);
  if (!s || !kontaktFrei(s, kontaktId)) return;
  // 22.12. (2.6 · C/D): einordnen per Regel (ohne Modell) und nur Kategorien zählen — Abmeldung → Karte „Werbesperre“ (nur Klick),
  // Interesse ohne offenen Deal → Karte „Deal anlegen“. Mit offenem Deal bleibt es bei der Karte unten (unverändert).
  const text = await antwortAusschnitt(person, e.bezug.gespraech, b, e.art === 'neue-whatsapp' ? kontaktId : undefined, e.am);
  const einordnung = text ? (await import('@/lib/crm/antwort-einordnung')).antwortEinordnen(text) : null;
  if (einordnung) {
    const { einwaendeZaehlen } = await import('@/lib/crm/einwand-statistik-server');
    // 22.12. (Härtung 2, F3): je Kontakt und Tag höchstens EINE Zählung — viele Mails desselben Absenders verschieben die Statistik nicht
    // (die Marke ist ein HMAC, die Kontakt-Kennung steht nie im Bestand).
    await einwaendeZaehlen({ quelle: 'antwort', kennung: `${kontaktId}|${heute}`, einwaende: einordnung.einwaende, antwort: einordnung.art, heute });
  }
  if (einordnung?.art === 'abmeldung') {
    const einmaligAbm = ausloeserKennung('antwort', 'abmeldung', kontaktId);
    if (marken.einmalig.has(einmaligAbm)) return;
    if (await crmKarteLegen(person, { art: 'aktivitaet', kontakt: kontaktId, aktivitaet_art: 'antwort', ergebnis: 'sperre', text: 'Antwort per Regel als Abmeldung eingeordnet — Werbesperre setzen (Art. 21).' },
      `kontakt:${kontaktId}`, einmaligAbm, 'Auslöser: Antwort als Abmeldung eingeordnet (Regel, ohne Modell). Erst prüfen (Inbox), dann per Klick die Werbesperre setzen.', 'loeschen')) {
      marken.einmalig.add(einmaligAbm);
      b.karten.antwort += 1;
    }
    return;
  }
  const { OFFENE_STUFEN } = await import('@/lib/crm/pipeline');
  const offen = (id: string | undefined) => (id ? s.crm.chancen.find(c => c.id === id && (OFFENE_STUFEN as readonly string[]).includes(c.stufe)) : undefined);
  // Deal aus dem Ereignis, sonst der Deal eines offenen (gestellten) Angebots dieses Kontakts.
  const angebot = (s.crm.angebote ?? []).find(a => a.kontaktId === kontaktId && a.status === 'gestellt' && offen(a.dealId));
  const deal = offen(e.bezug.dealId) ?? offen(angebot?.dealId);
  if (!deal && einordnung?.art === 'interesse' && !s.crm.chancen.some(c => (OFFENE_STUFEN as readonly string[]).includes(c.stufe) && c.kontaktIds.includes(kontaktId))) {
    const einmaligInt = ausloeserKennung('antwort', 'interesse', kontaktId, tagVon(e.am));
    if (marken.einmalig.has(einmaligInt)) return;
    if (await crmKarteLegen(person, { art: 'deal_anlegen', kontakt: kontaktId, naechster_schritt: ANTWORT_SCHRITT, faellig: heute },
      `kontakt:${kontaktId}`, einmaligInt, `Auslöser: ${kanal.name} als Interesse eingeordnet (Regel, ohne Modell). Antwort entwerfen: ${kanal.entwurf}${e.bezug.gespraech ? ` (Gespräch ${e.bezug.gespraech})` : ''}.`)) {
      marken.einmalig.add(einmaligInt);
      b.karten.antwort += 1;
    }
    return;
  }
  if (!deal) return;
  const einmalig = ausloeserKennung('antwort', deal.id, tagVon(e.am));
  if (marken.einmalig.has(einmalig)) return;
  const anlass = `Auslöser: neue ${kanal.name} eines Kontakts mit offenem Deal${angebot ? ' und offenem Angebot' : ''}. Antwort entwerfen: ${kanal.entwurf}${e.bezug.gespraech ? ` (Gespräch ${e.bezug.gespraech})` : ''}.`;
  if (await crmKarteLegen(person, { art: 'deal_aendern', deal: deal.id, naechster_schritt: ANTWORT_SCHRITT, faellig: heute }, `deal:${deal.id}`, einmalig, anlass)) {
    marken.einmalig.add(einmalig);
    b.karten.antwort += 1;
  }
}

async function neuerLead(e: Ereignis, personen: ReadonlySet<string>, rueckfall: string | null, marken: Awaited<ReturnType<typeof stapelMarken>>, b: AusloeserBericht): Promise<void> {
  const kontaktId = e.bezug.kontaktId;
  if (!kontaktId) return;
  const einmalig = ausloeserKennung('lead', e.id);
  if (marken.einmalig.has(einmalig)) return;
  const { crmSicht } = await import('./crm-sicht');
  const pruef = rueckfall ? await crmSicht(rueckfall) : null;
  const k0 = pruef ? kontaktFrei(pruef, kontaktId) : null;
  if (!k0) return;
  const person = zustaendigAus([k0.besitzer], personen, rueckfall);
  if (!person) return;
  const gelegt = await crmKarteLegen(person, { art: 'nachricht_entwurf', kontakt: kontaktId, kanal: 'mail', betreff: LEAD_ANTWORT.betreff, text: LEAD_ANTWORT.text },
    `kontakt:${kontaktId}`, einmalig, 'Auslöser: neuer Lead über die Website — Vorlage „Erste Antwort“ (V02). Nur Text zum Kopieren, nichts wird versendet.');
  if (!gelegt) return;
  marken.einmalig.add(einmalig);
  b.karten.lead += 1;
  const [{ melde }, { WEG }] = await Promise.all([import('@/lib/meldungen/melden'), import('@/lib/wege')]);
  await melde({ an: person, art: 'zoe', titel: AUSLOESER_TITEL.lead, link: WEG.freigaben(undefined, 'business'), hinweis: 'lead' });
  b.meldungen += 1;
}

/**
 * Der Lauf im Takt. Höchstens einer je Prozess, höchstens alle `AUSLOESER.taktMin` Minuten. Wirft nie (Feuer-und-vergessen).
 * `o.sofort` (Tests) überspringt den Takt-Abstand.
 */
export async function manniAusloeserImTakt(jetzt: Date = new Date(), o: { sofort?: boolean } = {}): Promise<AusloeserBericht> {
  const l = lauf();
  if (l.laeuft) return leer(false, 'laeuft');
  if (!o.sofort && jetzt.getTime() - l.zuletzt < AUSLOESER.taktMin * 60_000) return leer(false, 'zu-frueh');
  l.laeuft = true;
  try {
    const sperre = await sperreDerInstanz();
    if (sperre) return leer(false, sperre);
    l.zuletzt = jetzt.getTime();
    const b = leer(true);
    const personen = await businessPersonen();
    if (!personen.size) return b;
    const { inhaberSpeicher } = await import('@/lib/zugang/haushalt-inhaber');
    const rueckfall = await inhaberSpeicher().catch(() => null);
    const { localDay } = await import('@/lib/zeit');
    const heute = localDay();

    await terminPush(personen, jetzt, b).catch(e => console.warn('[manni/ausloeser] termin', e instanceof Error ? e.message.slice(0, 160) : e));

    const marken = await stapelMarken();
    // 23.12. (Manni führt den Vertrieb): Empfehlung nach Gewinn, Gewinngrund, Angebot ohne Antwort — eigener Takt (stündlich), dieselben Leitplanken.
    await (await import('./vertrieb-nachlauf-server')).vertriebNachlaufImTakt(personen, rueckfall, marken, jetzt)
      .catch(e => console.warn('[manni/ausloeser] nachlauf', e instanceof Error ? e.message.slice(0, 160) : e));

    const ereignisse = await ereignisseFrisch(jetzt);
    if (!ereignisse.length) return b;
    let n = 0;
    for (const e of ereignisse) {
      if (n >= AUSLOESER.kartenJeLauf) break;
      const vorher = b.karten.angebot + b.karten.antwort + b.karten.lead;
      try {
        if (e.art === 'angebot-gestellt') await angebotGestellt(e, personen, rueckfall, marken, b);
        else if (antwortKanal(e.art)) await antwortKam(e, personen, rueckfall, heute, marken, b);
        else if (istWebsiteLead(e)) await neuerLead(e, personen, rueckfall, marken, b);
      } catch (err) {
        console.warn('[manni/ausloeser]', e.art, err instanceof Error ? err.message.slice(0, 160) : err);
      }
      n += b.karten.angebot + b.karten.antwort + b.karten.lead - vorher;
    }
    return b;
  } catch (e) {
    console.warn('[manni/ausloeser]', e instanceof Error ? e.message.slice(0, 160) : e);
    return leer(false, 'unlesbar');
  } finally {
    l.laeuft = false;
  }
}
