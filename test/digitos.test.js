/**
 * @file Testes dos dígitos verificadores de CPF e de CNPJ.
 *
 * O resultado de cada exemplo foi calculado à parte e está escrito aqui. O motor e a guarda de
 * dado pessoal usam a mesma conta: um erro nela passaria pelos dois sem aparecer.
 *
 * Os exemplos vêm partidos em base e verificadores, para um número válido que não é dos fictícios
 * do projeto não aparecer inteiro num arquivo versionado.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { cnpjValido, completarCnpj, completarCpf, cpfValido } from "../public/js/motor/digitos.js";

/**
 * @typedef {object} Exemplo
 * @property {string} caso O que o exemplo exercita.
 * @property {string} base O documento sem os verificadores.
 * @property {string} certos Os dois verificadores corretos.
 * @property {string} primeiroErrado Verificadores com o primeiro errado e o segundo recalculado
 *   sobre ele: só a conferência do primeiro os recusa.
 * @property {string} segundoErrado Verificadores com só o segundo errado.
 */

/** @type {Exemplo[]} */
const CPFS = [
  {
    caso: "resto 1 no primeiro e 2 no segundo, dos dois lados do limite",
    base: "123456789",
    certos: "09",
    primeiroErrado: "17",
    segundoErrado: "08",
  },
  {
    caso: "primeiro verificador diferente de zero",
    base: "111444777",
    certos: "35",
    primeiroErrado: "43",
    segundoErrado: "36",
  },
];

/** @type {Exemplo[]} */
const CNPJS = [
  {
    caso: "só dígitos",
    base: "112223330001",
    certos: "81",
    primeiroErrado: "90",
    segundoErrado: "82",
  },
  {
    caso: "com letras",
    base: "12ABC34501DE",
    certos: "35",
    primeiroErrado: "43",
    segundoErrado: "36",
  },
  {
    caso: "resto 0 nos dois e nenhum zero na base",
    base: "EXEMPLO111F7",
    certos: "00",
    primeiroErrado: "19",
    segundoErrado: "01",
  },
];

/**
 * Declara os testes de cada exemplo: o certo passa, e cada verificador errado reprova.
 *
 * @param {(texto: string) => boolean} valido A função testada.
 * @param {Exemplo[]} exemplos Os exemplos.
 * @returns {void}
 */
const testarExemplos = (valido, exemplos) => {
  for (const { caso, base, certos, primeiroErrado, segundoErrado } of exemplos) {
    it(`aceita os verificadores corretos: ${caso}`, () => {
      assert.equal(valido(base + certos), true);
    });

    it(`recusa o primeiro verificador errado: ${caso}`, () => {
      assert.equal(valido(base + primeiroErrado), false);
    });

    it(`recusa o segundo verificador errado: ${caso}`, () => {
      assert.equal(valido(base + segundoErrado), false);
    });
  }
};

describe("completarCpf e completarCnpj", () => {
  for (const { completar, exemplos } of [
    { completar: completarCpf, exemplos: CPFS },
    { completar: completarCnpj, exemplos: CNPJS },
  ]) {
    for (const { caso, base, certos } of exemplos) {
      it(`${completar.name} acrescenta os dois verificadores: ${caso}`, () => {
        assert.equal(completar(base), base + certos);
      });
    }
  }
});

describe("cpfValido", () => {
  testarExemplos(cpfValido, CPFS);

  it("recusa a sequência de um dígito só, que passaria no cálculo", () => {
    const aceitas = Array.from("0123456789", (digito) => digito.repeat(11)).filter(cpfValido);
    assert.deepEqual(aceitas, []);
  });

  it("recusa tamanho errado", () => {
    assert.equal(cpfValido(""), false);
    assert.equal(cpfValido("1234567890"), false);
    // Um dígito a mais antes dos verificadores, que ainda fechariam a conta: só o tamanho o recusa.
    assert.equal(cpfValido("123456789009"), false);
  });

  it("recusa letra, mesmo com verificadores que fechariam a conta", () => {
    assert.equal(cpfValido("12345678A58"), false);
  });

  it("recusa o CPF com pontuação: quem chama a retira antes", () => {
    assert.equal(cpfValido("123.456.789-09"), false);
  });
});

describe("cnpjValido", () => {
  testarExemplos(cnpjValido, CNPJS);

  it("recusa a sequência de zeros, que passaria no cálculo", () => {
    assert.equal(cnpjValido("0".repeat(14)), false);
  });

  it("recusa tamanho errado", () => {
    assert.equal(cnpjValido(""), false);
    assert.equal(cnpjValido("1122233300018"), false);
    // O mesmo dígito a mais do CPF.
    assert.equal(cnpjValido("112223330001881"), false);
  });

  it("recusa letra minúscula, sem a converter", () => {
    // Com estes verificadores, a versão em maiúsculas é válida.
    assert.equal(cnpjValido("12abc34501de35"), false);
    // Com estes, a conta fecharia sobre o código das próprias minúsculas.
    assert.equal(cnpjValido("12abc34501de05"), false);
  });

  it("recusa o CNPJ com pontuação: quem chama a retira antes", () => {
    assert.equal(cnpjValido("11.222.333/0001-81"), false);
  });
});
