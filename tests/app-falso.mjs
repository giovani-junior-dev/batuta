// App falso para testar o e2e: responde 200 e, enquanto o arquivo de queda existir, 502.
// Uso: node app-falso.mjs <porta> <arquivo-de-queda>
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';

const [porta, queda] = process.argv.slice(2);
createServer((req, res) => {
  const fora = queda && existsSync(queda);
  // Flag "morrer": o app encerra o processo na próxima requisição (e apaga o flag, para a subida seguinte ficar de pé).
  if (fora && readFileSync(queda, 'utf8') === 'morrer') { rmSync(queda, { force: true }); req.socket.destroy(); process.exit(0); }
  res.writeHead(fora ? 502 : 200, { 'content-type': 'text/plain' });
  res.end(fora ? '502 Bad Gateway' : 'ok');
}).listen(Number(porta), '127.0.0.1');
