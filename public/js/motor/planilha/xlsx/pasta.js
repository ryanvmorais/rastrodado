/**
 * @file A pasta de trabalho de um XLSX: que abas ela tem e em que parte do ZIP estão elas e a
 * lista de textos.
 *
 * O caminho é o das relações: a raiz do ZIP aponta a pasta, e a pasta aponta as outras. O nome da
 * parte nunca é presumido, porque cada programa escolhe o seu.
 */

// @ts-check

import { ArquivoRecusado, FalhaDeLeitura } from "../avisos.js";
import { desfazerEscape } from "./textos.js";
import { criarLeitorDeXml, lerAtributo } from "./xml.js";

/** @import { Limites } from "../limites.js" */
/** @import { OuvinteDeXml } from "./xml.js" */
/** @import { Entrada, Zip } from "./zip.js" */

// O estado da aba que aparece, e o de quando o arquivo não diz nenhum.
const VISIVEL = "visible";

/**
 * @typedef {object} Relacao
 * @property {string | null} id Como a parte de origem a cita.
 * @property {string} tipo O fim do endereço que diz o tipo, como `worksheet`: o começo dele muda
 *   entre as duas variantes do padrão.
 * @property {string} alvo O caminho da outra parte dentro do ZIP.
 */

/**
 * @typedef {object} Aba
 * @property {number} posicao A posição dela na pasta, a partir de 1.
 * @property {string | null} nome O nome; `null` se o arquivo não o traz.
 * @property {boolean} oculta `true` também para a que só um programa consegue reexibir.
 * @property {Entrada | undefined} entrada A parte com as células; `undefined` se ela não está no
 *   arquivo.
 */

/**
 * @typedef {object} Pasta
 * @property {Aba[]} abas As abas, na ordem em que o programa as mostra.
 * @property {Entrada | undefined} textos A parte com a lista de textos; `undefined` se o arquivo
 *   não tem uma.
 */

/**
 * Lê uma parte de estrutura do começo ao fim, olhando só os elementos que abrem.
 *
 * @param {Zip} zip O arquivo.
 * @param {Entrada} entrada A parte.
 * @param {Limites} limites Os limites da leitura.
 * @param {OuvinteDeXml["aoAbrir"]} aoAbrir Recebe cada elemento.
 */
const percorrer = async (zip, entrada, limites, aoAbrir) => {
  const leitor = criarLeitorDeXml({ aoAbrir, aoLerTexto: () => {}, aoFechar: () => {} }, limites);
  for await (const texto of zip.lerEstrutura(entrada)) leitor.ler(texto);
  leitor.terminar();
};

/**
 * Resolve o alvo de uma relação.
 *
 * @param {string} origem O caminho da parte que aponta; vazio na raiz do ZIP.
 * @param {string} alvo O alvo como está no arquivo: a partir da pasta da origem ou, com uma barra
 *   na frente, a partir da raiz. A barra pode ser a invertida, como nos nomes do ZIP.
 * @returns {string} O caminho dentro do ZIP.
 */
const resolverAlvo = (origem, alvo) => {
  const comBarras = alvo.replaceAll("\\", "/");
  const pedacos = comBarras.startsWith("/") ? [] : origem.split("/").slice(0, -1);
  for (const pedaco of comBarras.split("/")) {
    if (pedaco === "..") pedacos.pop();
    else if (pedaco !== "" && pedaco !== ".") pedacos.push(pedaco);
  }
  return pedacos.join("/");
};

/**
 * Lê as relações de uma parte.
 *
 * @param {Zip} zip O arquivo.
 * @param {string} origem O caminho dela; vazio para as da raiz do ZIP.
 * @param {Limites} limites Os limites da leitura.
 * @returns {Promise<Relacao[]>} As relações; nenhuma, se a parte não tem.
 */
const lerRelacoes = async (zip, origem, limites) => {
  const fimDaPasta = origem.lastIndexOf("/") + 1;
  const caminho = `${origem.slice(0, fimDaPasta)}_rels/${origem.slice(fimDaPasta)}.rels`;
  const entrada = zip.achar(caminho);
  /** @type {Relacao[]} */
  const relacoes = [];
  if (!entrada) return relacoes;

  await percorrer(zip, entrada, limites, (nome, atributos) => {
    if (nome !== "Relationship") return;
    const tipo = lerAtributo(atributos, "Type") ?? "";
    relacoes.push({
      id: lerAtributo(atributos, "Id"),
      tipo: tipo.slice(tipo.lastIndexOf("/") + 1),
      alvo: resolverAlvo(origem, lerAtributo(atributos, "Target") ?? ""),
    });
  });
  return relacoes;
};

/**
 * Lê a pasta de trabalho de um XLSX.
 *
 * @param {Zip} zip O arquivo.
 * @param {Limites} limites Os limites da leitura.
 * @returns {Promise<Pasta>} O que ela tem e onde está.
 * @throws {ArquivoRecusado} `tipo-desconhecido`, se o ZIP não é de uma planilha.
 * @throws {FalhaDeLeitura} `parte-corrompida`, se é e a lista de abas não pode ser lida.
 */
export const lerPasta = async (zip, limites) => {
  const daRaiz = await lerRelacoes(zip, "", limites);
  const principal = daRaiz.find(({ tipo }) => tipo === "officeDocument");
  if (!principal) throw new ArquivoRecusado("tipo-desconhecido");
  const pasta = zip.achar(principal.alvo);
  if (!pasta) throw new FalhaDeLeitura("parte-corrompida");

  const relacoes = await lerRelacoes(zip, principal.alvo, limites);
  /** @type {Aba[]} */
  const abas = [];
  let raiz = "";
  await percorrer(zip, pasta, limites, (nome, atributos) => {
    raiz ||= nome;
    // Um documento de texto ou uma apresentação têm a mesma estrutura, com outra raiz.
    if (raiz !== "workbook") throw new ArquivoRecusado("tipo-desconhecido");
    if (nome !== "sheet") return;
    const id = lerAtributo(atributos, ":id");
    const relacao = relacoes.find((candidata) => candidata.id === id);
    const nomeGravado = lerAtributo(atributos, "name");
    abas.push({
      posicao: abas.length + 1,
      nome: nomeGravado && desfazerEscape(nomeGravado),
      // `hidden` ou `veryHidden`.
      oculta: (lerAtributo(atributos, "state") ?? VISIVEL) !== VISIVEL,
      entrada: relacao && zip.achar(relacao.alvo),
    });
  });
  // Toda planilha tem pelo menos uma aba.
  if (abas.length === 0) throw new FalhaDeLeitura("parte-corrompida");

  const dosTextos = relacoes.find(({ tipo }) => tipo === "sharedStrings");
  return { abas, textos: dosTextos && zip.achar(dosTextos.alvo) };
};
