/**
 * @file Testes do resultado em JSON: o documento inteiro, os nomes dos campos dele e o código.
 *
 * O que se espera de cada arquivo é o que o motor devolve para os mesmos bytes, chamado aqui sem o
 * comando no meio.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { escreverDocumento } from "../../cli/documento.js";
import { juntarAnalise } from "../ajudas/juntar-analise.js";
import { montarCpfs, pontuarCpf } from "../ajudas/montar-documentos.js";
import { montarConteudo, montarZip, partesComAbas } from "../ajudas/montar-xlsx.js";
import { gravarArquivos, rodarComando } from "../ajudas/rodar-comando.js";

/** @import { Reducoes } from "../../public/js/motor/analise/analisar-planilhas.js" */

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
      tiposQueMudamOCodigo: TODOS_OS_TIPOS,
      arquivos: itens.map((item, i) => ({ caminho: nomes[i], caminhoOmitido: false, ...item })),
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
    });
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
      links: 0,
      naoAbertos: [{ caminho: "sumiu.csv", motivo: "nao-existe" }],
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
      tiposQueMudamOCodigo: TODOS_OS_TIPOS,
      arquivos: [],
      conjunto: null,
      foraDaAnalise: { ...NADA_DE_FORA, ignorados: { arquivos: 1, pastas: 0 }, txt: 1 },
    });
    assert.deepEqual([fechada.codigo, fechada.erro], [2, "Não encontrei sumiu.\n"]);
    assert.deepEqual(JSON.parse(fechada.saida), {
      versaoDoFormato: 1,
      tiposQueMudamOCodigo: TODOS_OS_TIPOS,
      arquivos: [],
      conjunto: null,
      foraDaAnalise: {
        ...NADA_DE_FORA,
        naoAbertos: [{ caminho: "sumiu", motivo: "nao-existe" }],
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
  const CAMPOS = [
    "versaoDoFormato",
    "tiposQueMudamOCodigo",
    "arquivos",
    ...[
      "caminho",
      "caminhoOmitido",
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
    const documentos = [
      JSON.parse(saida),
      await escreverComLimites("a;b\n1;2\n3;4;5\n", { colunas: 2 }),
      await escreverComLimites('a;b\n"Ana" Lima;1\nBeto;2\n', { caracteresRelidos: 0 }),
      await escreverComLimites(COM_CPF, { valoresGuardados: 1 }),
    ];

    const achados = new Set(documentos.flatMap((documento) => listarCampos(documento)));

    assert.deepEqual([...achados].sort(), [...CAMPOS].sort());
  });
});
