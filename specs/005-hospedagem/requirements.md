---
feature: Hospedagem da página num endereço público, com cabeçalhos de segurança, deploy da main e conferência do que foi publicado
status: em andamento
date: 2026-12-25
related:
  - 001-fundacao/requirements.md
  - 004-pagina/requirements.md
origin: concepção
---

# 005 — Hospedagem — Requisitos

## Contexto e problema

A página está completa em `public/`, mas só a abre quem clona o repositório e roda o servidor local. Isso pede o Git, o Node e um terminal, e quem mais precisa da resposta, a pessoa que cuida da planilha e o encarregado de dados, não os usa.

Três pontos da página também dependem de um endereço público:

- **A política de segurança vai só na `<meta>`.** Por esse caminho, `frame-ancestors` não vale: outro site pode mostrar a página dentro dele. Os outros cabeçalhos de segurança não existem.
- **A imagem social tem um caminho sem domínio** (`/img/social.png`, ADR-10 da spec 004), e vários serviços só a mostram com o endereço completo.
- **Os buscadores não têm o que indexar.**

Publicar também traz um risco. A hospedagem fica entre o repositório e quem abre a página, e pode acrescentar um script ou mudar um arquivo. Numa página que promete não enviar a planilha, o que está no ar precisa ser, byte a byte, o que está no repositório.

## Objetivos

- **Abrir por um link:** a página responde em `https://rastrodado.ryanmorais.com.br`, sem instalar nada.
- **O que está no ar é a `main`:** cada merge que passa no CI é publicado sozinho, e o commit fica registrado.
- **A promessa continua de pé:** a hospedagem não muda os arquivos nem acrescenta coleta, e isso é conferido a cada deploy.
- **Cabeçalhos de segurança** em toda resposta, sem atrapalhar a análise nem a cópia do resumo.
- **Um erro se desfaz em minutos.**

## Não-objetivos

- Estatística de visita, ou qualquer coleta.
- Função, API ou código no servidor: o site é só arquivo.
- Endereço de pré-visualização para cada PR.
- Mudar o texto visível, o desenho ou o comportamento da página.
- Abrir a página sem internet, do zero.
- Uma versão da página em outro idioma.

## Personas

- Como **pessoa que cuida de uma planilha e não programa**, quero abrir a página por um link, para analisar o arquivo sem instalar nada.
- Como **pessoa que desconfia da página**, quero saber o que a hospedagem recebe quando eu a abro, e ter como comparar o que está no ar com o código publicado.
- Como **quem recebe o link numa conversa**, quero ver o título, a descrição e a imagem, para saber o que vou abrir.
- Como **quem mantém o projeto**, quero que o merge publique sozinho, que um deploy ruim se desfaça em minutos e que um segredo vazado alcance o mínimo.

## Requisitos funcionais

### Servir a página

### RF-01 — Servir a página num endereço só

- **Given** a página publicada
  **When** alguém abre `https://rastrodado.ryanmorais.com.br/`
  **Then** recebe o `index.html`, com status 200 e certificado válido.
- **Given** um pedido por `http://`
  **When** ele chega ao domínio
  **Then** é redirecionado para `https://`.
- **Given** o endereço que a plataforma dá a cada projeto, ou o de uma versão prévia
  **When** alguém o abre
  **Then** a página não aparece ali.
- **Given** a configuração da hospedagem
  **When** ela é lida
  **Then** só `public/` é enviado.

### RF-02 — Responder 404 com a página de erro

- **Given** um endereço que não existe, também numa pasta que não existe, como `/a/b/c`
  **When** alguém o abre
  **Then** recebe a `404.html` com status 404, com estilo, ícone e o link de volta funcionando.

### RF-03 — Analisar no endereço público como no clone

- **Given** a página servida com os cabeçalhos da hospedagem
  **When** a pessoa analisa uma planilha, cancela, vê o exemplo ou copia o resumo
  **Then** tudo funciona como na spec 004, sem violação da política de segurança.
- **Given** a página aberta e a internet desligada em seguida
  **When** a pessoa analisa uma planilha
  **Then** a análise termina do mesmo jeito.

### RF-04 — Entregar a versão nova a quem volta

- **Given** uma pessoa que já abriu a página
  **When** ela volta depois de um deploy
  **Then** o navegador confere cada arquivo antes de reusar a cópia que tem, e não mistura arquivos de versões diferentes.

### Segurança

### RF-05 — Mandar os cabeçalhos de segurança

- **Given** qualquer resposta com um arquivo de `public/`, ou com a página de erro
  **When** os cabeçalhos são examinados
  **Then** trazem `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` e `Cross-Origin-Resource-Policy`.
- **Given** a política de segurança do cabeçalho e a da `<meta>` das duas páginas
  **When** são comparadas
  **Then** têm as mesmas diretivas, e o cabeçalho acrescenta `frame-ancestors 'none'`.
- **Given** outro site que tenta mostrar a página dentro dele
  **When** o navegador a carrega
  **Then** ela é recusada.
- **Given** o `Strict-Transport-Security`
  **When** é examinado
  **Then** vale por um ano e só para este endereço, sem `includeSubDomains` e sem `preload`.

### Publicar

### RF-06 — Publicar a `main` depois do CI verde

- **Given** um merge na `main`
  **When** os três jobs do CI (`qualidade`, `seguranca` e `navegadores`) terminam com sucesso
  **Then** aquele commit é publicado, e o registro do deploy diz qual foi.
- **Given** um CI que falhou, um PR aberto ou um fork
  **When** o CI termina
  **Then** nada é publicado, e o segredo do deploy não é entregue.
- **Given** dois merges seguidos
  **When** o deploy do primeiro começa depois de a `main` avançar
  **Then** ele é pulado, e o do segundo publica.
- **Given** a `main` sem commit novo e com o CI verde
  **When** quem mantém o projeto dispara o deploy à mão
  **Then** a ponta da `main` é publicada de novo.

### RF-07 — Guardar o segredo com o menor alcance

- **Given** o workflow de deploy
  **When** ele é lido
  **Then** o segredo vem de um ambiente do GitHub restrito à `main` e só chega ao passo que publica.
- **Given** a ferramenta que publica
  **When** ela é usada
  **Then** tem versão fixa, foi instalada num passo anterior, sem o segredo, e não entra no `package.json`.

### RF-08 — Desfazer um deploy ruim

- **Given** um defeito no ar
  **When** o commit é revertido na `main`
  **Then** o estado anterior é republicado, sem outro passo.
- **Given** uma emergência
  **When** quem mantém o projeto usa a volta de versão da plataforma
  **Then** a versão anterior volta ao ar sem esperar o CI.

### Conferir

### RF-09 — Conferir o que está no ar depois de cada deploy

- **Given** a página recém-publicada
  **When** a conferência roda
  **Then** ela compara cada arquivo de `public/` com o que o endereço público responde e falha se um byte diferir, se faltar um cabeçalho do RF-05 ou se o RF-01, o RF-02 ou o RF-04 não se cumprir.
- **Given** um recurso da plataforma que injeta ou reescreve conteúdo
  **When** ele altera um arquivo
  **Then** a conferência diz qual arquivo mudou.
- **Given** o bloco que a plataforma pode pôr no começo do `robots.txt`
  **When** o arquivo é comparado
  **Then** só esse bloco é ignorado.
- **Given** uma falha que persiste depois de novas tentativas
  **When** a conferência termina
  **Then** o deploy aparece como falho, com a lista do que falhou, e não é desfeito sozinho.
- **Given** alguém com um clone do repositório
  **When** roda a conferência à mão
  **Then** compara o seu clone com o que está no ar, sem precisar de senha nem de conta.

### RF-10 — Medir o endereço público

- **Given** a página recém-publicada
  **When** o Lighthouse a mede, no celular e no computador
  **Then** o deploy aparece como falho se a nota de acessibilidade ficar abaixo de 100 ou se a abertura transferir mais de 350 kB.
- **Given** as notas de desempenho, boas práticas e SEO
  **When** a medição termina
  **Then** ficam registradas, sem reprovar.

### Endereço e documentação

### RF-11 — Dar o endereço completo à prévia e ao buscador

- **Given** a página inicial
  **When** o `<head>` é examinado
  **Then** o `canonical`, o `og:url` e o `og:image` trazem o endereço completo.
- **Given** a página de erro
  **When** o `<head>` é examinado
  **Then** ela continua fora dos buscadores e sem `canonical`.
- **Given** o `/robots.txt` e o `/sitemap.xml`
  **When** são pedidos
  **Then** respondem com status 200: o primeiro permite a página toda e aponta o segundo, que lista só a página inicial.
- **Given** o endereço público escrito em qualquer arquivo de `public/`
  **When** é comparado com o da configuração da hospedagem
  **Then** os dois são iguais.

### RF-12 — Dizer onde a página está e o que a hospedagem recebe

- **Given** alguém que abre um dos dois README
  **When** procura como usar o Rastrodado
  **Then** encontra primeiro o endereço público, e depois como rodá-lo a partir de um clone.
- **Given** alguém que lê as garantias no README ou no `SECURITY.md`
  **When** quer saber o que sai do computador
  **Then** lê que a planilha e o resultado não saem, e que a hospedagem recebe o que todo site recebe ao ser aberto: o pedido de cada arquivo, com o endereço IP.
- **Given** a mesma pessoa
  **When** lê essas garantias
  **Then** encontra também que, se um pedido ao site falha na rede ou volta com erro, o navegador pode avisar a Cloudflare, com o endereço pedido e o tipo da falha.
- **Given** o repositório
  **When** ele é lido
  **Then** traz a configuração, o workflow e os nomes do ambiente e dos segredos, nunca os valores.

## Requisitos não-funcionais

### RNF-01 — A hospedagem não enfraquece a promessa

A hospedagem não acrescenta script, imagem, cookie nem medição de visitas. Depois de aberta, a página continua sem fazer nenhum pedido (RNF-01 da spec 004). Nada da planilha, do nome do arquivo ou do resultado chega ao servidor. O único aviso que a plataforma pede ao navegador é o de um pedido que falhou na rede (decisão 8).

### RNF-02 — Custo zero

A página e o deploy cabem nos planos gratuitos da plataforma e do GitHub.

### RNF-03 — Configuração em arquivo

O endereço, a pasta servida, a página de erro, os cabeçalhos, o deploy e a conferência ficam versionados no repositório.

### RNF-04 — A página não depende da hospedagem

Os arquivos de `public/` continuam funcionando em qualquer servidor estático e no servidor local do repositório, e a política de segurança continua também na `<meta>`.

### RNF-05 — Testes sem rede

O `pnpm test` e o `pnpm test:navegadores` não acessam o endereço público nem a plataforma. A conferência e a medição rodam só no deploy ou à mão.

### RNF-06 — Ferramentas com carência

O que o deploy baixa tem versão fixa, publicada há pelo menos 7 dias, e as dependências indiretas respeitam o mesmo prazo, como no `pnpm-workspace.yaml`.

## Perguntas em aberto

Nenhuma.

## Decisões resolvidas

1. O endereço usa o nome do repositório, e a plataforma é o Workers Static Assets, da Cloudflare: serve só arquivos, é gratuita e lê os cabeçalhos e a página de erro de arquivos do repositório.
2. O deploy é automático depois do CI verde. A revisão do PR já é a aprovação, e a página não tem versão numerada: a `main` é a versão atual.
3. Os buscadores podem indexar a página desde o primeiro deploy, porque ela está completa.
4. O `Strict-Transport-Security` não leva `includeSubDomains` nem `preload`: os dois alcançariam outros endereços do domínio, e o segundo é difícil de desfazer.
5. Não há `Cross-Origin-Opener-Policy`. Com ela, o WebKit às vezes deixa a página em branco ([bug 325840](https://bugs.webkit.org/show_bug.cgi?id=325840)), e a página não tem login que essa separação proteja.
6. O limite de 350 kB parte de uma estimativa de 2026-12-25: cerca de 320 kB ao abrir, contando os arquivos comprimidos, que somam 244 kB, e os cabeçalhos das 81 respostas. As fontes são 115 kB desse total. O primeiro limite, de 300 kB, não contava os cabeçalhos.
7. O Lighthouse só reprova pela acessibilidade e pelo peso. As outras notas variam de uma medição para outra.
8. O relatório de erro de rede da plataforma (NEL) fica ligado, e a documentação o declara. Por ele, o navegador avisa a Cloudflare quando um pedido ao site falha por DNS, conexão ou certificado, ou volta com status 4xx ou 5xx, e é assim que se percebe que alguém não consegue chegar à página. O aviso traz o endereço pedido e o tipo da falha, nada da planilha. Ele vai a outra origem, e a política de segurança da página não o controla: por isso é declarado.

## Testes

- **Configuração:** só `public/` é enviado, há um endereço só, a página de erro está ligada e os endereços alternativos, desligados.
- **Cabeçalhos:** a política do cabeçalho é comparada, diretiva por diretiva, com a da `<meta>` das duas páginas.
- **Navegadores:** no Chromium, no Firefox e no WebKit, os testes da página rodam com os cabeçalhos da hospedagem, da escolha do arquivo ao resumo copiado. Uma página de outra origem tenta mostrar o Rastrodado dentro dela e não consegue; sem o `frame-ancestors`, consegue.
- **Endereço:** o `canonical`, o `og:url`, o `og:image`, o `robots.txt` e o `sitemap.xml` são comparados com a configuração.
- **Workflow:** as condições de disparo, o ambiente, o passo que recebe o segredo, as versões fixas e a carência.
- **Conferência:** testada sem rede, contra respostas montadas. Passa com a resposta certa e falha com cada defeito que promete acusar.
- **À mão, depois do primeiro deploy:** a página no navegador, com a aba de rede aberta, e os dois caminhos de volta do RF-08.
