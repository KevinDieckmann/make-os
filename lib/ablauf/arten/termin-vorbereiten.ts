// ─── Ablauf-Art „Termine vorbereiten“ (18.12., Vision Control, Paket A5a) — Bereich Business ───────────────────────────────────────────────
// Die nächsten Business-Termine der Person, die an einem Kontakt, einer Firma, einem Deal oder Mandat hängen, nacheinander vorbereiten:
//   starten      liest die eigenen Termine der nächsten Tage über dieselbe Sicht wie `termine_lesen` (`termineFuerManni` + Kalender des Bereichs —
//                „Belegt“ und Termine anderer fallen weg) und friert NUR Schlüssel, Tag, Uhrzeit und Bezugs-Kennungen ein — nie Titel, Ort oder Gäste.
//                Mit `termin` (Kennung aus `termine_lesen`; 19.12., „Bereite den Termin mit … vor“ — lib/manni/befehle-gegenstand.ts) nur DIESER
//                eine Termin — er muss unter denselben eigenen Business-Terminen mit Bezug stehen, sonst startet nichts (409).
//   ergebnis     legt die Aufgabe „Termin vorbereiten: <Tag> <Uhrzeit>“ mit dem Bezug des Termins an (POST /api/tasks/create im Namen der Person — die
//                Route legt eine gleichnamige offene Aufgabe nicht doppelt an). Interner Handgriff: im eigenen Gespräch direkt, nach fremdem Text nur
//                als Karte (`ablauf_weiter`). Die Vorbereitung selbst liest Manni über die Lese-Werkzeuge des Bezugs (kontakt_akte, firma_akte,
//                pipeline) — ab dann wird jeder weitere Schritt zur Karte (gewollt).
//   ueberspringen · abschliessen (zählt, schreibt nichts).
// Den Termin selbst ändert dieser Ablauf nie (verschieben/absagen nur über termin_vorbereiten als Karte).

import type { Ablauf, AblaufAnfang, AblaufArt, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufSchritt, AblaufStart, AblaufZug } from '../typen';

export const TERMIN_VORBEREITEN_ART = 'termin-vorbereiten';
export const TV = { tage: 7, max: 10, abschluss: 'abschluss' } as const;
const KENNUNG = /^[A-Za-z0-9_.:-]{1,80}$/;

export interface TvTermin { schluessel: string; tag: string; uhr: string; kontaktId?: string; firmaId?: string; dealId?: string; mandatId?: string; aufgabe?: string }
export interface TvDaten { von: string; termine: TvTermin[] }
type TerminRoh = { id: string; start: string; ganztags?: boolean; kalender: string; maskiert?: true; bezug?: Partial<Record<string, string>> };

const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });

export function tvDaten(a: Pick<Ablauf, 'daten'>): TvDaten {
  const d = a.daten as Partial<TvDaten>;
  return { von: typeof d.von === 'string' ? d.von : '', termine: Array.isArray(d.termine) ? (d.termine as TvTermin[]).filter(t => t && typeof t.schluessel === 'string') : [] };
}

/** Rein (getestet): welche Termine der Ablauf einfriert — eigene, nicht ganztägig, ab jetzt, mit Bezug; nur Kennungen. */
export function tvTermineAus(liste: readonly TerminRoh[], jetztWand: string, max: number = TV.max): TvTermin[] {
  return liste.filter(t => !t.maskiert && !t.ganztags && t.start >= jetztWand)
    .map(t => {
      const b = t.bezug ?? {};
      const k = (f: string) => (typeof b[f] === 'string' && KENNUNG.test(b[f]!) ? { [f]: b[f] } : {});
      return { schluessel: t.id, tag: t.start.slice(0, 10), uhr: t.start.slice(11, 16), ...k('kontaktId'), ...k('firmaId'), ...k('dealId'), ...k('mandatId') } as TvTermin;
    })
    .filter(t => t.kontaktId || t.firmaId || t.dealId || t.mandatId)
    .sort((a, b) => `${a.tag}${a.uhr}`.localeCompare(`${b.tag}${b.uhr}`)).slice(0, max);
}

const bezugText = (t: TvTermin) => [t.kontaktId && `kontakt=${t.kontaktId}`, t.firmaId && `firma=${t.firmaId}`, t.dealId && `deal=${t.dealId}`, t.mandatId && `mandat=${t.mandatId}`].filter(Boolean).join(' ');
export const tvAufgabenTitel = (t: Pick<TvTermin, 'tag' | 'uhr'>) => `Termin vorbereiten: ${t.tag} ${t.uhr}`;

/** Längste Kennung eines Termins (wie `termin_vorbereiten`, lib/manni/termin-werkzeug.ts). */
export const TV_TERMIN_KENNUNG_MAX = 300;

/**
 * Die Termine, die dieser Ablauf vorbereiten kann — ALLE der nächsten `TV.tage` Tage (ungekürzt): eigene, im Business-Kalender, nicht „Belegt“,
 * nicht ganztägig, ab heute, mit Bezug. EINE Stelle für den Start und für „Bereite den Termin mit … vor“ (lib/manni/befehle-gegenstand-server.ts) —
 * was sich per Satz finden lässt, ist genau das, was der Ablauf auch starten würde. Kein Konto im Business des Haushalts → `null`.
 */
export async function tvKandidaten(person: string, heute: string): Promise<TvTermin[] | null> {
  const { kontoSicht } = await import('@/lib/zugang/konto-sicht-server');
  const k = await kontoSicht(person).catch(() => null);
  if (!k?.imHaushalt || k.operativ || !k.business) return null;
  const [{ termineFuerManni }, { spaceVonKalender }, { tagePlus }] = await Promise.all([import('@/lib/kalender/manni-sicht-server'), import('@/lib/kalender/space'), import('@/lib/zeit')]);
  const r = await termineFuerManni(person, heute, tagePlus(heute, TV.tage));
  const einst = r.einstellungen;
  const eigene = (r.termine as unknown as TerminRoh[]).filter(t => (einst ? spaceVonKalender(einst, t.kalender) : 'privat') === 'business');
  // Ab heute (Berliner Tag) — ein heute schon vergangener Termin lässt sich überspringen.
  return tvTermineAus(eigene, `${heute}T00:00:00`, Number.POSITIVE_INFINITY);
}

async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
  // 19.12.: optional EIN Termin (Kennung) — nie ein Name, nie ein Titel; die Kennung löst der Server auf (Satz) bzw. kommt aus `termine_lesen`.
  const wunsch = start.eingabe.termin;
  if (wunsch !== undefined && wunsch !== null && (typeof wunsch !== 'string' || !wunsch.trim() || wunsch.length > TV_TERMIN_KENNUNG_MAX)) return nein(400, 'termin ist die Kennung eines Termins (aus termine_lesen).');
  const alle = await tvKandidaten(start.person, start.heute);
  if (!alle) return nein(403, 'Termine vorbereiten gibt es nur im Business des Haushalts.');
  const einer = typeof wunsch === 'string' ? wunsch.trim() : '';
  const termine = einer ? alle.filter(t => t.schluessel === einer) : alle.slice(0, TV.max);
  // Ein Satz für „gibt es nicht“, „gehört nicht dir“, „anderer Bereich“ und „ohne Bezug“ — kein Hinweis, ob es den Termin woanders gibt.
  if (einer && !termine.length) return nein(409, `Diesen Termin gibt es in den nächsten ${TV.tage} Tagen nicht als eigenen Business-Termin mit Bezug zu Kontakt, Firma, Deal oder Mandat — nichts gestartet.`);
  if (!termine.length) return nein(409, `In den nächsten ${TV.tage} Tagen hängt kein Business-Termin an einem Kontakt, einer Firma, einem Deal oder Mandat — nichts gestartet. Verknüpfen geht im Kalender (Termin öffnen › Bezug).`);
  const daten: TvDaten = { von: start.heute, termine };
  return {
    ok: true, titel: `Termine vorbereiten · ${termine.length}`,
    schritte: [...termine.map((t, i) => ({ id: `t${i + 1}`, titel: `Termin ${i + 1}`, zusatz: `${t.tag} ${t.uhr}`, ziel: { seite: 'kalender-tag', kennung: t.tag } })), { id: TV.abschluss, titel: 'Abschluss', zusatz: 'Vorbereitung abschließen' }],
    daten: daten as unknown as Record<string, unknown>,
  };
}

async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
  const d = tvDaten(a);
  if (e.aktion === 'abschliessen') {
    const n = d.termine.filter(t => t.aufgabe).length;
    return { ok: true, fertig: true, abschlussSchritt: TV.abschluss, meldung: `Vorbereitung abgeschlossen: ${n} von ${d.termine.length} Terminen mit Aufgabe „vorbereiten“.` };
  }
  const t = d.termine[a.stelle];
  if (!t) return nein(409, 'Alle Termine sind durch — jetzt nur noch „abschliessen“.');
  if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: 'übersprungen', meldung: `Termin ${a.stelle + 1} übersprungen.` };
  if (e.aktion !== 'ergebnis') return nein(400, 'Aktion unbekannt (ergebnis · ueberspringen · abschliessen · abbrechen).');
  if (t.aufgabe) return { ok: true, schritt: 'fertig', zusatz: 'Aufgabe steht', meldung: `Termin ${a.stelle + 1}: die Aufgabe ${t.aufgabe} steht schon.` };

  const direkt = !!k.freigegebenVon || !!k.sitzung || !k.fremdGelesen;
  if (!direkt) {
    const { lege } = await import('@/lib/manni/stapel');
    const v = await lege({
      werkzeug: 'ablauf_weiter', gruppe: 'aufgaben', titel: 'Prüfen · Aufgabe „Termin vorbereiten“ anlegen', nachher: `${tvAufgabenTitel(t)} · ${bezugText(t)}`,
      eingabe: { ablauf: a.id, ...(k.schritt ? { schritt: k.schritt } : {}), aktion: 'ergebnis' }, person: k.person, quelle: 'gespraech', rechte: 'intern', fremdGelesen: true,
    }, { gespraech: 'business' });
    return { ok: true, schritt: 'wartet_ja', vorschlagId: v.id, zusatz: 'Aufgabe wartet auf dein Ja', meldung: `VORGESCHLAGEN, NICHT ANGELEGT — die Aufgabe zu Termin ${a.stelle + 1} liegt als Karte ${v.id} im Freigabe-Stapel.` };
  }
  // Gegenprüfung 18.12., Befund 4: steht die Aufgabe zu diesem Termin schon (Wiederholung nach einem Abbruch zwischen Anlegen und Festschreiben,
  // auch schon erledigt), wird nichts doppelt angelegt — der Schritt nimmt ihre Kennung.
  const schon = await (async () => {
    try {
      const { ladeAufgabenSicht } = await import('@/lib/aufgaben/sicht');
      return (await ladeAufgabenSicht(k.person)).tasks.find(x => x.title === tvAufgabenTitel(t) && x.dueDate === t.tag && x.status !== 'cancelled') ?? null;
    } catch { return null; }
  })();
  if (schon) {
    return {
      ok: true, schritt: 'fertig', zusatz: 'Aufgabe steht',
      daten: { ...d, termine: d.termine.map((x, i) => (i === a.stelle ? { ...x, aufgabe: schon.id } : x)) } as unknown as Record<string, unknown>,
      meldung: `Termin ${a.stelle + 1}: die Aufgabe ${schon.id} steht schon — nichts doppelt angelegt. Noch ${d.termine.length - a.stelle - 1} Termine.`,
    };
  }
  const { innen, innenFehler, innenNein } = await import('@/lib/manni/innen');
  const bezug = { ...(t.kontaktId ? { kontaktId: t.kontaktId } : {}), ...(t.firmaId ? { firmaId: t.firmaId } : {}), ...(t.dealId ? { dealId: t.dealId } : {}), ...(t.mandatId ? { mandatId: t.mandatId } : {}) };
  const r = await innen('/api/tasks/create', 'POST', {
    title: tvAufgabenTitel(t), description: 'Vorbereitung auf den Termin (Manni, Ablauf „Termine vorbereiten“).', dueDate: t.tag, priority: 'high',
    owner: k.person, space: 'business', bezug,
  }, k.person);
  if (innenNein(r)) return nein(r.status >= 400 ? r.status : 400, `Nicht angelegt: ${innenFehler(r)}`);
  const id = typeof r.json.id === 'string' ? r.json.id : (r.json.task && typeof (r.json.task as { id?: unknown }).id === 'string' ? String((r.json.task as { id: string }).id) : 'angelegt');
  return {
    ok: true, schritt: 'fertig', zusatz: 'Aufgabe angelegt', wirkt: true,
    daten: { ...d, termine: d.termine.map((x, i) => (i === a.stelle ? { ...x, aufgabe: id } : x)) } as unknown as Record<string, unknown>,
    meldung: `Angelegt — Aufgabe ${id} „${tvAufgabenTitel(t)}“ (fällig ${t.tag}, Bezug ${bezugText(t)}). Noch ${d.termine.length - a.stelle - 1} Termine.`,
  };
}

async function lage(a: Ablauf): Promise<AblaufErgebnis<{ text: string }>> {
  const d = tvDaten(a);
  const t = d.termine[a.stelle];
  if (!t) return { ok: true, text: `Alle ${d.termine.length} Termine durch — es fehlt nur noch „abschliessen“.` };
  return { ok: true, text: [
    `Termin ${a.stelle + 1} von ${d.termine.length} · ${t.tag} ${t.uhr} · Bezug ${bezugText(t)}${t.aufgabe ? ` · Aufgabe ${t.aufgabe}` : ''}`,
    '„ergebnis“ legt die Aufgabe „Termin vorbereiten“ mit diesem Bezug an. Zur Vorbereitung liest du den Bezug mit kontakt_akte, firma_akte bzw. pipeline (deal) — danach wird jeder Schritt nur noch als Karte vorgeschlagen. Titel, Ort und Gäste sieht die Person auf der Bühne.',
    `Brief per Regel (Ziel, Anlass, Verlauf, offene Fragen, wahrscheinliche Einwände, Deal): termin_brief mit termin ${t.schluessel} — nur Kennungen und Zahlen, liest nichts Fremdes.`,
  ].join('\n') };
}

/** Kurzer Auftrag aus dem Termin-Brief (rein, getestet): Ziel, offene Fragen, Einwände — nur eigene Worte, Kennungen der eigenen Einstellungen. */
export function tvAuftrag(b: import('@/lib/crm/termin-brief').TerminBrief, einwandName: (a: import('@/lib/crm/einwaende').EinwandArt) => string): string {
  const ziel = { qualifizieren: 'Qualifizieren', folgetermin: 'Folgetermin vereinbaren', entscheidung: 'Entscheidung herbeiführen', start: 'Start klären' }[b.ziel];
  const teile = [
    ziel,
    b.offeneFragen.length ? `offen: ${b.offeneFragen.slice(0, 3).map(f => f.name).join(', ')}${b.offeneFragen.length > 3 ? ` (+${b.offeneFragen.length - 3})` : ''}` : '',
    b.einwaende.length ? `Einwände: ${b.einwaende.map(einwandName).join(', ')}` : '',
  ].filter(Boolean);
  return teile.join(' · ');
}

/**
 * Anzeige (19.12., Termin-Brief): je Termin der Name des Bezugs (Person bzw. Firma aus der Sicht) und ein Auftrag aus dem Brief (Ziel, offene
 * Fragen, wahrscheinliche Einwände) — gerechnet beim Lesen, nie gespeichert. Eingeschränkte Kontakte (Art. 18) nur als „Eingeschränkter Kontakt“.
 */
async function anzeige(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt'>): Promise<AblaufSchritt[]> {
  const { crmSicht } = await import('@/lib/manni/crm-sicht');
  const sicht = await crmSicht(k.person);
  if (!sicht) return a.schritte;
  const [{ terminBrief }, { EINWAND_NAME }] = await Promise.all([import('@/lib/crm/termin-brief'), import('@/lib/crm/einwaende')]);
  const d = tvDaten(a);
  return a.schritte.map((s, i) => {
    const t = d.termine[i];
    if (!t || s.id === TV.abschluss) return s;
    const r = terminBrief(sicht, { kontaktId: t.kontaktId, firmaId: t.firmaId, dealId: t.dealId, mandatId: t.mandatId });
    if (!r.ok) return { ...s, titel: r.grund === 'ausgenommen' ? 'Eingeschränkter Kontakt' : s.titel };
    const firma = r.brief.firmaId ? sicht.crm.firmen.find(f => f.id === r.brief.firmaId)?.name : undefined;
    const name = t.kontaktId ? sicht.name(t.kontaktId) : r.brief.personen[0] ? sicht.name(r.brief.personen[0]) : firma;
    return {
      ...s,
      titel: (name ?? s.titel).slice(0, 120),
      zusatz: [`${t.tag} ${t.uhr}`, name !== firma ? firma : undefined].filter(Boolean).join(' · ').slice(0, 200),
      auftrag: tvAuftrag(r.brief, x => EINWAND_NAME[x]),
    };
  });
}

export const TERMIN_VORBEREITEN: AblaufArt = {
  art: TERMIN_VORBEREITEN_ART, bereich: 'business', titel: 'Termine vorbereiten',
  beschreibung: 'Die nächsten Business-Termine mit Bezug zu Kontakt, Firma, Deal oder Mandat nacheinander: je Termin eine Aufgabe „vorbereiten“ mit dem Bezug.',
  aktionen: ['ergebnis', 'ueberspringen', 'abschliessen'], kategorien: ['kalender', 'aufgaben'], schritteFuer, weiter, lage, anzeige,
};
