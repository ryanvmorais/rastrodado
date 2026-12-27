/**
 * @file Testes das frases: cada código do motor, o singular e o plural, o CSV e a aba.
 *
 * As frases estão escritas aqui por inteiro, e não importadas: uma palavra trocada no módulo
 * derruba o caso dela. As listas de códigos são tipadas pelos do motor, e um código novo sem caso
 * reprova no `tsc`.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  COMANDO,
  fraseDaBase,
  fraseDaRecusa,
  fraseDasCoincidencias,
  fraseDasColunasSemAchado,
  fraseDasLinhas,
  fraseDasLinhasCitadas,
  fraseDasLinhasFora,
  fraseDaLeitura,
  fraseDeOnde,
  fraseDoArquivo,
  fraseDoAviso,
  fraseDoConjunto,
  fraseDoDetalhe,
  fraseDoEfeitoDaFalta,
  fraseDoQueFazer,
  fraseDoTotal,
  fraseForaDaTabela,
  fraseSemBase,
  fraseSemNome,
  frasesDoQueFaltou,
  frasesSemPerda,
  letraDaColuna,
  nomeDoTipo,
  tituloDaFalta,
} from "../../public/js/textos/frases.js";

/** @import { ItemDeArquivo } from "../../public/js/motor/analise/analisar-planilhas.js" */
/** @import { ItemPlanilha } from "../../public/js/motor/analise/analisar-planilhas.js" */
/** @import { TabelaAnalisada } from "../../public/js/motor/analise/analisar-planilhas.js" */
/** @import { Tipo } from "../../public/js/motor/analise/formas.js" */
/** @import { Base } from "../../public/js/motor/analise/pessoas.js" */
/** @import { MotivoDeRecusa } from "../../public/js/motor/planilha/avisos.js" */
/** @import { AvisoDoMotor, FraseDoAviso } from "../../public/js/textos/frases.js" */
/** @import { Identificacao } from "../../public/js/textos/frases.js" */

// ---------------------------------------------------------------------------
// AS PESSOAS
// ---------------------------------------------------------------------------

describe("fraseDoTotal", () => {
  for (const [total, parcial, frase] of /** @type {const} */ ([
    [1, false, "1 pessoa"],
    [2, false, "2 pessoas"],
    [1_234_567, false, "1.234.567 pessoas"],
    [1, true, "Pelo menos 1 pessoa"],
    [391, true, "Pelo menos 391 pessoas"],
  ])) {
    it(`diz "${frase}"`, () => {
      assert.equal(fraseDoTotal({ total, parcial }), frase);
    });
  }
});

describe("fraseDaBase", () => {
  for (const [base, total, frase] of /** @type {const} */ ([
    ["cpf", 2, "contadas pelos CPFs diferentes"],
    ["cpf", 1, "contada pelos CPFs diferentes"],
    ["email", 2, "contadas pelos e-mails diferentes"],
    ["telefone", 2, "contadas pelos telefones diferentes"],
  ])) {
    it(`com a base ${base} e o total ${total}, diz "${frase}"`, () => {
      assert.equal(fraseDaBase(base, { total, parcial: false }), frase);
    });
  }
});

describe("fraseDasLinhasFora", () => {
  /**
   * @param {Base | null} base A base da conta.
   * @param {number} linhasForaDaBase As linhas fora dela.
   * @returns {string | null} A frase.
   */
  const escrever = (base, linhasForaDaBase) =>
    fraseDasLinhasFora({
      base,
      total: base === null ? null : { total: 2, parcial: false },
      linhasForaDaBase,
    });

  for (const [base, linhas, frase] of /** @type {const} */ ([
    ["cpf", 59, "Outras 59 linhas têm dado pessoal, mas nenhum CPF. Pode haver mais gente nelas."],
    [
      "email",
      1_059,
      "Outras 1.059 linhas têm dado pessoal, mas nenhum e-mail. Pode haver mais gente nelas.",
    ],
    [
      "telefone",
      1,
      "Outra linha tem dado pessoal, mas nenhum telefone. Pode haver mais gente nela.",
    ],
  ])) {
    it(`diz "${frase}"`, () => {
      assert.equal(escrever(base, linhas), frase);
    });
  }

  it("não diz nada se nenhuma linha ficou de fora", () => {
    assert.equal(escrever("cpf", 0), null);
  });

  it("não diz nada sem uma base, porque não houve conta", () => {
    assert.equal(escrever(null, 120), null);
  });
});

describe("fraseSemBase", () => {
  const MASCARADOS =
    "Os CPFs estão com uma parte escondida, e a parte visível não basta para saber se dois são da mesma pessoa.";

  for (const [tipos, frase] of /** @type {[Tipo[], string][]} */ ([
    [["cnpj"], "Só foram encontrados CNPJs, que identificam empresas."],
    // O mesmo tipo em duas colunas.
    [["cnpj", "cnpj"], "Só foram encontrados CNPJs, que identificam empresas."],
    [["cpf-mascarado"], MASCARADOS],
    [["cpf-mascarado", "cnpj"], `Os CNPJs identificam empresas. ${MASCARADOS}`],
  ])) {
    it(`explica: ${tipos.join(" e ")}`, () => {
      assert.equal(fraseSemBase(tipos), frase);
    });
  }
});

// ---------------------------------------------------------------------------
// ONDE ESTÁ
// ---------------------------------------------------------------------------

/**
 * @param {number} quantas Quantas linhas.
 * @returns {number[]} Os números delas, de duas em duas, a partir da 2.
 */
const numerar = (quantas) => Array.from({ length: quantas }, (_, i) => 2 * (i + 1));

describe("fraseDeOnde", () => {
  for (const [celulas, preenchidas, completa, frase] of /** @type {const} */ ([
    [500, 500, true, "Na coluna inteira"],
    [500, 500, false, "Em toda a parte lida da coluna"],
    [499, 500, true, "Em 499 das 500 células preenchidas"],
    [1_480, 1_500, false, "Em 1.480 das 1.500 células preenchidas"],
  ])) {
    it(`numa coluna do tipo, diz "${frase}"`, () => {
      assert.equal(
        fraseDeOnde({ veredito: "coluna", celulas, linhas: [] }, preenchidas, completa),
        frase,
      );
    });
  }

  for (const [linhas, frase] of /** @type {[number[], string][]} */ ([
    [[], "No meio de outros valores"],
    [[1_234], "No meio de outros valores, na linha 1234"],
    [[4, 9], "No meio de outros valores, nas linhas 4 e 9"],
    [numerar(10), "No meio de outros valores, nas linhas 2, 4, 6, 8, 10, 12, 14, 16, 18 e 20"],
    [numerar(11), "No meio de outros valores, em 11 linhas"],
    [numerar(99), "No meio de outros valores, em 99 linhas"],
    [numerar(100), "No meio de outros valores, em 100 linhas ou mais"],
  ])) {
    it(`com ${linhas.length} linhas citadas, diz "${frase}"`, () => {
      // Tantas células quantas as preenchidas: o veredito é que manda.
      assert.equal(fraseDeOnde({ veredito: "no-meio", celulas: 3, linhas }, 3, true), frase);
    });
  }
});

describe("fraseDasLinhasCitadas", () => {
  it("não repete as linhas que a frase de onde está já traz", () => {
    assert.equal(fraseDasLinhasCitadas({ linhas: [] }), null);
    assert.equal(fraseDasLinhasCitadas({ linhas: numerar(10) }), null);
  });

  it("lista todas as que não couberam", () => {
    assert.equal(
      fraseDasLinhasCitadas({ linhas: numerar(11) }),
      "Linhas 2, 4, 6, 8, 10, 12, 14, 16, 18, 20 e 22",
    );
    assert.match(fraseDasLinhasCitadas({ linhas: numerar(99) }) ?? "", /^Linhas 2, .* 196 e 198$/);
  });

  it("diz que são as primeiras quando o motor parou de citar", () => {
    assert.match(
      fraseDasLinhasCitadas({ linhas: numerar(100) }) ?? "",
      /^As 100 primeiras linhas: 2, 4, .* 198 e 200$/,
    );
  });
});

describe("fraseForaDaTabela", () => {
  for (const [achados, frase] of /** @type {[{ tipo: Tipo, linhas: number[] }[], string][]} */ ([
    [[{ tipo: "email", linhas: [1, 2] }], "E-mail, nas linhas 1 e 2. Revise essas linhas."],
    [[{ tipo: "cpf", linhas: [1_700] }], "CPF, na linha 1700. Revise essa linha."],
    // Dois tipos na mesma linha, e cada um na sua.
    [
      [
        { tipo: "cpf", linhas: [1] },
        { tipo: "email", linhas: [1] },
      ],
      "CPF, na linha 1; E-mail, na linha 1. Revise essa linha.",
    ],
    [
      [
        { tipo: "cpf", linhas: [1] },
        { tipo: "email", linhas: [3] },
      ],
      "CPF, na linha 1; E-mail, na linha 3. Revise essas linhas.",
    ],
    [
      [{ tipo: "telefone", linhas: numerar(11) }],
      "Telefone, nas linhas 2, 4, 6, 8, 10, 12, 14, 16, 18 e 20, entre outras. Revise essas linhas.",
    ],
    [[{ tipo: "cnpj", linhas: [] }], "CNPJ."],
  ])) {
    it(`diz "${frase}"`, () => {
      assert.equal(fraseForaDaTabela(achados), frase);
    });
  }
});

describe("fraseDoDetalhe", () => {
  for (const [tipo, recuperados, frase] of /** @type {const} */ ([
    ["cpf", 0, null],
    ["cpf", 1, "1 tinha perdido os zeros do começo"],
    ["cnpj", 1_023, "1.023 tinham perdido os zeros do começo"],
    ["cpf-mascarado", 0, "Parte do número está escondida"],
  ])) {
    it(`com ${recuperados} recuperados de ${tipo}, diz ${frase}`, () => {
      assert.equal(fraseDoDetalhe({ tipo, recuperados }), frase);
    });
  }
});

describe("as peças da tabela", () => {
  it("cada tipo tem o seu nome", () => {
    /** @type {Record<Tipo, string>} */
    const nomes = {
      cpf: "CPF",
      "cpf-mascarado": "CPF mascarado",
      cnpj: "CNPJ",
      email: "E-mail",
      telefone: "Telefone",
    };
    for (const [tipo, nome] of Object.entries(nomes)) {
      assert.equal(nomeDoTipo(/** @type {Tipo} */ (tipo)), nome);
    }
  });

  it("a letra da coluna é a do programa de planilhas", () => {
    const letras = [1, 26, 27, 52, 53, 702, 703, 16_384].map(letraDaColuna);
    assert.deepEqual(letras, ["A", "Z", "AA", "AZ", "BA", "ZZ", "AAA", "XFD"]);
  });

  it("a coluna sem nome não se confunde com a de nome omitido", () => {
    assert.equal(fraseSemNome({ nomeOmitido: null }), "sem nome");
    assert.equal(fraseSemNome({ nomeOmitido: "contem-dado" }), "nome omitido");
    assert.equal(fraseSemNome({ nomeOmitido: "cabecalho-incerto" }), "nome omitido");
  });

  it("conta as linhas da aba", () => {
    assert.deepEqual([0, 1, 1_512].map(fraseDasLinhas), ["0 linhas", "1 linha", "1.512 linhas"]);
  });

  it("conta as colunas sem achado", () => {
    assert.equal(fraseDasColunasSemAchado(1), "1 coluna sem os dados procurados");
    assert.equal(fraseDasColunasSemAchado(6), "6 colunas sem os dados procurados");
  });

  it("explica as coincidências", () => {
    assert.equal(fraseDasCoincidencias(0), null);
    assert.equal(
      fraseDasCoincidencias(1),
      "1 número passa no cálculo do CPF ou do CNPJ por acaso e não foi contado",
    );
    assert.equal(
      fraseDasCoincidencias(4),
      "4 números passam no cálculo do CPF ou do CNPJ por acaso e não foram contados",
    );
  });
});

// ---------------------------------------------------------------------------
// O QUE FAZER
// ---------------------------------------------------------------------------

describe("fraseDoQueFazer", () => {
  /** @type {Record<Tipo, string>} */
  const COLUNAS = {
    cpf: "Veja se precisa ir junto",
    "cpf-mascarado": "Não conta como pessoa, mas pode ajudar a identificar alguém",
    cnpj: "É de empresa e não conta como pessoa. Veja se precisa ir junto",
    email: "Veja se precisa ir junto",
    telefone: "Veja se precisa ir junto",
  };

  for (const [chave, frase] of Object.entries(COLUNAS)) {
    const tipo = /** @type {Tipo} */ (chave);

    it(`na coluna de ${tipo}, diz "${frase}"`, () => {
      assert.equal(fraseDoQueFazer({ tipo, veredito: "coluna", linhas: [] }), frase);
    });

    it(`com ${tipo} no meio de outros valores, manda revisar as linhas`, () => {
      assert.equal(
        fraseDoQueFazer({ tipo, veredito: "no-meio", linhas: [4, 9] }),
        "Revise essas linhas",
      );
    });
  }

  it("concorda com uma linha só", () => {
    assert.equal(
      fraseDoQueFazer({ tipo: "cpf", veredito: "no-meio", linhas: [4] }),
      "Revise essa linha",
    );
  });

  it("manda revisar a coluna se nenhuma linha foi citada", () => {
    assert.equal(
      fraseDoQueFazer({ tipo: "cpf", veredito: "no-meio", linhas: [] }),
      "Revise essa coluna",
    );
  });
});

// ---------------------------------------------------------------------------
// AS RECUSAS
// ---------------------------------------------------------------------------

const XLSX = "Abra o arquivo no Excel ou no LibreOffice, salve como XLSX e analise o arquivo novo.";

/** @type {Record<MotivoDeRecusa, [motivo: string, oQueFazer: string]>} */
const RECUSAS = {
  vazio: ["O arquivo está vazio.", "Confira se é o arquivo certo."],
  "tipo-desconhecido": [
    "Este arquivo não é uma planilha que a página leia.",
    "Ela lê XLSX, XLSM, CSV, TSV e TXT. Se o arquivo abre no Excel ou no LibreOffice, salve como XLSX e analise o arquivo novo.",
  ],
  "xls-antigo": ["Este é o formato antigo do Excel, que a página não lê.", XLSX],
  xlsb: ["Este é o formato XLSB do Excel, que a página não lê.", XLSX],
  ods: ["Este é o formato ODS, do LibreOffice, que a página não lê.", XLSX],
  "com-senha": [
    "O arquivo está protegido por senha.",
    "Abra-o com a senha, salve uma cópia sem ela e analise a cópia. Depois, apague a cópia.",
  ],
  html: ["Este arquivo é uma página da internet com nome de planilha.", XLSX],
  "git-lfs": [
    "Este arquivo é só a referência que o Git LFS deixa no lugar da planilha.",
    "Baixe a planilha com o comando git lfs pull e analise de novo.",
  ],
  corrompido: [
    "O arquivo está danificado ou incompleto.",
    "Baixe ou copie o arquivo de novo. Se ele abre no Excel, salve uma cópia e analise a cópia.",
  ],
  limite: [
    "O arquivo passa do tamanho que a página consegue ler.",
    "Divida a planilha em arquivos menores e analise todos juntos.",
  ],
  "leitura-interrompida": [
    "O navegador não conseguiu ler o arquivo até o fim.",
    "Veja se ele foi movido, apagado ou alterado e tente de novo.",
  ],
  "falha-interna": [
    "A página teve um erro ao ler este arquivo.",
    "Tente de novo. Se o erro continuar, avise pelo código-fonte, sem anexar a planilha.",
  ],
};

describe("fraseDaRecusa", () => {
  for (const [chave, [motivo, oQueFazer]] of Object.entries(RECUSAS)) {
    it(`explica: ${chave}`, () => {
      assert.deepEqual(fraseDaRecusa(/** @type {MotivoDeRecusa} */ (chave)), { motivo, oQueFazer });
    });
  }
});

// ---------------------------------------------------------------------------
// OS AVISOS
// ---------------------------------------------------------------------------

/** @type {Identificacao} */
const CSV = { aba: 1, nome: null, nomeOmitido: null };

/** @type {Identificacao} */
const VENDAS = { aba: 2, nome: "Vendas", nomeOmitido: null };

/**
 * Junta os pedaços de uma frase, como a tela a mostra.
 *
 * @param {FraseDoAviso} frase A frase.
 * @returns {{ texto: string, falta: boolean }} O texto e a marca.
 */
const juntar = ({ trechos, falta }) => ({
  texto: trechos.map((trecho) => (typeof trecho === "string" ? trecho : trecho.nome)).join(""),
  falta,
});

/**
 * Os avisos em que falta uma parte de uma tabela. A frase tem um "@" no lugar de "aba Vendas" e de
 * "planilha".
 *
 * @type {[aviso: AvisoDoMotor, frase: string][]}
 */
const FALTAS_DA_TABELA = [
  [
    { codigo: "limite", aba: 2, limite: "colunas" },
    "A @ não foi lida até o fim, porque passa do tamanho que a página consegue ler.",
  ],
  [{ codigo: "parte-corrompida", aba: 2 }, "Uma parte da @ está danificada e não foi lida."],
  [
    { codigo: "leitura-interrompida", aba: 2 },
    "O navegador parou de ler a @ antes do fim. Veja se o arquivo foi movido, apagado ou alterado e tente de novo.",
  ],
  [
    { codigo: "falha-interna", aba: 2 },
    "A página teve um erro e não leu a @ até o fim. Tente de novo.",
  ],
  [
    { codigo: "texto-ausente", aba: 2, quantidade: 12 },
    "12 células da @ não foram lidas, porque o texto falta no arquivo.",
  ],
  [
    { codigo: "texto-ausente", aba: 2, quantidade: 1 },
    "1 célula da @ não foi lida, porque o texto falta no arquivo.",
  ],
  [
    { codigo: "celula-cortada", aba: 2, quantidade: 1_200 },
    "1.200 células da @ têm texto longo demais, e só o começo foi lido.",
  ],
  [
    { codigo: "celula-cortada", aba: 2, quantidade: 1 },
    "1 célula da @ tem texto longo demais, e só o começo foi lido.",
  ],
];

/** @type {[aviso: AvisoDoMotor, frase: string][]} */
const FALTAS_DO_ARQUIVO = [
  [
    { codigo: "aba-nao-lida", aba: 3, motivo: "parte-corrompida" },
    "A aba 3 não foi lida, porque está danificada.",
  ],
  [
    { codigo: "aba-nao-lida", aba: 3, motivo: "limite" },
    "A aba 3 não foi lida, porque passa do tamanho que a página consegue ler.",
  ],
  [
    { codigo: "aba-nao-lida", aba: 3, motivo: "leitura-interrompida" },
    "A aba 3 não foi lida, porque o navegador parou de ler o arquivo antes do fim.",
  ],
  [
    { codigo: "aba-nao-lida", aba: 3, motivo: "falha-interna" },
    "A aba 3 não foi lida, porque a página teve um erro.",
  ],
  [
    { codigo: "limite-de-distintos" },
    "Há mais valores diferentes do que a página consegue guardar.",
  ],
];

/** @type {[aviso: AvisoDoMotor, frase: string][]} */
const SEM_PERDA_NO_ARQUIVO = [
  [
    { codigo: "aba-nao-lida", aba: 3, motivo: "grafico" },
    "A aba 3 é só um gráfico e não tem células para ler.",
  ],
  [
    { codigo: "aba-nao-lida", aba: 3, motivo: "macro" },
    "A aba 3 guarda comandos do Excel, e não dados. Ela não foi lida.",
  ],
  [
    { codigo: "aba-nao-lida", aba: 3, motivo: "dialogo" },
    "A aba 3 guarda comandos do Excel, e não dados. Ela não foi lida.",
  ],
  [
    { codigo: "copia-de-dados", origens: ["tabela-dinamica"] },
    "O arquivo guarda, fora das abas, uma cópia dos dados de uma tabela dinâmica. Essa cópia não foi lida e pode ter dados que não aparecem nas abas.",
  ],
  [
    { codigo: "copia-de-dados", origens: ["tabela-dinamica", "outra-planilha"] },
    "O arquivo guarda, fora das abas, uma cópia dos dados de uma tabela dinâmica e de outra planilha. Essa cópia não foi lida e pode ter dados que não aparecem nas abas.",
  ],
];

/** @type {[aviso: AvisoDoMotor, frase: string][]} */
const SEM_PERDA_NA_TABELA = [
  [
    { codigo: "conteudo-nao-lido", aba: 2, conteudos: ["comentarios"] },
    "Esta aba tem comentários, que não são lidos. Só as células são.",
  ],
  [
    { codigo: "conteudo-nao-lido", aba: 2, conteudos: ["comentarios", "imagens"] },
    "Esta aba tem comentários e imagens, que não são lidos. Só as células são.",
  ],
  [
    { codigo: "conteudo-nao-lido", aba: 2, conteudos: ["caixas-de-texto", "imagens"] },
    "Esta aba tem caixas de texto e imagens, que não são lidas. Só as células são.",
  ],
  [
    {
      codigo: "conteudo-nao-lido",
      aba: 2,
      conteudos: ["caixas-de-texto", "imagens", "graficos"],
    },
    "Esta aba tem caixas de texto, imagens e gráficos, que não são lidos. Só as células são.",
  ],
  [
    { codigo: "nome-contradito", aba: 2, coluna: 2, tipo: "cpf" },
    "O nome da coluna B indica CPF, mas nenhum valor dela foi reconhecido assim. Confira essa coluna.",
  ],
  [
    { codigo: "nome-contradito", aba: 2, coluna: 26, tipo: "cnpj" },
    "O nome da coluna Z indica CNPJ, mas nenhum valor dela foi reconhecido assim. Confira essa coluna.",
  ],
  [
    { codigo: "nome-contradito", aba: 2, coluna: 27, tipo: "email" },
    "O nome da coluna AA indica e-mail, mas nenhum valor dela foi reconhecido assim. Confira essa coluna.",
  ],
  // A última coluna do Excel.
  [
    { codigo: "nome-contradito", aba: 2, coluna: 16_384, tipo: "telefone" },
    "O nome da coluna XFD indica telefone, mas nenhum valor dela foi reconhecido assim. Confira essa coluna.",
  ],
  [
    { codigo: "linhas-tortas", aba: 2, quantidade: 8 },
    "8 linhas têm mais ou menos colunas do que o cabeçalho. Nelas, um dado pode aparecer na coluna ao lado.",
  ],
  [
    { codigo: "linhas-tortas", aba: 2, quantidade: 1 },
    "1 linha tem mais ou menos colunas do que o cabeçalho. Nela, um dado pode aparecer na coluna ao lado.",
  ],
  [
    { codigo: "aspa-sem-par", aba: 2, quantidade: 2, linhas: [17, 233] },
    "2 linhas têm uma aspa sem par: 17 e 233. Confira se o texto de uma célula se juntou ao da vizinha.",
  ],
  // O número de uma linha não leva o ponto do milhar: o programa de planilhas não o põe.
  [
    { codigo: "aspa-sem-par", aba: 2, quantidade: 1, linhas: [1_700] },
    "1 linha tem uma aspa sem par: 1700. Confira se o texto de uma célula se juntou ao da vizinha.",
  ],
  [
    { codigo: "aspa-sem-par", aba: 2, quantidade: 10, linhas: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
    "10 linhas têm uma aspa sem par: 1, 2, 3, 4, 5, 6, 7, 8, 9 e 10. Confira se o texto de uma célula se juntou ao da vizinha.",
  ],
  [
    { codigo: "aspa-sem-par", aba: 2, quantidade: 11, linhas: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
    "11 linhas têm uma aspa sem par: 1, 2, 3, 4, 5, 6, 7, 8, 9 e 10, entre outras. Confira se o texto de uma célula se juntou ao da vizinha.",
  ],
  [
    { codigo: "aspas-ignoradas", aba: 2, linha: 1_700 },
    "Da linha 1700 em diante, as aspas foram lidas como texto. Confira se as colunas dessas linhas estão certas.",
  ],
  [
    { codigo: "caracteres-ilegiveis", aba: 2, quantidade: 5 },
    "5 caracteres não puderam ser lidos.",
  ],
  [{ codigo: "caracteres-ilegiveis", aba: 2, quantidade: 1 }, "1 caractere não pôde ser lido."],
  [
    { codigo: "formula-sem-resultado", aba: 2, quantidade: 40 },
    "40 fórmulas estão sem o resultado salvo. Abra a planilha no programa em que ela foi feita, salve e analise de novo.",
  ],
  [
    { codigo: "formula-sem-resultado", aba: 2, quantidade: 1 },
    "1 fórmula está sem o resultado salvo. Abra a planilha no programa em que ela foi feita, salve e analise de novo.",
  ],
];

describe("fraseDoAviso: falta uma parte", () => {
  for (const [aviso, frase] of FALTAS_DA_TABELA) {
    for (const [tabela, lugar] of /** @type {const} */ ([
      [VENDAS, "aba Vendas"],
      [CSV, "planilha"],
    ])) {
      const texto = frase.replace("@", lugar);
      it(texto, () => {
        assert.deepEqual(juntar(fraseDoAviso(aviso, tabela)), { texto, falta: true });
      });
    }
  }

  for (const [aviso, texto] of FALTAS_DO_ARQUIVO) {
    it(texto, () => {
      assert.deepEqual(juntar(fraseDoAviso(aviso, null)), { texto, falta: true });
    });
  }
});

describe("fraseDoAviso: nada se perdeu", () => {
  for (const [avisos, tabela] of /** @type {const} */ ([
    [SEM_PERDA_NO_ARQUIVO, null],
    [SEM_PERDA_NA_TABELA, VENDAS],
  ])) {
    for (const [aviso, texto] of avisos) {
      it(`${aviso.codigo}: ${texto}`, () => {
        assert.deepEqual(juntar(fraseDoAviso(aviso, tabela)), { texto, falta: false });
      });
    }
  }
});

describe("fraseDoAviso: o nome da aba", () => {
  /** @type {AvisoDoMotor} */
  const aviso = { codigo: "parte-corrompida", aba: 2 };

  it("fica separado do resto da frase, e já preparado", () => {
    assert.deepEqual(fraseDoAviso(aviso, { ...VENDAS, nome: "Ven\u{202E}das\n2025" }).trechos, [
      "Uma parte da ",
      "aba ",
      { nome: "Vendas 2025" },
      " está danificada e não foi lida.",
    ]);
  });

  for (const [motivo, tabela] of /** @type {[string, Identificacao][]} */ ([
    ["foi omitido", { aba: 2, nome: null, nomeOmitido: "contem-dado" }],
    ["está vazio", { ...VENDAS, nome: "" }],
    ["só tem caracteres que saem dele", { ...VENDAS, nome: "\u{202E}\n" }],
  ])) {
    it(`dá lugar à posição se ${motivo}`, () => {
      assert.equal(
        juntar(fraseDoAviso(aviso, tabela)).texto,
        "Uma parte da aba 2 está danificada e não foi lida.",
      );
    });
  }
});

// ---------------------------------------------------------------------------
// QUEM FALA
// ---------------------------------------------------------------------------

// Sem pegar "uma página da internet", que não é quem fala.
const CITA_A_PAGINA = /\b(a página|o navegador)\b/i;

/**
 * As recusas que citam quem leu, com o comando no lugar da página.
 *
 * @type {Partial<Record<MotivoDeRecusa, string>>}
 */
const RECUSAS_DO_COMANDO = {
  "tipo-desconhecido":
    "Este arquivo não é uma planilha que o comando leia. Ele lê XLSX, XLSM, CSV, TSV e TXT. Se o arquivo abre no Excel ou no LibreOffice, salve como XLSX e analise o arquivo novo.",
  "xls-antigo": `Este é o formato antigo do Excel, que o comando não lê. ${XLSX}`,
  xlsb: `Este é o formato XLSB do Excel, que o comando não lê. ${XLSX}`,
  ods: `Este é o formato ODS, do LibreOffice, que o comando não lê. ${XLSX}`,
  limite:
    "O arquivo passa do tamanho que o comando consegue ler. Divida a planilha em arquivos menores e analise todos juntos.",
  "leitura-interrompida":
    "O sistema não conseguiu ler o arquivo até o fim. Veja se ele foi movido, apagado ou alterado e tente de novo.",
  "falha-interna":
    "O comando teve um erro ao ler este arquivo. Tente de novo. Se o erro continuar, avise pelo código-fonte, sem anexar a planilha.",
};

/**
 * Os avisos que citam quem leu, com o comando no lugar da página, pela frase dela.
 *
 * @type {ReadonlyMap<string, string>}
 */
const AVISOS_DO_COMANDO = new Map([
  [
    "A aba Vendas não foi lida até o fim, porque passa do tamanho que a página consegue ler.",
    "A aba Vendas não foi lida até o fim, porque passa do tamanho que o comando consegue ler.",
  ],
  [
    "O navegador parou de ler a aba Vendas antes do fim. Veja se o arquivo foi movido, apagado ou alterado e tente de novo.",
    "O sistema parou de ler a aba Vendas antes do fim. Veja se o arquivo foi movido, apagado ou alterado e tente de novo.",
  ],
  [
    "A página teve um erro e não leu a aba Vendas até o fim. Tente de novo.",
    "O comando teve um erro e não leu a aba Vendas até o fim. Tente de novo.",
  ],
  [
    "A aba 3 não foi lida, porque passa do tamanho que a página consegue ler.",
    "A aba 3 não foi lida, porque passa do tamanho que o comando consegue ler.",
  ],
  [
    "A aba 3 não foi lida, porque o navegador parou de ler o arquivo antes do fim.",
    "A aba 3 não foi lida, porque o sistema parou de ler o arquivo antes do fim.",
  ],
  [
    "A aba 3 não foi lida, porque a página teve um erro.",
    "A aba 3 não foi lida, porque o comando teve um erro.",
  ],
  [
    "Há mais valores diferentes do que a página consegue guardar.",
    "Há mais valores diferentes do que o comando consegue guardar.",
  ],
]);

describe("o Leitor: quando quem fala é o comando", () => {
  for (const chave of Object.keys(RECUSAS)) {
    const motivo = /** @type {MotivoDeRecusa} */ (chave);

    it(`a recusa não cita a página: ${motivo}`, () => {
      const daPagina = Object.values(fraseDaRecusa(motivo)).join(" ");
      const doComando = Object.values(fraseDaRecusa(motivo, COMANDO)).join(" ");

      assert.doesNotMatch(doComando, CITA_A_PAGINA);
      // Controle: a mesma busca acha a página nas frases que a citam, e só nelas.
      assert.equal(CITA_A_PAGINA.test(daPagina), RECUSAS_DO_COMANDO[motivo] !== undefined);
      assert.equal(doComando, RECUSAS_DO_COMANDO[motivo] ?? daPagina);
    });
  }

  for (const [avisos, tabela] of /** @type {const} */ ([
    [FALTAS_DA_TABELA, VENDAS],
    [FALTAS_DO_ARQUIVO, null],
    [SEM_PERDA_NO_ARQUIVO, null],
    [SEM_PERDA_NA_TABELA, VENDAS],
  ])) {
    for (const [aviso] of avisos) {
      const { texto: daPagina } = juntar(fraseDoAviso(aviso, tabela));

      it(`o aviso não cita a página: ${daPagina}`, () => {
        const { texto: doComando } = juntar(fraseDoAviso(aviso, tabela, COMANDO));

        assert.doesNotMatch(doComando, CITA_A_PAGINA);
        assert.equal(CITA_A_PAGINA.test(daPagina), AVISOS_DO_COMANDO.has(daPagina));
        assert.equal(doComando, AVISOS_DO_COMANDO.get(daPagina) ?? daPagina);
      });
    }
  }

  it("as frases do que faltou recebem quem fala, na aba e no arquivo", () => {
    const item = {
      tabelas: [montarTabela("Vendas", [{ codigo: "falha-interna", aba: 1 }])],
      avisos: [/** @type {const} */ ({ codigo: "limite-de-distintos" })],
    };
    const juntarTodas = (/** @type {FraseDoAviso[]} */ frases) =>
      frases.map((frase) => juntar(frase).texto);

    assert.deepEqual(juntarTodas(frasesDoQueFaltou(item, COMANDO)), [
      "O comando teve um erro e não leu a aba Vendas até o fim. Tente de novo.",
      "Há mais valores diferentes do que o comando consegue guardar.",
    ]);
  });
});

// ---------------------------------------------------------------------------
// OS AVISOS DE UM ARQUIVO
// ---------------------------------------------------------------------------

/**
 * Monta o resultado de uma aba com uma coluna só.
 *
 * @param {string | null} nome O nome da aba; `null` para a tabela de um CSV.
 * @param {TabelaAnalisada["avisos"]} [avisos=[]] Os avisos dela.
 * @param {"contem-dado" | "cabecalho-incerto" | null} [nomeOmitido=null] O da coluna.
 * @returns {TabelaAnalisada} A tabela.
 */
const montarTabela = (nome, avisos = [], nomeOmitido = null) => ({
  aba: 1,
  nome,
  nomeOmitido: null,
  oculta: false,
  cabecalho: "achado",
  completa: true,
  totalDeLinhas: 1,
  colunas: [
    {
      posicao: 1,
      nome: null,
      nomeOmitido,
      oculta: false,
      preenchidas: 1,
      achados: [],
      coincidencias: 0,
    },
  ],
  foraDosDados: [],
  avisos,
});

const DANIFICADA = /** @type {const} */ ({ codigo: "parte-corrompida", aba: 1 });
const TORTAS = /** @type {const} */ ({ codigo: "linhas-tortas", aba: 1, quantidade: 8 });
const GRAFICO = /** @type {const} */ ({ codigo: "aba-nao-lida", aba: 3, motivo: "grafico" });
const ILEGIVEL = /** @type {const} */ ({
  codigo: "aba-nao-lida",
  aba: 4,
  motivo: "parte-corrompida",
});

describe("frasesSemPerda", () => {
  const DAS_TORTAS =
    "8 linhas têm mais ou menos colunas do que o cabeçalho. Nelas, um dado pode aparecer na coluna ao lado.";

  it("deixa de fora o que faltou ler", () => {
    const avisos = [DANIFICADA, TORTAS];
    assert.deepEqual(frasesSemPerda(avisos, montarTabela("Vendas", avisos)).map(juntar), [
      { texto: DAS_TORTAS, falta: false },
    ]);
    assert.deepEqual(frasesSemPerda([ILEGIVEL, GRAFICO], null).map(juntar), [
      { texto: "A aba 3 é só um gráfico e não tem células para ler.", falta: false },
    ]);
  });

  it("começa pelo cabeçalho incerto, uma vez por aba", () => {
    const tabela = montarTabela("Vendas", [TORTAS], "cabecalho-incerto");
    tabela.colunas.push(...tabela.colunas);
    assert.deepEqual(
      frasesSemPerda(tabela.avisos, tabela).map((frase) => juntar(frase).texto),
      [
        "Não dá para saber se a primeira linha é um cabeçalho. Os nomes das colunas foram omitidos, porque podem ser os dados de alguém.",
        DAS_TORTAS,
      ],
    );
  });

  it("não o confunde com o nome que tem um dado", () => {
    assert.deepEqual(frasesSemPerda([], montarTabela("Vendas", [], "contem-dado")), []);
  });
});

describe("o que faltou ler", () => {
  it("junta o das abas e o do arquivo, sem os avisos em que nada se perdeu", () => {
    const item = {
      tabelas: [montarTabela("Vendas", [TORTAS, DANIFICADA]), montarTabela("Metas")],
      avisos: [GRAFICO, ILEGIVEL],
    };
    assert.deepEqual(
      frasesDoQueFaltou(item).map((frase) => juntar(frase).texto),
      [
        "Uma parte da aba Vendas está danificada e não foi lida.",
        "A aba 4 não foi lida, porque está danificada.",
      ],
    );
  });

  it("no título, só o CSV é chamado de planilha", () => {
    const doArquivo = "Faltou ler uma parte do arquivo";
    assert.equal(tituloDaFalta({ tabelas: [montarTabela("Vendas")] }), doArquivo);
    assert.equal(tituloDaFalta({ tabelas: [] }), doArquivo);
    assert.equal(
      tituloDaFalta({ tabelas: [montarTabela(null)] }),
      "Faltou ler uma parte da planilha",
    );
  });

  const GENTE = "Por isso, pode haver mais gente.";
  const DADOS = "Pode haver dados nela.";
  const COPIA = "Abra o arquivo no Excel ou no LibreOffice, salve uma cópia e analise a cópia.";
  const LIMITE = /** @type {const} */ ({ codigo: "limite", aba: 1, limite: "colunas" });

  for (const [caso, base, achou, daTabela, doArquivo, frase] of /**
   * @type {[string, Base | null, boolean, TabelaAnalisada["avisos"], AvisoDoMotor[],
   *   string | null][]}
   */ ([
    ["com um total, fala das pessoas", "cpf", true, [LIMITE], [], GENTE],
    ["sem nenhum achado, fala dos dados", null, false, [LIMITE], [], DADOS],
    ["com achados e sem total, não promete nada", null, true, [LIMITE], [], null],
    [
      "com uma parte danificada, diz o que fazer",
      "cpf",
      true,
      [DANIFICADA],
      [],
      `${GENTE} ${COPIA}`,
    ],
    ["com uma aba danificada, também", null, false, [], [ILEGIVEL], `${DADOS} ${COPIA}`],
    ["e mesmo sem total", null, true, [], [ILEGIVEL], COPIA],
  ])) {
    it(caso, () => {
      const pessoas = {
        base,
        total: base === null ? null : { total: 2, parcial: true },
        linhasForaDaBase: 0,
      };
      const tabelas = [montarTabela("Vendas", daTabela)];
      const avisos = /** @type {typeof ILEGIVEL[]} */ (doArquivo);
      assert.equal(fraseDoEfeitoDaFalta({ tabelas, avisos, pessoas }, achou, false), frase);
      // Abaixo do total de vários, só o "pode haver mais gente" sai.
      const entreOutros = frase?.replace(GENTE, "").trim() || null;
      assert.equal(fraseDoEfeitoDaFalta({ tabelas, avisos, pessoas }, achou, true), entreOutros);
    });
  }
});

// ---------------------------------------------------------------------------
// VÁRIOS ARQUIVOS
// ---------------------------------------------------------------------------

/**
 * Monta o resultado de um arquivo de uma aba.
 *
 * @param {Tipo[]} tipos Os tipos achados nela, todos numa coluna só.
 * @param {Partial<ItemPlanilha["pessoas"]>} [pessoas] A conta, se há uma.
 * @param {TabelaAnalisada["avisos"]} [avisos] Os da aba.
 * @returns {ItemPlanilha} O item.
 */
const montarItem = (tipos, pessoas = {}, avisos = []) => {
  const tabela = montarTabela("Vendas", avisos);
  const achados = tipos.map((tipo) => ({
    tipo,
    veredito: /** @type {const} */ ("coluna"),
    celulas: 1,
    emTexto: 0,
    recuperados: 0,
    distintos: null,
    linhas: [],
  }));
  const nenhum = { total: 0, parcial: false };
  return {
    tipo: "planilha",
    arquivo: 1,
    procurados: [],
    tabelas: [{ ...tabela, colunas: tabela.colunas.map((coluna) => ({ ...coluna, achados })) }],
    distintos: { cpf: nenhum, cnpj: nenhum, email: nenhum, telefone: nenhum },
    pessoas: { base: null, total: null, linhasForaDaBase: 0, ...pessoas },
    avisos: [],
  };
};

describe("fraseDaLeitura", () => {
  it("diz a posição só com mais de um arquivo", () => {
    assert.deepEqual(fraseDaLeitura(["a.csv"], 0), ["Lendo ", { nome: "a.csv" }]);
    const nomes = ["a.csv", "b.csv", "c.csv"];
    assert.deepEqual(fraseDaLeitura(nomes, 0), ["Lendo ", { nome: "a.csv" }, ", 1 de 3"]);
    assert.deepEqual(fraseDaLeitura(nomes, 1), ["Lendo ", { nome: "b.csv" }, ", 2 de 3"]);
  });

  it("depois do último, continua nele", () => {
    assert.deepEqual(fraseDaLeitura(["a.csv", "b.csv"], 2), [
      "Lendo ",
      { nome: "b.csv" },
      ", 2 de 2",
    ]);
  });
});

describe("fraseDoArquivo", () => {
  const total = { total: 81, parcial: false };
  for (const [item, frase] of /** @type {[ItemPlanilha, string][]} */ ([
    [
      montarItem(["email"], { base: "email", total }),
      "81 pessoas, contadas pelos e-mails diferentes.",
    ],
    [
      montarItem(["cpf"], { base: "cpf", total: { total: 1, parcial: true }, linhasForaDaBase: 2 }),
      "Pelo menos 1 pessoa, contada pelos CPFs diferentes. Outras 2 linhas têm dado pessoal, mas nenhum CPF. Pode haver mais gente nelas.",
    ],
    [
      montarItem(["cnpj"]),
      "Não há como contar as pessoas. Só foram encontrados CNPJs, que identificam empresas.",
    ],
    [montarItem([]), "Nenhum dos dados procurados foi encontrado."],
    [montarItem([], {}, [TORTAS]), "Nenhum dos dados procurados foi encontrado."],
    [montarItem([], {}, [DANIFICADA]), "Nenhum dos dados procurados foi encontrado na parte lida."],
  ])) {
    it(`diz "${frase}"`, () => {
      assert.equal(fraseDoArquivo(item), frase);
    });
  }
});

describe("fraseDoConjunto", () => {
  const LIDO = montarItem(["cpf"]);
  const CORTADO = montarItem(["cpf"], {}, [DANIFICADA]);
  /** @type {ItemDeArquivo} */
  const RECUSADO = { tipo: "recusa", arquivo: 1, motivo: "vazio" };
  const REPETIDOS = "Quem aparece em mais de um arquivo conta uma vez.";

  for (const [
    caso,
    itens,
    temTotal,
    frase,
  ] of /** @type {[string, ItemDeArquivo[], boolean, string][]} */ ([
    ["todos lidos", [LIDO, LIDO], true, REPETIDOS],
    ["todos lidos, sem um total", [LIDO, LIDO], false, ""],
    [
      "um recusado",
      [LIDO, RECUSADO],
      true,
      `${REPETIDOS} 2.csv não foi lido e não entra na conta.`,
    ],
    [
      "três recusados",
      [RECUSADO, LIDO, RECUSADO, RECUSADO],
      true,
      `${REPETIDOS} 1.csv, 3.csv e 4.csv não foram lidos e não entram na conta.`,
    ],
    ["um recusado, sem um total", [RECUSADO, LIDO], false, "1.csv não foi lido."],
    [
      "um lido em parte",
      [CORTADO, LIDO],
      true,
      `${REPETIDOS} Faltou ler uma parte de 1.csv. O motivo está abaixo, no resultado dele.`,
    ],
    [
      "dois lidos em parte e um recusado, sem um total",
      [CORTADO, RECUSADO, CORTADO],
      false,
      "2.csv não foi lido. Faltou ler uma parte de 1.csv e 3.csv. O motivo está abaixo, no resultado deles.",
    ],
    [
      "dez recusados, que ainda cabem na frase",
      [LIDO, ...Array.from({ length: 10 }, () => RECUSADO)],
      false,
      "2.csv, 3.csv, 4.csv, 5.csv, 6.csv, 7.csv, 8.csv, 9.csv, 10.csv e 11.csv não foram lidos.",
    ],
    [
      "onze recusados, que não cabem",
      [LIDO, ...Array.from({ length: 11 }, () => RECUSADO)],
      false,
      "11 arquivos não foram lidos.",
    ],
  ])) {
    it(`explica: ${caso}`, () => {
      const nomes = itens.map((_, i) => `${i + 1}.csv`);
      const trechos = fraseDoConjunto(nomes, itens, temTotal);
      assert.equal(juntar({ trechos, falta: false }).texto, frase);
    });
  }

  it("deixa os nomes separados do resto, para a tela isolar a direção deles", () => {
    assert.deepEqual(fraseDoConjunto(["a.csv", "b.csv"], [LIDO, RECUSADO], false), [
      { nome: "b.csv" },
      " não foi lido.",
    ]);
  });
});

// ---------------------------------------------------------------------------
// OS CÓDIGOS DO MOTOR
// ---------------------------------------------------------------------------

/** @type {Record<AvisoDoMotor["codigo"], true>} */
const CODIGOS_DE_AVISO = {
  limite: true,
  "parte-corrompida": true,
  "leitura-interrompida": true,
  "falha-interna": true,
  "texto-ausente": true,
  "celula-cortada": true,
  "limite-de-distintos": true,
  "aba-nao-lida": true,
  "conteudo-nao-lido": true,
  "copia-de-dados": true,
  "nome-contradito": true,
  "linhas-tortas": true,
  "aspa-sem-par": true,
  "aspas-ignoradas": true,
  "caracteres-ilegiveis": true,
  "formula-sem-resultado": true,
};

describe("os códigos do motor", () => {
  const avisos = [
    FALTAS_DA_TABELA,
    FALTAS_DO_ARQUIVO,
    SEM_PERDA_NO_ARQUIVO,
    SEM_PERDA_NA_TABELA,
  ].flatMap((casos) => casos.map(([aviso]) => aviso));

  it("todos os de aviso têm um caso neste arquivo", () => {
    assert.deepEqual(
      new Set(avisos.map(({ codigo }) => codigo)),
      new Set(Object.keys(CODIGOS_DE_AVISO)),
    );
  });

  it("nenhum sai numa frase", () => {
    // Só os com hífen: "vazio" e "limite" também são palavras, e uma frase pode usá-las.
    const codigos = [
      ...Object.keys(CODIGOS_DE_AVISO),
      ...Object.keys(RECUSAS),
      "cpf-mascarado",
      "caixas-de-texto",
      "tabela-dinamica",
      "outra-planilha",
    ].filter((codigo) => codigo.includes("-"));
    const temCodigo = (/** @type {string} */ frase) =>
      codigos.some((codigo) => frase.includes(codigo));

    const frases = [
      ...avisos.map((aviso) => juntar(fraseDoAviso(aviso, VENDAS)).texto),
      ...Object.keys(RECUSAS).flatMap((motivo) =>
        Object.values(fraseDaRecusa(/** @type {MotivoDeRecusa} */ (motivo))),
      ),
    ];
    assert.ok(temCodigo("A leitura parou: falha-interna."), "a busca não acha um código");
    assert.deepEqual(frases.filter(temCodigo), []);
  });
});
