/**
 * @file Os códigos de aviso e de recusa do leitor, e a contagem dos avisos de uma tabela.
 *
 * Um aviso traz um código, posições e contagens, nunca um texto da planilha: quem o mostra ou o
 * grava num log não tem como expor um dado pessoal. A frase para a pessoa é de quem usa o motor.
 */

// @ts-check

/** @import { Limites } from "./limites.js" */

/**
 * Por que o arquivo não foi lido.
 *
 * @typedef {"vazio" | "tipo-desconhecido" | "xls-antigo" | "xlsb" | "ods" | "com-senha" | "html"
 *   | "git-lfs" | "corrompido" | "limite" | "leitura-interrompida"
 *   | "falha-interna"} MotivoDeRecusa
 */

/**
 * Os avisos que são só uma contagem.
 *
 * @typedef {"texto-ausente" | "celula-cortada" | "linhas-tortas" | "caracteres-ilegiveis"
 *   | "formula-sem-resultado"} CodigoContado
 */

/**
 * As falhas que interrompem a leitura de uma tabela.
 *
 * @typedef {"limite" | "parte-corrompida" | "leitura-interrompida" | "falha-interna"} CodigoDeFalha
 */

/**
 * O que uma aba pode ter fora das células, na ordem em que o aviso o traz.
 *
 * @typedef {(typeof CONTEUDOS)[number]} Conteudo
 */

/**
 * Por que uma aba não tem células para ler: não é uma planilha.
 *
 * @typedef {"grafico" | "macro" | "dialogo"} OutroTipoDeAba
 */

/**
 * De onde vêm os dados que o arquivo guarda em cópia, fora das abas.
 *
 * @typedef {"tabela-dinamica" | "outra-planilha"} OrigemDaCopia
 */

/**
 * @typedef {{ codigo: CodigoContado, aba: number, quantidade: number }
 *   | { codigo: Exclude<CodigoDeFalha, "limite">, aba: number }
 *   | { codigo: "limite", aba: number, limite: keyof Limites }
 *   | { codigo: "aspa-sem-par", aba: number, quantidade: number, linhas: number[] }
 *   | { codigo: "aspas-ignoradas", aba: number, linha: number }
 *   | { codigo: "conteudo-nao-lido", aba: number, conteudos: Conteudo[] }
 *   | { codigo: "aba-nao-lida", aba: number, motivo: CodigoDeFalha | OutroTipoDeAba }
 *   | { codigo: "copia-de-dados", origens: OrigemDaCopia[] }} Aviso
 */

// A ordem é a do aviso: a em que são achados muda de um arquivo para o outro.
const CONTEUDOS = /** @type {const} */ (["comentarios", "caixas-de-texto", "imagens", "graficos"]);

// Com um destes, falta alguma coisa na tabela. Os outros avisam sem que nada dela se perca.
const DEIXAM_INCOMPLETA = new Set([
  "limite",
  "parte-corrompida",
  "leitura-interrompida",
  "texto-ausente",
  "celula-cortada",
  "falha-interna",
]);

/** Uma falha que o leitor prevê. Leva só o código: a mensagem do sistema pode citar o arquivo. */
export class FalhaDeLeitura extends Error {
  /**
   * @param {"leitura-interrompida" | "parte-corrompida"} codigo O que houve.
   */
  constructor(codigo) {
    super(codigo);
    this.codigo = codigo;
  }
}

/** A leitura chegou a um limite do leitor. */
export class LimiteAtingido extends Error {
  /**
   * @param {keyof Limites} limite O nome dele.
   */
  constructor(limite) {
    super(limite);
    this.limite = limite;
  }
}

/** O arquivo não é uma planilha que o leitor saiba abrir. Leva só o motivo. */
export class ArquivoRecusado extends Error {
  /**
   * @param {MotivoDeRecusa} motivo Por que ele não foi lido.
   */
  constructor(motivo) {
    super(motivo);
    this.motivo = motivo;
  }
}

/**
 * Escreve o aviso da falha que interrompeu uma tabela.
 *
 * @param {unknown} erro O que foi lançado.
 * @param {number} aba A posição da aba no arquivo, a partir de 1.
 * @returns {Extract<Aviso, { codigo: CodigoDeFalha }>} O aviso, com o código da falha prevista e
 *   `falha-interna` para o resto, que é erro do próprio leitor.
 */
export const avisoDaFalha = (erro, aba) => {
  if (erro instanceof LimiteAtingido) return { codigo: "limite", aba, limite: erro.limite };
  return { codigo: erro instanceof FalhaDeLeitura ? erro.codigo : "falha-interna", aba };
};

/**
 * Reduz a um motivo o erro que impediu a leitura de qualquer tabela.
 *
 * @param {unknown} erro O que foi lançado.
 * @returns {MotivoDeRecusa} O motivo.
 */
export const motivoDaRecusa = (erro) => {
  if (erro instanceof ArquivoRecusado) return erro.motivo;
  const { codigo } = avisoDaFalha(erro, 0);
  return codigo === "parte-corrompida" ? "corrompido" : codigo;
};

/**
 * @typedef {object} Avisos
 * @property {(codigo: CodigoContado, quantidade?: number) => void} contar Soma uma ocorrência, ou
 *   quantas forem informadas.
 * @property {(linha: number) => void} apontarAspa Anota a linha de uma aspa lida como texto. As
 *   linhas chegam em ordem crescente, e a repetida conta uma vez.
 * @property {(conteudo: Conteudo) => void} apontarConteudo Anota o que a aba tem fora das células.
 *   O repetido conta uma vez.
 * @property {(aviso: Aviso) => void} registrar Guarda um aviso já pronto. O repetido conta uma vez.
 * @property {() => Aviso[]} listar Os avisos, um por código contado.
 * @property {() => boolean} completa `false` se algum aviso diz que falta algo na tabela.
 */

/**
 * Junta os avisos de uma tabela.
 *
 * @param {number} aba A posição da aba no arquivo, a partir de 1.
 * @param {Limites} limites Os limites da leitura.
 * @returns {Avisos} A contagem, ainda vazia.
 */
export const criarAvisos = (aba, limites) => {
  /** @type {Map<CodigoContado, number>} */
  const contagens = new Map();
  /** @type {Aviso[]} */
  const prontos = [];
  /** @type {Set<Conteudo>} */
  const conteudos = new Set();

  // Só as primeiras linhas ficam na lista; a quantidade é a de todas.
  /** @type {number[]} */
  const linhasComAspa = [];
  let quantasComAspa = 0;
  let ultimaComAspa = 0;

  /** @returns {Aviso[]} Os contados, o das aspas, o dos conteúdos e, depois deles, os prontos. */
  const listar = () => {
    /** @type {Aviso[]} */
    const lista = Array.from(contagens, ([codigo, quantidade]) => ({ codigo, aba, quantidade }));
    if (quantasComAspa > 0) {
      lista.push({
        codigo: "aspa-sem-par",
        aba,
        quantidade: quantasComAspa,
        linhas: [...linhasComAspa],
      });
    }
    if (conteudos.size > 0) {
      lista.push({
        codigo: "conteudo-nao-lido",
        aba,
        conteudos: CONTEUDOS.filter((conteudo) => conteudos.has(conteudo)),
      });
    }
    return [...lista, ...prontos];
  };

  return {
    contar: (codigo, quantidade = 1) => {
      contagens.set(codigo, (contagens.get(codigo) ?? 0) + quantidade);
    },
    apontarAspa: (linha) => {
      if (linha === ultimaComAspa) return;
      ultimaComAspa = linha;
      quantasComAspa += 1;
      if (linhasComAspa.length < limites.linhasPorAviso) linhasComAspa.push(linha);
    },
    apontarConteudo: (conteudo) => {
      conteudos.add(conteudo);
    },
    registrar: (aviso) => {
      const texto = JSON.stringify(aviso);
      if (!prontos.some((pronto) => JSON.stringify(pronto) === texto)) prontos.push(aviso);
    },
    listar,
    completa: () => !listar().some(({ codigo }) => DEIXAM_INCOMPLETA.has(codigo)),
  };
};
