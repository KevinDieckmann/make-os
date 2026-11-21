'use client';
// ─── Kontakte & Deals für Team-Konten (13.11. spät) ─────────────────────────────────────────────────────────────────────────────
// Kevin: „Dabei dürfen sie nur auf die Sachen zugreifen, die ihnen freigegeben sind. Das ist ganz wichtig.“ Die Seite zeigt nur, was
// GET /api/team/crm liefert — gefiltert wird auf dem SERVER (lib/crm/team-sicht.ts), die Oberfläche blendet nichts selbst aus.
// Schreiben nur über POST /api/team/crm (Whitelist der Aktionen; alles Fremde → 403 mit Satz).

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Seite, Karte, Ueberschrift, Liste, Zeile, Knopf, Pillen, Chip, Hinweis, Leerzustand, Feldzeile, eingabe, auswahl, LEUCHT } from '../ui';
import { STUFEN } from '@/lib/crm/pipeline';
import type { TeamCrmSicht, TeamDeal, TeamKontakt, TeamFollowUp } from '@/lib/crm/team-sicht';
import type { TeamPowerHourKarte } from '@/lib/crm/team-powerhour';
import { VorlageSenden } from '../crm/kontakt/VorlageSenden';
import { MAIL_EREIGNIS_NAME } from '@/lib/brevo/vorlagen';
import { TeamAngebote } from './TeamAngebote';

type Antwort = TeamCrmSicht & { ok: boolean; namen?: Record<string, string>; fehler?: string; powerHour?: TeamPowerHourKarte[]; brevoSenden?: boolean };
type ReiterId = 'powerhour' | 'deals' | 'kontakte' | 'firmen' | 'followups' | 'angebote';
type Offen = { art: 'deal' | 'kontakt'; id: string } | null;

const REITER: { id: ReiterId; label: string }[] = [
  { id: 'powerhour', label: 'Power Hour' }, { id: 'deals', label: 'Deals' }, { id: 'kontakte', label: 'Kontakte' }, { id: 'firmen', label: 'Firmen' }, { id: 'followups', label: 'Follow-ups' },
  // 14.11.: Angebote & Verträge (Katalog zum Listenpreis selbst stellen, Abweichungen nur nach Freigabe — /api/team/angebot).
  { id: 'angebote', label: 'Angebote' },
];
const stufeName = (s: string) => STUFEN.find(x => x.id === s)?.label ?? s;
const name = (k: Pick<TeamKontakt, 'vorname' | 'nachname'>) => `${k.vorname} ${k.nachname}`.trim() || 'Ohne Namen';
const datumKurz = (iso: string) => { const t = iso.slice(0, 10).split('-'); return t.length === 3 ? `${t[2]}.${t[1]}.${t[0]}` : iso.slice(0, 10); };
const heute = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());

async function senden(body: Record<string, unknown>): Promise<Ergebnis> {
  try {
    const r = await fetch('/api/team/crm', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.ok === false) return { ok: false, fehler: j.fehler ?? `Nicht gespeichert (${r.status}).`, ...(j.weitergegeben === true ? { weitergegeben: true } : {}) };
    return { ok: true, hinweise: j.hinweise };
  } catch {
    return { ok: false, fehler: 'Keine Verbindung — nichts gespeichert.' };
  }
}

export default function TeamCrm() {
  const [daten, setDaten] = useState<Antwort | null>(null);
  const [ladeFehler, setLadeFehler] = useState<string | null>(null);
  const [meldung, setMeldung] = useState<{ art: 'gut' | 'kritisch' | 'achtung'; text: string } | null>(null);
  const [reiter, setReiter] = useState<ReiterId>('deals');
  const [offen, setOffen] = useState<Offen>(null);
  const [neu, setNeu] = useState<'kontakt' | 'deal' | null>(null);

  const laden = useCallback(async () => {
    try {
      const r = await fetch('/api/team/crm', { cache: 'no-store' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) { setLadeFehler(j.fehler ?? 'Nicht freigegeben.'); return; }
      setLadeFehler(null);
      setDaten(j as Antwort);
    } catch { setLadeFehler('Keine Verbindung.'); }
  }, []);
  useEffect(() => { void laden(); }, [laden]);

  /** Senden, Rückmeldung zeigen, danach neu laden (der Stand je Eintrag kommt immer vom Server). */
  const tue = useCallback<Tue>(async (body, gut, stillFehler) => {
    const r = await senden(body);
    if (r.ok) setMeldung({ art: r.hinweise?.length ? 'achtung' : 'gut', text: [gut, ...(r.hinweise ?? [])].join(' ') });
    // „An Inhaber weitergegeben“ (14.11., M8) ist kein Fehler: die Eingabe liegt als Vorschlag bei den Inhabern.
    else if (r.weitergegeben) setMeldung({ art: 'achtung', text: r.fehler ?? 'An die Inhaberin bzw. den Inhaber weitergegeben.' });
    else if (!stillFehler) setMeldung({ art: 'kritisch', text: r.fehler ?? 'Nicht gespeichert.' });
    await laden();
    return r;
  }, [laden]);

  const namen = daten?.namen ?? {};
  const gName = (g: string) => namen[g] ?? g;

  if (ladeFehler) return <Seite titel="Kontakte & Deals"><Hinweis art="kritisch" titel="Nicht geladen">{ladeFehler}</Hinweis></Seite>;
  if (!daten) return <Seite titel="Kontakte & Deals"><Hinweis art="info">Lädt …</Hinweis></Seite>;

  const deal = offen?.art === 'deal' ? daten.deals.find(d => d.id === offen.id) : undefined;
  const kontakt = offen?.art === 'kontakt' ? daten.kontakte.find(k => k.id === offen.id) : undefined;

  return (
    <Seite titel="Kontakte & Deals" unter={daten.gesellschaften.length ? daten.gesellschaften.map(gName).join(' · ') : 'Keine Gesellschaft freigegeben'}
      rechts={<><Knopf leise onClick={() => { setNeu('kontakt'); setOffen(null); }}>+ Kontakt</Knopf><Knopf haupt onClick={() => { setNeu('deal'); setOffen(null); }}>+ Deal</Knopf></>}>
      {meldung && <Hinweis art={meldung.art} aktion={<Knopf leise onClick={() => setMeldung(null)}>OK</Knopf>}>{meldung.text}</Hinweis>}

      {neu === 'kontakt' && <NeuerKontakt daten={daten} abbrechen={() => setNeu(null)} tue={tue} />}
      {neu === 'deal' && <NeuerDeal daten={daten} gName={gName} abbrechen={() => setNeu(null)} tue={tue} />}

      {deal && <DealDetail d={deal} daten={daten} gName={gName} zu={() => setOffen(null)} tue={tue} oeffne={id => setOffen({ art: 'kontakt', id })} />}
      {kontakt && <KontaktDetail k={kontakt} daten={daten} zu={() => setOffen(null)} tue={tue} oeffne={id => setOffen({ art: 'deal', id })} laden={laden} melde={text => setMeldung({ art: 'gut', text })} />}

      {!offen && !neu && (
        <>
          <Pillen liste={REITER} aktiv={reiter} onWahl={setReiter} />
          {reiter === 'powerhour' && <PowerHour liste={daten.powerHour ?? []} oeffne={id => setOffen({ art: 'kontakt', id })} />}
          {reiter === 'deals' && <DealListe daten={daten} gName={gName} oeffne={id => setOffen({ art: 'deal', id })} />}
          {reiter === 'kontakte' && <KontaktListe daten={daten} oeffne={id => setOffen({ art: 'kontakt', id })} />}
          {reiter === 'firmen' && <FirmenListe daten={daten} />}
          {reiter === 'followups' && <FollowUps liste={daten.followups.filter(f => f.status === 'offen')} daten={daten} tue={tue} />}
          {reiter === 'angebote' && <TeamAngebote kontakte={daten.kontakte} gName={gName} />}
        </>
      )}
    </Seite>
  );
}

type Ergebnis = { ok: boolean; fehler?: string; hinweise?: string[]; weitergegeben?: boolean };
/** Senden + Rückmeldung + neu laden. `stillFehler`: der Fehler steht im Formular selbst, nicht oben. */
type Tue = (body: Record<string, unknown>, gut: string, stillFehler?: boolean) => Promise<Ergebnis>;

// ── Power Hour (14.11.): die Reihenfolge rechnet der Server aus dem festen Regelwerk über genau diese Sicht — ohne KI ───────────────────────

const KATEGORIE_NAME: Record<string, string> = { versprechen: 'Versprochen', signale: 'Wartet auf dich', chancen: 'Deal', kunden: 'Kunde', pflege: 'Pflege', neu: 'Neu' };

function PowerHour({ liste, oeffne }: { liste: TeamPowerHourKarte[]; oeffne: (kontaktId: string) => void }) {
  if (!liste.length) return <Leerzustand symbol="☎" titel="Heute niemand dran">Fällige Follow-ups, Zusagen und Deals deiner Kontakte erscheinen hier in der richtigen Reihenfolge.</Leerzustand>;
  return (
    <Karte><Liste>
      {liste.map(c => (
        <Zeile key={c.kontaktId} umbrechen titel={c.name} unter={c.gruende.join(' · ')} onClick={() => oeffne(c.kontaktId)}
          rechts={<Chip farbe={c.kanal?.farbe === 'rot' ? LEUCHT.kritisch : c.kanal?.farbe === 'gelb' ? LEUCHT.business : LEUCHT.gut}>{KATEGORIE_NAME[c.kategorie] ?? c.kategorie}{c.kanal ? ` · ${c.kanal.kanal}` : ''}</Chip>} />
      ))}
    </Liste></Karte>
  );
}

// ── Listen ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

function DealListe({ daten, gName, oeffne }: { daten: Antwort; gName: (g: string) => string; oeffne: (id: string) => void }) {
  if (!daten.deals.length) return <Leerzustand symbol="◇" titel="Noch keine Deals">Lege oben rechts einen Deal für eine freigegebene Gesellschaft an.</Leerzustand>;
  const offeneZuerst = [...daten.deals].sort((a, b) => Number(!STUFEN.find(s => s.id === a.stufe)?.offen) - Number(!STUFEN.find(s => s.id === b.stufe)?.offen) || b.geaendert.localeCompare(a.geaendert));
  return (
    <Karte><Liste>
      {offeneZuerst.map(d => (
        <Zeile key={d.id} titel={d.titel} unter={[d.firma, gName(d.gesellschaft), d.naechsterSchritt?.text].filter(Boolean).join(' · ')}
          rechts={<Chip farbe={d.stufe === 'gewonnen' ? LEUCHT.gut : d.stufe === 'verloren' ? LEUCHT.kritisch : LEUCHT.business}>{stufeName(d.stufe)}</Chip>} onClick={() => oeffne(d.id)} />
      ))}
    </Liste></Karte>
  );
}

function KontaktListe({ daten, oeffne }: { daten: Antwort; oeffne: (id: string) => void }) {
  if (!daten.kontakte.length) return <Leerzustand symbol="◎" titel="Noch keine Kontakte">Personen an deinen Deals und Mandaten und die, die du selbst anlegst, stehen hier.</Leerzustand>;
  return (
    <Karte><Liste>
      {[...daten.kontakte].sort((a, b) => name(a).localeCompare(name(b), 'de')).map(k => (
        <Zeile key={k.id} titel={name(k)} unter={[k.position, k.firma].filter(Boolean).join(' · ')} rechts={k.eigen ? <Chip farbe={LEUCHT.planung}>Meine</Chip> : undefined} onClick={() => oeffne(k.id)} />
      ))}
    </Liste></Karte>
  );
}

function FirmenListe({ daten }: { daten: Antwort }) {
  if (!daten.firmen.length) return <Leerzustand symbol="▣" titel="Noch keine Firmen">Firmen deiner Deals, Mandate und Kontakte stehen hier.</Leerzustand>;
  return (
    <Karte><Liste>
      {[...daten.firmen].sort((a, b) => a.name.localeCompare(b.name, 'de')).map(f => {
        const personen = daten.kontakte.filter(k => k.firmaId === f.id).length;
        return <Zeile key={f.id} titel={f.name} unter={[f.branche, f.stadt, f.webseite].filter(Boolean).join(' · ')} rechts={personen ? <Chip farbe={LEUCHT.planung}>{personen} Pers.</Chip> : undefined} />;
      })}
    </Liste></Karte>
  );
}

function FollowUps({ liste, daten, tue }: { liste: TeamFollowUp[]; daten: Antwort; tue: Tue }) {
  if (!liste.length) return <Leerzustand symbol="✓" titel="Nichts offen">Offene Follow-ups zu deinen Kontakten und Deals erscheinen hier.</Leerzustand>;
  const wen = (f: TeamFollowUp) => { const k = daten.kontakte.find(x => x.id === (f.kontaktId ?? (f.bezug.art === 'kontakt' ? f.bezug.id : ''))); return k ? name(k) : daten.deals.find(d => d.id === f.bezug.id)?.titel; };
  return (
    <Karte><Liste>
      {[...liste].sort((a, b) => a.faellig.localeCompare(b.faellig)).map(f => (
        <Zeile key={f.id} titel={f.text} unter={[f.faellig, wen(f)].filter(Boolean).join(' · ')}
          rechts={<Knopf leise onClick={async () => { await tue({ aktion: 'followup', was: 'erledigen', id: f.id }, 'Erledigt.'); }}>Erledigt</Knopf>} />
      ))}
    </Liste></Karte>
  );
}

// ── Neu anlegen ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

function NeuerKontakt({ daten, abbrechen, tue }: { daten: Antwort; abbrechen: () => void; tue: Tue }) {
  const [f, setF] = useState({ vorname: '', nachname: '', email: '', telefon: '', position: '', firmaId: '', firma: '' });
  const setze = (k: keyof typeof f) => (e: { target: { value: string } }) => setF(v => ({ ...v, [k]: e.target.value }));
  const absenden = async (e: FormEvent) => {
    e.preventDefault();
    const { ok, weitergegeben } = await tue({ aktion: 'kontakt-neu', vorname: f.vorname, nachname: f.nachname, email: f.email || undefined, telefon: f.telefon || undefined, position: f.position || undefined, ...(f.firmaId ? { firmaId: f.firmaId } : f.firma.trim() ? { firma: f.firma } : {}) }, 'Kontakt angelegt.');
    if (ok || weitergegeben) abbrechen();
  };
  return (
    <Karte>
      <Ueberschrift rechts={<Knopf leise onClick={abbrechen}>Abbrechen</Knopf>}>Neuer Kontakt</Ueberschrift>
      <form onSubmit={absenden}>
        <Feldzeile label="Vorname"><input style={eingabe} value={f.vorname} onChange={setze('vorname')} required /></Feldzeile>
        <Feldzeile label="Nachname"><input style={eingabe} value={f.nachname} onChange={setze('nachname')} required /></Feldzeile>
        <Feldzeile label="E-Mail"><input style={eingabe} type="email" value={f.email} onChange={setze('email')} /></Feldzeile>
        <Feldzeile label="Telefon"><input style={eingabe} type="tel" value={f.telefon} onChange={setze('telefon')} /></Feldzeile>
        <Feldzeile label="Position"><input style={eingabe} value={f.position} onChange={setze('position')} /></Feldzeile>
        <Feldzeile label="Firma">
          <select style={auswahl} value={f.firmaId} onChange={setze('firmaId')}>
            <option value="">Neue Firma oder keine</option>
            {daten.firmen.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </Feldzeile>
        {!f.firmaId && <Feldzeile label="Neue Firma (Name)"><input style={eingabe} value={f.firma} onChange={setze('firma')} /></Feldzeile>}
        <Knopf haupt typ="submit">Anlegen</Knopf>
      </form>
    </Karte>
  );
}

function NeuerDeal({ daten, gName, abbrechen, tue }: { daten: Antwort; gName: (g: string) => string; abbrechen: () => void; tue: Tue }) {
  const [g, setG] = useState(daten.gesellschaften[0] ?? '');
  const [kontaktId, setKontaktId] = useState('');
  const [titel, setTitel] = useState('');
  const [schritt, setSchritt] = useState('');
  const [datum, setDatum] = useState(heute());
  const [zweiter, setZweiter] = useState(false);
  const k = daten.kontakte.find(x => x.id === kontaktId);
  const [fehler, setFehler] = useState<string | null>(null);
  const absenden = async (e: FormEvent) => {
    e.preventDefault();
    const r = await tue({ aktion: 'deal-neu', gesellschaft: g, kontaktIds: kontaktId ? [kontaktId] : [], ...(k?.firmaId ? { firmaId: k.firmaId } : {}), titel: titel || undefined, schritt: { text: schritt, datum }, trotzdem: zweiter }, 'Deal angelegt.', true);
    if (r.ok) { abbrechen(); return; }
    // 409 „schon ein offener Deal“: bewusst ein zweiter — der nächste Klick schickt `trotzdem`.
    if (/zweiten/.test(r.fehler ?? '')) setZweiter(true);
    setFehler(r.fehler ?? 'Nicht angelegt.');
  };
  if (!daten.gesellschaften.length) return <Hinweis art="achtung" titel="Keine Gesellschaft freigegeben">Ohne freigegebene Gesellschaft kann kein Deal angelegt werden.</Hinweis>;
  return (
    <Karte>
      <Ueberschrift rechts={<Knopf leise onClick={abbrechen}>Abbrechen</Knopf>}>Neuer Deal</Ueberschrift>
      {fehler && <Hinweis art={zweiter ? 'achtung' : 'kritisch'}>{fehler}{zweiter ? ' Noch einmal „Anlegen“ legt ihn bewusst an.' : ''}</Hinweis>}
      <form onSubmit={absenden}>
        <Feldzeile label="Gesellschaft">
          <select style={auswahl} value={g} onChange={e => setG(e.target.value)}>{daten.gesellschaften.map(x => <option key={x} value={x}>{gName(x)}</option>)}</select>
        </Feldzeile>
        <Feldzeile label="Person">
          <select style={auswahl} value={kontaktId} onChange={e => setKontaktId(e.target.value)} required>
            <option value="">Bitte wählen</option>
            {daten.kontakte.map(x => <option key={x.id} value={x.id}>{name(x)}{x.firma ? ` · ${x.firma}` : ''}</option>)}
          </select>
        </Feldzeile>
        <Feldzeile label="Titel (optional)"><input style={eingabe} value={titel} onChange={e => setTitel(e.target.value)} /></Feldzeile>
        <Feldzeile label="Nächster Schritt"><input style={eingabe} value={schritt} onChange={e => setSchritt(e.target.value)} required /></Feldzeile>
        <Feldzeile label="Bis"><input style={eingabe} type="date" value={datum} onChange={e => setDatum(e.target.value)} required /></Feldzeile>
        <Knopf haupt typ="submit">Anlegen</Knopf>
      </form>
    </Karte>
  );
}

// ── Details ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

function DealDetail({ d, daten, gName, zu, tue, oeffne }: { d: TeamDeal; daten: Antwort; gName: (g: string) => string; zu: () => void; tue: Tue; oeffne: (kontaktId: string) => void }) {
  const [stufe, setStufe] = useState(d.stufe);
  const [grund, setGrund] = useState('');
  const [schritt, setSchritt] = useState(d.naechsterSchritt?.text ?? '');
  const [datum, setDatum] = useState(d.naechsterSchritt?.datum ?? heute());
  useEffect(() => { setStufe(d.stufe); setSchritt(d.naechsterSchritt?.text ?? ''); setDatum(d.naechsterSchritt?.datum ?? heute()); }, [d]);
  const personen = daten.kontakte.filter(k => d.kontaktIds.includes(k.id));
  const fus = daten.followups.filter(f => f.status === 'offen' && f.bezug.art === 'chance' && f.bezug.id === d.id);
  const geschlossen = stufe === 'verloren' || stufe === 'geparkt';
  const speichern = async (e: FormEvent) => {
    e.preventDefault();
    const felder: Record<string, unknown> = {};
    if (stufe !== d.stufe) { felder.stufe = stufe; if (grund.trim()) felder.grund = grund.trim(); }
    if (schritt.trim() && (schritt !== d.naechsterSchritt?.text || datum !== d.naechsterSchritt?.datum)) felder.naechsterSchritt = { text: schritt.trim(), datum };
    if (!Object.keys(felder).length) return;
    await tue({ aktion: 'deal-teil', id: d.id, felder, stand: d.stand }, 'Deal gespeichert.');
  };
  return (
    <Karte>
      <Ueberschrift rechts={<Knopf leise onClick={zu}>Zurück</Knopf>}>{d.titel}</Ueberschrift>
      <p>{[d.firma, gName(d.gesellschaft)].filter(Boolean).join(' · ')}</p>
      <form onSubmit={speichern}>
        <Feldzeile label="Stufe">
          <select style={auswahl} value={stufe} onChange={e => setStufe(e.target.value as TeamDeal['stufe'])}>{STUFEN.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
        </Feldzeile>
        {geschlossen && stufe !== d.stufe && <Feldzeile label="Grund"><input style={eingabe} value={grund} onChange={e => setGrund(e.target.value)} required /></Feldzeile>}
        <Feldzeile label="Nächster Schritt"><input style={eingabe} value={schritt} onChange={e => setSchritt(e.target.value)} /></Feldzeile>
        <Feldzeile label="Bis"><input style={eingabe} type="date" value={datum} onChange={e => setDatum(e.target.value)} /></Feldzeile>
        <Knopf haupt typ="submit">Speichern</Knopf>
      </form>
      <Ueberschrift>Personen</Ueberschrift>
      <Liste>{personen.map(k => <Zeile key={k.id} titel={name(k)} unter={k.position} onClick={() => oeffne(k.id)} />)}</Liste>
      <Ueberschrift>Follow-ups</Ueberschrift>
      <FollowUps liste={fus} daten={daten} tue={tue} />
      <NeuesFollowUp bezug={{ art: 'chance', id: d.id }} kontaktId={d.kontaktIds.find(id => daten.kontakte.some(k => k.id === id))} tue={tue} />
    </Karte>
  );
}

function KontaktDetail({ k, daten, zu, tue, oeffne, laden, melde }: { k: TeamKontakt; daten: Antwort; zu: () => void; tue: Tue; oeffne: (dealId: string) => void; laden: () => Promise<void>; melde: (text: string) => void }) {
  const [f, setF] = useState({ vorname: k.vorname, nachname: k.nachname, email: k.email ?? '', telefon: k.telefon ?? '', position: k.position ?? '' });
  const [notiz, setNotiz] = useState('');
  useEffect(() => { setF({ vorname: k.vorname, nachname: k.nachname, email: k.email ?? '', telefon: k.telefon ?? '', position: k.position ?? '' }); }, [k]);
  const setze = (key: keyof typeof f) => (e: { target: { value: string } }) => setF(v => ({ ...v, [key]: e.target.value }));
  const deals = daten.deals.filter(d => d.kontaktIds.includes(k.id));
  const fus = useMemo(() => daten.followups.filter(x => x.status === 'offen' && (x.kontaktId === k.id || (x.bezug.art === 'kontakt' && x.bezug.id === k.id))), [daten.followups, k.id]);
  const speichern = async (e: FormEvent) => {
    e.preventDefault();
    const felder: Record<string, unknown> = {};
    for (const key of Object.keys(f) as (keyof typeof f)[]) if (f[key] !== (k[key] ?? '')) felder[key] = f[key] === '' ? null : f[key];
    if (!Object.keys(felder).length) return;
    await tue({ aktion: 'kontakt-teil', id: k.id, felder, stand: k.stand }, 'Kontakt gespeichert.');
  };
  const notizSpeichern = async (e: FormEvent) => {
    e.preventDefault();
    if (!notiz.trim()) return;
    if ((await tue({ aktion: 'aktivitaet', id: k.id, art: 'notiz', text: notiz.trim() }, 'Notiz festgehalten.')).ok) setNotiz('');
  };
  return (
    <Karte>
      <Ueberschrift rechts={<Knopf leise onClick={zu}>Zurück</Knopf>}>{name(k)}</Ueberschrift>
      {k.werbesperre && <Hinweis art="achtung">Werbesperre — keine werbliche Ansprache.</Hinweis>}
      {/* Brevo-Rückläufer und letzte Mail-Stufe (14.11.) — der Server liefert nur den Tag bzw. die Stufe aus sichtbaren Aktivitäten. */}
      {k.mailUnzustellbar && <Hinweis art="achtung">E-Mail-Adresse kam am {datumKurz(k.mailUnzustellbar)} als unzustellbar zurück — bitte die Adresse prüfen lassen.</Hinweis>}
      {k.letzteMail && <Zeile titel="Letzte Mail aus Brevo" rechts={<Chip farbe={k.letzteMail.stufe === 'bounce' || k.letzteMail.stufe === 'abgemeldet' ? LEUCHT.kritisch : LEUCHT.gut}>{MAIL_EREIGNIS_NAME[k.letzteMail.stufe]}</Chip>} unter={datumKurz(k.letzteMail.am)} />}
      {/* Geteilter Kontakt (auch an einer anderen Gesellschaft): der Server lehnt Stammdaten ab (403) — hier nur zur Anzeige. */}
      {k.geteilt && <Hinweis art="info">Dieser Kontakt gehört auch zu einer anderen Gesellschaft — die Stammdaten ändert die Inhaberin bzw. der Inhaber. Notizen und Aktivitäten kannst du festhalten.</Hinweis>}
      <form onSubmit={speichern}>
        <Feldzeile label="Vorname"><input style={eingabe} value={f.vorname} onChange={setze('vorname')} readOnly={k.geteilt} /></Feldzeile>
        <Feldzeile label="Nachname"><input style={eingabe} value={f.nachname} onChange={setze('nachname')} readOnly={k.geteilt} /></Feldzeile>
        <Feldzeile label="E-Mail"><input style={eingabe} type="email" value={f.email} onChange={setze('email')} readOnly={k.geteilt} /></Feldzeile>
        <Feldzeile label="Telefon"><input style={eingabe} type="tel" value={f.telefon} onChange={setze('telefon')} readOnly={k.geteilt} /></Feldzeile>
        <Feldzeile label="Position"><input style={eingabe} value={f.position} onChange={setze('position')} readOnly={k.geteilt} /></Feldzeile>
        {!k.geteilt && <Knopf haupt typ="submit">Speichern</Knopf>}
      </form>
      {daten.brevoSenden && k.email && !k.werbesperre && <VorlageSenden k={k} nachSenden={laden} onFertig={melde} />}
      {deals.length > 0 && <><Ueberschrift>Deals</Ueberschrift><Liste>{deals.map(d => <Zeile key={d.id} titel={d.titel} rechts={<Chip farbe={LEUCHT.business}>{stufeName(d.stufe)}</Chip>} onClick={() => oeffne(d.id)} />)}</Liste></>}
      <Ueberschrift>Notiz festhalten</Ueberschrift>
      <form onSubmit={notizSpeichern}>
        <Feldzeile label="Notiz"><textarea style={{ ...eingabe, minHeight: 88 }} value={notiz} onChange={e => setNotiz(e.target.value)} /></Feldzeile>
        <Knopf typ="submit">Festhalten</Knopf>
      </form>
      <Ueberschrift>Follow-ups</Ueberschrift>
      <FollowUps liste={fus} daten={daten} tue={tue} />
      <NeuesFollowUp bezug={{ art: 'kontakt', id: k.id }} kontaktId={k.id} tue={tue} />
      {k.aktivitaeten.length > 0 && (
        <>
          <Ueberschrift>Verlauf</Ueberschrift>
          <Liste>{[...k.aktivitaeten].sort((a, b) => (b.wann ?? b.am).localeCompare(a.wann ?? a.am)).slice(0, 30).map((a, i) => <Zeile key={`${a.am}-${i}`} umbrechen titel={a.text || a.art} unter={`${(a.wann ?? a.am).slice(0, 10)} · ${a.art}`} />)}</Liste>
        </>
      )}
    </Karte>
  );
}

function NeuesFollowUp({ bezug, kontaktId, tue }: { bezug: { art: 'kontakt' | 'chance'; id: string }; kontaktId?: string; tue: Tue }) {
  const [text, setText] = useState('');
  const [faellig, setFaellig] = useState(heute());
  const absenden = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    if ((await tue({ aktion: 'followup', was: 'anlegen', bezug, ...(kontaktId ? { kontaktId } : {}), art: 'sonstig', text: text.trim(), faellig }, 'Follow-up angelegt.')).ok) setText('');
  };
  return (
    <form onSubmit={absenden}>
      <Feldzeile label="Neues Follow-up"><input style={eingabe} value={text} onChange={e => setText(e.target.value)} /></Feldzeile>
      <Feldzeile label="Fällig"><input style={eingabe} type="date" value={faellig} onChange={e => setFaellig(e.target.value)} /></Feldzeile>
      <Knopf typ="submit">Anlegen</Knopf>
    </form>
  );
}
