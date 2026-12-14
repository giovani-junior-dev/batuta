// Hook da TUI de Claude Code e Codex (E4/E6): lê o evento no stdin e responde pela política do hub. A configuração do run
// vem de BATUTA_PONTE (ou do 1º argumento). Sem ela, PreToolUse nega (código 2): hook sem política nunca libera nada.
import { executarPonte } from './lib/ponte-tui.mjs';

const partes = [];
process.stdin.on('data', (d) => partes.push(d));
process.stdin.on('end', () => {
  const r = executarPonte(Buffer.concat(partes).toString('utf8'), process.env.BATUTA_PONTE || process.argv[2] || '');
  if (r.saida) process.stdout.write(r.saida);
  if (r.erro) process.stderr.write(r.erro);
  process.exitCode = r.codigo;
});
