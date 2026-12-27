/**
 * @file Teste da limpeza das pastas temporárias dos testes.
 *
 * Fica em `test/cli/` porque só no Windows uma pasta em uso não pode ser apagada, e é esta a parte
 * dos testes que o CI roda nele. Nos outros sistemas, ele passa sem provar nada.
 */

// @ts-check

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { it } from "node:test";

import { criarPastaTemporaria } from "../ajudas/repositorio-temporario.js";

it("a pasta temporária é apagada mesmo que um processo só a solte depois do teste", async (t) => {
  /** @type {(() => void)[]} */
  const limpezas = [];
  const contexto = /** @type {import("node:test").TestContext} */ (
    /** @type {unknown} */ ({ after: (/** @type {() => void} */ f) => limpezas.push(f) })
  );
  const { pasta } = criarPastaTemporaria(contexto);
  const atual = join(pasta, "repositorio");
  mkdirSync(atual);
  // Ele termina sozinho, e só depois de a limpeza ter começado: ela não devolve a vez ao Node.
  const processo = spawn(process.execPath, ["-e", "console.log(); setTimeout(() => {}, 300)"], {
    cwd: atual,
    stdio: ["ignore", "pipe", "ignore"],
  });
  t.after(() => processo.kill());
  await once(processo.stdout, "data");

  for (const limpar of limpezas) limpar();

  assert.equal(limpezas.length, 1);
  assert.ok(!existsSync(pasta));
});
