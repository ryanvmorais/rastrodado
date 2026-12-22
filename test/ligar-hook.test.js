/**
 * @file Testes do `scripts/ligar-hook.mjs`, que o `pnpm install` executa.
 *
 * O script muda uma configuração do Git: tem de mudar a do clone, e nenhuma outra.
 */

// @ts-check

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { criarRepositorio } from "./ajudas/repositorio-temporario.js";

const SCRIPT = fileURLToPath(new URL("../scripts/ligar-hook.mjs", import.meta.url));

/**
 * Roda o script como o pnpm roda: na pasta do projeto, num processo à parte.
 *
 * @param {string} pasta A pasta em que o script roda.
 * @param {NodeJS.ProcessEnv} ambiente As variáveis de ambiente.
 * @returns {{ codigo: number | null, erro: string }} O código de saída e o `stderr`.
 */
const rodar = (pasta, ambiente) => {
  const { status, stderr } = spawnSync(process.execPath, [SCRIPT], {
    cwd: pasta,
    env: ambiente,
    encoding: "utf8",
  });
  return { codigo: status, erro: stderr };
};

describe("ligar-hook", () => {
  it("num clone, aponta o core.hooksPath para .githooks", (t) => {
    const { pasta, ambiente, git } = criarRepositorio(t);

    assert.deepEqual(rodar(pasta, ambiente), { codigo: 0, erro: "" });

    assert.equal(git("config", "--local", "core.hooksPath"), ".githooks\n");
  });

  it("numa pasta sem .git, não toca no repositório de fora nem falha", (t) => {
    const { pasta, ambiente, git } = criarRepositorio(t);
    const zipBaixado = join(pasta, "zip-baixado");
    mkdirSync(zipBaixado);

    assert.deepEqual(rodar(zipBaixado, ambiente), { codigo: 0, erro: "" });

    assert.doesNotMatch(git("config", "--local", "--list"), /hookspath/i);
  });

  it("quando o Git falha, avisa e não derruba a instalação", (t) => {
    const { pasta, ambiente } = criarRepositorio(t);
    // Um PATH vazio é a máquina sem o Git instalado.
    const semGit = Object.fromEntries(
      Object.entries(ambiente).filter(([nome]) => nome.toUpperCase() !== "PATH"),
    );

    const { codigo, erro } = rodar(pasta, { ...semGit, PATH: "" });

    assert.equal(codigo, 0);
    assert.match(erro, /^O hook de pre-commit não foi ligado: /);
  });
});
