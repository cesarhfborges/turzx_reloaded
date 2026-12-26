/** Turing 2.1", 2.8", 5" e 8.8" por porta serial. Toda mensagem é completada até um múltiplo de 250 bytes. */
import { be, blank, chunks, joinZero, rotate, toBgr, type Bitmap } from './bitmap.ts';
import { Orientation, SerialDriver, type SerialPortInfo } from './driver.ts';

const cmd = (id: number, ...tail: number[]) => [id, 0xef, 0x69, 0, 0, 0, ...tail];
const HELLO = [...cmd(0x01, 1), 0, 0, 0, 0xc5, 0xd3];
const ASLEEP = ['USB7INCH', 'CT21INCH', 'CT88INCH'];
type Turn = 0 | 90 | 180 | 270;

export class RevC extends SerialDriver {
  private rom = 87;
  private count = 0;
  private get is8() { return this.height === 1920; }
  private get is2() { return this.height === 480; }

  private awake(p: SerialPortInfo[]): string | null {
    return p.find((x) => x.serial === '20080411' || (x.vid === 0x0525 && x.pid === 0xa4a7) || (x.vid === 0x1d6b && (x.pid === 0x0121 || x.pid === 0x0106)))?.path ?? null;
  }
  protected async find(p: SerialPortInfo[]) {
    const sleeping = p.find((x) => ASLEEP.includes(x.serial ?? '') || (x.vid === 0x1a86 && x.pid === 0xca21));
    if (!sleeping || this.awake(p)) return this.awake(p);
    // Abrir a porta acorda o aparelho; pode levar algumas tentativas.
    for (let i = 0; i < 15; i++) {
      try { await (await this.host.open(async () => sleeping.path)).close(); } catch { /* ainda acordando */ }
      await this.host.sleep(1000);
      const path = this.awake(await this.host.ports());
      if (path) return path;
    }
    return null;
  }
  private send(data: number[] | Uint8Array, pad = 0): Promise<void> {
    const out = new Uint8Array(Math.ceil(data.length / 250) * 250).fill(pad);
    out.set(data);
    return this.write(out);
  }
  async initialize() {
    await this.link.flushInput();
    for (let i = 0; i < 15; i++) {
      await this.send(HELLO);
      const id = Buffer.from(await this.link.read(23)).toString('latin1').replace(/[^\x20-\x7e]/g, '');
      await this.link.flushInput();
      if (id.startsWith('chs_')) {
        const rom = parseInt(id.split('.')[2] ?? '', 10);
        this.rom = rom >= 80 && rom <= 100 ? rom : 87;
        return;
      }
      await this.host.sleep(1000);
    }
    throw new Error('O display não respondeu à identificação.');
  }
  async reset() {
    await this.send(cmd(0x84, 1));
    await this.link.close();
    for (let i = 0; i < 15 && this.awake(await this.host.ports()); i++) await this.host.sleep(1000);
    for (let i = 0; i < 15 && !this.awake(await this.host.ports()); i++) await this.host.sleep(1000);
    await this.connect();
  }
  async clear() {
    const o = this.orientation;
    await this.setOrientation(Orientation.Portrait);
    await this.draw(blank(this.viewWidth, this.viewHeight), 0, 0);
    await this.setOrientation(o);
  }
  async screenOn() {
    await this.send(cmd(0x79, 1));
    await this.send(cmd(0x96, 1));
    await this.link.read(1024);
  }
  async screenOff() { await this.screenOn(); await this.send(cmd(0x83, 1)); }
  setBrightness(p: number) { return this.send([...cmd(0x7b, 1), 0, 0, 0, Math.trunc((p / 100) * 255)]); }
  setOrientation(o: Orientation) { this.orientation = o; return this.send([...cmd(0x7d, 5), 0, 0, 0, 0x2d, 0, 0, 0, 0]); }

  private turnFull(): Turn {
    const o = this.orientation;
    if (this.is8) return o === Orientation.Landscape ? 270 : o === Orientation.ReverseLandscape ? 90 : o === Orientation.Portrait ? 180 : 0;
    return o === Orientation.Portrait ? 90 : o === Orientation.ReversePortrait ? 270 : o === Orientation.ReverseLandscape ? 180 : 0;
  }
  async draw(img: Bitmap, x: number, y: number) {
    if (x === 0 && y === 0 && img.w === this.viewWidth && img.h === this.viewHeight) {
      await this.send(cmd(0x86, 1));
      await this.send([0x2c], 0x2c);
      await this.send([0xc8, 0xef, 0x69, 0, ...(this.is2 ? [0x0e, 0x10] : this.is8 ? [0x38, 0x40] : [0x17, 0x70]), ...be(Math.trunc((this.width * this.width) / 64), 2)]);
      await this.send(joinZero(chunks(toBgr(rotate(img, this.turnFull()), true), 249)));
      await this.link.read(1024);
    } else {
      const [pixels, header] = this.update(img, x, y);
      await this.send(header);
      await this.send(pixels);
      this.count++;
    }
    await this.send(cmd(0xcf, 1));
    await this.link.read(1024);
  }
  /** Atualização parcial: cada linha leva a posição do primeiro ponto e a largura. */
  private update(src: Bitmap, x: number, y: number): [Uint8Array, number[]] {
    const o = this.orientation, W = this.viewWidth, H = this.viewHeight;
    const img = rotate(src, this.turnFull());
    let x0 = x, y0 = y;
    if (this.is8) {
      if (o === Orientation.Landscape) y0 = H - y - img.w;
      else if (o === Orientation.ReverseLandscape) x0 = W - x - img.h;
      else if (o === Orientation.Portrait) { x0 = H - y - img.h; y0 = H - x - img.w; }
      else { x0 = y; y0 = x; }
    } else if (o === Orientation.Portrait) x0 = W - x - img.h;
    else if (o === Orientation.ReversePortrait) y0 = H - y - img.w;
    else if (o === Orientation.ReverseLandscape) { y0 = W - x - img.w; x0 = H - y - img.h; }
    else { x0 = y; y0 = x; }

    const alpha = !this.is2 && this.rom > 88;
    const px = toBgr(img, alpha), line = img.w * (alpha ? 4 : 3), stride = this.is8 ? this.width : this.height;
    const raw = new Uint8Array(img.h * (line + 5));
    for (let r = 0; r < img.h; r++) {
      raw.set([...be((x0 + r) * stride + y0, 3), ...be(img.w, 2)], r * (line + 5));
      raw.set(px.subarray(r * line, (r + 1) * line), r * (line + 5) + 5);
    }
    const body = raw.length > 250 ? joinZero(chunks(raw, 249)) : raw;
    const out = new Uint8Array(body.length + 2);
    out.set(body);
    out.set([0xef, 0x69], body.length);
    return [out, [0xcc, 0xef, 0x69, 0, ...be(raw.length + 2, 3), 0, 0, 0, ...be(this.count, 4)]];
  }
}
