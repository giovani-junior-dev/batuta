// Roda a suíte com uma pasta temporária só dela e apaga essa pasta no fim. Sem isto, cada execução deixava centenas
// de pastas agy-* no %TEMP% (repos, homes e runs dos testes): 2,6 GB acumulados em uma semana.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const raiz = mkdtempSync(join(tmpdir(), 'agy-testes-'));
const env = { ...process.env, TMPDIR: raiz, TEMP: raiz, TMP: raiz };
const r = spawnSync(process.execPath, ['--test', ...process.argv.slice(2)], { windowsHide: true, stdio: 'inherit', env });
// No Windows, um processo que ainda segura um arquivo faz o rm falhar: tenta de novo e, se não der, só avisa.
try { rmSync(raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }); } catch (e) { console.error(`aviso: não apaguei ${raiz}: ${e.message}`); }
process.exit(r.status ?? 1);
