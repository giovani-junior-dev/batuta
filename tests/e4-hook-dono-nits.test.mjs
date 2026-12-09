// D-36, camada 1 (nits da revisão): forma --flag=valor, chave --{...} e rotas do dono no Estúdio por qualquer cliente HTTP.
import './home-temp.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comandoDoDono } from '../plugin/hooks/dono.mjs';

test('hook do dono: --aprovar=, --modo=, --rodar= e --dono= também são do dono; chave --{...} no subcomando do dono nega', () => {
  for (const c of ['agy-hub intent --aprovar=x', 'agy-hub autonomia --modo=manual', 'agy-hub batedor --rodar=1', 'agy-hub entregar x --{confirmado,y}', 'agy-hub retomar x --dono=1']) assert.notEqual(comandoDoDono(c), null, c);
  assert.equal(comandoDoDono('agy-hub batedor --rodar --agendado'), null);
});

test('hook do dono: rotas do dono no Estúdio (autonomia, conta, token) por curl, irm, iwr, Invoke-WebRequest', () => {
  const u = (p) => `http://127.0.0.1:4710${p}`;
  for (const c of [
    `curl -X POST ${u('/api/autonomia')} -d '{"modo":"escura"}'`, `irm -Method Post -Uri ${u('/api/conta')}`, `iwr ${u('/api/token/trocar')} -Method POST`,
    `Invoke-WebRequest -Uri ${u('/api/e2e/conta')}`, 'curl -s http://localhost:4710/api/token/trocar -X POST', `curl -X POST ${u('/api/au')}'tonomia'`,
    'curl -X POST http://127.0.0.1:$PORT/api/$ROTA', 'iwr "http://127.0.0.1:$p/api/x" -Method POST', 'curl http://127.0.0.1:4710/api/%61utonomia -X POST',
  ]) assert.notEqual(comandoDoDono(c), null, c);
  for (const c of [`curl -s ${u('/api/sistema')}`, 'curl -s https://example.com/api/x', `irm ${u('/api/demandas')}`]) assert.equal(comandoDoDono(c), null, c);
});
