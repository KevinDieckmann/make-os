'use client';

// ─── Markttraktion · Marketing › Mail-Vorlagen (13.11.2026 spät) ──────────────────────────────────────────────────────────────────────
// Kevin 13.11. spät: „CRM bleibt in MAKE OS, Brevo ist nur noch Versand über die Schnittstelle.“ Hier stehen die Vorlagen aus Brevo, gruppiert
// nach Kürzel (TERMIN-01 → „TERMIN“). Gemerkt sind nur Angaben (Name, Betreff, aktiv, Platzhalter) — der Text bleibt in Brevo; die Vorschau holt
// ihn auf Klick als reinen Text (nie gespeichert). Gesendet wird aus der Kontakt-Akte (E-Mail › „Aus Brevo-Vorlage senden“), immer an EINEN Kontakt.
// „Für“ (14.11.): je Vorlage die Gesellschaften — Team-Konten sehen und senden NUR Vorlagen ihrer Gesellschaft (ohne Angabe: keine); der Server filtert.

import { useCallback, useEffect, useState } from 'react';
import { FARBE as C, TYP } from '@/lib/make-one/design';
import { Karte, Ueberschrift, Knopf, Chip, Hinweis, Leer, Leerzustand, LEUCHT } from '../../ui';
import { gruppieren, INAKTIV_HINWEIS, type BrevoVorlage, type VorlagenBestand, type VorlageGesellschaft } from '@/lib/brevo/vorlagen';
import { GESELLSCHAFTEN, finanzOrtName } from '@/lib/einheiten';
import { datum } from '../daten';

type Stand = VorlagenBestand & { eingerichtet: boolean; sendenAn: boolean };
type Vorschau = { betreff: string; text: string; bilder: number; links: number };

async function hole(body?: object): Promise<{ ok: boolean; fehler?: string } & Record<string, unknown>> {
  const r = await fetch('/api/brevo/vorlagen', body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' }).catch(() => null);
  if (!r) return { ok: false, fehler: 'Keine Verbindung — bitte gleich noch einmal.' };
  return await r.json().catch(() => ({ ok: false, fehler: `Fehler ${r.status}` })) as { ok: boolean; fehler?: string };
}

export function MailVorlagen() {
  const [stand, setStand] = useState<Stand | null>(null);
  const [fehler, setFehler] = useState('');
  const [meldung, setMeldung] = useState('');
  const [offen, setOffen] = useState<number | null>(null);
  const [vorschau, setVorschau] = useState<Record<number, Vorschau | { fehler: string }>>({});

  const laden = useCallback(async () => {
    const r = await hole();
    if (!r.ok) { setFehler(r.fehler ?? 'Nicht geladen.'); return; }
    setFehler(''); setStand(r as unknown as Stand);
  }, []);
  useEffect(() => { void laden(); }, [laden]);

  const abholen = async () => {
    setMeldung(''); setFehler('');
    const r = await hole({ aktion: 'abholen' });
    if (!r.ok) { setFehler(r.fehler ?? 'Nicht geholt.'); return; }
    setStand(s => ({ ...(s ?? { eingerichtet: true, sendenAn: false }), ...(r as unknown as VorlagenBestand) }));
    setVorschau({});
    const n = (r.vorlagen as BrevoVorlage[]).length;
    setMeldung(`${n} Vorlage${n === 1 ? '' : 'n'} aus Brevo${r.neu ? ` · ${String(r.neu)} neu` : ''}${r.geaendert ? '' : ' · unverändert'}.`);
  };

  const fuerSetzen = async (v: BrevoVorlage, g: VorlageGesellschaft) => {
    if (!stand) return;
    const alt = v.gesellschaften ?? [];
    const neu = alt.includes(g) ? alt.filter(x => x !== g) : [...alt, g];
    setFehler('');
    const r = await hole({ aktion: 'gesellschaften', id: v.id, gesellschaften: neu, stand: stand.stand });
    if (!r.ok) { setFehler(r.fehler ?? 'Nicht gespeichert.'); if (r.fehler?.includes('inzwischen')) void laden(); return; }
    setStand(s => (s ? { ...s, ...(r as unknown as VorlagenBestand) } : s));
  };

  const zeigen = async (v: BrevoVorlage) => {
    if (offen === v.id) { setOffen(null); return; }
    setOffen(v.id);
    if (vorschau[v.id]) return;
    const r = await hole({ aktion: 'vorschau', id: v.id });
    setVorschau(m => ({ ...m, [v.id]: r.ok ? r as unknown as Vorschau : { fehler: r.fehler ?? 'Keine Vorschau.' } }));
  };

  if (!stand) return <Karte i={0}>{fehler ? <Hinweis art="kritisch" rolle="alert" titel="Mail-Vorlagen nicht geladen" aktion={<Knopf leise onClick={laden}>Neu laden</Knopf>}>{fehler}</Hinweis> : <Leer>Lädt …</Leer>}</Karte>;
  const gruppen = gruppieren(stand.vorlagen);
  const inaktiv = stand.vorlagen.filter(v => !v.aktiv).length;

  return (
    <Karte i={0}>
      <Ueberschrift rechts={stand.eingerichtet ? <Knopf leise onClick={abholen}>Aus Brevo holen</Knopf> : undefined}>Mail-Vorlagen</Ueberschrift>
      <p style={{ margin: '0 0 12px', fontSize: TYP.bedien, color: C.inkLeise, lineHeight: 1.5 }}>
        Die Texte liegen in Brevo, hier stehen nur Name, Betreff und Platzhalter. Gesendet wird aus der Kontakt-Akte (E-Mail › „Aus Brevo-Vorlage senden“) — immer an einen Kontakt, nach deiner Rückfrage.
        {stand.abgeholtAm ? ` Zuletzt geholt ${datum(stand.abgeholtAm.slice(0, 10))}.` : ''}
      </p>
      {!stand.eingerichtet && <Hinweis art="info" titel="Brevo ist nicht eingerichtet">Den Schlüssel trägt der Inhaber auf dem Server ein — danach hier „Aus Brevo holen“.</Hinweis>}
      {stand.eingerichtet && !stand.sendenAn && <Hinweis art="achtung" titel="Senden ist aus">Vorlagen ansehen geht, senden erst mit <code>BREVO_SCHREIBEN=1</code> auf dem Server.</Hinweis>}
      {inaktiv > 0 && <Hinweis art="achtung" titel={`${inaktiv} von ${stand.vorlagen.length} Vorlagen inaktiv`}>{INAKTIV_HINWEIS}</Hinweis>}
      {!stand.vollstaendig && <Hinweis art="achtung">Brevo hat mehr Vorlagen geliefert, als ein Lauf liest — nicht alle stehen hier.</Hinweis>}
      {fehler && <Hinweis art="kritisch" rolle="alert">{fehler}</Hinweis>}
      {meldung && <Hinweis art="gut" rolle="status">{meldung}</Hinweis>}
      {stand.vorlagen.length === 0
        ? <Leerzustand symbol="✉" titel="Noch keine Vorlagen hier" aktion={stand.eingerichtet ? <Knopf onClick={abholen}>Aus Brevo holen</Knopf> : undefined}>Die Vorlagen legt ihr in Brevo an (Transaktional › Vorlagen) und holt sie dann hierher.</Leerzustand>
        : gruppen.map(g => (
          <section key={g.gruppe} style={{ marginTop: 16 }} aria-label={`Gruppe ${g.gruppe}`}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: C.inkLeise }}>{g.gruppe}</span>
              <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>{g.aktiv}/{g.vorlagen.length} aktiv</span>
            </div>
            <div style={{ display: 'grid', gap: 6 }}>
              {g.vorlagen.map(v => {
                const vs = vorschau[v.id];
                return (
                  <div key={v.id} style={{ border: '1px solid rgba(255,255,255,.08)', borderRadius: 12, padding: '10px 12px', background: 'rgba(255,255,255,.02)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      {v.kuerzel && <Chip farbe={C.aktiv}>{v.kuerzel}</Chip>}
                      <span style={{ fontSize: TYP.bedien, fontWeight: 700, color: C.ink, minWidth: 0, overflowWrap: 'anywhere' }}>{v.name}</span>
                      {v.aktiv ? <Chip farbe={LEUCHT.gut}>aktiv</Chip> : <Chip farbe={LEUCHT.achtung}>inaktiv</Chip>}
                      <span style={{ flex: 1 }} />
                      <Knopf leise onClick={() => zeigen(v)}>{offen === v.id ? 'Vorschau zu' : 'Vorschau'}</Knopf>
                    </div>
                    <div style={{ marginTop: 4, fontSize: TYP.bedien, color: C.inkLeise, overflowWrap: 'anywhere' }}>
                      Betreff: {v.betreff || '—'}{v.platzhalter.length ? ` · Platzhalter: ${v.platzhalter.join(', ')}` : ''}
                    </div>
                    <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }} role="group" aria-label={`Für welche Gesellschaften gilt ${v.name}`}>
                      <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>Für Team-Konten:</span>
                      {GESELLSCHAFTEN.map(g => {
                        const an = (v.gesellschaften ?? []).includes(g as VorlageGesellschaft);
                        return <Knopf key={g} leise={!an} farbe={an ? C.aktiv : undefined} onClick={() => fuerSetzen(v, g as VorlageGesellschaft)} ariaLabel={`${finanzOrtName(g)} ${an ? 'entfernen' : 'hinzufügen'}`}>{an ? '✓ ' : ''}{finanzOrtName(g)}</Knopf>;
                      })}
                      {!(v.gesellschaften ?? []).length && <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>keine — nur volle Mitglieder</span>}
                    </div>
                    {offen === v.id && (
                      <div style={{ marginTop: 10 }}>
                        {!vs ? <Leer>Vorschau lädt …</Leer>
                          : 'fehler' in vs ? <Hinweis art="kritisch" rolle="alert">{vs.fehler}</Hinweis>
                            : (
                              <div style={{ display: 'grid', gap: 6 }}>
                                <div style={{ fontSize: TYP.bedien, fontWeight: 700, color: C.ink }}>{vs.betreff}</div>
                                <div style={{ whiteSpace: 'pre-wrap', fontSize: 14, lineHeight: 1.55, color: C.ink, maxHeight: 420, overflow: 'auto', padding: 10, borderRadius: 10, background: 'rgba(0,0,0,.18)' }}>{vs.text || '(ohne Text)'}</div>
                                <div style={{ fontSize: TYP.bedien, color: C.inkLeise }}>Als Text gezeigt — {vs.bilder} Bild{vs.bilder === 1 ? '' : 'er'} nicht geladen, {vs.links} Link{vs.links === 1 ? '' : 's'}. Platzhalter stehen als [name].</div>
                              </div>
                            )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
    </Karte>
  );
}
