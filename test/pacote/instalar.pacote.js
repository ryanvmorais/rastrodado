/**
 * @file Teste do pacote: montado do repositório, instalado sem rede numa pasta vazia e usado numa
 * planilha.
 *
 * Só aqui aparece um módulo que o comando importa e a lista `files` do `package.json` esqueceu: no
 * repositório ele está ali ao lado. Fica fora do `pnpm test`, porque depende do npm e leva alguns
 * segundos.
 */

// @ts-check

import assert from "node:assert/strict";
import { execSync, spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";

import { montarCpfs, pontuarCpf } from "../ajudas/montar-documentos.js";
import { criarPastaTemporaria } from "../ajudas/repositorio-temporario.js";
import { gravarArquivos, rodarComando } from "../ajudas/rodar-comando.js";

const RAIZ = new URL("../../", import.meta.url);

// O npm os põe em todo pacote, sem que a lista `files` os cite.
const SEMPRE = ["LICENSE", "README.en.md", "README.md", "package.json"];

const { version: versao } = JSON.parse(readFileSync(new URL("package.json", RAIZ), "utf8"));

const [A = ""] = montarCpfs(1).map(pontuarCpf);

/**
 * Lista os módulos que o comando carrega, seguindo os imports a partir do que o sistema chama.
 *
 * @returns {string[]} O caminho de cada um, a partir da raiz do repositório.
 */
const listarModulos = () => {
  const vistos = new Set();
  const fila = [new URL("cli/rastrodado.js", RAIZ).href];
  for (const endereco of fila) {
    if (vistos.has(endereco)) continue;
    vistos.add(endereco);
    const codigo = readFileSync(new URL(endereco), "utf8");
    // O `}` abre a última linha de um import dividido em várias. Os `@import` do JSDoc, que são só
    // tipos, começam com a barra do comentário e ficam de fora.
    for (const [, caminho = ""] of codigo.matchAll(
      /^(?:import |export |\} from).*"(\.[^"]+)";$/gm,
    )) {
      fila.push(new URL(caminho, endereco).href);
    }
  }
  return [...vistos].map((endereco) => endereco.slice(RAIZ.href.length));
};

/**
 * Lista os arquivos de uma pasta e das que estão dentro dela.
 *
 * @param {string} pasta O endereço da pasta.
 * @returns {string[]} O caminho de cada um, a partir dela e com a barra comum.
 */
const listarArquivos = (pasta) =>
  readdirSync(pasta, { recursive: true, withFileTypes: true })
    .filter((entrada) => entrada.isFile())
    .map((entrada) => relative(pasta, join(entrada.parentPath, entrada.name)))
    .map((caminho) => caminho.split(sep).join("/"));

it("o pacote se monta e se instala sem rede", async (t) => {
  const pasta = gravarArquivos(t, { "clientes.csv": `CPF\n${A}\n` });
  const guardados = criarPastaTemporaria(t);
  const ambiente = {
    // Sem o que o pnpm exporta aos scripts, que o npm leria como configuração dele.
    ...Object.fromEntries(
      Object.entries(guardados.ambiente).filter(([nome]) => !/^p?npm_/i.test(nome)),
    ),
    // Sem rede e com os guardados vazios, uma dependência qualquer derruba a instalação.
    npm_config_offline: "true",
    npm_config_cache: guardados.pasta,
    npm_config_audit: "false",
    npm_config_update_notifier: "false",
    npm_config_pack_destination: pasta,
  };
  // Um texto só, para o sistema achar o `npm.cmd` no Windows. Os caminhos vão pelo ambiente e
  // pela pasta atual, e nenhum precisa de aspas.
  execSync("npm pack", { cwd: fileURLToPath(RAIZ), env: ambiente, stdio: "pipe" });
  // Com o `--prefix`, o npm não procura um projeto nas pastas de cima.
  execSync(`npm install --prefix . ./rastrodado-${versao}.tgz`, {
    cwd: pasta,
    env: ambiente,
    stdio: "pipe",
  });

  await t.test("analisa uma planilha pelo nome do comando, como no repositório", async () => {
    const { status, stdout, stderr } = spawnSync(
      `${join("node_modules", ".bin", "rastrodado")} clientes.csv`,
      { cwd: pasta, env: ambiente, encoding: "utf8", shell: true },
    );

    assert.equal(status, 1);
    assert.deepEqual(
      { codigo: status, saida: stdout, erro: stderr },
      await rodarComando(pasta, ["clientes.csv"]),
    );
  });

  await t.test("tem só os módulos que o comando carrega, a licença e a documentação", () => {
    const instalados = listarArquivos(join(pasta, "node_modules", "rastrodado"));

    assert.deepEqual(instalados.sort(), [...listarModulos(), ...SEMPRE].sort());
  });

  await t.test("não pede nenhuma dependência", () => {
    const manifesto = JSON.parse(
      readFileSync(join(pasta, "node_modules", "rastrodado", "package.json"), "utf8"),
    );

    // Uma obrigatória derruba a instalação sem rede. Uma opcional não: só o manifesto a mostra.
    assert.deepEqual(
      Object.keys(manifesto).filter((campo) => /dependencies$/i.test(campo)),
      ["devDependencies"],
    );
  });
});
