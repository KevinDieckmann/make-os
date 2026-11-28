'use client';

// ─── Angebots-Tool · Entwurf auf EINER Seite (28.09.) ────────────────────────
// Kevin: „Im Call muss es extrem schnell gehen: alles klickbar zusammenstellen, kurz
// manuell anpassen, am Ende ‚Mail versenden‘.“
//   1 Für wen   Kontakt suchen (Schnellsuche, suchNorm) oder vorbelegt — Firma und offener
//               Deal kommen automatisch, Gesellschaft aus dem Deal, sonst zuletzt genutzt.
//   2 Was       Produktkatalog als Karten (ein Klick = eine Position) + freie Position.
//   3 Rahmen    Einleitung/Schluss aus der Vorlage (Sie/Du aus dem Kontakt), gültig bis,
//               Zahlungsziel — alles vorbelegt, nur anpassen.
// Unten die feste Summenleiste (einmalig · monatlich · jährlich · Gesamtwert) mit
// „Mail versenden“. Der Entwurf speichert von selbst (Stand/409, nacheinander).
// Seit 29.09. (A4/A5): beim Verlassen der Seite sofort (keepalive) und mit Warnung, solange etwas offen ist; scheitert
// das Speichern vorübergehend (Netz, 5xx), versucht es ein Timer erneut; bei 409 wird die eigene Eingabe nicht
// weggeworfen — sie bleibt als „Deine Fassung“ (übernehmen/kopieren), gezeigt wird der gespeicherte Stand.
// Seit 21.10. (Rundgang 19.10.): der Titel folgt den Produkten („<Firma> · <Hauptprodukt>“), solange er nicht von Hand geschrieben ist (A1); ein offener
// Deal mit einem ANDEREN Produkt wird nie still übernommen — „Zu diesem Deal oder neuer Deal?“ (B9); ein zweiter Klick auf ein Produkt bringt nur, was
// noch fehlt (B5). Geleerte Felder (Kontakt, Deal …) gehen als `null` an den Server — sonst bliebe dort der alte Wert stehen.

import { hauch } from '@/lib/make-one/hauch';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Angebot, AngebotPosition, Chance, Firma } from '@/lib/crm/typen';
import type { Kontakt } from '@/lib/make-one/crm';
import { anzeigename } from '@/lib/make-one/crm';
import type { Gesellschaftskennung } from '@/lib/einheiten';
import { FARBE as C, TYP, LEUCHT } from '@/lib/make-one/design';
import Link from 'next/link';
import { Karte, Knopf, Chip, Hinweis, Aktionsleiste, feld } from '../../ui';
import { WEG } from '@/lib/wege';
import { Wahl, type WahlEintrag } from '../Wahl';
import { type CrmApi } from '../daten';
import { suchPasst } from '@/lib/text/such-norm';
import { OFFENE_STUFEN } from '@/lib/crm/pipeline';
import { KERN_EINHEITEN } from '@/lib/einheiten';
import { kanalStatus } from '@/lib/crm/recht';
import {
  angebotSummen, angebotVorlage, mailVorlage, euroCent, plusTage, werktagePlus, produktAngebotFehlt, positionenAusDeal, aufwandLabel, istGesellschaft,
  NACHFASSEN_WERKTAGE, GUELTIG_VORGABE_TAGE, ZAHLUNGSZIEL_VORGABE_TAGE,
  angebotTitelAus, angebotTitelAutomatisch, angebotHauptprodukt, dealProduktAnders, dealFrageText, positionenErgaenzen, produktTexteFuer, produktTexteVon, positionNachLaufzeit,
  angebotStandardtext, angebotLuecken, angebotPlatzhalterFuellen, angebotPlatzhalterWerte, zahlweiseProblem,
} from '@/lib/crm/angebote';
import { mitVorgaben } from '@/lib/crm/gesellschaften';
import { zustaendigFuer } from '@/lib/crm/person-anlegen';
import { laufzeitenZurWahl } from '@/lib/crm/produkt-karte';
import { absenderAus, empfaengerAus, angebotDokument } from '@/lib/crm/angebot-dokument';
import { angebotPost, letzteGesellschaft, merkeGesellschaft, pdfLaden, NUR_ENTWURF, type AngebotDaten, type AngebotMitStand } from './angebot-daten';
import { Katalog, PositionZeile, freiePosition } from './Positionen';
import { TerminVorschlag } from './TerminVorschlag';
import { Vorschau, NUMMER_PLATZHALTER, type MailEntwurf } from './Vorschau';
import { ZahlweiseWahl } from './Zahlweise';
import { mailtoLink } from '@/lib/crm/angebote';
import { FreigabeKarte } from './FreigabeKarte';
import { instanzArt } from '@/lib/instanz/art';
import { linkInArt, unternehmenPrivatLink } from '@/lib/instanz/routen-arten';

// Der Absender kann im Editor offen sein (08.10., Sofort-Paket 3.2): ohne Deal, Merker oder eindeutige operative Business-Gesellschaft
// wird er gewählt — nie mehr still die Selbstständigkeit. Solange er fehlt, speichert der Entwurf nicht (Hinweis oben, Warnung beim Verlassen).
type Form = Pick<Angebot, 'kontaktId' | 'firmaId' | 'dealId' | 'mandatId' | 'titel' | 'positionen' | 'einleitung' | 'schluss' | 'gueltigBis' | 'zahlungszielTage' | 'titelVonHand' | 'dealWahl' | 'zahlweise'> & { gesellschaft?: Gesellschaftskennung };
type VonHand = { titel: boolean; einleitung: boolean; schluss: boolean };
export interface Vorbelegung { kontaktId?: string | null; firmaId?: string | null; dealId?: string | null; /** Absender fest vorbelegt (private App › Unternehmen: die Selbstständigkeit). */ gesellschaft?: Gesellschaftskennung }
export interface Gestellt { angebot: AngebotMitStand; pdf: { id: string; name: string }; mailto: string; hinweise: string[]; dealId?: string; /** Gmail-Entwurf (26.10.): angelegt (Absender) oder der Grund, warum nicht. */ gmail?: { ok: true; von: string; text: string } | { ok: false; text: string } }

const GES_WAHL: WahlEintrag<Gesellschaftskennung>[] = KERN_EINHEITEN.map(e => ({ id: e.id, label: e.label }));
const kopf = { fontSize: 12, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: C.inkDim } as const;
const klein = { fontSize: TYP.bedien, color: C.inkLeise, lineHeight: 1.5 } as const;
const nurForm = (a: Angebot): Form => ({ gesellschaft: a.gesellschaft, kontaktId: a.kontaktId, firmaId: a.firmaId, dealId: a.dealId, mandatId: a.mandatId, titel: a.titel, positionen: a.positionen, einleitung: a.einleitung, schluss: a.schluss, gueltigBis: a.gueltigBis, zahlungszielTage: a.zahlungszielTage, titelVonHand: a.titelVonHand, dealWahl: a.dealWahl, ...(a.zahlweise ? { zahlweise: a.zahlweise } : {}) });
/** Felder, die der Entwurf leeren kann: fehlen sie in der Form, gehen sie als `null` an den Server (JSON verwirft `undefined` — der alte Wert bliebe). */
const LEERBAR = ['kontaktId', 'firmaId', 'dealId', 'mandatId', 'titelVonHand', 'dealWahl', 'zahlweise'] as const;
const mitLeeren = (f: Form): Record<string, unknown> => ({ ...f, ...Object.fromEntries(LEERBAR.filter(x => f[x] === undefined).map(x => [x, null])) });

/** Offene Deals einer Person bzw. ihrer Firma — jüngste zuerst. */
function offeneDeals(chancen: Chance[], k: Kontakt | undefined, firmaId: string | undefined): Chance[] {
  return chancen.filter(c => OFFENE_STUFEN.includes(c.stufe) && ((k && c.kontaktIds.includes(k.id)) || (!!firmaId && c.firmaId === firmaId))).sort((a, b) => b.geaendert.localeCompare(a.geaendert));
}

export function Editor({ api, daten, id, start, vorbelegung, onGespeichert, onGestellt, onListe }: {
  api: CrmApi; daten: AngebotDaten; id: string; start: AngebotMitStand | null; vorbelegung: Vorbelegung;
  onGespeichert: (id: string) => void; onGestellt: (g: Gestellt) => void; onListe: () => void;
}) {
  const crm = api.crm!;
  const kontakte = useMemo(() => api.kontakte ?? [], [api.kontakte]);
  const heute = crm.heute;
  const gesellschaftVon = useCallback((g: Gesellschaftskennung) => daten.gesellschaften.find(x => x.id === g) ?? { id: g, stand: '', luecken: [] }, [daten.gesellschaften]);

  // ── Anfangszustand: bestehender Entwurf oder neu aus der Vorbelegung ──
  const [form, setForm] = useState<Form>(() => {
    if (start) return nurForm(start);
    const vorDeal = vorbelegung.dealId ? crm.stand.chancen.find(c => c.id === vorbelegung.dealId) : undefined;
    // Folgeauftrag (08.10., Woche 1 · 3.3): ein gewonnener, verlorener oder geparkter Deal wird nicht übernommen — das Angebot startet
    // ohne Deal, beim Stellen entsteht ein neuer (vorher meldete „Angenommen“ sonst „Deal gewonnen“ am alten, und „Mandat anlegen“ scheiterte).
    const geschlossen = !!vorDeal && !OFFENE_STUFEN.includes(vorDeal.stufe);
    const deal = geschlossen ? undefined : vorDeal;
    const kId = vorbelegung.kontaktId ?? vorDeal?.kontaktIds[0];
    const k = kId ? kontakte.find(x => x.id === kId) : undefined;
    const firmaId = vorbelegung.firmaId ?? k?.firmaId ?? vorDeal?.firmaId;
    const d = deal ?? (geschlossen ? undefined : offeneDeals(crm.stand.chancen, k, firmaId)[0]);
    const merk = letzteGesellschaft();
    // Absender: Deal (auch der geschlossene beim Folgeauftrag) → zuletzt hier gewählt → die operative Business-Gesellschaft aus dem Register
    // → offen (wählen). Nie fest `kdc` (3.2).
    const dealG = (d ?? vorDeal)?.gesellschaft;
    const g: Gesellschaftskennung | undefined = vorbelegung.gesellschaft ? vorbelegung.gesellschaft : istGesellschaft(dealG) ? dealG : istGesellschaft(merk) ? merk : daten.vorgabe ?? undefined;
    const v = g ? mitVorgaben(gesellschaftVon(g)) : null;
    const firma = firmaId ? crm.stand.firmen.find(f => f.id === firmaId) : undefined;
    const ziel = firma?.zahlung?.zielTage ?? k?.zahlung?.zielTage ?? v?.zahlungszielTage ?? ZAHLUNGSZIEL_VORGABE_TAGE;
    const produkt = d?.leistungId ? crm.stand.leistungen.find(l => l.id === d.leistungId && l.status === 'aktiv') : undefined;
    // 24.10. (Bau-Test): eine Kombination bringt jeden Preis-Teil als eigene Position — der Deal-Wert ersetzt nie einen Preis-Teil (`positionenAusDeal`).
    const positionen = produkt ? positionenAusDeal(produkt, d?.wert, { kleinunternehmer: !!v?.kleinunternehmer }) : [];
    // A1 (21.10.): der Titel kommt aus den Produkten, nicht mehr aus dem Deal — sonst hieß ein Workshop-Angebot nach dem alten Deal.
    const titel = angebotTitelAus({ positionen }, crm.stand.leistungen, firma?.name);
    const gueltigBis = plusTage(heute, v?.gueltigkeitTage ?? GUELTIG_VORGABE_TAGE);
    // 25.10.: Einleitung des Hauptprodukts (wenn gesetzt) statt der festen — `produktTexteFuer`.
    const texte = angebotVorlage({ anrede: k?.anrede, vorname: k?.vorname, nachname: k?.nachname, titel, gueltigBis, firma: firma?.name, heute }, produktTexteFuer({ positionen }, crm.stand.leistungen));
    return {
      // B9 (21.10.): ein Deal, von dem aus das Angebot entsteht, ist bestätigt; ein still gefundener offener Deal nicht (Rückfrage bei anderem Produkt).
      ...(g ? { gesellschaft: g } : {}), ...(k ? { kontaktId: k.id } : {}), ...(firmaId ? { firmaId } : {}), ...(d ? { dealId: d.id, ...(d === deal ? { dealWahl: 'deal' as const } : {}) } : {}), titel,
      positionen, ...texte, gueltigBis, zahlungszielTage: ziel,
    };
  });
  // Titel von Hand: gespeichert am Entwurf (`titelVonHand`); ein älterer Entwurf ohne das Feld behält seinen Titel nur, wenn er nicht automatisch entstand.
  const [vonHand, setVonHand] = useState<VonHand>(() => {
    if (!start) return { titel: false, einleitung: false, schluss: false };
    const startFirma = start.firmaId ? crm.stand.firmen.find(f => f.id === start.firmaId)?.name : undefined;
    const startDeal = start.dealId ? crm.stand.chancen.find(c => c.id === start.dealId)?.titel : undefined;
    const auto = !start.titelVonHand && angebotTitelAutomatisch(start.titel, { firma: startFirma, dealTitel: startDeal, leistungen: crm.stand.leistungen, positionen: start.positionen });
    return { titel: !auto, einleitung: true, schluss: true };
  });
  const [status, setStatus] = useState<'ruhig' | 'wartet' | 'speichert' | 'gespeichert' | 'fehler'>(start ? 'gespeichert' : 'ruhig');
  const [meldung, setMeldung] = useState<string | null>(null);
  /** Die eigene Fassung nach einem 409 — nie weggeworfen, bis sie übernommen oder verworfen ist. */
  const [meine, setMeine] = useState<Form | null>(null);
  const versuch = useRef(0);
  const [ansicht, setAnsicht] = useState<'bearbeiten' | 'vorschau'>('bearbeiten');
  const [mail, setMail] = useState<MailEntwurf>({ an: '', betreff: '', text: '' });
  const [nachfassen, setNachfassen] = useState(() => werktagePlus(heute, NACHFASSEN_WERKTAGE));
  /** Mail mit PDF nach dem Stellen als Entwurf ins eigene Gmail (26.10., Kevin) — Vorgabe an. */
  const [gmailEntwurf, setGmailEntwurf] = useState(true);
  /** Satz, solange „Zahlung anpassen“ eine Eingabe hat, die nicht passt (26.10.) — dann wird nicht gestellt. */
  const [zahlFehler, setZahlFehler] = useState<string | null>(null);

  // ── Automatisch speichern: nacheinander, mit dem Stand der letzten Antwort ──
  const formRef = useRef(form); formRef.current = form;
  const standRef = useRef<string | undefined>(start?.stand);
  /** Der aktuelle Stand aus der Liste (Freigabe-Karte, 14.11.). */
  const aktuell = daten.angebote?.find(x => x.id === id) ?? start;
  const gespeichert = useRef(!!start);
  const kette = useRef<Promise<void>>(Promise.resolve());
  const uhr = useRef<ReturnType<typeof setTimeout> | null>(null);
  const offen = useRef(false);
  // Aufrufer-Werte über Refs — sonst entstünde `speichernJetzt` bei jedem Zeichnen neu (und das Aufräumen liefe mit).
  const datenRef = useRef(daten); datenRef.current = daten;
  const gespeichertMeldung = useRef(onGespeichert); gespeichertMeldung.current = onGespeichert;
  const speichernJetzt = useCallback((opt: { keepalive?: boolean } = {}) => {
    if (uhr.current) { clearTimeout(uhr.current); uhr.current = null; }
    if (!offen.current) return kette.current;
    // Ohne Absender wird nichts gespeichert (3.2) — die Eingabe bleibt offen (Hinweis oben; beim Verlassen warnt der Browser).
    if (!formRef.current.gesellschaft) { setStatus('wartet'); return kette.current; }
    offen.current = false;
    kette.current = kette.current.then(async () => {
      setStatus('speichert');
      const gesendet = formRef.current;
      const r = await angebotPost({ aktion: 'speichern', id, felder: mitLeeren(gesendet), ...(standRef.current ? { stand: standRef.current } : {}) }, opt);
      if (r.ok && r.angebot) {
        versuch.current = 0;
        standRef.current = r.angebot.stand; datenRef.current.uebernehmen(r.angebot); setStatus(offen.current ? 'wartet' : 'gespeichert'); setMeldung(null);
        if (!gespeichert.current) { gespeichert.current = true; gespeichertMeldung.current(id); }
      } else if (r.status === 409 && r.aktuell) {
        // Die eigene Eingabe bleibt als „Deine Fassung“ — angezeigt wird der gespeicherte Stand (A4).
        const eigene = formRef.current;
        standRef.current = r.aktuell.stand; datenRef.current.uebernehmen(r.aktuell); setForm(nurForm(r.aktuell)); setStatus('fehler');
        if (JSON.stringify(eigene) !== JSON.stringify(nurForm(r.aktuell))) setMeine(eigene);
        setMeldung(r.aktuell.status === 'entwurf' ? 'Jemand hat diesen Entwurf inzwischen geändert — sein Stand ist geladen. Deine Fassung ist nicht verloren: übernehmen oder kopieren.' : 'Dieses Angebot ist inzwischen gestellt — Änderungen nur als neue Version. Deine Fassung kannst du kopieren.');
      } else {
        // Nicht gespeichert: offen bleiben. Vorübergehend (Netz, 5xx, abgelaufene Sitzung) → erneuter Versuch per Timer.
        offen.current = true; setStatus('fehler');
        const nochmal = r.status === 0 || r.status >= 500 || r.status === 429 || r.status === 401;
        if (nochmal) {
          const ms = Math.min(60_000, 2_000 * 2 ** Math.min(versuch.current++, 10));
          setMeldung(`${r.fehler ?? 'Nicht gespeichert.'} Neuer Versuch in ${Math.round(ms / 1000)} s — die Eingabe bleibt.`);
          if (uhr.current) clearTimeout(uhr.current);
          uhr.current = setTimeout(() => { void speichernJetzt(); }, ms);
        } else setMeldung(`${r.fehler ?? 'Nicht gespeichert.'} Die Eingabe bleibt — bitte anpassen, dann geht sie erneut raus.`);
      }
    });
    return kette.current;
  }, [id]);
  // Seite verlassen (Unmount): was offen ist, geht jetzt raus — auch nach einem Fehler (vorher nur bei laufendem Timer).
  useEffect(() => () => { if (uhr.current) clearTimeout(uhr.current); if (offen.current) void speichernJetzt({ keepalive: true }); }, [speichernJetzt]);
  // Tab weg/geschlossen: sofort mit keepalive; Warnung, solange etwas offen ist (A5).
  useEffect(() => {
    const raus = () => { if (offen.current) void speichernJetzt({ keepalive: true }); };
    const verdeckt = () => { if (document.visibilityState === 'hidden') raus(); };
    const warnen = (e: BeforeUnloadEvent) => { if (!offen.current) return; raus(); e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('pagehide', raus);
    window.addEventListener('beforeunload', warnen);
    document.addEventListener('visibilitychange', verdeckt);
    return () => { window.removeEventListener('pagehide', raus); window.removeEventListener('beforeunload', warnen); document.removeEventListener('visibilitychange', verdeckt); };
  }, [speichernJetzt]);
  const aendern = useCallback((teil: Partial<Form>) => {
    setForm(f => ({ ...f, ...teil }));
    offen.current = true; setStatus('wartet');
    if (uhr.current) clearTimeout(uhr.current);
    uhr.current = setTimeout(() => { void speichernJetzt(); }, 700);
  }, [speichernJetzt]);

  // ── Abgeleitet ──
  const k = form.kontaktId ? kontakte.find(x => x.id === form.kontaktId) : undefined;
  const firma: Firma | undefined = form.firmaId ? crm.stand.firmen.find(f => f.id === form.firmaId) : undefined;
  const deals = offeneDeals(crm.stand.chancen, k, form.firmaId);
  const deal = form.dealId ? crm.stand.chancen.find(c => c.id === form.dealId) : undefined;
  // B9 (21.10.): trägt ein nicht bestätigter Deal ein ANDERES Produkt als das Hauptprodukt des Angebots, wird gefragt — nie still übernommen.
  const hauptprodukt = angebotHauptprodukt(form, crm.stand.leistungen);
  const produktName = (lid: string | undefined) => (lid ? crm.stand.leistungen.find(l => l.id === lid)?.name : undefined);
  const dealFrage = !!deal && form.dealWahl !== 'deal' && dealProduktAnders(deal, hauptprodukt);
  // Eigene Texte des Hauptprodukts (25.10.): Einleitung und Begleit-Mail ersetzen die festen Vorlagen, wenn gesetzt.
  const texteProdukt = useMemo(() => produktTexteVon(hauptprodukt ? crm.stand.leistungen.find(l => l.id === hauptprodukt) : undefined), [hauptprodukt, crm.stand.leistungen]);
  const vorlageEingabe = { anrede: k?.anrede, vorname: k?.vorname, nachname: k?.nachname, titel: form.titel, gueltigBis: form.gueltigBis, firma: firma?.name, heute };
  // A1 (21.10.): der Titel aus den Produkten — er gilt, solange der Titel nicht von Hand geschrieben ist.
  const titelAuto = angebotTitelAus(form, crm.stand.leistungen, firma?.name);
  const g = form.gesellschaft ? gesellschaftVon(form.gesellschaft) : null;
  const v = g ? mitVorgaben(g) : null;
  const ku = !!v?.kleinunternehmer;
  const s = angebotSummen(form, { kleinunternehmer: ku });
  const logoUrl = g?.logoDateiId ? `/api/crm/dateien?id=${encodeURIComponent(g.logoDateiId)}` : null;
  // Absender-Lücken früh zeigen (3.1) — Firmierung und Anschrift sperren das Senden, der Weg führt zu Unternehmen › … › Absender.
  const luecken = g?.luecken ?? [];
  const absenderFehlt = luecken.filter(x => x === 'Firmierung' || x === 'Anschrift');
  const absenderZiel = form.gesellschaft ? WEG.unternehmen(form.gesellschaft, 'absender') : null;
  // Private App: das Gesellschafts-Register gibt es dort nicht — der Absender der Selbstständigkeit liegt dort unter Unternehmen › Absender.
  const absenderWeg = !absenderZiel ? null : linkInArt(absenderZiel, instanzArt()) ? absenderZiel : form.gesellschaft === 'kdc' ? unternehmenPrivatLink('absender') : null;

  // Titel nachziehen, solange er nicht von Hand ist — gespeichert mit der nächsten Änderung bzw. vor der Vorschau (wie die Vorlage darunter).
  useEffect(() => {
    if (vonHand.titel || !titelAuto || titelAuto === formRef.current.titel) return;
    setForm(f => ({ ...f, titel: titelAuto })); offen.current = true;
  }, [titelAuto, vonHand.titel]);

  // Vorlage nachziehen, solange die Texte nicht von Hand geändert wurden (Anrede, Name, Titel, gültig bis).
  useEffect(() => {
    if (vonHand.einleitung && vonHand.schluss) return;
    const t = angebotVorlage({ anrede: k?.anrede, vorname: k?.vorname, nachname: k?.nachname, titel: form.titel, gueltigBis: form.gueltigBis, firma: firma?.name, heute }, texteProdukt);
    const teil: Partial<Form> = {};
    if (!vonHand.einleitung && t.einleitung !== formRef.current.einleitung) teil.einleitung = t.einleitung;
    if (!vonHand.schluss && t.schluss !== formRef.current.schluss) teil.schluss = t.schluss;
    if (Object.keys(teil).length) { setForm(f => ({ ...f, ...teil })); offen.current = true; } // gespeichert mit der nächsten Änderung bzw. vor der Vorschau
  }, [k?.anrede, k?.vorname, k?.nachname, form.titel, form.gueltigBis, vonHand.einleitung, vonHand.schluss, texteProdukt, firma?.name, heute]);

  // Platzhalter aus Produkttexten füllen (26.10., Kevin: „die Daten müssen da sauber reinlaufen“): sobald Kontakt/Firma bekannt sind, steht in Positionen,
  // Titel und Texten der echte Name statt „{{firma.name}}“. Nur bekannte Werte — was noch fehlt (z. B. die Nummer), bleibt bis zum Stellen stehen.
  const platzhalterWerte = useMemo(() => angebotPlatzhalterWerte({ anrede: k?.anrede, vorname: k?.vorname, nachname: k?.nachname, firma: firma?.name ?? k?.firma, titel: '', gueltigBis: form.gueltigBis, absender: v?.name, heute }), [k?.anrede, k?.vorname, k?.nachname, k?.firma, firma?.name, form.gueltigBis, v?.name, heute]);
  useEffect(() => {
    const f = formRef.current;
    const neu = angebotPlatzhalterFuellen(f, { ...platzhalterWerte, ...(f.titel && !f.titel.includes('{{') ? { 'angebot.titel': f.titel } : {}) });
    if (neu === f) return;
    setForm(neu); offen.current = true; setStatus('wartet');
    if (uhr.current) clearTimeout(uhr.current);
    uhr.current = setTimeout(() => { void speichernJetzt(); }, 700);
  }, [platzhalterWerte, form.positionen, form.einleitung, form.schluss, form.titel, speichernJetzt]);

  function kontaktWaehlen(neu: Kontakt | null) {
    if (!neu) { aendern({ kontaktId: undefined, firmaId: undefined, dealId: undefined, dealWahl: undefined }); return; }
    const d = offeneDeals(crm.stand.chancen, neu, neu.firmaId)[0];
    const f = neu.firmaId ? crm.stand.firmen.find(x => x.id === neu.firmaId) : undefined;
    // Der jüngste offene Deal ist nur vorgeschlagen (`dealWahl` leer) — trägt er ein anderes Produkt, fragt das Tool (B9). Der Titel folgt den Produkten (A1).
    const teil: Partial<Form> = { kontaktId: neu.id, firmaId: neu.firmaId, dealId: d?.id, dealWahl: undefined, ...(f?.zahlung?.zielTage != null ? { zahlungszielTage: f.zahlung.zielTage } : neu.zahlung?.zielTage != null ? { zahlungszielTage: neu.zahlung.zielTage } : {}) };
    if (d && istGesellschaft(d.gesellschaft)) teil.gesellschaft = d.gesellschaft;
    aendern(teil);
  }
  // Neuer Kontakt direkt im Angebot (25.10., Kevin): derselbe Anlege-Weg wie die Kartei (POST /api/crm/person) — danach gleich gewählt.
  async function neuerKontakt(p: NeuPerson): Promise<string | null> {
    const r = await kundeAnlegen(api, p);
    if ('fehler' in r) return r.fehler;
    kontaktWaehlen({ id: r.kontaktId, ...(r.firmaId ? { firmaId: r.firmaId } : {}) } as Kontakt);
    return null;
  }
  const positionen = form.positionen;
  const setzePos = (l: AngebotPosition[]) => aendern({ positionen: l });
  // Erstes Produkt einer anderen Gesellschaft: der Absender folgt dem Produkt (sonst ginge ein KD-Ventures-Produkt
  // unter der Selbstständigkeit raus). Stehen schon Positionen drin, bleibt die Gesellschaft — Hinweis statt Wechsel.
  const [mischHinweis, setMischHinweis] = useState<string | null>(null);
  const [dazuHinweis, setDazuHinweis] = useState<string | null>(null);
  // Ein Produkt kann mehrere Positionen bringen (19.10., Preis-Teile der Karte + angehakte Optionen) — alle in EINEM Schritt. Was schon drinsteht, kommt
  // nicht noch einmal dazu (21.10., B5: Option nachträglich angehakt + Produkt erneut geklickt = nur die Option).
  const dazu = (alle: AngebotPosition[], von: Gesellschaftskennung | null) => {
    const p = alle[0];
    if (!p) return;
    const e = positionenErgaenzen(positionen, alle);
    if (!e.neu.length) { setDazuHinweis(`„${p.titel}“ steht schon im Angebot — Menge oder Preis in der Zeile ändern.`); return; }
    setDazuHinweis(e.schonDa.length ? `${e.schonDa.length === 1 ? '1 Position stand' : `${e.schonDa.length} Positionen standen`} schon im Angebot — nur Neues dazu.` : null);
    const neu = e.neu;
    const teil: Partial<Form> = { positionen: [...positionen, ...neu] };
    if (von && von !== form.gesellschaft) {
      if (!positionen.length || !form.gesellschaft) { teil.gesellschaft = von; merkeGesellschaft(von); setMischHinweis(null); }
      else setMischHinweis(`„${p.titel}“ gehört zu ${GES_WAHL.find(x => x.id === von)?.label ?? von} — Absender bleibt ${GES_WAHL.find(x => x.id === form.gesellschaft)?.label ?? form.gesellschaft}. Getrennte Angebote je Gesellschaft sind sauberer.`);
    }
    aendern(teil);
  };

  // ── Vorschau ──
  const empf = empfaengerAus(k, firma);
  // Vorschau wie das spätere PDF: Platzhalter gefüllt (die Nummer kommt erst beim Stellen).
  const luecken2 = angebotLuecken(form);
  const dokEntwurf = angebotDokument({ ...angebotPlatzhalterFuellen(form, platzhalterWerte), id, status: 'entwurf', version: start?.version ?? 1, angelegt: '', geaendert: '' } as Angebot, absenderAus(g ?? { id: form.gesellschaft ?? GES_WAHL[0].id }, { angebot: true }), empf, heute);
  const ampel = useMemo(() => {
    if (!k) return { hinweise: ['Kein Empfänger gewählt.'] };
    const ctx = { hatMandat: crm.stand.mandate.some(m => m.status === 'aktiv' && m.kontaktIds.includes(k.id)), hatChance: crm.stand.chancen.some(c => OFFENE_STUFEN.includes(c.stufe) && c.kontaktIds.includes(k.id)) };
    if (k.eingeschraenkt || k.werbesperre) return { sperre: kanalStatus(k, 'mail', ctx).grund, hinweise: [] };
    const st = kanalStatus(k, 'mail', ctx);
    if (st.grund === 'keine Adresse') return { hinweise: ['Keine E-Mail-Adresse am Kontakt — das PDF entsteht trotzdem; bitte auf anderem Weg senden.'] };
    return { hinweise: st.farbe === 'gruen' ? [] : [`Kanal-Ampel ${st.farbe}: ${st.grund}. Ein angefragtes Angebot ist Vertragsanbahnung (Art. 6 Abs. 1 lit. b DSGVO) — nur senden, wenn es angefragt wurde, ohne Werbung.`] };
  }, [k, crm.stand.mandate, crm.stand.chancen]);
  const fehlt = [!form.gesellschaft ? 'Absender (Gesellschaft)' : '', dealFrage ? 'Deal wählen (dieser oder neu)' : '', absenderFehlt.length ? `Absender: ${absenderFehlt.join(', ')}` : '', !k ? 'Empfänger' : '', !positionen.length ? 'mindestens eine Position' : positionen.length && !(s.gesamt.netto > 0) ? 'eine Summe über 0 €' : '', !form.titel.trim() ? 'Titel' : '', form.gueltigBis < heute ? '„gültig bis“ in der Zukunft' : '', zahlFehler ?? zahlweiseProblem(form) ?? ''].filter(Boolean);

  async function zurVorschau() {
    offen.current = true; // auch ein unveränderter, vorbelegter Entwurf wird vor der Vorschau gespeichert
    await speichernJetzt();
    const m = mailVorlage({ anrede: k?.anrede, vorname: k?.vorname, nachname: k?.nachname, titel: form.titel, nummer: NUMMER_PLATZHALTER, gueltigBis: form.gueltigBis, absender: v?.name ?? '', firma: firma?.name, heute }, texteProdukt);
    setMail({ an: k?.email ?? '', ...m });
    setMeldung(null);
    setAnsicht('vorschau');
  }
  async function senden() {
    await speichernJetzt();
    if (!standRef.current) { setMeldung('Der Entwurf ist noch nicht gespeichert — bitte kurz warten und noch einmal.'); return; }
    const r = await angebotPost({ aktion: 'stellen', id, stand: standRef.current, nachfassenAm: nachfassen });
    if (!r.ok || !r.angebot) {
      if (r.status === 409 && r.aktuell) { standRef.current = r.aktuell.stand; daten.uebernehmen(r.aktuell); }
      // B9: der Server kennt einen offenen Deal mit anderem Produkt, den diese Ansicht noch nicht sah — neu laden, dann steht die Rückfrage da.
      if ((r as { grund?: unknown }).grund === 'deal-frage') { void api.laden(true); setAnsicht('bearbeiten'); }
      setMeldung(r.fehler ?? 'Nicht gesendet.');
      return;
    }
    const nr = r.angebot.nummer ?? '';
    const ein = (t: string) => t.split(NUMMER_PLATZHALTER).join(nr);
    const pdf = r.pdf as { id: string; name: string };
    const link = mailtoLink(mail.an.trim() || undefined, ein(mail.betreff), ein(mail.text));
    daten.uebernehmen(r.angebot);
    if (form.gesellschaft) merkeGesellschaft(form.gesellschaft);
    pdfLaden(pdf.id, pdf.name);
    // 26.10. (Kevin): die Mail mit dem PDF als Entwurf ins eigene Gmail — dort wird gesendet. Das Mail-Programm öffnet sich nicht mehr von selbst.
    let gmail: Gestellt['gmail'];
    if (gmailEntwurf) {
      const g2 = await angebotPost({ aktion: 'gmail-entwurf', id, an: mail.an.trim(), betreff: ein(mail.betreff), text: ein(mail.text) });
      gmail = g2.ok ? { ok: true, von: String(g2.von ?? ''), text: String(g2.text ?? 'Entwurf liegt in Gmail.') } : { ok: false, text: g2.fehler ?? 'Gmail-Entwurf nicht angelegt.' };
    }
    void api.laden(true);
    onGestellt({ angebot: r.angebot, pdf, mailto: link, hinweise: (r.hinweise as string[] | undefined) ?? [], ...(typeof r.dealId === 'string' ? { dealId: r.dealId } : {}), ...(gmail ? { gmail } : {}) });
  }

  if (ansicht === 'vorschau') {
    return <Vorschau dok={dokEntwurf} logoUrl={logoUrl} mail={mail} setMail={setMail} ampel={ampel} luecken={luecken} absenderWeg={absenderWeg} nachfassen={nachfassen} setNachfassen={setNachfassen} onZurueck={() => setAnsicht('bearbeiten')} onSenden={senden} meldung={meldung} nurEntwurf={daten.nurEntwuerfe ? NUR_ENTWURF : null}
      angebotId={id} gmailEntwurf={gmailEntwurf} setGmailEntwurf={setGmailEntwurf} luecken2={luecken2} />;
  }

  const statusText = { ruhig: 'noch nicht gespeichert', wartet: 'Änderung …', speichert: 'speichert …', gespeichert: 'Entwurf gespeichert', fehler: 'nicht gespeichert' }[status];
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 14, paddingBottom: 8, minWidth: 0 }}>
      {meldung && <Karte i={0} akzent={LEUCHT.achtung}><div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: TYP.bedien, color: C.inkDim }}><span>{meldung}</span><button onClick={() => setMeldung(null)} style={{ background: 'none', border: 'none', color: C.aktiv, cursor: 'pointer' }}>ok</button></div></Karte>}
      {meine && (
        <Karte i={0} akzent={LEUCHT.achtung}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', fontSize: TYP.bedien, color: C.inkDim }}>
            <span style={{ flex: 1, minWidth: 200 }}>Deine Fassung („{meine.titel || 'ohne Titel'}“, {meine.positionen.length} Position{meine.positionen.length === 1 ? '' : 'en'}) ist gemerkt.</span>
            <button onClick={() => { void navigator.clipboard?.writeText([meine.titel, meine.einleitung, ...meine.positionen.map(p => `${p.titel}${p.text ? ` — ${p.text}` : ''}`), meine.schluss].filter(Boolean).join('\n\n')).catch(() => {}); }} style={{ background: 'none', border: 'none', color: C.aktiv, cursor: 'pointer' }}>kopieren</button>
            <button onClick={() => { setMeine(null); }} style={{ background: 'none', border: 'none', color: C.inkLeise, cursor: 'pointer' }}>verwerfen</button>
            <Knopf onClick={() => { const f = meine; setMeine(null); setMeldung(null); aendern(f); }}>Deine Fassung übernehmen</Knopf>
          </div>
        </Karte>
      )}

      {/* Freigabe eines Team-Angebots (14.11.): nur Inhaber/volle Mitglieder entscheiden — der Server prüft das. */}
      {!daten.nurEntwuerfe && aktuell?.freigabe && <FreigabeKarte a={aktuell} onNeu={x => { standRef.current = x.stand; daten.uebernehmen(x); }} />}
      <Karte i={0}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
          <span style={kopf}>1 · Für wen</span>
          <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: TYP.bedien, color: status === 'fehler' ? LEUCHT.kritisch : C.inkLeise }}>{start?.version && start.version > 1 ? `Version ${start.version} · ` : ''}{statusText}</span>
            <button onClick={onListe} style={{ background: 'none', border: 'none', color: C.aktiv, cursor: 'pointer', fontSize: TYP.bedien }}>alle Angebote ›</button>
          </span>
        </div>
        <KontaktSuche kontakte={kontakte} gewaehlt={k} firma={firma} onWahl={kontaktWaehlen} onNeu={neuerKontakt} />
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginTop: 10 }}>
          {/* B17 (14.10.): Konto „nur Business“ wählt nur unter den Gesellschaften, die der Server liefert (nie die Privat-Einheit). */}
          <Wahl<Gesellschaftskennung> label="Gesellschaft" liste={daten.nurEntwuerfe ? GES_WAHL.filter(g => daten.gesellschaften.some(x => x.id === g.id)) : GES_WAHL} wert={form.gesellschaft} onWahl={x => { merkeGesellschaft(x); aendern({ gesellschaft: x }); }} />
          {(deals.length > 0 || deal) && (
            <Wahl<string> label="Deal" leer={form.dealWahl === 'neu' ? 'neuer Deal beim Senden' : '+ Deal'} liste={[...(deal && !deals.some(d => d.id === deal.id) ? [deal] : []), ...deals].map(d => ({ id: d.id, label: d.titel, hinweis: [crm.stufen.find(x => x.id === d.stufe)?.label, produktName(d.leistungId)].filter(Boolean).join(' · ') }))}
              wert={form.dealId ?? null} onWahl={x => aendern({ dealId: x, dealWahl: 'deal' })} onLeeren={() => aendern({ dealId: undefined, dealWahl: 'neu' })} leerenLabel="ohne Deal (beim Senden neu)" />
          )}
          {!deals.length && !deal && k && <span style={klein}>Kein offener Deal — beim Senden entsteht einer in Stufe „Angebot“.</span>}
          {luecken.length > 0 && <Chip farbe={absenderFehlt.length ? LEUCHT.kritisch : LEUCHT.achtung}>Absender: {luecken.join(', ')} fehlt</Chip>}
        </div>
        {dealFrage && deal && (
          <div style={{ marginTop: 10 }}>
            <Hinweis art="achtung" rolle="status" titel={dealFrageText(produktName(deal.leistungId) ?? deal.titel)}
              aktion={<span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><Knopf onClick={() => aendern({ dealWahl: 'deal' })}>Zu diesem Deal</Knopf><Knopf leise onClick={() => aendern({ dealId: undefined, dealWahl: 'neu' })}>Neuer Deal</Knopf></span>}>
              Offen ist „{deal.titel}“ ({produktName(deal.leistungId) ?? 'anderes Produkt'}) — dieses Angebot enthält {produktName(hauptprodukt) ?? 'ein anderes Produkt'}.{deals.length > 1 ? ' Oder oben einen anderen Deal wählen.' : ''}
            </Hinweis>
          </div>
        )}
        {!form.gesellschaft && (
          <div style={{ marginTop: 10 }}><Hinweis art="achtung" rolle="status" titel="Absender wählen">Für dieses Angebot steht keine Gesellschaft fest — oben „Gesellschaft“ wählen (oder ein Produkt anklicken). Bis dahin wird der Entwurf nicht gespeichert.</Hinweis></div>
        )}
        {absenderFehlt.length > 0 && absenderWeg && (
          <div style={{ marginTop: 10 }}>
            <Hinweis art="kritisch" titel="Absender unvollständig" aktion={<Link href={absenderWeg} style={{ color: LEUCHT.kritisch, fontWeight: 700, fontSize: TYP.bedien }}>Absender ergänzen ›</Link>}>
              Es fehlt {absenderFehlt.join(' und ')} — ohne sie geht kein Angebot hinaus. Gepflegt wird der Absender unter Unternehmen › {v?.name ?? 'Gesellschaft'} › Absender.
            </Hinweis>
          </div>
        )}
        {/* K6a (29.09.): freie Zeit zeigen → Termin-Entwurf mit Bezug (Kontakt/Firma/Deal) — erst „Speichern“ legt an. */}
        {k && api.ich && <div style={{ marginTop: 10 }}><TerminVorschlag ich={api.ich} heute={heute} titel={form.titel} {...(start?.nummer ? { nummer: start.nummer } : {})} kunde={firma?.name ?? anzeigename(k)} kontaktId={k.id} {...(form.firmaId ? { firmaId: form.firmaId } : {})} {...(form.dealId ? { dealId: form.dealId } : {})} /></div>}
      </Karte>

      <Karte i={1}>
        <div style={{ ...kopf, marginBottom: 10 }}>2 · Was</div>
        <Katalog leistungen={crm.stand.leistungen} gesellschaft={form.gesellschaft ?? null} kleinunternehmer={x => !!x && !!mitVorgaben(gesellschaftVon(x)).kleinunternehmer} onDazu={dazu} positionen={positionen} onWeg={ids => setzePos(positionen.filter(x => !ids.includes(x.id)))} />
        {mischHinweis && <div style={{ fontSize: TYP.bedien, color: LEUCHT.business, marginTop: 8 }}>{mischHinweis}</div>}
        {dazuHinweis && <div role="status" style={{ fontSize: TYP.bedien, color: C.inkDim, marginTop: 8 }}>{dazuHinweis}</div>}
        <div style={{ marginTop: 14 }}>
          <input value={form.titel} onChange={e => { setVonHand(h => ({ ...h, titel: true })); aendern({ titel: e.target.value, titelVonHand: true }); }} placeholder="Titel des Angebots (z. B. Retainer Strategie 2027)" aria-label="Titel des Angebots"
            style={{ ...feld, fontSize: TYP.body, fontWeight: 700, padding: '10px 13px' }} />
          {vonHand.titel && titelAuto && titelAuto !== form.titel && (
            <button type="button" onClick={() => { setVonHand(h => ({ ...h, titel: false })); aendern({ titel: titelAuto, titelVonHand: undefined }); }}
              style={{ marginTop: 6, background: 'none', border: 'none', color: C.aktiv, cursor: 'pointer', fontSize: TYP.bedien, padding: 0 }}>{`Titel aus den Produkten: „${titelAuto}“`}</button>
          )}
        </div>
        <div style={{ marginTop: 6 }}>
          {positionen.map((p, i) => (
            <PositionZeile key={p.id} p={p} nr={i + 1} kleinunternehmer={ku} laufzeiten={laufzeitenZurWahl(p.leistungId ? crm.stand.leistungen.find(l => l.id === p.leistungId) : undefined)}
              textFehlt={!!p.leistungId && produktAngebotFehlt(crm.stand.leistungen.find(l => l.id === p.leistungId) ?? {}).length > 0}
              onAendern={teil => setzePos(positionen.map(x => (x.id !== p.id ? x : 'laufzeitMonate' in teil || 'basis' in teil ? positionNachLaufzeit({ ...x, ...teil }, crm.stand.leistungen) : { ...x, ...teil })))}
              onWeg={() => setzePos(positionen.filter(x => x.id !== p.id))}
              onHoch={i > 0 ? () => { const n = [...positionen]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; setzePos(n); } : undefined} />
          ))}
          {!positionen.length && <div style={{ ...klein, padding: '10px 0' }}>Produkt oben anklicken — oder eine freie Position.</div>}
          <button onClick={() => setzePos([...positionen, freiePosition(ku)])} style={{ marginTop: 8, background: 'none', border: 'none', color: C.aktiv, cursor: 'pointer', fontSize: 13, padding: 0 }}>+ freie Position</button>
        </div>
        {/* 26.10. (Kevin): Zahlung anpassen — Raten, Anzahlung + Rest oder ein eigener Satz; steht so im PDF. */}
        {positionen.length > 0 && <ZahlweiseWahl wert={form.zahlweise} positionen={positionen} ku={ku} onAendern={z => aendern({ zahlweise: z ?? undefined })} onFehler={setZahlFehler} />}
      </Karte>

      <Karte i={2}>
        <div style={{ ...kopf, marginBottom: 10 }}>3 · Rahmen</div>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: TYP.bedien, color: C.inkDim }}>gültig bis
            <input type="date" value={form.gueltigBis} min={heute} onChange={e => e.target.value && aendern({ gueltigBis: e.target.value })} style={{ ...feld, fontSize: TYP.bedien, padding: '7px 10px', width: 160 }} /></label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: TYP.bedien, color: C.inkDim }}>Zahlungsziel
            <input inputMode="numeric" value={String(form.zahlungszielTage)} onChange={e => { const n = Math.round(Number(e.target.value)); if (e.target.value === '' || (Number.isFinite(n) && n >= 0 && n <= 180)) aendern({ zahlungszielTage: e.target.value === '' ? 0 : n }); }} style={{ ...feld, fontSize: TYP.bedien, padding: '7px 10px', width: 70, textAlign: 'right' }} aria-label="Zahlungsziel in Tagen" /> Tage</label>
          {ku && <Chip farbe={C.inkDim}>Kleinunternehmer · ohne USt</Chip>}
        </div>
        {/* 26.10. (Kevin): Standardtext wählbar — wenn es keinen sauberen Prozess/kein Gespräch gab, der neutrale Satz statt des Produkttexts. */}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', fontSize: TYP.bedien, color: C.inkLeise, marginTop: 4 }}>
          Text:
          <button type="button" onClick={() => { setVonHand(h => ({ ...h, einleitung: true, schluss: true })); aendern(angebotStandardtext({ vorname: k?.vorname, nachname: k?.nachname, gueltigBis: form.gueltigBis })); }}
            style={{ background: 'none', border: `1px solid ${C.linie}`, borderRadius: 999, color: form.einleitung === angebotStandardtext({ vorname: k?.vorname, nachname: k?.nachname, gueltigBis: form.gueltigBis }).einleitung ? LEUCHT.gut : C.aktiv, cursor: 'pointer', fontSize: TYP.bedien, padding: '5px 12px' }}>Standardtext (unverbindliches Angebot)</button>
          {texteProdukt?.einleitung && <button type="button" onClick={() => { setVonHand(h => ({ ...h, einleitung: false, schluss: false })); aendern(angebotVorlage(vorlageEingabe, texteProdukt)); }}
            style={{ background: 'none', border: `1px solid ${C.linie}`, borderRadius: 999, color: C.aktiv, cursor: 'pointer', fontSize: TYP.bedien, padding: '5px 12px' }}>Text des Produkts</button>}
        </div>
        <TextFeld label="Einleitung" wert={form.einleitung} vonHand={vonHand.einleitung} onAendern={t => { setVonHand(h => ({ ...h, einleitung: true })); aendern({ einleitung: t }); }}
          onVorlage={() => { setVonHand(h => ({ ...h, einleitung: false })); aendern({ einleitung: angebotVorlage(vorlageEingabe, texteProdukt).einleitung }); }} />
        <TextFeld label="Schluss" wert={form.schluss} vonHand={vonHand.schluss} onAendern={t => { setVonHand(h => ({ ...h, schluss: true })); aendern({ schluss: t }); }}
          onVorlage={() => { setVonHand(h => ({ ...h, schluss: false })); aendern({ schluss: angebotVorlage(vorlageEingabe, texteProdukt).schluss }); }} />
        {luecken2.length > 0 && (
          <div style={{ marginTop: 10 }}><Hinweis art="achtung" rolle="status" titel="Noch Lücken im Text">{luecken2.join(', ')}: dort steht noch „[von Hand: …]“ bzw. ein Platzhalter — ausfüllen oder oben den Standardtext nehmen. So ginge es sonst ins PDF.</Hinweis></div>
        )}
        {/* 26.10. (Kevin): unter Rahmen das Ganze ansehen und herunterladen. */}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginTop: 14 }}>
          <Knopf farbe={LEUCHT.gut} aus={!daten.nurEntwuerfe && fehlt.length > 0} onClick={zurVorschau}>Angebot ansehen &amp; herunterladen ›</Knopf>
          {!daten.nurEntwuerfe && fehlt.length > 0 && <span style={klein}>fehlt: {fehlt.join(', ')}</span>}
        </div>
      </Karte>

      {/* Summenleiste (08.10., Woche 2 · 3.14): über den Baustein der Hauptaktion (.ui-aktion) — am Handy unten mitlaufend und über der
          Tastatur, ohne Umbruch-Chaos bei 375 px: oben die Summen (wischbar), darunter „fehlt“ und die Hauptaktion. */}
      <Aktionsleiste>
        <div className="angebot-summen" style={{ display: 'flex', gap: 16, alignItems: 'center', overflowX: 'auto', scrollbarWidth: 'none', minWidth: 0 }}>
          <Summe label="einmalig" netto={s.einmalig.netto} brutto={s.einmalig.brutto} ku={ku} />
          <Summe label="monatlich" netto={s.monat.netto} brutto={s.monat.brutto} ku={ku} />
          {/* 24.10.: Tages-/Stundensätze getrennt — geplante Menge je Monat, abgerechnet wird die echte (nie unter „einmalig“). */}
          <Summe label={aufwandLabel(positionen)} netto={s.aufwand.netto} brutto={s.aufwand.brutto} ku={ku} />
          <Summe label="jährlich" netto={s.jahr.netto} brutto={s.jahr.brutto} ku={ku} />
          <Summe label="Gesamtwert" netto={s.gesamt.netto} brutto={s.gesamt.brutto} ku={ku} stark />
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {daten.nurEntwuerfe
            ? <span style={{ fontSize: TYP.bedien, color: C.inkLeise, flex: '1 1 180px', minWidth: 0 }}>{NUR_ENTWURF}</span>
            : fehlt.length > 0 && <span style={{ fontSize: TYP.bedien, color: C.inkLeise, flex: '1 1 180px', minWidth: 0 }}>fehlt: {fehlt.join(', ')}</span>}
          {/* Rolle „nur Business“ (13.10.): nur die Vorschau — gestellt wird durch Inhaber oder volle Mitglieder (Server: 403). */}
          <Knopf farbe={LEUCHT.gut} aus={!daten.nurEntwuerfe && fehlt.length > 0} onClick={zurVorschau}>{daten.nurEntwuerfe ? 'Vorschau ›' : 'Ansehen & PDF ›'}</Knopf>
        </div>
      </Aktionsleiste>
    </div>
  );
}

function Summe({ label, netto, brutto, ku, stark }: { label: string; netto: number; brutto: number; ku: boolean; stark?: boolean }) {
  if (!netto && !stark) return null;
  return (
    <span style={{ display: 'grid', gap: 1, flex: '0 0 auto' }}>
      <span style={{ fontSize: 11, color: C.inkLeise, letterSpacing: '.06em', textTransform: 'uppercase' }}>{label}</span>
      <span style={{ fontSize: stark ? 17 : 14, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: stark ? LEUCHT.gut : C.ink }}>{euroCent(netto)}{ku ? '' : <span style={{ fontSize: 12, color: C.inkLeise, fontWeight: 500 }}> netto · {euroCent(brutto)} brutto</span>}</span>
    </span>
  );
}

function TextFeld({ label, wert, vonHand, onAendern, onVorlage }: { label: string; wert: string; vonHand: boolean; onAendern: (t: string) => void; onVorlage: () => void }) {
  return (
    <label style={{ display: 'grid', gap: 4, marginTop: 8 }}>
      <span style={{ display: 'flex', justifyContent: 'space-between', fontSize: TYP.bedien, color: C.inkLeise }}>{label}{vonHand && <button type="button" onClick={onVorlage} style={{ background: 'none', border: 'none', color: C.aktiv, cursor: 'pointer', fontSize: TYP.bedien, padding: 0 }}>Vorlage wiederherstellen</button>}</span>
      <textarea value={wert} onChange={e => onAendern(e.target.value)} rows={Math.min(10, Math.max(3, wert.split('\n').length + 1))} aria-label={label} style={{ ...feld, fontSize: TYP.bedien, lineHeight: 1.5, padding: '9px 12px', resize: 'vertical' }} />
    </label>
  );
}

/** Schnellsuche nach Person (Name, Firma, E-Mail) — Enter nimmt den ersten Treffer. */
function KontaktSuche({ kontakte, gewaehlt, firma, onWahl, onNeu }: { kontakte: Kontakt[]; gewaehlt?: Kontakt; firma?: Firma; onWahl: (k: Kontakt | null) => void; onNeu: (p: NeuPerson) => Promise<string | null> }) {
  const [q, setQ] = useState('');
  const [auf, setAuf] = useState(!gewaehlt);
  const [neu, setNeu] = useState<NeuPerson | null>(null);
  const treffer = useMemo(() => (q.trim() ? kontakte.filter(k => !k.eingeschraenkt && suchPasst([anzeigename(k), k.firma, k.email, ...(k.emails ?? []).map(e => e.adresse)], q)).slice(0, 8) : []), [kontakte, q]);
  if (gewaehlt && !auf) {
    return (
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ fontSize: TYP.body, fontWeight: 700 }}>{anzeigename(gewaehlt)}</span>
        {firma && <span style={{ fontSize: TYP.bedien, color: C.inkDim }}>{firma.name}</span>}
        {gewaehlt.email && <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>{gewaehlt.email}</span>}
        <Chip farbe={C.inkDim}>{gewaehlt.anrede === 'Du' ? 'Du' : 'Sie'}</Chip>
        {gewaehlt.werbesperre && <Chip farbe={LEUCHT.kritisch}>Werbesperre</Chip>}
        <button onClick={() => { setAuf(true); setQ(''); }} style={{ background: 'none', border: 'none', color: C.aktiv, cursor: 'pointer', fontSize: TYP.bedien }}>ändern</button>
      </div>
    );
  }
  return (
    <div style={{ position: 'relative' }}>
      <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Kontakt suchen — Name, Firma oder E-Mail" aria-label="Kontakt suchen"
        onKeyDown={e => { if (e.key === 'Enter' && treffer[0]) { onWahl(treffer[0]); setAuf(false); } if (e.key === 'Escape' && gewaehlt) setAuf(false); }}
        style={{ ...feld, fontSize: TYP.body, padding: '11px 14px' }} />
      {treffer.length > 0 && (
        <div role="listbox" style={{ marginTop: 6, display: 'grid', gap: 2, background: hauch(.03), borderRadius: 12, padding: 4 }}>
          {treffer.map(k => (
            <button key={k.id} role="option" aria-selected={false} onClick={() => { onWahl(k); setAuf(false); }} className="fassbar"
              style={{ textAlign: 'left', background: 'none', border: 'none', borderRadius: 9, padding: '8px 10px', cursor: 'pointer', color: C.ink, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'baseline' }}>
              <span style={{ fontWeight: 600, fontSize: TYP.bedien }}>{anzeigename(k)}</span>
              {k.firma && <span style={{ fontSize: TYP.bedien, color: C.inkDim }}>{k.firma}</span>}
              {k.email && <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>{k.email}</span>}
              {k.werbesperre && <span style={{ fontSize: 12, color: LEUCHT.kritisch }}>Werbesperre</span>}
            </button>
          ))}
        </div>
      )}
      {q.trim() && !treffer.length && !neu && <div style={{ ...klein, marginTop: 6 }}>Niemand gefunden.</div>}
      {neu ? <NeuerKontakt start={neu} onAbbruch={() => setNeu(null)} onAnlegen={async p => { const f = await onNeu(p); if (!f) { setNeu(null); setAuf(false); setQ(''); } return f; }} />
        : <button type="button" onClick={() => setNeu(personAusSuche(q))} style={{ marginTop: 8, background: 'none', border: 'none', color: C.aktiv, cursor: 'pointer', fontSize: TYP.bedien, padding: 0, minHeight: 32 }}>+ Neuen Kontakt anlegen</button>}
      {gewaehlt && <button onClick={() => setAuf(false)} style={{ marginTop: 6, background: 'none', border: 'none', color: C.aktiv, cursor: 'pointer', fontSize: TYP.bedien, padding: 0 }}>bei {anzeigename(gewaehlt)} bleiben</button>}
    </div>
  );
}

export type NeuPerson = { vorname: string; nachname: string; email: string; firma: string };
/** EIN Anlege-Weg für neue Kunden aus dem Angebots-Bereich (Editor und Liste) — derselbe wie die Kartei (POST /api/crm/person). */
export async function kundeAnlegen(api: CrmApi, p: NeuPerson): Promise<{ kontaktId: string; firmaId?: string } | { fehler: string }> {
  const r = await api.personAnlegen('kartei', {
    vorname: p.vorname.trim(), nachname: p.nachname.trim(), ...(p.email.trim() ? { email: p.email.trim() } : {}), ...(p.firma.trim() ? { firma: p.firma.trim() } : {}),
    lebensphase: 'kontakt', anrede: 'Sie', zustaendig: zustaendigFuer('kartei', undefined, api.ich),
  });
  if (!r.ok || !r.kontaktId) return { fehler: r.fehler ?? 'Nicht angelegt.' };
  return { kontaktId: r.kontaktId, ...(r.firmaId ? { firmaId: r.firmaId } : {}) };
}
/** Suchtext als Startwert: eine Adresse wird E-Mail, sonst „Vorname Nachname“. */
export function personAusSuche(q: string): NeuPerson {
  const t = q.trim();
  if (t.includes('@')) return { vorname: '', nachname: '', email: t, firma: '' };
  const teile = t.split(/\s+/).filter(Boolean);
  return { vorname: teile.length > 1 ? teile.slice(0, -1).join(' ') : '', nachname: teile.length ? teile[teile.length - 1] : '', email: '', firma: '' };
}
export function NeuerKontakt({ start, onAnlegen, onAbbruch }: { start: NeuPerson; onAnlegen: (p: NeuPerson) => Promise<string | null>; onAbbruch: () => void }) {
  const [p, setP] = useState(start);
  const [fehler, setFehler] = useState<string | null>(null);
  const eingabe = (k: keyof NeuPerson, platz: string, auto: string, typ = 'text') => (
    <input value={p[k]} type={typ} autoComplete={auto} placeholder={platz} aria-label={platz.replace(/ \*$/, '')}
      onChange={e => setP(x => ({ ...x, [k]: e.target.value }))} onInput={e => { const v = (e.target as HTMLInputElement).value; setP(x => ({ ...x, [k]: v })); }}
      style={{ ...feld, fontSize: TYP.bedien, padding: '9px 12px' }} />
  );
  return (
    <form onSubmit={async e => { e.preventDefault(); if (!p.nachname.trim()) return; setFehler(null); setFehler(await onAnlegen(p)); }}
      style={{ marginTop: 8, display: 'grid', gap: 8, padding: 12, borderRadius: 12, background: hauch(.03) }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 200px), 1fr))', gap: 8 }}>
        {eingabe('vorname', 'Vorname', 'given-name')}
        {eingabe('nachname', 'Nachname *', 'family-name')}
        {eingabe('email', 'E-Mail', 'email', 'email')}
        {eingabe('firma', 'Firma (bestehend oder neu)', 'organization')}
      </div>
      {fehler && <div role="alert" style={{ fontSize: TYP.bedien, color: LEUCHT.kritisch, lineHeight: 1.5 }}>{fehler}</div>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Knopf typ="submit" aus={!p.nachname.trim()}>Anlegen und wählen</Knopf>
        <Knopf leise onClick={onAbbruch}>Abbrechen</Knopf>
      </div>
    </form>
  );
}

