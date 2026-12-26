/**
 * @file O texto de `--ajuda`.
 */

// @ts-check

export const AJUDA = `Rastrodado: diz em quais colunas de uma planilha há CPF, CNPJ, e-mail ou
telefone, e de quantas pessoas são os dados. A planilha não sai do computador, e nenhum valor dela é
mostrado.

Uso: rastrodado [opções] <arquivo>

Lê XLSX, XLSM, CSV, TSV e TXT. Não lê XLS antigo, XLSB, ODS nem arquivo com senha: esses saem como
não lidos. No XLSX, só as células são lidas, também as ocultas.
Nomes, endereços, datas de nascimento e outros dados não são procurados.

Opções:
  --ajuda, --help      mostra esta ajuda
  --versao, --version  mostra a versão
  --                   o que vem depois é um arquivo, mesmo que comece com hífen

Códigos de saída:
  0  tudo foi lido, e nada do que foi procurado apareceu
  1  tudo foi lido, e há pelo menos um achado
  2  algo não foi lido por inteiro, ou o comando foi usado errado ou falhou

Exemplos:
  rastrodado clientes.xlsx
  rastrodado -- -clientes.csv`;
