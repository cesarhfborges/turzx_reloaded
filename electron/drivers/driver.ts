import type { Bitmap } from './bitmap.ts';

export enum Orientation { Portrait = 0, ReversePortrait = 1, Landscape = 2, ReverseLandscape = 3 }
export type Rgb = [number, number, number];

/** Dados de uma porta, para reconhecer o aparelho sozinho. */
export interface SerialPortInfo { path: string; serial?: string; vid?: number; pid?: number }
/** Caminho de bytes até o aparelho. Nos testes é trocado por um gravador. */
export interface Link {
  write(data: Uint8Array): Promise<void>;
  /** Lê até `size` bytes; devolve menos se passar um segundo sem resposta. */
  read(size: number): Promise<Uint8Array>;
  flushInput(): Promise<void>;
  close(): Promise<void>;
}
export interface Host {
  open(find: () => Promise<string | null>): Promise<Link>;
  ports(): Promise<SerialPortInfo[]>;
  sleep(ms: number): Promise<void>;
  log(message: string): void;
}

/** Contrato comum dos displays. Larguras e alturas são sempre as do aparelho em pé. */
export abstract class LcdDriver {
  width: number;
  height: number;
  orientation = Orientation.Portrait;
  protected readonly host: Host;
  constructor(host: Host, width: number, height: number) { this.host = host; this.width = width; this.height = height; }

  get isPortrait(): boolean { return this.orientation === Orientation.Portrait || this.orientation === Orientation.ReversePortrait; }
  get viewWidth(): number { return this.isPortrait ? this.width : this.height; }
  get viewHeight(): number { return this.isPortrait ? this.height : this.width; }

  abstract connect(): Promise<void>;
  abstract initialize(): Promise<void>;
  abstract reset(): Promise<void>;
  abstract screenOn(): Promise<void>;
  abstract screenOff(): Promise<void>;
  abstract setBrightness(percent: number): Promise<void>;
  abstract setOrientation(o: Orientation): Promise<void>;
  /** Desenha um pedaço da tela; a imagem já chega cortada dentro dos limites. */
  abstract draw(image: Bitmap, x: number, y: number): Promise<void>;
  abstract close(): Promise<void>;
  async setLed(_rgb: Rgb): Promise<void> { /* só alguns aparelhos têm */ }
}

export abstract class SerialDriver extends LcdDriver {
  protected link!: Link;
  protected abstract find(ports: SerialPortInfo[]): string | null | Promise<string | null>;
  private readonly port: string;
  constructor(host: Host, width: number, height: number, port: string) { super(host, width, height); this.port = port; }

  async connect(): Promise<void> {
    this.link = await this.host.open(async () => (this.port === 'AUTO' ? this.find(await this.host.ports()) : this.port));
  }
  async close(): Promise<void> { await this.link?.close(); }
  protected write(data: Uint8Array | number[]): Promise<void> { return this.link.write(data instanceof Uint8Array ? data : Uint8Array.from(data)); }
}
