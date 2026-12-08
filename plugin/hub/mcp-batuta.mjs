import { createInterface } from 'node:readline';
import { sessaoDoCanal, ferramentasDoPapel, chamarFerramenta } from './lib/canal.mjs';

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
const responder = (id, result) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, result })}\n`);
rl.on('line', (linha) => {
  let req;
  try { req = JSON.parse(linha); } catch { return; }
  if (req.id === undefined) return;
  const { id, method, params = {} } = req;
  if (method === 'initialize') return responder(id, { protocolVersion: params.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'batuta', version: '0.47.0' } });
  if (method === 'ping' || method === 'server/discover') return responder(id, {});
  if (method === 'tools/list') {
    const sessao = sessaoDoCanal();
    return responder(id, { tools: sessao.ok ? ferramentasDoPapel(sessao.ctx.papel, sessao.ctx) : [] });
  }
  if (method === 'tools/call') {
    const sessao = sessaoDoCanal();
    const r = sessao.ok ? chamarFerramenta(sessao.ctx, params.name, params.arguments || {}) : { ok: false, texto: sessao.erro };
    return responder(id, { content: [{ type: 'text', text: r.texto }], isError: !r.ok });
  }
  process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } })}\n`);
});
rl.on('close', () => process.exit(0));
const paiOriginal = process.ppid;
const vigiaPai = setInterval(() => {
  try { process.kill(paiOriginal, 0); } catch (e) { if (e.code === 'ESRCH') process.exit(0); }
}, 2000);
vigiaPai.unref();
