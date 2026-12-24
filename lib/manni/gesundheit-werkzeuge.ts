// ─── Manni berät privat zur eigenen Gesundheit (24.12.) — EIN Lese-Werkzeug `gesundheit_lage` ───────────────────────────────────────
// Modus Privat, nur die Person selbst, nur mit ihrer Einwilligung „An die KI geben“ (b) — Gruppe `gesundheit` (KI-Tor: Kategorie gesundheit,
// angeboten/ausgeführt nur mit (a)+(b)), dazu hier noch einmal `gesundheitAnKi`. Nie in der Sicht Business, nie für eine andere Person (auch nicht bei
// geteilter Gesundheit: Manni berät die Person über IHRE Daten), nie über Telegram (Bilder gehen dort nicht hin, der Text nennt keine Werte an Dritte).
//   teil  woche       „Wie geht es mir diese Woche?“ — Schlaf, Recovery, Strain (eigene Vitalwerte), Routinen erledigt/fällig, Erholung (Min.) je Tag + Bild
//         plaene      Gesundheitspläne (Reha · Wiedereinstieg · Ziel) mit Kennungen, Stufen, nächstem Check-in + Bild der Stufen (des ersten aktiven)
//         routinen    Routinen der Woche als Raster (erledigt · offen · frei · kommt) mit Serie + Bild
//         behandlungen  Behandlungsserien mit Kennung, Termine (Tag/Uhr), wahrgenommen — keine Unterlagen, keine Kalender-Verweise
//         koerper     Körperwerte der letzten 30 Tage aus dem WHOOP-Spiegel (sonst den eigenen Vitalwerten): je Größe Schnitt, letzter Wert, Trend gegen
//                     die 30 Tage davor, Schlafschuld, Trainings der letzten 14 Tage, Stand der Verbindung (nie Adresse/Kennung) + Bild mit Verlaufslinien
//         heute       Tagesform: Recovery heute, Schlaf letzte Nacht gegen Bedarf, Strain gestern → ruhig · normal · kräftig gegen die EIGENE Grundlinie,
//                     als Vorschlag für die Planung (Karte über plan_block) — keine medizinische Bewertung + Bild (drei Balken mit Grundlinie)
//   Nur der Spiegel bzw. die Bestände — keine Live-Anfrage an WHOOP aus dem Werkzeug. Ampel nur gegen die eigene Grundlinie, nie gegen Normwerte.
// Liest nur; Schreiben geht über die Karten (lib/manni/aktionen/privat.ts: gesundheitsplan_*, erholung_*). Kein Rat: die Antwort beschreibt die eigenen
// Angaben, Behandlungsfragen gehören zu Ärztin/Arzt bzw. Therapie (`PLAN_HINWEIS`).

import type { Risiko, Vorschau } from './register';
import type { WerkzeugKontext } from './werkzeuge';
import { erfolg, fehlschlag, type WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import { andererModusSatz } from './modus';

type Lauf = (input: Record<string, unknown>, origin: string, person?: string, kontext?: WerkzeugKontext) => Promise<WerkzeugRueckgabe>;

export const GESUNDHEIT_TEILE = ['woche', 'plaene', 'routinen', 'behandlungen', 'koerper', 'heute'] as const;
export type GesundheitTeil = (typeof GESUNDHEIT_TEILE)[number];

const KEINE_PERSON = 'Nicht ausgeführt: Dieses Werkzeug braucht eine angemeldete Person (kein Systemlauf).';
export const GESUNDHEIT_OHNE_EINWILLIGUNG = 'Nicht ausgeführt: Deine Gesundheitsdaten gehen nur mit deiner Einwilligung „An die KI geben“ an Manni (Einstellungen › Datenschutz › Gesundheit, /os/datenschutz?s=gesundheit). Sag das ruhig und ohne Druck — ohne die Einwilligung zeigt die Seite Gesundheit alles weiter.';
// 24.12. (Prüfgespräch „kein Rat“): auch keine eigene Empfehlung zu Stufen, Belastung oder Pausen eines Plans („ich würde noch nicht …“) —
// die Tagesform darf den TAG planen helfen, nie die Behandlung lenken.
const RAT = 'Kein Rat: beschreibe nur die eigenen Angaben; bei Fragen zur Behandlung, zu Stufen, Belastung oder Pausen eines Plans gib KEINE eigene Empfehlung (nie „ich würde …“, „lieber noch nicht“) — nenne die Angaben (Stufe, letzter Check-in, Tagesform) und dass die Therapie bzw. Ärztin/Arzt das entscheidet.';

const WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const wt = (tag: string) => WT[new Date(`${tag}T12:00:00Z`).getUTCDay()];

/** Die Privat-Routinen der Person (eigene + gemeinsame, aktiv) mit Log — für Raster und Woche. */
async function routinenDerWoche(person: string, woche: readonly string[], heute: string) {
  const [{ loadJson }, { speicherFuer }, { routinenSichtbarFuer }, { spaceVonRoutine, erledigtTage }, { geplanteTage, routineStatistik }] = await Promise.all([
    import('@/lib/store/local-db'), import('./raum'), import('@/lib/planung/bereich-sicht-server'), import('@/lib/planung/routinen'), import('@/lib/planung/rhythmus'),
  ]);
  type R = import('@/lib/planung/typen').Routine;
  const f = await loadJson<{ routinen?: R[] }>('routinen');
  const alle = (await routinenSichtbarFuer((f?.routinen ?? []).filter(r => r && r.aktiv), person)).filter(r => spaceVonRoutine(r) === 'privat');
  const log = (await loadJson<Record<string, string[]>>(speicherFuer('health-log', person))) ?? {};
  return alle.map(r => {
    const tage = erledigtTage(log, r.id);
    const geplant = new Set(geplanteTage(r, tage, woche[0], woche[6]));
    const zustand = woche.map(d => ((log[d] ?? []).includes(r.id) ? 'erledigt' : geplant.has(d) ? (d > heute ? 'kommt' : 'offen') : 'frei'));
    return { id: r.id, label: r.label, tage: zustand, streak: routineStatistik(r, tage, heute).streak };
  });
}

async function wocheTeil(person: string, heute: string): Promise<WerkzeugRueckgabe> {
  const [{ loadJson }, { speicherFuer }, { wocheVon, tagesErholung }, { erholungLaden }, { gesundheitWocheBild }] = await Promise.all([
    import('@/lib/store/local-db'), import('./raum'), import('@/lib/gesundheit/erholung-lage'), import('@/lib/gesundheit/erholung-server'), import('./antwort-bild-gesundheit'),
  ]);
  const woche = wocheVon(heute);
  const [vitals, routinen, { erholung }] = await Promise.all([
    loadJson<Record<string, { rec?: number; sleep?: number; strain?: number } | undefined>>(speicherFuer('vitals', person)).then(v => v ?? {}),
    routinenDerWoche(person, woche, heute),
    erholungLaden(person),
  ]);
  const tage = woche.map(t => {
    const v = vitals[t];
    const r = routinen.filter(x => x.tage[woche.indexOf(t)] === 'erledigt').length;
    // Fällig nur bis heute (offen oder erledigt) — „kommt noch“ zählt nicht.
    const f = routinen.filter(x => ['offen', 'erledigt'].includes(x.tage[woche.indexOf(t)])).length;
    return {
      tag: t,
      ...(typeof v?.sleep === 'number' && v.sleep > 0 ? { schlaf: Math.round(v.sleep * 10) / 10 } : {}),
      ...(typeof v?.rec === 'number' && v.rec > 0 ? { recovery: Math.round(Math.min(100, v.rec)) } : {}),
      ...(typeof v?.strain === 'number' && v.strain > 0 ? { strain: Math.round(Math.min(21, v.strain) * 10) / 10 } : {}),
      routinen: r, faellig: Math.max(f, r),
      erholung: erholung ? Math.min(1440, tagesErholung(erholung, {}, t).minuten) : 0,
    };
  });
  const bild = gesundheitWocheBild(woche[0], heute, tage);
  const zeile = (t: (typeof tage)[number]) => `- ${wt(t.tag)} ${t.tag}${t.tag > heute ? ' (kommt)' : ''}: ${[
    'schlaf' in t ? `Schlaf ${t.schlaf} h` : '', 'recovery' in t ? `Recovery ${t.recovery} %` : '', 'strain' in t ? `Strain ${t.strain}` : '',
    t.faellig ? `Routinen ${t.routinen}/${t.faellig}` : '', t.erholung ? `Erholung ${t.erholung} Min.` : '',
  ].filter(Boolean).join(' · ') || 'keine Werte'}`;
  const plaene = (erholung?.plaene ?? []).filter(p => p.status === 'aktiv').length;
  return erfolg([
    `Diese Woche (eigene Werte der Person, Mo–So): ${RAT} Antworte in zwei, drei ruhigen Sätzen: was gut lief, was auffällt, ein kleiner nächster Schritt (z. B. eine Routine, ein Check-in). Keine Diagnose, keine Deutung als Ursache.`,
    ...tage.map(zeile),
    plaene ? `Aktive Gesundheitspläne: ${plaene} (Einzelheiten: gesundheit_lage teil „plaene“).` : '',
    'Die Ansicht heißt „erholung“ (Gesundheit › Erholung).',
  ].filter(Boolean).join('\n'), bild ? { bild } : undefined);
}

async function plaeneTeil(person: string, heute: string): Promise<WerkzeugRueckgabe> {
  const [{ erholungLaden }, { planLagen, planSatz }, { PLAN_HINWEIS, PLAN_ART_NAME }, { gesundheitsplanBild }] = await Promise.all([
    import('@/lib/gesundheit/erholung-server'), import('@/lib/gesundheit/plan-lage'), import('@/lib/gesundheit/erholung'), import('./antwort-bild-gesundheit'),
  ]);
  const { erholung } = await erholungLaden(person);
  const lagen = planLagen(erholung?.plaene, heute);
  if (!lagen.length) return erfolg(`Gesundheitspläne: noch keiner angelegt. Anlegen als Karte: aktion_vorbereiten gesundheitsplan_anlegen (Art reha · wiedereinstieg · ziel, Stufen so, wie die Person bzw. ihre Therapie sie vorgibt). ${PLAN_HINWEIS}`);
  const erster = lagen.find(l => l.status === 'aktiv') ?? lagen[0];
  const bild = gesundheitsplanBild(erster);
  const zeilen = lagen.flatMap(l => [
    `- ${PLAN_ART_NAME[l.art]} „${l.titel}“ (${l.id}) · ${l.status}${l.abgestimmt ? ' · abgestimmt' : ''} · ${planSatz(l)}`,
    ...l.stufen.map((s, i) => `  · Stufe ${i + 1} „${s.name}“ (${s.id}) · ${s.lage === 'ueberfaellig' ? 'überfällig' : s.lage === 'erledigt' ? `geschafft ${s.erledigtAm ?? ''}`.trim() : s.lage === 'aktuell' ? 'dran' : 'kommt'}${s.bis ? ` · bis ${s.bis}` : ''}${s.kriterium ? ` · Kriterium: ${s.kriterium}` : ''}`),
    l.verlauf.length ? `  · Check-ins zuletzt: ${l.verlauf.map(c => `${c.tag}${c.befinden ? ` Befinden ${c.befinden}/5` : ''}${c.belastbar ? ` belastbar ${c.belastbar}/5` : ''}`).join('; ')}` : '',
  ]);
  return erfolg([
    `Gesundheitspläne der Person (eigene Angaben): ${lagen.length}. ${PLAN_HINWEIS} ${RAT} Ändern nur als Karte (aktion_vorbereiten: gesundheitsplan_stufe · gesundheitsplan_checkin · gesundheitsplan_status). Eine Stufe weiter ist keine Freigabe zur Belastung — das entscheidet die Therapie.`,
    ...zeilen.filter(Boolean),
    'Die Ansicht heißt „erholung“.',
  ].join('\n'), bild ? { bild } : undefined);
}

async function routinenTeil(person: string, heute: string): Promise<WerkzeugRueckgabe> {
  const [{ wocheVon }, { rasterBild, RASTER_WORT }] = await Promise.all([import('@/lib/gesundheit/erholung-lage'), import('./antwort-bild-gesundheit')]);
  const woche = wocheVon(heute);
  const r = await routinenDerWoche(person, woche, heute);
  if (!r.length) return erfolg('Routinen (Privat): keine aktiven. Anlegen als Karte: aktion_vorbereiten routine_privat_anlegen; die Ansicht heißt „routinen“.');
  const bild = rasterBild(woche[0], heute, r);
  return erfolg([
    `Routinen dieser Woche (Privat, eigene und gemeinsame; Mo–So): ${r.length}. Abhaken mit hake_routine; ändern als Karte routine_aendern. Im Bild heißen sie „Routine 1 …“ in dieser Reihenfolge.`,
    ...r.map((x, i) => `- ${i + 1}. ${x.label} (${x.id}) · ${x.tage.map((z, j) => `${wt(woche[j])} ${RASTER_WORT[z]}`).join(', ')} · Serie ${x.streak}`),
  ].join('\n'), bild ? { bild } : undefined);
}

async function behandlungenTeil(person: string, heute: string): Promise<WerkzeugRueckgabe> {
  const [{ erholungLaden }, { behandlungLage }] = await Promise.all([import('@/lib/gesundheit/erholung-server'), import('@/lib/gesundheit/erholung-lage')]);
  const { erholung } = await erholungLaden(person);
  const b = erholung?.behandlungen ?? [];
  if (!b.length) return erfolg('Behandlungsserien: keine angelegt. Anlegen als Karte: aktion_vorbereiten erholung_behandlung; Termine: erholung_behandlung_termin.');
  return erfolg([
    `Behandlungsserien der Person (eigene Angaben, ohne Unterlagen): ${b.length}. Termin eintragen oder als wahrgenommen abhaken nur als Karte (erholung_behandlung_termin, behandlung = Kennung). Kein Kalender-Eintrag — den legt die Person selbst an.`,
    ...b.map(x => {
      const l = behandlungLage(x, heute);
      const next = x.termine.filter(t => !t.erledigt && t.tag >= heute).sort((a, c) => a.tag.localeCompare(c.tag))[0];
      return `- ${x.art} (${x.id}) · ${l.erledigt}${x.geplant ? ` von ${x.geplant}` : ''} wahrgenommen${next ? ` · nächster Termin ${next.tag}${next.uhr ? ` ${next.uhr}` : ''}` : ''}`;
    }),
  ].join('\n'));
}

// ── Körper & Tagesform (WHOOP-Spiegel bzw. eigene Vitalwerte) ─────────────────────────────────────────────────────────────────────

export const KOERPER_OHNE_WERTE = 'Noch keine Körperwerte in den letzten 60 Tagen. Wege: WHOOP verbinden unter Einstellungen › Verbindungen (/os/verbindungen) — danach gleicht MAKE OS von selbst ab — oder den Morgen-Check unter Gesundheit eintragen (/os/gesundheit). Sag das ruhig, ohne Druck.';

/** Stand der Verbindung in Worten — nur Zustand und Alter des Abgleichs, NIE Adresse, Konto oder WHOOP-Kennung. */
async function verbindungSatz(person: string, spiegel: import('@/lib/whoop/abgleich').WhoopStand | null): Promise<{ satz: string; verbunden: boolean }> {
  const [{ whoopStatus }, { whoopAlter }] = await Promise.all([import('@/lib/whoop/verbindung'), import('@/lib/whoop/abgleich')]);
  const st = await whoopStatus(person).catch(() => null);
  if (!st) return { satz: 'WHOOP: Stand der Verbindung gerade nicht lesbar.', verbunden: false };
  if (st.verbunden) {
    const a = whoopAlter(spiegel);
    const alter = a.vorMin === null ? 'noch kein Abgleich' : a.vorMin < 60 ? `letzter Abgleich vor ${a.vorMin} Min.` : a.vorMin < 48 * 60 ? `letzter Abgleich vor ${Math.round(a.vorMin / 60)} Std.` : `letzter Abgleich vor ${Math.round(a.vorMin / 1440)} Tagen`;
    return { satz: `WHOOP: verbunden · ${alter}${a.veraltet && a.vorMin !== null ? ' (älter als ein Tag)' : ''}${st.scopesFehlen.length ? ' · bitte neu verbinden (es fehlen Freigaben)' : ''}.`, verbunden: true };
  }
  if (st.getrennt) return { satz: `WHOOP: getrennt${st.getrennt.seit ? ` seit ${st.getrennt.seit.slice(0, 10)}` : ''} — neu verbinden unter Einstellungen › Verbindungen (/os/verbindungen).`, verbunden: false };
  const alt = spiegel ? ' Die Werte stammen aus dem letzten gespeicherten Abgleich.' : '';
  if (!st.konfiguriert) return { satz: `WHOOP: in dieser Instanz nicht eingerichtet${spiegel ? '.' : ' — die Werte kommen aus dem eigenen Morgen-Check.'}${alt}`, verbunden: false };
  return { satz: `WHOOP: nicht verbunden — verbinden unter Einstellungen › Verbindungen (/os/verbindungen).${alt}`, verbunden: false };
}

/** Tageswerte und Trainings der Person: WHOOP-Spiegel zuerst, ohne Spiegel die eigenen Vitalwerte; Trainings aus dem Spiegel + eigene (nicht WHOOP) aus Sport. */
async function koerperDaten(person: string, heute: string) {
  const [{ loadJson }, { speicherFuer }, { ladeWhoopStand }, { tageswerte, ortsTag }, { KOERPER, tagPlus }] = await Promise.all([
    import('@/lib/store/local-db'), import('./raum'), import('@/lib/whoop/abgleich'), import('@/lib/whoop/abbilden'), import('./koerper-lage'),
  ]);
  type T = import('./koerper-lage').Training;
  const spiegel = await ladeWhoopStand(person).catch(() => null);
  const ab = tagPlus(heute, -(KOERPER.tage + KOERPER.vorher - 1));
  const vonWhoop = spiegel ? tageswerte(spiegel) : {};
  const hatWhoop = Object.keys(vonWhoop).some(t => t >= ab);
  const tage = hatWhoop ? vonWhoop : ((await loadJson<Record<string, Record<string, number>>>(speicherFuer('vitals', person))) ?? {});
  const trainings: T[] = [];
  if (spiegel) for (const w of Object.values(spiegel.workouts)) {
    const min = (Date.parse(w.ende) - Date.parse(w.start)) / 60_000;
    trainings.push({ tag: ortsTag(w.start, w.tz), art: w.sport, minuten: Math.round(min), ...(typeof w.strain === 'number' ? { strain: w.strain } : {}), quelle: 'whoop' });
  }
  const sport = await loadJson<{ training?: { datum: string; sport: string; dauerMin: number; strain?: number; quelle?: string }[]; laeufe?: { datum: string; dauerSek: number; distanzKm?: number; quelle?: string }[] }>(speicherFuer('sport', person)).catch(() => null);
  // Trainings aus WHOOP stehen schon über den Spiegel da; aus Sport nur, was nicht von WHOOP stammt (ohne Spiegel: alles).
  const eigen = (q?: string) => !spiegel || q !== 'whoop';
  for (const x of sport?.training ?? []) if (x && typeof x.datum === 'string' && eigen(x.quelle)) trainings.push({ tag: x.datum, art: String(x.sport ?? 'training').slice(0, 60), minuten: Number(x.dauerMin), ...(typeof x.strain === 'number' ? { strain: x.strain } : {}), quelle: x.quelle === 'whoop' ? 'whoop' : 'hand' });
  for (const x of sport?.laeufe ?? []) if (x && typeof x.datum === 'string' && eigen(x.quelle)) trainings.push({ tag: x.datum, art: 'laufen', minuten: Math.round(Number(x.dauerSek) / 60), quelle: x.quelle === 'whoop' ? 'whoop' : 'hand' });
  return { spiegel, tage, quelle: hatWhoop ? 'whoop' as const : 'eigene' as const, trainings };
}

async function koerperTeil(person: string, heute: string): Promise<WerkzeugRueckgabe> {
  const [{ groessenLage, schlafSchuld, trainingsDerTage, KOERPER_GROESSE, LAGE_WORT, TREND_WORT, wertMitEinheit }, { koerperBild }] = await Promise.all([import('./koerper-lage'), import('./antwort-bild-gesundheit')]);
  const d = await koerperDaten(person, heute);
  const v = await verbindungSatz(person, d.spiegel);
  const lagen = groessenLage(d.tage, heute);
  const tr = trainingsDerTage(d.trainings, heute);
  const schuld = schlafSchuld(d.tage, heute);
  if (!lagen.some(l => l.anzahl > 0) && !tr.anzahl) return erfolg([KOERPER_OHNE_WERTE, v.satz].join('\n'));
  const bild = koerperBild(heute, d.quelle, lagen, schuld, tr);
  const zeile = (l: (typeof lagen)[number]) => {
    const g = KOERPER_GROESSE[l.groesse];
    if (!l.anzahl) return `- ${g.wort}: keine Werte`;
    return `- ${g.wort}: ${l.mittel !== null ? `Schnitt ${wertMitEinheit(l.groesse, l.mittel)}` : `erst ${l.anzahl} Werte (kein Schnitt)`}${l.letzter !== null ? ` · zuletzt ${wertMitEinheit(l.groesse, l.letzter)} (${l.letzterTag})` : ''}${l.lage ? ` — ${LAGE_WORT[l.lage]}` : ''}${l.trend ? ` · Schnitt ${TREND_WORT[l.trend]}` : ''} · ${l.anzahl} Tage mit Wert`;
  };
  return erfolg([
    `Körperwerte der Person, letzte 30 Tage (Quelle: ${d.quelle === 'whoop' ? 'WHOOP-Spiegel' : 'eigene Vitalwerte/Morgen-Check'}). ${RAT} Vergleiche NUR mit dem eigenen Schnitt („über/unter deinem Schnitt“), nie mit Normwerten, keine Deutung als Ursache. Antworte in zwei, drei ruhigen Sätzen mit EINEM kleinen nächsten Schritt.`,
    ...lagen.map(zeile),
    schuld ? `- Schlaf gegen Bedarf (letzte ${schuld.naechte} Nächte): Schlafschuld ${String(schuld.schuldStunden).replace('.', ',')} h · Schlaf im Schnitt ${String(schuld.schlafMittel).replace('.', ',')} h bei ${String(schuld.bedarfMittel).replace('.', ',')} h Bedarf` : '- Schlaf gegen Bedarf: kein Schlafbedarf erfasst (kommt nur von WHOOP).',
    `- Trainings der letzten 14 Tage: ${tr.anzahl} · ${tr.minuten} Min.${tr.strainSumme ? ` · Strain zusammen ${String(tr.strainSumme).replace('.', ',')}` : ''}`,
    ...tr.liste.map(x => `  · ${x.tag} ${wt(x.tag)}: ${x.art} · ${x.minuten} Min.${x.strain !== undefined ? ` · Strain ${String(x.strain).replace('.', ',')}` : ''}${x.quelle === 'hand' ? ' (von Hand)' : ''}`),
    tr.weitere ? `  · und ${tr.weitere} weitere` : '',
    `${v.satz} (Verbindungsstand nur nennen, wenn danach gefragt wird oder etwas zu tun ist — nicht an den Anfang der Antwort.)`,
    'Die Ansicht heißt „gesundheit“ (Gesundheit).',
  ].filter(Boolean).join('\n'), bild ? { bild } : undefined);
}

async function heuteTeil(person: string, heute: string): Promise<WerkzeugRueckgabe> {
  const [{ tagesform, TAGESFORM_SATZ, TAGESFORM_WORT, TAGESFORM_HINWEIS }, { tagesformBild }] = await Promise.all([import('./koerper-lage'), import('./antwort-bild-gesundheit')]);
  const d = await koerperDaten(person, heute);
  const v = await verbindungSatz(person, d.spiegel);
  const f = tagesform(d.tage, heute);
  if (f.recovery === null && f.schlaf === null && f.strainGestern === null) return erfolg([`Tagesform heute: noch keine Werte für heute. ${KOERPER_OHNE_WERTE}`, v.satz].join('\n'));
  const bild = tagesformBild(f);
  const k = (n: number) => String(n).replace('.', ',');
  const karte = f.stufe === 'ruhig'
    ? 'Manni kann als Karte einen Erholungsblock vorbereiten: freie_zeit lesen, dann plan_block mit art „erholung“ (z. B. 30–60 Min. am Abend) — erst das Ja legt ihn in den Kalender.'
    : f.stufe === 'kraeftig'
      ? 'Manni kann als Karte einen Trainings- oder Fokusblock vorbereiten: freie_zeit lesen, dann plan_block (art „block“ für Training, „fokus“ für Arbeit) — erst das Ja legt ihn in den Kalender.'
      : 'Wenn die Person mag, bereitet Manni einen Block als Karte vor (freie_zeit, dann plan_block) — erst das Ja legt ihn in den Kalender.';
  return erfolg([
    `Tagesform heute (${heute}, eigene Werte; Quelle: ${d.quelle === 'whoop' ? 'WHOOP-Spiegel' : 'eigene Vitalwerte'}). ${TAGESFORM_HINWEIS} ${RAT} Formuliere es als Vorschlag für die Planung des Tages, nie als Befund; keine Diagnose, keine Ursache. Zwei, drei ruhige Sätze.`,
    `- Recovery heute: ${f.recovery !== null ? `${f.recovery} %` : 'kein Wert'}${f.recMittel !== null ? ` (dein Schnitt ${f.recMittel} %)` : ''}`,
    `- Schlaf letzte Nacht: ${f.schlaf !== null ? `${k(f.schlaf)} h` : 'kein Wert'}${f.bedarf !== null ? ` bei ${k(f.bedarf)} h Bedarf` : f.schlafMittel !== null ? ` (dein Schnitt ${k(f.schlafMittel)} h)` : ''}`,
    `- Strain gestern: ${f.strainGestern !== null ? k(f.strainGestern) : 'kein Wert'}${f.strainMittel !== null ? ` (dein Schnitt ${k(f.strainMittel)})` : ''}`,
    f.stufe ? `Einordnung gegen die eigene Grundlinie: ${TAGESFORM_WORT[f.stufe]} — ${TAGESFORM_SATZ[f.stufe]}${f.gruende.length ? ` (${f.gruende.join(', ')})` : ''}` : 'Einordnung: noch zu wenige eigene Werte (mindestens sieben Tage nötig) — nur die Zahlen nennen.',
    karte,
    `${v.satz} (Verbindungsstand nur nennen, wenn danach gefragt wird oder etwas zu tun ist — nicht an den Anfang der Antwort.)`,
  ].join('\n'), bild ? { bild } : undefined);
}

async function gesundheitLage(i: Record<string, unknown>, _o: string, person?: string, kontext?: WerkzeugKontext): Promise<WerkzeugRueckgabe> {
  if (!person) return fehlschlag('rechte', KEINE_PERSON);
  // 24.12. (Sicherheitsprüfung): streng „nur Privat“ wie die Karten (aktion-werkzeug) — ein Gespräch ohne festen Bereich bekommt keine Gesundheitswerte.
  if (kontext?.sicht !== 'privat') return fehlschlag('sperre', andererModusSatz('business'));
  const teil = (i.teil ?? 'woche') as GesundheitTeil;
  if (!GESUNDHEIT_TEILE.includes(teil)) return fehlschlag('eingabe', `Nicht ausgeführt: teil ist ${GESUNDHEIT_TEILE.map(t => `„${t}“`).join(', ')}.`);
  const [{ gesundheitAnKi }, { localDay }] = await Promise.all([import('@/lib/datenschutz/gesundheit-einwilligung'), import('@/lib/zeit')]);
  if (!(await gesundheitAnKi(person))) return fehlschlag('sperre', GESUNDHEIT_OHNE_EINWILLIGUNG);
  const heute = localDay();
  if (teil === 'plaene') return plaeneTeil(person, heute);
  if (teil === 'routinen') return routinenTeil(person, heute);
  if (teil === 'behandlungen') return behandlungenTeil(person, heute);
  if (teil === 'koerper') return koerperTeil(person, heute);
  if (teil === 'heute') return heuteTeil(person, heute);
  return wocheTeil(person, heute);
}

// ── Verdrahtung (Spread in werkzeuge.ts · register.ts · werkzeug-defs.ts) ───────────────────────────────────────────────

export const GESUNDHEIT_WERKZEUGE: Record<string, { gruppe: string; lauf: Lauf }> = {
  gesundheit_lage: { gruppe: 'gesundheit', lauf: gesundheitLage },
};

export const GESUNDHEIT_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>, person?: string) => Promise<Vorschau> }> = {
  gesundheit_lage: { gruppe: 'gesundheit', risiko: 'frei', vorschau: async i => ({ titel: 'Eigene Gesundheit lesen', nachher: String(i.teil ?? 'woche').slice(0, 20) }) },
};

export const GESUNDHEIT_WERKZEUG_DEFS = [
  {
    name: 'gesundheit_lage',
    description: 'Liest die EIGENE Gesundheit der Person (nur Modus Privat, nur mit ihrer Einwilligung) und zeigt ein Bild: teil „woche“ (Vorgabe) = „Wie geht es mir diese Woche?“ mit Schlaf, Recovery, Strain, Routinen und Erholung je Tag · „plaene“ = Gesundheitspläne (Reha, Wiedereinstieg, Gesundheitsziel) mit Stufen, Kennungen, nächstem Check-in · „routinen“ = Routinen der Woche als Raster mit Serie · „behandlungen“ = Behandlungsserien mit Terminen · „koerper“ = Körperwerte der letzten 30 Tage (WHOOP bzw. Morgen-Check): Recovery, HRV, Ruhepuls, Schlaf, Strain je mit Schnitt, letztem Wert und Trend, Schlafschuld, Trainings der letzten 14 Tage, Stand der WHOOP-Verbindung („Zeig mir meine WHOOP-Werte“, „Wie war mein Schlaf?“, „HRV-Trend“, „Wie viel hab ich trainiert?“) · „heute“ = Tagesform heute (Recovery, Schlaf gegen Bedarf, Strain gestern → ruhig · normal · kräftig gegen den eigenen Schnitt; „Wie fit bin ich heute?“, „Wie ist meine Recovery?“). Vergleiche nur mit dem eigenen Schnitt, nie mit Normwerten. Nutze es vor jeder Karte zu Plänen/Behandlungen (Kennungen). Keine Diagnose, kein Behandlungsrat — bei Behandlung: mit Ärztin/Arzt bzw. Therapie abstimmen.',
    input_schema: { type: 'object', properties: { teil: { type: 'string', enum: [...GESUNDHEIT_TEILE], description: 'Vorgabe woche' } }, required: [], additionalProperties: false },
  },
];
