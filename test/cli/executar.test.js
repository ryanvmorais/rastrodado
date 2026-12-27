/**
 * @file Testes do comando, dos argumentos às duas saídas e ao código, numa pasta temporária.
 *
 * O texto esperado está escrito aqui por inteiro, e as duas saídas são comparadas em todos os
 * casos: uma frase que vai para a saída errada se mistura ao resultado ou some num CI.
 */

// @ts-check

import assert from "node:assert/strict";
import { readFileSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import { montarCnpjs, montarCpfs, pontuarCnpj, pontuarCpf } from "../ajudas/montar-documentos.js";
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
// VÁRIAS PLANILHAS
// ---------------------------------------------------------------------------

/**
 * Escreve o resultado de um CSV que só tem CPFs.
 *
 * @param {string} nome O caminho dele.
 * @param {number} quantos Quantos CPFs, todos diferentes.
 * @returns {string[]} As linhas, com a em branco do fim.
 */
const soComCpfs = (nome, quantos) => [
  nome,
  `- ${quantos} ${quantos === 1 ? "pessoa, contada" : "pessoas, contadas"} pelos CPFs diferentes.`,
  `- coluna A (CPF): ${quantos} de CPF. Na coluna inteira.`,
  "",
];

describe("o comando: várias planilhas", () => {
  const [CNPJ = ""] = montarCnpjs(1).map(pontuarCnpj);
  const PARCIAL = [
    { nome: "Loja", conteudo: montarConteudo([["CPF"], [A], [B]]) },
    { nome: "Metas", conteudo: "isto não é XML" },
  ];
  const ARQUIVOS = {
    "a.csv": `CPF\n${A}\n${B}\n`,
    "b.csv": `CPF\n${B}\n`,
    "empresas.csv": `CNPJ\n${CNPJ}\n`,
    "estoque.csv": LIMPO,
    "precos.csv": LIMPO,
    "vazio.csv": "",
    "nada.csv": "",
    "parcial.xlsx": montarZip(partesComAbas(PARCIAL)),
    "metas.xlsx": montarZip(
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
  };
  const VAZIO = "Não foi lido. O arquivo está vazio. Confira se é o arquivo certo.";
  const FALTOU = "- Faltou ler: A aba 2 não foi lida, porque está danificada.";
  const REPETIDOS = "Quem aparece em mais de um arquivo conta uma vez.";

  /**
   * @type {{
   *   caso: string,
   *   argumentos: string[],
   *   codigo: number,
   *   linhas: string[],
   *   erro?: string,
   * }[]}
   */
  const casos = [
    {
      caso: "todas lidas: quem está em duas conta uma vez, e a limpa só aparece na contagem",
      argumentos: ["a.csv", "estoque.csv", "b.csv"],
      codigo: 1,
      linhas: [
        ...soComCpfs("a.csv", 2),
        ...soComCpfs("b.csv", 1),
        "2 pessoas, contadas pelos CPFs diferentes.",
        REPETIDOS,
        "",
        "3 planilhas: 2 com algum dos dados procurados, 1 sem nenhum deles.",
      ],
    },
    {
      caso: "uma recusada no meio: as outras são lidas, e o total não a inclui",
      argumentos: ["a.csv", "vazio.csv", "b.csv", "estoque.csv"],
      codigo: 2,
      linhas: [
        ...soComCpfs("a.csv", 2),
        "vazio.csv",
        VAZIO,
        "",
        ...soComCpfs("b.csv", 1),
        "Pelo menos 2 pessoas, contadas pelos CPFs diferentes.",
        REPETIDOS,
        "O total não inclui o arquivo que não foi lido.",
        "",
        "4 planilhas: 2 com algum dos dados procurados, 1 sem nenhum deles, 1 não lida.",
      ],
    },
    {
      caso: "duas recusadas e uma que não existe: o total não inclui as três",
      argumentos: ["vazio.csv", "a.csv", "nada.csv", "sumiu.csv"],
      codigo: 2,
      linhas: [
        "vazio.csv",
        VAZIO,
        "",
        ...soComCpfs("a.csv", 2),
        "nada.csv",
        VAZIO,
        "",
        "Pelo menos 2 pessoas, contadas pelos CPFs diferentes.",
        "O total não inclui os 3 arquivos que não foram lidos.",
        "",
        "3 planilhas: 1 com algum dos dados procurados, 2 não lidas.",
      ],
      erro: "Não encontrei sumiu.csv.\n",
    },
    {
      caso: "uma lida e outra que não existe: o motor não sabe dela, e o total diz que falta",
      argumentos: ["a.csv", "sumiu.csv"],
      codigo: 2,
      linhas: [
        ...soComCpfs("a.csv", 2),
        "Pelo menos 2 pessoas, contadas pelos CPFs diferentes.",
        "O total não inclui o arquivo que não foi lido.",
        "",
        "1 planilha, com algum dos dados procurados.",
      ],
      erro: "Não encontrei sumiu.csv.\n",
    },
    {
      caso: "uma lida só em parte: o total é um pelo menos, e nenhuma ficou fora dele",
      argumentos: ["parcial.xlsx", "b.csv"],
      codigo: 2,
      linhas: [
        "parcial.xlsx",
        FALTOU,
        "- Pelo menos 2 pessoas, contadas pelos CPFs diferentes.",
        "- aba Loja, coluna A (CPF): 2 de CPF. Na coluna inteira.",
        "",
        ...soComCpfs("b.csv", 1),
        "Pelo menos 2 pessoas, contadas pelos CPFs diferentes.",
        REPETIDOS,
        "",
        "2 planilhas, com algum dos dados procurados.",
      ],
    },
    {
      caso: "achados que não contam pessoas: sem um total, não há de que ficar fora",
      argumentos: ["empresas.csv", "vazio.csv"],
      codigo: 2,
      linhas: [
        "empresas.csv",
        "- Não há como contar as pessoas. Só foram encontrados CNPJs, que identificam empresas.",
        "- coluna A (CNPJ): 1 de CNPJ. Na coluna inteira.",
        "",
        "vazio.csv",
        VAZIO,
        "",
        "Não há como contar as pessoas. Só foram encontrados CNPJs, que identificam empresas.",
        "",
        "2 planilhas: 1 com algum dos dados procurados, 1 não lida.",
      ],
    },
    {
      caso: "todas limpas: só a contagem",
      argumentos: ["estoque.csv", "precos.csv"],
      codigo: 0,
      linhas: ["2 planilhas, sem nenhum dos dados procurados."],
    },
    {
      caso: "nenhum achado, com uma limpa, uma lida em parte e duas recusadas: sem total",
      argumentos: ["estoque.csv", "metas.xlsx", "vazio.csv", "nada.csv"],
      codigo: 2,
      linhas: [
        "metas.xlsx",
        FALTOU,
        "- Nenhum dos dados procurados foi encontrado na parte lida.",
        "",
        "vazio.csv",
        VAZIO,
        "",
        "nada.csv",
        VAZIO,
        "",
        "4 planilhas: 1 sem nenhum dos dados procurados, 1 lida só em parte, 2 não lidas.",
      ],
    },
  ];

  for (const { caso, argumentos, codigo, linhas, erro = "" } of casos) {
    it(caso, async (t) => {
      const pasta = gravarArquivos(t, ARQUIVOS);

      assert.deepEqual(await rodarComando(pasta, argumentos), {
        codigo,
        saida: esperar(...linhas),
        erro,
      });
    });
  }

  it("cada uma é escrita antes de a próxima ser lida", async (t) => {
    const pasta = gravarArquivos(t, ARQUIVOS);
    let saida = "";

    // A segunda some assim que a primeira aparece: se já tivesse sido lida, sairia com o achado.
    const { codigo } = await rodarComando(pasta, ["a.csv", "b.csv"], {
      saida: (texto) => {
        if (saida === "") rmSync(join(pasta, "b.csv"));
        saida += texto;
      },
    });

    assert.equal(codigo, 2);
    assert.ok(saida.startsWith([...soComCpfs("a.csv", 2), "b.csv\nNão foi lido. "].join("\n")));
  });
});

describe("o comando: o mesmo arquivo indicado mais de uma vez", () => {
  const ARQUIVOS = { "lojas/a.csv": `CPF\n${A}\n${B}\n`, "b.csv": `CPF\n${A}\n${B}\n` };
  const UM_SO = [...soComCpfs("lojas/a.csv", 2), "1 planilha, com algum dos dados procurados."];

  for (const { caso, outro, pulado = false } of [
    { caso: "escrito igual", outro: "lojas/a.csv" },
    { caso: "escrito de outro jeito", outro: "./lojas/../lojas/a.csv" },
    { caso: "por um link", outro: "atalho/a.csv" },
    {
      caso: "com outras maiúsculas",
      outro: "LOJAS/A.csv",
      pulado: process.platform === "linux" && "no Linux, é outro arquivo",
    },
  ]) {
    it(`${caso}: aparece e conta uma vez, com o primeiro caminho`, { skip: pulado }, async (t) => {
      const pasta = gravarArquivos(t, ARQUIVOS);
      // O Windows cria este tipo de link sem permissão especial; os outros sistemas o ignoram.
      symlinkSync(join(pasta, "lojas"), join(pasta, "atalho"), "junction");

      assert.deepEqual(await rodarComando(pasta, ["lojas/a.csv", outro]), {
        codigo: 1,
        saida: esperar(...UM_SO),
        erro: "",
      });
    });
  }

  it("controle: outro arquivo com o mesmo conteúdo aparece também", async (t) => {
    const { saida } = await rodarComando(gravarArquivos(t, ARQUIVOS), ["lojas/a.csv", "b.csv"]);
    assert.ok(saida.includes("\n2 planilhas, com algum dos dados procurados.\n"));
  });

  it("o que não existe é citado uma vez", async (t) => {
    assert.deepEqual(await rodarComando(gravarArquivos(t), ["nada.csv", "./nada.csv"]), {
      codigo: 2,
      saida: "",
      erro: "Não encontrei nada.csv.\n",
    });
  });
});

// ---------------------------------------------------------------------------
// O ANDAMENTO
// ---------------------------------------------------------------------------

describe("o comando: o andamento", () => {
  const ARQUIVOS = { "a.csv": `CPF\n${A}\n`, "estoque.csv": LIMPO, "b.csv": `CPF\n${B}\n` };
  const NOMES = Object.keys(ARQUIVOS);
  const APAGAR = `\r${" ".repeat("Analisando 1 de 3…".length)}\r`;

  it("num terminal, diz o arquivo da vez e some antes de cada trecho do resultado", async (t) => {
    /** @type {string[]} */
    const escritos = [];

    const { codigo } = await rodarComando(gravarArquivos(t, ARQUIVOS), NOMES, {
      terminal: true,
      // Do resultado, basta a primeira linha de cada trecho.
      saida: (texto) => void escritos.push(`saída: ${texto.split("\n")[0]}`),
      erro: (texto) => void escritos.push(texto),
    });

    assert.equal(codigo, 1);
    assert.deepEqual(escritos, [
      "\rAnalisando 1 de 3…",
      APAGAR,
      "saída: a.csv",
      "\rAnalisando 2 de 3…",
      "\rAnalisando 3 de 3…",
      APAGAR,
      "saída: b.csv",
      "saída: 2 pessoas, contadas pelos CPFs diferentes.",
    ]);
  });

  it("com o último limpo, some antes do fim", async (t) => {
    const pasta = gravarArquivos(t, ARQUIVOS);
    const { erro } = await rodarComando(pasta, ["estoque.csv"], { terminal: true });
    assert.equal(erro, `\rAnalisando 1 de 1…${APAGAR}`);
  });

  it("some antes da frase do erro inesperado", async (t) => {
    const pasta = gravarArquivos(t, ARQUIVOS);
    let escrito = "";

    // Falha com a linha do primeiro arquivo na tela: ele é limpo, e nada a apagou.
    const { codigo } = await rodarComando(pasta, ["estoque.csv", "a.csv"], {
      terminal: true,
      erro: (texto) => {
        if (texto.includes("2 de 2")) throw new Error(`não escreveu ${A}`);
        escrito += texto;
      },
    });

    assert.deepEqual([codigo, escrito], [2, `\rAnalisando 1 de 2…${APAGAR}${ERRO_INESPERADO}`]);
  });

  it("fora de um terminal, não aparece", async (t) => {
    const { codigo, erro } = await rodarComando(gravarArquivos(t, ARQUIVOS), NOMES);
    assert.deepEqual([codigo, erro], [1, ""]);
  });
});

// ---------------------------------------------------------------------------
// OS TIPOS QUE MUDAM O CÓDIGO
// ---------------------------------------------------------------------------

describe("o comando com --tipos", () => {
  const [CNPJ = ""] = montarCnpjs(1).map(pontuarCnpj);
  // Um arquivo por tipo, com o nome que a opção usa. O nome da coluna não ajuda a reconhecê-lo.
  const VALORES = {
    cpf: A,
    "cpf-mascarado": "***.258.369-**",
    cnpj: CNPJ,
    email: "a@exemplo.com.br",
    telefone: "(81) 98765-4321",
  };
  const FRASES = {
    cpf: "CPF foi encontrado",
    "cpf-mascarado": "CPF mascarado foi encontrado",
    cnpj: "CNPJ foi encontrado",
    email: "E-mail foi encontrado",
    telefone: "Telefone foi encontrado",
  };
  const TIPOS = /** @type {(keyof typeof VALORES)[]} */ (Object.keys(VALORES));
  const ARQUIVOS = {
    ...Object.fromEntries(TIPOS.map((tipo) => [`${tipo}.csv`, `Dado\n${VALORES[tipo]}\n`])),
    "estoque.csv": LIMPO,
    "vazio.csv": "",
    "recado.csv": `Recado;Valor\nfalar com ${A};1\nok;2\n`,
  };

  for (const tipo of TIPOS) {
    it(`${tipo}: sem a opção e com ele, o código é 1; com os outros, 0, e a saída diz por quê`, async (t) => {
      const pasta = gravarArquivos(t, ARQUIVOS);
      const nome = `${tipo}.csv`;
      const outros = TIPOS.filter((outro) => outro !== tipo);

      const semOpcao = await rodarComando(pasta, [nome]);
      const comEle = await rodarComando(pasta, [nome, "--tipos", tipo]);
      const comOutros = await rodarComando(pasta, [nome, "--tipos", outros.join(",")]);

      assert.equal(semOpcao.codigo, 1);
      assert.deepEqual(comEle, semOpcao);
      // O achado continua na saída: só a frase é nova.
      const CONTAGEM = "1 planilha, com algum dos dados procurados.\n";
      assert.ok(semOpcao.saida.includes(CONTAGEM));
      assert.deepEqual(comOutros, {
        codigo: 0,
        saida: semOpcao.saida.replace(
          CONTAGEM,
          `${CONTAGEM}${FRASES[tipo]}, mas não muda o código de saída, por causa de --tipos.\n`,
        ),
        erro: "",
      });
    });
  }

  for (const { caso, argumentos, codigo, frase } of [
    {
      caso: "vários numa lista, com espaço depois da vírgula",
      argumentos: ["cnpj.csv", "email.csv", "--tipos", "cpf, cnpj"],
      codigo: 1,
      frase: "E-mail foi encontrado, mas não muda o código de saída, por causa de --tipos.",
    },
    {
      caso: "a opção repetida: os tipos se somam",
      argumentos: ["cnpj.csv", "--tipos", "cnpj", "--tipos=cpf"],
      codigo: 1,
      frase: null,
    },
    {
      caso: "vários achados de fora: cada tipo uma vez, na ordem dos procurados",
      argumentos: ["telefone.csv", "email.csv", "cnpj.csv", "--tipos", "cpf"],
      codigo: 0,
      frase:
        "CNPJ, e-mail e telefone foram encontrados, mas não mudam o código de saída, por causa de --tipos.",
    },
    {
      caso: "o CPF comum não é o mascarado",
      argumentos: ["cpf-mascarado.csv", "--tipos", "cpf"],
      codigo: 0,
      frase: "CPF mascarado foi encontrado, mas não muda o código de saída, por causa de --tipos.",
    },
    {
      caso: "o achado no meio de um texto também conta",
      argumentos: ["recado.csv", "--tipos", "cpf"],
      codigo: 1,
      frase: null,
    },
    {
      caso: "nenhum achado: nada a dizer",
      argumentos: ["estoque.csv", "--tipos", "cpf"],
      codigo: 0,
      frase: null,
    },
    {
      caso: "um arquivo não lido vale mais, mesmo sem achado dos escolhidos",
      argumentos: ["cnpj.csv", "vazio.csv", "--tipos", "cpf"],
      codigo: 2,
      frase: "CNPJ foi encontrado, mas não muda o código de saída, por causa de --tipos.",
    },
  ]) {
    it(caso, async (t) => {
      const pasta = gravarArquivos(t, ARQUIVOS);

      const resultado = await rodarComando(pasta, argumentos);

      assert.deepEqual([resultado.codigo, resultado.erro], [codigo, ""]);
      const frases = resultado.saida.split("\n").filter((linha) => linha.includes("--tipos"));
      assert.deepEqual(frases, frase === null ? [] : [frase]);
    });
  }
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
      // O sistema recusa o caractere nulo num caminho, seja qual for ele: a falha não é a de um
      // arquivo que não existe.
      caso: "o que o sistema não deixa ver",
      caminho: "est\u{0}oque.csv",
      erro: "Não consegui abrir estoque.csv. Confira se você tem permissão para lê-lo.\n",
    },
  ]) {
    it(caso, async (t) => {
      const pasta = gravarArquivos(t, { "estoque.csv": LIMPO });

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
  const SEM_CAMINHO = `Indique um arquivo ou uma pasta. Exemplo: rastrodado planilhas/\n${VER_AS_OPCOES}\n`;
  const SEM_VALOR =
    "A opção --ignorar precisa de um valor. Veja como usá-la com: rastrodado --ajuda\n";
  const SEM_TIPO =
    "A opção --tipos precisa de um valor. Veja como usá-la com: rastrodado --ajuda\n";
  const OS_TIPOS = "Os tipos são: cpf, cpf-mascarado, cnpj, email e telefone.";

  for (const { caso, argumentos, erro } of [
    { caso: "sem nenhum argumento", argumentos: [], erro: SEM_CAMINHO },
    { caso: "com o caminho vazio", argumentos: [""], erro: SEM_CAMINHO },
    { caso: "com o -- e mais nada", argumentos: ["--"], erro: SEM_CAMINHO },
    {
      caso: "com um caminho vazio entre outros",
      argumentos: ["estoque.csv", ""],
      erro: SEM_CAMINHO,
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
    {
      caso: "com o --ignorar no fim, sem o padrão",
      argumentos: ["estoque.csv", "--ignorar"],
      erro: SEM_VALOR,
    },
    {
      caso: "com o padrão vazio",
      argumentos: ["estoque.csv", "--ignorar="],
      erro: SEM_VALOR,
    },
    {
      caso: "com outra opção no lugar do padrão",
      argumentos: ["estoque.csv", "--ignorar", "--ajuda"],
      erro: SEM_VALOR,
    },
    {
      caso: "só com o --ignorar: o padrão não é um caminho",
      argumentos: ["--ignorar", "estoque.csv"],
      erro: SEM_CAMINHO,
    },
    {
      caso: "com um tipo que não existe",
      argumentos: ["estoque.csv", "--tipos", "rg"],
      erro: `Não conheço o tipo rg. ${OS_TIPOS}\n`,
    },
    {
      caso: "com um tipo que não existe entre outros, também ao lado da ajuda",
      argumentos: ["--ajuda", "--tipos", "cpf,CNPJ"],
      erro: `Não conheço o tipo CNPJ. ${OS_TIPOS}\n`,
    },
    {
      caso: "com o --tipos no fim, sem nenhum",
      argumentos: ["estoque.csv", "--tipos"],
      erro: SEM_TIPO,
    },
    {
      caso: "com um tipo vazio no fim da lista, que pode vir de uma variável sem valor",
      argumentos: ["estoque.csv", "--tipos", "cpf,"],
      erro: SEM_TIPO,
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
        "Uso: rastrodado [opções] <arquivo ou pasta>...",
        "     rastrodado --historico [opções] <repositório>",
        "são só contados; indique cada um pelo nome para lê-lo. Também são só contados os arquivos ~$ que o",
        "Excel cria com uma planilha aberta. As pastas .git e node_modules ficam de fora.",
        "Nomes, endereços, datas de nascimento e outros dados não são procurados.",
        "  --ignorar <padrão>   não lê o que casa com o padrão; pode se repetir",
        '  "testes/"       terminado em barra, a pasta inteira, em qualquer lugar',
        "                       cpf-mascarado, cnpj, email e telefone",
        "  --json               escreve o resultado em JSON, para outro programa ler",
        "  --historico          analisa os commits de um repositório do Git, e não os arquivos da pasta",
        "  --ajuda, --help      mostra esta ajuda",
        "  --versao, --version  mostra a versão",
        "ou, com --historico, da raiz do repositório:",
        "  São analisadas todas as versões de planilha das branches, das tags e do stash, também as que",
        "  foram apagadas ou alteradas. O mesmo conteúdo, em vários commits, conta uma vez.",
        "  Ficam de fora o que não entrou em nenhum commit, o que só o reflog alcança e os submódulos.",
        "  Se falta uma parte dele, como num clone raso, o resto é analisado, e o código é 2.",
        "  É preciso o Git 2.39 ou mais novo.",
        "  0    tudo foi lido, e nada do que foi procurado apareceu",
        "  1    tudo foi lido, e há pelo menos um achado",
        "  2    algo não foi lido por inteiro, ou o comando foi usado errado ou falhou",
        "  130  a análise foi interrompida com Ctrl+C",
        "  Com --tipos, os achados dos outros tipos continuam na saída e não mudam o código.",
        "  rastrodado clientes.xlsx",
        "  rastrodado --historico .",
      ]) {
        assert.ok(saida.split("\n").includes(linha), `falta na ajuda: ${linha}`);
      }
    });
  }

  it("os exemplos da ajuda valem também no PowerShell", async (t) => {
    const { saida } = await rodarComando(gravarArquivos(t), ["--ajuda"]);
    const exemplos = saida.trimEnd().split("\nExemplos:\n")[1]?.split("\n") ?? [];

    assert.ok(exemplos.includes('  rastrodado planilhas/ --tipos "cpf,cpf-mascarado"'));
    assert.ok(exemplos.includes("  rastrodado ./-clientes.csv"));
    // Instalado pelo npm no Windows, o comando passa por um script do PowerShell, que parte a lista
    // na vírgula e fica com o `--`. Entre aspas, a lista chega inteira.
    for (const exemplo of exemplos) {
      assert.doesNotMatch(exemplo.replace(/"[^"]*"/g, ""), /,| -- /);
    }
  });

  for (const opcao of ["--versao", "--version"]) {
    it(`${opcao} mostra só a versão e termina em 0`, async (t) => {
      const pacote = readFileSync(new URL("../../package.json", import.meta.url), "utf8");
      const { version } = JSON.parse(pacote);
      // Uma prévia tem um fim a mais, como em "1.0.0-rc.1".
      assert.match(version, /^\d+\.\d+\.\d+(?:-[\da-z.]+)?$/);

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
