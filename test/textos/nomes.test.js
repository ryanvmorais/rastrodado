/**
 * @file Testes do nome que vem de fora: o que sai dele, o que fica e onde ele é cortado.
 *
 * Os caracteres invisíveis são escritos pelo número: crus no arquivo, uma troca entre eles não
 * apareceria na revisão.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { limparNome, prepararNome } from "../../public/js/textos/nomes-de-fora.js";

// Escrito à mão, e não importado: mudar o corte tem de derrubar o teste.
const MAIOR_NOME = 120;

const DE_TRAS_PARA_FRENTE = "\u{202E}";

/**
 * Escreve o número de um caractere, para o nome do teste.
 *
 * @param {number} numero O número.
 * @returns {string} O número como o Unicode o escreve, como "U+202E".
 */
const escrever = (numero) => `U+${numero.toString(16).toUpperCase().padStart(4, "0")}`;

describe("prepararNome: o que fica como veio", () => {
  for (const [descricao, nome] of /** @type {const} */ ([
    ["um nome de arquivo", "clientes-2025.xlsx"],
    ["os acentos e o espaço", "Razão social"],
    // Quem impede a marcação de virar HTML é a tela, que a escreve como texto.
    ["a marcação HTML", "<img src=x onerror=alert(1)>"],
    ["um nome em hebraico", "\u{05E9}\u{05DC}\u{05D5}\u{05DD}"],
    // Três emojis unidos por um caractere invisível, que não é de controle.
    ["um emoji composto", "Equipe \u{1F468}\u{200D}\u{1F469}\u{200D}\u{1F467}"],
  ])) {
    it(`não muda ${descricao}`, () => {
      assert.equal(prepararNome(nome), nome);
    });
  }
});

describe("prepararNome: o que inverte a ordem do texto", () => {
  for (const numero of [
    0x061c, 0x200e, 0x200f, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069,
  ]) {
    it(`tira o ${escrever(numero)} de todos os lugares`, () => {
      const caractere = String.fromCodePoint(numero);
      assert.equal(prepararNome(`${caractere}Ven${caractere}das${caractere}`), "Vendas");
    });
  }
});

describe("prepararNome: os caracteres de controle", () => {
  for (const numero of [0x0000, 0x0008, 0x001b, 0x001f, 0x007f, 0x009f]) {
    it(`tira o ${escrever(numero)}`, () => {
      assert.equal(prepararNome(`Ven${String.fromCodePoint(numero)}das`), "Vendas");
    });
  }

  for (const numero of [0x0009, 0x000a, 0x000b, 0x000c, 0x000d, 0x0085, 0x2028, 0x2029]) {
    it(`troca por um espaço o ${escrever(numero)}, que separa palavras`, () => {
      assert.equal(prepararNome(`Nome${String.fromCodePoint(numero)}completo`), "Nome completo");
    });
  }

  it("troca por um espaço só a quebra de dois caracteres", () => {
    assert.equal(prepararNome("Nome\r\ncompleto"), "Nome completo");
  });

  it("não deixa espaço nas pontas", () => {
    assert.equal(prepararNome(`\n Vendas ${DE_TRAS_PARA_FRENTE}\n`), "Vendas");
  });

  it("fica vazio se não sobra nada", () => {
    assert.equal(prepararNome(`${DE_TRAS_PARA_FRENTE}\n `), "");
  });
});

describe("limparNome", () => {
  it("tira o mesmo que o prepararNome, mas não corta", () => {
    const longo = "a".repeat(5 * MAIOR_NOME);
    assert.equal(limparNome(`\n${longo}${DE_TRAS_PARA_FRENTE}\u{1B}\tfim `), `${longo} fim`);
  });
});

describe("prepararNome: o corte", () => {
  it(`deixa inteiro o nome de ${MAIOR_NOME} caracteres`, () => {
    const nome = "a".repeat(MAIOR_NOME);
    assert.equal(prepararNome(nome), nome);
  });

  it("corta o que tem um a mais, com reticências", () => {
    assert.equal(prepararNome("a".repeat(MAIOR_NOME + 1)), `${"a".repeat(MAIOR_NOME)}…`);
  });

  it("corta no mesmo lugar o de 5 mil caracteres", () => {
    const comeco = `${"a".repeat(MAIOR_NOME - 1)}b`;
    assert.equal(prepararNome(comeco + "c".repeat(5_000)), `${comeco}…`);
  });

  it("não parte um emoji ao meio", () => {
    const comeco = `${"a".repeat(MAIOR_NOME - 1)}\u{1F600}`;
    assert.equal(prepararNome(`${comeco}\u{1F600}`), `${comeco}…`);
  });

  it("não conta os caracteres que tirou", () => {
    const nome = "a".repeat(MAIOR_NOME);
    assert.equal(prepararNome(DE_TRAS_PARA_FRENTE.repeat(50) + nome), nome);
  });
});
