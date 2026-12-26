/**
 * @file Testes dos padrões do `--ignorar`: o que cada um casa e, ao lado, o parecido que não casa.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { criarPadrao } from "../../cli/padroes.js";

/**
 * O caminho que termina em barra é o de uma pasta.
 *
 * @type {{ caso: string, padrao: string, casa: string[], naoCasa: string[] }[]}
 */
const CASOS = [
  {
    caso: "pasta e **: tudo dentro dela, na pasta atual",
    padrao: "modelos/**",
    casa: ["modelos/a.csv", "modelos/2026/a.csv", "modelos/", "modelos/2026/", "modelos/.a/b.csv"],
    naoCasa: ["lojas/modelos/a.csv", "modelos.csv", "modelos2/a.csv", "../modelos/a.csv"],
  },
  {
    caso: "sem barra: o nome, em qualquer pasta",
    padrao: "*.csv",
    casa: ["a.csv", ".csv", "lojas/2026/a.csv", ".oculta/.a.csv", "../a.csv", "D:/lojas/a.csv"],
    naoCasa: ["a.csv.xlsx", "a_csv", "a.csv/b.xlsx", "lojas.csv/"],
  },
  {
    caso: "sem barra e sem curinga: o arquivo, e não a pasta com o mesmo nome",
    padrao: "testes",
    casa: ["testes", "lojas/testes"],
    naoCasa: ["testes/", "testes/a.csv", "testes.csv", "meustestes"],
  },
  {
    caso: "terminado em barra: a pasta inteira, em qualquer lugar",
    padrao: "testes/",
    casa: ["testes/", "testes/a.csv", "lojas/testes/", "lojas/testes/2026/a.csv", "../testes/"],
    naoCasa: ["testes", "lojas/testes", "meustestes/a.csv", "testes2/a.csv"],
  },
  {
    caso: "uma barra no meio e outra no fim: a pasta, a partir da atual",
    padrao: "dados/testes/",
    casa: ["dados/testes/", "dados/testes/a.csv"],
    naoCasa: ["lojas/dados/testes/a.csv", "dados/a.csv", "dados/"],
  },
  {
    caso: "pasta e *: só o que está direto nela",
    padrao: "dados/*.xlsx",
    casa: ["dados/a.xlsx", "dados/.xlsx"],
    naoCasa: ["dados/2026/a.xlsx", "lojas/dados/a.xlsx", "a.xlsx", "dados/a.csv"],
  },
  {
    caso: "o * sozinho num lugar: um nome, que não é vazio",
    padrao: "dados/*/a.csv",
    casa: ["dados/2026/a.csv", "dados/.x/a.csv"],
    naoCasa: ["dados/a.csv", "dados//a.csv", "dados/2026/1/a.csv"],
  },
  {
    caso: "** no meio: qualquer número de pastas, também nenhuma",
    padrao: "dados/**/a.csv",
    casa: ["dados/a.csv", "dados/2026/a.csv", "dados/2026/.x/a.csv"],
    naoCasa: ["a.csv", "dados/ba.csv", "lojas/dados/a.csv"],
  },
  {
    caso: "** no começo",
    padrao: "**/dados/*.csv",
    casa: ["dados/a.csv", "lojas/2026/dados/a.csv", "../dados/a.csv"],
    naoCasa: ["dados/2026/a.csv", "meusdados/a.csv"],
  },
  {
    caso: "** colado a um nome: o mesmo que um só",
    padrao: "dados/a**.csv",
    casa: ["dados/a.csv", "dados/abc.csv"],
    naoCasa: ["dados/a/b.csv", "dados/b.csv"],
  },
  {
    caso: "** sozinho: tudo",
    padrao: "**",
    casa: ["a.csv", "lojas/a.csv", "lojas/", "/"],
    naoCasa: [],
  },
  {
    caso: "?: um caractere, também o que ocupa duas posições",
    padrao: "a?.csv",
    casa: ["a1.csv", "aé.csv", "a😀.csv"],
    naoCasa: ["a.csv", "a12.csv", "a/.csv"],
  },
  {
    caso: "o que seria sintaxe noutro lugar vale por si mesmo",
    padrao: "a[1](x)+{b}^$|.csv",
    casa: ["a[1](x)+{b}^$|.csv", "lojas/a[1](x)+{b}^$|.csv"],
    naoCasa: ["a1x{b}^$|.csv", "a[1](x)+{b}^$|_csv"],
  },
  {
    caso: "a caixa das letras conta",
    padrao: "Dados/*.csv",
    casa: ["Dados/a.csv"],
    naoCasa: ["dados/a.csv", "Dados/a.CSV"],
  },
  {
    caso: "um nome com quebra de linha",
    padrao: "dados/**",
    casa: ["dados/a\nb/c.csv"],
    naoCasa: ["a\ndados/c.csv"],
  },
  {
    caso: "fora da pasta atual, com os dois pontos",
    padrao: "../lojas/*.csv",
    casa: ["../lojas/a.csv"],
    naoCasa: ["lojas/a.csv", "../../lojas/a.csv"],
  },
  {
    caso: "começado por ./: só na pasta atual",
    padrao: "./a.csv",
    casa: ["a.csv"],
    naoCasa: ["lojas/a.csv", "./a.csv"],
  },
  {
    caso: "só a barra: nada",
    padrao: "/",
    casa: [],
    naoCasa: ["a.csv", "lojas/", "lojas/a.csv", "/"],
  },
];

describe("criarPadrao", () => {
  for (const { caso, padrao, casa, naoCasa } of CASOS) {
    it(`${padrao} — ${caso}`, () => {
      const casaCom = criarPadrao(padrao);
      const todos = [...casa, ...naoCasa];
      assert.deepEqual(
        todos.filter((caminho) => casaCom(caminho)),
        casa,
      );
    });
  }

  it("a barra invertida: separa as pastas no Windows e faz parte do nome nos outros", () => {
    const casaCom = criarPadrao("dados\\*.csv");
    const noWindows = process.platform === "win32";
    assert.deepEqual(["dados/a.csv", "x/dados\\a.csv"].map(casaCom), [noWindows, !noWindows]);
  });
});
