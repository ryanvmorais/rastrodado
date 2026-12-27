/**
 * @file A pasta de trabalho de um XLSX: que abas ela tem, em que parte do ZIP estão elas e a lista
 * de textos, e o que o arquivo guarda fora das células.
 *
 * O caminho é o das relações: a raiz do ZIP aponta a pasta, e a pasta aponta as outras. O nome da
 * parte nunca é presumido, porque cada programa escolhe o seu. O que está fora das células não é
 * lido: as relações, e no máximo o desenho da aba, bastam para dizer que ele existe.
 */

// @ts-check

import { ArquivoRecusado, FalhaDeLeitura, LimiteAtingido } from "../avisos.js";
import { desfazerEscape } from "./textos.js";
import { criarLeitorDeXml, lerAtributo } from "./xml.js";

/** @import { Conteudo, OrigemDaCopia, OutroTipoDeAba } from "../avisos.js" */
/** @import { Limites } from "../limites.js" */
/** @import { OuvinteDeXml } from "./xml.js" */
/** @import { Entrada, Zip } from "./zip.js" */

// O estado da aba que aparece, e o de quando o arquivo não diz nenhum.
const VISIVEL = "visible";

/**
 * Os tipos de relação das abas que não são planilha. A de macro tem células, mas são os comandos
 * dela.
 *
 * @type {Map<string | undefined, OutroTipoDeAba>}
 */
const OUTROS_TIPOS_DE_ABA = new Map([
  ["chartsheet", "grafico"],
  ["dialogsheet", "dialogo"],
  ["xlMacrosheet", "macro"],
  ["xlIntlMacrosheet", "macro"],
]);

/**
 * Os tipos de relação das partes que guardam cópia de dados. O cache de uma tabela dinâmica lista
 * valores mesmo se foi salvo sem os registros, e o modelo de dados é a origem de tabelas dinâmicas.
 *
 * @type {Record<OrigemDaCopia, string[]>}
 */
const COPIAS = {
  "tabela-dinamica": ["pivotCacheDefinition", "powerPivotData"],
  "outra-planilha": ["externalLink"],
};

/**
 * O que cada elemento de um desenho mostra. O texto de uma forma é visto à parte, porque a vazia
 * tem os mesmos elementos.
 *
 * @type {Map<string, Conteudo>}
 */
const NO_DESENHO = new Map([
  ["chart", "graficos"],
  ["blip", "imagens"],
  // O traço feito à mão, com caneta ou dedo.
  ["contentPart", "imagens"],
  // O SmartArt, que é feito de caixas com texto.
  ["relIds", "caixas-de-texto"],
]);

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
 * @property {OutroTipoDeAba | null} outroTipo O que ela é, se não é uma planilha.
 * @property {Entrada | undefined} entrada A parte com as células; `undefined` se ela não está no
 *   arquivo.
 */

/**
 * @typedef {object} Pasta
 * @property {Aba[]} abas As abas, na ordem em que o programa as mostra.
 * @property {Entrada | undefined} textos A parte com a lista de textos; `undefined` se o arquivo
 *   não tem uma.
 * @property {boolean} temImagensNasCelulas `true` se alguma célula do arquivo tem uma imagem no
 *   lugar do valor.
 * @property {OrigemDaCopia[]} copias De onde vêm os dados que ele guarda fora das abas.
 */

/**
 * Lê uma parte de estrutura do começo ao fim.
 *
 * @param {Zip} zip O arquivo.
 * @param {Entrada} entrada A parte.
 * @param {Limites} limites Os limites da leitura.
 * @param {Partial<OuvinteDeXml>} ouvinte Recebe o que lhe interessa dela.
 * @returns {Promise<void>} Quando ela terminou.
 */
const percorrer = async (zip, entrada, limites, ouvinte) => {
  const leitor = criarLeitorDeXml(
    { aoAbrir: () => {}, aoLerTexto: () => {}, aoFechar: () => {}, ...ouvinte },
    limites,
  );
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

  await percorrer(zip, entrada, limites, {
    aoAbrir: (nome, atributos) => {
      if (nome !== "Relationship") return;
      const tipo = lerAtributo(atributos, "Type") ?? "";
      relacoes.push({
        id: lerAtributo(atributos, "Id"),
        tipo: tipo.slice(tipo.lastIndexOf("/") + 1),
        alvo: resolverAlvo(origem, lerAtributo(atributos, "Target") ?? ""),
      });
    },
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
 * @throws {LimiteAtingido} Se ela tem abas demais.
 */
export const lerPasta = async (zip, limites) => {
  const daRaiz = await lerRelacoes(zip, "", limites);
  const principal = daRaiz.find(({ tipo }) => tipo === "officeDocument");
  if (!principal) throw new ArquivoRecusado("tipo-desconhecido");
  const pasta = zip.achar(principal.alvo);
  if (!pasta) throw new FalhaDeLeitura("parte-corrompida");

  const relacoes = await lerRelacoes(zip, principal.alvo, limites);
  // Procurar cada aba na lista inteira multiplicaria uma quantidade pela outra. Com o `id`
  // repetido, vale a primeira relação.
  /** @type {Map<string | null, Relacao>} */
  const porId = new Map();
  for (const relacao of relacoes) {
    if (!porId.has(relacao.id)) porId.set(relacao.id, relacao);
  }
  /** @type {Aba[]} */
  const abas = [];
  let raiz = "";
  await percorrer(zip, pasta, limites, {
    aoAbrir: (nome, atributos) => {
      raiz ||= nome;
      // Um documento de texto ou uma apresentação têm a mesma estrutura, com outra raiz.
      if (raiz !== "workbook") throw new ArquivoRecusado("tipo-desconhecido");
      if (nome !== "sheet") return;
      if (abas.length >= limites.abas) throw new LimiteAtingido("abas");
      const relacao = porId.get(lerAtributo(atributos, ":id"));
      const nomeGravado = lerAtributo(atributos, "name");
      abas.push({
        posicao: abas.length + 1,
        nome: nomeGravado && desfazerEscape(nomeGravado),
        // `hidden` ou `veryHidden`.
        oculta: (lerAtributo(atributos, "state") ?? VISIVEL) !== VISIVEL,
        outroTipo: OUTROS_TIPOS_DE_ABA.get(relacao?.tipo) ?? null,
        entrada: relacao && zip.achar(relacao.alvo),
      });
    },
  });
  // Toda planilha tem pelo menos uma aba.
  if (abas.length === 0) throw new FalhaDeLeitura("parte-corrompida");

  const dosTextos = relacoes.find(({ tipo }) => tipo === "sharedStrings");
  const origens = /** @type {OrigemDaCopia[]} */ (Object.keys(COPIAS));
  return {
    abas,
    textos: dosTextos && zip.achar(dosTextos.alvo),
    temImagensNasCelulas: relacoes.some(({ tipo }) => tipo === "richValueRel"),
    copias: origens.filter((origem) => relacoes.some(({ tipo }) => COPIAS[origem].includes(tipo))),
  };
};

/**
 * Procura o que há num desenho.
 *
 * @param {Zip} zip O arquivo.
 * @param {string} caminho O do desenho dentro do ZIP.
 * @param {Limites} limites Os limites da leitura.
 * @param {(conteudo: Conteudo) => void} aoAchar Recebe cada conteúdo, que pode se repetir.
 * @throws {FalhaDeLeitura} `parte-corrompida`, se o desenho falta no arquivo ou está malformado.
 */
const procurarNoDesenho = async (zip, caminho, limites, aoAchar) => {
  const entrada = zip.achar(caminho);
  if (!entrada) throw new FalhaDeLeitura("parte-corrompida");

  // Um objeto novo traz ao lado um substituto, para o programa que não o conhece: muitas vezes uma
  // caixa com um texto do próprio Excel, que não é da planilha.
  let substitutos = 0;
  let lendoTexto = false;
  await percorrer(zip, entrada, limites, {
    aoAbrir: (nome) => {
      if (nome === "Fallback") substitutos += 1;
      if (substitutos > 0) return;
      const conteudo = NO_DESENHO.get(nome);
      if (conteudo) aoAchar(conteudo);
      lendoTexto = nome === "t";
    },
    aoLerTexto: (texto) => {
      if (lendoTexto && texto.trim() !== "") aoAchar("caixas-de-texto");
    },
    aoFechar: (nome) => {
      if (nome === "Fallback") substitutos -= 1;
      lendoTexto = false;
    },
  });
};

/**
 * Procura o que uma aba tem fora das células. Um desenho pode não ter nada: há programas que
 * gravam um em cada aba.
 *
 * @param {Zip} zip O arquivo.
 * @param {Entrada} aba A parte com as células dela.
 * @param {Limites} limites Os limites da leitura.
 * @param {(conteudo: Conteudo) => void} aoAchar Recebe cada conteúdo, que pode se repetir. Se a
 *   procura falha no meio, os que vieram antes já foram entregues.
 * @returns {Promise<void>} Quando não há mais o que procurar.
 * @throws {FalhaDeLeitura | LimiteAtingido} Se as relações ou o desenho não podem ser lidos até o
 *   fim.
 */
export const procurarConteudos = async (zip, aba, limites, aoAchar) => {
  const relacoes = await lerRelacoes(zip, aba.nome, limites);
  /**
   * @param {string} procurado O tipo.
   * @returns {Relacao[]} As relações da aba com ele.
   */
  const doTipo = (procurado) => relacoes.filter(({ tipo }) => tipo === procurado);

  // O Excel grava a conversa também como nota; outro programa pode gravar só uma das duas.
  if (doTipo("comments").length + doTipo("threadedComment").length > 0) aoAchar("comentarios");
  // A imagem de fundo e a prévia de um arquivo inserido.
  if (doTipo("image").length > 0) aoAchar("imagens");
  // Os desenhos no formato antigo: o das notas e o do cabeçalho de impressão.
  for (const { alvo } of doTipo("vmlDrawing")) {
    const doDesenho = await lerRelacoes(zip, alvo, limites);
    if (doDesenho.some(({ tipo }) => tipo === "image")) aoAchar("imagens");
  }
  // O padrão só aceita um. Se há outros, também não são lidos, e o aviso tem de contar com eles.
  for (const { alvo } of doTipo("drawing")) {
    await procurarNoDesenho(zip, alvo, limites, aoAchar);
  }
};
