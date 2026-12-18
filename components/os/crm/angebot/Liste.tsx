'use client';

// ─── Angebots-Tool · Liste „Angebote“ (28.09.) ──────────────────────────────
// Zweite Ansicht im Bereich: alle Angebote mit Filter Status, Gesellschaft und Suche
// (Nummer, Titel, Empfänger — suchPasst). Klick öffnet Entwurf bzw. gestelltes Angebot.
// 04.10. (Kevin: „alles anpassbar“): jede Zeile am Baustein `ZeileAktionen` — Archivieren (jeder Status, `archiviertAm`, Filter
// „Archiv“, zurückholbar) und Löschen = Papierkorb (nur Entwürfe, 30 Tage, Rückgängig). Ein gestelltes Angebot ist eine
// Geschäftsunterlage: es wird nie gelöscht — die Rückfrage bietet das Archiv an. Server: /api/crm/angebot `ablage`.

import { hauch } from '@/lib/make-one/hauch';
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import type { Angebot, AngebotsStatus } from '@/lib/crm/typen';
import type { Gesellschaftskennung } from '@/lib/einheiten';
import { anzeigename } from '@/lib/make-one/crm';
import { FARBE as C, TYP, LEUCHT, ECKE } from '@/lib/make-one/design';
import { Liste as ListeRahmen, Zeile, Leer, Knopf, Chip, Punkt, feld, ZeileAktionen, useRueckgaengig, useRueckfrage, Arbeitsflaeche, FilterKnopf, FilterGruppe } from '../../ui';
import { PAPIERKORB_TAGE, papierkorbBis } from '@/lib/eintraege/sicher';
import { WEG } from '@/lib/wege';
import { manniFragen } from '../ManniFragen';
import { Pillen } from '../teile';
import type { CrmApi } from '../daten';
import { suchPasst } from '@/lib/text/such-norm';
import { KERN_EINHEITEN } from '@/lib/einheiten';
import { angeboteFiltern, angebotSummen, euroCent, ANGEBOT_STATUS_LABEL, gesellschaftLabel } from '@/lib/crm/angebote';
import { STATUS_FARBE } from './Ansicht';
import { angebotPost, type AngebotDaten } from './angebot-daten';
import { NeuerKontakt, kundeAnlegen, type NeuPerson } from './Editor';
// Vision-Stil (18.12., D2): oben die Antwort — offen · Wert · wartet auf Antwort — und ein laufender Manni-Ablauf an einem Angebot.
import { VertriebKopf, useVertriebAblauf, ABLAUF_HERVOR, GeradeDran } from '../VertriebKopf';
import { angeboteKopf } from '@/lib/crm/vertrieb-kopf';
import { localDay } from '@/lib/zeit';

type Filter = 'alle' | 'entwurf' | 'offen' | 'angenommen' | 'abgelehnt' | 'abgelaufen' | 'archiv' | 'papierkorb';
const FILTER: { id: Filter; label: string }[] = [{ id: 'alle', label: 'Alle' }, { id: 'entwurf', label: 'Entwürfe' }, { id: 'offen', label: 'Offen' }, { id: 'angenommen', label: 'Angenommen' }, { id: 'abgelehnt', label: 'Abgelehnt' }, { id: 'abgelaufen', label: 'Abgelaufen' }, { id: 'archiv', label: 'Archiv' }, { id: 'papierkorb', label: 'Papierkorb' }];
const GES: { id: Gesellschaftskennung | 'alle'; label: string }[] = [{ id: 'alle', label: 'Alle Gesellschaften' }, ...KERN_EINHEITEN.map(e => ({ id: e.id, label: e.label }))];

export function AngebotListe({ api, daten, onOeffnen, onNeu, kopf, hrefFuer }: { api: CrmApi; daten: AngebotDaten; onOeffnen: (id: string) => void; hrefFuer?: (id: string) => string; onNeu: (fuer?: { kontaktId: string; firmaId?: string }) => void;
  /** Arbeitsfläche (31.10.): Kopf-Teile der Seite — Manni/Head daneben, „+ Aktivität“ im „⋯“. */ kopf?: { neben?: ReactNode; mehr?: ReactNode } }) {
  // Neuer Kunde zum „+ Neues Angebot“ (26.10., Kevin; seit 31.10. im „⋯“ des Kopfs): wer noch nicht im System ist, wird hier angelegt — derselbe Weg wie die Kartei
  // (`kundeAnlegen`); danach „Angebot für … schreiben“ öffnet den Entwurf mit dem Kunden vorbelegt.
  const [kundeNeu, setKundeNeu] = useState(false);
  const [angelegt, setAngelegt] = useState<{ kontaktId: string; firmaId?: string; name: string } | null>(null);
  const kundeSpeichern = async (p: NeuPerson): Promise<string | null> => {
    const r = await kundeAnlegen(api, p);
    if ('fehler' in r) return r.fehler;
    setKundeNeu(false);
    setAngelegt({ kontaktId: r.kontaktId, ...(r.firmaId ? { firmaId: r.firmaId } : {}), name: [p.vorname.trim(), p.nachname.trim()].filter(Boolean).join(' ') });
    return null;
  };
  const [filter, setFilter] = useState<Filter>('alle');
  const [ges, setGes] = useState<Gesellschaftskennung | 'alle'>('alle');
  const [suche, setSuche] = useState('');
  const kontakte = api.kontakte ?? [];
  const firmen = api.crm?.stand.firmen ?? [];
  const name = (a: Angebot) => {
    const k = a.kontaktId ? kontakte.find(x => x.id === a.kontaktId) : undefined;
    const f = a.firmaId ? firmen.find(x => x.id === a.firmaId) : undefined;
    return [k ? anzeigename(k) : a.empfaenger?.name, f?.name ?? a.empfaenger?.firma].filter(Boolean).join(' · ');
  };
  // Archiv nur im Filter „Archiv“, Papierkorb (Entwürfe) nur im Filter „Papierkorb“ — sonst die laufende Liste.
  const basis = useMemo(() => (filter === 'papierkorb' ? daten.papierkorb : (daten.angebote ?? []).filter(a => (filter === 'archiv' ? !!a.archiviertAm : !a.archiviertAm))), [daten.angebote, daten.papierkorb, filter]);
  const liste = useMemo(() => angeboteFiltern(basis, { status: filter === 'alle' || filter === 'archiv' || filter === 'papierkorb' ? null : (filter as AngebotsStatus | 'offen'), gesellschaft: ges === 'alle' ? null : ges, suche }, name, (felder, frage) => suchPasst(felder, frage)),
    [basis, filter, ges, suche, kontakte, firmen]); // eslint-disable-line react-hooks/exhaustive-deps
  const alle = (daten.angebote ?? []).filter(a => !a.archiviertAm);
  const { melden, hinweis } = useRueckgaengig();
  const ablauf = useVertriebAblauf('angebote');
  const { fragen, dialog } = useRueckfrage();
  /** Archiv/Papierkorb über den Server-Weg — die Antwort ersetzt das Angebot; danach neu laden (Papierkorb wandert). */
  const ablage = async (a: Angebot, art: 'archiv' | 'papierkorb', zurueck = false): Promise<boolean> => {
    const r = await angebotPost({ aktion: 'ablage', id: a.id, art, ...(zurueck ? { zurueck: true } : {}) });
    if (!r.ok) { daten.setFehler(r.fehler ?? 'Nicht geändert.'); return false; }
    await daten.laden();
    return true;
  };
  const titel = (a: Angebot) => `${a.nummer ? `${a.nummer} · ` : ''}${a.titel || 'ohne Titel'}`;
  const archivieren = (a: Angebot) => void ablage(a, 'archiv', !!a.archiviertAm).then(ok => {
    if (ok) melden(a.archiviertAm ? `„${titel(a)}“ ist zurück` : `„${titel(a)}“ archiviert — im Filter „Archiv“ zurückholbar`, () => void ablage(a, 'archiv', !a.archiviertAm));
  });
  const loeschen = (a: Angebot) => {
    if (a.status !== 'entwurf') {
      fragen({ titel: `„${titel(a)}“ wird nicht gelöscht`, text: 'Ein gestelltes Angebot ist eine Geschäftsunterlage (Nummer, PDF in der Ablage) und bleibt erhalten. Archivieren blendet es aus der Liste aus — jederzeit zurückholbar.', wahl: a.archiviertAm ? [] : [{ label: 'Archivieren', tun: () => archivieren(a) }] });
      return;
    }
    void ablage(a, 'papierkorb').then(ok => { if (ok) melden(`Entwurf „${titel(a)}“ im Papierkorb — ${PAPIERKORB_TAGE} Tage wiederherstellbar`, () => void ablage(a, 'papierkorb', true)); });
  };
  const wiederherstellen = (a: Angebot) => void ablage(a, 'papierkorb', true).then(ok => { if (ok) melden(`Entwurf „${titel(a)}“ wiederhergestellt`, () => void ablage(a, 'papierkorb')); });
  const endgueltig = (a: Angebot & { stand: string }) => fragen({
    titel: `Entwurf „${titel(a)}“ endgültig löschen?`, text: 'Der Entwurf verschwindet ganz. Das lässt sich nicht rückgängig machen.',
    wahl: [{ label: 'Endgültig löschen', ton: 'gefahr', tun: async () => { const r = await angebotPost({ aktion: 'loeschen', id: a.id, stand: a.stand }); if (!r.ok) daten.setFehler(r.fehler ?? 'Nicht gelöscht.'); await daten.laden(); } }],
  });
  const offen = alle.filter(a => a.status === 'gestellt');
  const offenWert = offen.reduce((s, a) => s + angebotSummen(a, { kleinunternehmer: !!a.absender?.kleinunternehmer }).gesamt.netto, 0);

  // ── Arbeitsfläche (31.10., DESIGN_STANDARD.md › Arbeitsfläche) ───────────────────────────────────────────────────────────────────────────────
  // Kopf in EINER Zeile (Angebote · offen/Wert/Entwürfe · ⋯ · „+ Neues Angebot“; „+ Neuer Kunde“ im „⋯“), Suche + „Filter ▾“ (Status, Gesellschaft) in
  // EINER Zeile statt zwei abgeschnittener Pillenreihen; die Liste rollt für sich. Ein Angebot öffnet weiter als eigene Seite (Editor bzw. Ansicht).
  const gesListe = daten.nurEntwuerfe ? GES.filter(g => g.id === 'alle' || daten.gesellschaften.some(x => x.id === g.id)) : GES;
  const filterZahl = (filter !== 'alle' ? 1 : 0) + (ges !== 'alle' ? 1 : 0);
  const filterWeg = () => { setFilter('alle'); setGes('alle'); };
  const chipWeg = (text: string, weg: () => void) => <button type="button" className="af-chip-weg fassbar" onClick={weg} title="Filter aufheben">{text} <span aria-hidden>✕</span></button>;
  const entwuerfe = alle.filter(a => a.status === 'entwurf').length;
  const leiste = (
    <>
      <input value={suche} onChange={e => setSuche(e.target.value)} placeholder="Suchen — Nummer, Titel, Empfänger" aria-label="Angebote durchsuchen" type="search" className="af-suche" style={{ ...feld, padding: '9px 13px', fontSize: TYP.bedien, minHeight: 40 }} />
      <FilterKnopf aktiv={filterZahl} onZuruecksetzen={filterWeg}>
        <FilterGruppe titel="Status"><Pillen liste={FILTER} aktiv={filter} onWahl={setFilter} /></FilterGruppe>
        {/* B17 (14.10.): Konto „nur Business“ — nur die Gesellschaften, die der Server liefert (nie die Privat-Einheit). */}
        <FilterGruppe titel="Gesellschaft"><Pillen liste={gesListe} aktiv={ges} onWahl={setGes} /></FilterGruppe>
      </FilterKnopf>
      {filter !== 'alle' && chipWeg(FILTER.find(x => x.id === filter)?.label ?? 'Status', () => setFilter('alle'))}
      {ges !== 'alle' && chipWeg(GES.find(x => x.id === ges)?.label ?? 'Gesellschaft', () => setGes('alle'))}
    </>
  );
  const hinweise = (kundeNeu || angelegt) ? (
    <>
      {kundeNeu && <NeuerKontakt start={{ vorname: '', nachname: '', email: '', firma: '' }} onAnlegen={kundeSpeichern} onAbbruch={() => setKundeNeu(false)} />}
      {angelegt && (
        <div role="status" style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', padding: 12, borderRadius: ECKE.eingabe, background: hauch(.03), fontSize: TYP.bedien }}>
          <span>{angelegt.name || 'Kunde'} ist angelegt.</span>
          <Knopf farbe={LEUCHT.gut} onClick={() => onNeu({ kontaktId: angelegt.kontaktId, ...(angelegt.firmaId ? { firmaId: angelegt.firmaId } : {}) })}>Angebot für {angelegt.name || 'den Kunden'} schreiben</Knopf>
          <Knopf leise onClick={() => setAngelegt(null)}>Fertig</Knopf>
        </div>
      )}
    </>
  ) : undefined;

  return (
    <>
      <Arbeitsflaeche titel="Angebote" label="Angebote" breite={1200}
        zaehler={<span>{offen.length ? <><b style={{ color: C.ink, fontWeight: 600 }}>{`${offen.length} offen`}</b> · {euroCent(offenWert)} netto</> : 'Kein offenes Angebot'}{entwuerfe ? ` · ${entwuerfe} Entwürfe` : ''}</span>}
        neben={kopf?.neben}
        mehr={<>
          {kopf?.mehr}
          <Knopf leise onClick={() => { setAngelegt(null); setKundeNeu(x => !x); }}>+ Neuer Kunde</Knopf>
        </>}
        haupt={<Knopf haupt farbe={LEUCHT.gut} onClick={() => onNeu()}>+ Neues Angebot</Knopf>}
        leiste={leiste} hinweise={hinweise}
        liste={<div style={{ paddingTop: 8, display: 'grid', gap: 12 }}>
          {daten.angebote !== null && <VertriebKopf i={0} ablauf={ablauf} daten={angeboteKopf(alle, api.crm?.heute ?? localDay())} />}
          <div>
          {daten.angebote === null ? <Leer>lädt …</Leer> : !liste.length ? <Leer>{filter === 'archiv' ? 'Das Archiv ist leer. Archivierte Angebote sind aus der Liste ausgeblendet und bleiben an Deals und in der Ablage lesbar.' : filter === 'papierkorb' ? `Der Papierkorb ist leer. Gelöschte Entwürfe liegen hier ${PAPIERKORB_TAGE} Tage, bevor sie endgültig gehen.` : alle.length ? 'Kein Angebot passt zum Filter.' : 'Noch kein Angebot — „+ Neues Angebot“.'}</Leer> : (
            <ListeRahmen>
              {liste.map(a => {
                const s = angebotSummen(a, { kleinunternehmer: !!a.absender?.kleinunternehmer });
                if (filter === 'papierkorb') return (
                  <Zeile key={a.id} links={<Punkt farbe={C.inkLeise} />} titel={titel(a)} umbrechen
                    unter={`${name(a) || 'ohne Empfänger'} · gelöscht ${a.geloeschtAm ? `${a.geloeschtAm.slice(8, 10)}.${a.geloeschtAm.slice(5, 7)}.` : ''} · endgültig ab ${a.geloeschtAm ? papierkorbBis(a.geloeschtAm).split('-').reverse().join('.') : '—'}`}
                    rechts={<span style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}><Knopf leise onClick={() => wiederherstellen(a)}>Wiederherstellen</Knopf><Knopf leise farbe={LEUCHT.kritisch} onClick={() => endgueltig(a as Angebot & { stand: string })}>Endgültig löschen</Knopf></span>} />
                );
                const zeile = (
                  <Zeile onClick={() => onOeffnen(a.id)} links={<Punkt farbe={STATUS_FARBE[a.status]} />}
                    titel={<>{a.nummer ? `${a.nummer} · ` : ''}{a.titel || 'ohne Titel'}{ablauf?.kennung === a.id && <> <GeradeDran /></>}</>}
                    unter={[name(a) || 'ohne Empfänger', gesellschaftLabel(a.gesellschaft), a.gestelltAm ? `gestellt ${a.gestelltAm.slice(8, 10)}.${a.gestelltAm.slice(5, 7)}.` : `geändert ${a.geaendert.slice(8, 10)}.${a.geaendert.slice(5, 7)}.`, `${euroCent(s.gesamt.netto)} netto`].join(' · ')}
                    rechts={<Chip farbe={STATUS_FARBE[a.status]}>{ANGEBOT_STATUS_LABEL[a.status]}</Chip>} />
                );
                // Rolle „nur Business“ (13.10.): gestellte Angebote nur lesen — kein Archiv, kein Löschen (Server: 403).
                if (daten.nurEntwuerfe && a.status !== 'entwurf') return <Fragment key={a.id}>{zeile}</Fragment>;
                // Den Datensatz, den Manni gerade zeigt, rahmt ein ruhiger Akzent (nur dann eine Hülle — die Liste bleibt sonst bit-gleich).
                const za = (
                  <ZeileAktionen key={a.id} titel={titel(a)} archiviert={!!a.archiviertAm} onArchivieren={() => archivieren(a)} onLoeschen={() => loeschen(a)}
                    loeschenFragt={a.status !== 'entwurf'} href={hrefFuer ? hrefFuer(a.id) : WEG.angebot({ angebotId: a.id })} onOeffnen={() => onOeffnen(a.id)} mehr={[{ id: 'zoe', label: 'Mit Manni besprechen', hinweis: 'Manni öffnet mit diesem Bezug', tun: () => manniFragen({ art: 'angebot', id: a.id }) }]}>
                  {zeile}
                  </ZeileAktionen>
                );
                return ablauf?.kennung === a.id ? <div key={a.id} className={ABLAUF_HERVOR}>{za}</div> : za;
              })}
            </ListeRahmen>
          )}
          </div>
        </div>} />
      {dialog}
      {hinweis}
    </>
  );
}
