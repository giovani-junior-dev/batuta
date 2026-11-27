// Isola o registro de projetos e o portal (~/.agy-sdlc) dos testes: nada de repos temporários no portal real.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

if (!process.env.AGY_SDLC_HOME) process.env.AGY_SDLC_HOME = mkdtempSync(join(tmpdir(), 'agy-home-'));
