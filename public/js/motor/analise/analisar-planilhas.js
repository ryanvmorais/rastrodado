/**
 * @file A entrada da análise, e a única função dela para quem usa o motor.
 *
 * `analisarPlanilhas` lê cada arquivo pelo leitor e diz o que cada coluna guarda e de quantas
 * pessoas são os dados. São duas leituras: só no fim da primeira se sabe de que tipo é uma coluna,
 * e a segunda conta os valores dela. Depois do último arquivo, diz o total do conjunto, em que a
 * pessoa que está em dois deles conta uma vez.
 *
 * O resultado traz tipos, contagens, posições e o nome da coluna ou da aba, quando ele não é, ele
 * mesmo, um dado; nenhum valor de célula.
 */

// @ts-check

import { lerPlanilha } from "../planilha/ler-planilha.js";
import { abrirContagem, contarCelula, criarContadores, julgar } from "./coluna.js";
import { criarReserva } from "./distintos.js";
import { PROCURADOS } from "./formas.js";
import { VALORES_GUARDADOS } from "./limites.js";
import { nomeDaAba, nomeDaColuna, tiposAnunciados, tiposDesmentidos } from "./nomes.js";
import { criarSoma, juntarSoma, passouDoLimite, totalizar } from "./soma.js";

/** @import { Aviso, MotivoDeRecusa } from "../planilha/avisos.js" */
/** @import { Cabecalho } from "../planilha/cabecalho.js" */
/** @import { Limites } from "../planilha/limites.js" */
/** @import { EventoFimDaTabela, EventoTabela, Linha } from "../planilha/tabela.js" */
/** @import { Achado, ContagemDaColuna, Contadores, Veredito } from "./coluna.js" */
/** @import { Contagem, Reserva } from "./distintos.js" */
/** @import { Tipo, TipoComDistintos } from "./formas.js" */
/** @import { LimitesDaAnalise } from "./limites.js" */
/** @import { AvisoDeNome } from "./nomes.js" */
/** @import { Pessoas } from "./pessoas.js" */
/** @import { Soma } from "./soma.js" */

/**
 * Faltou lugar para guardar os valores distintos: as contagens parciais são um "pelo menos".
 *
 * @typedef {{ codigo: "limite-de-distintos" }} AvisoDeLimite
 */

/** @typedef {Aviso | AvisoDeNome} AvisoDaTabela */

/**
 * Os limites que os testes reduzem: os da leitura e os da análise.
 *
 * @typedef {Partial<Limites & LimitesDaAnalise>} Reducoes
 */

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
 * @property {boolean} completa `false` se faltou algo numa das duas leituras: as contagens são
 *   parciais.
 * @property {number} totalDeLinhas As linhas de dados.
 * @property {ColunaAnalisada[]} colunas Todas, também as sem achado e as além do cabeçalho.
 * @property {Achado[]} foraDosDados O que há nas linhas acima do cabeçalho e no próprio cabeçalho.
 * @property {AvisoDaTabela[]} avisos Os do leitor, os da análise e, por último, os que só a segunda
 *   leitura deu.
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
 * @property {(Aviso | AvisoDeLimite)[]} avisos Os do leitor que não pertencem a uma tabela e,
 *   depois, o do limite.
 */

/**
 * @typedef {object} ItemRecusa
 * @property {"recusa"} tipo O nome do item.
 * @property {number} arquivo A posição na lista, a partir de 1.
 * @property {MotivoDeRecusa} motivo Por que o arquivo não foi analisado.
 */

/**
 * O total de todos os arquivos.
 *
 * @typedef {object} ItemConjunto
 * @property {"conjunto"} tipo O nome do item.
 * @property {number} arquivos Quantos há na lista, com os recusados.
 * @property {number} recusados Quantos foram recusados: o total não inclui nenhum deles.
 * @property {Tipo[]} procurados Os tipos procurados.
 * @property {Record<TipoComDistintos, Contagem>} distintos Os valores diferentes: o que se repete
 *   noutro arquivo conta uma vez.
 * @property {Pessoas} pessoas De quantas pessoas são os dados. A base pode não ser a de cada
 *   arquivo.
 * @property {AvisoDeLimite[]} avisos O do limite, se o total é parcial por causa dele.
 */

/** @typedef {ItemPlanilha | ItemRecusa} ItemDeArquivo */

/** @typedef {ItemDeArquivo | ItemConjunto} Item */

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

// ---------------------------------------------------------------------------
// PRIMEIRA LEITURA
// De que tipo é cada coluna, o que só se sabe no fim da tabela.
// ---------------------------------------------------------------------------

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
    criarContadores(tiposAnunciados(doCabecalho[indice]?.nome ?? null));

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
    return julgar(daqui, false);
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
 * Um arquivo depois da primeira leitura.
 *
 * @typedef {object} ArquivoJulgado
 * @property {TabelaJulgada[]} julgadas As tabelas, na ordem do arquivo.
 * @property {Aviso[]} avisos Os que não pertencem a uma tabela.
 */

/**
 * Lê um arquivo e julga as colunas dele.
 *
 * @param {Blob} blob O arquivo.
 * @param {Reducoes} reducoes Limites menores.
 * @returns {Promise<ArquivoJulgado | { motivo: MotivoDeRecusa }>} As tabelas julgadas, ou a recusa
 *   do leitor.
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

// ---------------------------------------------------------------------------
// SEGUNDA LEITURA
// Quantos valores distintos há, e em que linhas.
// ---------------------------------------------------------------------------

/**
 * Abre a contagem de uma tabela que já foi julgada.
 *
 * @param {EventoTabela} inicio O evento que a abriu no leitor.
 * @param {TabelaJulgada | undefined} julgada O que a primeira leitura disse dela.
 * @param {Soma} doArquivo A soma do arquivo, que recebe a dela.
 * @param {Reserva} reserva A da análise.
 * @returns {{ contar: (linhas: Linha[]) => void, fechar: () => void }} A contagem. Fechá-la escreve
 *   o total em cada achado da tabela.
 */
const abrirContagemDaTabela = (inicio, julgada, doArquivo, reserva) => {
  // Só as colunas com achado têm lugar aqui: as outras não são nem olhadas.
  /** @type {(ContagemDaColuna | undefined)[]} */
  const porColuna = [];
  for (const [posicao, veredito] of julgada?.vereditos ?? []) {
    porColuna[posicao - 1] = abrirContagem(veredito, doArquivo.distintos, reserva);
  }

  /**
   * @param {number} combinacao Os tipos que uma linha inteira tem.
   * @returns {void}
   */
  const anotarLinha = (combinacao) => {
    doArquivo.combinacoes[combinacao] = (doArquivo.combinacoes[combinacao] ?? 0) + 1;
  };

  if (julgada && julgada.foraDosDados.achados.length > 0) {
    const foraDosDados = abrirContagem(julgada.foraDosDados, doArquivo.distintos, reserva);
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
 * Acrescenta a uma lista os avisos que só a segunda leitura deu.
 *
 * O mesmo aviso pode vir com outra quantidade, se uma das leituras parou antes: fica o primeiro.
 *
 * @param {(Aviso | AvisoDeNome)[]} avisos A lista, que recebe os novos.
 * @param {Aviso[]} daSegunda Os da segunda leitura.
 * @returns {void}
 */
const acrescentarAvisos = (avisos, daSegunda) => {
  /**
   * @param {Aviso | AvisoDeNome} aviso Um aviso.
   * @returns {string} O que o distingue dos outros da lista.
   */
  const chave = (aviso) => `${aviso.codigo} ${"aba" in aviso ? aviso.aba : ""}`;
  const dados = new Set(avisos.map(chave));
  avisos.push(...daSegunda.filter((aviso) => !dados.has(chave(aviso))));
};

/**
 * Lê um arquivo de novo e conta os valores distintos do que foi achado.
 *
 * @param {Blob} blob O arquivo.
 * @param {ArquivoJulgado} julgado O que a primeira leitura disse: os achados recebem os totais, e a
 *   tabela em que esta leitura parou antes fica incompleta.
 * @param {Soma} doArquivo A soma do arquivo, a preencher.
 * @param {Reserva} reserva A da análise.
 * @param {Reducoes} reducoes Limites menores.
 * @returns {Promise<MotivoDeRecusa | null>} A recusa do leitor, se o arquivo deixou de poder ser
 *   lido entre as duas leituras; `null` se foi lido.
 */
const contarArquivo = async (blob, { julgadas, avisos }, doArquivo, reserva, reducoes) => {
  /** @type {ReturnType<typeof abrirContagemDaTabela> | null} */
  let aberta = null;
  /** @type {TabelaJulgada | undefined} */
  let julgada;
  // Pela posição da aba, e não pela ordem: uma aba pode falhar só numa das leituras.
  const porAba = new Map(julgadas.map((uma) => [uma.tabela.aba, uma]));
  // As que esta leitura ainda não entregou inteiras.
  const faltam = new Set(julgadas);
  for await (const evento of lerPlanilha(blob, reducoes)) {
    switch (evento.tipo) {
      case "tabela":
        julgada = porAba.get(evento.aba);
        aberta = abrirContagemDaTabela(evento, julgada, doArquivo, reserva);
        break;
      case "linhas":
        aberta?.contar(evento.linhas);
        break;
      case "fim-da-tabela":
        aberta?.fechar();
        if (!julgada) break;
        acrescentarAvisos(julgada.tabela.avisos, evento.avisos);
        if (evento.completa) faltam.delete(julgada);
        break;
      case "fim":
        acrescentarAvisos(avisos, evento.avisos);
        break;
      case "recusa":
        return evento.motivo;
    }
  }
  for (const { tabela } of faltam) tabela.completa = false;
  return null;
};

// ---------------------------------------------------------------------------
// O ARQUIVO
// ---------------------------------------------------------------------------

// Uma aba destas não guarda dados: é um gráfico, uma caixa de diálogo ou os comandos de uma macro.
// Sem ela, não falta nada.
const SEM_DADOS = new Set(["grafico", "macro", "dialogo"]);

/**
 * Marca como parciais as contagens de uma tabela em que faltou algo.
 *
 * @param {TabelaAnalisada} tabela A tabela.
 * @returns {void}
 */
const marcarParciais = ({ colunas, foraDosDados }) => {
  for (const { distintos } of [...colunas.flatMap(({ achados }) => achados), ...foraDosDados]) {
    if (distintos !== null) distintos.parcial = true;
  }
};

/**
 * Analisa um arquivo e, se ele foi lido, o põe na soma do conjunto.
 *
 * @param {Blob} blob O arquivo.
 * @param {number} arquivo A posição dele na lista, a partir de 1.
 * @param {Soma} doConjunto A soma do conjunto.
 * @param {Reserva} reserva A da análise.
 * @param {Reducoes} reducoes Limites menores.
 * @returns {Promise<ItemDeArquivo>} O resultado, ou a recusa do leitor.
 */
const analisarArquivo = async (blob, arquivo, doConjunto, reserva, reducoes) => {
  const julgado = await julgarArquivo(blob, reducoes);
  if ("motivo" in julgado) return { tipo: "recusa", arquivo, motivo: julgado.motivo };
  const { julgadas, avisos } = julgado;

  reserva.encheu = false;
  const doArquivo = criarSoma(reserva);
  const haOQueContar = julgadas.some(
    ({ vereditos, foraDosDados }) => vereditos.size > 0 || foraDosDados.achados.length > 0,
  );
  if (haOQueContar) {
    const motivo = await contarArquivo(blob, julgado, doArquivo, reserva, reducoes);
    if (motivo !== null) return { tipo: "recusa", arquivo, motivo };
  }

  const tabelas = julgadas.map(({ tabela }) => tabela);
  const incompletas = tabelas.filter(({ completa }) => !completa);
  for (const tabela of incompletas) marcarParciais(tabela);
  // A aba que falhou antes da primeira linha não vira tabela: só o aviso diz que ela existe.
  doArquivo.incompleta =
    incompletas.length > 0 ||
    avisos.some((aviso) => aviso.codigo === "aba-nao-lida" && !SEM_DADOS.has(aviso.motivo));

  /** @type {ItemPlanilha} */
  const item = {
    tipo: "planilha",
    arquivo,
    procurados: [...PROCURADOS],
    tabelas,
    ...totalizar(doArquivo),
    avisos: reserva.encheu ? [...avisos, { codigo: "limite-de-distintos" }] : avisos,
  };
  juntarSoma(doConjunto, doArquivo);
  return item;
};

/**
 * Diz quais colunas de cada planilha têm um dos tipos procurados, e de quantas pessoas.
 *
 * O próximo arquivo só é lido quando o próximo item é pedido.
 *
 * @param {Blob[]} arquivos Os arquivos; um `File` é um `Blob`.
 * @param {Reducoes} [reducoes={}] Limites menores, só para os testes.
 * @returns {AsyncGenerator<Item, void, undefined>} Um item por arquivo, na ordem da lista, e o do
 *   conjunto, sempre o último. Nenhuma exceção escapa por causa do conteúdo de um arquivo.
 */
export async function* analisarPlanilhas(arquivos, reducoes = {}) {
  const reserva = criarReserva(reducoes.valoresGuardados ?? VALORES_GUARDADOS);
  const doConjunto = criarSoma(reserva);
  let recusados = 0;
  for (const [indice, blob] of arquivos.entries()) {
    const arquivo = indice + 1;
    /** @type {ItemDeArquivo} */
    let item;
    try {
      item = await analisarArquivo(blob, arquivo, doConjunto, reserva, reducoes);
    } catch {
      // A mensagem original fica de fora: ela poderia citar o conteúdo da planilha.
      item = { tipo: "recusa", arquivo, motivo: "falha-interna" };
    }
    if (item.tipo === "recusa") recusados += 1;
    yield item;
  }
  // O que há num arquivo recusado, ninguém sabe: o total é um "pelo menos".
  doConjunto.incompleta ||= recusados > 0;
  yield {
    tipo: "conjunto",
    arquivos: arquivos.length,
    recusados,
    procurados: [...PROCURADOS],
    ...totalizar(doConjunto),
    avisos: passouDoLimite(doConjunto) ? [{ codigo: "limite-de-distintos" }] : [],
  };
}
