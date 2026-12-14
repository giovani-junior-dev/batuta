// Isola o registro de projetos e o portal (~/.agy-sdlc) dos testes: nada de repos temporários no portal real, e nada
// do ambiente de quem roda entra nos testes. Na VPS o login exporta AGY_SDLC_PROJETOS e os testes do vigia viam os
// projetos reais; um AGY_SDLC_HOME de fora apontaria para o registro de verdade. Os dois são sempre do teste.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

delete process.env.AGY_SDLC_PROJETOS;
process.env.AGY_SDLC_HOME = mkdtempSync(join(tmpdir(), 'agy-home-'));
delete process.env.AGY_SDLC_ORQ; // a marca do orquestrador (D-36) não entra nos testes: quem roda é o dono
// A trava de verify do teste é só do teste: o verify do hub que roda esta suíte segura a trava real da máquina, e a
// política negaria os comandos de teste dos casos.
process.env.AGY_SDLC_VERIFY_TRAVA_DIR = mkdtempSync(join(tmpdir(), 'agy-trava-'));
