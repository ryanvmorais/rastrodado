/**
 * @file O caminho de um arquivo, ou outro argumento, pronto para ser escrito.
 *
 * Todo texto que veio da linha de comando passa por aqui antes de sair: a mesma saída pode ir para
 * o log de um CI, que qualquer um lê.
 */

// @ts-check

import { sep } from "node:path";

import { nomeDaAba } from "../public/js/motor/analise/nomes.js";
import { escreverNumero } from "../public/js/textos/frases.js";
import { limparNome } from "../public/js/textos/nomes-de-fora.js";

const OMITIDO = "[nome omitido]";

/**
 * Diz se um trecho do caminho traz um dos dados procurados.
 *
 * @param {string} trecho O trecho, como veio.
 * @returns {boolean} `true` se ele não pode sair.
 */
const temDado = (trecho) => nomeDaAba(trecho).nomeOmitido !== null;

/**
 * Escreve um caminho sem os nomes que trazem um dado.
 *
 * @param {string} caminho O caminho, como a pessoa o escreveu.
 * @param {number} [posicao=1] A posição dele na lista, a partir de 1.
 * @param {number} [total=1] Quantos há na lista.
 * @returns {string} O caminho com `/` entre as pastas, em qualquer sistema, sem os caracteres que
 *   mexeriam com o terminal. Não é cortado: a pessoa precisa dele inteiro para achar o arquivo. Se
 *   um nome foi omitido e há mais de um na lista, a posição vem ao lado.
 */
export const escreverCaminho = (caminho, posicao = 1, total = 1) => {
  // No Linux e no macOS, a barra invertida faz parte do nome.
  const nomes = (sep === "\\" ? caminho.replaceAll("\\", "/") : caminho).split("/");
  const omitidos = nomes.map(temDado);
  // A barra de um CNPJ separa pastas: nenhuma das duas metades é um dado, e o caminho é.
  for (let i = 1; i < nomes.length; i += 1) {
    if (omitidos[i - 1] || omitidos[i]) continue;
    if (temDado(`${nomes[i - 1]}/${nomes[i]}`)) omitidos.fill(true, i - 1, i + 1);
  }
  const escritos = nomes.map((nome, i) => {
    // O trecho vazio é o de antes da primeira barra. O que só tem caracteres invisíveis não é.
    if (nome === "") return "";
    return omitidos[i] ? OMITIDO : limparNome(nome) || OMITIDO;
  });
  const escrito = escritos.join("/");
  if (total === 1 || !escritos.includes(OMITIDO)) return escrito;
  return `${escrito} (arquivo ${escreverNumero(posicao)} de ${escreverNumero(total)})`;
};
