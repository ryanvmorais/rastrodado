/**
 * @file Testes das contagens parciais: a tabela em que faltou algo, a aba que não pôde ser lida, a
 * leitura que para só na segunda vez e o limite de valores guardados.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { VALORES_GUARDADOS } from "../../public/js/motor/analise/limites.js";
import { lerPlanilha } from "../../public/js/motor/planilha/ler-planilha.js";
import { ArquivoAosPoucos, ArquivoQueMuda } from "../ajudas/blob-controlado.js";
import { analisarUm, juntarAnalise } from "../ajudas/juntar-analise.js";
import { juntarEventos } from "../ajudas/juntar-eventos.js";
import { montarCpfs } from "../ajudas/montar-documentos.js";
import { celulaDeTexto, montarFolha, montarZip, partesComAbas } from "../ajudas/montar-xlsx.js";

/** @import { ItemPlanilha } from "../../public/js/motor/analise/analisar-planilhas.js" */

const LIMITE_DE_DISTINTOS = { codigo: "limite-de-distintos" };
const ANA = "ana@example.com";

/**
 * Escreve uma contagem a que não falta nada.
 *
 * @param {number} total Quantos.
 * @returns {{ total: number, parcial: boolean }} A contagem.
 */
const exato = (total) => ({ total, parcial: false });

/**
 * Escreve uma contagem que pode ter mais.
 *
 * @param {number} total Quantos, pelo menos.
 * @returns {{ total: number, parcial: boolean }} A contagem.
 */
const peloMenos = (total) => ({ total, parcial: true });

/**
 * Monta um CSV de uma coluna.
 *
 * @param {string[]} valores As células, sem a do cabeçalho.
 * @returns {Blob} O arquivo.
 */
const montarCsv = (valores) => new Blob([`documento\n${valores.join("\n")}\n`]);

/**
 * Monta uma aba com uma coluna.
 *
 * @param {string[]} valores As células, sem a do cabeçalho.
 * @param {string} [nome="documento"] O nome dela.
 * @returns {string} O XML da aba.
 */
const montarAba = (valores, nome = "documento") =>
  montarFolha(
    [nome, ...valores]
      .map((valor, i) => `<row r="${i + 1}">${celulaDeTexto(`A${i + 1}`, valor)}</row>`)
      .join(""),
  );

/**
 * Monta um XLSX de abas com uma coluna de documentos.
 *
 * @param {string[][]} abas As células de cada aba.
 * @returns {Blob} O arquivo.
 */
const montarXlsx = (abas) =>
  new Blob([
    montarZip(
      partesComAbas(
        abas.map((valores, i) => ({ nome: `Aba ${i + 1}`, conteudo: montarAba(valores) })),
      ),
    ),
  ]);

/**
 * Reduz o resultado às contagens de cada coluna, por aba.
 *
 * @param {ItemPlanilha} item O resultado.
 * @returns {unknown[][]} Os distintos de cada achado.
 */
const contagensPorAba = ({ tabelas }) =>
  tabelas.map(({ colunas }) =>
    colunas.flatMap(({ achados }) => achados.map(({ distintos }) => distintos)),
  );

// ---------------------------------------------------------------------------
// A LEITURA INCOMPLETA
// ---------------------------------------------------------------------------

describe("uma tabela em que faltou algo", () => {
  it("torna parciais as contagens dela, do arquivo e do conjunto, não as das outras", async () => {
    const [a = "", b = "", c = ""] = montarCpfs(3);
    const conteudo = (/** @type {string[]} */ valores) => montarAba(valores);
    const comCorte = new Blob([
      montarZip(
        partesComAbas([
          { nome: "Cortada", conteudo: conteudo([a, `${b} ${"x".repeat(40)}`]) },
          { nome: "Inteira", conteudo: conteudo([c]) },
        ]),
      ),
    ]);
    const { itens, conjunto } = await juntarAnalise([comCorte, montarCsv([a])], {
      caracteresPorCelula: 30,
    });
    const [cortado, inteiro] = itens;
    assert.ok(cortado?.tipo === "planilha" && inteiro?.tipo === "planilha");
    assert.deepEqual(
      cortado.tabelas.map(({ completa }) => completa),
      [false, true],
    );
    assert.deepEqual(contagensPorAba(cortado), [[peloMenos(2)], [exato(1)]]);
    assert.deepEqual(cortado.distintos, {
      cpf: peloMenos(3),
      cnpj: peloMenos(0),
      email: peloMenos(0),
      telefone: peloMenos(0),
    });
    assert.deepEqual(cortado.pessoas.total, peloMenos(3));
    assert.deepEqual(inteiro.pessoas.total, exato(1));
    assert.deepEqual(conjunto.pessoas.total, peloMenos(3));
    assert.equal(conjunto.recusados, 0);
    // O motivo está no aviso da tabela: não houve limite nenhum.
    assert.deepEqual([cortado.avisos, conjunto.avisos], [[], []]);
  });

  it("torna parcial também o que está acima dos dados", async () => {
    const [cpf = ""] = montarCpfs(1);
    const texto = `Responsável: ${ANA}\nordem;documento;nota\n1;${cpf};${"x".repeat(40)}\n2;;y\n`;
    const [cortada, inteira] = await Promise.all(
      [30, 100].map((caracteresPorCelula) =>
        analisarUm(new Blob([texto]), { caracteresPorCelula }),
      ),
    );
    assert.deepEqual(inteira?.tabelas[0]?.foraDosDados[0]?.distintos, exato(1));
    assert.deepEqual(cortada?.tabelas[0]?.foraDosDados[0]?.distintos, peloMenos(1));
  });

  it("torna parcial o zero de um arquivo em que nada foi achado", async () => {
    const arquivo = new Blob([`idade;nota\n31;${"x".repeat(40)}\n`]);
    const { distintos, pessoas } = await analisarUm(arquivo, { caracteresPorCelula: 30 });
    assert.deepEqual(distintos.cpf, peloMenos(0));
    assert.deepEqual(pessoas, { base: null, total: null, linhasForaDaBase: 0 });
  });
});

describe("uma aba que não foi lida", () => {
  const [cpf = ""] = montarCpfs(1);

  it("torna parcial o arquivo se ela falhou, mesmo sem virar uma tabela", async () => {
    const partes = partesComAbas([
      { nome: "Lida", conteudo: montarAba([cpf]) },
      { nome: "Perdida", conteudo: montarAba([cpf]) },
    ]).filter(({ nome }) => nome !== "xl/worksheets/sheet2.xml");
    const item = await analisarUm(new Blob([montarZip(partes)]));
    assert.deepEqual(item.avisos, [{ codigo: "aba-nao-lida", aba: 2, motivo: "parte-corrompida" }]);
    assert.deepEqual(contagensPorAba(item), [[exato(1)]]);
    assert.deepEqual(item.pessoas.total, peloMenos(1));
  });

  for (const { tipo, motivo } of [
    { tipo: "chartsheet", motivo: "grafico" },
    { tipo: "dialogsheet", motivo: "dialogo" },
    { tipo: "xlMacrosheet", motivo: "macro" },
  ]) {
    it(`não torna parcial o arquivo se ela não guarda dados: ${motivo}`, async () => {
      const item = await analisarUm(
        new Blob([
          montarZip(
            partesComAbas([
              { nome: "Lida", conteudo: montarAba([cpf]) },
              { nome: "Outra", conteudo: `<${tipo}/>`, tipo },
            ]),
          ),
        ]),
      );
      assert.deepEqual(item.avisos, [{ codigo: "aba-nao-lida", aba: 2, motivo }]);
      assert.deepEqual(item.pessoas.total, exato(1));
    });
  }

  it("não se confunde com a cópia de dados, que tem aviso e não torna parcial o arquivo", async () => {
    const partes = partesComAbas([{ nome: "Lida", conteudo: montarAba([cpf]) }], undefined, [
      { tipo: "externalLink", alvo: "externalLinks/externalLink1.xml" },
    ]);
    const item = await analisarUm(new Blob([montarZip(partes)]));
    assert.deepEqual(item.avisos, [{ codigo: "copia-de-dados", origens: ["outra-planilha"] }]);
    assert.deepEqual(item.pessoas.total, exato(1));
  });
});

// ---------------------------------------------------------------------------
// A SEGUNDA LEITURA
// ---------------------------------------------------------------------------

/**
 * Monta um arquivo que é lido inteiro na primeira vez e, na segunda, deixa de entregar os bytes a
 * partir de um ponto.
 *
 * @param {Uint8Array<ArrayBuffer>} bytes O conteúdo.
 * @param {number} falhaEm O primeiro byte que falta.
 * @param {number} porPedaco Os bytes de cada pedaço da segunda leitura.
 * @returns {Promise<Blob>} O arquivo.
 */
const montarInterrompido = async (bytes, falhaEm, porPedaco) => {
  const contado = new ArquivoQueMuda(new Blob([bytes]));
  await juntarEventos(lerPlanilha(contado));
  return new ArquivoQueMuda(
    new Blob([bytes]),
    new ArquivoAosPoucos(bytes, { porPedaco, falhaEm }),
    contado.pedidos,
  );
};

describe("uma falha só na segunda leitura", () => {
  it("deixa incompleta a tabela em que ela parou, com o aviso e o que já foi contado", async () => {
    const cpfs = montarCpfs(50);
    const bytes = new TextEncoder().encode(`documento\n${cpfs.join("\n")}\n`);
    // Depois do cabeçalho e de 40 linhas inteiras: as que faltam são as 10 últimas.
    const falhaEm = "documento\n".length + 40 * 12;
    const { itens, conjunto } = await juntarAnalise([await montarInterrompido(bytes, falhaEm, 1)]);
    const [item] = itens;
    assert.ok(item?.tipo === "planilha");
    const [tabela] = item.tabelas;
    assert.equal(tabela?.completa, false);
    assert.deepEqual(tabela?.avisos, [{ codigo: "leitura-interrompida", aba: 1 }]);
    // As células são da primeira leitura, e os distintos, da segunda.
    assert.equal(tabela?.colunas[0]?.achados[0]?.celulas, 50);
    assert.deepEqual(contagensPorAba(item), [[peloMenos(40)]]);
    assert.deepEqual(item.pessoas.total, peloMenos(40));
    assert.deepEqual(conjunto.pessoas.total, peloMenos(40));
  });

  it("acrescenta o aviso de uma aba, mesmo que outra já tenha um do mesmo código", async () => {
    const [a = "", b = ""] = montarCpfs(2);
    const partes = partesComAbas([
      { nome: "Falha depois", conteudo: montarAba([a]) },
      { nome: "Lida", conteudo: montarAba([b]) },
      { nome: "Perdida", conteudo: montarAba([b]) },
    ]).filter(({ nome }) => nome !== "xl/worksheets/sheet3.xml");
    const ehAQueFalha = (/** @type {{ nome: string }} */ { nome }) =>
      nome === "xl/worksheets/sheet1.xml";
    // No fim do arquivo, a aba que falha não leva outra parte junto.
    const bytes = Uint8Array.from(
      montarZip([...partes.filter((parte) => !ehAQueFalha(parte)), ...partes.filter(ehAQueFalha)]),
    );
    const falhaEm = Buffer.from(bytes).indexOf("xl/worksheets/sheet1.xml");
    const item = await analisarUm(await montarInterrompido(bytes, falhaEm, bytes.length));
    assert.deepEqual(item.avisos, [
      { codigo: "aba-nao-lida", aba: 3, motivo: "parte-corrompida" },
      { codigo: "aba-nao-lida", aba: 1, motivo: "leitura-interrompida" },
    ]);
  });

  it("não repete o aviso que a primeira leitura já deu", async () => {
    const cpfs = montarCpfs(3);
    const { tabelas } = await analisarUm(montarCsv([...cpfs, "x".repeat(40)]), {
      caracteresPorCelula: 30,
    });
    assert.deepEqual(tabelas[0]?.avisos, [{ codigo: "celula-cortada", aba: 1, quantidade: 1 }]);
    assert.deepEqual(tabelas[0]?.colunas[0]?.achados[0]?.distintos, peloMenos(3));
  });
});

// ---------------------------------------------------------------------------
// O LIMITE DE VALORES GUARDADOS
// ---------------------------------------------------------------------------

describe("o limite de valores guardados", () => {
  const CPFS = montarCpfs(6);

  it("é o que a spec define", () => {
    assert.equal(VALORES_GUARDADOS, 15_000_000);
  });

  it("não muda nada se os valores chegam a ele", async () => {
    // Cada valor é guardado na coluna e no arquivo.
    const item = await analisarUm(montarCsv(CPFS), { valoresGuardados: 12 });
    assert.deepEqual(contagensPorAba(item), [[exato(6)]]);
    assert.deepEqual(item.pessoas.total, exato(6));
    assert.deepEqual(item.avisos, []);
  });

  it("deixa parcial, com o aviso, só a contagem em que faltou lugar para um valor", async () => {
    const { itens, conjunto } = await juntarAnalise([montarCsv(CPFS)], { valoresGuardados: 11 });
    const [item] = itens;
    assert.ok(item?.tipo === "planilha");
    assert.deepEqual(contagensPorAba(item), [[exato(6)]]);
    assert.deepEqual(item.distintos.cpf, peloMenos(5));
    assert.deepEqual(item.distintos.email, exato(0));
    assert.deepEqual(item.pessoas.total, peloMenos(5));
    assert.deepEqual(item.avisos, [LIMITE_DE_DISTINTOS]);
    // A leitura foi até o fim: a tabela não é incompleta.
    assert.equal(item.tabelas[0]?.completa, true);
    assert.deepEqual(conjunto.pessoas.total, peloMenos(5));
    assert.deepEqual(conjunto.avisos, [LIMITE_DE_DISTINTOS]);
  });

  it("não deixa parcial o conjunto se só uma coluna passou dele", async () => {
    const [a, b] = CPFS;
    const { itens, conjunto } = await juntarAnalise(
      [new Blob([`titular;pagador\n${a};${a}\n${b};${b}\n`])],
      { valoresGuardados: 5 },
    );
    const [item] = itens;
    assert.ok(item?.tipo === "planilha");
    assert.deepEqual(contagensPorAba(item), [[exato(2), peloMenos(1)]]);
    assert.deepEqual(item.avisos, [LIMITE_DE_DISTINTOS]);
    assert.deepEqual(conjunto.pessoas.total, exato(2));
    assert.deepEqual(conjunto.avisos, []);
  });

  it("não vale para um valor que já está guardado", async () => {
    const item = await analisarUm(montarCsv([...CPFS, ...CPFS]), { valoresGuardados: 12 });
    assert.deepEqual(item.pessoas.total, exato(6));
    assert.deepEqual(item.avisos, []);
  });

  it("não esconde um tipo que só apareceu depois dele", async () => {
    const [cpf] = CPFS;
    const linhas = ["ana", "bia", "caio"].map((nome) => `;${nome}@example.com`);
    const item = await analisarUm(
      new Blob([`documento;contato\n${linhas.join("\n")}\n${cpf};\n`]),
      { valoresGuardados: 2 },
    );
    assert.deepEqual(item.distintos.email, peloMenos(1));
    assert.deepEqual(item.pessoas, { base: "cpf", total: exato(1), linhasForaDaBase: 3 });
  });

  it("devolve os lugares de uma aba quando ela termina", async () => {
    // Na segunda aba: três do arquivo, e mais três na coluna e no arquivo.
    const abas = montarXlsx([CPFS.slice(0, 3), CPFS.slice(3)]);
    const noLimite = await analisarUm(abas, { valoresGuardados: 9 });
    const acima = await analisarUm(abas, { valoresGuardados: 8 });
    assert.deepEqual([noLimite.pessoas.total, noLimite.avisos], [exato(6), []]);
    assert.deepEqual([acima.pessoas.total, acima.avisos], [peloMenos(5), [LIMITE_DE_DISTINTOS]]);
  });

  it("não conta duas vezes o que se repete em outro arquivo", async () => {
    const iguais = montarCsv(CPFS.slice(0, 3));
    const { conjunto } = await juntarAnalise([iguais, iguais, iguais, iguais], {
      valoresGuardados: 9,
    });
    assert.deepEqual(conjunto.pessoas.total, exato(3));
    assert.deepEqual(conjunto.avisos, []);
  });

  it("não é atingido só por juntar um arquivo ao conjunto", async () => {
    // Quatro do conjunto e, na última aba, quatro do arquivo e dois da coluna. Se os do arquivo
    // contassem também no conjunto enquanto são juntados, seriam doze.
    const { conjunto } = await juntarAnalise(
      [montarCsv(montarCpfs(4, "3")), montarXlsx([CPFS.slice(0, 2), CPFS.slice(2, 4)])],
      { valoresGuardados: 10 },
    );
    assert.deepEqual(conjunto.pessoas.total, exato(8));
    assert.deepEqual(conjunto.avisos, []);
  });

  it("deixa parcial o conjunto também se quem passou dele foi um arquivo menor", async () => {
    // Seis do conjunto, e lugar para três do segundo arquivo, na coluna e no arquivo.
    const { itens, conjunto } = await juntarAnalise(
      [montarCsv(CPFS), montarCsv(montarCpfs(4, "3"))],
      { valoresGuardados: 12 },
    );
    assert.deepEqual(
      itens.map((item) => item.tipo === "planilha" && item.pessoas.total),
      [exato(6), peloMenos(3)],
    );
    assert.deepEqual(conjunto.pessoas.total, peloMenos(9));
    assert.deepEqual(conjunto.avisos, [LIMITE_DE_DISTINTOS]);
  });

  it("não leva o aviso de um arquivo para o seguinte", async () => {
    const { itens, conjunto } = await juntarAnalise([montarCsv(CPFS), new Blob(["idade\n31\n"])], {
      valoresGuardados: 11,
    });
    assert.deepEqual(
      itens.map((item) => item.tipo === "planilha" && item.avisos),
      [[LIMITE_DE_DISTINTOS], []],
    );
    assert.deepEqual(conjunto.avisos, [LIMITE_DE_DISTINTOS]);
  });
});
