import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';
import { effectsOf, FX_DEFAULTS, hasEffects, NO_EFFECTS, textReach } from '../shared/effects.ts';
import { readTheme } from '../shared/theme.ts';
import { usesExtras } from '../shared/theme-pack.ts';

const shared = new URL('../shared/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export const resolve = (s, c, n) => n(s.startsWith('@shared/') ? '${shared}' + s.slice(8) + '.ts' : s, c);`));
const { commonSections, sectionsOf } = await import('../src/app/features/editor/schema.ts');

const element = (type: string, props: string) => readTheme(`display:\n  DISPLAY_SIZE: 3.5"\nitems:\n  A: { TYPE: ${type}, SOURCE: CPU.PERCENTAGE, X: 1, Y: 1, WIDTH: 50, HEIGHT: 9${props} }\n`).elements[0];
const keys = (e: ReturnType<typeof element>) => sectionsOf(e).flatMap((s) => s.fields.map((f) => f.key));

test('efeitos: desligado, ausente ou em zero, nada muda', () => {
  assert.equal(effectsOf({ BAR_COLOR: 'red', GLOW_AMOUNT: 80, GRADIENT: false }), NO_EFFECTS);
  assert.deepEqual(effectsOf({ GLOW: true, GLOW_AMOUNT: 0, GRADIENT: true, GRADIENT_AMOUNT: 0, SHADOW: true, SHADOW_AMOUNT: 0, TEXT_OUTLINE: true, TEXT_OUTLINE_WIDTH: 0 }), NO_EFFECTS);
  assert.equal(textReach(NO_EFFECTS), 0);
});
test('efeitos: quantidades valem dentro dos limites', () => {
  const fx = effectsOf({ GLOW: true, GLOW_AMOUNT: 900, GLOW_SIZE: 'x', SHADOW: true, SHADOW_X: -999, TEXT_OUTLINE: true, TEXT_OUTLINE_WIDTH: 3, GRADIENT: true, GRADIENT_AMOUNT: 25 });
  assert.deepEqual(fx.glow, { amount: 1, size: FX_DEFAULTS.GLOW_SIZE, color: null });
  assert.equal(fx.shadow!.x, -30);
  assert.equal(fx.gradient!.amount, 0.25);
  assert.equal(textReach(fx), 3 + 30 + 4 + 1);
  assert.equal(effectsOf({ GLOW: true, GLOW_SAME_COLOR: false, GLOW_COLOR: 'red' }).glow!.color, 'red');
});
test('efeitos: o editor mostra as quantidades só com o efeito ligado', () => {
  for (const [type, on] of [['GRAPH', ['GRADIENT', 'GLOW']], ['RADIAL', ['GRADIENT', 'GLOW']], ['LINE_GRAPH', ['GRADIENT', 'GLOW']], ['TEXT', ['SHADOW', 'TEXT_OUTLINE']]] as const) {
    const off = keys(element(type, '')), lit = keys(element(type, on.map((k) => `, ${k}: True`).join('')));
    for (const k of on) { assert.ok(off.includes(k), `${type} ${k}`); assert.ok(!off.some((x) => x.startsWith(`${k}_`)), type); assert.ok(lit.some((x) => x.startsWith(`${k}_`)), type); }
    // O valor mostrado no editor é o mesmo que o desenho usa.
    for (const f of sectionsOf(element(type, on.map((k) => `, ${k}: True`).join(''))).flatMap((s) => s.fields)) if (f.key in FX_DEFAULTS) assert.equal(f.def, FX_DEFAULTS[f.key as keyof typeof FX_DEFAULTS], f.key);
  }
  assert.ok(!keys(element('RADIAL', '')).includes('SHADOW'));
  assert.ok(keys(element('RADIAL', ', SHOW_TEXT: True')).includes('SHADOW'));
  const both = commonSections([element('GRAPH', ', GLOW: True'), element('RADIAL', '')]).flatMap((s) => s.fields.map((f) => f.key));
  assert.ok(both.includes('GLOW') && !both.includes('GLOW_AMOUNT'));
});
test('efeitos: o pacote exportado avisa que o original não os desenha', () => {
  assert.equal(usesExtras({ static_text: { A: { SHADOW: true } } }), true);
  assert.equal(usesExtras({ STATS: { CPU: { GRAPH: { GLOW: false } } } }), false);
  assert.equal(hasEffects({ GRADIENT: true }), true);
});
