/**
 * @file O que o motor diz em códigos e contagens, em português.
 *
 * Recebe dados e devolve texto, sem tocar na tela: as mesmas frases servem à página, ao resumo e a
 * quem mais usar o motor. As que citam quem leu a planilha recebem um `Leitor`. Cada tabela é
 * tipada pelos códigos do motor, e o `tsc` reprova um código sem frase.
 */

// @ts-check

import { LINHAS_CITADAS } from "../motor/analise/limites.js";
import { prepararNome } from "./nomes-de-fora.js";

/** @import { AvisoDaTabela, AvisoDeLimite } from "../motor/analise/analisar-planilhas.js" */
/** @import { ColunaAnalisada } from "../motor/analise/analisar-planilhas.js" */
/** @import { ItemDeArquivo, ItemPlanilha } from "../motor/analise/analisar-planilhas.js" */
/** @import { TabelaAnalisada } from "../motor/analise/analisar-planilhas.js" */
/** @import { Achado } from "../motor/analise/coluna.js" */
/** @import { Contagem } from "../motor/analise/distintos.js" */
/** @import { Tipo } from "../motor/analise/formas.js" */
/** @import { Base, Pessoas } from "../motor/analise/pessoas.js" */
/** @import { CodigoDeFalha, Conteudo, MotivoDeRecusa } from "../motor/planilha/avisos.js" */
/** @import { OrigemDaCopia, OutroTipoDeAba } from "../motor/planilha/avisos.js" */

// ---------------------------------------------------------------------------
// QUEM FALA
// ---------------------------------------------------------------------------

/**
 * Quem leu a planilha, para as frases que o citam. Os três vão no meio de uma frase.
 *
 * @typedef {object} Leitor
 * @property {string} nome O nome, com o artigo.
 * @property {string} pronome O pronome que o retoma.
 * @property {string} quemLeODisco Quem entrega a ele os bytes do arquivo, com o artigo.
 */

// O padrão de todas as frases: a página não precisa dizer quem é.
/** @type {Readonly<Leitor>} */
const PAGINA = { nome: "a página", pronome: "ela", quemLeODisco: "o navegador" };

// O da linha de comando. Mora ao lado do da página para os dois mudarem juntos.
/** @type {Readonly<Leitor>} */
export const COMANDO = { nome: "o comando", pronome: "ele", quemLeODisco: "o sistema" };

/**
 * Põe a maiúscula do começo de uma frase.
 *
 * @param {string} texto O texto, com pelo menos uma letra.
 * @returns {string} O texto, só com a primeira letra mudada.
 */
const comMaiuscula = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);

// ---------------------------------------------------------------------------
// PEÇAS DAS FRASES
// ---------------------------------------------------------------------------

const NUMERO = new Intl.NumberFormat("pt-BR");

// Bastam para achar o problema. O motor cita até 100, e a quantidade é a de todas.
const LINHAS_A_VISTA = 10;

// Muitos arquivos que a página não lê encheriam a faixa de nomes, e cada um já tem a sua seção.
const ARQUIVOS_A_VISTA = 10;

/**
 * Escreve uma quantidade, com o ponto do milhar.
 *
 * @param {number} quantidade Quantos são.
 * @returns {string} O número, como "1.234".
 */
export const escreverNumero = (quantidade) => NUMERO.format(quantidade);

/**
 * Escreve uma quantidade com o que vem depois dela, no singular ou no plural.
 *
 * @param {number} quantidade Quantos são.
 * @param {string} um O resto para um só.
 * @param {string} varios O resto para os outros casos.
 * @returns {string} O número e o resto, como em "1.234 linhas têm".
 */
const contar = (quantidade, um, varios) =>
  `${escreverNumero(quantidade)} ${quantidade === 1 ? um : varios}`;

/**
 * Junta itens numa enumeração.
 *
 * @param {readonly (string | number)[]} itens Pelo menos um. O número de uma linha entra sem o
 *   ponto do milhar, como o programa de planilhas o mostra.
 * @returns {string} Os itens, com "e" antes do último.
 */
export const enumerar = (itens) =>
  itens.length === 1 ? String(itens[0]) : `${itens.slice(0, -1).join(", ")} e ${itens.at(-1)}`;

/**
 * Escreve a posição de uma coluna como o programa de planilhas a mostra.
 *
 * @param {number} posicao A posição, a partir de 1.
 * @returns {string} A letra ou as letras, como "B" ou "AA".
 */
export const letraDaColuna = (posicao) => {
  let letras = "";
  // Não é uma base 26 comum: falta o zero, e depois do Z vem o AA.
  for (let resto = posicao; resto > 0; resto = Math.floor((resto - 1) / 26)) {
    letras = String.fromCharCode(65 + ((resto - 1) % 26)) + letras;
  }
  return letras;
};

/**
 * Os tipos no meio de uma frase.
 *
 * @type {Readonly<Record<Tipo, string>>}
 */
const TIPOS = {
  cpf: "CPF",
  "cpf-mascarado": "CPF mascarado",
  cnpj: "CNPJ",
  email: "e-mail",
  telefone: "telefone",
};

/**
 * Enumera tipos no meio de uma frase.
 *
 * @param {readonly Tipo[]} tipos Pelo menos um.
 * @returns {string} Os nomes, como em "e-mail e telefone".
 */
export const enumerarTipos = (tipos) => enumerar(tipos.map((tipo) => TIPOS[tipo]));

// ---------------------------------------------------------------------------
// AS PESSOAS
// ---------------------------------------------------------------------------

/**
 * Diz de quantas pessoas são os dados.
 *
 * @param {Contagem} total O total.
 * @returns {string} A quantidade, com "Pelo menos" se pode haver mais.
 */
export const fraseDoTotal = ({ total, parcial }) =>
  `${parcial ? "Pelo menos " : ""}${contar(total, "pessoa", "pessoas")}`;

/** @type {Readonly<Record<Base, string>>} */
const BASES = {
  cpf: "pelos CPFs diferentes",
  email: "pelos e-mails diferentes",
  telefone: "pelos telefones diferentes",
};

/**
 * Diz por qual dado as pessoas foram contadas.
 *
 * @param {Base} base O dado.
 * @param {Contagem} total O total.
 * @returns {string} A continuação da frase do total, sem a maiúscula nem o ponto.
 */
export const fraseDaBase = (base, { total }) =>
  `${total === 1 ? "contada" : "contadas"} ${BASES[base]}`;

/**
 * Diz quantas linhas ficaram fora da conta.
 *
 * @param {Pessoas} pessoas O que o motor contou.
 * @returns {string | null} A frase; `null` se nenhuma ficou de fora ou se não houve conta.
 */
export const fraseDasLinhasFora = ({ base, linhasForaDaBase }) => {
  if (base === null || linhasForaDaBase === 0) return null;
  return linhasForaDaBase === 1
    ? `Outra linha tem dado pessoal, mas nenhum ${TIPOS[base]}. Pode haver mais gente nela.`
    : `Outras ${escreverNumero(linhasForaDaBase)} linhas têm dado pessoal, mas nenhum ${TIPOS[base]}. Pode haver mais gente nelas.`;
};

// O título da tela e o começo da conta de um arquivo entre outros dizem o mesmo.
export const SEM_COMO_CONTAR = "Não há como contar as pessoas";

/**
 * Explica por que não há como contar as pessoas.
 *
 * @param {readonly Tipo[]} tipos Os tipos achados.
 * @returns {string} Uma frase para cada tipo que não serve de base.
 */
export const fraseSemBase = (tipos) => {
  const frases = [];
  if (tipos.includes("cnpj")) {
    frases.push(
      tipos.every((tipo) => tipo === "cnpj")
        ? "Só foram encontrados CNPJs, que identificam empresas."
        : "Os CNPJs identificam empresas.",
    );
  }
  if (tipos.includes("cpf-mascarado")) {
    frases.push(
      "Os CPFs estão com uma parte escondida, e a parte visível não basta para saber se dois são da mesma pessoa.",
    );
  }
  return frases.join(" ");
};

// ---------------------------------------------------------------------------
// ONDE ESTÁ UM ACHADO
// ---------------------------------------------------------------------------

/** @type {Readonly<Record<Tipo, string>>} */
const NOMES_DOS_TIPOS = {
  cpf: "CPF",
  "cpf-mascarado": "CPF mascarado",
  cnpj: "CNPJ",
  email: "E-mail",
  telefone: "Telefone",
};

/**
 * Escreve um tipo sozinho, fora de uma frase.
 *
 * @param {Tipo} tipo O tipo.
 * @returns {string} O nome, com maiúscula.
 */
export const nomeDoTipo = (tipo) => NOMES_DOS_TIPOS[tipo];

/**
 * Cita as linhas de um achado.
 *
 * @param {readonly number[]} linhas Os números, pelo menos um.
 * @returns {string} Os que cabem numa frase, e se há outros.
 */
const citarLinhas = (linhas) => {
  const outras = linhas.length > LINHAS_A_VISTA ? ", entre outras" : "";
  return `${linhas.length === 1 ? "na linha" : "nas linhas"} ${enumerar(linhas.slice(0, LINHAS_A_VISTA))}${outras}`;
};

/**
 * Diz em que parte da coluna um achado está.
 *
 * @param {Pick<Achado, "veredito" | "celulas" | "linhas">} achado O achado.
 * @param {number} preenchidas As células da coluna com algum valor.
 * @param {boolean} completa Se a aba foi lida até o fim.
 * @returns {string} O lugar, sem o ponto final.
 */
export const fraseDeOnde = ({ veredito, celulas, linhas }, preenchidas, completa) => {
  if (veredito === "coluna") {
    if (celulas < preenchidas) {
      return `Em ${escreverNumero(celulas)} das ${escreverNumero(preenchidas)} células preenchidas`;
    }
    return completa ? "Na coluna inteira" : "Em toda a parte lida da coluna";
  }
  const lugar = "No meio de outros valores";
  // Sem nenhuma linha, a segunda leitura do arquivo parou antes de chegar ao achado.
  if (linhas.length === 0) return lugar;
  // O motor para de citar aqui: pode haver mais.
  if (linhas.length === LINHAS_CITADAS) return `${lugar}, em ${LINHAS_CITADAS} linhas ou mais`;
  if (linhas.length > LINHAS_A_VISTA) return `${lugar}, em ${linhas.length} linhas`;
  return `${lugar}, ${citarLinhas(linhas)}`;
};

/**
 * Lista todas as linhas citadas de um achado, se elas não couberam na frase de onde ele está.
 *
 * @param {Pick<Achado, "linhas">} achado O achado.
 * @returns {string | null} A lista, sem o ponto final; `null` se a frase já as traz.
 */
export const fraseDasLinhasCitadas = ({ linhas }) => {
  if (linhas.length <= LINHAS_A_VISTA) return null;
  const comeco =
    linhas.length === LINHAS_CITADAS ? `As ${LINHAS_CITADAS} primeiras linhas:` : "Linhas";
  return `${comeco} ${enumerar(linhas)}`;
};

/**
 * Diz o que os valores achados têm de diferente.
 *
 * @param {Pick<Achado, "tipo" | "recuperados">} achado O achado.
 * @returns {string | null} A frase, sem o ponto final; `null` se eles não têm nada de diferente.
 */
export const fraseDoDetalhe = ({ tipo, recuperados }) => {
  if (tipo === "cpf-mascarado") return "Parte do número está escondida";
  if (recuperados === 0) return null;
  return contar(
    recuperados,
    "tinha perdido os zeros do começo",
    "tinham perdido os zeros do começo",
  );
};

// O número da linha, no CSV, é o do arquivo aberto como texto.
export const NUMEROS_DO_CSV =
  "Os números são das linhas do arquivo. No Excel, podem ser outros se alguma célula tiver quebra de linha.";

/**
 * Diz o que vai no lugar do nome de uma coluna que não o traz.
 *
 * @param {Pick<ColunaAnalisada, "nomeOmitido">} coluna A coluna.
 * @returns {string} Se ele foi omitido ou se ela não tem um.
 */
export const fraseSemNome = ({ nomeOmitido }) =>
  nomeOmitido === null ? "sem nome" : "nome omitido";

// Vale para a coluna e para a aba. O da coluna cujo cabeçalho é incerto é dito uma vez por aba.
export const NOME_COM_DADO = "O nome contém um dos dados procurados.";

/**
 * Diz quantas linhas de dados uma aba tem.
 *
 * @param {number} linhas As linhas.
 * @returns {string} A quantidade.
 */
export const fraseDasLinhas = (linhas) => contar(linhas, "linha", "linhas");

/**
 * Dá o título da lista das colunas sem nenhum achado.
 *
 * @param {number} colunas Quantas são.
 * @returns {string} A quantidade e o que elas são.
 */
export const fraseDasColunasSemAchado = (colunas) =>
  contar(colunas, "coluna sem os dados procurados", "colunas sem os dados procurados");

/**
 * Explica os números que conferem, mas não foram tomados por documento.
 *
 * @param {number} coincidencias Quantos são. O motor soma os dos dois cálculos.
 * @returns {string | null} A frase, sem o ponto final; `null` se não há nenhum.
 */
export const fraseDasCoincidencias = (coincidencias) =>
  coincidencias === 0
    ? null
    : contar(
        coincidencias,
        "número passa no cálculo do CPF ou do CNPJ por acaso e não foi contado",
        "números passam no cálculo do CPF ou do CNPJ por acaso e não foram contados",
      );

// ---------------------------------------------------------------------------
// O QUE FAZER COM UM ACHADO
// Nenhuma orientação fala em obrigação legal nem diz que o arquivo pode ser enviado.
// ---------------------------------------------------------------------------

const VER_SE_PRECISA = "Veja se precisa ir junto";

/** @type {Readonly<Record<Tipo, string>>} */
const O_QUE_FAZER_COM_A_COLUNA = {
  cpf: VER_SE_PRECISA,
  "cpf-mascarado": "Não conta como pessoa, mas pode ajudar a identificar alguém",
  cnpj: `É de empresa e não conta como pessoa. ${VER_SE_PRECISA}`,
  email: VER_SE_PRECISA,
  telefone: VER_SE_PRECISA,
};

/**
 * Manda revisar as linhas citadas.
 *
 * @param {number} quantas Quantas são, pelo menos uma.
 * @returns {string} A orientação, sem o ponto final.
 */
const mandarRevisar = (quantas) => (quantas === 1 ? "Revise essa linha" : "Revise essas linhas");

/**
 * Diz o próximo passo para um achado de uma coluna.
 *
 * @param {Pick<Achado, "tipo" | "veredito" | "linhas">} achado O achado.
 * @returns {string} A orientação, sem o ponto final.
 */
export const fraseDoQueFazer = ({ tipo, veredito, linhas }) => {
  if (veredito === "coluna") return O_QUE_FAZER_COM_A_COLUNA[tipo];
  // Sem nenhuma linha, a segunda leitura do arquivo parou antes de chegar ao achado.
  if (linhas.length === 0) return "Revise essa coluna";
  return mandarRevisar(linhas.length);
};

/**
 * Diz o que há acima da tabela ou no próprio cabeçalho.
 *
 * @param {readonly Pick<Achado, "tipo" | "linhas">[]} achados O que há ali, pelo menos um.
 * @returns {string} Cada tipo com as linhas dele.
 */
export const listarForaDaTabela = (achados) => {
  const lugares = achados.map(({ tipo, linhas }) =>
    // Sem nenhuma linha, a segunda leitura do arquivo parou antes de chegar ao achado.
    linhas.length === 0 ? nomeDoTipo(tipo) : `${nomeDoTipo(tipo)}, ${citarLinhas(linhas)}`,
  );
  return `${lugares.join("; ")}.`;
};

/**
 * Diz o que há acima da tabela ou no próprio cabeçalho, e o que fazer.
 *
 * @param {readonly Pick<Achado, "tipo" | "linhas">[]} achados O que há ali, pelo menos um.
 * @returns {string} Cada tipo com as linhas dele, e a orientação.
 */
export const fraseForaDaTabela = (achados) => {
  const lista = listarForaDaTabela(achados);
  // Dois tipos podem estar na mesma linha.
  const { size: quantas } = new Set(achados.flatMap(({ linhas }) => linhas));
  return quantas === 0 ? lista : `${lista} ${mandarRevisar(quantas)}.`;
};

// ---------------------------------------------------------------------------
// AS RECUSAS
// ---------------------------------------------------------------------------

/**
 * @typedef {object} FraseDaRecusa
 * @property {string} motivo O que houve.
 * @property {string} oQueFazer O que a pessoa pode fazer.
 */

const SALVAR_COMO_XLSX =
  "Abra o arquivo no Excel ou no LibreOffice, salve como XLSX e analise o arquivo novo.";

/**
 * Monta a frase de cada recusa.
 *
 * @param {Leitor} leitor Quem leu.
 * @returns {Readonly<Record<MotivoDeRecusa, FraseDaRecusa>>} Uma frase por motivo.
 */
const montarRecusas = ({ nome, pronome, quemLeODisco }) => ({
  vazio: { motivo: "O arquivo está vazio.", oQueFazer: "Confira se é o arquivo certo." },
  "tipo-desconhecido": {
    motivo: `Este arquivo não é uma planilha que ${nome} leia.`,
    oQueFazer: `${comMaiuscula(pronome)} lê XLSX, XLSM, CSV, TSV e TXT. Se o arquivo abre no Excel ou no LibreOffice, salve como XLSX e analise o arquivo novo.`,
  },
  "xls-antigo": {
    motivo: `Este é o formato antigo do Excel, que ${nome} não lê.`,
    oQueFazer: SALVAR_COMO_XLSX,
  },
  xlsb: {
    motivo: `Este é o formato XLSB do Excel, que ${nome} não lê.`,
    oQueFazer: SALVAR_COMO_XLSX,
  },
  ods: {
    motivo: `Este é o formato ODS, do LibreOffice, que ${nome} não lê.`,
    oQueFazer: SALVAR_COMO_XLSX,
  },
  "com-senha": {
    motivo: "O arquivo está protegido por senha.",
    oQueFazer:
      "Abra-o com a senha, salve uma cópia sem ela e analise a cópia. Depois, apague a cópia.",
  },
  html: {
    motivo: "Este arquivo é uma página da internet com nome de planilha.",
    oQueFazer: SALVAR_COMO_XLSX,
  },
  "git-lfs": {
    motivo: "Este arquivo é só a referência que o Git LFS deixa no lugar da planilha.",
    oQueFazer: "Baixe a planilha com o comando git lfs pull e analise de novo.",
  },
  corrompido: {
    motivo: "O arquivo está danificado ou incompleto.",
    oQueFazer:
      "Baixe ou copie o arquivo de novo. Se ele abre no Excel, salve uma cópia e analise a cópia.",
  },
  limite: {
    motivo: `O arquivo passa do tamanho que ${nome} consegue ler.`,
    oQueFazer: "Divida a planilha em arquivos menores e analise todos juntos.",
  },
  "leitura-interrompida": {
    motivo: `${comMaiuscula(quemLeODisco)} não conseguiu ler o arquivo até o fim.`,
    oQueFazer: "Veja se ele foi movido, apagado ou alterado e tente de novo.",
  },
  "falha-interna": {
    motivo: `${comMaiuscula(nome)} teve um erro ao ler este arquivo.`,
    oQueFazer:
      "Tente de novo. Se o erro continuar, avise pelo código-fonte, sem anexar a planilha.",
  },
});

/**
 * Explica por que um arquivo não foi lido.
 *
 * @param {MotivoDeRecusa} motivo O motivo.
 * @param {Leitor} [leitor=PAGINA] Quem leu.
 * @returns {FraseDaRecusa} O que houve e o que fazer.
 */
export const fraseDaRecusa = (motivo, leitor = PAGINA) => montarRecusas(leitor)[motivo];

// ---------------------------------------------------------------------------
// OS AVISOS
// ---------------------------------------------------------------------------

/** @typedef {AvisoDaTabela | AvisoDeLimite} AvisoDoMotor */

/**
 * Um pedaço de frase. O nome vem de fora e fica separado, para a tela isolar a direção dele.
 *
 * @typedef {string | { nome: string }} Trecho
 */

/**
 * Junta os pedaços de uma frase, para um texto copiado.
 *
 * @param {readonly Trecho[]} trechos A frase, com os nomes já preparados.
 * @returns {string} A frase inteira.
 */
export const juntarTrechos = (trechos) =>
  trechos.map((trecho) => (typeof trecho === "string" ? trecho : trecho.nome)).join("");

/**
 * @typedef {object} FraseDoAviso
 * @property {boolean} falta `true` se uma parte da planilha não foi lida ou não foi contada.
 * @property {Trecho[]} trechos A frase, em pedaços.
 */

/**
 * O aviso com um código. O `Extract` não serve: ele só acha o tipo que tem um código e mais nenhum,
 * e um dos tipos do motor reúne vários.
 *
 * @template {AvisoDoMotor["codigo"]} Codigo
 * @template [Aviso=AvisoDoMotor]
 * @typedef {Aviso extends { codigo: infer Outro }
 *   ? Codigo extends Outro ? Aviso & { codigo: Codigo } : never
 *   : never} AvisoCom
 */

/**
 * Monta a frase de um aviso em que falta uma parte.
 *
 * @param {Trecho[]} trechos A frase.
 * @returns {FraseDoAviso} A frase, marcada.
 */
const faltou = (...trechos) => ({ falta: true, trechos });

/**
 * Monta a frase de um aviso em que nada se perdeu.
 *
 * @param {string} texto A frase.
 * @returns {FraseDoAviso} A frase, marcada.
 */
const nadaSePerdeu = (texto) => ({ falta: false, trechos: [texto] });

/**
 * Explica por que uma parte grande não foi lida.
 *
 * @param {Leitor} leitor Quem leu.
 * @returns {string} O motivo, para o fim de uma frase.
 */
const grandeDemais = ({ nome }) => `porque passa do tamanho que ${nome} consegue ler`;

/**
 * Monta o fim da frase de cada aba que não foi lida, e diz se com ela faltou algo: a que não é uma
 * planilha não tinha dados para perder.
 *
 * @param {Leitor} leitor Quem leu.
 * @returns {Readonly<Record<CodigoDeFalha | OutroTipoDeAba, { falta: boolean, fim: string }>>} Um
 *   fim por motivo.
 */
const montarAbasNaoLidas = (leitor) => ({
  limite: { falta: true, fim: `não foi lida, ${grandeDemais(leitor)}.` },
  "parte-corrompida": { falta: true, fim: "não foi lida, porque está danificada." },
  "leitura-interrompida": {
    falta: true,
    fim: `não foi lida, porque ${leitor.quemLeODisco} parou de ler o arquivo antes do fim.`,
  },
  "falha-interna": { falta: true, fim: `não foi lida, porque ${leitor.nome} teve um erro.` },
  grafico: { falta: false, fim: "é só um gráfico e não tem células para ler." },
  macro: { falta: false, fim: "guarda comandos do Excel, e não dados. Ela não foi lida." },
  dialogo: { falta: false, fim: "guarda comandos do Excel, e não dados. Ela não foi lida." },
});

/** @type {Readonly<Record<Conteudo, { nome: string, feminino: boolean }>>} */
const CONTEUDOS = {
  comentarios: { nome: "comentários", feminino: false },
  "caixas-de-texto": { nome: "caixas de texto", feminino: true },
  imagens: { nome: "imagens", feminino: true },
  graficos: { nome: "gráficos", feminino: false },
};

/** @type {Readonly<Record<OrigemDaCopia, string>>} */
const ORIGENS = {
  "tabela-dinamica": "de uma tabela dinâmica",
  "outra-planilha": "de outra planilha",
};

/**
 * Uma frase por código. O segundo parâmetro é a aba ou a planilha, sem o artigo: as duas palavras
 * são femininas, e a mesma frase serve às duas. O terceiro é quem leu, e só as frases em que falta
 * uma parte o citam.
 *
 * @type {{ readonly [Codigo in AvisoDoMotor["codigo"]]:
 *   (aviso: AvisoCom<Codigo>, lugar: Trecho[], leitor: Leitor) => FraseDoAviso }}
 */
const AVISOS = {
  // --- Falta uma parte ---
  // A tela mostra estas junto do total, longe da aba: cada uma diz de qual aba fala.
  limite: (_, lugar, leitor) =>
    faltou("A ", ...lugar, ` não foi lida até o fim, ${grandeDemais(leitor)}.`),
  "parte-corrompida": (_, lugar) =>
    faltou("Uma parte da ", ...lugar, " está danificada e não foi lida."),
  "leitura-interrompida": (_, lugar, { quemLeODisco }) =>
    faltou(
      `${comMaiuscula(quemLeODisco)} parou de ler a `,
      ...lugar,
      " antes do fim. Veja se o arquivo foi movido, apagado ou alterado e tente de novo.",
    ),
  "falha-interna": (_, lugar, { nome }) =>
    faltou(
      `${comMaiuscula(nome)} teve um erro e não leu a `,
      ...lugar,
      " até o fim. Tente de novo.",
    ),
  "texto-ausente": ({ quantidade }, lugar) =>
    faltou(
      `${contar(quantidade, "célula", "células")} da `,
      ...lugar,
      ` não ${quantidade === 1 ? "foi lida" : "foram lidas"}, porque o texto falta no arquivo.`,
    ),
  "celula-cortada": ({ quantidade }, lugar) =>
    faltou(
      `${contar(quantidade, "célula", "células")} da `,
      ...lugar,
      ` ${quantidade === 1 ? "tem" : "têm"} texto longo demais, e só o começo foi lido.`,
    ),
  "limite-de-distintos": (_, _lugar, { nome }) =>
    faltou(`Há mais valores diferentes do que ${nome} consegue guardar.`),

  // --- Depende do motivo ---
  "aba-nao-lida": ({ aba, motivo }, _, leitor) => {
    const { falta, fim } = montarAbasNaoLidas(leitor)[motivo];
    return { falta, trechos: [`A aba ${aba} ${fim}`] };
  },

  // --- Nada se perdeu ---
  "conteudo-nao-lido": ({ conteudos }) => {
    const nomes = enumerar(conteudos.map((conteudo) => CONTEUDOS[conteudo].nome));
    const lidos = conteudos.every((conteudo) => CONTEUDOS[conteudo].feminino) ? "lidas" : "lidos";
    return nadaSePerdeu(`Esta aba tem ${nomes}, que não são ${lidos}. Só as células são.`);
  },
  "copia-de-dados": ({ origens }) =>
    nadaSePerdeu(
      `O arquivo guarda, fora das abas, uma cópia dos dados ${enumerar(origens.map((origem) => ORIGENS[origem]))}. Essa cópia não foi lida e pode ter dados que não aparecem nas abas.`,
    ),
  "nome-contradito": ({ coluna, tipo }) =>
    nadaSePerdeu(
      `O nome da coluna ${letraDaColuna(coluna)} indica ${TIPOS[tipo]}, mas nenhum valor dela foi reconhecido assim. Confira essa coluna.`,
    ),
  "linhas-tortas": ({ quantidade }) =>
    nadaSePerdeu(
      `${contar(quantidade, "linha tem", "linhas têm")} mais ou menos colunas do que o cabeçalho. ${quantidade === 1 ? "Nela" : "Nelas"}, um dado pode aparecer na coluna ao lado.`,
    ),
  "aspa-sem-par": ({ quantidade, linhas }) => {
    const outras = quantidade > LINHAS_A_VISTA ? ", entre outras" : "";
    return nadaSePerdeu(
      `${contar(quantidade, "linha tem", "linhas têm")} uma aspa sem par: ${enumerar(linhas.slice(0, LINHAS_A_VISTA))}${outras}. Confira se o texto de uma célula se juntou ao da vizinha.`,
    );
  },
  "aspas-ignoradas": ({ linha }) =>
    nadaSePerdeu(
      `Da linha ${linha} em diante, as aspas foram lidas como texto. Confira se as colunas dessas linhas estão certas.`,
    ),
  "caracteres-ilegiveis": ({ quantidade }) =>
    nadaSePerdeu(
      `${contar(quantidade, "caractere não pôde ser lido", "caracteres não puderam ser lidos")}.`,
    ),
  "formula-sem-resultado": ({ quantidade }) =>
    nadaSePerdeu(
      `${contar(quantidade, "fórmula está", "fórmulas estão")} sem o resultado salvo. Abra a planilha no programa em que ela foi feita, salve e analise de novo.`,
    ),
};

/** @typedef {Pick<TabelaAnalisada, "aba" | "nome" | "nomeOmitido">} Identificacao */

/**
 * Diz se uma tabela é a de um CSV, que não tem abas.
 *
 * @param {Pick<TabelaAnalisada, "nome" | "nomeOmitido">} tabela A tabela.
 * @returns {boolean} `true` se ela não tem nome nem teve um omitido.
 */
export const ehDeCsv = ({ nome, nomeOmitido }) => nome === null && nomeOmitido === null;

/**
 * Diz de que aba uma frase fala.
 *
 * @param {Identificacao | null} tabela A tabela; `null` num aviso do arquivo.
 * @returns {Trecho[]} "planilha" no CSV, que não tem abas; nos outros, a aba, pelo nome ou, sem
 *   ele, pela posição.
 */
export const lugarDaTabela = (tabela) => {
  if (tabela === null || ehDeCsv(tabela)) return ["planilha"];
  const nome = prepararNome(tabela.nome ?? "");
  return nome === "" ? [`aba ${tabela.aba}`] : ["aba ", { nome }];
};

/**
 * Explica um aviso do motor.
 *
 * @param {AvisoDoMotor} aviso O aviso.
 * @param {Identificacao | null} tabela A tabela a que ele pertence; `null` se é do arquivo ou do
 *   conjunto.
 * @param {Leitor} [leitor=PAGINA] Quem leu.
 * @returns {FraseDoAviso} A frase, e se falta uma parte da planilha.
 */
export const fraseDoAviso = (aviso, tabela, leitor = PAGINA) => {
  // O TypeScript não liga o código do aviso à função dele; a tipagem da tabela já garantiu o par.
  const escrever =
    /** @type {(aviso: AvisoDoMotor, lugar: Trecho[], leitor: Leitor) => FraseDoAviso} */ (
      AVISOS[aviso.codigo]
    );
  return escrever(aviso, lugarDaTabela(tabela), leitor);
};

// ---------------------------------------------------------------------------
// OS AVISOS DE UM ARQUIVO
// ---------------------------------------------------------------------------

// O motor não o dá como aviso: ele está em cada coluna, e uma frase por aba basta.
const CABECALHO_INCERTO = nadaSePerdeu(
  "Não dá para saber se a primeira linha é um cabeçalho. Os nomes das colunas foram omitidos, porque podem ser os dados de alguém.",
);

/**
 * Explica os avisos em que nada se perdeu. Nenhuma destas frases cita quem leu.
 *
 * @param {readonly AvisoDoMotor[]} avisos Os avisos, com ou sem perda.
 * @param {TabelaAnalisada | null} tabela A tabela deles; `null` se são do arquivo.
 * @returns {FraseDoAviso[]} As frases. A do cabeçalho incerto é a primeira, porque explica os nomes
 *   que faltam na tabela.
 */
export const frasesSemPerda = (avisos, tabela) => {
  const incerto = tabela?.colunas.some(({ nomeOmitido }) => nomeOmitido === "cabecalho-incerto");
  const frases = avisos.map((aviso) => fraseDoAviso(aviso, tabela)).filter(({ falta }) => !falta);
  return incerto ? [CABECALHO_INCERTO, ...frases] : frases;
};

/**
 * Explica o que faltou ler num arquivo.
 *
 * @param {Pick<ItemPlanilha, "tabelas" | "avisos">} item O resultado.
 * @param {Leitor} [leitor=PAGINA] Quem leu.
 * @returns {FraseDoAviso[]} As frases, as das abas primeiro; vazia se ele foi lido inteiro.
 */
export const frasesDoQueFaltou = ({ tabelas, avisos }, leitor = PAGINA) =>
  [
    ...tabelas.flatMap((tabela) =>
      tabela.avisos.map((aviso) => fraseDoAviso(aviso, tabela, leitor)),
    ),
    ...avisos.map((aviso) => fraseDoAviso(aviso, null, leitor)),
  ].filter(({ falta }) => falta);

/**
 * Diz se todos os arquivos foram lidos inteiros.
 *
 * @param {readonly ItemDeArquivo[]} itens O resultado de cada um.
 * @returns {boolean} `false` se um foi recusado ou se faltou uma parte de algum.
 */
export const foiTudoLido = (itens) =>
  itens.every((item) => item.tipo === "planilha" && frasesDoQueFaltou(item).length === 0);

/**
 * Dá o título da caixa do que faltou ler.
 *
 * @param {Pick<ItemPlanilha, "tabelas">} item O resultado.
 * @returns {string} O título, que no CSV não fala em arquivo com abas.
 */
export const tituloDaFalta = ({ tabelas: [primeira] }) =>
  `Faltou ler uma parte ${primeira && ehDeCsv(primeira) ? "da planilha" : "do arquivo"}`;

/**
 * Diz o que muda por ter faltado uma parte e, se ela está danificada, o que fazer.
 *
 * @param {Pick<ItemPlanilha, "tabelas" | "avisos" | "pessoas">} item O resultado.
 * @param {boolean} achou Se há algum achado nele.
 * @param {boolean} entreOutros Se ele está abaixo do total de vários arquivos: ali, o "Pelo menos"
 *   basta, e só a falta de achados precisa da explicação.
 * @returns {string | null} A frase; `null` se não há o que dizer.
 */
export const fraseDoEfeitoDaFalta = ({ tabelas, avisos, pessoas }, achou, entreOutros) => {
  const frases = [];
  if (!achou) frases.push("Pode haver dados nela.");
  else if (pessoas.base !== null && !entreOutros) frases.push("Por isso, pode haver mais gente.");
  const danificado = [...tabelas.flatMap((tabela) => tabela.avisos), ...avisos].some(
    (aviso) =>
      aviso.codigo === "parte-corrompida" ||
      (aviso.codigo === "aba-nao-lida" && aviso.motivo === "parte-corrompida"),
  );
  if (danificado) {
    frases.push("Abra o arquivo no Excel ou no LibreOffice, salve uma cópia e analise a cópia.");
  }
  return frases.join(" ") || null;
};

// ---------------------------------------------------------------------------
// VÁRIOS ARQUIVOS
// ---------------------------------------------------------------------------

// Para quem solta uma pasta: o navegador não a entrega como um arquivo.
export const SO_ARQUIVOS = "A página só analisa arquivos. Abra a pasta e escolha as planilhas.";

// Os totais de cada arquivo podem somar mais do que o do conjunto.
export const QUEM_SE_REPETE = "Quem aparece em mais de um arquivo conta uma vez.";

/**
 * Junta os achados de um arquivo.
 *
 * @param {Pick<ItemPlanilha, "tabelas">} item O resultado.
 * @returns {Achado[]} Os de todas as abas, também os de fora das linhas da tabela.
 */
export const juntarAchados = ({ tabelas }) =>
  tabelas.flatMap(({ foraDosDados, colunas }) => [
    ...foraDosDados,
    ...colunas.flatMap(({ achados }) => achados),
  ]);

/**
 * Diz de quantas pessoas são os dados de um arquivo que está entre outros.
 *
 * @param {ItemPlanilha} item O resultado.
 * @returns {string} A conta dele, com as linhas fora dela, ou por que não há uma.
 */
export const fraseDoArquivo = (item) => {
  const { base, total } = item.pessoas;
  if (base !== null && total !== null) {
    const conta = `${fraseDoTotal(total)}, ${fraseDaBase(base, total)}.`;
    const fora = fraseDasLinhasFora(item.pessoas);
    return fora === null ? conta : `${conta} ${fora}`;
  }
  const tipos = juntarAchados(item).map(({ tipo }) => tipo);
  if (tipos.length > 0) return `${SEM_COMO_CONTAR}. ${fraseSemBase(tipos)}`;
  const onde = frasesDoQueFaltou(item).length === 0 ? "" : " na parte lida";
  return `Nenhum dos dados procurados foi encontrado${onde}.`;
};

/**
 * Diz qual arquivo está sendo lido.
 *
 * @param {readonly string[]} nomes Os nomes de todos, pelo menos um.
 * @param {number} lidos Quantos já foram lidos. Depois do último, a frase continua a dele: só falta
 *   o total.
 * @returns {Trecho[]} A frase, sem o ponto final. Com vários arquivos, diz também a posição.
 */
export const fraseDaLeitura = (nomes, lidos) => {
  const indice = Math.min(lidos, nomes.length - 1);
  /** @type {Trecho[]} */
  const frase = ["Lendo ", { nome: nomes[indice] ?? "" }];
  return nomes.length === 1 ? frase : [...frase, `, ${indice + 1} de ${nomes.length}`];
};

/**
 * Cita arquivos no meio de uma frase.
 *
 * @param {readonly string[]} nomes Os nomes, pelo menos um.
 * @returns {Trecho[]} Os nomes ou, se eles não cabem numa frase, só a quantidade.
 */
const citarArquivos = (nomes) => {
  if (nomes.length > ARQUIVOS_A_VISTA) return [`${escreverNumero(nomes.length)} arquivos`];
  return nomes.flatMap((nome, i) => {
    if (i === 0) return [{ nome }];
    return [i === nomes.length - 1 ? " e " : ", ", { nome }];
  });
};

/**
 * Explica o total de vários arquivos: quem se repete e o que ficou de fora.
 *
 * @param {readonly string[]} nomes Os nomes de todos, na ordem.
 * @param {readonly ItemDeArquivo[]} itens O resultado de cada um, na mesma ordem.
 * @param {boolean} temTotal Se as pessoas foram contadas.
 * @returns {Trecho[]} As frases, uma depois da outra; vazia se não há o que explicar.
 */
export const fraseDoConjunto = (nomes, itens, temTotal) => {
  const recusados = nomes.filter((_, i) => itens[i]?.tipo === "recusa");
  const incompletos = nomes.filter((_, i) => {
    const item = itens[i];
    return item?.tipo === "planilha" && frasesDoQueFaltou(item).length > 0;
  });

  /** @type {Trecho[][]} */
  const frases = [];
  if (temTotal) frases.push([QUEM_SE_REPETE]);
  if (recusados.length > 0) {
    const um = recusados.length === 1;
    const naoLido = um ? "não foi lido" : "não foram lidos";
    // Sem um total, não há conta de que ficar de fora.
    const foraDaConta = temTotal ? ` e ${um ? "não entra" : "não entram"} na conta` : "";
    frases.push([...citarArquivos(recusados), ` ${naoLido}${foraDaConta}.`]);
  }
  if (incompletos.length > 0) {
    frases.push([
      "Faltou ler uma parte de ",
      ...citarArquivos(incompletos),
      `. O motivo está abaixo, no resultado ${incompletos.length === 1 ? "dele" : "deles"}.`,
    ]);
  }
  return frases.flatMap((frase, i) => (i === 0 ? frase : [" ", ...frase]));
};
