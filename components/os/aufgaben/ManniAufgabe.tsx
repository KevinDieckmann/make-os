'use client';
// ─── Manni an Aufgaben (Paket C4, 28.09. spät) — Oberfläche ───────────────────
// Kevin: „Manni soll ihre eigenen Aufgaben und Stapel bekommen, die sie abarbeiten kann und wir freigeben.“
//  · `ZoeAufgabe` (in der Aufgabe): „An Manni geben“ (optional mit Hinweis), Status-Chip, „Manni jetzt arbeiten lassen“,
//    Vorschlag ansehen → Freigeben / Ablehnen (mit Grund) / Ablehnen und nochmal (mit Hinweis), Zurückholen.
//  · `ZoeAufgabenSicht` (Aufgaben › Ansicht „Manni“): was bei Manni liegt, nach Status; Knopf für den Lauf.
// Geschrieben wird nur über /api/aufgaben/zoe (Aufgaben-Schreibweg mit Verlauf); danach lädt der Kontext neu.
// Den Vorschlag sieht und entscheidet nur die Auftraggeberin. Nichts wird ohne Klick übernommen.
// 29.09. (#94–#97): Freigabe zeigt je Feld „alt → neu“ mit Häkchen (einzeln abwählbar, `FreigabeFelder` — auch im Stapel);
// hat jemand Status/Deadline seit dem Vorschlag geändert, steht es rot daneben und der Server sagt 409 statt zu überschreiben
// („trotzdem übernehmen“ nur ausdrücklich); in der Sicht „Manni“ je Charge (Lauf/Sammelfreigabe) „Charge rückgängig“.

import { hauch } from '@/lib/make-one/hauch';
import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { FARBE as C, SCHRIFT, TYP, LEUCHT } from '@/lib/make-one/design';
import { Karte, Knopf, Chip, Leer, Ueberschrift, feld, useRueckfrage } from '../ui';
import { useTasks } from '@/context/TasksContext';
import {
  manniAufgaben, auftraggeberinVon, darfAnManni, vorschlagZeile, vorschlagAenderungen, standAbweichung, nurGewaehlt, MANNI_STATUS_LABEL,
  type ManniVorschlagInhalt, type ManniStand, type ManniFeld, type ManniKonflikt,
} from '@/lib/aufgaben/manni';
import { grundVon } from '@/lib/aufgaben/struktur';
import type { AufgabenStatus, Task, TasksState, ManniStatus } from '@/types/tasks';
import { ownerLabel, type Person } from './hilfe';
import { assistentName } from '@/lib/make-one/assistent';

const MANNI_FARBE: Record<ManniStatus, string> = {
  offen: C.aktiv, in_arbeit: LEUCHT.puls, wartet_freigabe: LEUCHT.achtung, freigegeben: LEUCHT.gut, abgelehnt: C.inkLeise,
};
const mikro: CSSProperties = { fontFamily: SCHRIFT.text, fontSize: TYP.mikro, fontWeight: 600, letterSpacing: '.1em', textTransform: 'uppercase', color: C.inkLeise };

interface VorschlagSicht { id: string; zeit: string; status: string; titel: string; nachher: string; anlass: string | null; grund?: string; inhalt: ManniVorschlagInhalt | null; stand?: ManniStand | null; charge?: string | null }
interface Antwort { ok?: boolean; error?: string; ergebnis?: string; konflikt?: boolean; diff?: ManniKonflikt[]; bearbeitet?: unknown[]; uebersprungen?: { grund: string }[]; ohneKi?: string; rest?: number }

/**
 * Freigabe je Feld (#94): „alt → neu“ mit Häkchen. `aufgabe` = der jetzige Stand (fehlt er, nur „neu“). Was seit dem
 * Vorschlag geändert wurde (#95), steht rot daneben — abwählen oder bewusst überschreiben.
 */
export function FreigabeFelder({ inhalt, aufgabe, stand, eigene = [], bestand, gewaehlt, onWahl }: {
  inhalt: ManniVorschlagInhalt; aufgabe?: Task; stand?: ManniStand | null; eigene?: readonly AufgabenStatus[];
  /** Alle Aufgaben — entscheidet „Unteraufgaben“ oder „Checkliste“ (unterste Ebene, 01.10.). */ bestand?: readonly Task[];
  gewaehlt: ReadonlySet<ManniFeld>; onWahl: (f: ReadonlySet<ManniFeld>) => void;
}) {
  const zeilen = aufgabe ? vorschlagAenderungen(aufgabe, inhalt, eigene, bestand) : vorschlagAenderungen({ status: 'todo' }, inhalt, eigene).map(z => ({ ...z, alt: '' }));
  const konflikte = aufgabe ? standAbweichung(stand ?? null, aufgabe, inhalt, eigene) : [];
  return (
    <div role="group" aria-label="Was übernommen wird" style={{ display: 'grid', gap: 4 }}>
      <div style={{ ...mikro, marginBottom: 2 }}>Übernehmen — alt → neu</div>
      {zeilen.map(z => {
        const k = konflikte.find(x => x.feld === z.feld);
        const an = gewaehlt.has(z.feld);
        return (
          <label key={z.feld} style={{ display: 'grid', gridTemplateColumns: '24px 96px minmax(0,1fr)', gap: 8, alignItems: 'center', minHeight: 40, fontSize: TYP.bedien, color: an ? C.ink : C.inkLeise, cursor: 'pointer' }}>
            <input type="checkbox" checked={an} onChange={() => { const n = new Set(gewaehlt); if (an) n.delete(z.feld); else n.add(z.feld); onWahl(n); }} style={{ width: 20, height: 20, accentColor: C.aktiv }} />
            <span style={{ color: C.inkLeise }}>{z.label}</span>
            <span style={{ minWidth: 0, overflowWrap: 'anywhere', textDecoration: an ? 'none' : 'line-through' }}>
              {z.alt && <span style={{ color: C.inkDim }}>{z.alt} → </span>}<b style={{ fontWeight: 600 }}>{z.neu}</b>
              {k && <span role="note" style={{ display: 'block', color: LEUCHT.kritisch, fontSize: TYP.bedien }}>⚠ inzwischen geändert: beim Vorschlag {k.damals}, jetzt {k.jetzt}</span>}
            </span>
          </label>
        );
      })}
    </div>
  );
}
export const alleFelder = (v: ManniVorschlagInhalt): Set<ManniFeld> => new Set<ManniFeld>([...(v.entwurf ? ['notiz' as const] : []), ...(v.unteraufgaben?.length ? ['unteraufgaben' as const] : []), ...(v.status ? ['status' as const] : []), ...(v.deadline ? ['deadline' as const] : [])]);

async function senden(body: Record<string, unknown>): Promise<Antwort> {
  try {
    const r = await fetch('/api/aufgaben/manni', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return (await r.json().catch(() => ({ ok: false, error: `Antwort ${r.status}` }))) as Antwort;
  } catch { return { ok: false, error: 'nicht erreichbar' }; }
}

/** Ergebnis eines Laufs als ein Satz. */
export function laufSatz(d: Antwort): string {
  if (d.ok === false && d.error) return d.error;
  if (d.ohneKi) return `${assistentName()} hat nichts vorbereitet (${d.ohneKi}).`;
  const n = d.bearbeitet?.length ?? 0;
  const u = d.uebersprungen?.length ?? 0;
  return `${n ? `${assistentName()} hat ${n} Aufgabe${n === 1 ? '' : 'n'} vorbereitet — wartet auf Freigabe.` : `${assistentName()} hat nichts Neues vorbereitet.`}${u ? ` ${u} übersprungen (${d.uebersprungen![0].grund}).` : ''}${d.rest ? ` ${d.rest} noch offen.` : ''}`;
}

/** Der Vorschlag im Klartext — nur Text, keine Links/HTML (er stammt aus einem Modell und ggf. aus Fremdtext). */
function VorschlagInhalt({ v }: { v: ManniVorschlagInhalt }) {
  return (
    <div style={{ display: 'grid', gap: 8, fontSize: TYP.bedien, color: C.inkDim }}>
      <div style={{ color: C.ink }}>{v.zusammenfassung}</div>
      {v.entwurf && (
        <div>
          <div style={{ ...mikro, marginBottom: 4 }}>Entwurf für die Notiz</div>
          <div style={{ whiteSpace: 'pre-wrap', background: hauch(.03), border: `1px solid ${hauch(.06)}`, borderRadius: 10, padding: '10px 12px', maxHeight: 280, overflowY: 'auto', lineHeight: 1.5 }}>{v.entwurf}</div>
        </div>
      )}
      {!!v.unteraufgaben?.length && (
        <div>
          <div style={{ ...mikro, marginBottom: 4 }}>Unteraufgaben</div>
          <ul style={{ margin: 0, paddingLeft: 18 }}>{v.unteraufgaben.map(u => <li key={u}>{u}</li>)}</ul>
        </div>
      )}
      {(v.status || v.deadline) && (
        <div>{v.status && <>Status → <b style={{ color: C.ink }}>{grundVon(v.status).label}</b></>}{v.status && v.deadline && ' · '}{v.deadline && <>Deadline → <b style={{ color: C.ink }}>{v.deadline.slice(8, 10)}.{v.deadline.slice(5, 7)}.{v.deadline.slice(0, 4)}</b></>}</div>
      )}
      {v.begruendung && <div style={{ fontSize: TYP.bedien, color: C.inkLeise }}>Warum: {v.begruendung}</div>}
    </div>
  );
}

/** In der Aufgabe: Manni geben, Stand sehen, Vorschlag freigeben oder ablehnen. */
export function ManniAufgabe({ task: t, ich, personen }: { task: Task; ich: string; personen: readonly Person[] }) {
  const { rehydrate, state } = useTasks();
  const [gewaehlt, setGewaehlt] = useState<ReadonlySet<ManniFeld>>(new Set());
  const [konflikt, setKonflikt] = useState<ManniKonflikt[] | null>(null);
  const [hinweisAuf, setHinweisAuf] = useState(false);
  const [hinweis, setHinweis] = useState('');
  const [grund, setGrund] = useState('');
  const [meldung, setMeldung] = useState('');
  const [vorschlag, setVorschlag] = useState<VorschlagSicht | null>(null);
  const [ki, setKi] = useState(true);
  const status = t.zoe?.status;
  const auftraggeberin = auftraggeberinVon(t);
  const meins = !!auftraggeberin && auftraggeberin === ich;

  const laden = useCallback(async () => {
    try {
      const d = await fetch(`/api/aufgaben/manni?id=${encodeURIComponent(t.id)}`, { cache: 'no-store' }).then(r => r.json());
      setKi(d?.ki !== false);
      setVorschlag(d?.vorschlag ?? null);
      if (d?.vorschlag?.inhalt) setGewaehlt(alleFelder(d.vorschlag.inhalt));
      setKonflikt(null);
    } catch { /* offline — Knöpfe bleiben, der Server entscheidet */ }
  }, [t.id]);
  useEffect(() => { setMeldung(''); setHinweisAuf(false); setHinweis(''); setGrund(''); }, [t.id]);
  useEffect(() => { if (status) void laden(); else setVorschlag(null); }, [status, t.zoe?.stapelId, laden]);

  const tun = async (body: Record<string, unknown>, erfolg: string) => {
    const d = await senden({ ...body, id: t.id });
    setMeldung(d.ok ? (d.ergebnis ?? (body.aktion === 'arbeiten' ? laufSatz(d) : erfolg)) : (d.error ?? 'Nicht gespeichert.'));
    setKonflikt(!d.ok && d.diff?.length ? d.diff : null);
    if (!d.ok && d.diff?.length) return; // nichts übernommen — Häkchen bleiben, der Konflikt steht daneben
    if (d.ok) { setHinweis(''); setHinweisAuf(false); setGrund(''); }
    await rehydrate();
    await laden();
  };

  const hinweisFeld = (
    <input value={hinweis} onChange={e => setHinweis(e.target.value)} maxLength={1000} aria-label={`Hinweis an ${assistentName()}`}
      placeholder={`Hinweis an ${assistentName()} (optional) — worauf soll sie achten?`} style={{ ...feld, fontSize: TYP.bedien, padding: '8px 12px', marginTop: 8 }} />
  );

  return (
    <div style={{ marginTop: 16, paddingTop: 12, borderTop: `1px solid ${hauch(.06)}` }}>
      <div style={{ ...mikro, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
        <span>{assistentName()}</span>
        {status && <Chip farbe={MANNI_FARBE[status]}>{MANNI_STATUS_LABEL[status]}</Chip>}
        {status && auftraggeberin && <span style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 400 }}>für {ownerLabel(auftraggeberin, personen)}</span>}
      </div>

      {darfAnManni(t) && (
        <>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <Knopf onClick={() => tun({ aktion: 'geben', ...(hinweis.trim() ? { hinweis: hinweis.trim() } : {}) }, `Liegt jetzt bei ${assistentName()} — sie bereitet einen Vorschlag vor.`)}>
              {status === 'abgelehnt' ? `Nochmal an ${assistentName()} geben` : status === 'freigegeben' ? `Wieder an ${assistentName()} geben` : `An ${assistentName()} geben`}
            </Knopf>
            {!hinweisAuf && <button onClick={() => setHinweisAuf(true)} className="fassbar" style={{ background: 'none', border: 'none', color: C.inkLeise, cursor: 'pointer', fontFamily: SCHRIFT.text, fontSize: TYP.bedien }}>+ Hinweis</button>}
          </div>
          {hinweisAuf && hinweisFeld}
          {!status && <div style={{ fontSize: TYP.bedien, color: C.inkLeise, marginTop: 6 }}>{assistentName()} bereitet vor (Entwurf, Unteraufgaben, Status/Deadline) — übernommen wird erst nach deiner Freigabe. Sie schickt nichts nach außen.</div>}
        </>
      )}

      {status === 'offen' && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {meins && <Knopf aus={!ki} onClick={() => tun({ aktion: 'arbeiten', max: 1 }, '')}>{assistentName()} jetzt arbeiten lassen</Knopf>}
          {meins && <Knopf leise onClick={() => tun({ aktion: 'zurueck' }, `Von ${assistentName()} zurückgeholt.`)}>Zurückholen</Knopf>}
          {!ki && <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>{assistentName()} kann gerade nicht arbeiten (kein Modell verfügbar).</span>}
        </div>
      )}

      {status === 'in_arbeit' && <div style={{ fontSize: TYP.bedien, color: C.inkDim }}>{assistentName()} arbeitet gerade daran …</div>}

      {status === 'wartet_freigabe' && !meins && (
        <div style={{ fontSize: TYP.bedien, color: C.inkDim }}>Wartet auf die Freigabe von {auftraggeberin ? ownerLabel(auftraggeberin, personen) : 'der Auftraggeberin'}.</div>
      )}
      {status === 'wartet_freigabe' && meins && (
        vorschlag?.inhalt && vorschlag.status === 'offen' ? (
          <div style={{ display: 'grid', gap: 10 }}>
            <VorschlagInhalt v={vorschlag.inhalt} />
            <FreigabeFelder inhalt={vorschlag.inhalt} aufgabe={t} stand={vorschlag.stand} eigene={state.statusEigen ?? []} bestand={state.tasks} gewaehlt={gewaehlt} onWahl={setGewaehlt} />
            <input value={grund} onChange={e => setGrund(e.target.value)} maxLength={400} aria-label="Grund fürs Ablehnen"
              placeholder={`Grund fürs Ablehnen (optional) — ${assistentName()} lernt daraus`} style={{ ...feld, fontSize: TYP.bedien, padding: '8px 12px' }} />
            {hinweisAuf && hinweisFeld}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <Knopf farbe={LEUCHT.gut} aus={!gewaehlt.size} onClick={() => tun({ aktion: 'freigeben', stapelId: vorschlag.id, eingabe: nurGewaehlt(vorschlag.inhalt!, gewaehlt) }, 'Übernommen.')}>{gewaehlt.size === alleFelder(vorschlag.inhalt).size ? 'Freigeben' : `Auswahl freigeben (${gewaehlt.size})`}</Knopf>
              {konflikt && <Knopf farbe={LEUCHT.kritisch} onClick={() => tun({ aktion: 'freigeben', stapelId: vorschlag.id, eingabe: nurGewaehlt(vorschlag.inhalt!, gewaehlt), trotzdem: true }, 'Übernommen (überschrieben).')}>Trotzdem übernehmen</Knopf>}
              <Knopf leise onClick={() => tun({ aktion: 'ablehnen', stapelId: vorschlag.id, ...(grund.trim() ? { grund: grund.trim() } : {}) }, 'Abgelehnt.')}>Ablehnen</Knopf>
              <Knopf leise onClick={() => (hinweisAuf
                ? tun({ aktion: 'ablehnen', stapelId: vorschlag.id, nochmal: true, ...(grund.trim() ? { grund: grund.trim() } : {}), ...(hinweis.trim() ? { hinweis: hinweis.trim() } : {}) }, `Abgelehnt — ${assistentName()} versucht es noch einmal.`)
                : setHinweisAuf(true))}>{hinweisAuf ? 'Ablehnen und nochmal' : 'Nochmal mit Hinweis …'}</Knopf>
            </div>
            <div style={{ fontSize: TYP.bedien, color: C.inkLeise }}>Freigeben übernimmt: {vorschlagZeile(vorschlag.inhalt)}. Auch im Stapel unter Aufträge & Freigaben.</div>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', fontSize: TYP.bedien, color: C.inkDim }}>
            <span>{vorschlag ? `Der Vorschlag ist ${vorschlag.status === 'freigegeben' ? 'schon freigegeben' : 'nicht mehr offen'}.` : 'Vorschlag wird geladen …'}</span>
            {vorschlag && <Knopf leise onClick={() => tun({ aktion: 'zurueck' }, `Von ${assistentName()} zurückgeholt.`)}>Zurückholen</Knopf>}
          </div>
        )
      )}

      {status === 'abgelehnt' && meins && vorschlag?.grund && <div style={{ fontSize: TYP.bedien, color: C.inkLeise, marginTop: 6 }}>Abgelehnt: {vorschlag.grund}</div>}
      {meldung && <div role="status" style={{ fontSize: TYP.bedien, color: C.inkDim, marginTop: 8 }}>{meldung}</div>}
    </div>
  );
}

/** Aufgaben › „Manni“: was bei Manni liegt. Die Kachel „wartet auf Freigabe“ im Überblick nimmt `manniAufgaben(state).wartet`. */
export function ManniAufgabenSicht({ state, personen, ich, offenId, onOeffnen, i = 1 }: {
  state: TasksState; personen: readonly Person[]; ich: string; offenId: string | null; onOeffnen: (id: string) => void; i?: number;
}) {
  const { rehydrate } = useTasks();
  const [meldung, setMeldung] = useState('');
  const [ki, setKi] = useState(true);
  const { bestaetigen, dialog } = useRueckfrage();
  useEffect(() => { fetch('/api/aufgaben/manni', { cache: 'no-store' }).then(r => r.json()).then(d => setKi(d?.ki !== false)).catch(() => {}); }, []);
  const s = manniAufgaben(state);
  const meineOffen = s.offen.filter(t => auftraggeberinVon(t) === ich).length;
  // Chargen (#97): was ein Lauf bzw. eine Sammelfreigabe übernommen hat — gemeinsam zurücknehmen.
  const [chargen, setChargen] = useState<{ charge: string; art: 'lauf' | 'sammel'; am: string; eintraege: { stapelId: string; aufgabeId: string; titel: string; zurueck: boolean }[] }[]>([]);
  const chargenLaden = useCallback(() => { fetch('/api/aufgaben/manni?chargen=1', { cache: 'no-store' }).then(r => r.json()).then(d => setChargen(Array.isArray(d?.chargen) ? d.chargen : [])).catch(() => {}); }, []);
  useEffect(() => { chargenLaden(); }, [chargenLaden, s.freigegeben.length]);
  const chargeZurueck = async (charge: string, n: number) => {
    if (!(await bestaetigen({ titel: `Die ${n} Übernahme${n === 1 ? '' : 'n'} dieser Charge zurücknehmen?`, text: 'Felder, die inzwischen jemand geändert hat, bleiben.', ja: 'Zurücknehmen' }))) return;
    const d = await fetch('/api/aufgaben/manni', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ aktion: 'charge-zurueck', charge }) }).then(r => r.json()).catch(() => ({ ok: false, error: 'nicht erreichbar' }));
    const b = d?.bericht as { zurueck: number; teilweise: { titel: string; grund: string }[] } | undefined;
    setMeldung(d?.ok && b ? `${b.zurueck} zurückgenommen.${b.teilweise.length ? ` ${b.teilweise.map(x => `„${x.titel}“: ${x.grund}`).join(' · ')}` : ''}` : (d?.error ?? 'Nicht zurückgenommen.'));
    await rehydrate();
    chargenLaden();
  };
  const arbeiten = async () => {
    const d = await senden({ aktion: 'arbeiten' });
    setMeldung(laufSatz(d));
    await rehydrate();
  };
  const gruppe = (titel: string, liste: Task[], leer?: string) => (
    <div style={{ marginTop: 12 }}>
      <div style={{ ...mikro, marginBottom: 4 }}>{titel} · {liste.length}</div>
      {!liste.length && leer && <Leer>{leer}</Leer>}
      {liste.map(t => {
        const a = auftraggeberinVon(t);
        return (
          <button key={t.id} onClick={() => onOeffnen(t.id)} className="fassbar" style={{
            display: 'flex', width: '100%', alignItems: 'center', gap: 10, textAlign: 'left', padding: '9px 6px', background: offenId === t.id ? hauch(.04) : 'none',
            border: 'none', borderBottom: `1px solid ${hauch(.05)}`, cursor: 'pointer', fontFamily: SCHRIFT.text, color: C.ink,
          }}>
            <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: TYP.bedien }}>{t.title}</span>
            {a && <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>{ownerLabel(a, personen)}</span>}
            <Chip farbe={MANNI_FARBE[t.zoe!.status]}>{MANNI_STATUS_LABEL[t.zoe!.status]}</Chip>
          </button>
        );
      })}
    </div>
  );
  return (
    <Karte i={i} akzent={s.wartet.length ? LEUCHT.achtung : undefined}>
      <Ueberschrift farbe={s.wartet.length ? LEUCHT.achtung : C.inkLeise} rechts={<Knopf aus={!ki || !meineOffen} onClick={arbeiten}>{assistentName()} jetzt arbeiten lassen</Knopf>}>Bei {assistentName()}</Ueberschrift>
      <div style={{ fontSize: TYP.bedien, color: C.inkLeise }}>{assistentName()} bereitet vor, ihr gebt frei. Sie schickt nichts nach außen und löscht nichts.{!ki ? ' Gerade ist kein Modell verfügbar.' : meineOffen ? ` ${meineOffen} deiner Aufgaben warten auf ihren Lauf.` : ''}</div>
      {meldung && <div role="status" style={{ fontSize: TYP.bedien, color: C.inkDim, marginTop: 8 }}>{meldung}</div>}
      {!s.alle.length && <Leer>Noch keine Aufgabe bei {assistentName()}. In einer Aufgabe „An {assistentName()} geben“ tippen.</Leer>}
      {s.alle.length > 0 && (
        <>
          {gruppe('Wartet auf Freigabe', s.wartet, 'Nichts wartet.')}
          {gruppe(`Bei ${assistentName()}`, [...s.inArbeit, ...s.offen], 'Nichts offen.')}
          {s.abgelehnt.length > 0 && gruppe('Abgelehnt', s.abgelehnt)}
          {s.freigegeben.length > 0 && gruppe('Zuletzt freigegeben', s.freigegeben.slice(0, 10))}
        </>
      )}
      {chargen.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <div style={{ ...mikro, marginBottom: 4 }}>Chargen · gemeinsam zurücknehmen</div>
          {chargen.slice(0, 8).map(c => {
            const offen = c.eintraege.filter(e => !e.zurueck).length;
            return (
              <div key={c.charge} style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', padding: '8px 2px', borderBottom: `1px solid ${hauch(.05)}`, fontSize: TYP.bedien }}>
                <span style={{ color: C.ink }}>{c.art === 'sammel' ? 'Sammelfreigabe' : `${assistentName()}-Lauf`} · {new Date(c.am).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' })}</span>
                <span style={{ color: C.inkLeise, fontSize: TYP.bedien, flex: 1, minWidth: 0 }}>{c.eintraege.length} Übernahme{c.eintraege.length === 1 ? '' : 'n'}{offen < c.eintraege.length ? ` · ${c.eintraege.length - offen} zurückgenommen` : ''}</span>
                {offen > 0 ? <Knopf leise onClick={() => chargeZurueck(c.charge, offen)}>Charge rückgängig</Knopf> : <span style={{ fontSize: TYP.bedien, color: LEUCHT.gut }}>zurückgenommen ✓</span>}
              </div>
            );
          })}
        </div>
      )}
      {dialog}
    </Karte>
  );
}
