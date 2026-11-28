'use client';

// ─── Rechnungen schreiben · Editor (08.10.) ─────────────────────────────────
// Kevin 08.10.: „Rechnungen schreiben wie das Angebots-Tool.“ Ein Entwurf auf EINER Fläche: Absender (Gesellschaft), Empfänger
// (Momentaufnahme, aus der Kartei vorbelegt), Leistungszeitraum, Positionen, Steuerhinweis, Texte — darunter die Vorschau im
// Layout des PDFs und EINE Hauptaktion „Rechnung stellen“. Der Entwurf speichert von selbst (Stand/409, nacheinander). Fehlt eine
// Pflichtangabe (§ 14 Abs. 4 UStG), steht sie als Liste mit Weg da, und „stellen“ bleibt aus — der Server prüft dasselbe (409).
// Gestellte Rechnungen zeigt dieselbe Fläche nur lesend: PDF, Mail-Entwurf, Storno, Mahnung. Hinweis, keine Steuerberatung.

import { hauch } from '@/lib/make-one/hauch';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import type { Rechnung } from '@/lib/finanzen/finanzplan-bestand';
import type { AnschriftAnFirma, RechnungEmpfaenger, RechnungPosition, SteuerHinweis } from '@/lib/finanzen/rechnung/typen';
import { FARBE as C, TYP, LEUCHT } from '@/lib/make-one/design';
import { KERN_EINHEITEN, PRIVAT_GESELLSCHAFTEN, finanzOrtName, type Gesellschaftskennung } from '@/lib/einheiten';
import { nettoAusBrutto } from '@/lib/finanzen/ust';
import { mitVorgaben } from '@/lib/crm/gesellschaften';
import { absenderAus } from '@/lib/crm/angebot-dokument';
import { euroCent, centAusEingabe, eingabeAusCent, mengeAusEingabe, mengeText, mailtoLink, UST_SAETZE } from '@/lib/crm/angebote';
import {
  pflichtFehlt, rechnungSummen, kundeAus, mahnVorschlag, mahnMail, rechnungMail, positionNetto, mahnstufeVon, mahnLabel, KEINE_STEUERBERATUNG, statusWechselFehlt,
  RECHNUNG_GRENZEN, positionenAusAngebot, istZugeordnet, ZUORDNUNG_FEHLT, ZUORDNUNG_NACHTRAGEN, type Zuordnung,
} from '@/lib/finanzen/rechnung/regeln';
import { rechnungDokument, bankZeile } from '@/lib/finanzen/rechnung/dokument';
import { Blatt } from '../crm/angebot/Blatt';
import { Karte, Knopf, Chip, Hinweis, Pillen, Segmente, Feldzeile, Ueberschrift, Schalter, feld, useRueckfrage } from '../ui';
import { katalogLaden, neueAnfrage, pdfLaden, xrechnungLaden, rechnungPost, type RechnungDaten, type RechnungMitFassung, type AbsenderAnzeige, type RechnungKatalog } from './daten';
import { angebotPositionenAusProdukt } from '@/lib/crm/produkt-karte';
import { Wahl } from '../crm/Wahl';
import { WEG } from '@/lib/wege';
import { localDay, tagVon } from '@/lib/zeit';
import { BelegSendenKnopf } from '../inbox/BelegSenden';
import { neueKennung } from '@/lib/kennung';
import { anzahl } from '@/lib/text/zahlwort';
import { KundeSuche, ZuordnungChip } from './KundeZuordnen';

/** Namen für den Zuordnungs-Chip: was der Server zur Liste mitgab, dazu die Kartei des Editors (frisch gewählte Kunden). */
function namenAus(stand: Record<string, string> | undefined, k: RechnungKatalog | null): Record<string, string> {
  return { ...(stand ?? {}), ...Object.fromEntries([...(k?.firmen ?? []), ...(k?.personen ?? [])].map(x => [x.id, x.name])) };
}
const zuordnungVon = (r: Zuordnung): Zuordnung => ({ ...(r.kundeFirmaId ? { kundeFirmaId: r.kundeFirmaId } : {}), ...(r.kontaktId ? { kontaktId: r.kontaktId } : {}), ...(r.mandatId ? { mandatId: r.mandatId } : {}) });

type Form = Pick<Rechnung, 'firmaId' | 'titel' | 'leistungVon' | 'leistungBis' | 'notiz'> & {
  empfaenger: RechnungEmpfaenger; positionen: RechnungPosition[]; zahlungszielTage: number;
  steuerHinweis?: SteuerHinweis; steuerfreiGrund?: string; einleitung?: string; schluss?: string;
};
const klein = { fontSize: TYP.bedien, color: C.inkLeise, lineHeight: 1.5 } as const;
const kopf = { fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: C.inkDim } as const;
const zelle = { ...feld, fontSize: TYP.bedien, padding: '8px 10px' } as const;
const gesName = (g: string) => KERN_EINHEITEN.find(e => e.id === g)?.label ?? g;

/** Ein Entwurf ohne Positionen (Altbestand „+ Rechnung“): eine Position aus Betrag/Netto vorbelegen, damit er gestellt werden kann. */
function formAus(r: Rechnung): Form {
  const positionen = r.positionen?.length ? r.positionen : r.betrag > 0 ? [{
    id: 'p1', titel: r.titel || 'Leistung', text: '', menge: 1, einheit: 'pauschal',
    einzelpreisCent: Math.round((r.netto ?? nettoAusBrutto(r.betrag, r.ustSatz ?? 19)) * 100), ustSatz: (UST_SAETZE as readonly number[]).includes(r.ustSatz ?? 19) ? r.ustSatz ?? 19 : 19,
  }] : [];
  return {
    firmaId: r.firmaId, titel: r.titel, leistungVon: r.leistungVon, leistungBis: r.leistungBis, notiz: r.notiz,
    // „Kunde“ ist nur der Platzhalter eines neuen Entwurfs (27.10.: stand vorher als Firma im Feld).
    empfaenger: r.empfaenger ?? (r.kunde && r.kunde !== 'Kunde' ? { firma: r.kunde } : {}), positionen, zahlungszielTage: r.zahlungszielTage ?? 14,
    steuerHinweis: r.steuerHinweis, steuerfreiGrund: r.steuerfreiGrund, einleitung: r.einleitung, schluss: r.schluss,
  };
}

export function RechnungEditor({ start, daten, onZu, onOeffnen }: { start: RechnungMitFassung; daten: RechnungDaten; onZu: () => void; /** Eine andere Rechnung öffnen (Kopie, Storno, 27.10.). */ onOeffnen?: (id: string) => void }) {
  if (start.status !== 'geplant') return <RechnungAnsicht r={start} daten={daten} onZu={onZu} onOeffnen={onOeffnen} />;
  return <Entwurf start={start} daten={daten} onZu={onZu} />;
}

// ── Entwurf ──────────────────────────────────────────────────────────────────

function Entwurf({ start, daten, onZu }: { start: RechnungMitFassung; daten: RechnungDaten; onZu: () => void }) {
  const heute = localDay();
  const gesellschaften = daten.stand?.gesellschaften ?? [];
  const [form, setForm] = useState<Form>(() => formAus(start));
  // Zahlungsziel als Text (27.10.): leer heißt „Vorgabe der Gesellschaft“ beim Verlassen — vorher wurde ein geleertes Feld still 0 Tage.
  const [zielText, setZielText] = useState(() => String(formAus(start).zahlungszielTage));
  useEffect(() => { setZielText(t => (t === '' ? t : String(form.zahlungszielTage))); }, [form.zahlungszielTage]);
  // Ein Altbestand-Entwurf ohne Positionen wird beim bloßen Öffnen nicht umgeschrieben — erst eine Änderung oder „stellen“ speichert ihn.
  const [status, setStatus] = useState<'neu' | 'gespeichert' | 'wartet' | 'speichert' | 'fehler'>(start.positionen ? 'gespeichert' : 'neu');
  const [meldung, setMeldung] = useState<string | null>(null);
  const [serverFehlt, setServerFehlt] = useState<{ text: string; weg?: string }[] | null>(null);
  const [meine, setMeine] = useState<Form | null>(null);
  const [ansicht, setAnsicht] = useState<'bearbeiten' | 'vorschau'>('bearbeiten');
  // Kunde aus der Kartei und Positionen aus Produkten (27.10.) — der Katalog kommt erst auf Klick.
  const [katalog, setKatalog] = useState<RechnungKatalog | null>(null);
  const [katalogLaedt, setKatalogLaedt] = useState(false);
  // 30.10.: die Zuordnung zur Markttraktion (Firma, Person, Mandat) — ohne sie bleibt „Rechnung stellen“ aus (der Server prüft dasselbe, 409).
  const [zu, setZu] = useState<Zuordnung>(() => zuordnungVon(start));
  const [kundeSuchen, setKundeSuchen] = useState(false);
  const zugeordnet = istZugeordnet(zu);
  const katalogHolen = useCallback(async () => {
    if (katalog || katalogLaedt) return;
    setKatalogLaedt(true);
    const k = await katalogLaden();
    setKatalogLaedt(false);
    if ('fehler' in k) setMeldung(k.fehler); else setKatalog(k);
  }, [katalog, katalogLaedt]);
  // Gleich beim Öffnen laden (Rundgang 27.10.: sonst brauchte „Kunde aus der Kartei“ zwei Klicks, und der gewählte Kunde stand nicht da).
  useEffect(() => { void katalogHolen(); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- einmal je Fenster
  const [loeschFrage, setLoeschFrage] = useState(false);
  const { bestaetigen, dialog: rueckfrage } = useRueckfrage();
  // Rechnungsanschrift an der Firma (19.10., B12): was der Server zuletzt meldete; der Haken überschreibt eine ANDERE Anschrift der Firma.
  const [anFirma, setAnFirma] = useState<AnschriftAnFirma | null>(null);
  const anFirmaRef = useRef<AnschriftAnFirma | null>(null); anFirmaRef.current = anFirma;
  const [haken, setHaken] = useState(false);
  const hakenRef = useRef(false); hakenRef.current = haken;

  // ── Automatisch speichern: nacheinander, mit dem Stand der letzten Antwort ──
  const formRef = useRef(form); formRef.current = form;
  const standRef = useRef<string>(start.fassung);
  const kette = useRef<Promise<void>>(Promise.resolve());
  const uhr = useRef<ReturnType<typeof setTimeout> | null>(null);
  const offen = useRef(false);
  const datenRef = useRef(daten); datenRef.current = daten;
  const speichernJetzt = useCallback((opt: { keepalive?: boolean } = {}) => {
    if (uhr.current) { clearTimeout(uhr.current); uhr.current = null; }
    if (!offen.current) return kette.current;
    offen.current = false;
    kette.current = kette.current.then(async () => {
      setStatus('speichert');
      const f = formRef.current;
      const af = anFirmaRef.current;
      const ueberschreiben = hakenRef.current && af?.stand === 'abweichend' ? { anFirma: { basis: af.firma ?? null } } : {};
      const r = await rechnungPost({ aktion: 'speichern', id: start.id, stand: standRef.current, felder: { ...f, kunde: kundeAus(f.empfaenger, start.kunde) }, ...ueberschreiben }, opt);
      if (r.ok && r.rechnung) {
        standRef.current = r.rechnung.fassung; datenRef.current.uebernehmen(r.rechnung); setStatus(offen.current ? 'wartet' : 'gespeichert'); setMeldung(null);
        if (r.anFirma) { setAnFirma(r.anFirma); if (r.anFirma.stand !== 'abweichend') setHaken(false); }
      } else if (r.status === 409 && r.aktuell) {
        // Die eigene Eingabe bleibt als „Deine Fassung“ — angezeigt wird der gespeicherte Stand.
        standRef.current = r.aktuell.fassung; datenRef.current.uebernehmen(r.aktuell); setStatus('fehler');
        if (r.aktuell.status === 'geplant') { setMeine(f); setForm(formAus(r.aktuell)); setMeldung('Jemand hat diesen Entwurf inzwischen geändert — sein Stand ist geladen. Deine Fassung ist gemerkt: übernehmen oder verwerfen.'); }
        else setMeldung(`Die Rechnung ist inzwischen ${r.aktuell.status} — Änderungen nur über Storno und neue Rechnung.`);
      } else {
        offen.current = true; setStatus('fehler');
        setMeldung(`${r.fehler ?? 'Nicht gespeichert.'} Die Eingabe bleibt — ${r.status === 0 || r.status >= 500 ? 'neuer Versuch in 5 s.' : 'bitte anpassen.'}`);
        if (r.status === 0 || r.status >= 500) { if (uhr.current) clearTimeout(uhr.current); uhr.current = setTimeout(() => { void speichernJetzt(); }, 5000); }
      }
    });
    return kette.current;
  }, [start.id, start.kunde]);
  useEffect(() => () => { if (uhr.current) clearTimeout(uhr.current); if (offen.current) void speichernJetzt({ keepalive: true }); }, [speichernJetzt]);
  useEffect(() => {
    const raus = () => { if (offen.current) void speichernJetzt({ keepalive: true }); };
    const warnen = (e: BeforeUnloadEvent) => { if (!offen.current) return; raus(); e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('pagehide', raus);
    window.addEventListener('beforeunload', warnen);
    return () => { window.removeEventListener('pagehide', raus); window.removeEventListener('beforeunload', warnen); };
  }, [speichernJetzt]);
  const aendern = useCallback((teil: Partial<Form>) => {
    setForm(f => ({ ...f, ...teil }));
    offen.current = true; setStatus('wartet'); setServerFehlt(null);
    if (uhr.current) clearTimeout(uhr.current);
    uhr.current = setTimeout(() => { void speichernJetzt(); }, 700);
  }, [speichernJetzt]);
  const empf = (teil: Partial<RechnungEmpfaenger>) => aendern({ empfaenger: { ...form.empfaenger, ...teil } });

  // ── Abgeleitet ──
  const g: AbsenderAnzeige | undefined = gesellschaften.find(x => x.id === form.firmaId);
  const ku = !!g?.kleinunternehmer;
  const s = rechnungSummen(form.positionen, { kleinunternehmer: ku });
  // Eine neue Position ohne Bezeichnung (24.10.: „Leistung“ ist nur noch Platzhalter) würde der Server verwerfen — erst benennen, dann stellen.
  const fehlt = pflichtFehlt(form, g ?? null);
  const nullSatz = !ku && form.positionen.some(p => p.ustSatz === 0);
  const entwurfAlsRechnung: Rechnung = { ...start, ...form, kunde: kundeAus(form.empfaenger, start.kunde), betrag: s.brutto / 100, status: 'geplant' };
  const dok = useMemo(() => rechnungDokument(entwurfAlsRechnung, absenderAus(g ?? { id: (form.firmaId || 'kdc') as Gesellschaftskennung }), { datum: heute, bank: bankZeile(g?.bank), kleinunternehmer: ku }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- die Vorschau folgt dem Formular
    [form, g, ku, heute]);
  const setzePos = (l: RechnungPosition[]) => aendern({ positionen: l });

  /**
   * Kunde aus der Kartei (27.10.): der Server belegt den Empfänger vor und hängt die Rechnung an Firma bzw. Person — im selben Speicher-Takt (Stand).
   * `neu` (30.10.): gerade in der Markttraktion angelegt — die schon getippten Empfängerfelder bleiben, wo die Kartei (noch) nichts weiß.
   */
  async function kundeWaehlen(id: string, neu = false) {
    await speichernJetzt();
    const r = await rechnungPost({ aktion: 'kunde', id: start.id, stand: standRef.current, ...(id.startsWith('f-') ? { kundeFirmaId: id } : { kontaktId: id }), ...(neu ? { anschriftBehalten: true } : {}) });
    if (!r.ok || !r.rechnung) { setMeldung(r.fehler ?? 'Kunde nicht übernommen.'); if (r.status === 409 && r.aktuell) { standRef.current = r.aktuell.fassung; daten.uebernehmen(r.aktuell); setForm(formAus(r.aktuell)); setZu(zuordnungVon(r.aktuell)); } return; }
    standRef.current = r.rechnung.fassung; daten.uebernehmen(r.rechnung); setForm(formAus(r.rechnung)); setStatus('gespeichert');
    setZu(zuordnungVon(r.rechnung)); setKundeSuchen(false);
    // Ein gerade angelegter Kunde steht noch nicht in der Kartei des Editors — einmal neu laden (Name im Chip, Treffer der Suche).
    let kat = katalog;
    if (neu) { const k = await katalogLaden(); if (!('fehler' in k)) { setKatalog(k); kat = k; } }
    const n = namenAus(undefined, kat);
    datenRef.current.namenDazu(Object.fromEntries([r.rechnung.kundeFirmaId, r.rechnung.kontaktId].filter((x): x is string => !!x && !!n[x]).map(x => [x, n[x]])));
  }
  /** Positionen aus einem Produkt anhängen (alle Preis-Teile, die immer gelten — wie ein Klick im Angebots-Katalog). */
  function produktDazu(id: string) {
    const p = katalog?.produkte.find(x => x.id === id);
    if (!p) return;
    const neu = positionenAusAngebot({ positionen: angebotPositionenAusProdukt(p, [], { idBasis: neueKennung('p').slice(0, 16), kleinunternehmer: ku }) }, ku)
      .map(x => ({ ...x, id: neueKennung('p').slice(0, 20), leistungId: p.id }));
    // Ein Titel, der nur der Platzhalter ist, nimmt den Namen des Produkts (sonst stand „Rechnung: Rechnung“ im PDF).
    aendern({ positionen: [...form.positionen, ...neu], ...(!form.titel.trim() || form.titel === 'Rechnung' ? { titel: p.name.slice(0, RECHNUNG_GRENZEN.titel) } : {}) });
  }

  async function stellen() {
    // 24.10. (Bau-Test, Reibung): wie „Angebot annehmen“ erst eine Rückfrage — Nummer und Betrag werden festgeschrieben (nur noch Storno).
    if (!(await bestaetigen({ titel: 'Rechnung stellen?', text: `Die Rechnung bekommt jetzt ihre Nummer und wird über ${euroCent(s.brutto)} brutto (${euroCent(s.netto)} netto) festgeschrieben — danach ist sie ein Beleg und lässt sich nur noch stornieren.`, ja: 'Rechnung stellen' }))) return;
    if (!start.positionen) offen.current = true; // Altbestand: die vorbelegte Position erst jetzt speichern
    await speichernJetzt();
    if (offen.current) { setMeldung('Der Entwurf ist noch nicht gespeichert — bitte kurz warten und noch einmal.'); return; }
    if (!zugeordnet) { setMeldung(ZUORDNUNG_FEHLT); return; }
    const r = await rechnungPost({ aktion: 'stellen', id: start.id, stand: standRef.current, anfrageId: neueAnfrage() });
    if (!r.ok || !r.rechnung || !r.pdf) {
      if (r.fehlt) setServerFehlt(r.fehlt);
      if (r.status === 409 && r.aktuell) { standRef.current = r.aktuell.fassung; daten.uebernehmen(r.aktuell); }
      setMeldung(r.fehler ?? 'Nicht gestellt.');
      return;
    }
    daten.uebernehmen(r.rechnung);
    pdfLaden(r.rechnung.id, r.pdf.name);
    // Danach wechselt das Fenster in die Ansicht der gestellten Rechnung (Bestätigung, Versand über das Postfach, Zahlungseingang).
    void daten.laden();
  }
  async function loeschen() {
    await speichernJetzt();
    const r = await rechnungPost({ aktion: 'loeschen', id: start.id, stand: standRef.current });
    if (!r.ok) { setMeldung(r.fehler ?? 'Nicht gelöscht.'); return; }
    daten.entfernen(start.id); onZu();
  }


  const statusText = { neu: 'noch nicht gespeichert', gespeichert: 'Entwurf gespeichert', wartet: 'Änderung …', speichert: 'speichert …', fehler: 'nicht gespeichert' }[status];
  const zeigFehlt = serverFehlt ?? fehlt;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 14 }}>
      {meldung && <Hinweis art="achtung" rolle="status" aktion={<Knopf leise onClick={() => setMeldung(null)}>ok</Knopf>}>{meldung}</Hinweis>}
      {meine && (
        <Hinweis art="info" titel="Deine Fassung" aktion={<span style={{ display: 'flex', gap: 8 }}><Knopf onClick={() => { const f = meine; setMeine(null); aendern(f); }}>übernehmen</Knopf><Knopf leise onClick={() => setMeine(null)}>verwerfen</Knopf></span>}>
          „{meine.titel || 'ohne Titel'}“ mit {meine.positionen.length} Position{meine.positionen.length === 1 ? '' : 'en'} ist gemerkt.
        </Hinweis>
      )}
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <Segmente<'bearbeiten' | 'vorschau'> liste={[{ id: 'bearbeiten', label: 'Bearbeiten' }, { id: 'vorschau', label: 'Vorschau' }]} aktiv={ansicht} onWahl={a => { void speichernJetzt(); setAnsicht(a); }} />
        <span style={{ fontSize: TYP.bedien, color: status === 'fehler' ? LEUCHT.kritisch : C.inkLeise }}>{statusText}</span>
      </div>

      {ansicht === 'vorschau' ? <Blatt d={dok} /> : <>
        <Karte flach>
          <Ueberschrift>Absender</Ueberschrift>
          {gesellschaften.length
            ? <Pillen<string> liste={gesellschaften.map(x => ({ id: x.id, label: gesName(x.id) }))} aktiv={form.firmaId || null} onWahl={id => aendern({ firmaId: id })} />
            : <div style={klein}>Keine Gesellschaft für dieses Konto freigegeben.</div>}
          {g && g.luecken.length > 0 && <div style={{ marginTop: 8 }}><Chip farbe={LEUCHT.achtung}>Absender: {g.luecken.join(', ')} fehlt</Chip></div>}
          {/* 31.10. (Rückmeldung: „ich muss über die Selbstständigkeit abrechnen“): Einheiten, die zu Privat gehören, stehen hier nicht als Absender —
              ein Weg dorthin, nur für volle Haushaltsmitglieder (die Business-Sicht sieht Privates nie). */}
          {daten.stand?.sicht === 'privat' && daten.stand?.bereich !== 'privat' && PRIVAT_GESELLSCHAFTEN.length > 0 && (
            <div style={{ ...klein, marginTop: 8 }}>
              {PRIVAT_GESELLSCHAFTEN.map(finanzOrtName).join(' · ')} rechnet unter Privat ab: <Link href={WEG.buchungen({ privat: true })} style={{ color: C.aktiv }}>dort Rechnung schreiben ›</Link>
            </div>
          )}
          {ku && <div style={{ marginTop: 8 }}><Chip farbe={C.inkDim}>Kleinunternehmer · ohne Umsatzsteuer</Chip></div>}
        </Karte>

        <Karte flach>
          <Ueberschrift>Empfänger</Ueberschrift>
          {/* 30.10. (Kevin: „Es geht keine Rechnung raus, ohne dass das Ganze zugeordnet ist“): erst der Kunde aus der Markttraktion — oben, vor den Feldern. */}
          <div style={{ marginBottom: 12 }}>
            {zugeordnet && !kundeSuchen
              ? <ZuordnungChip {...zu} namen={namenAus(daten.stand?.namen, katalog)} onAendern={() => setKundeSuchen(true)} />
              : <Hinweis art={zugeordnet ? 'info' : 'achtung'} titel={zugeordnet ? 'Anderen Kunden zuordnen' : 'Kunde aus der Markttraktion'}
                  aktion={zugeordnet ? <Knopf leise onClick={() => setKundeSuchen(false)}>Abbrechen</Knopf> : undefined}>
                  <div style={{ display: 'grid', gap: 8 }}>
                    {!zugeordnet && <span>Jede Rechnung hängt an einer Firma oder Person der Kartei — frei getippte Felder reichen nicht.</span>}
                    <KundeSuche katalog={katalog} laedt={katalogLaedt} autoFokus={kundeSuchen} onWahl={id => kundeWaehlen(id)} onNeu={id => kundeWaehlen(id, true)}
                      vorschlag={{ firma: form.empfaenger.firma, name: form.empfaenger.name, email: form.empfaenger.email }} />
                  </div>
                </Hinweis>}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
            <Feldzeile label="Firma"><input value={form.empfaenger.firma ?? ''} onChange={e => empf({ firma: e.target.value })} style={feld} /></Feldzeile>
            <Feldzeile label="z. Hd. / Name"><input value={form.empfaenger.name ?? ''} onChange={e => empf({ name: e.target.value })} style={feld} /></Feldzeile>
            <Feldzeile label="Straße und Hausnummer"><input value={form.empfaenger.strasse ?? ''} onChange={e => empf({ strasse: e.target.value })} style={feld} /></Feldzeile>
            <Feldzeile label="PLZ"><input value={form.empfaenger.plz ?? ''} inputMode="numeric" onChange={e => empf({ plz: e.target.value })} style={feld} /></Feldzeile>
            <Feldzeile label="Ort"><input value={form.empfaenger.ort ?? ''} onChange={e => empf({ ort: e.target.value })} style={feld} /></Feldzeile>
            <Feldzeile label="Land (leer = Deutschland)"><input value={form.empfaenger.land ?? ''} onChange={e => empf({ land: e.target.value })} style={feld} /></Feldzeile>
            <Feldzeile label="USt-IdNr. des Kunden"><input value={form.empfaenger.ustId ?? ''} onChange={e => empf({ ustId: e.target.value })} style={feld} /></Feldzeile>
            <Feldzeile label="Ihre Referenz / Bestellnummer"><input value={form.empfaenger.referenz ?? ''} onChange={e => empf({ referenz: e.target.value })} style={feld} /></Feldzeile>
            <Feldzeile label="E-Mail für den Versand"><input value={form.empfaenger.email ?? ''} type="email" onChange={e => empf({ email: e.target.value })} style={feld} /></Feldzeile>
            {/* E-Rechnung (31.10.): Leitweg-ID nur für Behörden-Kunden (XRechnung, BT-10) — sonst leer lassen. */}
            <Feldzeile label="Leitweg-ID (nur Behörden)"><input value={form.empfaenger.leitwegId ?? ''} placeholder="z. B. 991-12345-67" onChange={e => empf({ leitwegId: e.target.value })} style={feld} /></Feldzeile>
          </div>
          {anFirma?.stand === 'gespeichert' && <div style={{ ...klein, marginTop: 8 }}>Anschrift an der Firma gespeichert — die nächste Rechnung ist damit vorbelegt.</div>}
          {anFirma?.stand === 'abweichend' && (
            <div style={{ marginTop: 10 }}>
              <Schalter karte erklaerungOhne="Die Beschreibung sagt, was an der Firma steht und was der Haken tut" an={haken} onChange={an => { setHaken(an); hakenRef.current = an; if (an) { offen.current = true; void speichernJetzt(); } }}
                beschreibung={`An der Firma steht eine andere Anschrift: ${anFirma.firma ?? '—'}`}>Diese Anschrift an der Firma speichern</Schalter>
            </div>
          )}
        </Karte>

        <Karte flach>
          <Ueberschrift>Leistung</Ueberschrift>
          <Feldzeile label="Titel"><input value={form.titel} maxLength={RECHNUNG_GRENZEN.titel} onChange={e => aendern({ titel: e.target.value })} placeholder="z. B. Beratung Oktober" style={feld} /></Feldzeile>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 10 }}>
            <Feldzeile label="Leistung von (bzw. Leistungsdatum)"><input type="date" value={form.leistungVon ?? ''} onChange={e => aendern({ leistungVon: e.target.value || undefined })} style={{ ...feld, width: 180, colorScheme: 'dark' }} /></Feldzeile>
            <Feldzeile label="bis (leer = ein Tag)"><input type="date" value={form.leistungBis ?? ''} min={form.leistungVon} onChange={e => aendern({ leistungBis: e.target.value || undefined })} style={{ ...feld, width: 180, colorScheme: 'dark' }} /></Feldzeile>
            <Feldzeile label="Zahlungsziel (Tage)"><input inputMode="numeric" value={zielText} onChange={e => { const v = e.target.value; const n = Math.round(Number(v)); if (v !== '' && !(Number.isFinite(n) && n >= 0 && n <= 365)) return; setZielText(v); if (v !== '') aendern({ zahlungszielTage: n }); }}
              onBlur={() => { if (zielText !== '') return; const n = mitVorgaben(g ?? { id: (form.firmaId || 'kdc') as Gesellschaftskennung }).zahlungszielTage; setZielText(String(n)); aendern({ zahlungszielTage: n }); }} style={{ ...feld, width: 110, textAlign: 'right' }} /></Feldzeile>
          </div>
          <div style={{ marginTop: 12 }}>
            <div style={kopf}>Positionen</div>
            {form.positionen.map((p, i) => (
              <PositionZeile key={p.id} p={p} nr={i + 1} ku={ku}
                onAendern={teil => setzePos(form.positionen.map(x => (x.id === p.id ? { ...x, ...teil } : x)))}
                onWeg={() => setzePos(form.positionen.filter(x => x.id !== p.id))} />
            ))}
            {!form.positionen.length && <div style={{ ...klein, padding: '10px 0' }}>Noch keine Position — Menge und Art der Leistung gehören auf jede Rechnung.</div>}
            {/* 24.10. (Bau-Test, Reibung): „Leistung“ ist Platzhalter, kein Wert — die neue Position startet leer. */}
            <div style={{ marginTop: 8, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <Knopf leise onClick={() => setzePos([...form.positionen, { id: neueKennung('p').slice(0, 20), titel: '', text: '', menge: 1, einheit: 'pauschal', einzelpreisCent: 0, ustSatz: ku ? 0 : 19 }])}>+ freie Position</Knopf>
              {/* 27.10.: Position aus einem Produkt (Titel, Text, Preis, Einheit, Artikelnummer) — dieselben Preis-Teile wie im Angebot; frei bleibt der Normalfall. */}
              {katalog
                ? katalog.produkte.length > 0 && <Wahl<string> label="Produkt" leer="+ aus Produkt" wert={null} liste={katalog.produkte.map(p => ({ id: p.id, label: p.name, ...(p.linie ? { hinweis: p.linie } : {}) }))} onWahl={produktDazu} />
                : <Knopf leise onClick={() => { void katalogHolen(); }}>{katalogLaedt ? 'lädt …' : '+ aus Produkt'}</Knopf>}
            </div>
          </div>
          {nullSatz && (
            <div style={{ marginTop: 12, display: 'grid', gap: 8 }}>
              <div style={klein}>Eine Position ohne Umsatzsteuer — warum?</div>
              <Pillen<SteuerHinweis> liste={[{ id: 'reverse-charge', label: 'Reverse Charge (§ 13b UStG)' }, { id: 'steuerfrei', label: 'steuerfrei' }]} aktiv={form.steuerHinweis ?? null} onWahl={id => aendern({ steuerHinweis: id })} />
              {form.steuerHinweis === 'steuerfrei' && <Feldzeile label="Grund der Steuerbefreiung"><input value={form.steuerfreiGrund ?? ''} onChange={e => aendern({ steuerfreiGrund: e.target.value })} placeholder="z. B. § 4 Nr. … UStG" style={feld} /></Feldzeile>}
            </div>
          )}
        </Karte>

        <Karte flach>
          <Ueberschrift>Texte</Ueberschrift>
          <Feldzeile label="Einleitung"><textarea value={form.einleitung ?? ''} rows={3} onChange={e => aendern({ einleitung: e.target.value })} style={{ ...feld, lineHeight: 1.5, resize: 'vertical' }} /></Feldzeile>
          <div style={{ height: 8 }} />
          <Feldzeile label="Schluss"><textarea value={form.schluss ?? ''} rows={2} onChange={e => aendern({ schluss: e.target.value })} style={{ ...feld, lineHeight: 1.5, resize: 'vertical' }} /></Feldzeile>
        </Karte>
      </>}

      {zeigFehlt.length > 0 && (
        <Hinweis art={serverFehlt ? 'kritisch' : 'achtung'} titel="Bis zum Stellen fehlt noch">
          <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 4 }}>
            {zeigFehlt.map((f, i) => <li key={i}>{f.text}{f.weg && <> · <Link href={f.weg} style={{ color: C.aktiv }}>beheben ›</Link></>}</li>)}
          </ul>
        </Hinweis>
      )}

      <div style={{ position: 'sticky', bottom: 0, zIndex: 5, background: C.flaeche, borderTop: `1px solid ${hauch(.08)}`, padding: '12px 0 4px', display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ display: 'grid', gap: 1 }}>
          <span style={kopf}>Rechnungsbetrag</span>
          <span style={{ fontSize: 17, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: LEUCHT.gut }}>{euroCent(s.brutto)}{!ku && <span style={{ fontSize: TYP.bedien, color: C.inkLeise, fontWeight: 500 }}> · {euroCent(s.netto)} netto</span>}</span>
        </span>
        <span style={{ flex: 1 }} />
        {loeschFrage
          ? <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center', fontSize: TYP.bedien, color: C.inkDim }}>Entwurf löschen? <Knopf farbe={LEUCHT.kritisch} onClick={loeschen}>Löschen</Knopf><Knopf leise onClick={() => setLoeschFrage(false)}>Nein</Knopf></span>
          : <Knopf leise onClick={() => setLoeschFrage(true)}>Entwurf löschen</Knopf>}
        {!zugeordnet && <span role="status" style={{ fontSize: TYP.bedien, color: LEUCHT.achtung, maxWidth: 320 }}>Erst den Kunden aus der Markttraktion zuordnen</span>}
        <Knopf haupt farbe={LEUCHT.gut} aus={fehlt.length > 0 || !zugeordnet} onClick={stellen}>Rechnung stellen</Knopf>
      </div>
      <div style={klein}>Stellen vergibt die nächste fortlaufende Nummer der Gesellschaft, schreibt das PDF fest (danach nicht mehr änderbar) und legt es als Beleg ab. {KEINE_STEUERBERATUNG}</div>
      {rueckfrage}
    </div>
  );
}

function PositionZeile({ p, nr, ku, onAendern, onWeg }: { p: RechnungPosition; nr: number; ku: boolean; onAendern: (t: Partial<RechnungPosition>) => void; onWeg: () => void }) {
  const [offen, setOffen] = useState(!!p.text);
  return (
    <div style={{ padding: '10px 0', borderBottom: `1px solid ${hauch(.06)}`, display: 'grid', gap: 6 }}>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ width: 20, color: C.inkLeise, fontSize: TYP.bedien, textAlign: 'right' }}>{nr}</span>
        <input value={p.titel} aria-label="Leistung" placeholder="Leistung" onChange={e => onAendern({ titel: e.target.value })} style={{ ...zelle, flex: '1 1 200px', minWidth: 160, fontWeight: 600 }} />
        <ZahlFeld label="Menge" breite={72} wert={mengeText(p.menge)} onWert={t => { const m = mengeAusEingabe(t); if (m === null) return false; onAendern({ menge: m }); return true; }} />
        <input value={p.einheit} aria-label="Einheit" onChange={e => onAendern({ einheit: e.target.value })} style={{ ...zelle, width: 90 }} />
        <ZahlFeld label="Einzelpreis € netto" breite={110} wert={eingabeAusCent(p.einzelpreisCent)} onWert={t => { const c = centAusEingabe(t); if (c === null) return false; onAendern({ einzelpreisCent: c }); return true; }} />
        <ZahlFeld label="Rabatt %" breite={70} wert={p.rabattProzent ? String(p.rabattProzent).replace('.', ',') : ''} onWert={t => { const n = t.trim() ? Number(t.replace(',', '.')) : 0; if (!Number.isFinite(n) || n < 0 || n > 100) return false; onAendern({ rabattProzent: n || undefined }); return true; }} />
        {!ku && (
          <select value={p.ustSatz} aria-label="Umsatzsteuer" onChange={e => onAendern({ ustSatz: Number(e.target.value) })} style={{ ...zelle, width: 100, colorScheme: 'dark' }}>
            {UST_SAETZE.map(x => <option key={x} value={x}>{x} % USt</option>)}
          </select>
        )}
        <span style={{ minWidth: 96, textAlign: 'right', fontWeight: 700, fontSize: TYP.bedien, fontVariantNumeric: 'tabular-nums' }}>{euroCent(positionNetto(p))}</span>
        <Knopf leise onClick={onWeg} ariaLabel={`Position ${nr} entfernen`} titel="Entfernen">×</Knopf>
      </div>
      <div style={{ paddingLeft: 26 }}>
        <button onClick={() => setOffen(!offen)} aria-expanded={offen} style={{ background: 'none', border: 'none', color: C.aktiv, cursor: 'pointer', fontSize: TYP.bedien, padding: 0, minHeight: 32 }}>{offen ? 'Beschreibung zuklappen' : p.text.trim() ? 'Beschreibung' : '+ Beschreibung'}</button>
        {offen && <textarea value={p.text} rows={3} aria-label="Beschreibung der Position" onChange={e => onAendern({ text: e.target.value })} style={{ ...feld, fontSize: TYP.bedien, lineHeight: 1.5, marginTop: 6, resize: 'vertical' }} />}
      </div>
    </div>
  );
}

/** Zahlfeld, das lokal tippt und beim Verlassen/Enter übernimmt (ungültig → alter Wert). */
function ZahlFeld({ wert, onWert, breite, label }: { wert: string; onWert: (t: string) => boolean; breite: number; label: string }) {
  const [t, setT] = useState(wert);
  const fokus = useRef(false);
  useEffect(() => { if (!fokus.current) setT(wert); }, [wert]);
  const fertig = () => { fokus.current = false; if (t !== wert && !onWert(t)) setT(wert); };
  return <input inputMode="decimal" value={t} aria-label={label} title={label} onFocus={e => { fokus.current = true; e.target.select(); }} onChange={e => setT(e.target.value)} onBlur={fertig}
    onKeyDown={e => { if (e.key === 'Enter') fertig(); if (e.key === 'Escape') { setT(wert); (e.target as HTMLInputElement).blur(); } }}
    style={{ ...zelle, width: breite, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }} />;
}

// ── Gestellte Rechnung: lesen, PDF, Mail, Storno, Mahnung ────────────────────

function RechnungAnsicht({ r, daten, onZu, onOeffnen }: { r: RechnungMitFassung; daten: RechnungDaten; onZu: () => void; onOeffnen?: (id: string) => void }) {
  const heute = localDay();
  // Zahlungseingang (27.10.): vorher gab es „bezahlt“ nur in der früheren Pipeline unter Finanzen (und nicht für Konten „nur Business“).
  const [bezahltAm, setBezahltAm] = useState<string | null>(null);
  const bezahltFehlt = bezahltAm === null ? [] : statusWechselFehlt(r, 'bezahlt', { am: bezahltAm }, [], heute);
  async function bezahlt() {
    if (bezahltAm === null || bezahltFehlt.length) return;
    const a = await rechnungPost({ aktion: 'bezahlt', id: r.id, am: bezahltAm, stand: r.fassung });
    if (!a.ok || !a.rechnung) { setMeldung(a.fehler ?? 'Nicht als bezahlt vermerkt.'); if (a.aktuell) daten.uebernehmen(a.aktuell); return; }
    daten.uebernehmen(a.rechnung); setBezahltAm(null);
    setMeldung(`Zahlungseingang vermerkt (${bezahltAm.split('-').reverse().join('.')}) — die Buchung ist angelegt.`);
  }
  /** Als neuen Entwurf kopieren (27.10.) — Vorlage bzw. nach dem Storno die korrigierte Rechnung. */
  async function kopieren() {
    const a = await rechnungPost({ aktion: 'kopie', id: r.art === 'storno' && r.stornoZu ? r.stornoZu : r.id, anfrageId: neueAnfrage() });
    if (!a.ok || !a.rechnung) { setMeldung(a.fehler ?? 'Nicht kopiert.'); return; }
    daten.uebernehmen(a.rechnung);
    if (onOeffnen) onOeffnen(a.rechnung.id); else setMeldung('Kopie als Entwurf angelegt — sie steht in der Liste unter „Entwürfe“.');
  }
  const korrigiert = r.status === 'storniert' || r.art === 'storno';
  // 30.10.: eine gestellte Rechnung ohne Zuordnung (Altbestand) geht erst raus — Versand, Mahnung —, wenn sie einem Kunden der Markttraktion
  // zugeordnet ist. Nachtragen ändert nur den Verweis (Beleg und PDF bleiben). Stornorechnungen folgen dem Original und gehen immer.
  const zugeordnet = istZugeordnet(r);
  const mussZuordnen = !zugeordnet && r.art !== 'storno';
  const [katalog, setKatalog] = useState<RechnungKatalog | null>(null);
  const [katalogLaedt, setKatalogLaedt] = useState(false);
  useEffect(() => {
    if (!mussZuordnen || katalog || katalogLaedt) return;
    setKatalogLaedt(true);
    void katalogLaden().then(k => { setKatalogLaedt(false); if ('fehler' in k) setMeldung(k.fehler); else setKatalog(k); });
  }, [mussZuordnen, katalog, katalogLaedt]);
  async function zuordnen(id: string) {
    const a = await rechnungPost({ aktion: 'zuordnen', id: r.id, stand: r.fassung, ...(id.startsWith('f-') ? { kundeFirmaId: id } : { kontaktId: id }) });
    if (!a.ok || !a.rechnung) { setMeldung(a.fehler ?? 'Nicht zugeordnet.'); if (a.aktuell) daten.uebernehmen(a.aktuell); return; }
    let kat = katalog;
    if (!kat || ![...kat.firmen, ...kat.personen].some(x => x.id === id)) { const k = await katalogLaden(); if (!('fehler' in k)) { setKatalog(k); kat = k; } }
    const n = namenAus(undefined, kat);
    daten.namenDazu(Object.fromEntries([a.rechnung.kundeFirmaId, a.rechnung.kontaktId].filter((x): x is string => !!x && !!n[x]).map(x => [x, n[x]])));
    daten.uebernehmen(a.rechnung);
    setMeldung('Zugeordnet — die Rechnung selbst ist unverändert; sie kann jetzt versendet werden.');
  }
  // Gerade eben gestellt (Rundgang 27.10.): die Bestätigung mit dem nächsten Schritt — das Fenster wechselt nach dem Stellen gleich in diese Ansicht.
  const [frisch] = useState(() => r.status === 'gestellt' && !!r.gestelltAm && Date.now() - Date.parse(r.gestelltAm) < 120_000);
  const g = daten.stand?.gesellschaften.find(x => x.id === r.firmaId);
  const original = r.stornoZu ? daten.stand?.rechnungen.find(x => x.id === r.stornoZu) : undefined;
  const dok = rechnungDokument(r, r.absender ?? absenderAus(g ?? { id: (r.firmaId || 'kdc') as Gesellschaftskennung }), { datum: r.datum ?? heute, bank: bankZeile(g?.bank), ...(original ? { original } : {}) });
  const [meldung, setMeldung] = useState<string | null>(null);
  const [grund, setGrund] = useState<string | null>(null);
  // 03.11. (Kevin: „Rechnung löschen, neu ab 0006“): eine gestellte Rechnung, die nie beim Kunden war, zurückziehen — Grund + Nummer als Bestätigung.
  const [zurueck, setZurueck] = useState<{ grund: string; nr: string } | null>(null);
  const zurueckMoeglich = r.status === 'gestellt' && r.art !== 'storno' && !r.stornoRechnungId && !r.versendet?.length && !r.mahnungen?.length && !r.bezahltAm;
  const tage = daten.stand?.mahnTage;
  const vorschlag = mahnVorschlag(r, heute, tage);
  const stufe = mahnstufeVon(r);
  const name = g ? mitVorgaben(g).name : undefined;
  const mail = r.art === 'storno'
    ? { betreff: `Stornorechnung${r.nummer ? ` ${r.nummer}` : ''} – ${r.titel || 'Rechnung'}`, text: `${rechnungMail(r, name).text.split('\n\n')[0]}\n\nanbei erhalten Sie unsere Stornorechnung${r.nummer ? ` ${r.nummer}` : ''}${original?.nummer ? ` zur Rechnung ${original.nummer}` : ''}.\n\nBei Fragen melden Sie sich gern.\n\nMit freundlichen Grüßen${name ? `\n${name}` : ''}` }
    : rechnungMail(r, name);

  async function stornieren() {
    if (!grund || grund.trim().length < 3) return;
    const a = await rechnungPost({ aktion: 'storno', id: r.id, grund: grund.trim(), stand: r.fassung, anfrageId: neueAnfrage() });
    if (!a.ok) { setMeldung(a.fehler ?? 'Nicht storniert.'); return; }
    setGrund(null);
    if (a.original) daten.uebernehmen(a.original);
    setMeldung(a.storno
      ? `Storniert — Stornorechnung ${a.storno.nummer ?? ''} mit eigenem PDF angelegt${a.gegenbuchung === 'neu' ? ', Gegenbuchung zum Zahlungseingang gebucht' : ''}. Eine korrigierte Rechnung: „Korrigierte Rechnung schreiben“.`
      : `Storniert${a.gegenbuchung === 'neu' ? ' — zum Zahlungseingang ist die Gegenbuchung angelegt' : ''}.`);
    if (a.storno) pdfLaden(a.storno.id, a.pdf?.name);
    void daten.laden();
  }
  async function zurueckziehen() {
    if (!zurueck || zurueck.grund.trim().length < 3 || zurueck.nr.trim() !== (r.nummer ?? '')) return;
    const a = await rechnungPost({ aktion: 'zurueckziehen', id: r.id, grund: zurueck.grund.trim(), bestaetigung: zurueck.nr.trim(), stand: r.fassung });
    if (!a.ok) { setMeldung(a.fehler ?? 'Nicht zurückgezogen.'); return; }
    setZurueck(null);
    await daten.laden();
    onZu();
  }
  async function mahnen(s: 1 | 2 | 3) {
    const a = await rechnungPost({ aktion: 'mahnung', id: r.id, stufe: s, anfrageId: neueAnfrage() });
    if (!a.ok || !a.mail) { setMeldung(a.fehler ?? 'Nicht vermerkt.'); return; }
    if (a.rechnung) daten.uebernehmen(a.rechnung);
    window.location.href = mailtoLink(a.mail.an, a.mail.betreff, a.mail.text);
    setMeldung(`${mahnLabel(s)} vermerkt — das Mail-Programm öffnet den Entwurf.`);
  }

  const vorschlagText = vorschlag ? mahnMail(vorschlag.stufe, r, { heute, ...(name ? { absender: name } : {}) }) : null;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 14 }}>
      {meldung && <Hinweis art={meldung.startsWith('Storniert') || meldung.includes('vermerkt') ? 'gut' : 'achtung'} rolle="status" aktion={<Knopf leise onClick={() => setMeldung(null)}>ok</Knopf>}>{meldung}</Hinweis>}
      {frisch && !meldung && r.art !== 'storno' && (
        <Hinweis art="gut" titel={`Rechnung ${r.nummer ?? ''} gestellt`}>Nummer vergeben, PDF erstellt und als Beleg abgelegt (heruntergeladen). Jetzt versenden — über dein Postfach mit dem PDF als Anhang (gesendet wird erst auf deinen Klick) oder im Mail-Programm.</Hinweis>
      )}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <Chip farbe={r.status === 'bezahlt' ? LEUCHT.gut : r.status === 'storniert' ? C.inkLeise : LEUCHT.achtung}>{r.art === 'storno' ? 'Stornorechnung' : r.status}</Chip>
        {r.pdfDateiId && <Chip farbe={C.inkDim}>PDF · Prüfsumme gespeichert</Chip>}
        {r.eRechnung === 'zugferd' && <Chip farbe={C.inkDim}>E-Rechnung · ZUGFeRD (EN 16931)</Chip>}
        {stufe > 0 && <Chip farbe={LEUCHT.achtung}>{mahnLabel(stufe as 1 | 2 | 3)} am {r.mahnungen?.find(m => m.stufe === stufe)?.am}</Chip>}
        {(r.versendet ?? []).slice(-1).map(v => <Chip key={v.am} farbe={LEUCHT.gut}>versendet {tagVon(v.am).split('-').reverse().join('.')} über {v.ueber}</Chip>)}
        <span style={{ flex: 1 }} />
        {r.pdfDateiId && <Knopf leise onClick={() => pdfLaden(r.id)}>PDF herunterladen</Knopf>}
        {/* E-Rechnung (31.10.): XRechnung für Behörden-Kunden — fehlen Pflichtangaben, sagt die Meldung welche. */}
        {r.pdfDateiId && r.nummer && <Knopf leise onClick={async () => { const f = await xrechnungLaden(r.id); if (f) setMeldung(f); }}>Als XRechnung (XML)</Knopf>}
        {/* 25.10.: „Über <Postfach> senden (mit PDF)“ — neue Mail in der Inbox mit dem PDF als Anhang, gesendet nur per Klick; ohne Postfach `mailto`. Auch Storno. */}
        {r.pdfDateiId && (r.art === 'storno' || (r.status === 'gestellt' && zugeordnet)) && (
          <BelegSendenKnopf an={r.empfaenger?.email} betreff={mail.betreff} text={mail.text} pdf={{ id: r.pdfDateiId, name: `${r.art === 'storno' ? 'Stornorechnung' : 'Rechnung'} ${r.nummer ?? r.id}.pdf` }} beleg={{ art: 'rechnung', id: r.id }} mailto={mailtoLink(r.empfaenger?.email, mail.betreff, mail.text)} />
        )}
      </div>
      {vorschlag && vorschlagText && (
        <Hinweis art="achtung" titel={`${vorschlag.label} ist dran — ${anzahl(vorschlag.tageUeberfaellig, 'Tag', 'Tage')} überfällig`}
          aktion={zugeordnet ? <Knopf onClick={() => mahnen(vorschlag.stufe)}>Im Mail-Programm öffnen</Knopf> : undefined}>
          <div style={{ whiteSpace: 'pre-wrap', fontSize: TYP.bedien }}>{vorschlagText.betreff}{'\n\n'}{vorschlagText.text}</div>
        </Hinweis>
      )}
      {mussZuordnen && (
        <Hinweis art="achtung" titel="Keinem Kunden der Markttraktion zugeordnet">
          <div style={{ display: 'grid', gap: 8 }}>
            <span>{ZUORDNUNG_NACHTRAGEN}</span>
            <KundeSuche katalog={katalog} laedt={katalogLaedt} onWahl={zuordnen} onNeu={zuordnen} vorschlag={{ firma: r.empfaenger?.firma, name: r.empfaenger?.name, email: r.empfaenger?.email }} />
          </div>
        </Hinweis>
      )}
      {/* Woher die Rechnung kommt (27.10.): Angebot, Mandat, Kunde in der Kartei, Original bzw. Stornorechnung — vorher kein Weg zurück. */}
      {zugeordnet && <ZuordnungChip {...zuordnungVon(r)} namen={daten.stand?.namen ?? {}} />}
      {(r.angebotId || r.stornoZu || r.stornoRechnungId) && (
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: TYP.bedien }}>
          {r.angebotId && <Link href={WEG.angebot({ angebotId: r.angebotId })} style={{ color: C.aktiv }}>Angebot {r.angebot ?? ''} ›</Link>}
          {r.stornoZu && onOeffnen && <button onClick={() => onOeffnen(r.stornoZu!)} style={{ background: 'none', border: 0, padding: 0, color: C.aktiv, cursor: 'pointer', font: 'inherit' }}>{`Zur Rechnung ${original?.nummer ?? ''} ›`}</button>}
          {r.stornoRechnungId && onOeffnen && <button onClick={() => onOeffnen(r.stornoRechnungId!)} style={{ background: 'none', border: 0, padding: 0, color: C.aktiv, cursor: 'pointer', font: 'inherit' }}>Stornorechnung ›</button>}
        </div>
      )}
      {r.status === 'gestellt' && r.art !== 'storno' && (
        <Karte flach>
          <Ueberschrift>Zahlungseingang</Ueberschrift>
          {bezahltAm === null
            ? <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}><span style={klein}>Ist das Geld da? Vermerken legt die Buchung an (bzw. verknüpft den Eingang aus dem Kontoauszug) und nimmt die Rechnung aus den offenen.</span><Knopf onClick={() => setBezahltAm(heute)}>Zahlungseingang vermerken</Knopf></div>
            : <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <Feldzeile label="bezahlt am"><input type="date" value={bezahltAm} max={heute} min={r.datum} onChange={e => setBezahltAm(e.target.value)} style={{ ...feld, width: 180, colorScheme: 'dark' }} /></Feldzeile>
              <Knopf farbe={LEUCHT.gut} aus={bezahltFehlt.length > 0} onClick={bezahlt}>Bezahlt</Knopf>
              <Knopf leise onClick={() => setBezahltAm(null)}>Abbrechen</Knopf>
              {bezahltFehlt.length > 0 && <span style={{ flexBasis: '100%', color: LEUCHT.achtung, fontSize: TYP.bedien }}>{bezahltFehlt.join(' ')}</span>}
            </div>}
        </Karte>
      )}
      {r.status === 'bezahlt' && r.bezahltAm && <div style={klein}>Bezahlt am {r.bezahltAm.split('-').reverse().join('.')} — <Link href={WEG.buchungen({ q: r.nummer ?? r.kunde })} style={{ color: C.aktiv }}>Buchung ansehen ›</Link></div>}
      <Blatt d={dok} />
      {r.positionen && (
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <Knopf leise={!korrigiert} haupt={korrigiert} onClick={kopieren}>{korrigiert ? 'Korrigierte Rechnung schreiben' : 'Als neue Rechnung kopieren'}</Knopf>
          <span style={klein}>{korrigiert ? 'Neuer Entwurf mit Empfänger, Positionen und Leistungszeitraum der stornierten Rechnung — anpassen und neu stellen.' : 'Neuer Entwurf mit Empfänger und Positionen — z. B. dieselbe Rechnung für den nächsten Zeitraum.'}</span>
        </div>
      )}
      {(r.status === 'gestellt' || r.status === 'bezahlt') && r.art !== 'storno' && (
        <Karte flach>
          <Ueberschrift>Stornieren</Ueberschrift>
          {grund === null
            ? <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}><span style={klein}>{r.pdfDateiId ? 'Eine gestellte Rechnung wird nie geändert oder gelöscht — Storno legt eine Stornorechnung mit eigener Nummer und eigenem PDF an.' : 'Diese Rechnung wurde außerhalb von MAKE OS gestellt — Storno vermerkt sie als storniert (der Eintrag bleibt), eine Gegenbuchung kommt dazu, falls schon bezahlt.'}</span><Knopf leise onClick={() => setGrund('')}>{r.pdfDateiId ? 'Stornorechnung anlegen' : 'Stornieren'}</Knopf></div>
            : <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <input value={grund} onChange={e => setGrund(e.target.value)} placeholder="Grund des Stornos" aria-label="Grund des Stornos" style={{ ...feld, flex: '1 1 220px' }} />
              <Knopf farbe={LEUCHT.kritisch} aus={grund.trim().length < 3} onClick={stornieren}>Stornieren</Knopf>
              <Knopf leise onClick={() => setGrund(null)}>Abbrechen</Knopf>
            </div>}
        </Karte>
      )}
      {zurueckMoeglich && (
        <Karte flach>
          <Ueberschrift>Zurückziehen</Ueberschrift>
          {zurueck === null
            ? <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}><span style={klein}>Nur wenn die Rechnung nie beim Kunden war (z. B. falsche Nummer): sie wird gelöscht, eine Kopie mit PDF bleibt im Archiv. Die Nummer gilt als verbraucht — die nächste stellst du unter Gesellschaften › „Nächste Rechnungsnummer“ ein. Sonst: stornieren.</span><Knopf leise onClick={() => setZurueck({ grund: '', nr: '' })}>Rechnung zurückziehen</Knopf></div>
            : <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <input value={zurueck.grund} onChange={e => setZurueck({ ...zurueck, grund: e.target.value })} placeholder="Grund (z. B. falsche Nummer, nie versendet)" aria-label="Grund des Zurückziehens" style={{ ...feld, flex: '1 1 220px' }} />
              <input value={zurueck.nr} onChange={e => setZurueck({ ...zurueck, nr: e.target.value })} placeholder={`Zur Bestätigung: ${r.nummer ?? ''}`} aria-label="Rechnungsnummer zur Bestätigung" style={{ ...feld, flex: '1 1 180px' }} />
              <Knopf farbe={LEUCHT.kritisch} aus={zurueck.grund.trim().length < 3 || zurueck.nr.trim() !== (r.nummer ?? '')} onClick={zurueckziehen}>Zurückziehen</Knopf>
              <Knopf leise onClick={() => setZurueck(null)}>Abbrechen</Knopf>
            </div>}
        </Karte>
      )}
      <div style={{ display: 'flex', gap: 10 }}><Knopf leise onClick={onZu}>Schließen</Knopf></div>
      <div style={klein}>{KEINE_STEUERBERATUNG}</div>
    </div>
  );
}
