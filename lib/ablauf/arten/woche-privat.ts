// ─── Ablauf-Art „Woche planen · Privat“ (18.12., Vision Control, Paket A5a) — Bereich Privat ──────────────────────────────────────────────────
// Dieselbe Führung wie ./woche-planen.ts auf dem Wochenvorschlag des Privat-Bereichs (`wochenvorschlagLesen(…, 'privat')`: nur Konten mit Privat-Bereich,
// nur Kalender und Aufgaben des Bereichs). Gesundheit und Routinen-Inhalte gehören nicht hierher — die Blöcke sind Fokus-Blöcke zu eigenen Aufgaben.
import type { AblaufArt } from '../typen';
import { wochePlanenFuer } from './woche-planen';

export const WOCHE_PRIVAT_ART = 'woche-privat';
export const WOCHE_PRIVAT: AblaufArt = wochePlanenFuer('privat', WOCHE_PRIVAT_ART, 'Woche planen · Privat',
  'Die private Woche durchgehen: freie Zeit, vorgeschlagene Blöcke für eigene Aufgaben einzeln als Kalender-Karte zum Ja, am Ende der Fokus der Woche.');
