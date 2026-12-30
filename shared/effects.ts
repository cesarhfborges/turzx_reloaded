/**
 * Efeitos visuais de um item: degradê e brilho em barras, medidores e linhas; sombra e contorno nos textos.
 * Ficam no próprio item do tema e o programa original ignora essas chaves. Desligado ou ausente, o desenho é o de sempre.
 */
type Props = Record<string, any>;

/** Os valores de quem só ligou o efeito. O editor mostra estes mesmos. */
export const FX_DEFAULTS = {
  GRADIENT_COLOR: '255, 85, 160', GRADIENT_AMOUNT: 100, GRADIENT_DIRECTION: 'along', GRADIENT_END: 'bar',
  GLOW_AMOUNT: 60, GLOW_SIZE: 10, GLOW_SAME_COLOR: true, GLOW_COLOR: '255, 255, 255',
  SHADOW_AMOUNT: 70, SHADOW_BLUR: 4, SHADOW_X: 2, SHADOW_Y: 2, SHADOW_COLOR: '0, 0, 0',
  TEXT_OUTLINE_WIDTH: 2, TEXT_OUTLINE_COLOR: '0, 0, 0',
} as const;
export const FX_MAX = { amount: 100, glow: 40, blur: 30, offset: 30, outline: 12 } as const;

export interface Gradient { color: unknown; /** Quanto da segunda cor aparece, de 0 a 1. */ amount: number; /** De lado a lado da barra, e não ao longo dela. */ across: boolean; /** Termina no fim do preenchimento, e não no fim da barra. */ fill: boolean }
export interface Glow { amount: number; size: number; /** null: a cor do próprio item. */ color: unknown }
export interface Shadow { amount: number; blur: number; x: number; y: number; color: unknown }
export interface Outline { width: number; color: unknown }
export interface Effects { gradient: Gradient | null; glow: Glow | null; shadow: Shadow | null; outline: Outline | null }

export const NO_EFFECTS: Effects = { gradient: null, glow: null, shadow: null, outline: null };
const KEYS = ['GRADIENT', 'GLOW', 'SHADOW', 'TEXT_OUTLINE'];
/** Algum efeito ligado? */
export const hasEffects = (p: Props): boolean => KEYS.some((k) => p[k] === true);

/** Lê os efeitos ligados. Um efeito com quantidade zero é o mesmo que desligado. */
export function effectsOf(p: Props): Effects {
  if (!hasEffects(p)) return NO_EFFECTS;
  const d = FX_DEFAULTS as Props;
  const num = (k: string, min: number, max: number) => { const n = Number(p[k] ?? d[k]); return Math.min(max, Math.max(min, Number.isFinite(n) ? n : d[k])); };
  const share = (k: string) => num(k, 0, FX_MAX.amount) / FX_MAX.amount, any = (k: string) => p[k] ?? d[k];
  const gradient = p['GRADIENT'] === true && share('GRADIENT_AMOUNT') > 0
    ? { color: any('GRADIENT_COLOR'), amount: share('GRADIENT_AMOUNT'), across: any('GRADIENT_DIRECTION') === 'across', fill: any('GRADIENT_END') === 'fill' } : null;
  const glow = p['GLOW'] === true && share('GLOW_AMOUNT') > 0 && num('GLOW_SIZE', 0, FX_MAX.glow) > 0
    ? { amount: share('GLOW_AMOUNT'), size: num('GLOW_SIZE', 0, FX_MAX.glow), color: any('GLOW_SAME_COLOR') === false ? any('GLOW_COLOR') : null } : null;
  const shadow = p['SHADOW'] === true && share('SHADOW_AMOUNT') > 0
    ? { amount: share('SHADOW_AMOUNT'), blur: num('SHADOW_BLUR', 0, FX_MAX.blur), x: num('SHADOW_X', -FX_MAX.offset, FX_MAX.offset), y: num('SHADOW_Y', -FX_MAX.offset, FX_MAX.offset), color: any('SHADOW_COLOR') } : null;
  const outline = p['TEXT_OUTLINE'] === true && num('TEXT_OUTLINE_WIDTH', 0, FX_MAX.outline) > 0
    ? { width: num('TEXT_OUTLINE_WIDTH', 0, FX_MAX.outline), color: any('TEXT_OUTLINE_COLOR') } : null;
  return { gradient, glow, shadow, outline };
}
/** Quantos pontos a sombra e o contorno passam da caixa do texto. */
export function textReach({ shadow, outline }: Effects): number {
  const w = outline?.width ?? 0;
  return shadow || outline ? Math.ceil(w + (shadow ? Math.max(Math.abs(shadow.x), Math.abs(shadow.y)) + shadow.blur : 0)) + 1 : 0;
}
