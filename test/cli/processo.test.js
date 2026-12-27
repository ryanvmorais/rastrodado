/**
 * @file Testes do comando num processo à parte, como o sistema o chama.
 *
 * O texto é assunto do `executar.test.js`. Aqui, o que só existe no processo: os argumentos, a
 * pasta atual, as duas saídas, o código, a saída que alguém fecha antes do fim e o Ctrl+C.
 */

// @ts-check

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { text } from "node:stream/consumers";
import { describe, it } from "node:test";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import { montarCpfs, pontuarCpf } from "../ajudas/montar-documentos.js";
import { montarHistorico, plantarGit } from "../ajudas/montar-historico.js";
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
 * @param {NodeJS.ProcessEnv} [variaveis=process.env] As variáveis de ambiente dele.
 * @returns {ChildProcessByStdio<null, Readable, Readable>} O processo.
 */
const abrir = (pasta, argumentos, variaveis = process.env) =>
  spawn(process.execPath, [COMANDO, ...argumentos], {
    cwd: pasta,
    env: variaveis,
    stdio: ["ignore", "pipe", "pipe"],
  });

describe("o comando num processo", () => {
  for (const { argumentos, codigo } of [
    { argumentos: ["estoque.csv"], codigo: 0 },
    { argumentos: ["ação.csv"], codigo: 0 },
    { argumentos: ["clientes.csv"], codigo: 1 },
    { argumentos: ["clientes.csv", "estoque.csv"], codigo: 1 },
    { argumentos: ["clientes.csv", "ação.csv", "--json"], codigo: 1 },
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

  it(
    "com o Ctrl+C no meio da análise, termina em 130, com a frase e sem o total",
    {
      skip:
        process.platform === "win32" &&
        "no Windows, o Node encerra o outro processo em vez de lhe entregar o sinal",
    },
    async (t) => {
      const pasta = gravarArquivos(t, {
        ...PLANILHAS,
        // Uns 5 MB: a leitura ainda está no começo quando o sinal chega.
        "grande.csv": `Produto;Preço\n${"Lápis;3,90\n".repeat(400_000)}`,
      });
      const processo = abrir(pasta, ["clientes.csv", "grande.csv"]);
      // O resultado do primeiro diz que a análise do segundo está em curso.
      processo.stdout.once("data", () => processo.kill("SIGINT"));

      const [saida, erro, fim] = await Promise.all([
        text(processo.stdout),
        text(processo.stderr),
        once(processo, "close"),
      ]);

      assert.deepEqual(
        [fim, erro],
        [[130, null], "Análise interrompida: o resultado acima está incompleto.\n"],
      );
      assert.equal(
        saida,
        [
          "clientes.csv",
          "- 1 pessoa, contada pelos CPFs diferentes.",
          "- coluna A (CPF): 1 de CPF. Na coluna inteira.",
          "\n",
        ].join("\n"),
      );
    },
  );
});

describe("o comando com --historico num processo", () => {
  /**
   * Abre o comando num repositório com duas versões e um Git que entrega a primeira e trava na
   * segunda. Ele não para sozinho nem com a entrada fechada: só se alguém o encerra.
   *
   * @param {import("node:test").TestContext} t O contexto do teste.
   * @returns {{
   *   processo: ReturnType<typeof abrir>,
   *   commit: string,
   *   gitContinua: () => Promise<boolean>,
   * }} O comando, o commit das versões e se o Git travado ainda roda, com um tempo para ele sair.
   */
  const abrirComGitTravado = (t) => {
    let marca = "";
    const lerNumero = () => Number(readFileSync(marca, "utf8"));
    const roda = () => {
      try {
        // O sinal 0 só pergunta se o processo existe.
        process.kill(lerNumero(), 0);
        return true;
      } catch {
        return false;
      }
    };
    // Um teste que reprova não deixa o processo na máquina. Antes de criar a pasta da marca, para
    // rodar antes da limpeza dela.
    t.after(() => {
      if (existsSync(marca) && roda()) process.kill(lerNumero(), "SIGKILL");
    });
    marca = join(gravarArquivos(t), "git");
    const { pasta, commits } = montarHistorico(t, [
      { arquivos: { "a.csv": PLANILHAS["clientes.csv"], "b.csv": PLANILHAS["estoque.csv"] } },
    ]);
    const variaveis = plantarGit(
      t,
      `if (!argumentos.includes("--batch")) chamarOVerdadeiro();
      const { readSync, writeFileSync, writeSync } = require("node:fs");
      const conteudo = ${JSON.stringify(PLANILHAS["clientes.csv"])};
      writeFileSync(${JSON.stringify(marca)}, String(process.pid));
      const pedido = Buffer.alloc(100);
      const id = pedido.toString("utf8", 0, readSync(0, pedido)).trim();
      writeSync(1, id + " blob " + Buffer.byteLength(conteudo) + "\\n" + conteudo + "\\n");
      // Presa aqui: se o roteiro terminasse, o Node tentaria abrir o subcomando como um arquivo.
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);`,
    );
    return {
      processo: abrir(pasta, ["--historico", "."], variaveis),
      commit: commits[0]?.slice(0, 7) ?? "",
      gitContinua: async () => {
        // Sem a marca, o Git nem chegou a travar, e o teste nada provaria.
        assert.ok(existsSync(marca), "o Git não chegou a ser chamado");
        for (let i = 0; i < 40 && roda(); i += 1) await setTimeout(50);
        return roda();
      },
    };
  };

  // No Windows, o sistema encerra os filhos junto com o comando: lá, este passa também sem a
  // parada.
  it("com a saída fechada no meio, termina em 2 e não deixa o Git rodando", async (t) => {
    const { processo, gitContinua } = abrirComGitTravado(t);
    processo.stdout.destroy();

    const [erro, [codigo]] = await Promise.all([text(processo.stderr), once(processo, "close")]);

    assert.deepEqual([codigo, erro], [2, ""]);
    assert.equal(await gitContinua(), false);
  });

  it(
    "com o Ctrl+C no meio, termina em 130, com a frase, e não deixa o Git rodando",
    {
      skip:
        process.platform === "win32" &&
        "no Windows, o Node encerra o outro processo em vez de lhe entregar o sinal",
    },
    async (t) => {
      const { processo, commit, gitContinua } = abrirComGitTravado(t);
      // O resultado da primeira diz que a segunda já foi pedida, ou está para ser.
      processo.stdout.once("data", () => processo.kill("SIGINT"));

      const [saida, erro, fim] = await Promise.all([
        text(processo.stdout),
        text(processo.stderr),
        once(processo, "close"),
      ]);

      assert.deepEqual(
        [fim, erro],
        [[130, null], "Análise interrompida: o resultado acima está incompleto.\n"],
      );
      assert.equal(
        saida,
        [
          "a.csv",
          `Versão de 05/01/2026, commit ${commit}, ainda no commit atual.`,
          "- 1 pessoa, contada pelos CPFs diferentes.",
          "- coluna A (CPF): 1 de CPF. Na coluna inteira.",
          "\n",
        ].join("\n"),
      );
      assert.equal(await gitContinua(), false);
    },
  );
});
