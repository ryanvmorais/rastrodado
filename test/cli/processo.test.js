/**
 * @file Testes do comando num processo à parte, como o sistema o chama.
 *
 * O texto é assunto do `executar.test.js`. Aqui, o que só existe no processo: os argumentos, a
 * pasta atual, as duas saídas, o código e a saída que alguém fecha antes do fim.
 */

// @ts-check

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { text } from "node:stream/consumers";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { montarCpfs, pontuarCpf } from "../ajudas/montar-documentos.js";
import { gravarArquivos, rodarComando } from "../ajudas/rodar-comando.js";

/** @import { ChildProcessByStdio } from "node:child_process" */
/** @import { Readable } from "node:stream" */

const COMANDO = fileURLToPath(new URL("../../cli/rastrodado.js", import.meta.url));

const [A = ""] = montarCpfs(1).map(pontuarCpf);
const PLANILHAS = {
  "clientes.csv": `CPF\n${A}\n`,
  "estoque.csv": "Produto;Preço\nLápis;3,90\n",
  "ação.csv": "Produto;Preço\nLápis;3,90\n",
};

/**
 * Abre o comando num processo à parte.
 *
 * @param {string} pasta A pasta atual dele.
 * @param {readonly string[]} argumentos O que vem depois do nome do comando.
 * @returns {ChildProcessByStdio<null, Readable, Readable>} O processo.
 */
const abrir = (pasta, argumentos) =>
  spawn(process.execPath, [COMANDO, ...argumentos], {
    cwd: pasta,
    stdio: ["ignore", "pipe", "pipe"],
  });

describe("o comando num processo", () => {
  for (const { argumentos, codigo } of [
    { argumentos: ["estoque.csv"], codigo: 0 },
    { argumentos: ["ação.csv"], codigo: 0 },
    { argumentos: ["clientes.csv"], codigo: 1 },
    { argumentos: ["nada.csv"], codigo: 2 },
    { argumentos: [], codigo: 2 },
    { argumentos: ["--ajuda"], codigo: 0 },
  ]) {
    it(`rastrodado ${argumentos.join(" ")}: ${codigo}, com as mesmas saídas da função`, async (t) => {
      const pasta = gravarArquivos(t, PLANILHAS);
      const processo = abrir(pasta, argumentos);

      const [saida, erro, [codigoDoProcesso]] = await Promise.all([
        text(processo.stdout),
        text(processo.stderr),
        once(processo, "close"),
      ]);

      assert.equal(codigoDoProcesso, codigo);
      // Também nenhum aviso do próprio Node na saída de erro.
      assert.deepEqual({ codigo, saida, erro }, await rodarComando(pasta, argumentos));
    });
  }

  it("com a saída fechada antes do fim, termina em 2 e sem a mensagem do Node", async (t) => {
    // Lido por inteiro, este terminaria em 0.
    const processo = abrir(gravarArquivos(t, PLANILHAS), ["estoque.csv"]);
    processo.stdout.destroy();

    const [erro, [codigo]] = await Promise.all([text(processo.stderr), once(processo, "close")]);

    assert.deepEqual([codigo, erro], [2, ""]);
  });
});
