'use client';

// Chat zu zweit (28.11.) — Seite /os/familie/chat (`ChatView`) und kleine Karte für Heute / Wir zwei (`ChatKarte`).
// Daten nur über /api/familie/chat. Neues kommt über langes Warten (`?warte=<stand>`, ≤ 25 s je Anfrage, nur solange die Seite sichtbar ist) —
// kein Abfragen im Sekundentakt. Gesendet wird mit eigener Kennung (`ch-<uuid>`), eine Wiederholung nach Funkloch bleibt EINE Nachricht.
// Nachrichten gehen nie an die KI; die Glocke nennt nur „Neue Nachricht im Chat“.
// Dringend: eigene Glocke, oben angeheftet und pulsierend, bis die andere Person „Gesehen — ich kümmere mich“ tippt.
// Aufgabe aus Nachricht: kleines Formular (Titel, wer, bis wann) → Aufgabe über den EINEN Aufgaben-Schreibweg (Server).
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { Seite, Karte, Ueberschrift, Knopf, Hinweis, Leerzustand, eingabe, useRueckfrage } from '../ui';
import { FARBE as C, TYP, LEUCHT } from '@/lib/make-one/design';
import { WEG } from '@/lib/wege';
import { CHAT_GRENZEN, dringendOffen, type ChatNachricht } from '@/lib/familie/chat';

interface Antwort {
  ok: boolean; fehler?: string; person: string; mitglieder: { person: string; name: string }[];
  nachrichten: ChatNachricht[]; gelesen: Record<string, string>; aelter: string | null; stand: string; ungelesen: number; dringend: number;
}

const zeit = (iso: string) => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' });
const tag = (iso: string) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date(iso));
function tagName(t: string) {
  const heute = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());
  const gestern = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date(Date.now() - 864e5));
  if (t === heute) return 'Heute';
  if (t === gestern) return 'Gestern';
  return new Date(`${t}T12:00:00Z`).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
}
const neueId = () => `ch-${crypto.randomUUID()}`;

async function post(body: Record<string, unknown>): Promise<{ status: number; j: Partial<Antwort> & { fehler?: string } }> {
  try {
    const r = await fetch('/api/familie/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: r.status, j: await r.json().catch(() => ({})) };
  } catch { return { status: 0, j: {} }; }
}

/** Laden + langes Warten auf Neues, solange die Seite sichtbar ist. */
function useChat() {
  const [d, setD] = useState<Antwort | null | undefined>(undefined);
  const stand = useRef<string | null>(null);
  const setze = useCallback((x: Antwort) => { stand.current = x.stand; setD(x); }, []);
  useEffect(() => {
    let aus = false;
    let ctl: AbortController | null = null;
    let pause = 1_000;
    const lauf = async () => {
      while (!aus) {
        if (document.visibilityState !== 'visible') { await new Promise(r => setTimeout(r, 2_000)); continue; }
        ctl = new AbortController();
        const url = stand.current ? `/api/familie/chat?warte=${encodeURIComponent(stand.current)}` : '/api/familie/chat';
        try {
          const r = await fetch(url, { cache: 'no-store', signal: ctl.signal });
          if (r.status === 401 || r.status === 403) { const j = await r.json().catch(() => ({})); if (!aus) setD({ ok: false, fehler: j.fehler } as Antwort); return; }
          const j: Antwort = await r.json();
          if (!aus && j.ok) setze(j);
          pause = 1_000;
        } catch {
          if (aus) return;
          await new Promise(r => setTimeout(r, pause));
          pause = Math.min(pause * 2, 60_000);
        }
      }
    };
    void lauf();
    return () => { aus = true; ctl?.abort(); };
  }, [setze]);
  return { d, setze };
}

export function ChatView() {
  const { d, setze } = useChat();
  const [text, setText] = useState('');
  const [antwortAuf, setAntwortAuf] = useState<ChatNachricht | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const rueckfrage = useRueckfrage();
  const [wartend, setWartend] = useState<{ id: string; text: string; antwortAuf?: string; dringend?: true } | null>(null);
  const [dringend, setDringend] = useState(false);
  const [aufgabe, setAufgabe] = useState<{ n: ChatNachricht; titel: string; wer: string; datum: string } | null>(null);
  const [aufgabeLaeuft, setAufgabeLaeuft] = useState(false);
  const [aeltere, setAeltere] = useState<ChatNachricht[]>([]);
  const [aelterVon, setAelterVon] = useState<string | null | undefined>(undefined);
  const unten = useRef<HTMLDivElement>(null);
  const anzahl = d?.nachrichten?.length ?? 0;

  // Nach unten, sobald etwas Neues kommt; gelesen melden, wenn die Seite offen ist.
  useEffect(() => { unten.current?.scrollIntoView({ block: 'end' }); }, [anzahl, wartend]);
  const letzteFremde = d?.ok ? [...d.nachrichten].reverse().find(n => n.von !== d.person)?.am : undefined;
  useEffect(() => {
    if (!d?.ok || !letzteFremde) return;
    if ((d.gelesen[d.person] ?? '') >= letzteFremde) return;
    void post({ aktion: 'gelesen', bis: letzteFremde }).then(r => { if (r.j.ok) setze(r.j as Antwort); });
  }, [d, letzteFremde, setze]);

  const senden = async (e?: FormEvent) => {
    e?.preventDefault();
    const t = text.trim();
    if (!t || wartend) return;
    if (t.length > CHAT_GRENZEN.text) { setFehler(`Höchstens ${CHAT_GRENZEN.text} Zeichen je Nachricht.`); return; }
    const w = { id: neueId(), text: t, antwortAuf: antwortAuf?.id, ...(dringend ? { dringend: true as const } : {}) };
    setWartend(w); setFehler(null);
    // Bis zu drei Versuche mit derselben Kennung — der Server legt sie nur einmal an.
    for (let n = 0; n < 3; n++) {
      const r = await post({ aktion: 'senden', ...w });
      if (r.j.ok) { setze(r.j as Antwort); setText(''); setAntwortAuf(null); setDringend(false); setWartend(null); return; }
      if (r.status && r.status !== 429 && r.status < 500) { setFehler(r.j.fehler ?? 'Nicht gesendet.'); setWartend(null); return; }
      await new Promise(res => setTimeout(res, 1_500 * (n + 1)));
    }
    setFehler('Gerade keine Verbindung — deine Nachricht steht noch im Feld. Bitte gleich noch einmal senden.');
    setWartend(null);
  };

  const entfernen = async (n: ChatNachricht) => {
    if (!await rueckfrage.bestaetigen({ titel: 'Diese Nachricht entfernen?', text: 'Sie verschwindet für euch beide.', ja: 'Entfernen', gefahr: true })) return;
    const r = await post({ aktion: 'entfernen', id: n.id });
    if (r.j.ok) setze(r.j as Antwort); else setFehler(r.j.fehler ?? 'Nicht entfernt.');
  };

  const bestaetigen = async (n: ChatNachricht) => {
    const r = await post({ aktion: 'bestaetigen', id: n.id });
    if (r.j.ok) setze(r.j as Antwort); else setFehler(r.j.fehler ?? 'Nicht bestätigt.');
  };

  const aufgabeOeffnen = (n: ChatNachricht) => {
    const erste = n.text.split('\n')[0];
    setAufgabe({ n, titel: erste.length > 120 ? `${erste.slice(0, 119)}…` : erste, wer: d?.ok ? d.person : '', datum: '' });
  };
  const aufgabeAnlegen = async (e: FormEvent) => {
    e.preventDefault();
    if (!aufgabe || aufgabeLaeuft || !aufgabe.titel.trim()) return;
    setAufgabeLaeuft(true);
    const r = await post({ aktion: 'aufgabe', id: aufgabe.n.id, titel: aufgabe.titel, wer: aufgabe.wer, ...(aufgabe.datum ? { datum: aufgabe.datum } : {}) });
    setAufgabeLaeuft(false);
    if (r.j.ok) { setze(r.j as Antwort); setAufgabe(null); setFehler(null); } else setFehler(r.j.fehler ?? 'Die Aufgabe ließ sich nicht anlegen.');
  };

  const aelterLaden = async () => {
    const vor = aelterVon === undefined ? d?.aelter : aelterVon;
    if (!vor) return;
    const r = await fetch(`/api/familie/chat?vor=${vor}`, { cache: 'no-store' }).then(x => x.json()).catch(() => null) as Antwort | null;
    if (!r?.ok) return;
    // `vor` = frühester schon geladener Monat → die Antwort bringt die zwei Monate davor.
    setAeltere(a => [...r.nachrichten, ...a].filter((n, i, l) => l.findIndex(x => x.id === n.id) === i));
    setAelterVon(r.aelter);
  };

  const taste = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void senden(); }
  };

  if (d === undefined) return <Seite titel="Chat"><Karte><span style={{ color: C.inkDim, fontSize: TYP.body }}>Lädt …</span></Karte></Seite>;
  if (!d?.ok) return <Seite titel="Chat"><Hinweis art="info">{d?.fehler ?? 'Der Chat ist gerade nicht erreichbar.'}</Hinweis></Seite>;

  const name = (p: string) => d.mitglieder.find(m => m.person === p)?.name ?? 'Gelöschtes Konto';
  const andere = d.mitglieder.filter(m => m.person !== d.person);
  const alle = [...aeltere.filter(a => !d.nachrichten.some(n => n.id === a.id)), ...d.nachrichten];
  const nachId = new Map(alle.map(n => [n.id, n]));
  const nochAelter = aelterVon === undefined ? d.aelter : aelterVon;
  // Gelesen-Haken: meine letzte Nachricht, die die andere Person gelesen hat.
  const gelesenVonAnderen = andere.map(a => d.gelesen[a.person] ?? '').sort()[0] ?? '';
  const meineGelesen = [...alle].reverse().find(n => n.von === d.person && !n.entfernt && gelesenVonAnderen >= n.am)?.id;

  const offenDringend = dringendOffen(alle, d.person);
  const knopf = { background: 'none', border: 0, color: C.inkLeise, cursor: 'pointer', fontSize: TYP.bedien, padding: '6px 2px' } as const;

  let letzterTag = '';
  return (
    <Seite titel="Chat" unter={andere.length ? `mit ${andere.map(a => a.name).join(' und ')}` : undefined}
      rechts={<Link href={WEG.familie('wir')} style={{ fontSize: TYP.bedien, color: C.inkDim, textDecoration: 'none' }}>Wir zwei ›</Link>}>
      {rueckfrage.dialog}
      {offenDringend.length > 0 && (
        <Karte ton={LEUCHT.kritisch}>
          <Ueberschrift farbe={LEUCHT.kritisch}>Dringend</Ueberschrift>
          <div style={{ display: 'grid', gap: 8, marginTop: 6 }}>
            {offenDringend.map(n => (
              <div key={n.id} className="krit-puls" style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', padding: '10px 12px', borderRadius: 12, border: `1px solid ${LEUCHT.kritisch}66`, background: `${LEUCHT.kritisch}14` }}>
                <span style={{ flex: '1 1 220px', color: C.ink, fontSize: TYP.body, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                  <b>{name(n.von)}</b> · {zeit(n.am)} — {n.text}
                </span>
                <Knopf haupt onClick={() => bestaetigen(n)}>Gesehen — ich kümmere mich</Knopf>
                {!n.aufgabeId && <Knopf leise onClick={() => aufgabeOeffnen(n)}>Als Aufgabe</Knopf>}
              </div>
            ))}
          </div>
        </Karte>
      )}
      <Karte>
        <div style={{ display: 'grid', gap: 6, maxHeight: 'min(64vh, 720px)', overflowY: 'auto', paddingRight: 4 }} aria-live="polite">
          {nochAelter && <div style={{ textAlign: 'center' }}><Knopf leise onClick={aelterLaden}>Ältere Nachrichten</Knopf></div>}
          {!alle.length && !wartend && (
            <Leerzustand symbol="💬" titel="Noch keine Nachrichten">
              {andere.length ? 'Schreibt euch hier — nur ihr zwei seht den Chat.' : 'Sobald eine zweite Person im Haushalt ist, könnt ihr euch hier schreiben.'}
            </Leerzustand>
          )}
          {alle.map(n => {
            const t = tag(n.am);
            const neuerTag = t !== letzterTag;
            letzterTag = t;
            const ich = n.von === d.person;
            const bezug = n.antwortAuf ? nachId.get(n.antwortAuf) : undefined;
            return (
              <div key={n.id} id={n.id}>
                {neuerTag && <div style={{ textAlign: 'center', color: C.inkLeise, fontSize: TYP.mikro, margin: '10px 0 4px', textTransform: 'uppercase', letterSpacing: '.06em' }}>{tagName(t)}</div>}
                <div style={{ display: 'flex', justifyContent: ich ? 'flex-end' : 'flex-start' }}>
                  <div style={{
                    maxWidth: 'min(78%, 560px)', padding: '8px 12px', borderRadius: 14,
                    background: ich ? `${LEUCHT.beziehung}26` : 'rgba(255,255,255,.05)',
                    border: `1px solid ${n.dringend && !n.entfernt ? `${LEUCHT.kritisch}99` : ich ? `${LEUCHT.beziehung}55` : 'rgba(255,255,255,.08)'}`,
                  }}>
                    {n.dringend && !n.entfernt && (
                      <div style={{ color: LEUCHT.kritisch, fontSize: TYP.mikro, textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 2 }}>
                        Dringend{n.bestaetigt ? ` · gesehen von ${n.bestaetigt.von === d.person ? 'dir' : name(n.bestaetigt.von)} ${zeit(n.bestaetigt.am)}` : ich ? ' · noch nicht gesehen' : ''}
                      </div>
                    )}
                    {!ich && andere.length > 1 && <div style={{ color: C.inkDim, fontSize: TYP.bedien, marginBottom: 2 }}>{name(n.von)}</div>}
                    {bezug && <div style={{ borderLeft: `2px solid ${C.inkLeise}`, paddingLeft: 8, marginBottom: 4, color: C.inkDim, fontSize: TYP.bedien, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{bezug.entfernt ? 'Nachricht entfernt' : bezug.text}</div>}
                    {n.entfernt
                      ? <span style={{ color: C.inkLeise, fontStyle: 'italic', fontSize: TYP.body }}>Nachricht entfernt</span>
                      : <span style={{ color: C.ink, fontSize: TYP.body, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{n.text}</span>}
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', marginTop: 4, color: C.inkLeise, fontSize: TYP.bedien }}>
                      {!n.entfernt && <button type="button" onClick={() => setAntwortAuf(n)} style={knopf}>Antworten</button>}
                      {!n.entfernt && !n.aufgabeId && <button type="button" onClick={() => aufgabeOeffnen(n)} style={knopf}>Als Aufgabe</button>}
                      {n.aufgabeId && <Link href={WEG.aufgabe(n.aufgabeId)} style={{ ...knopf, color: LEUCHT.beziehung, textDecoration: 'none' }}>Aufgabe ›</Link>}
                      {ich && !n.entfernt && <button type="button" onClick={() => entfernen(n)} style={knopf}>Entfernen</button>}
                      <span>{zeit(n.am)}{n.bearbeitetAm ? ' · bearbeitet' : ''}{n.id === meineGelesen ? ' · gelesen' : ''}</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
          {wartend && (
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <div style={{ maxWidth: 'min(78%, 560px)', padding: '8px 12px', borderRadius: 14, background: `${LEUCHT.beziehung}14`, border: `1px dashed ${LEUCHT.beziehung}55`, color: C.inkDim, fontSize: TYP.body, whiteSpace: 'pre-wrap' }}>
                {wartend.text}<div style={{ textAlign: 'right', fontSize: TYP.bedien, color: C.inkLeise }}>wird gesendet …</div>
              </div>
            </div>
          )}
          <div ref={unten} />
        </div>
        {fehler && <div style={{ marginTop: 10 }}><Hinweis art="kritisch">{fehler}</Hinweis></div>}
        {aufgabe && (
          <form onSubmit={aufgabeAnlegen} style={{ display: 'grid', gap: 8, marginTop: 10, padding: 12, borderRadius: 12, border: `1px solid ${LEUCHT.beziehung}44` }}>
            <div style={{ color: C.inkDim, fontSize: TYP.bedien }}>Aufgabe aus der Nachricht — der Text kommt in die Beschreibung.</div>
            <input value={aufgabe.titel} onChange={e => setAufgabe({ ...aufgabe, titel: e.target.value })} maxLength={300} aria-label="Titel der Aufgabe" style={{ ...eingabe, fontSize: 16 }} />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <select value={aufgabe.wer} onChange={e => setAufgabe({ ...aufgabe, wer: e.target.value })} aria-label="Wer kümmert sich" style={{ ...eingabe, fontSize: 16, flex: '1 1 140px' }}>
                {d.mitglieder.map(m => <option key={m.person} value={m.person}>{m.person === d.person ? 'Ich' : m.name}</option>)}
              </select>
              <input type="date" value={aufgabe.datum} onChange={e => setAufgabe({ ...aufgabe, datum: e.target.value })} aria-label="Bis wann" style={{ ...eingabe, fontSize: 16, flex: '1 1 140px' }} />
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <Knopf leise onClick={() => setAufgabe(null)}>Abbrechen</Knopf>
              <Knopf haupt typ="submit" aus={!aufgabe.titel.trim() || aufgabeLaeuft}>Aufgabe anlegen</Knopf>
            </div>
          </form>
        )}
        {antwortAuf && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 10, color: C.inkDim, fontSize: TYP.bedien }}>
            <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Antwort auf: {antwortAuf.text}</span>
            <Knopf leise onClick={() => setAntwortAuf(null)}>×</Knopf>
          </div>
        )}
        {andere.length > 0 && (
          <form onSubmit={senden} style={{ display: 'flex', gap: 8, alignItems: 'flex-end', marginTop: 10 }}>
            <textarea value={text} onChange={e => setText(e.target.value)} onKeyDown={taste} rows={2} maxLength={CHAT_GRENZEN.text}
              placeholder="Nachricht …" aria-label="Nachricht" style={{ ...eingabe, flex: 1, resize: 'vertical', minHeight: 48, fontSize: 16 }} />
            <button type="button" onClick={() => setDringend(x => !x)} aria-pressed={dringend} title="Dringend: eigene Meldung, oben angeheftet bis gesehen"
              style={{ minHeight: 48, minWidth: 44, padding: '0 12px', borderRadius: 12, cursor: 'pointer', fontSize: TYP.bedien,
                background: dringend ? `${LEUCHT.kritisch}26` : 'transparent', color: dringend ? LEUCHT.kritisch : C.inkDim, border: `1px solid ${dringend ? `${LEUCHT.kritisch}88` : 'rgba(255,255,255,.12)'}` }}>
              ! Dringend
            </button>
            <Knopf haupt typ="submit" aus={!text.trim() || !!wartend}>Senden</Knopf>
          </form>
        )}
      </Karte>
    </Seite>
  );
}

/** Kleine Karte: ungelesen + letzte Nachricht, Sprung in den Chat. Lädt einmal (kein Warten). */
export function ChatKarte({ i = 0, titel }: { i?: number; titel?: string }) {
  const [d, setD] = useState<Antwort | null | undefined>(undefined);
  useEffect(() => { fetch('/api/familie/chat', { cache: 'no-store' }).then(x => x.json()).then(x => setD(x?.ok ? x : null)).catch(() => setD(null)); }, []);
  if (!d) return null;
  const andere = d.mitglieder.filter(m => m.person !== d.person);
  if (!andere.length) return null;
  const letzte = [...d.nachrichten].reverse().find(n => !n.entfernt);
  const wer = letzte ? (letzte.von === d.person ? 'Du' : d.mitglieder.find(m => m.person === letzte.von)?.name ?? '') : '';
  return (
    <Karte i={i}>
      <Ueberschrift farbe={LEUCHT.beziehung} rechts={d.dringend ? <span className="krit-puls" style={{ color: LEUCHT.kritisch, fontSize: TYP.bedien }}>{d.dringend} dringend</span> : d.ungelesen ? <span style={{ color: LEUCHT.beziehung, fontSize: TYP.bedien }}>{d.ungelesen} neu</span> : undefined}>{titel ?? 'Chat'}</Ueberschrift>
      <div style={{ color: letzte ? C.ink : C.inkDim, fontSize: TYP.body, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', margin: '4px 0 10px' }}>
        {letzte ? `${wer}: ${letzte.text}` : `Schreib ${andere.map(a => a.name).join(' und ')} etwas Nettes.`}
      </div>
      <Knopf href={WEG.chat()}>{d.ungelesen ? 'Lesen' : 'Schreiben'}</Knopf>
    </Karte>
  );
}
