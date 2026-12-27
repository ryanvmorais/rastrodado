/**
 * @file O texto de `--ajuda`.
 */

// @ts-check

export const AJUDA = `Rastrodado: diz em quais colunas de uma planilha há CPF, CNPJ, e-mail ou
telefone, e de quantas pessoas são os dados. A planilha não sai do computador, e nenhum valor dela é
mostrado.

Uso: rastrodado [opções] <arquivo ou pasta>...
     rastrodado --historico [opções] <repositório>

Lê XLSX, XLSM, CSV, TSV e TXT. Não lê XLS antigo, XLSB, ODS nem arquivo com senha: esses saem como
não lidos. No XLSX, só as células são lidas, também as ocultas.
De uma pasta e das subpastas dela, são lidos os XLSX, XLSM, CSV e TSV. Os TXT e os links simbólicos
são só contados; indique cada um pelo nome para lê-lo. Também são só contados os arquivos ~$ que o
Excel cria com uma planilha aberta. As pastas .git e node_modules ficam de fora.
Com vários arquivos, quem está em mais de um conta uma vez no total de pessoas.
Nomes, endereços, datas de nascimento e outros dados não são procurados.

Opções:
  --ignorar <padrão>   não lê o que casa com o padrão; pode se repetir
  --tipos <tipos>      só os achados destes tipos levam ao código 1. Separe por vírgula: cpf,
                       cpf-mascarado, cnpj, email e telefone
  --json               escreve o resultado em JSON, para outro programa ler
  --historico          analisa os commits de um repositório do Git, e não os arquivos da pasta
  --ajuda, --help      mostra esta ajuda
  --versao, --version  mostra a versão
  --                   o que vem depois é um arquivo ou uma pasta, mesmo que comece com hífen

Padrões do --ignorar, sempre entre aspas e com a barra /, a partir da pasta atual
ou, com --historico, da raiz do repositório:
  "*.csv"         sem barra no meio, os arquivos com esse nome em qualquer pasta
  "testes/"       terminado em barra, a pasta inteira, em qualquer lugar
  "modelos/**"    tudo dentro de modelos
  "dados/*.xlsx"  os XLSX que estão direto em dados
  * vale por qualquer trecho de um nome, ? por um caractere e ** por qualquer número de pastas.

O histórico do Git, com --historico e a pasta raiz de um repositório:
  São analisadas todas as versões de planilha das branches, das tags e do stash, também as que
  foram apagadas ou alteradas. O mesmo conteúdo, em vários commits, conta uma vez.
  Ficam de fora o que não entrou em nenhum commit, o que só o reflog alcança e os submódulos.
  Se falta uma parte dele, como num clone raso, o resto é analisado, e o código é 2.
  É preciso o Git 2.39 ou mais novo.

Códigos de saída:
  0    tudo foi lido, e nada do que foi procurado apareceu
  1    tudo foi lido, e há pelo menos um achado
  2    algo não foi lido por inteiro, ou o comando foi usado errado ou falhou
  130  a análise foi interrompida com Ctrl+C
  Com --tipos, os achados dos outros tipos continuam na saída e não mudam o código.

Exemplos:
  rastrodado clientes.xlsx
  rastrodado clientes.xlsx fornecedores.csv
  rastrodado planilhas/ --ignorar "modelos/" --ignorar "*.tsv"
  rastrodado planilhas/ --tipos "cpf,cpf-mascarado"
  rastrodado --historico .
  rastrodado ./-clientes.csv`;
