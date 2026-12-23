/**
 * @file A entrada da análise, e a única função dela para quem usa o motor.
 *
 * `analisarPlanilhas` lê cada arquivo pelo leitor e diz o que cada coluna guarda e de quantas
 * pessoas são os dados. São duas leituras: só no fim da primeira se sabe de que tipo é uma coluna,
 * e a segunda conta os valores dela. O resultado traz tipos, contagens, posições e o nome da coluna
 * ou da aba, quando ele não é, ele mesmo, um dado; nenhum valor de célula.
 */

// @ts-check

import { comoTexto } from "../planilha/cabecalho.js";
import { lerPlanilha } from "../planilha/ler-planilha.js";
import { contarCelula, criarContadores, julgar } from "./coluna.js";
import { comoNumero, criarDistintos, sortearSementes } from "./distintos.js";
import { PROCURADOS, semPontuacao, tipoDaCelula } from "./formas.js";
import { nomeDaAba, nomeDaColuna } from "./nomes.js";
import { contarPessoas } from "./pessoas.js";

/** @import { Aviso, MotivoDeRecusa } from "../planilha/avisos.js" */
/** @import { Cabecalho } from "../planilha/cabecalho.js" */
/** @import { Limites } from "../planilha/limites.js" */
/** @import { EventoFimDaTabela, EventoTabela, Linha } from "../planilha/tabela.js" */
/** @import { Achado, Contadores } from "./coluna.js" */
/** @import { Contagem, Distintos } from "./distintos.js" */
/** @import { Tipo } from "./formas.js" */
/** @import { Pessoas } from "./pessoas.js" */

/**
 * @typedef {object} ColunaAnalisada
 * @property {number} posicao A partir de 1.
 * @property {string | null} nome `null` se não há nome ou se ele foi omitido.
 * @property {"contem-dado" | "cabecalho-incerto" | null} nomeOmitido Por que o nome não veio.
 * @property {boolean} oculta Como no leitor.
 * @property {number} preenchidas As células com algum valor; só espaços não é valor.
 * @property {Achado[]} achados Vazia se a coluna não é de nenhum dos tipos procurados.
 */

/**
 * @typedef {object} TabelaAnalisada
 * @property {number} aba A posição da aba no arquivo, a partir de 1.
 * @property {string | null} nome `null` no CSV ou se ele foi omitido.
 * @property {"contem-dado" | null} nomeOmitido Por que o nome não veio.
 * @property {boolean} oculta Se a aba está oculta.
 * @property {Cabecalho} cabecalho Como no leitor.
 * @property {boolean} completa `false` se faltou algo na leitura: as contagens são parciais.
 * @property {number} totalDeLinhas As linhas de dados.
 * @property {ColunaAnalisada[]} colunas Todas, também as sem achado e as além do cabeçalho.
 * @property {Aviso[]} avisos Os do leitor.
 */

/**
 * @typedef {object} ItemPlanilha
 * @property {"planilha"} tipo O nome do item.
 * @property {number} arquivo A posição na lista, a partir de 1.
 * @property {Tipo[]} procurados Os tipos procurados, também quando nada foi achado.
 * @property {TabelaAnalisada[]} tabelas As tabelas, na ordem do arquivo.
 * @property {Record<Tipo, Contagem>} distintos Os valores diferentes do arquivo inteiro: o que se
 *   repete noutra coluna ou noutra aba conta uma vez.
 * @property {Pessoas} pessoas De quantas pessoas são os dados.
 * @property {Aviso[]} avisos Os do leitor que não pertencem a uma tabela.
 */

/**
 * @typedef {object} ItemRecusa
 * @property {"recusa"} tipo O nome do item.
 * @property {number} arquivo A posição na lista, a partir de 1.
 * @property {MotivoDeRecusa} motivo Por que o arquivo não foi analisado.
 */

/** @typedef {ItemPlanilha | ItemRecusa} Item */

// --- Primeira leitura: de que tipo é cada coluna ---

/**
 * @typedef {object} TabelaAberta
 * @property {(linhas: Linha[]) => void} contar Conta as células das próximas linhas.
 * @property {(fim: EventoFimDaTabela) => TabelaAnalisada} fechar Dá o veredito de cada coluna.
 */

/**
 * Abre a análise de uma tabela.
 *
 * @param {EventoTabela} inicio O evento que a abriu no leitor.
 * @returns {TabelaAberta} A análise, ainda sem linhas.
 */
const abrirTabela = ({ aba, nome, oculta, cabecalho, colunas: doCabecalho }) => {
  // Um lugar por posição, criado na primeira célula: uma linha pode passar do cabeçalho.
  /** @type {(Contadores | undefined)[]} */
  const contadores = [];

  /** @type {TabelaAberta["contar"]} */
  const contar = (linhas) => {
    for (const { posicoes, valores } of linhas) {
      for (const [indice, valor] of valores.entries()) {
        const coluna = /** @type {number} */ (posicoes[indice]) - 1;
        contarCelula((contadores[coluna] ??= criarContadores()), valor);
      }
    }
  };

  /** @type {TabelaAberta["fechar"]} */
  const fechar = ({ completa, totalDeLinhas, totalDeColunas, ocultasAlemDoCabecalho, avisos }) => {
    const ocultasAlem = new Set(ocultasAlemDoCabecalho);
    return {
      aba,
      ...nomeDaAba(nome),
      oculta,
      cabecalho,
      completa,
      totalDeLinhas,
      colunas: Array.from({ length: totalDeColunas }, (_, indice) => {
        const posicao = indice + 1;
        const coluna = doCabecalho[indice];
        const daColuna = contadores[indice] ?? criarContadores();
        return {
          posicao,
          ...nomeDaColuna(coluna?.nome ?? null, cabecalho),
          oculta: coluna?.oculta ?? ocultasAlem.has(posicao),
          preenchidas: daColuna.preenchidas,
          achados: julgar(daColuna),
        };
      }),
      avisos,
    };
  };

  return { contar, fechar };
};

/**
 * Lê um arquivo e julga as colunas dele.
 *
 * @param {Blob} blob O arquivo.
 * @param {Partial<Limites>} reducoes Limites menores.
 * @returns {Promise<{ tabelas: TabelaAnalisada[], avisos: Aviso[] } | { motivo: MotivoDeRecusa }>}
 *   As tabelas, ainda sem os distintos, ou a recusa do leitor.
 */
const julgarArquivo = async (blob, reducoes) => {
  /** @type {TabelaAnalisada[]} */
  const tabelas = [];
  /** @type {Aviso[]} */
  let avisos = [];
  /** @type {TabelaAberta | null} */
  let aberta = null;
  for await (const evento of lerPlanilha(blob, reducoes)) {
    switch (evento.tipo) {
      case "tabela":
        aberta = abrirTabela(evento);
        break;
      case "linhas":
        aberta?.contar(evento.linhas);
        break;
      case "fim-da-tabela":
        if (aberta) tabelas.push(aberta.fechar(evento));
        break;
      case "fim":
        avisos = evento.avisos;
        break;
      case "recusa":
        return { motivo: evento.motivo };
    }
  }
  return { tabelas, avisos };
};

// --- Segunda leitura: quantos valores distintos há ---

/**
 * As tabelas de distintos de uma coluna, uma por tipo achado nela.
 *
 * @typedef {Partial<Record<Tipo, Distintos>>} DistintosDaColuna
 */

/**
 * Abre a contagem de uma tabela que já foi julgada.
 *
 * @param {TabelaAnalisada | undefined} tabela O que a primeira leitura disse dela.
 * @param {Record<Tipo, Distintos>} doArquivo Os distintos do arquivo, que recebem os dela.
 * @param {Uint32Array} sementes As da análise.
 * @returns {{ contar: (linhas: Linha[]) => void, fechar: () => void }} A contagem. Fechá-la escreve
 *   o total em cada achado da tabela.
 */
const abrirContagem = (tabela, doArquivo, sementes) => {
  const listadas = (tabela?.colunas ?? []).filter(({ achados }) => achados.length > 0);
  // Só as colunas do resultado têm lugar aqui: as outras não são nem olhadas.
  /** @type {(DistintosDaColuna | undefined)[]} */
  const porColuna = [];
  for (const { posicao, achados } of listadas) {
    porColuna[posicao - 1] = Object.fromEntries(
      achados.map(({ tipo }) => [tipo, criarDistintos(sementes)]),
    );
  }

  /**
   * @param {Linha[]} linhas As próximas linhas.
   * @returns {void}
   */
  const contar = (linhas) => {
    if (listadas.length === 0) return;
    for (const { posicoes, valores } of linhas) {
      for (const [indice, valor] of valores.entries()) {
        const daColuna = porColuna[/** @type {number} */ (posicoes[indice]) - 1];
        if (!daColuna) continue;
        const texto = comoTexto(valor).trim();
        const tipo = tipoDaCelula(texto);
        const doTipo = tipo === null ? undefined : daColuna[tipo];
        if (tipo === null || !doTipo) continue;
        const numero = comoNumero(semPontuacao(texto), sementes);
        doTipo.guardar(numero);
        doArquivo[tipo].guardar(numero);
      }
    }
  };

  /**
   * @returns {void}
   */
  const fechar = () => {
    for (const { posicao, achados } of listadas) {
      for (const achado of achados) {
        const doTipo = porColuna[posicao - 1]?.[achado.tipo];
        if (doTipo) achado.distintos = doTipo.contar();
      }
    }
  };

  return { contar, fechar };
};

/**
 * Lê um arquivo de novo e conta os valores distintos das colunas listadas.
 *
 * @param {Blob} blob O arquivo.
 * @param {TabelaAnalisada[]} tabelas O que a primeira leitura disse; os achados recebem os totais.
 * @param {Record<Tipo, Distintos>} doArquivo Os distintos do arquivo, a preencher.
 * @param {Uint32Array} sementes As da análise.
 * @param {Partial<Limites>} reducoes Limites menores.
 * @returns {Promise<MotivoDeRecusa | null>} A recusa do leitor, se o arquivo deixou de poder ser
 *   lido entre as duas leituras; `null` se foi lido.
 */
const contarArquivo = async (blob, tabelas, doArquivo, sementes, reducoes) => {
  /** @type {ReturnType<typeof abrirContagem> | null} */
  let aberta = null;
  for await (const evento of lerPlanilha(blob, reducoes)) {
    switch (evento.tipo) {
      case "tabela":
        // Pela posição da aba, e não pela ordem: uma aba pode falhar só numa das leituras.
        aberta = abrirContagem(
          tabelas.find(({ aba }) => aba === evento.aba),
          doArquivo,
          sementes,
        );
        break;
      case "linhas":
        aberta?.contar(evento.linhas);
        break;
      case "fim-da-tabela":
        aberta?.fechar();
        break;
      case "recusa":
        return evento.motivo;
    }
  }
  return null;
};

// --- O arquivo ---

/**
 * Analisa um arquivo.
 *
 * @param {Blob} blob O arquivo.
 * @param {number} arquivo A posição dele na lista, a partir de 1.
 * @param {Uint32Array} sementes As da análise.
 * @param {Partial<Limites>} reducoes Limites menores.
 * @returns {Promise<Item>} O resultado, ou a recusa do leitor.
 */
const analisarArquivo = async (blob, arquivo, sementes, reducoes) => {
  const julgado = await julgarArquivo(blob, reducoes);
  if ("motivo" in julgado) return { tipo: "recusa", arquivo, motivo: julgado.motivo };
  const { tabelas, avisos } = julgado;

  const doArquivo = { cpf: criarDistintos(sementes), cnpj: criarDistintos(sementes) };
  const haOQueContar = tabelas.some(({ colunas }) =>
    colunas.some(({ achados }) => achados.length > 0),
  );
  if (haOQueContar) {
    const motivo = await contarArquivo(blob, tabelas, doArquivo, sementes, reducoes);
    if (motivo !== null) return { tipo: "recusa", arquivo, motivo };
  }

  const distintos = { cpf: doArquivo.cpf.contar(), cnpj: doArquivo.cnpj.contar() };
  return {
    tipo: "planilha",
    arquivo,
    procurados: [...PROCURADOS],
    tabelas,
    distintos,
    pessoas: contarPessoas(distintos),
    avisos,
  };
};

/**
 * Diz quais colunas de cada planilha são de um dos tipos procurados, e de quantas pessoas.
 *
 * O próximo arquivo só é lido quando o próximo item é pedido.
 *
 * @param {Blob[]} arquivos Os arquivos; um `File` é um `Blob`.
 * @param {Partial<Limites>} [reducoes={}] Limites menores, só para os testes.
 * @returns {AsyncGenerator<Item, void, undefined>} Um item por arquivo, na ordem da lista. Nenhuma
 *   exceção escapa por causa do conteúdo de um arquivo.
 */
export async function* analisarPlanilhas(arquivos, reducoes = {}) {
  const sementes = sortearSementes();
  for (const [indice, blob] of arquivos.entries()) {
    const arquivo = indice + 1;
    /** @type {Item} */
    let item;
    try {
      item = await analisarArquivo(blob, arquivo, sementes, reducoes);
    } catch {
      // A mensagem original fica de fora: ela poderia citar o conteúdo da planilha.
      item = { tipo: "recusa", arquivo, motivo: "falha-interna" };
    }
    yield item;
  }
}
