// Feste weiße Halbtöne (Linien, Hauch-Flächen) — in voll/business bit-gleich weiß, in der privaten Instanz „Zuhause“ Tinte mit Alpha.
// 19.12.: ein helles Erscheinungsbild der Instanz (lib/make-one/ci-satz.ts) bringt seine eigene Tinte mit (`hauchRgb`).
import { instanzArt } from '@/lib/instanz/art';
import { ciSatz } from './ci-satz';
const ZUHAUSE = instanzArt() === 'privat';
const RGB = ZUHAUSE ? '43,36,32' : ciSatz()?.hauchRgb ?? '255,255,255';
export function hauch(alpha: number): string { return `rgba(${RGB},${alpha})`; }
