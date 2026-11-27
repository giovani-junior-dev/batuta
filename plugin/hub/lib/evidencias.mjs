// Evidências do e2e: vídeo e trace que o tester grava pelo MCP playwright (--caps devtools).
// O trace sai como pasta (traces/*.trace, *.network, resources/); aqui vira trace.zip, o formato que o
// Trace Viewer abre (npx playwright show-trace trace.zip, ou trace.playwright.dev, que roda no navegador).
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { deflateRawSync } from 'node:zlib';

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function arquivosDe(dir) {
  const out = [];
  for (const nome of readdirSync(dir)) {
    const p = join(dir, nome);
    if (statSync(p).isDirectory()) out.push(...arquivosDe(p)); else out.push(p);
  }
  return out;
}

/** Zip mínimo (deflate, sem dependências). `arquivos`: [{ nome, dados: Buffer }]. */
export function zipar(arquivos) {
  const locais = [];
  const centrais = [];
  let offset = 0;
  for (const { nome, dados } of arquivos) {
    const nomeBuf = Buffer.from(nome.split(sep).join('/'), 'utf8');
    const comp = deflateRawSync(dados);
    const crc = crc32(dados);
    const loc = Buffer.alloc(30);
    loc.writeUInt32LE(0x04034b50, 0); loc.writeUInt16LE(20, 4); loc.writeUInt16LE(0x0800, 6); loc.writeUInt16LE(8, 8);
    loc.writeUInt32LE(crc, 14); loc.writeUInt32LE(comp.length, 18); loc.writeUInt32LE(dados.length, 22); loc.writeUInt16LE(nomeBuf.length, 26);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8); cen.writeUInt16LE(8, 10);
    cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(comp.length, 20); cen.writeUInt32LE(dados.length, 24); cen.writeUInt16LE(nomeBuf.length, 28);
    cen.writeUInt32LE(offset, 42);
    locais.push(loc, nomeBuf, comp);
    centrais.push(cen, nomeBuf);
    offset += loc.length + nomeBuf.length + comp.length;
  }
  const central = Buffer.concat(centrais);
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(arquivos.length, 8); fim.writeUInt16LE(arquivos.length, 10);
  fim.writeUInt32LE(central.length, 12); fim.writeUInt32LE(offset, 16);
  return Buffer.concat([...locais, central, fim]);
}

/** Empacota <dir>/traces em <dir>/trace.zip (idempotente). Devolve o caminho ou null. */
export function empacotarEvidencias(dir) {
  const traces = join(dir, 'traces');
  if (!existsSync(traces)) return null;
  const arqs = arquivosDe(traces);
  if (!arqs.some((a) => a.endsWith('.trace'))) return null;
  const destino = join(dir, 'trace.zip');
  writeFileSync(destino, zipar(arqs.map((a) => ({ nome: relative(traces, a), dados: readFileSync(a) }))));
  return destino;
}

/** Vídeos e traces de um run de agente (specs/<slug>/runs/<run>/<agente>), caminhos relativos a ele. */
export function listarEvidencias(base) {
  const pw = join(base, 'playwright-mcp');
  if (!existsSync(pw)) return [];
  const out = [];
  for (const nome of readdirSync(pw).sort()) {
    const tipo = nome.endsWith('.webm') ? 'video' : nome === 'trace.zip' ? 'trace' : null;
    if (tipo) out.push({ tipo, arquivo: `playwright-mcp/${nome}`, bytes: statSync(join(pw, nome)).size });
  }
  return out;
}
