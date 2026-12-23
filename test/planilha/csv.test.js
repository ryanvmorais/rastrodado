/**
 * @file Testes da leitura de um CSV, do arquivo aos eventos.
 *
 * Tudo é observado por `lerPlanilha`: as partes internas podem mudar de lugar sem mudar um teste.
 * As planilhas são escritas aqui, com dados inventados. O papel da primeira linha é tema do
 * `cabecalho.test.js`: aqui se confere `todas`, que não depende dele. A aspa fora de lugar é tema
 * do `aspas.test.js`.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inspect } from "node:util";

import { lerPlanilha } from "../../public/js/motor/planilha/ler-planilha.js";
import { BlobControlado } from "../ajudas/blob-controlado.js";
import { juntarEventos } from "../ajudas/juntar-eventos.js";
import { ler, lerDosDoisJeitos, linha, unicaTabela } from "../ajudas/ler-csv.js";

/** @import { Evento } from "../../public/js/motor/planilha/ler-planilha.js" */

// Um texto que não aparece em nenhum código nem mensagem do leitor: se sair num aviso, veio da
// planilha.
const PLANTADO = "Zuleica Plantada";

/**
 * Junta os eventos numa lista.
 *
 * @param {AsyncIterable<Evento>} eventos A leitura.
 * @returns {Promise<Evento[]>} Os eventos, na ordem.
 */
const listar = async (eventos) => {
  const lista = [];
  for await (const evento of eventos) lista.push(evento);
  return lista;
};

describe("os eventos de um CSV", () => {
  it("saem na ordem e com todos os campos", async () => {
    const eventos = await listar(lerPlanilha(new Blob(["nome;idade\nAna;31\n;45\n"])));
    assert.deepEqual(eventos, [
      { tipo: "arquivo", formato: "csv", codificacao: "utf-8", separador: ";" },
      {
        tipo: "tabela",
        aba: 1,
        nome: null,
        oculta: false,
        cabecalho: "achado",
        linhaDoCabecalho: 1,
        colunas: [
          { posicao: 1, nome: "nome", oculta: false },
          { posicao: 2, nome: "idade", oculta: false },
        ],
        anteriores: [],
      },
      {
        tipo: "linhas",
        linhas: [
          { numero: 2, posicoes: [1, 2], valores: ["Ana", "31"] },
          { numero: 3, posicoes: [2], valores: ["45"] },
        ],
      },
      {
        tipo: "fim-da-tabela",
        completa: true,
        totalDeLinhas: 2,
        totalDeColunas: 2,
        ocultasAlemDoCabecalho: [],
        ultimaLinha: 3,
        avisos: [],
      },
      { tipo: "fim", avisos: [] },
    ]);
  });

  it("recusam o arquivo vazio", async () => {
    assert.deepEqual(await listar(lerPlanilha(new Blob([]))), [
      { tipo: "recusa", motivo: "vazio" },
    ]);
  });

  it("trazem uma tabela sem linhas se o arquivo só tem linhas em branco", async () => {
    const { inicio, linhas, fim } = unicaTabela(await ler("\n;;\n\n"));
    assert.deepEqual(inicio.colunas, []);
    assert.deepEqual(linhas, []);
    assert.deepEqual(fim, {
      tipo: "fim-da-tabela",
      completa: true,
      totalDeLinhas: 0,
      totalDeColunas: 0,
      ocultasAlemDoCabecalho: [],
      ultimaLinha: null,
      avisos: [],
    });
  });

  it("deixam de fora o BOM e mantêm o acento dividido entre dois pedaços", async () => {
    const texto = "ação;país\nJosé;Pará\n";
    const comBom = new Blob([Uint8Array.of(0xef, 0xbb, 0xbf), texto]);
    const esperadas = [linha(1, ["ação", "país"]), linha(2, ["José", "Pará"])];
    assert.deepEqual(unicaTabela(await lerDosDoisJeitos(texto)).todas, esperadas);
    assert.deepEqual(unicaTabela(await juntarEventos(lerPlanilha(comBom))).todas, esperadas);
  });
});

describe("os lotes", () => {
  it("têm até 1.000 linhas", async () => {
    const texto = Array.from({ length: 2_001 }, (_, i) => `${i + 1};pessoa\n`).join("");
    const { linhas, lotes, fim } = unicaTabela(await ler(texto));
    assert.deepEqual(lotes, [1_000, 1_000, 1]);
    assert.deepEqual(linhas[2_000], linha(2_001, ["2001", "pessoa"]));
    assert.equal(fim.totalDeLinhas, 2_001);
  });

  it("fecham antes se chegam ao limite de caracteres", async () => {
    // Quatro caracteres por linha: o segundo lote só fecha se a contagem recomeça do zero.
    const texto = "11;bb\n".repeat(5);
    const { lotes } = unicaTabela(await ler(texto, { caracteresPorLote: 8 }));
    assert.deepEqual(lotes, [2, 2, 1]);
  });
});

describe("o separador", () => {
  const CANDIDATOS = [
    { nome: "ponto e vírgula", separador: ";", outros: [",", "\t", "|"] },
    { nome: "vírgula", separador: ",", outros: [";", "\t", "|"] },
    { nome: "tabulação", separador: "\t", outros: [";", ",", "|"] },
    { nome: "barra vertical", separador: "|", outros: [";", ",", "\t"] },
  ];

  for (const { nome, separador, outros } of CANDIDATOS) {
    it(`é ${nome}, mesmo com os outros três dentro das células`, async () => {
      const celulas = [
        ["nome", "obs", "cidade"],
        [`Ana${outros.join("")}Lima`, "x", "Recife"],
        ["Beto", outros.join(" "), "Natal"],
        ["Caio", "y", "Belém"],
      ];
      const texto = celulas.map((linhaDeCelulas) => linhaDeCelulas.join(separador)).join("\n");
      const leitura = await ler(texto);
      assert.equal(leitura.arquivo?.separador, separador);
      assert.deepEqual(
        unicaTabela(leitura).todas,
        celulas.map((linhaDeCelulas, indice) => linha(indice + 1, linhaDeCelulas)),
      );
    });
  }

  it("é o que dá mais colunas, se dois dividem o mesmo número de linhas", async () => {
    // O título deixa a primeira linha fora da conta, e o ponto e vírgula vem antes na preferência.
    const leitura = await ler("Clientes\na;b,c,d\ne;f,g,h\n");
    assert.equal(leitura.arquivo?.separador, ",");
  });

  it("é o que divide mais linhas, mesmo com menos colunas", async () => {
    const leitura = await ler("a,b,c;x\nd,e,f;y\ng;z\n");
    assert.equal(leitura.arquivo?.separador, ";");
  });

  describe("entre a vírgula dos decimais e o ponto e vírgula", () => {
    /**
     * Escreve uma tabela em que a vírgula divide toda linha de dados, e o ponto e vírgula, não.
     *
     * @param {number} certas Quantas linhas têm as três células.
     * @param {number} tortas Quantas perderam uma.
     * @returns {string} O arquivo.
     */
    const comDecimais = (certas, tortas) =>
      "nome;cidade;valor\n" + "Ana;Recife;1,50\n".repeat(certas) + "Ana;1,50\n".repeat(tortas);

    it("é o que já divide a linha dos nomes, com até um quinto das linhas a menos", async () => {
      assert.equal((await ler(comDecimais(7, 3))).arquivo?.separador, ";");
      // Uma linha a menos, e o mais votado vence.
      assert.equal((await ler(comDecimais(6, 4))).arquivo?.separador, ",");
    });

    it("não é a vírgula por causa de um título que também a tem", async () => {
      const leitura = await ler(`Recife, PE\n${comDecimais(5, 0)}`);
      assert.equal(leitura.arquivo?.separador, ";");
    });

    it("não é a vírgula por dar mais colunas, se ela não divide a linha dos nomes", async () => {
      const leitura = await ler("nome;obs\n" + "Ana;a, b, c\n".repeat(5));
      assert.equal(leitura.arquivo?.separador, ";");
    });
  });

  it("não se decide pelas linhas em branco", async () => {
    const leitura = await ler("nome;cidade\n\n\n\nAna;Recife\n");
    assert.equal(leitura.arquivo?.separador, ";");
  });

  it("é achado abaixo de um título de uma célula só", async () => {
    const leitura = await ler("Clientes de 2025\nnome;cidade\n");
    assert.equal(leitura.arquivo?.separador, ";");
  });

  it("se decide só pelas primeiras linhas", async () => {
    const texto = "a;b\n".repeat(2) + "c,d,e\n".repeat(3);
    assert.equal((await ler(texto, { linhasDaAmostra: 2 })).arquivo?.separador, ";");
    // Sem o corte, as três últimas linhas decidiriam.
    assert.equal((await ler(texto)).arquivo?.separador, ",");
  });

  it("não existe numa lista de um valor por linha", async () => {
    const leitura = await ler("Ana\nBeto\n\nLima, Caio\n");
    assert.equal(leitura.arquivo?.separador, null);
    const { inicio, todas } = unicaTabela(leitura);
    assert.equal(inicio.colunas.length, 1);
    assert.deepEqual(todas, [linha(1, ["Ana"]), linha(2, ["Beto"]), linha(4, ["Lima, Caio"])]);
  });

  it("é o indicado por `sep=`, e a indicação fica fora da tabela", async () => {
    // Sem a indicação, a vírgula venceria: divide todas as linhas em mais colunas.
    const { arquivo, ...leitura } = await lerDosDoisJeitos("sep=;\n1,5,0;Ana\n2,5,0;Beto\n");
    assert.equal(arquivo?.separador, ";");
    assert.deepEqual(unicaTabela({ arquivo, ...leitura }).todas, [
      linha(2, ["1,5,0", "Ana"]),
      linha(3, ["2,5,0", "Beto"]),
    ]);
    assert.equal((await ler("1,5,0;Ana\n2,5,0;Beto\n")).arquivo?.separador, ",");
  });

  it("aceita na indicação um caractere que não é dos quatro, e as maiúsculas", async () => {
    const leitura = await ler("SEP=#\r\nAna#Recife\r\n");
    assert.equal(leitura.arquivo?.separador, "#");
    assert.deepEqual(unicaTabela(leitura).todas, [linha(2, ["Ana", "Recife"])]);
  });

  it("não toma por indicação uma linha que só começa como ela", async () => {
    const leitura = await ler("sep=;cidade\nAna;Recife\n");
    assert.deepEqual(unicaTabela(leitura).todas, [
      linha(1, ["sep=", "cidade"]),
      linha(2, ["Ana", "Recife"]),
    ]);
  });
});

describe("as aspas", () => {
  const CASOS = [
    { caso: "com o separador dentro", celula: '"Lima; Ana"', valor: "Lima; Ana" },
    { caso: "com LF dentro", celula: '"Rua A\nCasa 2"', valor: "Rua A\nCasa 2" },
    { caso: "com CR LF dentro", celula: '"Rua A\r\nCasa 2"', valor: "Rua A\r\nCasa 2" },
    { caso: "com aspas duplicadas dentro", celula: '"a ""Nina"" aqui"', valor: 'a "Nina" aqui' },
    { caso: "com aspas duplicadas nas pontas", celula: '"""Nina"""', valor: '"Nina"' },
    { caso: "só com uma aspa duplicada", celula: '""""', valor: '"' },
    { caso: "que não abrem a célula", celula: 'TV 32" nova', valor: 'TV 32" nova' },
  ];

  for (const { caso, celula, valor } of CASOS) {
    it(`mantêm numa célula só o conteúdo original: ${caso}`, async () => {
      // No meio e no fim da linha: o que fecha a célula é o separador num caso e a quebra no outro.
      const leitura = await lerDosDoisJeitos(`a;b;c\nx;${celula};y\nx;y;${celula}\nfim;;z\n`);
      const { todas, fim } = unicaTabela(leitura);
      assert.deepEqual(
        todas.map(({ posicoes, valores }) => ({ posicoes, valores })),
        [
          { posicoes: [1, 2, 3], valores: ["a", "b", "c"] },
          { posicoes: [1, 2, 3], valores: ["x", valor, "y"] },
          { posicoes: [1, 2, 3], valores: ["x", "y", valor] },
          { posicoes: [1, 3], valores: ["fim", "z"] },
        ],
      );
      assert.deepEqual(fim.avisos, []);
    });
  }

  it("vazias são uma célula vazia, que conta na largura", async () => {
    const { todas, fim } = unicaTabela(await lerDosDoisJeitos('a;b\n"";x\ny;""\n""'));
    assert.deepEqual(todas, [linha(1, ["a", "b"]), linha(2, ["", "x"]), linha(3, ["y", ""])]);
    assert.deepEqual(fim.avisos, []);
  });

  it("fecham a última célula de um arquivo sem quebra no fim", async () => {
    const { todas } = unicaTabela(await lerDosDoisJeitos('a;b\nx;"y;z"'));
    assert.deepEqual(todas, [linha(1, ["a", "b"]), linha(2, ["x", "y;z"])]);
  });
});

describe("as linhas", () => {
  for (const { nome, quebra } of [
    { nome: "LF", quebra: "\n" },
    { nome: "CR LF", quebra: "\r\n" },
    { nome: "CR", quebra: "\r" },
  ]) {
    it(`trazem o número do arquivo e não contam as em branco, com ${nome}`, async () => {
      const texto = ["a;b", "", '"c', 'd";e', ";", "f;g", "h;i"].join(quebra);
      const { todas, fim } = unicaTabela(await lerDosDoisJeitos(texto));
      // A célula da linha 3 ocupa duas linhas do texto: a tabela segue na 6.
      assert.deepEqual(todas, [
        linha(1, ["a", "b"]),
        linha(3, [`c${quebra}d`, "e"]),
        linha(6, ["f", "g"]),
        linha(7, ["h", "i"]),
      ]);
      assert.equal(fim.totalDeLinhas, 3);
      assert.equal(fim.ultimaLinha, 7);
      assert.deepEqual(fim.avisos, []);
    });
  }

  it("de largura diferente entram inteiras, com um aviso de quantas são", async () => {
    const leitura = await lerDosDoisJeitos("a;b;c\n1;2;3\n4;5\n6;7;8;9;10\n11;12;13\n");
    const { inicio, todas, fim } = unicaTabela(leitura);
    assert.equal(inicio.colunas.length, 3);
    assert.deepEqual(todas, [
      linha(1, ["a", "b", "c"]),
      linha(2, ["1", "2", "3"]),
      linha(3, ["4", "5"]),
      linha(4, ["6", "7", "8", "9", "10"]),
      linha(5, ["11", "12", "13"]),
    ]);
    assert.equal(fim.totalDeColunas, 5);
    assert.equal(fim.completa, true);
    assert.deepEqual(fim.avisos, [{ codigo: "linhas-tortas", aba: 1, quantidade: 2 }]);
  });
});

describe("a leitura que não chega ao fim", () => {
  /**
   * Transforma cada texto num pedaço de bytes.
   *
   * @param {string[]} textos Os pedaços.
   * @returns {Uint8Array[]} Os bytes de cada um.
   */
  const pedacos = (...textos) => textos.map((texto) => new TextEncoder().encode(texto));

  // O começo do arquivo só define o separador; o que falha vem depois da tabela aberta.
  const AMOSTRA_CURTA = { caracteresDaAmostra: 4 };
  const erroDoSistema = () => new Error(`Não foi possível ler ${PLANTADO}.csv`);

  for (const { momento, reducoes } of [
    { momento: "durante a amostra", reducoes: {} },
    { momento: "depois da amostra", reducoes: AMOSTRA_CURTA },
    { momento: "depois da tabela", reducoes: { ...AMOSTRA_CURTA, linhasDoCabecalho: 1 } },
  ]) {
    it(`devolve as linhas já lidas, marcadas como incompletas: ${momento}`, async () => {
      const blob = new BlobControlado(pedacos("a;b\n", "c;d\ne;", "f\ng;cort"), erroDoSistema());
      const leitura = await juntarEventos(lerPlanilha(blob, reducoes));
      const { todas, fim } = unicaTabela(leitura);
      // A linha cortada fica de fora: "cort" não é o valor do arquivo.
      assert.deepEqual(todas, [linha(1, ["a", "b"]), linha(2, ["c", "d"]), linha(3, ["e", "f"])]);
      assert.equal(fim.completa, false);
      assert.equal(fim.ultimaLinha, 3);
      assert.deepEqual(fim.avisos, [{ codigo: "leitura-interrompida", aba: 1 }]);
      assert.deepEqual(leitura.avisos, []);
    });
  }

  it("é recusada se o sistema não entrega nem uma linha", async () => {
    for (const antes of [[], pedacos("a;b")]) {
      const blob = new BlobControlado(antes, erroDoSistema());
      const leitura = await juntarEventos(lerPlanilha(blob));
      assert.equal(leitura.recusa, "leitura-interrompida");
    }
  });

  it("vira `falha-interna` se o erro é do próprio leitor", async () => {
    // Um pedaço que não é de bytes quebra a decodificação, e o erro do Node cita o valor dele.
    const semTabela = new BlobControlado([PLANTADO]);
    assert.equal((await juntarEventos(lerPlanilha(semTabela))).recusa, "falha-interna");

    const comTabela = new BlobControlado([...pedacos("a;b\n"), PLANTADO]);
    const { todas, fim } = unicaTabela(await juntarEventos(lerPlanilha(comTabela, AMOSTRA_CURTA)));
    assert.deepEqual(todas, [linha(1, ["a", "b"])]);
    assert.equal(fim.completa, false);
    assert.deepEqual(fim.avisos, [{ codigo: "falha-interna", aba: 1 }]);
  });

  it("só pede o próximo pedaço quando o próximo evento é pedido", async () => {
    const blob = new BlobControlado(pedacos("a;b\n", "c;d\n", "e;f\n"));
    const eventos = lerPlanilha(blob, AMOSTRA_CURTA);
    await eventos.next();
    assert.equal(blob.entregues, 1);
    await eventos.return();
  });

  for (const ultimo of /** @type {const} */ (["arquivo", "tabela", "linhas"])) {
    it(`libera o arquivo se quem lê para no evento "${ultimo}"`, async () => {
      const blob = new BlobControlado(pedacos("a;b\n", "c;d\n", "e;f\n", "g;h\n"));
      const reducoes = { ...AMOSTRA_CURTA, linhasDoCabecalho: 1, linhasPorLote: 2 };
      const eventos = lerPlanilha(blob, reducoes);
      let parou = false;
      for await (const { tipo } of eventos) {
        if (tipo !== ultimo) continue;
        parou = true;
        break;
      }
      assert.equal(parou, true);
      assert.equal(blob.cancelado, true);
      assert.ok(blob.entregues < 4, "a leitura seguiu depois de parada");
    });
  }

  it("não cancela o arquivo lido até o fim", async () => {
    const blob = new BlobControlado(pedacos("a;b\n"));
    await juntarEventos(lerPlanilha(blob));
    assert.equal(blob.cancelado, false);
  });
});

describe("os avisos e as recusas", () => {
  /**
   * Escreve tudo o que não é conteúdo da planilha: a tabela e as linhas ficam de fora.
   *
   * @param {Evento[]} eventos A leitura.
   * @returns {string} O texto dos outros eventos, sem corte de profundidade nem de tamanho.
   */
  const semConteudo = (eventos) =>
    inspect(
      eventos.filter(({ tipo }) => tipo !== "tabela" && tipo !== "linhas"),
      { depth: Infinity, maxArrayLength: Infinity, maxStringLength: Infinity },
    );

  const bytes = new TextEncoder().encode(`${PLANTADO};b\n${PLANTADO}\n`);
  const erro = new Error(PLANTADO);
  const nomeado = new File([bytes], `${PLANTADO}.csv`);

  for (const { caso, blob, codigo } of [
    { caso: "linhas tortas", blob: nomeado, codigo: "linhas-tortas" },
    {
      caso: "leitura interrompida",
      blob: new BlobControlado([bytes], erro),
      codigo: "leitura-interrompida",
    },
    { caso: "falha interna", blob: new BlobControlado([bytes, PLANTADO]), codigo: "falha-interna" },
    { caso: "recusa", blob: new BlobControlado([], erro), codigo: "leitura-interrompida" },
    { caso: "recusa interna", blob: new BlobControlado([PLANTADO]), codigo: "falha-interna" },
  ]) {
    it(`não repetem o conteúdo: ${caso}`, async () => {
      const eventos = await listar(lerPlanilha(blob));
      const texto = semConteudo(eventos);
      assert.ok(texto.includes(codigo), "o caso não chegou a produzir o aviso");
      assert.equal(texto.includes(PLANTADO), false);
    });
  }

  it("são a única parte sem o conteúdo: o texto plantado sai nas linhas", async () => {
    const { todas } = unicaTabela(await juntarEventos(lerPlanilha(nomeado)));
    assert.deepEqual(todas, [linha(1, [PLANTADO, "b"]), linha(2, [PLANTADO])]);
  });
});
