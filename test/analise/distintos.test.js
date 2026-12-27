/**
 * @file Testes do número em que cada valor vira para ser contado: dois valores com o mesmo número
 * contariam como um só.
 *
 * As sementes são fixas, para o resultado ser o mesmo em toda rodada. A contagem com as sorteadas
 * tem os testes dela no `contagem.test.js`.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { comoNumero } from "../../public/js/motor/analise/distintos.js";
import { montarCnpjs } from "../ajudas/montar-documentos.js";

const SEMENTES = Uint32Array.of(0x9e3779b1, 0x85ebca6b, 0xc2b2ae35, 0x27d4eb2f);

describe("o número de um valor", () => {
  it("não se repete entre 300 mil e-mails", () => {
    // Com um código de 32 bits, cerca de dez deles teriam o número de outro.
    const QUANTOS = 300_000;
    const numeros = new Set();
    for (let i = 0; i < QUANTOS; i += 1) {
      numeros.add(comoNumero(`cliente${i}@example.com`, SEMENTES));
    }
    assert.equal(numeros.size, QUANTOS);
  });

  it("é o próprio documento, se ele só tem algarismos", () => {
    const [cnpj = ""] = montarCnpjs(1);
    assert.equal(comoNumero(cnpj, SEMENTES), Number(cnpj));
  });

  it("é negativo e exato se há letras, e por isso nunca é o de um documento", () => {
    for (const valor of [...montarCnpjs(50, "Z7"), "ana@example.com"]) {
      const numero = comoNumero(valor, SEMENTES);
      assert.ok(numero < 0 && Number.isSafeInteger(numero), `saiu ${numero}`);
    }
  });
});
