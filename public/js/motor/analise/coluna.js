/**
 * @file Os contadores de uma coluna e o veredito dela.
 *
 * Julga a coluna inteira, não o valor: poucos números que conferem numa coluna de códigos são
 * coincidência, e a maioria não é. Guarda só contagens, nunca um valor.
 */

// @ts-check

import { comoTexto } from "../planilha/cabecalho.js";
import { PROCURADOS, tipoDaCelula } from "./formas.js";

/** @import { Valor } from "../planilha/tabela.js" */
/** @import { Contagem } from "./distintos.js" */
/** @import { Tipo } from "./formas.js" */

/**
 * @typedef {object} Achado
 * @property {Tipo} tipo O que foi achado.
 * @property {"coluna"} veredito A coluna é do tipo.
 * @property {number} celulas As células que são, inteiras, do tipo.
 * @property {Contagem} distintos Quantos valores diferentes há nelas.
 */

/**
 * @typedef {object} Contadores
 * @property {number} preenchidas As células com algum valor.
 * @property {Record<Tipo, number>} celulas As que são, inteiras, de cada tipo.
 */

/**
 * Cria os contadores de uma coluna.
 *
 * @returns {Contadores} Os contadores, zerados.
 */
export const criarContadores = () => ({ preenchidas: 0, celulas: { cpf: 0, cnpj: 0 } });

/**
 * Conta uma célula.
 *
 * @param {Contadores} contadores Os da coluna dela.
 * @param {Valor} valor O valor.
 * @returns {void}
 */
export const contarCelula = (contadores, valor) => {
  const texto = comoTexto(valor).trim();
  // Uma célula só com espaços parece vazia para quem olha a planilha, e contá-la tiraria a maioria
  // de uma coluna de documentos.
  if (texto === "") return;
  contadores.preenchidas += 1;
  const tipo = tipoDaCelula(texto);
  if (tipo !== null) contadores.celulas[tipo] += 1;
};

/**
 * Dá o veredito de uma coluna.
 *
 * @param {Contadores} contadores Os contadores, depois da última linha.
 * @returns {Achado[]} Os tipos da coluna, na ordem dos procurados; vazia se ela não é de nenhum.
 *   Os distintos saem zerados: só com o veredito dado se sabe quais valores contar.
 */
export const julgar = ({ preenchidas, celulas }) => {
  /**
   * @param {number} quantas Quantas células.
   * @returns {boolean} `true` se são mais da metade das preenchidas.
   */
  const saoMaioria = (quantas) => quantas * 2 > preenchidas;

  /** @type {readonly Tipo[]} */
  let tipos = PROCURADOS.filter((tipo) => saoMaioria(celulas[tipo]));
  if (tipos.length === 0) {
    // Nenhum é a maioria sozinho, mas uma coluna de clientes pode misturar pessoas e empresas.
    const presentes = PROCURADOS.filter((tipo) => celulas[tipo] > 0);
    const soma = presentes.reduce((total, tipo) => total + celulas[tipo], 0);
    if (saoMaioria(soma)) tipos = presentes;
  }
  return tipos.map((tipo) => ({
    tipo,
    veredito: "coluna",
    celulas: celulas[tipo],
    distintos: { total: 0 },
  }));
};
