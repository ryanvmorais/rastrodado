/**
 * @file O apoio à comunicação de incidente: o que a planilha responde no formulário da ANPD.
 *
 * Tudo o que o apoio diz é montado uma vez só, num objeto, e dele saem a tela e o texto copiado:
 * uma ressalva não pode estar num e faltar no outro (ADR-1 da spec 006). Como o resumo, ele não
 * traz nenhum valor da planilha.
 *
 * Nada aqui diz se o incidente deve ser comunicado nem em que prazo: isso fica com a página da
 * ANPD.
 */

// @ts-check

import {
  ehDeCsv,
  enumerarTipos,
  escreverNumero,
  fraseDaBase,
  fraseDaRecusa,
  fraseDasLinhasFora,
  fraseDoTotal,
  fraseSemBase,
  fraseSemNome,
  frasesDoQueFaltou,
  juntarTrechos,
  letraDaColuna,
  lugarDaTabela,
  nomeDoTipo,
  SEM_COMO_CONTAR,
} from "../textos/frases.js";
import { escreverArquivo, prepararNome } from "../textos/nomes-de-fora.js";

/** @import { ColunaAnalisada, ItemConjunto } from "../motor/analise/analisar-planilhas.js" */
/** @import { ItemDeArquivo } from "../motor/analise/analisar-planilhas.js" */
/** @import { Achado } from "../motor/analise/coluna.js" */
/** @import { Tipo } from "../motor/analise/formas.js" */
/** @import { Pessoas } from "../motor/analise/pessoas.js" */
/** @import { Trecho } from "../textos/frases.js" */

// ---------------------------------------------------------------------------
// O FORMULÁRIO DA ANPD
// As perguntas e as opções estão escritas como nele, para a pessoa as achar pela busca. Quem muda
// uma delas confere o formulário inteiro e muda também a data (ADR-5 da spec 006).
// ---------------------------------------------------------------------------

const CONFERIDO_EM = "25/12/2026";

// O link do `index.html` leva ao mesmo lugar.
export const ENDERECO_DA_ANPD =
  "https://www.gov.br/anpd/pt-br/canais_atendimento/agente-de-tratamento/comunicado-de-incidente-de-seguranca-cis/comunicacao-de-incidentes-de-seguranca";

export const PERGUNTA_DOS_TIPOS = "Quais os demais tipos de dados pessoais violados?";
export const PERGUNTA_DA_DESCRICAO = "Descreva os tipos de dados pessoais não sensíveis violados";
export const PERGUNTA_DOS_TITULARES = "Total de titulares afetados";

const DOCUMENTOS = "Número de documentos de identificação oficial";
const CONTATO = "Dados de contato";

/**
 * A opção do formulário para cada tipo do motor; `null` se ele não tem nenhuma. Um tipo novo sem
 * lugar aqui não passa no `tsc`.
 *
 * @type {Readonly<Record<Tipo, string | null>>}
 */
const OPCAO_DO_TIPO = {
  cpf: DOCUMENTOS,
  "cpf-mascarado": DOCUMENTOS,
  cnpj: null,
  email: CONTATO,
  telefone: CONTATO,
};

// ---------------------------------------------------------------------------
// O QUE NÃO MUDA COM O RESULTADO
// A tela e o texto copiado usam as mesmas frases (ADR-1 da spec 006).
// ---------------------------------------------------------------------------

export const TITULO_DOS_NAO_LIDOS = "O que não foi lido";
export const TITULO_DA_FALTA = "O que falta você responder";

export const QUEM_SAO_OS_TITULARES = "Titulares são as pessoas a quem os dados se referem.";
export const EFEITO_DOS_NAO_LIDOS =
  "No que não foi lido, pode haver outros tipos de dados e outros titulares.";
export const RESTO_DO_FORMULARIO =
  "As outras partes do formulário, como datas, causa, riscos e medidas de segurança, também dependem de você.";
export const REGISTRO_INTERNO =
  "Os tipos de dados e o número de titulares também servem ao registro interno do incidente, que o regulamento pede mesmo quando não há comunicação.";
export const FONTE = `Os prazos e os casos em que é preciso comunicar estão na página da ANPD. O formulário foi conferido em ${CONFERIDO_EM} e pode ter mudado.`;

// ---------------------------------------------------------------------------
// O CONTEÚDO
// ---------------------------------------------------------------------------

/**
 * @typedef {object} Opcao
 * @property {string} rotulo A opção a marcar, como no formulário.
 * @property {Tipo[]} tipos O que foi achado e leva a ela.
 */

/**
 * @typedef {object} TipoDescrito
 * @property {Tipo} tipo O que foi achado.
 * @property {number} quantos A soma de todos os lugares.
 * @property {Trecho[][]} lugares Cada lugar, com quantos há nele.
 */

/**
 * @typedef {object} Titulares
 * @property {string} total Quantas são as pessoas, ou que não há como contar.
 * @property {string} contagem Como elas foram contadas, na continuação da frase do total, ou, em
 *   frases inteiras, por que não há um número.
 * @property {string | null} linhasFora As linhas fora da conta; `null` se não há nenhuma.
 */

/**
 * @typedef {object} Falta
 * @property {string} pergunta A pergunta que fica com a pessoa, como no formulário.
 * @property {string} ajuda O que ela pede.
 */

/**
 * @typedef {object} Conteudo
 * @property {string} titulo O do texto copiado: longe da página, só ele diz que a planilha é a de
 *   exemplo.
 * @property {string} ressalva O que o apoio não é, e a condição para ele valer.
 * @property {string[]} arquivos Os nomes, com a posição no lugar do que foi omitido.
 * @property {string} tituloDasRespostas O da parte com as respostas, que muda com vários arquivos.
 * @property {Opcao[]} opcoes As opções a marcar; vazia se nenhuma corresponde ao que foi achado.
 * @property {string} notaDasOpcoes Que pode haver outras a marcar.
 * @property {TipoDescrito[]} descricao Cada tipo achado, pelo menos um.
 * @property {string[]} notasDaDescricao O que é preciso saber do CPF mascarado e do CNPJ.
 * @property {Titulares} titulares De quantas pessoas são os dados.
 * @property {Trecho[][]} naoLidos Cada arquivo recusado e cada parte que faltou ler; vazia se tudo
 *   foi lido.
 * @property {Falta[]} falta O que a planilha não responde, na ordem do formulário.
 */

/**
 * Diz de qual arquivo uma linha fala.
 *
 * @param {readonly string[]} arquivos Os nomes, já prontos para o texto.
 * @param {ItemDeArquivo} item O resultado dele.
 * @param {string} separador O que vem depois do nome.
 * @returns {Trecho[]} O nome; vazio com um arquivo só, que já está no alto do texto.
 */
const lugarDoArquivo = (arquivos, item, separador) =>
  arquivos.length === 1 ? [] : [{ nome: arquivos[item.arquivo - 1] ?? "" }, separador];

/**
 * Diz em que lugar da aba uma coluna está.
 *
 * @param {ColunaAnalisada} coluna A coluna.
 * @returns {Trecho[]} A letra e o nome, ou por que ele não veio.
 */
const lugarDaColuna = (coluna) => {
  const nome = prepararNome(coluna.nome ?? "");
  const letra = letraDaColuna(coluna.posicao);
  return nome === ""
    ? [`coluna ${letra} (${fraseSemNome(coluna)})`]
    : [`coluna ${letra} (`, { nome }, ")"];
};

/**
 * Junta por tipo o que foi achado, também fora das linhas da tabela.
 *
 * @param {readonly string[]} arquivos Os nomes, já prontos para o texto.
 * @param {readonly ItemDeArquivo[]} itens O resultado de cada arquivo.
 * @param {readonly Tipo[]} procurados Os tipos, na ordem em que saem.
 * @returns {TipoDescrito[]} Só os tipos achados.
 */
const descreverAchados = (arquivos, itens, procurados) => {
  /** @type {Map<Tipo, TipoDescrito>} */
  const porTipo = new Map();

  /**
   * @param {Achado} achado O que há no lugar.
   * @param {Trecho[]} lugar Onde ele está.
   * @returns {void}
   */
  const somar = ({ tipo, celulas, emTexto }, lugar) => {
    const quantos = celulas + emTexto;
    const descrito = porTipo.get(tipo) ?? { tipo, quantos: 0, lugares: [] };
    descrito.quantos += quantos;
    descrito.lugares.push([...lugar, `: ${escreverNumero(quantos)}`]);
    porTipo.set(tipo, descrito);
  };

  for (const item of itens) {
    if (item.tipo === "recusa") continue;
    const arquivo = lugarDoArquivo(arquivos, item, ", ");
    for (const tabela of item.tabelas) {
      const aba = ehDeCsv(tabela) ? [] : [...lugarDaTabela(tabela), ", "];
      const antes = [...arquivo, ...aba];
      for (const achado of tabela.foraDosDados) {
        somar(achado, [...antes, "fora das linhas da tabela"]);
      }
      for (const coluna of tabela.colunas) {
        for (const achado of coluna.achados) somar(achado, [...antes, ...lugarDaColuna(coluna)]);
      }
    }
  }
  return procurados.flatMap((tipo) => porTipo.get(tipo) ?? []);
};

/**
 * Escolhe as opções do formulário que correspondem ao que foi achado.
 *
 * @param {readonly Tipo[]} tipos Os tipos achados.
 * @returns {Opcao[]} As opções, na ordem do formulário.
 */
const escolherOpcoes = (tipos) =>
  [DOCUMENTOS, CONTATO]
    .map((rotulo) => ({ rotulo, tipos: tipos.filter((tipo) => OPCAO_DO_TIPO[tipo] === rotulo) }))
    .filter((opcao) => opcao.tipos.length > 0);

/**
 * Responde quantos são os titulares.
 *
 * @param {Pessoas} pessoas O que o motor contou.
 * @param {readonly Tipo[]} tipos Os tipos achados.
 * @returns {Titulares} A resposta.
 */
const contarTitulares = (pessoas, tipos) => {
  const { base, total } = pessoas;
  if (base === null || total === null) {
    return { total: SEM_COMO_CONTAR, contagem: fraseSemBase(tipos), linhasFora: null };
  }
  return {
    total: fraseDoTotal(total),
    contagem: `${fraseDaBase(base, total)}.`,
    linhasFora: fraseDasLinhasFora(pessoas),
  };
};

/**
 * Lista o que faltou ler.
 *
 * O que fazer para ler o arquivo fica no resultado e no resumo: aqui importa o que as respostas
 * podem ter deixado de fora.
 *
 * @param {readonly string[]} arquivos Os nomes, já prontos para o texto.
 * @param {readonly ItemDeArquivo[]} itens O resultado de cada um.
 * @returns {Trecho[][]} Uma frase por arquivo recusado e por parte que faltou.
 */
const listarNaoLidos = (arquivos, itens) =>
  itens.flatMap((item) => {
    const arquivo = lugarDoArquivo(arquivos, item, ": ");
    if (item.tipo === "recusa") {
      return [[...arquivo, `não foi lido. ${fraseDaRecusa(item.motivo).motivo}`]];
    }
    return frasesDoQueFaltou(item).map(({ trechos }) => [...arquivo, ...trechos]);
  });

/**
 * Lista as perguntas sobre os dados e os titulares que a planilha não responde.
 *
 * @param {boolean} temMascarado Se há CPF mascarado: só ele levanta a da proteção dos dados.
 * @returns {Falta[]} As perguntas, na ordem do formulário.
 */
const listarFalta = (temMascarado) => [
  {
    pergunta: "Se aplicável, quais os tipos de dados pessoais sensíveis foram violados?",
    ajuda: "Saúde, religião, opinião política, origem racial ou étnica, biometria e outros.",
  },
  {
    pergunta: PERGUNTA_DOS_TIPOS,
    ajuda:
      "O Rastrodado só procura CPF, CNPJ, e-mail e telefone. Confira se há outros, como nome, endereço, data de nascimento, RG, cartão e senha.",
  },
  ...(temMascarado
    ? [
        {
          pergunta:
            "Os dados violados estavam protegidos de forma a impossibilitar a identificação de seus titulares?",
          ajuda:
            "Há CPFs com uma parte escondida, mas outros dados da planilha podem identificar as pessoas.",
        },
      ]
    : []),
  {
    pergunta:
      "Qual o número total de titulares cujos dados são tratados nas atividades afetadas pelo incidente?",
    ajuda: "Todas as pessoas cujos dados a atividade usa, e não só as da planilha.",
  },
  {
    pergunta: "Crianças e/ou adolescentes",
    ajuda: "Quantos dos titulares afetados são crianças ou adolescentes.",
  },
  {
    // O formulário não tem um campo para os idosos, mas o art. 6º do regulamento os pede.
    pergunta: "Outros titulares vulneráveis",
    ajuda: "Quantos são. O regulamento pede também o número de idosos.",
  },
  {
    pergunta: "Informe o quantitativo de titulares afetados, por categoria",
    ajuda: "Clientes, funcionários, alunos, pacientes e outras.",
  },
];

/**
 * Monta o que o apoio diz do resultado.
 *
 * @param {readonly string[]} nomes Os nomes dos arquivos, na ordem.
 * @param {readonly ItemDeArquivo[]} itens O resultado de cada um, na mesma ordem.
 * @param {ItemConjunto} conjunto O total de todos.
 * @param {boolean} [exemplo=false] Se é a planilha de exemplo.
 * @returns {Conteudo | null} O conteúdo; `null` se nada foi encontrado. Sem nenhuma resposta, o
 *   apoio poderia ser lido como prova de que não há dado pessoal.
 */
export const montarConteudo = (nomes, itens, { pessoas, procurados }, exemplo = false) => {
  const arquivos = nomes.map((nome, i) => escreverArquivo(nome, i + 1));
  const descricao = descreverAchados(arquivos, itens, procurados);
  if (descricao.length === 0) return null;

  const umSo = arquivos.length === 1;
  const tipos = descricao.map(({ tipo }) => tipo);
  const temMascarado = tipos.includes("cpf-mascarado");
  const opcoes = escolherOpcoes(tipos);

  const notasDaDescricao = [];
  if (temMascarado) {
    notasDaDescricao.push("O CPF mascarado está com uma parte do número escondida.");
  }
  if (tipos.includes("cnpj")) {
    notasDaDescricao.push(
      "O CNPJ identifica empresas e não entra na conta de pessoas. O de um MEI ou de um empresário individual está ligado a uma pessoa.",
    );
  }

  return {
    titulo: `Rastrodado: apoio à comunicação de incidente à ANPD${exemplo ? ", com uma planilha de exemplo" : ""}`,
    ressalva: `Ajuda a preencher uma parte do formulário da ANPD e não é a comunicação. Só vale se ${umSo ? "este arquivo for o que" : "estes arquivos forem os que"} o incidente afetou.`,
    arquivos,
    tituloDasRespostas: umSo ? "O que a planilha responde" : "O que as planilhas respondem",
    opcoes,
    notaDasOpcoes:
      opcoes.length === 0
        ? "Nenhuma opção do formulário corresponde ao que foi encontrado. Pode haver outras a marcar: veja o que falta responder."
        : "Pode haver outras opções a marcar: veja o que falta responder.",
    descricao,
    notasDaDescricao,
    titulares: contarTitulares(pessoas, tipos),
    naoLidos: listarNaoLidos(arquivos, itens),
    falta: listarFalta(temMascarado),
  };
};

// ---------------------------------------------------------------------------
// O TEXTO COPIADO
// ---------------------------------------------------------------------------

/**
 * Escreve a resposta de "Total de titulares afetados".
 *
 * @param {Titulares} titulares A resposta.
 * @returns {string} Uma linha só, para o número não ser copiado sem a forma de contar.
 */
const escreverTitulares = ({ total, contagem, linhasFora }) => {
  const conta = `${total}${total === SEM_COMO_CONTAR ? "." : ","} ${contagem}`;
  const frases = [conta, QUEM_SAO_OS_TITULARES];
  if (linhasFora !== null) frases.push(linhasFora);
  return frases.join(" ");
};

/**
 * Escreve a parte do que não foi lido.
 *
 * @param {readonly Trecho[][]} naoLidos O que faltou ler.
 * @returns {string[]} As linhas, com a em branco que as separa da parte seguinte; nenhuma se tudo
 *   foi lido.
 */
const escreverNaoLidos = (naoLidos) =>
  naoLidos.length === 0
    ? []
    : [
        TITULO_DOS_NAO_LIDOS.toUpperCase(),
        "",
        ...naoLidos.map((trechos) => `- ${juntarTrechos(trechos)}`),
        EFEITO_DOS_NAO_LIDOS,
        "",
      ];

/**
 * Escreve uma pergunta que fica com a pessoa.
 *
 * @param {Falta} falta A pergunta e a ajuda.
 * @returns {string} A linha. Alguns campos do formulário não são perguntas e pedem os dois-pontos.
 */
const escreverFalta = ({ pergunta, ajuda }) =>
  `- ${pergunta}${pergunta.endsWith("?") ? "" : ":"} ${ajuda}`;

/**
 * Escreve o texto de apoio.
 *
 * @param {Conteudo} conteudo O que ele diz.
 * @returns {string} O texto inteiro, sem marcação: continua legível num e-mail.
 */
export const escreverComunicacao = (conteudo) =>
  [
    conteudo.titulo,
    "",
    conteudo.ressalva,
    `${conteudo.arquivos.length === 1 ? "Arquivo analisado" : "Arquivos analisados"}: ${conteudo.arquivos.join("; ")}`,
    "",
    conteudo.tituloDasRespostas.toUpperCase(),
    "",
    PERGUNTA_DOS_TIPOS,
    ...conteudo.opcoes.map(({ rotulo, tipos }) => `- Marque "${rotulo}" (${enumerarTipos(tipos)})`),
    conteudo.notaDasOpcoes,
    "",
    PERGUNTA_DA_DESCRICAO,
    ...conteudo.descricao.flatMap(({ tipo, quantos, lugares }) => [
      `- ${nomeDoTipo(tipo)}, ${escreverNumero(quantos)} no total`,
      ...lugares.map((lugar) => `  - ${juntarTrechos(lugar)}`),
    ]),
    ...conteudo.notasDaDescricao,
    "",
    PERGUNTA_DOS_TITULARES,
    escreverTitulares(conteudo.titulares),
    "",
    ...escreverNaoLidos(conteudo.naoLidos),
    TITULO_DA_FALTA.toUpperCase(),
    "",
    ...conteudo.falta.map(escreverFalta),
    "",
    RESTO_DO_FORMULARIO,
    REGISTRO_INTERNO,
    "",
    FONTE,
    ENDERECO_DA_ANPD,
  ].join("\n");
