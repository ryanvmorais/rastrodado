# Specs

O Rastrodado é construído com spec-driven development. Cada funcionalidade é desenhada como uma spec em `specs/NNN-nome/` antes de ser implementada, num fluxo de quatro fases com aprovação humana entre elas. As specs são Markdown puro e continuam legíveis sem nenhuma ferramenta.

## Convenções

- **Numeração:** `NNN` sequencial, três dígitos (`001`, `002`, …), na ordem em que as specs são abertas. O nome é curto e em português (`001-fundacao`). A `001` é a fundação do repositório e serve de modelo de formato.
- **Arquivos:** cada spec tem `requirements.md` (o quê e por quê), `design.md` (como) e `tasks.md` (a quebra executável). Os três levam o mesmo frontmatter: `feature`, `status`, `date`, `related`, `origin`.
- **Status válidos:** `rascunho` → `aprovado` → `em andamento` → `concluído`. `origin: concepção` para spec escrita antes da implementação; `engenharia reversa` só para documentar algo já terminado.
- **Critério de aceite:** Given / When / Then, um item por cenário.
- **Rastreabilidade:** requisitos são `RF-NN` (funcional) e `RNF-NN` (não funcional). Cada tarefa e cada decisão de design cita o requisito que atende.
- **Decisões:** cada decisão de design é um bloco `### ADR-N` no `design.md` (decisão, alternativas, porquê, trade-off).
- **Desvios:** o que a implementação mudou em relação ao texto aprovado vai, numerado, para a seção `## Desvios` do `design.md`, citando o RF ou o ADR; medições e o "como ficou" vão para `## Notas de implementação`. O texto aprovado fica como estava.
- **PRs:** a `001` vai inteira, documentos e esqueleto, num PR único. Nas outras, um PR leva os três documentos depois da aprovação das tarefas, e a execução vai nos PRs que a linha `PR:` de cada etapa do `tasks.md` planeja. Todo PR deixa a `main` verde, com o teste junto do código que ele guarda. O PR dos documentos e os de execução usam `Refs #N`; o último, `Closes #N`.
- **Idioma:** as specs são em português, como o código.

## Fluxo

```text
requisitos → design → tarefas → implementação
```

Nenhuma fase começa sem a aprovação explícita da anterior.

| Fase          | O que acontece                                                                  |
| ------------- | ------------------------------------------------------------------------------- |
| Requisitos    | Abre `specs/NNN-nome/` com o `requirements.md` em `rascunho`                    |
| Design        | Escreve o `design.md` depois de os requisitos serem aprovados                   |
| Tarefas       | Escreve o `tasks.md` depois de o design ser aprovado                            |
| Implementação | Executa as tarefas uma a uma e registra o resultado de cada portão de qualidade |

Durante a implementação, um desvio que muda o comportamento de um requisito ou reverte um ADR volta antes à aprovação do documento.

## Como uma spec é testada

1. **A lógica tem teste de unidade.** Cada função é testada chamando-a com entradas montadas no próprio teste.
2. **Nenhum teste usa dado de pessoa real.** Planilha, nome, e-mail e telefone são inventados; CPF e CNPJ válidos, só os de [test/ajudas/ficticios.js](../test/ajudas/ficticios.js).
3. **Entrada hostil é testada, não presumida.** Cada guarda (uma regra de lint, a conferência de um arquivo) tem pelo menos um teste que alimenta o que ela deve recusar e espera a recusa.
4. **Nenhum teste fala com a rede nem espera o relógio.** O que viria de fora é escrito no teste.
5. **Todo teste novo ou mudado é visto falhando uma vez.** Antes do commit, sabote a linha que ele guarda (inverta a condição, troque o valor, tire a guarda), confira que ele fica vermelho e desfaça a sabotagem; o PR diz o que foi sabotado e o resultado. Teste de "não acontece" leva um controle positivo: a mesma asserção, numa entrada em que a coisa existe, falha.
6. **O portão de qualidade é a última tarefa de cada etapa**, com o resultado real registrado.

## Roadmap

O projeto não tem versão numerada. A tabela ganha uma linha quando a spec é aberta.

| Spec                                         | Escopo                                                                                                                                              | Status       |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| [001](001-fundacao/)                         | A fundação: portão de qualidade, guardas de privacidade, repositório sem dado pessoal, CI, cadeia de suprimentos, proteção da `main` e documentação | concluído    |
| [002](002-leitor-de-planilhas/)              | O leitor do motor: CSV e XLSX viram a mesma forma de tabela, com aviso do que não foi lido e recusa explicada                                       | concluído    |
| [003](003-reconhecimento-de-dados-pessoais/) | O reconhecimento no motor: quais colunas têm CPF, CNPJ, e-mail ou telefone, e de quantas pessoas, somando vários arquivos                           | concluído    |
| [004](004-pagina/)                           | A página: a pessoa solta as planilhas no navegador e lê onde há dado pessoal, de quantas pessoas e o que não foi lido                               | concluído    |
| [005](005-hospedagem/)                       | A hospedagem: a página num endereço público, com cabeçalhos de segurança, deploy da `main` e conferência do que está no ar                          | concluído    |
| [006](006-comunicacao-de-incidente/)         | O apoio à comunicação de incidente: o que a planilha responde no formulário da ANPD e o que fica para a pessoa responder                            | concluído    |
| [007](007-linha-de-comando/)                 | A linha de comando: analisa arquivos e pastas inteiras com o mesmo motor, em texto ou em JSON, e barra um commit pelo código de saída               | concluído    |
| [008](008-historico-do-git/)                 | O histórico do Git: analisa também as versões de planilha que foram apagadas ou alteradas e diz em que commit cada uma está                         | em andamento |
