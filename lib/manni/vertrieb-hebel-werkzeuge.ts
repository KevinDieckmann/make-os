// ─── Manni: Vertriebs-Hebel (23.12., Manni führt den Vertrieb) — drei Werkzeuge, NUR Business, ohne Modell gerechnet ─────────────────────────
//   · `anruf_vorbereiten` (lesen): das Blatt für EINEN Anruf — letzter Kontakt, Deal mit Stufe, letzter Einwand (Art), Ziel, Eröffnung, zwei Fragen.
//   · `vertrieb_naechste_schritte` (vorschlag): die wertvollsten Handgriffe jetzt (Deal kurz vor Abschluss, Angebot ohne Antwort, heißer Lead ohne
//     nächsten Schritt, überfälliges Follow-up) — je Handgriff eine vorbereitete Karte im Freigabe-Stapel (nichts geht ohne Klick raus).
//   · `deal_gruende` (lesen): „Warum verlieren/gewinnen wir Deals?“ — nur gezählte Grund-Arten aus dem Feld `grund` der Deals, nie erfunden.
// An das Modell nur Kennungen, Zahlen, Tage, Arten und feste Vorlagen — Namen, Notizen, Firmen zeigt die Bühne. Keine Namen/Firmen/Beträge im Code.

import { brauchtFreigabe, erfolg, fehlschlag, klasseAusStatus, type WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';

export const ANRUF_VORBEREITEN = 'anruf_vorbereiten';
export const VERTRIEB_NAECHSTE_SCHRITTE = 'vertrieb_naechste_schritte';
export const DEAL_GRUENDE_WERKZEUG = 'deal_gruende';

type Kontext = { sicht?: 'privat' | 'business' | null; quelle?: 'gespraech' | 'lauf' };
const NUR_BUSINESS = 'Vertriebs-Hebel gibt es nur im Modus Business — oben umschalten (Manni wechselt nie selbst).';

const fehlerVon = (r: { status: number; fehler: string }) => fehlschlag(klasseAusStatus(r.status), r.fehler);

export async function anrufVorbereiten(input: Record<string, unknown>, _origin: string, person?: string, kontext?: Kontext): Promise<WerkzeugRueckgabe> {
  if (kontext?.sicht === 'privat') return fehlschlag('sperre', NUR_BUSINESS);
  try {
    const { anrufVorbereitungFuer } = await import('./vertrieb-hebel-server');
    const r = await anrufVorbereitungFuer(person, input.kontakt);
    if (!r.ok) return fehlerVon(r);
    const t = r.treffer;
    if (!t.ok) {
      if (t.grund === 'fehlt') return fehlschlag('eingabe', 'Bitte den Kontakt angeben (Kennung c-… oder Name).');
      if (t.grund === 'ausgenommen') return fehlschlag('sperre', 'Dieser Kontakt ist eingeschränkt (Art. 18) — keine Vorbereitung, nichts festhalten.');
      if (t.grund === 'keiner') return fehlschlag('nicht_gefunden', 'Keinen ansprechbaren Kontakt zu dieser Angabe gefunden (eingeschränkte Kontakte sind ausgeblendet).');
      return fehlschlag('eingabe', `Mehrere Kontakte passen (${t.ids!.length}): ${t.ids!.join(', ')} — frag kurz nach, welcher gemeint ist (Namen zeigt crm_suche), und rufe dann mit der Kennung erneut auf.`);
    }
    const e = r.ergebnis!;
    if (!e.ok) return fehlschlag(e.grund === 'ausgenommen' ? 'sperre' : 'nicht_gefunden', e.grund === 'ausgenommen' ? 'Eingeschränkter Kontakt (Art. 18) — keine Vorbereitung.' : 'Den Kontakt gibt es nicht mehr in der Markttraktion.');
    const [{ anrufVorbereitungZeilen }, { EINWAND_NAME }] = await Promise.all([import('@/lib/crm/anruf-vorbereitung'), import('@/lib/crm/einwaende')]);
    return erfolg([
      'ANRUF-VORBEREITUNG — per Regel aus der Markttraktion gerechnet, nichts gespeichert; nur Kennungen, Tage, Arten und Vorlagen. Name, Firma und Notizen zeigt die Bühne (ansicht_zeigen art kontakt).',
      ...anrufVorbereitungZeilen(e.v, a => EINWAND_NAME[a]),
      'Einwand im Gespräch? einwand_antwort mit dem Satz. Nach dem Anruf Ergebnis und nächsten Schritt festhalten (Power Hour „ergebnis“ bzw. crm_vorschlag).',
    ].join('\n'));
  } catch (err) {
    return fehlschlag('voruebergehend', `Anruf-Vorbereitung gerade nicht lesbar: ${err instanceof Error ? err.message.slice(0, 120) : 'Fehler'}`);
  }
}

export async function vertriebNaechsteSchritte(input: Record<string, unknown>, _origin: string, person?: string, kontext?: Kontext): Promise<WerkzeugRueckgabe> {
  if (kontext?.sicht === 'privat') return fehlschlag('sperre', NUR_BUSINESS);
  try {
    const { NAECHSTE_AKTION, AKTION_NAME } = await import('@/lib/crm/naechste-aktion');
    const n = typeof input.anzahl === 'number' && Number.isFinite(input.anzahl) ? Math.min(5, Math.max(1, Math.round(input.anzahl))) : NAECHSTE_AKTION.top;
    const karten = input.karten !== false;
    const { naechsteAktionenFuer, aktionKarteLegen } = await import('./vertrieb-hebel-server');
    const r = await naechsteAktionenFuer(person, n);
    if (!r.ok) return fehlerVon(r);
    if (!r.aktionen.length) return erfolg('NÄCHSTE SCHRITTE IM VERTRIEB — gerade nichts Dringendes: kein Deal kurz vor Abschluss ohne Schritt, kein Angebot ohne Antwort, kein heißer Lead ohne nächsten Schritt, kein überfälliges Follow-up. Vorschlag: Power Hour starten oder neue Leads qualifizieren.');
    const zeilen: string[] = [];
    let erste: string | undefined;
    for (const [i, a] of r.aktionen.entries()) {
      const kopf = `${i + 1}. ${AKTION_NAME[a.art]} (${a.punkte} Punkte) — ${a.grund}${a.kontaktId ? ` · Kontakt ${a.kontaktId}` : ''}`;
      if (!karten) { zeilen.push(`${kopf}\n   Karte: ${a.karte.werkzeug} (${String(a.karte.eingabe.art ?? 'Regel')}) — noch nicht gelegt`); continue; }
      const k = await aktionKarteLegen(person!, r.s, a, kontext?.quelle ?? 'gespraech');
      if (k.ok) erste ??= k.vorschlagId;
      zeilen.push(`${kopf}\n   ${k.ok ? `Karte ${k.vorschlagId}${k.schon ? ' (lag schon im Stapel)' : ''} wartet auf die Freigabe` : `keine Karte: ${k.grund}`}`);
    }
    const text = [
      `NÄCHSTE SCHRITTE IM VERTRIEB — die ${r.aktionen.length} wertvollsten Handgriffe jetzt (Rangfolge per Regel: Abschluss nah · Angebot wartet · heißer Lead · überfälliges Follow-up; je Kontakt einer). Nur Kennungen und Zahlen; Namen zeigt die Bühne.`,
      ...zeilen,
      karten ? 'Sag knapp, was vorbereitet ist — VORGESCHLAGEN, NICHT AUSGEFÜHRT. Nichts geht ohne Klick raus.' : 'Auf Wunsch die Karten legen: erneut mit karten: true.',
    ].join('\n');
    return erste ? brauchtFreigabe(text, erste) : erfolg(text);
  } catch (err) {
    return fehlschlag('voruebergehend', `Nächste Schritte gerade nicht rechenbar: ${err instanceof Error ? err.message.slice(0, 120) : 'Fehler'}`);
  }
}

export async function dealGruendeWerkzeug(input: Record<string, unknown>, _origin: string, person?: string, kontext?: Kontext): Promise<WerkzeugRueckgabe> {
  if (kontext?.sicht === 'privat') return fehlschlag('sperre', NUR_BUSINESS);
  try {
    const tage = typeof input.tage === 'number' && Number.isFinite(input.tage) ? input.tage : undefined;
    const nur = input.nur === 'gewonnen' || input.nur === 'verloren' ? input.nur : undefined;
    const { dealGruendeFuer } = await import('./vertrieb-hebel-server');
    const r = await dealGruendeFuer(person, tage);
    if (!r.ok) return fehlerVon(r);
    const { dealGruendeZeilen, GEWINNGRUENDE } = await import('@/lib/crm/deal-gruende');
    return erfolg([
      'DEAL-GRÜNDE — gezählt aus dem Feld „Grund“ der entschiedenen Deals (feste Werte, sonst „anderer Grund“; der Wortlaut bleibt in der Deal-Akte). Nenne NUR diese Zahlen, nichts schätzen.',
      ...dealGruendeZeilen(r.g, nur),
      `Fehlt der Grund oft: am Deal nachtragen (crm_vorschlag deal_aendern mit grund). Gewinngründe zur Wahl: ${GEWINNGRUENDE.join(', ')}.`,
    ].join('\n'));
  } catch (err) {
    return fehlschlag('voruebergehend', `Deal-Gründe gerade nicht lesbar: ${err instanceof Error ? err.message.slice(0, 120) : 'Fehler'}`);
  }
}

// ── Eintrag in Werkzeuge, Register und Schemas (per Spread in werkzeuge.ts · register.ts · werkzeug-defs.ts) ───────────────────

export const VERTRIEB_HEBEL_WERKZEUGE = {
  [ANRUF_VORBEREITEN]: { gruppe: 'markttraktion', lauf: (i: Record<string, unknown>, o: string, p?: string, k?: Kontext) => anrufVorbereiten(i, o, p, { sicht: k?.sicht ?? null }) },
  [VERTRIEB_NAECHSTE_SCHRITTE]: { gruppe: 'markttraktion', lauf: (i: Record<string, unknown>, o: string, p?: string, k?: Kontext) => vertriebNaechsteSchritte(i, o, p, { sicht: k?.sicht ?? null }) },
  [DEAL_GRUENDE_WERKZEUG]: { gruppe: 'markttraktion', lauf: (i: Record<string, unknown>, o: string, p?: string, k?: Kontext) => dealGruendeWerkzeug(i, o, p, { sicht: k?.sicht ?? null }) },
};

export const VERTRIEB_HEBEL_REGISTER = {
  [ANRUF_VORBEREITEN]: { gruppe: 'markttraktion', risiko: 'frei' as const, vorschau: async () => ({ titel: 'Anruf vorbereiten', nachher: 'Blatt für einen Kontakt' }) },
  [VERTRIEB_NAECHSTE_SCHRITTE]: { gruppe: 'markttraktion', risiko: 'frei' as const, vorschau: async () => ({ titel: 'Nächste Schritte im Vertrieb', nachher: 'Karten zur Freigabe' }) },
  [DEAL_GRUENDE_WERKZEUG]: { gruppe: 'markttraktion', risiko: 'frei' as const, vorschau: async () => ({ titel: 'Deal-Gründe lesen', nachher: 'gezählte Gründe' }) },
};

export const VERTRIEB_HEBEL_WERKZEUG_DEFS = [
  {
    name: ANRUF_VORBEREITEN,
    description: 'Bereitet EINEN Anruf mit einem Kontakt vor (nur Business, per Regel, nichts gespeichert): letzter Kontakt (Art + Tag), offener Deal mit Stufe und nächstem Schritt, zuletzt erkannter Einwand (nur die Art), Ziel des Anrufs, eine Eröffnung und zwei Fragen (Sie-Form, aus den offenen Qualifizierungsfragen). Nutze das bei „Bereite mich auf den Anruf mit … vor“, „Was sage ich gleich bei …?“, „Gesprächsvorbereitung für den nächsten Anruf“ — auch zur aktuellen Karte der Power Hour. Kontakt als Kennung (c-…) oder Name; mehrdeutig → Rückfrage. Eingeschränkte Kontakte (Art. 18) bekommen keine Vorbereitung. Nur lesen.',
    input_schema: {
      type: 'object',
      properties: { kontakt: { type: 'string', maxLength: 160, description: 'Kennung c-… oder Name des Kontakts' } },
      required: ['kontakt'], additionalProperties: false,
    },
  },
  {
    name: VERTRIEB_NAECHSTE_SCHRITTE,
    description: 'Die wertvollsten nächsten Handgriffe im Vertrieb JETZT (nur Business, Rangfolge per Regel aus dem Bestand): Deals kurz vor Abschluss ohne geplanten Schritt, Angebote ohne Antwort seit einigen Tagen, heiße Leads ohne nächsten Schritt, überfällige Follow-ups — je Kontakt einer, mit Grund in Zahlen. Legt je Handgriff eine vorbereitete Karte in den Freigabe-Stapel (Anruf-Follow-up, Anruf-Leitfaden, Nachfass-Mail als Text zum Kopieren bzw. Follow-up-Regel am Angebot) — nichts wird ohne Klick gesendet. Nutze das bei „Was soll ich als Nächstes im Vertrieb tun?“, „Was bringt jetzt am meisten?“, „Womit fange ich heute im Sales an?“. Mit karten: false nur die Liste.',
    input_schema: {
      type: 'object',
      properties: {
        anzahl: { type: 'integer', minimum: 1, maximum: 5, description: 'Optional: so viele Handgriffe (Vorgabe 3)' },
        karten: { type: 'boolean', description: 'Optional: false = nur die Liste, keine Karten (Vorgabe true)' },
      },
      required: [], additionalProperties: false,
    },
  },
  {
    name: DEAL_GRUENDE_WERKZEUG,
    description: 'Warum verlieren bzw. gewinnen wir Deals? (nur Business): zählt die Gründe der entschiedenen Deals im Zeitraum (Vorgabe 365 Tage) — feste Grund-Arten mit Anzahl und Wert, Deals ohne Grund eigens gezählt. Nutze das bei „Warum verlieren wir Deals?“, „Woran scheitern unsere Angebote?“, „Warum gewinnen wir?“. Nennt nur gezählte Zahlen — nie schätzen. Nur lesen.',
    input_schema: {
      type: 'object',
      properties: {
        tage: { type: 'integer', minimum: 1, maximum: 1095, description: 'Optional: Zeitraum in Tagen (Vorgabe 365)' },
        nur: { type: 'string', enum: ['gewonnen', 'verloren'], description: 'Optional: nur eine Seite' },
      },
      required: [], additionalProperties: false,
    },
  },
];
