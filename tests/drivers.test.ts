/** Cada mensagem enviada aos displays seriais tem de sair igual à do programa original (resumos em drivers.json, gravados com uma porta falsa). */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { RevC } from '../electron/drivers/rev-c.ts';
import { RevA, RevB, RevD, WeAct } from '../electron/drivers/serial-drivers.ts';

const want: Record<string, Record<string, string>> = JSON.parse(readFileSync(new URL('./drivers.json', import.meta.url), 'utf8'));
const img = (w: number, h: number) => { const data = new Uint8Array(w * h * 4); let i = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { data[i++] = x * 7 + y * 3; data[i++] = x * x + y; data[i++] = x ^ y; data[i++] = 255; } return { w, h, data }; };
const s = (t: string) => Uint8Array.from([...t].map((c) => c.charCodeAt(0)));
const b = (v: number) => Uint8Array.from([0xca, ...s('HELLO'), 0x0a, v, 0, 0xca]);
let out: Uint8Array[] = [];
const host = (ans: Uint8Array) => ({ ports: async () => [], sleep: async () => {}, log: () => {}, open: async () => ({ write: async (d: Uint8Array) => { out.push(d.slice()); }, read: async (n: number) => ans.slice(0, n), flushInput: async () => {}, close: async () => {} }) });
const cases: Record<string, any> = {
  A: [RevA, 320, 480, s('')], A5: [RevA, 320, 480, new Uint8Array(6).fill(2)], A7: [RevA, 320, 480, new Uint8Array(6).fill(3)], B: [RevB, 320, 480, b(1)], B12: [RevB, 320, 480, b(0x12)], D: [RevD, 320, 480, s('')],
  W: ['w', false, 0, s('')], Ws: ['w', true, 0, s('')],
  C5: [RevC, 480, 800, s('chs_5inch.dev1_rom1.87\0')], C5n: [RevC, 480, 800, s('chs_5inch.dev1_rom1.90\0')], C2: [RevC, 480, 480, s('chs_21inch.dev1_rom1.87')], C8: [RevC, 480, 1920, s('chs_88inch.dev1_rom1.88')], C8n: [RevC, 480, 1920, s('chs_88inch.dev1_rom1.90')],
};
for (const [name, [cls, w, h, ans]] of Object.entries(cases)) test(`display ${name}`, async () => {
  const d = cls === 'w' ? new WeAct(host(ans), w, 'x') : new cls(host(ans), w, h, 'x');
  await d.connect();
  const check = async (step: string, f: () => Promise<void>) => {
    out = [];
    await f();
    assert.equal(createHash('sha1').update(Buffer.concat(out)).digest('hex').slice(0, 12), want[name][step], step);
  };
  await check('init', () => d.initialize());
  await check('on', () => d.screenOn());
  for (const p of [0, 40, 100]) await check(`bright${p}`, () => d.setBrightness(p));
  await check('led', () => d.setLed([10, 20, 30]));
  for (const o of [0, 1, 2, 3]) {
    await check(`or${o}`, () => d.setOrientation(o));
    await check(`full${o}`, () => d.draw(img(d.viewWidth, d.viewHeight), 0, 0));
    await check(`part${o}`, () => d.draw(img(33, 17), 10, 20));
    await check(`tiny${o}`, () => d.draw(img(8, 3), 41, 5));
  }
  await check('off', () => d.screenOff());
});
