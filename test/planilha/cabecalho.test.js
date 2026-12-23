/**
 * @file Testes do cabeçalho: qual linha dá nome às colunas, e quando não dá para saber.
 *
 * Tudo é observado por `lerPlanilha`. As tabelas são CSVs escritos aqui, com dados inventados: a
 * regra é a mesma para qualquer formato, porque só vê linhas já divididas em células.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { FICTICIOS } from "../ajudas/ficticios.js";
import { ler, linha, unicaTabela } from "../ajudas/ler-csv.js";

/** @import { TabelaJunta } from "../ajudas/juntar-eventos.js" */

/**
 * Lista o nome das colunas.
 *
 * @param {TabelaJunta} tabela A tabela lida.
 * @returns {(string | null)[]} Os nomes, na ordem das posições.
 */
const nomes = ({ inicio }) => {
  assert.deepEqual(
    inicio.colunas.map(({ posicao }) => posicao),
    inicio.colunas.map((_, indice) => indice + 1),
  );
  return inicio.colunas.map(({ nome }) => nome);
};

describe("o cabeçalho achado", () => {
  it("dá nome às colunas, e os dados começam na linha seguinte", async () => {
    const texto = `nome;cpf\nAna;${FICTICIOS.CPF[0]}\nBeto;${FICTICIOS.CPF[1]}\n`;
    const tabela = unicaTabela(await ler(texto));
    assert.equal(tabela.inicio.cabecalho, "achado");
    assert.equal(tabela.inicio.linhaDoCabecalho, 1);
    assert.deepEqual(nomes(tabela), ["nome", "cpf"]);
    assert.deepEqual(tabela.inicio.anteriores, []);
    assert.deepEqual(tabela.linhas, [
      linha(2, ["Ana", "123.456.789-09"]),
      linha(3, ["Beto", "111.444.777-35"]),
    ]);
    assert.equal(tabela.fim.totalDeLinhas, 2);
  });

  it("mantém todas as colunas, com nome vazio ou repetido", async () => {
    const tabela = unicaTabela(await ler("nome;;nome;idade;\nAna;x;Lima;31;y\n"));
    assert.equal(tabela.inicio.cabecalho, "achado");
    assert.deepEqual(nomes(tabela), ["nome", null, "nome", "idade", null]);
    assert.deepEqual(tabela.linhas, [linha(2, ["Ana", "x", "Lima", "31", "y"])]);
    assert.deepEqual(tabela.fim.avisos, []);
  });

  it("fica abaixo do título e da data, que são devolvidos à parte", async () => {
    const texto = [
      "Relatório de clientes",
      "Emitido em 22/12/2025",
      "",
      "nome;idade;cidade",
      "Ana;31;Recife",
      "Beto;45;Natal",
    ].join("\n");
    const tabela = unicaTabela(await ler(texto));
    assert.equal(tabela.inicio.cabecalho, "achado");
    assert.equal(tabela.inicio.linhaDoCabecalho, 4);
    assert.deepEqual(nomes(tabela), ["nome", "idade", "cidade"]);
    assert.deepEqual(tabela.inicio.anteriores, [
      linha(1, ["Relatório de clientes"]),
      linha(2, ["Emitido em 22/12/2025"]),
    ]);
    assert.deepEqual(tabela.linhas, [
      linha(5, ["Ana", "31", "Recife"]),
      linha(6, ["Beto", "45", "Natal"]),
    ]);
    // As linhas à parte não contam como dado nem como tortas.
    assert.equal(tabela.fim.totalDeLinhas, 2);
    assert.deepEqual(tabela.fim.avisos, []);
  });

  it("é a primeira linha com metade das células da mais cheia", async () => {
    const dados = "1;2;3;4\n";
    const comMetade = unicaTabela(await ler(`a;b;;\n${dados}`));
    assert.equal(comMetade.inicio.linhaDoCabecalho, 1);
    const comMenos = unicaTabela(await ler(`a;;;\nb;c;;\n${dados}`));
    assert.equal(comMenos.inicio.linhaDoCabecalho, 2);
    assert.deepEqual(comMenos.inicio.anteriores, [linha(1, ["a"])]);
  });

  for (const nome of [
    "CPF",
    "Telefone 2",
    "1º semestre",
    "01/2025",
    "2024-2025",
    "2024 2025",
    "10:30",
    "ana@escritorio",
    "a b@example.com",
    // Contém um dado, mas não é só ele.
    `CPF ${FICTICIOS.CPF[0]}`,
    // A forma de um CNPJ sem pontuação, com verificadores errados.
    "CADASTROGERA01",
  ]) {
    it(`aceita um nome que só lembra um dado: ${nome}`, async () => {
      const tabela = unicaTabela(await ler(`nome;${nome};idade\nAna;x;31\n`));
      assert.equal(tabela.inicio.cabecalho, "achado");
      assert.deepEqual(nomes(tabela), ["nome", nome, "idade"]);
    });
  }
});

describe("o cabeçalho ausente", () => {
  const CNPJ_COM_LETRAS = /** @type {string} */ (FICTICIOS.CNPJ[1]);

  for (const { tipo, valores } of [
    {
      tipo: "um número",
      valores: ["31", "-5", "+5", "1.234,56", "1,234.56", "1,23457E+13", "1e-5", " 31 "],
    },
    {
      tipo: "uma data",
      valores: [
        "22/12/2025",
        "22/12/25",
        "1/2/2025",
        "22-12-2025",
        "2025-12-22",
        "2025/12/22",
        "22/12/2025 10:30",
        "22/12/2025 10:30:15",
        "2025-12-22T10:30:00Z",
        "2025-12-22 10:30:00.123-03:00",
      ],
    },
    { tipo: "um e-mail", valores: ["ana@example.com", "ana.lima+x@mail.example.com.br"] },
    {
      tipo: "um telefone",
      valores: [
        "(81) 90000-0000",
        "(81)3000-0000",
        "(081) 3000-0000",
        "81 90000 0000",
        "+55 81 90000-0000",
        "+55 (81) 90000-0000",
        "90000-0000",
        "3000-0000",
      ],
    },
    {
      tipo: "um CPF",
      valores: [...FICTICIOS.CPF, "123456789-09", "123.456.789-00"],
    },
    {
      tipo: "um CNPJ",
      valores: [
        ...FICTICIOS.CNPJ,
        "11222333/0001-81",
        CNPJ_COM_LETRAS.replace(/[./-]/g, ""),
        "11.222.333/0001-00",
        "12.ABC.345/01DE-00",
      ],
    },
  ]) {
    for (const valor of valores) {
      it(`é o da primeira linha com ${tipo}: "${valor}"`, async () => {
        const tabela = unicaTabela(await ler(`Ana;${valor};Recife\nBeto;x;Natal\n`));
        assert.equal(tabela.inicio.cabecalho, "ausente");
        assert.equal(tabela.inicio.linhaDoCabecalho, null);
        assert.deepEqual(nomes(tabela), [null, null, null]);
        assert.deepEqual(tabela.linhas, [
          linha(1, ["Ana", valor, "Recife"]),
          linha(2, ["Beto", "x", "Natal"]),
        ]);
        assert.equal(tabela.fim.totalDeLinhas, 2);
      });
    }
  }

  it("não junta o título aos dados", async () => {
    const tabela = unicaTabela(await ler("Clientes\nAna;31;Recife\nBeto;45;Natal\n"));
    assert.equal(tabela.inicio.cabecalho, "ausente");
    assert.deepEqual(tabela.inicio.anteriores, [linha(1, ["Clientes"])]);
    assert.deepEqual(nomes(tabela), [null, null, null]);
    assert.deepEqual(tabela.linhas, [
      linha(2, ["Ana", "31", "Recife"]),
      linha(3, ["Beto", "45", "Natal"]),
    ]);
    assert.deepEqual(tabela.fim.avisos, []);
  });

  it("vale para a tabela de uma linha só", async () => {
    const tabela = unicaTabela(await ler("Ana;31\n"));
    assert.equal(tabela.inicio.cabecalho, "ausente");
    assert.deepEqual(tabela.linhas, [linha(1, ["Ana", "31"])]);
  });
});

describe("o cabeçalho incerto", () => {
  it("é o de uma lista só de nomes, e o primeiro sai como nome da coluna", async () => {
    const tabela = unicaTabela(await ler("Ana\nBeto\nCaio\n"));
    assert.equal(tabela.inicio.cabecalho, "incerto");
    assert.equal(tabela.inicio.linhaDoCabecalho, 1);
    assert.deepEqual(nomes(tabela), ["Ana"]);
    assert.deepEqual(tabela.linhas, [linha(2, ["Beto"]), linha(3, ["Caio"])]);
  });

  it("é o de uma tabela de uma linha só, sem dado nela", async () => {
    const tabela = unicaTabela(await ler("nome;cidade\n"));
    assert.equal(tabela.inicio.cabecalho, "incerto");
    assert.deepEqual(nomes(tabela), ["nome", "cidade"]);
    assert.deepEqual(tabela.linhas, []);
    assert.equal(tabela.fim.totalDeLinhas, 0);
    assert.equal(tabela.fim.totalDeColunas, 2);
    assert.equal(tabela.fim.ultimaLinha, 1);
  });

  for (const { caso, texto, cabecalho } of [
    {
      caso: "dado em metade das células",
      texto: "nome;obs\nAna;1\nBeto;x\n",
      cabecalho: "incerto",
    },
    {
      caso: "dado em mais da metade das células",
      texto: "nome;obs\nAna;1\nBeto;x\nCaio;2\n",
      cabecalho: "achado",
    },
    {
      caso: "dado em todas as células preenchidas, que são a minoria",
      texto: "nome;obs\nAna;1\nBeto;\nCaio;\n",
      cabecalho: "achado",
    },
    {
      caso: "dado só embaixo de uma célula vazia",
      texto: "Ana;;Recife\nBeto;31;Natal\nCaio;45;Belém\n",
      cabecalho: "incerto",
    },
    {
      caso: "dado só além da última coluna com nome",
      texto: "nome;cidade\nAna;Recife\nBeto;Natal;31\n",
      cabecalho: "incerto",
    },
  ]) {
    it(`depende da maioria de cada coluna com nome: ${caso}, ${cabecalho}`, async () => {
      assert.equal(unicaTabela(await ler(texto)).inicio.cabecalho, cabecalho);
    });
  }
});

describe("a amostra do cabeçalho", () => {
  /**
   * Escreve uma tabela em que só uma linha é cheia. Se a amostra chega até ela, as de cima, com
   * menos da metade das células, viram linhas anteriores.
   *
   * @param {number} cheia O número da linha cheia.
   * @returns {string} O CSV, com 10 linhas depois dela.
   */
  const comLinhaCheiaEm = (cheia) =>
    "a;b;;;\n".repeat(cheia - 1) + "c;d;e;f;g\n" + "a;b;;;\n".repeat(10);

  for (const { nome, reducoes, ultima } of [
    { nome: "tem 30 linhas", reducoes: {}, ultima: 30 },
    { nome: "fecha antes com muito texto", reducoes: { caracteresDoCabecalho: 10 }, ultima: 5 },
  ]) {
    it(`${nome}, e o que vem depois dela não se perde`, async () => {
      const dentro = unicaTabela(await ler(comLinhaCheiaEm(ultima), reducoes));
      assert.equal(dentro.inicio.linhaDoCabecalho, ultima);
      assert.equal(dentro.inicio.anteriores.length, ultima - 1);
      const fora = unicaTabela(await ler(comLinhaCheiaEm(ultima + 1), reducoes));
      assert.equal(fora.inicio.linhaDoCabecalho, 1);
      for (const [indice, { todas }] of [dentro, fora].entries()) {
        assert.deepEqual(
          todas.map(({ numero }) => numero),
          Array.from({ length: ultima + indice + 10 }, (_, i) => i + 1),
        );
      }
    });
  }

  it("aceita uma célula de milhões de caracteres que começa como um número", async () => {
    const enorme = `${"1.".repeat(4_000_000)}x`;
    // Com o limite de sempre, ela seria cortada antes de chegar aos padrões.
    const { inicio, linhas } = unicaTabela(
      await ler(`nome;idade\n${enorme};31\n`, { caracteresPorCelula: enorme.length }),
    );
    assert.equal(inicio.cabecalho, "achado");
    // Sem `deepEqual`: a mensagem de falha traria a célula inteira.
    assert.equal(linhas[0]?.valores[0] === enorme, true);
  });
});
