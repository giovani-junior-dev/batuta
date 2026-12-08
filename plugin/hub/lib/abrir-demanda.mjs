// F9: processo filho destacado que o laço abre para uma demanda nova (laco.mjs → abrirDemanda): init e primeiro estágio.
// Uso: node abrir-demanda.mjs <repo> <slug> <token>
import { abrirNoFilho } from './laco.mjs';

const [repo, slug, token] = process.argv.slice(2);
if (!repo || !slug || !token) process.exit(2);
const r = await abrirNoFilho(repo, slug, token);
process.exit(r.ok ? 0 : 1);
