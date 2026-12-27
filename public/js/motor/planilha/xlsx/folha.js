/**
 * @file Do XML de uma aba para linhas e células.
 *
 * Lê as colunas ocultas e o que está em `sheetData`: o resto da parte traz formatação, filtros e
 * posições de objetos, e alguns desses elementos têm o mesmo nome dos das células. A célula ou a
 * linha sem endereço fica na posição seguinte à anterior.
 */

// @ts-check

import { FalhaDeLeitura, LimiteAtingido } from "../avisos.js";
import { contarCaracteres } from "../tabela.js";
import { criarTextoFormatado, desfazerEscape } from "./textos.js";
import { criarLeitorDeXml, lerAtributo } from "./xml.js";

/** @import { Limites } from "../limites.js" */
/** @import { LinhaLida, Valor } from "../tabela.js" */
/** @import { OuvinteDeXml } from "./xml.js" */

/**
 * O que a aba precisa do resto do arquivo e o que ela conta a quem a lê.
 *
 * @typedef {object} OuvinteDaFolha
 * @property {(indice: number) => string | undefined} acharTexto Acha um texto na lista do arquivo;
 *   `undefined` se ele não está nela.
 * @property {() => void} aoFaltarResultado Chamado em cada fórmula sem resultado salvo.
 * @property {() => void} aoAcharObjeto Chamado em cada célula que guarda mais do que mostra a quem
 *   não a conhece, como uma imagem: o valor dela no arquivo é um erro, e o resto está noutra parte.
 * @property {() => void} aoCortarCelula Chamado em cada célula que passa do limite de caracteres, e
 *   de que só sai o começo.
 * @property {(caracteres: number, coluna: number) => void} aoLerValor Recebe quantos caracteres tem
 *   cada valor e em que coluna ele está. Se lança um erro, a leitura para antes dele.
 * @property {(primeira: number, ultima: number) => void} aoOcultarColunas Chamado em cada faixa de
 *   colunas ocultas, antes das linhas.
 */

const LINHA = /^[1-9]\d*$/;
// As letras da coluna e o número da linha, como em "AB12".
const CELULA = /^([a-z]+)\d+$/i;
const LETRAS_DO_ALFABETO = 26;
const ANTES_DO_A = "A".charCodeAt(0) - 1;

// Mais estrito que o `Number`, que aceita também "0x10", "Infinity" e o texto vazio. Só há um jeito
// de dividir os algarismos entre os trechos: com dois, um texto longo quase numérico levaria
// minutos.
const NUMERO = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

// Sem ponto nem expoente: só nele cada algarismo escrito tem de voltar igual.
const INTEIRO = /^[+-]?\d+$/;

// As duas formas que o padrão aceita. O Excel grava a primeira.
const VERDADEIROS = ["1", "true"];
const FALSOS = ["0", "false"];

/**
 * Lê a coluna do endereço de uma célula.
 *
 * @param {string} endereco O endereço, como "AB12".
 * @returns {number} A posição da coluna, a partir de 1.
 * @throws {FalhaDeLeitura} `parte-corrompida`, se não é um endereço.
 */
const lerColuna = (endereco) => {
  const letras = CELULA.exec(endereco)?.[1];
  if (letras === undefined) throw new FalhaDeLeitura("parte-corrompida");
  let coluna = 0;
  for (const letra of letras.toUpperCase()) {
    coluna = coluna * LETRAS_DO_ALFABETO + letra.charCodeAt(0) - ANTES_DO_A;
  }
  return coluna;
};

/**
 * Diz se um inteiro, guardado como número, sai com outros algarismos.
 *
 * O Excel para em 15, mas outros programas gravam por extenso um identificador mais longo.
 *
 * @param {string} texto O que a célula traz, sem espaços em volta.
 * @param {number} numero O número que ele deu.
 * @returns {boolean} `true` se algum algarismo se perdeu.
 */
const perdeAlgarismos = (texto, numero) => {
  if (Number.isSafeInteger(numero) || !INTEIRO.test(texto)) return false;
  // O sinal de mais e os zeros à esquerda não mudam o valor.
  return String(numero) !== texto.replace(/^\+/, "").replace(/^(-?)0+/, "$1");
};

/**
 * Lê um número.
 *
 * @param {string} texto O que a célula traz.
 * @returns {Valor} O número, ou o texto se ele não se lê como número ou se perderia algarismos.
 */
const lerNumero = (texto) => {
  if (!NUMERO.test(texto.trim())) return texto;
  const numero = Number(texto);
  // Um expoente que não cabe viraria infinito, e o que está no arquivo se perderia.
  return Number.isFinite(numero) && !perdeAlgarismos(texto.trim(), numero) ? numero : texto;
};

/**
 * Lê o valor que uma célula traz nela mesma, pelo tipo gravado.
 *
 * @param {string | null} tipo O tipo; sem ele, a célula é numérica.
 * @param {string} texto O que ela traz, nunca vazio.
 * @returns {Valor} O valor. O que não combina com o tipo sai como texto, para não se perder.
 */
const lerValor = (tipo, texto) => {
  switch (tipo) {
    case null:
    case "n":
      return lerNumero(texto);
    case "b":
      if (VERDADEIROS.includes(texto)) return true;
      return FALSOS.includes(texto) ? false : texto;
    case "e":
      return { erro: texto };
    case "str":
    case "inlineStr":
      return desfazerEscape(texto);
    default:
      return texto;
  }
};

/**
 * Diz se um elemento `col` descreve colunas que não aparecem.
 *
 * @param {string} atributos Os dele.
 * @returns {boolean} `true` também para a largura zero, que o Excel trata como oculta.
 */
const estaOculta = (atributos) => {
  if (VERDADEIROS.includes(lerAtributo(atributos, "hidden") ?? "")) return true;
  const largura = lerAtributo(atributos, "width");
  return largura !== null && Number(largura) === 0;
};

/**
 * Cria quem monta as linhas a partir dos elementos do XML.
 *
 * @param {Limites} limites Os limites da leitura.
 * @param {OuvinteDaFolha} daFolha Quem tem os textos e recebe o que não é linha.
 * @returns {{ ouvinte: OuvinteDeXml, retirar: () => LinhaLida[] }} O que o leitor de XML chama, e
 *   como pegar as linhas que se completaram desde a última vez.
 */
const criarMontagem = (limites, daFolha) => {
  /** @type {LinhaLida[]} */
  let prontas = [];
  let nosDados = false;

  // A linha aberta.
  let numero = 0;
  let coluna = 0;
  /** @type {number[]} */
  let posicoes = [];
  /** @type {Valor[]} */
  let valores = [];
  let caracteresDaLinha = 0;

  // A célula aberta. O texto escrito nela vem em `is`; o resto, em `v`.
  /** @type {string | null} */
  let tipo = null;
  let daCelula = "";
  let valor = "";
  let temValor = false;
  let temFormula = false;
  let lendoValor = false;
  let cortada = false;
  const escrito = criarTextoFormatado(limites.caracteresPorCelula, () => {
    cortada = true;
  });

  /**
   * Começa uma linha.
   *
   * @param {string} atributos Os da linha.
   * @returns {void}
   * @throws {FalhaDeLeitura} `parte-corrompida`, se o endereço não existe ou volta a uma linha
   *   anterior. O Excel também recusa a que volta, e aceita a que continua a mesma linha.
   */
  const abrirLinha = (atributos) => {
    const endereco = lerAtributo(atributos, "r");
    if (endereco !== null && !LINHA.test(endereco)) throw new FalhaDeLeitura("parte-corrompida");
    const indicada = endereco === null ? numero + 1 : Number(endereco);
    if (indicada < numero) throw new FalhaDeLeitura("parte-corrompida");
    numero = indicada;
    coluna = 0;
    posicoes = [];
    valores = [];
    caracteresDaLinha = 0;
  };

  /**
   * Começa uma célula.
   *
   * @param {string} atributos Os da célula.
   * @returns {void}
   * @throws {FalhaDeLeitura} `parte-corrompida`, se o endereço não existe, volta ou se repete. O
   *   Excel também recusa.
   * @throws {LimiteAtingido} Se a coluna passa da última.
   */
  const abrirCelula = (atributos) => {
    const endereco = lerAtributo(atributos, "r");
    const indicada = endereco === null ? coluna + 1 : lerColuna(endereco);
    if (indicada <= coluna) throw new FalhaDeLeitura("parte-corrompida");
    if (indicada > limites.colunas) throw new LimiteAtingido("colunas");
    coluna = indicada;
    tipo = lerAtributo(atributos, "t");
    daCelula = atributos;
    valor = "";
    temValor = false;
    temFormula = false;
    cortada = false;
  };

  /**
   * Lê a célula que terminou.
   *
   * @returns {Valor | undefined} O valor; vazio ou `undefined` se ela não tem um.
   */
  const lerCelula = () => {
    const texto = escrito.retirar();
    if (texto !== "") return texto;
    if (valor !== "") {
      // Um número sem o resto dos algarismos seria outro número.
      if (cortada) return desfazerEscape(valor);
      // Só nas de erro: procurar o atributo em toda célula deixaria a leitura mais lenta.
      if (tipo === "e" && lerAtributo(daCelula, "vm") !== null) daFolha.aoAcharObjeto();
      return tipo === "s" ? daFolha.acharTexto(Number(valor)) : lerValor(tipo, valor);
    }
    // O texto vazio também é um resultado, como o de `=""`, e o Excel o grava num `v` sem nada.
    if (temFormula && !(tipo === "str" && temValor)) daFolha.aoFaltarResultado();
    return undefined;
  };

  /**
   * Põe na linha o valor da célula que terminou, se ela tem um.
   *
   * @returns {void}
   * @throws {LimiteAtingido} Se a linha ou o arquivo passam do limite de caracteres.
   */
  const fecharCelula = () => {
    const lido = lerCelula();
    if (lido === undefined || lido === "") return;
    const caracteres = contarCaracteres(lido);
    caracteresDaLinha += caracteres;
    if (caracteresDaLinha > limites.caracteresPorLinha) {
      throw new LimiteAtingido("caracteresPorLinha");
    }
    daFolha.aoLerValor(caracteres, coluna);
    if (cortada) daFolha.aoCortarCelula();
    posicoes.push(coluna);
    valores.push(lido);
  };

  /**
   * Conta a quem lê a aba as colunas ocultas de um elemento `col`.
   *
   * @param {string} atributos Os dele.
   * @returns {void}
   */
  const lerColunas = (atributos) => {
    if (!estaOculta(atributos)) return;
    const primeira = Number(lerAtributo(atributos, "min"));
    const ultima = Number(lerAtributo(atributos, "max"));
    if (primeira >= 1 && ultima >= primeira) daFolha.aoOcultarColunas(primeira, ultima);
  };

  /** @type {OuvinteDeXml} */
  const ouvinte = {
    aoAbrir: (nome, atributos) => {
      if (!nosDados) {
        if (nome === "sheetData") nosDados = true;
        else if (nome === "col") lerColunas(atributos);
        return;
      }
      if (nome === "c") abrirCelula(atributos);
      else if (nome === "v") {
        temValor = true;
        lendoValor = true;
      } else if (nome === "row") abrirLinha(atributos);
      else if (nome === "f") temFormula = true;
      else escrito.abrir(nome);
    },
    aoLerTexto: (texto) => {
      if (!lendoValor) {
        escrito.ler(texto);
        return;
      }
      const cabem = limites.caracteresPorCelula - valor.length;
      if (texto.length > cabem) cortada = true;
      valor += texto.slice(0, cabem);
    },
    aoFechar: (nome) => {
      if (!nosDados) return;
      if (nome === "c") fecharCelula();
      else if (nome === "v") lendoValor = false;
      else if (nome === "row")
        prontas.push({ linha: { numero, posicoes, valores }, largura: null });
      else if (nome === "sheetData") nosDados = false;
      else escrito.fechar(nome);
    },
  };

  return {
    ouvinte,
    retirar: () => {
      const retiradas = prontas;
      prontas = [];
      return retiradas;
    },
  };
};

/**
 * Lê as linhas de uma aba.
 *
 * @param {AsyncIterable<string>} textos Os pedaços do XML dela.
 * @param {Limites} limites Os limites da leitura.
 * @param {OuvinteDaFolha} daFolha Quem tem os textos e recebe o que não é linha.
 * @returns {AsyncGenerator<LinhaLida[], void, undefined>} As linhas que se completaram em cada
 *   pedaço.
 * @throws {FalhaDeLeitura | LimiteAtingido} O que interrompeu a leitura, depois de entregues as
 *   linhas que vieram antes.
 */
export async function* lerFolha(textos, limites, daFolha) {
  const { ouvinte, retirar } = criarMontagem(limites, daFolha);
  const leitor = criarLeitorDeXml(ouvinte, limites);
  for await (const texto of textos) {
    /** @type {{ erro: unknown } | null} */
    let falha = null;
    try {
      leitor.ler(texto);
    } catch (erro) {
      falha = { erro };
    }
    yield retirar();
    if (falha) throw falha.erro;
  }
  leitor.terminar();
}
