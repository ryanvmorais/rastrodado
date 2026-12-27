/**
 * @file Testes da análise com o que ninguém escreveria: células enormes de cada forma difícil e
 * arquivos estragados em centenas de pontos.
 *
 * Aqui o que se confere vale para qualquer arquivo: nenhuma exceção escapa, nenhum erro é do
 * próprio motor, nenhuma forma demora, o resultado não repete a planilha e o que se perdeu deixa a
 * contagem parcial.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { criarSorteio, estragar } from "../ajudas/estragar.js";
import { FICTICIOS } from "../ajudas/ficticios.js";
import { FORMAS_DIFICEIS } from "../ajudas/formas-dificeis.js";
import { analisarCsv, juntarAnalise } from "../ajudas/juntar-analise.js";
import { montarCpfs } from "../ajudas/montar-documentos.js";
import {
  celulaDaLista,
  celulaDeTexto,
  montarFolha,
  montarTextos,
  montarZip,
  partesComAbas,
} from "../ajudas/montar-xlsx.js";

/** @import { ItemPlanilha } from "../../public/js/motor/analise/analisar-planilhas.js" */

const [CPF = ""] = FICTICIOS.CPF;
const EMAIL = "zuleica.quixabeira@example.com";
const TELEFONE = "(81) 97531-8642";
const PESSOA = "Zuleica Quixabeira";

// ---------------------------------------------------------------------------
// CÉLULAS ENORMES
// ---------------------------------------------------------------------------

const TAMANHO = 200_000;

// Uma célula deste tamanho leva poucos centésimos de segundo. Se o tempo crescesse com o quadrado
// do tamanho, seriam dezenas de segundos.
const TEMPO_MAXIMO_MS = 3_000;

describe("uma célula enorme", () => {
  for (const { forma, pedaco } of FORMAS_DIFICEIS) {
    it(`é olhada até o fim, sem demora: ${forma}`, async () => {
      const enorme = `x ${pedaco.repeat(Math.ceil(TAMANHO / pedaco.length))} fim`;
      const comeco = performance.now();
      const { completa, colunas } = await analisarCsv(
        `ordem;telefone;${enorme} ${CPF}\n1;${enorme} ${CPF} ${EMAIL} ${TELEFONE};7\n2;;8\n`,
      );
      const demora = performance.now() - comeco;

      assert.equal(completa, true);
      const achados = colunas[1]?.achados.map(({ tipo }) => tipo) ?? [];
      for (const tipo of ["cpf", "email", "telefone"]) {
        assert.equal(achados.includes(/** @type {any} */ (tipo)), true, `${tipo} não foi achado`);
      }
      // O nome da coluna passa por outras expressões, mais largas.
      assert.equal(colunas[2]?.nomeOmitido, "contem-dado");
      assert.ok(demora < TEMPO_MAXIMO_MS, `levou ${Math.round(demora)} ms`);
    });
  }

  it("junta sem demora as duas leituras de dezenas de milhares de telefones", async () => {
    const QUANTOS = 30_000;
    /**
     * @param {string} ddd O DDD.
     * @param {string} depois O que vem colado a cada um.
     * @returns {string} Os telefones, separados por vírgulas.
     */
    const listar = (ddd, depois) =>
      Array.from(
        { length: QUANTOS },
        (_, indice) => `${ddd} 98765-${String(indice % 10_000).padStart(4, "0")}${depois}`,
      ).join(", ");
    // Os primeiros, só a leitura do texto como veio acha; os outros, as duas.
    const celula = `${listar("11", "\u{2013}1")}, ${listar("21", "")}`;
    const comeco = performance.now();
    const { colunas } = await analisarCsv(`ordem;contato;uf\n1;${celula};PE\n2;;PE\n`);
    const demora = performance.now() - comeco;

    assert.deepEqual(
      colunas[1]?.achados.map(({ tipo, emTexto }) => ({ tipo, emTexto })),
      [{ tipo: "telefone", emTexto: 2 * QUANTOS }],
    );
    assert.ok(demora < TEMPO_MAXIMO_MS, `levou ${Math.round(demora)} ms`);
  });
});

// ---------------------------------------------------------------------------
// ARQUIVOS ESTRAGADOS
// ---------------------------------------------------------------------------

// Fixa: a falha de hoje se repete na próxima vez, no mesmo ponto.
const SEMENTE = 20_261_223;

// Antes destes bytes, um XLSX cortado é só a letra P, que é um texto como outro qualquer.
const ASSINATURA = 4;

const PLANTADOS = [CPF, CPF.replace(/\D/g, ""), EMAIL, TELEFONE, ...PESSOA.split(" ")];

/**
 * Analisa um arquivo estragado e confere o que vale para todos.
 *
 * @param {Uint8Array<ArrayBuffer>} bytes O conteúdo.
 * @param {string} onde O que foi feito com ele, para a mensagem de falha.
 * @returns {Promise<ItemPlanilha | null>} O resultado; `null` se o arquivo foi recusado.
 */
const analisarEstragado = async (bytes, onde) => {
  const { itens, conjunto } = await juntarAnalise([new Blob([bytes])]).catch((erro) => {
    throw new Error(`a análise lançou uma exceção: ${onde}`, { cause: erro });
  });
  const [item] = itens;
  const escrito = JSON.stringify([item, conjunto]);
  assert.equal(escrito.includes("falha-interna"), false, `o motor errou: ${onde}`);
  // Sem dizer qual: a mensagem é pública.
  assert.equal(
    PLANTADOS.some((plantado) => escrito.includes(plantado)),
    false,
    `o resultado repetiu a planilha: ${onde}`,
  );
  if (item?.tipo !== "planilha") {
    assert.equal(conjunto.recusados, 1, onde);
    return null;
  }
  const faltou = item.tabelas.some(({ completa }) => !completa);
  if (faltou) assert.equal(item.distintos.cpf.parcial, true, onde);
  return item;
};

describe("um XLSX estragado em qualquer ponto", () => {
  const CPFS = montarCpfs(12);
  const TEXTOS = [
    "documento",
    "contato",
    ...CPFS,
    ...CPFS.map((_, i) => `${PESSOA}: ${EMAIL}, ${TELEFONE} e ${i}`),
  ];
  const PARTES = partesComAbas(
    [
      {
        nome: "Clientes",
        conteudo: montarFolha(
          `<row r="1">${celulaDaLista("A1", 0)}${celulaDaLista("B1", 1)}</row>` +
            CPFS.map((_, i) => {
              const numero = i + 2;
              const celulas = [
                celulaDaLista(`A${numero}`, 2 + i),
                celulaDaLista(`B${numero}`, 2 + CPFS.length + i),
              ];
              return `<row r="${numero}">${celulas.join("")}</row>`;
            }).join(""),
        ),
      },
      {
        nome: "Outros",
        conteudo: montarFolha(
          `<row r="1">${celulaDeTexto("A1", "documento")}</row>` +
            `<row r="2">${celulaDeTexto("A2", CPF)}</row>`,
        ),
      },
    ],
    montarTextos(TEXTOS.map((texto) => `<si><t>${texto}</t></si>`).join("")),
  );

  it("dá as contagens certas, uma contagem parcial ou a recusa", async () => {
    const bytes = montarZip(PARTES);
    const certo = await analisarEstragado(bytes, "sem dano");
    assert.ok(certo);
    assert.deepEqual(certo.pessoas, {
      base: "cpf",
      total: { total: 13, parcial: false },
      linhasForaDaBase: 0,
    });

    let parciais = 0;
    let recusados = 0;
    for (const { bytes: estragado, onde } of estragar(
      bytes,
      150,
      criarSorteio(SEMENTE),
      ASSINATURA,
    )) {
      const item = await analisarEstragado(estragado, onde);
      if (item === null) recusados += 1;
      else if (item.distintos.cpf.parcial) parciais += 1;
      else assert.deepEqual(item, certo, onde);
    }
    // Sem isto, uma análise que recusasse tudo passaria.
    assert.ok(parciais > 50, `só ${parciais} saíram parciais`);
    assert.ok(recusados > 50, `só ${recusados} foram recusados`);
  });

  it("não quebra a análise se o estrago está no XML e o ZIP confere", async () => {
    const sortear = criarSorteio(SEMENTE);
    let lidos = 0;
    for (const { nome, conteudo } of PARTES) {
      for (const { bytes, onde } of estragar(Buffer.from(conteudo), 25, sortear)) {
        const partes = PARTES.map((p) => (p.nome === nome ? { ...p, conteudo: bytes } : p));
        const item = await analisarEstragado(montarZip(partes), `${nome} ${onde}`);
        if (item !== null) lidos += 1;
      }
    }
    assert.ok(lidos > 100, `só ${lidos} foram lidos`);
  });
});

describe("um CSV estragado em qualquer ponto", () => {
  it("não quebra a análise, nem faz o resultado repetir a planilha", async () => {
    const linhas = montarCpfs(12).map((cpf) => `${cpf};"${PESSOA}: ${EMAIL}, ${TELEFONE}"`);
    const bytes = new TextEncoder().encode(
      ["documento;contato", ...linhas, `${CPF};`].join("\r\n"),
    );
    const certo = await analisarEstragado(bytes, "sem dano");
    assert.deepEqual(certo?.pessoas.total, { total: 13, parcial: false });

    let lidos = 0;
    for (const { bytes: estragado, onde } of estragar(bytes, 200, criarSorteio(SEMENTE))) {
      if ((await analisarEstragado(estragado, onde)) !== null) lidos += 1;
    }
    assert.ok(lidos > 300, `só ${lidos} foram lidos`);
  });
});
