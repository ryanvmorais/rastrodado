/**
 * @file Confere se o repositório está pronto para publicar uma versão do comando no npm; quem o
 * chama é o `publicar.yml`.
 *
 * Uma versão publicada nunca pode ser trocada nem reutilizada, e a tag de um Release imutável
 * também não. O que falta tem de aparecer antes: a tag de outra versão, o `package.json` ainda
 * fechado à publicação, o CHANGELOG sem a seção dela. Só usa módulos do Node e não acessa a rede.
 *
 * Uso, a partir da raiz do repositório: `node scripts/conferir-versao.mjs [tag]`. Sem a tag,
 * confere o resto, para o ensaio que se faz antes de criá-la. O código de saída é 1 se falta algo.
 */

// @ts-check

import { readFileSync } from "node:fs";

// Só `X.Y.Z`. O npm põe na tag `latest` tudo o que o workflow envia, e quem instala sem escolher a
// versão receberia uma prévia.
const VERSAO_ESTAVEL = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/;

// A versão que o `package.json` tinha antes da primeira prévia: tem a forma de uma estável.
const SEM_VERSAO = "0.0.0";

/**
 * Separa o que uma seção do CHANGELOG traz.
 *
 * @param {string} changelog O arquivo inteiro.
 * @param {string} nome O que está entre os colchetes do título.
 * @returns {{ titulo: string, corpo: string } | undefined} O título inteiro e o texto até a seção
 *   seguinte, sem os links do fim do arquivo; `undefined` se ela não existe.
 */
const acharSecao = (changelog, nome) => {
  const secoes = changelog.replace(/^\[[^\]]+\]: .*$/gm, "").split(/^(?=## )/m);
  const secao = secoes.find((texto) => texto.startsWith(`## [${nome}]`));
  if (secao === undefined) return undefined;
  const [titulo = "", ...corpo] = secao.split("\n");
  return { titulo: titulo.trimEnd(), corpo: corpo.join("\n").trim() };
};

/**
 * Lista o que impede a publicação.
 *
 * @param {object} estado O que está no repositório.
 * @param {{ version?: string, private?: boolean }} estado.pacote O `package.json`.
 * @param {string} estado.changelog O `CHANGELOG.md`.
 * @param {string} [estado.tag] A tag do Release; sem ela, ou vazia, não é conferida.
 * @returns {string[]} Um problema por item; vazia se nada falta.
 */
export const acharProblemas = ({ pacote, changelog, tag }) => {
  const versao = pacote.version ?? "";
  const problemas = [];

  if (!VERSAO_ESTAVEL.test(versao) || versao === SEM_VERSAO) {
    problemas.push(`A versão do package.json, "${versao}", não é uma versão X.Y.Z para publicar.`);
  }
  if (pacote.private) {
    problemas.push('O package.json tem "private": true, e o npm recusa a publicação.');
  }
  if (tag && tag !== `v${versao}`) {
    problemas.push(`A tag é ${tag}, e a do package.json seria v${versao}.`);
  }

  const secao = acharSecao(changelog, versao);
  if (secao === undefined) {
    problemas.push(`O CHANGELOG.md não tem a seção [${versao}].`);
  } else if (!/^## \[[^\]]+\] - \d{4}-\d{2}-\d{2}$/.test(secao.titulo)) {
    problemas.push(`No CHANGELOG.md, o título da seção [${versao}] não termina na data.`);
  }
  // O que está ali já está no código da tag, e sairia sem que nenhuma versão o citasse.
  if (acharSecao(changelog, "Unreleased")?.corpo) {
    problemas.push("O [Unreleased] do CHANGELOG.md não está vazio: passe o que há nele à versão.");
  }
  return problemas;
};

// Num Node sem o `import.meta.main`, o script sairia com 0 sem conferir nada, e a versão seguiria.
if (import.meta.main === undefined) {
  throw new Error("A conferência precisa do Node 26 ou mais novo");
}

if (import.meta.main) {
  const pacote = JSON.parse(readFileSync("package.json", "utf8"));
  const problemas = acharProblemas({
    pacote,
    changelog: readFileSync("CHANGELOG.md", "utf8"),
    tag: process.argv[2],
  });
  if (problemas.length > 0) {
    console.error(`Nada foi publicado. O que falta:\n- ${problemas.join("\n- ")}`);
    process.exitCode = 1;
  } else {
    console.log(`Tudo pronto para publicar a ${pacote.version}.`);
  }
}
