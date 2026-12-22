'use client';

// ─── Vision Control › Schalter Privat · Business oben (18.12., Paket F3b; lib/manni/modus.ts) ─────────────────────────────────────────
// „Oben ein Bereich, wo ich auf Privat oder Business tauschen kann … das muss aber immer bewusst gewechselt werden.“ Der Schalter IST die Wahl
// des Kopf-Schalters (`useSpace`): ein Klick merkt die Wahl und führt in die Ruhe von Vision Control im neuen Modus (`WEG.manni`) — mit eigener
// Gesprächsliste (das Gespräch liest die Gespräche je Bereich), eigener Stimmung und nur den Inhalten dieses Modus (die Routen filtern selbst).
// Manni wechselt nie: kein Werkzeug, kein Ereignis, kein Tastenkürzel setzt den Modus — nur dieser Klick (und der Kopf-Schalter).
// Konto „nur Business“: kein Knopf Privat (der Server gäbe ohnehin nichts).

import { useRouter, useSearchParams } from 'next/navigation';
import { useSpace } from '@/hooks/useSpace';
import { useNurBusiness } from '../useInhaber';
import { modusAus, type MissionModus } from '@/lib/manni/modus';
import { FARBE, VISION } from '@/lib/make-one/design';
import { WEG } from '@/lib/wege';
import { istBrainAnsicht } from '@/lib/manni/huelle';
import { buehneOeffnen } from './buehne-oeffnen';
import { Erklaert } from '../ui';

const MODI: { id: MissionModus; label: string }[] = [{ id: 'business', label: 'Business' }, { id: 'privat', label: 'Privat' }];

export function VisionModusSchalter() {
  const router = useRouter();
  const { wahl, setzen } = useSpace();
  const nurBusiness = useNurBusiness();
  const jetzt = modusAus(wahl) ?? 'business';
  // Brain (18.12.): KEIN dritter Modus, sondern die Ansicht Brain im gewählten Modus — ein Klick öffnet sie, ein zweiter (oder Esc) führt zurück.
  const brain = istBrainAnsicht(useSearchParams()?.get('ansicht'));
  const waehlen = (m: MissionModus) => {
    if (m === jetzt) return;
    setzen(m);
    // Im Brain bleibt man im Brain — nur eben mit dem Brain des neuen Modus (der Server filtert).
    if (brain) { router.push(WEG.manniBrain(m)); return; }
    router.push(WEG.manni(m));
  };
  const brainUmschalten = () => {
    if (brain) { router.push(WEG.manni(jetzt)); return; }
    // Am Handy (Vollbild-Gespräch) als Blatt von unten, sonst auf der Bühne.
    buehneOeffnen(router, WEG.manniBrain(jetzt), 'Brain');
  };
  const akzent = VISION[jetzt].akzent;
  return (
    <div className="vision-modus" style={{ padding: '10px 8px 0 10px', display: 'flex', alignItems: 'center', flexWrap: 'wrap', rowGap: 6, columnGap: 2 }}>
      <Erklaert erklaerung="manni.modus" name="Modus">
        <span role="group" aria-label="Modus von Vision Control" style={{ display: 'inline-flex', gap: 2, padding: 3, borderRadius: 999, border: `1px solid ${VISION.rand}`, background: VISION.hauch }}>
          {MODI.filter(m => !(nurBusiness && m.id === 'privat')).map(m => {
            const an = m.id === jetzt;
            const farbe = VISION[m.id].akzent;
            return (
              <button key={m.id} type="button" onClick={() => waehlen(m.id)} aria-pressed={an} title={an ? `${m.label} ist gewählt` : `Bewusst zu ${m.label} wechseln`}
                style={{ minHeight: 44, minWidth: 68, padding: '0 10px', borderRadius: 999, cursor: an ? 'default' : 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 650,
                  border: `1px solid ${an ? `${farbe}80` : 'transparent'}`, background: an ? `${farbe}24` : 'transparent', color: an ? farbe : FARBE.inkDim,
                  transition: 'background .4s ease, color .4s ease, border-color .4s ease' }}>
                {m.label}
              </button>
            );
          })}
        </span>
      </Erklaert>
      {/* Brain — optisch abgesetzt (eigene Pille mit Abstand und Zeichen), damit klar ist: das ist kein dritter Modus. Grafik 19.12.: Maße so knapp, dass
          Schalter, Brain und beide „i“ in der 360 px breiten Spalte in EINER Zeile stehen (vorher brach Brain in eine eigene Zeile). */}
      <Erklaert erklaerung="manni.brain" name="Brain">
        <button type="button" onClick={brainUmschalten} aria-pressed={brain} title={brain ? 'Brain schließen (Esc)' : 'Das Brain dieses Modus öffnen'}
          style={{ minHeight: 44, marginLeft: 4, padding: '0 10px', borderRadius: 999, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 650,
            display: 'inline-flex', alignItems: 'center', gap: 8,
            border: `1px ${brain ? 'solid' : 'dashed'} ${brain ? `${akzent}80` : VISION.linie}`, background: brain ? `${akzent}24` : 'transparent', color: brain ? akzent : FARBE.inkDim,
            transition: 'background .4s ease, color .4s ease, border-color .4s ease' }}>
          <span aria-hidden style={{ fontSize: 15 }}>✦</span> Brain
        </button>
      </Erklaert>
    </div>
  );
}

/**
 * Am Handy im Vollbild-Gespräch (22.12., Kevin: „oben nur der Schalter Business/Privat kompakt und Manni klein“): derselbe bewusste Wechsel als
 * schmale Pille in der Kopfzeile — ohne Brain (das steht im Menü). Gewechselt wird nur per Tippen; man bleibt im Gespräch, nun mit den
 * Gesprächen und Inhalten des neuen Modus (`WEG.manniChat`). Konto „nur Business“: keine Pille (es gibt nichts zu wählen).
 */
export function VisionModusKurz() {
  const router = useRouter();
  const { wahl, setzen } = useSpace();
  const nurBusiness = useNurBusiness();
  const jetzt = modusAus(wahl) ?? 'business';
  if (nurBusiness) return null;
  const waehlen = (m: MissionModus) => {
    if (m === jetzt) return;
    setzen(m);
    router.push(WEG.manniChat(m));
  };
  return (
    <span role="group" aria-label="Modus von Vision Control" className="vision-modus-kurz"
      style={{ display: 'inline-flex', flex: 'none', gap: 2, padding: 2, borderRadius: 999, border: `1px solid ${VISION.rand}`, background: VISION.hauch }}>
      {MODI.map(m => {
        const an = m.id === jetzt;
        const farbe = VISION[m.id].akzent;
        return (
          <button key={m.id} type="button" onClick={() => waehlen(m.id)} aria-pressed={an} title={an ? `${m.label} ist gewählt` : `Bewusst zu ${m.label} wechseln`}
            style={{ minHeight: 44, minWidth: 44, padding: '0 10px', borderRadius: 999, cursor: an ? 'default' : 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 650,
              border: `1px solid ${an ? `${farbe}80` : 'transparent'}`, background: an ? `${farbe}24` : 'transparent', color: an ? farbe : FARBE.inkDim,
              transition: 'background .4s ease, color .4s ease, border-color .4s ease' }}>
            {m.label}
          </button>
        );
      })}
    </span>
  );
}
