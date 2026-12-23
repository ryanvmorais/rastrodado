/**
 * @file Testes dos valores de um XLSX: o que sai de cada célula é o que está gravado, com o tipo.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { unicaTabela } from "../ajudas/ler-csv.js";
import { comValores, lerLinhas, lerPartes } from "../ajudas/ler-xlsx.js";
import {
  celulaDaLista,
  celulaDeTexto,
  montarFolha,
  montarTextos,
  partesComAbas,
} from "../ajudas/montar-xlsx.js";

/** @import { Valor } from "../../public/js/motor/planilha/tabela.js" */
/** @import { TabelaJunta } from "../ajudas/juntar-eventos.js" */
/** @import { OpcoesDaLeitura } from "../ajudas/ler-xlsx.js" */
/** @import { Parte } from "../ajudas/montar-xlsx.js" */

const LISTA = "xl/sharedStrings.xml";

// Um número ao lado faz a linha contar como dado. Sozinha, ela poderia ser tomada por cabeçalho, e
// o nome de uma coluna é sempre texto.
const VIZINHA = '<c r="B1"><v>9</v></c>';

/**
 * Lê uma célula de uma linha de dados.
 *
 * @param {string} celula O elemento `c`, em A1.
 * @param {OpcoesDaLeitura} [opcoes] O que foge do comum.
 * @returns {Promise<Valor | undefined>} O valor.
 */
const lerCelula = async (celula, opcoes) => {
  const linhas = `<row r="1">${celula}${VIZINHA}</row>`;
  return unicaTabela(await lerLinhas(linhas, "", {}, opcoes)).todas[0]?.valores[0];
};

/**
 * Lê uma aba que aponta para a lista de textos.
 *
 * @param {string} itens Os elementos `si` da lista.
 * @param {string} linhas Os elementos `row`.
 * @param {OpcoesDaLeitura} [opcoes] O que foge do comum.
 * @returns {Promise<TabelaJunta>} A tabela.
 */
const lerComLista = async (itens, linhas, opcoes) => {
  const abas = [{ nome: "Um", conteudo: montarFolha(linhas) }];
  return unicaTabela(await lerPartes(partesComAbas(abas, montarTextos(itens)), {}, opcoes));
};

describe("os números", () => {
  for (const { gravado, valor } of [
    { gravado: "31", valor: 31 },
    { gravado: "-1.5", valor: -1.5 },
    { gravado: "+2", valor: 2 },
    { gravado: ".5", valor: 0.5 },
    { gravado: "5.", valor: 5 },
    { gravado: "0", valor: 0 },
    { gravado: " 7\n", valor: 7 },
    { gravado: "1e-3", valor: 0.001 },
  ]) {
    it(`são números se a célula é numérica: ${JSON.stringify(gravado)}`, async () => {
      assert.equal(await lerCelula(`<c r="A1"><v>${gravado}</v></c>`), valor);
      assert.equal(await lerCelula(`<c r="A1" t="n"><v>${gravado}</v></c>`), valor);
    });
  }

  for (const { gravado, segundoLeitor } of /** @type {const} */ ([
    { gravado: "12.345-6", segundoLeitor: "igual" },
    { gravado: "x1", segundoLeitor: "igual" },
    { gravado: "1,5", segundoLeitor: "igual" },
    { gravado: ".", segundoLeitor: "igual" },
    // O segundo leitor converte com o `Number`, que aceita estes três.
    { gravado: "0x10", segundoLeitor: "difere" },
    { gravado: "Infinity", segundoLeitor: "difere" },
    { gravado: "1e999", segundoLeitor: "difere" },
  ])) {
    it(`ficam como texto se não se leem como número: ${gravado}`, async () => {
      const celula = `<c r="A1"><v>${gravado}</v></c>`;
      assert.equal(await lerCelula(celula, { segundoLeitor }), gravado);
    });
  }

  // O segundo leitor os arredonda.
  for (const { caso, gravado } of [
    { caso: "um identificador de 20 dígitos", gravado: "12345678901234567890" },
    { caso: "o primeiro que o número não guarda", gravado: "9007199254740993" },
    { caso: "o negativo", gravado: "-12345678901234567890" },
    { caso: "o que o número só escreve em notação científica", gravado: "1234567890123456789012" },
  ]) {
    it(`inteiros ficam como texto se perderiam algarismos: ${caso}`, async () => {
      const celula = `<c r="A1"><v>${gravado}</v></c>`;
      assert.equal(await lerCelula(celula, { segundoLeitor: "difere" }), gravado);
    });
  }

  for (const { caso, gravado, valor } of [
    { caso: "o maior que o número guarda", gravado: "9007199254740991", valor: 9007199254740991 },
    { caso: "o que termina em zeros", gravado: "12345678901234500000", valor: 123456789012345e5 },
    {
      caso: "o que começa por zeros",
      gravado: "+0012345678901234500000",
      valor: 123456789012345e5,
    },
    {
      caso: "o que já veio arredondado",
      gravado: "1.2345678901234567E+19",
      valor: 12345678901234567e3,
    },
  ]) {
    it(`inteiros longos são números se nenhum algarismo se perde: ${caso}`, async () => {
      assert.equal(await lerCelula(`<c r="A1"><v>${gravado}</v></c>`), valor);
    });
  }

  it("de até 15 dígitos em notação científica saem por extenso", async () => {
    const valor = await lerCelula('<c r="A1"><v>1.2345678901E10</v></c>');
    assert.equal(valor, 12_345_678_901);
    assert.equal(String(valor), "12345678901");
    const maior = await lerCelula('<c r="A1"><v>9.99999999999999E+14</v></c>');
    assert.equal(String(maior), "999999999999999");
  });

  it("que perderam o zero à esquerda continuam sem ele, e o texto continua com ele", async () => {
    // Um CPF de exemplo que começa por zero, gravado como número e como texto. Inteiro, ele não
    // pode aparecer no arquivo.
    const semZero = "1234567890";
    const comZero = ["0", semZero].join("");
    const { todas } = unicaTabela(
      await lerLinhas(
        `<row r="1"><c r="A1"><v>${semZero}</v></c>${celulaDeTexto("B1", comZero)}</row>`,
      ),
    );
    assert.deepEqual(todas, [comValores(1, { 1: 1_234_567_890, 2: comZero })]);
  });

  it("de uma data saem como estão gravados, sem conversão", async () => {
    // O estilo é o que faz o programa mostrar 45659 como 02/01/2025.
    assert.equal(await lerCelula('<c r="A1" s="1"><v>45659</v></c>'), 45_659);
    assert.equal(await lerCelula('<c r="A1" s="1"><v>45659.75</v></c>'), 45_659.75);
    // Na variante estrita, o Excel grava a data por extenso, com um tipo só dela. O segundo leitor
    // acrescenta a hora.
    const porExtenso = '<c r="A1" t="d"><v>2025-01-02</v></c>';
    assert.equal(await lerCelula(porExtenso, { segundoLeitor: "difere" }), "2025-01-02");
  });
});

describe("os valores lógicos e os erros", () => {
  for (const { gravado, valor, segundoLeitor } of /** @type {const} */ ([
    { gravado: "1", valor: true, segundoLeitor: "igual" },
    { gravado: "true", valor: true, segundoLeitor: "igual" },
    { gravado: "0", valor: false, segundoLeitor: "igual" },
    { gravado: "false", valor: false, segundoLeitor: "igual" },
    // O segundo leitor entrega falso, e o que está gravado se perde.
    { gravado: "2", valor: "2", segundoLeitor: "difere" },
  ])) {
    it(`são lógicos só nas quatro formas do padrão: ${gravado}`, async () => {
      const celula = `<c r="A1" t="b"><v>${gravado}</v></c>`;
      assert.equal(await lerCelula(celula, { segundoLeitor }), valor);
    });
  }

  it("são erros se a célula é de erro", async () => {
    assert.deepEqual(await lerCelula('<c r="A1" t="e"><v>#DIV/0!</v></c>'), { erro: "#DIV/0!" });
    assert.deepEqual(await lerCelula('<c r="A1" t="e"><v>#N/A</v></c>'), { erro: "#N/A" });
  });
});

describe("os textos escritos na célula", () => {
  it("são texto mesmo só com dígitos", async () => {
    assert.equal(await lerCelula(celulaDeTexto("A1", "00123")), "00123");
    assert.equal(await lerCelula('<c r="A1" t="str"><v>00123</v></c>'), "00123");
    assert.equal(await lerCelula('<c r="A1" t="inlineStr"><v>00123</v></c>'), "00123");
  });

  it("em trechos saem juntos, com os espaços e sem a leitura fonética", async () => {
    const celula =
      '<c r="A1" t="inlineStr"><is><r><rPr><b/></rPr><t xml:space="preserve"> Ana </t></r>\n' +
      "<r><t>Lima</t></r><rPh><t>aná</t></rPh><r><t>!</t></r></is></c>";
    assert.equal(await lerCelula(celula), " Ana Lima!");
  });

  it("não passam de uma célula para a seguinte", async () => {
    const { todas } = unicaTabela(
      await lerLinhas(
        `<row r="1">${celulaDeTexto("A1", "Ana")}<c r="B1"><v>31</v></c>` +
          '<c r="C1" t="inlineStr"><is><t>Lima</t><rPh><t>li</t></rPh></is></c></row>',
      ),
    );
    assert.deepEqual(todas, [comValores(1, { 1: "Ana", 2: 31, 3: "Lima" })]);
  });
});

describe("os textos da lista do arquivo", () => {
  it("são achados pela posição, também o que se repete e o que está fora de ordem", async () => {
    const { todas, fim } = await lerComLista(
      "<si><t>Ana</t></si><si><t>Lima &amp; Filhos</t></si><si><t>00123</t></si>",
      `<row r="1">${celulaDaLista("A1", 2)}${celulaDaLista("B1", 0)}</row>` +
        `<row r="2">${celulaDaLista("A2", 1)}${celulaDaLista("B2", 0)}</row>`,
    );
    assert.deepEqual(todas, [
      comValores(1, { 1: "00123", 2: "Ana" }),
      comValores(2, { 1: "Lima & Filhos", 2: "Ana" }),
    ]);
    assert.equal(fim.completa, true);
    assert.deepEqual(fim.avisos, []);
  });

  it("com formatação em só uma parte saem inteiros, sem a leitura fonética", async () => {
    const { todas } = await lerComLista(
      '<si><r><t>Ana</t></r>\n<r><rPr><b/></rPr><t xml:space="preserve"> Lima</t></r></si>' +
        '<si><t>Beto</t><rPh sb="0" eb="1"><t>be</t></rPh><phoneticPr fontId="1"/></si>' +
        "<si><t>Caio</t></si>",
      `<row r="1">${[0, 1, 2].map((i) => celulaDaLista(`${"ABC"[i]}1`, i)).join("")}</row>`,
    );
    assert.deepEqual(todas, [comValores(1, { 1: "Ana Lima", 2: "Beto", 3: "Caio" })]);
  });

  it("vazios não são valores, e ocupam a posição deles", async () => {
    const { todas, fim } = await lerComLista(
      "<si/><si><t/></si><si><t></t></si><si><t>Ana</t></si>",
      `<row r="1">${[0, 1, 2, 3].map((i) => celulaDaLista(`${"ABCD"[i]}1`, i)).join("")}</row>`,
    );
    assert.deepEqual(todas, [comValores(1, { 4: "Ana" })]);
    assert.deepEqual(fim.avisos, []);
  });

  it("são achados pelas relações, seja qual for o nome da parte", async () => {
    const partes = partesComAbas(
      [{ nome: "Um", conteudo: montarFolha(`<row r="1">${celulaDaLista("A1", 0)}</row>`) }],
      montarTextos("<si><t>Ana</t></si>"),
    ).map(({ nome, conteudo }) => ({
      nome: nome === LISTA ? "xl/outra/lista.xml" : nome,
      conteudo: String(conteudo).replace('"sharedStrings.xml"', '"outra/lista.xml"'),
    }));
    assert.deepEqual(unicaTabela(await lerPartes(partes)).todas, [comValores(1, { 1: "Ana" })]);
  });

  it("de uma célula só com formatação não existem", async () => {
    const { todas, fim } = await lerComLista(
      "<si><t>Ana</t></si>",
      `<row r="1">${celulaDaLista("A1", 0)}<c r="B1" t="s"/><c r="C1" t="s"><v></v></c></row>`,
    );
    assert.deepEqual(todas, [comValores(1, { 1: "Ana" })]);
    assert.deepEqual(fim.avisos, []);
  });
});

describe("o texto que não está na lista", () => {
  const LINHA =
    `<row r="1">${celulaDaLista("A1", 0)}<c r="B1"><v>5</v></c>${celulaDaLista("C1", 1)}` +
    `${celulaDaLista("D1", 7)}</row>`;

  it("deixa a tabela incompleta, com as outras células", async () => {
    const { todas, fim } = await lerComLista("<si><t>Ana</t></si>", LINHA);
    assert.deepEqual(todas, [comValores(1, { 1: "Ana", 2: 5 })]);
    assert.equal(fim.completa, false);
    assert.deepEqual(fim.avisos, [{ codigo: "texto-ausente", aba: 1, quantidade: 2 }]);
  });

  for (const { caso, textos } of [
    { caso: "o arquivo não tem lista", textos: undefined },
    { caso: "a lista não está no arquivo", textos: null },
  ]) {
    it(`é todo ele se ${caso}, e a tabela ainda sai`, async () => {
      const conteudo = montarFolha(`<row r="1">${celulaDaLista("A1", 0)}</row>`);
      const partes = partesComAbas([{ nome: "Um", conteudo }], textos);
      const { todas, fim } = unicaTabela(await lerPartes(partes));
      assert.deepEqual(todas, []);
      assert.equal(fim.completa, false);
      assert.deepEqual(fim.avisos, [{ codigo: "texto-ausente", aba: 1, quantidade: 1 }]);
    });
  }

  for (const { caso, lista } of [
    { caso: "malformada", lista: "<sst><si><t>Ana</t></si><si><t>Beto</t></sst>" },
    { caso: "que acaba sem fechar", lista: "<sst><si><t>Ana</t></si>" },
  ]) {
    it(`é o que vem depois do defeito numa lista ${caso}`, async () => {
      const partes = partesComAbas([{ nome: "Um", conteudo: montarFolha(LINHA) }], lista);
      const { todas, fim } = unicaTabela(await lerPartes(partes));
      assert.deepEqual(todas, [comValores(1, { 1: "Ana", 2: 5 })]);
      assert.equal(fim.completa, false);
      assert.deepEqual(fim.avisos, [
        { codigo: "texto-ausente", aba: 1, quantidade: 2 },
        { codigo: "parte-corrompida", aba: 1 },
      ]);
    });
  }
});

describe("a lista que não confere com o ZIP", () => {
  /**
   * Monta duas abas: uma com um texto da lista e uma só com número.
   *
   * @param {Partial<Parte>} troca O que o ZIP diz da lista.
   * @returns {Parte[]} As partes.
   */
  const comLista = (troca) =>
    partesComAbas(
      [
        { nome: "Um", conteudo: montarFolha(`<row r="1">${celulaDaLista("A1", 0)}</row>`) },
        { nome: "Dois", conteudo: montarFolha('<row r="1"><c r="A1"><v>5</v></c></row>') },
      ],
      montarTextos("<si><t>Ana</t></si>"),
    ).map((parte) => (parte.nome === LISTA ? { ...parte, ...troca } : parte));

  it("deixa incompleta só a tabela que a usa: o texto pode não ser o que foi gravado", async () => {
    const { tabelas } = await lerPartes(comLista({ soma: 1 }));
    assert.deepEqual(
      tabelas.map(({ todas, fim }) => ({ todas, completa: fim.completa, avisos: fim.avisos })),
      [
        {
          todas: [comValores(1, { 1: "Ana" })],
          completa: false,
          avisos: [{ codigo: "parte-corrompida", aba: 1 }],
        },
        { todas: [comValores(1, { 1: 5 })], completa: true, avisos: [] },
      ],
    );
  });

  it("não deixa nenhuma incompleta se confere", async () => {
    const { tabelas } = await lerPartes(comLista({}));
    assert.deepEqual(
      tabelas.map(({ fim }) => fim.completa),
      [true, true],
    );
  });
});

describe("o escape dos caracteres de controle", () => {
  for (const { caso, gravado, valor } of [
    { caso: "um caractere de controle", gravado: "a_x0001_b", valor: "a\x01b" },
    { caso: "letras minúsculas no número", gravado: "a_x000d_b", valor: "a\rb" },
    { caso: "dois seguidos", gravado: "_x000D__x000A_", valor: "\r\n" },
    { caso: "um escape digitado pela pessoa", gravado: "_x005F_x0041_", valor: "_x0041_" },
    { caso: "um emoji em duas metades", gravado: "_xD83D__xDE00_", valor: "\u{1F600}" },
    { caso: "X maiúsculo, que não é escape", gravado: "_X0041_", valor: "_X0041_" },
    { caso: "poucos dígitos, que não é escape", gravado: "_x041_", valor: "_x041_" },
    { caso: "sem o fim, que não é escape", gravado: "_x0041", valor: "_x0041" },
  ]) {
    it(`é desfeito onde quer que o texto esteja: ${caso}`, async () => {
      const { todas } = await lerComLista(
        `<si><t>${gravado}</t></si>`,
        `<row r="1">${celulaDaLista("A1", 0)}${celulaDeTexto("B1", gravado)}` +
          `<c r="C1" t="str"><f>D1</f><v>${gravado}</v></c></row>`,
      );
      assert.deepEqual(todas, [comValores(1, { 1: valor, 2: valor, 3: valor })]);
    });
  }

  it("não se forma entre dois trechos", async () => {
    const { todas } = await lerComLista(
      "<si><r><t>_x00</t></r><r><t>41_</t></r></si>",
      `<row r="1">${celulaDaLista("A1", 0)}</row>`,
      // O segundo leitor junta os trechos antes. O Excel dá o mesmo que este.
      { segundoLeitor: "difere" },
    );
    assert.deepEqual(todas, [comValores(1, { 1: "_x0041_" })]);
  });
});

describe("as fórmulas", () => {
  for (const { caso, celula, valor } of [
    { caso: "número", celula: '<c r="A1"><f>B1+C1</f><v>3</v></c>', valor: 3 },
    { caso: "texto", celula: '<c r="A1" t="str"><f>B1&amp;"x"</f><v>7</v></c>', valor: "7" },
    { caso: "lógico", celula: '<c r="A1" t="b"><f>B1=C1</f><v>1</v></c>', valor: true },
    {
      caso: "erro",
      celula: '<c r="A1" t="e"><f>1/0</f><v>#DIV/0!</v></c>',
      valor: { erro: "#DIV/0!" },
    },
  ]) {
    it(`dão o resultado salvo, com o tipo dele: ${caso}`, async () => {
      const { todas, fim } = unicaTabela(await lerLinhas(`<row r="1">${celula}${VIZINHA}</row>`));
      assert.deepEqual(todas, [comValores(1, { 1: valor, 2: 9 })]);
      assert.deepEqual(fim.avisos, []);
    });
  }

  it("com o texto vazio como resultado são células vazias, sem aviso", async () => {
    const { todas, fim } = unicaTabela(
      await lerLinhas(
        '<row r="1"><c r="A1"><v>1</v></c><c r="B1" t="str"><f>""</f><v/></c>' +
          '<c r="C1" t="str"><f>""</f><v></v></c></row>',
      ),
    );
    assert.deepEqual(todas, [comValores(1, { 1: 1 })]);
    assert.deepEqual(fim.avisos, []);
  });

  for (const { caso, celula } of [
    { caso: "sem o elemento do valor", celula: '<c r="B2"><f>A2*2</f></c>' },
    { caso: "com o valor vazio", celula: '<c r="B2"><f>A2*2</f><v></v></c>' },
    { caso: "de texto, sem o elemento do valor", celula: '<c r="B2" t="str"><f>A2</f></c>' },
    { caso: "copiada de outra célula", celula: '<c r="B2"><f t="shared" si="0"/></c>' },
  ]) {
    it(`sem resultado salvo são células vazias, com aviso: ${caso}`, async () => {
      const { todas, fim } = unicaTabela(
        await lerLinhas(
          `<row r="1"><c r="A1"><v>1</v></c></row>` +
            `<row r="2"><c r="A2"><v>2</v></c>${celula}<c r="C2"><f>A2</f></c><c r="D2"/></row>`,
        ),
      );
      assert.deepEqual(todas, [comValores(1, { 1: 1 }), comValores(2, { 1: 2 })]);
      assert.deepEqual(fim.avisos, [{ codigo: "formula-sem-resultado", aba: 1, quantidade: 2 }]);
      // Nada do que está gravado se perdeu.
      assert.equal(fim.completa, true);
    });
  }

  it("sem resultado e sozinhas na aba ainda dão uma tabela, onde o aviso sai", async () => {
    const leitura = await lerPartes(
      partesComAbas([
        { nome: "Um", conteudo: montarFolha('<row r="1"><c r="A1"><v>1</v></c></row>') },
        { nome: "Resumo", conteudo: montarFolha('<row r="1"><c r="A1"><f>Um!A1</f></c></row>') },
      ]),
    );
    const [, resumo] = leitura.tabelas;
    assert.equal(leitura.tabelas.length, 2);
    assert.equal(resumo?.inicio.nome, "Resumo");
    assert.deepEqual(resumo?.todas, []);
    assert.deepEqual(resumo?.fim.avisos, [
      { codigo: "formula-sem-resultado", aba: 2, quantidade: 1 },
    ]);
  });
});
