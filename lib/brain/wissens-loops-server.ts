// ─── Brain: Wissens-Loops — Läufer und Bestand (22.12.) ─────────────────────────────────────────────────────────────────────────
// Regeln rein in lib/brain/wissens-loops.ts. Hier: Bestand `brain-loops--<haushalt>` (Einstellung mit Fassung/409, Laufstand, Tagesbudget),
// EIN Loop je Takt-Slot (`loopImTakt`), „Jetzt laufen“ (`loopJetzt`, nur Inhaber über die Route).
// Leitplanken: Ergebnis NUR als Vorschlag über `vorschlagAblegen` (`_inbox/zoe`, `einmalig` je Loop und Zeitraum) — nie in Notizen, nie überschreiben;
// geschrieben nur in einen erlaubten Vault (`vaultZiel`, nie der Mac-Vault); Web-Text und Vault-Material nur in `fremd()`; Modell-Aufrufe nur über
// `askText`/`askWithSearch` mit `ki`-Kontext (KI-Tor, Protokoll); fail-closed: ein unlesbarer Bestand oder Schalter sperrt.

import { loadJson, updateJson } from '@/lib/store/local-db';
import { localDay } from '@/lib/zeit';
import {
  WISSENS_LOOPS, loopVon, ohneModell, sperreFuer, naechsterLoop, zeitraumVon, zeitraumName, taktVon, bestandSaeubern, einstellungAnwenden,
  systemText, auftragText, notizenAusAntwort, vorschlagTitel, vorschlagText, quelleVon, vaultPflegeBefunde, pflegeText, loopInSicht, loopInArt,
  LOOP_ERSTELLER, LOOP_GRENZEN, FEHLER_MAX_TAG, TAKT_NAME, BEREICH_NAME, loopAusQuelle,
  type WissensLoop, type LoopBestand, type LaufLage, type LoopLaufStand, type EinstellungAenderung, type AenderungErgebnis, type PflegeNotiz, type LoopNotiz,
} from './wissens-loops';

export const bestandName = (haushalt: string) => `brain-loops--${haushalt.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^-+/, '') || 'ohne-haushalt'}`;

/** Bestand lesen — Lesefehler werfen (fail-closed), fehlend = Vorgabe. */
export async function loopsLesen(haushalt: string): Promise<LoopBestand> {
  return bestandSaeubern(await loadJson<LoopBestand>(bestandName(haushalt)));
}

/** Einstellung ändern (Inhaber, Fassung/409). */
export async function loopsEinstellen(haushalt: string, a: EinstellungAenderung, von: string): Promise<AenderungErgebnis> {
  let ergebnis: AenderungErgebnis = { ok: false, status: 400, fehler: 'Nicht gespeichert.' };
  await updateJson<LoopBestand>(bestandName(haushalt), roh => {
    const b = bestandSaeubern(roh);
    ergebnis = einstellungAnwenden(b, a, von, new Date().toISOString());
    return ergebnis.ok ? ergebnis.bestand : (roh as LoopBestand);
  });
  return ergebnis;
}

async function lage(jetzt: Date): Promise<LaufLage> {
  const [{ kiSchalterFuer }, { instanzArt }, { hasAnthropicKey, guthabenLeer }] = await Promise.all([
    import('@/lib/datenschutz/ki-einstellungen'), import('@/lib/instanz/art'), import('@/lib/anthropic'),
  ]);
  // Schalter der Instanz (Person null) — fail-closed: ein Lesefehler wirft und der Lauf fällt aus.
  const s = await kiSchalterFuer(null);
  return { heute: localDay(jetzt), jetzt, hintergrundKi: !!s.hintergrund, websuche: !!s.websuche, art: instanzArt(), modellDa: hasAnthropicKey() && !guthabenLeer() };
}

async function modelle(): Promise<{ schnell: string; ausgewogen: string }> {
  const [{ stufenModelle }, { ladeKiEinstellungen }] = await Promise.all([import('@/lib/ki/modelle'), import('@/lib/datenschutz/ki-einstellungen')]);
  const d = await ladeKiEinstellungen();
  return stufenModelle(process.env, d?.instanz?.modellStufen ?? null);
}

export interface LoopErgebnis { ok: boolean; loop?: string; status: NonNullable<LoopLaufStand['status']>; text: string; vorschlaege?: string[]; zeichen?: number }

/** Takt: höchstens EIN Loop je Slot. Ohne Haushalt/ohne fälligen Loop: still „uebersprungen“. */
export async function loopImTakt(jetzt = new Date(), id?: string): Promise<LoopErgebnis> {
  const { haushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
  const h = await haushaltDesInhabers();
  if (!h) return { ok: true, status: 'uebersprungen', text: 'Kein Haushalt — keine Loops.' };
  const b = await loopsLesen(h);
  const la = await lage(jetzt);
  // Mit Kennung (vom Takt eingereiht): genau dieser, wenn er noch darf (ohne Abstandsregel — der Slot ist der eingereihte Auftrag).
  const gewuenscht = id ? loopVon(id) : null;
  if (id && !gewuenscht) return { ok: true, status: 'uebersprungen', text: 'Unbekannter Loop.' };
  const l = gewuenscht ?? naechsterLoop(b, la);
  if (!l) return { ok: true, status: 'uebersprungen', text: 'Kein Wissens-Loop fällig.' };
  return loopLaufen(h, l, jetzt, false);
}

/** Für den Takt: Kennung des nächsten fälligen Loops — oder null (liest nur). */
export async function naechsterLoopFuer(haushalt: string, jetzt = new Date()): Promise<string | null> {
  return naechsterLoop(await loopsLesen(haushalt), await lage(jetzt))?.id ?? null;
}

/** „Jetzt laufen“ von Hand (Inhaber). Übergeht an/aus, Zeitraum und den Hintergrund-Schalter — nicht Web-Suche, Budget, Instanz-Art. */
export async function loopJetzt(haushalt: string, id: string, jetzt = new Date()): Promise<LoopErgebnis> {
  const l = loopVon(id);
  if (!l) return { ok: false, status: 'fehler', text: 'Unbekannter Loop.' };
  return loopLaufen(haushalt, l, jetzt, true);
}

async function loopLaufen(haushalt: string, l: WissensLoop, jetzt: Date, erzwingen: boolean): Promise<LoopErgebnis> {
  const la = await lage(jetzt);
  const b = await loopsLesen(haushalt);
  const sperre = sperreFuer(l, b, la, erzwingen);
  if (sperre) return { ok: false, loop: l.id, status: 'gesperrt', text: `${l.titel}: ${sperre}.` };
  const { vaultZiel } = await import('./vault-ziel');
  const ziel = vaultZiel();
  if (!ziel.ok) return { ok: false, loop: l.id, status: 'gesperrt', text: `${l.titel}: ${ziel.grund}` };

  const takt = taktVon(l, b.einstellung);
  const start = zeitraumVon(takt, la.heute);
  const zeitraum = zeitraumName(takt, start);
  // Slot sofort belegen (Abstand), bevor teure Arbeit läuft — zwei Takte starten nie denselben Loop.
  await updateJson<LoopBestand>(bestandName(haushalt), roh => ({ ...bestandSaeubern(roh), letzterTakt: jetzt.toISOString() }));

  let r: LoopErgebnis;
  try {
    r = ohneModell(l) ? await pflegeLauf(l, start, zeitraum, la.heute) : await modellLauf(l, b, start, zeitraum, la, erzwingen);
  } catch (e) {
    r = { ok: false, loop: l.id, status: 'fehler', text: `${l.titel}: ${e instanceof Error ? e.message.slice(0, 160) : 'Fehler'}` };
  }
  await laufFesthalten(haushalt, l, r, start, la);
  return r;
}

async function laufFesthalten(haushalt: string, l: WissensLoop, r: LoopErgebnis, start: string, la: LaufLage): Promise<void> {
  await updateJson<LoopBestand>(bestandName(haushalt), roh => {
    const b = bestandSaeubern(roh);
    const alt = b.laeufe[l.id] ?? {};
    const jetzt = la.jetzt.toISOString();
    const heute = b.heute?.tag === la.heute ? b.heute : { tag: la.heute, laeufe: 0, zeichen: 0 };
    const zaehlt = !ohneModell(l) && (r.zeichen ?? 0) > 0;
    const fehler = r.status === 'fehler'
      ? { tag: la.heute, anzahl: alt.fehler?.tag === la.heute ? Math.min(alt.fehler.anzahl + 1, FEHLER_MAX_TAG) : 1, zuletzt: jetzt }
      : undefined;
    const fertig = r.status === 'ok' || r.status === 'leer';
    const neu: LoopLaufStand = {
      ...(fertig ? { zeitraum: start } : alt.zeitraum ? { zeitraum: alt.zeitraum } : {}),
      zuletzt: jetzt, status: r.status, ergebnis: r.text.slice(0, 300),
      ...(r.vorschlaege?.length ? { vorschlaege: r.vorschlaege } : alt.vorschlaege ? { vorschlaege: alt.vorschlaege } : {}),
      ...(fehler ? { fehler } : {}),
    };
    return {
      ...b, laeufe: { ...b.laeufe, [l.id]: neu },
      heute: zaehlt ? { tag: la.heute, laeufe: heute.laeufe + 1, zeichen: heute.zeichen + (r.zeichen ?? 0) } : heute,
    };
  });
}

async function ablegen(l: WissensLoop, notizen: LoopNotiz[], start: string, zeitraum: string, heute: string): Promise<string[]> {
  const { vorschlagAblegen } = await import('./inbox');
  const ids: string[] = [];
  for (const n of notizen) {
    const v = await vorschlagAblegen({
      titel: vorschlagTitel(l, n, zeitraum), text: vorschlagText(l, n, zeitraum), ziel: 'neu', zielOrdner: l.zielOrdner,
      begruendung: `Wissens-Loop „${l.titel}“ (${TAKT_NAME[l.takt]}, ${BEREICH_NAME[l.bereich]}) — automatisch recherchiert, bitte prüfen.`,
      quelle: quelleVon(l, n.quellen.length), vertraulichkeit: 'gemeinsam', erstelltVon: LOOP_ERSTELLER,
    }, { tag: l.art === 'koepfe' ? heute : start, einmalig: true });
    if (!v.ok) throw new Error(v.fehler ?? 'Vorschlag nicht abgelegt');
    if (v.id) ids.push(v.id);
  }
  return ids;
}

// ── Modell-Loops ────────────────────────────────────────────────────────────────────────────────────────────────────────────

async function modellLauf(l: WissensLoop, b: LoopBestand, start: string, zeitraum: string, la: LaufLage, vonHand: boolean): Promise<LoopErgebnis> {
  const { askText, askWithSearch, fremd, FREMD_REGEL, extractJson, kiGesperrt, kiSperrText } = await import('@/lib/anthropic');
  const zusatz: string[] = [];
  const vorhanden: string[] = [];
  if (l.art === 'koepfe') {
    const k = await koepfeMaterial(l);
    vorhanden.push(...k.titel);
    zusatz.push(fremd('Vault: vorhandene Köpfe (VORHANDEN)', k.titel.join('\n') || '(noch keine)'));
    if (k.beispiel) zusatz.push(fremd('Vault: Beispiel-Notiz (BEISPIEL, nur Format)', k.beispiel));
  } else if (l.art === 'leitsaetze') {
    // Nur Funde der Recherche und Köpfe — nie die eigenen Prüffragen oder die Vault-Pflege.
    const f = (await fundeLesen(la.heute)).filter(x => { const q = loopVon(x.loop); return q?.art === 'recherche' || q?.art === 'koepfe'; });
    if (!f.length) return { ok: true, loop: l.id, status: 'leer', text: `${l.titel}: keine neuen Funde der Loops — nichts zu verdichten.` };
    let funde = '';
    for (const x of f) { const t = `### ${x.titel}\n${x.text}\n\n`; if (funde.length + t.length > LOOP_GRENZEN.fundeZeichen) break; funde += t; }
    zusatz.push(fremd('Wissens-Loops: Funde (FUNDE)', funde));
  } else {
    // Titel der offenen Vorschläge dieses Loops — damit nichts doppelt kommt.
    vorhanden.push(...(await fundeLesen(la.heute)).filter(x => x.loop === l.id).map(x => x.titel));
  }
  const user = [auftragText(l, zeitraum, b.einstellung.standort), ...zusatz].join('\n\n');
  const system = systemText(l, la.heute, FREMD_REGEL);
  const m = await modelle();
  const opts = {
    system, user, maxTokens: l.maxNotizen > 1 ? 6000 : 3500, zweck: `wissens-loop:${l.id}`, model: m[l.stufe], timeoutMs: 150_000, effort: 'low' as const,
    ...(l.mitWeb ? { webMaxUses: 5 } : {}),
  };
  const ki = { lauf: (vonHand ? 'aufruf' : 'hintergrund') as 'aufruf' | 'hintergrund', person: null, kategorien: [...l.kategorien] };
  const antwort = l.mitWeb ? await askWithSearch({ ...opts, ki }) : await askText({ ...opts, ki });
  if (kiGesperrt(antwort)) return { ok: false, loop: l.id, status: 'gesperrt', text: `${l.titel}: ${kiSperrText(antwort)}` };
  if (!antwort.ok) return { ok: false, loop: l.id, status: 'fehler', text: `${l.titel}: Modell nicht erreichbar.` };
  if (l.mitWeb && !(antwort as { webUsed?: boolean }).webUsed) return { ok: false, loop: l.id, status: 'fehler', text: `${l.titel}: Web-Suche nicht verfügbar — nichts abgelegt.`, zeichen: system.length + user.length + antwort.text.length };
  const zeichen = system.length + user.length + antwort.text.length;
  const { notizen, verworfen } = notizenAusAntwort(l, extractJson(antwort.text), vorhanden);
  if (!notizen.length) return { ok: true, loop: l.id, status: 'leer', text: `${l.titel}: nichts Belastbares gefunden${verworfen ? ` (${verworfen} ohne Beleg oder doppelt verworfen)` : ''}.`, zeichen };
  const ids = await ablegen(l, notizen, start, zeitraum, la.heute);
  return { ok: true, loop: l.id, status: 'ok', text: `${l.titel}: ${notizen.length} Vorschlag${notizen.length === 1 ? '' : 'e'} in der Inbox${verworfen ? ` · ${verworfen} verworfen` : ''}.`, vorschlaege: ids, zeichen };
}

/** Titel der Köpfe im Zielordner und eine Beispiel-Notiz (nur nicht-private). */
async function koepfeMaterial(l: WissensLoop): Promise<{ titel: string[]; beispiel: string | null }> {
  const { bestand, brainPraefix, notiz, AGENT } = await import('@/lib/manni/vault');
  const praefix = brainPraefix(l.zielOrdner);
  const hier = (await bestand()).notizen.filter(n => n.id.startsWith(praefix) && n.scope !== 'privat');
  const titel = hier.map(n => n.anzeige || n.titel).slice(0, LOOP_GRENZEN.vorhandenMax);
  // Offene Loop-Vorschläge zählen auch als vorhanden.
  titel.push(...(await fundeLesen(localDay())).filter(x => x.loop === l.id).map(x => x.titel));
  const erstes = hier.find(n => !/^00[_ ]|index/i.test(n.titel));
  let beispiel: string | null = null;
  if (erstes) { const v = await notiz(erstes.id, LOOP_GRENZEN.beispielZeichen, AGENT); beispiel = v.ok ? v.text ?? null : null; }
  return { titel, beispiel };
}

export interface Fund { id: string; loop: string; titel: string; text: string; status: 'offen' | 'angenommen'; am: string }

/** Funde der Loops der letzten Tage (offen + angenommen), Systemsicht — nie privat. */
export async function fundeLesen(heute: string, tage = 14): Promise<Fund[]> {
  const { vorschlaegeLesen } = await import('./inbox');
  const { AGENT } = await import('@/lib/manni/vault');
  const grenze = new Date(Date.parse(`${heute}T12:00:00Z`) - tage * 864e5).toISOString().slice(0, 10);
  const raus: Fund[] = [];
  for (const welche of ['offen', 'erledigt'] as const) {
    for (const v of await vorschlaegeLesen(AGENT, welche)) {
      const loop = loopAusQuelle(v.quelle);
      if (!loop || v.erstelltAm < grenze) continue;
      raus.push({ id: v.id, loop, titel: v.titel, text: v.text, status: welche === 'offen' ? 'offen' : 'angenommen', am: v.entschiedenAm ?? v.erstelltAm });
    }
  }
  return raus.sort((a, b) => b.am.localeCompare(a.am));
}

// ── Vault-Pflege (ohne Modell) ──────────────────────────────────────────────────────────────────────────────────────────────

async function pflegeLauf(l: WissensLoop, start: string, zeitraum: string, heute: string): Promise<LoopErgebnis> {
  const [{ bestand, brainPfadVon }, { notizZiele }] = await Promise.all([import('@/lib/manni/vault'), import('./kugel-server')]);
  const alle = (await bestand(true)).notizen;
  const aufloesen = notizZiele(alle);
  const sichtbar: PflegeNotiz[] = alle.filter(n => n.scope !== 'privat').map(n => {
    const rel = brainPfadVon(n.id) ?? n.id;
    return { id: n.id, titel: n.anzeige || n.titel, ordner: rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '', typ: n.typ, stand: n.stand, groesse: n.groesse, verweise: [...n.verweise] };
  });
  const text = pflegeText(vaultPflegeBefunde(sichtbar, (link, q) => aufloesen(link, q), heute));
  if (!text) return { ok: true, loop: l.id, status: 'leer', text: `${l.titel}: Vault sauber — nichts vorzuschlagen.` };
  const ids = await ablegen(l, [{ titel: l.titel, text, quellen: [] }], start, zeitraum, heute);
  return { ok: true, loop: l.id, status: 'ok', text: `${l.titel}: Vorschlag mit Befunden in der Inbox.`, vorschlaege: ids };
}

// ── Für Route und Brain-Chat ────────────────────────────────────────────────────────────────────────────────────────────────

export interface LoopZeile {
  id: string; titel: string; bereich: WissensLoop['bereich']; takt: WissensLoop['takt']; taktVorgabe: WissensLoop['takt']; an: boolean;
  mitWeb: boolean; ohneModell: boolean; zielOrdner: string; braucht?: 'standort';
  zuletzt?: string; status?: LoopLaufStand['status']; ergebnis?: string; sperre: string | null;
}

/** Stand für die Oberfläche — gefiltert nach Sicht UND Instanz-Art (serverseitig). */
export async function loopsStand(haushalt: string, sicht: 'privat' | 'business' | null, jetzt = new Date()) {
  const b = await loopsLesen(haushalt);
  const la = await lage(jetzt);
  const zeilen: LoopZeile[] = WISSENS_LOOPS.filter(l => loopInSicht(l, sicht) && loopInArt(l, la.art)).map(l => {
    const s = b.laeufe[l.id] ?? {};
    return {
      id: l.id, titel: l.titel, bereich: l.bereich, takt: taktVon(l, b.einstellung), taktVorgabe: l.takt, an: !!b.einstellung.loops[l.id]?.an,
      mitWeb: l.mitWeb, ohneModell: ohneModell(l), zielOrdner: l.zielOrdner, ...(l.braucht ? { braucht: l.braucht } : {}),
      ...(s.zuletzt ? { zuletzt: s.zuletzt } : {}), ...(s.status ? { status: s.status } : {}), ...(s.ergebnis ? { ergebnis: s.ergebnis } : {}),
      sperre: sperreFuer(l, b, la),
    };
  });
  return {
    fassung: b.fassung, budget: b.einstellung.budget, standort: b.einstellung.standort ?? '',
    heute: b.heute?.tag === la.heute ? b.heute : { tag: la.heute, laeufe: 0, zeichen: 0 },
    schalter: { hintergrundKi: la.hintergrundKi, websuche: la.websuche, modellDa: la.modellDa },
    loops: zeilen,
  };
}

/**
 * Für den Brain-Chat (nur lesend): die Funde der Loops der letzten Tage als Text — offene (zum Annehmen in Brain › Inbox) und angenommene,
 * je mit Loop, Stand und ihren Fundstellen. Der Aufrufer kapselt das in `fremd()` (Web-Inhalte). Leer → null.
 */
export async function loopFundeFuerChat(heute = localDay(), tage = 14, sicht?: 'privat' | 'business' | null): Promise<string | null> {
  // 22.12. (Härtung 1/2): Funde nur aus Loops der Sicht — Business sieht nie Funde von Privat-Loops und umgekehrt (`loopInSicht`); ohne Sicht (null,
  // Route ohne ?space=) nur Loops für beide Bereiche. `undefined` = interne Aufrufer ohne Sichtfrage.
  const f = (await fundeLesen(heute, tage)).filter(x => { const l = loopVon(x.loop); if (sicht === undefined) return true; if (!l) return false; return sicht === null ? l.bereich === 'beide' : loopInSicht(l, sicht); });
  if (!f.length) return null;
  const zeile = (x: Fund) => {
    const l = loopVon(x.loop);
    const quellen = Array.from(new Set(x.text.match(/https?:\/\/[^\s<>()"'\]\[]+/g) ?? [])).slice(0, 5);
    const kern = x.text.replace(/^>.*$/gm, '').replace(/## Fundstellen[\s\S]*$/, '').replace(/\s+/g, ' ').trim().slice(0, 600);
    return `FUND ${x.id}\nTITEL ${x.titel} · Loop: ${l?.titel ?? x.loop} · ${x.status === 'offen' ? 'OFFEN (wartet in Brain › Inbox auf Annahme)' : 'ANGENOMMEN (steht im Brain)'} · ${x.am}\n${kern}${quellen.length ? `\nFUNDSTELLEN ${quellen.join(' ')}` : ''}`;
  };
  let raus = `${f.length} Funde der Wissens-Loops (letzte ${tage} Tage, neueste zuerst):\n\n`;
  for (const x of f) { const z = `${zeile(x)}\n\n───\n\n`; if (raus.length + z.length > 14_000) break; raus += z; }
  return raus;
}
