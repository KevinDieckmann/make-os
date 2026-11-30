'use client';

// ─── Paar-Funktionen „Stufe 1“ in „Wir zwei“ (27.11.) ──────────────────────────────────────────────────────────────────────
// Bericht „Erfolgreiche Paarbeziehungen und Paar-Apps“: sorgen, dass Wertschätzung, Unterstützung und Neugier ANKOMMEN — nicht messen.
// Keine Serien, keine Punkte, kein Zähler „wer mehr“. Regeln rein in lib/familie/paar.ts, Schreibweg mit Stand in paar-schreiben.ts.
// Jede Karte kennt ihren Schalter (Rahmen › Paar-Funktionen); ausgeschaltet zeigt sie nichts.

import { useEffect, useMemo, useState } from 'react';
import { WEG } from '@/lib/wege';
import { istMaki } from '@/lib/make-one/assistent';
import { FARBE as C, TYP } from '@/lib/make-one/design';
import { Karte, Ueberschrift, Chip, Knopf, Leer, Liste, Zeile, Segmentbalken, Schalter, Hinweis, feld, LEUCHT } from '../ui';
import { PAAR_FUNKTIONEN, paarAn, guteOffen, NACHFRAGEN, neuesListe, stressRueckfragen, stressBeiAnderen, WUNSCH_TEXT, BELASTUNG_TEXT, FAIRNESS_TEXT, wertschaetzungenNeu } from '@/lib/familie/paar';
import { frageNachId } from '@/lib/familie/paar-fragen';
import type { TagesAntwort, GuteNachricht, StressCheck, FairnessEinschaetzung, DateIdee, PaarFunktion, Wertschaetzung } from '@/lib/familie/typen';
import { type FamilieApi, type MitStand, neueId, datumLang, WOCHENTAGE } from './daten';
import { Eingabe, Textfeld, Wahl, Klein, Reihe, Mehr } from './teile';
import { useGespraeche } from './gespraeche-daten';
import { ANSTOESSE, type Anstoss, type Reaktion } from '@/lib/familie/gespraeche';
import { ebeneName } from '@/lib/familie/tiefe';

const ROSA = LEUCHT.beziehung;
const Etikett = ({ children }: { children: string }) => <div style={{ fontSize: TYP.mikro, letterSpacing: '.1em', textTransform: 'uppercase', color: C.inkLeise, fontWeight: 600 }}>{children}</div>;
const an = (api: FamilieApi, f: PaarFunktion) => paarAn(api.d?.familie.einstellungen.paar, f);
const AUS_TEXT = 'Ausgeschaltet — unter Rahmen › Paar-Funktionen wieder einschalten.';

/** Leerzustand für eine ausgeschaltete Funktion (die Kachel bleibt auffindbar, mit Weg zum Schalter). */
function Aus({ titel }: { titel: string }) {
  return <Karte><Ueberschrift farbe={ROSA}>{titel}</Ueberschrift><Leer aktion={<Knopf leise href={`${WEG.familie('rahmen').split('#')[0]}#kachel-paar`}>Einschalten</Knopf>}>{AUS_TEXT}</Leer></Karte>;
}

// ── 1. Tagesfrage mit Reveal + Antwort-Schritt (29.11., Etappe B) ──
/**
 * Antwort-Schritt (Bericht „Paar App Gespräche …“, Rang 1): unter einer aufgedeckten Antwort bzw. guten Nachricht drei Anstöße → eine kurze
 * Antwort, die die erste Person sieht. Kein Like, kein Zähler, nichts über „nicht reagiert“. Der Server prüft „erst nach dir“.
 */
export function AntwortSchritt({ bezug, eigene, nachSenden }: { bezug: { art: 'tagesfrage' | 'gute'; id: string }; eigene?: Reaktion; nachSenden?: () => void }) {
  const g = useGespraeche();
  const [wahl, setWahl] = useState<Anstoss | null>(null);
  const [text, setText] = useState('');
  if (eigene) return <Klein>Du: {eigene.text}</Klein>;
  const a = ANSTOESSE.find(x => x.id === wahl);
  const senden = async () => {
    if (!wahl || !text.trim()) return;
    if (await g.tue({ aktion: 'reaktion', id: neueId('re'), bezug, anstoss: wahl, text: text.trim() })) { setText(''); setWahl(null); nachSenden?.(); }
  };
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <Wahl liste={ANSTOESSE.map(x => ({ id: x.id, label: x.titel }))} aktiv={wahl} onWahl={setWahl} farbe={ROSA} />
      {a && (
        <form onSubmit={e => { e.preventDefault(); void senden(); }} style={{ display: 'grid', gap: 6 }}>
          <input value={text} onChange={e => setText(e.target.value)} placeholder={a.platzhalter} aria-label={a.titel} maxLength={500} style={feld} />
          <Reihe><Knopf typ="submit" farbe={ROSA} aus={!text.trim()}>Senden</Knopf></Reihe>
        </form>
      )}
      {g.fehler && <Hinweis art="kritisch">{g.fehler}</Hinweis>}
    </div>
  );
}

/** Antworten auf MEINE Antwort (sieht nur die erste Person) — beim Anzeigen still als gesehen markiert, ohne Anzeige beim anderen. */
function AntwortenAufMich({ liste }: { liste: Reaktion[] }) {
  const g = useGespraeche();
  const offen = liste.filter(r => !r.gesehenAm).map(r => r.id).join(',');
  useEffect(() => { for (const id of offen ? offen.split(',') : []) void g.tue({ aktion: 'reaktion-gesehen', id }); }, [offen]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!liste.length) return null;
  return <>{liste.map(r => <Klein key={r.id} farbe={C.inkDim}><b>{g.name(r.von)}</b> · {ANSTOESSE.find(x => x.id === r.anstoss)?.titel}: {r.text}</Klein>)}</>;
}

export function Tagesfrage({ api }: { api: FamilieApi }) {
  const d = api.d!;
  const g = useGespraeche();
  // Seit 29.11. kommt die Frage aus /api/familie/gespraeche (Rotation nach Tiefe, Tageswahl, Stressmodus); ältere Antwort als Rückfall.
  const frage = g.d?.frage ?? d.paar?.frage;
  if (!an(api, 'tagesfrage')) return <Aus titel="Tagesfrage" />;
  if (!frage) return null;
  const heute = (d.familie.tagesfragen ?? []) as MitStand<TagesAntwort>[];
  const meine = heute.find(a => a.datum === d.heute && a.von === d.person);
  const deren = heute.filter(a => a.datum === d.heute && a.von !== d.person);
  const frueher = heute.filter(a => a.datum < d.heute && !a.verborgen).sort((a, b) => b.datum.localeCompare(a.datum));
  const tage = Array.from(new Set(frueher.map(a => a.datum))).slice(0, 7);
  const reaktionen = g.d?.gespraeche.reaktionen ?? [];
  const meineReaktion = (id: string) => reaktionen.find(r => r.von === d.person && r.bezug.art === 'tagesfrage' && r.bezug.id === id);
  const aufMich = (id: string) => reaktionen.filter(r => r.an === d.person && r.bezug.art === 'tagesfrage' && r.bezug.id === id);
  const lage = g.d?.frage;
  const wechselbar = !!lage && !lage.beantwortet && !meine;
  const tiefer = lage && lage.tiefe < (g.d?.ebene4Offen ? 4 : 3) ? lage.tiefe + 1 : null;
  const partner = d.mitglieder.find(m => m.person !== d.person)?.person ?? null;
  const dankZugestellt = !!meine && d.familie.wertschaetzungen.some(w => w.von === d.person && w.datum === d.heute && w.text === meine.antwort);
  return (
    <Karte>
      <Ueberschrift farbe={ROSA} rechts={lage ? <Chip farbe={ROSA}>{ebeneName(lage.tiefe)}</Chip> : undefined}>Tagesfrage</Ueberschrift>
      <div style={{ fontSize: TYP.body, lineHeight: 1.45, marginBottom: 6 }}>{frage.text}</div>
      {lage?.hinweis && <div style={{ marginBottom: 8 }}><Klein>{lage.hinweis}</Klein></div>}
      {wechselbar && lage && (
        <div style={{ marginBottom: 10 }}>
          <Reihe>
            <Knopf leise onClick={async () => { await g.tue({ aktion: 'frage-weiter', statt: lage.id }); }}>Andere Frage</Knopf>
            {tiefer && <Knopf leise onClick={async () => { await g.tue({ aktion: 'frage-tiefe', statt: lage.id, tiefe: tiefer }); }}>Etwas tiefer</Knopf>}
            {lage.tiefe > 1 && <Knopf leise onClick={async () => { await g.tue({ aktion: 'frage-tiefe', statt: lage.id, tiefe: lage.tiefe - 1 }); }}>Leichter</Knopf>}
          </Reihe>
        </div>
      )}
      <Eingabe wert={meine?.antwort ?? ''} label="Deine Antwort" platzhalter="Zwei, drei Sätze reichen" knopf={meine ? 'Ändern' : 'Antworten'}
        onFertig={antwort => { if (antwort.trim()) void api.paar('tagesfragen', meine ? 'teil' : 'upsert', meine ? { id: meine.id, antwort } : { id: neueId('tf'), frageId: frage.id, datum: d.heute, antwort }); }} />
      {meine && <div style={{ marginTop: 8, display: 'grid', gap: 4 }}><AntwortenAufMich liste={aufMich(meine.id)} /></div>}
      {meine && lage?.art === 'dank' && partner && !dankZugestellt && (
        <div style={{ marginTop: 8 }}><Knopf leise farbe={ROSA} onClick={() => api.setze('wertschaetzungen', { id: neueId('w'), an: partner, text: meine.antwort, datum: d.heute })}>Als Dank zustellen</Knopf></div>
      )}
      <div style={{ marginTop: 10, display: 'grid', gap: 8 }}>
        {deren.map(a => (a.verborgen
          ? <Klein key={a.id}>{api.name(a.von)} hat schon geantwortet — du siehst es nach deiner Antwort.</Klein>
          : (
            <div key={a.id} style={{ display: 'grid', gap: 6 }}>
              <Klein><b style={{ color: C.inkDim }}>{api.name(a.von)}:</b> {a.antwort}</Klein>
              {meine && <AntwortSchritt bezug={{ art: 'tagesfrage', id: a.id }} eigene={meineReaktion(a.id)} />}
            </div>
          )))}
        {!deren.length && meine && <Klein>Die Antwort deines Gegenübers erscheint hier, sobald sie da ist.</Klein>}
      </div>
      {tage.length > 0 && (
        <Mehr titel="Frühere Fragen">
          <div style={{ display: 'grid', gap: 10 }}>
            {tage.map(t => {
              const l = frueher.filter(a => a.datum === t);
              return (
                <div key={t} style={{ display: 'grid', gap: 4 }}>
                  <Klein farbe={C.inkDim}>{datumLang(t)} · {frageNachId(l[0].frageId)?.text ?? 'Frage aus einem früheren Katalog'}</Klein>
                  {l.map(a => <Klein key={a.id}><b style={{ color: C.inkDim }}>{api.name(a.von)}:</b> {a.antwort}</Klein>)}
                </div>
              );
            })}
          </div>
        </Mehr>
      )}
    </Karte>
  );
}

// ── 2. Wertschätzung, die ankommt — seit 29.11. „Dank, der ankommt“ (Park et al. 2020: Verstehen statt Opfer betonen) ──
export const DANK_VORLAGE = 'Du hast verstanden, was ich brauchte, als ';
export function WertschaetzungTeil({ api, partner }: { api: FamilieApi; partner: string | null }) {
  const d = api.d!;
  const [was, setWas] = useState('');
  const [warum, setWarum] = useState('');
  const liste = d.familie.wertschaetzungen;
  const meine = liste.filter(w => w.von === d.person && w.datum === d.heute);
  const neu = wertschaetzungenNeu(liste, d.person);
  const fuerMich = liste.filter(w => w.an === d.person && w.von !== d.person && !w.archiviertAm).sort((a, b) => b.am.localeCompare(a.am));
  const senden = () => {
    if (!was.trim() || !partner) return;
    void api.setze('wertschaetzungen', { id: neueId('w'), an: partner, text: was.trim(), ...(warum.trim() ? { warum: warum.trim() } : {}), datum: d.heute });
    setWas(''); setWarum('');
  };
  return (
    <div style={{ marginTop: 16, display: 'grid', gap: 8 }}>
      <Etikett>Dank, der ankommt</Etikett>
      {d.paar?.erinnern && !meine.length && <Klein farbe={ROSA}>Ein Satz für heute?</Klein>}
      {!partner && <Klein>Sobald eine zweite Person im Haushalt ist, kommt die Wertschätzung bei ihr an.</Klein>}
      <form onSubmit={e => { e.preventDefault(); senden(); }} style={{ display: 'grid', gap: 8 }}>
        <input value={was} onChange={e => setWas(e.target.value)} placeholder="Du hast verstanden, was ich brauchte, als …" aria-label="Was du getan hast" maxLength={2000} style={feld} />
        <input value={warum} onChange={e => setWarum(e.target.value)} placeholder="… und das hat mir gutgetan, weil …" aria-label="Warum es mir wichtig war" maxLength={500} style={feld} />
        <Reihe>
          <Knopf typ="submit" farbe={ROSA} aus={!was.trim() || !partner}>Zustellen</Knopf>
          {!was && <Knopf leise onClick={() => setWas(DANK_VORLAGE)}>Satzanfang nehmen</Knopf>}
        </Reihe>
        <Klein>Ein Dank wirkt stärker, wenn er sagt, dass der andere verstanden hat, was du brauchtest — nicht, was es ihn gekostet hat.</Klein>
      </form>
      {meine.map(w => <Klein key={w.id}>Du: {w.text}{w.warum ? ` — ${w.warum}` : ''} · {w.gesehenAm ? 'gesehen' : 'zugestellt'}</Klein>)}
      {neu.map(w => (
        <Zeile key={w.id} umbrechen titel={<span style={{ whiteSpace: 'normal' }}>{w.text}{w.warum ? ` — ${w.warum}` : ''}</span>} unter={`von ${api.name(w.von)} · ${datumLang(w.datum, d.heute)}`}
          rechts={<Knopf leise onClick={() => api.setze('wertschaetzungen', { ...w, gesehenAm: true as unknown as string })}>Gesehen</Knopf>} />
      ))}
      {fuerMich.length > 0 && (
        <Mehr titel="Zum Nachlesen">
          <Liste>{fuerMich.slice(0, 60).map((w: Wertschaetzung) => <Zeile key={w.id} umbrechen titel={<span style={{ whiteSpace: 'normal' }}>{w.text}{w.warum ? ` — ${w.warum}` : ''}</span>} unter={`${api.name(w.von)} · ${datumLang(w.datum)}`} />)}</Liste>
        </Mehr>
      )}
    </div>
  );
}

// ── 3. Gute-Nachrichten-Strom ──
export function GuteNachrichten({ api }: { api: FamilieApi }) {
  const d = api.d!;
  const g = useGespraeche();
  const reaktionen = g.d?.gespraeche.reaktionen ?? [];
  if (!an(api, 'gute-nachrichten')) return <Aus titel="Gute Nachrichten" />;
  const l = ((d.familie.guteNachrichten ?? []) as MitStand<GuteNachricht>[]).filter(g => !g.archiviertAm).sort((a, b) => b.am.localeCompare(a.am));
  const offen = guteOffen(l, d.person, d.heute);
  const teilen = (text: string) => { if (text.trim()) void api.paar('guteNachrichten', 'upsert', { id: neueId('gn'), text: text.trim() }); };
  return (
    <Karte>
      <Ueberschrift farbe={ROSA}>Gute Nachrichten</Ueberschrift>
      <Eingabe leeren label="Was ist dir gut gelungen?" platzhalter="Teilen — auch Kleines zählt" onFertig={teilen} />
      {((d.paar?.teilen ?? []).length > 0 || (g.d?.angebote ?? []).length > 0) && (
        <div style={{ marginTop: 10, display: 'grid', gap: 6 }}>
          <Klein>Nur für dich: Das hast du in den letzten Tagen geschafft — magst du etwas davon teilen? Nichts geht von selbst raus.</Klein>
          <Reihe>
            {(d.paar?.teilen ?? []).map(t => <Knopf key={t.id} leise onClick={() => teilen(`Erledigt: ${t.titel}`)}>„{t.titel}“ teilen</Knopf>)}
            {(g.d?.angebote ?? []).map(t => <Knopf key={t.id} leise onClick={async () => { teilen(t.text); await g.neuLaden(); }}>„{t.titel}“ teilen</Knopf>)}
          </Reihe>
        </div>
      )}
      {offen.length > 0 && (
        <div style={{ marginTop: 12, display: 'grid', gap: 6 }}>
          <Etikett>Frag nach</Etikett>
          {offen.map(n => (
            <div key={n.id} style={{ display: 'grid', gap: 6 }}>
              <Zeile umbrechen titel={<span style={{ whiteSpace: 'normal' }}>{n.text}</span>} unter={`${api.name(n.von)} · ${NACHFRAGEN.join(' · ')}`} />
              {/* Aktiv-konstruktiv (Gable 2004): eine echte Nachfrage statt „schön“ — die Antwort sieht, wer die Nachricht teilte. */}
              <AntwortSchritt bezug={{ art: 'gute', id: n.id }} eigene={reaktionen.find(r => r.von === d.person && r.bezug.art === 'gute' && r.bezug.id === n.id)}
                nachSenden={() => void api.paar('guteNachrichten', 'teil', { id: n.id, nachgefragt: true })} />
            </div>
          ))}
        </div>
      )}
      <Liste>
        {l.filter(n => !offen.includes(n)).slice(0, 8).map(n => (
          <div key={n.id}>
            <Zeile umbrechen titel={<span style={{ whiteSpace: 'normal' }}>{n.text}</span>}
              unter={`${api.name(n.von)} · ${datumLang(n.datum, d.heute)}${n.nachgefragtAm ? ` · ${api.name(n.nachgefragtVon)} hat nachgefragt` : ''}`} />
            {n.von === d.person && <div style={{ padding: '0 0 8px', display: 'grid', gap: 4 }}><AntwortenAufMich liste={reaktionen.filter(r => r.an === d.person && r.bezug.art === 'gute' && r.bezug.id === n.id)} /></div>}
          </div>
        ))}
      </Liste>
      {!l.length && <Leer>Noch nichts geteilt. Schreib oben, was dir heute gelungen ist — dein Gegenüber fragt dann nach.</Leer>}
    </Karte>
  );
}

// ── 4. Neues zu zweit ──
interface Frei { start: string; tag: string }
export function NeuesZuZweit({ api }: { api: FamilieApi }) {
  const d = api.d!;
  const f = d.familie;
  const [wahl, setWahl] = useState<DateIdee | null>(null);
  const [frei, setFrei] = useState<Frei[] | null>(null);
  const [freiFehler, setFreiFehler] = useState('');
  const liste = useMemo(() => neuesListe(f.ideen, f.dates), [f.ideen, f.dates]);
  const vorschlag = wahl ?? d.paar?.neues ?? null;
  const personen = d.mitglieder.map(m => m.person).join(',');
  useEffect(() => {
    if (!an(api, 'neues') || !vorschlag) return;
    let lebt = true;
    fetch(`/api/kalender/frei?personen=${encodeURIComponent(personen)}&dauer=120&tage=14&zeit=freizeit`, { cache: 'no-store' })
      .then(r => r.json()).then(j => { if (!lebt) return; if (j.ok) { setFrei((j.vorschlaege ?? []).slice(0, 3)); setFreiFehler(''); } else { setFrei([]); setFreiFehler('Freie Zeiten gibt es, sobald der Kalender verbunden ist.'); } })
      .catch(() => { if (lebt) { setFrei([]); setFreiFehler('Freie Zeiten gerade nicht erreichbar.'); } });
    return () => { lebt = false; };
  }, [personen, vorschlag?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!an(api, 'neues')) return <Aus titel="Neues zu zweit" />;
  const zufall = () => { if (liste.length) setWahl(liste[Math.floor(Math.random() * liste.length)]); };
  const planen = (i: DateIdee, tag: string) => void api.setze('dates', { id: neueId('d'), titel: i.titel, ideeId: i.id, datum: tag, planer: d.person, status: 'geplant', neuesErlebnis: true, nachklang: [] });
  return (
    <Karte>
      <Ueberschrift farbe={ROSA} rechts={liste.length > 1 ? <Knopf leise onClick={zufall}>Zufall</Knopf> : undefined}>Neues zu zweit</Ueberschrift>
      {vorschlag ? (
        <div style={{ display: 'grid', gap: 8 }}>
          <Etikett>{wahl ? 'Gezogen' : 'Vorschlag der Woche'}</Etikett>
          <div style={{ fontSize: 17, fontWeight: 600 }}>{vorschlag.titel}</div>
          {frei === null ? <Klein>Suche freie Zeit für euch beide …</Klein> : frei.length ? (
            <Reihe>{frei.map(z => <Knopf key={z.start} leise onClick={() => planen(vorschlag, z.tag)}>{datumLang(z.tag, d.heute)} · {z.start.slice(11, 16)}</Knopf>)}</Reihe>
          ) : <Klein>{freiFehler || 'In den nächsten zwei Wochen ist kein gemeinsamer Abend frei.'}</Klein>}
          <Reihe><Knopf farbe={ROSA} onClick={() => planen(vorschlag, d.heute)}>Als Date planen</Knopf></Reihe>
          <Klein>Erst dein Klick legt das Date an — Uhrzeit und Kalender machst du unter „Zeit zu zweit“.</Klein>
        </div>
      ) : <Leer>Eure Wunschliste ist leer. Schreibt unten auf, was ihr zum ersten Mal zusammen machen wollt.</Leer>}
      <Mehr titel={`Wunschliste (${liste.length})`}>
        <Liste>{liste.map(i => <Zeile key={i.id} titel={<span style={{ whiteSpace: 'normal' }}>{i.titel}</span>} rechts={<Knopf leise onClick={() => setWahl(i)}>Nehmen</Knopf>} />)}</Liste>
        <div style={{ marginTop: 10 }}><Eingabe leeren platzhalter="Etwas, das wir noch nie gemacht haben" onFertig={titel => api.setze('ideen', { id: neueId('di'), titel, tags: [], aufwand: 1, kosten: 1, dauer: 'abend', neu: true })} /></div>
      </Mehr>
    </Karte>
  );
}

// ── 5. Date-Slot, Rituale, handyfrei ──
export function DateSlotRituale({ api }: { api: FamilieApi }) {
  const d = api.d!;
  const f = d.familie;
  if (!an(api, 'date-slot')) return <Aus titel="Date-Slot & Rituale" />;
  const slot = f.einstellungen.paar?.dateSlot ?? null;
  const geplant = new Set(f.dates.filter(x => x.status !== 'abgesagt').map(x => x.datum));
  const rituale = f.rituale.filter(r => r.ebene === 'paar' && r.rhythmus !== 'taeglich' && !r.archiviertAm);
  const hf = d.paar?.handyfrei;
  return (
    <Karte>
      <Ueberschrift farbe={ROSA}>Date-Slot & Rituale</Ueberschrift>
      {slot ? (
        <div style={{ display: 'grid', gap: 6 }}>
          <Klein>{slot.proMonat === 2 ? 'Erster und dritter' : 'Erster'} {WOCHENTAGE[slot.wochentag]} im Monat · {slot.uhrzeit}</Klein>
          <Liste>
            {(d.paar?.slots ?? []).map(t => (
              <Zeile key={t} titel={datumLang(t, d.heute)} rechts={geplant.has(t) ? <Chip farbe={LEUCHT.gut}>geplant</Chip>
                : <Knopf leise onClick={() => api.setze('dates', { id: neueId('d'), titel: 'Unser Date', ideeId: null, datum: t, planer: d.person, status: 'geplant', neuesErlebnis: false, nachklang: [] })}>Planen</Knopf>} />
            ))}
          </Liste>
        </div>
      ) : <Leer aktion={<Knopf leise href={`${WEG.familie('rahmen').split('#')[0]}#kachel-paar`}>Slot festlegen</Knopf>}>Noch kein fester Date-Rhythmus. Ein- oder zweimal im Monat reicht.</Leer>}
      {hf?.fenster && <div style={{ marginTop: 10 }}><Klein farbe={hf.jetzt ? ROSA : undefined}>Handyfrei {hf.fenster.von}–{hf.fenster.bis}{hf.jetzt ? ' — jetzt' : ''}</Klein></div>}
      <div style={{ marginTop: 14, display: 'grid', gap: 6 }}>
        <Etikett>Unsere Rituale</Etikett>
        <Liste>{rituale.map(r => <Zeile key={r.id} titel={<span style={{ whiteSpace: 'normal' }}>{r.titel}</span>} unter={r.rhythmus === 'woechentlich' ? 'jede Woche' : r.rhythmus === 'monatlich' ? 'jeden Monat' : 'jedes Jahr'} />)}</Liste>
        <Eingabe leeren platzhalter="Neues Ritual (z. B. Sonntagsfrühstück)" onFertig={titel => api.setze('rituale', { id: neueId('ri'), titel, ebene: 'paar', rhythmus: 'woechentlich' })} />
        {!istMaki() && <Klein>Der Pflege-Rhythmus zählt nur Dates, die stattgefunden haben.</Klein>}
      </div>
    </Karte>
  );
}

// ── 6. Stress-Check ──
export function StressCheckKarte({ api }: { api: FamilieApi }) {
  const d = api.d!;
  const [belastung, setBelastung] = useState<'1' | '2' | '3' | null>(null);
  const [wunsch, setWunsch] = useState<StressCheck['wunsch'] | null>(null);
  const [teilen, setTeilen] = useState(true);
  if (!an(api, 'stress')) return <Aus titel="Stress-Check" />;
  const l = (d.familie.stresschecks ?? []) as MitStand<StressCheck>[];
  const heute = l.find(s => s.von === d.person && s.datum === d.heute);
  const rueck = stressRueckfragen(l, d.person, d.heute);
  const andere = stressBeiAnderen(l, d.person, d.heute);
  const speichern = () => {
    if (!belastung || !wunsch) return;
    void api.paar('stresschecks', 'upsert', { id: neueId('sc'), belastung: Number(belastung), wunsch, sichtbarkeit: teilen ? 'paar' : 'nur-ich' });
    setBelastung(null); setWunsch(null);
  };
  return (
    <Karte>
      <Ueberschrift farbe={ROSA}>Stress-Check</Ueberschrift>
      {andere.map(s => <Hinweis key={s.id} art="info" titel={`${api.name(s.von)}: ${BELASTUNG_TEXT[s.belastung]}`}>Wünscht sich: {WUNSCH_TEXT[s.wunsch]}.</Hinweis>)}
      {rueck.map(s => (
        <div key={s.id} style={{ display: 'grid', gap: 6, marginTop: 8 }}>
          <Klein>{datumLang(s.datum)}: Hast du dich unterstützt gefühlt?</Klein>
          <Wahl liste={[{ id: 'ja', label: 'Ja' }, { id: 'teils', label: 'Teils' }, { id: 'nein', label: 'Nein' }]} aktiv={null} farbe={ROSA} onWahl={r => void api.paar('stresschecks', 'teil', { id: s.id, rueckmeldung: r })} />
        </div>
      ))}
      {heute ? <Klein>Heute: {BELASTUNG_TEXT[heute.belastung]} · {WUNSCH_TEXT[heute.wunsch]}{heute.sichtbarkeit === 'nur-ich' ? ' · nur für dich' : ''}</Klein> : (
        <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
          <Etikett>Wie viel ist gerade los?</Etikett>
          <Wahl liste={[{ id: '1', label: 'Etwas' }, { id: '2', label: 'Ziemlich viel' }, { id: '3', label: 'Sehr viel' }]} aktiv={belastung} onWahl={setBelastung} farbe={ROSA} />
          <Etikett>Was tut dir gut?</Etikett>
          <Wahl liste={[{ id: 'zuhoeren', label: 'Zuhören' }, { id: 'helfen', label: 'Helfen' }, { id: 'raum', label: 'Raum lassen' }]} aktiv={wunsch} onWahl={setWunsch} farbe={ROSA} />
          <Schalter erklaerung="familie.paar.stress" an={teilen} onChange={setTeilen} farbe={ROSA}>Mit meinem Gegenüber teilen</Schalter>
          <Reihe><Knopf farbe={ROSA} aus={!belastung || !wunsch} onClick={speichern}>Festhalten</Knopf></Reihe>
        </div>
      )}
      <Klein>Ohne Gesundheitswerte, nichts an die KI.</Klein>
    </Karte>
  );
}

// ── 7. Wer trägt was ──
export function WerTraegtWas({ api }: { api: FamilieApi }) {
  const d = api.d!;
  if (!an(api, 'fairness')) return <Aus titel="Wer trägt was" />;
  const fb = d.paar?.fairness;
  if (!fb) return null;
  const l = (d.familie.fairness ?? []) as MitStand<FairnessEinschaetzung>[];
  const meine = l.find(x => x.von === d.person && x.monat === fb.monat);
  const deren = l.filter(x => x.von !== d.person && x.monat === fb.monat);
  const gesamt = Math.max(1, fb.bild.gesamt);
  return (
    <Karte>
      <Ueberschrift farbe={ROSA}>Wer trägt was</Ueberschrift>
      {fb.bild.gesamt ? (
        <div style={{ display: 'grid', gap: 8 }}>
          {fb.bild.personen.map(p => <Segmentbalken key={p.person} anteil={p.karten / gesamt} farbe={ROSA} label={`${api.name(p.person)} · ${p.karten === 1 ? '1 Aufgabe' : `${p.karten} Aufgaben`}${p.minuten ? ` · ${p.minuten} Min/Woche` : ''}`} />)}
          {fb.bild.ohne.karten > 0 && <Segmentbalken anteil={fb.bild.ohne.karten / gesamt} farbe={C.inkDim} label={`Ohne Verantwortliche · ${fb.bild.ohne.karten}`} />}
        </div>
      ) : <Leer aktion={<Knopf leise href={WEG.familie('familie')}>Aufgaben verteilen</Knopf>}>Noch keine Haushaltsaufgaben verteilt. Jede Aufgabe bekommt EINE Verantwortliche bzw. einen Verantwortlichen.</Leer>}
      <div style={{ marginTop: 12, display: 'grid', gap: 6 }}>
        <Etikett>Wie fair fühlt es sich diesen Monat an?</Etikett>
        <Wahl liste={([1, 2, 3, 4, 5] as const).map(w => ({ id: String(w), label: FAIRNESS_TEXT[w] }))} aktiv={meine ? String(meine.wert) : null} farbe={ROSA}
          onWahl={w => void api.paar('fairness', meine ? 'teil' : 'upsert', meine ? { id: meine.id, wert: Number(w) } : { id: neueId('fa'), wert: Number(w) })} />
        {deren.map(x => (x.verborgen
          ? <Klein key={x.id}>{api.name(x.von)} hat schon eingeschätzt — du siehst es nach deiner Einschätzung.</Klein>
          : <Klein key={x.id}>{api.name(x.von)}: {FAIRNESS_TEXT[x.wert]}</Klein>))}
        {meine && deren.some(x => !x.verborgen) && <Klein>Gute Gelegenheit für das nächste Paar-Gespräch.</Klein>}
      </div>
    </Karte>
  );
}

// ── Einstellungen (Rahmen) ──
export function PaarEinstellungenKarte({ api }: { api: FamilieApi }) {
  const d = api.d!;
  const e = d.familie.einstellungen.paar ?? {};
  const aus = new Set(e.aus ?? []);
  const setze = (paar: Record<string, unknown>) => void api.felder({ paar });
  const slot = e.dateSlot ?? null;
  return (
    <Karte>
      <Ueberschrift farbe={ROSA}>Paar-Funktionen</Ueberschrift>
      <Klein>Gilt für euch beide. Ausschalten löscht nichts.</Klein>
      <div style={{ display: 'grid', gap: 6, marginTop: 10 }}>
        {PAAR_FUNKTIONEN.map(p => (
          <Schalter key={p.id} karte erklaerung={`familie.paar.${p.id}`} an={!aus.has(p.id)} farbe={ROSA} beschreibung={p.satz}
            onChange={v => setze({ aus: v ? [...aus].filter(x => x !== p.id) : [...aus, p.id] })}>{p.titel}</Schalter>
        ))}
      </div>
      <div style={{ display: 'grid', gap: 10, marginTop: 14 }}>
        <label style={{ display: 'grid', gap: 4 }}><Etikett>Meine Erinnerung an die Wertschätzung</Etikett>
          <Reihe>
            <input type="time" value={e.erinnerung?.[d.person] ?? ''} onChange={x => setze({ erinnerung: x.target.value || null })} style={{ ...feld, width: 'auto', colorScheme: 'dark' }} />
            <Klein>Nur deine — dein Gegenüber stellt seine selbst ein.</Klein>
          </Reihe>
        </label>
        <div style={{ display: 'grid', gap: 4 }}><Etikett>Date-Slot</Etikett>
          <Reihe>
            <Wahl liste={[{ id: '0', label: 'keiner' }, { id: '1', label: '1× im Monat' }, { id: '2', label: '2× im Monat' }]} aktiv={String(slot?.proMonat ?? 0)} farbe={ROSA}
              onWahl={w => setze({ dateSlot: w === '0' ? null : { proMonat: Number(w), wochentag: slot?.wochentag ?? 5, uhrzeit: slot?.uhrzeit ?? '19:00' } })} />
          </Reihe>
          {slot && (
            <Reihe>
              <select value={slot.wochentag} onChange={x => setze({ dateSlot: { ...slot, wochentag: Number(x.target.value) } })} aria-label="Wochentag" style={{ ...feld, width: 'auto' }}>
                {WOCHENTAGE.map((t, i) => <option key={t} value={i}>{t}</option>)}
              </select>
              <input type="time" value={slot.uhrzeit} onChange={x => x.target.value && setze({ dateSlot: { ...slot, uhrzeit: x.target.value } })} aria-label="Uhrzeit" style={{ ...feld, width: 'auto', colorScheme: 'dark' }} />
            </Reihe>
          )}
        </div>
        <div style={{ display: 'grid', gap: 4 }}><Etikett>Handyfreies Fenster</Etikett>
          <Reihe>
            <input type="time" value={e.handyfrei?.von ?? ''} aria-label="Handyfrei ab" onChange={x => setze({ handyfrei: x.target.value ? { von: x.target.value, bis: e.handyfrei?.bis ?? (x.target.value === '21:00' ? '22:00' : '21:00') } : null })} style={{ ...feld, width: 'auto', colorScheme: 'dark' }} />
            <Klein>bis</Klein>
            <input type="time" value={e.handyfrei?.bis ?? ''} aria-label="Handyfrei bis" onChange={x => e.handyfrei && x.target.value && setze({ handyfrei: { von: e.handyfrei.von, bis: x.target.value } })} style={{ ...feld, width: 'auto', colorScheme: 'dark' }} />
          </Reihe>
        </div>
      </div>
      <Mehr titel="Was die App bewusst nicht tut">
        <Klein>Keine Serien, keine Punkte, kein Beziehungs-Score, kein Zähler, wer mehr dankt. Keine Gefühlserkennung, kein Mithören. Nichts wird automatisch geteilt.</Klein>
      </Mehr>
      <Textfeld wert="" zeilen={2} label="Rückmeldung an uns" platzhalter="Was hilft, was nervt? (landet im Bauplan)"
        onFertig={t => { if (t.trim()) window.dispatchEvent(new CustomEvent('make-idee', { detail: { art: 'wunsch', text: `Paar-Funktionen: ${t.trim()}` } })); }} />
    </Karte>
  );
}
