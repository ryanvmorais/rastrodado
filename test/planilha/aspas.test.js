/**
 * @file Testes da aspa fora de lugar num CSV: a que nunca fecha, a que encontra outra adiante e a
 * solta no meio de uma célula.
 *
 * O que se guarda aqui: nesses três casos, as linhas seguintes não entram na célula, um aviso diz
 * onde a aspa está, e nenhum texto some. As aspas bem formadas são tema do `csv.test.js`. As
 * planilhas são inventadas.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { lerPlanilha } from "../../public/js/motor/planilha/ler-planilha.js";
import { BlobControlado } from "../ajudas/blob-controlado.js";
import { juntarEventos } from "../ajudas/juntar-eventos.js";
import { ler, lerDosDoisJeitos, linha, unicaTabela } from "../ajudas/ler-csv.js";

/** @import { Aviso } from "../../public/js/motor/planilha/avisos.js" */

/**
 * Escreve o aviso esperado.
 *
 * @param {number[]} linhas As linhas com uma aspa lida como texto.
 * @returns {Aviso} O aviso, com todas elas na lista.
 */
const semPar = (...linhas) => ({
  codigo: "aspa-sem-par",
  aba: 1,
  quantidade: linhas.length,
  linhas,
});

describe("a aspa que abre uma célula e nunca fecha", () => {
  for (const { nome, quebra } of [
    { nome: "LF", quebra: "\n" },
    { nome: "CR LF", quebra: "\r\n" },
    { nome: "CR", quebra: "\r" },
  ]) {
    it(`é texto, e as linhas seguintes saem uma a uma, com ${nome}`, async () => {
      const texto = ["a;b;c", 'x;"Ana;1', "", "y;Beto;2", "z;Caio;3", ""].join(quebra);
      const { todas, fim } = unicaTabela(await lerDosDoisJeitos(texto));
      assert.deepEqual(todas, [
        linha(1, ["a", "b", "c"]),
        linha(2, ["x", '"Ana', "1"]),
        linha(4, ["y", "Beto", "2"]),
        linha(5, ["z", "Caio", "3"]),
      ]);
      assert.deepEqual(fim.avisos, [semPar(2)]);
      assert.equal(fim.completa, true);
    });
  }

  it("é texto também na última linha e no último caractere", async () => {
    const naLinha = unicaTabela(await lerDosDoisJeitos('a;b\nx;"y;z'));
    assert.deepEqual(naLinha.todas, [linha(1, ["a", "b"]), linha(2, ["x", '"y', "z"])]);
    assert.deepEqual(naLinha.fim.avisos, [
      { codigo: "linhas-tortas", aba: 1, quantidade: 1 },
      semPar(2),
    ]);

    const noFim = unicaTabela(await lerDosDoisJeitos('a;b\nx;"'));
    assert.deepEqual(noFim.todas, [linha(1, ["a", "b"]), linha(2, ["x", '"'])]);
    assert.deepEqual(noFim.fim.avisos, [semPar(2)]);
  });

  it("é texto com as que vêm coladas nela", async () => {
    // Relida, a segunda aspa não está mais no começo da célula: não pode abrir outra.
    const { todas, fim } = unicaTabela(await lerDosDoisJeitos('a;b\n"""Ana;1\nBeto;2\n'));
    assert.deepEqual(todas, [
      linha(1, ["a", "b"]),
      linha(2, ['"""Ana', "1"]),
      linha(3, ["Beto", "2"]),
    ]);
    assert.deepEqual(fim.avisos, [semPar(2)]);
  });

  it("não junta a linha dela à seguinte num arquivo que mistura LF e CR", async () => {
    // O CR do fim e o LF relido depois da aspa não são um par.
    const { todas, fim } = unicaTabela(await lerDosDoisJeitos('a;b\nx;"\ny;z\r'));
    assert.deepEqual(todas, [linha(1, ["a", "b"]), linha(2, ["x", '"']), linha(3, ["y", "z"])]);
    assert.deepEqual(fim.avisos, [semPar(2)]);
  });

  it("não esconde o separador", async () => {
    // A aspa segura o arquivo inteiro: sem a volta, haveria uma célula só.
    const { arquivo } = await ler('"nome;idade\nAna;31\nBeto;45\n');
    assert.equal(arquivo?.separador, ";");
  });

  it("devolve as linhas que segurava, mesmo que sejam centenas de milhares", async () => {
    const { todas, fim } = unicaTabela(await ler(`a;b\n"x;y\n${"\n".repeat(200_000)}z;w\n`));
    assert.deepEqual(todas, [
      linha(1, ["a", "b"]),
      linha(2, ['"x', "y"]),
      linha(200_003, ["z", "w"]),
    ]);
    assert.deepEqual(fim.avisos, [semPar(2)]);
  });

  it("não vira texto se foi a leitura que parou: a célula cortada fica de fora", async () => {
    const bytes = new TextEncoder().encode('a;b\nc;d\n"e;f\ng;h\n');
    const blob = new BlobControlado([bytes], new Error("o disco falhou"));
    const { todas, fim } = unicaTabela(await juntarEventos(lerPlanilha(blob)));
    assert.deepEqual(todas, [linha(1, ["a", "b"]), linha(2, ["c", "d"])]);
    assert.equal(fim.ultimaLinha, 2);
    assert.deepEqual(fim.avisos, [{ codigo: "leitura-interrompida", aba: 1 }]);
  });
});

describe("a aspa que só encontra outra numa linha adiante", () => {
  it("não junta as linhas entre as duas, e a outra célula é lida com as aspas dela", async () => {
    const texto = 'a;b\n"Ana;1\nBeto;2\n"Caio; o filho";3\nDuda;4\n';
    const { todas, fim } = unicaTabela(await lerDosDoisJeitos(texto));
    assert.deepEqual(todas, [
      linha(1, ["a", "b"]),
      linha(2, ['"Ana', "1"]),
      linha(3, ["Beto", "2"]),
      linha(4, ["Caio; o filho", "3"]),
      linha(5, ["Duda", "4"]),
    ]);
    assert.deepEqual(fim.avisos, [semPar(2)]);
  });

  it("não perde as linhas de uma célula anterior da mesma linha", async () => {
    const texto = 'a;b;c\n"Rua A\nCasa 2";"Ana;1\nx;"Beto";2\n';
    const { todas, fim } = unicaTabela(await lerDosDoisJeitos(texto));
    assert.deepEqual(todas, [
      linha(1, ["a", "b", "c"]),
      linha(2, ["Rua A\nCasa 2", '"Ana', "1"]),
      linha(4, ["x", "Beto", "2"]),
    ]);
    // A linha da tabela começa na 2; a aspa está na 3.
    assert.deepEqual(fim.avisos, [semPar(3)]);
  });

  it("volta também se já havia uma aspa solta na linha em que abriu", async () => {
    const { todas, fim } = unicaTabela(
      await lerDosDoisJeitos('a;b\n"Ana" Lima;1\n"Beto";2\n"Caio";3\n'),
    );
    assert.deepEqual(todas, [
      linha(1, ["a", "b"]),
      linha(2, ['"Ana" Lima', "1"]),
      linha(3, ["Beto", "2"]),
      linha(4, ["Caio", "3"]),
    ]);
    assert.deepEqual(fim.avisos, [semPar(2)]);
  });

  it("pode se repetir no arquivo, e o aviso traz cada linha", async () => {
    const { todas, fim } = unicaTabela(
      await lerDosDoisJeitos('a;b\n"Ana;1\n"Beto;2\nCaio;3\n"Duda;4\n'),
    );
    assert.deepEqual(todas, [
      linha(1, ["a", "b"]),
      linha(2, ['"Ana', "1"]),
      linha(3, ['"Beto', "2"]),
      linha(4, ["Caio", "3"]),
      linha(5, ['"Duda', "4"]),
    ]);
    assert.deepEqual(fim.avisos, [semPar(2, 3, 5)]);
  });
});

describe("a aspa solta na linha em que a célula abriu", () => {
  it("é texto dentro da célula, com um aviso", async () => {
    const { todas, fim } = unicaTabela(await lerDosDoisJeitos('a;b\n"TV 32" nova";x\ny;z\n'));
    assert.deepEqual(todas, [
      linha(1, ["a", "b"]),
      linha(2, ['TV 32" nova', "x"]),
      linha(3, ["y", "z"]),
    ]);
    assert.deepEqual(fim.avisos, [semPar(2)]);
  });

  for (const { caso, celula, valor } of [
    { caso: "no fim da célula", celula: '"Loja "Um""', valor: 'Loja "Um"' },
    { caso: "no meio dela", celula: '"Loja "Um""Dois""', valor: 'Loja "Um""Dois"' },
    { caso: "três seguidas", celula: '"Loja "Um"""', valor: 'Loja "Um""' },
  ]) {
    it(`mostra que as de dentro não foram duplicadas: ${caso}`, async () => {
      // Lida como dupla, a última aspa não fecharia a célula, e a vizinha entraria nela.
      const { todas, fim } = unicaTabela(await lerDosDoisJeitos(`a;b\n${celula};"x"\ny;z\n`));
      assert.deepEqual(todas, [linha(1, ["a", "b"]), linha(2, [valor, "x"]), linha(3, ["y", "z"])]);
      assert.deepEqual(fim.avisos, [semPar(2)]);
    });
  }

  it("conta uma vez por linha, e não por célula", async () => {
    const { todas, fim } = unicaTabela(
      await lerDosDoisJeitos('a;b\n"TV 32" nova";"LCD 40" usada"\n'),
    );
    assert.deepEqual(todas, [linha(1, ["a", "b"]), linha(2, ['TV 32" nova', 'LCD 40" usada'])]);
    assert.deepEqual(fim.avisos, [semPar(2)]);
  });

  it("não é avisada de novo nas células seguintes, que estão certas", async () => {
    const { fim } = unicaTabela(await lerDosDoisJeitos('a;b\n"TV 32" nova";x\n"y";"z"\n'));
    assert.deepEqual(fim.avisos, [semPar(2)]);
  });
});

describe("a célula de várias linhas", () => {
  it("bem formada não gera aviso, com separador, linha em branco e aspas duplicadas", async () => {
    const celula = 'Rua A; fundos\n\n""Casa"" 2\nperto da ""Praça""';
    const { todas, fim } = unicaTabela(await lerDosDoisJeitos(`a;b\n"${celula}";x\ny;z\n`));
    assert.deepEqual(todas, [
      linha(1, ["a", "b"]),
      linha(2, [celula.replaceAll('""', '"'), "x"]),
      linha(6, ["y", "z"]),
    ]);
    assert.deepEqual(fim.avisos, []);
  });
});

describe("o limite de caracteres da célula", () => {
  const LIMITE = { caracteresPorCelula: 5 };

  for (const { onde, celula, valor } of [
    { onde: "numa linha", celula: '"12345"', valor: "12345" },
    { onde: "em duas linhas", celula: '"12\n45"', valor: "12\n45" },
    { onde: "com uma aspa duplicada, que vale uma", celula: '"1234"""', valor: '1234"' },
  ]) {
    it(`não desfaz a célula que chega a ele: ${onde}`, async () => {
      const { todas, fim } = unicaTabela(await lerDosDoisJeitos(`a;b\n${celula};x\n`, LIMITE));
      assert.deepEqual(todas, [linha(1, ["a", "b"]), linha(2, [valor, "x"])]);
      assert.deepEqual(fim.avisos, []);
    });
  }

  it("vale também para uma sequência de aspas soltas", async () => {
    // Relida como texto, ela começa pela aspa que a abriu, e o que passa do limite é cortado.
    const { todas, fim } = unicaTabela(await lerDosDoisJeitos('a;b\n"1"2"""""";x\n', LIMITE));
    assert.deepEqual(todas, [linha(1, ["a", "b"]), linha(2, ['"1"2"', "x"])]);
    assert.deepEqual(fim.avisos, [{ codigo: "celula-cortada", aba: 1, quantidade: 1 }, semPar(2)]);
  });

  it("desfaz a que passa dele, sem esperar o fim do arquivo", async () => {
    // A aspa da linha 4 fecharia a célula: é o limite que a desfaz.
    const { todas, fim } = unicaTabela(await lerDosDoisJeitos('a;b\n"1;2\n34\n5";6\n', LIMITE));
    assert.deepEqual(todas, [
      linha(1, ["a", "b"]),
      linha(2, ['"1', "2"]),
      linha(3, ["34"]),
      linha(4, ['5"', "6"]),
    ]);
    assert.deepEqual(fim.avisos, [{ codigo: "linhas-tortas", aba: 1, quantidade: 1 }, semPar(2)]);
  });
});

describe("o limite de releitura", () => {
  // Cada aspa perdida só se descobre depois da aspa da linha seguinte: cinco caracteres relidos.
  const PERDIDAS = `a;b\n${'"x;y\n'.repeat(3)}`;
  const DADOS = [linha(1, ["a", "b"]), ...[2, 3, 4].map((numero) => linha(numero, ['"x', "y"]))];

  it("não muda nada enquanto a soma cabe nele", async () => {
    // A aspa da última linha só segura os quatro caracteres que restam.
    const { todas, fim } = unicaTabela(
      await lerDosDoisJeitos(PERDIDAS, { caracteresRelidos: 5 + 5 + 4 }),
    );
    assert.deepEqual(todas, DADOS);
    assert.deepEqual(fim.avisos, [semPar(2, 3, 4)]);
  });

  it("faz de toda aspa um texto dali em diante, sem juntar linhas", async () => {
    const { todas, fim } = unicaTabela(
      await lerDosDoisJeitos(`${PERDIDAS}"z";"""w"""\n`, { caracteresRelidos: 5 + 5 + 4 }),
    );
    assert.deepEqual(todas, [...DADOS, linha(5, ['"z"', '"""w"""'])]);
    assert.deepEqual(fim.avisos, [semPar(2, 3), { codigo: "aspas-ignoradas", aba: 1, linha: 4 }]);
    assert.equal(fim.completa, true);
  });
});

describe("o arquivo só de aspas", () => {
  it("é uma célula: com um número par, metade das de dentro; com um ímpar, todas", async () => {
    const par = unicaTabela(await ler('"'.repeat(1_002)));
    assert.deepEqual(par.todas, [linha(1, ['"'.repeat(500)])]);
    assert.deepEqual(par.fim.avisos, []);
    const impar = unicaTabela(await ler('"'.repeat(1_001)));
    assert.deepEqual(impar.todas, [linha(1, ['"'.repeat(1_001)])]);
    assert.deepEqual(impar.fim.avisos, [semPar(1)]);
  });
});

describe("o aviso das aspas ignoradas", () => {
  it("é o único da linha dele, mesmo que ela tenha também uma aspa solta", async () => {
    const { todas, fim } = unicaTabela(
      await lerDosDoisJeitos('a;b\n"Ana" Lima;1\nBeto;2\n', { caracteresRelidos: 0 }),
    );
    assert.deepEqual(todas, [
      linha(1, ["a", "b"]),
      linha(2, ['"Ana" Lima', "1"]),
      linha(3, ["Beto", "2"]),
    ]);
    assert.deepEqual(fim.avisos, [{ codigo: "aspas-ignoradas", aba: 1, linha: 2 }]);
  });
});

describe("o aviso das aspas sem par", () => {
  it("cita as 100 primeiras linhas e conta todas", async () => {
    const { fim } = unicaTabela(await ler(`a;b\n${'"x;y\n'.repeat(101)}`));
    assert.deepEqual(fim.avisos, [
      {
        codigo: "aspa-sem-par",
        aba: 1,
        quantidade: 101,
        linhas: Array.from({ length: 100 }, (_, i) => i + 2),
      },
    ]);
  });
});

describe("qualquer arranjo de aspas", () => {
  /**
   * Escreve todos os textos de um tamanho.
   *
   * @param {string[]} alfabeto Os caracteres.
   * @param {number} tamanho Quantos em cada texto.
   * @returns {string[]} Os textos.
   */
  const combinar = (alfabeto, tamanho) =>
    tamanho === 0
      ? [""]
      : combinar(alfabeto, tamanho - 1).flatMap((texto) =>
          alfabeto.map((caractere) => texto + caractere),
        );

  it("dá o mesmo resultado em pedaços e não perde nenhuma letra", async () => {
    const textos = combinar(['"', ";", "\n", "x"], 5);
    assert.equal(textos.length, 1_024);
    for (const texto of textos) {
      // Com o separador indicado, ele é o mesmo nas duas leituras.
      const { todas } = unicaTabela(await lerDosDoisJeitos(`sep=;\n${texto}`));
      const saiu = todas.flatMap(({ valores }) => valores).join("");
      const contar = (/** @type {string} */ onde) => onde.split("x").length - 1;
      assert.equal(contar(saiu), contar(texto), JSON.stringify(texto));
    }
  });
});
