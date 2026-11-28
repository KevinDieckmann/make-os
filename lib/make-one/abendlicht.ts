// ─── Abendlicht → Zuhause (28.11.) ──────────────────────────────────────────────────────────────────────────────────────────────
// Das dunkle „Abendlicht“ ist abgelöst durch „Zuhause“ (lib/make-one/zuhause.ts) — die EINE Stelle der Werte. Diese Datei reicht nur
// noch die alten Namen weiter, damit ältere Ansichten (z. B. components/os/heute/WirBand.tsx) ohne Umbau die neuen Werte lesen.
export {
  istZuhause as istAbendlicht,
  ZUHAUSE_FARBE as ABENDLICHT_FARBE,
  ZUHAUSE_LEUCHT as ABENDLICHT_LEUCHT,
  ZUHAUSE_PAAR as ABENDLICHT_PAAR,
  ZUHAUSE_FLAECHE as ABENDLICHT_FLAECHE,
  ZUHAUSE_SCHRIFT_TITEL as ABENDLICHT_SCHRIFT_TITEL,
} from './zuhause';
