---
feature: Hospedagem da página num endereço público, com cabeçalhos de segurança, deploy da main e conferência do que foi publicado
status: concluído
date: 2026-12-25
related:
  - 005-hospedagem/requirements.md
  - 005-hospedagem/design.md
origin: concepção
---

# 005 — Hospedagem — Tasks

"Portão", nas etapas abaixo, é `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm test:navegadores`, com o resultado anotado ao executar.

Toda tarefa de teste só fecha com cada teste visto falhando uma vez, com a linha que ele guarda sabotada, e o PR diz o que foi sabotado.

## Etapa 1 — A página com os cabeçalhos da hospedagem

Bloqueada por: nenhuma.
PR: 1 de 1 (#45).

Entrega: `pnpm servir` manda os cabeçalhos que irão ao ar, e a página funciona com eles nos três navegadores.

- [x] `scripts/hospedagem.mjs`: `arquivosServidos`, `enderecoDe` e `lerCabecalhos`, que recusa com erro a linha que não entende. — RF-05, ADR-3
- [x] `public/_headers`: a regra `/*` do design. — RF-04, RF-05, ADR-2
- [x] `test/hospedagem.test.js`: o que o leitor aceita e o que recusa (outra regra, cabeçalho repetido ou fora da regra, linha solta); a CSP do cabeçalho igual à da `<meta>` das duas páginas mais `frame-ancestors 'none'`; o HSTS sem `includeSubDomains` e sem `preload`; nenhum `Cache-Control`, `Cross-Origin-Opener-Policy` nem `clipboard-write`. — RF-04, RF-05, RNF-05, ADR-2, ADR-3
- [x] `scripts/servir.mjs` e `test/servir.test.js`: os cabeçalhos nas respostas 200 e 404, e 404 para `/_headers`. — RF-02, RF-05, ADR-3
- [x] `test/navegadores/pagina.navegador.js` e `pagina-analise.navegador.js`: todos os testes com os cabeçalhos, com cada recusa da CSP avisada duas vezes; o controle do envio pelo worker continua sem política nenhuma. Vistos falhando: a análise, sem o `blob:` no cabeçalho, e a cópia, com `clipboard-write=()`. — RF-03, RNF-01, ADR-2
- [x] `test/navegadores/pagina.navegador.js`: uma página de outra origem não consegue mostrar o Rastrodado dentro dela e, sem o `frame-ancestors`, consegue. — RF-05, ADR-2
- [x] `CLAUDE.md` e `docs/stack.md`: o `_headers`, e a CSP em quatro lugares. — RF-12
- [x] Portão: verde em 2026-12-25, com 1856 testes no Node e 387 nos três navegadores. — RNF-04

## Etapa 2 — O endereço, a prévia e o buscador

Bloqueada por: Etapa 1.
PR: 1 de 1 (#46).

Entrega: a configuração que a plataforma aceita, e o endereço completo em tudo o que o buscador e a prévia leem.

- [x] `wrangler.json`: só `public/`, um endereço, a página de erro, e o `workers_dev` e o `preview_urls` desligados. A pasta `.wrangler/` entra no `.gitignore`. — RF-01, RF-02, RNF-02, RNF-03, ADR-1
- [x] `scripts/hospedagem.mjs` e `test/hospedagem.test.js`: `origemPublica`, e cada chave da configuração conferida. — RF-01, ADR-4
- [x] `public/index.html`, `robots.txt` e `sitemap.xml`: o `canonical`, o `og:url` e o `og:image` com o endereço completo, e o mapa com a página inicial. — RF-11, ADR-4
- [x] `test/descoberta.test.js` e `test/pagina/html.test.js`: todo endereço completo é o da configuração; a página de erro continua com `noindex` e sem `canonical`; o `canonical` é a única exceção à regra dos recursos da própria página, e outro `<link>` para fora reprova. — RF-11, ADR-4
- [x] `scripts/servir.mjs`: o tipo do `.xml`. — RF-11, RNF-04
- [x] Na versão do `wrangler` que o workflow vai fixar, o `deploy --dry-run` aceita o `wrangler.json`, e o `wrangler dev` aceita o `_headers`. — RF-01, RNF-06, ADR-1
- [x] `specs/004-pagina/design.md`: a linha que diz que o ADR-10 foi substituído. — ADR-4
- [x] Portão: verde em 2026-12-25, com 1869 testes no Node e 387 nos três navegadores. — RNF-04

## Etapa 3 — A conferência do que está no ar

Bloqueada por: Etapa 2.
PR: 1 de 1 (#47).

Entrega: um comando que compara um endereço com o repositório e diz o que difere, provado contra o `wrangler dev`.

- [x] `scripts/conferir-hospedagem.mjs` e o comando `hospedagem:conferir` do `package.json`: as verificações do design, a repetição com a espera por parâmetro e a tabela no terminal e no resumo do deploy. Só usa módulos do Node. — RF-09, RNF-01, ADR-6
- [x] `test/conferir-hospedagem.test.js`: passa com as respostas certas e falha com cada controle do design; ignora só o bloco da plataforma no `robots.txt`; repete sem relógio; aceita o `NEL` e o `Report-To`. — RF-09, RNF-01, RNF-05, ADR-6, ADR-9
- [x] A conferência contra o `wrangler dev`, com o tipo que a plataforma dá ao `.ico` e ao `.webmanifest`. O que não puder passar ali, como o `http://`, é anotado. — RF-01, RF-02, RF-04, RF-09
- [x] `CLAUDE.md`: o comando e quando usá-lo. — RF-12
- [x] Portão: verde em 2026-12-25, com 1912 testes no Node e 387 nos três navegadores. — RNF-04

## Etapa 4 — O deploy

Bloqueada por: Etapa 3.
PR: 1 de 1 (#48).

Entrega: o merge deste PR põe a página no ar. Por isso, o que a hospedagem recebe entra na documentação no mesmo PR.

- [x] `.github/workflows/deploy.yml`: o disparo, a ponta da `main`, o `wrangler` baixado sem segredo, a publicação e, num segundo job, sem segredo, a conferência, a medição e os relatórios. — RF-06, RF-07, RF-09, RNF-06, ADR-5, ADR-8
- [x] `.github/lighthouse/celular.json` e `computador.json`: a página inicial, com os dois limites que reprovam. A pasta `.lighthouseci/` entra no `.gitignore`. — RF-10, ADR-7
- [x] `test/deploy.test.js`: cada condição do disparo, o ambiente, o segredo só no passo que publica, as ações por SHA, as versões fixas, a carência igual à do `pnpm-workspace.yaml`, a fila dos deploys, e os limites e o endereço do Lighthouse. — RF-06, RF-07, RF-10, RF-11, RNF-06
- [x] Medida local do Lighthouse, com o texto comprimido, nas notas do `design.md`; o limite de peso é visto falhando sem a compressão. A estimativa passou de 300 kB, e o limite aprovado passou a ser de 350 kB. — RF-10, ADR-7
- [x] As garantias dos dois README e o escopo do `SECURITY.md`: a planilha e o resultado não saem; a hospedagem recebe o pedido de cada arquivo, com o IP; e o navegador pode avisar a Cloudflare de uma falha de rede. — RF-12, RNF-01, ADR-9
- [x] `CLAUDE.md` e `docs/stack.md`: o deploy, o ambiente, os nomes dos segredos e as duas versões que o Dependabot não vê. — RF-12, ADR-5
- [x] Antes do merge: o ambiente `producao` existe, restrito à `main`, com os dois segredos, e o token só alcança uma conta e uma zona. — RF-07, RNF-02, ADR-8
- [x] Portão: verde em 2026-12-25, com 1949 testes no Node e 387 nos três navegadores. — RNF-04

## Etapa 5 — A página no ar

Bloqueada por: Etapa 4.
PR: 3 (5a: uma mudança de texto, para o exercício de volta, #49; 5b: o revert dela, #50; 5c: a documentação e o fechamento, #51).

Entrega: quem recebe o link usa a página, os dois caminhos de volta foram provados, e a spec é fechada.

- [x] Primeiro deploy: o endereço abre em HTTPS, e a conferência e o Lighthouse passam. As medidas vão para as notas do `design.md`. — RF-01, RF-02, RF-04, RF-05, RF-06, RF-09, RF-10
- [x] À mão, no endereço público: analisar, cancelar, ver o exemplo e copiar o resumo; analisar com a internet desligada; nenhum erro no console e nenhum pedido depois de abrir. — RF-03, RNF-01
- [x] O endereço alternativo da plataforma não mostra a página. — RF-01
- [x] A prévia do link, com título, descrição e imagem, num serviço que a mostra. — RF-11
- [x] Os dois caminhos de volta, cada um conferido com `pnpm hospedagem:conferir`. — RF-08, ADR-8
- [x] Os dois README, com o endereço no "Use agora", o clone como segunda opção e como comparar o que está no ar com o código; `CLAUDE.md`, `CONTRIBUTING.md` e `docs/stack.md`, com o endereço e o que o serve. — RF-09, RF-12
- [x] Conferência de aderência: cada requisito com o teste ou a medida que o prova, e as diferenças em "Desvios" do `design.md`. — todos os RF e RNF
- [x] `status: concluído` nos três documentos e no roadmap de `specs/README.md`. — RF-12
- [x] Portão.
