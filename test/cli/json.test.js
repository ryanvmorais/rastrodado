/**
 * @file Testes do resultado em JSON: o documento inteiro, os nomes dos campos dele e o código.
 *
 * O que se espera de cada arquivo é o que o motor devolve para os mesmos bytes, chamado aqui sem o
 * comando no meio.
 */

// @ts-check

import assert from "node:assert/strict";
import { symlinkSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import { escreverDocumento } from "../../cli/documento.js";
import { juntarAnalise } from "../ajudas/juntar-analise.js";
import { montarCpfs, pontuarCpf } from "../ajudas/montar-documentos.js";
import {
  clonarHistorico,
  gravarCommitComData,
  montarHistorico,
} from "../ajudas/montar-historico.js";
import { montarConteudo, montarZip, partesComAbas } from "../ajudas/montar-xlsx.js";
import { gravarArquivos, rodarComando } from "../ajudas/rodar-comando.js";

/** @import { Reducoes } from "../../public/js/motor/analise/analisar-planilhas.js" */
/** @import { Commit, Historico } from "../ajudas/montar-historico.js" */

const [A = "", B = ""] = montarCpfs(2).map(pontuarCpf);

const TODOS_OS_TIPOS = ["cpf", "cpf-mascarado", "cnpj", "email", "telefone"];
const NADA_DE_FORA = {
  ignorados: { arquivos: 0, pastas: 0 },
  padroesSemUso: [],
  txt: 0,
  temporarios: 0,
  links: 0,
  naoAbertos: [],
};

const LIMPO = "Produto;Preço\nLápis;3,90\n";
const COM_CPF = `CPF;Contato\n${A};a@exemplo.com.br\n${B};b@exemplo.com.br\n`;
const XLSX = montarZip(
  partesComAbas([
    { nome: "Loja", conteudo: montarConteudo([["Documento"], [A], [B]]) },
    {
      nome: "Antiga",
      conteudo: montarConteudo([
        ["Recado", "Valor"],
        [`falar com ${A}`, "3,90"],
      ]),
      estado: "hidden",
    },
  ]),
);
const PARCIAL = montarZip(
  partesComAbas([
    { nome: "Loja", conteudo: montarConteudo([["CPF"], [A]]) },
    { nome: "Metas", conteudo: "isto não é XML" },
  ]),
);

// ---------------------------------------------------------------------------
// O DOCUMENTO
// ---------------------------------------------------------------------------

describe("o comando com --json: o documento", () => {
  it("traz todos os arquivos, também os limpos e os recusados, com o item do motor", async (t) => {
    const conteudos = [COM_CPF, XLSX, LIMPO, "", PARCIAL];
    const nomes = ["clientes.csv", "lojas/fichas.xlsx", "estoque.csv", "vazio.csv", "metas.xlsx"];
    const pasta = gravarArquivos(
      t,
      Object.fromEntries(nomes.map((nome, i) => [nome, conteudos[i] ?? ""])),
    );
    const { itens, conjunto } = await juntarAnalise(conteudos.map((um) => new Blob([um])));
    // Controle: há de tudo entre os itens comparados.
    assert.deepEqual(
      itens.map((item) => (item.tipo === "recusa" ? item.motivo : item.pessoas.total)),
      [
        { total: 2, parcial: false },
        { total: 2, parcial: false },
        null,
        "vazio",
        { total: 1, parcial: true },
      ],
    );

    const { codigo, saida, erro } = await rodarComando(pasta, ["--json", ...nomes]);

    assert.deepEqual([codigo, erro], [2, ""]);
    assert.deepEqual(JSON.parse(saida), {
      versaoDoFormato: 1,
      historico: null,
      tiposQueMudamOCodigo: TODOS_OS_TIPOS,
      arquivos: itens.map((item, i) => ({
        caminho: nomes[i],
        caminhoOmitido: false,
        versao: null,
        ...item,
      })),
      conjunto,
      foraDaAnalise: NADA_DE_FORA,
    });
  });

  it("diz o que ficou de fora e por quê, e as contas do conjunto viram parciais", async (t) => {
    const pasta = gravarArquivos(t, {
      "dados/clientes.csv": COM_CPF,
      "dados/modelo.tsv": LIMPO,
      "dados/notas.txt": "x",
      "dados/~$clientes.xlsx": "x",
      "dados/testes/a.csv": LIMPO,
      "fora/b.csv": LIMPO,
    });
    // O Windows cria este tipo de link sem permissão especial; os outros sistemas o ignoram.
    symlinkSync(join(pasta, "fora"), join(pasta, "dados", "atalho"), "junction");
    const argumentos = [
      "sumiu.csv",
      "dados",
      "--json",
      "--ignorar",
      "testes/",
      "--ignorar=*.tsv",
      "--ignorar=*.cvs",
    ];

    const { codigo, saida, erro } = await rodarComando(pasta, argumentos);

    assert.equal(codigo, 2);
    // As mensagens saem também em JSON: quem roda à mão as vê, e o documento não se mistura a elas.
    assert.equal(
      erro,
      [
        "Não encontrei sumiu.csv.",
        "Nenhum arquivo casou com --ignorar *.cvs. Confira se ele está escrito certo.",
        "",
      ].join("\n"),
    );
    const { arquivos, conjunto, foraDaAnalise } = JSON.parse(saida);
    assert.deepEqual(
      arquivos.map((/** @type {{ caminho: string }} */ { caminho }) => caminho),
      ["dados/clientes.csv"],
    );
    assert.deepEqual(foraDaAnalise, {
      ignorados: { arquivos: 1, pastas: 1 },
      padroesSemUso: ["*.cvs"],
      txt: 1,
      temporarios: 1,
      links: 1,
      naoAbertos: [{ caminho: "sumiu.csv", motivo: "nao-existe", versao: null }],
    });
    assert.deepEqual(
      [conjunto.distintos, conjunto.pessoas],
      [
        {
          cpf: { total: 2, parcial: true },
          cnpj: { total: 0, parcial: true },
          email: { total: 2, parcial: true },
          telefone: { total: 0, parcial: true },
        },
        { base: "cpf", total: { total: 2, parcial: true }, linhasForaDaBase: 0 },
      ],
    );
  });

  it("sem nenhuma planilha, a lista é vazia, e o conjunto, null", async (t) => {
    const pasta = gravarArquivos(t, { "dados/notas.txt": "x", "dados/a.csv": LIMPO });

    const vazia = await rodarComando(pasta, ["dados", "--ignorar", "*.csv", "--json"]);
    const fechada = await rodarComando(pasta, ["sumiu", "--json"]);

    assert.deepEqual([vazia.codigo, vazia.erro], [0, ""]);
    assert.deepEqual(JSON.parse(vazia.saida), {
      versaoDoFormato: 1,
      historico: null,
      tiposQueMudamOCodigo: TODOS_OS_TIPOS,
      arquivos: [],
      conjunto: null,
      foraDaAnalise: { ...NADA_DE_FORA, ignorados: { arquivos: 1, pastas: 0 }, txt: 1 },
    });
    assert.deepEqual([fechada.codigo, fechada.erro], [2, "Não encontrei sumiu.\n"]);
    assert.deepEqual(JSON.parse(fechada.saida), {
      versaoDoFormato: 1,
      historico: null,
      tiposQueMudamOCodigo: TODOS_OS_TIPOS,
      arquivos: [],
      conjunto: null,
      foraDaAnalise: {
        ...NADA_DE_FORA,
        naoAbertos: [{ caminho: "sumiu", motivo: "nao-existe", versao: null }],
      },
    });
  });

  it("diz os tipos de --tipos, na ordem dos procurados, e mostra os achados dos outros", async (t) => {
    const pasta = gravarArquivos(t, { "clientes.csv": COM_CPF });
    const argumentos = ["clientes.csv", "--json", "--tipos", "telefone,cnpj"];

    const { codigo, saida } = await rodarComando(pasta, argumentos);

    const { tiposQueMudamOCodigo, arquivos } = JSON.parse(saida);
    assert.equal(codigo, 0);
    assert.deepEqual(tiposQueMudamOCodigo, ["cnpj", "telefone"]);
    const { colunas } = arquivos[0].tabelas[0];
    assert.deepEqual([colunas[0].achados[0].tipo, colunas[1].achados[0].tipo], ["cpf", "email"]);
  });

  it("sai de uma vez, depois do último arquivo e do andamento", async (t) => {
    const pasta = gravarArquivos(t, { "a.csv": COM_CPF, "b.csv": LIMPO });
    const APAGAR = `\r${" ".repeat("Analisando 1 de 2…".length)}\r`;
    /** @type {string[]} */
    const escritos = [];

    await rodarComando(pasta, ["a.csv", "b.csv", "--json"], {
      terminal: true,
      saida: (texto) => {
        // Cada trecho precisa ser um documento inteiro: metade de um não passa no `parse`.
        assert.ok(texto.endsWith("}\n"));
        escritos.push(`documento com ${JSON.parse(texto).arquivos.length}`);
      },
      erro: (texto) => void escritos.push(texto),
    });

    assert.deepEqual(escritos, [
      "\rAnalisando 1 de 2…",
      "\rAnalisando 2 de 2…",
      APAGAR,
      "documento com 2",
    ]);
  });

  it("um erro de uso vai para a saída de erro, sem nenhum documento", async (t) => {
    const pasta = gravarArquivos(t, { "estoque.csv": LIMPO });
    assert.deepEqual(await rodarComando(pasta, ["estoque.csv", "--json", "--jsn"]), {
      codigo: 2,
      saida: "",
      erro: "Não conheço a opção --jsn. Veja as opções com: rastrodado --ajuda\n",
    });
  });

  it("o nome que mexe com o terminal sai escapado, e quem lê o documento o recebe inteiro", async (t) => {
    const nome = "Cor\u{1B}[31m\u{7F}\u{9B}0m\u{202E}\u{2066}\u{2028}\u{2029}fim";
    const pasta = gravarArquivos(t, { "a\u{202E}b.csv": `${nome};Preço\nLápis;3,90\n` });

    const { saida } = await rodarComando(pasta, [".", "--json"]);

    // Só a quebra de linha do próprio documento sai crua.
    assert.deepEqual(saida.match(/(?!\n)[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}]/gu), null);
    const { arquivos } = JSON.parse(saida);
    assert.equal(arquivos[0].tabelas[0].colunas[0].nome, nome);
    // O caminho é o do texto, sem eles.
    assert.deepEqual([arquivos[0].caminho, arquivos[0].caminhoOmitido], ["ab.csv", false]);
  });
});

// ---------------------------------------------------------------------------
// O DOCUMENTO DE UM HISTÓRICO
// ---------------------------------------------------------------------------

/**
 * Escreve a versão esperada.
 *
 * @param {Historico} historico O repositório.
 * @param {number} commit A posição do commit na lista do teste, um por dia.
 * @param {{ noCommitAtual?: boolean, outros?: string[] }} [resto={}] Se ela está no commit atual e
 *   os outros caminhos.
 * @returns {object} O campo `versao`.
 */
const esperarVersao = ({ commits }, commit, { noCommitAtual = false, outros = [] } = {}) => ({
  commit: commits[commit],
  data: `2026-01-${String(5 + commit).padStart(2, "0")}T12:00:00-03:00`,
  noCommitAtual,
  outrosCaminhos: outros.map((caminho) => ({ caminho, caminhoOmitido: false })),
});

describe("--historico com --json: o documento", () => {
  it("traz todas as versões, também as sem achado, com o commit, a data e os caminhos", async (t) => {
    const historico = montarHistorico(t, [
      { arquivos: { "clientes.csv": COM_CPF, "vazio.csv": "" } },
      { arquivos: { "clientes.csv": null, "dados/clientes.csv": COM_CPF, "vazio.csv": null } },
      { arquivos: { "dados/clientes.csv": LIMPO } },
    ]);
    const { itens, conjunto } = await juntarAnalise(
      [LIMPO, COM_CPF, ""].map((conteudo) => new Blob([conteudo])),
    );
    let erro = "";

    const { codigo, saida } = await rodarComando(historico.pasta, ["--historico", ".", "--json"], {
      terminal: true,
      erro: (texto) => void (erro += texto),
    });

    assert.equal(codigo, 2);
    assert.ok(erro.includes("\rAnalisando a versão 3 de 3…"), "o andamento não é o do histórico");
    const lugares = [
      {
        caminho: "dados/clientes.csv",
        versao: esperarVersao(historico, 2, { noCommitAtual: true }),
      },
      {
        caminho: "dados/clientes.csv",
        versao: esperarVersao(historico, 0, { outros: ["clientes.csv"] }),
      },
      { caminho: "vazio.csv", versao: esperarVersao(historico, 0) },
    ];
    assert.deepEqual(JSON.parse(saida), {
      versaoDoFormato: 1,
      // A recusa muda o código, e não o histórico: nada falta nele.
      historico: { completo: true, faltas: [] },
      tiposQueMudamOCodigo: TODOS_OS_TIPOS,
      arquivos: itens.map((item, i) => ({ caminhoOmitido: false, ...lugares[i], ...item })),
      conjunto,
      foraDaAnalise: NADA_DE_FORA,
    });
  });

  it("a data inválida de um commit sai null", async (t) => {
    const historico = montarHistorico(t, [{ arquivos: { "estoque.csv": LIMPO } }]);
    const commit = gravarCommitComData(historico, "lixo");
    historico.git("update-ref", "refs/heads/main", commit);

    const { saida } = await rodarComando(historico.pasta, ["--historico", ".", "--json"]);

    assert.deepEqual(JSON.parse(saida).arquivos[0].versao, {
      commit,
      data: null,
      noCommitAtual: true,
      outrosCaminhos: [],
    });
  });

  it("diz o que falta no histórico, e as contas do conjunto viram parciais", async (t) => {
    const { clone } = clonarHistorico(
      t,
      ["--depth=1"],
      [{ arquivos: { "antiga.csv": COM_CPF } }, { arquivos: { "clientes.csv": COM_CPF } }],
    );

    const { codigo, saida, erro } = await rodarComando(clone.pasta, ["--historico", ".", "--json"]);

    assert.deepEqual([codigo, erro], [2, ""]);
    const { historico, arquivos, conjunto } = JSON.parse(saida);
    assert.deepEqual(historico, { completo: false, faltas: ["clone-raso"] });
    assert.equal(arquivos.length, 1);
    assert.deepEqual(conjunto.pessoas.total, { total: 2, parcial: true });
  });

  it("a versão que não chega ao motor sai entre as não abertas, com o motivo", async (t) => {
    const { inteiro, clone } = clonarHistorico(
      t,
      ["--filter=blob:none"],
      [
        { arquivos: { "antiga.csv": COM_CPF } },
        { arquivos: { "antiga.csv": null, [`pasta/${A}.csv`]: LIMPO } },
      ],
    );

    const { codigo, saida, erro } = await rodarComando(clone.pasta, ["--historico", ".", "--json"]);

    assert.deepEqual([codigo, erro], [2, ""]);
    assert.deepEqual(JSON.parse(saida), {
      versaoDoFormato: 1,
      historico: { completo: false, faltas: ["clone-parcial"] },
      tiposQueMudamOCodigo: TODOS_OS_TIPOS,
      arquivos: [],
      conjunto: null,
      foraDaAnalise: {
        ...NADA_DE_FORA,
        naoAbertos: [
          {
            caminho: "antiga.csv",
            motivo: "conteudo-ausente",
            versao: esperarVersao(inteiro, 0),
          },
          {
            // Sem a posição ao lado, que uma pasta daria: o commit já diz onde ela está.
            caminho: "pasta/[nome omitido]",
            motivo: "conteudo-ausente",
            versao: esperarVersao(inteiro, 1, { noCommitAtual: true }),
          },
        ],
      },
    });
  });

  it("sem nenhuma planilha, diz que o histórico está completo", async (t) => {
    const historico = montarHistorico(t, [{ arquivos: { "leia.md": "x" } }]);

    const { codigo, saida } = await rodarComando(historico.pasta, ["--historico", ".", "--json"]);

    assert.equal(codigo, 0);
    assert.deepEqual(JSON.parse(saida), {
      versaoDoFormato: 1,
      historico: { completo: true, faltas: [] },
      tiposQueMudamOCodigo: TODOS_OS_TIPOS,
      arquivos: [],
      conjunto: null,
      foraDaAnalise: NADA_DE_FORA,
    });
  });

  it("o item de uma versão é o do mesmo arquivo numa pasta, em CSV e em XLSX", async (t) => {
    const arquivos = { "clientes.csv": COM_CPF, "fichas.xlsx": XLSX, "metas.xlsx": PARCIAL };
    const pasta = gravarArquivos(t, arquivos);
    const historico = montarHistorico(t, [{ arquivos }]);

    const daPasta = await rodarComando(pasta, [...Object.keys(arquivos), "--json"]);
    const doHistorico = await rodarComando(historico.pasta, ["--historico", ".", "--json"]);

    /**
     * Tira de cada item o campo que só tem valor num histórico.
     *
     * @param {string} saida O documento.
     * @returns {object[]} Os itens, sem ele.
     */
    const semVersao = (saida) =>
      JSON.parse(saida).arquivos.map((/** @type {{ versao: unknown }} */ { versao, ...item }) => {
        assert.notEqual(versao, undefined);
        return item;
      });
    const itens = semVersao(doHistorico.saida);
    assert.equal(itens.length, 3);
    assert.deepEqual(itens, semVersao(daPasta.saida));
  });
});

// ---------------------------------------------------------------------------
// O CÓDIGO
// ---------------------------------------------------------------------------

describe("o comando com --json: o código e as mensagens são os da saída em texto", () => {
  const ARQUIVOS = {
    "clientes.csv": COM_CPF,
    "estoque.csv": LIMPO,
    "vazio.csv": "",
    "metas.xlsx": PARCIAL,
    "pasta/leia.md": "x",
  };

  for (const { argumentos, codigo } of [
    { argumentos: ["estoque.csv"], codigo: 0 },
    { argumentos: ["pasta"], codigo: 0 },
    { argumentos: ["clientes.csv", "--tipos", "cnpj"], codigo: 0 },
    { argumentos: ["clientes.csv", "estoque.csv"], codigo: 1 },
    { argumentos: ["clientes.csv", "--tipos", "email"], codigo: 1 },
    { argumentos: ["clientes.csv", "vazio.csv"], codigo: 2 },
    { argumentos: ["metas.xlsx"], codigo: 2 },
    { argumentos: ["clientes.csv", "sumiu.csv"], codigo: 2 },
    { argumentos: ["sumiu.csv"], codigo: 2 },
  ]) {
    it(`${codigo} com ${argumentos.join(" ")}`, async (t) => {
      const pasta = gravarArquivos(t, ARQUIVOS);

      const texto = await rodarComando(pasta, argumentos);
      const json = await rodarComando(pasta, [...argumentos, "--json"]);

      assert.deepEqual([texto.codigo, json.codigo], [codigo, codigo]);
      assert.equal(json.erro, texto.erro);
      assert.equal(JSON.parse(json.saida).versaoDoFormato, 1);
    });
  }

  /** @type {Commit[]} */
  const APAGADA = [
    { arquivos: { "clientes.csv": COM_CPF } },
    { arquivos: { "clientes.csv": null, "estoque.csv": LIMPO } },
  ];
  for (const { caso, commits, clone = [], opcoes = [], codigo } of [
    { caso: "um histórico limpo", commits: APAGADA.slice(1), codigo: 0 },
    { caso: "um achado só no histórico", commits: APAGADA, codigo: 1 },
    { caso: "outro tipo em --tipos", commits: APAGADA, opcoes: ["--tipos", "cnpj"], codigo: 0 },
    { caso: "um padrão sem uso", commits: APAGADA, opcoes: ["--ignorar", "nada"], codigo: 1 },
    { caso: "um clone raso", commits: APAGADA, clone: ["--depth=1"], codigo: 2 },
    { caso: "uma versão recusada", commits: [{ arquivos: { "vazio.csv": "" } }], codigo: 2 },
  ]) {
    it(`--historico: ${codigo} com ${caso}`, async (t) => {
      const { pasta } =
        clone.length > 0 ? clonarHistorico(t, clone, commits).clone : montarHistorico(t, commits);
      const argumentos = ["--historico", ".", ...opcoes];

      const texto = await rodarComando(pasta, argumentos);
      const json = await rodarComando(pasta, [...argumentos, "--json"]);

      assert.deepEqual([texto.codigo, json.codigo], [codigo, codigo]);
      assert.equal(json.erro, texto.erro);
      assert.notEqual(JSON.parse(json.saida).historico, null);
    });
  }
});

// ---------------------------------------------------------------------------
// OS NOMES DOS CAMPOS
// ---------------------------------------------------------------------------

describe("os campos do JSON, versão 1", () => {
  /**
   * Junta os endereços de todos os campos de um valor.
   *
   * @param {unknown} valor O valor.
   * @param {string} [endereco=""] Onde ele está no documento.
   * @returns {string[]} Os endereços, com `[]` no lugar da posição numa lista. Podem se repetir.
   */
  const listarCampos = (valor, endereco = "") => {
    if (Array.isArray(valor)) return valor.flatMap((um) => listarCampos(um, `${endereco}[]`));
    if (typeof valor !== "object" || valor === null) return [];
    return Object.entries(valor).flatMap(([nome, dentro]) => {
      const campo = endereco === "" ? nome : `${endereco}.${nome}`;
      return [campo, ...listarCampos(dentro, campo)];
    });
  };

  /**
   * Escreve o documento de um CSV lido com limites menores, que um arquivo pequeno alcança.
   *
   * @param {string} csv O conteúdo.
   * @param {Reducoes} reducoes Os limites.
   * @returns {Promise<unknown>} O documento, já lido.
   */
  const escreverComLimites = async (csv, reducoes) => {
    const arquivo = new Blob([csv]);
    const { itens, conjunto } = await juntarAnalise([arquivo], reducoes);
    const escolha = {
      arquivos: [{ caminho: "a.csv", posicao: 1, arquivo }],
      fechados: [],
      fora: { ignorados: { arquivos: 0, pastas: 0 }, txt: 0, temporarios: 0, links: 0 },
      semUso: [],
    };
    return JSON.parse(escreverDocumento(itens, conjunto, escolha, null));
  };

  // Tirar um nome daqui, ou trocá-lo, quebra quem lê o documento: pede outra `versaoDoFormato`.
  const CONTAGEM = ["total", "parcial"];
  const ACHADO = [
    "tipo",
    "veredito",
    "celulas",
    "emTexto",
    "recuperados",
    "distintos",
    ...CONTAGEM.map((nome) => `distintos.${nome}`),
    "linhas",
  ];
  const TOTAIS = [
    "procurados",
    "distintos",
    ...["cpf", "cnpj", "email", "telefone"].flatMap((tipo) => [
      `distintos.${tipo}`,
      ...CONTAGEM.map((nome) => `distintos.${tipo}.${nome}`),
    ]),
    "pessoas",
    "pessoas.base",
    "pessoas.total",
    ...CONTAGEM.map((nome) => `pessoas.total.${nome}`),
    "pessoas.linhasForaDaBase",
    "avisos",
    "avisos[].codigo",
  ];
  const VERSAO = [
    "versao",
    ...[
      "commit",
      "data",
      "noCommitAtual",
      "outrosCaminhos",
      "outrosCaminhos[].caminho",
      "outrosCaminhos[].caminhoOmitido",
    ].map((nome) => `versao.${nome}`),
  ];
  const CAMPOS = [
    "versaoDoFormato",
    "historico",
    "historico.completo",
    "historico.faltas",
    "tiposQueMudamOCodigo",
    "arquivos",
    ...[
      "caminho",
      "caminhoOmitido",
      ...VERSAO,
      "tipo",
      "arquivo",
      "motivo",
      ...TOTAIS,
      "avisos[].aba",
      "avisos[].motivo",
      "avisos[].origens",
      "tabelas",
      ...[
        "aba",
        "nome",
        "nomeOmitido",
        "oculta",
        "cabecalho",
        "completa",
        "totalDeLinhas",
        "colunas",
        ...[
          "posicao",
          "nome",
          "nomeOmitido",
          "oculta",
          "preenchidas",
          "achados",
          ...ACHADO.map((nome) => `achados[].${nome}`),
          "coincidencias",
        ].map((nome) => `colunas[].${nome}`),
        "foraDosDados",
        ...ACHADO.map((nome) => `foraDosDados[].${nome}`),
        "avisos",
        ...[
          "codigo",
          "aba",
          "quantidade",
          "linhas",
          "linha",
          "limite",
          "conteudos",
          "coluna",
          "tipo",
        ].map((nome) => `avisos[].${nome}`),
      ].map((nome) => `tabelas[].${nome}`),
    ].map((nome) => `arquivos[].${nome}`),
    "conjunto",
    ...["tipo", "arquivos", "recusados", ...TOTAIS].map((nome) => `conjunto.${nome}`),
    "foraDaAnalise",
    ...[
      "ignorados",
      "ignorados.arquivos",
      "ignorados.pastas",
      "padroesSemUso",
      "txt",
      "temporarios",
      "links",
      "naoAbertos",
      "naoAbertos[].caminho",
      "naoAbertos[].motivo",
      ...VERSAO.map((nome) => `naoAbertos[].${nome}`),
    ].map((nome) => `foraDaAnalise.${nome}`),
  ];

  it("são os da lista, nenhum a mais e nenhum a menos", async (t) => {
    const pasta = gravarArquivos(t, {
      "vazio.csv": "",
      // Uma aspa sem par, que cita a linha dela, e um nome que os valores desmentem.
      "aspas.csv": 'Nome;CPF\n"Ana;1\nBia;2\n',
      "tudo.xlsx": montarZip(
        partesComAbas(
          [
            {
              nome: "Loja",
              conteudo: montarConteudo([
                ["enviada por ana@exemplo.com.br"],
                ["Documento", "Turma"],
                [A, "1"],
                [B, "2"],
              ]),
              relacoes: [{ tipo: "comments", alvo: "../comments1.xml" }],
            },
            { nome: "Metas", conteudo: "isto não é XML" },
          ],
          undefined,
          [{ tipo: "externalLink", alvo: "externalLinks/externalLink1.xml" }],
        ),
      ),
    });
    const { saida } = await rodarComando(pasta, [".", "sumiu.csv", "--json"]);
    // A mesma planilha em dois caminhos: no original, ela é lida; no clone, falta.
    const { inteiro, clone } = clonarHistorico(
      t,
      ["--filter=blob:none"],
      [{ arquivos: { "a.csv": LIMPO, "b.csv": LIMPO } }],
    );
    const lida = await rodarComando(inteiro.pasta, ["--historico", ".", "--json"]);
    const ausente = await rodarComando(clone.pasta, ["--historico", ".", "--json"]);
    const documentos = [
      JSON.parse(saida),
      JSON.parse(lida.saida),
      JSON.parse(ausente.saida),
      await escreverComLimites("a;b\n1;2\n3;4;5\n", { colunas: 2 }),
      await escreverComLimites('a;b\n"Ana" Lima;1\nBeto;2\n', { caracteresRelidos: 0 }),
      await escreverComLimites(COM_CPF, { valoresGuardados: 1 }),
    ];

    const achados = new Set(documentos.flatMap((documento) => listarCampos(documento)));

    assert.deepEqual([...achados].sort(), [...CAMPOS].sort());
  });
});
