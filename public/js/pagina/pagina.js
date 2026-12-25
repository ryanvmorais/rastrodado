/**
 * @file A entrada da página: liga a escolha dos arquivos à leitura e a leitura às telas.
 *
 * O começo é HTML e nunca sai do documento: some enquanto uma tela está no lugar dele (ADR-3 da
 * spec 004). O resultado vive só na memória e dura até a próxima análise.
 */

// @ts-check

import { ligarArrasto, ligarCampo } from "./escolha.js";
import { criarLeitura } from "./leitura.js";
import { telaDaEspera, telaDaFalha, telaDaRecusa, telaDoResultado } from "./telas.js";

/** @import { ItemDeArquivo } from "../motor/analise/analisar-planilhas.js" */
/** @import { Acoes } from "./telas.js" */

/**
 * Pega um elemento do HTML.
 *
 * @template {HTMLElement} Elemento
 * @param {string} id O `id` dele.
 * @param {new () => Elemento} Classe O que ele é.
 * @returns {Elemento} O elemento.
 * @throws {Error} Se o HTML não o tem.
 */
const pegar = (id, Classe) => {
  const elemento = document.getElementById(id);
  if (!(elemento instanceof Classe)) throw new Error(`falta no HTML: #${id}`);
  return elemento;
};

const comeco = pegar("comeco", HTMLElement);
const lugarDaTela = pegar("tela", HTMLElement);
const leitura = criarLeitura();
let analisando = false;

/**
 * Troca o que está à vista.
 *
 * @param {HTMLElement[]} tela Os elementos da tela; vazia para mostrar o começo.
 * @returns {void}
 */
const mostrar = (tela) => {
  comeco.hidden = tela.length > 0;
  lugarDaTela.replaceChildren(...tela);
  // A tela nova começa do alto, mesmo que a anterior estivesse rolada.
  scrollTo(0, 0);
};

/**
 * Analisa o primeiro arquivo e mostra a espera e, depois, o que houve.
 *
 * @param {File[]} arquivos Os escolhidos, pelo menos um.
 * @returns {void}
 */
const analisar = ([arquivo]) => {
  if (!arquivo) return;
  const { name: nome } = arquivo;
  /** @type {ItemDeArquivo | null} */
  let resultado = null;

  /**
   * @param {HTMLElement[]} tela A que fica no lugar da espera.
   * @returns {void}
   */
  const terminar = (tela) => {
    analisando = false;
    mostrar(tela);
  };

  analisando = true;
  mostrar(telaDaEspera(nome));
  leitura.analisar([arquivo], {
    item: (item) => {
      // O do conjunto repete, com um arquivo só, o que já está no dele.
      if (item.tipo !== "conjunto") resultado = item;
    },
    fim: () => {
      if (resultado === null) terminar(telaDaFalha(nome, acoes));
      else if (resultado.tipo === "recusa") terminar(telaDaRecusa(nome, resultado.motivo, acoes));
      else terminar(telaDoResultado(nome, resultado, acoes));
    },
    falha: () => terminar(telaDaFalha(nome, acoes)),
  });
};

const destino = { aceita: () => !analisando, receber: analisar };
const escolher = ligarCampo(pegar("campo", HTMLInputElement), destino);
/** @type {Acoes} */
const acoes = { escolher, recomecar: () => mostrar([]) };

pegar("escolher", HTMLButtonElement).addEventListener("click", escolher);
ligarArrasto(destino);
