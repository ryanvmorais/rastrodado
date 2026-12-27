/**
 * @file Lê o texto de um workflow do GitHub Actions para os testes dele.
 *
 * Um workflow de publicação só roda de verdade depois do merge, e por isso o teste fixa o texto.
 * Não há leitor de YAML, que seria uma dependência só para isto: estes leitores contam com a forma
 * dos arquivos daqui, com o recuo de dois espaços e nenhuma chave entre aspas. Os casos que provam
 * que eles enxergam o que devem estão em `test/deploy.test.js`.
 */

// @ts-check

/**
 * Tira as linhas de comentário, para os testes não casarem com a explicação do workflow.
 *
 * @param {string} texto O workflow.
 * @returns {string} O texto sem as linhas que começam com `#`.
 */
export const semComentarios = (texto) =>
  texto
    .split("\n")
    .filter((linha) => !linha.trimStart().startsWith("#"))
    .join("\n");

/**
 * Separa um trecho em linhas, sem o recuo.
 *
 * @param {string | undefined} trecho O trecho; `undefined` se ele não foi achado.
 * @returns {string[]} As linhas; uma só, vazia, se não há trecho.
 */
export const linhasDe = (trecho = "") =>
  trecho
    .trimEnd()
    .split("\n")
    .map((linha) => linha.trim());

/**
 * Lista as chaves que um texto tem num recuo.
 *
 * @param {string} texto O trecho do workflow.
 * @param {number} recuo Quantos espaços vêm antes da chave.
 * @returns {string[]} As chaves, na ordem do arquivo.
 */
export const chavesDe = (texto, recuo) =>
  [...texto.matchAll(new RegExp(`^ {${recuo}}([\\w-]+):`, "gm"))].map(([, chave = ""]) => chave);

/**
 * Lista os gatilhos do bloco `on:`.
 *
 * @param {string} texto O workflow sem comentários.
 * @returns {string[]} Os nomes, na ordem do arquivo.
 */
export const gatilhosDe = (texto) =>
  chavesDe(/^on:\n((?: {2}.*\n|\n)+)/m.exec(texto)?.[1] ?? "", 2);

/**
 * Divide os jobs em passos, na ordem do arquivo. Corta em toda linha `- ` com seis espaços, e não
 * só em `- name:`, que grudaria um passo sem nome no anterior e o esconderia dos testes.
 *
 * @param {string} texto O workflow sem comentários.
 * @returns {string[]} O texto de cada passo, a partir da primeira chave.
 */
export const passosDe = (texto) =>
  texto.split(/^ {2}(?=\w+:$)/m).flatMap((job) => job.split(/^ {6}- /m).slice(1));

/**
 * Lê o nome de um passo, que precisa ser a primeira chave dele.
 *
 * @param {string} texto O texto do passo.
 * @returns {string | undefined} O nome; `undefined` se o passo não começa por ele.
 */
export const nomeDe = (texto) => /^name: (.*)/.exec(texto)?.[1];

/**
 * Lê uma variável do bloco `env:` de topo.
 *
 * @param {string} texto O workflow sem comentários.
 * @param {string} nome A variável.
 * @returns {string | undefined} O valor, sem aspas; `undefined` se ela falta.
 */
export const variavelDe = (texto, nome) =>
  new RegExp(`^ {2}${nome}: "?([^"\\n]+)"?$`, "m").exec(texto)?.[1];

/**
 * Lista todos os blocos `env:`, de qualquer nível.
 *
 * @param {string} texto O workflow sem comentários.
 * @returns {string[][]} As linhas de cada bloco, na ordem do arquivo. Num escrito em uma linha só,
 *   é ela, com as chaves.
 */
export const ambientesDe = (texto) =>
  [...texto.matchAll(/^( *)env:(.*)\n((?:\1 {2}.*\n?)*)/gm)].map(([, , naLinha = "", abaixo]) =>
    naLinha.trim() === "" ? linhasDe(abaixo) : linhasDe(naLinha),
  );

// Toda forma de citar um segredo: em qualquer caixa, seguida de ponto, de colchete ou de nada
// (`toJSON(secrets)` entrega todos).
export const SEGREDO = /\bsecrets\b/gi;

// Toda forma de citar o token do GitHub. `GH_TOKEN` e `CLOUDFLARE_API_TOKEN` não casam, porque o
// `_` faz parte da palavra.
export const TOKEN_DO_GITHUB = /\btoken\b/gi;

// O YAML aceita `"env":` no lugar de `env:`.
export const CHAVE_ENTRE_ASPAS = /^\s*(?:- )?(["']).*?\1\s*:/m;
