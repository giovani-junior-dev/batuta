// F37: o título da seção não sai colado ao texto na SPEC gerada do plano.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gerarDoPlano, lerPlano } from '../plugin/hub/lib/plano.mjs';

const HTML = `<!doctype html><html><body data-slug="s1" data-intent="intent/s1.md"><h1>S1</h1>
<section id="objetivo"><h2>Objetivo</h2><p>Permitir  cadastrar
pessoas &amp; times.</p></section>
<section id="contrato"><h2>Contrato</h2><ul><li>entrada: nome</li><li>saída: id</li></ul></section>
<section id="comportamento"><h2>Comportamento</h2><p>Linha um<br>Linha dois</p></section>
<section id="nao-fazer"><h2>Não fazer</h2><p>Apagar dados</p></section>
<div class="phase" data-fase="1" data-status="draft"><h2>Fase 1</h2><ul>
<li data-id="T1.1" data-tipo="tarefa" data-dono="dev-1" data-arquivos="src/a.js">Criar a <code class="status">[]</code><span class="evid" data-run=""></span></li>
<li data-id="A1" data-tipo="aceite" data-prova="teste">Cadastra <code class="status">[]</code><span class="evid" data-run=""></span></li>
<li data-id="V1" data-tipo="validacao" data-por="verify">Verify <code class="status">[]</code><span class="evid" data-run=""></span></li>
</ul></div></body></html>`;

test('F37: título e texto da seção ficam em linhas separadas', () => {
  const p = lerPlano(HTML);
  assert.equal(p.objetivo, 'Objetivo\nPermitir cadastrar pessoas & times.');
  assert.equal(p.contrato, 'Contrato\nentrada: nome\nsaída: id');
  assert.equal(p.comportamento, 'Comportamento\nLinha um\nLinha dois');
  const { spec } = gerarDoPlano(p, 'abc123');
  assert.doesNotMatch(spec, /ObjetivoPermitir|ContratoentradaNome|ComportamentoLinha/);
  assert.match(spec, /## Objetivo\nPermitir cadastrar pessoas & times\./);
  assert.doesNotMatch(spec, /## Objetivo\nObjetivo/);
});
