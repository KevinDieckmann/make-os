// ─── Haushalt in der privaten App von Anfang an (29.11.) ───────────────────────────────────────────────────────────────────────────
// Gefunden beim dreifachen Durchspielen einer LEEREN privaten Instanz: das erste Konto hatte keinen Haushalt — Familie & Partnerschaft,
// Haushalt und Ankommen „Euer Start“ antworteten 403, bis jemand unter Konto von Hand einen Haushalt einträgt. In der Business-/vollen
// Instanz ist das gewollt (der Inhaber ordnet zu); eine private Instanz IST ein Haushalt. Deshalb NUR in der Art `privat`:
//   · das erste Konto bekommt einen Haushalt (`zuhause`, sonst unverändert),
//   · jede Person, die ohne Team-Freigabe beitritt, kommt in den Haushalt der Inhaber.
// In `voll`/`business` bit-gleich wie bisher. Rein.

import type { InstanzArt } from './art';

export const PRIVAT_HAUSHALT_VORGABE = 'zuhause';

/** Haushalt für das ERSTE Konto einer Instanz — nur in `privat`. */
export function haushaltFuerErstesKonto(art: InstanzArt): string | undefined {
  return art === 'privat' ? PRIVAT_HAUSHALT_VORGABE : undefined;
}

/** Haushalt für eine beitretende Person ohne Team-Einladung — nur in `privat`, und nur, wenn die Inhaber einen haben. */
export function haushaltFuerBeitritt(art: InstanzArt, haushaltDerInhaber: string | null | undefined): string | undefined {
  return art === 'privat' && haushaltDerInhaber ? haushaltDerInhaber : undefined;
}
