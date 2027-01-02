/** Instalador do que os sensores precisam. Só roda comandos desta lista, e só depois que a pessoa confirma. */
import { existsSync } from 'node:fs';
import { userInfo } from 'node:os';
import type { HwLib } from '../../shared/types.ts';
import type { AppModule } from '../core/context.ts';
import { log } from '../core/log.ts';
import { run, stream, which } from '../core/run.ts';
import { findLhm, lhmAnswers, openLhm } from './lhm.ts';
import { amdGpu, cpuTemperature, fans, hasGpuFrom } from './linux-sensors.ts';

const MANAGERS: Record<string, string[]> = {
  'apt-get': ['install', '-y'], dnf: ['install', '-y'], pacman: ['-S', '--noconfirm', '--needed'], zypper: ['--non-interactive', 'install'],
};
const PACKAGES: Record<string, Record<string, string>> = {
  'lm-sensors': { 'apt-get': 'lm-sensors', dnf: 'lm_sensors', pacman: 'lm_sensors', zypper: 'sensors' },
  ping: { 'apt-get': 'iputils-ping', dnf: 'iputils', pacman: 'iputils', zypper: 'iputils' },
  nvidia: { pacman: 'nvidia-utils' },
};
function installArgs(id: string): string[] | null {
  const m = Object.keys(MANAGERS).find((x) => which(x)), p = m && PACKAGES[id]?.[m];
  return m && p ? [m, ...MANAGERS[m], p] : null;
}
const USB_RULE = '/etc/udev/rules.d/70-usb-display.rules';
// Só o display é reacionado, nunca todos os aparelhos. O que decide se deu certo é a regra gravada: o recarregamento
// pode reclamar de outro aparelho e, no pior caso, a regra passa a valer ao reconectar o cabo.
const USB_SCRIPT = `printf '%s\\n' 'SUBSYSTEM=="usb", ATTR{idVendor}=="1cbe", MODE="0666"' > ${USB_RULE} || exit 1; udevadm control --reload-rules; udevadm trigger --subsystem-match=usb --attr-match=idVendor=1cbe; exit 0`;

interface Entry { id: string; name: string; purpose: string; installed: boolean; optional: boolean; detail: string; argv: string[] | null; /** Já está no computador e só falta abrir. */ open?: string }

async function linuxLibs(): Promise<Entry[]> {
  const user = userInfo().username;
  const groups = await run('id', ['-nG', user]).then((o) => o.trim().split(/\s+/)).catch(() => [] as string[]);
  const serial = existsSync('/etc/arch-release') ? 'uucp' : 'dialout';
  const nFans = fans().length, hasTemp = Number.isFinite(cpuTemperature());
  const list: Entry[] = [
    {
      id: 'lm-sensors', name: 'lm-sensors', purpose: 'Temperatura da CPU e rotação das ventoinhas', installed: !!which('sensors'), optional: false,
      detail: hasTemp ? 'Temperatura da CPU detectada.' : 'Temperatura da CPU ainda não detectada.', argv: installArgs('lm-sensors'),
    },
    {
      id: 'detect', name: 'Detecção de ventoinhas', purpose: 'Procura os chips da placa-mãe que medem as ventoinhas', installed: nFans > 0, optional: true,
      detail: nFans ? `${nFans} ventoinha(s) encontrada(s).` : 'Nenhuma encontrada. Pode ser preciso reiniciar depois.',
      argv: which('sensors-detect') ? ['sensors-detect', '--auto'] : null,
    },
    { id: 'ping', name: 'ping', purpose: 'Tempo de resposta da rede', installed: !!which('ping'), optional: false, detail: '', argv: installArgs('ping') },
    {
      id: 'serial', name: 'Permissão da porta do display', purpose: 'Deixa o app falar com displays ligados por porta serial', installed: groups.includes(serial),
      optional: false, detail: groups.includes(serial) ? 'Seu usuário já tem acesso.' : 'Depois de aplicar, saia da sessão e entre de novo.',
      argv: ['usermod', '-aG', serial, user],
    },
    {
      id: 'usb', name: 'Permissão de displays USB', purpose: 'Só para os modelos Turing novos: 4.6", 5.2", 8", 9.2" e 12.3"', installed: existsSync(USB_RULE),
      optional: true, detail: 'Reconecte o display depois de aplicar.', argv: ['sh', '-c', USB_SCRIPT],
    },
  ];
  if (hasGpuFrom('0x10de')) {
    const ok = await run('nvidia-smi', ['-L']).then(() => true).catch(() => false);
    list.unshift({
      id: 'nvidia', name: 'Driver NVIDIA (nvidia-smi)', purpose: 'Uso, memória, temperatura, ventoinha e frequência da GPU', installed: ok, optional: false,
      detail: ok ? 'Placa NVIDIA respondendo.' : 'Instale o driver da NVIDIA pelo gerenciador de drivers do sistema.', argv: installArgs('nvidia'),
    });
  }
  if (hasGpuFrom('0x1002'))
    list.unshift({ id: 'amd', name: 'GPU AMD', purpose: 'Leitura direta pelo sistema, sem instalar nada', installed: !!amdGpu(), optional: false, detail: '', argv: null });
  return list;
}
async function windowsLibs(): Promise<Entry[]> {
  const on = await lhmAnswers(), exe = on ? null : findLhm();
  return [
    {
      id: 'lhm', name: 'LibreHardwareMonitor', purpose: 'Temperaturas, ventoinhas e placa de vídeo', installed: on, optional: false,
      detail: on ? 'Respondendo.'
        : exe ? 'Instalado, mas não está aberto ou o servidor web dele está desligado.' : 'O app instala, configura e abre. O Windows vai pedir permissão.',
      open: exe ?? undefined,
      argv: which('winget') ? ['winget', 'install', '--id', 'LibreHardwareMonitor.LibreHardwareMonitor', '-e', '--accept-package-agreements', '--accept-source-agreements'] : null,
    },
    { id: 'nvidia', name: 'Driver NVIDIA (nvidia-smi)', purpose: 'Leitura da GPU NVIDIA', installed: !!which('nvidia-smi'), optional: true, detail: '', argv: null },
  ];
}
const entries = async (): Promise<Entry[]> => (process.platform === 'linux' ? linuxLibs() : process.platform === 'win32' ? windowsLibs() : []);

/** Uma instalação em andamento segura a atualização ao vivo, que fecharia o app no meio do pedido de senha. */
let installing = 0;
export const isInstalling = (): boolean => installing > 0;

export const hwlibsModule: AppModule = {
  id: 'hwlibs',
  setup(ctx) {
    const linux = process.platform === 'linux';
    ctx.handle('hwlibs:list', async () => (await entries()).map(({ argv, open, ...e }): HwLib => ({
      ...e, canInstall: (!!argv || !!open) && !e.installed, needsAdmin: linux, command: open ?? (argv ? argv.join(' ') : ''), ...(open ? { action: 'Ativar' } : {}),
    })));
    ctx.handle('hwlibs:install', async (id) => {
      const e = (await entries()).find((x) => x.id === id);
      /** Abrir faz parte: instalado e fechado, ele não entrega nenhum sensor. */
      const activate = async (exe: string) => {
        ctx.emit('hwlibs:log', `> ${exe}\n`);
        installing++;
        const why = await openLhm(exe).finally(() => { installing--; });
        log[why ? 'error' : 'info']('Bibliotecas', why ? `LibreHardwareMonitor: ${why}` : 'LibreHardwareMonitor: respondendo');
        return why ? { ok: false, message: why } : { ok: true, message: 'LibreHardwareMonitor: pronto.' };
      };
      if (e?.open) return activate(e.open);
      if (!e?.argv) return { ok: false, message: 'Este item precisa ser instalado manualmente.' };
      const [cmd, ...args] = linux ? ['pkexec', ...e.argv] : e.argv;
      if (!which(cmd)) return { ok: false, message: `Não encontrei o programa "${cmd}", que pede a senha de administrador.` };
      ctx.emit('hwlibs:log', `$ ${e.argv.join(' ')}\n`);
      log.info('Bibliotecas', `${e.name}: aplicando`, `$ ${e.argv.join(' ')}`);
      let last = '', out = '';
      installing++;
      const code = await stream(cmd, args, (t) => { out += t; last = t.trim().split('\n').at(-1) || last; ctx.emit('hwlibs:log', t); }).finally(() => { installing--; });
      log[code === 0 ? 'info' : 'error']('Bibliotecas', code === 0 ? `${e.name}: pronto` : `${e.name}: terminou com o código ${code}`, out);
      const exe = code === 0 && id === 'lhm' ? findLhm() : null;
      if (exe) return activate(exe);
      if (code === 0) return { ok: true, message: `${e.name}: pronto.` };
      if (linux && code === 126) return { ok: false, message: 'O pedido de senha foi fechado, e nada foi alterado.' };
      const why = last ? ` O sistema respondeu: ${last.slice(0, 200)}` : '';
      if (linux && code === 127) return { ok: false, message: `O sistema não autorizou a instalação, e nada foi alterado.${why}` };
      return { ok: false, message: `${e.name}: não deu certo (erro ${code}).${why}` };
    });
  },
};
