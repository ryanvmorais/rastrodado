/**
 * @file Ajuda dos testes do histórico: monta um repositório com os commits pedidos, de datas e
 * autores fixos, e um `git` de mentira para o que não dá para ter na máquina.
 *
 * Os commits entram pelo `fast-import`, sem passar pelo disco: assim, em qualquer sistema, um
 * caminho pode ter aspas ou uma quebra de linha, e a pasta de trabalho fica vazia. O que o comando
 * achar veio dos commits.
 */

// @ts-check

import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { delimiter, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

import { ambienteLimpo, criarPastaTemporaria } from "./repositorio-temporario.js";

const NO_WINDOWS = process.platform === "win32";

// Meio-dia no fuso do commit, para a data não mudar com a da máquina.
const PRIMEIRA_DATA = Date.UTC(2026, 0, 5, 15) / 1000;
const FUSO = "-0300";
const UM_DIA = 24 * 60 * 60;

/**
 * O que fica num caminho; `null` o apaga.
 *
 * @typedef {string | Uint8Array | null | { link: string } | { submodulo: string }
 *   | { executavel: string }} Conteudo
 */

/**
 * Um commit a montar.
 *
 * @typedef {object} Commit
 * @property {Record<string, Conteudo>} arquivos O que ele muda em cada caminho; `null` apaga. O
 *   resto continua como no primeiro pai.
 * @property {string} [ramo="refs/heads/main"] A referência que passa a apontar para ele.
 * @property {number[]} [pais] A posição de cada pai na lista; sem isto, o commit anterior.
 * @property {number} [dia] Quantos dias depois de 05/01/2026; sem isto, a posição dele na lista.
 * @property {string} [autor="Pessoa Inventada <pessoa@exemplo.invalid>"] Quem o fez.
 * @property {string} [mensagem="commit"] A mensagem.
 */

/**
 * Um repositório montado.
 *
 * @typedef {object} Historico
 * @property {string} pasta O endereço dele.
 * @property {string[]} commits O hash de cada commit, na ordem da lista.
 * @property {(...argumentos: string[]) => string} git Roda o Git nele e devolve a saída.
 * @property {(entrada: string, ...argumentos: string[]) => string} gitCom O mesmo, com algo na
 *   entrada padrão.
 */

/**
 * Escreve um caminho na forma que o `fast-import` lê.
 *
 * @param {string} caminho O caminho.
 * @returns {string} Entre aspas, com o que as fecharia escapado.
 */
const citar = (caminho) =>
  `"${caminho.replaceAll("\\", "\\\\").replaceAll('"', '\\"').replaceAll("\n", "\\n")}"`;

/**
 * Escreve um bloco de dados.
 *
 * @param {string | Uint8Array} dados Os dados.
 * @returns {Buffer} O bloco, com o tamanho antes.
 */
const bloco = (dados) => {
  const bytes = Buffer.from(dados);
  return Buffer.concat([Buffer.from(`data ${bytes.length}\n`), bytes, Buffer.from("\n")]);
};

/**
 * Escreve o que um commit faz num caminho.
 *
 * @param {string} caminho O caminho.
 * @param {Conteudo} conteudo O que fica nele.
 * @returns {Buffer} A linha, com o conteúdo depois dela.
 */
const mudar = (caminho, conteudo) => {
  const nome = citar(caminho);
  if (conteudo === null) return Buffer.from(`D ${nome}\n`);
  if (typeof conteudo === "object" && "submodulo" in conteudo) {
    return Buffer.from(`M 160000 ${conteudo.submodulo} ${nome}\n`);
  }
  /** @type {(tipo: string, dados: string | Uint8Array) => Buffer} */
  const gravar = (tipo, dados) =>
    Buffer.concat([Buffer.from(`M ${tipo} inline ${nome}\n`), bloco(dados)]);
  if (typeof conteudo === "string" || conteudo instanceof Uint8Array) {
    return gravar("100644", conteudo);
  }
  return "link" in conteudo
    ? gravar("120000", conteudo.link)
    : gravar("100755", conteudo.executavel);
};

/**
 * Monta um repositório numa pasta temporária, apagada no fim do teste.
 *
 * @param {import("node:test").TestContext} t O contexto do teste.
 * @param {readonly Commit[]} [lista=[]] Os commits, um por dia, a partir de 05/01/2026.
 * @param {string} [nome="repositorio"] O nome da pasta dele, dentro da temporária.
 * @returns {Historico} O repositório.
 */
export const montarHistorico = (t, lista = [], nome = "repositorio") => {
  const pasta = join(criarPastaTemporaria(t).pasta, nome);
  mkdirSync(pasta);
  /** @type {Historico["gitCom"]} */
  const gitCom = (entrada, ...argumentos) =>
    execFileSync("git", argumentos, {
      cwd: pasta,
      env: {
        ...ambienteLimpo(),
        GIT_AUTHOR_NAME: "Pessoa Inventada",
        GIT_AUTHOR_EMAIL: "pessoa@exemplo.invalid",
        GIT_AUTHOR_DATE: `${PRIMEIRA_DATA} ${FUSO}`,
        GIT_COMMITTER_NAME: "Pessoa Inventada",
        GIT_COMMITTER_EMAIL: "pessoa@exemplo.invalid",
        GIT_COMMITTER_DATE: `${PRIMEIRA_DATA} ${FUSO}`,
      },
      input: entrada,
      encoding: "utf8",
      // A mensagem de uma falha esperada sujaria a saída dos testes; a exceção já a traz.
      stdio: ["pipe", "pipe", "pipe"],
    });
  /** @type {Historico["git"]} */
  const git = (...argumentos) => gitCom("", ...argumentos);
  git("init", "--quiet", "--initial-branch=main");
  if (lista.length === 0) return { pasta, commits: [], git, gitCom };

  const fluxo = lista.flatMap(
    (
      {
        arquivos,
        ramo = "refs/heads/main",
        pais,
        autor = "Pessoa Inventada <pessoa@exemplo.invalid>",
        mensagem = "commit",
        dia,
      },
      i,
    ) => {
      const [primeiro, ...outros] = pais ?? (i === 0 ? [] : [i - 1]);
      return [
        Buffer.from(
          `commit ${ramo}\nmark :${i + 1}\ncommitter ${autor} ${PRIMEIRA_DATA + (dia ?? i) * UM_DIA} ${FUSO}\n`,
        ),
        bloco(mensagem),
        ...(primeiro === undefined ? [] : [Buffer.from(`from :${primeiro + 1}\n`)]),
        ...outros.map((pai) => Buffer.from(`merge :${pai + 1}\n`)),
        ...Object.entries(arquivos).map(([caminho, conteudo]) => mudar(caminho, conteudo)),
        Buffer.from(`\nget-mark :${i + 1}\n`),
      ];
    },
  );
  const saida = execFileSync(
    "git",
    // No Windows, o Git recusa por padrão os nomes que o disco não aceita. Aqui, nada vai ao disco.
    ["-c", "core.protectNTFS=false", "-c", "core.protectHFS=false", "fast-import", "--quiet"],
    { cwd: pasta, env: ambienteLimpo(), input: Buffer.concat(fluxo), encoding: "utf8" },
  );
  return { pasta, commits: saida.trim().split("\n"), git, gitCom };
};

/**
 * Monta um repositório e um clone dele, na pasta ao lado.
 *
 * @param {import("node:test").TestContext} t O contexto do teste.
 * @param {readonly string[]} opcoes As do `git clone`.
 * @param {readonly Commit[]} commits Os do original.
 * @returns {{ inteiro: Historico, clone: Historico }} Os dois. O `git` do segundo ainda roda no
 *   primeiro.
 */
export const clonarHistorico = (t, opcoes, commits) => {
  const inteiro = montarHistorico(t, commits);
  inteiro.git("config", "uploadpack.allowFilter", "true");
  const pasta = join(dirname(inteiro.pasta), "clone");
  const origem = pathToFileURL(inteiro.pasta).href;
  inteiro.git("clone", "--quiet", "--no-checkout", ...opcoes, origem, pasta);
  return { inteiro, clone: { ...inteiro, pasta } };
};

/**
 * Grava um commit com os arquivos do atual e a data pedida, também uma que o Git não entende.
 *
 * @param {Historico} historico O repositório, com pelo menos um commit.
 * @param {string} data A data, na forma em que o Git a guarda.
 * @returns {string} O hash dele. Nenhuma branch o alcança ainda.
 */
export const gravarCommitComData = ({ git, gitCom }, data) => {
  const arvore = git("rev-parse", "main^{tree}").trim();
  const pessoa = "X <x@exemplo.invalid>";
  return gitCom(
    `tree ${arvore}\nauthor ${pessoa} 1 +0000\ncommitter ${pessoa} ${data}\n\nm\n`,
    ...["hash-object", "-t", "commit", "-w", "--literally", "--stdin"],
  ).trim();
};

/**
 * Guarda no `stash` um commit para cada planilha, do mais antigo ao mais recente.
 *
 * @param {Historico} historico O repositório, com pelo menos um commit.
 * @param {readonly Record<string, string>[]} guardados O que cada um muda.
 * @param {string} [mensagem="guardado"] O nome de cada um.
 * @returns {void}
 */
export const guardarNoStash = ({ git, gitCom }, guardados, mensagem = "guardado") => {
  const base = git("rev-parse", "main").trim();
  for (const arquivos of guardados) {
    git("read-tree", base);
    const indice = git("commit-tree", `${base}^{tree}`, "-p", base, "-m", "indice").trim();
    for (const [caminho, conteudo] of Object.entries(arquivos)) {
      const blob = gitCom(conteudo, "hash-object", "-w", "--stdin").trim();
      git("update-index", "--add", "--cacheinfo", `100644,${blob},${caminho}`);
    }
    const arvore = git("write-tree").trim();
    const guardado = git("commit-tree", arvore, "-p", base, "-p", indice, "-m", mensagem).trim();
    git("stash", "store", "-m", mensagem, guardado);
  }
};

/**
 * Põe numa pasta um programa chamado `git`, que é o próprio Node com um roteiro.
 *
 * @param {import("node:test").TestContext} t O contexto do teste.
 * @param {string} roteiro O que ele roda, em CommonJS. O subcomando está em `subcomando`, e os
 *   argumentos inteiros, em `argumentos`. `chamarOVerdadeiro(variaveis, codigo)` passa a vez ao Git
 *   de verdade, com as variáveis a mais, e termina com o código pedido ou, sem ele, com o do Git.
 * @param {string} [pasta] Onde pôr o programa; sem isto, numa pasta temporária.
 * @returns {NodeJS.ProcessEnv} As variáveis de ambiente em que ele é achado primeiro.
 */
export const plantarGit = (t, roteiro, pasta = criarPastaTemporaria(t).pasta) => {
  if (NO_WINDOWS) copyFileSync(process.execPath, join(pasta, "git.exe"));
  else symlinkSync(process.execPath, join(pasta, "git"));
  const variaveis = ambienteLimpo();
  // No Windows, a variável pode se chamar `Path`.
  const [nome = "PATH", valor = ""] =
    Object.entries(variaveis).find(([variavel]) => /^path$/i.test(variavel)) ?? [];
  const arquivo = join(criarPastaTemporaria(t).pasta, "roteiro.cjs");
  writeFileSync(
    arquivo,
    `const { spawnSync } = require("node:child_process");
const { basename } = require("node:path");
// Quando o comando roda num processo à parte, o Node dele também recebe este roteiro.
if (process.argv0 !== "git") return;
// O Node toma para si o -c e o -C, e resolve o que vem depois como se fosse um arquivo.
const [, chamado = "", ...resto] = process.argv;
const argumentos = [...process.execArgv, basename(chamado), ...resto];
const subcomando = argumentos.find((um, i) => !um.startsWith("-") && !/^-c$/i.test(argumentos[i - 1]));
const chamarOVerdadeiro = (variaveis = {}, codigo = undefined) => {
  const env = { ...process.env, ...variaveis, [${JSON.stringify(nome)}]: ${JSON.stringify(valor)} };
  delete env.NODE_OPTIONS;
  const { status } = spawnSync("git", argumentos, { env, stdio: "inherit" });
  process.exit(codigo ?? status ?? 1);
};
${roteiro}
`,
  );
  return {
    ...variaveis,
    [nome]: `${pasta}${delimiter}${valor}`,
    NODE_OPTIONS: `--require "${arquivo.replaceAll("\\", "/")}"`,
  };
};
