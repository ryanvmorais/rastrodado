/**
 * @file O formato do arquivo, decidido pelo conteúdo e nunca pela extensão.
 *
 * Sistemas exportam HTML com extensão de planilha, e qualquer arquivo pode ser aberto por engano.
 * Lido como CSV, ele viraria uma tabela sem sentido, e a pessoa não saberia por quê. Os binários
 * são reconhecidos pelos primeiros bytes e abertos só até se saber o que são; o resto é texto.
 */

// @ts-check

import { lerTrecho, temEm } from "./bytes.js";
import { lerNomesDaRaiz } from "./ole.js";
import { acharDados, lerDiretorio, SEM_COMPACTAR } from "./xlsx/zip.js";

/** @import { ArquivoRecusado, MotivoDeRecusa } from "./avisos.js" */
/** @import { Codificacao } from "./csv/codificacao.js" */
/** @import { Limites } from "./limites.js" */

// --- Os binários ---

// "PK" e dois bytes. Só o "PK" não basta: um CSV pode começar por ele.
const ZIP = [0x50, 0x4b, 0x03, 0x04];
const OLE = [0xd0, 0xcf, 0x11, 0xe0];
// O XLS sem o contêiner OLE: o dos Excel 2 a 4, e o que sistemas antigos montam por conta própria.
// São o código do primeiro registro da planilha e o tamanho dele.
const XLS_SEM_CONTEINER = [
  [0x09, 0x00, 0x04, 0x00],
  [0x09, 0x02, 0x06, 0x00],
  [0x09, 0x04, 0x06, 0x00],
  [0x09, 0x08, 0x08, 0x00],
  [0x09, 0x08, 0x10, 0x00],
];
const BYTES_DA_ASSINATURA = 4;

// A parte principal do XLSB. A do XLSX é um XML.
const PRINCIPAL_DO_XLSB = /(?:^|\/)workbook\.bin$/i;
// O OpenDocument diz o que é numa parte com este nome. O tipo de um modelo de planilha começa
// igual.
const PARTE_DO_TIPO = "mimetype";
const TIPO_DO_ODS = "application/vnd.oasis.opendocument.spreadsheet";

/**
 * Diz por que um ZIP não pode ser lido.
 *
 * @param {Blob} blob O arquivo.
 * @param {Limites} limites Os limites da leitura.
 * @returns {Promise<MotivoDeRecusa>} O motivo.
 */
const recusaDoZip = async (blob, limites) => {
  const entradas = await lerDiretorio(blob, limites);
  // Antes dos outros: sem a senha, nenhuma parte se abre, seja qual for o tipo.
  if (entradas.some(({ cifrada }) => cifrada)) return "com-senha";
  if (entradas.some(({ nome }) => PRINCIPAL_DO_XLSB.test(nome))) return "xlsb";

  // O padrão manda gravar esta parte sem compactar, para o tipo ser lido sem abrir o resto.
  const doTipo = entradas.find(
    ({ nome, metodo }) => nome === PARTE_DO_TIPO && metodo === SEM_COMPACTAR,
  );
  if (doTipo) {
    const dados = await acharDados(blob, doTipo);
    const tipo = new TextDecoder().decode(await lerTrecho(dados, 0, TIPO_DO_ODS.length));
    if (tipo === TIPO_DO_ODS) return "ods";
  }
  return "tipo-desconhecido";
};

/**
 * Diz por que um contêiner OLE não pode ser lido.
 *
 * @param {Blob} blob O arquivo.
 * @param {Limites} limites Os limites da leitura.
 * @returns {Promise<MotivoDeRecusa>} O motivo.
 */
const recusaDoOle = async (blob, limites) => {
  const nomes = await lerNomesDaRaiz(blob, limites);
  // O formato não distingue maiúsculas nos nomes.
  const tem = (/** @type {string} */ procurado) =>
    nomes.some((nome) => nome.toLowerCase() === procurado);
  if (tem("encryptedpackage")) return "com-senha";
  // "Book" é o nome no Excel 5 e no 95.
  return tem("workbook") || tem("book") ? "xls-antigo" : "tipo-desconhecido";
};

/**
 * Diz por que um arquivo binário não pode ser lido.
 *
 * @param {Blob} blob O arquivo.
 * @param {Limites} limites Os limites da leitura.
 * @returns {Promise<MotivoDeRecusa | null>} O motivo; `null` se os primeiros bytes não são de um
 *   binário conhecido, e o arquivo pode ser texto.
 * @throws {ArquivoRecusado} `corrompido` ou `limite`, se não dá para saber o que o arquivo é.
 */
export const recusaDoBinario = async (blob, limites) => {
  const comeco = new Uint8Array((await lerTrecho(blob, 0, BYTES_DA_ASSINATURA)).buffer);
  const comecaPor = (/** @type {number[]} */ assinatura) => temEm(comeco, 0, assinatura);
  if (comecaPor(ZIP)) return recusaDoZip(blob, limites);
  if (comecaPor(OLE)) return recusaDoOle(blob, limites);
  return XLS_SEM_CONTEINER.some(comecaPor) ? "xls-antigo" : null;
};

// --- O texto ---

// Onde procurar um caractere de controle: um arquivo binário o tem logo no começo. Depois disso, um
// deles perdido no meio de uma tabela é sujeira da exportação, e não motivo para recusá-la.
const CARACTERES_DO_COMECO = 1_024;

// Os caracteres de controle são os que vêm antes do espaço.
const ESPACO = " ".charCodeAt(0);
// Os de controle que um texto tem: tabulação, as quebras de linha, a de página dos relatórios
// antigos, o fim de arquivo do DOS e o ESC, que o padrão da web também aceita num texto.
const CONTROLES_DE_TEXTO = new Set(Array.from("\t\n\f\r\x1A\x1B", (c) => c.charCodeAt(0)));

// PDF, RTF, XML e a imagem SVG, que é um XML e pode vir sem a declaração.
const OUTRO_TIPO = /^(?:%PDF-|\{\\rtf|<\?xml|<svg[\s>])/i;

// Os elementos que só aparecem no começo se o arquivo é um documento.
const COMECO_DE_HTML = /^<(?:!doctype\s+html|html|head|body|meta|title|style|link|script)[\s/>]/i;
// Um elemento qualquer, como `<div>` ou `<b>`: sem uma tabela, pode ser a formatação de uma célula.
const COMECO_DE_ELEMENTO = /^<[a-z]/i;
// Só conta depois de um elemento no começo: numa célula, é conteúdo de um CSV.
const TABELA_DE_HTML = /<table[\s>]/i;

/**
 * Pula o que pode vir antes do primeiro elemento de um documento.
 *
 * @param {string} texto O começo do arquivo, sem espaços na frente.
 * @returns {string} O texto sem os comentários e as declarações do começo.
 */
const pularPreambulo = (texto) => {
  let resto = texto;
  for (;;) {
    const fecho = resto.startsWith("<!--") ? "-->" : "?>";
    const temPreambulo = resto.startsWith("<!--") || resto.startsWith("<?");
    const fim = temPreambulo ? resto.indexOf(fecho) : -1;
    if (fim === -1) return resto;
    resto = resto.slice(fim + fecho.length).trimStart();
  }
};

/**
 * Diz se o começo do arquivo é de um documento HTML.
 *
 * @param {string} texto O começo, sem espaços na frente.
 * @returns {boolean} `false` para um CSV com elementos de HTML dentro das células.
 */
const eHtml = (texto) => {
  const documento = pularPreambulo(texto);
  return (
    COMECO_DE_HTML.test(documento) ||
    (COMECO_DE_ELEMENTO.test(documento) && TABELA_DE_HTML.test(documento))
  );
};

/**
 * Diz se o texto tem um caractere que só um arquivo binário teria.
 *
 * @param {string} texto O começo do arquivo.
 * @returns {boolean} `true` se há um deles.
 */
const temControle = (texto) => {
  for (let i = 0; i < Math.min(texto.length, CARACTERES_DO_COMECO); i += 1) {
    const codigo = texto.charCodeAt(i);
    if (codigo < ESPACO && !CONTROLES_DE_TEXTO.has(codigo)) return true;
  }
  return false;
};

/**
 * Diz por que um texto não pode ser lido como CSV.
 *
 * @param {string} comeco O começo do arquivo, já decodificado.
 * @param {Codificacao} codificacao A codificação dele.
 * @returns {MotivoDeRecusa | null} O motivo; `null` se ele pode ser um CSV.
 */
export const recusaDoTexto = (comeco, codificacao) => {
  const texto = comeco.trimStart();
  // Antes dos outros tipos: um HTML pode começar pela declaração de XML.
  if (eHtml(texto)) return "html";
  // O BOM ou os zeros alternados do UTF-16 já mostraram que é texto. Há exportações assim com
  // caracteres nulos dentro das células.
  const podeSerBinario = !codificacao.startsWith("utf-16");
  return OUTRO_TIPO.test(texto) || (podeSerBinario && temControle(comeco))
    ? "tipo-desconhecido"
    : null;
};
