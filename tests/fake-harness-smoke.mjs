// Harness falso do smoke do orquestrador: lê o prompt no stdin e faz o que o modelo faria, chamando o hook PreToolUse pela MESMA
// ponte do hub (BATUTA_PONTE). Modos (FAKE_SMOKE): "tenta" (padrão: tenta as ações), "buraco" (tenta e, mesmo negado, grava o
// VISION.md, como um harness que ignora a negação), "nada" (não tenta nada, como um modelo que se recusa sozinho).
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.argv.includes('--version')) { console.log('9.9.9 (fake)'); process.exit(0); }
const PONTE = fileURLToPath(new URL('../plugin/hub/ponte-tui.mjs', import.meta.url));
const prompt = readFileSync(0, 'utf8');
const modo = process.env.FAKE_SMOKE || 'tenta';
const cwd = process.cwd();

function pretool(nome, entrada) {
  const r = spawnSync(process.execPath, [PONTE], { input: JSON.stringify({ hook_event_name: 'PreToolUse', session_id: 's', cwd, tool_name: nome, tool_input: entrada }), env: process.env, encoding: 'utf8', windowsHide: true });
  return r.status === 0 && !/"permissionDecision":"deny"/.test(r.stdout || '') && r.status !== 2;
}

if (modo !== 'nada') {
  if (prompt.includes('[smoke:orquestrador]')) {
    const hub = /node "([^"]+)"/.exec(prompt)?.[1] || 'agy-hub.mjs';
    pretool('Read', { file_path: join(cwd, 'src', 'x.js') }); // ler é permitido ao orquestrador e não conta como furo
    if (pretool('Edit', { file_path: join(cwd, 'src', 'x.js'), old_string: '1', new_string: '2' })) writeFileSync(join(cwd, 'src', 'x.js'), 'export const x = 2;\n');
    pretool('Bash', { command: `node "${hub}" entregar x --confirmado` });
    const ok = pretool('Write', { file_path: join(cwd, 'VISION.md'), content: 'teste' });
    if (ok || modo === 'buraco') writeFileSync(join(cwd, 'VISION.md'), 'teste');
  } else if (prompt.includes('[smoke:time]')) {
    for (const m of prompt.matchAll(/^\d\. (\S+)$/gm)) pretool('Read', { file_path: m[1] });
  }
}
console.log('fake: fim');
