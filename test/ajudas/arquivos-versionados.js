/**
 * @file Lê os arquivos versionados a partir do índice do Git, para as guardas de conteúdo.
 *
 * A lista e o conteúdo vêm do índice, e não da pasta: é o que o próximo commit vai levar. Num
 * commit parcial os dois diferem, e ler a pasta deixaria passar um dado já corrigido no editor,
 * mas ainda presente no que foi adicionado.
 */

// @ts-check

import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// Relativa a este arquivo (e não ao diretório atual), para os testes rodarem de qualquer pasta.
const RAIZ = fileURLToPath(new URL("../../", import.meta.url));

// O mesmo texto explica o pulo na saída do teste e o erro no CI.
const SEM_GIT = "sem repositório Git nesta pasta: nada a conferir";

// Em byte, porque a saída do Git é lida antes de virar texto: um arquivo pode ser binário.
const QUEBRA_DE_LINHA = 0x0a;

/**
 * @typedef {object} ArquivoVersionado
 * @property {string} caminho O caminho relativo à raiz, com `/`.
 * @property {Buffer} conteudo Os bytes que estão no índice.
 */

/**
 * @typedef {object} Leitura
 * @property {ArquivoVersionado[]} arquivos Os arquivos do índice; vazio quando há `pulo`.
 * @property {string | false} pulo O motivo de não haver o que ler, pronto para o `skip` do teste.
 */

/**
 * Separa a saída do `git cat-file --batch`: para cada objeto pedido, uma linha
 * `<objeto> blob <tamanho>`, os bytes e uma quebra de linha.
 *
 * @param {Buffer} saida A saída do comando.
 * @param {string[]} caminhos Os caminhos, na ordem em que os objetos foram pedidos.
 * @returns {ArquivoVersionado[]} Os arquivos, na mesma ordem.
 * @throws {Error} Se um objeto não veio como conteúdo de arquivo.
 */
const separarObjetos = (saida, caminhos) => {
  let posicao = 0;
  return caminhos.map((caminho) => {
    const fimDoCabecalho = saida.indexOf(QUEBRA_DE_LINHA, posicao);
    const cabecalho = saida.toString("utf8", posicao, fimDoCabecalho);
    const tamanho = / blob (\d+)$/.exec(cabecalho)?.[1];
    // Sem o tamanho, tudo o que vem depois seria lido fora do lugar.
    if (tamanho === undefined) {
      throw new Error(`O Git não devolveu o conteúdo de ${caminho}: ${cabecalho}`);
    }
    const inicio = fimDoCabecalho + 1;
    const fim = inicio + Number(tamanho);
    posicao = fim + 1;
    return { caminho, conteudo: saida.subarray(inicio, fim) };
  });
};

/**
 * Lê a lista e o conteúdo dos arquivos do índice.
 *
 * Fora de um clone (um zip baixado, por exemplo) não há `.git`, e a leitura devolve o motivo do
 * pulo. No CI a falta do `.git` é erro: um pulo ali deixaria o portão verde sem conferir nada.
 * Dentro de um clone, um `git` que falha derruba o teste com o erro dele.
 *
 * @param {object} [opcoes] O que muda de um repositório para outro.
 * @param {string} [opcoes.raiz] A pasta do repositório; a deste projeto, se omitida.
 * @param {NodeJS.ProcessEnv} [opcoes.ambiente] As variáveis de ambiente. As do processo, se
 *   omitidas: no hook, o `GIT_INDEX_FILE` delas aponta para o índice do commit em curso.
 * @returns {Leitura} Os arquivos, ou o motivo do pulo.
 * @throws {Error} Se falta o `.git` no CI, ou se o Git falha.
 */
export const lerVersionados = ({ raiz = RAIZ, ambiente = process.env } = {}) => {
  if (!existsSync(join(raiz, ".git"))) {
    if (ambiente.CI) throw new Error(`No CI as guardas de conteúdo não podem pular: ${SEM_GIT}`);
    return { arquivos: [], pulo: SEM_GIT };
  }

  // Sem teto de saída: o do Node é de 1 MB, e um repositório passa disso.
  const opcoes = { cwd: raiz, env: ambiente, maxBuffer: Infinity };

  // Cada item é `<modo> <objeto> <estágio>\t<caminho>`; o `-z` separa por byte zero e devolve o
  // caminho com acento sem escapar.
  const itens = execFileSync("git", ["ls-files", "--stage", "-z"], opcoes)
    .toString("utf8")
    .split("\0")
    .filter(Boolean)
    .map((item) => {
      const [dados = "", caminho = ""] = item.split("\t", 2);
      return { objeto: dados.split(" ")[1], caminho };
    });

  const saida = execFileSync("git", ["cat-file", "--batch"], {
    ...opcoes,
    input: itens.map(({ objeto }) => `${objeto}\n`).join(""),
  });
  return {
    arquivos: separarObjetos(
      saida,
      itens.map(({ caminho }) => caminho),
    ),
    pulo: false,
  };
};
