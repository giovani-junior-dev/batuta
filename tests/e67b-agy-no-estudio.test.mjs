// E6-7b: o Antigravity como orquestrador no Estúdio: comando montado pelo Estúdio, retomada, card e detector de tela do agy.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { configOrq, MOTORES_ORQ_SUPORTADOS, rotulosDoOrq } from '../plugin/estudio/orq-config.mjs';
import { montarComandoOrq } from '../plugin/estudio/orq-comando.mjs';
import { naCaixa, perguntaNaTela, tuiPronta } from '../plugin/estudio/orq-estado.mjs';
import { TELA } from '../plugin/hub/lib/harness-tui.mjs';
import { conversaAgyOrqExiste, homeAgyOrq, ultimaConversaAgyOrq } from '../plugin/hub/lib/orquestrador-agy.mjs';

const temp = () => mkdtempSync(join(tmpdir(), 'agy-e67b-'));
const projeto = (team = {}) => {
  const repo = temp().replace(/\\/g, '/');
  mkdirSync(join(repo, '.agy-sdlc'), { recursive: true });
  writeFileSync(join(repo, '.agy-sdlc', 'team.json'), JSON.stringify(team));
  return repo;
};
const ID = '5d8dad4b-c552-4b97-b9b7-e34c1e9b7d3f';
const base = (repo, team, extra = {}) => ({ repo, team, nomeProj: 'proj', tokenCanal: 'orq_segredo_do_canal', home: temp(), agyBin: ['agy-falso'], modeloPadrao: 'opus', ...extra });
const comAgy = (extra = {}) => { const repo = projeto({ orquestrador: { motor: 'agy', modelo: 'gemini-4-neon-high' } }); return { repo, r: montarComandoOrq(base(repo, { orquestrador: { motor: 'agy', modelo: 'gemini-4-neon-high' } }, extra)) }; };

test('E6-7b: o Estúdio monta o agy com a persona sdlc-orquestrador, HOME próprio e sem token em args nem env', () => {
  const { repo, r } = comAgy();
  assert.equal(r.ok, true, r.erro);
  assert.equal(r.motor, 'agy');
  assert.equal(r.cmd, 'agy-falso');
  assert.deepEqual(r.args.slice(0, 2), ['--agent', 'sdlc-orquestrador']);
  assert.ok(r.args.includes('--model') && r.args.includes('gemini-4-neon-high'));
  assert.equal(r.args.includes('--print'), false, 'TUI, não print');
  assert.equal(r.env.HOME, homeAgyOrq(repo));
  assert.equal(r.env.USERPROFILE, homeAgyOrq(repo));
  assert.equal(r.env.HOME.startsWith(repo), false, 'fora do projeto');
  assert.equal(JSON.stringify(r.env).includes('orq_segredo_do_canal'), false);
  assert.equal(JSON.stringify(r.args).includes('orq_segredo_do_canal'), false);
  // O token só existe na config do servidor MCP do HOME do orquestrador (único servidor).
  const cfg = JSON.parse(readFileSync(join(r.homeAgy, '.gemini', 'config', 'mcp_config.json'), 'utf8'));
  assert.deepEqual(Object.keys(cfg.mcpServers), ['batuta']);
  assert.equal(cfg.mcpServers.batuta.env.BATUTA_TOKEN, 'orq_segredo_do_canal');
  assert.equal(r.rotulo, 'Antigravity · gemini-4-neon-high');
  assert.equal(r.reg.harness, 'agy');
});

test('E6-7b: sem o token do canal o agy não abre (sem canal ele não faria nada)', () => {
  const repo = projeto({ orquestrador: { motor: 'agy' } });
  const r = montarComandoOrq({ ...base(repo, { orquestrador: { motor: 'agy' } }), tokenCanal: '' });
  assert.equal(r.ok, false);
  assert.equal(r.codigo, 'canal');
});

test('E6-7b: retomada do agy: id guardado e conversa existente retoma por --conversation; sem a conversa é nova, com aviso', () => {
  const { repo } = comAgy();
  const team = { orquestrador: { motor: 'agy' } };
  const reg = { harness: 'agy', sessionId: ID };
  const retoma = montarComandoOrq(base(repo, team, { reg, conversaAgyExiste: () => true }));
  assert.equal(retoma.retomar, true);
  assert.equal(retoma.sessionId, ID);
  assert.deepEqual(retoma.args.slice(retoma.args.indexOf('--conversation'), retoma.args.indexOf('--conversation') + 2), ['--conversation', ID]);
  assert.equal(retoma.reg.sessionId, ID);
  const sumiu = montarComandoOrq(base(repo, team, { reg, conversaAgyExiste: () => false }));
  assert.equal(sumiu.retomar, false);
  assert.equal(sumiu.args.includes('--conversation'), false);
  assert.match(sumiu.aviso, /não existe mais: esta é nova/);
  const nova = montarComandoOrq(base(repo, team, { reg, nova: true, conversaAgyExiste: () => true }));
  assert.equal(nova.retomar, false);
  assert.equal(nova.reg.anterior, ID);
  const doClaude = montarComandoOrq(base(repo, team, { reg: { harness: 'claude', sessionId: ID }, conversaAgyExiste: () => true }));
  assert.equal(doClaude.retomar, false, 'o id de outro harness não vale');
  assert.match(doClaude.aviso, /agora é Antigravity \(era Claude Code\)/);
});

test('E6-7b: o id da conversa do agy sai do brain do HOME do orquestrador', () => {
  const repo = projeto({});
  assert.equal(ultimaConversaAgyOrq(repo), null);
  const brain = join(homeAgyOrq(repo), '.gemini', 'antigravity-cli', 'brain');
  mkdirSync(join(brain, ID), { recursive: true });
  assert.equal(ultimaConversaAgyOrq(repo), ID);
  assert.equal(conversaAgyOrqExiste(repo, ID), true);
  assert.equal(conversaAgyOrqExiste(repo, '11111111-1111-1111-1111-111111111111'), false);
  assert.equal(conversaAgyOrqExiste(repo, '../x'), false);
});

test('E6-7b: card e painel: o Antigravity é suportado e o rótulo é Antigravity/agy; projeto antigo sem a chave segue no Claude', () => {
  assert.ok(MOTORES_ORQ_SUPORTADOS.includes('agy'));
  assert.deepEqual(rotulosDoOrq({ orquestrador: { motor: 'agy' } }), { sub: 'Antigravity', motor: 'agy' });
  assert.equal(configOrq({}).motor, 'claude');
  assert.deepEqual(rotulosDoOrq({}), { sub: 'Claude Code', motor: 'Claude' });
  const repo = projeto({});
  const r = montarComandoOrq({ ...base(repo, {}), tokenCanal: '', mcpArquivos: [], pluginInstalado: true, sessaoClaudeExiste: () => false });
  assert.equal(r.ok, true);
  assert.equal(r.motor, 'claude', 'sem a chave orquestrador, o Claude de sempre');
});

test('E6-7b: detector de tela do agy: pergunta de permissão é pergunta, o rodapé de trabalho não', () => {
  const trabalhando = '> faça\n────────\nesc to cancel   auto · sdlc-orquestrador (Gemini 4 Neon · high)  /agents  Generating...';
  const parado = '>\n────────\n? for shortcuts   auto · sdlc-orquestrador';
  assert.equal(perguntaNaTela(trabalhando, 'agy'), false, 'esc to cancel é o rodapé, não pergunta');
  assert.equal(perguntaNaTela(trabalhando), true, 'no Claude/Codex "Esc to cancel" segue sendo menu (comportamento antigo)');
  assert.equal(perguntaNaTela(parado, 'agy'), false);
  assert.equal(perguntaNaTela('Allow calling this tool? (y/n)', 'agy'), true);
  assert.equal(perguntaNaTela('Allow access to this file?', 'agy'), true);
  assert.equal(perguntaNaTela('Do you want to proceed?', 'agy'), true);
  assert.equal(perguntaNaTela('Trust this folder?', 'agy'), true);
  assert.match('Allow calling this tool?', TELA.agy.pergunta);
  assert.match('esc to cancel', TELA.agy.ocupado);
  assert.match('  Generating...', TELA.agy.ocupado);
});

test('E6-7b: agy pronto pelo rodapé "? for shortcuts" e texto colado na caixa ">"', () => {
  assert.equal(tuiPronta('>\n? for shortcuts  auto'), true);
  assert.equal(tuiPronta('Signing in...'), false);
  const colado = 'resposta anterior\n────\n> Faça em ordem e relate uma linha por item\n────\nesc to cancel';
  assert.equal(naCaixa(colado, 'Façaemordemerelate'), true, 'o começo do texto continua na caixa ">"');
  assert.equal(naCaixa('resposta\n────\n>\n────\n? for shortcuts', 'Façaemordemerelate'), false, 'caixa vazia: o Enter foi');
});
