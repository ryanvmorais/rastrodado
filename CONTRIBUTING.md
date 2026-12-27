# Contribuindo com o Rastrodado

Obrigado pelo interesse em melhorar o Rastrodado. Ao participar, você concorda em seguir o [Código de Conduta](CODE_OF_CONDUCT.md).

Contribuições são bem-vindas: correções de erros, textos que podem ficar mais claros e ideias novas. Se for algo grande, abra uma issue antes de escrever código, para combinarmos o caminho. Dúvidas também vão numa issue.

## Nunca use dado de pessoa real

O Rastrodado lida com planilhas de dados pessoais, e este repositório é público: o que entra no histórico do Git ou numa issue pode ser copiado por qualquer um antes de ser apagado. Por isso, em código, teste, documentação, issue e pull request:

- **Planilha é sempre inventada.** Para mostrar um erro de leitura, monte uma planilha pequena que o reproduza, com nomes, e-mails e telefones inventados. Nunca anexe a planilha real, nem um pedaço dela, nem uma captura de tela.
- **Planilha versionada só entra em `test/planilhas/`,** em UTF-8 ou em UTF-16 com BOM. O Git ignora `.csv`, `.tsv`, `.xls`, `.xlsx`, `.xlsm` e `.ods` no resto do repositório, e o teste reprova a que foi adicionada à força. Ele também reprova o formato que não sabe ler, como o `.xlsx`, porque não teria como conferir o que há dentro.
- **CPF e CNPJ válidos, só os da lista de fictícios,** em [test/ajudas/ficticios.js](test/ajudas/ficticios.js). Um número inventado na hora, com os dígitos verificadores certos, pode ser o de alguém. Se o caso não precisa de um número válido, use um com o verificador errado.

O teste lê o que está no índice do Git, isto é, o que o commit vai levar. Rodado à mão, ele só confere o que já passou por `git add`. Quando acha um documento, ele diz o arquivo e a linha, mas não o número, porque o log do CI também é público.

O teste não reconhece nome, e-mail, telefone nem um CPF que perdeu o zero à esquerda: confira esses no diff antes de cada commit. Se um dado real já foi enviado, avise em privado, como explica o [SECURITY.md](SECURITY.md), e não abra uma issue apontando para ele.

## Desenvolvimento

O projeto usa [pnpm](https://pnpm.io/pt/). `pnpm install` instala as ferramentas de desenvolvimento (ESLint, Prettier, TypeScript como verificador de JSDoc, `@types/node`, Playwright e `axe-core`). O código de `public/` **não tem dependência nem build** e precisa continuar assim: o arquivo do repositório é o que se executa, e qualquer pessoa pode conferir o que ele faz.

O preparo do ambiente e os comandos estão na seção [Desenvolvimento](README.md#desenvolvimento) do README. Para ver uma mudança na página, `pnpm servir` a serve em `http://127.0.0.1:8000`, com os arquivos como estão no seu clone. A cada mudança, recarregue a página. Depois do merge e do CI verde na `main`, a mudança vai ao ar em [rastrodado.ryanmorais.com.br](https://rastrodado.ryanmorais.com.br/), servida pela Cloudflare.

### O hook de pre-commit

O `pnpm install` também liga o hook de pre-commit, com `git config core.hooksPath .githooks`. A mudança vale só para o seu clone. O hook existe porque o CI roda depois do push, quando um dado pessoal já está público: a barreira que evita o dano é a da sua máquina.

O `pnpm install` só liga o hook quando tem o que instalar. Num clone com as dependências já em dia, ligue à mão:

```bash
node scripts/ligar-hook.mjs
```

Para desligar o hook:

```bash
git config --unset core.hooksPath
```

Sem o hook, rode o portão antes de cada push. O próximo `pnpm install` que instalar algo liga o hook de novo.

### Os testes nos navegadores

Estes testes rodam no Chromium, no Firefox e no WebKit. Rode-os também se você mudou:

- **a página:** o `pagina.navegador.js` e o `pagina-analise.navegador.js` a usam da escolha do arquivo ao resumo copiado, conferem que nada é pedido nem enviado depois de ela abrir e passam o `axe-core` em cada tela;
- **o motor:** como ele lê os bytes, o texto ou a compactação de um arquivo, ou uma das expressões que reconhecem os dados. O `leitor.navegador.js` e o `analise.navegador.js` comparam o resultado com o do Node.

```bash
pnpm exec playwright install chromium firefox webkit
pnpm test:navegadores
```

O primeiro comando baixa os navegadores para uma pasta do Playwright, fora do repositório, e só é preciso na primeira vez e quando a versão do Playwright muda. No Linux, acrescente `--with-deps` para instalar também as bibliotecas do sistema, o que pede `sudo`. Se preferir, deixe para o CI: o job `navegadores` roda em todo pull request.

## Antes de abrir um pull request

Rode o portão de qualidade inteiro, na ordem de [README → Desenvolvimento](README.md#desenvolvimento), e confira que ele está verde. O hook e o CI rodam a mesma sequência.

Todo teste novo ou mudado é visto falhando uma vez antes do commit: sabote a linha que ele guarda, confira que ele fica vermelho e desfaça a sabotagem. Diga no PR o que foi sabotado (a regra completa está em [specs/README.md](specs/README.md#como-uma-spec-é-testada)).

O caminho é o de costume: faça um fork, crie uma branch, faça os commits e abra o PR contra a `main`, dizendo o que muda e por quê.

## Convenções

- **Idioma:** código, comentários, mensagens de commit e documentação são em português. O README tem também uma versão em inglês, e as duas mudam juntas.
- **Commits:** [Conventional Commits](https://www.conventionalcommits.org/pt-br/) (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`, `ci:`). Os pull requests são integrados com squash.
- **Issues e PRs:** um erro ou uma ideia começa como issue; o PR que a resolve diz `Closes #N`, para a issue fechar no merge. Uma correção trivial pode ir direto para um PR.
- **Funcionalidade nova:** o que não é trivial é desenhado como spec em [specs/](specs/) antes da implementação (requisitos, design e tarefas).
- **Estilo do código:** módulos ES com JSDoc e `// @ts-check`; os comentários explicam o porquê.

## Mudando o comando

Uma mudança que quem usa o comando nota (uma opção, um código de saída, um campo do JSON, um dado que passa a ser reconhecido) entra no `[Unreleased]` do [CHANGELOG](CHANGELOG.md), no mesmo pull request. Se ela quebra algo que [docs/estabilidade.md](docs/estabilidade.md) garante, combine antes numa issue: só sai numa versão major. O que muda só na página não entra ali.

## Mudando uma guarda do lint

O ESLint recusa, em `public/`, conexão de rede, armazenamento no navegador, console, HTML montado a partir de texto e a ida a outro endereço pelo código, e só aceita `Worker` no `leitura.js`; em `public/js/motor/` e em `public/js/textos/`, recusa também o que só existe na tela ou no Node. Em `cli/`, recusa a rede, o console, a gravação em disco e os módulos do Node fora de uma lista curta. São as garantias do projeto. Um comentário `eslint-disable` não as desliga: liberar uma delas é mudar o [eslint.config.mjs](eslint.config.mjs) numa spec, com o motivo. Regra nova entra com um caso que falha e um que passa em `test/guardas-lint.test.js`.

O lint vê só o uso direto. Um envio que ele não vê, a CSP do `index.html` e do `404.html` barra no navegador, também dentro do worker que lê a planilha. A ida a outro endereço ela não barra: só o lint e os testes nos navegadores a conferem. Afrouxar uma diretiva dela segue a mesma regra do lint, e o `test/pagina/html.test.js` muda junto.

## Mudando um workflow

Fixe toda Action pelo SHA do commit, com a versão em comentário, e escolha uma versão publicada há pelo menos 7 dias. O workflow começa com `permissions: contents: read`, e só o job que precisa de mais pede mais.

## Claude Code

Se você abrir o projeto com o [Claude Code](https://claude.com/claude-code), leia o [CLAUDE.md](CLAUDE.md): ele descreve os comandos e as armadilhas do repositório. O uso é opcional: nada depende dele.

O `.claude/settings.json` liga três hooks no clone:

- **`proteger-gerados`:** recusa a edição do `pnpm-lock.yaml`, que só muda pelo `pnpm`;
- **`formatar`:** passa o Prettier no arquivo que acabou de ser editado;
- **`validar`:** roda o ESLint e o `tsc` no fim do turno, se há `.js` ou `.mjs` alterado.

Para desligá-los, crie o `.claude/settings.local.json`, que o Git ignora, com `{ "disableAllHooks": true }`. Isso desliga também os seus próprios hooks neste clone.

## Relatando problemas de segurança

Não abra issue pública para uma vulnerabilidade no Rastrodado: veja o [SECURITY.md](SECURITY.md).
