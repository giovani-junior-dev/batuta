# Intent: identidade por papel, com limite imposto pelo hub (etapa 5, T1)

Status: approved
Slug: etapa5-t1-identidade
Data: 2026-12-14
Tipo: feat. Plano aprovado: `specs/etapa-5-time-tecnico.html`, fase T1. Roda em paralelo com T2 e T3.

## Problema
A persona de cada papel diz o que fazer, mas não quem o papel é nem até onde pode ir. O que a persona proíbe depende do agente obedecer; nada no hub barra a escrita fora do papel. O orquestrador ainda decide fronteira de módulo e ADR.

## Resultado esperado
1. As personas de `plugin/agy-plugin/agents/sdlc-*.md` e `plugin/agents/orquestrador.md` abrem com seis seções fixas (Profissão e finalidade, Artefato, Decide e veta, Limite, Régua, Passagem), antes do fluxo, que fica como está.
2. O frontmatter declara `escreve:` e `nunca:` (globs). `policy.mjs` lê os campos (uma vez, com cache) e nega a escrita fora deles, somando aos freios atuais. A negação vira evento e passa pela negação explicada, com o limite do papel.
3. Um teste de formato falha se a persona não tiver as seis seções ou se o Limite escrito não tiver par no frontmatter.
4. O orquestrador só conduz: perde as decisões de fronteira de módulo e de ADR (gatilhos `codebase-design` e `domain-modeling`), que passam ao arquiteto; a Passagem registra isso. O `guard-orquestrador` segue barrando código.
5. `plugin/CONTRATO.md` descreve o formato e a regra.

## Fora do escopo
- Personas de produto, arquiteto e qualidade (T2). Arquivo de arquitetura e teste de aceite (T3).
- Limite para escrita por shell: continua nas regras de shell atuais.
- Versão, CHANGELOG, README, site.

## Critério de pronto
- Com um agente falso de cada papel tentando escrever fora do seu `escreve:`, o hub nega e registra o evento (teste novo).
- Nenhum teste antigo enfraquecido; os testes relacionados passam.
