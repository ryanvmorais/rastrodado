/**
 * @file A entrada da página: liga a escolha dos arquivos à leitura e a leitura às telas.
 *
 * O começo é HTML e nunca sai do documento: some enquanto uma tela está no lugar dele (ADR-3 da
 * spec 004). O resultado vive só na memória e dura até a próxima análise.
 */

// @ts-check

import { criarNome } from "./elementos.js";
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
const anuncio = pegar("anuncio", HTMLElement);
const botaoDeEscolher = pegar("escolher", HTMLButtonElement);
const recarregar = pegar("recarregar", HTMLAnchorElement);
// Escondido, ele só esperava no HTML. Fora do documento, já pode ficar pronto para a tela da falha.
recarregar.remove();
recarregar.hidden = false;

const leitura = criarLeitura();
/** @type {File[]} */
let escolhidos = [];
let analisando = false;

/**
 * Diz algo a quem usa leitor de tela, sem tirar o foco de onde está.
 *
 * @param {(string | Node)[]} frase A frase, em pedaços; sem nenhum, cala a anterior.
 * @returns {void}
 */
const anunciar = (...frase) => anuncio.replaceChildren(...frase);

/**
 * Troca o que está à vista.
 *
 * @param {HTMLElement[]} tela Os elementos da tela; vazia para mostrar o começo.
 * @param {boolean} [levarOFoco=true] Se o foco vai para o título da tela, que é lido em seguida,
 *   ou, no começo, para o botão de escolher.
 * @returns {void}
 */
const mostrar = (tela, levarOFoco = true) => {
  comeco.hidden = tela.length > 0;
  lugarDaTela.replaceChildren(...tela);
  // A tela nova começa do alto, mesmo que a anterior estivesse rolada.
  scrollTo(0, 0);
  if (!levarOFoco) return;
  const titulo = lugarDaTela.querySelector("h1");
  // Um título só recebe o foco com isto, e o Tab continua a pular por cima dele.
  if (titulo) titulo.tabIndex = -1;
  (titulo ?? botaoDeEscolher).focus();
};

/**
 * Troca a espera pela tela do que houve.
 *
 * @param {HTMLElement[]} tela A tela.
 * @param {string} frase O que o leitor de tela ouve, mesmo com o foco em outro lugar.
 * @returns {void}
 */
const terminar = (tela, frase) => {
  analisando = false;
  // Só se o foco ainda está no que vai sair: quem já foi para outro lugar não é trazido de volta.
  mostrar(tela, lugarDaTela.contains(document.activeElement));
  anunciar(frase);
};

/**
 * Analisa o primeiro arquivo e mostra a espera e, depois, o que houve.
 *
 * @param {File[]} arquivos Os escolhidos, pelo menos um.
 * @returns {void}
 */
const analisar = (arquivos) => {
  const [arquivo] = arquivos;
  if (!arquivo) return;
  const { name: nome } = arquivo;
  /** @type {ItemDeArquivo | null} */
  let resultado = null;

  /**
   * @param {boolean} daParaRepetir Se ainda há quem analise.
   * @returns {void}
   */
  const falhar = (daParaRepetir) =>
    terminar(telaDaFalha(nome, acoes, daParaRepetir ? null : recarregar), "Análise interrompida");

  escolhidos = arquivos;
  analisando = true;
  mostrar(telaDaEspera(nome, acoes));
  anunciar("Lendo ", criarNome(nome));
  leitura.analisar([arquivo], {
    item: (item) => {
      // O do conjunto repete, com um arquivo só, o que já está no dele.
      if (item.tipo !== "conjunto") resultado = item;
    },
    fim: () => {
      if (resultado === null) return falhar(true);
      const tela =
        resultado.tipo === "recusa"
          ? telaDaRecusa(nome, resultado.motivo, acoes)
          : telaDoResultado(nome, resultado, acoes);
      terminar(tela, "Análise terminada");
    },
    falha: falhar,
  });
};

const destino = { aceita: () => !analisando, receber: analisar };
const escolher = ligarCampo(pegar("campo", HTMLInputElement), destino);

/** @type {Acoes} */
const acoes = {
  escolher,
  recomecar: () => {
    mostrar([]);
    anunciar();
  },
  cancelar: () => {
    leitura.cancelar();
    analisando = false;
    mostrar([]);
    anunciar("Análise cancelada");
  },
  repetir: () => analisar(escolhidos),
};

botaoDeEscolher.addEventListener("click", escolher);
ligarArrasto(destino);
