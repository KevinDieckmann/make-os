// Feste weiße Halbtöne (Linien, Hauch-Flächen) — in voll/business bit-gleich weiß, in der privaten Instanz „Zuhause“ Tinte mit Alpha.
import { instanzArt } from '@/lib/instanz/art';
const ZUHAUSE = instanzArt() === 'privat';
export function hauch(alpha: number): string { return ZUHAUSE ? `rgba(43,36,32,${alpha})` : `rgba(255,255,255,${alpha})`; }
