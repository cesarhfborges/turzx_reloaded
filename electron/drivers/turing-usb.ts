/** Turing novos ligados direto por USB: 2.8" redondo, 4.6", 5.2", 8", 8.8", 9.2" e 12.3". A tela vai sempre inteira. */
import { createCipheriv } from 'node:crypto';
import { blank, paste, rotate, type Bitmap } from './bitmap.ts';
import { LcdDriver, Orientation, type Host } from './driver.ts';

const VENDOR = 0x1cbe;
export const USB_SIZES: Record<number, [number, number]> = {
  0x0028: [480, 480], 0x0046: [320, 960], 0x0050: [720, 1280], 0x0080: [800, 1280], 0x0088: [480, 1920], 0x0092: [462, 1920], 0x0123: [720, 1920],
};
const LIMIT = 1024 * 1024;
export interface Encoder { png(b: Bitmap): Uint8Array; jpeg(b: Bitmap, quality: number): Uint8Array }

/** Cabeçalho de 500 bytes cifrado com DES-CBC e fechado em 512. DES equivale a 3DES com a chave repetida três vezes. */
export function packet(id: number, fields: Record<number, number> = {}, now = new Date()): Uint8Array {
  const p = Buffer.alloc(504);
  p[0] = id;
  p[2] = 0x1a;
  p[3] = 0x6d;
  p.writeUInt32LE(now.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime(), 4);
  for (const [i, v] of Object.entries(fields)) p[Number(i)] = v;
  const key = Buffer.from('slv3tuzx');
  const c = createCipheriv('des-ede3-cbc', Buffer.concat([key, key, key]), key).setAutoPadding(false);
  const out = new Uint8Array(512);
  out.set(Buffer.concat([c.update(p), c.final()]));
  out[510] = 161;
  out[511] = 26;
  return out;
}
export const uploadPacket = (id: number, body: Uint8Array): Uint8Array => {
  const n = body.length;
  return Buffer.concat([packet(id, { 8: (n >>> 24) & 255, 9: (n >>> 16) & 255, 10: (n >>> 8) & 255, 11: n & 255 }), body]);
};

/** O mínimo da interface WebUSB que este driver usa. */
interface Usb {
  vendorId: number; productId: number;
  configuration?: { interfaces: { alternate: { endpoints: { direction: string; endpointNumber: number }[] } }[] } | null;
  open(): Promise<void>; close(): Promise<void>; selectConfiguration(n: number): Promise<void>; claimInterface(n: number): Promise<void>;
  transferOut(ep: number, data: Uint8Array): Promise<{ status?: string }>;
  transferIn(ep: number, size: number): Promise<{ data?: DataView }>;
}
const timeout = <T>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<never>((_, fail) => setTimeout(() => fail(new Error('O display parou de responder.')), ms))]);

export class TuringUsb extends LcdDriver {
  private dev?: Usb;
  private epIn = 1;
  private epOut = 1;
  private state: Bitmap = blank(1, 1);
  private readonly enc: Encoder;
  constructor(host: Host, enc: Encoder) { super(host, 480, 1920); this.enc = enc; }

  async connect() {
    const { WebUSB } = await import('usb');
    const all = (await new WebUSB({ allowAllDevices: true }).getDevices()) as unknown as Usb[];
    const d = all.find((x) => x.vendorId === VENDOR && USB_SIZES[x.productId]);
    if (!d) throw new Error('Nenhum display Turing USB foi encontrado.');
    [this.width, this.height] = USB_SIZES[d.productId];
    await d.open();
    if (!d.configuration) await d.selectConfiguration(1);
    await d.claimInterface(0);
    const eps = d.configuration?.interfaces[0]?.alternate.endpoints ?? [];
    this.epIn = eps.find((e) => e.direction === 'in')?.endpointNumber ?? 1;
    this.epOut = eps.find((e) => e.direction === 'out')?.endpointNumber ?? 1;
    this.dev = d;
  }
  private async send(data: Uint8Array): Promise<void> {
    await timeout(this.dev!.transferOut(this.epOut, data), 5000);
    await timeout(this.dev!.transferIn(this.epIn, 512), 2000).catch(() => undefined);
  }
  async initialize() { await this.send(packet(10)); await this.host.sleep(200); }
  async reset() { /* desligado de propósito, como no original */ }
  screenOn() { return this.setBrightness(25); }
  async screenOff() {
    const b = blank(this.width, this.height, [0, 0, 0]);
    await this.send(uploadPacket(102, this.enc.png(b)));
    await this.setBrightness(0);
  }
  setBrightness(p: number) { return this.send(packet(14, { 8: Math.trunc((p / 100) * 102) })); }
  async setOrientation(o: Orientation) { this.orientation = o; this.state = blank(this.viewWidth, this.viewHeight, [0, 0, 0]); }
  async draw(img: Bitmap, x: number, y: number) {
    paste(this.state, img, x, y);
    const turn = { [Orientation.Landscape]: 270, [Orientation.ReverseLandscape]: 90, [Orientation.Portrait]: 180, [Orientation.ReversePortrait]: 0 } as const;
    const full = rotate(this.state, turn[this.orientation]);
    const png = this.enc.png(full);
    if (png.length <= LIMIT) { await this.send(uploadPacket(102, png)); return; }
    let q = 90, jpg = this.enc.jpeg(full, q);
    while (jpg.length > LIMIT && q > 10) jpg = this.enc.jpeg(full, (q -= 5));
    await this.send(uploadPacket(101, jpg));
  }
  async close() { try { await this.dev?.close(); } catch { /* já desconectado */ } }
}
