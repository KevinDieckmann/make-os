'use client';

// ─── MAKE OS — Liquiditäts-Planung ──────────────────────────────────────────
// Die Frage: Wie viel Geld ist wann da? Gerechnet aus dem, was ist
// (Kontostände, Rechnungen, Zahlungen) und dem, was wir erwarten
// (Planposten: Miete, Gehälter, Mandate, Steuern).
// 24.09.: auf das lebendige Muster umgezogen (Karten, Leuchtfarben, Listen).
// 08.10. (Aufräumen Etappe 2): keine eigene Seite mehr — Reiter „Liquidität“ unter Finanzen › Business (/os/finanzen/liquiditaet leitet weiter).

import { hauch } from '@/lib/make-one/hauch';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { WEG } from '@/lib/wege';
import { FARBE as C, SCHRIFT, TYP } from '@/lib/make-one/design';
import { localDay } from '@/lib/zeit';
import { eur } from '@/lib/make-one/finance-data';
import { useSpeichern } from '@/hooks/useSpeichern';
import { useAbgleich } from '@/hooks/useAbgleich';
import { FINANZPLAN_LISTEN } from '@/lib/sync';
import {
  vorschau, businessFirmen, KATEGORIEN, KATEGORIE, szenarioGruppen, SZENARIEN_GLEICH, CASH_GEGEN_FREI, monatsSumme, rechnungDeckung, postenZeitText, ersetztText,
  type Firma, type Rechnung, type Zahlung, type Merkposten, type Planposten, type Rhythmus, type Szenario, type Woche,
} from '@/lib/make-one/liquiditaet';
import { useZiel, useZuZiel, zielRahmen } from './ziel';
import { Karte, Ueberschrift, Liste, Zeile, Leer, Chip, Knopf, Zahl, Fortschritt, Segmente, feld, auswahl, LEUCHT, FadenLinie, Hinweis } from './ui';
import { bereichVonFirma, bereichVonGesellschaft, finanzOrtName, istGesellschaft } from '@/lib/einheiten';
import { mandateNichtImLiquiplan } from '@/lib/finanzen/rechnung/kreislauf-regeln';
import { mandatAusPlanposten, PLANPOSTEN_MANDAT } from '@/lib/crm/mandant-link';
import { MandantLink } from './crm/MandantLink';
import { useMandate } from './zeit/useMandate';
import { neueKennung } from '@/lib/kennung';
import { useGeltendeEroeffnung } from './business/Eroeffnung';
import { abEroeffnung, planpostenVor } from '@/lib/business/eroeffnung';
import { mitRegister } from '@/lib/finanzen/konten/register';
import { KontenKarte, useKontenKasse } from './konten/KontenKarte';
import { FINANZPLAN_GEAENDERT } from './FinanzplanungView';

interface Plan { firmen: Firma[]; rechnungen: Rechnung[]; zahlungen: Zahlung[]; merkposten: Merkposten[] }

const RHYTHMUS_LABEL: Record<Rhythmus, string> = {
  einmalig: 'einmalig', monatlich: 'jeden Monat', quartal: 'jedes Quartal', jaehrlich: 'jedes Jahr',
};
const WOCHEN = [{ id: '8', label: '8 Wo.' }, { id: '12', label: '12 Wo.' }, { id: '26', label: '26 Wo.' }, { id: '52', label: '52 Wo.' }, { id: '66', label: '15 Mon.' }];

const geld: CSSProperties = { fontFamily: SCHRIFT.display, fontWeight: 700, fontSize: 15, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', minWidth: 84, textAlign: 'right' };
const leise: CSSProperties = { fontSize: TYP.bedien, color: C.inkLeise, whiteSpace: 'nowrap' };
const mikro: CSSProperties = { fontSize: TYP.mikro, fontWeight: 600, letterSpacing: '.1em', textTransform: 'uppercase', color: C.inkLeise };
const eingabe: CSSProperties = { ...feld, width: 'auto' };
const option: CSSProperties = { background: C.flaeche };
const datum = (d: string) => `${d.slice(8)}.${d.slice(5, 7)}.`;

/** Stand am Ende der Woche in Zustandsfarbe. */
const standFarbe = (stand: number) => (stand < 0 ? LEUCHT.kritisch : stand < 2000 ? LEUCHT.achtung : LEUCHT.geld);

/**
 * Verlauf als Lichtfäden-Band (Fokus-Signatur, 04.10. — vorher Balken): der Kontostand je Woche als Bündel feiner Fäden, die von
 * links (heute) nach rechts wachsen und in die Zukunft ausfransen; unter null liegt die gestrichelte Nulllinie, die Farbe sagt den
 * Zustand (Engpass rot, knapp gelb, sonst Geld). Zeigen auf eine Woche nennt Stand und Bewegungen (wie vorher an den Balken).
 */
function Wochenbalken({ wochen, hoehe, jede, farbe, onWoche }: { wochen: Woche[]; hoehe: number; jede: number; farbe: string; onWoche?: (von: string) => void }) {
  return (
    <>
      <FadenLinie reihe={wochen.map(w => w.stand)} heute={0} farbe={farbe} hoehe={hoehe} label="Kontostand am Ende jeder Woche" format={eur}
        onSpalte={onWoche ? i => onWoche(wochen[i].von) : undefined}
        beschriftung={i => `${wochen[i].label} (${datum(wochen[i].von)})`}
        spalten={wochen.map(w => `${w.label} (${datum(w.von)}): ${eur(w.stand)}${w.bewegungen.length ? '\n' + w.bewegungen.map(b => `${datum(b.datum)} ${b.betrag > 0 ? '+' : ''}${b.betrag} € ${b.text}`).join('\n') : '\nkeine Bewegung'}`)} />
      <div aria-hidden="true" style={{ display: 'flex', gap: 3, marginTop: 4, fontSize: TYP.mikro, color: C.inkLeise, fontVariantNumeric: 'tabular-nums' }}>
        {wochen.map((w, i) => <div key={w.von} style={{ flex: 1, textAlign: 'center', minWidth: 0, overflow: 'hidden' }}>{i % jede === 0 ? datum(w.von) : ''}</div>)}
      </div>
    </>
  );
}

/** Wohin ein Posten der Vorschau führt (16.10., B7) — Rechnung, Zahlung oder Planposten; Fixkosten haben keinen eigenen Ort. */
const bewegungLink = (b: Woche['bewegungen'][number]): string | null =>
  !b.quelle ? null : b.quelle.art === 'rechnung' ? WEG.rechnung(b.quelle.id) : b.quelle.art === 'zahlung' ? WEG.zahlung(b.quelle.id) : WEG.planposten(b.quelle.id);

/**
 * Die gewählte Woche (Klick in den Verlauf oder `?w=<Montag>` aus einem Link, 16.10., Abnahme 2 · B7): Stand und jede Bewegung — jede führt
 * zu ihrem Posten. „Bild statt Liste, Details auf Klick.“
 */
function WocheDetail({ w, onZu }: { w: Woche; onZu: () => void }) {
  // Der Klick in den Verlauf (17.10., Abnahme 3 · C1) soll sichtbar wirken: die geöffnete Woche rückt ins Bild.
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [w.von]);
  return (
    <div ref={ref} role="region" aria-label={`Woche ab ${datum(w.von)}`} style={{ marginTop: 12, padding: '10px 12px', borderRadius: 12, background: hauch(.04), display: 'grid', gap: 6 }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <b style={{ fontSize: TYP.bedien, color: C.ink }}>{w.label} · ab {datum(w.von)}</b>
        <span style={{ fontSize: TYP.bedien, color: C.inkDim }}>Stand am Ende {eur(w.stand)}</span>
        <Knopf leise onClick={onZu}>Schließen</Knopf>
      </div>
      {!w.bewegungen.length && <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>Keine Bewegung in dieser Woche.</span>}
      {w.bewegungen.map((b, k) => {
        const href = bewegungLink(b);
        const inhalt = <><span style={{ color: C.inkLeise, width: 52, flex: '0 0 auto', fontVariantNumeric: 'tabular-nums' }}>{datum(b.datum)}</span><span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={b.text}>{b.text}</span><span style={{ fontVariantNumeric: 'tabular-nums', color: b.betrag > 0 ? LEUCHT.gut : C.ink }}>{b.betrag > 0 ? '+' : ''}{eur(b.betrag)}</span>{href && <span aria-hidden="true" style={{ color: C.inkLeise }}>›</span>}</>;
        const stil: CSSProperties = { display: 'flex', gap: 10, alignItems: 'center', fontSize: TYP.bedien, color: C.inkDim, textDecoration: 'none', minHeight: 32 };
        return href ? <Link key={k} href={href} style={stil}>{inhalt}</Link> : <div key={k} style={stil}>{inhalt}</div>;
      })}
    </div>
  );
}

function Feld({ label, children }: { label: ReactNode; children: ReactNode }) {
  return <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span style={mikro}>{label}</span>{children}</label>;
}

/**
 * Mandanten klickbar (28.09.): ein Posten, der aus einem Mandat kommt (`lp-mandat-<id>` oder im Mandat verknüpft),
 * zeigt sein Mandat als Link in die Mandatsakte. Erst beim Aufklappen — dann erst wird der Mandat-Bestand geholt.
 */
function PostenMandat({ postenId }: { postenId: string }) {
  const { mandate } = useMandate();
  const mandatId = mandatAusPlanposten(postenId, mandate);
  if (!mandatId) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignSelf: 'center', minWidth: 0 }}>
      <span style={mikro}>Mandat</span>
      <span style={{ fontSize: TYP.bedien, color: C.ink, minHeight: 34, display: 'flex', alignItems: 'center' }}><MandantLink mandatId={mandatId} /></span>
    </div>
  );
}

/**
 * `darunter` (31.10.): die Planposten-Rechnungen und Merkposten aus „Rechnungen & Zahlungen“ (FinanzplanungView teil="liquiditaet") — sie stehen unter
 * den Planposten dieser Seite; ändern sie den Finanzplan, lädt die Vorschau ihn neu (Ereignis `FINANZPLAN_GEAENDERT`).
 */
export function LiquiditaetView({ darunter }: { darunter?: ReactNode } = {}) {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [posten, setPosten] = useState<Planposten[]>([]);
  // Eigene Kategorien aus dem Kompass — Kevin und Malin pflegen sie selbst.
  const [eigeneKat, setEigeneKat] = useState<string[]>([]);
  const [geladen, setGeladen] = useState(false);
  const [wochen, setWochen] = useState(12);
  const [szenario, setSzenario] = useState<Szenario>('real');
  const [nurFirma, setNurFirma] = useState<string>('alle');
  const [offen, setOffen] = useState<string | null>(null);
  // Aus einem Link (?p=<Posten>, z. B. hinter der Fixkostenquote): Posten öffnen und hinspringen; #kontostaende springt zu den Kontoständen.
  const zielPosten = useZiel('p');
  useEffect(() => { if (zielPosten) setOffen(zielPosten); }, [zielPosten]);
  // Gewählte Woche des Verlaufs (16.10., B7): Klick in die Linie oder `?w=<Montag>` (z. B. aus dem Controlling).
  const zielWoche = useZiel('w');
  const [wocheWahl, setWocheWahl] = useState<string | null>(null);
  useEffect(() => { if (zielWoche) setWocheWahl(zielWoche); }, [zielWoche]);
  useZuZiel(zielPosten, geladen && !!plan);
  const heute = localDay();

  // Zu zweit: nur Einzeländerungen; Malins Änderungen kommen per Abgleich herein.
  const speichernHook = useSpeichern('/api/state/liquiplan', { verzoegerung: 400, listen: ['posten'], uebernehmen: st => setPosten((st.posten as Planposten[]) ?? []) });
  const planSpeichern = useSpeichern('/api/state/finanzplan', { listen: FINANZPLAN_LISTEN, standFeld: 'fassung', uebernehmen: st => setPlan(st as unknown as typeof plan) });
  // Nur ein echter Bestand wird zum Plan (Gesamtprüfung 12.10.): eine Fehlerantwort (403/5xx) ließe sonst die Vorschau abbrechen.
  const ladePlan = useCallback(() => fetch('/api/state/finanzplan').then(r => (r.ok ? r.json() : null)).then(d => {
    if (!d || !Array.isArray(d.firmen) || planSpeichern.hatOffenes()) return;
    setPlan(d); planSpeichern.kenne(d);
  }).catch(() => {}), [planSpeichern]);
  const ladePosten = useCallback(() => fetch('/api/state/liquiplan').then(r => r.json()).then(d => {
    if (speichernHook.hatOffenes()) return;
    const liste = Array.isArray(d.posten) ? d.posten : [];
    setPosten(liste); speichernHook.kenne({ posten: liste });
    setGeladen(true);
  }).catch(() => setGeladen(true)), [speichernHook]);
  useEffect(() => {
    void ladePlan();
    fetch('/api/state/labels').then(r => r.json()).then(d => setEigeneKat(Array.isArray(d.kategorien) ? d.kategorien : [])).catch(() => {});
    void ladePosten();
  }, [ladePlan, ladePosten]);
  useAbgleich(() => { void ladePlan(); void ladePosten(); }, { pausiert: () => speichernHook.hatOffenes() || planSpeichern.hatOffenes() });
  useEffect(() => {
    const neu = () => { void ladePlan(); };
    window.addEventListener(FINANZPLAN_GEAENDERT, neu);
    return () => window.removeEventListener(FINANZPLAN_GEAENDERT, neu);
  }, [ladePlan]);
  // 29.10. (Kreislauf Geld P2c): „n Mandate nicht im Liquiplan“ — dieselbe Lage wie die Mandatsliste (GET /api/crm/liquiplan); ohne Zugang einfach nichts.
  const [mandateFehlen, setMandateFehlen] = useState(0);
  useEffect(() => {
    fetch('/api/crm/liquiplan').then(r => (r.ok ? r.json() : null)).then(d => { if (d?.ok && Array.isArray(d.mandate)) setMandateFehlen(mandateNichtImLiquiplan(d.mandate, bereichVonGesellschaft)); }).catch(() => {});
  }, [posten.length]);
  function setzePosten(next: Planposten[]) {
    setPosten(next);
    speichernHook.speichern({ posten: next });
  }
  const patch = (id: string, p: Partial<Planposten>) => setzePosten(posten.map(x => x.id === id ? { ...x, ...p } : x));

  function anlegen(vorzeichen: 1 | -1) {
    const p: Planposten = {
      id: neueKennung('lp'),
      titel: vorzeichen > 0 ? 'Neue Einnahme' : 'Neue Ausgabe',
      betrag: vorzeichen * 100,
      rhythmus: 'monatlich',
      ab: heute,
      sicher: vorzeichen < 0,
    };
    setzePosten([...posten, p]);
    setOffen(p.id);
  }

  const firmaFilter = nurFirma === 'alle' ? undefined : nurFirma;
  // 0-Punkt (05.10.): die Vorschau rechnet ab der Eröffnung je Gesellschaft (lib/business/eroeffnung.ts); die Listen unten bleiben vollständig.
  // Konten-Register (08.10.): vorher die Kasse je Gesellschaft, die das Register führt (ohne Register: die Kontostände wie bisher).
  const eroeffnung = useGeltendeEroeffnung();
  const kasse = useKontenKasse('business');
  const ab = useMemo(() => (plan ? abEroeffnung(mitRegister({ ...plan, planposten: posten }, kasse), eroeffnung) : null), [plan, posten, eroeffnung, kasse]);
  const v = useMemo(
    () => ab ? vorschau(ab.firmen, ab.rechnungen, ab.zahlungen, ab.merkposten, heute, wochen, false, ab.planposten, szenario, firmaFilter, true) : null,
    [ab, heute, wochen, szenario, firmaFilter],
  );
  /** Dieselbe Rechnung in allen drei Szenarien — für den Vergleich. */
  const dreiFaelle = useMemo(() => {
    if (!ab) return null;
    const f = (sz: Szenario) => vorschau(ab.firmen, ab.rechnungen, ab.zahlungen, ab.merkposten, heute, wochen, false, ab.planposten, sz, firmaFilter, true);
    return { schlecht: f('schlecht'), real: f('real'), gut: f('gut') };
  }, [ab, heute, wochen, firmaFilter]);
  /** Aufschlüsselung nach Kategorie über den ganzen Zeitraum. */
  const nachKategorie = useMemo(() => {
    if (!v) return [];
    const summen = new Map<string, number>();
    v.wochen.forEach(w => w.bewegungen.forEach(b => {
      const k = b.kategorie ?? (b.betrag > 0 ? 'sonstige-ein' : 'betrieb');
      summen.set(k, (summen.get(k) ?? 0) + b.betrag);
    }));
    return Array.from(summen.entries())
      .map(([id, betrag]) => ({ id, betrag, meta: KATEGORIE[id] }))
      .filter(x => x.meta && Math.abs(x.betrag) > 0)
      .sort((a, b) => Math.abs(b.betrag) - Math.abs(a.betrag));
  }, [v]);

  const ein = posten.filter(p => p.betrag > 0);
  const aus = posten.filter(p => p.betrag < 0);
  // Je Monat (18.10., Nachprüfung N3): nur Posten, die ab heute wirklich noch zahlen (lib/make-one/liquiditaet.ts `monatswert`) — vorher zählte
  // ein beendetes Mandat weiter mit „jeden Monat +4.998 €“ in der Kopfzahl.
  // 21.10. (A2): dieselbe Regel wie die Vorschau — eine Zahlung, deren Monat schon eine gestellte Rechnung trägt, zählt hier nicht mehr (`rechnungDeckung`).
  const deckung = useMemo(() => rechnungDeckung(ab?.rechnungen ?? []), [ab]);
  const monatEin = monatsSumme(ein, heute, deckung);
  const monatAus = Math.abs(monatsSumme(aus, heute, deckung));

  const zeile = (p: Planposten) => {
    const auf = offen === p.id;
    const raus = p.betrag < 0;
    return (
      <div key={p.id} id={`ziel-${p.id}`} style={zielRahmen(zielPosten === p.id, raus ? LEUCHT.achtung : LEUCHT.gut)}>
        <Zeile onClick={() => setOffen(auf ? null : p.id)} aktiv={auf} titel={p.titel} unter={postenZeitText(p, heute)}
          rechts={<>
            {!p.sicher && <Chip farbe={LEUCHT.achtung}>unsicher</Chip>}
            {/* 24.10.: eine gestellte Rechnung ersetzt diese Zahlung (dieselbe Regel wie die Vorschau, `rechnungDeckung`) — sie zählt dort, nicht hier. */}
            {ersetztText(p, heute, deckung) && <Chip farbe={C.inkLeise}>{ersetztText(p, heute, deckung)}</Chip>}
            {planpostenVor(p, eroeffnung) && <Chip farbe={C.inkLeise}>vor dem 0-Punkt</Chip>}
            {/* 05.10.: Posten einer Privat-Einheit (Selbstständigkeit) bleiben hier sichtbar und änderbar, zählen aber nicht in die Business-Vorschau. */}
            {p.firmaId && p.firmaId !== 'privat' && bereichVonFirma(p.firmaId) === 'privat' && <Chip farbe={LEUCHT.geld}>Privat · {istGesellschaft(p.firmaId) ? finanzOrtName(p.firmaId) : p.firmaId}</Chip>}
            <span style={{ ...geld, color: raus ? LEUCHT.achtung : LEUCHT.gut }}>{raus ? '−' : '+'}{eur(Math.abs(p.betrag))}</span>
            <span style={{ ...leise, width: 12, textAlign: 'center' }}>{auf ? '▾' : '▸'}</span>
          </>} />
        {auf && (
          <div style={{ padding: '12px 2px 14px', display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end', borderBottom: `1px solid ${hauch(.06)}` }}>
            <Feld label="Wofür">
              <input value={p.titel} onChange={e => patch(p.id, { titel: e.target.value })} aria-label="Bezeichnung" style={{ ...eingabe, width: 'min(100%, 220px)' }} />
            </Feld>
            {(p.kategorie === 'mandat' || p.id.startsWith(PLANPOSTEN_MANDAT)) && <PostenMandat postenId={p.id} />}
            <Feld label="Betrag">
              <input type="number" value={Math.abs(p.betrag)} onChange={e => patch(p.id, { betrag: (raus ? -1 : 1) * Math.abs(Math.round((Number(e.target.value) || 0) * 100) / 100) })}
                aria-label="Betrag" style={{ ...eingabe, width: 110, fontFamily: SCHRIFT.display, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }} />
            </Feld>
            <Feld label="Wie oft">
              <select value={p.rhythmus} onChange={e => patch(p.id, { rhythmus: e.target.value as Rhythmus })} aria-label="Rhythmus" style={auswahl}>
                {(Object.keys(RHYTHMUS_LABEL) as Rhythmus[]).map(r => <option key={r} value={r} style={option}>{RHYTHMUS_LABEL[r]}</option>)}
              </select>
            </Feld>
            <Feld label="Ab">
              <input type="date" value={p.ab} onChange={e => patch(p.id, { ab: e.target.value })} aria-label="Ab wann" style={{ ...eingabe, colorScheme: 'dark' }} />
            </Feld>
            <Feld label="Bis (optional)">
              <input type="date" value={p.bis ?? ''} onChange={e => patch(p.id, { bis: e.target.value || undefined })} aria-label="Bis wann" style={{ ...eingabe, colorScheme: 'dark', color: p.bis ? C.ink : C.inkLeise }} />
            </Feld>
            <Feld label="Wofür (Art)">
              <select value={p.kategorie ?? ''} onChange={e => patch(p.id, { kategorie: e.target.value || undefined })} aria-label="Kategorie" style={{ ...auswahl, maxWidth: 190 }}>
                <option value="" style={option}>— nicht zugeordnet</option>
                {KATEGORIEN.filter(k => k.art === (raus ? 'aus' : 'ein')).map(k => (
                  <option key={k.id} value={k.id} style={option}>{k.label}</option>
                ))}
                {/* Eure eigenen Kategorien aus dem Kompass — ohne Code-Änderung. */}
                {eigeneKat.map(k => (
                  <option key={k} value={k} style={option}>{k}</option>
                ))}
              </select>
            </Feld>
            {plan && plan.firmen.length > 1 && (
              <Feld label="Wessen Konto">
                <select value={p.firmaId ?? ''} onChange={e => patch(p.id, { firmaId: e.target.value || undefined })} aria-label="Firma" style={{ ...auswahl, maxWidth: 170 }}>
                  <option value="" style={option}>— alle</option>
                  {plan.firmen.map(f => <option key={f.id} value={f.id} style={option}>{f.name}</option>)}
                </select>
              </Feld>
            )}
            <Knopf farbe={p.sicher ? LEUCHT.gut : LEUCHT.achtung} onClick={() => patch(p.id, { sicher: !p.sicher })}>{p.sicher ? 'sicher' : 'unsicher'}</Knopf>
            {!p.sicher && !raus && (
              <Feld label={<>Wie sicher · {p.wahrscheinlich ?? 50}%</>}>
                <input type="range" min={0} max={100} step={10} value={p.wahrscheinlich ?? 50}
                  onChange={e => patch(p.id, { wahrscheinlich: Number(e.target.value) })}
                  aria-label="Wahrscheinlichkeit"
                  title="Ab 60% zählt der Posten im realistischen Fall mit, ab 100% auch im schlechten"
                  style={{ width: 140, accentColor: LEUCHT.geld, cursor: 'pointer' }} />
              </Feld>
            )}
            <Knopf leise onClick={() => { setzePosten(posten.filter(x => x.id !== p.id)); setOffen(null); }}>Löschen</Knopf>
          </div>
        )}
      </div>
    );
  };

  const ende = v?.wochen.at(-1)?.stand;

  return (
    <>
      <div className="ui-reiter-zeile"><Segmente liste={WOCHEN} aktiv={String(wochen)} onWahl={id => setWochen(Number(id))} /></div>
      {!v && <Karte i={0}><Leer>lädt …</Leer></Karte>}
      {mandateFehlen > 0 && (
        <Hinweis art="achtung" aktion={<Link href={WEG.mandat()}>Zu den Mandaten ›</Link>}>
          {mandateFehlen === 1 ? '1 Mandat steht nicht im Liquiplan' : `${mandateFehlen} Mandate stehen nicht im Liquiplan`} — in der Mandatsakte „Eintragen“, sonst fehlt das Geld hier.
        </Hinweis>
      )}

      {v && (
        <>
          {/* Der Verlauf */}
          <Karte i={0} ton={v.engpass ? LEUCHT.kritisch : LEUCHT.geld}>
            <Ueberschrift farbe={v.engpass ? LEUCHT.kritisch : LEUCHT.geld}
              rechts={plan && businessFirmen(plan.firmen).length > 1 ? (
                <Segmente liste={['alle', ...businessFirmen(plan.firmen).map(f => f.id)].map(fid => ({ id: fid, label: fid === 'alle' ? 'Alle Konten' : istGesellschaft(fid) ? finanzOrtName(fid) : plan.firmen.find(f => f.id === fid)?.name.split(' ')[0] ?? fid }))}
                  aktiv={nurFirma} onWahl={setNurFirma} />
              ) : undefined}>
              Verlauf · {wochen} Wochen
            </Ueberschrift>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 16, alignItems: 'end', margin: '4px 0 16px' }}>
              <Zahl gross wert={eur(v.start)} farbe={v.start < 0 ? LEUCHT.kritisch : LEUCHT.geld} label="heute auf den Konten" />
              <Zahl wert={eur(v.tiefpunkt.stand)} farbe={standFarbe(v.tiefpunkt.stand)} label={`Tiefpunkt · ${v.tiefpunkt.label}`} />
              <Zahl wert={ende != null ? eur(ende) : undefined} farbe={(ende ?? 0) < 0 ? LEUCHT.kritisch : C.ink} label={`am Ende · in ${wochen} Wochen`} />
            </div>

            <div style={{ fontSize: TYP.bedien, color: C.inkLeise, lineHeight: 1.5, margin: '-6px 0 14px' }}>{CASH_GEGEN_FREI}</div>

            {/* Ebene 2: die Szenarien nebeneinander — gleiche zusammengefasst (B11, 14.10.); alle gleich → ein Satz statt drei Kacheln. */}
            {dreiFaelle && szenarioGruppen(dreiFaelle).length === 1 && (
              <div style={{ fontSize: TYP.bedien, color: C.inkDim, lineHeight: 1.5, marginBottom: 16 }}>{SZENARIEN_GLEICH}</div>
            )}
            {dreiFaelle && szenarioGruppen(dreiFaelle).length > 1 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8, marginBottom: 16 }}>
                {szenarioGruppen(dreiFaelle).map(gr => {
                  const sz = gr.szenarien.includes(szenario) ? szenario : gr.szenarien[0];
                  const f = dreiFaelle[sz];
                  const an = gr.szenarien.includes(szenario);
                  const szEnde = f.wochen.at(-1)?.stand ?? 0;
                  const farbe = f.engpass ? LEUCHT.kritisch : szEnde < 2000 ? LEUCHT.achtung : LEUCHT.gut;
                  return (
                    <button key={sz} onClick={() => setSzenario(sz)} className="fassbar" style={{
                      textAlign: 'left', padding: '10px 12px', borderRadius: 12, cursor: 'pointer', border: 'none', fontFamily: SCHRIFT.text,
                      background: an ? `${farbe}14` : hauch(.04), boxShadow: an ? `inset 0 0 0 1px ${farbe}66, 0 0 20px -8px ${farbe}40` : undefined,
                    }}>
                      <div style={mikro}>{gr.label}</div>
                      <div style={{ fontFamily: SCHRIFT.display, fontSize: 19, fontWeight: 700, color: an ? farbe : C.inkDim, fontVariantNumeric: 'tabular-nums', marginTop: 4, letterSpacing: '-.02em' }}>{eur(szEnde)}</div>
                      <div style={{ fontSize: TYP.mikro, color: f.engpass ? LEUCHT.kritisch : C.inkLeise, marginTop: 2 }}>
                        {f.engpass ? `eng ab ${f.engpass.label}` : `Tief ${eur(f.tiefpunkt.stand)}`}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <div style={{ fontSize: TYP.bedien, color: v.engpass ? LEUCHT.kritisch : C.inkDim, lineHeight: 1.55, marginBottom: 14 }}>
              {v.engpass
                ? <><b>Es wird eng {v.engpass.label}</b> — dann fehlen {eur(Math.abs(v.engpass.stand))}. Entweder kommt vorher Geld rein, oder Ausgaben müssen später.</>
                : v.tiefpunkt.stand < 2000
                  ? <>Es reicht, aber knapp — im Tief bleiben {eur(v.tiefpunkt.stand)}.</>
                  : <>Trägt über den ganzen Zeitraum, tiefster Punkt {eur(v.tiefpunkt.stand)}.</>}
              {!!v.unsicher && <> {eur(v.unsicher)} sind in diesem Fall nicht mitgerechnet.</>}
            </div>

            <Wochenbalken wochen={v.wochen} hoehe={110} jede={Math.ceil(wochen / 8)} farbe={v.engpass ? LEUCHT.kritisch : v.tiefpunkt.stand < 2000 ? LEUCHT.achtung : LEUCHT.geld} onWoche={von => setWocheWahl(w => (w === von ? null : von))} />
            {(() => { const w = wocheWahl ? v.wochen.find(x => x.von === wocheWahl || (x.von <= wocheWahl && wocheWahl <= x.bis)) : null; return w ? <WocheDetail w={w} onZu={() => setWocheWahl(null)} /> : null; })()}
          </Karte>

          {/* Ebene 3: wohin das Geld geht */}
          {!!nachKategorie.length && (
            <Karte i={1}>
              <Ueberschrift farbe={LEUCHT.achtung} rechts={`${wochen} Wochen`}>Wohin es geht</Ueberschrift>
              <div style={{ display: 'grid', gap: 9 }}>
                {(() => {
                  const max = Math.max(...nachKategorie.map(k => Math.abs(k.betrag)), 1);
                  return nachKategorie.map(k => (
                    <div key={k.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(90px,165px) 1fr 96px', alignItems: 'center', gap: 12 }}>
                      <span style={{ fontSize: TYP.bedien, color: C.inkDim, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{k.meta.label}</span>
                      <Fortschritt anteil={Math.abs(k.betrag) / max} farbe={k.meta.farbe} />
                      <span style={{ fontFamily: SCHRIFT.display, fontWeight: 600, fontSize: 13, fontVariantNumeric: 'tabular-nums', color: k.betrag > 0 ? LEUCHT.gut : C.inkDim, textAlign: 'right' }}>
                        {k.betrag > 0 ? '+' : '−'}{eur(Math.abs(k.betrag))}
                      </span>
                    </div>
                  ));
                })()}
              </div>
            </Karte>
          )}

          {/* Kontostände — seit 08.10. das Konten-Register (Konten je Gesellschaft, Stand mit Datum, Verlauf, Übernahme); Anker #kontostaende bleibt. */}
          <KontenKarte bereich="business" i={2} id="kontostaende" />

          {/* Planposten */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14 }}>
            <Karte i={3}>
              <Ueberschrift farbe={LEUCHT.gut} rechts={<>{!!monatEin && <span>≈ {eur(monatEin)}/Monat</span>}<Knopf leise onClick={() => anlegen(1)}>+ Einnahme</Knopf></>}>Was reinkommt</Ueberschrift>
              <Liste>
                {ein.length ? ein.map(zeile) : <Leer>Noch nichts geplant. Mandate, wiederkehrende Honorare, Gehalt.</Leer>}
              </Liste>
            </Karte>

            <Karte i={4}>
              <Ueberschrift farbe={LEUCHT.achtung} rechts={<>{!!monatAus && <span>≈ {eur(monatAus)}/Monat</span>}<Knopf leise onClick={() => anlegen(-1)}>+ Ausgabe</Knopf></>}>Was rausgeht</Ueberschrift>
              <Liste>
                {aus.length ? aus.map(zeile) : <Leer>Noch nichts geplant. Miete, Versicherungen, Kreditraten, Steuern.</Leer>}
              </Liste>
            </Karte>
          </div>

          {geladen && !posten.length && (
            <Karte i={5}>
              <Leer>
                Solange hier nichts steht, rechnet die Vorschau nur mit dem, was schon im Finanzplan liegt —
                also mit den erkannten Fixkosten aus den Merkposten. Sobald ihr eigene Posten eintragt,
                zählen nur noch diese: eine Wahrheit statt zwei.
              </Leer>
            </Karte>
          )}

          {darunter}

        </>
      )}
    </>
  );
}
