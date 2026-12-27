# <img align="absmiddle" alt="Logotipo do Rastrodado: três colunas de uma planilha, com a do meio em destaque" src="public/favicon.svg" width="30"> Rastrodado

**Português (Brasil)** · [English](README.en.md)

![JavaScript](https://img.shields.io/badge/JavaScript-ES2022-F7DF1E?logo=javascript&logoColor=black)
[![CI](https://img.shields.io/github/actions/workflow/status/ryanvmorais/rastrodado/ci.yml?label=CI&logo=githubactions&logoColor=white)](https://github.com/ryanvmorais/rastrodado/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/rastrodado?logo=npm&logoColor=white)](https://www.npmjs.com/package/rastrodado)
[![Release](https://img.shields.io/github/v/release/ryanvmorais/rastrodado?logo=github&logoColor=white)](https://github.com/ryanvmorais/rastrodado/releases)
![license](https://img.shields.io/badge/license-Apache%202.0-blue?logo=apache&logoColor=white)

**O Rastrodado é uma página que encontra CPF, CNPJ, e-mail e telefone em planilhas do Excel e CSV: você solta o arquivo e vê em quais colunas estão esses dados e de quantas pessoas são, sem que a planilha saia do seu computador.**

**Use agora:** [rastrodado.ryanmorais.com.br](https://rastrodado.ryanmorais.com.br/). Não é preciso instalar nada nem criar conta. Se preferir rodar a página do seu computador, veja [A partir de um clone](#a-partir-de-um-clone).

**No terminal:** `npx rastrodado planilhas/` analisa uma pasta inteira com o mesmo motor. O comando também barra o commit de uma planilha com esses dados e procura no histórico do Git. Veja [Na linha de comando](#na-linha-de-comando).

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/imagens/rastrodado-dados-pessoais-e-apoio-anpd-parada.png">
  <img alt="Quatro passos no Rastrodado: o botão da planilha de exemplo; o resultado, com 391 pessoas contadas pelos CPFs diferentes, a pergunta sobre um incidente com o arquivo e o começo da tabela das colunas com dados; os CPFs no meio das observações, a coluna e a aba ocultas; e o resumo copiado" src="docs/imagens/rastrodado-dados-pessoais-e-apoio-anpd-demo.gif">
</picture>

_Uma análise do começo ao fim na página real, com a planilha de exemplo que ela oferece. Os dados são fictícios._

<details>
<summary>Ver a página inteira do resultado</summary>

![A página inteira do resultado da planilha de exemplo: 391 pessoas, contadas pelos CPFs diferentes, e outras 59 linhas com dado pessoal sem CPF; a lista fechada "Houve um incidente com este arquivo?", sobre o formulário da ANPD; a aba Clientes, com CPF, e-mail e telefone em colunas inteiras, três CPFs no meio das observações e uma coluna oculta de CPF mascarado; e a aba oculta Fornecedores, com CNPJ, telefone e dois CPFs na razão social](docs/imagens/rastrodado-dados-pessoais-e-apoio-anpd-pagina-inteira.png)

</details>

Uma planilha de clientes, alunos ou fornecedores passa por muitas mãos. Quando alguém pergunta o que havia nela, a resposta costuma sair de uma leitura a olho, coluna por coluna: o CPF escrito no meio das observações passa despercebido, a aba oculta vai junto, e ninguém sabe dizer de quantas pessoas eram os dados. Enviar o arquivo a um serviço que faça essa conta é expor os mesmos dados outra vez.

Ele é feito para quem cuida dessas planilhas e para o encarregado de dados (DPO) que precisa saber o que havia num arquivo, antes de enviá-lo ou depois de um envio errado. Usá-lo não pede nenhum conhecimento técnico.

> **Status:** a página está no ar, o comando está no npm em versão estável, e tudo o que está em "O que ele faz" tem teste. A página não tem versão numerada: a `main` é a versão atual dela, publicada a cada mudança. O comando segue o [Versionamento Semântico](docs/estabilidade.md), e o [CHANGELOG](CHANGELOG.md) traz o que mudou em cada versão. O andamento está no [roadmap das specs](specs/README.md#roadmap).

## O que ele faz

De quantas pessoas são os dados desta planilha, e onde eles estão? O resultado responde nesta ordem:

- **O total de pessoas.** São os CPFs diferentes do arquivo inteiro: quem se repete em outra linha, coluna ou aba conta uma vez. Sem nenhum CPF, valem os e-mails diferentes e, sem e-mails, os telefones. O resultado diz qual foi usado e quantas linhas com dado pessoal ficaram fora da conta.
- **As colunas com dados.** Cada uma traz a letra, o nome, o tipo de dado, quantos valores foram achados e o que fazer. Quem decide é o conteúdo: uma coluna "Documento" cheia de CPFs é de CPF.
- **O que passa despercebido.** O CPF no meio de um texto sai com o número da linha. Linhas, colunas e abas ocultas também são lidas, e a coluna e a aba ocultas saem marcadas.
- **O que não foi lido.** Um arquivo recusado diz o motivo e como resolver. Se faltou ler uma parte, o total vira "pelo menos".
- **Vários arquivos juntos.** Cada um tem o seu resultado, e o total do conjunto conta uma vez quem aparece em mais de um.
- **Um resumo para levar.** "Copiar resumo" põe o resultado em texto na área de transferência, sem nenhum valor da planilha, para um e-mail, um relatório ou um chamado.
- **Um apoio depois de um incidente.** Se a planilha vazou ou foi para a pessoa errada, o resultado mostra o que ela responde no formulário de comunicação de incidente da Agência Nacional de Proteção de Dados (ANPD), com as palavras dele: as opções a marcar, a descrição dos dados e o total de titulares. Ao lado, lista as perguntas sobre os dados que ficam com você. "Copiar texto de apoio" leva as duas partes em texto, também sem nenhum valor da planilha.

O que ele procura:

| Dado     | O que reconhece                                                                                                                              | Conta como pessoa                       |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| CPF      | Com ou sem pontuação, sem os zeros do começo, que a planilha tira ao gravá-lo como número, e com parte escondida, como `***.258.369-**`      | Sim, menos o que tem parte escondida    |
| CNPJ     | Com ou sem pontuação, sem os zeros do começo e o novo, com letras                                                                            | Não: identifica uma empresa             |
| E-mail   | Numa coluna própria ou no meio de um texto                                                                                                   | Só se não houver CPF inteiro            |
| Telefone | Fixo ou celular, com o DDD. Sem o DDD, só na coluna cujo nome também diz que é telefone; no meio de um texto, só com a pontuação de telefone | Só se não houver CPF inteiro nem e-mail |

CPF e CNPJ passam pela conta dos dígitos verificadores. Ela não prova que o documento existe, só que ele não é uma sequência qualquer. Os poucos códigos que passam nela por acaso são contados à parte, como coincidência.

### O que ele garante

- **A planilha e o resultado não saem do computador.** A política de segurança da página (CSP) manda o navegador recusar qualquer conexão, envio de formulário e arquivo de outro endereço, também na parte que lê a planilha. Para conferir, abra a página, desligue a internet e analise um arquivo: funciona do mesmo jeito.
- **Nada fica guardado.** A página não usa cookies nem armazenamento do navegador. Fechou a aba, o resultado some.
- **Nenhum valor aparece no resultado.** Ele traz posições e contagens. O nome de uma coluna ou aba que contém um dos dados é trocado pela posição.
- **O arquivo do repositório é o que roda.** São módulos JavaScript sem biblioteca e sem build, que qualquer pessoa pode ler. Cada deploy compara o que está no ar com o repositório, e você pode [repetir a comparação](#a-partir-de-um-clone).
- **Nenhuma planilha de verdade no repositório.** Um teste reprova planilha fora de `test/planilhas/` e qualquer CPF ou CNPJ válido que não seja um dos [fictícios do projeto](test/ajudas/ficticios.js).

**O que a hospedagem recebe:** no endereço público, [rastrodado.ryanmorais.com.br](https://rastrodado.ryanmorais.com.br/), quem entrega a página é a Cloudflare. Como em todo site, ela recebe o pedido de cada arquivo da página, com o endereço IP de quem a abre. Se um desses pedidos falha na rede ou volta com erro, o navegador pode avisar a Cloudflare, com o endereço pedido e o tipo da falha. Nada disso traz a planilha, o nome dela ou o resultado.

Cada garantia tem um teste ou uma regra de lint, que rodam no CI a cada mudança. A CSP não impede uma página de levar o navegador a outro endereço, e um endereço pode carregar um dado. Por isso, o lint recusa também essa navegação no código, e os links para fora são fixos no HTML. O lint vê o uso direto, não o disfarçado; os testes no Chromium, no Firefox e no WebKit, o motor do Safari, conferem que, depois de aberta, a página não pede nada nem sai do lugar.

## Início rápido

1. **Abra a página:** [rastrodado.ryanmorais.com.br](https://rastrodado.ryanmorais.com.br/).
2. **Solte a planilha** em qualquer ponto da página ou use "Escolher planilhas". Pode ser mais de uma: XLSX, XLSM, CSV, TSV ou TXT com colunas separadas. Sem uma à mão, use "Ver com uma planilha de exemplo".
3. **Leia o resultado:** primeiro o total de pessoas, depois cada aba, com as colunas que têm dados. As linhas citadas são as que você deve revisar.
4. **Copie o resumo** ou analise outros arquivos.

A página funciona no Chrome 123, no Firefox 120 e no Safari 17.5 ou mais novos, e segue o tema claro ou escuro do sistema.

### A partir de um clone

Com o [Node](https://nodejs.org/pt/download) 26 ou mais novo e o Git, a mesma página roda no seu computador, sem instalar mais nada:

```bash
# Baixe o repositório
git clone https://github.com/ryanvmorais/rastrodado.git
cd rastrodado

# Abra a página em http://127.0.0.1:8000, só neste computador
node scripts/servir.mjs
```

Se a porta 8000 estiver em uso, escolha outra, como em `node scripts/servir.mjs 8001`. Para encerrar o servidor, use Ctrl+C no terminal.

O clone serve também para conferir se a página no ar é a do repositório:

```bash
# Compare cada arquivo do endereço público com o do clone (usa a rede)
node scripts/conferir-hospedagem.mjs
```

Atualize o clone antes. Logo depois de uma mudança na `main`, os dois diferem até o deploy dela terminar.

### Na linha de comando

Para quem usa o terminal, o mesmo motor analisa uma pasta inteira ou barra uma planilha antes do commit. Com o Node 24 ou mais novo, o `npx` baixa o comando do npm e o roda:

```bash
# Analise uma pasta, com as subpastas
npx rastrodado planilhas/

# Deixe uma pasta de fora e receba o resultado em JSON
npx rastrodado planilhas/ --ignorar "modelos/" --json

# Analise as planilhas dos commits deste repositório do Git, também as que já foram apagadas
npx rastrodado --historico .
```

Só o `npx` usa a rede, para baixar o comando; a análise, não. Para chamar direto `rastrodado`, instale-o com `npm install --global rastrodado`. Numa pasta, os TXT são só contados: indique cada um pelo nome para lê-lo.

O resultado traz as frases da página, com o total de pessoas do conjunto, e nenhum valor das planilhas:

```text
planilhas/clientes.csv
- 2 pessoas, contadas pelos CPFs diferentes.
- coluna B (CPF): 2 de CPF. Na coluna inteira.
- coluna C (Contato): 2 de E-mail. Na coluna inteira.

2 pessoas, contadas pelos CPFs diferentes.
Quem aparece em mais de um arquivo conta uma vez.

2 planilhas: 1 com algum dos dados procurados, 1 sem nenhum deles.
Procurados: CPF, CNPJ, e-mail e telefone.
Nomes, endereços, datas de nascimento e outros dados não são procurados.
```

| Opção                | O que faz                                                               |
| -------------------- | ----------------------------------------------------------------------- |
| `--ignorar <padrão>` | Não lê o que casa com o padrão                                          |
| `--tipos <tipos>`    | Só os achados destes tipos levam ao código `1`                          |
| `--json`             | Escreve o resultado em JSON                                             |
| `--historico`        | Analisa os commits de um repositório do Git, e não os arquivos da pasta |
| `--ajuda`, `--help`  | Mostra todas as opções, com exemplos                                    |

| Código de saída | Quando                                                                 |
| --------------- | ---------------------------------------------------------------------- |
| `0`             | Tudo foi lido, e nada do que foi procurado apareceu                    |
| `1`             | Tudo foi lido, e há pelo menos um achado                               |
| `2`             | Algo não foi lido por inteiro, ou o comando foi usado errado ou falhou |
| `130`           | A análise foi interrompida com Ctrl+C                                  |

Só as células são lidas: um comentário ou uma imagem gera um aviso e não muda o código. Com o `--tipos`, os achados dos outros tipos também não o mudam.

Para barrar o commit de uma planilha com dado pessoal, use o [pre-commit](https://pre-commit.com/) com este `.pre-commit-config.yaml`:

```yaml
repos:
  - repo: https://github.com/ryanvmorais/rastrodado
    # A versão do Rastrodado; `pre-commit autoupdate` a troca pela mais nova
    rev: v1.0.0
    hooks:
      - id: rastrodado
```

Apagar uma planilha de um repositório não a tira dos commits em que ela esteve. O `--historico`, que pede também o Git 2.39 ou mais novo, analisa cada versão dela e diz em que commit entrou. Um clone incompleto, como o raso que muitos CIs fazem, termina em `2`. O comando só lê: ele não tira nada do histórico, e a documentação mostra [o que fazer com um achado](docs/linha-de-comando.md#o-que-fazer-com-um-achado).

O comando não foi feito para código nem log e não traz o texto de apoio à ANPD, que fica na página. Os padrões, os hooks escritos à mão, o que o histórico alcança e o formato do JSON estão em [docs/linha-de-comando.md](docs/linha-de-comando.md).

## Rastrodado e outras ferramentas

|                       | Rastrodado                                                    | [lgpd-lint](https://github.com/LuisHSalvadori/lgpd-lint)                     | [anonimizador-lgpd](https://github.com/pauloftcamargo/anonimizador-lgpd) |
| --------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Como se usa           | Página no navegador; terminal, pelo npm, e pre-commit         | Terminal, pre-commit e GitHub Action                                         | Página no navegador                                                      |
| Feito para            | Planilhas                                                     | Código, logs e arquivos de dados                                             | Documentos (PDF, DOCX, texto) e CSV                                      |
| Planilhas             | XLSX, XLSM, CSV, TSV e TXT                                    | CSV, até 10 MB por arquivo                                                   | CSV leve a moderado, em UTF-8                                            |
| O que responde        | Quais colunas têm dados e de quantas pessoas                  | Cada ocorrência, com o arquivo e a linha                                     | A contagem por categoria, num relatório                                  |
| Dados procurados      | CPF, CNPJ, e-mail e telefone                                  | Esses e também CNH, PIS, cartão, Pix, tokens e chaves privadas, entre outros | CPF, e-mail, telefone, RG, CNH, título de eleitor e nomes, entre outros  |
| Tira ou esconde dados | Não                                                           | Sim, em CSV, JSON, SQL e log                                                 | Sim: tarja, mascara, suprime ou troca por um código                      |
| Onde o arquivo é lido | No seu computador, sem nenhum pedido à rede durante a análise | No seu computador, sem rede                                                  | No seu navegador; a página carrega bibliotecas de outros sites           |

_Comparação conferida na documentação e no código de cada ferramenta em dezembro de 2026._

Use o Rastrodado para saber o que há numa planilha e de quantas pessoas, sem programar, ou para barrar uma planilha com esses dados antes do commit. Para barrar um dado pessoal no código ou num log, use o lgpd-lint. Para tarjar um documento ou trocar os valores de um CSV, use o anonimizador-lgpd.

## Escopo e limitações

O Rastrodado aponta onde estão quatro tipos de dado. Para cada limite, o que usar no lugar.

- **Ele procura só CPF, CNPJ, e-mail e telefone.** Nome, endereço, data de nascimento, RG, cartão, dado de saúde e outros não são procurados: uma planilha sem achados ainda pode ter dado pessoal. _Em vez disso:_ leia os nomes das colunas sem achados, que o resultado lista, e revise as que podem ter esses dados.
- **Ele não muda a planilha.** Não apaga, não mascara e não gera uma cópia. _Em vez disso:_ apague as colunas no programa de planilhas e analise de novo, ou use uma ferramenta que troque os valores.
- **Só as células são lidas.** Comentários, caixas de texto, imagens e gráficos geram um aviso, com a aba. _Em vez disso:_ abra a aba citada e olhe esses itens.
- **Ele não abre XLS antigo, XLSB, ODS nem arquivo com senha.** _Em vez disso:_ abra o arquivo no programa de planilhas e salve uma cópia em XLSX, sem senha.
- **Planilha enorme tem limite.** Uma de 1 milhão de linhas e 7 colunas leva cerca de 30 segundos num notebook com 8 GB de memória. O que passa dos limites do leitor é lido até ali e sai marcado como incompleto. _Em vez disso:_ divida a planilha e analise as partes juntas.
- **O total é uma contagem, não um parecer.** Uma pessoa com dois e-mails conta duas vezes se a conta é por e-mail, e a página não diz o que a lei exige. _Em vez disso:_ leve o resumo ao encarregado de dados.
- **O texto de apoio não é a comunicação à ANPD nem orientação jurídica.** Ele cobre uma parte do formulário e só vale se os arquivos analisados forem os que o incidente afetou. Dados sensíveis, crianças e adolescentes, categorias de titulares, datas, causa, riscos e medidas ficam com você, e ele não diz se é preciso comunicar nem em que prazo. _Em vez disso:_ responda ao que falta com o encarregado de dados e confira as regras na [página da ANPD](https://www.gov.br/anpd/pt-br/canais_atendimento/agente-de-tratamento/comunicado-de-incidente-de-seguranca-cis/comunicacao-de-incidentes-de-seguranca).

## Desenvolvimento

Pré-requisitos: Node 26 ou mais novo e pnpm 12.

```bash
# Instale as ferramentas de desenvolvimento (liga também o hook de pre-commit do clone)
pnpm install

# Abra a página em http://127.0.0.1:8000, só neste computador
pnpm servir
```

O portão de qualidade é o mesmo no hook e no CI:

```bash
# Confira a formatação
pnpm format:check

# Lint, com as guardas de privacidade
pnpm lint

# Checagem de tipos do JSDoc
pnpm typecheck

# Testes
pnpm test
```

Os testes nos três navegadores rodam à parte, também no CI:

```bash
# Baixe os navegadores, na primeira vez
pnpm exec playwright install chromium firefox webkit

# Use a página de ponta a ponta em cada um
pnpm test:navegadores
```

Para corrigir a formatação, rode `pnpm format`.

O motor que lê e analisa, em [public/js/motor/](public/js/motor/), não depende da página: roda igual no navegador e no Node, a partir do [analisar-planilhas.js](public/js/motor/analise/analisar-planilhas.js). A linha de comando, em [cli/](cli/), o usa sem nenhuma mudança.

Achou um erro? Abra uma issue. Se ele depende de uma planilha, monte uma pequena, inventada, que o reproduza, e **nunca anexe a planilha real**: a issue é pública.

O código, os commits e a documentação técnica são em português; este README tem uma versão em inglês, o [README.en.md](README.en.md). Contribuições são bem-vindas: veja o [CONTRIBUTING.md](CONTRIBUTING.md), que explica também como desligar o hook. A stack está em [docs/stack.md](docs/stack.md), as specs em [specs/](specs/README.md) e o guia para quem usa o Claude Code em [CLAUDE.md](CLAUDE.md). Para relatar uma vulnerabilidade, veja o [SECURITY.md](SECURITY.md), nunca uma issue pública.

## Licença

[Apache-2.0](LICENSE).
