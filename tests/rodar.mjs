// Roda a suíte com uma pasta temporária só dela e apaga essa pasta no fim. Sem isto, cada execução deixava centenas
// de pastas agy-* no %TEMP% (repos, homes e runs dos testes): 2,6 GB acumulados em uma semana.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = mkdtempSync(join(tmpdir(), 'agy-testes-'));
// A revisão cruzada usa o OpenCode quando ele está instalado: a suíte nunca chama o de verdade (o teste que precisa passa o falso).
const env = { ...process.env, TMPDIR: raiz, TEMP: raiz, TMP: raiz, AGY_SDLC_OPENCODE_BIN: join(raiz, 'sem-opencode'), AGY_SDLC_CLAUDE_ACP_BIN: join(raiz, 'sem-claude'), AGY_SDLC_CODEX_ACP_BIN: join(raiz, 'sem-codex'), AGY_SDLC_CLAUDE_BIN: join(raiz, 'sem-claude-tui'), AGY_SDLC_CODEX_BIN: join(raiz, 'sem-codex-tui') };
// Sem argumentos, roda todos os tests/*.test.mjs (arquivo novo entra sozinho).
const aqui = dirname(fileURLToPath(import.meta.url));
const pedidos = process.argv.slice(2);
const arquivos = pedidos.length ? pedidos : readdirSync(aqui).filter((n) => n.endsWith('.test.mjs')).sort().map((n) => join(aqui, n));
const r = spawnSync(process.execPath, ['--test', ...arquivos], { windowsHide: true, stdio: 'inherit', env });
// No Windows, um processo que ainda segura um arquivo faz o rm falhar: tenta de novo e, se não der, só avisa.
try { rmSync(raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }); } catch (e) { console.error(`aviso: não apaguei ${raiz}: ${e.message}`); }
process.exit(r.status ?? 1);
