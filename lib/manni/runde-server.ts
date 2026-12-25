// ─── Manni von selbst — die Runde „Was hängt“, Server (14.12., MANNI_PLAN.md › Von selbst) ────────────────────────────────────────────────
// EINE Stelle für Route (`/api/manni/runde`, beim Öffnen von Vision Control) und Morgenlauf (Glocke). Modus Business (Vorgabe): Business-Aufgaben
// der Person (eigene oder „beide“), offene Deals, Follow-ups und Fristen über `anstehendFuerSpace(…, 'business')`. Rein lesend, ohne KI.
// Modus Privat (18.12., ./modus.ts — `rundeLesenPrivat`): private Aufgaben, Routinen heute, private Fristen/Rechnungen des Haushalts,
// Vereinbarungen der Familie; nie eine Quelle des Business. Der Morgenlauf (Glocke) bleibt Business — privat läuft nichts von selbst.
// Jede Quelle für sich — fällt eine aus, zählt der Rest (nie ein Fehler über allem).
// Offene Fäden (19.12.): Business zusätzlich Antworten ohne Reaktion (eigene Postfächer der Sicht über `gespraecheDerSicht` + Kartei über `crmSicht`),
// Zusagen (Quellen der Kategorie „Versprechen“ aus `faellige`), Termine ohne Nachbereitung (`anstehend.nachbereiten`), stille Deals (`alterTage`) und
// wartende Freigaben (`vorschlaegeFuer(person, 'offen', modus)` — nur lesen); Privat nur die wartenden Freigaben des Privat-Fachs dazu. `arten` zählt
// je Art VOLLSTÄNDIG, `punkte` bleibt die kurze Liste oben (Freigaben als ein Punkt).
import { localDay, tagVon } from '@/lib/zeit';
import { offeneFaeden, rundeAuswahl, rundePunkte, rundePunktePrivat, rundeSatz, tageZwischen, type RundeAntwort, type RundeArt, type RundeAufgabe, type RundeDeal, type RundeFaden, type RundeFreigabe, type RundePunkt } from './runde';
import type { MissionModus } from './modus';
import { WEG } from '@/lib/wege';

/** `arten` (19.12., additiv): je Art die vollständige Zahl und die ältesten fünf mit Link. */
export interface RundeLage { satz: string; punkte: RundePunkt[]; gesamt: number; arten: RundeFaden[] }

/** Links je Art (die ganze Liste dahinter) — nur über `WEG`. */
function wegeFuer(modus: MissionModus): Partial<Record<RundeArt, string>> {
  return modus === 'privat'
    ? { aufgabe: WEG.aufgaben({ space: 'privat' }), frist: WEG.kalender(), freigabe: WEG.freigaben(undefined, 'privat'), routine: WEG.routinen(), vereinbarung: WEG.familie() }
    : { antwort: WEG.inbox(), versprechen: WEG.followup(), followup: WEG.followup(), nachbereitung: WEG.heute('business'), aufgabe: WEG.aufgaben({ space: 'business' }),
        frist: WEG.kalender(), deal: WEG.deals(), deal_still: WEG.deals(), freigabe: WEG.freigaben(undefined, 'business') };
}

function lageAus(alle: RundePunkt[], modus: MissionModus): RundeLage {
  const wege = wegeFuer(modus);
  const punkte = rundeAuswahl(alle, undefined, wege.freigabe);
  return { satz: rundeSatz(punkte, alle.length), punkte, gesamt: alle.length, arten: offeneFaeden(alle, wege) };
}

/** Wartende Karten im Freigabe-Stapel der Person, GENAU der Sicht (unklare zählen in beiden, wie im Stapel) — nur gelesen. */
async function freigabenWartend(person: string, modus: MissionModus, heute: string): Promise<RundeFreigabe[]> {
  const { vorschlaegeFuer } = await import('./stapel');
  const offen = await vorschlaegeFuer(person, 'offen', modus);
  return offen.map(v => ({ id: v.id, titel: v.titel, tage: v.zeit ? Math.max(0, tageZwischen(tagVon(v.zeit), heute)) : 0, href: WEG.freigaben(undefined, modus) }));
}

/**
 * Antworten ohne eigene Reaktion (nur Business): (1) Gespräche der EIGENEN Postfächer der Sicht, einem Kontakt zugeordnet, in Arbeit, auf die wir antworten
 * müssen (`wartetAufUns` der Inbox) — nie gesperrte Zuordnungen (Werbesperre, Art. 18), Kennung nur neutral `ig-…`; (2) Kartei (`crmSicht`: ohne Art. 18):
 * Kontakte, deren Beziehung die Person hält, mit einer Antwort als letztem Eintrag (`antwortOffenSeit`), ohne Werbesperre. Ein Kontakt zählt einmal.
 */
async function antwortenOhneReaktion(person: string, heute: string): Promise<RundeAntwort[]> {
  const [{ crmSicht }, { istMeins }, { ausgenommen }, { gespraecheDerSicht, gespraechHandle }, { antwortOffenSeit }] = await Promise.all([
    import('./crm-sicht'), import('@/lib/crm/team'), import('@/lib/crm/einschraenkung'), import('./inbox-werkzeuge'), import('./runde'),
  ]);
  const [sicht, inbox] = await Promise.all([crmSicht(person).catch(() => null), gespraecheDerSicht(person, 'business').catch(() => null)]);
  const raus: RundeAntwort[] = [];
  const gezaehlt = new Set<string>();
  if (inbox?.ok) for (const g of inbox.liste) {
    const kid = g.zuordnung?.kontaktId;
    if (!g.inArbeit || g.fach === 'geblockt' || typeof g.wartetAufUns !== 'number' || !kid || g.zuordnung?.sperre || gezaehlt.has(kid)) continue;
    gezaehlt.add(kid);
    const h = gespraechHandle(g.id);
    raus.push({ id: h, titel: g.zuordnung?.name || 'Antwort im Postfach', tage: g.wartetAufUns, href: WEG.inbox(undefined, h) });
  }
  if (sicht) for (const k of sicht.kontakte) {
    if (gezaehlt.has(k.id) || ausgenommen(k) || !istMeins(k.besitzer, 'sales', person)) continue;
    const tage = antwortOffenSeit(k.aktivitaeten, heute);
    if (tage === null) continue;
    gezaehlt.add(k.id);
    raus.push({ id: k.id, titel: sicht.name(k.id), tage, href: WEG.kontakt(k.id) });
  }
  return raus;
}

export async function rundeLesen(person: string, heute = localDay(), modus: MissionModus = 'business'): Promise<RundeLage> {
  if (modus === 'privat') return rundeLesenPrivat(person, heute);
  const [{ ladeAufgabenSicht }, { bereichVonSpace }, { spaceVonAufgabe }, { ladeCrm }, { OFFENE_STUFEN, alterTage }, { anstehendLesen }, { anstehendFuerSpace }] = await Promise.all([
    import('@/lib/aufgaben/sicht'), import('@/lib/aufgaben/struktur'), import('@/lib/make-one/space-regeln'), import('@/lib/crm/speicher'),
    import('@/lib/crm/pipeline'), import('@/lib/heute/anstehend-server'), import('@/lib/heute/anstehend'),
  ]);
  const [stand, crm, anstehend, antworten, freigaben] = await Promise.all([
    ladeAufgabenSicht(person).catch(() => null),
    ladeCrm().catch(() => null),
    anstehendLesen(person).then(a => anstehendFuerSpace(a, 'business')).catch(() => null),
    antwortenOhneReaktion(person, heute).catch(() => [] as RundeAntwort[]),
    freigabenWartend(person, 'business', heute).catch(() => [] as RundeFreigabe[]),
  ]);
  const aufgaben: RundeAufgabe[] = (stand?.tasks ?? [])
    .filter(t => t.status !== 'done' && t.status !== 'cancelled' && !!t.dueDate && (t.assignee === person || t.assignee === 'both'))
    .filter(t => (t.spaceId ? bereichVonSpace(t.spaceId) : spaceVonAufgabe(t, {})) === 'business')
    .map(t => ({ id: t.id, titel: t.title, faellig: t.dueDate, prioritaet: t.priority, href: WEG.aufgabe(t.id) }));
  const deals: RundeDeal[] = (crm?.chancen ?? [])
    .filter(c => OFFENE_STUFEN.includes(c.stufe))
    .map(c => ({ id: c.id, titel: c.titel, schrittDatum: c.naechsterSchritt?.datum || undefined, schritt: c.naechsterSchritt?.text || undefined, href: WEG.deal(c.id), stillTage: alterTage(c, heute) }));
  const alle = rundePunkte({
    heute, aufgaben, deals,
    followups: (anstehend?.followups ?? []).map(f => ({ id: f.id, text: f.text, name: f.name, tageUeber: f.tageUeber, href: f.href, quelle: f.quelle })),
    fristen: (anstehend?.fristen ?? []).map(f => ({ id: f.id, titel: f.titel, inTagen: f.inTagen, href: f.href })),
    antworten, freigaben,
    nachbereiten: (anstehend?.nachbereiten ?? []).map(t => ({ kontaktId: t.kontaktId, titel: t.titel || t.name, tag: t.tag, href: t.href })),
  }, Number.POSITIVE_INFINITY);
  return lageAus(alle, 'business');
}

/** Die Runde des Privat-Modus — NUR private Quellen; jede für sich (fällt eine aus, zählt der Rest). */
async function rundeLesenPrivat(person: string, heute: string): Promise<RundeLage> {
  const [{ ladeAufgabenSicht }, { bereichVonSpace }, { spaceVonAufgabe }, { anstehendLesen }, { anstehendFuerSpace }, { routinenHeutePrivat, familieLage }] = await Promise.all([
    import('@/lib/aufgaben/sicht'), import('@/lib/aufgaben/struktur'), import('@/lib/make-one/space-regeln'),
    import('@/lib/heute/anstehend-server'), import('@/lib/heute/anstehend'), import('./instrumente-privat-server'),
  ]);
  const [stand, anstehend, routinen, familie, freigaben] = await Promise.all([
    ladeAufgabenSicht(person).catch(() => null),
    anstehendLesen(person).then(a => anstehendFuerSpace(a, 'privat')).catch(() => null),
    routinenHeutePrivat(person, heute).catch(() => null),
    familieLage(person, heute).catch(() => null),
    freigabenWartend(person, 'privat', heute).catch(() => [] as RundeFreigabe[]),
  ]);
  const aufgaben: RundeAufgabe[] = (stand?.tasks ?? [])
    .filter(t => t.status !== 'done' && t.status !== 'cancelled' && !!t.dueDate && (t.assignee === person || t.assignee === 'both'))
    .filter(t => (t.spaceId ? bereichVonSpace(t.spaceId) : spaceVonAufgabe(t, {})) === 'privat')
    .map(t => ({ id: t.id, titel: t.title, faellig: t.dueDate, prioritaet: t.priority, href: WEG.aufgabe(t.id) }));
  const alle = rundePunktePrivat({
    heute, aufgaben,
    routinen: routinen ? { ...routinen, href: WEG.routinen() } : null,
    // `anstehendFuerSpace(…, 'privat')` lässt nur Fristen ohne Business-Marke durch (Haushalt, private Rechnungen, Darlehen).
    fristen: (anstehend?.fristen ?? []).filter(f => !f.business).map(f => ({ id: f.id, titel: f.titel, inTagen: f.inTagen, href: f.href })),
    vereinbarungen: (familie?.vereinbarungen ?? []).map(v => ({ id: v.id, titel: v.text, faellig: v.faellig, href: WEG.familie() })),
    freigaben,
  }, Number.POSITIVE_INFINITY);
  return lageAus(alle, 'privat');
}

/** Glocken-Satz ohne Namen, Titel und Beträge (geht auch neutral über Telegram). */
export const rundeGlockenTitel = (gesamt: number) => (gesamt === 1 ? 'Manni: eine Sache hängt — er hat sie bereit' : `Manni: ${gesamt} Dinge hängen — er hat sie bereit`);
export const RUNDE_BEZUG = { art: 'prozess', id: 'manni-runde' } as const;

/**
 * Morgenlauf (14.12.): je Person im Haushalt der Inhaber EINE Glocke, wenn etwas hängt (Art `prozess` = Business, Bezug `manni-runde` —
 * eine ungelesene je Person, die neuere ersetzt). Hängt nichts, meldet er nichts. Wirft nie; Rückgabe = Zahl der Meldungen.
 */
export async function rundeMorgenlauf(heute = localDay()): Promise<number> {
  const { haushaltPersonen } = await import('@/lib/aufgaben/speicher');
  const { melde } = await import('@/lib/meldungen/melden');
  // 23.12. (Härtung): Not-Aus/Budget/Instanz-Sperre zuerst — fail-closed wie der Vertriebs-Morgenlauf (lib/manni/ausloeser-server.ts).
  const { sperreDerInstanz } = await import('./ausloeser-server');
  if (await sperreDerInstanz().catch(() => 'unlesbar' as const)) return 0;
  let n = 0;
  for (const k of await haushaltPersonen().catch(() => [] as { speicher: string }[])) {
    try {
      const r = await rundeLesen(k.speicher, heute);
      if (!r.gesamt) continue;
      await melde({ an: k.speicher, art: 'prozess', titel: rundeGlockenTitel(r.gesamt), link: '/os/manni', bezug: { ...RUNDE_BEZUG }, hinweis: 'runde' });
      n++;
    } catch { /* eine Person hält die anderen nicht auf */ }
  }
  return n;
}
