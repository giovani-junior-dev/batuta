// Segredo que o agente precisa usar (o token do Estúdio na URL do e2e) mas que não pode ficar nos arquivos do run
// (prompt.md, resultado.json, traces, console do Playwright).
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** Troca cada segredo por *** no texto. */
export const semSegredos = (texto, segredos = []) => (segredos || []).reduce((t, s) => (s ? String(t).split(s).join('***') : t), String(texto ?? ''));

/** Sessão TUI: o agente lê o prompt.md, então o segredo vai por um arquivo fora do runDir e o prompt só diz onde. */
export function gravarArquivoDeSegredos(arquivo, segredos) {
  mkdirSync(dirname(arquivo), { recursive: true });
  writeFileSync(arquivo, `${segredos.filter(Boolean).join('\n')}\n`, { encoding: 'utf8', mode: 0o600 });
  try { chmodSync(arquivo, 0o600); } catch { /* sem chmod no Windows */ }
}
export const notaDeSegredos = (arquivo) => `\n\n## Segredo desta sessão\nOnde este prompt mostra "***" no lugar de um valor (por exemplo ?t=***, o token de acesso do app), use o valor que está em ${arquivo}. Não copie esse valor para o resultado, para log nem para arquivo do projeto.\n`;
export const removerArquivoDeSegredos = (arquivo) => { try { rmSync(arquivo, { force: true }); } catch { /* já removido */ } };

const LIMITE = 64 * 1024 * 1024;

/**
 * Varre a pasta do run: arquivo de texto com o segredo (json, jsonl, yml, log, trace, network, html...) vira ***; arquivo
 * binário com o segredo em claro é apagado (o que vale também para o que o Playwright gravou). → { trocados, apagados }
 */
export function varrerSegredos(dir, segredos) {
  const out = { trocados: [], apagados: [] };
  const alvos = (segredos || []).filter(Boolean).map((s) => Buffer.from(s));
  if (!alvos.length || !existsSync(dir)) return out;
  const andar = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) { andar(p); continue; }
      if (!e.isFile()) continue;
      let buf;
      try { if (statSync(p).size > LIMITE) continue; buf = readFileSync(p); } catch { continue; }
      if (!alvos.some((a) => buf.includes(a))) continue;
      const binario = buf.subarray(0, 8192).includes(0);
      try {
        if (binario) { rmSync(p, { force: true }); out.apagados.push(p); } else { writeFileSync(p, semSegredos(buf.toString('utf8'), segredos)); out.trocados.push(p); }
      } catch { /* arquivo preso: o próximo passo tenta de novo */ }
    }
  };
  andar(dir);
  return out;
}
