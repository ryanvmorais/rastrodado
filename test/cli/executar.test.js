/**
 * @file Testes do comando, dos argumentos às duas saídas e ao código, numa pasta temporária.
 *
 * O texto esperado está escrito aqui por inteiro, e as duas saídas são comparadas em todos os
 * casos: uma frase que vai para a saída errada se mistura ao resultado ou some num CI.
 */

// @ts-check

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { montarCpfs, pontuarCpf } from "../ajudas/montar-documentos.js";
import { montarOle } from "../ajudas/montar-ole.js";
import { montarConteudo, montarZip, partesComAbas } from "../ajudas/montar-xlsx.js";
import { gravarArquivos, rodarComando } from "../ajudas/rodar-comando.js";

const [A = "", B = ""] = montarCpfs(2).map(pontuarCpf);

const VER_AS_OPCOES = "Veja as opções com: rastrodado --ajuda";
const ERRO_INESPERADO = "O comando teve um erro e parou. O resultado está incompleto.\n";

const LIMPO = "Produto;Preço\nLápis;3,90\nCaneta;4,50\n";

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

// ---------------------------------------------------------------------------
// O QUE HÁ NUMA PLANILHA
// ---------------------------------------------------------------------------

describe("o comando: uma planilha", () => {
  /**
   * @type {{
   *   caso: string,
   *   nome: string,
   *   conteudo: string | Uint8Array,
   *   codigo: number,
   *   linhas: string[],
   * }[]}
   */
  const casos = [
    {
      caso: "um CSV com achados",
      nome: "clientes.csv",
      conteudo: `CPF;Contato;Turma\n${A};a@exemplo.com.br;1\n${B};b@exemplo.com.br;1\n;c@exemplo.com.br;2\n`,
      codigo: 1,
      linhas: [
        "clientes.csv",
        "- 2 pessoas, contadas pelos CPFs diferentes. Outra linha tem dado pessoal, mas nenhum CPF. Pode haver mais gente nela.",
        "- coluna A (CPF): 2 de CPF. Na coluna inteira.",
        "- coluna B (Contato): 3 de E-mail. Na coluna inteira.",
        "",
        "1 planilha, com algum dos dados procurados.",
      ],
    },
    {
      caso: "um XLSX com achados, também numa aba oculta",
      nome: "clientes.xlsx",
      conteudo: montarZip(
        partesComAbas([
          { nome: "Loja", conteudo: montarConteudo([["Documento"], [A], [B]]) },
          {
            nome: "Antiga",
            conteudo: montarConteudo([
              ["Recado", "Valor"],
              [`falar com ${A}`, "3,90"],
              ["ok", "4,50"],
            ]),
            estado: "hidden",
          },
        ]),
      ),
      codigo: 1,
      linhas: [
        "clientes.xlsx",
        "- 2 pessoas, contadas pelos CPFs diferentes.",
        "- aba Loja, coluna A (Documento): 2 de CPF. Na coluna inteira.",
        "- aba Antiga (oculta), coluna A (Recado): 1 de CPF. No meio de outros valores, na linha 2.",
        "",
        "1 planilha, com algum dos dados procurados.",
      ],
    },
    {
      caso: "um achado só fora das linhas da tabela",
      nome: "estoque.xlsx",
      conteudo: montarZip(
        partesComAbas([
          {
            nome: "Loja",
            conteudo: montarConteudo([
              ["enviada por ana@exemplo.com.br"],
              ["Produto", "Preço"],
              ["Lápis", "3,90"],
              ["Caneta", "4,50"],
            ]),
          },
        ]),
      ),
      codigo: 1,
      linhas: [
        "estoque.xlsx",
        "- 1 pessoa, contada pelos e-mails diferentes.",
        "- Fora das linhas da tabela, aba Loja: E-mail, na linha 1.",
        "- Aviso, aba Loja: Não dá para saber se a primeira linha é um cabeçalho. Os nomes das colunas foram omitidos, porque podem ser os dados de alguém.",
        "",
        "1 planilha, com algum dos dados procurados.",
      ],
    },
    {
      caso: "nada encontrado: só a contagem",
      nome: "estoque.csv",
      conteudo: LIMPO,
      codigo: 0,
      linhas: ["1 planilha, sem nenhum dos dados procurados."],
    },
    {
      caso: "nada encontrado e o cabeçalho incerto: sem nomes a mostrar, não há o que explicar",
      nome: "lista.csv",
      conteudo: "Ana;Recife\nBia;Olinda\nCarla;Natal\n",
      codigo: 0,
      linhas: ["1 planilha, sem nenhum dos dados procurados."],
    },
    {
      caso: "nada encontrado, com um aviso da aba em que nada se perdeu",
      nome: "estoque.xlsx",
      conteudo: montarZip(
        partesComAbas([
          {
            nome: "Loja",
            conteudo: montarConteudo([
              ["Produto", "Preço"],
              ["Lápis", "3,90"],
            ]),
            relacoes: [{ tipo: "comments", alvo: "../comments1.xml" }],
          },
        ]),
      ),
      codigo: 0,
      linhas: [
        "estoque.xlsx",
        "- Nenhum dos dados procurados foi encontrado.",
        "- Aviso, aba Loja: Esta aba tem comentários, que não são lidos. Só as células são.",
        "",
        "1 planilha, sem nenhum dos dados procurados.",
      ],
    },
    {
      caso: "nada encontrado, com um aviso do arquivo em que nada se perdeu",
      nome: "estoque.xlsx",
      conteudo: montarZip(
        partesComAbas([
          {
            nome: "Loja",
            conteudo: montarConteudo([
              ["Produto", "Preço"],
              ["Lápis", "3,90"],
            ]),
          },
          {
            nome: "Painel",
            conteudo: "<chartsheet/>",
            tipo: "chartsheet",
            parte: "xl/chartsheets/sheet1.xml",
          },
        ]),
      ),
      codigo: 0,
      linhas: [
        "estoque.xlsx",
        "- Nenhum dos dados procurados foi encontrado.",
        "- Aviso: A aba 2 é só um gráfico e não tem células para ler.",
        "",
        "1 planilha, sem nenhum dos dados procurados.",
      ],
    },
    {
      caso: "lida só em parte, sem nenhum achado",
      nome: "estoque.xlsx",
      conteudo: montarZip(
        partesComAbas([
          {
            nome: "Loja",
            conteudo: montarConteudo([
              ["Produto", "Preço"],
              ["Lápis", "3,90"],
            ]),
          },
          { nome: "Metas", conteudo: "isto não é XML" },
        ]),
      ),
      codigo: 2,
      linhas: [
        "estoque.xlsx",
        "- Faltou ler: A aba 2 não foi lida, porque está danificada.",
        "- Nenhum dos dados procurados foi encontrado na parte lida.",
        "",
        "1 planilha, lida só em parte.",
      ],
    },
    {
      caso: "lida só em parte, com um achado: a falta vale mais",
      nome: "clientes.xlsx",
      conteudo: montarZip(
        partesComAbas([
          { nome: "Loja", conteudo: montarConteudo([["CPF"], [A], [B]]) },
          { nome: "Metas", conteudo: "isto não é XML" },
        ]),
      ),
      codigo: 2,
      linhas: [
        "clientes.xlsx",
        "- Faltou ler: A aba 2 não foi lida, porque está danificada.",
        "- Pelo menos 2 pessoas, contadas pelos CPFs diferentes.",
        "- aba Loja, coluna A (CPF): 2 de CPF. Na coluna inteira.",
        "",
        "1 planilha, com algum dos dados procurados.",
      ],
    },
  ];

  for (const { caso, nome, conteudo, codigo, linhas } of casos) {
    it(`escreve: ${caso}`, async (t) => {
      const pasta = gravarArquivos(t, { [nome]: conteudo });

      assert.deepEqual(await rodarComando(pasta, [nome]), {
        codigo,
        saida: esperar(...linhas),
        erro: "",
      });
    });
  }

  it("lê até o último byte de um arquivo maior do que um pedaço", async (t) => {
    // Uns 600 KB: dez pedaços, com linhas cortadas entre um e outro.
    const cpfs = montarCpfs(20_000).map(pontuarCpf);
    const linhas = cpfs.map((cpf, i) => `${cpf};linha ${i}`);
    const pasta = gravarArquivos(t, { "grande.csv": `CPF;Recado\n${linhas.join("\n")}` });

    const { codigo, saida } = await rodarComando(pasta, ["grande.csv"]);

    assert.equal(codigo, 1);
    assert.deepEqual(saida.split("\n").slice(1, 3), [
      "- 20.000 pessoas, contadas pelos CPFs diferentes.",
      "- coluna A (CPF): 20.000 de CPF. Na coluna inteira.",
    ]);
  });

  it("acha o arquivo numa subpasta, e o que tem um endereço completo", async (t) => {
    const pasta = gravarArquivos(t, { "a/b/estoque.csv": LIMPO });

    for (const caminho of [
      "a/b/estoque.csv",
      "./a/../a/b/estoque.csv",
      `${pasta}/a/b/estoque.csv`,
    ]) {
      assert.deepEqual(await rodarComando(pasta, [caminho]), {
        codigo: 0,
        saida: esperar("1 planilha, sem nenhum dos dados procurados."),
        erro: "",
      });
    }
  });
});

// ---------------------------------------------------------------------------
// O QUE NÃO FOI LIDO
// ---------------------------------------------------------------------------

describe("o comando: um arquivo recusado termina em 2, com o motivo", () => {
  const SALVAR_COMO_XLSX =
    "Abra o arquivo no Excel ou no LibreOffice, salve como XLSX e analise o arquivo novo.";

  /** @type {{ nome: string, conteudo: string | Uint8Array, frase: string }[]} */
  const casos = [
    {
      nome: "vazio.csv",
      conteudo: "",
      frase: "O arquivo está vazio. Confira se é o arquivo certo.",
    },
    {
      nome: "foto.png",
      conteudo: Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]),
      frase:
        "Este arquivo não é uma planilha que o comando leia. Ele lê XLSX, XLSM, CSV, TSV e TXT. Se o arquivo abre no Excel ou no LibreOffice, salve como XLSX e analise o arquivo novo.",
    },
    {
      nome: "antiga.xls",
      conteudo: montarOle(["Workbook"]).bytes,
      frase: `Este é o formato antigo do Excel, que o comando não lê. ${SALVAR_COMO_XLSX}`,
    },
    {
      nome: "binaria.xlsb",
      conteudo: montarZip([{ nome: "xl/workbook.bin", conteudo: "x" }]),
      frase: `Este é o formato XLSB do Excel, que o comando não lê. ${SALVAR_COMO_XLSX}`,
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
      frase: `Este é o formato ODS, do LibreOffice, que o comando não lê. ${SALVAR_COMO_XLSX}`,
    },
    {
      nome: "fechada.xlsx",
      conteudo: montarOle(["EncryptedPackage", "EncryptionInfo"]).bytes,
      frase:
        "O arquivo está protegido por senha. Abra-o com a senha, salve uma cópia sem ela e analise a cópia. Depois, apague a cópia.",
    },
    {
      nome: "relatorio.xls",
      conteudo: "<!DOCTYPE html><html><body><table></table></body></html>",
      frase: `Este arquivo é uma página da internet com nome de planilha. ${SALVAR_COMO_XLSX}`,
    },
    {
      nome: "cortada.xlsx",
      conteudo: montarZip(
        partesComAbas([{ nome: "Loja", conteudo: montarConteudo([["CPF"], [A]]) }]),
      ).slice(0, 400),
      frase:
        "O arquivo está danificado ou incompleto. Baixe ou copie o arquivo de novo. Se ele abre no Excel, salve uma cópia e analise a cópia.",
    },
  ];

  for (const { nome, conteudo, frase } of casos) {
    it(`recusa ${nome}`, async (t) => {
      const pasta = gravarArquivos(t, { [nome]: conteudo });

      assert.deepEqual(await rodarComando(pasta, [nome]), {
        codigo: 2,
        saida: esperar(nome, `Não foi lido. ${frase}`, "", "1 planilha, não lida."),
        erro: "",
      });
    });
  }
});

describe("o comando: o que não pôde ser aberto termina em 2", () => {
  for (const { caso, caminho, erro } of [
    { caso: "o que não existe", caminho: "nada.csv", erro: "Não encontrei nada.csv.\n" },
    {
      caso: "o que está abaixo de um arquivo",
      caminho: "estoque.csv/nada.csv",
      erro: "Não encontrei estoque.csv/nada.csv.\n",
    },
    {
      caso: "uma pasta",
      caminho: "planilhas",
      erro: "planilhas é uma pasta, e o comando só analisa arquivos.\n",
    },
    {
      // O sistema recusa o caractere nulo num caminho, seja qual for ele: a falha não é a de um
      // arquivo que não existe.
      caso: "o que o sistema não deixa ver",
      caminho: "est\u{0}oque.csv",
      erro: "Não consegui abrir estoque.csv. Confira se você tem permissão para lê-lo.\n",
    },
  ]) {
    it(caso, async (t) => {
      const pasta = gravarArquivos(t, { "estoque.csv": LIMPO, "planilhas/a.csv": LIMPO });

      assert.deepEqual(await rodarComando(pasta, [caminho]), { codigo: 2, saida: "", erro });
      // Controle: na mesma pasta, o arquivo que existe termina em 0.
      assert.equal((await rodarComando(pasta, ["estoque.csv"])).codigo, 0);
    });
  }

  it(
    "um dispositivo, que poderia nunca acabar de ser lido",
    { skip: process.platform === "win32" && "o Windows não tem os dispositivos em /dev" },
    async (t) => {
      assert.deepEqual(await rodarComando(gravarArquivos(t), ["/dev/zero"]), {
        codigo: 2,
        saida: "",
        erro: "/dev/zero não é um arquivo nem uma pasta.\n",
      });
    },
  );
});

// ---------------------------------------------------------------------------
// O USO
// ---------------------------------------------------------------------------

describe("o comando: o uso errado termina em 2, e nada é analisado", () => {
  const SEM_CAMINHO = `Indique um arquivo. Exemplo: rastrodado clientes.xlsx\n${VER_AS_OPCOES}\n`;

  for (const { caso, argumentos, erro } of [
    { caso: "sem nenhum argumento", argumentos: [], erro: SEM_CAMINHO },
    { caso: "com o caminho vazio", argumentos: [""], erro: SEM_CAMINHO },
    { caso: "com o -- e mais nada", argumentos: ["--"], erro: SEM_CAMINHO },
    {
      caso: "com dois arquivos",
      argumentos: ["estoque.csv", "estoque.csv"],
      erro: `Indique um arquivo de cada vez. ${VER_AS_OPCOES}\n`,
    },
    {
      caso: "com uma opção desconhecida",
      argumentos: ["estoque.csv", "--jsn"],
      erro: `Não conheço a opção --jsn. ${VER_AS_OPCOES}\n`,
    },
    {
      caso: "com uma opção curta",
      argumentos: ["-h", "estoque.csv"],
      erro: `Não conheço a opção -h. ${VER_AS_OPCOES}\n`,
    },
    {
      caso: "com o nome de algo que todo objeto tem",
      argumentos: ["--constructor", "estoque.csv"],
      erro: `Não conheço a opção --constructor. ${VER_AS_OPCOES}\n`,
    },
    {
      caso: "com uma opção desconhecida ao lado da ajuda",
      argumentos: ["--ajuda", "--jsn"],
      erro: `Não conheço a opção --jsn. ${VER_AS_OPCOES}\n`,
    },
  ]) {
    it(caso, async (t) => {
      const pasta = gravarArquivos(t, { "estoque.csv": LIMPO });
      assert.deepEqual(await rodarComando(pasta, argumentos), { codigo: 2, saida: "", erro });
    });
  }

  it("depois do --, o arquivo que começa com hífen é lido", async (t) => {
    const pasta = gravarArquivos(t, { "-clientes.csv": `CPF\n${A}\n` });

    const { codigo, saida, erro } = await rodarComando(pasta, ["--", "-clientes.csv"]);

    assert.deepEqual([codigo, saida.split("\n")[0], erro], [1, "-clientes.csv", ""]);
    // Controle: sem ele, o nome é lido como opção.
    assert.equal((await rodarComando(pasta, ["-clientes.csv"])).codigo, 2);
  });
});

describe("o comando: ajuda e versão", () => {
  for (const argumentos of [
    ["--ajuda"],
    ["--help"],
    ["nada.csv", "--ajuda"],
    ["--versao", "--help"],
  ]) {
    it(`${argumentos.join(" ")} mostra a ajuda e termina em 0`, async (t) => {
      const { codigo, saida, erro } = await rodarComando(gravarArquivos(t), argumentos);

      assert.deepEqual([codigo, erro], [0, ""]);
      assert.ok(saida.startsWith("Rastrodado: diz em quais colunas"));
      // As partes que o RF-13 pede, cada uma por uma linha dela.
      for (const linha of [
        "Uso: rastrodado [opções] <arquivo>",
        "Nomes, endereços, datas de nascimento e outros dados não são procurados.",
        "  --ajuda, --help      mostra esta ajuda",
        "  --versao, --version  mostra a versão",
        "  0  tudo foi lido, e nada do que foi procurado apareceu",
        "  1  tudo foi lido, e há pelo menos um achado",
        "  2  algo não foi lido por inteiro, ou o comando foi usado errado ou falhou",
        "  rastrodado clientes.xlsx",
      ]) {
        assert.ok(saida.split("\n").includes(linha), `falta na ajuda: ${linha}`);
      }
    });
  }

  for (const opcao of ["--versao", "--version"]) {
    it(`${opcao} mostra só a versão e termina em 0`, async (t) => {
      const pacote = readFileSync(new URL("../../package.json", import.meta.url), "utf8");
      const { version } = JSON.parse(pacote);
      assert.match(version, /^\d+\.\d+\.\d+$/);

      assert.deepEqual(await rodarComando(gravarArquivos(t), [opcao]), {
        codigo: 0,
        saida: `${version}\n`,
        erro: "",
      });
    });
  }
});

// ---------------------------------------------------------------------------
// O QUE PODE FALHAR EM VOLTA
// ---------------------------------------------------------------------------

describe("o comando: a versão do Node", () => {
  for (const { node, codigo, erro } of [
    {
      node: "22.1.0",
      codigo: 2,
      erro: "O Rastrodado precisa do Node 24 ou mais novo. Este é o 22.1.0.\n",
    },
    {
      node: "23.11.1",
      codigo: 2,
      erro: "O Rastrodado precisa do Node 24 ou mais novo. Este é o 23.11.1.\n",
    },
    { node: "24.0.0", codigo: 0, erro: "" },
    { node: "100.0.0", codigo: 0, erro: "" },
  ]) {
    it(`no ${node}, termina em ${codigo}`, async (t) => {
      const pasta = gravarArquivos(t, { "estoque.csv": LIMPO });
      const resultado = await rodarComando(pasta, ["estoque.csv"], { node });
      assert.deepEqual([resultado.codigo, resultado.erro], [codigo, erro]);
    });
  }
});

describe("o comando: um erro inesperado", () => {
  it("termina em 2, com a frase fixa e sem a mensagem dele", async (t) => {
    const pasta = gravarArquivos(t, { "clientes.csv": `CPF\n${A}\n` });
    let chamadas = 0;

    const { codigo, erro } = await rodarComando(pasta, ["clientes.csv"], {
      saida: () => {
        chamadas += 1;
        throw new Error(`não gravou ${A}`);
      },
    });

    assert.equal(chamadas, 1);
    assert.deepEqual([codigo, erro], [2, ERRO_INESPERADO]);
  });
});
