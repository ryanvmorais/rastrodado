---
feature: Hospedagem da página num endereço público, com cabeçalhos de segurança, deploy da main e conferência do que foi publicado
status: concluído
date: 2026-12-25
related:
  - 005-hospedagem/requirements.md
  - 004-pagina/design.md
  - 001-fundacao/design.md
origin: concepção
---

# 005 — Hospedagem — Design

## Visão geral da abordagem

A pasta `public/` vai para o Workers Static Assets, da Cloudflare, sem código de servidor. Tudo o que descreve a hospedagem é arquivo do repositório: o endereço e a pasta, no `wrangler.json`; os cabeçalhos, no `public/_headers`; a publicação, no `deploy.yml`; e a conferência, num script que compara o que está no ar com o que está no repositório. Fora dele ficam só o token da plataforma e o ambiente do GitHub que o guarda.

O servidor local passa a mandar os cabeçalhos do mesmo `public/_headers`. Assim, os testes nos navegadores rodam com a política que vai ao ar, e um cabeçalho que quebre a análise ou a cópia reprova no PR.

```text
PR ──▶ CI (qualidade, seguranca, navegadores)
merge na main ──▶ CI verde ──▶ deploy.yml, no ambiente producao
                                 ├─ confere que o commit ainda é a ponta da main
                                 ├─ baixa o wrangler        (sem segredo)
                                 ├─ publica public/         (único passo com o segredo)
                                 ├─ confere o que está no ar
                                 └─ mede com o Lighthouse   (celular e computador)
```

Nada do que se vê na página muda. No HTML, só o `<head>` da página inicial.

## Layout de módulos / componentes

```text
wrangler.json                   o projeto, o endereço, a pasta e a página de erro
public/
  _headers                      os cabeçalhos; a plataforma o lê e não o serve
  robots.txt  sitemap.xml       o que os buscadores leem
  index.html                    ganha canonical e og:url, e o og:image fica completo
scripts/
  hospedagem.mjs                o que os outros usam: arquivos, endereços e cabeçalhos
  conferir-hospedagem.mjs       compara o que está no ar com `public/`
  servir.mjs                    passa a mandar os cabeçalhos do `_headers`
.github/
  workflows/deploy.yml          publica, confere e mede
  lighthouse/celular.json  computador.json
test/
  hospedagem.test.js            configuração, leitor do `_headers`, cabeçalhos e CSP
  conferir-hospedagem.test.js   a conferência, contra respostas montadas
  deploy.test.js                o texto do workflow e os limites do Lighthouse
  descoberta.test.js            endereço completo, `robots.txt` e `sitemap.xml`
```

Mudam também `package.json` (o comando `hospedagem:conferir`), `test/servir.test.js`, `test/pagina/html.test.js`, os testes de `test/navegadores/`, os dois README, `SECURITY.md`, `CLAUDE.md`, `CONTRIBUTING.md`, `docs/stack.md` e `specs/README.md`.

## Modelo de dados

### `wrangler.json`

```json
{
  "name": "rastrodado",
  "compatibility_date": "<a data da implementação>",
  "workers_dev": false,
  "preview_urls": false,
  "routes": [{ "pattern": "rastrodado.ryanmorais.com.br", "custom_domain": true }],
  "assets": {
    "directory": "./public",
    "not_found_handling": "404-page",
    "html_handling": "auto-trailing-slash"
  },
  "observability": { "enabled": false }
}
```

Sem `main`, o projeto é só arquivo. Com `workers_dev` e `preview_urls` desligados, a página não responde em outro endereço. O `observability` desligado não guarda registro de cada pedido.

### `public/_headers`

```text
/*
  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; manifest-src 'self'; worker-src 'self' blob:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'
  Strict-Transport-Security: max-age=31536000
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=(), serial=(), accelerometer=(), gyroscope=(), magnetometer=()
  Cross-Origin-Resource-Policy: same-origin
```

A `Permissions-Policy` não cita `clipboard-write`: desligá-la quebraria "Copiar resumo". O cache não é citado porque o padrão da plataforma, `public, max-age=0, must-revalidate`, já é o do RF-04.

## Componentes

### Regras da hospedagem (`scripts/hospedagem.mjs`)

Só a primeira função lê o disco:

- **`arquivosServidos(pasta)`**: os arquivos de `public/`, menos o `_headers`.
- **`enderecoDe(arquivo)`**: o endereço de um arquivo. O `index.html` é `/`, a `404.html` é `/404`, e o resto fica com o próprio caminho.
- **`origemPublica(configuracao)`**: a origem, tirada da rota do `wrangler.json`.
- **`lerCabecalhos(texto)`**: os cabeçalhos do `_headers`. O que ela não entende é erro (ADR-3).

### Servidor local (`scripts/servir.mjs`)

Manda os cabeçalhos do `_headers` nas respostas 200 e 404 e responde 404 a `/_headers`. Lê o arquivo a cada pedido, para a mudança aparecer ao recarregar. Continua sem cache, em 127.0.0.1 e sem depender de nenhum pacote. O `Strict-Transport-Security` não tem efeito ali, porque o navegador o ignora em `http://`.

### Conferência (`scripts/conferir-hospedagem.mjs`)

Lê o endereço do `wrangler.json`, lista `public/` e faz os pedidos sem seguir redirecionamento:

| Verificação    | O que exige                                                                                                                          |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Cada arquivo   | Status 200, os mesmos bytes, o tipo certo, os cabeçalhos do `_headers` com o valor exato, o cache que revalida e nenhum `Set-Cookie` |
| Cada `.html`   | `/index.html` e `/404.html` redirecionam para o endereço sem o nome do arquivo ou sem `.html`                                        |
| Página de erro | Um caminho que não existe, com subpastas, dá 404 com os bytes da `404.html` e os cabeçalhos                                          |
| `_headers`     | Dá 404                                                                                                                               |
| `http://`      | Redireciona para `https://`                                                                                                          |
| Outros pedidos | Nenhuma resposta traz `Speculation-Rules` ou `Link`, que fariam o navegador pedir algo que a página não pede                         |

No `robots.txt`, ela ignora só o bloco que a plataforma pode pôr no começo, que termina em `# END Cloudflare Managed Content`.

Logo depois do deploy, um ponto da rede ainda pode servir a versão anterior. Por isso a conferência que falha se repete, até quatro vezes, com 30 s entre elas, e só a última reprova. A tabela sai no terminal e no resumo do deploy.

### Workflow de deploy (`.github/workflows/deploy.yml`)

Dispara quando o `CI` termina na `main`, e à mão. O job só roda se o CI terminou com sucesso, veio de um `push` e é do próprio repositório, ou se o disparo à mão veio da `main`. Passos:

1. Baixa o commit que o CI aprovou, sem deixar o token do GitHub no disco.
2. Confere que ele ainda é a ponta da `main`; se não é, avisa e pula o resto. No disparo à mão, confere também que o CI passou nele.
3. Instala o Node, sem cache de outro run.
4. Baixa o `wrangler`, sem segredo no ambiente.
5. Publica, com os dois segredos só neste passo e o commit na mensagem do deploy.
6. Roda a conferência.
7. Mede com o Lighthouse, no celular e no computador.
8. Guarda os relatórios por 14 dias.

Os passos 6 a 8 ficam num segundo job, sem ambiente nem segredo, e rodam depois de todo envio, também do que falhou, para o run mostrar tudo de uma vez. Os deploys esperam em fila, e nenhum é cancelado no meio do envio.

### Buscador e prévia

```html
<link rel="canonical" href="https://rastrodado.ryanmorais.com.br/" />
<meta property="og:url" content="https://rastrodado.ryanmorais.com.br/" />
<meta property="og:image" content="https://rastrodado.ryanmorais.com.br/img/social.png" />
```

O `robots.txt` permite tudo e aponta o `sitemap.xml`, que lista só a página inicial, sem data. A `404.html` não muda.

### Documentação

- **README, nos dois idiomas:** o "Use agora" passa a ser o endereço público, e rodar de um clone vem depois, para quem prefere. Em "O que ele garante", a garantia de que nada sai continua a falar da planilha e do resultado, seguida do que a hospedagem recebe: o pedido de cada arquivo, com o IP, e o aviso de falha de rede. O texto diz também como comparar o que está no ar com o código: `node scripts/conferir-hospedagem.mjs`.
- **`SECURITY.md`:** a frase "Não há servidor" dá lugar a dizer que a hospedagem só entrega arquivos, com as mesmas duas ressalvas. O escopo ganha o que está no ar diferente do repositório.
- **`CLAUDE.md`, `CONTRIBUTING.md` e `docs/stack.md`:** o endereço, o comando novo, os nomes do ambiente e dos segredos e a armadilha de a CSP passar a estar em quatro lugares.

## Interfaces

- **Endereço público:** `https://rastrodado.ryanmorais.com.br/`.
- **Comando:** `pnpm hospedagem:conferir`, ou `node scripts/conferir-hospedagem.mjs` sem instalar nada. Sai com código 1 se algo difere.
- **O que o deploy espera do GitHub:** o ambiente `producao`, restrito à `main`, com `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID`.

## ADRs

### ADR-1 — Workers Static Assets, sem código de servidor

**Decisão.** O projeto na Cloudflare só tem arquivos. Atende: RF-01, RF-02, RNF-02, RNF-03.
**Alternativas.** (a) GitHub Pages, que não deixa definir cabeçalhos; (b) Cloudflare Pages, que lê o mesmo `_headers`, mas cuja documentação indica o Workers para projeto novo.
**Porquê.** Servir arquivo é gratuito, e os cabeçalhos e a página de erro vêm de arquivos do repositório. Sem código no servidor, não há onde uma planilha chegar.
**Trade-off.** O `wrangler.json` e o `_headers` são formatos desta plataforma. A página não depende deles (RNF-04): mudar de hospedagem pede só traduzi-los.

### ADR-2 — A política de segurança vai no cabeçalho e continua na `<meta>`

**Decisão.** O cabeçalho repete a CSP da `<meta>` e acrescenta `frame-ancestors 'none'`. Atende: RF-03, RF-05, RNF-04.
**Alternativas.** (a) Só o cabeçalho, e a página perderia a proibição de envio num clone ou em outro servidor; (b) só a `<meta>`, em que `frame-ancestors` não vale.
**Porquê.** As duas valem juntas, e a mais restrita vence. Medido em 2026-12-25 no Chromium, no Firefox e no WebKit, com os cabeçalhos deste design: o worker criado de um `blob:` carrega, o exemplo é analisado, o resumo é copiado e nenhum aviso sai no console. Uma página de outra origem não consegue mostrar o Rastrodado dentro dela e, sem o `frame-ancestors`, consegue nos três.
**Trade-off.** A mesma política fica escrita em quatro lugares, contando o teste. O teste compara todos.

### ADR-3 — O servidor local, os testes e a conferência leem o mesmo `_headers`

**Decisão.** O `lerCabecalhos` aceita só o que o arquivo usa: comentários, uma regra `/*` e cabeçalhos sem repetição. Qualquer outra linha é erro. Atende: RF-03, RF-05, RNF-05.
**Alternativas.** (a) Rodar os testes no `wrangler dev`, fiel à plataforma, mas com a árvore de pacotes dele no projeto e no `pnpm audit`; (b) repetir os cabeçalhos no servidor local, que divergiria do arquivo sem ninguém notar.
**Porquê.** O navegador do teste recebe a política que vai ao ar. A plataforma ignora a linha que não entende e só avisa no log do deploy; aqui ela reprova antes.
**Trade-off.** Uma regra por caminho pede ampliar o leitor. O servidor local também não imita os redirecionamentos de `.html`, que nenhum link da página usa: quem os confere é a conferência.

### ADR-4 — O endereço tem uma fonte só

**Decisão.** A rota do `wrangler.json` é o endereço. Os testes comparam com ela o `canonical`, o `og:url`, o `og:image`, o `robots.txt`, o `sitemap.xml` e os endereços que o Lighthouse mede. Atende: RF-01, RF-11.
**Alternativas.** (a) Gerar esses arquivos a partir da rota, o que criaria um passo de build; (b) uma constante no código da página, que só serviria a um teste.
**Porquê.** É o arquivo que de fato põe a página no ar. Se ele mudar, o teste aponta cada lugar que ficou para trás.
**Trade-off.** O endereço fica repetido nos arquivos. O ADR-10 da spec 004, que o evitava por não haver um, é substituído por este.

### ADR-5 — O deploy vem depois do CI, com o `wrangler` por `npx`

**Decisão.** O `deploy.yml` dispara por `workflow_run` do `CI`, não roda `pnpm install` e baixa o `wrangler` por `npx`, com a versão fixa e `npm_config_min_release_age` de 7 dias para a árvore dele. Atende: RF-06, RF-07, RNF-06.
**Alternativas.** (a) Disparar no `push` e repetir o CI dentro do deploy; (b) o `wrangler` em `devDependencies`, com a árvore dele na auditoria obrigatória; (c) a ação oficial, mais um código de terceiros junto do segredo; (d) a integração da Cloudflare com o GitHub, que dispensa o segredo, mas publica sem esperar o CI nem conferir.
**Porquê.** CI vermelho, PR e fork nunca chegam ao passo que publica. O único código de terceiros que roda com o segredo é o do `wrangler`.
**Trade-off.** O Dependabot não vê o que vem por `npx`: as versões do `wrangler` e do Lighthouse são revisadas à mão. Uma mudança no workflow só se prova depois do merge.

### ADR-6 — A conferência compara todos os arquivos e recusa o que a plataforma acrescente

**Decisão.** A cada deploy, cada arquivo de `public/` é pedido ao endereço público e comparado byte a byte. Um cookie, ou um cabeçalho que faça o navegador pedir algo mais, também reprova. O `NEL` e o `Report-To`, declarados na documentação, passam. A falha não desfaz o deploy. Atende: RF-09, RNF-01.
**Alternativas.** (a) Conferir uma amostra, que deixa passar o arquivo que não foi escolhido; (b) recusar todo cabeçalho desconhecido, que reprovaria a cada mudança inofensiva da plataforma; (c) desfazer sozinho, e uma queda passageira da rede derrubaria um deploy bom.
**Porquê.** São 58 arquivos e cerca de 600 kB. A igualdade transforma "a hospedagem não muda nada" num fato que qualquer pessoa com um clone confere.
**Trade-off.** Quem visita já recebe o deploy ruim enquanto o run avisa. E a conferência vê o que chega a ela, que pode diferir do que chega a um navegador.

### ADR-7 — O Lighthouse mede a página inicial, com dois limites

**Decisão.** O `@lhci/cli`, por `npx`, mede `/` três vezes em cada formato e usa a medida mediana. Reprovam a acessibilidade abaixo de 100 e o peso acima de 350.000 bytes. As outras notas, abaixo de 90, viram aviso. Atende: RF-10.
**Alternativas.** (a) Limite em todas as notas, que variam sem mudança na página; (b) medir nos PRs, num servidor local, que não mostra o que a hospedagem faz.
**Porquê.** É a única página de conteúdo. As outras telas são montadas nela, sem baixar nada, e já passam pelo axe no CI.
**Trade-off.** Um peso a mais só aparece depois do merge. A nota de SEO não chega a 100: a CSP recusa o pedido com que o Lighthouse lê o `robots.txt` de dentro da página.

### ADR-8 — Segredo mínimo e dois caminhos de volta

**Decisão.** O token só alcança uma conta e uma zona, com as permissões que o deploy usa, e vive no ambiente `producao`. Para desfazer: reverter o commit na `main`; numa emergência, voltar a versão na plataforma e depois reverter. Os dois são exercitados uma vez, depois do primeiro deploy. Atende: RF-07, RF-08.
**Alternativas.** (a) Segredo do repositório, que um workflow de qualquer branch leria; (b) só o revert, que espera o CI inteiro.
**Porquê.** O job `navegadores` leva cerca de 7 minutos, tempo demais para uma emergência. E um caminho de volta nunca usado é só uma esperança.
**Trade-off.** Depois da volta pela plataforma, a `main` e o ar ficam diferentes até o revert entrar.

### ADR-9 — O aviso de erro de rede fica ligado e é declarado

**Decisão.** O NEL fica como a plataforma o entrega, e os README e o `SECURITY.md` dizem que ele existe. Atende: RF-12, RNF-01.
**Alternativas.** (a) Desligá-lo, o que vale para o domínio inteiro, e não só para este endereço; (b) tirar os cabeçalhos pelo `_headers`, que a documentação da plataforma não garante para o que ela acrescenta.
**Porquê.** Ele mostra uma falha que a conferência não vê, a de quem não consegue chegar à página. Depois de aberta, a página não faz pedidos, então a análise não tem o que falhar nem o que avisar.
**Trade-off.** É um envio a outra origem que a CSP não controla, e a garantia passa a ter uma ressalva escrita.

## Impacto no código existente

- **`servir()`:** todas as respostas ganham cabeçalhos, e os testes nos navegadores passam a rodar com eles.
- **Avisos da CSP:** com duas políticas, cada violação é avisada duas vezes. Os testes que contam as recusas passam a esperar isso.
- **`test/pagina/html.test.js`:** a imagem social passa a ter o endereço completo, e o `canonical` é a única exceção à regra de que todo arquivo citado é da própria página: o navegador não o carrega. A CSP escrita ali passa a ser comparada também com a do cabeçalho.
- **O controle da CSP no worker:** a página sem política, servida pelo próprio teste, continua sem o cabeçalho; senão o controle deixaria de provar algo.
- **Spec 004:** o ADR-10 ganha a linha que aponta para o ADR-4 daqui. O texto dele não muda.

## Riscos

- **O primeiro deploy cria o domínio e o certificado**, o que pode levar minutos e reprovar a conferência daquele run. Ela roda de novo à mão, sem publicar outra vez.
- **O redirecionamento de `http://` é uma configuração do domínio**, e não do repositório. Em 2026-12-25 ela está ligada, vista em outro endereço do mesmo domínio; desligada, a conferência reprova.
- **Uma configuração do domínio pode reescrever um arquivo**, como a injeção de estatística. A comparação acusa qual.
- **O tipo que a plataforma dá ao `.ico` e ao `.webmanifest`** não está na documentação. Ele é lido no `wrangler dev` antes de entrar na conferência.
- **O Lighthouse pode contar mais do que a estimativa de 320 kB.** O limite deixa 30 kB de folga; se a medida real passar dele, o número volta à discussão antes de mudar.

## Estratégia de testes

### Pontos de encaixe

| Ponto                                            | O que pega                                                                               | O que deixa passar                    |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------- | ------------------------------------- |
| `enderecoDe`, `origemPublica` e `lerCabecalhos`  | Endereço errado, linha que o leitor não entende                                          | O que a plataforma faz de diferente   |
| `wrangler.json`, `_headers`, `<head>` e buscador | Endereço divergente, CSP do cabeçalho diferente da `<meta>`, endereço alternativo ligado | O efeito no navegador                 |
| O servidor local, por HTTP                       | Resposta sem os cabeçalhos, `_headers` servido                                           | Os redirecionamentos da plataforma    |
| A página nos três navegadores, com os cabeçalhos | Worker, análise ou cópia barrados; a página mostrada dentro de outro site                | O que só acontece no endereço público |
| `conferir(…)`, que recebe quem faz os pedidos    | Cada defeito que a conferência promete acusar                                            | Um defeito que ela não procura        |
| O texto do `deploy.yml`                          | Disparo aberto demais, segredo fora do passo, versão solta, ação sem SHA                 | O erro que só aparece ao rodar        |

### Como os testes são montados

- **Sem rede e sem relógio:** a conferência recebe respostas montadas a partir de `public/`, e a espera entre as tentativas entra por parâmetro.
- **Controles positivos:** a conferência passa com as respostas certas e falha com cada uma destas: um byte trocado, um cabeçalho a menos, um cookie, um `Speculation-Rules`, cache longo, `.html` que responde 200, página de erro com status 200, `_headers` servido e `http://` sem redirecionar. A página de outra origem mostra o Rastrodado quando o `frame-ancestors` sai.
- **Vistos falhando:** sem `blob:` no `worker-src` do cabeçalho, a análise tem de falhar nos três navegadores; com `clipboard-write=()`, a cópia tem de cair no campo manual onde o navegador obedece à regra. Cada condição do `deploy.yml` é retirada uma vez.
- **No Firefox, a página de outra origem** usa o mesmo nome e outra porta: com outro nome, a aba do Playwright caiu na medição do ADR-2.

### Antes e depois do primeiro deploy

- **Antes:** o `wrangler deploy --dry-run` confere o `wrangler.json`, e a conferência roda contra o `wrangler dev`, na versão que o workflow fixa.
- **Depois, à mão:** a página no navegador, com a aba de rede aberta; a análise com a internet desligada; o endereço alternativo da plataforma, que não pode mostrar a página; a prévia do link; e os dois caminhos de volta.

## Desvios

1. **A `Permissions-Policy` não cita `bluetooth` (RF-03, RF-05).** O Chromium do Linux não conhece esse nome e escreve um erro no console a cada abertura; no Windows, ele o aceita. A página não usa Bluetooth, e os outros nove itens ficam como no design.
2. **O limite de peso subiu de 300 para 350 kB (RF-10, ADR-7), antes do primeiro deploy.** A primeira estimativa somava só os arquivos. O Lighthouse conta também os cabeçalhos de cada resposta, e são 81: os dois workers pedem o motor, e o segundo recebe um 304 para cada módulo. A medida está nas notas da Etapa 4.
3. **A conferência e a medição saíram para um segundo job (RF-07, RF-09, ADR-5).** Num job só, o Lighthouse, com uma árvore grande de pacotes, rodaria na máquina que recebeu o segredo. O segundo job roda também depois de um envio que falhou, porque o `wrangler` manda os arquivos antes de cuidar do endereço. A fila passou para o workflow inteiro.
4. **O aviso de erro de rede cobre também a resposta com erro (RF-12, ADR-9).** Na [especificação do NEL](https://www.w3.org/TR/network-error-logging/), uma resposta 4xx ou 5xx conta como falha. Os textos passaram a dizer isso.

## Notas de implementação

- **Etapa 1, o que o `lerCabecalhos` recusa:** além do previsto no ADR-3, um arquivo sem nenhum cabeçalho e um cabeçalho sem recuo. Com uma linha recusada, o `pnpm servir` para no primeiro pedido e diz qual é.
- **Etapa 1, a página dentro de outro site:** o teste confere o que chega ao servidor. Recusada, a página é o único pedido; mostrada, ela pede também a folha e os módulos. O quadro recusado não é consultado, porque no Firefox a consulta do Playwright nunca responde.
- **Etapa 1, os testes vistos falhando:** sem o `blob:` no cabeçalho, a análise e a cópia falham nos três navegadores. Com `clipboard-write=()`, a cópia falha só no Chromium, o único dos três que obedece à regra. Sem o `frame-ancestors`, o outro site mostra a página nos três. Com o `connect-src` afrouxado só no cabeçalho, a recusa passa a ser avisada uma vez, e não duas.
- **Etapa 1, a ajuda `abrirServidor`:** saiu do `pagina-analise.navegador.js` para `test/ajudas/abrir-servidor.js`, porque os dois testes da página a usam.
- **Etapa 2, a versão do `wrangler`:** conferido na 4.176.0, publicada em 2026-12-17. O `deploy --dry-run` aceita o `wrangler.json`. No `wrangler dev`, todas as respostas pedidas trouxeram os cabeçalhos do `_headers` com o valor exato: a página, um arquivo de cada tipo, os redirecionamentos e a página de erro.
- **Etapa 2, os tipos que a plataforma dá:** `application/xml` ao `.xml`, `image/vnd.microsoft.icon` ao `.ico` e `application/manifest+json`, sem `charset`, ao `.webmanifest`. O servidor local difere nos dois últimos, e o navegador aceita os dois jeitos.
- **Etapa 2, os redirecionamentos de `.html`:** respondem 307, sem `Content-Type` nem `Cache-Control`.
- **Etapa 3, a conferência contra o `wrangler dev`:** na 4.176.0, os 58 arquivos, os dois redirecionamentos de `.html`, a página de erro e o `_headers` passam. O `http://` só pode ser conferido no endereço público, porque o local não tem HTTPS.
- **Etapa 3, "Outros pedidos" não é uma linha da tabela:** o `Set-Cookie`, o `Speculation-Rules` e o `Link` são procurados em todas as respostas, e o achado sai na linha do pedido que o trouxe. Só o nome aparece, porque o log do deploy é público.
- **Etapa 3, o tipo desconhecido:** a conferência recusa, antes do primeiro pedido, um arquivo de `public/` cuja extensão ela não conhece, e diz qual é.
- **Etapa 4, as versões:** `wrangler` 4.176.0 e `@lhci/cli` 0.18.0, com o Lighthouse 13.9.0, as duas publicadas em 2026-12-17. O `wrangler` baixado num passo é achado pelo seguinte, com `--no-install`.
- **Etapa 4, a medida local do peso, em 2026-12-25:** os 47 arquivos que a página pede ao abrir somam 244 kB, com o texto em brotli de nível 4. Num servidor local em HTTP/2, com `ETag` e os cabeçalhos da plataforma, o Lighthouse conta 274 kB. Em dois sites na mesma plataforma, quase todas as respostas vieram por HTTP/3, com cerca de 930 bytes de cabeçalho cada, ou 870 num 304: para as 81 respostas daqui, a estimativa é de 320 kB. Sem a compressão são 551 kB, e o limite reprova.
- **Etapa 4, as notas na medida local:** 100 em desempenho, acessibilidade e boas práticas, e 92 em SEO, pelo motivo do ADR-7.
- **Etapa 4, medir sem `ETag` engana:** o segundo worker baixa o motor de novo, e o peso sobe para 398 kB. A plataforma manda `ETag` e responde 304.
- **Etapa 5, o primeiro deploy, em 2026-12-25:** passou na primeira tentativa, já com o certificado do domínio novo. O Lighthouse contou de 312 a 315 kB em 81 respostas, quase todas por HTTP/3, contra a estimativa de 320 kB. As notas foram 100 em desempenho, acessibilidade e boas práticas, e 92 em SEO, pelo motivo do ADR-7. O maior elemento apareceu em 0,9 s no celular e em 0,2 s no computador, e nada mudou de lugar.
- **Etapa 5, o uso no endereço público:** no Chromium, o exemplo, a cópia do resumo, o cancelamento e a análise com a internet desligada funcionam. Nenhum pedido saiu depois de a página abrir, nenhum foi a outra origem, e o console, os cookies e o armazenamento ficaram vazios.
- **Etapa 5, o endereço alternativo e a prévia:** o `workers.dev` está desligado no painel, na produção e nas versões prévias, e responde 404. A prévia do link foi conferida num serviço que a mostra.
- **Etapa 5, os dois caminhos de volta:** provados com duas versões que só diferem num comentário da `404.html`. Na plataforma, cada troca de versão valeu em segundos. Depois de cada uma, as regras da conferência aceitaram o commit que estava no ar e recusaram o outro, só pelos bytes da página de erro. Com o revert na `main`, o deploy republicou o estado anterior sem outro passo.
- **Etapa 5, a conferência de aderência:** o que prova cada requisito. Os testes ficam na raiz de `test/`, menos os `*.navegador.js`, em `test/navegadores/`, e o `html.test.js`, em `test/pagina/`. "A conferência" é o `pnpm hospedagem:conferir`, que roda em cada deploy.

  | Requisito | Onde está a prova                                                                                                                                                                       |
  | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | RF-01     | `hospedagem.test.js`: só `public/`, num endereço só. A conferência: a página em HTTPS e o `http://` redirecionado. À mão, o endereço alternativo.                                       |
  | RF-02     | `servir.test.js`: a página de erro, também em subpasta. A conferência: o status 404 e os bytes no endereço público.                                                                     |
  | RF-03     | `pagina-analise.navegador.js`, nos três navegadores com os cabeçalhos. À mão, no endereço público, com e sem internet.                                                                  |
  | RF-04     | A conferência: o cache de cada arquivo. `conferir-hospedagem.test.js`: um cache longo reprova.                                                                                          |
  | RF-05     | `hospedagem.test.js`: cada cabeçalho e a CSP comparada com a da `<meta>`. `pagina.navegador.js`: a página recusada dentro de outro site. A conferência: os cabeçalhos em cada resposta. |
  | RF-06     | `deploy.test.js`: os gatilhos, a fila e a ponta da `main`. Os deploys da Etapa 5, cada um com o seu commit.                                                                             |
  | RF-07     | `deploy.test.js`: o ambiente, o único passo com o segredo e a versão fixa. À mão, o alcance do token e o ambiente restrito à `main`.                                                    |
  | RF-08     | À mão, os dois caminhos de volta, acima.                                                                                                                                                |
  | RF-09     | `conferir-hospedagem.test.js`: cada defeito que ela acusa, a repetição e o código de saída.                                                                                             |
  | RF-10     | `deploy.test.js`: os limites e as três medições de cada forma. As medidas do primeiro deploy, acima.                                                                                    |
  | RF-11     | `html.test.js` e `descoberta.test.js`: o `<head>`, o `robots.txt`, o mapa e o endereço comparado com o `wrangler.json`. À mão, a prévia.                                                |
  | RF-12     | `readmes.test.js`: as seções dos dois README. O texto deles e o do `SECURITY.md`, por leitura. `deploy.test.js`: só os nomes dos segredos.                                              |
  | RNF-01    | `pagina-analise.navegador.js`: nenhum pedido depois de abrir. A conferência: nenhum cookie e nenhum byte a mais.                                                                        |
  | RNF-02    | Por leitura: a plataforma não cobra por arquivo estático, nem o GitHub pelas Actions de um repositório público.                                                                         |
  | RNF-03    | O `wrangler.json`, o `public/_headers`, o `deploy.yml` e o `scripts/conferir-hospedagem.mjs`.                                                                                           |
  | RNF-04    | `html.test.js`: a CSP da `<meta>`. `servir.test.js`: a página no servidor local.                                                                                                        |
  | RNF-05    | Os testes da conferência usam respostas montadas, e os da página, o servidor local.                                                                                                     |
  | RNF-06    | `deploy.test.js`: as versões exatas e a carência do `npx`, igual à do pnpm.                                                                                                             |
