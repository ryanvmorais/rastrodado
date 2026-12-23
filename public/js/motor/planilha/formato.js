/**
 * @file O formato do arquivo, decidido pelo conteúdo e nunca pela extensão.
 *
 * Sistemas exportam HTML com extensão de planilha, e qualquer arquivo pode ser aberto por engano.
 * Lido como CSV, ele viraria uma tabela sem sentido, e a pessoa não saberia por quê.
 */

// @ts-check

/** @import { MotivoDeRecusa } from "./avisos.js" */
/** @import { Codificacao } from "./csv/codificacao.js" */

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
