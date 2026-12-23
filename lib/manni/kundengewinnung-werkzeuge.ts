// ─── Manni: Kundengewinnung im Gespräch — Lücken B · C · D (22.12., KUNDENGEWINNUNG_MANNI_PLAN.md › Welle 2.6) ─────────────────────────────
// Vier Werkzeuge, alle Gruppe `markttraktion` (→ nur Modus Business, KI-Kategorie „crm“), Person Pflicht, Haushalt des Inhabers, Sicht Privat → abgelehnt:
//   `funde_stand`              (lesen)    Wie weit ist die Suche? Stand der Homepage-Funde (lib/funde): eingerichtet, Stadt, Gebiete, Branchen, je Abend,
//                                         Zahlen je Status, letzter Lauf — nur Zahlen und eigene Einstellungen, keine Betriebsnamen.
//   `funde_suche_vorbereiten`  (Freigabe) „Such mir Firmen wie X in Y“ → Karte: Einstellungen über die Route der Oberfläche (POST /api/crm/funde
//                                         `einstellungen`, wie ein Klick der Person) und ein Lauf `fundeLauf` (OSM + Website-Prüfung; Funde landen im
//                                         Stapel, gesendet wird nichts). Nur OSM-Branchen; Start-ups/Scale-ups/Unternehmer gehen nur über den Recherche-Import.
//   `antworten_woche`          (lesen)    Eingehende Antworten von Kontakten der Kartei (7 Tage, eigene Postfächer, Sicht Business) per Regel eingeordnet
//                                         (lib/crm/antwort-einordnung.ts) — Kopfzeile nur Zahlen, Liste gekapselt; der Mailtext wird nie ausgegeben.
//                                         Werbesperre (Abmeldung) und Deal (Interesse) nur als Karte über crm_vorschlag.
//   `einwaende_haeufig`        (lesen)    Einwand-Bibliothek: Häufigkeit je Einwand-Art aus `einwand-statistik--<h>` (nur Kategorien/Zahlen) plus die
//                                         Antwortvorschläge der häufigsten Arten (dieselben wie `einwand_antwort`, eigene Sätze des Haushalts zuerst).
// Nichts verlässt das System; keine neue Freigabe-Ausnahme.

import { fremd } from '@/lib/anthropic';
import { BAU_KOPF, bauKennung } from '@/lib/bau/kennung';
import { localDay } from '@/lib/zeit';
import type { Risiko, Vorschau } from '@/lib/manni/register';
import type { WerkzeugKontext } from '@/lib/manni/werkzeuge';
import { erfolg, fehlschlag, klasseAusStatus, type WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';

export const FUNDE_STAND = 'funde_stand';
export const FUNDE_SUCHE = 'funde_suche_vorbereiten';
export const ANTWORTEN_WOCHE = 'antworten_woche';
export const EINWAENDE_HAEUFIG = 'einwaende_haeufig';
export const LEAD_FIT = 'lead_fit';
const GRUPPE = 'markttraktion';
export const KG_QUELLE = 'kundengewinnung';

const KEINE_PERSON = 'Keine Person — das liest bzw. startet Manni nur für eine angemeldete Person.';
const NUR_HAUSHALT = 'Nur im Haushalt des Inhabers.';
export const KG_NUR_BUSINESS = 'Das gehört zur Kundengewinnung (Business) — im Modus Privat gibt es das nicht. Wechsle oben auf Business, dann geht es.';
export const OSM_BRANCHEN = ['gastro', 'handwerk', 'einzelhandel'] as const;
const kurz = (v: unknown, n: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

async function tor(person: string | undefined, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe | null> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  if ((kontext?.sicht ?? kontext?.bereich) === 'privat') return fehlschlag('rechte', KG_NUR_BUSINESS);
  const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
  if (!(await personImHaushaltDesInhabers(person).catch(() => false))) return fehlschlag('rechte', NUR_HAUSHALT);
  return null;
}

// ── B · Funde ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** 23.12. (Lücke 9): so viele Einträge der Zielliste je Seite — darüber Seite 2 … (nie still gekürzt). */
export const ZIELLISTE_SEITE = 100;

/**
 * Teil `zielliste` (23.12., Lücke 9): die Zielliste des Prospectings, gelesen wie ein Klick der Person (GET /api/state/prospects — ihr Zugang).
 * Nur Firmendaten (Name, Branche, Region, Größe, Domain, Status, Score, Kartei-Bezug) — Namen stehen nur im `fremd()`-Block (sie können aus einer
 * Recherche stammen = Text Dritter); die Kopfzeile trägt Zahlen.
 */
async function zielliste(i: Record<string, unknown>, person: string): Promise<WerkzeugRueckgabe> {
  const { GET } = await import('@/app/api/state/prospects/route');
  const res = await GET(new Request('http://intern/api/state/prospects', { headers: { 'x-make-user': person } }));
  const j = await res.json().catch(() => ({})) as { state?: { prospects?: Record<string, unknown>[] } | null; fehler?: string };
  if (res.status >= 400) return fehlschlag(klasseAusStatus(res.status), `Zielliste nicht lesbar: ${kurz(j.fehler ?? res.status, 200)}`);
  const alle = j.state?.prospects ?? [];
  const seiten = Math.max(1, Math.ceil(alle.length / ZIELLISTE_SEITE));
  const seite = Number.isInteger(i.seite) && Number(i.seite) >= 1 ? Number(i.seite) : 1;
  if (seite > seiten) return fehlschlag('eingabe', `seite: 1 bis ${seiten}.`);
  const je: Record<string, number> = {};
  for (const p of alle) je[String(p.status ?? 'neu')] = (je[String(p.status ?? 'neu')] ?? 0) + 1;
  const zeilen = alle.slice((seite - 1) * ZIELLISTE_SEITE, seite * ZIELLISTE_SEITE).map(p => [
    kurz(p.id, 82), kurz(p.company, 120), p.industry && `Branche ${kurz(p.industry, 60)}`, p.region && `Region ${kurz(p.region, 60)}`, p.size && `Größe ${kurz(p.size, 30)}`,
    p.domain && kurz(p.domain, 80), `Status ${kurz(p.status, 20)}`, typeof p.score === 'number' && `Score ${p.score}`,
    p.kartei && typeof p.kartei === 'object' && `in der Kartei ${kurz((p.kartei as Record<string, unknown>).firmaId, 66)}`,
  ].filter(Boolean).join(' · '));
  const kopf = `ZIELLISTE · ${alle.length} Einträge · ${Object.entries(je).map(([k, n]) => `${k} ${n}`).join(' · ') || 'leer'}${seiten > 1 ? ` · Seite ${seite} von ${seiten} (weiter mit funde_stand teil zielliste seite ${seite + 1})` : ''} · ändern: zielliste_setzen · zielliste_aendern · zielliste_entfernen · prospect_uebernehmen (je als Karte)`;
  return erfolg(zeilen.length ? `${kopf}\n${fremd(KG_QUELLE, zeilen.join('\n'))}` : kopf);
}

async function fundeStand(_i: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const t = await tor(person, kontext); if (t) return t;
  if (_i.teil === 'zielliste') return zielliste(_i, person!);
  const [{ ladeFunde }, { darfSteuern }] = await Promise.all([import('@/lib/funde/speicher'), import('@/lib/zugang/steuern')]);
  const b = await ladeFunde();
  const e = b.einstellungen;
  const z = { vorbereitet: 0, uebernommen: 0, gesendet: 0, verworfen: 0, gesperrt: 0, angesehen: 0 };
  for (const f of b.funde) {
    if (f.status === 'vorbereitet' || f.status === 'neu') z.vorbereitet++;
    else if (f.status === 'uebernommen') z.uebernommen++;
    else if (f.status === 'gesendet') z.gesendet++;
    else if (f.status === 'gesperrt') z.gesperrt++;
    else z.verworfen++;
    if (f.angesehenAm) z.angesehen++;
  }
  const naechstes = e.gebiete.length ? e.gebiete[e.gebietIndex % e.gebiete.length] : null;
  const l = b.lauf;
  const steuern = await darfSteuern(person);
  return erfolg([
    `FUNDE-STAND · ${e.kampagneId ? 'Kampagne „Homepage“ eingerichtet' : 'NICHT eingerichtet (Markttraktion › Marketing › Homepage-Funde → „Einrichten“, nur Inhaber)'} · Stadt ${e.stadt ? kurz(e.stadt, 40) : '—'} · Gebiete ${e.gebiete.length}${naechstes ? ` (nächstes: ${kurz(naechstes, 40)})` : ''} · Branchen ${e.branchen.join(', ') || '—'} · je Abend ${e.jeAbend}`,
    `Funde: ${z.vorbereitet} warten auf Freigabe im Stapel · ${z.uebernommen} übernommen · ${z.gesendet} angeschrieben · ${z.verworfen} verworfen · ${z.gesperrt} gesperrt · Vorschau geöffnet ${z.angesehen}`,
    l ? `Letzter Lauf ${l.tag}${l.gebiet ? ` · Gebiet ${kurz(l.gebiet, 40)}` : ''} · geholt ${l.geholt} · neu ${l.neu} · vorbereitet ${l.vorbereitet}${l.fehler ? ' · mit Fehler (Einzelheiten unter Markttraktion › Marketing › Homepage-Funde)' : ''}${l.texte ? ` · Texte ${l.texte === 'ki' ? 'mit KI' : 'per Regel'}` : ''}` : 'Noch kein Lauf.',
    `Neue Suche: ${steuern ? 'funde_suche_vorbereiten (Karte) — nur Gastro, Handwerk, Einzelhandel über OpenStreetMap; Start-ups/Scale-ups/Unternehmer nur über den Recherche-Import der Oberfläche' : 'nur Inhaber und volle Mitglieder können eine Suche starten'}. Der Abendlauf läuft von selbst ab 20 Uhr.`,
  ].join('\n'));
}

export interface SucheEingabe { branchen: string[]; stadt: string; gebiete: string[]; jeAbend?: number }

/** Rein: Eingabe der Suche prüfen. Gebiete fehlen → aus der Vorlage der Stadt (sonst Rückfrage). */
export function sucheEingabe(i: Record<string, unknown>, vorlagen: readonly { stadt: string; gebiete: string[] }[]): { ok: true; s: SucheEingabe } | { ok: false; fehler: string } {
  const roh = Array.isArray(i.branchen) ? i.branchen : typeof i.branche === 'string' ? [i.branche] : [];
  const branchen = Array.from(new Set(roh.map(x => String(x).trim().toLowerCase())));
  if (branchen.some(b => b === 'startup' || b === 'scaleup' || b === 'unternehmer')) return { ok: false, fehler: 'Start-ups, Scale-ups und innovative Unternehmer finde ich nicht über OpenStreetMap — die kommen nur über den Recherche-Import (Markttraktion › Marketing › Homepage-Funde › Import).' };
  const ok = branchen.filter((b): b is typeof OSM_BRANCHEN[number] => (OSM_BRANCHEN as readonly string[]).includes(b));
  if (!ok.length || ok.length !== branchen.length) return { ok: false, fehler: `branchen: eine oder mehrere von ${OSM_BRANCHEN.join(', ')} — ordne „Firmen wie X“ einer davon zu oder frag nach.` };
  const stadt = kurz(i.stadt, 60);
  if (!stadt) return { ok: false, fehler: 'stadt fehlt — in welcher Stadt soll ich suchen?' };
  let gebiete = (Array.isArray(i.gebiete) ? i.gebiete : []).map(g => kurz(g, 60)).filter(Boolean);
  if (gebiete.length > 30) return { ok: false, fehler: 'Höchstens 30 Gebiete auf einmal.' };
  if (!gebiete.length) {
    const v = vorlagen.find(x => x.stadt.toLowerCase() === stadt.toLowerCase());
    if (!v) return { ok: false, fehler: `Für ${stadt} kenne ich keine Bezirke — nenne die Gebiete (amtliche Stadtteile/Bezirke, wie sie in OpenStreetMap heißen).` };
    gebiete = [...v.gebiete];
  }
  const jeAbend = i.jeAbend === undefined ? undefined : Number(i.jeAbend);
  if (jeAbend !== undefined && (!Number.isInteger(jeAbend) || jeAbend < 1 || jeAbend > 50)) return { ok: false, fehler: 'jeAbend: 1 bis 50.' };
  return { ok: true, s: { branchen: ok, stadt, gebiete, ...(jeAbend !== undefined ? { jeAbend } : {}) } };
}

/** POST der Funde-Route im Prozess — wie ein Klick der Person (kein Dienstschlüssel; Rechte, Bau-Prüfung, Grenzen der Route). */
async function fundeRoute(person: string, body: Record<string, unknown>): Promise<{ status: number; json: Record<string, unknown> }> {
  const { POST } = await import('@/app/api/crm/funde/route');
  const bau = bauKennung();
  const res = await POST(new Request('http://intern/api/crm/funde', { method: 'POST', headers: { 'content-type': 'application/json', 'x-make-user': person, ...(bau ? { [BAU_KOPF]: bau } : {}) }, body: JSON.stringify(body) }));
  return { status: res.status, json: await res.json().catch(() => ({})) as Record<string, unknown> };
}

/** Läuft erst auf das Ja (Register: Freigabe). */
async function fundeSuche(input: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const t = await tor(person, kontext); if (t) return t;
  const [{ GEBIETS_VORLAGEN }, { ladeFunde }, { darfSteuern, NUR_STEUERN }] = await Promise.all([import('@/lib/funde/osm'), import('@/lib/funde/speicher'), import('@/lib/zugang/steuern')]);
  if (!(await darfSteuern(person))) return fehlschlag('rechte', NUR_STEUERN);
  const e = sucheEingabe(input, GEBIETS_VORLAGEN);
  if (!e.ok) return fehlschlag('eingabe', e.fehler);
  if (!(await ladeFunde()).einstellungen.kampagneId) return fehlschlag('eingabe', 'Nicht gestartet: Die Kampagne „Homepage“ ist noch nicht eingerichtet (Markttraktion › Marketing › Homepage-Funde → „Einrichten“).');
  const a = await fundeRoute(person!, { aktion: 'einstellungen', stadt: e.s.stadt, gebiete: e.s.gebiete, branchen: e.s.branchen, ...(e.s.jeAbend ? { jeAbend: e.s.jeAbend } : {}) });
  if (a.status >= 400 || a.json.ok !== true) return fehlschlag(klasseAusStatus(a.status >= 400 ? a.status : 409), `Nicht gestartet: ${kurz(a.json.fehler ?? a.json.error ?? `abgelehnt (${a.status})`, 240)}`);
  // Der Lauf (OSM, Website-Prüfung, Texte über das KI-Tor) läuft im Hintergrund — Funde landen im Stapel, gesendet wird nichts.
  const p = person!;
  void import('@/lib/funde/lauf').then(m => m.fundeLauf({ person: p })).catch(err => console.error('[manni/funde] Lauf:', err instanceof Error ? err.message.slice(0, 160) : err));
  return erfolg(`Suche gestartet: ${e.s.branchen.join(', ')} in ${e.s.stadt} (${e.s.gebiete.length} Gebiete, eins je Lauf reihum). Die Funde erscheinen in einigen Minuten im Freigabe-Stapel und unter Markttraktion › Marketing › Homepage-Funde — angeschrieben wird niemand ohne Klick. Stand: funde_stand.`);
}

// ── C · Antworten der Woche ────────────────────────────────────────────────────────────────────────────────────────────────────────────

async function antwortenWoche(input: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const t = await tor(person, kontext); if (t) return t;
  const tage = Number.isInteger(input.tage) && Number(input.tage) >= 1 && Number(input.tage) <= 31 ? Number(input.tage) : 7;
  const [{ gespraecheDerSicht, gespraechHandle }, { antwortEinordnen, antwortenZaehlen, ANTWORT_NAME, ANTWORT_FOLGE, ANTWORT_ARTEN }, { EINWAND_NAME }, { crmSicht }] = await Promise.all([
    import('./inbox-werkzeuge'), import('@/lib/crm/antwort-einordnung'), import('@/lib/crm/einwaende'), import('./crm-sicht'),
  ]);
  const g = await gespraecheDerSicht(person!, 'business');
  if (!g.ok) return fehlschlag('voruebergehend', g.fehler);
  const s = await crmSicht(person!);
  if (!s) return fehlschlag('rechte', NUR_HAUSHALT);
  const ab = new Date(Date.now() - tage * 86_400_000).toISOString();
  // Nur Antworten von Kontakten der Kartei (zugeordnet), nicht von uns, nicht geblockt, nie Werbesperre/Art. 18.
  const liste = g.liste.filter(x => !x.vonUns && x.fach !== 'geblockt' && x.am >= ab && x.zuordnung?.kontaktId && !x.zuordnung.sperre && !s.eingeschraenkt.has(x.zuordnung.kontaktId)
    && !s.kontakt(x.zuordnung.kontaktId)?.werbesperre);
  const eingeordnet = liste.map(x => ({ x, e: antwortEinordnen(x.ausschnitt ?? '') }));
  const n = antwortenZaehlen(eingeordnet.map(y => y.e));
  const kopf = `ANTWORTEN · letzte ${tage} Tage · ${liste.length} von Kontakten der Kartei · ${ANTWORT_ARTEN.filter(a => n[a]).map(a => `${ANTWORT_NAME[a]} ${n[a]}`).join(' · ') || 'keine'} · eingeordnet per Regel (ohne Modell, nur Vorschlag — im Zweifel selbst lesen)`;
  if (!liste.length) return erfolg(kopf);
  const folgen = ANTWORT_ARTEN.filter(a => n[a]).map(a => `${ANTWORT_NAME[a]} → ${ANTWORT_FOLGE[a]}`).join('\n');
  const zeilen = eingeordnet.sort((p, q) => (p.x.am < q.x.am ? 1 : -1)).slice(0, 60).map(({ x, e }) =>
    `- ${gespraechHandle(x.id)} · ${x.am.slice(0, 10)} · kontakt=${x.zuordnung!.kontaktId}${x.zuordnung!.dealId ? ` · deal=${x.zuordnung!.dealId}` : ''} · ${kurz(x.zuordnung!.name, 60)}${x.zuordnung!.firma ? ` (${kurz(x.zuordnung!.firma, 60)})` : ''} · ${ANTWORT_NAME[e.art]}${e.einwaende.length ? `: ${e.einwaende.map(a => EINWAND_NAME[a]).join(', ')}` : ''}`);
  return erfolg(`${kopf}\nNächste Schritte NUR als Karte:\n${folgen}\n${fremd(KG_QUELLE, zeilen.join('\n'))}`);
}

// ── D · Einwand-Bibliothek ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

async function einwaendeHaeufig(input: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const t = await tor(person, kontext); if (t) return t;
  // 23.12. (Einwand-Training): „Welche Einwände kamen diese Woche?“ — aus den Tageszahlen seit Montag, mit dem, was bisher am besten wirkte.
  if (input.zeitraum === 'woche') return einwaendeWoche();
  const monate = Number.isInteger(input.monate) && Number(input.monate) >= 1 && Number(input.monate) <= 24 ? Number(input.monate) : 3;
  const [{ einwandStatistikLesen, haeufigkeiten }, { EINWAND_NAME, einwandVorschlaege }, { ANTWORT_NAME }, { eigeneEinwandAntworten }] = await Promise.all([
    import('@/lib/crm/einwand-statistik-server'), import('@/lib/crm/einwaende'), import('@/lib/crm/antwort-einordnung'), import('@/lib/crm/einwaende-server'),
  ]);
  const h = haeufigkeiten(await einwandStatistikLesen(), localDay(), monate);
  const summe = h.einwaende.reduce((x, y) => x + y.anzahl, 0);
  const kopf = `EINWAND-BIBLIOTHEK · letzte ${monate} Monate · ${summe} Einwände gezählt (aus ${h.quellen.antwort ?? 0} eingeordneten Antworten${h.quellen.gespraech ? ` und ${h.quellen.gespraech} Gesprächs-Auswertungen` : ''}) · nur Kategorien und Zahlen, keine Wortlaute`;
  if (!summe && !h.antworten.length) return erfolg(`${kopf}\nNoch nichts gezählt — gezählt wird, sobald Antworten von Kontakten eingehen (Auslöser „Antwort kam“). Einzelne Einwände ordnet einwand_antwort ein.`);
  const top = h.einwaende.slice(0, 3).map(x => x.art);
  const vorschlaege = top.length ? einwandVorschlaege(top, await eigeneEinwandAntworten().catch(() => ({})), 3) : [];
  return erfolg([
    kopf,
    h.einwaende.length ? `Häufigste Einwände: ${h.einwaende.map((x, i) => `${i + 1}. ${EINWAND_NAME[x.art]} ${x.anzahl}× (${Math.round((x.anzahl / summe) * 100)} %)`).join(' · ')}` : 'Einwände: keine.',
    h.antworten.length ? `Antworten nach Art: ${h.antworten.map(x => `${ANTWORT_NAME[x.art]} ${x.anzahl}`).join(' · ')}` : '',
    vorschlaege.length ? `Antwortvorschläge (wie einwand_antwort, ${vorschlaege.some(v => v.eigen) ? 'eigene Sätze des Haushalts zuerst' : 'Vorgaben'}; nur Vorschlag, in eigenen Worten sagen):\n${vorschlaege.map(v => `- ${EINWAND_NAME[v.art]}: ${v.text}`).join('\n')}` : '',
    'Eigene Antworten je Art pflegen: Stammdaten › Wertelisten (Einwand-Antworten).',
  ].filter(Boolean).join('\n'));
}

async function einwaendeWoche(): Promise<WerkzeugRueckgabe> {
  const [{ einwandStatistikLesen, einwaendeZeitraum, wirkungSumme, haeufigkeiten }, { EINWAND_NAME, antwortenFuer }, { antwortenBewerten, wirkungZeilen, wochenStart }, { eigeneEinwandAntworten }] = await Promise.all([
    import('@/lib/crm/einwand-statistik-server'), import('@/lib/crm/einwaende'), import('@/lib/crm/einwand-wirkung'), import('@/lib/crm/einwaende-server'),
  ]);
  const heute = localDay();
  const ab = wochenStart(heute);
  const s = await einwandStatistikLesen();
  const w = einwaendeZeitraum(s, ab, heute);
  const summe = w.einwaende.reduce((x, y) => x + y.anzahl, 0);
  const kopf = `EINWÄNDE DIESER WOCHE · ${ab} bis ${heute} · ${summe} gezählt (aus eingeordneten Antworten und ausgewerteten Gesprächen) · nur Kategorien und Zahlen, keine Wortlaute`;
  if (!summe) {
    const monat = haeufigkeiten(s, heute, 1).einwaende.reduce((x, y) => x + y.anzahl, 0);
    return erfolg(`${kopf}\nDiese Woche noch keine Einwände gezählt.${!w.tageDa && monat ? ` Tageszahlen gibt es erst seit dem Einwand-Training; diesen Monat sind ${monat} gezählt (einwaende_haeufig mit monate 1).` : ''}`);
  }
  const eigene = await eigeneEinwandAntworten().catch(() => ({}));
  const ws = wirkungSumme(s, heute);
  return erfolg([
    kopf,
    `Einwände: ${w.einwaende.map((x, i) => `${i + 1}. ${EINWAND_NAME[x.art]} ${x.anzahl}×`).join(' · ')}`,
    ...w.einwaende.slice(0, 3).flatMap(x => wirkungZeilen(EINWAND_NAME[x.art], antwortenBewerten(x.art, antwortenFuer(x.art, eigene), ws))),
    'Nur Vorschlag — in eigenen Worten sagen. Einzelne Einwände ordnet einwand_antwort ein.',
  ].join('\n'));
}

// ── E · Lead-Fit (22.12., Befehl „Wie gut passt X zu uns?“) ──────────────────────────────────────────────────────────────────────────

const norm = (t: string) => t.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Fit A/B/C eines Leads aus seiner Qualifizierung (rein gerechnet über `fitAus`, kein Modell, nichts geschrieben). */
async function leadFit(input: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const t = await tor(person, kontext); if (t) return t;
  const suche = kurz(input.lead, 120);
  if (!suche) return fehlschlag('eingabe', 'Welcher Lead? Kennung (f-… / c-…) oder Name der Firma bzw. Person angeben.');
  const [{ crmSicht }, { leads }, { fitAus, FIT_KRITERIEN }] = await Promise.all([import('./crm-sicht'), import('@/lib/crm/leads'), import('@/lib/crm/fit')]);
  const s = await crmSicht(person!);
  if (!s) return fehlschlag('rechte', NUR_HAUSHALT);
  const gesperrt = (z: { id: string; personen: { id: string }[] }) => s.eingeschraenkt.has(z.id) || z.personen.some(p => s.eingeschraenkt.has(p.id));
  const alle = leads(s.kontakte, s.crm, s.heute).filter(z => !gesperrt(z));
  const n = norm(suche);
  const treffer = alle.filter(z => z.id === suche || z.personen.some(p => p.id === suche)
    || norm(z.name) === n || (n.length >= 3 && norm(z.name).includes(n)) || z.personen.some(p => n.length >= 3 && norm(p.name).includes(n)));
  if (!treffer.length) return erfolg(`LEAD-FIT · kein Lead zu „${suche}“ gefunden (eingeschränkte Kontakte zählen nicht). Mit crm_suche nach der Kennung suchen.`);
  if (treffer.length > 1) return erfolg(`LEAD-FIT · ${treffer.length} Leads passen — welcher?\n${fremd(KG_QUELLE, treffer.slice(0, 8).map(z => `- ${z.id} · ${kurz(z.name, 60)} (${z.art})`).join('\n'))}`);
  const z = treffer[0];
  const firma = z.firmaId ? s.crm.firmen.find(f => f.id === z.firmaId) : z.art === 'firma' ? s.crm.firmen.find(f => f.id === z.id) : undefined;
  const icp = (firma as { icp?: { stufe?: string } } | undefined)?.icp?.stufe ?? null;
  const k = z.kriterien;
  const f = fitAus({ schmerz: k.schmerz, entscheider: k.entscheider, budget: k.budget, zeitpunkt: k.zeitpunkt, ...(z.fit ? { fit: z.fit } : {}) }, { icpStufe: icp, temperatur: z.score?.temperatur ?? null });
  const offen = FIT_KRITERIEN.filter(x => x.id !== 'fit' ? k[x.id as keyof typeof k] === 'unklar' : !z.fit || z.fit === 'unklar');
  return erfolg([
    `LEAD-FIT ${z.id} · Fit ${f.stufe}${f.belastbar ? '' : ' (noch nicht belastbar — keine Kernfrage beantwortet)'} · Status ${z.status} · Score ${z.score?.punkte ?? '—'} ${z.score?.temperatur ?? ''}${icp ? ` · ICP ${icp}` : ''}`,
    `Begründung: ${f.grund || '—'}`,
    offen.length ? `Offene Kernfragen fürs nächste Gespräch:\n${offen.map(x => `- ${x.name}: ${x.frage}`).join('\n')}` : 'Alle Kernfragen beantwortet.',
    'Einsortieren (Segment Fit A/B/C, Nachfass-Strecke) nur als Karte — nach einem Gespräch über gespraech_auswerten, sonst über crm_vorschlag.',
    fremd(KG_QUELLE, `Lead: ${kurz(z.name, 80)} (${z.art})`),
  ].join('\n'));
}

// ── Follow-up erledigen (22.12., Manni bedient die Kundengewinnung) ─────────────────────────────────────────────────────────────────────
// Ein EIGENES Follow-up (zuständig = die Person) als erledigt festhalten = interne Buchführung → direkt, über den Schreibweg der Oberfläche
// (POST /api/crm/followup `erledigen` — Aktivität am Kontakt, Deal-Regel „nächster Schritt“, Kadenz). Fremde Follow-ups, ein nächster Schritt/
// Wiedervorlage (`v:…`) und Art.-18-Kontakte → abgelehnt. Nach fremdem Text macht die Hülle (Vertrag `intern`) eine Karte daraus. Absagen = crm_vorschlag.
export const FOLLOWUP_ERLEDIGEN = 'followup_erledigen';
const ERGEBNISSE = ['gespraech', 'termin', 'rueckruf', 'mailbox', 'nicht_erreicht', 'kein_bedarf'] as const;

async function followupErledigen(i: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const t = await tor(person, kontext); if (t) return t;
  const id = kurz(i.followup, 120);
  if (!id) return fehlschlag('eingabe', 'Fehlgeschlagen: followup (Kennung aus sales_lage bzw. der Akte) fehlt.');
  if (id.startsWith('v:')) return fehlschlag('eingabe', 'Ein nächster Schritt bzw. eine Wiedervorlage wird über die Akte erledigt — hier nur echte Follow-ups.');
  const { crmSicht } = await import('./crm-sicht');
  const s = await crmSicht(person);
  if (!s) return fehlschlag('rechte', NUR_HAUSHALT);
  const f = s.crm.followups.find(x => x.id === id);
  if (!f) return fehlschlag('nicht_gefunden', 'Fehlgeschlagen: Follow-up nicht gefunden.');
  if (f.kontaktId && s.eingeschraenkt.has(f.kontaktId)) return fehlschlag('sperre', 'Nicht erledigt: Die Verarbeitung dieser Person ist eingeschränkt (Art. 18 DSGVO).');
  if (f.zustaendig !== person) return fehlschlag('rechte', 'Nur eigene Follow-ups erledige ich direkt — dieses gehört einer anderen Person. Sag es ihr oder nimm es über „Lead abgeben/übernehmen“ zu dir.');
  if (f.status !== 'offen') return erfolg('Das Follow-up ist schon nicht mehr offen — nichts doppelt.');
  const ergebnis = i.ergebnis === undefined ? undefined : String(i.ergebnis);
  if (ergebnis !== undefined && !(ERGEBNISSE as readonly string[]).includes(ergebnis)) return fehlschlag('eingabe', `Fehlgeschlagen: ergebnis ist eine von ${ERGEBNISSE.join(', ')}.`);
  const notiz = String(i.notiz ?? '').trim();
  if (notiz.length > 1000) return fehlschlag('grenze', 'Fehlgeschlagen: Die Notiz ist länger als 1.000 Zeichen — nichts gespeichert.');
  const n = i.naechster_schritt ? { text: kurz(i.naechster_schritt, 300), faellig: String(i.faellig ?? '') } : undefined;
  if (n && !/^\d{4}-\d{2}-\d{2}$/.test(n.faellig)) return fehlschlag('eingabe', 'Fehlgeschlagen: zum nächsten Schritt gehört faellig (YYYY-MM-DD).');
  const { innen } = await import('./innen');
  const r = await innen('/api/crm/followup', 'POST', { aktion: 'erledigen', id, ...(ergebnis ? { ergebnis } : {}), ...(notiz ? { notiz } : {}), ...(n ? { naechster: n } : {}) }, person!);
  if (r.status >= 400 || r.json.ok === false) return fehlschlag(klasseAusStatus(r.status), `Nicht erledigt: ${String(r.json.fehler ?? r.json.error ?? `abgelehnt (${r.status})`)}`);
  return erfolg(`Erledigt: Follow-up ${id}${ergebnis ? ` (${ergebnis})` : ''}${n ? ` · nächster Schritt ${n.faellig}` : ''}.`);
}

/** Bestand/Inbox nicht lesbar → ein Satz statt eines abgebrochenen Gesprächs. */
type Lauf = (input: Record<string, unknown>, origin: string, person?: string, kontext?: WerkzeugKontext) => Promise<WerkzeugRueckgabe>;
const sicher = (f: Lauf): Lauf => async (i, o, p, k) => {
  try { return await f(i, o, p, k); }
  catch (e) { console.error('[manni/kundengewinnung]', e instanceof Error ? e.message : e); return fehlschlag('voruebergehend', 'Fehlgeschlagen: gerade nicht lesbar — nichts geändert.'); }
};

export const KUNDENGEWINNUNG_WERKZEUGE: Record<string, { gruppe: string; lauf: Lauf }> = {
  [FUNDE_STAND]: { gruppe: GRUPPE, lauf: sicher(fundeStand) },
  [FUNDE_SUCHE]: { gruppe: GRUPPE, lauf: sicher(fundeSuche) },
  [ANTWORTEN_WOCHE]: { gruppe: GRUPPE, lauf: sicher(antwortenWoche) },
  [EINWAENDE_HAEUFIG]: { gruppe: GRUPPE, lauf: sicher(einwaendeHaeufig) },
  [LEAD_FIT]: { gruppe: GRUPPE, lauf: sicher(leadFit) },
  [FOLLOWUP_ERLEDIGEN]: { gruppe: GRUPPE, lauf: sicher(followupErledigen) },
};

export const KUNDENGEWINNUNG_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>) => Promise<Vorschau> }> = {
  [FUNDE_STAND]: { gruppe: GRUPPE, risiko: 'frei', vorschau: async () => ({ titel: 'Stand der Firmen-Suche lesen', nachher: '' }) },
  [FUNDE_SUCHE]: { gruppe: GRUPPE, risiko: 'freigabe', vorschau: async i => {
    const br = Array.isArray(i.branchen) ? i.branchen.map(x => kurz(x, 20)).join(', ') : kurz(i.branche, 20);
    const gb = Array.isArray(i.gebiete) ? i.gebiete.length : 0;
    return { titel: `Firmen suchen: ${br || '—'} in ${kurz(i.stadt, 40) || '—'}`, nachher: `${gb ? `${gb} Gebiete` : 'Gebiete aus der Vorlage der Stadt'}${i.jeAbend ? ` · ${kurz(i.jeAbend, 3)} je Lauf` : ''} — stellt die Suche der Homepage-Funde um und startet einen Lauf (OpenStreetMap + Prüfung der Websites, Texte über das KI-Tor). Die Funde landen im Freigabe-Stapel; angeschrieben wird niemand ohne Klick.` };
  } },
  [ANTWORTEN_WOCHE]: { gruppe: GRUPPE, risiko: 'frei', vorschau: async () => ({ titel: 'Antworten der Woche lesen', nachher: '' }) },
  [EINWAENDE_HAEUFIG]: { gruppe: GRUPPE, risiko: 'frei', vorschau: async () => ({ titel: 'Häufigste Einwände lesen', nachher: '' }) },
  [LEAD_FIT]: { gruppe: GRUPPE, risiko: 'frei', vorschau: async () => ({ titel: 'Fit eines Leads lesen', nachher: '' }) },
  [FOLLOWUP_ERLEDIGEN]: { gruppe: GRUPPE, risiko: 'frei', vorschau: async i => ({ titel: `Follow-up erledigen: ${kurz(i.followup, 60)}`, nachher: `erledigt${i.ergebnis ? ` (${kurz(i.ergebnis, 20)})` : ''}${i.naechster_schritt ? ` · nächster Schritt ${kurz(i.faellig, 10)}` : ''}` }) },
};

export const KUNDENGEWINNUNG_DEFS = [
  {
    name: FUNDE_STAND,
    description: 'Wie weit ist die Suche nach neuen Firmen (Homepage-Funde)? Liest: eingerichtet ja/nein, Stadt, Gebiete, Branchen, Funde je Abend, wie viele Funde im Stapel warten, übernommen, angeschrieben, verworfen sind, und den letzten Lauf (Gebiet, geholt, neu, vorbereitet) — nur Zahlen. Mit teil „zielliste“: die Zielliste des Prospectings (Kennung p-…, Firma, Branche, Region, Größe, Domain, Status, Score, ob schon in der Kartei) — nur Firmendaten, Namen als Daten; für zielliste_setzen/_aendern/_entfernen und prospect_uebernehmen. Nur lesen, nur Business.',
    input_schema: { type: 'object', properties: {
      teil: { type: 'string', enum: ['zielliste'], description: 'zielliste = die Zielliste des Prospectings statt des Funde-Stands' },
      seite: { type: 'integer', minimum: 1, maximum: 1000, description: 'Seite der Zielliste (je 100 Einträge)' },
    } },
  },
  {
    name: FUNDE_SUCHE,
    description: '„Such mir Firmen wie X in Y“: stellt die Suche der Homepage-Funde (OpenStreetMap) auf Branche(n), Stadt und Gebiete und startet einen Lauf — als Karte zum Ja. Nur Branchen gastro, handwerk, einzelhandel (ordne „Firmen wie X“ zu, sonst frag nach); Start-ups/Scale-ups/Unternehmer gehen nur über den Recherche-Import der Oberfläche. Ohne gebiete gilt die Vorlage der Stadt (z. B. Berlin, 12 Bezirke). Die Funde landen im Freigabe-Stapel, angeschrieben wird niemand ohne Klick. Vorher funde_stand lesen.',
    input_schema: {
      type: 'object',
      properties: {
        branchen: { type: 'array', items: { type: 'string', enum: [...OSM_BRANCHEN] }, minItems: 1, maxItems: 3, description: 'Branchen der Suche' },
        stadt: { type: 'string', maxLength: 60, description: 'Stadt, z. B. Berlin' },
        gebiete: { type: 'array', items: { type: 'string', maxLength: 60 }, maxItems: 30, description: 'Bezirke/Stadtteile, wie sie in OpenStreetMap heißen (optional; sonst die Vorlage der Stadt)' },
        jeAbend: { type: 'integer', minimum: 1, maximum: 50, description: 'Funde je Lauf (optional, Vorgabe bleibt)' },
      },
      required: ['branchen', 'stadt'],
    },
  },
  {
    name: ANTWORTEN_WOCHE,
    description: 'Antworten der Woche: eingehende Mails von Kontakten der Kartei (eigene Postfächer, Business) der letzten Tage, per Regel eingeordnet in Interesse · Einwand (mit Art) · später · Abmeldung · Abwesenheit · falscher Ansprechpartner · unklar — mit Kontakt-/Deal-Kennung und dem nächsten Schritt je Art. Der Mailtext wird nicht gezeigt (im Zweifel selbst in der Inbox lesen). Folgen NUR als Karte: Abmeldung → crm_vorschlag aktivitaet mit ergebnis sperre (Werbesperre, nur Klick), Interesse → crm_vorschlag deal_anlegen bzw. deal_aendern, später → crm_vorschlag followup. Nur lesen, nur Business.',
    input_schema: { type: 'object', properties: { tage: { type: 'integer', minimum: 1, maximum: 31, description: 'Zeitraum in Tagen (Vorgabe 7)' } } },
  },
  {
    name: EINWAENDE_HAEUFIG,
    description: 'Welche Einwände hören wir am häufigsten? Einwand-Bibliothek: Häufigkeit je Einwand-Art (Preis, Budget, Anbieter, später, intern, Unterlagen …) aus eingeordneten Antworten und Gesprächs-Auswertungen der letzten Monate — nur Kategorien und Zahlen, keine Wortlaute — plus Antwortvorschläge für die drei häufigsten (wie einwand_antwort, eigene Sätze des Haushalts zuerst). Mit zeitraum "woche" für „Welche Einwände kamen diese Woche?“ — dann je Einwand, welche Antwort bisher am besten wirkte (aus ausgewerteten Gesprächen; ohne Daten ehrlich „noch nicht erprobt“). Nur lesen, nur Business.',
    input_schema: { type: 'object', properties: { monate: { type: 'integer', minimum: 1, maximum: 24, description: 'Zeitraum in Monaten (Vorgabe 3)' }, zeitraum: { type: 'string', enum: ['woche'], description: 'Optional "woche": die Einwände dieser Woche (seit Montag) mit dem, was bisher am besten wirkte' } } },
  },
  {
    name: LEAD_FIT,
    description: 'Wie gut passt ein Lead zu uns? Fit A/B/C aus den Kernfragen der Qualifizierung (Bedarf, Entscheider/Zugang, Budget, Zeitpunkt, Passung) plus ICP-Stufe der Firma und Temperatur — mit Begründung und den offenen Fragen fürs nächste Gespräch. Liest nur, schreibt nichts.',
    input_schema: { type: 'object', properties: { lead: { type: 'string', maxLength: 120, description: 'Kennung des Leads (f-… Firma oder c-… Person) oder Name' } }, required: ['lead'] },
  },
  {
    name: FOLLOWUP_ERLEDIGEN,
    description: '„Das Follow-up … ist erledigt“: hält ein EIGENES Follow-up (du bist zuständig) als erledigt fest — wie der Haken in der Oberfläche (Aktivität am Kontakt, Kadenz rückt weiter). Optional ergebnis, notiz und ein nächster Schritt (naechster_schritt + faellig; an einem offenen Deal Pflicht, sonst lehnt die Deal-Regel ab). Fremde Follow-ups, nächste Schritte/Wiedervorlagen (v:…) und eingeschränkte Personen nicht. Absagen nur als Karte über crm_vorschlag art followup_absagen. Nur Business.',
    input_schema: { type: 'object', properties: {
      followup: { type: 'string', maxLength: 120, description: 'Kennung des Follow-ups (aus sales_lage bzw. der Akte)' },
      ergebnis: { type: 'string', enum: ['gespraech', 'termin', 'rueckruf', 'mailbox', 'nicht_erreicht', 'kein_bedarf'] },
      notiz: { type: 'string', maxLength: 1000 },
      naechster_schritt: { type: 'string', maxLength: 300 }, faellig: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
    }, required: ['followup'] },
  },
] as const;
