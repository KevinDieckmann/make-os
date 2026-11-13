'use client';

// ─── Markttraktion · Marketing › Newsletter — nur mit Double-Opt-in ──────────────────
// Empfänger sind ausschließlich Personen mit Newsletter-Einwilligung per
// Double-Opt-in (R6/R7) — eine Mail-Einwilligung oder ein Mandat reicht nicht.
// Den Newsletter versendet MAKE OS nicht: Ausgabe hier schreiben, Empfänger exportieren,
// im Versandwerkzeug verschicken, danach Empfänger und Antworten von Hand eintragen.
// Abmeldungen über den Abmeldelink zählt MAKE OS selbst (02.11., `abmeldungenUeberLink`).
// Öffnungsraten zählen hier bewusst nicht.
//
// Zu zweit (25.09.): Jede Ausgabe hat eine Zuständige (ohne Eintrag Malin als
// Verantwortliche für Marketing) und auf Wunsch eine Freigabe — Ziel wählbar,
// Kevin oder Malin. Ist sie angefragt, geht die Ausgabe erst mit Okay auf
// „Bereit“ oder „Versendet“ (lib/crm/marketing.ts, ausgabeStatusWechsel).
// Jede Änderung ist eine Einzeländerung (api.teil).
// Stimme (27.09.): in wessen Namen die Ausgabe erscheint — Kevin, Malin oder die
// Marke (Absender im Versandwerkzeug). Plakette in der Liste: Autor › Stimme.
// 04.10. (Kevin: „alles anpassbar“): jede Ausgabe am Baustein `ZeileAktionen` — Archivieren (`archiviertAm`, Reiter Archiv)
// und Löschen (Papierkorb 30 Tage, Rückgängig); endgültig nur aus dem Papierkorb (components/os/crm/ablage.tsx).
// 30.10.: darunter die Karte „Anmeldung über die Website“ (NewsletterWebsite.tsx) — öffentliche Anmeldung mit Double-Opt-in, füllt die Empfänger.

import { WEG } from '@/lib/wege';
import { useEffect, useMemo, useState } from 'react';
import { FARBE as C, TYP } from '@/lib/make-one/design';
import { Karte, Ueberschrift, Liste, Zeile, Leer, Knopf, Chip, Zahl, Raster, feld, LEUCHT, ZeileAktionen } from '../../ui';
import { useCrmAblage, useAblageSicht, AblageReiter, PapierkorbKarte } from '../ablage';
import type { NewsletterAusgabe, Beitrag } from '@/lib/crm/typen';
import { TEAM, anderer, nameVon } from '@/lib/crm/team';
import {
  AUSGABE_STATUS, stimmenWahl, newsletterEmpfaenger, abmeldequote, abmeldungenUeberLink, quotenAmpel, prozent, stimmeText,
  autorVon, ausgabeFreigabeStand, ausgabeSperre, ausgabeStatusWechsel, ausgabeNachTextAenderung, ausgabeNaechsterSchritt, freigabeAnfrage, freigabeOk, aenderungsWunsch, type Teil,
} from '@/lib/crm/marketing';
import { type CrmApi, neueId, datum } from '../daten';
import { Pillen, Feld, Feldzeile } from '../teile';
import { Wahl } from '../Wahl';
import { ZustaendigWahl, Uebergeben, WerFilter, useWerFilter, passtWer, type WerWahl } from '../team';
import { KPI_FARBE, Textfeld, kopieren, FreigabeChip, FreigabeBlock, AlsNaechstes, AutorStimme } from './gemeinsam';
import { NewsletterWebsite } from './NewsletterWebsite';
import { useCrmQuelle, useNewsletterBrevo } from '../../brevo/useCrmQuelle';
import { NewsletterVersand, NewsletterKennzahlen } from './NewsletterVersand';

const STATUS_FARBE: Record<NewsletterAusgabe['status'], string> = { entwurf: C.inkDim, bereit: LEUCHT.achtung, versendet: LEUCHT.gut };
const alsEintrag = (a: NewsletterAusgabe) => a as unknown as { id: string } & Record<string, unknown>;
/** Filter „Alle · Meins · …“: nach Zuständigkeit — und was auf dein Okay wartet, gehört auch zu dir. */
function passtAusgabe(a: NewsletterAusgabe, wahl: WerWahl, ich: string | null): boolean {
  if (passtWer(wahl, a.zustaendig, 'marketing', ich)) return true;
  return wahl !== 'alle' && a.freigabe?.status === 'offen' && a.freigabe.an === (wahl === 'ich' ? ich : wahl);
}

export function Newsletter({ api, fokus }: { api: CrmApi; fokus?: string }) {
  const [offen, setOffen] = useState<string | null>(fokus ?? null);
  const [titel, setTitel] = useState('');
  const [meldung, setMeldung] = useState('');
  const [wer, setWer] = useWerFilter('marketing-newsletter');
  useEffect(() => { if (fokus) setOffen(fokus); }, [fokus]);
  const crm = api.crm;
  const ich = api.ich;
  const kontakte = useMemo(() => api.kontakte ?? [], [api.kontakte]);
  const empfaenger = useMemo(() => newsletterEmpfaenger(kontakte).length, [kontakte]);
  // Abmeldungen über den Abmeldelink automatisch gezählt (02.11., M3) — je versendeter Ausgabe, nur Zahlen.
  const autoAbm = useMemo(() => abmeldungenUeberLink(api.crm?.stand.newsletter ?? [], kontakte), [api.crm, kontakte]);
  const ablage = useCrmAblage(api, 'newsletter');
  const [sicht, setSicht] = useAblageSicht(() => setOffen(null));
  const alleAusgaben = crm?.stand.newsletter;
  const archivZahl = (alleAusgaben ?? []).filter(a => a.archiviertAm).length;
  const ausgaben = useMemo(() => {
    const rang = { entwurf: 0, bereit: 0, versendet: 1 } as const;
    return (alleAusgaben ?? []).filter(a => (sicht === 'archiv' ? !!a.archiviertAm : !a.archiviertAm)).sort((a, b) => rang[a.status] - rang[b.status] || (b.datum ?? '9999').localeCompare(a.datum ?? '9999') || b.geaendert.localeCompare(a.geaendert));
  }, [alleAusgaben, sicht]);
  const zahlen = useMemo(() => {
    const z: Record<string, number> = { alle: ausgaben.length };
    if (ich) { z.ich = ausgaben.filter(a => passtAusgabe(a, 'ich', ich)).length; z[anderer(ich)] = ausgaben.filter(a => passtAusgabe(a, anderer(ich), ich)).length; }
    return z;
  }, [ausgaben, ich]);
  if (!crm) return <Karte i={0}><Leer>Lädt …</Leer></Karte>;
  const heute = crm.heute;
  const sichtbar = ausgaben.filter(a => passtAusgabe(a, wer, ich));
  // Zahlen oben über alle Ausgaben außer dem Papierkorb (auch archivierte zählen als versendet).
  const versendet = (alleAusgaben ?? []).filter(a => a.status === 'versendet');
  const antworten = versendet.reduce((s, a) => s + (a.antworten ?? 0), 0);
  const letzteQuote = versendet.map(a => abmeldequote(a, autoAbm.get(a.id))).find(q => q !== null) ?? null;

  const anlegen = async () => {
    const t = titel.trim();
    if (!t) return;
    const a: NewsletterAusgabe = { id: neueId('nl'), titel: t.slice(0, 200), status: 'entwurf', inhalt: '', beitragIds: [], geaendert: new Date().toISOString() };
    await api.setze('newsletter', alsEintrag(a));
    setTitel(''); setOffen(a.id);
  };

  return (
    <>
      <Karte i={0} akzent={empfaenger ? undefined : LEUCHT.achtung}>
        <Ueberschrift rechts={<Knopf leise aus={!empfaenger} onClick={() => { window.location.href = '/api/crm/marketing?newsletter=empfaenger&format=csv'; }}>Empfänger als CSV</Knopf>}>Empfänger</Ueberschrift>
        <Raster min={150}>
          <Zahl wert={String(empfaenger)} label="mit Double-Opt-in" farbe={empfaenger ? LEUCHT.gut : LEUCHT.achtung} />
          <Zahl wert={versendet.length ? String(versendet.length) : undefined} label="Ausgaben versendet" />
          <Zahl wert={versendet.length ? String(antworten) : undefined} label="Antworten insgesamt" />
          <Zahl wert={letzteQuote === null ? undefined : prozent(letzteQuote)} label="Abmeldequote zuletzt" farbe={letzteQuote === null ? undefined : KPI_FARBE[quotenAmpel(letzteQuote)]} />
        </Raster>
        {!empfaenger && <div style={{ fontSize: TYP.bedien, color: LEUCHT.achtung, marginTop: 10 }}>0 Empfänger mit Double-Opt-in — ohne DOI kein Newsletter. Die Einwilligung „Newsletter“ mit Nachweis (Bestätigungsklick) hältst du am Kontakt unter „Stammdaten › Datenschutz“ fest.</div>}
        <div style={{ fontSize: TYP.bedien, color: C.inkLeise, marginTop: 10, lineHeight: 1.5 }}>Den Newsletter versendet MAKE OS nicht selbst. Ausgabe hier schreiben, Empfänger exportieren (nur Name und Adresse, nur Double-Opt-in, je Person mit Abmeldelink), im Versandwerkzeug verschicken. Danach Empfänger und Antworten eintragen — Abmeldungen über den Abmeldelink zählt MAKE OS selbst. Öffnungsraten sind keine Steuergröße.</div>
      </Karte>

      {/* 30.10.: Anmeldung über die Website (Double-Opt-in) — füllt die Empfänger oben; der Versand bleibt Handarbeit. */}
      <NewsletterWebsite />

      <AblageReiter sicht={sicht} onSicht={setSicht} name="Ausgaben" liste={(alleAusgaben ?? []).length - archivZahl} archiv={archivZahl} korb={ablage.korb.length} />
      {sicht === 'papierkorb' && <PapierkorbKarte ablage={ablage} liste="newsletter" />}
      {sicht !== 'papierkorb' && <Karte i={1}>
        <Ueberschrift rechts={<WerFilter wahl={wer} onWahl={setWer} ich={ich} zahlen={zahlen} />}>{sicht === 'archiv' ? 'Archiv · Ausgaben' : 'Ausgaben'} · {ausgaben.length}</Ueberschrift>
        {sicht === 'liste' && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
          <input value={titel} maxLength={200} onChange={e => setTitel(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') void anlegen(); }} placeholder="Neue Ausgabe: Titel eingeben, Enter" aria-label="Titel der Ausgabe" style={{ ...feld, flex: 1, minWidth: 220, fontSize: TYP.bedien, padding: '9px 13px' }} />
          <Knopf aus={!titel.trim()} onClick={() => void anlegen()}>+ Ausgabe</Knopf>
        </div>}
        {meldung && <div style={{ fontSize: TYP.bedien, color: C.inkDim, marginBottom: 8 }}>{meldung}</div>}
        <Liste>
          {sichtbar.map(a => {
            const q = abmeldequote(a, autoAbm.get(a.id));
            const stand = a.status === 'versendet' ? 'nicht_noetig' : ausgabeFreigabeStand(a);
            return (
              <div key={a.id}>
                <ZeileAktionen href={WEG.marketing('newsletter', a.id)} onOeffnen={() => setOffen(a.id)} titel={a.titel} archiviert={sicht === 'archiv'} onArchivieren={() => { if (offen === a.id) setOffen(null); if (sicht === 'archiv') ablage.zurueckholen(a.id, a.titel); else ablage.archivieren(a.id, a.titel); }} onLoeschen={() => { if (offen === a.id) setOffen(null); ablage.loeschen(a.id, a.titel); }}>
                <Zeile onClick={() => setOffen(offen === a.id ? null : a.id)} aktiv={offen === a.id} titel={a.titel} links={<AutorStimme autor={autorVon(a)} stimme={a.stimme} groesse={20} />}
                  unter={[a.datum ? datum(a.datum, heute) : 'ohne Datum', a.stimme ? `als ${stimmeText(a.stimme)}` : '', a.beitragIds.length ? `${a.beitragIds.length} Beiträge` : '', a.status === 'versendet' && a.empfaenger ? `${a.empfaenger} Empfänger` : '', a.antworten ? `${a.antworten} Antworten` : '', q !== null ? `Abmeldungen ${prozent(q)}` : ''].filter(Boolean).join(' · ')}
                  rechts={<span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>{stand !== 'ok' && <FreigabeChip stand={stand} an={a.freigabe?.an} />}<Chip farbe={STATUS_FARBE[a.status]}>{AUSGABE_STATUS.find(s => s.id === a.status)?.label}</Chip></span>} />
                </ZeileAktionen>
                {offen === a.id && <AusgabeFormular a={a} api={api} heute={heute} empfaenger={empfaenger} autoAbm={autoAbm.get(a.id)} beitraege={crm.stand.beitraege ?? []} schliessen={() => setOffen(null)} melde={setMeldung} loeschen={() => { setOffen(null); ablage.loeschen(a.id, a.titel); }} />}
              </div>
            );
          })}
        </Liste>
        {!ausgaben.length && <Leer>{sicht === 'archiv' ? 'Das Archiv ist leer. Archivierte Ausgaben sind aus der Liste ausgeblendet, ihre Zahlen zählen weiter — zurückholen jederzeit.' : 'Noch keine Ausgabe. Eine Ausgabe bündelt Beiträge und eine eigene Einsicht — Themen kommen aus der Stimme der Kunden.'}</Leer>}
        {ausgaben.length > 0 && !sichtbar.length && <Leer>Nichts für diese Auswahl — „Alle“ zeigt jede Ausgabe.</Leer>}
      </Karte>}
      {ablage.dialog}
      {ablage.hinweis}
    </>
  );
}

function AusgabeFormular({ a, api, heute, empfaenger, autoAbm, beitraege, schliessen, melde, loeschen }: {
  a: NewsletterAusgabe; api: CrmApi; heute: string; empfaenger: number; /** Über den Abmeldelink gezählt (automatisch). */ autoAbm?: number; beitraege: Beitrag[]; schliessen: () => void; melde: (t: string) => void; /** In den Papierkorb (mit Rückgängig). */ loeschen: () => void;
}) {
  const [statusHinweis, setStatusHinweis] = useState('');
  const ich = api.ich;
  // Brevo (13.11.): führt Brevo das CRM, geht die Ausgabe auf Klick als ENTWURF einer Kampagne dorthin. Seit 14.11. („Brevo nur noch als Versand“)
  // auch, wenn MAKE OS das CRM führt — sobald Brevo eingerichtet ist und eine Newsletter-Liste hat; mit dem Schalter „Newsletter über Brevo
  // versenden“ zusätzlich Abgleich, Test-Mail und „Jetzt versenden“ per Klick (NewsletterVersand.tsx).
  const brevo = useCrmQuelle() === 'brevo';
  const nl = useNewsletterBrevo();
  const anBrevo = async () => {
    try {
      const r = await fetch('/api/brevo/newsletter', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: a.id }) });
      const d = await r.json().catch(() => null) as { ok?: boolean; neu?: boolean; fehler?: string } | null;
      if (!r.ok || !d?.ok) { melde(d?.fehler ?? 'Übertragen an Brevo gescheitert.'); return; }
      melde(nl?.versand ? (d.neu ? 'In Brevo als Entwurf angelegt — jetzt Empfänger abgleichen, testen, versenden.' : 'Entwurf in Brevo aktualisiert.')
        : (d.neu ? 'In Brevo als Entwurf angelegt — Versand dort, nicht hier.' : 'Entwurf in Brevo aktualisiert — Versand dort, nicht hier.'));
      await api.laden(true);
    } catch { melde('Brevo ist gerade nicht erreichbar.'); }
  };
  const jetzt = () => new Date().toISOString();
  /** Nur diese Felder — der Server vereint mit dem Stand, den die/der andere gerade hat. */
  const teil = (x: Teil<NewsletterAusgabe>) => api.teil('newsletter', a.id, x);
  /** Titel und Inhalt: Ein Okay gilt dem freigegebenen Text — ändert jemand anderes, liegt es wieder bei der freigebenden Person. */
  const textAendern = (x: Teil<NewsletterAusgabe>) => { const f = ausgabeNachTextAenderung(a, ich, jetzt()); if (f) melde(`Geändert — die Freigabe liegt wieder bei ${nameVon(f.an)}.`); return teil(f ? { ...x, freigabe: f } : x); };
  const statusWahl = (neu: NewsletterAusgabe['status']) => {
    const x = ausgabeStatusWechsel(a, neu, ich, heute, jetzt());
    if (!x.ok) { setStatusHinweis(x.grund); return; }
    setStatusHinweis('');
    void teil(x.felder);
  };
  const zahl = (t: string) => { if (t.trim() === '') return null; const n = Math.round(Number(t)); return Number.isFinite(n) && n >= 0 ? n : null; };
  const autor = autorVon(a);
  const stand = ausgabeFreigabeStand(a);
  const sperre = ausgabeSperre(a, ich);
  // Um Freigabe bitten kann man jede Person im Team außer sich selbst — auch die Zuständige, wenn jemand anderes mitgeschrieben hat.
  const ziele = TEAM.map(t => t.id).filter(id => id !== ich);
  const q = abmeldequote(a, autoAbm);
  const waehlbar = [...beitraege].filter(b => b.status !== 'idee' || a.beitragIds.includes(b.id)).sort((x, y) => (y.datum ?? '').localeCompare(x.datum ?? '')).slice(0, 30);
  const gewaehlt = beitraege.filter(b => a.beitragIds.includes(b.id));
  const text = [a.titel, '', a.inhalt, ...(gewaehlt.length ? ['', ...gewaehlt.map(b => `– ${b.titel}${b.link ? ` ${b.link}` : ''}`)] : [])].join('\n').trim();
  return (
    <div style={{ display: 'grid', gap: 6, padding: 12, borderRadius: 12, background: 'rgba(255,255,255,.03)', margin: '6px 0 12px' }}>
      <AlsNaechstes>{ausgabeNaechsterSchritt(a, ich, empfaenger)}</AlsNaechstes>
      <Feldzeile label="Titel"><Feld wert={a.titel} platzhalter="Titel" onFertig={t => { if (t.trim()) void textAendern({ titel: t.trim() }); }} /></Feldzeile>
      <Feldzeile label="Zuständig">
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <ZustaendigWahl wert={a.zustaendig} welt="marketing" onWahl={z => void teil({ zustaendig: z })} />
          <Uebergeben api={api} art="newsletter" id={a.id} jetzt={autor} klein />
        </div>
      </Feldzeile>
      <Feldzeile label="Erscheint als">
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <Wahl label="Erscheint als" leer="+ Absender" liste={stimmenWahl()} wert={a.stimme ?? null} onWahl={s => void teil({ stimme: s })} />
          {!a.stimme && <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>Absender im Versandwerkzeug — {[...TEAM.map(m => m.name), 'die Marke'].join(', ')}?</span>}
        </div>
      </Feldzeile>
      <Feldzeile label="Freigabe">
        <FreigabeBlock f={a.freigabe} stand={stand} an={a.freigabe?.an ?? null} ich={ich} heute={heute} erledigt={a.status === 'versendet'} ziele={ziele}
          ohne={a.status === 'versendet' ? 'Ohne Freigabe versendet.' : 'Keine Freigabe angefragt — wer mitlesen soll:'}
          onAnfragen={an => { void teil({ freigabe: freigabeAnfrage(an, ich, jetzt()) }); melde(`„${a.titel}“ liegt jetzt bei ${nameVon(an)} zur Freigabe.`); }}
          onFreigeben={() => { if (a.freigabe) void teil({ freigabe: freigabeOk(a.freigabe, a.freigabe.an, jetzt()) }); }}
          onAenderung={n => { const f = a.freigabe ? aenderungsWunsch(a.freigabe, a.freigabe.an, n, jetzt()) : null; if (f) void teil({ freigabe: f }); }} />
      </Feldzeile>
      <Feldzeile label="Status"><Wahl label="Status" liste={AUSGABE_STATUS} wert={a.status} farbe={STATUS_FARBE[a.status]} onWahl={statusWahl} /></Feldzeile>
      {(statusHinweis || (a.status === 'bereit' && sperre)) && <div style={{ fontSize: TYP.bedien, color: LEUCHT.achtung, margin: '2px 0 6px', lineHeight: 1.5 }}>{statusHinweis || `Bereit, aber: ${sperre}`}</div>}
      <Feldzeile label="Datum"><Feld typ="date" breite={170} wert={a.datum ?? ''} platzhalter="Datum" onFertig={d => void teil({ datum: d || null })} /></Feldzeile>
      <div style={{ marginTop: 4 }}><Textfeld wert={a.inhalt} zeilen={10} max={20000} platzhalter="Inhalt der Ausgabe — eine Einsicht, konkret, in deiner Stimme" onFertig={t => void textAendern({ inhalt: t })} /></div>
      <div style={{ marginTop: 6 }}>
        <div style={{ fontSize: TYP.bedien, color: C.inkLeise, marginBottom: 6 }}>Beiträge in dieser Ausgabe</div>
        {waehlbar.length ? (
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {waehlbar.map(b => <Pillen key={b.id} liste={[{ id: b.id, label: b.titel.length > 48 ? `${b.titel.slice(0, 47)}…` : b.titel }]} aktiv={a.beitragIds.includes(b.id) ? b.id : null}
              onWahl={id => void teil({ beitragIds: a.beitragIds.includes(id) ? a.beitragIds.filter(x => x !== id) : [...a.beitragIds, id].slice(0, 20) })} />)}
          </div>
        ) : <div style={{ fontSize: TYP.bedien, color: C.inkLeise }}>Noch keine Beiträge über das Ideen-Stadium hinaus.</div>}
      </div>
      {a.status !== 'entwurf' && !empfaenger && <div style={{ fontSize: TYP.bedien, color: LEUCHT.achtung, marginTop: 6 }}>Ohne Empfänger mit Double-Opt-in nicht versenden.</div>}
      {a.brevoEntwurf?.versendetAm && <NewsletterKennzahlen a={a} />}
      {a.status === 'versendet' && (
        <div style={{ marginTop: 6 }}>
          <div style={{ fontSize: TYP.bedien, color: C.inkLeise, marginBottom: 4 }}>Zahlen aus dem Versandwerkzeug — von Hand{autoAbm !== undefined ? ` · über den Abmeldelink automatisch gezählt: ${autoAbm} ${autoAbm === 1 ? 'Abmeldung' : 'Abmeldungen'} (es gilt die größere Zahl)` : ''}</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <Feld typ="number" breite={130} wert={a.empfaenger == null ? '' : String(a.empfaenger)} platzhalter="Empfänger" onFertig={t => void teil({ empfaenger: zahl(t) })} />
            <Feld typ="number" breite={130} wert={a.antworten == null ? '' : String(a.antworten)} platzhalter="Antworten" onFertig={t => void teil({ antworten: zahl(t) })} />
            <Feld typ="number" breite={130} wert={a.abmeldungen == null ? '' : String(a.abmeldungen)} platzhalter="Abmeldungen" onFertig={t => void teil({ abmeldungen: zahl(t) })} />
            {q !== null ? <Chip farbe={KPI_FARBE[quotenAmpel(q)]}>Abmeldequote {prozent(q)}</Chip> : <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>Quote erscheint mit Empfängern und Abmeldungen · Ziel &lt; 0,5 %</span>}
          </div>
          <div style={{ fontSize: TYP.bedien, color: C.inkLeise, marginTop: 6 }}>Wer den Abmeldelink nutzt, ist sofort abgemeldet (Werbesperre, Einwilligung widerrufen) und fällt aus dem nächsten Export. Abmeldungen nur im Versandwerkzeug sind ebenfalls Widerrufe — dann die Einwilligung in der Karteikarte der Person widerrufen.</div>
        </div>
      )}
      {a.geaendertVon && <div style={{ fontSize: 12, color: C.inkLeise, marginTop: 4 }}>Zuletzt geändert von {nameVon(a.geaendertVon)} · {datum(a.geaendert.slice(0, 10), heute)}</div>}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
        <Knopf leise aus={!a.inhalt.trim()} onClick={async () => melde((await kopieren(text)) ? 'Ausgabe kopiert — Versand im Versandwerkzeug, nicht hier.' : 'Kopieren nicht möglich.')}>Ausgabe kopieren</Knopf>
        {(brevo || nl?.entwurf || a.brevoEntwurf) && a.status !== 'versendet' && !a.brevoEntwurf?.versendetAm && (
          <Knopf leise aus={!a.inhalt.trim()} onClick={anBrevo}>{a.brevoEntwurf ? 'Entwurf in Brevo aktualisieren' : 'Als Entwurf an Brevo'}</Knopf>
        )}
        <Knopf leise onClick={schliessen}>Schließen</Knopf>
        <Knopf leise onClick={loeschen}>In den Papierkorb</Knopf>
      </div>
      {nl?.versand && a.brevoEntwurf && a.status !== 'versendet' && !a.brevoEntwurf.versendetAm && (
        <NewsletterVersand a={a} melde={melde} laden={() => api.laden(true)} />
      )}
    </div>
  );
}
