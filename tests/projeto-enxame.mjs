// Projeto com uma demanda-mãe em fases e o agy falso, para os testes do enxame (E4).
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { git, projetoHub } from './projeto-hub.mjs';

const HUB = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'hub', 'agy-hub.mjs');

/**
 * fases: [{ id, depende_de?: [], arquivos, devs?: n, compartilhados? }]. Cada fase ganha `devs` tarefas (padrão 2) em
 * specs/<mae>/fases/<id>/tarefas. `verify`: texto do script que roda como verify (padrão: passa sempre); ele vê process.cwd().
 */
export function projetoEnxame({ mae = 'grande', fases, cenario = {}, time = {}, verify = null, iniciar = true } = {}) {
  const t = projetoHub({
    iniciar: false, slug: mae, adw: 'feature', spec: '# SPEC\nStatus: approved\n', cenario,
    time: { autonomia: 'escura', laco: 'hub', verify: { cmd: 'node verify-fixture.mjs', timeout_s: 60, trava: false, afetados: false }, max_agentes: 40, enxame: { vigia_espera_s: 5 }, ...time },
  });
  writeFileSync(join(t.repo, 'verify-fixture.mjs'), verify || 'process.exit(0);\n');
  git(t.repo, 'checkout', 'dev'); git(t.repo, 'add', 'verify-fixture.mjs'); git(t.repo, 'commit', '-q', '-m', 'verify fixture'); git(t.repo, 'checkout', 'main');
  const tabela = fases.map((f) => `| ${f.id} | ${(f.depende_de || []).join(', ') || '-'} | ${f.arquivos} | ${f.compartilhados || '-'} |`).join('\n');
  const spec = `# SPEC — ${mae}\nStatus: approved\n\n## Objetivo\nDemanda grande em fases.\n\n## Fases\n| Fase | Depende de | Arquivos | Compartilhados |\n|---|---|---|---|\n${tabela}\n\n## Critérios de aceite\n- A1 tudo funciona\n`;
  writeFileSync(join(t.repo, 'specs', mae, 'SPEC.md'), spec);
  for (const f of fases) {
    const dir = join(t.repo, 'specs', mae, 'fases', f.id, 'tarefas');
    mkdirSync(dir, { recursive: true });
    for (let n = 1; n <= (f.devs ?? 2); n++) writeFileSync(join(dir, `dev-${n}.md`), `# dev-${n} da fase ${f.id}\nFaça a sua parte da fase ${f.id}.\n`);
  }
  const rodar = (...a) => { // o hub com tempo largo (o estágio enxame roda as fases todas)
    let s;
    try { s = execFileSync(process.execPath, [HUB, ...a], { windowsHide: true, cwd: t.repo, env: t.env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 1500000 }); } catch (e) { s = String(e.stdout); }
    return JSON.parse(s.trim().split('\n').pop());
  };
  const i = iniciar ? t.hub('init', mae) : null;
  return { ...t, mae, rodar, init: i, fase: (id) => t.p(`${mae}--${id}`), HUB };
}
