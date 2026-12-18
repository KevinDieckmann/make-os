// MAKE OS — Kugel (05.10.2026): ein Kern für Manni und das Brain. Import `from './kugel'` bzw. `from '../kugel'`.
export { Kugel, KUGEL_VORGABEN, KUGEL_FARBEN, useRuhig, type KugelProps } from './Kugel';
export { ManniKugel, MANNI_KUGEL_TON, type ManniKugelProps } from './ManniKugel';
export { starteMotor, webglMoeglich, type Motor, type MotorOptionen, type KugelDaten, type Messung } from './motor';
export { manniParameter, MANNI_ZUSTAND, type KugelZustand, type ManniZustand } from './geometrie';
export { manniWolke, MANNI_PUNKTE } from './wolke';
export { Aurora, AURORA_AUFLOESUNG } from './Aurora';
