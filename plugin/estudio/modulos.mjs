// Pontos de encaixe do Estúdio e do portal: rotas e telas de cada funcionalidade em arquivo próprio.
//   rotas/<nome>.mjs e rotas-portal/<nome>.mjs → export function rotas(ctx) → async (req, res, url) => bool (true = respondeu)
//   export const passiva = true                → a rota não conta como uso (consulta periódica não impede o desligar por ociosidade)
//   public/mod/ e public/mod-portal/           → .js e .css carregados na página, em ordem alfabética
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const listar = (pasta, ext) => (existsSync(pasta) ? readdirSync(pasta).filter((n) => n.endsWith(ext)).sort() : []);

/** Carrega as rotas de uma pasta. Módulo quebrado sai com aviso e os outros seguem. */
export async function carregarRotas(pasta, ctx) {
  const lista = [];
  for (const nome of listar(pasta, '.mjs')) {
    try {
      const m = await import(pathToFileURL(join(pasta, nome)).href);
      lista.push({ passiva: m.passiva === true, rota: m.rotas(ctx) });
    } catch (e) { console.error(`rotas: ${nome} não carregou: ${e.message}`); }
  }
  return {
    /** true se algum módulo respondeu. Erro de módulo vira 500 (ou corta a resposta já começada), sem derrubar o servidor. */
    async atender(req, res, url, passiva) {
      for (const m of lista) {
        if (m.passiva !== passiva) continue;
        try { if (await m.rota(req, res, url)) return true; } catch (e) {
          if (res.headersSent) res.destroy(); else ctx.json(res, 500, { erro: e.message });
          return true;
        }
      }
      return false;
    },
  };
}

/** Caminho no disco de um estático "/<pasta>/<arquivo>.js|css" das pastas liberadas (subpasta sim, ".." não), ou null. */
export function arquivoModulo(publico, caminho, pastas) {
  const m = /^\/([a-z-]+)\/((?:[\w-]+\/)*[\w-][\w.-]*\.(?:js|css))$/.exec(caminho);
  if (!m || !pastas.includes(m[1])) return null;
  const arq = join(publico, m[1], m[2]);
  return existsSync(arq) ? arq : null;
}

/** Página com os módulos de tela da pasta no lugar dos marcadores <!-- modulos:css --> e <!-- modulos:js -->. */
export function paginaComModulos(arquivo, publico, pasta) {
  const css = listar(join(publico, pasta), '.css').map((n) => `<link rel="stylesheet" href="${pasta}/${n}">`).join('\n');
  const js = listar(join(publico, pasta), '.js').map((n) => `<script src="${pasta}/${n}"></script>`).join('\n');
  return readFileSync(arquivo, 'utf8').replace('<!-- modulos:css -->', () => css).replace('<!-- modulos:js -->', () => js);
}
