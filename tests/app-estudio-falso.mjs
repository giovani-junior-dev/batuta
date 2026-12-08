// App falso que se comporta como o Estúdio no e2e (D-10): responde 200 e registra o endereço COM o token de acesso em
// .agy-sdlc/estudio-servidor.json (na pasta onde roda). O registro diz também se o hub subiu o app em modo de teste (AGY_ESTUDIO_MODO_TESTE, G5). Uso: node app-estudio-falso.mjs <porta> <token>
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';

const [porta, token] = process.argv.slice(2);
createServer((req, res) => res.end('ok')).listen(Number(porta), '127.0.0.1', () => {
  mkdirSync('.agy-sdlc', { recursive: true });
  writeFileSync('.agy-sdlc/estudio-servidor.json', JSON.stringify({ url: `http://127.0.0.1:${porta}/?t=${token}`, porta: Number(porta), pid: process.pid, modo_teste: process.env.AGY_ESTUDIO_MODO_TESTE || null }));
});
