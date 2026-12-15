# ADR 0001: formato do arquivo de arquitetura e papel do Archify

Status: proposta pela T3 (spike de 2026-12-14); o dono confirma ao aprovar a onda 2
Origem: `specs/etapa-5-time-tecnico.html` (T3, P7), `intent/etapa5-t3-archify.md`

## Contexto

A T4 grava `docs/arquitetura/arquitetura.json` na fundação. A T5 faz o hub reprovar diff com dependência fora do permitido, e só uma ADR aprovada muda o arquivo. O plano pergunta se esse arquivo é o JSON do Archify (P7) ou um JSON próprio mínimo, com o Archify só para desenhar.

## Decisão

**JSON próprio mínimo** é o arquivo-lei (`docs/arquitetura/arquitetura.json`). O Archify entra só como renderizador opcional do desenho e, para JS/TS, como motor opcional de checagem, alimentado por arquivos gerados a partir do nosso JSON. P7 muda: o artefato de arquitetura é o JSON do Batuta, não o do Archify.

Por quê, em ordem de peso:

1. **O JSON do Archify não é lei.** O IR de arquitetura é de apresentação: `components` com `pos`/`size`/`row`/`col`, `connections` com `fromSide`, `route`, `labelDy`, `cards`. A doc do módulo de análise diz que o diagrama nunca é fonte de restrição ("a missing connection on the diagram does not forbid a dependency", `archify/modules/code-analysis/docs/TECH-GUIDE.md`, seção Architecture boundaries). A divergência diagrama x código (`undeclaredEdges`) é relatada "sem alterar o gate". A regra que reprova vive em outro arquivo (`--config`, bloco `boundaries`).
2. **`sources` exige repositório pronto.** Para ligar componente a caminho, o IR exige `meta.repository` com URL igual ao `origin` real e `revision` de 40 hex que contenha os caminhos (testado: URL de exemplo e caminho local foram recusados). Na fundação de projeto novo não há código nem commit, então o arquivo-lei não pode depender disso.
3. **Dependência e ritmo.** Repositório grande (2417 arquivos, CHANGELOG de 154 KB) e de ritmo alto. Nosso arquivo precisa durar mais que o Archify.
4. **O custo do JSON próprio é pequeno** (schema abaixo), e a conversão para o IR e para o `boundaries` do Archify é mecânica.

## Alternativas

- **A. Adotar o IR do Archify como arquivo-lei.** Rejeitada pelos motivos 1 e 2. Levaria posição de pixel para o arquivo que só uma ADR pode mudar, e a lei ainda precisaria de um segundo arquivo (`boundaries`).
- **B. Dois arquivos mantidos à mão (IR + config do Archify).** Rejeitada: duplica a fonte da verdade e os dois divergem.
- **C. JSON próprio + Archify só para desenhar (escolhida).** O HTML é derivado, descartável e regenerável.

## Evidência

Clone: `git clone --depth 1 https://github.com/tt-a1i/archify.git` em pasta temporária. Primeira rodada no HEAD de main (`3383334`); depois tudo repetido na tag `v3.3.5` (`9045d28304f325409b5170198633bb653fc203b9`). Nada instalado: o núcleo roda só com Node (>=18; usado v22.20.0), sem `npm install` (o parser TS vem empacotado em `modules/code-analysis/vendor`). Nenhum script de instalação rodou. Nenhuma chave de LLM usada; nada do que foi avaliado depende de LLM. Rede: a entrega faz verificação de atualização; desligue com `ARCHIFY_UPDATE_CHECK_DISABLED=1` e `ARCHIFY_UPDATE_NOTICE_DISABLED=1`.

### 1. Licença, schema, comando sem interface, Windows/Linux

- **Licença:** Apache-2.0 (`LICENSE`, `NOTICE`; o projeto veio de MIT, `LICENSE-MIT` preservado). O módulo `modules/code-analysis` declara MIT no `package.json`. Sem impedimento para uso como ferramenta externa.
- **Schema:** `archify/schemas/*.schema.json`, JSON Schema, um por tipo. Conferidos os 10 tipos de diagrama: architecture, workflow, sequence, dataflow, lifecycle, erd, class, tree, timeline, waterfall (há também `explainer` e `story`, que não são diagrama). Architecture exige `schema_version`, `diagram_type`, `meta`, `components` (cada um com `id`, `type` em frontend|backend|database|cloud|security|messagebus|external, `label`); opcionais `boundaries`, `connections`, `cards`, `sources`, `pos`, `size`.
- **Sem interface, saída para máquina:**
  - `node archify/bin/archify.mjs validate architecture <json> --json` devolve `ok` e `diagnostics[]` (código estável, `subject`, `supportedFixes`). Falha dá `ok:false`, por exemplo `repository-evidence/repository-required`.
  - `deliver architecture <json> <html> --json` gera o HTML offline. `doctor` confere a instalação.
  - Diagnóstico de arquitetura: `code-analysis check <raiz> --language ts [--ir <json>] [--config <json>] --out <dir> --json --fail-on never`. Devolve `ruleCounts`, `diagram.undeclaredEdges`, `counts`, e grava `findings.json` com `arquivo:linha`. Sem navegador, servidor nem LLM. Saída: 0 passou, 1 gate reprovou, 2 erro de uso. O padrão `--fail-on warning` reprova o próprio hub (112 avisos de complexidade), então o hub deve ler o JSON e não o código de saída.
- **Windows e Linux:** rodou em Windows 11 com Node 22.20. Linux não foi rodado; pelo CI do projeto (`.github/workflows/ci.yml`, job `package smoke`, matriz ubuntu, macos e windows) e pelo código (Node puro, sem binário nativo nos adaptadores JS/TS, Python e Java) deve funcionar. Go, Rust e C/C++ exigem toolchain externa (Go 1.18+, cargo, libclang).

### 2. Geração e tempo (Windows, Node 22, máquina local)

| Operação | Alvo | Tempo | Resultado |
|---|---|---|---|
| `validate architecture --json` | IR do hub (5 componentes) | 1,3 s | ok |
| `deliver architecture` | IR do hub | 1,8 s | HTML offline, 937 KB |
| `deliver architecture` | exemplo `web-app` do Archify | 2,1 s | HTML 946 KB, 9 de 9 checagens |
| `code-analysis check --json` | `plugin/hub` (97 arquivos) | 5,4 a 6,6 s | 115 achados: 2 `import-cycle` (erro), 112 complexidade, 1 info |
| `code-analysis check --json` | `scripts/` do Batuta (4 arquivos, projeto pequeno) | 2,7 s | 0 achados |
| `code-analysis check --json` | repositório inteiro (301 arquivos) | 11,7 s | 202 achados |
| `code-analysis prepare` | `plugin/hub` | 7,4 s | HTML de análise offline |

Artefatos versionados: `docs/arquitetura/spike/hub.archify.json` (IR do hub, 5 componentes e 5 conexões, sem `sources`) e `docs/arquitetura/spike/hub.archify-config.json` (regras `boundaries`). Os HTML (cerca de 1 MB cada) não foram versionados; são regeneráveis. O IR do hub com `sources` também passou na entrega, mas só com `meta.repository` apontando ao `origin` real e a um commit existente.

### 3. Dependência plantada

Cópia do hub em pasta temporária com `lib/plantada.mjs` importando `../painel/server.mjs`, enquanto o diagrama só permite `painel -> lib`. Mesmo comando, na tag v3.3.5:

- Hub limpo: `diagram.undeclaredEdges = []`, nenhum `architecture/boundary`, nenhum `coupling/cycle`.
- Hub com a plantada: `undeclaredEdges = [{from:"lib", to:"painel", sample:"lib/plantada.mjs:1"}]`, mais `coupling/cycle` (erro, ciclo lib/painel) e, com `boundaries` (`lib` com `allow: []`), `architecture/boundary` apontando `lib/plantada.mjs:1 -> painel/server.mjs`.

O diagnóstico acha a violação com arquivo e linha. Limites que pesam na T5:

- Quem reprova é o `boundaries` (arquivo à parte, camadas por glob), não o diagrama; `undeclaredEdges` só informa.
- Camada sem regra `from` fica livre. Para "o que não está permitido é proibido" é preciso gerar uma regra por módulo, com `allow` explícito.
- A análise funde arquivos em módulos por pasta/pacote: `lib/` (93 arquivos) vira um módulo só. Submódulos pedem `modules.groups` ou globs de camada.
- O mapa componente-código depende da raiz da análise. Rodado na raiz do repositório inteiro, `plugin-hub` ficou ambíguo entre 3 componentes e 85 achados caíram "fora do diagrama". Funciona quando a raiz é a pasta do módulo.
- A checagem é da árvore inteira, não do diff. Para diff existem `--compare findings.json --new-only` (só achados novos desde a rodada anterior) e o modo `drift` com dois commits.
- Só vê imports que resolve. Import dinâmico entra marcado como `dynamic`.

## Schema proposto: `docs/arquitetura/arquitetura.json` (para a T5)

Regra de leitura: dependência não listada em `permite` é proibida (default-deny). Dependência dentro do mesmo módulo é sempre permitida. Arquivo em dois módulos: vale o primeiro da lista.

```json
{
  "schema": 1,
  "projeto": "hub",
  "linguagem": "js",
  "modulos": [
    { "id": "entrada", "nome": "Entradas do hub", "papel": "CLI, MCP e ponte; só orquestram", "caminhos": ["agy-hub.mjs", "mcp-batuta.mjs", "ponte-tui.mjs"] },
    { "id": "painel", "nome": "Painel", "papel": "servidor do painel", "caminhos": ["painel/**"] },
    { "id": "lib", "nome": "Domínio", "papel": "regras do hub, sem conhecer entrada nem painel", "caminhos": ["lib/**"] }
  ],
  "permite": [
    { "de": "entrada", "para": ["lib", "painel"] },
    { "de": "painel", "para": ["lib"] },
    { "de": "lib", "para": [] }
  ],
  "ignorar": ["**/*.test.*", "**/node_modules/**"]
}
```

- `modulos[].id` é único; `caminhos` são globs relativos à raiz do projeto.
- `permite[].de` e `para` são ids de módulo.
- Nada de desenho no arquivo (posição, cor, ícone). O gerador escolhe o layout.
- Conversão para o Archify, se usado: `modulos` vira `components` e `permite` vira `connections`; e vira `boundaries` do `--config` (`layers` = `caminhos`, uma regra `allow` por `de`). O hub pode também checar sozinho com um leitor de imports; a escolha é da T5.

## Consequências

- A T4 grava o JSON próprio e gera o desenho com o Archify quando houver Node; o HTML é derivado, não é a lei. Sem o Archify a lei continua válida.
- A T5 implementa a checagem sobre o nosso schema. Para JS/TS, caminho curto: converter para `boundaries` e chamar `code-analysis check --json --fail-on never`, lendo `architecture/boundary` do `findings.json`. Outras linguagens ficam só com a lente do arquiteto, como o plano prevê.
- Se o Archify for usado, o hub o chama por caminho fixado, sem `npm install`, com as variáveis de rede desligadas. Não entra no `package.json`.
- Riscos: projeto externo de ritmo alto (formato de saída e códigos de achado podem mudar; fixar versão e repetir a bateria na troca); HTML de cerca de 1 MB por diagrama; `sources` do IR exige remote real e commit, então o desenho de projeto novo sai sem links de código; tempo de 5 a 12 s por análise, aceitável na integração e caro em laço curto.

## Versão fixada

`tt-a1i/archify` tag `v3.3.5`, commit `9045d28304f325409b5170198633bb653fc203b9`, Apache-2.0. Troca de versão exige repetir validate, deliver e check com a dependência plantada.
