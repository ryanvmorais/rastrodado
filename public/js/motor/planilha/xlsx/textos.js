/**
 * @file Os textos de um XLSX: a lista que as abas apontam e o que ela tem em comum com o texto
 * escrito na própria célula.
 *
 * O Excel guarda cada texto uma vez, numa parte só, e a célula traz a posição dele. A lista fica
 * inteira na memória, porque qualquer célula pode apontar para qualquer texto.
 */

// @ts-check

import { criarLeitorDeXml } from "./xml.js";

/** @import { Limites } from "../limites.js" */
/** @import { Entrada, Zip } from "./zip.js" */

/**
 * @typedef {object} ListaDeTextos
 * @property {string[]} textos Os textos, na ordem em que as células os apontam.
 * @property {Set<number>} cortados As posições dos que passaram do limite de uma célula, e de que
 *   só ficou o começo.
 * @property {unknown} falha O que interrompeu a leitura; `null` se ela chegou ao fim.
 */

/**
 * @typedef {object} TextoFormatado
 * @property {(nome: string) => void} abrir Um elemento abriu.
 * @property {(texto: string) => void} ler Um trecho de texto chegou.
 * @property {(nome: string) => void} fechar Um elemento fechou.
 * @property {() => string} retirar Devolve o texto inteiro e começa outro.
 */

// O XML não aceita quase nenhum caractere de controle, e o Excel os grava pelo número. O "x" é
// sempre minúsculo; as letras do número, não.
const ESCAPE = /_x([0-9a-fA-F]{4})_/g;

/**
 * Desfaz o escape com que o Excel grava caracteres de controle, como `_x000D_`.
 *
 * @param {string} texto O texto como está no arquivo.
 * @returns {string} O texto como a pessoa o vê. Um `_x000D_` digitado por ela é gravado como
 *   `_x005F_x000D_`, e volta a ser o que era.
 */
export const desfazerEscape = (texto) => {
  if (!texto.includes("_x")) return texto;
  return texto.replace(ESCAPE, (_, codigo) => String.fromCharCode(parseInt(codigo, 16)));
};

/**
 * Cria quem junta os trechos de um texto com mais de uma formatação.
 *
 * Vale para a lista de textos e para o texto escrito na célula, que têm os mesmos elementos: os
 * trechos vêm em um ou mais `t`, e a leitura em voz alta de um texto em japonês, que o repete, em
 * `rPh`.
 *
 * @param {number} maximo Quantos caracteres ler, contados como estão no arquivo. O resto é
 *   descartado assim que chega, para não ocupar a memória.
 * @param {() => void} aoCortar Chamado se o texto passa disso; pode ser mais de uma vez.
 * @returns {TextoFormatado} O texto, ainda vazio.
 */
export const criarTextoFormatado = (maximo, aoCortar) => {
  let junto = "";
  let trecho = "";
  let cabem = maximo;
  let lendo = false;
  let naFonetica = false;

  return {
    abrir: (nome) => {
      if (nome === "t") lendo = !naFonetica;
      else if (nome === "rPh") naFonetica = true;
    },
    ler: (texto) => {
      if (!lendo) return;
      if (texto.length > cabem) aoCortar();
      const lido = texto.slice(0, cabem);
      trecho += lido;
      cabem -= lido.length;
    },
    fechar: (nome) => {
      if (nome === "t") {
        // Um trecho por vez: o fim de um e o começo do seguinte não formam um escape.
        junto += desfazerEscape(trecho);
        trecho = "";
        lendo = false;
      } else if (nome === "rPh") {
        naFonetica = false;
      }
    },
    retirar: () => {
      const pronto = junto;
      junto = "";
      cabem = maximo;
      return pronto;
    },
  };
};

/**
 * Lê a lista de textos do arquivo.
 *
 * @param {Zip} zip O arquivo.
 * @param {Entrada | undefined} entrada A parte dela; `undefined` se o arquivo não tem uma.
 * @param {Limites} limites Os limites da leitura.
 * @returns {Promise<ListaDeTextos>} Os textos. Se a leitura parou no meio, os que vieram antes.
 */
export const lerTextos = async (zip, entrada, limites) => {
  /** @type {string[]} */
  const textos = [];
  /** @type {Set<number>} */
  const cortados = new Set();
  if (!entrada) return { textos, cortados, falha: null };

  const atual = criarTextoFormatado(limites.caracteresPorCelula, () => {
    cortados.add(textos.length);
  });
  const leitor = criarLeitorDeXml(
    {
      aoAbrir: atual.abrir,
      aoLerTexto: atual.ler,
      aoFechar: (nome) => {
        if (nome === "si") textos.push(atual.retirar());
        else atual.fechar(nome);
      },
    },
    limites,
  );
  try {
    for await (const pedaco of zip.lerListaDeTextos(entrada)) leitor.ler(pedaco);
    leitor.terminar();
  } catch (falha) {
    return { textos, cortados, falha };
  }
  return { textos, cortados, falha: null };
};
