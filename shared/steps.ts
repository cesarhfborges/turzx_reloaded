/**
 * Cor conforme o valor. No tema fica em COLOR_STEPS, uma linha que o programa original ignora:
 *   COLOR_STEPS: 0 = 80, 250, 123 | 60 = 241, 250, 140 | 80 = 255, 85, 85
 * Cada faixa vale do número dela até o da próxima. Abaixo da primeira, fica a cor normal do item.
 */
import { sensorDef } from './catalog.ts';
import { measureOf } from './units.ts';

export interface Step { from: number; color: string }
export const STEP_COLORS = ['80, 250, 123', '241, 250, 140', '255, 85, 85'];

export function parseSteps(v: unknown): Step[] {
  if (typeof v !== 'string') return [];
  return v.split('|').map((p) => { const i = p.indexOf('='); return { from: Number(p.slice(0, i).trim() || NaN), color: p.slice(i + 1).trim() }; })
    .filter((s) => Number.isFinite(s.from) && s.color).sort((a, b) => a.from - b.from);
}
export const stepsText = (l: Step[]): string | undefined => (l.length ? [...l].sort((a, b) => a.from - b.from).map((s) => `${s.from} = ${s.color}`).join(' | ') : undefined);
export function colorAt(v: unknown, value: number): string | undefined {
  return parseSteps(v).filter((s) => value >= s.from).at(-1)?.color;
}
/** Verde, amarelo e vermelho em pontos que fazem sentido para o dado. */
export function suggestSteps(sensor: string): Step[] {
  const heat = measureOf(sensor).native === '°C', max = sensorDef(sensor).max || 100;
  const at = heat ? [0, 60, 80] : [0, 0.6 * max, 0.85 * max].map((n) => (max > 20 ? Math.round(n) : Math.round(n * 10) / 10));
  return at.map((from, i) => ({ from, color: STEP_COLORS[i] }));
}
