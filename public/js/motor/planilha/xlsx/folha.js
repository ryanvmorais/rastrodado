/**
 * @file Do XML de uma aba para linhas e células.
 *
 * Lê só o que está em `sheetData`: o resto da parte traz formatação, filtros e posições de objetos,
 * e alguns desses elementos têm o mesmo nome dos das células. A célula ou a linha sem endereço fica
 * na posição seguinte à anterior.
 */

// @ts-check

import { FalhaDeLeitura, LimiteAtingido } from "../avisos.js";
import { criarLeitorDeXml, lerAtributo } from "./xml.js";

/** @import { Limites } from "../limites.js" */
/** @import { LinhaLida, Valor } from "../tabela.js" */
/** @import { OuvinteDeXml } from "./xml.js" */

const LINHA = /^[1-9]\d*$/;
// As letras da coluna e o número da linha, como em "AB12".
const CELULA = /^([a-z]+)\d+$/i;
const LETRAS_DO_ALFABETO = 26;
const ANTES_DO_A = "A".charCodeAt(0) - 1;

// Mais estrito que o `Number`, que aceita também "0x10", "Infinity" e o texto vazio.
const NUMERO = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;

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
 * Lê o valor de uma célula pelo tipo gravado.
 *
 * @param {string | null} tipo O tipo; sem ele, a célula é numérica.
 * @param {string} texto O que ela traz.
 * @returns {Valor} O número, ou o texto se ela não é numérica ou não se lê como número.
 */
const lerValor = (tipo, texto) => {
  const eNumerica = tipo === null || tipo === "n";
  if (!eNumerica || !NUMERO.test(texto.trim())) return texto;
  const numero = Number(texto);
  // Um expoente que não cabe viraria infinito, e o que está no arquivo se perderia.
  return Number.isFinite(numero) ? numero : texto;
};

/**
 * Cria quem monta as linhas a partir dos elementos do XML.
 *
 * @param {Limites} limites Os limites da leitura.
 * @param {() => void} aoFaltarTexto Chamado em cada célula que aponta para um texto que não pôde
 *   ser lido.
 * @returns {{ ouvinte: OuvinteDeXml, retirar: () => LinhaLida[] }} O que o leitor de XML chama, e
 *   como pegar as linhas que se completaram desde a última vez.
 */
const criarMontagem = (limites, aoFaltarTexto) => {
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

  // A célula aberta. O texto escrito nela vem em `is`, em um ou mais `t`; o resto, em `v`.
  /** @type {string | null} */
  let tipo = null;
  let valor = "";
  let escrito = "";
  /** @type {"v" | "t" | null} */
  let lendo = null;
  let naFonetica = false;

  /**
   * Começa uma linha.
   *
   * @param {string} atributos Os da linha.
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
  };

  /**
   * Começa uma célula.
   *
   * @param {string} atributos Os da célula.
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
    valor = "";
    escrito = "";
  };

  /** Põe na linha o valor da célula que terminou, se ela tem um. */
  const fecharCelula = () => {
    if (tipo === "s") {
      // Sem valor, a célula só tem formatação.
      if (valor !== "") aoFaltarTexto();
      return;
    }
    const lido = escrito === "" ? lerValor(tipo, valor) : escrito;
    if (lido === "") return;
    posicoes.push(coluna);
    valores.push(lido);
  };

  /** @type {OuvinteDeXml} */
  const ouvinte = {
    aoAbrir: (nome, atributos) => {
      if (nome === "sheetData") nosDados = true;
      if (!nosDados) return;
      if (nome === "c") abrirCelula(atributos);
      else if (nome === "v") lendo = "v";
      else if (nome === "t" && !naFonetica) lendo = "t";
      else if (nome === "row") abrirLinha(atributos);
      // A leitura em voz alta de um texto em japonês, que repete o texto da célula.
      else if (nome === "rPh") naFonetica = true;
    },
    aoLerTexto: (texto) => {
      if (lendo === "v") valor += texto;
      else if (lendo === "t") escrito += texto;
    },
    aoFechar: (nome) => {
      if (!nosDados) return;
      lendo = null;
      if (nome === "c") fecharCelula();
      else if (nome === "row")
        prontas.push({ linha: { numero, posicoes, valores }, largura: null });
      else if (nome === "rPh") naFonetica = false;
      else if (nome === "sheetData") nosDados = false;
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
 * @param {() => void} aoFaltarTexto Chamado em cada célula que aponta para um texto que não pôde
 *   ser lido.
 * @returns {AsyncGenerator<LinhaLida[], void, undefined>} As linhas que se completaram em cada
 *   pedaço.
 * @throws {FalhaDeLeitura | LimiteAtingido} O que interrompeu a leitura, depois de entregues as
 *   linhas que vieram antes.
 */
export async function* lerFolha(textos, limites, aoFaltarTexto) {
  const { ouvinte, retirar } = criarMontagem(limites, aoFaltarTexto);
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
