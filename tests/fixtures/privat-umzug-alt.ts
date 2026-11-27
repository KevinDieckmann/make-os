// Erfundener Altbestand einer vollen Instanz für den Privat-Umzug (Etappe 2). Keine echten Namen, Firmen, Beträge.
// Personen: Inhaberin „anna“, volles Mitglied „ben“, Team-Konto „mira“ (nur Business). Gesellschaften: kdc (Selbstständigkeit), ug.
import { createHash } from 'node:crypto';
import { pruefPlan } from './finanz-plan';

export const SPERR_MAIL = 'solo.kunde@example.invalid';
const v1 = (m: string) => createHash('sha256').update(`make-os-sperre-v1|${m}`).digest('hex');

/** Name → Inhalt (wie im Datenordner). */
export function altbestand(): Record<string, unknown> {
  return {
    konten: {
      konten: [
        { id: 'k1', speicher: 'anna', rolle: 'inhaber', haushalt: 'haus', email: 'anna@example.invalid', hash: 'hash-a', salz: 'salz-a', zweiterFaktor: { geheim: 'geheim-a', letzteStufe: 1 } },
        { id: 'k2', speicher: 'ben', rolle: 'mitglied', haushalt: 'haus', email: 'ben@example.invalid', hash: 'hash-b', salz: 'salz-b' },
        { id: 'k3', speicher: 'mira', rolle: 'mitglied', haushalt: 'haus', finanzRecht: 'business', email: 'mira@example.invalid', hash: 'hash-m', salz: 'salz-m' },
        { id: 'k4', speicher: 'olaf', rolle: 'mitglied', email: 'olaf@example.invalid', hash: 'hash-o', salz: 'salz-o' },
      ],
      einladungen: [{ code: 'einl-1', email: 'neu@example.invalid' }],
      einstellungen: { zweiFaktorPflicht: true },
    },
    'vitals--anna': { tage: { '2026-11-01': { schlaf: 7 } } },
    'gesundheit-koerper--anna': { leitsatz: 'erfunden' },
    'familie--haus': { dates: [{ id: 'd1', titel: 'Ausflug' }] },
    'sport--ben': { laeufe: [{ id: 'l1', km: 5 }] },
    'zoe-gedaechtnis': { eintraege: [{ id: 'z1', text: 'erfunden' }] },
    'apple-mail-cache': { mails: [{ id: 'm1' }] },
    'aenderungsprotokoll--2026-11': { eintraege: [{ am: '2026-11-01', liste: 'tasks' }] },
    'gmail-stand--anna': { nachrichten: {} },
    'geheimnis-unbekannt': { x: 1 },
    crm: {
      mandate: [
        { id: 'm-kdc', gesellschaft: 'kdc', firmaId: 'f-solo', kontaktIds: ['c-solo'], kunde: 'Solo GmbH' },
        { id: 'm-kdc2', gesellschaft: 'kdc', firmaId: 'f-beide', kontaktIds: ['c-beide'], kunde: 'Beide AG' },
        { id: 'm-ug', gesellschaft: 'ug', firmaId: 'f-beide', kontaktIds: ['c-beide'], kunde: 'Beide AG' },
      ],
      chancen: [{ id: 'ch-ug', gesellschaft: 'ug', firmaId: 'f-biz', kontaktIds: ['c-biz'], titel: 'Deal' }, { id: 'ch-kdc', gesellschaft: 'kdc', firmaId: 'f-solo', titel: 'Deal kdc' }],
      angebote: [{ id: 'an-kdc', gesellschaft: 'kdc', firmaId: 'f-solo' }],
      leistungen: [{ id: 'le-kdc', gesellschaft: 'kdc' }, { id: 'le-ug', gesellschaft: 'ug' }],
      firmen: [
        { id: 'f-solo', name: 'Solo GmbH', notiz: 'nur Selbstständigkeit' },
        { id: 'f-beide', name: 'Beide AG', adresse: 'Musterweg 1', notiz: 'Verlauf Business', historie: [{ am: '2026-01-01' }] },
        { id: 'f-biz', name: 'Biz KG' },
      ],
      followups: [{ id: 'fu-1', bezug: { art: 'mandat', id: 'm-kdc' } }, { id: 'fu-2', bezug: { art: 'deal', id: 'ch-ug' } }],
      events: [{ id: 'ev-1', titel: 'Abend' }],
      kampagnen: [],
      wertelisten: { verlustgruende: ['Preis'] },
    },
    kontakte: {
      kontakte: [
        { id: 'c-solo', vorname: 'Erika', nachname: 'Solokunde', email: SPERR_MAIL, firmaId: 'f-solo', aktivitaeten: [{ am: '2026-02-01', art: 'notiz', text: 'erfunden' }] },
        { id: 'c-beide', vorname: 'Hans', nachname: 'Beidekunde', email: 'beide@example.invalid', firmaId: 'f-beide', privatNotiz: 'nur Business', aktivitaeten: [{ am: '2026-03-01', art: 'notiz', text: 'Verlauf' }] },
        { id: 'c-biz', vorname: 'Paul', nachname: 'Bizkunde', email: 'biz@example.invalid', firmaId: 'f-biz', aktivitaeten: [] },
      ],
    },
    'crm-sperrliste--haus': { eintraege: [{ h: [v1(`m:${SPERR_MAIL}`)], grund: 'werbesperre', am: '2026-05-01' }, { h: [v1('m:fremd@example.invalid')], grund: 'art17', am: '2026-05-02' }] },
    'crm-dateien--haus': {
      eintraege: [
        { id: 'd-kdcvertrag1', mandatId: 'm-kdc', name: 'vertrag.pdf', datei: { groesse: 11 } },
        { id: 'd-ugvertrag01', mandatId: 'm-ug', name: 'vertrag.pdf', datei: { groesse: 11 } },
      ],
    },
    tasks: {
      tasks: [
        { id: 't-privat', title: 'Privat', spaceId: 'privat' },
        { id: 't-kdc', title: 'Selbst', spaceId: 'kdc' },
        { id: 't-kdc-u', title: 'Unteraufgabe', parentId: 't-kdc', spaceId: 'ug' },
        { id: 't-ug', title: 'Firma', spaceId: 'ug' },
        { id: 't-m-kdc', title: 'Mandant kdc', spaceId: 'm-f-beide', bezug: { mandatId: 'm-kdc2' } },
        { id: 't-m-ohne', title: 'Mandant ohne Bezug', spaceId: 'm-f-beide' },
        { id: 't-m-solo', title: 'Mandant solo', spaceId: 'm-f-solo' },
      ],
      projects: [], listen: [],
    },
    finanzplan: { firmen: [{ id: 'kdc', konto: 1000 }, { id: 'ug', konto: 2000 }], rechnungen: [{ id: 'r-kdc', firmaId: 'kdc', betrag: 100 }, { id: 'r-ug', firmaId: 'ug', betrag: 200 }] },
    buchungen: { buchungen: [{ id: 'bu-re-r-kdc', rechnungId: 'r-kdc' }, { id: 'b-ug', ort: 'ug' }, { id: 'b-p', ort: 'privat' }, { id: 'b-ohne' }] },
    'finanzen-plan--haus': pruefPlan(),
    'kalender-bezug': {
      bezuege: {
        'home|uid-1': { kontaktId: 'c-solo', von: 'anna', tag: '2026-11-03' },
        'home|uid-2': { kontaktId: 'c-biz', dealId: 'ch-ug', von: 'anna', tag: '2026-11-04' },
        'home|uid-3': { aufgabeId: 't-privat', von: 'ben', tag: '2026-11-05' },
        'google-anna|uid-4': { kontaktId: 'c-biz', von: 'anna', tag: '2026-11-06' },
      },
    },
  };
}

/** Dateien neben den Beständen (Ablage, Bilder) — Pfad relativ zum Datenordner → Klartext. */
export const ALT_DATEIEN: Record<string, { ordner: string; id: string; inhalt: string }> = {
  'dateien/haus/d-kdcvertrag1.bin': { ordner: 'haus', id: 'd-kdcvertrag1', inhalt: 'vertrag kdc' },
  'dateien/haus/d-ugvertrag01.bin': { ordner: 'haus', id: 'd-ugvertrag01', inhalt: 'vertrag ug' },
  'bilder-gerichte/gericht-0001.jpg': { ordner: 'bilder-gerichte', id: 'gericht-0001.jpg', inhalt: 'bild gericht' },
  'bauplan-bilder/bauplan-0001.png': { ordner: 'bauplan-bilder', id: 'bauplan-0001.png', inhalt: 'bild bauplan' },
};
