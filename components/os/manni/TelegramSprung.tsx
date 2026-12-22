'use client';

// ─── Vision Control › Sprung aus einem Link (22.12., MANNI_5X_PLAN.md › A5 Telegram) ───────────────────────────────────────────────────────
// Der Link aus Telegram (`WEG.manniSprung`) trägt nur `karte` (Kennung einer Freigabe-Karte) und/oder `oeffne` (eine eigene Adresse `/os…`). Hier wird nur
// gezeigt und geöffnet — über die vorhandenen Wege `freigabeZeigen` und `buehneOeffnen`; alle Rechte prüfen Seite bzw. Server. Danach räumt die Adresse auf
// (replace), damit Neuladen nicht erneut springt. Nichts wird gespeichert.

import { useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { buehneOeffnen, freigabeZeigen } from './buehne-oeffnen';
import { eigenerPfad, istKartenKennung } from '@/lib/manni/telegram-zug';
import { WEG } from '@/lib/wege';

/** Wie lange auf die Karte gewartet wird (die Freigaben laden nach dem ersten Bild). */
const KARTE_WARTEN_MS = 4000;

export function TelegramSprung() {
  const router = useRouter();
  const such = useSearchParams();
  const erledigt = useRef(false);
  useEffect(() => {
    if (erledigt.current) return;
    const karte = such?.get('karte');
    const oeffne = such?.get('oeffne');
    if (!karte && !oeffne) return;
    erledigt.current = true;
    const space = such?.get('space') === 'privat' ? 'privat' : 'business';
    // Am Handy (Telegram ist meist dort) das Vollbild-Gespräch — Karte und Ansicht kommen dann als Blatt darüber (buehne-oeffnen.ts).
    const handy = window.matchMedia?.('(max-width: 720px)').matches === true;
    router.replace(handy ? WEG.manniChat(space) : WEG.manni(space));
    const ziel = eigenerPfad(oeffne) ? oeffne : null;
    if (istKartenKennung(karte)) {
      // Erst die Karte (sie liegt im Gespräch rechts) — sobald sie im Bild ist; sonst die Ansicht bzw. die Seite Freigaben.
      const start = Date.now();
      const versuch = () => {
        if (document.querySelector(`[data-karte="${CSS.escape(karte)}"]`) || Date.now() - start > KARTE_WARTEN_MS) {
          freigabeZeigen(karte, () => { if (ziel) buehneOeffnen(router, ziel); else router.push(WEG.freigaben(undefined, space)); });
          return;
        }
        window.setTimeout(versuch, 250);
      };
      window.setTimeout(versuch, 300);
      return;
    }
    // Kurz warten, bis das Gespräch steht (am Handy setzt MissionStart erst dann die Marke für das Blatt).
    if (ziel) window.setTimeout(() => buehneOeffnen(router, ziel), 300);
  }, [router, such]);
  return null;
}
