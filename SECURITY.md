# Política de segurança

## O que recebe correção

A página não tem versão numerada: a que está no ar é a da branch `main`. O comando `rastrodado` tem versões a partir da `1.0.0`, e a correção sai numa versão nova.

| O quê                                 | Suportado |
| ------------------------------------- | --------- |
| a branch `main` e a página no ar      | sim       |
| a versão mais nova do comando         | sim       |
| versões anteriores do comando         | não       |
| cópias antigas do repositório e forks | não       |

## Como relatar uma vulnerabilidade

Relate problemas de segurança no Rastrodado **em privado**, pelos avisos de segurança do GitHub: abra a aba **Security and quality** do repositório e escolha **Report a vulnerability**, ou vá direto ao [formulário de aviso privado](https://github.com/ryanvmorais/rastrodado/security/advisories/new). Não abra issue nem pull request público para isso.

Inclua o necessário para reproduzir: a versão do comando ou o commit, o que você fez, o que esperava e o que aconteceu, e o impacto que você enxerga. **Nunca envie uma planilha real**, nem em privado: monte uma inventada que mostre o problema.

Nós nos comprometemos a **confirmar o recebimento em até 7 dias** e a enviar uma primeira avaliação em até 14.

## Política de divulgação

Seguimos a divulgação coordenada. A correção é preparada em privado, publicada, e só então o aviso é divulgado; o prazo máximo é de **90 dias** a partir do relato, menos quando a correção ficar pronta antes. Damos o crédito ao relator no aviso, a menos que ele peça para não aparecer.

## Escopo

O código do Rastrodado roda no computador de quem o usa. A hospedagem só entrega os arquivos da página: não há código no servidor, banco de dados nem conta de usuário. Ela é da Cloudflare, que recebe o que todo site recebe ao ser aberto, o pedido de cada arquivo com o endereço IP. Se um desses pedidos falha na rede ou volta com erro, o navegador pode avisá-la, com o endereço pedido e o tipo da falha.

**Relate aqui** qualquer coisa que quebre uma das garantias do [README](README.md#o-que-ele-garante) ou do [contrato do comando](docs/estabilidade.md#o-contrato), ou que permita usar o projeto contra quem o usa. Por exemplo:

- o conteúdo de uma planilha saindo do computador, ficando guardado no navegador ou aparecendo no console;
- um texto da planilha que consiga executar código ou virar marcação;
- um arquivo no endereço público diferente do que está na `main`, fora do intervalo entre um merge e o fim do deploy dele. Num clone atualizado, com o Node 26, `node scripts/conferir-hospedagem.mjs` compara os dois;
- um workflow do repositório que exponha um token ou rode código de um pull request de fora com permissão de escrita.

**Relate também em privado** um dado de pessoa real que você encontre neste repositório, num arquivo, no histórico ou numa issue. Diga onde ele está, sem copiar o dado.

**Não é vulnerabilidade**: um erro de leitura ou um documento não reconhecido. Abra uma issue comum, com uma planilha inventada.
