/**
 * @file Do texto de um CSV para linhas e células.
 *
 * Uma máquina de estados que recebe o texto em pedaços de qualquer tamanho e devolve as linhas que
 * se completaram. A aspa só abre uma célula no começo dela; no meio, é texto. Dentro das aspas, o
 * separador e a quebra de linha são texto, e a aspa duplicada vale uma.
 *
 * Achar o cabeçalho e juntar as linhas em lotes ficam no `tabela.js`.
 */

// @ts-check

/** @import { LinhaLida } from "../tabela.js" */

const ASPA = '"'.charCodeAt(0);
const LF = "\n".charCodeAt(0);
const CR = "\r".charCodeAt(0);

// Nenhum caractere tem este código: sem separador, a linha inteira é uma célula.
const SEM_SEPARADOR = -1;

// Onde a leitura está dentro da célula.
const NO_COMECO = 0;
const SEM_ASPAS = 1;
const ENTRE_ASPAS = 2;
// Logo depois de uma aspa: só o caractere seguinte diz se ela fecha a célula ou se é dupla.
const DEPOIS_DA_ASPA = 3;

/**
 * @typedef {object} LeitorDeLinhas
 * @property {(texto: string) => LinhaLida[]} ler Recebe o próximo pedaço e devolve as linhas que
 *   terminaram nele.
 * @property {() => LinhaLida} terminar Devolve a última linha, em branco se o arquivo acaba
 *   em quebra.
 */

/**
 * Cria o leitor de linhas de um CSV.
 *
 * @param {string | null} separador O caractere entre as células; `null` se há uma coluna só.
 * @returns {LeitorDeLinhas} O leitor, no começo da linha 1.
 */
export const criarLeitorDeLinhas = (separador) => {
  const codigoDoSeparador = separador === null ? SEM_SEPARADOR : separador.charCodeAt(0);

  let estado = NO_COMECO;
  let celula = "";
  let posicao = 1;
  /** @type {number[]} */
  let posicoes = [];
  /** @type {string[]} */
  let valores = [];

  // A linha do texto em que a leitura está e aquela em que a linha da tabela começou: uma célula
  // com quebras de linha as separa.
  let linhaDoTexto = 1;
  let primeiraLinha = 1;
  // O par CR LF é uma quebra só, mesmo dividido entre dois pedaços.
  let anteriorEraCr = false;

  const fecharCelula = () => {
    if (celula !== "") {
      posicoes.push(posicao);
      valores.push(celula);
    }
    celula = "";
    posicao += 1;
    estado = NO_COMECO;
  };

  /** @returns {LinhaLida} A linha que terminou; o leitor fica no começo da seguinte. */
  const fecharLinha = () => {
    fecharCelula();
    const lida = { linha: { numero: primeiraLinha, posicoes, valores }, largura: posicao - 1 };
    posicao = 1;
    posicoes = [];
    valores = [];
    primeiraLinha = linhaDoTexto;
    return lida;
  };

  /** @type {LeitorDeLinhas["ler"]} */
  const ler = (texto) => {
    /** @type {LinhaLida[]} */
    const prontas = [];
    // O trecho da célula que ainda não foi copiado começa aqui.
    let inicio = 0;

    for (let i = 0; i < texto.length; i += 1) {
      const codigo = texto.charCodeAt(i);
      const fimDoPar = codigo === LF && anteriorEraCr;
      const quebra = (codigo === LF || codigo === CR) && !fimDoPar;
      anteriorEraCr = codigo === CR;
      if (quebra) linhaDoTexto += 1;

      if (estado === DEPOIS_DA_ASPA && codigo !== codigoDoSeparador && !quebra) {
        // Aspa duplicada vale uma. A que vem seguida de outra coisa não fechou a célula: é texto,
        // e o caractere depois dela também.
        celula += '"';
        inicio = codigo === ASPA ? i + 1 : i;
        estado = ENTRE_ASPAS;
      } else if (estado === ENTRE_ASPAS) {
        if (codigo === ASPA) {
          celula += texto.slice(inicio, i);
          inicio = i + 1;
          estado = DEPOIS_DA_ASPA;
        }
      } else if (codigo === codigoDoSeparador) {
        celula += texto.slice(inicio, i);
        inicio = i + 1;
        fecharCelula();
      } else if (quebra) {
        celula += texto.slice(inicio, i);
        inicio = i + 1;
        prontas.push(fecharLinha());
      } else if (fimDoPar) {
        // O CR já fechou a linha.
        inicio = i + 1;
      } else if (codigo === ASPA && estado === NO_COMECO) {
        inicio = i + 1;
        estado = ENTRE_ASPAS;
      } else {
        estado = SEM_ASPAS;
      }
    }

    celula += texto.slice(inicio);
    return prontas;
  };

  /** @type {LeitorDeLinhas["terminar"]} */
  const terminar = () => {
    // A aspa que nunca fechou volta ao texto, para nenhum caractere se perder.
    if (estado === ENTRE_ASPAS) celula = `"${celula}`;
    return fecharLinha();
  };

  return { ler, terminar };
};
