/**
 * @file Testes da leitura do que cada commit mudou, com a saída do Git montada aqui.
 *
 * Se o Git escreve mesmo deste jeito, quem confere é o `historico-hostil.test.js`, com o Git de
 * verdade.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { lerMudancas } from "../../cli/historico.js";

const A = "a".repeat(40);
const B = "b".repeat(40);
const NADA = "0".repeat(40);

/**
 * Lê uma saída entregue em pedaços.
 *
 * @param {readonly Uint8Array[]} pedacos Os pedaços.
 * @returns {Promise<string[][]>} O commit, o tipo, o conteúdo e o caminho de cada mudança.
 */
const ler = async (pedacos) => {
  const saida = (async function* () {
    yield* pedacos;
  })();
  const mudancas = [];
  for await (const { commit, tipo, conteudo, caminho } of lerMudancas(saida)) {
    mudancas.push([commit, tipo, conteudo, caminho]);
  }
  return mudancas;
};

/**
 * Escreve uma mudança como o Git.
 *
 * @param {string} tipo O tipo do que ficou no caminho.
 * @param {string} conteudo O identificador do conteúdo.
 * @param {string} letra O que houve com ele.
 * @param {string} caminho O caminho.
 * @returns {string} A mudança e o caminho, cada um com o fim dele.
 */
const escrever = (tipo, conteudo, letra, caminho) =>
  `:000000 ${tipo} ${NADA} ${conteudo} ${letra}\0${caminho}\0`;

// Os nomes que se confundiriam com uma opção, com o fim de uma linha ou com o resto da saída.
const NOMES = [
  "clientes.csv",
  "lojas/São Paulo/ação 😀.csv",
  'com "aspas" e espaços.csv',
  "com\nquebra.csv",
  "com\ttabulação.csv",
  "-hifen.csv",
  "--output=x.csv",
  ":000000 100644 x y A",
  A,
  // Um caractere invisível no começo, que um decodificador comum tiraria.
  `${String.fromCodePoint(0xfeff)}marca.csv`,
];

describe("lerMudancas", () => {
  for (const nome of NOMES) {
    it(`lê o caminho ${JSON.stringify(nome)}`, async () => {
      const saida = `${A}\0${escrever("100644", B, "A", nome)}${escrever("100755", A, "M", "b.csv")}`;
      assert.deepEqual(await ler([Buffer.from(saida)]), [
        [A, "100644", B, nome],
        [A, "100755", A, "b.csv"],
      ]);
    });
  }

  it("lê vários commits, um link, um submódulo e um caminho apagado", async () => {
    const saida = [
      `${A}\0`,
      escrever("120000", B, "A", "atalho.csv"),
      escrever("160000", B, "A", "biblioteca.csv"),
      `${B}\0`,
      escrever("000000", NADA, "D", "clientes.csv"),
    ].join("");
    assert.deepEqual(await ler([Buffer.from(saida)]), [
      [A, "120000", B, "atalho.csv"],
      [A, "160000", B, "biblioteca.csv"],
      [B, "000000", NADA, "clientes.csv"],
    ]);
  });

  it("cortada em qualquer byte, ou byte a byte, dá o mesmo resultado que inteira", async () => {
    const saida = Buffer.from(
      `${A}\0${NOMES.map((nome) => escrever("100644", B, "A", nome)).join("")}${B}\0${escrever("100644", A, "M", "b.csv")}`,
    );
    const inteira = await ler([saida]);
    assert.equal(inteira.length, NOMES.length + 1);

    for (let corte = 1; corte < saida.length; corte += 1) {
      assert.deepEqual(await ler([saida.subarray(0, corte), saida.subarray(corte)]), inteira);
    }
    assert.deepEqual(await ler(Array.from(saida, (byte) => Uint8Array.of(byte))), inteira);
  });

  it("a mudança cortada no fim, de um Git que parou, não sai pela metade", async () => {
    const inteira = `${A}\0${escrever("100644", B, "A", "a.csv")}`;
    const cortada = escrever("100644", A, "A", "clientes.csv").slice(0, -1);
    assert.deepEqual(await ler([Buffer.from(inteira + cortada)]), [[A, "100644", B, "a.csv"]]);
  });

  it("sem nenhuma saída, não há mudança", async () => {
    assert.deepEqual(await ler([]), []);
  });
});
