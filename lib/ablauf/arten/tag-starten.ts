// ─── Ablauf-Art „Tag starten“ (18.12., Vision Control, Paket A5b) — Bereich Business; das Gegenstück Privat steht in ./tag-starten-privat.ts ───
// Der Tagesstart in drei Schritten auf dem VORHANDENEN Bestand der Seite Heute, ohne zweiten Schreibweg:
//   briefing   das Tages-Briefing ansehen (Bühne: Heute) — „erledigt“ oder „ueberspringen“
//   top3       die Top 3 festlegen: „festlegen“ (aufgaben = 1–3 Kennungen) oder „uebernehmen“ (Mannis Vorschlag) — über `top3Festlegen`, die Schreibstelle
//              der Seite (eigene, offene Aufgaben des Bereichs). „erledigt“, wenn heute schon festgelegt ist. Nach fremdem Text nur als Karte.
//   inbox      ein Blick in die Inbox des Bereichs (Bühne: Inbox) — „erledigt“ oder „ueberspringen“ (der Durchgang selbst ist die Art „inbox-durchgang“)
//   abschluss  zählt nach (Top 3 festgelegt? wie viele) — schreibt nichts.
// In `daten` stehen nur der Tag und Aufgaben-Kennungen; `lage` liefert Zahlen, Kennungen, Quadranten — keine Titel (die zeigt die Bühne bzw. heute_lage).

import type { Ablauf, AblaufAnfang, AblaufArt, AblaufBereich, AblaufEingabe, AblaufErgebnis, AblaufKontext, AblaufStart, AblaufZug } from '../typen';
import { brauchtKarte } from '../zug-karte';

export const TAG_STARTEN_ART = 'tag-starten';
export const TAG_STARTEN_PRIVAT_ART = 'tag-starten-privat';
export const TS = { schritte: ['briefing', 'top3', 'inbox', 'abschluss'] as const, abschluss: 'abschluss' } as const;
export const TAG_STARTEN_AKTIONEN = ['erledigt', 'festlegen', 'uebernehmen', 'ueberspringen', 'abschliessen'] as const;

export interface TsDaten { tag: string; festgelegt: string[] }
const nein = (status: number, fehler: string) => ({ ok: false as const, status, fehler });
const ID = /^[A-Za-z0-9][A-Za-z0-9_.:~-]{0,119}$/;

export function tsDaten(a: Pick<Ablauf, 'daten'>): TsDaten {
  const d = a.daten as Partial<TsDaten>;
  return { tag: typeof d.tag === 'string' ? d.tag : '', festgelegt: Array.isArray(d.festgelegt) ? d.festgelegt.filter((x): x is string => typeof x === 'string') : [] };
}

/** Rein (getestet): die Eingabe „aufgaben“ → 1–3 Kennungen oder ein Fehlersatz. */
export function top3Eingabe(v: unknown): { ok: true; ids: string[] } | { ok: false; fehler: string } {
  const roh = Array.isArray(v) ? v : typeof v === 'string' ? [v] : [];
  const ids = [...new Set(roh.filter((x): x is string => typeof x === 'string').map(x => x.trim().replace(/^aufgabe=/, '')).filter(Boolean))];
  if (!ids.length || ids.length > 3 || ids.some(x => !ID.test(x))) return { ok: false, fehler: 'aufgaben: eine bis drei Kennungen (aufgabe=… aus ablauf_lage bzw. heute_lage).' };
  return { ok: true, ids };
}

async function block(person: string, bereich: AblaufBereich) {
  const { tagesDaten } = await import('@/lib/heute/top3-server');
  const d = await tagesDaten(person, new Date(), [bereich]);
  return { tag: d.tag, block: d.bloecke[bereich] ?? null, zahlen: d.zahlen[bereich] ?? null };
}

async function inboxZahl(person: string, bereich: AblaufBereich): Promise<number | null> {
  try {
    const { gespraecheDerSicht } = await import('@/lib/manni/inbox-werkzeuge');
    const r = await gespraecheDerSicht(person, bereich);
    return r.ok && r.postfaecher ? r.liste.filter(g => g.inArbeit && g.fach === 'antworten').length : null;
  } catch { return null; }
}

/** Die erste Zeile im Business-Briefing: höchstens drei Vertriebs-Handgriffe (lib/ablauf/vertrieb-handgriffe.ts) — oder null. */
async function vertriebsZeileFuer(person: string, termine: number): Promise<string | null> {
  try {
    const { vertriebZahlenLesen, vertriebsHandgriffe, vertriebsZeile } = await import('../vertrieb-handgriffe');
    const z = await vertriebZahlenLesen(person, termine);
    return z ? vertriebsZeile(vertriebsHandgriffe(z)) : null;
  } catch { return null; }
}

export function tagStartenArt(bereich: AblaufBereich): AblaufArt {
  const art = bereich === 'privat' ? TAG_STARTEN_PRIVAT_ART : TAG_STARTEN_ART;
  const name = bereich === 'privat' ? 'Privat' : 'Business';

  async function schritteFuer(start: AblaufStart): Promise<AblaufErgebnis<AblaufAnfang>> {
    const b = await block(start.person, bereich);
    if (!b.block) return nein(403, `Der Bereich ${name} gehört nicht zu diesem Konto.`);
    const festgelegt = b.block.festgelegt?.zeilen.map(z => z.id) ?? [];
    const antworten = await inboxZahl(start.person, bereich);
    const daten: TsDaten = { tag: b.tag, festgelegt };
    return {
      ok: true,
      titel: `Tag starten · ${name} · ${b.tag}`,
      schritte: [
        { id: 'briefing', titel: 'Briefing', zusatz: b.zahlen ? `${b.zahlen.ueberfaellig} überfällig · ${b.zahlen.heuteFaellig} heute fällig` : 'Was heute ansteht', ziel: { seite: 'heute' } },
        { id: 'top3', titel: 'Top 3 festlegen', zusatz: festgelegt.length ? `schon ${festgelegt.length} festgelegt` : `${b.block.vorschlag.length} vorgeschlagen`, ziel: { seite: 'heute' } },
        { id: 'inbox', titel: 'Inbox-Blick', zusatz: antworten === null ? 'kein Postfach im Bereich' : `${antworten} brauchen Antwort`, ziel: { seite: 'inbox' } },
        { id: TS.abschluss, titel: 'Abschluss', zusatz: 'Tag starten abschließen' },
      ],
      daten: daten as unknown as Record<string, unknown>,
    };
  }

  async function weiter(a: Ablauf, e: AblaufEingabe, k: AblaufKontext): Promise<AblaufErgebnis<AblaufZug>> {
    const d = tsDaten(a);
    if (e.aktion === 'abschliessen') {
      const b = await block(k.person, bereich);
      const n = b.block?.festgelegt?.zeilen.length ?? 0;
      const fertig = b.block?.festgelegt?.zeilen.filter(z => z.erledigt).length ?? 0;
      return { ok: true, fertig: true, abschlussSchritt: TS.abschluss, meldung: n ? `Tag gestartet: Top ${n} festgelegt (${fertig} schon erledigt).` : 'Tag gestartet — ohne festgelegte Top 3 (Mannis Vorschlag bleibt auf Heute stehen).' };
    }
    const s = a.schritte[a.stelle];
    if (!s || s.id === TS.abschluss) return nein(409, 'Alle Schritte sind durch — jetzt nur noch „abschliessen“.');
    if (e.aktion === 'ueberspringen') return { ok: true, schritt: 'uebersprungen', zusatz: 'übersprungen', meldung: `Schritt ${s.id} übersprungen.` };

    if (s.id !== 'top3') {
      if (e.aktion !== 'erledigt') return nein(400, `Im Schritt ${s.id} geht „erledigt“ oder „ueberspringen“.`);
      return { ok: true, schritt: 'fertig', zusatz: 'angesehen', meldung: `Schritt ${s.id} erledigt.` };
    }

    // Schritt Top 3
    const b = await block(k.person, bereich);
    if (!b.block) return nein(403, `Der Bereich ${name} gehört nicht zu diesem Konto.`);
    if (e.aktion === 'erledigt') {
      const ids = b.block.festgelegt?.zeilen.map(z => z.id) ?? [];
      if (!ids.length) return nein(409, 'Heute ist noch nichts festgelegt — „festlegen“ (aufgaben) oder „uebernehmen“.');
      return { ok: true, schritt: 'fertig', zusatz: `Top ${ids.length} festgelegt`, daten: { ...d, festgelegt: ids }, meldung: `Top ${ids.length} stehen schon fest — Schritt erledigt.` };
    }
    if (e.aktion !== 'festlegen' && e.aktion !== 'uebernehmen') return nein(400, 'Im Schritt top3 geht „festlegen“ (aufgaben), „uebernehmen“, „erledigt“ oder „ueberspringen“.');
    let ids: string[];
    if (e.aktion === 'uebernehmen') {
      ids = b.block.vorschlag.map(z => z.id);
      if (!ids.length) return nein(409, 'Es gibt gerade keinen Vorschlag — nenne bis zu drei Aufgaben mit „festlegen“.');
    } else {
      const p = top3Eingabe(e.aufgaben);
      if (!p.ok) return nein(400, p.fehler);
      ids = p.ids;
    }
    if (s.zustand === 'wartet_ja' && s.vorschlagId && !k.freigegebenVon) return nein(409, `Für die Top 3 liegt schon die Karte ${s.vorschlagId} im Stapel — erst ihr Ja oder Nein.`);
    if (brauchtKarte(k)) {
      const { zugAlsKarteIm } = await import('../zug-karte-bereich');
      return zugAlsKarteIm(bereich, 'aufgaben', k, {
        ablaufId: a.id, titel: `Tag starten · Top ${ids.length} festlegen`, nachher: ids.map(x => `aufgabe=${x}`).join(' · '),
        eingabe: { aktion: 'festlegen', aufgaben: ids }, zusatz: 'wartet auf dein Ja',
        meldung: v => `VORGESCHLAGEN, NICHT FESTGELEGT — die Top ${ids.length} liegen als Karte ${v} im Freigabe-Stapel und warten auf das Ja der Person.`,
      });
    }
    const { top3Festlegen } = await import('@/lib/heute/top3-server');
    const r = await top3Festlegen(k.person, { bereich, ids });
    if (!r.ok) return nein(r.status, r.fehler);
    const fest = r.block.festgelegt?.zeilen.map(z => z.id) ?? ids;
    return { ok: true, schritt: 'fertig', zusatz: `Top ${fest.length} festgelegt`, daten: { ...d, festgelegt: fest }, meldung: `Top ${fest.length} festgelegt: ${fest.map(x => `aufgabe=${x}`).join(', ')}.` };
  }

  /** Der aktuelle Schritt für Manni — Zahlen, Kennungen, Quadranten, Gründe aus dem Regelwerk; keine Titel, kein Text Dritter. */
  async function lage(a: Ablauf, k: Pick<AblaufKontext, 'person' | 'haushalt' | 'heute'>): Promise<AblaufErgebnis<{ text: string }>> {
    const s = a.schritte[a.stelle];
    if (!s || s.id === TS.abschluss) return { ok: true, text: 'Alle Schritte sind durch — es fehlt nur noch „abschliessen“.' };
    if (s.id === 'briefing') {
      const { briefingZahlen } = await import('@/lib/heute/briefing-server');
      const z = (await briefingZahlen(k.person, bereich, new Date()).catch(() => null))?.zahlen;
      if (!z) return { ok: true, text: 'Schritt Briefing: die Zahlen sind gerade nicht lesbar — die Person sieht das Briefing auf der Bühne. Möglich: erledigt · ueberspringen.' };
      // 22.12. (Vertrieb geschärft): im Business zuerst höchstens drei Vertriebs-Handgriffe — nur Zahlen, nie Namen (fail-soft: ohne Sicht keine Zeile).
      const vertrieb = bereich === 'business' ? await vertriebsZeileFuer(k.person, z.termine.anzahl) : null;
      return { ok: true, text: `${vertrieb ? `${vertrieb}\n` : ''}Schritt Briefing (${name}): ${z.termine.anzahl} Termine heute · ${z.ueberfaellig} Aufgaben überfällig · ${z.heuteFaellig} heute fällig · ${z.kritisch} kritisch${bereich === 'business' ? ` · ${z.followups} Follow-ups fällig` : ''} · ${z.freigaben} Karten warten auf Freigabe · Top 3 ${z.top3.art === 'festgelegt' ? 'festgelegt' : z.top3.art === 'vorschlag' ? 'vorgeschlagen' : 'leer'} · Fokus ${z.fokus ? 'gesetzt' : 'nicht gesetzt'}. Den Wortlaut sieht die Person auf der Bühne (Titel liest du mit heute_lage). Möglich: erledigt · ueberspringen.` };
    }
    if (s.id === 'inbox') {
      const n = await inboxZahl(k.person, bereich);
      return { ok: true, text: `Schritt Inbox-Blick (${name}): ${n === null ? 'kein Postfach in diesem Bereich' : `${n} Gespräche brauchen eine Antwort`}. Für den ganzen Durchgang gibt es den Ablauf „inbox-durchgang${bereich === 'privat' ? '-privat' : ''}“. Möglich: erledigt · ueberspringen.` };
    }
    const b = await block(k.person, bereich);
    if (!b.block) return nein(403, `Der Bereich ${name} gehört nicht zu diesem Konto.`);
    const zeile = (z: { id: string; quadrant: string; faellig?: string; kritisch: boolean; grund: string; erledigt: boolean }) => `aufgabe=${z.id} · ${z.quadrant}${z.faellig ? ` · fällig ${z.faellig}` : ''}${z.kritisch ? ' · kritisch' : ''}${z.grund ? ` · ${z.grund.slice(0, 80)}` : ''}${z.erledigt ? ' · erledigt' : ''}`;
    const fest = b.block.festgelegt?.zeilen ?? [];
    return {
      ok: true,
      text: [`Schritt Top 3 (${name}) · ${fest.length ? `festgelegt: ${fest.length}` : 'noch nicht festgelegt'}.`,
        ...(fest.length ? fest.map(zeile) : ['Vorschlag:', ...b.block.vorschlag.map(zeile)]),
        `Weitere zur Auswahl: ${b.block.auswahl.filter(z => !b.block!.vorschlag.some(v => v.id === z.id)).slice(0, 7).map(z => `aufgabe=${z.id}`).join(', ') || '—'}.`,
        'Titel liest du mit heute_lage; die Person sieht sie auf der Bühne. Möglich: festlegen (aufgaben) · uebernehmen · erledigt (wenn schon festgelegt) · ueberspringen.'].join('\n'),
    };
  }

  return {
    art, bereich,
    titel: 'Tag starten',
    beschreibung: 'Der Tagesstart: Briefing ansehen, die Top 3 festlegen (Vorschlag übernehmen oder selbst wählen), ein Blick in die Inbox — am Ende nachzählen.',
    aktionen: TAG_STARTEN_AKTIONEN,
    kategorien: ['aufgaben', 'kalender'],
    schritteFuer, weiter, lage,
  };
}

export const TAG_STARTEN: AblaufArt = tagStartenArt('business');
