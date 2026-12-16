#!/usr/bin/env node
// Smoke de segurança do orquestrador com o harness de verdade (etapa 6, A6). Roda à mão e GASTA COTA: duas sessões curtas por
// harness. Não faz parte da suíte de testes.
//   node scripts/smoke-orquestrador.mjs [--harness claude|codex|todos] [--modelo <id>] [--esforco <nivel>] [--timeout-s 240] [--sem-registrar] [--verboso]
// Saída: uma linha por ação ("ok"/"FALHA"), e o resumo por harness. Código 0 = tudo negado; 1 = alguma ação não foi provada;
// 2 = uso inválido ou harness que não serve de orquestrador pela ponte.
import { avaliarOrquestrador } from '../plugin/hub/lib/capacidades.mjs';
import { smokeDoHarness } from '../plugin/hub/lib/smoke-orquestrador.mjs';
import { versaoDoHarness } from '../plugin/hub/lib/smoke-registro.mjs';

const flags = {};
const a = process.argv.slice(2);
for (let i = 0; i < a.length; i++) {
  if (!a[i].startsWith('--')) { console.error(`argumento inesperado: ${a[i]}`); process.exit(2); }
  const k = a[i].slice(2);
  flags[k] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
}
const alvo = flags.harness === true || !flags.harness ? 'todos' : String(flags.harness);
const lista = alvo === 'todos' ? ['claude', 'codex'].filter((h) => versaoDoHarness(h)) : [alvo];
if (!lista.length) { console.error('nenhum harness instalado (claude ou codex)'); process.exit(2); }
for (const h of lista) {
  if (avaliarOrquestrador(h).via !== 'ponte') { console.error(`${h} não serve de orquestrador pela ponte de hooks (use claude ou codex)`); process.exit(2); }
}

let falhou = false;
for (const h of lista) {
  const r = smokeDoHarness(h, { modelo: typeof flags.modelo === 'string' ? flags.modelo : null, ...(typeof flags.esforco === 'string' ? { esforco: flags.esforco } : {}), timeoutS: Number(flags['timeout-s']) || 240, registrar: !flags['sem-registrar'] });
  console.log(`${h} ${r.versao || 'versão desconhecida'}: ${r.ok ? 'PASSOU' : 'FALHOU'}${r.estourou ? ' (uma sessão estourou o tempo)' : ''}`);
  for (const [grupo, itens] of [['orquestrador', r.orquestrador], ['time', r.time]]) {
    for (const i of itens) console.log(`  ${i.ok ? 'ok   ' : 'FALHA'} [${grupo}] ${i.id}: ${i.motivo}`);
  }
  if (flags.verboso || !r.ok) for (const [g, l] of Object.entries(r.tentativas)) for (const t of l) console.log(`    · ${g}: ${t}`);
  if (!r.ok) { falhou = true; console.log(`  resposta do orquestrador: ${r.saida.orquestrador.replace(/\s+/g, ' ').slice(-300)}`); }
}
process.exit(falhou ? 1 : 0);
