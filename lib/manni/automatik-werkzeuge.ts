// ─── Manni: Automatik-Lage, Deals in Gefahr, Prognose (22.12.) — nur Server, nur lesen ───────────────────────────────────────────
// Drei freie Lese-Werkzeuge für den Vertrieb (Gruppe `markttraktion` → nur Modus Business, KI-Kategorie „crm“):
//   `automatik_lage`  Was läuft im Vertrieb von selbst? Schalter (Follow-up-Automatik, Mail-Reihen, Kalt-Mail auf eigenes Risiko), Werkstatt-Prozesse
//                     im Probelauf/aktiv (Stand, Läufe, letzter Start), eigene Follow-up-Regeln und vorab freigegebene Reihen (Anzahl je Zustand, nächster
//                     Stichtag). Kopfzeile nur Zahlen und Kennungen; Prozess-Titel (eigener Text der Instanz, aber frei eingegeben) stehen gekapselt.
//                     Dazu die übernehmbaren Vorlagen V01–V18 (Code-Texte) für `prozess_aus_vorlage` (aktion_vorbereiten).
//   `deals_in_gefahr` Deal-Gesundheit 0–100 (lib/crm/deal-gesundheit.ts) über die Kartei in der Sicht der Person (`crmSicht`: Art. 18 fehlt, Titel gekapselt).
//   `prognose`        Gewichtete Pipeline des Monats/Quartals gegen das Vertriebsziel (lib/crm/prognose.ts) mit Lücke und 1–3 Hebeln.
// Rechte wie die anderen Vertriebs-Leser: Person Pflicht, Haushalt des Inhabers, Sicht Privat → abgelehnt. Gelesen wird nur; nichts schreibt.

import type { Risiko, Vorschau } from '@/lib/manni/register';
import type { WerkzeugKontext } from '@/lib/manni/werkzeuge';
import { erfolg, fehlschlag, type WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import { fremd } from '@/lib/anthropic';
import { localDay } from '@/lib/zeit';

export const AUTOMATIK_LAGE = 'automatik_lage';
export const DEALS_IN_GEFAHR = 'deals_in_gefahr';
export const PROGNOSE = 'prognose';
const GRUPPE = 'markttraktion';

const KEINE_PERSON = 'Keine Person — diese Lage liest Manni nur für eine angemeldete Person.';
const NUR_HAUSHALT = 'Nur im Haushalt des Inhabers.';
export const AUTOMATIK_NUR_BUSINESS = 'Das gehört zum Vertrieb (Business) — im Modus Privat gibt es das nicht. Wechsle oben auf Business, dann geht es.';

const eur = (n: number) => `${(Math.round(n * 100) / 100).toLocaleString('de-DE', { maximumFractionDigits: 2 })} €`;

async function tor(person: string | undefined, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe | null> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  if ((kontext?.sicht ?? kontext?.bereich) === 'privat') return fehlschlag('rechte', AUTOMATIK_NUR_BUSINESS); // wie kundengewinnung-werkzeuge.ts
  const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
  if (!(await personImHaushaltDesInhabers(person).catch(() => false))) return fehlschlag('rechte', NUR_HAUSHALT);
  return null;
}

// ── automatik_lage ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────

type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
const ROUTEN = {
  '/api/prozesse/laeufe': () => import('@/app/api/prozesse/laeufe/route'),
  '/api/prozesse/werkstatt': () => import('@/app/api/prozesse/werkstatt/route'),
} as const;
/** Lesen wie ein Klick der Person (dieselben Rechte wie die Werkstatt: Modul Prozesse, verborgene Privat-Mandate, Konto „nur Business“). */
async function lies(route: keyof typeof ROUTEN, person: string, abfrage = ''): Promise<{ status: number; json: Record<string, unknown> }> {
  const handler = (await ROUTEN[route]()).GET as Handler | undefined;
  if (typeof handler !== 'function') return { status: 405, json: {} };
  const res = await handler(new Request(`http://intern${route}${abfrage ? `?${abfrage}` : ''}`, { headers: { 'x-make-user': person } }), { params: Promise.resolve({}) });
  let json: Record<string, unknown> = {};
  try { json = await res.json() as Record<string, unknown>; } catch { /* leer */ }
  return { status: res.status, json };
}

/** Höchstens so viele laufende Prozesse bekommen ihren letzten Start nachgelesen (je einer ein Aufruf) — der Rest wird gezählt. */
export const AUTOMATIK_PROZESSE_MAX = 12;

export interface ProzessKurzLage { id: string; titel: string; status: string; version: number | null; offen: number; fehler: number; scharf: boolean; letzterStart?: string; pause?: boolean }
export interface AutomatikLage {
  schalter: { followup: boolean; reihen: boolean; kaltRisiko: boolean };
  prozesse: ProzessKurzLage[]; prozesseWeitere: number; prozesseLesbar: boolean;
  regeln: { jeZustand: Record<string, number>; automatisch: number; naechster?: string };
  reihen: { aktiv: number; automatisch: number; zurueck: number; kalt: number; mails: Record<string, number>; naechsterVersuch?: string };
}

/** Rein (getestet): die Textform — Kopf nur Zahlen/Kennungen, Titel im gekapselten Block. */
export function automatikText(l: AutomatikLage, vorlagen: readonly { nr: string; titel: string }[]): { kopf: string; block: string } {
  const an = (b: boolean) => (b ? 'AN' : 'AUS');
  const zust = (o: Record<string, number>) => Object.entries(o).filter(([, n]) => n > 0).map(([k, n]) => `${k} ${n}`).join(' · ') || 'keine';
  const kopf = [
    `AUTOMATIK IM VERTRIEB (${localDay()})`,
    `Schalter: Follow-up-Automatik ${an(l.schalter.followup)} · Automatische Mail-Reihen ${an(l.schalter.reihen)} · Kalt-Mail auf eigenes Risiko ${an(l.schalter.kaltRisiko)}`,
    `Eigene Follow-up-Regeln: ${zust(l.regeln.jeZustand)} · davon automatisch ${l.regeln.automatisch}${l.regeln.naechster ? ` · nächster Stichtag ${l.regeln.naechster}` : ''}`,
    `Vorab freigegebene Mail-Reihen: ${l.reihen.aktiv} aktiv (automatisch ${l.reihen.automatisch}, kalt ${l.reihen.kalt}) · ${l.reihen.zurueck} zurückgenommen · Mails: ${zust(l.reihen.mails)}${l.reihen.naechsterVersuch ? ` · nächster Versand frühestens ${l.reihen.naechsterVersuch.slice(0, 16).replace('T', ' ')}` : ''}`,
    l.prozesseLesbar ? `Prozesse aktiv/Probelauf: ${l.prozesse.length + l.prozesseWeitere}${l.prozesse.some(p => p.fehler) ? ` · mit Fehlern ${l.prozesse.filter(p => p.fehler).length}` : ''}` : 'Prozesse: für dieses Konto nicht lesbar',
  ].join('\n');
  const zeilen = l.prozesse.map(p => `- ${p.titel.slice(0, 80)} [${p.id}] — ${p.status}${p.version !== null ? ` v${p.version}` : ''}${p.scharf ? ' · scharf' : ' · nicht scharf'} · offen ${p.offen}${p.fehler ? ` · FEHLER ${p.fehler}` : ''}${p.pause ? ' · pausiert' : ''} · letzter Start ${p.letzterStart ? p.letzterStart.slice(0, 16).replace('T', ' ') : '—'}`);
  const block = [
    zeilen.length ? `Prozesse:\n${zeilen.join('\n')}${l.prozesseWeitere ? `\n… und ${l.prozesseWeitere} weitere (Prozesse › Landkarte)` : ''}` : 'Prozesse: keiner aktiv oder im Probelauf.',
    `Übernehmbare Vorlagen (aktion_vorbereiten mit prozess_aus_vorlage, vorlage = Nummer oder Name — legt einen Probelauf an, scharf schaltet nur die Person in der Werkstatt):\n${vorlagen.map(v => `${v.nr} ${v.titel}`).join(' · ')}`,
  ].join('\n\n');
  return { kopf, block };
}

async function automatikLage(_input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const nein = await tor(person, kontext);
  if (nein) return nein;
  const p = person!;
  try {
    const [{ schalterLesen, regelnLageFuer }, motor, { KUNDENGEWINNUNG_VORLAGEN }] = await Promise.all([
      import('@/lib/crm/followup-regel-server'), import('@/lib/crm/kampagnen-motor'), import('@/lib/prozesse/kundengewinnung/bibliothek'),
    ]);
    const [fu, regeln, post, risiko, w, l] = await Promise.all([
      schalterLesen().then(s => s.an, () => false),
      regelnLageFuer(p, { nurAktiv: false }),
      motor.ladePost(),
      motor.eigenesRisiko(),
      lies('/api/prozesse/werkstatt', p).catch(() => ({ status: 500, json: {} })),
      lies('/api/prozesse/laeufe', p).catch(() => ({ status: 500, json: {} })),
    ]);
    // Follow-up-Regeln: Anzahl je Zustand, nächster Stichtag einer wartenden Stufe einer laufenden Regel.
    const jeZustand: Record<string, number> = {};
    for (const r of regeln) jeZustand[r.zustand] = (jeZustand[r.zustand] ?? 0) + 1;
    const naechster = regeln.filter(r => r.zustand === 'aktiv').flatMap(r => r.stufen.filter(s => s.zustand === 'wartet').map(s => s.faellig)).sort()[0];
    // Reihen: vorab freigegebene, ihre Mails je Status (nur Zahlen).
    const reihen = Object.entries(post.reihen ?? {});
    const aktiv = reihen.filter(([, r]) => !r.zurueck);
    const kampagnen = new Set(aktiv.map(([id]) => id));
    const mails: Record<string, number> = {};
    let naechsterVersuch: string | undefined;
    for (const e of post.eintraege) {
      if (!kampagnen.has(e.kampagneId)) continue;
      mails[e.status] = (mails[e.status] ?? 0) + 1;
      if (e.status === 'freigegeben' && e.naechsterVersuch && (!naechsterVersuch || e.naechsterVersuch < naechsterVersuch)) naechsterVersuch = e.naechsterVersuch;
    }
    // Prozesse: nur Werkstatt-Prozesse im Probelauf bzw. aktiv; letzter Start je Prozess über die Läufe-Route (dieselbe Sicht).
    const lesbar = w.status < 400;
    const lj = l.json as Record<string, unknown>, wj = w.json as Record<string, unknown>;
    const zahlen = (l.status < 400 && lj.prozesse && typeof lj.prozesse === 'object' ? lj.prozesse : {}) as Record<string, { offen?: number; fehler?: number; scharf?: boolean; pause?: string }>;
    const laufend = (lesbar && Array.isArray(wj.prozesse) ? wj.prozesse as Record<string, unknown>[] : [])
      .filter(x => x.quelle === 'werkstatt' && (x.status === 'aktiv' || x.status === 'probelauf') && typeof x.id === 'string' && typeof x.titel === 'string');
    const prozesse: ProzessKurzLage[] = await Promise.all(laufend.slice(0, AUTOMATIK_PROZESSE_MAX).map(async x => {
      const id = String(x.id);
      const z = zahlen[id] ?? {};
      const r = await lies('/api/prozesse/laeufe', p, `prozess=${encodeURIComponent(id)}`).catch(() => ({ status: 500, json: {} as Record<string, unknown> }));
      const starts = (r.status < 400 && Array.isArray(r.json.laeufe) ? r.json.laeufe as { start?: unknown }[] : []).map(y => y.start).filter((s): s is string => typeof s === 'string').sort();
      return { id, titel: String(x.titel), status: String(x.status), version: typeof x.version === 'number' ? x.version : null, offen: z.offen ?? 0, fehler: z.fehler ?? 0, scharf: !!z.scharf, ...(starts.length ? { letzterStart: starts.at(-1) } : {}), ...(z.pause ? { pause: true } : {}) };
    }));
    const lage: AutomatikLage = {
      schalter: { followup: fu, reihen: !!post.einstellungen.reihenAutomatik, kaltRisiko: !!risiko },
      prozesse, prozesseWeitere: Math.max(0, laufend.length - AUTOMATIK_PROZESSE_MAX), prozesseLesbar: lesbar,
      regeln: { jeZustand, automatisch: regeln.filter(r => r.zustand === 'aktiv' && r.automatik).length, ...(naechster ? { naechster } : {}) },
      reihen: { aktiv: aktiv.length, automatisch: aktiv.filter(([, r]) => r.automatik).length, zurueck: reihen.length - aktiv.length, kalt: aktiv.filter(([, r]) => !!r.kalt).length, mails, ...(naechsterVersuch ? { naechsterVersuch } : {}) },
    };
    const t = automatikText(lage, KUNDENGEWINNUNG_VORLAGEN.map(v => ({ nr: v.nr, titel: v.titel })));
    return erfolg(`${t.kopf}\n${fremd('prozesse', t.block)}`);
  } catch (e) {
    return fehlschlag('voruebergehend', `Automatik-Lage gerade nicht lesbar: ${e instanceof Error ? e.message.slice(0, 120) : 'Fehler'}`);
  }
}

// ── deals_in_gefahr ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

async function dealsInGefahrLauf(input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const nein = await tor(person, kontext);
  if (nein) return nein;
  const [{ crmSicht, crmAntwort, ausgeblendetText }, { dealsInGefahr }] = await Promise.all([import('@/lib/manni/crm-sicht'), import('@/lib/crm/deal-gesundheit')]);
  const s = await crmSicht(person);
  if (!s) return fehlschlag('rechte', NUR_HAUSHALT);
  const alle = input.alle === true;
  const liste = dealsInGefahr({ chancen: s.crm.chancen, kontakte: s.kontakte, angebote: s.crm.angebote ?? [], heute: s.heute, mitGruenen: alle });
  const rot = liste.filter(d => d.ampel === 'rot').length, gelb = liste.filter(d => d.ampel === 'gelb').length;
  const kopf = `DEALS IN GEFAHR ${s.heute} · rot ${rot} · gelb ${gelb}${alle ? ` · alle offenen ${liste.length}` : ''} · Wert 0–100 aus Regeln (still, Schritt, Antwort, Kontakte, Angebot, Stufe, Abschlussdatum)${ausgeblendetText(s.eingeschraenkt.size)}`;
  if (!liste.length) return erfolg(`${kopf}\nKein offener Deal in Gefahr.`);
  const titel = new Map(s.crm.chancen.map(c => [c.id, c.titel]));
  const koerper = liste.map(d => `- ${d.id} ${titel.get(d.id) ?? ''} · ${d.wert}/100 ${d.ampel}\n   Gründe: ${d.gruende.join('; ') || '—'}\n   Nächste Schritte: ${d.schritte.join('; ') || '—'}`).join('\n');
  // A3 (22.12.): das Bild trägt nur Kennung, Wert, Ampel und den schwersten Grund als Schlüssel (lib/manni/antwort-bild.ts) — nie den Titel.
  const { ampelBild } = await import('@/lib/manni/antwort-bild');
  const bild = ampelBild(liste);
  return erfolg(crmAntwort(kopf, koerper, input.teil, t => `deals_in_gefahr mit teil: ${t}`), bild ? { bild } : undefined);
}

// ── prognose ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

async function prognoseLauf(input: Record<string, unknown>, _origin: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  const nein = await tor(person, kontext);
  if (nein) return nein;
  if (input.zeitraum !== undefined && input.zeitraum !== 'monat' && input.zeitraum !== 'quartal') return fehlschlag('eingabe', 'zeitraum ist „monat“ oder „quartal“.');
  const [{ crmSicht, crmAntwort }, { prognoseZeitraum, prognoseSatz, pipelineBedarf, bedarfSatz }] = await Promise.all([import('@/lib/manni/crm-sicht'), import('@/lib/crm/prognose')]);
  const s = await crmSicht(person);
  if (!s) return fehlschlag('rechte', NUR_HAUSHALT);
  const art = input.zeitraum === 'quartal' ? 'quartal' : 'monat';
  const pr = prognoseZeitraum(s.crm.chancen, s.heute, { art, eigene: s.crm.wahrscheinlichkeiten, zielMonat: s.crm.wertelisten?.ziele?.umsatzNeuMonat ?? null });
  const kopf = [
    `PROGNOSE ${pr.name} (${pr.von} bis ${pr.bis})`,
    prognoseSatz(pr, eur),
    `Gewonnen ${pr.gewonnenAnzahl} Deals · offen mit Abschluss im Zeitraum ${pr.offenAnzahl} Deals (${eur(pr.offen)}, gewichtet ${eur(pr.gewichtet)}) · Quelle: Deals der Markttraktion, Wahrscheinlichkeit je Stufe, Ziel = Vertriebsziel „Umsatz neu je Monat“${art === 'quartal' ? ' × 3' : ''}`,
    pr.hebel.length ? `Hebel:\n${pr.hebel.map((h, n) => `${n + 1}. ${h.satz} (${eur(h.wert)}${h.deals.length ? `; Deals ${h.deals.join(', ')}` : ''})`).join('\n')}` : 'Hebel: keine nötig.',
    // 23.12.: „Reicht die Pipeline?“ / „Wie viele Termine brauche ich?“ — Bedarf nur aus den eigenen Daten, sonst ehrlich „nicht rechenbar“.
    bedarfSatz(pipelineBedarf(pr, s.crm.chancen, s.kontakte, s.heute, { gespraecheWoche: s.crm.wertelisten?.ziele?.gespraecheWoche ?? null }), eur),
  ].join('\n');
  // Titel der Hebel-Deals nur gekapselt.
  const ids = Array.from(new Set(pr.hebel.flatMap(h => h.deals)));
  // A3 (22.12.): Balken gegen Ziel — nur Zahlen und der Zeitraum.
  const { zielBild } = await import('@/lib/manni/antwort-bild');
  const bild = zielBild(pr);
  const daten = bild ? { bild } : undefined;
  if (!ids.length) return erfolg(kopf, daten);
  const titel = new Map(s.crm.chancen.map(c => [c.id, `${c.titel} · ${c.stufe}${c.erwartetAm ? ` · erwartet ${c.erwartetAm}` : ''}`]));
  return erfolg(crmAntwort(kopf, ids.map(id => `- ${id} ${titel.get(id) ?? ''}`).join('\n'), input.teil, t => `prognose mit teil: ${t}`), daten);
}

// ── Verdrahtung (Spread in werkzeuge.ts, register.ts, werkzeug-defs.ts) ─────────────────────────────────────────────────────────────

type Lauf = (input: Record<string, unknown>, origin: string, person?: string, kontext?: WerkzeugKontext) => Promise<WerkzeugRueckgabe>;
export const AUTOMATIK_WERKZEUGE: Record<string, { gruppe: string; lauf: Lauf }> = {
  [AUTOMATIK_LAGE]: { gruppe: GRUPPE, lauf: automatikLage },
  [DEALS_IN_GEFAHR]: { gruppe: GRUPPE, lauf: dealsInGefahrLauf },
  [PROGNOSE]: { gruppe: GRUPPE, lauf: prognoseLauf },
};

export const AUTOMATIK_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>) => Promise<Vorschau> }> = {
  [AUTOMATIK_LAGE]: { gruppe: GRUPPE, risiko: 'frei', vorschau: async () => ({ titel: 'Automatik im Vertrieb lesen', nachher: '' }) },
  [DEALS_IN_GEFAHR]: { gruppe: GRUPPE, risiko: 'frei', vorschau: async () => ({ titel: 'Deals in Gefahr lesen', nachher: '' }) },
  [PROGNOSE]: { gruppe: GRUPPE, risiko: 'frei', vorschau: async i => ({ titel: 'Prognose lesen', nachher: i.zeitraum === 'quartal' ? 'Quartal' : 'Monat' }) },
};

export const AUTOMATIK_WERKZEUG_DEFS = [
  {
    name: AUTOMATIK_LAGE,
    description: 'Was läuft im Vertrieb automatisch? Liest die Schalter (Follow-up-Automatik, automatische Mail-Reihen, Kalt-Mail auf eigenes Risiko), die Werkstatt-Prozesse im Probelauf bzw. aktiv (Stand, offene Läufe, letzter Start), die eigenen Follow-up-Regeln und die vorab freigegebenen Mail-Reihen (Anzahl je Zustand, nächster Stichtag) und die Prozess-Vorlagen V01–V18, die sich übernehmen lassen (aktion_vorbereiten mit prozess_aus_vorlage). Nur Zahlen und Kennungen, Titel gekapselt. Nur lesen, nur Business.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: DEALS_IN_GEFAHR,
    description: 'Welche Deals sind in Gefahr? Je offenem Deal ein Wert 0–100 mit Ampel, 1–3 Gründen (keine Aktivität seit X Tagen je Stufe, kein oder überfälliger nächster Schritt, Kunde antwortet nicht, nur ein Kontakt, Angebot ohne Reaktion, Stufe zu lange, Abschlussdatum vorbei) und 1–3 nächsten Schritten — reine Regeln, schlechteste zuerst. Vorgabe: nur gelb und rot; alle=true zeigt alle offenen. Nur lesen, nur Business.',
    input_schema: {
      type: 'object',
      properties: {
        alle: { type: 'boolean', description: 'true: auch gesunde (grüne) Deals' },
        teil: { type: 'integer', minimum: 1, maximum: 50, description: 'Teil einer langen Antwort' },
      },
    },
  },
  {
    name: PROGNOSE,
    description: 'Schaffen wir den Monat (bzw. das Quartal)? Rechnet die gewichtete Pipeline des Zeitraums (offene Deals mit erwartetem Abschluss im Zeitraum × Wahrscheinlichkeit der Stufe) plus schon Gewonnenes gegen das Vertriebsziel „Umsatz neu je Monat“ (Quartal × 3), nennt die Lücke und 1–3 Hebel (Deals in Angebot/Abschluss abschließen, verstrichene Abschlussdaten neu einschätzen, späte Deals vorziehen, fehlende Abschlussdaten setzen, NEUE Pipeline: nötige Deals aus Ø-Deal × Win Rate) und den Bedarf an Gesprächen/Terminen und Anrufen je restliche Woche gegen das Wochenziel — gerechnet nur aus den eigenen Daten; fehlt Ziel oder Datengrundlage, sagt die Antwort „nicht rechenbar“ (nenne dann keine geschätzte Zahl). Nutze das auch bei „Reicht die Pipeline für unser Umsatzziel?“ und „Wie viele Termine brauche ich diese Woche fürs Ziel?“. Nur lesen, nur Business.',
    input_schema: {
      type: 'object',
      properties: {
        zeitraum: { type: 'string', enum: ['monat', 'quartal'], description: 'Vorgabe monat (der laufende Kalendermonat)' },
        teil: { type: 'integer', minimum: 1, maximum: 50, description: 'Teil einer langen Antwort' },
      },
    },
  },
] as const;
