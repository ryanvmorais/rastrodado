/**
 * @file Testes dos limites do leitor: o valor de cada um, o que cabe nele e o que passa.
 *
 * Os casos reduzem os limites, para nenhum precisar de um arquivo enorme. O que se descompacta, as
 * partes de estrutura e o XML têm os testes deles no `xlsx.test.js`; a releitura das aspas, no
 * `aspas.test.js`; os diretórios, no `formato.test.js`.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { lerPlanilha } from "../../public/js/motor/planilha/ler-planilha.js";
import { LIMITES } from "../../public/js/motor/planilha/limites.js";
import { juntarEventos } from "../ajudas/juntar-eventos.js";
import { ler, lerDosDoisJeitos, linha, unicaTabela } from "../ajudas/ler-csv.js";
import { comValores, FOLHA, lerLinhas, lerPartes } from "../ajudas/ler-xlsx.js";
import {
  celulaDaLista,
  celulaDeTexto,
  montarFolha,
  montarRelacoes,
  montarTextos,
  montarZip,
  partesComAbas,
  partesDoXlsx,
} from "../ajudas/montar-xlsx.js";

/** @import { Aviso } from "../../public/js/motor/planilha/avisos.js" */
/** @import { Limites } from "../../public/js/motor/planilha/limites.js" */

/**
 * Escreve o aviso esperado de uma leitura que parou num limite.
 *
 * @param {keyof Limites} limite O nome dele.
 * @param {number} [aba=1] A posição da aba.
 * @returns {Aviso} O aviso.
 */
const parouEm = (limite, aba = 1) => ({ codigo: "limite", aba, limite });

/**
 * Escreve o aviso esperado das células cortadas.
 *
 * @param {number} quantidade Quantas são.
 * @param {number} [aba=1] A posição da aba.
 * @returns {Aviso} O aviso.
 */
const cortadas = (quantidade, aba = 1) => ({ codigo: "celula-cortada", aba, quantidade });

describe("os limites de sempre", () => {
  it("são os que a spec define, com os tamanhos de trabalho", () => {
    assert.deepEqual(LIMITES, {
      bytesDescompactados: 2_147_483_648,
      caracteresEntregues: 2_000_000_000,
      bytesDaListaDeTextos: 268_435_456,
      bytesPorParteDeEstrutura: 16_777_216,
      caracteresPorMarcacao: 1_000_000,
      elementosAbertos: 1_000,
      abas: 10_000,
      colunas: 16_384,
      colunasNoTotal: 1_000_000,
      caracteresPorCelula: 1_000_000,
      caracteresPorLinha: 16_000_000,
      caracteresRelidos: 64_000_000,
      bytesPorFatia: 16_384,
      linhasDaAmostra: 300,
      caracteresDaAmostra: 1_000_000,
      linhasDoCabecalho: 30,
      caracteresDoCabecalho: 1_000_000,
      linhasPorLote: 1_000,
      caracteresPorLote: 1_000_000,
      linhasPorAviso: 100,
    });
  });

  it("valem se ninguém os reduz", async () => {
    const naMedida = "x".repeat(1_000_000);
    const { linhas, fim } = unicaTabela(await ler(`a;b\n${naMedida};1\n${naMedida}y;2\n`));
    // Sem `deepEqual`: a mensagem de falha traria as células inteiras.
    assert.equal(linhas.length, 2);
    for (const { valores } of linhas) assert.equal(valores[0] === naMedida, true);
    assert.deepEqual(fim.avisos, [cortadas(1)]);
  });
});

describe("o limite de caracteres por célula, no CSV", () => {
  const LIMITE = { caracteresPorCelula: 5 };

  for (const { onde, texto, esperada } of [
    { onde: "no começo da linha", texto: "123456;x", esperada: ["12345", "x"] },
    { onde: "no fim da linha", texto: "x;123456", esperada: ["x", "12345"] },
    { onde: "muito maior que ele", texto: `x;${"12345".repeat(50)}`, esperada: ["x", "12345"] },
  ]) {
    it(`corta a que passa dele, e a leitura segue: ${onde}`, async () => {
      const { todas, fim } = unicaTabela(await lerDosDoisJeitos(`a;b\n${texto}\nc;d\n`, LIMITE));
      assert.deepEqual(todas, [linha(1, ["a", "b"]), linha(2, esperada), linha(3, ["c", "d"])]);
      assert.equal(fim.completa, false);
      assert.equal(fim.ultimaLinha, 3);
      assert.deepEqual(fim.avisos, [cortadas(1)]);
    });
  }

  it("não corta a que chega a ele", async () => {
    const { todas, fim } = unicaTabela(await lerDosDoisJeitos("a;b\n12345;67890\n", LIMITE));
    assert.deepEqual(todas, [linha(1, ["a", "b"]), linha(2, ["12345", "67890"])]);
    assert.equal(fim.completa, true);
    assert.deepEqual(fim.avisos, []);
  });

  it("conta cada célula cortada, também a última, sem quebra de linha", async () => {
    const { todas, fim } = unicaTabela(
      await lerDosDoisJeitos("a;b\n123456;1234567\nx;1234567", LIMITE),
    );
    assert.deepEqual(todas.slice(1), [linha(2, ["12345", "12345"]), linha(3, ["x", "12345"])]);
    assert.deepEqual(fim.avisos, [cortadas(3)]);
  });

  it("vale para a célula entre aspas que só passa dele na aspa que a fecharia", async () => {
    // A penúltima aspa é texto, e com ela são seis caracteres; não há um seguinte que a desfaça.
    const { todas, fim } = unicaTabela(await lerDosDoisJeitos('a;b\nx;"1"234""', LIMITE));
    assert.deepEqual(todas, [linha(1, ["a", "b"]), linha(2, ["x", '1"234'])]);
    assert.equal(fim.completa, false);
    assert.deepEqual(fim.avisos, [
      cortadas(1),
      { codigo: "aspa-sem-par", aba: 1, quantidade: 1, linhas: [2] },
    ]);
  });
});

describe("o limite de caracteres por célula, no XLSX", () => {
  const LIMITE = { caracteresPorCelula: 5 };
  const OUTRA = '<c r="B1"><v>7</v></c>';

  for (const { caso, celula, valor } of [
    { caso: "o texto na célula", celula: celulaDeTexto("A1", "abcdef"), valor: "abcde" },
    {
      caso: "o texto em trechos de formatação diferente",
      celula:
        '<c r="A1" t="inlineStr"><is><r><t>abc</t></r><r><t>def</t></r><r><t>g</t></r></is></c>',
      valor: "abcde",
    },
    {
      caso: "o resultado de uma fórmula",
      celula: '<c r="A1" t="str"><f>B1</f><v>abcdef</v></c>',
      valor: "abcde",
    },
    // Sem o último algarismo, seria outro número: sai como texto.
    { caso: "o número", celula: '<c r="A1"><v>123456</v></c>', valor: "12345" },
    { caso: "o erro", celula: '<c r="A1" t="e"><v>#VALUE!</v></c>', valor: "#VALU" },
  ]) {
    it(`corta o que passa dele, e a leitura segue: ${caso}`, async () => {
      const seguinte = `<row r="2">${celulaDeTexto("A2", "Ana")}</row>`;
      const { todas, fim } = unicaTabela(
        await lerLinhas(`<row r="1">${celula}${OUTRA}</row>${seguinte}`, "", LIMITE),
      );
      assert.deepEqual(todas, [comValores(1, { 1: valor, 2: 7 }), comValores(2, { 1: "Ana" })]);
      assert.equal(fim.completa, false);
      assert.deepEqual(fim.avisos, [cortadas(1)]);
    });
  }

  it("não corta o que chega a ele", async () => {
    const { todas, fim } = unicaTabela(
      await lerLinhas(
        `<row r="1">${celulaDeTexto("A1", "abcde")}<c r="B1"><v>12345</v></c></row>` +
          `<row r="2">${celulaDeTexto("A2", "fghij")}</row>`,
        "",
        LIMITE,
      ),
    );
    assert.deepEqual(todas, [
      comValores(1, { 1: "abcde", 2: 12345 }),
      comValores(2, { 1: "fghij" }),
    ]);
    assert.equal(fim.completa, true);
    assert.deepEqual(fim.avisos, []);
  });

  it("conta os caracteres como estão no arquivo, com o escape ainda por desfazer", async () => {
    const linhas = (/** @type {string} */ texto) =>
      `<row r="1">${celulaDeTexto("A1", texto)}${OUTRA}</row>`;
    const noLimite = unicaTabela(
      await lerLinhas(linhas("_x000D_"), "", { caracteresPorCelula: 7 }),
    );
    assert.deepEqual(noLimite.todas, [comValores(1, { 1: "\r", 2: 7 })]);
    assert.deepEqual(noLimite.fim.avisos, []);
    const alem = unicaTabela(await lerLinhas(linhas("_x000D_a"), "", { caracteresPorCelula: 7 }));
    assert.deepEqual(alem.todas, [comValores(1, { 1: "\r", 2: 7 })]);
    assert.deepEqual(alem.fim.avisos, [cortadas(1)]);
  });

  it("deixa incompletas só as tabelas que usam o texto cortado da lista", async () => {
    const textos = montarTextos("<si><t>abcde</t></si><si><t>abcdef</t></si><si><t>Ana</t></si>");
    const partes = partesComAbas(
      [
        {
          nome: "Um",
          conteudo: montarFolha(
            `<row r="1">${celulaDaLista("A1", 1)}${OUTRA}${celulaDaLista("C1", 1)}</row>`,
          ),
        },
        {
          nome: "Dois",
          conteudo: montarFolha(
            `<row r="1">${celulaDaLista("A1", 0)}${OUTRA}${celulaDaLista("C1", 2)}</row>`,
          ),
        },
      ],
      textos,
    );
    const { tabelas } = await lerPartes(partes, LIMITE);
    assert.deepEqual(
      tabelas.map(({ todas, fim }) => ({ todas, completa: fim.completa, avisos: fim.avisos })),
      [
        {
          todas: [comValores(1, { 1: "abcde", 2: 7, 3: "abcde" })],
          completa: false,
          avisos: [cortadas(2)],
        },
        { todas: [comValores(1, { 1: "abcde", 2: 7, 3: "Ana" })], completa: true, avisos: [] },
      ],
    );
  });

  it("não demora com um texto longo que é quase um número", async () => {
    const quase = `${"1".repeat(100_000)}x`;
    const linhas = `<row r="1"><c r="A1"><v>${quase}</v></c>${OUTRA}</row>`;
    const bytes = montarZip(partesDoXlsx({ [FOLHA]: montarFolha(linhas) }));
    const comeco = performance.now();
    const { todas } = unicaTabela(await juntarEventos(lerPlanilha(new Blob([bytes]))));
    const demorou = performance.now() - comeco;
    assert.equal(todas[0]?.valores[0] === quase, true);
    // São poucos milissegundos. Com mais de um jeito de dividir os algarismos, passaria de cinco
    // segundos, e com um milhão deles, de dez minutos.
    assert.ok(demorou < 2_000, `demorou ${Math.round(demorou)} ms`);
  });
});

describe("o limite de caracteres por linha", () => {
  const LIMITE = { caracteresPorLinha: 6 };

  it("para a leitura do CSV na linha que passa dele, com as de antes", async () => {
    const { todas, fim } = unicaTabela(
      await lerDosDoisJeitos("a;b\n123;456\n12;3456\n123;4567\nc;d\n", LIMITE),
    );
    assert.deepEqual(todas, [
      linha(1, ["a", "b"]),
      linha(2, ["123", "456"]),
      linha(3, ["12", "3456"]),
    ]);
    assert.equal(fim.completa, false);
    assert.equal(fim.ultimaLinha, 3);
    assert.deepEqual(fim.avisos, [parouEm("caracteresPorLinha")]);
  });

  it("para também na última linha do CSV, sem quebra no fim", async () => {
    const { todas, fim } = unicaTabela(await lerDosDoisJeitos("a;b\n123;4567", LIMITE));
    assert.deepEqual(todas, [linha(1, ["a", "b"])]);
    assert.deepEqual(fim.avisos, [parouEm("caracteresPorLinha")]);
  });

  it("para a leitura do XLSX na linha que passa dele, com as de antes", async () => {
    const escrever = (
      /** @type {number} */ numero,
      /** @type {string} */ um,
      /** @type {string} */ dois,
    ) =>
      `<row r="${numero}">${celulaDeTexto(`A${numero}`, um)}${celulaDeTexto(`B${numero}`, dois)}</row>`;
    const { todas, fim } = unicaTabela(
      await lerLinhas(
        escrever(1, "abc", "def") + escrever(2, "gh", "ijkl") + escrever(3, "abc", "defg"),
        "",
        LIMITE,
      ),
    );
    assert.deepEqual(todas, [
      comValores(1, { 1: "abc", 2: "def" }),
      comValores(2, { 1: "gh", 2: "ijkl" }),
    ]);
    assert.equal(fim.completa, false);
    assert.equal(fim.ultimaLinha, 2);
    assert.deepEqual(fim.avisos, [parouEm("caracteresPorLinha")]);
  });

  it("conta o texto de um erro, que num arquivo estragado pode ser longo", async () => {
    const linhas =
      `<row r="1">${celulaDeTexto("A1", "Ana")}</row>` +
      '<row r="2"><c r="A2" t="e"><v>#VALUE!</v></c></row>';
    const { todas, fim } = unicaTabela(await lerLinhas(linhas, "", LIMITE));
    assert.deepEqual(todas, [comValores(1, { 1: "Ana" })]);
    assert.deepEqual(fim.avisos, [parouEm("caracteresPorLinha")]);
  });

  it("conta a célula cortada pelo que saiu dela", async () => {
    const { todas, fim } = unicaTabela(
      await lerDosDoisJeitos("a;b\n123456;123456\n", { ...LIMITE, caracteresPorCelula: 3 }),
    );
    assert.deepEqual(todas, [linha(1, ["a", "b"]), linha(2, ["123", "123"])]);
    assert.deepEqual(fim.avisos, [cortadas(2)]);
  });
});

describe("o limite de colunas do CSV", () => {
  const LIMITE = { colunas: 3 };

  it("não muda nada na linha que chega a ele", async () => {
    const { todas, fim } = unicaTabela(await lerDosDoisJeitos("a;b;c\n1;2;3\n", LIMITE));
    assert.deepEqual(todas, [linha(1, ["a", "b", "c"]), linha(2, ["1", "2", "3"])]);
    assert.equal(fim.completa, true);
  });

  for (const { caso, texto } of [
    { caso: "preenchida", texto: "4;5;6;7" },
    { caso: "só de células vazias", texto: ";;;" },
  ]) {
    it(`para a leitura na linha que passa dele, com as de antes: ${caso}`, async () => {
      const { todas, fim } = unicaTabela(
        await lerDosDoisJeitos(`a;b;c\n1;2;3\n${texto}\n8;9;10\n`, LIMITE),
      );
      assert.deepEqual(todas, [linha(1, ["a", "b", "c"]), linha(2, ["1", "2", "3"])]);
      assert.equal(fim.completa, false);
      assert.equal(fim.ultimaLinha, 2);
      assert.deepEqual(fim.avisos, [parouEm("colunas")]);
    });
  }

  it("recusa o arquivo se já a primeira linha passa dele", async () => {
    const leitura = await lerDosDoisJeitos("a;b;c;d\n1;2;3;4\n", LIMITE);
    assert.equal(leitura.arquivo?.separador, ";");
    assert.equal(leitura.recusa, "limite");
  });

  it("não muda o separador, mesmo que outro caiba nele em todas as linhas", async () => {
    // A vírgula também divide todas. Se a segunda linha parasse a procura, ela venceria.
    const seguintes = "4,x;5;6\n".repeat(4);
    const leitura = await lerDosDoisJeitos(`a,x;b;c\n1,x;2;3;4\n${seguintes}`, LIMITE);
    assert.equal(leitura.arquivo?.separador, ";");
    const { todas, fim } = unicaTabela(leitura);
    assert.deepEqual(todas, [linha(1, ["a,x", "b", "c"])]);
    assert.deepEqual(fim.avisos, [parouEm("colunas")]);
  });
});

describe("o limite do texto entregue por XLSX", () => {
  // Um texto só, de dez caracteres, que muitas células apontam: o arquivo é pequeno.
  const TEXTOS = montarTextos("<si><t>abcdefghij</t></si>");
  const repetir = (/** @type {number} */ quantas) =>
    montarFolha(
      Array.from(
        { length: quantas },
        (_, i) => `<row r="${i + 1}">${celulaDaLista(`A${i + 1}`, 0)}</row>`,
      ).join(""),
    );
  const NUMEROS = montarFolha('<row r="1"><c r="A1"><v>1234567</v></c></row>');

  it("para a leitura na célula que passa dele, com as linhas de antes", async () => {
    const partes = partesComAbas([{ nome: "Um", conteudo: repetir(5) }], TEXTOS);
    const inteira = unicaTabela(await lerPartes(partes, { caracteresEntregues: 50 }));
    assert.equal(inteira.fim.completa, true);
    assert.equal(inteira.todas.length, 5);

    const { todas, fim } = unicaTabela(await lerPartes(partes, { caracteresEntregues: 49 }));
    assert.equal(todas.length, 4);
    assert.equal(fim.completa, false);
    assert.equal(fim.ultimaLinha, 4);
    assert.deepEqual(fim.avisos, [parouEm("caracteresEntregues")]);
  });

  it("vale para a soma das abas, e a que só tem números ainda é lida", async () => {
    const partes = partesComAbas(
      [
        { nome: "Um", conteudo: repetir(3) },
        { nome: "Dois", conteudo: repetir(3) },
        { nome: "Três", conteudo: repetir(1) },
        { nome: "Quatro", conteudo: NUMEROS },
      ],
      TEXTOS,
    );
    const { tabelas, avisos } = await lerPartes(partes, { caracteresEntregues: 50 });
    assert.deepEqual(
      tabelas.map(({ inicio, todas, fim }) => [inicio.aba, todas.length, fim.avisos]),
      [
        [1, 3, []],
        [2, 2, [parouEm("caracteresEntregues", 2)]],
        [4, 1, []],
      ],
    );
    assert.deepEqual(avisos, [{ codigo: "aba-nao-lida", aba: 3, motivo: "limite" }]);
  });
});

describe("o limite de abas do XLSX", () => {
  const TRES = partesComAbas(
    ["Um", "Dois", "Três"].map((nome) => ({
      nome,
      conteudo: montarFolha(`<row r="1">${celulaDeTexto("A1", nome)}</row>`),
    })),
  );

  it("não muda nada no arquivo que chega a ele", async () => {
    const { tabelas, avisos } = await lerPartes(TRES, { abas: 3 });
    assert.deepEqual(
      tabelas.map(({ inicio, todas }) => [inicio.nome, todas]),
      ["Um", "Dois", "Três"].map((nome) => [nome, [comValores(1, { 1: nome })]]),
    );
    assert.deepEqual(avisos, []);
  });

  it("recusa o que passa dele, sem ler nenhuma", async () => {
    const { tabelas, recusa } = await lerPartes(TRES, { abas: 2 });
    assert.deepEqual([tabelas, recusa], [[], "limite"]);
  });
});

describe("o limite de colunas do XLSX, na soma das abas", () => {
  const numero = (/** @type {string} */ endereco) => `<c r="${endereco}"><v>7</v></c>`;
  const DE_TRES =
    `<row r="1">${numero("A1")}${numero("C1")}</row>` +
    `<row r="2">${numero("B2")}${numero("C2")}</row>`;
  const montar = (/** @type {string[]} */ ...abas) =>
    partesComAbas(abas.map((linhas, i) => ({ nome: `${i}`, conteudo: montarFolha(linhas) })));

  it("conta cada coluna uma vez, e não muda nada no arquivo que chega a ele", async () => {
    const { tabelas, avisos } = await lerPartes(montar(DE_TRES, DE_TRES), { colunasNoTotal: 6 });
    assert.deepEqual(
      tabelas.map(({ todas, fim }) => [todas.length, fim.totalDeColunas, fim.avisos]),
      [
        [2, 3, []],
        [2, 3, []],
      ],
    );
    assert.deepEqual(avisos, []);
  });

  it("para a leitura na linha que passa dele, com as de antes", async () => {
    const estreita = `<row r="1">${numero("A1")}</row><row r="2">${numero("C2")}</row>`;
    const { tabelas } = await lerPartes(montar(DE_TRES, estreita), { colunasNoTotal: 5 });
    assert.deepEqual(
      tabelas.map(({ todas, fim }) => [todas.length, fim.completa, fim.avisos]),
      [
        [2, true, []],
        [1, false, [parouEm("colunasNoTotal", 2)]],
      ],
    );
  });

  it("não lê a aba que não cabe, e lê a seguinte que ainda cabe", async () => {
    const deDuas = `<row r="1">${numero("B1")}</row>`;
    const partes = montar(DE_TRES, `<row r="1">${numero("C1")}</row>`, deDuas);
    const { tabelas, avisos } = await lerPartes(partes, { colunasNoTotal: 5 });
    assert.deepEqual(
      tabelas.map(({ inicio, fim }) => [inicio.aba, fim.completa]),
      [
        [1, true],
        [3, true],
      ],
    );
    assert.deepEqual(avisos, [{ codigo: "aba-nao-lida", aba: 2, motivo: "limite" }]);
  });
});

describe("o custo da estrutura de um XLSX", () => {
  /**
   * Lê um arquivo e mede quanto demorou.
   *
   * @param {import("../ajudas/montar-xlsx.js").Parte[]} partes As partes.
   * @returns {Promise<{ leitura: import("../ajudas/juntar-eventos.js").Leitura, demorou: number }>}
   *   O resultado e os milissegundos.
   */
  const medir = async (partes) => {
    const blob = new Blob([montarZip(partes)]);
    const comeco = performance.now();
    const leitura = await juntarEventos(lerPlanilha(blob));
    return { leitura, demorou: performance.now() - comeco };
  };

  it("não se multiplica com muitas abas e muitas relações", async () => {
    const relacoes = Array.from({ length: 100_000 }, (_, i) => ({
      id: `y${i}`,
      tipo: "x",
      alvo: "",
    }));
    const partes = partesComAbas([{ nome: "Um", conteudo: montarFolha("") }]).map((parte) => {
      if (parte.nome === "xl/_rels/workbook.xml.rels") {
        return { ...parte, conteudo: montarRelacoes(relacoes) };
      }
      if (parte.nome !== "xl/workbook.xml") return parte;
      return {
        ...parte,
        conteudo: `${parte.conteudo}`.replace(/<sheet .*?\/>/, '<sheet name="a"/>'.repeat(10_000)),
      };
    });
    const { leitura, demorou } = await medir(partes);
    assert.equal(leitura.recusa, "corrompido");
    // Leva décimos de segundo. Com cada aba procurada na lista inteira, passaria de cinco segundos.
    assert.ok(demorou < 2_000, `demorou ${Math.round(demorou)} ms`);
  });

  it("não se multiplica com muitos atributos na mesma marcação", async () => {
    const atributos = 'a="" '.repeat(198_000);
    const linhas = Array.from(
      { length: 5 },
      (_, i) => `<row r="${i + 1}"><c r="A${i + 1}" ${atributos}><v>${i}</v></c></row>`,
    );
    const { leitura, demorou } = await medir(
      partesDoXlsx({ [FOLHA]: montarFolha(linhas.join("")) }),
    );
    const { todas } = unicaTabela(leitura);
    assert.deepEqual(
      todas.map(({ valores }) => valores),
      [[0], [1], [2], [3], [4]],
    );
    // Leva décimos de segundo. Com o fim procurado de novo em cada atributo, passaria de dez.
    assert.ok(demorou < 2_000, `demorou ${Math.round(demorou)} ms`);
  });
});

describe("o limite da lista de textos", () => {
  const TEXTOS = montarTextos("<si><t>Ana</t></si><si><t>Beto</t></si>");
  const TAMANHO = Buffer.byteLength(TEXTOS);
  const PARTES = partesComAbas(
    [
      {
        nome: "Um",
        conteudo: montarFolha(
          `<row r="1">${celulaDaLista("A1", 0)}${celulaDaLista("B1", 1)}<c r="C1"><v>5</v></c></row>`,
        ),
      },
      {
        nome: "Dois",
        conteudo: montarFolha(`<row r="1">${celulaDeTexto("A1", "Caio")}</row>`),
      },
    ],
    TEXTOS,
  );
  const INTACTA = { todas: [comValores(1, { 1: "Caio" })], avisos: [] };

  for (const { caso, bytesDaListaDeTextos, celulas, avisos } of [
    {
      caso: "não muda nada se ela cabe nele",
      bytesDaListaDeTextos: TAMANHO,
      celulas: { 1: "Ana", 2: "Beto", 3: 5 },
      avisos: [],
    },
    {
      caso: "deixa incompleta a tabela que a usa, mesmo que só falte o fim da parte",
      bytesDaListaDeTextos: TAMANHO - 1,
      celulas: { 1: "Ana", 2: "Beto", 3: 5 },
      avisos: [parouEm("bytesDaListaDeTextos")],
    },
    {
      caso: "avisa também de quantas células ficaram sem o texto",
      bytesDaListaDeTextos: TAMANHO - "</t></si></sst>".length,
      celulas: { 1: "Ana", 3: 5 },
      avisos: [{ codigo: "texto-ausente", aba: 1, quantidade: 1 }, parouEm("bytesDaListaDeTextos")],
    },
  ]) {
    it(caso, async () => {
      const { tabelas } = await lerPartes(PARTES, { bytesDaListaDeTextos });
      assert.deepEqual(
        tabelas.map(({ todas, fim }) => ({ todas, avisos: fim.avisos })),
        [{ todas: [comValores(1, celulas)], avisos }, INTACTA],
      );
      assert.deepEqual(
        tabelas.map(({ fim }) => fim.completa),
        [avisos.length === 0, true],
      );
    });
  }
});
