/**
 * @file Testes de uma versão guardada num commit na forma em que o motor lê, e da entrega dos
 * conteúdos pelo Git.
 *
 * O `Blob` do Node, com os mesmos bytes, é a resposta certa de cada comparação.
 */

// @ts-check

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { describe, it } from "node:test";

import { criarGit } from "../../cli/git.js";
import { criarVersaoDoGit } from "../../cli/versao-do-git.js";
import { montarHistorico } from "../ajudas/montar-historico.js";
import { ambienteLimpo, criarPastaTemporaria } from "../ajudas/repositorio-temporario.js";

// Passa de dois pedaços e tem todos os bytes, também a quebra de linha que fecha uma resposta.
const BYTES = Uint8Array.from({ length: 150_000 }, (_, i) => (i * 7 + (i >> 8)) % 256);
const OUTROS = Uint8Array.from({ length: 1000 }, (_, i) => i % 11);

// Em milissegundos. Um Git que não se encerra reprova o teste, em vez de prender a rodada.
const PRAZO = 10_000;

/**
 * Junta os bytes de um fluxo.
 *
 * @param {Pick<Blob, "stream">} blob De onde ler.
 * @returns {Promise<Uint8Array>} Os bytes.
 */
const juntar = async (blob) =>
  new Uint8Array(await new Response(/** @type {any} */ (blob.stream())).arrayBuffer());

/**
 * Prepara dois conteúdos num repositório.
 *
 * @param {import("node:test").TestContext} t O contexto do teste, que encerra o Git no fim.
 * @returns {{ git: import("../../cli/git.js").Git, a: string, b: string }} O Git e os
 *   identificadores do `BYTES` e do `OUTROS`.
 */
const preparar = (t) => {
  /** @type {import("../../cli/git.js").Git | undefined} */
  let aberto;
  // Antes de montar o repositório, para rodar antes da limpeza dele: no Windows, um processo aberto
  // segura a pasta.
  t.after(() => aberto?.encerrar(), { timeout: PRAZO });
  const historico = montarHistorico(t, [{ arquivos: { a: BYTES, b: OUTROS } }]);
  const git = criarGit(historico.pasta, {
    variaveis: ambienteLimpo(),
    sinal: new AbortController().signal,
  });
  aberto = git;
  const [a = "", b = ""] = ["a", "b"].map((nome) =>
    historico.git("rev-parse", `main:${nome}`).trim(),
  );
  return { git, a, b };
};

describe("criarVersaoDoGit", () => {
  it("entrega os mesmos bytes de um Blob, inteira e em trechos", async (t) => {
    const { git, a } = preparar(t);
    const versao = criarVersaoDoGit(git, a, BYTES.length);
    const blob = new Blob([BYTES]);

    assert.equal(versao.size, blob.size);
    assert.deepEqual(await juntar(versao), BYTES);
    assert.deepEqual(new Uint8Array(await versao.arrayBuffer()), BYTES);
    for (const [inicio, fim] of /** @type {const} */ ([
      [0, 10],
      [65_530, 65_545],
      [100, 140_000],
      [149_990, 999_999],
      [999_999, 1_000_000],
      [10, 10],
      [10, 5],
    ])) {
      const [trecho, certo] = [versao.slice(inicio, fim), blob.slice(inicio, fim)];
      assert.equal(trecho.size, certo.size);
      assert.deepEqual(await trecho.arrayBuffer(), await certo.arrayBuffer());
      assert.deepEqual(await juntar(trecho), await juntar(certo));
    }
    // O trecho de um trecho conta a partir dele.
    assert.deepEqual(
      await versao.slice(1000, 2000).slice(10, 5000).arrayBuffer(),
      await blob.slice(1000, 2000).slice(10, 5000).arrayBuffer(),
    );
  });

  it("quem muda os bytes que recebeu não muda os da próxima leitura", async (t) => {
    const { git, b } = preparar(t);
    const versao = criarVersaoDoGit(git, b, OUTROS.length);

    new Uint8Array(await versao.arrayBuffer()).fill(255);
    const { value } = await versao.stream().getReader().read();
    value?.fill(255);

    assert.deepEqual(new Uint8Array(await versao.arrayBuffer()), OUTROS);
  });

  it("não herda de Blob: um membro que falta quebra a leitura, em vez de dar um arquivo vazio", () => {
    const git = /** @type {import("../../cli/git.js").Git} */ ({});
    const versao = criarVersaoDoGit(git, "a", 1);
    assert.equal(versao.text, undefined);
    assert.equal(/** @type {unknown} */ (versao) instanceof Blob, false);
  });
});

describe("a entrega dos conteúdos", () => {
  it("guarda só o último pedido", async (t) => {
    const { git, a, b } = preparar(t);

    const primeira = await git.lerConteudo(a, BYTES.length);
    assert.equal(await git.lerConteudo(a, BYTES.length), primeira);
    assert.deepEqual(await git.lerConteudo(b, OUTROS.length), OUTROS);
    const segunda = await git.lerConteudo(a, BYTES.length);

    assert.notEqual(segunda, primeira);
    assert.deepEqual(segunda, BYTES);
  });

  it("dois pedidos ao mesmo tempo não se misturam", async (t) => {
    const { git, a, b } = preparar(t);
    assert.deepEqual(
      await Promise.all([git.lerConteudo(a, BYTES.length), git.lerConteudo(b, OUTROS.length)]),
      [BYTES, OUTROS],
    );
  });

  for (const { caso, pedir } of [
    {
      caso: "com outro tamanho",
      pedir: (/** @type {string} */ b) => /** @type {const} */ ([b, OUTROS.length - 1]),
    },
    {
      caso: "que não existe",
      pedir: () => /** @type {const} */ (["1".repeat(40), OUTROS.length]),
    },
  ]) {
    it(`um conteúdo ${caso} falha, e o seguinte chega certo, por outro processo`, async (t) => {
      const { git, a, b } = preparar(t);
      // Pedidos juntos: o segundo espera o primeiro falhar.
      const pedidos = [git.lerConteudo(...pedir(b)), git.lerConteudo(a, BYTES.length)];
      const [primeiro, segundo] = await Promise.allSettled(pedidos);
      assert.equal(primeiro?.status, "rejected");
      assert.match(String(primeiro.reason), /o Git falhou/);
      assert.deepEqual(segundo, { status: "fulfilled", value: BYTES });
    });
  }

  it("confere o conteúdo também num repositório que usa SHA-256", async (t) => {
    const { pasta, ambiente, git: rodar } = criarPastaTemporaria(t);
    rodar("init", "--quiet", "--object-format=sha256");
    const comando = ["hash-object", "-w", "--stdin"];
    const conteudo = execFileSync("git", comando, { cwd: pasta, env: ambiente, input: OUTROS })
      .toString()
      .trim();
    assert.equal(conteudo.length, 64);
    const git = criarGit(pasta, { variaveis: ambiente, sinal: new AbortController().signal });
    try {
      assert.deepEqual(await git.lerConteudo(conteudo, OUTROS.length), OUTROS);
    } finally {
      await git.encerrar();
    }
  });

  it("encerra também com uma resposta lida pela metade", { timeout: PRAZO }, async (t) => {
    const { git, a } = preparar(t);
    await assert.rejects(git.lerConteudo(a, BYTES.length - 1), { message: "o Git falhou" });
    await git.encerrar();
  });
});
