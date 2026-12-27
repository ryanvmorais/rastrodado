/**
 * @file Testes do telefone: as escritas reconhecidas, a coluna deles, o que está no meio de um
 * texto e o número que também poderia ser um documento.
 *
 * Os números são inventados. Os celulares que passam no cálculo do CPF são CPFs calculados ao
 * rodar, a partir de um começo com a forma de um celular.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { analisarColuna, analisarUm } from "../ajudas/juntar-analise.js";
import {
  montarCnpjs,
  montarCpfs,
  pontuarCnpj,
  pontuarCpf,
  semZeros,
} from "../ajudas/montar-documentos.js";

/** @import { Achado } from "../../public/js/motor/analise/coluna.js" */

/**
 * Escreve o achado esperado.
 *
 * @param {number} distintos Quantos números diferentes.
 * @param {Partial<Achado>} campos Os que não são os de uma coluna sem nada.
 * @returns {Achado} O achado.
 */
const telefone = (distintos, campos) => ({
  tipo: "telefone",
  veredito: "coluna",
  celulas: 0,
  emTexto: 0,
  recuperados: 0,
  distintos: { total: distintos, parcial: false },
  linhas: [],
  ...campos,
});

const NAO_INFORMADO = "não informado";

// As mesmas escritas servem para o reconhecimento e para a contagem: são todas o mesmo número.
const MESMO_CELULAR = [
  "(11) 98765-4321",
  "(11)98765-4321",
  "(11)  98765-4321",
  "(11) - 98765-4321",
  "(11) 987654321",
  "(11) 9 8765-4321",
  "(11) 9.8765-4321",
  "(011) 98765-4321",
  "011 98765-4321",
  "11 98765-4321",
  "11-98765-4321",
  "11-987654321",
  "+55 11 98765-4321",
  "+55 (11) 98765-4321",
  "+55 (011) 98765-4321",
  "+5511987654321",
  "+55 11 98765 4321",
  "55 (11) 98765-4321",
  "(55) 11 98765-4321",
  "(+55) 11 98765-4321",
  "11987654321",
  "5511987654321",
  "11 98765 4321",
  "11 9 8765 4321",
  "11.98765.4321",
  "55 11 98765 4321",
];

// ---------------------------------------------------------------------------
// AS ESCRITAS
// ---------------------------------------------------------------------------

describe("um telefone", () => {
  for (const valor of [
    ...MESMO_CELULAR,
    // Fixo.
    "(11) 3333-4444",
    "1133334444",
    "551133334444",
    "(11) 2333-4444",
    "(11) 5333-4444",
    "1123334444",
    "1143334444",
    "1153334444",
    // Celular de antes do nono dígito.
    "(11) 6765-4321",
    "11 9765-4321",
    // O DDD 55, igual ao código do país.
    "(55) 3333-4444",
    "5533334444",
    "55987654321",
    "+55 55 98765-4321",
  ]) {
    it(`é reconhecido em "${valor}"`, async () => {
      const { achados, coincidencias } = await analisarColuna([valor]);
      assert.deepEqual(
        { achados, coincidencias },
        { achados: [telefone(1, { celulas: 1 })], coincidencias: 0 },
      );
    });
  }

  for (const { caso, valor } of [
    { caso: "com um DDD que não existe", valor: "(20) 3333-4444" },
    { caso: "sem pontuação e com um DDD que não existe", valor: "2033334444" },
    { caso: "com o número começado por 1", valor: "(11) 1333-4444" },
    { caso: "com um algarismo a menos", valor: "(11) 333-4444" },
    { caso: "com um algarismo a mais no fim", valor: "(11) 3333-44445" },
    { caso: "com nove algarismos que não começam por 9", valor: "(11) 83333-4444" },
    { caso: "sem pontuação, de antes do nono dígito", valor: "1187654321" },
    { caso: "sem pontuação, logo depois dos começos de um fixo", valor: "1163334444" },
    { caso: "sem pontuação, com o zero antes do DDD", valor: "01133334444" },
    { caso: "sem pontuação, com um algarismo a mais", valor: "119876543210" },
    { caso: "depois de outro número com ponto", valor: "1.11 3333-4444" },
    { caso: "depois de outro número com hífen", valor: "123-11-3333-4444" },
    { caso: "depois de uma letra", valor: "A11 3333-4444" },
    { caso: "antes de uma letra", valor: "11 3333-4444A" },
    { caso: "antes de outro número com ponto", valor: "11 3333-4444.5" },
    { caso: "antes de outro número com hífen", valor: "11-3333-4444-5" },
    { caso: "sem DDD, com hífen", valor: "3333-4444" },
    { caso: "sem DDD, com nove algarismos", valor: "987654321" },
  ]) {
    it(`não é reconhecido ${caso}`, async () => {
      const { achados, preenchidas } = await analisarColuna([valor]);
      assert.deepEqual({ achados, preenchidas }, { achados: [], preenchidas: 1 });
    });
  }

  it("só tem um dos DDDs que existem", async () => {
    const aceitos = [];
    for (let numero = 0; numero < 100; numero += 1) {
      const ddd = String(numero).padStart(2, "0");
      const { achados } = await analisarColuna([`(${ddd}) 3333-4444`]);
      if (achados.length > 0) aceitos.push(ddd);
    }
    assert.equal(
      aceitos.join(" "),
      "11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 " +
        "51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 " +
        "91 92 93 94 95 96 97 98 99",
    );
  });
});

// ---------------------------------------------------------------------------
// A COLUNA
// ---------------------------------------------------------------------------

describe("a coluna com telefone", () => {
  it("conta uma vez o número escrito de formas diferentes", async () => {
    const { achados } = await analisarColuna([...MESMO_CELULAR, "(21) 98765-4321"]);
    assert.deepEqual(achados, [telefone(2, { celulas: MESMO_CELULAR.length + 1 })]);
  });

  it("conta uma vez o número do DDD 55 com e sem o código do país", async () => {
    const { achados } = await analisarColuna([
      "5533334444",
      "+55 55 3333-4444",
      "555533334444",
      "(55) 3333-4444",
      "55987654321",
      "+55 55 98765-4321",
    ]);
    assert.deepEqual(achados, [telefone(2, { celulas: 6 })]);
  });

  it("é do tipo se ele é a maioria, com ou sem pontuação, e conta os que estão em texto", async () => {
    const { achados } = await analisarColuna([
      "(11) 3333-4444",
      "1133335555",
      "11 98765-4321",
      "(11) 3333-6666 (recado)",
      NAO_INFORMADO,
    ]);
    assert.deepEqual(achados, [telefone(4, { celulas: 3, emTexto: 1 })]);
  });

  it("não é do tipo se ele é exatamente a metade, e só o com pontuação é listado", async () => {
    const { achados } = await analisarColuna([
      "(11) 3333-4444",
      "1133335555",
      NAO_INFORMADO,
      NAO_INFORMADO,
    ]);
    assert.deepEqual(achados, [telefone(1, { veredito: "no-meio", celulas: 1, linhas: [2] })]);
  });

  it("não é do tipo se só a soma com um documento é a maioria", async () => {
    const { achados } = await analisarColuna([
      ...montarCpfs(2).map(pontuarCpf),
      "(11) 3333-4444",
      "(11) 3333-5555",
      NAO_INFORMADO,
      NAO_INFORMADO,
    ]);
    assert.deepEqual(achados, [
      { ...telefone(2, { veredito: "no-meio", celulas: 2, linhas: [2, 3] }), tipo: "cpf" },
      telefone(2, { veredito: "no-meio", celulas: 2, linhas: [4, 5] }),
    ]);
  });
});

// ---------------------------------------------------------------------------
// SEM DDD
// ---------------------------------------------------------------------------

describe("o telefone sem DDD", () => {
  for (const valor of [
    "3333-4444",
    "33334444",
    "8765-4321",
    "98765-4321",
    "987654321",
    "9 8765-4321",
    "98765 4321",
  ]) {
    it(`é reconhecido em "${valor}" só se o nome da coluna anuncia telefone`, async () => {
      const comNome = await analisarColuna([valor], "telefone");
      const semNome = await analisarColuna([valor]);
      assert.deepEqual(comNome.achados, [telefone(1, { celulas: 1 })]);
      assert.deepEqual(semNome.achados, []);
    });
  }

  for (const valor of ["1333-4444", "333-4444", "83333-4444", "3333-44445"]) {
    it(`não é reconhecido em "${valor}", mesmo com o nome`, async () => {
      const { achados, preenchidas } = await analisarColuna([valor], "telefone");
      assert.deepEqual({ achados, preenchidas }, { achados: [], preenchidas: 1 });
    });
  }

  it("não conta como o mesmo número com o DDD", async () => {
    const { achados } = await analisarColuna(["(11) 3333-4444", "3333-4444"], "telefone");
    assert.deepEqual(achados, [telefone(2, { celulas: 2 })]);
  });

  it("não conta numa coluna de telefones com outro nome", async () => {
    const { achados } = await analisarColuna(["(11) 3333-4444", "(11) 3333-5555", "3333-6666"]);
    assert.deepEqual(achados, [telefone(2, { celulas: 2 })]);
  });
});

// ---------------------------------------------------------------------------
// O QUE VEM DEPOIS DO NÚMERO: O FINAL DE OUTRO OU O RAMAL
// ---------------------------------------------------------------------------

describe("o telefone seguido do ramal", () => {
  for (const valor of [
    "(11) 3333-4444(Ramal:5555)",
    "(11) 3333-4444 (ramal 55)",
    "(11) 3333-4444 ramal 555",
    "(11) 3333-4444 - Ramal: 5555",
    "(11) 3333-4444, r. 5555",
    "3333-4444 R 5555",
    "1133334444 ramal 5555",
    "(11) 3333-4444 ramal 5",
    "(11) 3333-4444 ramal 55555",
  ]) {
    it(`conta como a célula inteira em "${valor}" se o nome da coluna anuncia telefone`, async () => {
      const { achados } = await analisarColuna([valor], "telefone");
      assert.deepEqual(achados, [telefone(1, { celulas: 1 })]);
    });
  }

  it("está no meio do texto se a coluna tem outro nome", async () => {
    const { achados } = await analisarColuna(["(11) 3333-4444(Ramal:5555)"]);
    assert.deepEqual(achados, [telefone(1, { veredito: "no-meio", emTexto: 1, linhas: [2] })]);
  });

  it("é o mesmo telefone que o escrito sem o ramal", async () => {
    const { achados } = await analisarColuna(
      ["(11) 3333-4444 ramal 55", "(11) 3333-4444"],
      "telefone",
    );
    assert.deepEqual(achados, [telefone(1, { celulas: 2 })]);
  });

  for (const valor of ["3333-4444 ramal", "3333-4444 ramal 555555", "3333-4444 sala 5555"]) {
    it(`não é reconhecido sem DDD em "${valor}", mesmo com o nome`, async () => {
      const { achados, preenchidas } = await analisarColuna([valor], "telefone");
      assert.deepEqual({ achados, preenchidas }, { achados: [], preenchidas: 1 });
    });
  }
});

describe("o telefone seguido do final de outro", () => {
  for (const valor of [
    "3333-4444/5555",
    "33334444/5555",
    "98765-4321/5555",
    "(11) 3333-4444/5555",
    "1133334444/5555",
  ]) {
    it(`conta como a célula inteira em "${valor}" se o nome da coluna anuncia telefone`, async () => {
      const { achados } = await analisarColuna([valor], "telefone");
      assert.deepEqual(achados, [telefone(1, { celulas: 1 })]);
    });
  }

  it("não é reconhecido sem DDD se a coluna tem outro nome", async () => {
    const { achados, preenchidas } = await analisarColuna(["3333-4444/5555"]);
    assert.deepEqual({ achados, preenchidas }, { achados: [], preenchidas: 1 });
  });

  it("é o mesmo telefone que o escrito sem o outro final", async () => {
    const { achados } = await analisarColuna(["3333-4444/5555", "3333-4444"], "telefone");
    assert.deepEqual(achados, [telefone(1, { celulas: 2 })]);
  });

  for (const valor of ["3333-4444/555", "3333-4444/55555", "3333-4444/5555-6", "1333-4444/5555"]) {
    it(`não é reconhecido em "${valor}", mesmo com o nome`, async () => {
      const { achados, preenchidas } = await analisarColuna([valor], "telefone");
      assert.deepEqual({ achados, preenchidas }, { achados: [], preenchidas: 1 });
    });
  }
});

// ---------------------------------------------------------------------------
// OS POUCOS TELEFONES SEM PONTUAÇÃO
// O cabeçalho é a linha 1: a primeira célula da coluna está na linha 2.
// ---------------------------------------------------------------------------

describe("os poucos telefones sem pontuação", () => {
  const POUCOS = [NAO_INFORMADO, "1133334444", NAO_INFORMADO, "33335555", NAO_INFORMADO];

  it("são achados se o nome da coluna anuncia telefone", async () => {
    const { achados } = await analisarColuna(POUCOS, "telefone");
    assert.deepEqual(achados, [telefone(2, { veredito: "no-meio", celulas: 2, linhas: [3, 5] })]);
  });

  it("não são achados com outro nome", async () => {
    const { achados } = await analisarColuna(POUCOS);
    assert.deepEqual(achados, []);
  });

  it("são achados se são a maioria dos números da coluna, de qualquer tamanho", async () => {
    const { achados } = await analisarColuna([...POUCOS, "12"], "telefone");
    assert.deepEqual(achados, [telefone(2, { veredito: "no-meio", celulas: 2, linhas: [3, 5] })]);
  });

  it("não são achados se são exatamente a metade dos números", async () => {
    const { achados } = await analisarColuna([...POUCOS, "12", "20240000000001"], "telefone");
    assert.deepEqual(achados, []);
  });

  it("não escondem o que tem pontuação", async () => {
    const { achados } = await analisarColuna(
      [...POUCOS, "12", "34", "(11) 3333-6666", NAO_INFORMADO],
      "telefone",
    );
    assert.deepEqual(achados, [telefone(1, { veredito: "no-meio", celulas: 1, linhas: [9] })]);
  });
});

// ---------------------------------------------------------------------------
// O NÚMERO QUE TAMBÉM PODERIA SER UM DOCUMENTO
// ---------------------------------------------------------------------------

describe("o celular que passa no cálculo do CPF", () => {
  const [ambiguo = "", outroAmbiguo = ""] = montarCpfs(2, "119");
  const CELULARES = ["11987654321", "21987654321", "31987654321", "41987654321"];

  /**
   * Escreve o achado esperado de um CPF, com os mesmos campos.
   *
   * @param {number} distintos Quantos.
   * @param {Partial<Achado>} campos Os que não são os de uma coluna sem nada.
   * @returns {Achado} O achado.
   */
  const cpf = (distintos, campos) => ({ ...telefone(distintos, campos), tipo: "cpf" });

  it("é telefone numa coluna de celulares, e não coincidência", async () => {
    const valores = [...CELULARES, ambiguo, outroAmbiguo];
    const { tabelas, distintos, pessoas } = await analisarUm(
      new Blob([`campo;ordem\n${valores.map((valor) => `${valor};1`).join("\n")}\n`]),
    );
    const coluna = tabelas[0]?.colunas[0];
    assert.deepEqual(coluna?.achados, [telefone(6, { celulas: 6 })]);
    assert.equal(coluna.coincidencias, 0);
    assert.deepEqual(distintos.cpf, { total: 0, parcial: false });
    assert.deepEqual(pessoas, {
      base: "telefone",
      total: { total: 6, parcial: false },
      linhasForaDaBase: 0,
    });
  });

  it("é telefone também se é o único de 11 algarismos da coluna", async () => {
    const { achados, coincidencias } = await analisarColuna([
      "1133334444",
      "1133335555",
      "(11) 3333-6666",
      ambiguo,
    ]);
    assert.deepEqual(achados, [telefone(4, { celulas: 4 })]);
    assert.equal(coincidencias, 0);
  });

  it("não impede que um CPF de verdade seja achado entre os telefones", async () => {
    const [outro = ""] = montarCpfs(1);
    const { achados, coincidencias } = await analisarColuna([
      "1133334444",
      "1133335555",
      "(11) 3333-6666",
      ambiguo,
      outro,
    ]);
    assert.deepEqual(achados, [
      cpf(1, { veredito: "no-meio", celulas: 1, linhas: [6] }),
      telefone(4, { celulas: 4 }),
    ]);
    assert.equal(coincidencias, 0);
  });

  it("é CPF numa coluna em que a maioria confere, qualquer que seja o nome", async () => {
    for (const nome of ["campo", "telefone"]) {
      const { achados } = await analisarColuna([...montarCpfs(3, "119"), "11987654321"], nome);
      assert.deepEqual(achados[0], cpf(3, { celulas: 3 }));
    }
  });

  it("é CPF fora de uma coluna do tipo, se a maioria dos de 11 algarismos confere", async () => {
    const { achados, coincidencias } = await analisarColuna(
      [NAO_INFORMADO, NAO_INFORMADO, NAO_INFORMADO, ambiguo, "1133334444"],
      "telefone",
    );
    assert.deepEqual(achados, [
      cpf(1, { veredito: "no-meio", celulas: 1, linhas: [5] }),
      telefone(1, { veredito: "no-meio", celulas: 1, linhas: [6] }),
    ]);
    assert.equal(coincidencias, 0);
  });

  it("entre outros celulares, é telefone se o nome o anuncia e coincidência se não", async () => {
    const valores = [NAO_INFORMADO, NAO_INFORMADO, NAO_INFORMADO, ambiguo, "11987654321"];
    const comNome = await analisarColuna(valores, "telefone");
    const semNome = await analisarColuna(valores);
    assert.deepEqual(comNome.achados, [
      telefone(2, { veredito: "no-meio", celulas: 2, linhas: [5, 6] }),
    ]);
    assert.equal(comNome.coincidencias, 0);
    assert.deepEqual(semNome.achados, []);
    assert.equal(semNome.coincidencias, 1);
  });

  it("é CPF numa coluna que mistura CPFs e telefones, com o nome dos dois", async () => {
    const { achados, coincidencias } = await analisarColuna(
      [...montarCpfs(3).map(pontuarCpf), ambiguo, "1133334444", "11987654321"],
      "CPF ou telefone",
    );
    assert.deepEqual(achados, [
      cpf(4, { celulas: 4 }),
      telefone(2, { veredito: "no-meio", celulas: 2, linhas: [6, 7] }),
    ]);
    assert.equal(coincidencias, 0);
  });

  it("não é outro número depois do código do país", async () => {
    const { achados, coincidencias } = await analisarColuna([`+55 ${ambiguo}`]);
    assert.deepEqual(achados, [telefone(1, { celulas: 1 })]);
    assert.equal(coincidencias, 0);
  });
});

describe("o número curto que também pode ser um documento sem os zeros", () => {
  const curtos = {
    cpf: semZeros(montarCpfs(1, "0113")[0] ?? ""),
    cnpj: semZeros(montarCnpjs(1, "055119")[0] ?? ""),
  };

  for (const { tipo, inteiros } of /** @type {const} */ ([
    { tipo: "cpf", inteiros: montarCpfs(3).map(pontuarCpf) },
    { tipo: "cnpj", inteiros: montarCnpjs(3).map(pontuarCnpj) },
  ])) {
    it(`é ${tipo.toUpperCase()} na coluna dele, mesmo com o nome dos dois`, async () => {
      const { achados } = await analisarColuna(
        [...inteiros, curtos[tipo], "1133334444"],
        "documento ou telefone",
      );
      assert.deepEqual(achados, [
        { ...telefone(4, { celulas: 4, recuperados: 1 }), tipo },
        telefone(1, { veredito: "no-meio", celulas: 1, linhas: [6] }),
      ]);
    });

    it(`é telefone na coluna de telefones, e não ${tipo.toUpperCase()}`, async () => {
      const { achados, coincidencias } = await analisarColuna([curtos[tipo], "1133334444"]);
      assert.deepEqual(achados, [telefone(2, { celulas: 2 })]);
      assert.equal(coincidencias, 0);
    });
  }
});

// ---------------------------------------------------------------------------
// NO MEIO DE UM TEXTO
// ---------------------------------------------------------------------------

describe("o telefone no meio de um texto", () => {
  it("é achado com a quantidade e as linhas, também dois na mesma célula", async () => {
    const { achados } = await analisarColuna([
      "sem pendências",
      "ligar para (11) 98765-4321 ou 11 3333-4444",
      "retornar em maio",
      "recado no +55 11987654321",
    ]);
    assert.deepEqual(achados, [telefone(2, { veredito: "no-meio", emTexto: 3, linhas: [3, 5] })]);
  });

  for (const { caso, valor } of [
    { caso: "sem o DDD", valor: "ligar para 98765-4321" },
    { caso: "sem a pontuação", valor: "ligar para 11987654321" },
    { caso: "só com espaços", valor: "ligar para 11 98765 4321" },
    { caso: "na lista de pontos de um mapa", valor: "LINHA ((55119.87654321 7400000.5" },
    { caso: "com o DDD colado ao número", valor: "Convênio 113333-4444" },
    { caso: "com o DDD colado a um celular", valor: "ligar para 1198765-4321" },
    { caso: "com o DDD colado ao nono dígito", valor: "ligar para 119 8765-4321" },
    { caso: "com o zero e o DDD colados ao número", valor: "ligar para 0113333-4444" },
    { caso: "com o DDD colado, depois do 55 sem o sinal", valor: "ligar para 55 113333-4444" },
  ]) {
    it(`não é achado ${caso}, mesmo com o nome da coluna`, async () => {
      const { achados, preenchidas } = await analisarColuna([valor], "telefone");
      assert.deepEqual({ achados, preenchidas }, { achados: [], preenchidas: 1 });
    });
  }

  for (const { caso, valor } of [
    { caso: "depois de dois-pontos", valor: "tel:(11) 98765-4321" },
    { caso: "entre parênteses", valor: "Ana (11 98765-4321)" },
    { caso: "antes de um ponto final", valor: "ligar para 11 98765-4321." },
    { caso: "antes de uma vírgula", valor: "11 98765-4321, da loja" },
    { caso: "depois de uma vírgula sem espaço", valor: "31,11 98765-4321" },
    { caso: "antes de uma barra", valor: "11 98765-4321/4322" },
    { caso: "depois de outro sem pontuação", valor: "11 98765 4321 / (11) 98765-4321" },
    { caso: "com o DDD entre parênteses e colado", valor: "ligar para (11)98765-4321" },
    { caso: "com um hífen depois do DDD", valor: "ligar para 11-98765-4321" },
    { caso: "com o DDD colado, depois do +55", valor: "ligar para +55 1198765-4321" },
    { caso: "com o DDD colado só ao 55", valor: "ligar para 5511 98765-4321" },
  ]) {
    it(`é achado inteiro ${caso}`, async () => {
      // A segunda célula tem o mesmo número sozinho: um pedaço dele contaria como outro.
      const { achados } = await analisarColuna([valor, "(11) 98765-4321", "sem pendências"]);
      assert.deepEqual(achados, [
        telefone(1, { veredito: "no-meio", celulas: 1, emTexto: 1, linhas: [2, 3] }),
      ]);
    });
  }

  it("tem o DDD colado e é achado só na célula que ele ocupa inteira", async () => {
    const { achados } = await analisarColuna([
      "sem pendências",
      "ligar para 113333-4444",
      "113333-5555",
    ]);
    assert.deepEqual(achados, [telefone(1, { veredito: "no-meio", celulas: 1, linhas: [4] })]);
  });

  it("não esconde o documento que está ao lado", async () => {
    const [primeiro = "", segundo = ""] = montarCpfs(2);
    const { achados } = await analisarColuna([
      "sem pendências",
      `CPF ${pontuarCpf(primeiro)}, tel. (11) 98765-4321`,
      `${segundo} (11) 98765-4321`,
    ]);
    assert.deepEqual(achados, [
      { ...telefone(2, { veredito: "no-meio", emTexto: 2, linhas: [3, 4] }), tipo: "cpf" },
      telefone(1, { veredito: "no-meio", emTexto: 2, linhas: [3, 4] }),
    ]);
  });

  it("não começa nos verificadores de um CPF", async () => {
    const cpf = montarCpfs(500).find((documento) => documento.endsWith("11"));
    assert.ok(cpf, "nenhum dos CPFs termina por um DDD");
    const { achados } = await analisarColuna([`${pontuarCpf(cpf)} 3333-4444`, "sem pendências"]);
    assert.deepEqual(achados, [
      { ...telefone(1, { veredito: "no-meio", emTexto: 1, linhas: [2] }), tipo: "cpf" },
    ]);
  });

  it("não é achado dentro de um e-mail", async () => {
    const { achados } = await analisarColuna(["11-98765-4321@example.com"]);
    assert.deepEqual(achados, [{ ...telefone(1, { celulas: 1 }), tipo: "email" }]);
  });

  it("é achado nas linhas acima dos dados, só com a pontuação", async () => {
    const { tabelas, distintos } = await analisarUm(
      new Blob([
        "Dúvidas: (11) 98765-4321\n1133334444\nordem;cidade;valor;uf\n1;Recife;10;PE\n2;Olinda;20;PE\n",
      ]),
    );
    assert.deepEqual(tabelas[0]?.foraDosDados, [
      telefone(1, { veredito: "no-meio", emTexto: 1, linhas: [1] }),
    ]);
    assert.deepEqual(distintos.telefone, { total: 1, parcial: false });
  });
});
