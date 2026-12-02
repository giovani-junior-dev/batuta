#!/usr/bin/env node
// SEO do site: cabeçalho de cada página, páginas em português (site/pt/), sitemap, robots, llms.txt, 404 e _headers.
// As páginas de site/*.html são a fonte (inglês, com o português em <span lang="pt">). Rode depois de editar qualquer uma:
//   node scripts/site-seo.mjs
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SITE = fileURLToPath(new URL('../site/', import.meta.url));
const ORIGEM = 'https://batuta.vibecodado.com';
const REPO = 'https://github.com/giovani-junior-dev/batuta';
const VERSAO = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
const ler = (arq) => readFileSync(SITE + arq, 'utf8');
const gravar = (arq, txt) => writeFileSync(SITE + arq, txt, 'utf8');

// slug, nome curto (trilha de navegação), título e descrição por idioma.
const PAGINAS = [
  ['index', { en: 'Batuta', pt: 'Batuta' },
    { en: 'Batuta: Claude Code plugin that conducts a team of AI agents', pt: 'Batuta: plugin do Claude Code que rege um time de agentes de IA' },
    { en: 'Batuta is an open-source Claude Code plugin. Claude plans and approves; AI agents on Antigravity CLI and OpenCode code, review, test in a browser and document.',
      pt: 'Batuta é um plugin open source do Claude Code. O Claude planeja e aprova; agentes no Antigravity CLI e no OpenCode programam, revisam, testam no navegador e documentam.' }],
  ['how-it-works', { en: 'How it works', pt: 'Como funciona' },
    { en: 'How Batuta works: 7 stages from request to reviewed merge', pt: 'Como o Batuta funciona: 7 etapas do pedido ao merge revisado' },
    { en: 'How Batuta turns a request into a reviewed delivery: intent, plan, build in parallel, review, e2e in a browser, document and approve.',
      pt: 'Como o Batuta transforma um pedido em entrega revisada: intent, plano, build em paralelo, review, e2e no navegador, documentação e aprovação.' }],
  ['features', { en: 'Features', pt: 'Recursos' },
    { en: 'Batuta features: Studio, away mode, quota fallback and checks', pt: 'Recursos do Batuta: Estúdio, modo ausente e reserva de cota' },
    { en: 'Batuta features: the Studio, away mode, quota fallback, take over, checks, engines per role, permission policy, metrics and the portal.',
      pt: 'Recursos do Batuta: o Estúdio, modo ausente, reserva de cota, assumir um agente, checagens, motor por papel, política de permissão, métricas e o portal.' }],
  ['studio', { en: 'Studio tour', pt: 'Tour do Estúdio' },
    { en: 'Batuta Studio tour: every screen and what it is for', pt: 'Tour do Estúdio do Batuta: cada tela e para que serve' },
    { en: 'A tour of the Batuta Studio: the team on one screen, away mode, demands, the inspector, team setup, trust metrics, the machine monitor and the pipeline.',
      pt: 'Tour do Estúdio do Batuta: o time numa tela, modo ausente, demandas, o inspetor, configurar o time, métricas de confiança, monitor da máquina e o pipeline.' }],
  ['install', { en: 'Install', pt: 'Instalar' },
    { en: 'Install Batuta: Claude Code plugin setup in four steps', pt: 'Instalar o Batuta: plugin do Claude Code em quatro passos' },
    { en: 'Install Batuta (the agy-sdlc plugin for Claude Code): requirements, marketplace commands, setup and project adoption.',
      pt: 'Instale o Batuta (plugin agy-sdlc do Claude Code): requisitos, comandos do marketplace, setup e adoção do projeto.' }],
  ['commands', { en: 'Commands', pt: 'Comandos' },
    { en: 'Batuta commands: what each plugin command does', pt: 'Comandos do Batuta: o que faz cada comando do plugin' },
    { en: 'Reference for every Batuta command (agy-sdlc plugin): setup, adopt, intent, plan, run, status, estudio, painel, ausente and presente, plus how to close a project without leaving sessions open.',
      pt: 'Referência de cada comando do Batuta (plugin agy-sdlc): setup, adopt, intent, plan, run, status, estudio, painel, ausente e presente, e como encerrar um projeto sem deixar sessão aberta.' }],
  ['roadmap', { en: 'Roadmap', pt: 'Roadmap' },
    { en: 'Batuta roadmap: what shipped and what comes next', pt: 'Roadmap do Batuta: o que já saiu e o que vem a seguir' },
    { en: 'Batuta roadmap: what shipped in phase 1 and what is planned for phase 2.', pt: 'Roadmap do Batuta: o que saiu na fase 1 e o que está planejado para a fase 2.' }],
  ['changelog', { en: 'Changelog', pt: 'Changelog' },
    { en: 'Batuta changelog: every version and what changed', pt: 'Changelog do Batuta: cada versão e o que mudou' },
    { en: 'Batuta changelog: every tagged version and what changed.', pt: 'Changelog do Batuta: cada versão com tag e o que mudou nela.' }],
  ['contributing', { en: 'Contributing', pt: 'Como contribuir' },
    { en: 'Contributing to Batuta', pt: 'Como contribuir com o Batuta' },
    { en: 'How to contribute to Batuta: who can open issues and pull requests, and how to become a collaborator.',
      pt: 'Como contribuir com o Batuta: quem pode abrir issues e pull requests e como virar colaborador.' }],
  ['security', { en: 'Security', pt: 'Segurança' },
    { en: 'Batuta security policy', pt: 'Política de segurança do Batuta' },
    { en: 'Batuta security policy: report vulnerabilities privately through GitHub.', pt: 'Política de segurança do Batuta: reporte vulnerabilidades em privado pelo GitHub.' }],
  ['license', { en: 'License', pt: 'Licença' },
    { en: 'Batuta license: MIT', pt: 'Licença do Batuta: MIT' },
    { en: 'Batuta is released under the MIT license.', pt: 'O Batuta é distribuído sob a licença MIT.' }],
];
const SLUGS = PAGINAS.map((p) => p[0]);
const IDIOMAS = ['en', 'pt'];
const url = (slug, l) => `${ORIGEM}${l === 'pt' ? '/pt/' : '/'}${slug === 'index' ? '' : slug}`;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// Remove os <span lang="x"> (com o conteúdo), respeitando spans aninhados.
function semIdioma(html, l) {
  const abre = `<span lang="${l}">`;
  let saida = '', i = 0;
  for (;;) {
    const j = html.indexOf(abre, i);
    if (j < 0) return saida + html.slice(i);
    saida += html.slice(i, j);
    let nivel = 1, k = j + abre.length;
    while (nivel) {
      const a = html.indexOf('<span', k), f = html.indexOf('</span>', k);
      if (f < 0) throw new Error(`span sem fechamento perto de: ${html.slice(j, j + 80)}`);
      if (a >= 0 && a < f) { nivel++; k = a + 5; } else { nivel--; k = f + 7; }
    }
    i = k;
  }
}
const ENTIDADES = { '&amp;': '&', '&quot;': '"', '&lt;': '<', '&gt;': '>', '&middot;': '·', '&nbsp;': ' ', '&#39;': "'" };
const texto = (html) => html.replace(/<[^>]+>/g, '').replace(/&[a-z#0-9]+;/g, (e) => ENTIDADES[e] ?? e).replace(/\s+/g, ' ').trim();

// ---------- dados estruturados ----------
const INSTALAR = {
  en: [['Get the tools ready', 'Have Claude Code, the Antigravity CLI (agy) signed in with your Google account, Node 20 or newer and git. OpenCode is optional.'],
    ['Add the plugin to Claude Code', 'Run in your terminal: claude plugin marketplace add giovani-junior-dev/batuta, then claude plugin install agy-sdlc@agy-sdlc.'],
    ['Run the setup', 'In a Claude Code session run /agy-sdlc:setup. It checks and installs the agent personas, the Playwright MCP and the rest.'],
    ['Adopt your project and open the Studio', 'Inside your project, which must be a git repository, run /agy-sdlc:adopt and then /agy-sdlc:estudio.']],
  pt: [['Deixe as ferramentas prontas', 'Tenha o Claude Code, o Antigravity CLI (agy) logado na sua conta Google, Node 20 ou mais novo e git. O OpenCode é opcional.'],
    ['Adicione o plugin ao Claude Code', 'Rode no terminal: claude plugin marketplace add giovani-junior-dev/batuta e depois claude plugin install agy-sdlc@agy-sdlc.'],
    ['Rode o setup', 'Numa sessão do Claude Code rode /agy-sdlc:setup. Ele confere e instala as personas dos agentes, o MCP do Playwright e o resto.'],
    ['Adote o seu projeto e abra o Estúdio', 'Dentro do seu projeto, que precisa ser um repositório git, rode /agy-sdlc:adopt e depois /agy-sdlc:estudio.']],
};
function perguntas(htmlHome, l) {
  const bloco = semIdioma(htmlHome, l === 'pt' ? 'en' : 'pt').match(/<ul class="faq">([\s\S]*?)<\/ul>/);
  if (!bloco) throw new Error('a home não tem <ul class="faq">');
  return [...bloco[1].matchAll(/<li><h3>([\s\S]*?)<\/h3><p>([\s\S]*?)<\/p><\/li>/g)].map((m) => [texto(m[1]), texto(m[2])]);
}
function dados(slug, nome, titulo, desc, l, htmlHome) {
  const lingua = l === 'pt' ? 'pt-BR' : 'en';
  const site = { '@type': 'WebSite', '@id': `${ORIGEM}/#site`, url: `${ORIGEM}/`, name: 'Batuta', inLanguage: ['en', 'pt-BR'], publisher: { '@id': `${ORIGEM}/#projeto` } };
  const projeto = { '@type': 'Organization', '@id': `${ORIGEM}/#projeto`, name: 'Batuta', url: `${ORIGEM}/`, logo: `${ORIGEM}/favicon.svg`, sameAs: [REPO] };
  const pagina = { '@type': 'WebPage', '@id': `${url(slug, l)}#pagina`, url: url(slug, l), name: titulo[l], description: desc[l], inLanguage: lingua, isPartOf: { '@id': `${ORIGEM}/#site` },
    primaryImageOfPage: `${ORIGEM}/img/${l === 'pt' ? 'og-pt' : 'og'}.jpg` };
  const grafo = [site, projeto, pagina];
  if (slug === 'index') {
    grafo.push({ '@type': 'SoftwareApplication', '@id': `${ORIGEM}/#software`, name: 'Batuta', alternateName: 'agy-sdlc', description: desc[l], url: url('index', l),
      applicationCategory: 'DeveloperApplication', applicationSubCategory: 'Claude Code plugin', operatingSystem: 'Windows, Linux', softwareVersion: VERSAO,
      softwareRequirements: 'Claude Code, Antigravity CLI, Node.js 20+, git', license: 'https://opensource.org/license/mit', isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, downloadUrl: REPO, installUrl: url('install', l), releaseNotes: url('changelog', l),
      image: `${ORIGEM}/img/${l === 'pt' ? 'og-pt' : 'og'}.jpg`, author: { '@id': `${ORIGEM}/#projeto` } });
    grafo.push({ '@type': 'SoftwareSourceCode', name: 'Batuta', codeRepository: REPO, programmingLanguage: 'JavaScript', runtimePlatform: 'Node.js', license: 'https://opensource.org/license/mit', version: VERSAO });
    grafo.push({ '@type': 'FAQPage', '@id': `${url(slug, l)}#faq`, inLanguage: lingua,
      mainEntity: perguntas(htmlHome, l).map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
  } else {
    grafo.push({ '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Batuta', item: url('index', l) },
      { '@type': 'ListItem', position: 2, name: nome[l], item: url(slug, l) }] });
  }
  if (slug === 'install') {
    grafo.push({ '@type': 'HowTo', name: titulo[l], description: desc[l], inLanguage: lingua,
      step: INSTALAR[l].map(([n, t], i) => ({ '@type': 'HowToStep', position: i + 1, name: n, text: t, url: `${url(slug, l)}` })) });
  }
  if (slug === 'how-it-works' || slug === 'features') {
    grafo.push({ '@type': 'TechArticle', headline: titulo[l], description: desc[l], inLanguage: lingua, mainEntityOfPage: { '@id': `${url(slug, l)}#pagina` },
      author: { '@id': `${ORIGEM}/#projeto` }, publisher: { '@id': `${ORIGEM}/#projeto` }, image: `${ORIGEM}/img/${l === 'pt' ? 'og-pt' : 'og'}.jpg` });
  }
  if (slug === 'studio') {
    // Tour: um TechArticle com cada print do Estúdio como ImageObject (legenda = alt da imagem).
    const imagens = [...ler('studio.html').matchAll(/<img src="(img\/estudio\/[^"]+)" width="(\d+)" height="(\d+)"[^>]*alt="([^"]+)"/g)]
      .map(([, src, w, h, alt]) => ({ '@type': 'ImageObject', contentUrl: `${ORIGEM}/${src}`, width: Number(w), height: Number(h), caption: alt }));
    pagina.primaryImageOfPage = imagens[0]?.contentUrl || pagina.primaryImageOfPage;
    grafo.push({ '@type': 'TechArticle', headline: titulo[l], description: desc[l], inLanguage: lingua, mainEntityOfPage: { '@id': `${url(slug, l)}#pagina` },
      author: { '@id': `${ORIGEM}/#projeto` }, publisher: { '@id': `${ORIGEM}/#projeto` }, about: { '@id': `${ORIGEM}/#software` }, image: imagens });
  }
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': grafo }).replace(/</g, '\\u003c');
}

// ---------- cabeçalho ----------
const ALT = { en: 'A pixel-art orchestra of AI agents on stage, conducted by Claude. Title: Claude conducts. The agents play.', pt: 'Uma orquestra de agentes de IA em pixel art no palco, regida pelo Claude. Título: O Claude rege. Os agentes tocam.' };
function cabecalho(slug, nome, titulo, desc, l, htmlHome) {
  const imagem = `${ORIGEM}/img/${l === 'pt' ? 'og-pt' : 'og'}.jpg`;
  return [
    `<title>${esc(titulo[l])}</title>`,
    `<meta name="description" content="${esc(desc[l])}">`,
    `<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">`,
    `<link rel="canonical" href="${url(slug, l)}">`,
    `<link rel="alternate" hreflang="en" href="${url(slug, 'en')}">`,
    `<link rel="alternate" hreflang="pt-BR" href="${url(slug, 'pt')}">`,
    `<link rel="alternate" hreflang="x-default" href="${url(slug, 'en')}">`,
    `<meta property="og:site_name" content="Batuta">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${esc(titulo[l])}">`,
    `<meta property="og:description" content="${esc(desc[l])}">`,
    `<meta property="og:url" content="${url(slug, l)}">`,
    `<meta property="og:locale" content="${l === 'pt' ? 'pt_BR' : 'en_US'}">`,
    `<meta property="og:locale:alternate" content="${l === 'pt' ? 'en_US' : 'pt_BR'}">`,
    `<meta property="og:image" content="${imagem}">`,
    `<meta property="og:image:type" content="image/jpeg">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${esc(ALT[l])}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(titulo[l])}">`,
    `<meta name="twitter:description" content="${esc(desc[l])}">`,
    `<meta name="twitter:image" content="${imagem}">`,
    `<meta name="twitter:image:alt" content="${esc(ALT[l])}">`,
    `<link rel="alternate" type="text/plain" href="${ORIGEM}/llms.txt" title="llms.txt">`,
    `<script type="application/ld+json">${dados(slug, nome, titulo, desc, l, htmlHome)}</script>`,
    // Verificação do Google Search Console (propriedade https://batuta.vibecodado.com/). Não remover.
    ...(slug === 'index' && l === 'en' ? ['<meta name="google-site-verification" content="9KIUKYxXaUq7kjySUkG97mYp3V0K3n_x7UFA9Uu4xgQ">'] : []),
  ].join('\n') + '\n';
}
const VIEWPORT = '<meta name="viewport" content="width=device-width, initial-scale=1">\n';
const TEMA = '<meta name="theme-color"';
function trocarCabecalho(html, novo) {
  const a = html.indexOf(VIEWPORT), b = html.indexOf(TEMA);
  if (a < 0 || b < a) throw new Error('cabeçalho fora do formato esperado (viewport ... theme-color)');
  return html.slice(0, a + VIEWPORT.length) + novo + html.slice(b);
}
// Links internos sem .html: o Cloudflare Pages serve /install e redireciona /install.html.
const limparLinks = (html) => html.replace(new RegExp(`href="(${SLUGS.join('|')})\\.html(#[^"]*)?"`, 'g'), (_, s, h = '') => `href="${s === 'index' ? './' : s}${h}"`);
const ATIVOS = /(href|src)="(styles\.css|app\.js|palco\.js|palco-pixel\.js|estudio-demo\.js|favicon\.svg|img\/[^"]*)"/g;

// ---------- páginas ----------
mkdirSync(SITE + 'pt', { recursive: true });
let htmlHome = limparLinks(ler('index.html'));
const fontes = {};
for (const [slug, nome, titulo, desc] of PAGINAS) {
  let en = limparLinks(ler(`${slug}.html`))
    .replace(/<html[^>]*>/, '<html lang="en" data-lang="en">')
    .replace(/<script>try\{var l=localStorage[^\n]*<\/script>\n/, '');
  en = trocarCabecalho(en, cabecalho(slug, nome, titulo, desc, 'en', htmlHome));
  gravar(`${slug}.html`, en);
  fontes[slug] = en;
  let pt = trocarCabecalho(en, cabecalho(slug, nome, titulo, desc, 'pt', htmlHome))
    .replace(/<html[^>]*>/, '<html lang="pt-BR" data-lang="pt">')
    .replace(ATIVOS, '$1="../$2"')
    .replace('data-set-lang="en" aria-pressed="true"', 'data-set-lang="en" aria-pressed="false"')
    .replace('data-set-lang="pt" aria-pressed="false"', 'data-set-lang="pt" aria-pressed="true"');
  pt = semIdioma(pt, 'en');
  gravar(`pt/${slug}.html`, pt);
}

// ---------- 404 ----------
{
  const [, , titulo] = PAGINAS.find((p) => p[0] === 'license');
  void titulo;
  let p = fontes.license;
  const a = p.indexOf('<main'), b = p.indexOf('</main>');
  p = p.slice(0, a) + `<main id="conteudo">
<header class="abertura">
  <h1><span lang="en">This page is not in the programme</span><span lang="pt">Esta página não está no programa</span></h1>
  <p><span lang="en">The address may have changed. Start again from the stage.</span><span lang="pt">O endereço pode ter mudado. Recomece pelo palco.</span></p>
  <p style="margin-top:26px"><a class="btn" href="./"><span lang="en">Back to the home page</span><span lang="pt">Voltar para a página inicial</span></a></p>
</header>
` + p.slice(b);
  p = trocarCabecalho(p, `<title>Page not found | Batuta</title>\n<meta name="robots" content="noindex">\n`)
    .replace(/(href|src)="(?!https?:|#|\/|mailto:|data:)([^"]*)"/g, (_, at, v) => `${at}="/${v === './' ? '' : v}"`);
  gravar('404.html', p);
}

// ---------- sitemap, robots, _headers ----------
const dia = (slug) => statSync(`${SITE}${slug}.html`).mtime.toISOString().slice(0, 10);
gravar('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${PAGINAS.flatMap(([slug]) => IDIOMAS.map((l) => `  <url>
    <loc>${url(slug, l)}</loc>
    <lastmod>${dia(slug)}</lastmod>
    <xhtml:link rel="alternate" hreflang="en" href="${url(slug, 'en')}"/>
    <xhtml:link rel="alternate" hreflang="pt-BR" href="${url(slug, 'pt')}"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${url(slug, 'en')}"/>
  </url>`)).join('\n')}
</urlset>
`);
const ROBOS_IA = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'CCBot', 'Amazonbot', 'Bytespider', 'meta-externalagent', 'DuckAssistBot', 'MistralAI-User'];
gravar('robots.txt', `# Batuta: o site inteiro é público e pode ser lido, indexado e citado.
User-agent: *
Allow: /

# Buscadores e assistentes de IA: liberados de forma explícita.
${ROBOS_IA.map((r) => `User-agent: ${r}`).join('\n')}
Allow: /

Sitemap: ${ORIGEM}/sitemap.xml
`);
gravar('_headers', `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin

/img/*
  Cache-Control: public, max-age=604800

/llms.txt
  Content-Type: text/plain; charset=utf-8

/llms-full.txt
  Content-Type: text/plain; charset=utf-8

# O endereço técnico do Pages não entra no índice; vale o domínio próprio.
https://:project.pages.dev/*
  X-Robots-Tag: noindex
`);

// ---------- llms.txt ----------
const resumo = (l) => PAGINAS.map(([slug, nome, , desc]) => `- [${nome[l]}](${url(slug, l)}): ${desc[l]}`).join('\n');
gravar('llms.txt', `# Batuta

> Batuta is an open-source plugin for Claude Code (plugin id: agy-sdlc) that runs a team of AI coding agents. Claude plans and approves; agents on Antigravity CLI (Gemini) or OpenCode write the code, review it, test it in a real browser with Playwright and document it. Nothing ships without review. MIT license, version ${VERSAO}.

Key facts:

- Claude Code is the orchestrator. It interviews the user, writes the SPEC, cues each agent and approves. A hook blocks it from writing product code.
- Roles: dev (several in parallel, each in its own git worktree, test first), reviewer (read-only, file:line evidence against the SPEC), tester (end-to-end in a real browser), document (progress, decisions, timeline).
- Each role runs on Antigravity CLI or OpenCode, with its own model and reasoning effort.
- The hub is plain Node with no dependencies. It answers every permission request by role and path. Push, merge, reset and deletes are always denied to the agents.
- The user approves twice (intent and plan); the push waits for the user's OK.
- Requirements: Claude Code, Antigravity CLI signed in with a Google account, Node 20+, git. OpenCode is optional.
- Install: \`claude plugin marketplace add giovani-junior-dev/batuta\`, then \`claude plugin install agy-sdlc@agy-sdlc\`, then \`/agy-sdlc:setup\` and \`/agy-sdlc:adopt\` inside Claude Code.
- Not affiliated with Anthropic or Google.

## Pages

${resumo('en')}

## Português

${resumo('pt')}

## Source

- [GitHub repository](${REPO}): source code, README and issues
- [Full text of the site](${ORIGEM}/llms-full.txt): every page in one plain-text file
`);
function markdown(html) {
  let m = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  const palco = m.indexOf('<div class="texto"'); // na home, o palco (placas e porta) não é texto de leitura
  if (palco > 0) m = m.slice(palco);
  m = semIdioma(m, 'pt').replace(/<button[\s\S]*?<\/button>/g, '').replace(/<canvas[\s\S]*?<\/canvas>/g, '').replace(/<svg[\s\S]*?<\/svg>/g, '');
  m = m.replace(/<h1[^>]*>/g, '\n\n## ').replace(/<h2[^>]*>/g, '\n\n### ').replace(/<h3[^>]*>/g, '\n\n#### ').replace(/<\/h[1-4]>/g, '\n\n')
    .replace(/<li[^>]*>/g, '\n- ').replace(/<(p|pre|section|div|ol|ul|header)[^>]*>/g, '\n\n').replace(/<br[^>]*>/g, ' ').replace(/<\/?code>/g, '`').replace(/<\/(a|span)>/g, ' ');
  m = m.replace(/<[^>]+>/g, '').replace(/&[a-z#0-9]+;/g, (e) => ENTIDADES[e] ?? e);
  return m.split('\n').map((x) => x.replace(/[ \t]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').replace(/^- ?\n+(#### )?/gm, '- ').replace(/ +([.,;:])/g, '$1').trim();
}
gravar('llms-full.txt', `# Batuta: full text of the site

> ${PAGINAS[0][3].en} Version ${VERSAO}. Source: ${REPO}

${PAGINAS.filter(([s]) => s !== 'changelog').map(([slug, nome]) => `# ${nome.en}\n\nURL: ${url(slug, 'en')}\n\n${markdown(fontes[slug])}`).join('\n\n---\n\n')}
`);
console.log(`SEO gerado: ${PAGINAS.length} páginas x ${IDIOMAS.length} idiomas, sitemap, robots, llms.txt, 404 e _headers.`);
