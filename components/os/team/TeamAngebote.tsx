'use client';
// ─── Angebote & Verträge für Team-Konten (14.11., Kevin: „Stellen + senden, Rabatt braucht Freigabe.“) ────────────────────────────────
// Die Seite zeigt nur, was GET /api/team/angebot liefert — Sicht, Katalog und Abweichungen rechnet der SERVER (lib/crm/team-angebot.ts).
// Ablauf: Produkt aus dem Katalog (Listenpreis + Leistungstext) → Menge anpassen → Stellen (Nummer + PDF) → über Brevo senden (Absender
// MAKE Innovation). Rabatt, eigener Preis oder freie Position → „Freigabe anfragen“; erst nach dem Ja der Inhaberin bzw. des Inhabers stellen.
// Verträge aus angenommenen Angeboten erscheinen darunter; senden lässt sich ein Vertrag, sobald die Inhaber ihn fertiggestellt haben.
// P5 (14.11., Kevin: „Die Jungs müssen sich perfekt durchklicken können … der Vertrag muss direkt sauber rausgehen“): die ganze Strecke an
// EINEM Angebot — Person/Produkt → Menge → (Freigabe) → stellen → senden → Antwort → Vertrag fertigstellen → senden → Unterschrift hochladen.
// Schritte und „Als Nächstes“ NUR aus lib/crm/team-strecke.ts; wer den Vertrag fertigstellt, sagt der Server (`fertigstellen`).

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Karte, Ueberschrift, Liste, Zeile, Knopf, Chip, Hinweis, Leerzustand, Feldzeile, eingabe, auswahl, LEUCHT, useRueckfrage } from '../ui';
import type { TeamAngebot, TeamVertrag, TeamProdukt } from '@/lib/crm/team-angebot';
import type { TeamKontakt } from '@/lib/crm/team-sicht';
import type { AngebotPosition } from '@/lib/crm/typen';
import { ANGEBOT_STATUS_LABEL } from '@/lib/crm/angebote';
import { statusLabel } from '@/lib/vertraege/modell';
import { BelegBrevoSenden, type BelegPostAntwort } from '../brevo/BelegBrevoSenden';
import { FARBE as C } from '@/lib/make-one/design';
import { strecke, type SchrittStand, type Strecke } from '@/lib/crm/team-strecke';
import { AENDERUNG_NAME } from '@/lib/brevo/einstellungen';
import type { ProbeEintrag } from '@/lib/brevo/probelauf';

interface Daten { ok: boolean; fehler?: string; angebote: TeamAngebot[]; vertraege: TeamVertrag[]; fertigstellen?: Record<string, 'team' | 'inhaber'>; probelauf?: ProbeEintrag[]; katalog: Record<string, TeamProdukt[]>; namen: Record<string, string> }
type Antwort = { status: number; d: Record<string, unknown> & { ok?: boolean; fehler?: string; text?: string; angebot?: TeamAngebot; abweichungen?: string[]; hinweise?: string[] } };

const EURO = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const euro = (cent: number) => EURO.format((cent || 0) / 100);
const datumDe = (iso?: string) => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : '');
const STATUS_FARBE: Record<string, string> = { entwurf: C.inkDim, gestellt: LEUCHT.business, angenommen: LEUCHT.gut, abgelehnt: LEUCHT.kritisch, abgelaufen: C.inkDim, ersetzt: C.inkDim };

async function post(body: Record<string, unknown>): Promise<Antwort> {
  try {
    const r = await fetch('/api/team/angebot', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return { status: r.status, d: await r.json().catch(() => ({ ok: false, fehler: `Antwort ${r.status}` })) };
  } catch { return { status: 0, d: { ok: false, fehler: 'Keine Verbindung — nichts geändert.' } }; }
}

export function TeamAngebote({ kontakte, gName }: { kontakte: TeamKontakt[]; gName: (g: string) => string }) {
  const [daten, setDaten] = useState<Daten | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [offen, setOffen] = useState<string | null>(null);
  const [neu, setNeu] = useState(false);
  const [meldung, setMeldung] = useState<{ art: 'gut' | 'achtung' | 'kritisch'; text: string } | null>(null);

  const laden = useCallback(async () => {
    try {
      const r = await fetch('/api/team/angebot', { cache: 'no-store' });
      const j = (await r.json().catch(() => ({}))) as Daten;
      if (!r.ok || !j.ok) { setFehler(j.fehler ?? 'Nicht freigegeben.'); return; }
      setFehler(null); setDaten(j);
    } catch { setFehler('Keine Verbindung.'); }
  }, []);
  useEffect(() => { void laden(); }, [laden]);

  const kName = useCallback((id?: string) => {
    const k = kontakte.find(x => x.id === id);
    return k ? `${k.vorname} ${k.nachname}`.trim() || 'Ohne Namen' : 'Person';
  }, [kontakte]);

  if (fehler) return <Hinweis art="kritisch" titel="Angebote nicht geladen">{fehler}</Hinweis>;
  if (!daten) return <Hinweis art="info">Lädt …</Hinweis>;
  const a = offen ? daten.angebote.find(x => x.id === offen) : undefined;

  return (
    <>
      {meldung && <Hinweis art={meldung.art} aktion={<Knopf leise onClick={() => setMeldung(null)}>OK</Knopf>}>{meldung.text}</Hinweis>}
      {neu && <NeuesAngebot daten={daten} kontakte={kontakte} gName={gName} abbrechen={() => setNeu(false)}
        fertig={async id => { setNeu(false); await laden(); setOffen(id); }} />}
      {a && (() => {
        const v = daten.vertraege.find(x => x.angebotId === a.id && x.status !== 'beendet') ?? null;
        return <AngebotDetail a={a} vertrag={v} wer={v ? daten.fertigstellen?.[v.id] : undefined} probe={(daten.probelauf ?? []).filter(p => p.dealId && p.dealId === a.dealId)}
          kName={kName} gName={gName} zu={() => setOffen(null)} laden={laden} melde={setMeldung} />;
      })()}
      {!a && !neu && (
        <>
          <Karte>
            <Ueberschrift rechts={<Knopf haupt onClick={() => { setNeu(true); setMeldung(null); }}>+ Angebot</Knopf>}>Angebote</Ueberschrift>
            {!daten.angebote.length
              ? <Leerzustand symbol="✎" titel="Noch keine Angebote">Wähle oben rechts ein Produkt aus dem Katalog — zum Listenpreis stellst und sendest du es selbst.</Leerzustand>
              : <Liste>{daten.angebote.map(x => (
                <Zeile key={x.id} umbrechen titel={x.titel || 'Ohne Titel'} onClick={() => setOffen(x.id)}
                  unter={[x.nummer, kName(x.kontaktId), gName(x.gesellschaft), euro(x.summen.gesamt.netto) + ' netto', streckeVon(daten, x).naechstes].filter(Boolean).join(' · ')}
                  rechts={<Chip farbe={STATUS_FARBE[x.status] ?? C.inkDim}>{x.status === 'entwurf' && x.freigabe && !x.freigabe.ergebnis ? 'wartet auf Freigabe' : ANGEBOT_STATUS_LABEL[x.status]}</Chip>} />
              ))}</Liste>}
          </Karte>
          <Vertraege liste={daten.vertraege.filter(v => !v.angebotId || !daten.angebote.some(x => x.id === v.angebotId))} wer={daten.fertigstellen ?? {}} kName={kName} gName={gName} laden={laden} melde={setMeldung} />
        </>
      )}
    </>
  );
}

// ── Neues Angebot: Person + Produkt aus dem Katalog ────────────────────────────────────────────────────────────────────────────────────

function NeuesAngebot({ daten, kontakte, gName, abbrechen, fertig }: {
  daten: Daten; kontakte: TeamKontakt[]; gName: (g: string) => string; abbrechen: () => void; fertig: (id: string) => Promise<void>;
}) {
  const gs = Object.keys(daten.katalog);
  const [g, setG] = useState(gs[0] ?? '');
  const [kontaktId, setKontaktId] = useState('');
  const [leistungId, setLeistungId] = useState('');
  const [optionen, setOptionen] = useState<string[]>([]);
  const [fehler, setFehler] = useState<string | null>(null);
  const katalog = useMemo(() => daten.katalog[g] ?? [], [daten.katalog, g]);
  const produkt = katalog.find(p => p.id === leistungId);

  async function anlegen() {
    setFehler(null);
    if (!kontaktId) { setFehler('Bitte die Person wählen.'); return; }
    if (!leistungId) { setFehler('Bitte ein Produkt aus dem Katalog wählen.'); return; }
    const r = await post({ aktion: 'speichern', felder: { gesellschaft: g, kontaktId }, produkt: { leistungId, optionIds: optionen } });
    if (r.status !== 200 || !r.d.angebot) { setFehler(r.d.fehler ?? 'Nicht angelegt.'); return; }
    await fertig(r.d.angebot.id);
  }

  return (
    <Karte>
      <Ueberschrift rechts={<Knopf leise onClick={abbrechen}>Abbrechen</Knopf>}>Neues Angebot</Ueberschrift>
      <div style={{ display: 'grid', gap: 12 }}>
        {gs.length > 1 && (
          <Feldzeile label="Gesellschaft">
            <select style={auswahl} value={g} onChange={e => { setG(e.target.value); setLeistungId(''); setOptionen([]); }}>{gs.map(x => <option key={x} value={x}>{gName(x)}</option>)}</select>
          </Feldzeile>
        )}
        <Feldzeile label="An">
          <select style={auswahl} value={kontaktId} onChange={e => setKontaktId(e.target.value)}>
            <option value="">Person wählen …</option>
            {kontakte.map(k => <option key={k.id} value={k.id}>{`${k.vorname} ${k.nachname}`.trim() || 'Ohne Namen'}{k.firma ? ` · ${k.firma}` : ''}</option>)}
          </select>
        </Feldzeile>
        <Feldzeile label="Produkt">
          {katalog.length
            ? <select style={auswahl} value={leistungId} onChange={e => { setLeistungId(e.target.value); setOptionen([]); }}>
              <option value="">Aus dem Katalog wählen …</option>
              {katalog.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            : <Hinweis art="info">Für diese Gesellschaft gibt es noch kein Produkt mit Leistungstext — das pflegen die Inhaber unter Produkte.</Hinweis>}
        </Feldzeile>
        {produkt?.beschreibung && <span>{produkt.beschreibung}</span>}
        {produkt && produkt.optionen.length > 0 && (
          <Feldzeile label="Optionen">
            <div style={{ display: 'grid', gap: 6 }}>
              {produkt.optionen.map(o => (
                <label key={o.id} style={{ display: 'flex', gap: 8, alignItems: 'center', minHeight: 44 }}>
                  <input type="checkbox" checked={optionen.includes(o.id)} onChange={e => setOptionen(e.target.checked ? [...optionen, o.id] : optionen.filter(x => x !== o.id))} />
                  {o.name}
                </label>
              ))}
            </div>
          </Feldzeile>
        )}
        {fehler && <Hinweis art="kritisch">{fehler}</Hinweis>}
        <div><Knopf haupt onClick={anlegen}>Entwurf anlegen</Knopf></div>
      </div>
    </Karte>
  );
}

// ── Ein Angebot: Entwurf bearbeiten, Freigabe, Stellen, Senden, Antwort ───────────────────────────────────────────────────────────────────

function AngebotDetail({ a, vertrag, wer, probe, kName, gName, zu, laden, melde }: {
  a: TeamAngebot; vertrag: TeamVertrag | null; wer?: 'team' | 'inhaber'; probe: ProbeEintrag[]; kName: (id?: string) => string; gName: (g: string) => string; zu: () => void; laden: () => Promise<void>;
  melde: (m: { art: 'gut' | 'achtung' | 'kritisch'; text: string } | null) => void;
}) {
  const entwurf = a.status === 'entwurf';
  const [pos, setPos] = useState<AngebotPosition[]>(a.positionen);
  const [fehler, setFehler] = useState<string | null>(null);
  const [grund, setGrund] = useState('');
  useEffect(() => { setPos(a.positionen); }, [a.positionen]);
  const geaendert = JSON.stringify(pos) !== JSON.stringify(a.positionen);
  const abw = a.abweichungen ?? [];
  const wartet = !!a.freigabe && !a.freigabe.ergebnis;
  const abgelehnt = a.freigabe?.ergebnis === 'nein';

  /** Senden → Rückmeldung → neu laden (Stand kommt immer vom Server). */
  async function tue(body: Record<string, unknown>, gut: string): Promise<boolean> {
    setFehler(null);
    const r = await post({ ...body, id: a.id, stand: a.stand });
    if (r.status !== 200 || r.d.ok === false) {
      const liste = Array.isArray(r.d.abweichungen) ? ` (${r.d.abweichungen.join('; ')})` : '';
      setFehler(`${r.d.fehler ?? 'Nicht gespeichert.'}${liste}`);
      await laden();
      return false;
    }
    melde({ art: r.d.hinweise?.length ? 'achtung' : 'gut', text: [r.d.text ?? gut, ...(r.d.hinweise ?? [])].join(' ') });
    await laden();
    return true;
  }
  const setze = (i: number, teil: Partial<AngebotPosition>) => setPos(pos.map((p, j) => (j === i ? { ...p, ...teil } : p)));
  const beleg = async (body: Record<string, unknown>): Promise<BelegPostAntwort> => {
    const r = await post({ ...body, id: a.id });
    return { status: r.status, d: r.d };
  };

  return (
    <Karte>
      <Ueberschrift rechts={<Knopf leise onClick={zu}>Zurück</Knopf>}>{a.titel || 'Angebot'}</Ueberschrift>
      <div style={{ display: 'grid', gap: 12 }}>
        <span>{[a.nummer, `an ${kName(a.kontaktId)}`, gName(a.gesellschaft), ANGEBOT_STATUS_LABEL[a.status], a.gestelltAm ? `gestellt am ${datumDe(a.gestelltAm)}` : ''].filter(Boolean).join(' · ')}</span>
        <StreckeLeiste st={strecke(a, vertrag, wer)} />

        <Liste>
          {pos.map((p, i) => (
            <div key={p.id} style={{ display: 'grid', gap: 8, padding: '10px 0' }}>
              <strong>{p.titel}</strong>
              {p.text && <span>{p.text}</span>}
              {entwurf ? (
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'end' }}>
                  <Feldzeile label={`Menge (${p.einheit})`}>
                    <input style={{ ...eingabe, width: 110 }} type="number" inputMode="decimal" min={0} step="any" value={p.menge} onChange={e => setze(i, { menge: Number(e.target.value) })} />
                  </Feldzeile>
                  <Feldzeile label="Rabatt % (braucht Freigabe)">
                    <input style={{ ...eingabe, width: 110 }} type="number" inputMode="decimal" min={0} max={100} value={p.rabattProzent ?? ''} onChange={e => setze(i, { rabattProzent: e.target.value === '' ? undefined : Number(e.target.value) })} />
                  </Feldzeile>
                  <span>Einzelpreis {euro(p.einzelpreisCent)}</span>
                  <Knopf leise onClick={() => setPos(pos.filter((_, j) => j !== i))}>Entfernen</Knopf>
                </div>
              ) : <span>{p.menge} {p.einheit} × {euro(p.einzelpreisCent)}{p.rabattProzent ? ` − ${p.rabattProzent} %` : ''}</span>}
            </div>
          ))}
        </Liste>
        <strong>Gesamt {euro(a.summen.gesamt.netto)} netto · {euro(a.summen.gesamt.brutto)} brutto{geaendert ? ' (vor dem Speichern)' : ''}</strong>

        {entwurf && (
          <>
            {abw.length > 0 && !a.freigabeGilt && (
              <Hinweis art={abgelehnt ? 'kritisch' : 'achtung'} titel={abgelehnt ? 'Freigabe abgelehnt' : wartet ? 'Wartet auf Freigabe' : 'Braucht eine Freigabe'}>
                {abgelehnt && a.freigabe?.grund ? `Grund: ${a.freigabe.grund}. ` : ''}Abweichung vom Katalog: {abw.join('; ')}.
              </Hinweis>
            )}
            {a.freigabeGilt && <Hinweis art="gut" titel="Freigegeben">Genau dieser Stand ist freigegeben — du kannst stellen. Jede Änderung braucht eine neue Freigabe.</Hinweis>}
            {fehler && <Hinweis art="kritisch">{fehler}</Hinweis>}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {geaendert && <Knopf haupt onClick={async () => { await tue({ aktion: 'speichern', felder: { positionen: pos } }, 'Gespeichert.'); }}>Speichern</Knopf>}
              {!geaendert && abw.length > 0 && !a.freigabeGilt && !wartet && <Knopf haupt onClick={async () => { await tue({ aktion: 'freigabe-anfragen' }, 'Freigabe angefragt.'); }}>Freigabe anfragen</Knopf>}
              {!geaendert && (abw.length === 0 || a.freigabeGilt) && <Knopf haupt onClick={async () => { await tue({ aktion: 'stellen' }, 'Gestellt — Nummer und PDF stehen fest.'); }}>Stellen</Knopf>}
            </div>
          </>
        )}

        {(a.status === 'gestellt' || a.status === 'abgelaufen') && (
          <>
            {fehler && <Hinweis art="kritisch">{fehler}</Hinweis>}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              {a.pdf && <BelegBrevoSenden art="angebot" nummer={a.nummer} zuletzt={a.versand?.brevo} haupt post={beleg} onGesendet={() => { void laden(); }} onAntwort={() => { void laden(); }} />}
              {a.pdf && <Knopf leise onClick={() => { window.location.href = `/api/team/angebot?pdf=${encodeURIComponent(a.id)}`; }}>PDF laden</Knopf>}
            </div>
            {a.status === 'gestellt' && (
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'end' }}>
                <Knopf onClick={async () => { await tue({ aktion: 'angenommen' }, 'Angenommen.'); }}>Angenommen</Knopf>
                <Feldzeile label="Grund bei Absage">
                  <input style={{ ...eingabe, minWidth: 200 }} value={grund} maxLength={300} onChange={e => setGrund(e.target.value)} />
                </Feldzeile>
                <Knopf leise aus={!grund.trim()} onClick={async () => { await tue({ aktion: 'abgelehnt', grund: grund.trim() }, 'Als abgelehnt vermerkt.'); }}>Abgelehnt</Knopf>
              </div>
            )}
          </>
        )}
        {a.status === 'abgelehnt' && a.grund && <span>Grund: {a.grund}</span>}
        {a.status === 'angenommen' && vertrag && <VertragTeil v={vertrag} wer={wer} laden={laden} melde={melde} />}
        {a.status === 'angenommen' && probe.length > 0 && (
          <Hinweis art="info" titel="Brevo · Probelauf">
            {probe.map(p => AENDERUNG_NAME[p.funktion]).join(', ')}: würde an Brevo gehen — die Inhaber geben diese Änderung frei, dann geht sie direkt raus.
          </Hinweis>
        )}
      </div>
    </Karte>
  );
}

// ── Strecke: Schritte + „Als Nächstes“ (aus lib/crm/team-strecke.ts) ─────────────────────────────────────────────────────────────────────

const STAND_FARBE: Record<SchrittStand, string> = { fertig: LEUCHT.gut, jetzt: LEUCHT.business, wartet: LEUCHT.achtung, offen: C.inkDim, entfaellt: C.inkDim };
const STAND_ZEICHEN: Record<SchrittStand, string> = { fertig: '✓', jetzt: '●', wartet: '…', offen: '○', entfaellt: '–' };

function streckeVon(d: Daten, a: TeamAngebot): Strecke {
  const v = d.vertraege.find(x => x.angebotId === a.id && x.status !== 'beendet') ?? null;
  return strecke(a, v, v ? d.fertigstellen?.[v.id] : undefined);
}

function StreckeLeiste({ st }: { st: Strecke }) {
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }} aria-label="Schritte">
        {st.schritte.filter(x => x.stand !== 'entfaellt').map(x => (
          <Chip key={x.id} farbe={STAND_FARBE[x.stand]}>{STAND_ZEICHEN[x.stand]} {x.name}</Chip>
        ))}
      </div>
      <Hinweis art={st.fertig ? 'gut' : 'info'} titel={st.fertig ? 'Abgeschlossen' : 'Als Nächstes'}>{st.naechstes}</Hinweis>
    </div>
  );
}

// ── Vertrag: fertigstellen (nur wenn der Server es dem Team erlaubt), senden, Unterschrift hochladen ─────────────────────────────────

function VertragTeil({ v, wer, laden, melde }: { v: TeamVertrag; wer?: 'team' | 'inhaber'; laden: () => Promise<void>; melde: (m: { art: 'gut' | 'achtung' | 'kritisch'; text: string } | null) => void }) {
  const [fehler, setFehler] = useState<string | null>(null);
  const [datei, setDatei] = useState<File | null>(null);
  const r = useRueckfrage();

  async function fertigstellen(trotzdemWerbesperre = false): Promise<void> {
    setFehler(null);
    const x = await post({ aktion: 'vertrag-fertigstellen', id: v.id, stand: v.stand, ...(trotzdemWerbesperre ? { trotzdemWerbesperre: true } : {}) });
    if (x.status === 409 && x.d.grund === 'werbesperre') {
      if (await r.bestaetigen({ titel: 'Werbesperre vermerkt', text: String(x.d.fehler ?? ''), ja: 'Trotzdem fertigstellen' })) return fertigstellen(true);
      return;
    }
    if (x.status !== 200 || x.d.ok === false) { setFehler(x.d.fehler ?? 'Nicht fertiggestellt.'); await laden(); return; }
    melde({ art: 'gut', text: x.d.text ?? 'Fertiggestellt.' });
    await laden();
  }

  async function hochladen(): Promise<void> {
    if (!datei) { setFehler('Bitte das unterschriebene PDF wählen.'); return; }
    setFehler(null);
    const f = new FormData();
    f.set('aktion', 'vertrag-unterschrift'); f.set('id', v.id); f.set('stand', v.stand ?? ''); f.set('datei', datei);
    const x = await fetch('/api/team/angebot', { method: 'POST', body: f }).then(async y => ({ status: y.status, d: await y.json().catch(() => ({})) as Record<string, unknown> })).catch(() => ({ status: 0, d: { fehler: 'Keine Verbindung — nichts hochgeladen.' } as Record<string, unknown> }));
    if (x.status !== 200 || x.d.ok === false) { setFehler(String(x.d.fehler ?? 'Nicht hochgeladen.')); await laden(); return; }
    setDatei(null);
    const hinweise = Array.isArray(x.d.hinweise) ? (x.d.hinweise as string[]) : [];
    melde({ art: hinweise.length ? 'achtung' : 'gut', text: [String(x.d.text ?? 'Unterschrieben abgelegt.'), ...hinweise].join(' ') });
    await laden();
  }

  const raus = v.status === 'fertig' || v.status === 'versendet';
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      {r.dialog}
      <strong>Vertrag {v.nummer ?? ''} · {statusLabel(v.status)}</strong>
      {fehler && <Hinweis art="kritisch">{fehler}</Hinweis>}
      {v.status === 'entwurf' && wer !== 'inhaber' && <div><Knopf haupt onClick={async () => { await fertigstellen(); }}>Vertrag fertigstellen</Knopf></div>}
      {raus && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <BelegBrevoSenden art="vertrag" nummer={v.nummer} zuletzt={v.versand?.brevo} haupt={v.versand?.brevo?.zustand !== 'gesendet'}
            post={async body => { const y = await post({ ...body, aktion: `vertrag-${String(body.aktion)}`, id: v.id }); return { status: y.status, d: y.d }; }}
            onGesendet={() => { void laden(); }} onAntwort={() => { void laden(); }} />
        </div>
      )}
      {raus && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'end' }}>
          <Feldzeile label="Unterschriebener Vertrag (PDF)">
            <input type="file" accept="application/pdf,.pdf" onChange={e => setDatei(e.target.files?.[0] ?? null)} style={{ minHeight: 44 }} />
          </Feldzeile>
          <Knopf haupt={v.versand?.brevo?.zustand === 'gesendet'} aus={!datei} onClick={async () => { await hochladen(); }}>Unterschrift hochladen</Knopf>
        </div>
      )}
    </div>
  );
}

// ── Verträge aus angenommenen Angeboten ───────────────────────────────────────────────────────────────────────────────────────────────

function Vertraege({ liste, wer, kName, gName, laden, melde }: {
  liste: TeamVertrag[]; wer: Record<string, 'team' | 'inhaber'>; kName: (id?: string) => string; gName: (g: string) => string; laden: () => Promise<void>;
  melde: (m: { art: 'gut' | 'achtung' | 'kritisch'; text: string } | null) => void;
}) {
  if (!liste.length) return null;
  return (
    <Karte>
      <Ueberschrift>Verträge</Ueberschrift>
      <Liste>
        {liste.map(v => (
          <div key={v.id} style={{ display: 'grid', gap: 8, padding: '10px 0' }}>
            <Zeile umbrechen titel={v.titel} unter={[v.nummer, kName(v.kontaktId), gName(v.gesellschaft)].filter(Boolean).join(' · ')} rechts={<Chip farbe={v.status === 'entwurf' ? C.inkDim : LEUCHT.gut}>{statusLabel(v.status)}</Chip>} />
            {v.status === 'entwurf' && wer[v.id] === 'inhaber' && <span>Die Inhaberin bzw. der Inhaber stellt diesen Entwurf fertig — danach sendest du ihn hier.</span>}
            <VertragTeil v={v} wer={wer[v.id]} laden={laden} melde={melde} />
          </div>
        ))}
      </Liste>
    </Karte>
  );
}
