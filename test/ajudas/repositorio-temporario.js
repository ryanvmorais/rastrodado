/**
 * @file Cria um repositório Git descartável para os testes que precisam de um.
 */

// @ts-check

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * As variáveis de ambiente dos testes, sem as do Git nem a do CI. No hook de pre-commit o Git
 * exporta o `GIT_DIR` e o `GIT_INDEX_FILE` do commit em curso: com eles, um comando rodado na
 * pasta temporária agiria no repositório de verdade. A configuração da máquina também fica de
 * fora, para o resultado não depender do `core.autocrlf` nem do hook de quem roda.
 *
 * @returns {NodeJS.ProcessEnv} O ambiente limpo.
 */
export const ambienteLimpo = () => ({
  ...Object.fromEntries(
    Object.entries(process.env).filter(([nome]) => !/^(GIT_.*|CI)$/i.test(nome)),
  ),
  GIT_CONFIG_NOSYSTEM: "1",
  // O Git entende este caminho também no Windows.
  GIT_CONFIG_GLOBAL: "/dev/null",
});

/**
 * Cria uma pasta temporária e a apaga no fim do teste.
 *
 * @param {import("node:test").TestContext} t O contexto do teste, que agenda a limpeza.
 * @returns {{
 *   pasta: string,
 *   ambiente: NodeJS.ProcessEnv,
 *   git: (...argumentos: string[]) => string,
 * }} A pasta, o ambiente limpo e um atalho que roda o Git nela e devolve a saída.
 */
export const criarPastaTemporaria = (t) => {
  const pasta = mkdtempSync(join(tmpdir(), "rastrodado-"));
  // No Windows, um processo que acaba de ser encerrado ainda segura a pasta por um instante. Só se
  // ela não sai, o Node espera e tenta de novo.
  t.after(() => rmSync(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  const ambiente = ambienteLimpo();
  return {
    pasta,
    ambiente,
    git: (...argumentos) =>
      execFileSync("git", argumentos, { cwd: pasta, env: ambiente, encoding: "utf8" }),
  };
};

/**
 * Cria um repositório Git vazio numa pasta temporária.
 *
 * @param {import("node:test").TestContext} t O contexto do teste, que agenda a limpeza.
 * @returns {ReturnType<typeof criarPastaTemporaria>} O mesmo que `criarPastaTemporaria`.
 */
export const criarRepositorio = (t) => {
  const repositorio = criarPastaTemporaria(t);
  repositorio.git("init", "--quiet");
  return repositorio;
};
