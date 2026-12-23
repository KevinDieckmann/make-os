// ─── Manni — Mehrkanal-Ablauf je Leadgruppe: Werkzeug und Freigabe (Server, 19.12. spät) ────────────────────────────────────────────
// Werkzeug `mehrkanal_ablauf_vorbereiten` (Vertrag `vorschlag`, Gruppe „markttraktion“ → nur Modus Business): legt EINE Karte der Stapel-Art
// „mehrkanal“ — Leadgruppe (Segment), Zielliste mit Ausschlüssen, je Schritt die Zahl, bei der er entsteht, jede Mail im Wortlaut. Es ändert
// und sendet nichts. Frei wird die Karte NUR per Klick der Person aus ihrer eigenen Sitzung (`rechte: 'aussen'`, `opt.sitzung`, `darfSteuern`,
// nur die Person der Karte, nichts änderbar).
//
// WIE der Klick wirkt — genau der vorhandene Weg des Kampagnen-Motors, „wie ein Klick“ über dessen Routen (Kopf `x-make-user`, nie der
// Dienstschlüssel; Vorbild lib/manni/kampagne-aus-gespraechen-server.ts):
//   POST /api/crm/kampagnen { planen, eigen } → PATCH /api/crm/bestand (Name, Ziel, Kanal „mix“, Segment, Personen — Personen-Schranke dort)
//   → POST …/motor { sequenz, neuJeTag } → PATCH Status „aktiv“ → POST …/motor { vorbereiten } → GET …/motor (Reihe wörtlich geprüft)
//   → ist der ERSTE Schritt eine Mail: POST …/motor { freigeben } nur der unveränderten Entwürfe ohne gelbe Ampel.
// LinkedIn- und Anruf-Schritte legt der Motor als Follow-ups an (Touchpoints): nichts geht automatisch auf LinkedIn oder Instagram. In der
// Follow-up-Runde öffnet Manni das Profil bzw. die Nummer (`extern_oeffnen`, ohne kontakt = Kontakt des aktuellen Schritts), die Person klickt dort
// selbst und hakt ab („Erledigt“ = `/api/crm/followup` `erledigen`: Aktivität am Kontakt + Follow-up zu, der Motor rückt weiter).
// Kein neuer Bestand: die Karte liegt im Stapel, die Kampagne in `crm`, Entwürfe/Follow-ups dort, wo der Motor sie ablegt.

import type { Risiko, Vorschau } from '@/lib/manni/register';
import type { StapelArtFreigabe } from '@/lib/manni/stapel-arten';
import type { WerkzeugKontext } from '@/lib/manni/werkzeuge';
import { brauchtFreigabe, fehlschlag, type WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import {
  kampagneZurMkKarte, MK, MK_ART_NAME, MK_GRUPPE, MK_INSTAGRAM_LUECKE, MK_SCHRITT_ARTEN, MK_WERKZEUG, mehrkanalMarke, mkAusschlussText, mkEingabe, mkErreichbarText,
  mkGrund, mkKaltPruefen, mkKarteLesen, mkKopf, mkNachher, mkReiheAus, mkZiele, segmentFinden, type MkKarte,
} from './mehrkanal';
import { WEG } from '@/lib/wege';

type Lauf = (i: Record<string, unknown>, o: string, p?: string, k?: WerkzeugKontext) => Promise<WerkzeugRueckgabe>;
const KEIN_BUSINESS = 'Mehrkanal-Abläufe gehören zum Modus Business — hier nicht verfügbar. Wechsle oben auf Business, dann geht es.';
const KEIN_CRM = 'Nicht ausgeführt: die Markttraktion liest Manni nur für Personen im Haushalt des Inhabers.';
const NUR_SITZUNG = 'Ein Mehrkanal-Ablauf startet nur auf den Klick der Person in ihrer eigenen Sitzung — nie über Telegram, WhatsApp oder den Dienstweg. Nichts gestartet.';
const NUR_WOERTLICH = 'Diese Karte wird nur wörtlich freigegeben (Leadgruppe, Schritte und Texte stehen fest) — zum Ändern ablehnen und neu vorbereiten. Nichts gestartet.';
const KP = /^kp-[a-z0-9-]{4,60}$/;

// ── Die Routen der Oberfläche im Prozess — wie ein Klick der Person (eigene Kopie, gleiche Form wie bei der Kampagne aus Gesprächen) ───────

type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
const ROUTEN: Record<string, () => Promise<Record<string, unknown>>> = {
  '/api/crm/kampagnen': () => import('@/app/api/crm/kampagnen/route'),
  '/api/crm/kampagnen/motor': () => import('@/app/api/crm/kampagnen/motor/route'),
  '/api/crm/bestand': () => import('@/app/api/crm/bestand/route'),
};
type Antwort = { status: number; json: Record<string, unknown> };
async function klick(pfad: keyof typeof ROUTEN, methode: 'GET' | 'POST' | 'PATCH', person: string, body?: unknown, abfrage = ''): Promise<Antwort> {
  const h = (await ROUTEN[pfad]())[methode] as Handler | undefined;
  if (typeof h !== 'function') return { status: 405, json: { ok: false, fehler: 'Methode nicht vorhanden.' } };
  const { BAU_KOPF, bauKennung } = await import('@/lib/bau/kennung');
  const bau = bauKennung();
  const res = await h(new Request(`http://intern${pfad}${abfrage ? `?${abfrage}` : ''}`, { method: methode, headers: { 'content-type': 'application/json', 'x-make-user': person, ...(bau ? { [BAU_KOPF]: bau } : {}) }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) }), { params: Promise.resolve({}) });
  const json = await res.json().catch(() => ({})) as Record<string, unknown>;
  return { status: res.status, json };
}
const nein = (a: Antwort) => a.status >= 400 || a.json.ok === false || (Array.isArray(a.json.fehler) && a.json.fehler.length > 0);
const grund = (a: Antwort): string => { const f = a.json.fehler ?? a.json.error; return (Array.isArray(f) ? f.map(String).join(' · ') : String(f ?? `Abgelehnt (${a.status}).`)).slice(0, 400); };

// ── mehrkanal_ablauf_vorbereiten ────────────────────────────────────────────────────────────────────────────────────────────────────

const WIE = 'angelegt und gestartet wird NUR auf den Klick der Person an der Karte (nicht per Wort, nicht über Telegram/WhatsApp). Sag knapp, was auf der Karte steht (Leadgruppe, Zahl der Personen, wer nicht dabei ist, die Schritte mit ihren Zahlen) und dass LinkedIn/Anrufe als Follow-ups kommen, die die Person selbst ausführt und abhakt — behaupte NICHT, der Ablauf laufe schon.';

async function absender(person: string, wunsch?: string): Promise<{ ok: true; id: string; name: string } | { ok: false; r: WerkzeugRueckgabe }> {
  const { absenderWaehlen } = await import('./mail-neu');
  const a = await absenderWaehlen(person, wunsch);
  if (!a.ok) return { ok: false, r: fehlschlag(a.klasse, a.fehler) };
  const { adresseMaskiert } = await import('@/lib/zugang/konten');
  return { ok: true, id: a.a.id, name: `${a.a.name}${a.a.adresse ? ` · ${adresseMaskiert(a.a.adresse)}` : ''}` };
}

const vorbereiten: Lauf = async (i, _o, p, k) => {
  if (k?.sicht === 'privat') return fehlschlag('rechte', KEIN_BUSINESS);
  if (!p) return fehlschlag('rechte', KEIN_CRM);
  const { crmSicht } = await import('./crm-sicht');
  const s = await crmSicht(p);
  if (!s) return fehlschlag('rechte', KEIN_CRM);
  const { darfSteuern, NUR_STEUERN } = await import('@/lib/zugang/steuern');
  if (!(await darfSteuern(p))) return fehlschlag('rechte', NUR_STEUERN);
  for (const f of ['an', 'empfaenger', 'kontakte', 'adressen', 'email', 'telefon', 'linkedin', 'instagram', 'url']) if (i[f] !== undefined) return fehlschlag('eingabe', `Fehlgeschlagen: ${f} gibt es nicht — die Personen kommen nur aus der Leadgruppe (Segment der Kartei), Profile und Nummern liest der Server aus der Akte.`);
  const kopf = mkKopf(i);
  if (!kopf.ok) return fehlschlag(kopf.klasse, `Fehlgeschlagen: ${kopf.fehler}`);
  const seg = segmentFinden(s.crm.segmente, i.leadgruppe);
  if (!seg.ok) return fehlschlag(seg.klasse, `Fehlgeschlagen: ${seg.fehler}`);
  const reihe = mkReiheAus(i);
  if (!reihe.ok) return fehlschlag(reihe.klasse, `Fehlgeschlagen: ${reihe.fehler}`);
  const jeTag = i.je_tag === undefined ? MK.jeTagVorgabe : Number(i.je_tag);
  if (!Number.isInteger(jeTag) || jeTag < 1 || jeTag > MK.jeTag) return fehlschlag('eingabe', `Fehlgeschlagen: je_tag ist eine ganze Zahl von 1 bis ${MK.jeTag} (neue Personen je Tag).`);

  // Mail-Texte: ohne Produkt keine Beträge/Rabatte (Preise nur aus der Produktliste — dafür gibt es angebot_entwurf bzw. die Kampagne aus Gesprächen).
  const { preisWaechter } = await import('./kampagne-aus-gespraechen');
  const preis = preisWaechter([kopf.name, kopf.ziel, ...reihe.r.sequenz.flatMap(x => [x.betreff ?? '', x.text ?? '', x.leitfaden ?? ''])], [], '');
  if (preis) return fehlschlag('eingabe', preis.replace('kein Listenpreis des gewählten Produkts', 'ein Betrag — ein Mehrkanal-Ablauf nennt keine Preise'));

  // 23.12. (Kaltakquise): Kalt-Mail auf eigenes Risiko NUR mit dem Schalter „eigenes Risiko“ eines Inhabers; Tageslimit = Kalt-Grenze je Kampagne der Instanz.
  if (i.kalt !== undefined && typeof i.kalt !== 'boolean') return fehlschlag('eingabe', 'Fehlgeschlagen: kalt ist true oder false.');
  let kalt = i.kalt === true;
  let kaltGesamt = 0;
  // 23.12. (Prüfgespräche, „Vorlage zuerst“): ist der Schalter „eigenes Risiko“ aus, wird NICHT abgelehnt, sondern die Vorlage für Personen
  // mit grüner Ampel vorbereitet — Kalt-Empfänger fallen heraus, und die Antwort sagt es (`kaltAus`). Der Schalter bleibt allein beim Inhaber.
  let kaltAus = false;
  if (kalt) {
    const { eigenesRisiko } = await import('@/lib/crm/kampagnen-motor');
    if (!(await eigenesRisiko())) { kalt = false; kaltAus = true; }
  }
  if (kalt) {
    const [{ ladePost }, { kaltJeKampagneVon, kaltGesamtVon }] = await Promise.all([import('@/lib/crm/kampagnen-motor'), import('@/lib/crm/kampagnen-post')]);
    const post = await ladePost();
    const k2 = mkKaltPruefen(reihe.r.sequenz.filter(x => x.kanal === 'mail').length, jeTag, kaltJeKampagneVon(post.einstellungen));
    if (k2) return fehlschlag(k2.klasse, `Fehlgeschlagen: ${k2.fehler}`);
    kaltGesamt = kaltGesamtVon(post.einstellungen);
  }
  const ziele = mkZiele(s.kontakte, s.crm, seg.s, s.heute, reihe.r.plan, undefined, { kalt });
  const ausschluss = mkAusschlussText(ziele.ausschluss, s.eingeschraenkt.size);
  if (!ziele.ids.length) return fehlschlag('konflikt', `Nichts vorbereitet: in der Leadgruppe „${seg.s.name}“ bleibt niemand für den Ablauf (${ziele.kandidaten} im Segment; nicht dabei: ${ausschluss}).${kaltAus ? ` ${MK_KALT_AUS}` : ''}`);
  if (ziele.ids.length > MK.ziele) return fehlschlag('grenze', `Nichts vorbereitet: ${ziele.ids.length} Personen — ein Mehrkanal-Ablauf fasst höchstens ${MK.ziele}. Bitte die Leadgruppe enger fassen (Segment) oder in zwei Gruppen teilen.`);
  const mitMail = reihe.r.sequenz.some(x => x.kanal === 'mail');
  let post: { id: string; name: string } | undefined;
  if (mitMail) {
    const a = await absender(p, typeof i.postfach === 'string' && i.postfach.trim() ? i.postfach.trim() : undefined);
    if (!a.ok) return a.r;
    post = { id: a.id, name: a.name };
  }
  const karte: MkKarte = {
    name: kopf.name, ziel: kopf.ziel, segment: seg.s.id, segmentName: seg.s.name, kontakte: ziele.ids, ausschluss, erreichbar: mkErreichbarText(reihe.r.plan, ziele.je),
    sequenz: reihe.r.sequenz, plan: reihe.r.plan, jeTag, ...(post ? { postfach: post.id, postfachName: post.name } : {}),
    ...(kalt && ziele.kalt ? { kalt: { ...ziele.kalt, gesamt: kaltGesamt } } : {}),
  };
  const fremdGelesen = k?.zoe?.fremdGelesen === true;
  const { lege } = await import('@/lib/manni/stapel');
  const titel = karte.kalt ? 'Kaltakquise (eigenes Risiko) anlegen und starten' : 'Mehrkanal-Ablauf anlegen und starten';
  const v = await lege({
    werkzeug: MK_WERKZEUG, gruppe: MK_GRUPPE, titel: fremdGelesen ? `Prüfen · ${titel}` : titel, nachher: mkNachher(karte), eingabe: mkEingabe(karte),
    person: p, quelle: 'gespraech', bezug: { art: 'mehrkanal', id: 'neu' },
    ...(typeof i.begruendung === 'string' && i.begruendung.trim() ? { anlass: i.begruendung.replace(/\s+/g, ' ').trim().slice(0, 300) } : {}),
    rechte: 'aussen', ...(fremdGelesen ? { fremdGelesen: true as const } : {}),
  }, { gespraech: 'business' });
  return brauchtFreigabe(`VORBEREITET, NICHT GESTARTET — Mehrkanal-Ablauf „${kopf.name}“ für die Leadgruppe ${seg.s.id} (${ziele.ids.length} Personen); nicht dabei: ${ausschluss}. Schritte: ${karte.erreichbar}.${karte.kalt ? ` KALT-REIHE auf eigenes Risiko: ${karte.kalt.anzahl} ohne Einwilligung, höchstens ${jeTag} je Tag, Abmeldelink, Antwort/Widerspruch stoppt sofort.` : ''}${kaltAus ? ` ${MK_KALT_AUS}` : ''} Karte ${v.id} wartet im Freigabe-Stapel; ${WIE}`, v.id);
};

/** Hinweis, wenn Kalt-Mail gewünscht war, der Schalter aber aus ist — die Vorlage gilt dann nur für grüne Ampel. */
export const MK_KALT_AUS = 'HINWEIS: Der Schalter „Kalt-Mail auf eigenes Risiko“ ist aus — vorbereitet nur für Personen mit Einwilligung (grüne Ampel), kalte Kontakte sind nicht dabei. Einschalten kann nur ein Inhaber unter Markttraktion › Kampagne; danach dieselbe Vorlage noch einmal mit kalt.';

// ── Stapel-Art „mehrkanal“ ──────────────────────────────────────────────────────────────────────────────────────────────────────────

type Status = 400 | 403 | 404 | 409 | 413;
type ArtNein = { ok: false; status: Status; fehler: string };
const artNein = (status: Status, fehler: string): ArtNein => ({ ok: false, status, fehler });
const statusAus = (s: number): Status => (s === 403 || s === 404 || s === 409 || s === 413 ? s : s === 401 ? 403 : s >= 500 ? 409 : 400);

async function anlegen(person: string, karteId: string, k: MkKarte): Promise<{ ok: true; text: string } | ArtNein> {
  // 1 · Frisch prüfen: jede Person der Karte muss JETZT noch dürfen (Art. 18, Werbesperre, Kennung, laufende Reihe) — wer nicht mehr darf, fällt
  //     heraus, dazu kommt nie jemand.
  const [{ karteiFuerPruefung }, { ladeCrm }, { localDay }] = await Promise.all([import('./crm-sicht'), import('@/lib/crm/speicher'), import('@/lib/zeit')]);
  const [kartei, crm] = await Promise.all([karteiFuerPruefung(), ladeCrm()]);
  const schon = kampagneZurMkKarte(crm.kampagnen, karteId);
  const nach = new Map(kartei.map(x => [x.id, x]));
  const mitMail = k.sequenz.some(s => s.kanal === 'mail');
  const raus: Record<string, number> = {};
  // Kalt-Reihe nur, solange „eigenes Risiko“ noch an ist — sonst nichts gestartet (die Karte versprach die Kalt-Mails; ohne Schalter neu vorbereiten).
  const motor = k.kalt ? await import('@/lib/crm/kampagnen-motor') : null;
  if (k.kalt && !(await motor!.eigenesRisiko())) return artNein(409, '„Eigenes Risiko“ ist inzwischen aus — die Kalt-Reihe startet nicht. Nichts gestartet; bitte ablehnen und (ohne kalt) neu vorbereiten.');
  if (k.kalt) {
    const { kaltJeKampagneVon } = await import('@/lib/crm/kampagnen-post');
    if (k.jeTag > kaltJeKampagneVon((await motor!.ladePost()).einstellungen)) return artNein(409, 'Die Kalt-Grenze je Kampagne ist inzwischen kleiner als das Tageslimit der Karte — nichts gestartet. Bitte ablehnen und neu vorbereiten.');
  }
  const ids = k.kontakte.filter(id => {
    const x = nach.get(id);
    const g = !x ? 'nicht mehr in der Kartei' : x.eingeschraenkt ? 'inzwischen eingeschränkt (Art. 18)' : mkGrund(x, crm, mitMail, schon ?? undefined);
    if (g) raus[g] = (raus[g] ?? 0) + 1;
    return !g;
  });
  if (!ids.length) return artNein(409, 'Von den Personen der Karte darf inzwischen niemand mehr in den Ablauf — nichts gestartet. Bitte ablehnen und neu vorbereiten.');
  if (k.postfach) {
    const { absenderPruefen } = await import('./mail-neu');
    const a = await absenderPruefen(person, k.postfach);
    if (!a.ok) return artNein(a.status, a.fehler);
  }

  // 2 · Kampagne anlegen (bzw. nach einem Abbruch dieselbe fortsetzen — die Marke in der Notiz trägt die Kennung der Karte).
  let kid = schon;
  if (!kid) {
    const pl = await klick('/api/crm/kampagnen', 'POST', person, { aktion: 'planen', playbook: 'eigen' });
    kid = nein(pl) ? null : String((pl.json.kampagne as { id?: unknown } | undefined)?.id ?? '');
    if (!kid || !KP.test(kid)) return artNein(statusAus(pl.status), `Die Kampagne ließ sich nicht anlegen: ${grund(pl)}`);
  }
  const halb = (was: string, r: Antwort) => artNein(statusAus(r.status), `${was}: ${grund(r)} — nichts freigegeben, es ging nichts hinaus. Die Kampagne ${kid} steht als Entwurf; ein erneuter Klick auf die Karte setzt fort.`);
  const { KALT_HINWEIS } = await import('@/lib/crm/kampagnen-post');
  const felder = { name: k.name, ziel: k.ziel, kanal: 'mix', segmentId: k.segment, kontaktIds: ids, notiz: k.kalt ? `${mehrkanalMarke(karteId)} · ${KALT_HINWEIS}` : mehrkanalMarke(karteId) };
  const t1 = await klick('/api/crm/bestand', 'PATCH', person, { ops: [{ liste: 'kampagnen', op: 'teil', id: kid, felder }] });
  if (nein(t1)) return halb('Personen und Name ließen sich nicht speichern', t1);
  const sq = await klick('/api/crm/kampagnen/motor', 'POST', person, { aktion: 'sequenz', kampagneId: kid, sequenz: k.sequenz, neuJeTag: k.jeTag });
  if (nein(sq)) return halb('Die Schrittfolge ließ sich nicht speichern', sq);
  const t2 = await klick('/api/crm/bestand', 'PATCH', person, { ops: [{ liste: 'kampagnen', op: 'teil', id: kid, felder: { status: 'aktiv', start: localDay() } }] });
  if (nein(t2)) return halb('Die Kampagne ließ sich nicht aktiv stellen', t2);
  // 23.12.: Kalt-Reihe → die GANZE Mail-Reihe vorab freigeben (Motor `reihe-freigeben` mit kalt) — VOR dem Vorbereiten, damit Kalt-Entwürfe entstehen dürfen.
  let reiheText = '';
  if (k.kalt && k.postfach) {
    const rf = await klick('/api/crm/kampagnen/motor', 'POST', person, { aktion: 'reihe-freigeben', kampagneId: kid, postfach: k.postfach, kalt: true });
    if (nein(rf)) return halb('Die Vorab-Freigabe der Kalt-Reihe wurde abgelehnt', rf);
    reiheText = rf.json.automatik === true
      ? 'die ganze Mail-Reihe ist vorab freigegeben — spätere Mails gehen zum Zeitplan ohne weiteren Klick, solange Wortlaut, Empfänger und Postfach gleich bleiben und keine Antwort kam'
      : 'die ganze Mail-Reihe ist vorab freigegeben, aber der Schalter „Automatische Kampagnen-Reihen“ ist aus — spätere Mails warten auf einen Klick';
  }
  const vb = await klick('/api/crm/kampagnen/motor', 'POST', person, { aktion: 'vorbereiten', kampagneId: kid });
  if (nein(vb)) return halb('Die ersten Schritte ließen sich nicht vorbereiten', vb);

  // 3 · Lesen, was der Motor angelegt hat; die gespeicherte Reihe muss WÖRTLICH die der Karte sein.
  const g = await klick('/api/crm/kampagnen/motor', 'GET', person, undefined, `kampagneId=${encodeURIComponent(kid)}`);
  if (nein(g)) return halb('Der Stand ließ sich nicht lesen', g);
  const { gleicheSequenz } = await import('./kampagne-aus-gespraechen');
  if (!gleicheSequenz(g.json.sequenz as MkKarte['sequenz'], k.sequenz)) return artNein(409, `Die gespeicherte Schrittfolge weicht von der Karte ab — nichts freigegeben, es ging nichts hinaus (Kampagne ${kid}).`);

  // 4 · Nur wenn der ERSTE Schritt eine Mail ist: deren unveränderte Entwürfe (ohne gelbe Ampel) der Personen der Karte freigeben.
  let freigegeben = 0, gelb = 0;
  const erster = k.sequenz[0];
  if (erster.kanal === 'mail' && k.postfach) {
    const erlaubt = new Set(ids);
    const eintraege = Array.isArray(g.json.eintraege) ? g.json.eintraege as Record<string, unknown>[] : [];
    const meine = eintraege.filter(e => e.kanal === 'mail' && e.schrittId === erster.id && (e.ziel as { art?: string; id?: string } | undefined)?.art === 'kontakt' && erlaubt.has(String((e.ziel as { id?: string }).id)));
    const kaltOk = (e: Record<string, unknown>) => !!k.kalt && e.kalt === true;
    const frei = meine.filter(e => e.status === 'entwurf' && !e.bearbeitet && ((!e.gelb && !e.risiko) || kaltOk(e))).map(e => String(e.id));
    gelb = meine.filter(e => e.status === 'entwurf' && e.gelb && !kaltOk(e)).length;
    if (frei.length) {
      const f = await klick('/api/crm/kampagnen/motor', 'POST', person, { aktion: 'freigeben', kampagneId: kid, ids: frei, postfach: k.postfach });
      if (nein(f)) return halb('Die Freigabe der Mails wurde abgelehnt', f);
      freigegeben = Number(f.json.freigegeben) || frei.length;
    }
  }
  const ausgefallen = Object.entries(raus).map(([gr, n]) => `${n} × ${gr}`).join(' · ');
  const teile = [
    `Erledigt: Mehrkanal-Ablauf „${k.name}“ läuft mit ${ids.length} ${ids.length === 1 ? 'Person' : 'Personen'} (neu je Tag höchstens ${k.jeTag})`,
    erster.kanal === 'mail'
      ? `${freigegeben} ${freigegeben === 1 ? 'Mail' : 'Mails'} des ersten Schritts freigegeben — gesendet wird werktags 8–18 Uhr, gedrosselt je Postfach, mit Abmeldelink${gelb ? ` (${gelb} mit gelber Ampel nur einzeln im Mail-Stapel)` : ''}`
      : `der erste Schritt (${MK_ART_NAME[k.plan[0].art]}) steht als Follow-up in der Follow-up-Runde — Manni öffnet dort das Profil bzw. die Nummer, du klickst selbst und hakst ab`,
    ...(k.kalt ? [`KALT-REIHE auf eigenes Risiko (höchstens ${k.jeTag} je Tag, Abmeldelink, Antwort/Widerspruch stoppt sofort)${reiheText ? ` — ${reiheText}` : ''}`] : []),
    k.kalt ? 'LinkedIn und Anrufe kommen je Person als Follow-ups (nie automatisch); eine Antwort stoppt die Reihe für diese Person'
      : 'LinkedIn und Anrufe kommen je Person als Follow-ups (nie automatisch); spätere Mails warten je Schritt auf einen Klick im Mail-Stapel der Kampagne; eine Antwort stoppt die Reihe für diese Person',
    ...(ausgefallen ? [`seit dem Vorbereiten herausgefallen: ${ausgefallen}`] : []),
  ];
  return { ok: true, text: `${teile.join(' · ')} (${WEG.kampagne(kid)})` };
}

export const MEHRKANAL_STAPEL_ART: StapelArtFreigabe = {
  freigeben: async (vIn, person, opt) => {
    const { personImHaushaltDesInhabers } = await import('@/lib/zugang/haushalt-inhaber');
    if (!person || !(await personImHaushaltDesInhabers(person))) return artNein(403, 'Nur im Haushalt des Inhabers.');
    if (opt?.sitzung !== true) return artNein(403, NUR_SITZUNG);
    const { darfSteuern, NUR_STEUERN } = await import('@/lib/zugang/steuern');
    if (!(await darfSteuern(person))) return artNein(403, NUR_STEUERN);
    if (opt.eingabe && Object.keys(opt.eingabe).length) return artNein(409, NUR_WOERTLICH);
    const { beanspruche, entscheide, loslassen } = await import('@/lib/manni/stapel');
    const anspruch = await beanspruche(vIn.id, person, v => {
      if (v.bezug?.art !== 'mehrkanal' || v.werkzeug !== MK_WERKZEUG) return { status: 404, fehler: 'Karte nicht gefunden.' };
      if (v.person !== person) return { status: 403, fehler: 'Nur die Person, für die Manni den Ablauf vorbereitet hat, gibt ihn frei.' };
      return null;
    });
    if (!anspruch.ok) return artNein(anspruch.status, anspruch.fehler);
    const v = anspruch.v;
    const k = mkKarteLesen(v);
    if (!k) { await loslassen(v.id); return artNein(400, 'Die Karte ist unvollständig — nichts gestartet. Bitte ablehnen und neu vorbereiten.'); }
    let r: { ok: true; text: string } | ArtNein;
    try { r = await anlegen(person, v.id, k); }
    catch (e) { await loslassen(v.id); throw e; }
    if (!r.ok) { await loslassen(v.id); return r; }
    await entscheide(v.id, 'freigegeben', { ergebnis: r.text, von: person, ausArbeit: true });
    return r;
  },
};

// ── Verdrahtung ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export const MEHRKANAL_WERKZEUGE: Record<string, { gruppe: string; lauf: Lauf }> = {
  [MK_WERKZEUG]: { gruppe: MK_GRUPPE, lauf: vorbereiten },
};

// Frei: legt NUR eine Karte — angelegt und gestartet wird erst auf den Klick an der Karte.
export const MEHRKANAL_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>) => Promise<Vorschau> }> = {
  [MK_WERKZEUG]: { gruppe: MK_GRUPPE, risiko: 'frei', vorschau: async () => ({ titel: 'Mehrkanal-Ablauf vorbereiten', nachher: 'Karte zum Freigeben — angelegt und gestartet wird erst per Klick' }) },
};

export const MEHRKANAL_WERKZEUG_DEFS = [
  {
    name: MK_WERKZEUG,
    description: `Bereitet einen MEHRKANAL-ABLAUF für eine Leadgruppe als Karte vor (nur Business) — z. B. „LinkedIn vernetzen → Anruf → Mail → LinkedIn-Nachricht“. Leadgruppe = ein gespeichertes Segment der Kartei (Kennung oder Name; vorhandene nennt crm_suche bzw. die Fehlermeldung). Es legt nichts an und sendet nichts: der Klick der Person an der Karte legt die Kampagne mit dieser Schrittfolge über den Kampagnen-Versand an und startet sie. Mails entstehen als Entwürfe (der erste Schritt wird mit dem Klick freigegeben, spätere je Schritt im Mail-Stapel), LinkedIn und Anrufe als Follow-ups je Person — NIE automatisch: in der Follow-up-Runde öffnet extern_oeffnen das Profil bzw. die Nummer, die Person klickt dort selbst und hakt ab. Werbesperre, Art. 18, alte Kennungen und Personen in einer anderen laufenden Reihe sind draußen und werden gezählt; bei Mails auch der engste Kreis. Je Schritt zeigt die Karte, bei wie vielen er wirklich entsteht (Mail nur mit Rechtsgrundlage, Anruf nur mit Nummer, LinkedIn-Nachricht ohne Einwilligung nur „vernetzen“). KALTAKQUISE: kalt=true (nur wenn ein Inhaber „eigenes Risiko“ eingeschaltet hat, sonst Ablehnung) nimmt auch Personen ohne Einwilligung mit geschäftlicher Adresse auf (nie Freemail, Werbesperre, Art. 18, Widerruf) — höchstens 4 Mails, je_tag höchstens die Kalt-Grenze je Kampagne (Vorgabe 30); der Klick gibt die ganze Reihe vorab frei, jede Mail mit Abmeldelink, Antwort/Widerspruch stoppt sofort, die Kampagne trägt den Vermerk. Mails schreibst du fertig (kurz, persönlich; Platzhalter nur {{anrede}}, {{vorname}}, {{nachname}}, {{betrieb}}, {{absender}}, {{heute}}), ohne Preise. ${MK_INSTAGRAM_LUECKE}`,
    input_schema: {
      type: 'object',
      properties: {
        leadgruppe: { type: 'string', maxLength: 120, description: 'Das Segment der Kartei — Kennung oder Name' },
        name: { type: 'string', maxLength: MK.name, description: 'Kurzer eigener Name des Ablaufs (ohne Namen Dritter)' },
        ziel: { type: 'string', maxLength: MK.ziel, description: 'Wozu — ein Satz (optional)' },
        schritte: {
          type: 'array', minItems: 1, maxItems: MK.schritte, description: 'Die Schrittfolge; tag = Tage ab dem Start der Person',
          items: {
            type: 'object',
            properties: {
              tag: { type: 'integer', minimum: 0, maximum: MK.tag },
              art: { type: 'string', enum: [...MK_SCHRITT_ARTEN] },
              betreff: { type: 'string', maxLength: MK.betreff, description: 'Nur Mail' },
              text: { type: 'string', maxLength: MK.text, description: 'Mail: der Wortlaut · LinkedIn-Nachricht: Text zum Kopieren (optional)' },
              leitfaden: { type: 'string', maxLength: MK.leitfaden, description: 'LinkedIn/Anruf: kurze Notiz für die Person (optional)' },
            },
            required: ['tag', 'art'], additionalProperties: false,
          },
        },
        je_tag: { type: 'integer', minimum: 1, maximum: MK.jeTag, description: `Neue Personen je Tag (Vorgabe ${MK.jeTagVorgabe})` },
        postfach: { type: 'string', maxLength: 60, description: 'Kennung des eigenen Business-Postfachs für die Mails (nur nötig, wenn es mehrere gibt)' },
        kalt: { type: 'boolean', description: 'Kaltakquise auf eigenes Risiko (nur mit Schalter „eigenes Risiko“) — Mails auch ohne Einwilligung an geschäftliche Adressen' },
        begruendung: { type: 'string', maxLength: 300, description: 'Warum dieser Ablauf — ein eigener Satz, mit „Angenommen: …“, wenn du etwas angenommen hast (optional)' },
      },
      required: ['leadgruppe', 'name', 'schritte'],
      additionalProperties: false,
    },
  },
] as const;
