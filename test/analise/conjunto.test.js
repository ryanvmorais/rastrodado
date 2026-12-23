/**
 * @file Testes do conjunto: o total de vários arquivos, em que a pessoa que se repete conta uma
 * vez, a base dele e os arquivos que ficaram de fora.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ArquivoAosPoucos, ArquivoQueMuda } from "../ajudas/blob-controlado.js";
import { juntarAnalise } from "../ajudas/juntar-analise.js";
import { montarCnpjs, montarCpfs, pontuarCpf } from "../ajudas/montar-documentos.js";

const CPFS = montarCpfs(6);
const [CPF = "", OUTRO_CPF = ""] = CPFS;
const MASCARADO = "***.258.369-**";
const ANA = "ana@example.com";
const BIA = "bia@example.com";
const CAIO = "caio@example.com";
const FIXO = "(11) 3333-4444";
const CELULAR = "(11) 98765-4321";
const OUTRO_CELULAR = "(21) 98765-4321";

/**
 * Monta um CSV.
 *
 * @param {string[]} linhas As linhas, com a do cabeçalho.
 * @returns {Blob} O arquivo.
 */
const montarCsv = (linhas) => new Blob([`${linhas.join("\n")}\n`]);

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

describe("o total do conjunto", () => {
  for (const { caso, listas, esperados, total } of [
    {
      caso: "dois arquivos do mesmo tamanho",
      listas: [CPFS.slice(0, 3), CPFS.slice(1, 4)],
      esperados: [3, 3],
      total: 4,
    },
    {
      caso: "o segundo menor",
      listas: [CPFS.slice(0, 5), CPFS.slice(4, 6)],
      esperados: [5, 2],
      total: 6,
    },
    {
      caso: "o segundo maior",
      listas: [CPFS.slice(4, 6), CPFS.slice(0, 5)],
      esperados: [2, 5],
      total: 6,
    },
    {
      caso: "três arquivos, com uma pessoa em todos",
      listas: [CPFS.slice(0, 2), [CPF, ...CPFS.slice(2, 4)], [CPF]],
      esperados: [2, 3, 1],
      total: 4,
    },
  ]) {
    it(`conta uma vez quem está em mais de um: ${caso}`, async () => {
      const { itens, conjunto } = await juntarAnalise(
        listas.map((cpfs) => montarCsv(["documento", ...cpfs])),
      );
      assert.deepEqual(
        itens.map((item) => item.tipo === "planilha" && item.pessoas.total),
        esperados.map(exato),
      );
      assert.deepEqual(conjunto.pessoas, { base: "cpf", total: exato(total), linhasForaDaBase: 0 });
    });
  }

  it("junta o mesmo CPF com e sem pontuação", async () => {
    const { conjunto } = await juntarAnalise([
      montarCsv(["documento", CPF]),
      montarCsv(["documento", pontuarCpf(CPF)]),
    ]);
    assert.deepEqual(conjunto.distintos.cpf, exato(1));
  });

  it("traz os distintos de cada tipo, com o que se repete contado uma vez", async () => {
    const [numerico = "", outro = "", terceiro = ""] = montarCnpjs(3);
    const [comLetras = ""] = montarCnpjs(1, "Z7");
    const { conjunto } = await juntarAnalise([
      montarCsv([
        "empresa;contato;telefone",
        `${numerico};${ANA};${FIXO}`,
        `${comLetras};${BIA};${CELULAR}`,
        `${outro};${ANA};${CELULAR}`,
      ]),
      montarCsv([
        "empresa;contato;telefone",
        `${comLetras};${ANA.toUpperCase()};+55 11 98765 4321`,
        `${terceiro};${CAIO};${OUTRO_CELULAR}`,
      ]),
    ]);
    assert.deepEqual(conjunto, {
      tipo: "conjunto",
      arquivos: 2,
      recusados: 0,
      procurados: ["cpf", "cpf-mascarado", "cnpj", "email", "telefone"],
      distintos: { cpf: exato(0), cnpj: exato(4), email: exato(3), telefone: exato(3) },
      pessoas: { base: "email", total: exato(3), linhasForaDaBase: 0 },
      avisos: [],
    });
  });

  it("não existe se nenhum arquivo tem uma base, em vez de ser zero", async () => {
    const [primeiro = "", segundo = ""] = montarCnpjs(2);
    const { conjunto } = await juntarAnalise([
      montarCsv(["empresa", primeiro]),
      montarCsv(["empresa", segundo]),
    ]);
    assert.deepEqual(conjunto.distintos.cnpj, exato(2));
    assert.deepEqual(conjunto.pessoas, { base: null, total: null, linhasForaDaBase: 0 });
  });
});

describe("a base do conjunto", () => {
  const COM_CPF = montarCsv(["documento;contato", `${CPF};${ANA}`, `${OUTRO_CPF};`, `;${BIA}`]);
  const SO_COM_EMAIL = montarCsv(["ordem;contato", `1;${ANA}`, `2;${CAIO}`, "3;sem e-mail"]);

  for (const { caso, arquivos, bases } of [
    { caso: "o CPF vem antes", arquivos: [COM_CPF, SO_COM_EMAIL], bases: ["cpf", "email"] },
    { caso: "o CPF vem depois", arquivos: [SO_COM_EMAIL, COM_CPF], bases: ["email", "cpf"] },
  ]) {
    it(`é o CPF se um dos arquivos o tem, e as linhas do outro ficam fora: ${caso}`, async () => {
      const { itens, conjunto } = await juntarAnalise(arquivos);
      assert.deepEqual(
        itens.map((item) => item.tipo === "planilha" && item.pessoas.base),
        bases,
      );
      // Uma linha do arquivo com CPF e duas do que só tem e-mail.
      assert.deepEqual(conjunto.pessoas, { base: "cpf", total: exato(2), linhasForaDaBase: 3 });
    });
  }

  it("é o e-mail se não há CPF, e o arquivo só com telefone fica fora", async () => {
    const { conjunto } = await juntarAnalise([
      montarCsv(["ordem;telefone", `1;${FIXO}`, `2;${CELULAR}`]),
      SO_COM_EMAIL,
      montarCsv(["ordem;documento", `1;${MASCARADO}`]),
    ]);
    assert.deepEqual(conjunto.pessoas, { base: "email", total: exato(2), linhasForaDaBase: 3 });
  });
});

describe("um arquivo recusado", () => {
  const LIDO = montarCsv(["documento", CPF, OUTRO_CPF]);
  const PDF = new Blob(["%PDF-1.7\n"]);

  it("não impede os outros, e o total diz que não o inclui", async () => {
    const { itens, conjunto } = await juntarAnalise([
      LIDO,
      PDF,
      montarCsv(["documento", CPF]),
      new Blob([]),
    ]);
    assert.deepEqual(
      itens.map((item) => (item.tipo === "recusa" ? item.motivo : item.pessoas.total)),
      [exato(2), "tipo-desconhecido", exato(1), "vazio"],
    );
    assert.deepEqual(conjunto, {
      tipo: "conjunto",
      arquivos: 4,
      recusados: 2,
      procurados: ["cpf", "cpf-mascarado", "cnpj", "email", "telefone"],
      distintos: {
        cpf: peloMenos(2),
        cnpj: peloMenos(0),
        email: peloMenos(0),
        telefone: peloMenos(0),
      },
      pessoas: { base: "cpf", total: peloMenos(2), linhasForaDaBase: 0 },
      avisos: [],
    });
  });

  it("deixa o conjunto sem base se não há outro", async () => {
    const { conjunto } = await juntarAnalise([PDF]);
    assert.equal(conjunto.recusados, 1);
    assert.deepEqual(conjunto.distintos.cpf, peloMenos(0));
    assert.deepEqual(conjunto.pessoas, { base: null, total: null, linhasForaDaBase: 0 });
  });

  it("só na segunda leitura também conta como recusado", async () => {
    const bytes = new TextEncoder().encode(`documento\n${CPFS.join("\n")}\n`);
    // Cada leitura de um CSV pequeno faz os mesmos pedidos ao arquivo.
    const contado = new ArquivoQueMuda(new Blob([bytes]));
    await juntarAnalise([contado]);
    const sumido = new ArquivoQueMuda(
      new Blob([bytes]),
      new ArquivoAosPoucos(bytes, { falhaEm: 0 }),
      contado.pedidos / 2,
    );
    const { itens, conjunto } = await juntarAnalise([sumido, LIDO]);
    assert.deepEqual(itens[0], { tipo: "recusa", arquivo: 1, motivo: "leitura-interrompida" });
    assert.equal(conjunto.recusados, 1);
    assert.deepEqual(conjunto.pessoas.total, peloMenos(2));
  });
});
