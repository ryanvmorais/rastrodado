/**
 * @file Os limites do leitor de planilhas, com o motivo de cada um.
 *
 * A lista tem dois grupos. Os limites de leitura são os valores que a spec 002 define; o
 * reconhecimento do formato consulta o das partes de estrutura, e a leitura de CSV, os que decidem
 * o que fazer com uma aspa aberta. Os tamanhos de trabalho dizem quanto se lê ou se entrega por
 * vez: não tiram nada do resultado, e por isso não têm aviso. Os testes reduzem os valores pelo
 * segundo argumento de `lerPlanilha`, para não montar arquivos enormes.
 */

// @ts-check

const MB = 1024 ** 2;
const GB = 1024 ** 3;

/**
 * @typedef {object} Limites
 * @property {number} bytesDescompactados O XLSX descompactado, no total.
 * @property {number} caracteresEntregues O texto entregue por XLSX.
 * @property {number} bytesDaListaDeTextos A lista de textos do XLSX, descompactada.
 * @property {number} bytesPorParteDeEstrutura O diretório do ZIP ou do contêiner OLE e cada
 *   parte de estrutura.
 * @property {number} colunas As colunas de uma tabela.
 * @property {number} caracteresPorCelula O texto de uma célula.
 * @property {number} caracteresPorLinha O texto de uma linha.
 * @property {number} caracteresRelidos O que o CSV relê por causa de aspas, no total.
 * @property {number} linhasDaAmostra As linhas que decidem o separador.
 * @property {number} caracteresDaAmostra O texto lido antes de decidir o separador.
 * @property {number} linhasDoCabecalho As linhas preenchidas que decidem o cabeçalho.
 * @property {number} caracteresDoCabecalho O texto que basta para decidi-lo antes de elas chegarem.
 * @property {number} linhasPorLote As linhas de um evento `linhas`.
 * @property {number} caracteresPorLote O texto que fecha um lote antes de ele encher.
 * @property {number} linhasPorAviso As linhas que um aviso cita; a quantidade dele conta todas.
 */

/**
 * Os valores padrão. O nome de um limite de leitura é também o que o aviso `limite` traz.
 *
 * @type {Readonly<Limites>}
 */
export const LIMITES = Object.freeze({
  // --- Limites de leitura ---
  // XLSX descompactado, no total: 5 vezes a planilha de 1 milhão de linhas e 7 colunas (390 MB).
  bytesDescompactados: 2 * GB,
  // Texto entregue por XLSX: uma célula repetida aponta para o mesmo texto, e poucos bytes poderiam
  // render trabalho sem fim.
  caracteresEntregues: 2_000_000_000,
  // Lista de textos do XLSX: fica inteira na memória. A mesma planilha usa 100 MB.
  bytesDaListaDeTextos: 256 * MB,
  // Diretório do ZIP ou do contêiner OLE e cada parte de estrutura (abas, relações): ficam inteiros
  // na memória e, numa planilha comum, têm poucos KB.
  bytesPorParteDeEstrutura: 16 * MB,
  // O máximo do Excel.
  colunas: 16_384,
  // O Excel para em 32.767; a folga é para o CSV.
  caracteresPorCelula: 1_000_000,
  // A linha fica inteira na memória.
  caracteresPorLinha: 16_000_000,
  // Releitura do CSV por causa de aspas: sem ele, um arquivo só de aspas faria o leitor reler o
  // mesmo trecho sem fim.
  caracteresRelidos: 64_000_000,

  // --- Tamanhos de trabalho ---
  // O começo do CSV que decide o separador.
  linhasDaAmostra: 300,
  caracteresDaAmostra: 1_000_000,
  // O começo da tabela que decide o cabeçalho: fica na memória até o evento `tabela` sair.
  linhasDoCabecalho: 30,
  caracteresDoCabecalho: 1_000_000,
  // Quantas linhas saem juntas num evento: uma por evento seria lento, e todas, memória demais.
  linhasPorLote: 1_000,
  caracteresPorLote: 1_000_000,
  // Bastam para a pessoa achar o problema no arquivo; num arquivo todo assim, seriam milhões.
  linhasPorAviso: 100,
});
