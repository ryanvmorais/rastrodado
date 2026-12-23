/**
 * @file Ajuda dos testes do leitor: junta os eventos de uma leitura num resultado só.
 *
 * Confere também a ordem deles, que é parte do contrato de `lerPlanilha`: um evento fora de lugar
 * reprova o teste, seja qual for o tema dele.
 */

// @ts-check

import assert from "node:assert/strict";

/** @import { Aviso, MotivoDeRecusa } from "../../public/js/motor/planilha/avisos.js" */
/** @import { Evento, EventoArquivo } from "../../public/js/motor/planilha/ler-planilha.js" */
/** @import { EventoFimDaTabela, EventoTabela } from "../../public/js/motor/planilha/tabela.js" */
/** @import { Linha } from "../../public/js/motor/planilha/tabela.js" */

/**
 * @typedef {object} TabelaJunta
 * @property {EventoTabela} inicio O evento que abriu a tabela.
 * @property {Linha[]} linhas As linhas de todos os lotes.
 * @property {Linha[]} todas As linhas preenchidas do arquivo, seja qual for o papel de cada uma:
 *   as anteriores, a do cabeçalho e as dos lotes.
 * @property {number[]} lotes Quantas linhas veio em cada lote.
 * @property {EventoFimDaTabela} fim O evento que a fechou.
 */

/**
 * @typedef {object} Leitura
 * @property {EventoArquivo | null} arquivo `null` se a recusa veio antes dele.
 * @property {TabelaJunta[]} tabelas As tabelas, na ordem.
 * @property {Aviso[] | null} avisos Os do evento `fim`; `null` se a leitura foi recusada.
 * @property {MotivoDeRecusa | null} recusa `null` se a leitura foi aceita.
 */

/**
 * Refaz a linha do cabeçalho a partir do nome das colunas.
 *
 * @param {EventoTabela} inicio O evento que abriu a tabela.
 * @returns {Linha[]} A linha; nenhuma, se não há cabeçalho.
 */
const linhaDoCabecalho = ({ linhaDoCabecalho: numero, colunas }) => {
  if (numero === null) return [];
  const comNome = colunas.flatMap(({ posicao, nome }) =>
    nome === null ? [] : [{ posicao, nome }],
  );
  return [
    {
      numero,
      posicoes: comNome.map(({ posicao }) => posicao),
      valores: comNome.map(({ nome }) => nome),
    },
  ];
};

/**
 * Percorre uma leitura até o fim.
 *
 * @param {AsyncIterable<Evento>} eventos O que `lerPlanilha` devolveu.
 * @returns {Promise<Leitura>} O resultado.
 * @throws {assert.AssertionError} Se um evento vem fora de ordem ou falta o último.
 */
export const juntarEventos = async (eventos) => {
  /** @type {Leitura} */
  const leitura = { arquivo: null, tabelas: [], avisos: null, recusa: null };
  /** @type {Omit<TabelaJunta, "fim" | "todas"> | null} */
  let aberta = null;
  let acabou = false;

  for await (const evento of eventos) {
    assert.equal(acabou, false, `"${evento.tipo}" veio depois do último evento`);
    switch (evento.tipo) {
      case "arquivo":
        assert.equal(leitura.arquivo, null, "o arquivo veio duas vezes");
        leitura.arquivo = evento;
        break;
      case "tabela":
        assert.ok(leitura.arquivo, "a tabela veio antes do arquivo");
        assert.equal(aberta, null, "a tabela veio antes do fim da anterior");
        aberta = { inicio: evento, linhas: [], lotes: [] };
        break;
      case "linhas":
        assert.ok(aberta, "as linhas vieram fora de uma tabela");
        aberta.linhas.push(...evento.linhas);
        aberta.lotes.push(evento.linhas.length);
        break;
      case "fim-da-tabela":
        assert.ok(aberta, "o fim da tabela veio sem ela");
        leitura.tabelas.push({
          ...aberta,
          todas: [
            ...aberta.inicio.anteriores,
            ...linhaDoCabecalho(aberta.inicio),
            ...aberta.linhas,
          ],
          fim: evento,
        });
        aberta = null;
        break;
      case "recusa":
        assert.equal(aberta, null, "a recusa veio dentro de uma tabela");
        // Pela contagem: escrever a diferença de uma tabela grande levaria a memória inteira.
        assert.equal(leitura.tabelas.length, 0, "a recusa veio depois de uma tabela");
        leitura.recusa = evento.motivo;
        acabou = true;
        break;
      case "fim":
        assert.equal(aberta, null, "o fim veio dentro de uma tabela");
        leitura.avisos = evento.avisos;
        acabou = true;
        break;
    }
  }

  assert.equal(acabou, true, "a leitura acabou sem `fim` nem `recusa`");
  return leitura;
};
