# 🔎 Rastrodado

**Português (Brasil)** · [English](README.en.md)

![JavaScript](https://img.shields.io/badge/JavaScript-ES2022-F7DF1E?logo=javascript&logoColor=black)
[![CI](https://img.shields.io/github/actions/workflow/status/ryanvmorais/rastrodado/ci.yml?label=CI&logo=githubactions&logoColor=white)](https://github.com/ryanvmorais/rastrodado/actions/workflows/ci.yml)
![license](https://img.shields.io/badge/license-Apache%202.0-blue?logo=apache&logoColor=white)

**O Rastrodado é um projeto para descobrir em quais colunas de uma planilha há dado pessoal brasileiro, e de quantas pessoas, sem que a planilha saia do seu computador.**

Uma planilha de clientes, alunos ou fornecedores passa por muitas mãos. Quando alguém pergunta o que havia nela, a resposta costuma sair de uma leitura a olho, coluna por coluna: o CPF escrito no meio das observações passa despercebido, e ninguém sabe dizer de quantas pessoas eram os dados. Enviar o arquivo a um serviço que faça essa conta é expor os mesmos dados outra vez.

Ele é pensado para quem cuida dessas planilhas e não programa, e para o encarregado de dados (DPO) que precisa saber o que havia num arquivo. Também é para quem programa e quer a mesma resposta num script: o motor é um só, em JavaScript, para o navegador e para o Node.

> **Status:** em construção. A página já analisa uma planilha por vez e mostra de quantas pessoas são os dados e em quais colunas eles estão. Cancelar a análise, copiar o resumo, abrir a planilha de exemplo e analisar várias juntas ainda não funcionam nela. Também não há linha de comando. O que existe é essa página, a fundação (as garantias abaixo, com teste) e três partes do motor: a conferência dos dígitos verificadores de CPF e de CNPJ, a leitura de planilhas CSV e XLSX e o reconhecimento de CPF, de CNPJ, de e-mail e de telefone nas colunas, com a contagem de pessoas. O andamento está no [roadmap das specs](specs/README.md#roadmap).

## O que ele faz

Este número pode ser um CPF ou um CNPJ? É a primeira pergunta que o motor responde. O módulo [digitos.js](public/js/motor/digitos.js) confere os dois dígitos verificadores, também no CNPJ com letras, e recusa a sequência de um caractere só, como `00000000000`. Dígito verificador certo não prova que o documento existe, só que ele não é uma sequência qualquer.

Antes disso, é preciso abrir a planilha. O [ler-planilha.js](public/js/motor/planilha/ler-planilha.js) lê CSV, TSV e TXT com colunas separadas, XLSX e XLSM, e reconhece o formato pelo conteúdo, não pela extensão. Ele descobre a codificação, o separador e a linha do cabeçalho, e diz quando o cabeçalho é incerto. No XLSX, lê todas as abas, com as linhas, as colunas e as abas ocultas.

O que ele não lê, ele diz:

- **Recusa, com o motivo:** XLS antigo, XLSB, ODS, arquivo protegido por senha e HTML salvo com extensão de planilha.
- **Aviso, com a aba:** comentários, caixas de texto, imagens e gráficos. Só as células são lidas.
- **Leitura incompleta:** se o arquivo está danificado ou passa de um limite do leitor, sai o que foi lido, com essa marca.

Com a planilha aberta, o [analisar-planilhas.js](public/js/motor/analise/analisar-planilhas.js) diz quais colunas têm CPF, CNPJ, e-mail ou telefone e de quantas pessoas são os dados. Ele julga a coluna inteira, não o valor: ela é de um tipo quando mais da metade das células preenchidas é dele, seja qual for o nome dela. O dado avulso, no meio das observações ou num título acima da tabela, sai à parte, com os números das linhas. Já os poucos códigos sem pontuação que passam por acaso no cálculo são contados como coincidência. O documento que perdeu os zeros à esquerda, porque a planilha o gravou como número, é reconhecido na coluna que já é do tipo dele ou que tem o nome dele, como "CNPJ", se a maioria dos valores dela confere com os zeros de volta. O CPF mascarado, como `***.258.369-**`, sai como um tipo próprio e não conta como pessoa. O telefone é reconhecido com o DDD, com ou sem pontuação; sem o DDD, só na coluna cujo nome também anuncia telefone; e, no meio de um texto, só com a pontuação de telefone, como em `(11) 3333-4444` ou `11 3333-4444`. Já a coluna cujo nome anuncia um dado que não está nela, como uma "CPF" só com códigos, gera um aviso. As pessoas são os CPFs diferentes do arquivo inteiro: o que se repete em outra linha, coluna ou aba, com ou sem pontuação, conta uma vez. Sem nenhum CPF inteiro, valem os e-mails diferentes e, sem nenhum e-mail, os telefones; o resultado sempre diz qual dos três foi contado. Ao lado do total vem o número de linhas que têm dado de alguém e ficaram fora dele, como a que só traz um CPF mascarado. Sem nenhum dos três, ele diz que não há como contar pessoas, em vez de dizer zero. O resultado traz posições e contagens, nunca o valor de uma célula, e omite o nome da coluna que contém um desses dados.

Ele procura só esses quatro dados, e todo resultado traz a lista do que foi procurado. Nome, endereço, data de nascimento, RG, PIS, CNH, título de eleitor, cartão e dados sensíveis, como os de saúde, não são procurados: uma planilha em que nada foi achado ainda pode ter dado pessoal.

Vários arquivos podem ser analisados juntos. Cada um tem o seu resultado, e o total do conjunto conta uma vez quem aparece em mais de um. Se um arquivo foi recusado ou lido só em parte, o total de pessoas e o de valores diferentes a que pode faltar algo saem marcados como parciais: eles são o mínimo, não o total.

O motor roda igual no navegador e no Node, sem biblioteca e sem build: o arquivo do repositório é o que se executa, e qualquer pessoa pode lê-lo.

### O que ele garante

O projeto começa pelas garantias, porque uma planilha com dados de gente não admite descuido. Cada uma é uma regra de lint sobre o código de `public/` ou um teste, conferida antes de cada commit e no CI.

- **Nada sai do computador.** O lint recusa conexão de rede (`fetch`, `XMLHttpRequest`, `WebSocket`, `WebTransport`, `EventSource`, `RTCPeerConnection`, `navigator.sendBeacon`), o `import` de outro endereço e a ida a outra página pelo código (`location`, `open`).
- **Nada fica guardado.** O lint recusa `localStorage`, `sessionStorage`, IndexedDB, Cache Storage e cookies, e recusa também o console, onde o conteúdo da planilha poderia aparecer.
- **Texto vira texto, não marcação.** O lint recusa montar HTML a partir de texto (`innerHTML`, `insertAdjacentHTML`, `document.write` e os parecidos) e executar código montado de texto (`eval`, `new Function`).
- **Nenhuma planilha de verdade no repositório.** O teste reprova planilha fora de `test/planilhas/` e qualquer CPF ou CNPJ válido que não seja um dos [números fictícios do projeto](test/ajudas/ficticios.js).

O lint pega o uso direto dessas funções. Ele não vê o uso disfarçado, como um nome montado a partir de texto, nem o pedido feito por um elemento da página (`img.src`).

## Desenvolvimento

Pré-requisitos: Node 26 ou mais novo e pnpm 12.

```bash
# Clone o repositório
git clone https://github.com/ryanvmorais/rastrodado.git
cd rastrodado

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

Para corrigir a formatação, rode `pnpm format`.

Achou um erro? Abra uma issue. Se ele depende de uma planilha, monte uma pequena, inventada, que o reproduza, e **nunca anexe a planilha real**: a issue é pública.

O código, os commits e a documentação técnica são em português; este README tem uma versão em inglês, o [README.en.md](README.en.md). Contribuições são bem-vindas: veja o [CONTRIBUTING.md](CONTRIBUTING.md), que explica também como desligar o hook. A stack está em [docs/stack.md](docs/stack.md), as specs em [specs/](specs/README.md) e o guia para quem usa o Claude Code em [CLAUDE.md](CLAUDE.md). Para relatar uma vulnerabilidade, veja o [SECURITY.md](SECURITY.md), nunca uma issue pública.

## Licença

[Apache-2.0](LICENSE). A página leva três peças de outros autores, cada uma com a licença ao lado: o CSS do [Oat](public/css/OAT-LICENSE.txt) (MIT) e as fontes [Literata](public/fontes/literata-OFL.txt) e [Source Sans 3](public/fontes/source-sans-3-OFL.txt) (SIL OFL 1.1).
