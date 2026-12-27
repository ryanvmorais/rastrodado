/**
 * @file Testes do comando com pastas: o que é lido, em que ordem, e o que a saída diz do resto.
 *
 * Cada caso de algo que falta tem ao lado a mesma pasta sem o problema: sem ela, um código 2 vindo
 * de outro lugar passaria pelo certo.
 */

// @ts-check

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import { montarCpfs, pontuarCpf } from "../ajudas/montar-documentos.js";
import { montarOle } from "../ajudas/montar-ole.js";
import { montarConteudo, montarZip, partesComAbas } from "../ajudas/montar-xlsx.js";
import { gravarArquivos, rodarComando } from "../ajudas/rodar-comando.js";

const CPFS = montarCpfs(9).map(pontuarCpf);
const [A = ""] = CPFS;

const LIMPO = "Produto;Preço\nLápis;3,90\nCaneta;4,50\n";
const COM_CPF = `CPF\n${A}\n`;
const XLSX = montarZip(partesComAbas([{ nome: "Loja", conteudo: montarConteudo([["CPF"], [A]]) }]));

const NO_WINDOWS = process.platform === "win32";
const SEM_PERMISSOES =
  (NO_WINDOWS && "no Windows, o chmod não tira a leitura") ||
  (process.getuid?.() === 0 && "o administrador lê tudo");

/**
 * Completa o texto esperado com o que todo resultado tem no fim.
 *
 * @param {string[]} linhas As linhas do começo.
 * @returns {string} A saída inteira.
 */
const esperar = (...linhas) =>
  [
    ...linhas,
    "Procurados: CPF, CNPJ, e-mail e telefone.",
    "Nomes, endereços, datas de nascimento e outros dados não são procurados.",
    "",
  ].join("\n");

/**
 * Lista os arquivos que tiveram um resultado, na ordem da saída.
 *
 * @param {string} saida A saída padrão.
 * @returns {string[]} O caminho de cada um: a linha que vem antes da primeira com o resultado dele.
 */
const listarLidos = (saida) =>
  saida
    .split("\n")
    .filter((linha, i, linhas) => !linha.startsWith("- ") && linhas[i + 1]?.startsWith("- "));

// ---------------------------------------------------------------------------
// O QUE É LIDO
// ---------------------------------------------------------------------------

describe("o comando numa pasta: o que é lido", () => {
  it("as planilhas dela e das subpastas, com o texto inteiro", async (t) => {
    const pasta = gravarArquivos(t, {
      "planilhas/clientes.csv": COM_CPF,
      "planilhas/2026/estoque.csv": LIMPO,
      "planilhas/2026/maio/notas.txt": COM_CPF,
      "planilhas/2026/maio/LISTA.TXT": COM_CPF,
      "planilhas/leia.md": A,
      "fora.csv": COM_CPF,
    });
    const linhas = [
      "planilhas/clientes.csv",
      "- 1 pessoa, contada pelos CPFs diferentes.",
      "- coluna A (CPF): 1 de CPF. Na coluna inteira.",
      "",
      "1 pessoa, contada pelos CPFs diferentes.",
      "Quem aparece em mais de um arquivo conta uma vez.",
      "",
      "2 planilhas: 1 com algum dos dados procurados, 1 sem nenhum deles.",
      "Fora da análise: 2 arquivos TXT (indique cada um pelo nome para lê-lo).",
    ];

    for (const indicado of ["planilhas", "planilhas/", "./planilhas", join(pasta, "planilhas")]) {
      const { codigo, saida, erro } = await rodarComando(pasta, [indicado]);
      const comeco = `${pasta.replaceAll("\\", "/")}/`;
      assert.deepEqual([codigo, erro], [1, ""]);
      // O endereço completo sai completo; os outros três, iguais.
      assert.equal(saida.startsWith(comeco), indicado.startsWith(pasta));
      assert.equal(saida.replace(comeco, ""), esperar(...linhas));
    }
  });

  for (const nome of ["a.csv", "a.tsv", "A.CSV", "a.Tsv", ".csv", ".oculta.csv"]) {
    it(`lê ${nome}`, async (t) => {
      const { codigo, saida } = await rodarComando(gravarArquivos(t, { [nome]: COM_CPF }), ["."]);
      assert.deepEqual([codigo, listarLidos(saida)], [1, [nome]]);
    });
  }

  for (const nome of ["a.xlsx", "a.xlsm", "A.XLSX", "a.Xlsm"]) {
    it(`lê ${nome}`, async (t) => {
      const { codigo, saida } = await rodarComando(gravarArquivos(t, { [nome]: XLSX }), ["."]);
      assert.deepEqual([codigo, listarLidos(saida)], [1, [nome]]);
    });
  }

  for (const nome of ["a.md", "a.json", "csv", "a.csv.bak", "a.xlsx~", "acsv"]) {
    it(`não lê nem cita ${nome}`, async (t) => {
      const pasta = gravarArquivos(t, { [nome]: COM_CPF, "estoque.csv": LIMPO });
      assert.deepEqual(await rodarComando(pasta, ["."]), {
        codigo: 0,
        saida: esperar("1 planilha, sem nenhum dos dados procurados."),
        erro: "",
      });
      // Controle: indicado pelo nome, o mesmo arquivo é lido.
      assert.equal((await rodarComando(pasta, [nome])).codigo, 1);
    });
  }

  for (const { nome, conteudo, frase } of [
    {
      nome: "antiga.xls",
      conteudo: montarOle(["Workbook"]).bytes,
      frase: "Não foi lido. Este é o formato antigo do Excel, que o comando não lê.",
    },
    {
      nome: "BINARIA.XLSB",
      conteudo: montarZip([{ nome: "xl/workbook.bin", conteudo: "x" }]),
      frase: "Não foi lido. Este é o formato XLSB do Excel, que o comando não lê.",
    },
    {
      nome: "livre.ods",
      conteudo: montarZip([
        {
          nome: "mimetype",
          conteudo: "application/vnd.oasis.opendocument.spreadsheet",
          comprimida: false,
        },
      ]),
      frase: "Não foi lido. Este é o formato ODS, do LibreOffice, que o comando não lê.",
    },
  ]) {
    it(`diz que ${nome} não foi lido, e por quê`, async (t) => {
      const pasta = gravarArquivos(t, { [`sub/${nome}`]: conteudo, "estoque.csv": LIMPO });

      const { codigo, saida, erro } = await rodarComando(pasta, ["."]);

      assert.deepEqual([codigo, erro], [2, ""]);
      assert.ok(saida.startsWith(`sub/${nome}\n${frase} `));
      assert.ok(saida.includes("\n2 planilhas: 1 sem nenhum dos dados procurados, 1 não lida.\n"));
    });
  }

  it("nada de .git nem de node_modules, em qualquer nível abaixo da indicada", async (t) => {
    const pasta = gravarArquivos(t, {
      ".git/a.csv": COM_CPF,
      "node_modules/pacote/a.csv": COM_CPF,
      "sub/node_modules/a.csv": COM_CPF,
      "sub/.git/a.csv": COM_CPF,
      ".github/estoque.csv": LIMPO,
      "node_modules2/estoque.csv": LIMPO,
    });

    assert.deepEqual(await rodarComando(pasta, ["."]), {
      codigo: 0,
      saida: esperar("2 planilhas, sem nenhum dos dados procurados."),
      erro: "",
    });
    // Controle: indicada pelo nome, a pasta é percorrida.
    const { saida } = await rodarComando(pasta, ["node_modules"]);
    assert.deepEqual(listarLidos(saida), ["node_modules/pacote/a.csv"]);
  });

  it("na ordem do código dos caracteres, com as subpastas no lugar delas", async (t) => {
    // Cada um com o seu CPF: um arquivo trocado por outro mudaria também o total.
    const nomes = ["Z.csv", "a.csv", "a/1.csv", "a/10.csv", "a/2.csv", "b.csv", "z.csv", "á.csv"];
    const gravados = [...nomes].reverse().map((nome, i) => [nome, `CPF\n${CPFS[i]}\n`]);
    // No Windows e no macOS, "Z.csv" e "z.csv" seriam o mesmo arquivo.
    const diferentes = process.platform === "linux" ? nomes : nomes.filter((n) => n !== "z.csv");
    const pasta = gravarArquivos(
      t,
      Object.fromEntries(gravados.filter(([nome = ""]) => diferentes.includes(nome))),
    );
    // A pasta "a" vem antes do arquivo "a.csv", que a tem como começo do nome.
    const esperados = [
      "Z.csv",
      "a/1.csv",
      "a/10.csv",
      "a/2.csv",
      "a.csv",
      "b.csv",
      "z.csv",
      "á.csv",
    ];

    for (const vez of [1, 2]) {
      const { saida } = await rodarComando(pasta, ["."]);
      const lidos = listarLidos(saida).map((nome) => nome.normalize("NFC"));
      assert.deepEqual(
        lidos,
        esperados.filter((nome) => diferentes.includes(nome)),
        `na vez ${vez}`,
      );
      assert.ok(
        saida.includes(`\n${diferentes.length} pessoas, contadas pelos CPFs diferentes.\n`),
      );
    }
  });

  it("um arquivo e uma pasta, na ordem do comando, e o que está nos dois uma vez", async (t) => {
    const pasta = gravarArquivos(t, {
      "lojas/a.csv": COM_CPF,
      "lojas/sub/b.csv": COM_CPF,
      "lojas/sub/c.csv": COM_CPF,
      "solto.csv": COM_CPF,
      "lojas/sub/notas.txt": "x",
    });

    const argumentos = ["solto.csv", "lojas/sub/c.csv", "lojas/sub", "lojas", "./lojas"];
    const { saida } = await rodarComando(pasta, argumentos);

    assert.deepEqual(listarLidos(saida), [
      "solto.csv",
      "lojas/sub/c.csv",
      "lojas/sub/b.csv",
      "lojas/a.csv",
    ]);
    assert.ok(saida.includes("\n4 planilhas, com algum dos dados procurados.\n"));
    assert.ok(
      saida.includes("\nFora da análise: 1 arquivo TXT (indique-o pelo nome para lê-lo).\n"),
    );
  });

  for (const argumentos of [
    ["lojas", "lojas/notas.txt"],
    ["lojas/notas.txt", "lojas"],
  ]) {
    it(`o TXT indicado pelo nome é lido e sai da contagem: ${argumentos.join(" ")}`, async (t) => {
      const pasta = gravarArquivos(t, { "lojas/notas.txt": COM_CPF, "lojas/a.csv": LIMPO });

      const { codigo, saida } = await rodarComando(pasta, argumentos);

      assert.deepEqual([codigo, listarLidos(saida)], [1, ["lojas/notas.txt"]]);
      assert.ok(!saida.includes("Fora da análise"));
      // Controle: sem ele no comando, a contagem está lá.
      assert.ok((await rodarComando(pasta, ["lojas"])).saida.includes("Fora da análise"));
    });
  }
});

// ---------------------------------------------------------------------------
// OS TEMPORÁRIOS DO EXCEL
// ---------------------------------------------------------------------------

describe("o comando numa pasta com uma planilha aberta no Excel", () => {
  // Como o de verdade: o tamanho do nome de quem a abriu, o nome e zeros. Só texto seria um CSV.
  const DO_EXCEL = Buffer.concat([Buffer.from([9]), Buffer.from("Ana Prado"), Buffer.alloc(155)]);

  for (const extensao of ["xlsx", "xlsm", "xls", "xlsb", "XLSX"]) {
    it(`não lê o ~$ de um .${extensao}, e a saída o conta`, async (t) => {
      const temporario = `~$loja.${extensao}`;
      const pasta = gravarArquivos(t, { [`sub/${temporario}`]: DO_EXCEL, "estoque.csv": LIMPO });

      assert.deepEqual(await rodarComando(pasta, ["."]), {
        codigo: 0,
        saida: esperar(
          "1 planilha, sem nenhum dos dados procurados.",
          "Fora da análise: 1 arquivo temporário do Excel (criado com a planilha aberta).",
        ),
        erro: "",
      });
      // Controle: indicado pelo nome, ele é lido, recusado e sai da contagem.
      const { codigo, saida } = await rodarComando(pasta, [".", `sub/${temporario}`]);
      assert.equal(codigo, 2);
      assert.ok(saida.includes("1 não lida.\n") && !saida.includes("Fora da análise"));
    });
  }

  for (const nome of ["~$loja.csv", "~loja.xlsx", "$loja.xlsx", "loja~$.xlsx"]) {
    it(`lê ${nome}, que não é um deles`, async (t) => {
      const conteudo = nome.endsWith("csv") ? COM_CPF : XLSX;
      const { codigo, saida } = await rodarComando(gravarArquivos(t, { [nome]: conteudo }), ["."]);
      assert.deepEqual([codigo, listarLidos(saida)], [1, [nome]]);
    });
  }

  it("mais de um, com um ignorado, que conta só como ignorado", async (t) => {
    const pasta = gravarArquivos(t, {
      "~$a.xlsx": "x",
      "~$b.xlsx": "x",
      "modelo/~$c.xlsx": "x",
      "~$d.xls": "x",
    });

    const { codigo, saida } = await rodarComando(pasta, [".", "--ignorar", "*.xls"]);

    assert.equal(codigo, 0);
    assert.equal(
      saida,
      "Nada foi analisado.\nFora da análise: 1 arquivo ignorado, 3 arquivos temporários do Excel (criados com a planilha aberta).\n",
    );
  });
});

// ---------------------------------------------------------------------------
// NENHUMA PLANILHA
// ---------------------------------------------------------------------------

describe("o comando numa pasta sem nenhuma planilha: diz isso, e termina em 0", () => {
  for (const { caso, argumentos, saida } of [
    {
      caso: "vazia",
      argumentos: ["vazia"],
      saida: "Nenhuma planilha encontrada em vazia. Nada foi analisado.\n",
    },
    {
      caso: "mais de uma",
      argumentos: ["vazia/", "textos/2026"],
      saida:
        "Nenhuma planilha encontrada em vazia/ e textos/2026. Nada foi analisado.\nFora da análise: 1 arquivo TXT (indique-o pelo nome para lê-lo).\n",
    },
    {
      caso: "a atual",
      argumentos: ["."],
      saida:
        "Nenhuma planilha encontrada na pasta atual. Nada foi analisado.\nFora da análise: 1 arquivo TXT (indique-o pelo nome para lê-lo).\n",
    },
  ]) {
    it(caso, async (t) => {
      const pasta = gravarArquivos(t, { "textos/2026/a.txt": COM_CPF, "textos/leia.md": "x" });
      mkdirSync(join(pasta, "vazia"));

      assert.deepEqual(await rodarComando(pasta, argumentos), { codigo: 0, saida, erro: "" });
    });
  }
});

// ---------------------------------------------------------------------------
// OS IGNORADOS
// ---------------------------------------------------------------------------

describe("o comando com --ignorar", () => {
  const ARQUIVOS = {
    "a.csv": LIMPO,
    "a.tsv": COM_CPF,
    "dados/b.csv": COM_CPF,
    "dados/notas.txt": "x",
    "modelos/c.csv": COM_CPF,
    "modelos/sub/d.csv": COM_CPF,
    "leia.md": "x",
  };
  const UMA_LIMPA = "1 planilha, sem nenhum dos dados procurados.";

  for (const { caso, argumentos, codigo = 0, linhas, erro = "" } of [
    {
      caso: "vários padrões se somam, e a pasta ignorada inteira conta como uma",
      argumentos: [".", "--ignorar", "modelos/", "--ignorar=dados/**", "--ignorar", "*.tsv"],
      linhas: [UMA_LIMPA, "Fora da análise: 1 arquivo ignorado, 2 pastas ignoradas."],
    },
    {
      caso: "o arquivo que casa com dois padrões conta uma vez, e os dois serviram",
      argumentos: [".", "--ignorar", "*.tsv", "--ignorar", "a.t*", "--ignorar", "?*/"],
      linhas: [UMA_LIMPA, "Fora da análise: 1 arquivo ignorado, 2 pastas ignoradas."],
    },
    {
      caso: "também o arquivo indicado pelo nome, com o padrão da pasta dele",
      argumentos: [
        "a.csv",
        "modelos/sub/d.csv",
        "./dados/b.csv",
        "--ignorar",
        "modelos/",
        "--ignorar",
        "b.*",
      ],
      linhas: [UMA_LIMPA, "Fora da análise: 2 arquivos ignorados."],
    },
    {
      caso: "também a pasta indicada pelo nome",
      argumentos: ["a.csv", "modelos", "--ignorar", "modelos/**"],
      linhas: [UMA_LIMPA, "Fora da análise: 1 pasta ignorada."],
    },
    {
      caso: "o TXT ignorado sai da contagem dos TXT",
      argumentos: ["a.csv", "dados", "--ignorar", "dados/*"],
      linhas: [UMA_LIMPA, "Fora da análise: 2 arquivos ignorados."],
    },
    {
      caso: "com todas ignoradas: diz quantas, e não que não havia nenhuma",
      argumentos: ["a.tsv", "dados", "--ignorar", "*.tsv", "--ignorar", "dados/"],
      linhas: ["Nada foi analisado.", "Fora da análise: 1 arquivo ignorado, 1 pasta ignorada."],
    },
    {
      caso: "só com uma pasta ignorada: também não diz que não havia nenhuma",
      argumentos: ["dados", "--ignorar", "dados/"],
      linhas: ["Nada foi analisado.", "Fora da análise: 1 pasta ignorada."],
    },
    {
      caso: "o padrão que não casou com nada é avisado uma vez, e o código não muda",
      argumentos: ["a.csv", "--ignorar", "*.cvs", "--ignorar", "*.cvs", "--ignorar", "A.csv"],
      linhas: [UMA_LIMPA],
      erro: [
        "Nenhum arquivo casou com --ignorar *.cvs. Confira se ele está escrito certo.",
        "Nenhum arquivo casou com --ignorar A.csv. Confira se ele está escrito certo.",
        "",
      ].join("\n"),
    },
    {
      caso: "o que só casa com um arquivo que não seria lido não está escrito errado",
      argumentos: [".", "--ignorar", "*.md", "--ignorar", "*/", "--ignorar", "*.tsv"],
      linhas: [UMA_LIMPA, "Fora da análise: 1 arquivo ignorado, 2 pastas ignoradas."],
    },
    {
      caso: "não esconde o caminho que não existe",
      argumentos: ["a.csv", "sumiu.csv", "--ignorar", "sumiu.csv"],
      codigo: 2,
      linhas: [UMA_LIMPA],
      erro: [
        "Não encontrei sumiu.csv.",
        "Nenhum arquivo casou com --ignorar sumiu.csv. Confira se ele está escrito certo.",
        "",
      ].join("\n"),
    },
  ]) {
    it(caso, async (t) => {
      const pasta = gravarArquivos(t, ARQUIVOS);
      const saida = linhas[0] === UMA_LIMPA ? esperar(...linhas) : `${linhas.join("\n")}\n`;
      assert.deepEqual(await rodarComando(pasta, argumentos), { codigo, saida, erro });
    });
  }

  it("controle: sem os padrões, a mesma pasta tem achados", async (t) => {
    const { codigo, saida } = await rodarComando(gravarArquivos(t, ARQUIVOS), ["."]);
    assert.deepEqual(
      [codigo, listarLidos(saida)],
      [1, ["a.tsv", "dados/b.csv", "modelos/c.csv", "modelos/sub/d.csv"]],
    );
  });

  it("o padrão que começa com hífen vale depois do sinal de igual", async (t) => {
    const pasta = gravarArquivos(t, { "a.csv": LIMPO, "-b.csv": COM_CPF });
    assert.deepEqual(await rodarComando(pasta, [".", "--ignorar=-b.csv"]), {
      codigo: 0,
      saida: esperar(UMA_LIMPA, "Fora da análise: 1 arquivo ignorado."),
      erro: "",
    });
  });

  it("o node_modules ignorado de novo não vira um aviso", async (t) => {
    const pasta = gravarArquivos(t, { "a.csv": LIMPO, "node_modules/b.csv": COM_CPF });
    assert.deepEqual(await rodarComando(pasta, [".", "--ignorar", "node_modules/"]), {
      codigo: 0,
      saida: esperar(UMA_LIMPA, "Fora da análise: 1 pasta ignorada."),
      erro: "",
    });
  });

  it("um arquivo fora da pasta atual casa pelo caminho com ../", async (t) => {
    const pasta = gravarArquivos(t, { "aqui/a.csv": LIMPO, "dados/b.csv": COM_CPF });
    const argumentos = ["a.csv", "../dados", "--ignorar", "../dados/*.csv"];
    assert.deepEqual(await rodarComando(join(pasta, "aqui"), argumentos), {
      codigo: 0,
      saida: esperar(UMA_LIMPA, "Fora da análise: 1 arquivo ignorado."),
      erro: "",
    });
  });
});

// ---------------------------------------------------------------------------
// O QUE NÃO PODE SER LIDO
// ---------------------------------------------------------------------------

describe("o comando numa pasta: os links", () => {
  it("o que leva a uma pasta não é seguido, e a saída o conta", async (t) => {
    const pasta = gravarArquivos(t, { "lojas/a.csv": LIMPO, "fora/b.csv": COM_CPF });
    // O Windows cria este tipo de link sem permissão especial; os outros sistemas o ignoram.
    symlinkSync(join(pasta, "fora"), join(pasta, "lojas", "atalho"), "junction");
    const linhas = ["1 planilha, sem nenhum dos dados procurados."];

    assert.deepEqual(await rodarComando(pasta, ["lojas"]), {
      codigo: 0,
      saida: esperar(...linhas, "Fora da análise: 1 link simbólico (o comando não o segue)."),
      erro: "",
    });

    // Um que volta para a própria pasta: seguido, a busca não acabaria.
    symlinkSync(join(pasta, "lojas"), join(pasta, "lojas", "volta"), "junction");
    const { saida } = await rodarComando(pasta, ["lojas"]);
    assert.equal(
      saida,
      esperar(...linhas, "Fora da análise: 2 links simbólicos (o comando não os segue)."),
    );

    // Controle: indicado pelo nome, ele é seguido.
    const indicado = await rodarComando(pasta, ["lojas/atalho"]);
    assert.deepEqual([indicado.codigo, listarLidos(indicado.saida)], [1, ["lojas/atalho/b.csv"]]);
  });

  it(
    "o que leva a uma planilha também não",
    { skip: NO_WINDOWS && "no Windows, criar este link pede permissão" },
    async (t) => {
      const pasta = gravarArquivos(t, { "lojas/a.csv": LIMPO, "b.csv": COM_CPF });
      symlinkSync(join(pasta, "b.csv"), join(pasta, "lojas", "b.csv"));

      assert.deepEqual(await rodarComando(pasta, ["lojas"]), {
        codigo: 0,
        saida: esperar(
          "1 planilha, sem nenhum dos dados procurados.",
          "Fora da análise: 1 link simbólico (o comando não o segue).",
        ),
        erro: "",
      });
      assert.equal((await rodarComando(pasta, ["lojas/b.csv"])).codigo, 1);
    },
  );
});

describe("o comando numa pasta: o que o sistema não deixa ler termina em 2", () => {
  const ARQUIVOS = { "lojas/a.csv": COM_CPF, "lojas/sub/b.csv": LIMPO, "lojas/z.csv": LIMPO };

  it("controle: a mesma pasta, aberta, é lida inteira", async (t) => {
    const { codigo, saida, erro } = await rodarComando(gravarArquivos(t, ARQUIVOS), ["lojas"]);
    assert.deepEqual([codigo, erro], [1, ""]);
    assert.ok(saida.includes("\n1 pessoa, contada pelos CPFs diferentes.\n"));
    assert.ok(saida.includes("\n3 planilhas: "));
  });

  it(
    "uma subpasta: o resto é lido, e o total diz que falta",
    { skip: SEM_PERMISSOES },
    async (t) => {
      const pasta = gravarArquivos(t, ARQUIVOS);
      const sub = join(pasta, "lojas/sub");
      chmodSync(sub, 0o000);
      // Antes da limpeza, que não apagaria uma pasta fechada.
      try {
        const { codigo, saida, erro } = await rodarComando(pasta, ["lojas"]);
        assert.equal(codigo, 2);
        assert.equal(
          erro,
          "Não consegui abrir lojas/sub. Confira se você tem permissão para lê-lo.\n",
        );
        assert.ok(
          saida.includes(
            "\nPelo menos 1 pessoa, contada pelos CPFs diferentes.\nQuem aparece em mais de um arquivo conta uma vez.\nO total não inclui o que não foi lido.\n\n2 planilhas: ",
          ),
        );

        // Ignorada, ela não falta: ninguém tentou abri-la.
        const ignorada = await rodarComando(pasta, ["lojas", "--ignorar", "sub/"]);
        assert.deepEqual([ignorada.codigo, ignorada.erro], [1, ""]);
      } finally {
        chmodSync(sub, 0o755);
      }
    },
  );

  it(
    "uma que só deixa ver os nomes: cada planilha dela é citada",
    { skip: SEM_PERMISSOES },
    async (t) => {
      const pasta = gravarArquivos(t, { ...ARQUIVOS, "lojas/sub/leia.md": "x" });
      const sub = join(pasta, "lojas/sub");
      chmodSync(sub, 0o444);
      try {
        const { codigo, erro } = await rodarComando(pasta, ["lojas"]);
        assert.equal(codigo, 2);
        assert.equal(
          erro,
          "Não consegui abrir lojas/sub/b.csv. Confira se você tem permissão para lê-lo.\n",
        );
      } finally {
        chmodSync(sub, 0o755);
      }
    },
  );

  it("um arquivo: aparece como não lido, no lugar dele", { skip: SEM_PERMISSOES }, async (t) => {
    const pasta = gravarArquivos(t, ARQUIVOS);
    chmodSync(join(pasta, "lojas/z.csv"), 0o000);

    const { codigo, saida, erro } = await rodarComando(pasta, ["lojas"]);

    assert.deepEqual([codigo, erro], [2, ""]);
    assert.ok(saida.includes("\nlojas/z.csv\nNão foi lido. "));
    assert.ok(saida.includes("\nO total não inclui o arquivo que não foi lido.\n"));
  });

  it(
    "um canal com nome de planilha: não é aberto, porque a leitura esperaria para sempre",
    { skip: NO_WINDOWS && "o Windows não tem canais em pastas" },
    async (t) => {
      const pasta = gravarArquivos(t, { "lojas/a.csv": LIMPO });
      execFileSync("mkfifo", [join(pasta, "lojas/b.csv"), join(pasta, "lojas/canal")]);

      const { codigo, erro } = await rodarComando(pasta, ["lojas"]);

      // O outro canal não tem nome de planilha: é como qualquer arquivo que não seria lido.
      assert.deepEqual([codigo, erro], [2, "lojas/b.csv não é um arquivo nem uma pasta.\n"]);
    },
  );
});
