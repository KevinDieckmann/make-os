// ─── Manni: Lieferung lesen — Teile „treppe · analyse · bibliothek · neukunden“ von `lieferung_lage` (19.12., MANNI_ABDECKUNG.md › Runde 2 › L) ───
// Liefert die KENNUNGEN für die Aktionen aus lib/manni/aktionen/lieferung.ts. Gelesen wird über die offiziellen Routen wie ein Klick der Person
// (`x-make-user`, im Prozess, `?space=business`) — dieselben Rechte und dieselbe Sicht wie die Oberfläche. NUR Business (der Aufrufer
// `lieferungLage` lehnt den Modus Privat ab). Die Antwort trägt Kopfzeile (nur Kennungen/Zahlen) + gekapselten Block (Titel sind Daten):
//   · treppe     — Stufen (Kennung, Name) und je Mandat Stufe, Lieferobjekte (offen/erledigt), nächster Schritt, Report fällig/erstellt/gesendet
//   · analyse    — braucht `mandat`: Dossier da? F1/F2/Prüfung, je Agent Zustand und SCHÄTZUNG in Cent (ca. · höchstens), Läufe (Kennung, Status)
//   · bibliothek — Bausteine (Kennung, Art, Titel), Rituale, Paket-Vorlagen, Produkte mit Zuordnung, Takt-Einstellungen
//   · neukunden  — Karten „Neuer Kunde“ aus Brevo (Kennung, Status, ob eine Firma am Deal hängt; der Deal-Name nur im Block, nie ein Betrag)
// Nie Kunde, Personen, Dossier-Inhalte, Beträge von Mandaten — die zeigt die Bühne. Rein + getestet: die `…Text`-Funktionen.

export const LIEFERUNG_TEILE = ['treppe', 'analyse', 'bibliothek', 'neukunden'] as const;
export type LieferungTeil = (typeof LIEFERUNG_TEILE)[number];
const ZEILEN = 40;
const MANDAT = /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/;

type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
const ROUTEN = {
  '/api/crm/treppe': () => import('@/app/api/crm/treppe/route'),
  '/api/fulfillment': () => import('@/app/api/fulfillment/route'),
  '/api/fulfillment/dossier': () => import('@/app/api/fulfillment/dossier/route'),
  '/api/fulfillment/analyse': () => import('@/app/api/fulfillment/analyse/route'),
  '/api/brevo/gewonnen': () => import('@/app/api/brevo/gewonnen/route'),
  '/api/fulfillment/personen': () => import('@/app/api/fulfillment/personen/route'),
} as const;

async function lesen(route: keyof typeof ROUTEN, person: string, abfrage = ''): Promise<{ status: number; json: Record<string, unknown> }> {
  const handler = (await ROUTEN[route]()).GET as Handler;
  const res = await handler(new Request(`http://intern${route}${abfrage ? `?${abfrage}` : ''}`, { headers: { 'x-make-user': person } }), { params: Promise.resolve({}) });
  let json: Record<string, unknown> = {};
  try { json = await res.json() as Record<string, unknown>; } catch { /* leer */ }
  return { status: res.status, json };
}

const obj = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? x as Record<string, unknown> : {});
const liste = (x: unknown): Record<string, unknown>[] => (Array.isArray(x) ? x.filter((y): y is Record<string, unknown> => !!y && typeof y === 'object') : []);
const kurz = (s: unknown, n = 80) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const mehr = (n: number, was: string) => (n > ZEILEN ? `\n… und ${n - ZEILEN} weitere ${was} (Bühne).` : '');

export interface TeilAntwort { ok: true; kopf: string; inhalt: string }
export interface TeilFehler { ok: false; status: number; fehler: string }
const nein = (status: number, was: string): TeilFehler => ({ ok: false, status, fehler: status === 401 || status === 403 ? `${was} ist für dieses Konto nicht freigegeben.` : status === 404 ? `${was}: nicht (mehr) da.` : `${was} gerade nicht lesbar (${status}).` });

/** Personenkarten eines Mandats als Kennungs-Zeilen (rein) — nie Name, Funktion oder Angaben der Person. */
export function personenKartenText(json: Record<string, unknown>): string {
  const k = liste(json.karten);
  if (!k.length) return '\nPersonenkarten: keine.';
  const art14 = (x: unknown) => { const o = obj(x); return o.stufe ? `${kurz(o.stufe, 20)}${typeof o.faelligAm === 'string' ? ` (fällig ${kurz(o.faelligAm, 10)})` : ''}` : '—'; };
  return `\nPersonenkarten (Aktionen mandat_person_pruefen · mandat_person_art14 · mandat_person_verknuepfen):${k.slice(0, ZEILEN).map(x => `\n- karte=${kurz(x.id, 80)} · ${kurz(x.status, 20) || 'offen'} · Mängel ${Array.isArray(x.maengel) ? x.maengel.length : 0} · Art. 14 ${art14(x.art14Stand)} · ${x.kontaktId ? 'Kontakt verknüpft' : 'ohne Kontakt'}`).join('')}${mehr(k.length, 'Karten')}`;
}

// ── Rein ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Die Treppe als Text: Stufen mit Kennung, je Mandat Stufe · Lieferobjekte · nächster Schritt · Report. Kein Kunde, kein Preis. */
export function treppeText(json: Record<string, unknown>, mandat?: string): string {
  const stufen = liste(obj(json.katalog).stufen).length ? liste(obj(json.katalog).stufen) : liste(obj(json.datei).stufen);
  const alle = liste(json.kunden).filter(k => typeof k.mandatId === 'string');
  const kunden = mandat ? alle.filter(k => k.mandatId === mandat) : alle;
  const zeile = (k: Record<string, unknown>) => {
    const s = obj(k.stufe), n = obj(k.naechster), r = obj(k.report);
    const lo = liste(k.lieferobjekte);
    const teile = [
      s.id ? `Stufe ${String(s.id)} „${kurz(s.name, 40)}“` : 'ohne Stufe',
      lo.length ? `Lieferobjekte ${lo.filter(x => x.erledigt === true).length}/${lo.length}` : '',
      n.text ? `nächster Schritt „${kurz(n.text, 80)}“ am ${String(n.datum ?? '—')}${n.ueberfaellig === true ? ' ÜBERFÄLLIG' : ''}` : 'kein nächster Schritt',
      `Report ${r.faellig === true ? 'FÄLLIG' : 'nicht fällig'}${r.erstelltAm ? ` · erstellt ${String(r.erstelltAm).slice(0, 10)}` : ''}${r.gesendetAm ? ` · gesendet ${String(r.gesendetAm).slice(0, 10)}` : ''}`,
    ].filter(Boolean);
    const offen = mandat ? lo.map(x => `\n    ${x.erledigt === true ? '[x]' : '[ ]'} ${kurz(x.was, 160)}`).join('') : '';
    return `- Mandat ${String(k.mandatId)} — ${teile.join(' · ')}${offen}`;
  };
  const st = stufen.length ? `STUFEN: ${stufen.slice(0, ZEILEN).map(s => `${String(s.id)} „${kurz(s.name, 40)}“`).join(' · ')}` : 'STUFEN: noch keine.';
  const kopf = mandat ? `FORTSCHRITT Mandat ${mandat}:` : `FORTSCHRITT (${kunden.length} Mandate):`;
  return `${st}\n${kopf}\n${kunden.slice(0, ZEILEN).map(zeile).join('\n') || (mandat ? '— dieses Mandat steht nicht in der Treppe dieser Sicht (kein aktives Business-Mandat).' : '— kein aktives Mandat.')}${mehr(kunden.length, 'Mandate')}\nÄndern: aktion_vorbereiten treppe_lieferobjekt (was wörtlich) · treppe_fortschritt (stufe, schritt) · report_erstellen · treppe_report_gesendet.`;
}

/** Die Analyse eines Mandats: Freigaben, je Agent Zustand und Schätzung in Cent, Läufe. Keine Inhalte, keine Namen. */
export function analyseText(mandat: string, dossier: Record<string, unknown> | null, lage: Record<string, unknown> | null): string {
  if (!dossier) return `ANALYSE Mandat ${mandat}: noch kein Dossier. Anlegen: aktion_vorbereiten dossier_anlegen (mandat).`;
  const p = obj(dossier.pruefung);
  const kopf = `ANALYSE Mandat ${mandat}: Dossier da · Interessenabwägung ${dossier.interessenabwaegung ? 'eingetragen' : 'FEHLT'} · F1 ${dossier.f1 ? 'ja' : 'nein'} · Prüfung ${dossier.pruefung ? (p.bestanden === true ? 'bestanden' : 'nicht bestanden') : 'noch nicht'} · F2 ${dossier.f2 ? 'ja' : 'nein'}`;
  if (!lage) return `${kopf}\nAgenten gerade nicht lesbar.`;
  const agent = (a: Record<string, unknown>) => {
    const s = obj(a.schaetzung);
    const kosten = s.quelle === 'ohne-kosten' ? 'ohne Kosten (bestaetigtCent 0)' : `ca. ${String(s.cent ?? '?')} Cent · höchstens ${String(s.hoechstensCent ?? '?')} Cent`;
    const gr = Array.isArray(a.gruende) && a.gruende.length ? ` · gesperrt: ${a.gruende.map(g => kurz(g, 120)).join(' | ')}` : '';
    const fu = liste(a.funktionen).length ? ` · Funktionen: ${liste(a.funktionen).map(f => `„${kurz(f.funktion, 40)}“ ${String(f.zustand ?? '')}`).join(', ')}` : '';
    return `- ${String(a.id)} „${kurz(a.name, 50)}“ — ${String(a.zustand ?? '—')} · ${kosten} · bisher ${String(a.laeufe ?? 0)} Lauf/Läufe${a.grundNoetig === true ? ' · weiterer Lauf nur mit Grund' : ''}${gr}${fu}`;
  };
  const lauf = (l: Record<string, unknown>) => `- ${String(l.id)} · ${String(l.agent ?? '').toUpperCase()} · ${String(l.status ?? '—')}${l.funktion ? ` · Funktion „${kurz(l.funktion, 40)}“` : ''}`;
  const laeufe = liste(lage.laeufe);
  const g = obj(lage.gleichzeitig);
  return `${kopf}\nAGENTEN (Schätzung je Lauf; laufend ${String(g.laufend ?? 0)} von höchstens ${String(g.max ?? '?')}):\n${liste(lage.agenten).map(agent).join('\n') || '— keine.'}\nLÄUFE (${laeufe.length}):\n${laeufe.slice(-ZEILEN).map(lauf).join('\n') || '— noch keine.'}\nStarten: aktion_vorbereiten analyse_starten (mandat, agent, bestaetigtCent = „höchstens“ dieses Agenten) — je Lauf eine Karte, der Betrag steht an der Karte. Ergebnisse liest die Person auf der Bühne; übernehmen/verwerfen: dossier_lauf_uebernehmen · dossier_lauf_verwerfen.`;
}

/** Bibliothek und Einstellungen des Fulfillments: Kennungen und eigene Titel. */
export function bibliothekText(json: Record<string, unknown>): string {
  const b = liste(json.bausteine), r = liste(json.rituale), p = liste(json.prozesse).filter(x => x.art === 'paket'), l = liste(json.leistungen);
  const zu = obj(json.zuordnung), e = obj(json.einstellungen);
  const marken = (x: Record<string, unknown>) => [x.nurIntern === true ? 'nur intern' : '', x.rechtOffen === true ? 'Rechtsprüfung offen' : '', x.vorVerkaufOffen === true ? 'Prüfung vor Verkauf offen' : ''].filter(Boolean).join(', ');
  return [
    `BAUSTEINE (${b.length}):`, b.slice(0, ZEILEN).map(x => `- ${String(x.id)} · ${String(x.art ?? '')} · „${kurz(x.titel, 80)}“${marken(x) ? ` · ${marken(x)}` : ''}`).join('\n') || '— keine.', mehr(b.length, 'Bausteine').trim(),
    `RITUALE (${r.length}): ${r.slice(0, ZEILEN).map(x => `${String(x.id)} „${kurz(x.titel, 60)}“ ${String(x.rhythmus ?? '')}`).join(' · ') || '— keine.'}`,
    `ABLÄUFE DER LIEFERUNG (Pakete, ${p.length}): ${p.slice(0, ZEILEN).map(x => `${String(x.id)} „${kurz(x.titel, 60)}“`).join(' · ') || '— keine.'}`,
    `PRODUKTE (${l.length}): ${l.slice(0, ZEILEN).map(x => `${String(x.id)} „${kurz(x.name, 60)}“${obj(zu[String(x.id)]).vorlageId ? ` → ${String(obj(zu[String(x.id)]).vorlageId)}` : ' → kein Ablauf'}`).join(' · ') || '— keine.'}`,
    `TAKT: Willkommen überfällig nach ${String(e.willkommenStunden ?? '—')} Stunden · Nachsorge an Tag ${Array.isArray(e.nachsorgeTage) ? e.nachsorgeTage.join(', ') : '—'}`,
    'Ändern: aktion_vorbereiten baustein_anlegen · baustein_aendern · baustein_geprueft · ritual_anlegen · produkt_ablauf_zuordnen · lieferung_einstellungen · onboarding_aus · analyse_zusatz.',
  ].filter(Boolean).join('\n');
}

/** Karten „Neuer Kunde“ aus Brevo: Kennung, Status, ob eine Firma am Deal hängt. Nie ein Betrag, nie eine Person. */
export function neukundenText(json: Record<string, unknown>): string {
  const k = liste(json.karten).filter(x => typeof x.id === 'string');
  const offen = k.filter(x => x.status === 'offen');
  const zeile = (x: Record<string, unknown>) => `- ${String(x.id)} · ${String(x.status ?? '—')} · Deal „${kurz(x.dealName, 80)}“ · ${x.firma ? 'Firma am Deal' : 'OHNE Firma (beim Start „firma“ angeben)'}${obj(x.gestartet).mandatId ? ` · Mandat ${String(obj(x.gestartet).mandatId)}` : ''}`;
  return `NEUE KUNDEN AUS BREVO (${k.length}, davon ${offen.length} offen) · Vorgabe-Gesellschaft ${json.gesellschaft ? String(json.gesellschaft) : '— (beim Start „gesellschaft“ angeben)'}:\n${[...offen, ...k.filter(x => x.status !== 'offen')].slice(0, ZEILEN).map(zeile).join('\n') || '— keine Karte.'}${mehr(k.length, 'Karten')}\nStarten bzw. verwerfen: aktion_vorbereiten neukunde_projekt_starten · neukunde_verwerfen (id) — nur mit dem Klick der Person.`;
}

// ── Server ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function lieferungTeilLesen(teil: LieferungTeil, person: string, mandat?: string): Promise<TeilAntwort | TeilFehler> {
  if (mandat !== undefined && !MANDAT.test(mandat)) return { ok: false, status: 400, fehler: 'Kennung des Mandats passt nicht.' };
  if (teil === 'treppe') {
    const r = await lesen('/api/crm/treppe', person, 'space=business');
    if (r.status >= 400) return nein(r.status, 'Die Leistungstreppe');
    return { ok: true, kopf: `LEISTUNGSTREPPE · ${liste(r.json.kunden).length} Mandate${mandat ? ` · Mandat ${mandat}` : ''}`, inhalt: treppeText(r.json, mandat) };
  }
  if (teil === 'analyse') {
    if (!mandat) return { ok: false, status: 400, fehler: 'Für teil „analyse“ die Kennung des Mandats angeben (mandat).' };
    const q = `m=${encodeURIComponent(mandat)}&space=business`;
    const d = await lesen('/api/fulfillment/dossier', person, q);
    if (d.status >= 400) return nein(d.status, 'Das Dossier');
    const dossier = d.json.dossier && typeof d.json.dossier === 'object' ? obj(d.json.dossier) : null;
    const a = dossier ? await lesen('/api/fulfillment/analyse', person, q) : null;
    // 24.12. (Ausbau mt): die Personenkarten des Mandats — NUR Kennung, Status, Zahl der Mängel, Art.-14-Stand, ob ein Kontakt verknüpft ist (nie Name,
    // Funktion, Angaben). Ohne Zugang zum Personenteil (Konto „nur Business“) fehlt der Abschnitt; dafür sind die Aktionen mandat_person_*.
    const p = dossier ? await lesen('/api/fulfillment/personen', person, `m=${encodeURIComponent(mandat)}`) : null;
    return { ok: true, kopf: `ANALYSE Mandat ${mandat} · ${dossier ? 'Dossier da' : 'kein Dossier'}`, inhalt: analyseText(mandat, dossier, a && a.status < 400 ? a.json : null) + (p && p.status < 400 ? personenKartenText(p.json) : '') };
  }
  if (teil === 'bibliothek') {
    const r = await lesen('/api/fulfillment', person, 'space=business');
    if (r.status >= 400) return nein(r.status, 'Das Fulfillment');
    return { ok: true, kopf: `FULFILLMENT-BIBLIOTHEK · ${liste(r.json.bausteine).length} Bausteine · ${liste(r.json.rituale).length} Rituale`, inhalt: bibliothekText(r.json) };
  }
  const r = await lesen('/api/brevo/gewonnen', person);
  if (r.status >= 400) return nein(r.status, 'Neue Kunden aus Brevo');
  return { ok: true, kopf: `NEUE KUNDEN AUS BREVO · ${liste(r.json.karten).length} Karten`, inhalt: neukundenText(r.json) };
}
