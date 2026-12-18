// ─── Head of IT — die Lage einsammeln (Server, 27.09.) ──────────────────────
// innen: was der Prozess und die Bestände hergeben · host: deploy/lage-sammeln.sh
// (Cron, alle 5 min → <daten>/system/lage.json, Klartext, nur Zähler) · außen:
// die letzte Meldung der GitHub-Aktion (Speicher hoi-aussen). Zusammengeführt
// von lib/hoi/lage.ts (rein, getestet).

import { absichtenLage, MINDEST_ALTER_MS } from '@/lib/store/absichten-fortsetzen';
import fs from 'node:fs/promises';
import path from 'node:path';
import { loadJson, datenOrdner, datenSchluessel, datenschichtLage } from '@/lib/store/local-db';
import { messBild, schreibMaxFuer } from '@/lib/store/messwerte';
import { schluesselQuelle, formatModus, formatModusUnbekannt } from '@/lib/store/huelle.mjs';
import { fremderSchreiber } from '@/lib/store/betrieb';
import { tmpResteZaehlen, DURCHSICHT_SPEICHER, type DurchsichtErgebnis } from '@/lib/store/durchsicht';
import { lies, stand } from '@/lib/manni/auftraege';
import { alle } from '@/lib/zugang/anmeldungen';
import { befundeAus, befundeFuerInstanz, gesamt, kurzbericht, nachRang, AGENTEN_BESTAND, AGENTEN_BESTAND_MB, type AgentenBestandLage, type InnenLage, type HostLage, type AussenLage, type Befund, type DatenschichtLage, type SicherungLauf, type DurchsichtKurz, type KalenderLage, type GoogleKalenderLage, type GmailLage, type IcloudPersonenLage } from './lage';
import { verbunden as kalenderVerbunden, ladeStand as kalenderStand, abgleichAlter, tzVersion } from '@/lib/kalender/icloud';
import { ladeSicherungStand } from '@/lib/kalender/sicherung-server';
import { googleLage } from '@/lib/kalender/google/lage';
import { gmailLage } from '@/lib/gmail/lage';
import { fehlerquote24h, fehlanmeldungen24h, neueNetze7d, cspBild, type CspMeldung } from './rechnen';
import { hasAnthropicKey, guthabenStand } from '@/lib/anthropic';
import { pruefEndpunkt } from '@/lib/ki/pruefendpunkt';
import { pepperGesetzt } from '@/lib/datenschutz/pepper';
import { grabsteinOrdnerKonfiguriert } from '@/lib/datenschutz/grabsteine';
import { zuliefererSchluessel } from '@/lib/zugang/intern';
import { altSchluesselZuletzt } from '@/lib/zugang/zulieferer';
import { riegelBild } from '@/lib/zugang/start-riegel-lauf';
import { ladeKonten } from '@/lib/zugang/konten';
import type { BrainIndexLage, KettenLage, TaktRobustLage } from './lage';
import { localDay } from '@/lib/zeit';

export const HOI_AUSSEN = 'hoi-aussen';
export const HOI_CSP = 'hoi-csp';
export interface AussenSpeicher { meldungen: (AussenLage & { laeufer?: string })[] }
export interface CspSpeicher { meldungen: CspMeldung[] }

const systemOrdner = () => path.join(datenOrdner(), 'system');

/** Der Arbeiter meldet sich bei jedem Takt — eine winzige Datei mit Zeitstempel, kein Bestand, keine Verschlüsselung nötig. */
export async function herzschlag(): Promise<void> {
  try { await fs.mkdir(systemOrdner(), { recursive: true }); await fs.writeFile(path.join(systemOrdner(), 'takt.txt'), new Date().toISOString()); } catch { /* ohne Datei bleibt der Takt grau */ }
}

/** Vor wie vielen Minuten hat sich der Arbeiter zuletzt gemeldet (null = nie)? Auch für „Läuft“ im Agenten-Bereich (Durchstich 09.10.). */
export async function letzterTakt(jetzt: string): Promise<number | null> {
  try { const t = (await fs.readFile(path.join(systemOrdner(), 'takt.txt'), 'utf8')).trim(); const z = Date.parse(t); return Number.isNaN(z) ? null : Math.max(0, Math.round((Date.parse(jetzt) - z) / 60_000)); } catch { return null; }
}

/** Beiseitegelegte Bestände (`<name>.json.corrupt-<zeit>`, lib/store/local-db.ts) — nur Dateinamen, nie Inhalte (28.09., K1 #39). */
export function beschaedigteAus(dateien: string[]): { anzahl: number; bestaende: string[] } {
  const kaputt = dateien.filter(f => /\.json\.corrupt-\d+$/.test(f));
  return { anzahl: kaputt.length, bestaende: Array.from(new Set(kaputt.map(f => f.replace(/\.json\.corrupt-\d+$/, '')))).sort() };
}

async function bestaende(): Promise<InnenLage['bestaende']> {
  try {
    const ordner = datenOrdner();
    const alle = await fs.readdir(ordner);
    const beschaedigt = beschaedigteAus(alle);
    const namen = alle.filter(f => f.endsWith('.json') && !f.includes('.corrupt-'));
    const groessen = await Promise.all(namen.map(async n => { try { const st = await fs.stat(path.join(ordner, n)); return { name: n.replace(/\.json$/, ''), mb: st.size / 1_048_576 }; } catch { return null; } }));
    const liste = groessen.filter((g): g is { name: string; mb: number } => !!g);
    return { anzahl: liste.length, gesamtMb: liste.reduce((s, g) => s + g.mb, 0), groesste: [...liste].sort((a, b) => b.mb - a.mb).slice(0, 3).map(g => ({ name: g.name, mb: Math.round(g.mb * 100) / 100 })), beschaedigt };
  } catch { return { anzahl: 0, gesamtMb: 0, groesste: [] }; }
}

/** Agenten-Bestände (09.10., Agenten-Datenschicht): Anzahl, größte Datei, über 5 MB, längste Schreibdauer — nur Zahlen, nie Namen. */
async function agentenBestaende(): Promise<AgentenBestandLage | null> {
  try {
    const ordner = datenOrdner();
    const namen = (await fs.readdir(ordner)).filter(f => f.endsWith('.json') && AGENTEN_BESTAND.test(f.slice(0, -5)));
    const mb = (await Promise.all(namen.map(async n => { try { return (await fs.stat(path.join(ordner, n))).size / 1_048_576; } catch { return 0; } })));
    return { anzahl: namen.length, groesstesMb: Math.round(Math.max(0, ...mb) * 100) / 100, ueberGrenze: mb.filter(x => x > AGENTEN_BESTAND_MB).length, schreibenMaxMs: schreibMaxFuer(n => AGENTEN_BESTAND.test(n)) };
  } catch { return null; }
}

/** Datenschicht-Messwerte dieses Prozesses (29.09., Paket D-A #87/#75/#8/#9/#50) — nur Zähler. */
async function datenschicht(): Promise<DatenschichtLage> {
  const m = messBild();
  const l = datenschichtLage();
  return {
    sperrWarten: m.sperrWarten, sperrHalten: m.sperrHalten, schreiben: m.schreiben, zaehler: m.zaehler, parseLangsam: m.parseLangsam,
    sicherungFehler: l.sicherungFehler, klartext: l.klartext, tmpReste: await tmpResteZaehlen(datenOrdner()).catch(() => 0),
    fremderSchreiber: fremderSchreiber(), schluesselQuelle: schluesselQuelle(),
    format: formatModus(), formatUnbekannt: formatModusUnbekannt(),
  };
}

/** Ergebnis der nächtlichen Sicherung (Klartext-JSON von deploy/sicherung.sh, nur Zahlen) — null, wenn noch keins da ist. */
async function sicherungLauf(): Promise<SicherungLauf | null> {
  try { const j = JSON.parse(await fs.readFile(path.join(systemOrdner(), 'sicherung.json'), 'utf8')); return j && typeof j === 'object' ? j as SicherungLauf : null; } catch { return null; }
}

/** iCloud-Kalender (R-K1 #51/#K5): nur Alter, Zähler, Fehlertext — nie Titel. null = nicht verbunden. */
async function kalenderLage(jetzt: string): Promise<KalenderLage | null> {
  if (!kalenderVerbunden()) return null;
  try {
    // U1 N2: ein unlesbarer Sicherungs-Stand wird sichtbar (Fehler), statt die ganze Kalender-Lage zu verschlucken.
    const [s, sich] = await Promise.all([kalenderStand(), ladeSicherungStand().catch(() => ({ dateien: [], fehler: [{ kalender: 'Stand', grund: 'Stand der Kalender-Sicherung nicht lesbar' }] }) as Awaited<ReturnType<typeof ladeSicherungStand>>)]);
    const a = abgleichAlter(s, Date.parse(jetzt));
    return {
      vorMin: a.vorMin, veraltet: a.veraltet, ...(a.fehler ? { fehler: a.fehler.slice(0, 160) } : {}), ...(a.anmeldung ? { anmeldung: true } : {}),
      hinweise: a.hinweise?.length ?? 0, tz: tzVersion(),
      sicherung: { letzter: sich.letzter ?? null, kalender: sich.dateien.filter(d => d.at === sich.letzter).length, fehler: sich.fehler?.length ?? 0 },
    };
  } catch { return null; }
}

/** iCloud je Person (07.10.): nur Zähler und Alter — nie Namen, Apple-IDs oder Titel. null = niemand mit eigener Verbindung. */
async function icloudPersonenLage(jetzt: string): Promise<IcloudPersonenLage | null> {
  const P = await import('@/lib/kalender/icloud-person');
  const personen = await P.personenMitIcloud();
  if (!personen.length) return null;
  let vorMin: number | null = 0; let veraltet = 0; let anmeldung = 0;
  for (const p of personen) {
    const s = await P.ladePersonStand(p).catch(() => null);
    const a = s ? abgleichAlter(s, Date.parse(jetzt)) : null;
    if (!a || a.vorMin === null) vorMin = null; else if (vorMin !== null) vorMin = Math.max(vorMin, a.vorMin);
    if (!a || a.veraltet) veraltet++;
    if (a?.anmeldung) anmeldung++;
  }
  return { personen: personen.length, vorMin, veraltet, anmeldung };
}

async function durchsichtKurz(): Promise<DurchsichtKurz | null> {
  const d = (await loadJson<{ letzter?: DurchsichtErgebnis }>(DURCHSICHT_SPEICHER).catch(() => null))?.letzter;
  if (!d) return null;
  return { zeit: d.zeit, bestaende: d.bestaende, zeilen: d.zeilen, fehler: d.fehler.length, klartext: d.klartext, alteHuellen: d.alteHuellen, alteForm: d.alteForm, spruenge: d.spruenge, tmpReste: d.tmpReste, verbindungen: d.verbindungen };
}

/** Brain-Index (05.10.): Ort, Größe, tmpfs-Grenze, Neubau — nur Zahlen. null, wenn der Index aus ist. */
export async function brainIndexLage(): Promise<BrainIndexLage | null> {
  if (process.env.MAKE_OS_BRAIN_INDEX === 'aus') return null;
  try {
    const ix = await import('@/lib/brain/index');
    const ort = ix.indexOrt();
    let grenzeMb: number | null = null;
    if (ort.art === 'tmpfs') {
      try { const st = await fs.statfs(path.dirname(ort.pfad)); grenzeMb = Math.round((st.blocks * st.bsize) / 1_048_576); } catch { grenzeMb = null; }
    }
    const st = ix.indexStand();
    const nb = ix.neubauStand();
    return { ort: ort.art, grund: ort.grund, klartextAufPlatte: ort.klartextAufPlatte, altDateiDa: await ix.alterIndexDa(), groesseMb: ix.indexGroesseMb(), grenzeMb, notizen: st.notizen, bereit: ix.indexBereit(), neubau: { fertig: nb.fertig, dauerMs: nb.dauerMs, fehler: nb.fehler } };
  } catch { return null; }
}

/** Letzte Prüfung der Protokoll-Kette (05.10.) — null: noch keine. */
async function kettenLage(): Promise<KettenLage | null> {
  const { letztePruefung } = await import('@/lib/store/protokoll-kette');
  const p = await letztePruefung();
  return p ? { zeit: p.zeit, ok: p.ok, dateien: p.dateien, eintraege: p.eintraege, fehler: p.fehler, warnungen: p.warnungen, getilgt: p.getilgt, namen: p.befunde.filter(b => b.stand === 'fehler').map(b => b.name) } : null;
}

/** KI-Ersatz-Zugang und Budget-Stufe (18.12.) — nur ja/nein und Stufe, nie Beträge oder Schlüssel; Fehler → ohne Angabe. Lesen schreibt nichts. */
async function kiZusatz(): Promise<{ ersatz?: boolean; budgetStufe?: number }> {
  try {
    const tor = await import('@/lib/ki/tor');
    const ersatz = !!(await tor.textErsatz(['allgemein'], ['anthropic']));
    const g = await tor.budgetGrenzen().catch(() => null);
    const budgetStufe = g && (g.monatGrenzeCent !== null || g.gesamtGrenze) ? tor.budgetStufe(await tor.budgetStand()) : 0;
    return { ersatz, budgetStufe };
  } catch { return {}; }
}

export async function innenLage(jetzt = new Date().toISOString()): Promise<InnenLage> {
  const [auftraege, warte, anmeldungen, takt, best, fehlerDatei, csp, ds, sl, dk] = await Promise.all([
    lies().catch(() => []), stand().catch(() => ({ offen: 0, laeuft: 0, fertig: 0, fehler: 0 })), alle().catch(() => []), letzterTakt(jetzt), bestaende(),
    loadJson<{ meldungen: { at: string; text: string; anzahl: number }[] }>('client-fehler').catch(() => null),
    loadJson<CspSpeicher>(HOI_CSP).catch(() => null),
    datenschicht(), sicherungLauf(), durchsichtKurz(),
  ]);
  const ab24 = Date.parse(jetzt) - 24 * 3_600_000;
  const frischeFehler = (fehlerDatei?.meldungen ?? []).filter(m => Date.parse(m.at) >= ab24);
  const mem = process.memoryUsage();
  return {
    zeit: jetzt,
    prozess: { laufzeitStunden: process.uptime() / 3600, heapMb: Math.round(mem.heapUsed / 1_048_576), rssMb: Math.round(mem.rss / 1_048_576), node: process.version },
    bestaende: best,
    takt: { letzterLaufMinuten: takt, fehlerquote24h: fehlerquote24h(auftraege, jetzt), wartend: warte.offen, laufend: warte.laeuft },
    fehler: { client24h: frischeFehler.reduce((s, m) => s + (m.anzahl || 1), 0), ...(frischeFehler.length ? { letzter: frischeFehler[frischeFehler.length - 1].text.slice(0, 120) } : {}) },
    anmeldungen: { fehl24h: fehlanmeldungen24h(anmeldungen, jetzt), neueNetze7d: neueNetze7d(anmeldungen, jetzt) },
    csp: cspBild(csp?.meldungen ?? [], jetzt),
    verschluesselt: datenSchluessel() !== null,
    ki: { schluessel: hasAnthropicKey(), guthabenLeerSeit: guthabenStand().leerSeit, ...(await kiZusatz()), pruef: (p => ({ gesetzt: p.gesetzt, aktiv: p.gesetzt && p.aktiv, produktion: process.env.NODE_ENV === 'production' && (process.env.MAKE_OS_DEMO ?? '').trim() !== '1' }))(pruefEndpunkt()) },
    datenschicht: ds, sicherungLauf: sl, durchsicht: dk,
    datenschutz: { pepper: pepperGesetzt(), grabsteinOrdner: grabsteinOrdnerKonfiguriert(), produktion: process.env.NODE_ENV === 'production' },
    absichten: await absichtenLage(new Date(jetzt), MINDEST_ALTER_MS),
    kalender: await kalenderLage(jetzt),
    kalenderGoogle: await googleLage(Date.parse(jetzt)).catch((): GoogleKalenderLage | null => null),
    kalenderIcloudPersonen: await icloudPersonenLage(jetzt).catch((): IcloudPersonenLage | null => null),
    gmail: await gmailLage(Date.parse(jetzt)).catch((): GmailLage | null => null),
    postfaecher: await import('@/lib/postfach/lage').then(m => m.postfachLage(Date.parse(jetzt))).catch(() => null),
    whatsapp: await import('@/lib/whatsapp/lage').then(m => m.whatsappLage(Date.parse(jetzt))).catch(() => null),
    bruecke: await import('@/lib/bruecke/leser').then(m => m.brueckeLage()).catch(() => null),
    kampagnenMotor: await import('@/lib/crm/kampagnen-motor').then(m => m.kampagnenMotorLage(Date.parse(jetzt))).catch(() => null),
    zoeWhatsapp: await import('@/lib/manni-whatsapp/lage').then(m => m.manniWhatsappLage(Date.parse(jetzt))).catch(() => null),
    whoop: await import('@/lib/whoop/lage').then(m => m.whoopLage(Date.parse(jetzt))).catch(() => null),
    brevo: await import('@/lib/brevo/lage').then(m => m.brevoLage(Date.parse(jetzt))).catch(() => null),
    medien: await import('@/lib/medien/hoi').then(m => m.medienLage()).catch(() => null),
    einrichtung: await (async () => {
      const [g, w, h, z] = await Promise.all([import('@/lib/google/verbindung'), import('@/lib/whatsapp/konfig'), import('@/lib/whoop/konfig'), import('@/lib/manni-whatsapp/konfig')]);
      return { google: !!g.googleKonfig(), whatsapp: !!w.whatsappKonfig(), whoop: h.whoopFehlt().length === 0, zoeWhatsapp: z.manniWhatsappEingerichtet() || z.manniWhatsappKonflikt() };
    })().catch(() => null),
    zugang: {
      zuliefererSchluessel: zuliefererSchluessel() !== null, zuliefererAltZuletzt: await altSchluesselZuletzt(),
      // Lücke 10 (08.10.): an/aus aus EINER Regel (lib/zulieferer/schalter.ts) — nur Zustände, nie Inhalte.
      zulieferer: await (await import('@/lib/zulieferer/server')).zuliefererLage().then(l => ({ aktiv: l.aktiv, altbestand: l.altbestand, uebernommen: !!l.uebernahmeAm })).catch(() => undefined),
      riegel: (({ modus, maengel }) => ({ modus, maengel }))(riegelBild()),
      // Kanal-Schlüssel (18.12.): nur Zustände — gesetzt? Telegram bzw. Manni-Nummer eingerichtet?
      kanal: await (async () => {
        const [{ kanalSchluessel }, { telegramKonfiguriert }, z] = await Promise.all([import('@/lib/zugang/kanal'), import('@/lib/telegram'), import('@/lib/manni-whatsapp/konfig')]);
        return { schluessel: kanalSchluessel() !== null, aktiv: telegramKonfiguriert() || z.manniWhatsappEingerichtet() };
      })().catch(() => undefined),
      zweiFaktor: await ladeKonten().then(st => ({ pflicht: !!st.einstellungen?.zweiFaktorPflicht, ohne: st.konten.filter(k => !k.zweiterFaktor).length, konten: st.konten.length })).catch(() => undefined),
    },
    brainIndex: await brainIndexLage(),
    protokollKette: await kettenLage().catch(() => null),
    agentenBestaende: await agentenBestaende(),
    taktRobust: await taktRobustLage(new Date(jetzt)).catch(() => null),
    // Ereignisse (09.10., E1): nur Zahlen aus dem Bestand des Haushalts (lib/ereignisse/server.ts).
    ereignisse: await import('@/lib/ereignisse/server').then(m => m.ereignisLage(new Date(jetzt))).catch(() => null),
    // Lauf-Spur (10.10., Paket V1): Läufe der letzten 7 Tage beider Bereiche — nur Zahlen (Fehlerquote, Tempo und Zwischenspeicher von Manni).
    laufSpur: await laufSpurLage(new Date(jetzt)).catch(() => null),
    // Prozesse (21.10., C1, Punkt 88): nur Zähler aus dem Bestand der Läufe (lib/prozesse/lauf-server.ts) — nie Kennungen.
    prozesse: await import('@/lib/prozesse/lauf-server').then(m => m.prozesseLage(new Date(jetzt))).catch(() => null),
    // Herzschlag des Lauf-Motors (02.11., R2-2 Fund 4) — nur Zeiten und Zähler; ein beschädigter Bestand kommt als Befund, nie still null.
    prozesseMotor: await import('@/lib/prozesse/lauf-server').then(m => m.prozesseMotorLage(new Date(jetzt))).catch(() => null),
    // Website-Eingänge (02.11., Prüfung A): ohne CRM, wartend, gescheitert — nur Zahlen (lib/oeffentlich/eingang-server.ts).
    websiteEingang: await import('@/lib/oeffentlich/eingang-server').then(m => m.websiteEingangLage(new Date(jetzt))).catch(() => null),
  };
}

/** Lauf-Spur der letzten 7 Tage (beide Bereiche) als Zahlen für den Head of IT — nie Personen, Agenten oder Kennungen. */
export async function laufSpurLage(jetzt: Date): Promise<import('./lage').LaufSpurLage> {
  const [{ spurLesen }, { summeVon, manniTempo }] = await Promise.all([import('@/lib/agenten/spur-server'), import('@/lib/agenten/spur')]);
  const ab = new Date(jetzt.getTime() - 7 * 86_400_000).toISOString();
  const l = (await spurLesen({ bereiche: ['privat', 'business'], monate: 2, jetzt })).filter(e => e.zeit >= ab);
  const s = summeVon(l, 1);
  const z = manniTempo(l);
  const { klassen: _k, ...wz } = s.wz;
  return { laeufe7d: s.laeufe, fehlerQuote7d: s.fehlerQuote, zoeZuege7d: z.zuege, zoeTtftP95Ms: z.ttftP95, zoeDauerP95Ms: z.dauerP95, zoeCacheQuote: z.cacheQuote, werkzeuge7d: wz };
}

/**
 * Takt robust (09.10.): Warteschlange (voll?), Agenten-Sperre (lesbar?), Morgenlauf (hakt?), Freigabe-Listen der Heads (voll?) — nur Zahlen.
 * Dieselben Regeln wie der Takt selbst (`tagesstartLage`, `tagesstartLaeuft` in lib/manni/takt.ts).
 */
export async function taktRobustLage(jetzt: Date): Promise<TaktRobustLage> {
  const [{ warteschlangeLage }, { agentenEinstellungLesbar }, takt, { wandzeit }] = await Promise.all([
    import('@/lib/manni/auftraege'), import('@/lib/agenten/einstellung'), import('@/lib/manni/takt'), import('@/lib/kalender/zeit'),
  ]);
  const heute = localDay(jetzt), h = Number(wandzeit(jetzt).slice(11, 13));
  const [warteschlange, sperreLesbar, start, auftraege] = await Promise.all([
    warteschlangeLage(jetzt), agentenEinstellungLesbar().catch(() => false),
    loadJson<{ lastRun?: string; laeuft?: { tag?: string; seit?: string }; fehler?: { tag?: string; anzahl?: number } }>('tagesstart').catch(() => null), lies().catch(() => []),
  ]);
  let tagesstart: TaktRobustLage['tagesstart'] = null;
  if (h >= 7 && start?.lastRun !== heute) {
    const l = takt.tagesstartLage(auftraege, heute, h, takt.tagesstartLaeuft(start, heute, jetzt));
    tagesstart = { fehlversuche: l.fehlversuche, laeuft: l.laeuft, umgangen: l.umgehen };
  }
  const headsVoll: TaktRobustLage['headsVoll'] = [];
  for (const head of ['sales', 'marketing', 'event']) {
    const s = await loadJson<{ voll?: { zeit: string; abgelehnt: number } }>(`head-${head}`).catch(() => null);
    if (s?.voll && jetzt.getTime() - Date.parse(s.voll.zeit) < 7 * 864e5) headsVoll.push({ head, abgelehnt: s.voll.abgelehnt });
  }
  // Morgenlauf mit gescheiterten Schritten (02.11.): nur der letzte Lauf, nur heute oder gestern — nur Tag und Zahl.
  const gestern = localDay(new Date(jetzt.getTime() - 864e5));
  const f = start?.fehler;
  const schritteGescheitert = f?.tag && f.anzahl && start?.lastRun === f.tag && (f.tag === heute || f.tag === gestern) ? { tag: f.tag, anzahl: f.anzahl } : null;
  return { warteschlange, sperreLesbar, tagesstart, headsVoll, schritteGescheitert };
}

/** Der Lagebericht des Hosts — Klartext-JSON vom Cron-Skript, kein Bestand der App. */
export async function hostLage(): Promise<HostLage | null> {
  try { const t = await fs.readFile(path.join(systemOrdner(), 'lage.json'), 'utf8'); const j = JSON.parse(t); return j && typeof j === 'object' ? j as HostLage : null; } catch { return null; }
}

export async function aussenLage(): Promise<AussenLage | null> {
  const s = await loadJson<AussenSpeicher>(HOI_AUSSEN).catch(() => null);
  return s?.meldungen?.length ? s.meldungen[s.meldungen.length - 1] : null;
}

export interface Lage {
  zeit: string; innen: InnenLage; host: HostLage | null; aussen: AussenLage | null; befunde: Befund[]; gesamt: ReturnType<typeof gesamt>; kurz: string; produktion: boolean;
  /** Betreiber-Sicht (15.10., Abnahme 2 A2): nur dann nennen Befunde und Seite den Weg am Server (`befundeFuerInstanz`). */
  betreiber: boolean;
}

/**
 * Alles zusammen — für /api/hoi/lage, die Seite, den Kurzbericht und den Boten. `betreiber` fehlt → die Instanz entscheidet
 * (`istBetreiberInstanz`); außerhalb der Betreiber-Instanz gehen Befunde, Gesamtampel und Kurzbericht nur in der neutralen Fassung raus.
 * `{ betreiber: true }` nur für Leser, die keinen Text zeigen (Ja/Nein-Prüfungen der Einrichtung) bzw. für den HOI-Schlüssel.
 */
export async function lage(jetzt = new Date().toISOString(), o: { betreiber?: boolean } = {}): Promise<Lage> {
  const [innen, host, aussen, betreiber] = await Promise.all([innenLage(jetzt), hostLage(), aussenLage(),
    o.betreiber ?? import('@/lib/betrieb/betreiber-server').then(m => m.istBetreiberInstanz()).catch(() => false)]);
  const befunde = befundeFuerInstanz(nachRang(befundeAus(innen, host, aussen, jetzt)), betreiber);
  return { zeit: jetzt, innen, host, aussen, befunde, gesamt: gesamt(befunde), kurz: kurzbericht(befunde, jetzt), produktion: process.env.NODE_ENV === 'production', betreiber };
}
