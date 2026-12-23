/**
 * @file A entrada da análise, e a única função dela para quem usa o motor.
 *
 * `analisarPlanilhas` lê cada arquivo pelo leitor e diz o que cada coluna guarda e de quantas
 * pessoas são os dados. São duas leituras: só no fim da primeira se sabe de que tipo é uma coluna,
 * e a segunda conta os valores dela. O resultado traz tipos, contagens, posições e o nome da coluna
 * ou da aba, quando ele não é, ele mesmo, um dado; nenhum valor de célula.
 */

// @ts-check

import { lerPlanilha } from "../planilha/ler-planilha.js";
import { abrirContagem, contarCelula, criarContadores, julgar } from "./coluna.js";
import { criarDistintos, sortearSementes } from "./distintos.js";
import { PROCURADOS } from "./formas.js";
import { anunciaTelefone, nomeDaAba, nomeDaColuna, tiposDesmentidos } from "./nomes.js";
import { contarPessoas, criarCombinacoes } from "./pessoas.js";

/** @import { Aviso, MotivoDeRecusa } from "../planilha/avisos.js" */
/** @import { Cabecalho } from "../planilha/cabecalho.js" */
/** @import { Limites } from "../planilha/limites.js" */
/** @import { EventoFimDaTabela, EventoTabela, Linha } from "../planilha/tabela.js" */
/** @import { Achado, ContagemDaColuna, Contadores, Veredito } from "./coluna.js" */
/** @import { Contagem, Distintos } from "./distintos.js" */
/** @import { Tipo, TipoComDistintos } from "./formas.js" */
/** @import { AvisoDeNome } from "./nomes.js" */
/** @import { Pessoas } from "./pessoas.js" */

/** @typedef {Aviso | AvisoDeNome} AvisoDaAnalise */

/**
 * @typedef {object} ColunaAnalisada
 * @property {number} posicao A partir de 1.
 * @property {string | null} nome `null` se não há nome ou se ele foi omitido.
 * @property {"contem-dado" | "cabecalho-incerto" | null} nomeOmitido Por que o nome não veio.
 * @property {boolean} oculta Como no leitor.
 * @property {number} preenchidas As células com algum valor; só espaços não é valor.
 * @property {Achado[]} achados Vazia se a coluna não tem nenhum dos tipos procurados.
 * @property {number} coincidencias Os números que conferem, mas não foram tomados por documento.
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
 * @property {Achado[]} foraDosDados O que há nas linhas acima do cabeçalho e no próprio cabeçalho.
 * @property {AvisoDaAnalise[]} avisos Os do leitor e, depois, os da análise.
 */

/**
 * @typedef {object} ItemPlanilha
 * @property {"planilha"} tipo O nome do item.
 * @property {number} arquivo A posição na lista, a partir de 1.
 * @property {Tipo[]} procurados Os tipos procurados, também quando nada foi achado.
 * @property {TabelaAnalisada[]} tabelas As tabelas, na ordem do arquivo.
 * @property {Record<TipoComDistintos, Contagem>} distintos Os valores diferentes do arquivo
 *   inteiro: o que se repete noutra coluna ou noutra aba conta uma vez.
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

/**
 * Uma tabela depois da primeira leitura.
 *
 * @typedef {object} TabelaJulgada
 * @property {TabelaAnalisada} tabela O resultado; os achados ainda não têm os distintos nem as
 *   linhas.
 * @property {Map<number, Veredito>} vereditos O de cada coluna com algum achado, pela posição dela.
 * @property {Veredito} foraDosDados O do que está acima dos dados.
 */

/**
 * Junta as linhas que não são de dados: as acima do cabeçalho e o próprio cabeçalho.
 *
 * @param {EventoTabela} inicio O evento que abriu a tabela no leitor.
 * @returns {Linha[]} As linhas, na ordem do arquivo.
 */
const linhasForaDosDados = ({ anteriores, linhaDoCabecalho, colunas }) => {
  if (linhaDoCabecalho === null) return anteriores;
  const cabecalho = {
    numero: linhaDoCabecalho,
    posicoes: colunas.map(({ posicao }) => posicao),
    valores: colunas.map(({ nome }) => nome ?? ""),
  };
  return [...anteriores, cabecalho];
};

// --- Primeira leitura: de que tipo é cada coluna ---

/**
 * @typedef {object} TabelaAberta
 * @property {(linhas: Linha[]) => void} contar Conta as células das próximas linhas.
 * @property {(fim: EventoFimDaTabela) => TabelaJulgada} fechar Dá o veredito de cada coluna.
 */

/**
 * Abre a análise de uma tabela.
 *
 * @param {EventoTabela} inicio O evento que a abriu no leitor.
 * @returns {TabelaAberta} A análise, ainda sem linhas.
 */
const abrirTabela = (inicio) => {
  const { aba, nome, oculta, cabecalho, colunas: doCabecalho } = inicio;
  // Um lugar por posição, criado na primeira célula: uma linha pode passar do cabeçalho.
  /** @type {(Contadores | undefined)[]} */
  const contadores = [];

  /**
   * Cria os contadores de uma coluna, com o que o nome dela anuncia.
   *
   * @param {number} indice A posição da coluna, a partir de 0.
   * @returns {Contadores} Os contadores dela, zerados.
   */
  const criarDaColuna = (indice) =>
    criarContadores(anunciaTelefone(doCabecalho[indice]?.nome ?? null));

  /** @type {TabelaAberta["contar"]} */
  const contar = (linhas) => {
    for (const { posicoes, valores } of linhas) {
      for (const [indice, valor] of valores.entries()) {
        const coluna = /** @type {number} */ (posicoes[indice]) - 1;
        contarCelula((contadores[coluna] ??= criarDaColuna(coluna)), valor);
      }
    }
  };

  /**
   * Julga, juntas, as linhas que não são de dados.
   *
   * @returns {Veredito} O que há nelas, sempre no meio de outros valores: elas não são uma coluna.
   */
  const julgarForaDosDados = () => {
    const daqui = criarContadores();
    for (const { valores } of linhasForaDosDados(inicio)) {
      for (const valor of valores) contarCelula(daqui, valor);
    }
    return julgar(daqui, []);
  };

  /** @type {TabelaAberta["fechar"]} */
  const fechar = ({ completa, totalDeLinhas, totalDeColunas, ocultasAlemDoCabecalho, avisos }) => {
    const ocultasAlem = new Set(ocultasAlemDoCabecalho);
    const foraDosDados = julgarForaDosDados();
    /** @type {TabelaJulgada["vereditos"]} */
    const vereditos = new Map();
    /** @type {AvisoDeNome[]} */
    const contradicoes = [];
    const colunas = Array.from({ length: totalDeColunas }, (_, indice) => {
      const posicao = indice + 1;
      const coluna = doCabecalho[indice];
      const nomeOriginal = coluna?.nome ?? null;
      const daColuna = contadores[indice] ?? criarDaColuna(indice);
      const veredito = julgar(daColuna);
      if (veredito.achados.length > 0) vereditos.set(posicao, veredito);
      // Uma coluna vazia não desmente o nome dela.
      if (daColuna.preenchidas > 0) {
        const tipos = veredito.achados.map(({ tipo }) => tipo);
        for (const tipo of tiposDesmentidos(nomeOriginal, tipos)) {
          contradicoes.push({ codigo: "nome-contradito", aba, coluna: posicao, tipo });
        }
      }
      return {
        posicao,
        ...nomeDaColuna(nomeOriginal, cabecalho),
        oculta: coluna?.oculta ?? ocultasAlem.has(posicao),
        preenchidas: daColuna.preenchidas,
        achados: veredito.achados,
        coincidencias: veredito.coincidencias,
      };
    });
    return {
      tabela: {
        aba,
        ...nomeDaAba(nome),
        oculta,
        cabecalho,
        completa,
        totalDeLinhas,
        colunas,
        foraDosDados: foraDosDados.achados,
        avisos: [...avisos, ...contradicoes],
      },
      vereditos,
      foraDosDados,
    };
  };

  return { contar, fechar };
};

/**
 * Lê um arquivo e julga as colunas dele.
 *
 * @param {Blob} blob O arquivo.
 * @param {Partial<Limites>} reducoes Limites menores.
 * @returns {Promise<{ julgadas: TabelaJulgada[], avisos: Aviso[] } | { motivo: MotivoDeRecusa }>}
 *   As tabelas julgadas, ou a recusa do leitor.
 */
const julgarArquivo = async (blob, reducoes) => {
  /** @type {TabelaJulgada[]} */
  const julgadas = [];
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
        if (aberta) julgadas.push(aberta.fechar(evento));
        break;
      case "fim":
        avisos = evento.avisos;
        break;
      case "recusa":
        return { motivo: evento.motivo };
    }
  }
  return { julgadas, avisos };
};

// --- Segunda leitura: quantos valores distintos há, e em que linhas ---

/**
 * O que se conta no arquivo inteiro.
 *
 * @typedef {object} ContagemDoArquivo
 * @property {Record<TipoComDistintos, Distintos>} distintos Os valores distintos.
 * @property {number[]} combinacoes Quantas linhas há em cada combinação de tipos.
 */

/**
 * Abre a contagem de uma tabela que já foi julgada.
 *
 * @param {EventoTabela} inicio O evento que a abriu no leitor.
 * @param {TabelaJulgada | undefined} julgada O que a primeira leitura disse dela.
 * @param {ContagemDoArquivo} doArquivo A do arquivo, que recebe a dela.
 * @param {Uint32Array} sementes As da análise.
 * @returns {{ contar: (linhas: Linha[]) => void, fechar: () => void }} A contagem. Fechá-la escreve
 *   o total em cada achado da tabela.
 */
const abrirContagemDaTabela = (inicio, julgada, doArquivo, sementes) => {
  // Só as colunas com achado têm lugar aqui: as outras não são nem olhadas.
  /** @type {(ContagemDaColuna | undefined)[]} */
  const porColuna = [];
  for (const [posicao, veredito] of julgada?.vereditos ?? []) {
    porColuna[posicao - 1] = abrirContagem(veredito, doArquivo.distintos, sementes);
  }

  /**
   * @param {number} combinacao Os tipos que uma linha inteira tem.
   * @returns {void}
   */
  const anotarLinha = (combinacao) => {
    doArquivo.combinacoes[combinacao] = (doArquivo.combinacoes[combinacao] ?? 0) + 1;
  };

  if (julgada && julgada.foraDosDados.achados.length > 0) {
    const foraDosDados = abrirContagem(julgada.foraDosDados, doArquivo.distintos, sementes);
    for (const { numero, valores } of linhasForaDosDados(inicio)) {
      let combinacao = 0;
      for (const valor of valores) combinacao |= foraDosDados.contar(valor, numero);
      anotarLinha(combinacao);
    }
    foraDosDados.fechar();
  }

  /**
   * @param {Linha[]} linhas As próximas linhas.
   * @returns {void}
   */
  const contar = (linhas) => {
    if (porColuna.length === 0) return;
    for (const { numero, posicoes, valores } of linhas) {
      let combinacao = 0;
      for (const [indice, valor] of valores.entries()) {
        const daColuna = porColuna[/** @type {number} */ (posicoes[indice]) - 1];
        if (daColuna) combinacao |= daColuna.contar(valor, numero);
      }
      anotarLinha(combinacao);
    }
  };

  /**
   * @returns {void}
   */
  const fechar = () => {
    for (const daColuna of porColuna) daColuna?.fechar();
  };

  return { contar, fechar };
};

/**
 * Lê um arquivo de novo e conta os valores distintos do que foi achado.
 *
 * @param {Blob} blob O arquivo.
 * @param {TabelaJulgada[]} julgadas O que a primeira leitura disse; os achados recebem os totais.
 * @param {ContagemDoArquivo} doArquivo A do arquivo, a preencher.
 * @param {Uint32Array} sementes As da análise.
 * @param {Partial<Limites>} reducoes Limites menores.
 * @returns {Promise<MotivoDeRecusa | null>} A recusa do leitor, se o arquivo deixou de poder ser
 *   lido entre as duas leituras; `null` se foi lido.
 */
const contarArquivo = async (blob, julgadas, doArquivo, sementes, reducoes) => {
  /** @type {ReturnType<typeof abrirContagemDaTabela> | null} */
  let aberta = null;
  for await (const evento of lerPlanilha(blob, reducoes)) {
    switch (evento.tipo) {
      case "tabela":
        aberta = abrirContagemDaTabela(
          evento,
          // Pela posição da aba, e não pela ordem: uma aba pode falhar só numa das leituras.
          julgadas.find(({ tabela }) => tabela.aba === evento.aba),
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
  const { julgadas, avisos } = julgado;

  /** @type {ContagemDoArquivo} */
  const doArquivo = {
    distintos: {
      cpf: criarDistintos(sementes),
      cnpj: criarDistintos(sementes),
      email: criarDistintos(sementes),
      telefone: criarDistintos(sementes),
    },
    combinacoes: criarCombinacoes(),
  };
  const haOQueContar = julgadas.some(
    ({ vereditos, foraDosDados }) => vereditos.size > 0 || foraDosDados.achados.length > 0,
  );
  if (haOQueContar) {
    const motivo = await contarArquivo(blob, julgadas, doArquivo, sementes, reducoes);
    if (motivo !== null) return { tipo: "recusa", arquivo, motivo };
  }

  const distintos = {
    cpf: doArquivo.distintos.cpf.contar(),
    cnpj: doArquivo.distintos.cnpj.contar(),
    email: doArquivo.distintos.email.contar(),
    telefone: doArquivo.distintos.telefone.contar(),
  };
  return {
    tipo: "planilha",
    arquivo,
    procurados: [...PROCURADOS],
    tabelas: julgadas.map(({ tabela }) => tabela),
    distintos,
    pessoas: contarPessoas(distintos, doArquivo.combinacoes),
    avisos,
  };
};

/**
 * Diz quais colunas de cada planilha têm um dos tipos procurados, e de quantas pessoas.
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
