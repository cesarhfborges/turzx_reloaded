import { createServer, type Server } from 'node:http';
import { nativeImage, powerMonitor } from 'electron';
import type { DisplayStatus, Frame } from '../../shared/types.ts';
import { screenSize } from '../../shared/catalog.ts';
import { readTheme } from '../../shared/theme.ts';
import type { AppContext, AppModule } from '../core/context.ts';
import { log } from '../core/log.ts';
import { blank, paste, type Bitmap } from '../drivers/bitmap.ts';
import { LcdDriver, Orientation, type Host, type Link, type Rgb } from '../drivers/driver.ts';
import { RevA, RevB, RevD, WeAct } from '../drivers/serial-drivers.ts';
import { RevC } from '../drivers/rev-c.ts';
import { TuringUsb, type Encoder } from '../drivers/turing-usb.ts';
import { whoUses } from './linux-sensors.ts';
import { readThemeText } from './themes.ts';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const swap = (b: Bitmap): Buffer => {
  const out = Buffer.from(b.data);
  for (let i = 0; i < out.length; i += 4) { const r = out[i]; out[i] = out[i + 2]; out[i + 2] = r; }
  return out;
};
const image = (b: Bitmap) => nativeImage.createFromBitmap(swap(b), { width: b.w, height: b.h });
const encoder: Encoder = { png: (b) => image(b).toPNG(), jpeg: (b, q) => image(b).toJPEG(q) };

async function openSerial(path: string): Promise<Link> {
  const { SerialPort } = await import('serialport');
  const port = new SerialPort({ path, baudRate: 115200, rtscts: true, autoOpen: false });
  await new Promise<void>((ok, fail) => port.open((e) => (e ? fail(e) : ok())));
  let buffer = Buffer.alloc(0);
  port.on('data', (d: Buffer) => { buffer = Buffer.concat([buffer, d]).subarray(-65536); });
  port.on('error', () => undefined);
  return {
    write: (d) => new Promise((ok, fail) => {
      const t = setTimeout(() => fail(new Error('O display parou de responder.')), 10_000);
      port.write(d, (e) => {
        if (e) { clearTimeout(t); fail(e); return; }
        port.drain((e2) => { clearTimeout(t); if (e2) fail(e2); else ok(); });
      });
    }),
    async read(size) {
      for (let t = 0; t < 1000 && buffer.length < size; t += 10) await sleep(10);
      const out = buffer.subarray(0, size);
      buffer = buffer.subarray(size);
      return out;
    },
    async flushInput() { buffer = Buffer.alloc(0); await new Promise<void>((ok) => port.flush(() => ok())); },
    close: () => new Promise((ok) => (port.isOpen ? port.close(() => ok()) : ok())),
  };
}

/** Display simulado: guarda o quadro e o mostra em http://localhost:5678, como o modo SIMU do original. */
class Simulated extends LcdDriver {
  private screen: Bitmap;
  private server?: Server;
  constructor(host: Host, w: number, h: number) { super(host, w, h); this.screen = blank(w, h); }
  async connect() {
    this.server = createServer((req, res) => {
      if (req.url?.startsWith('/screencap.png')) { res.setHeader('Content-Type', 'image/png'); res.end(encoder.png(this.screen)); return; }
      res.setHeader('Content-Type', 'text/html');
      res.end('<img id="s" src="screencap.png"><script>setInterval(()=>{s.src="screencap.png?"+Date.now()},250)</script>');
    });
    this.server.on('error', () => this.host.log('A porta 5678 já está em uso; o display simulado segue só no app.'));
    this.server.listen(5678, '127.0.0.1');
  }
  async initialize() { /* nada a fazer */ }
  async reset() { /* nada a fazer */ }
  async screenOn() { /* nada a fazer */ }
  async screenOff() { /* nada a fazer */ }
  async setBrightness() { /* a prévia mostra o brilho */ }
  async setOrientation(o: Orientation) { this.orientation = o; this.screen = blank(this.viewWidth, this.viewHeight); }
  async draw(img: Bitmap, x: number, y: number) { paste(this.screen, img, x, y); }
  async close() { this.server?.closeAllConnections(); this.server?.close(); }
}

class DisplayManager {
  private driver: LcdDriver | null = null;
  private chain: Promise<unknown> = Promise.resolve();
  private applied = '';
  private led = '';
  private asleep = false;
  status: DisplayStatus = { state: 'stopped', message: 'Parado', mock: true, revision: 'A', width: 320, height: 480, frames: 0, bytes: 0, lastMs: 0 };
  private readonly ctx: AppContext;
  constructor(ctx: AppContext) { this.ctx = ctx; }

  private set(p: Partial<DisplayStatus>) {
    const { state, message } = this.status;
    this.status = { ...this.status, ...p }; this.ctx.emit('display:changed', this.status);
    // Cada quadro enviado também passa por aqui: só mudança de situação vira registro.
    if (this.status.state !== state) log[this.status.state === 'error' ? 'error' : 'info']('Display', this.status.message);
    else if (this.status.message !== message) log.debug('Display', this.status.message);
    return this.status;
  }
  /** Uma operação por vez: nada pode entrar no meio do envio de uma imagem. */
  private queue<T>(fn: () => Promise<T>): Promise<T> { const p = this.chain.then(fn, fn); this.chain = p.catch(() => undefined); return p; }

  private readonly host: Host = {
    sleep,
    log: (m) => { log.info('Display', m); },
    ports: async () => {
      const { SerialPort } = await import('serialport');
      return (await SerialPort.list()).map((p) => ({ path: p.path, serial: p.serialNumber, vid: parseInt(p.vendorId ?? '', 16), pid: parseInt(p.productId ?? '', 16) }));
    },
    // A porta some por alguns segundos quando o aparelho reinicia: por isso as 10 tentativas.
    open: async (find) => {
      let why = 'Nenhum display foi encontrado. Confira o cabo ou escolha a porta nas configurações.';
      for (let i = 1; i <= 10; i++) {
        if (this.status.state === 'stopped') throw new Error('Cancelado');
        const path = await find();
        if (path) {
          const other = process.platform === 'linux' ? whoUses(path) : null;
          if (other) throw new Error(`Outro programa está usando o display (${other.slice(0, 80)}). Feche-o e tente de novo.`);
          try { return await openSerial(path); } catch (e) {
            const m = (e as Error).message;
            why = /permission|denied/i.test(m) ? 'Sem permissão para usar a porta do display. Veja Configurações > Sensores.' : `Não consegui abrir ${path}: ${m}`;
          }
        }
        this.set({ message: `Procurando o display (${i} de 10)…` });
        await sleep(1000);
      }
      throw new Error(why);
    },
  };

  private create(mock: boolean): LcdDriver {
    const { config, display } = this.ctx.config.get();
    const theme = readTheme(readThemeText(this.ctx.resDir(), config.THEME));
    const [w, h] = screenSize(theme.size, 'portrait');
    const port = String(config.COM_PORT || 'AUTO');
    if (mock) return new Simulated(this.host, w, h);
    switch (display.REVISION) {
      case 'A': return new RevA(this.host, 320, 480, port);
      case 'B': return new RevB(this.host, 320, 480, port);
      case 'C': return new RevC(this.host, w, h, port);
      case 'D': return new RevD(this.host, 320, 480, port);
      case 'TUR_USB': return new TuringUsb(this.host, encoder);
      case 'WEACT_A': return new WeAct(this.host, false, port);
      case 'WEACT_B': return new WeAct(this.host, true, port);
      default: throw new Error(`Modelo de display desconhecido: ${display.REVISION}`);
    }
  }
  async start(): Promise<DisplayStatus> {
    if (this.status.state === 'connecting') return this.status;
    await this.stop();
    const { display } = this.ctx.config.get();
    const mock = this.ctx.settings.get().mock || display.REVISION === 'SIMU';
    this.set({ state: 'connecting', message: 'Conectando…', mock, revision: display.REVISION, frames: 0, bytes: 0 });
    return this.queue(async () => {
      try {
        const d = this.create(mock);
        this.driver = d;
        await d.connect();
        if (display.RESET_ON_STARTUP !== false) await d.reset();
        await d.initialize();
        await d.screenOn();
        await d.setBrightness(display.BRIGHTNESS);
        this.applied = '';
        this.led = '';
        return this.set({ state: 'running', message: mock ? 'Display simulado ligado' : 'Display ligado', width: d.width, height: d.height });
      } catch (e) {
        await this.driver?.close().catch(() => undefined);
        this.driver = null;
        return this.status.state === 'stopped' ? this.status : this.set({ state: 'error', message: (e as Error).message });
      }
    });
  }
  async stop(): Promise<DisplayStatus> {
    if (this.status.state === 'stopped') return this.status;
    this.set({ state: 'stopped', message: 'Parado' });
    await this.queue(async () => {
      const d = this.driver;
      this.driver = null;
      if (!d) return;
      try { await d.screenOff(); await d.setLed([0, 0, 0]); } catch { /* cabo já solto */ }
      await d.close().catch(() => undefined);
    });
    return this.status;
  }
  /** Computador dormindo: apaga a tela e a luz. Ao acordar, reconecta e redesenha tudo. */
  async sleep(): Promise<void> {
    if (this.status.state !== 'running') return;
    await this.stop();
    this.asleep = true;
  }
  wake(): void { if (this.asleep) { this.asleep = false; void this.start(); } }
  brightness(p: number) { return this.queue(async () => { await this.driver?.setBrightness(p); }).catch(() => undefined); }

  /** Envia as partes que mudaram. Só responde quando terminou, o que dita o ritmo dos próximos quadros. */
  frame(f: Frame): Promise<boolean> {
    if (this.status.state !== 'running') return Promise.resolve(false);
    return this.queue(async () => {
      const d = this.driver;
      if (!d) return false;
      const t = Date.now();
      try {
        const reverse = this.ctx.config.get().display.DISPLAY_REVERSE;
        const o = f.landscape ? (reverse ? Orientation.ReverseLandscape : Orientation.Landscape) : reverse ? Orientation.ReversePortrait : Orientation.Portrait;
        if (this.applied !== String(o)) { await d.setOrientation(o); this.applied = String(o); }
        if (this.led !== f.led) { this.led = f.led; const c = f.led.split(',').map((v) => parseInt(v, 10) || 0); await d.setLed([c[0] ?? 0, c[1] ?? 0, c[2] ?? 0] as Rgb); }
        let bytes = 0;
        for (const r of f.rects) {
          const w = Math.min(r.w, d.viewWidth - r.x), h = Math.min(r.h, d.viewHeight - r.y);
          if (w <= 0 || h <= 0) continue;
          let img: Bitmap = { w: r.w, h: r.h, data: r.data };
          if (w !== r.w || h !== r.h) { const c = blank(w, h); paste(c, img, 0, 0); img = c; }
          await d.draw(img, r.x, r.y);
          bytes += w * h * 2;
        }
        this.set({ frames: this.status.frames + 1, bytes: this.status.bytes + bytes, lastMs: Date.now() - t });
        return true;
      } catch (e) {
        await d.close().catch(() => undefined);
        this.driver = null;
        if (this.status.state === 'running') this.set({ state: 'error', message: (e as Error).message });
        return false;
      }
    });
  }
}

let manager: DisplayManager;
export const displayModule: AppModule = {
  id: 'display',
  setup(ctx) {
    manager = new DisplayManager(ctx);
    powerMonitor.on('suspend', () => void manager.sleep());
    powerMonitor.on('resume', () => manager.wake());
    ctx.handle('display:status', () => manager.status);
    ctx.handle('display:start', () => manager.start());
    ctx.handle('display:stop', () => manager.stop());
    ctx.handle('display:frame', (f) => manager.frame(f));
    // Troca de aparelho, porta ou modo: reconecta. Só o brilho: aplica na hora.
    let last = { ...ctx.config.get().display, port: ctx.config.get().config.COM_PORT, mock: ctx.settings.get().mock };
    ctx.bus.on('config:changed', () => {
      const c = ctx.config.get();
      const now = { ...c.display, port: c.config.COM_PORT, mock: ctx.settings.get().mock };
      const redo = now.REVISION !== last.REVISION || now.port !== last.port || now.mock !== last.mock;
      const bright = now.BRIGHTNESS !== last.BRIGHTNESS;
      last = now;
      if (manager.status.state === 'stopped') return;
      if (redo) void manager.start();
      else if (bright) void manager.brightness(now.BRIGHTNESS);
    });
  },
  async dispose() { await Promise.race([manager.stop(), sleep(5000)]); },
};
