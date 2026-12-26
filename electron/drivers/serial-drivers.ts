/** Displays seriais simples: revisões A, B, D e WeAct. Comandos e contas anotados em MECHANICS.md. */
import { be, blank, chunks, rotate, toRgb565, type Bitmap } from './bitmap.ts';
import { Orientation, SerialDriver, type Host, type Rgb, type SerialPortInfo } from './driver.ts';

/** Turing 3.5" e UsbPCMonitor 3.5"/5"/7". */
export class RevA extends SerialDriver {
  protected find(p: SerialPortInfo[]) {
    return p.find((x) => x.serial === 'USB35INCHIPSV2' || (x.vid === 0x1a86 && x.pid === 0x5722))?.path ?? null;
  }
  private command(cmd: number, x = 0, y = 0, ex = 0, ey = 0) {
    return this.write([x >> 2, ((x & 3) << 6) + (y >> 4), ((y & 15) << 4) + (ex >> 6), ((ex & 63) << 2) + (ey >> 8), ey & 255, cmd]);
  }
  async initialize() {
    await this.write([69, 69, 69, 69, 69, 69]);
    const r = await this.link.read(6);
    await this.link.flushInput();
    // O Turing 3.5" não responde; os UsbPCMonitor dizem o tamanho repetindo o mesmo número seis vezes.
    const id = r.length === 6 && r.every((v) => v === r[0]) ? r[0] : 0;
    [this.width, this.height] = id === 2 ? [480, 800] : id === 3 ? [600, 1024] : [320, 480];
  }
  async reset() {
    await this.command(101);
    await this.link.close();
    await this.host.sleep(5000);
    await this.connect();
  }
  screenOn() { return this.command(109); }
  screenOff() { return this.command(108); }
  setBrightness(p: number) { return this.command(110, Math.trunc(255 - (p / 100) * 255)); }
  setOrientation(o: Orientation) {
    this.orientation = o;
    return this.write([0, 0, 0, 0, 0, 121, o + 100, ...be(this.viewWidth, 2), ...be(this.viewHeight, 2), 0, 0, 0, 0, 0]);
  }
  async draw(img: Bitmap, x: number, y: number) {
    await this.command(197, x, y, x + img.w - 1, y + img.h - 1);
    for (const c of chunks(toRgb565(img, 'little'), this.viewWidth * 8)) await this.write(c);
  }
}

/** XuanFang rev. B e flagship. As orientações invertidas são feitas aqui, girando a imagem. */
export class RevB extends SerialDriver {
  private sub = 0x01;
  protected find(p: SerialPortInfo[]) {
    return p.find((x) => x.serial === '2017-2-25' || (x.vid === 0x1a86 && x.pid === 0x5722))?.path ?? null;
  }
  private command(cmd: number, payload: number[] = []) {
    return this.write([cmd, ...Array.from({ length: 8 }, (_, i) => payload[i] ?? 0), cmd]);
  }
  async initialize() {
    await this.command(0xca, [...'HELLO'].map((c) => c.charCodeAt(0)));
    const r = await this.link.read(10);
    await this.link.flushInput();
    if (r.length === 10 && r[6] === 0x0a && [0x01, 0x02, 0x11, 0x12].includes(r[7])) this.sub = r[7];
    else this.host.log('O display não se identificou como revisão B; seguindo com o modo básico.');
  }
  async reset() {
    const o = this.orientation;
    await this.setOrientation(Orientation.Portrait);
    await this.draw(blank(this.viewWidth, this.viewHeight), 0, 0);
    await this.setOrientation(o);
  }
  screenOn() { return this.setBrightness(25); }
  screenOff() { return this.setBrightness(0); }
  setBrightness(p: number) {
    return this.command(0xce, [this.sub >= 0x11 ? Math.trunc((p / 100) * 255) : p === 0 ? 1 : 0]);
  }
  override async setLed(rgb: Rgb) { if (this.sub === 0x02 || this.sub === 0x12) await this.command(0xcd, rgb); }
  setOrientation(o: Orientation) { this.orientation = o; return this.command(0xcb, [this.isPortrait ? 0 : 1]); }
  async draw(img: Bitmap, x: number, y: number) {
    const reverse = this.orientation === Orientation.ReversePortrait || this.orientation === Orientation.ReverseLandscape;
    const x0 = reverse ? this.viewWidth - x - img.w : x, y0 = reverse ? this.viewHeight - y - img.h : y;
    await this.command(0xcc, [...be(x0, 2), ...be(y0, 2), ...be(x0 + img.w - 1, 2), ...be(y0 + img.h - 1, 2)]);
    for (const c of chunks(toRgb565(reverse ? rotate(img, 180) : img, 'big'), this.viewWidth * 8)) await this.write(c);
    await this.host.sleep(50);
  }
}

/** Kipye Qiye Smart Display 3.5". A posição deitada é feita aqui, girando a imagem. */
export class RevD extends SerialDriver {
  protected find(p: SerialPortInfo[]) { return p.find((x) => x.vid === 0x454d && x.pid === 0x4e41)?.path ?? null; }
  private async command(...bytes: number[]) { await this.write(bytes); await this.link.flushInput(); }
  async initialize() { /* não há saudação */ }
  reset() { return this.command(67, 66, 0xff, 0xff); }
  screenOn() { return this.setBrightness(25); }
  screenOff() { return this.setBrightness(0); }
  async setBrightness(p: number) {
    // Enviado duas vezes porque às vezes o aparelho ignora o primeiro.
    for (let i = 0; i < 2; i++) await this.command(67, 67, ...be(Math.round(p) * 5, 2));
  }
  setOrientation(o: Orientation) {
    this.orientation = o;
    return this.command(67, o === Orientation.ReversePortrait || o === Orientation.ReverseLandscape ? 71 : 72, 0, 0);
  }
  async draw(img: Bitmap, x: number, y: number) {
    let x0 = x, y0 = y, out = img;
    if (!this.isPortrait) { out = rotate(img, 270); x0 = this.width - y - img.h; y0 = x; }
    await this.command(67, 65, ...be(x0, 2), ...be(x0 + out.w - 1, 2), ...be(y0, 2), ...be(y0 + out.h - 1, 2));
    await this.command(68, 0, 0, 0);
    for (const c of chunks(toRgb565(out, 'big'), 63)) await this.write(Uint8Array.from([0x50, ...c]));
    await this.command(65, 0, 0, 0);
  }
}

/** WeAct Studio Display FS V1: 3.5" (série AB...) e 0.96" (série AD...). */
export class WeAct extends SerialDriver {
  private readonly prefix: string;
  constructor(host: Host, small: boolean, port: string) {
    super(host, small ? 80 : 320, small ? 160 : 480, port);
    this.prefix = small ? 'AD' : 'AB';
  }
  protected find(p: SerialPortInfo[]) {
    return p.find((x) => (x.vid === 0x1a86 && x.pid === 0xfe0c) || x.serial?.startsWith(this.prefix))?.path ?? null;
  }
  private level = 0;
  async initialize() {
    await this.link.flushInput();
    await this.write([0x42 | 0x80, 0x0a]);
    await this.link.read(19);
    await this.link.flushInput();
  }
  async reset() { /* o aparelho não precisa */ }
  screenOn() { return this.setBrightness(this.level); }
  async screenOff() {
    await this.setBrightness(0);
    if (this.prefix === 'AB') await this.write([0x06, 0, 0, 0x0a]);
    await this.write([0x07, 0x0a]);
  }
  setBrightness(p: number) {
    this.level = p;
    return this.write([0x03, Math.trunc((p / 100) * 255), 1000 & 255, 1000 >> 8, 0x0a]);
  }
  setOrientation(o: Orientation) { this.orientation = o; return this.write([0x02, o, 0x0a]); }
  async draw(img: Bitmap, x: number, y: number) {
    const le = (v: number) => [v & 255, v >> 8];
    await this.write([0x05, ...le(x), ...le(y), ...le(x + img.w - 1), ...le(y + img.h - 1), 0x0a]);
    for (const c of chunks(toRgb565(img, 'little'), this.viewWidth * 4)) await this.write(c);
  }
}
