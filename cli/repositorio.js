/**
 * @file Confere o caminho indicado com `--historico` e abre o repositório.
 */

// @ts-check

import { stat } from "node:fs";
import { resolve } from "node:path";
import { promisify } from "node:util";

import { escreverCaminho } from "./caminhos.js";
import { motivoDaFalha } from "./escolher.js";
import { criarGit, FalhaDoGit, juntarSaida, perguntarVersao } from "./git.js";
import { escreverNaoAberto } from "./relatorio.js";

/** @import { Stats } from "node:fs" */
/** @import { AmbienteDoGit, Git, MotivoDaFalha } from "./git.js" */

const descrever = promisify(stat);

// A mais antiga em que as travas da rede foram conferidas. É a do Debian 12.
const GIT_MINIMO = { maior: 2, menor: 39 };
const PRECISA_DO_GIT = `A opção --historico precisa do Git ${GIT_MINIMO.maior}.${GIT_MINIMO.menor} ou mais novo`;

/**
 * Uma frase para cada falha do Git ao abrir o repositório.
 *
 * @type {Readonly<Record<MotivoDaFalha, (caminho: string) => string>>}
 */
const FALHAS = {
  "nao-rodou": () => `${PRECISA_DO_GIT}, e ele não foi encontrado.`,
  "nao-e-repositorio": (caminho) => `${caminho} não é um repositório do Git.`,
  recusado: (caminho) =>
    `O Git se recusou a abrir ${caminho}, porque ele pode ser de outro usuário deste computador. Se você confia nele, veja a opção safe.directory na documentação do Git.`,
  outro: (caminho) => `O Git não conseguiu ler ${caminho}. Confira o repositório com git fsck.`,
};

/**
 * Confere a versão do Git.
 *
 * @param {AmbienteDoGit} ambiente De onde ele roda.
 * @returns {Promise<string | null>} A mensagem do erro, ou `null` se a versão serve.
 */
const conferirVersao = async (ambiente) => {
  /** @type {string} */
  let resposta;
  try {
    resposta = await perguntarVersao(ambiente);
  } catch (erro) {
    if (!(erro instanceof FalhaDoGit)) throw erro;
    // Também o `git` que existe e não roda: num macOS sem as ferramentas da Apple, ele só avisa que
    // elas faltam.
    return FALHAS["nao-rodou"]("");
  }
  const [versao = "", maior, menor] = /(\d+)\.(\d+)(?:\.\d+)?/.exec(resposta) ?? [];
  if (versao === "") return FALHAS["nao-rodou"]("");
  const serve =
    Number(maior) > GIT_MINIMO.maior ||
    (Number(maior) === GIT_MINIMO.maior && Number(menor) >= GIT_MINIMO.menor);
  return serve ? null : `${PRECISA_DO_GIT}. Este é o ${versao}.`;
};

/**
 * Diz se um clone é parcial, isto é, se ficou combinado com a origem que algo podia faltar nele.
 *
 * @param {Git} git O Git, preso ao repositório.
 * @returns {Promise<boolean>} `true` se é. Um conteúdo que falta em outro repositório é um dano.
 */
const ehParcial = async (git) => {
  // As duas marcas que um clone assim pode ter: a de cada origem e a de versões antigas do Git.
  const marcas = String.raw`^(remote\..*\.partialclonefilter|extensions\.partialclone)$`;
  try {
    return (
      (await juntarSaida(git.perguntar(["config", "--name-only", "--get-regexp", marcas]))) !== ""
    );
  } catch (erro) {
    if (!(erro instanceof FalhaDoGit)) throw erro;
    // Sem nenhuma, o Git termina com erro.
    return false;
  }
};

/**
 * Abre o repositório indicado.
 *
 * @param {string} caminho O caminho, como foi escrito.
 * @param {AmbienteDoGit & { pasta: string }} ambiente De onde o Git roda, e a pasta atual.
 * @returns {Promise<{ git: Git, raso: boolean, parcial: boolean } | { erro: string }>} O Git preso
 *   a ele e se é um clone raso ou parcial, ou a mensagem para a pessoa, sem a quebra do fim.
 */
export const conferirRepositorio = async (caminho, { pasta, ...ambiente }) => {
  const escrito = escreverCaminho(caminho);
  const endereco = resolve(pasta, caminho);
  /** @type {Stats} */
  let estado;
  try {
    estado = await descrever(endereco);
  } catch (erro) {
    return { erro: escreverNaoAberto(motivoDaFalha(erro), escrito) };
  }
  if (!estado.isDirectory()) {
    return { erro: `${escrito} não é uma pasta. Indique a de um repositório do Git.` };
  }

  const erroDaVersao = await conferirVersao(ambiente);
  if (erroDaVersao !== null) return { erro: erroDaVersao };

  const git = criarGit(endereco, ambiente);
  /** @type {string} */
  let resposta;
  try {
    resposta = await juntarSaida(
      git.perguntar([
        "rev-parse",
        "--git-dir",
        "--is-inside-git-dir",
        "--is-shallow-repository",
        // Por último: é o único que pode ter uma quebra de linha no meio.
        "--show-prefix",
      ]),
    );
  } catch (erro) {
    if (!(erro instanceof FalhaDoGit)) throw erro;
    return { erro: FALHAS[erro.motivo](escrito) };
  }
  const [pastaDoGit, dentroDela, raso, ...prefixo] = resposta.split("\n");
  // Num repositório bare e na própria `.git`, a raiz é a pasta do Git. Nos outros, a de trabalho.
  const ehRaiz = dentroDela === "true" ? pastaDoGit === "." : prefixo.join("") === "";
  if (!ehRaiz) {
    return {
      erro: `${escrito} está dentro de um repositório, mas não é a raiz dele. Indique a raiz: o histórico é analisado inteiro.`,
    };
  }
  return { git, raso: raso === "true", parcial: await ehParcial(git) };
};
