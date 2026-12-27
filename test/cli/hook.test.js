/**
 * @file Testes do comando como barreira de um commit.
 *
 * O commit é de verdade, num repositório temporário, com um hook escrito à mão. A instalação pelo
 * framework `pre-commit` pede a rede e é ensaiada à mão: aqui, o `.pre-commit-hooks.yaml` é só
 * conferido. Ele é lido como texto, porque um leitor de YAML seria uma dependência só para isto.
 */

// @ts-check

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { montarCpfs, pontuarCpf } from "../ajudas/montar-documentos.js";
import { criarRepositorio } from "../ajudas/repositorio-temporario.js";

const RAIZ = new URL("../../", import.meta.url);

const [A = ""] = montarCpfs(1).map(pontuarCpf);

/**
 * Lê o valor de uma chave do `.pre-commit-hooks.yaml`, que tem um hook só.
 *
 * @param {string} chave O nome dela.
 * @returns {string} O valor, como está escrito.
 */
const lerDoHook = (chave) => {
  const texto = readFileSync(new URL(".pre-commit-hooks.yaml", RAIZ), "utf8");
  const [, valor] = new RegExp(`^(?:- | {2})${chave}: (.+)$`, "m").exec(texto) ?? [];
  assert.ok(valor, `o .pre-commit-hooks.yaml não tem a chave ${chave}`);
  return valor;
};

const MANIFESTO = JSON.parse(readFileSync(new URL("package.json", RAIZ), "utf8"));

/**
 * Tenta um commit com uma planilha, num repositório cujo hook chama o comando.
 *
 * @param {import("node:test").TestContext} t O contexto do teste.
 * @param {string} nome O nome da planilha.
 * @param {string} conteudo O conteúdo dela.
 * @returns {{ codigo: number | null, erro: string, commits: string }} O código do `git commit`, o
 *   que ele e o hook escreveram, e quantos commits o repositório tem depois.
 */
const tentarCommit = (t, nome, conteudo) => {
  const { pasta, ambiente, git } = criarRepositorio(t);
  const ganchos = join(pasta, ".git", "hooks");
  mkdirSync(ganchos, { recursive: true });
  // Os endereços vão pelo ambiente: no hook, as barras do Windows seriam lidas como escapes.
  writeFileSync(
    join(ganchos, "pre-commit"),
    '#!/bin/sh\ngit diff --cached --name-only -z | xargs -0 "$NODE" "$COMANDO"\n',
    { mode: 0o755 },
  );
  writeFileSync(join(pasta, nome), conteudo);
  git("add", ".");

  const { status, stderr } = spawnSync(
    "git",
    ["-c", "user.name=teste", "-c", "user.email=teste@example.com", "commit", "-qm", "planilha"],
    {
      cwd: pasta,
      env: {
        ...ambiente,
        NODE: process.execPath,
        COMANDO: fileURLToPath(new URL("cli/rastrodado.js", RAIZ)),
      },
      encoding: "utf8",
    },
  );
  return { codigo: status, erro: stderr, commits: git("rev-list", "--all", "--count").trim() };
};

describe("um commit com o comando no hook", () => {
  it("com uma planilha sem dado pessoal, é aceito", (t) => {
    const { codigo, erro, commits } = tentarCommit(t, "estoque.csv", "Produto\nLápis\n");

    assert.match(erro, /^1 planilha, sem nenhum dos dados procurados\.$/m);
    assert.deepEqual([codigo, commits], [0, "1"]);
  });

  for (const { caso, nome, conteudo, motivo } of [
    {
      caso: "um CPF",
      nome: "clientes de março.csv",
      conteudo: `CPF\n${A}\n`,
      motivo: /^- coluna A \(CPF\): 1 de CPF\./m,
    },
    {
      caso: "uma planilha que não pôde ser lida",
      nome: "quebrada.xlsx",
      conteudo: "PK\u0003\u0004",
      motivo: /^Não foi lido\. O arquivo está danificado ou incompleto\./m,
    },
  ]) {
    it(`com ${caso}, é recusado, e o motivo aparece`, (t) => {
      const { codigo, erro, commits } = tentarCommit(t, nome, conteudo);

      assert.match(erro, motivo);
      assert.deepEqual([codigo, commits], [1, "0"]);
    });
  }
});

describe("o hook que o framework pre-commit instala", () => {
  it("analisa todas as planilhas do commit de uma vez", () => {
    assert.equal(lerDoHook("require_serial"), "true");
  });

  it("chama o comando do pacote", () => {
    assert.deepEqual([lerDoHook("entry"), lerDoHook("language")], ["rastrodado", "node"]);
    assert.deepEqual(Object.keys(MANIFESTO.bin), ["rastrodado"]);
  });

  it("não faz o npm instalar as ferramentas de desenvolvimento", () => {
    // Ao instalar de um repositório do Git, o npm as instala antes se um destes existe.
    const gatilhos = ["prepare", "prepack", "preinstall", "install", "postinstall", "build"];

    assert.deepEqual(
      gatilhos.filter((nome) => nome in MANIFESTO.scripts),
      [],
    );
  });

  // Quem lê o filtro é o Python. O `(?i:…)` dele vira a opção `i`, porque o Node 24 o aceita, mas,
  // com esta lista de extensões, não casa "CLIENTES.XLSX".
  const escrito = lerDoHook("files");
  const semModificador = escrito.replace("(?i:", "(?:");
  const filtro = new RegExp(semModificador, semModificador === escrito ? "" : "i");

  for (const extensao of ["csv", "tsv", "xlsx", "xlsm", "xls", "xlsb", "ods"]) {
    it(`recebe os .${extensao}, também em maiúsculas e em pastas`, () => {
      assert.match(`dados/clientes.${extensao}`, filtro);
      assert.match(`CLIENTES.${extensao.toUpperCase()}`, filtro);
    });
  }

  for (const nome of ["notas.txt", "clientes.csv.gz", "csv", "clientes_csv", "clientes.xlsxx"]) {
    it(`não recebe ${nome}`, () => {
      assert.doesNotMatch(nome, filtro);
    });
  }
});
