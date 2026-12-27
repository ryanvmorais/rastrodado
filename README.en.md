# <img align="absmiddle" alt="Rastrodado logo: three spreadsheet columns, with the middle one highlighted" src="public/favicon.svg" width="30"> Rastrodado

**English** · [Português (Brasil)](README.md)

![JavaScript](https://img.shields.io/badge/JavaScript-ES2022-F7DF1E?logo=javascript&logoColor=black)
[![CI](https://img.shields.io/github/actions/workflow/status/ryanvmorais/rastrodado/ci.yml?label=CI&logo=githubactions&logoColor=white)](https://github.com/ryanvmorais/rastrodado/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/rastrodado?logo=npm&logoColor=white)](https://www.npmjs.com/package/rastrodado)
[![Release](https://img.shields.io/github/v/release/ryanvmorais/rastrodado?logo=github&logoColor=white)](https://github.com/ryanvmorais/rastrodado/releases)
![license](https://img.shields.io/badge/license-Apache%202.0-blue?logo=apache&logoColor=white)

**Rastrodado is a page that finds Brazilian personal data in Excel and CSV spreadsheets: you drop the file and see which columns hold CPFs, CNPJs, email addresses and phone numbers, and how many people they belong to, without the spreadsheet leaving your computer.**

**Use it now:** [rastrodado.ryanmorais.com.br](https://rastrodado.ryanmorais.com.br/). There is nothing to install and no account to create. The page itself is in Portuguese. If you would rather run it from your own computer, see [From a clone](#from-a-clone).

**In the terminal:** `npx rastrodado planilhas/` analyzes a whole folder with the same engine. The command also stops a spreadsheet with this data before it is committed and searches the Git history. See [On the command line](#on-the-command-line).

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/imagens/rastrodado-dados-pessoais-e-apoio-anpd-parada.png">
  <img alt="Four steps in Rastrodado, whose interface is in Portuguese: the sample spreadsheet button; the result, with 391 people (391 pessoas) counted by their different CPFs, the question about an incident with the file and the start of the table of columns with data; the CPFs in the middle of the notes, the hidden column and the hidden sheet; and the copied summary" src="docs/imagens/rastrodado-dados-pessoais-e-apoio-anpd-demo.gif">
</picture>

_An analysis from start to finish on the real page, with the sample spreadsheet it offers. The data is fictitious._

<details>
<summary>See the full result page</summary>

![The full result page of the sample spreadsheet, in Portuguese: 391 people, counted by their different CPFs, and another 59 rows with personal data but no CPF; the closed list "Houve um incidente com este arquivo?" (was there an incident with this file?), about the ANPD form; the Clientes sheet, with whole columns of CPFs, email addresses and phone numbers, three CPFs in the middle of the notes and a hidden column of masked CPFs; and the hidden Fornecedores sheet, with CNPJs, phone numbers and two CPFs in the company names](docs/imagens/rastrodado-dados-pessoais-e-apoio-anpd-pagina-inteira.png)

</details>

A spreadsheet of customers, students or suppliers passes through many hands. When someone asks what was in it, the answer usually comes from reading it by eye, column by column: the CPF (the Brazilian individual taxpayer number) written in the middle of the notes goes unnoticed, the hidden sheet goes along, and nobody can say how many people the data belonged to. Sending the file to a service that does the counting exposes the same data all over again.

It is made for people who look after these spreadsheets and for the data protection officer (DPO) who needs to know what was in a file, before sending it or after sending it to the wrong person. Using it takes no technical knowledge.

> **Status:** the page is live, the command is on npm in a stable version, and everything under "What it does" is tested. The page has no version number: `main` is its current version, published with every change. The command follows [Semantic Versioning](docs/estabilidade.md), and the [changelog](CHANGELOG.md) lists what changed in each version (both in Portuguese). Progress is tracked in the [specs roadmap](specs/README.md#roadmap) (in Portuguese).

## What it does

How many people does the data in this spreadsheet belong to, and where is it? The result answers in this order:

- **The total number of people.** These are the different CPFs in the whole file: anyone who shows up again in another row, column or sheet counts once. With no CPF at all, the different email addresses are counted and, with no email address either, the phone numbers. The result says which one was used and how many rows with personal data were left out of the count.
- **The columns with data.** Each one comes with its letter, its name, the type of data, how many values were found and what to do. The content decides: a "Documento" column full of CPFs is a CPF column.
- **What goes unnoticed.** A CPF in the middle of a text is reported with its row number. Hidden rows, columns and sheets are read too, and hidden columns and sheets are marked as such.
- **What was not read.** A rejected file comes with the reason and how to fix it. If part of it could not be read, the total becomes "at least".
- **Several files together.** Each one gets its own result, and the total for the whole set counts anyone who appears in more than one file once.
- **A summary to take away.** "Copiar resumo" (copy summary) puts the result on the clipboard as text, without any value from the spreadsheet, for an email, a report or a ticket.
- **Support after an incident.** If the spreadsheet leaked or went to the wrong person, the result shows what it answers in the incident report form of the ANPD, the Brazilian data protection authority, in the form's own words: the options to tick, the description of the data and the total number of data subjects. Next to it, it lists the questions about the data that are left for you. "Copiar texto de apoio" (copy support text) puts both parts on the clipboard as text, also without any value from the spreadsheet.

What it looks for:

| Data         | What it recognizes                                                                                                                                                                 | Counts as a person                                    |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| CPF          | With or without punctuation, without its leading zeros, which the spreadsheet drops when it stores the number, and partly hidden, such as `***.258.369-**`                         | Yes, except the partly hidden ones                    |
| CNPJ         | The Brazilian company number, with or without punctuation, without its leading zeros and in the new format, with letters                                                           | No: it identifies a company                           |
| Email        | In a column of its own or in the middle of a text                                                                                                                                  | Only if there is no complete CPF                      |
| Phone number | Brazilian landline or mobile, with the area code. Without it, only in a column whose name also says it is a phone; in the middle of a text, only when punctuated as a phone number | Only if there is no complete CPF and no email address |

CPFs and CNPJs go through the check-digit calculation. It does not prove that the document exists, only that it is not a random sequence. The few codes that pass it by chance are counted separately, as coincidences.

### What you can rely on

- **The spreadsheet and the result never leave the computer.** The page's security policy (CSP) tells the browser to refuse any connection, form submission and file from another address, including in the part that reads the spreadsheet. To check it yourself, open the page, turn off the internet and analyze a file: it works the same way.
- **Nothing is stored.** The page uses neither cookies nor browser storage. Close the tab and the result is gone.
- **No value appears in the result.** It has positions and counts. The name of a column or sheet that contains any of this data is replaced by its position.
- **The file in the repository is the one that runs.** It is JavaScript modules with no libraries and no build step, which anyone can read. Every deploy compares what is live with the repository, and you can [repeat the comparison](#from-a-clone).
- **No real spreadsheet in the repository.** A test rejects any spreadsheet outside `test/planilhas/` and any valid CPF or CNPJ that is not one of the project's [fictitious numbers](test/ajudas/ficticios.js).

**What the hosting receives:** at the public address, [rastrodado.ryanmorais.com.br](https://rastrodado.ryanmorais.com.br/), the page is delivered by Cloudflare. As with any site, it receives the request for each file of the page, with the IP address of whoever opens it. If one of those requests fails on the network or comes back with an error, the browser may report it to Cloudflare, with the requested address and the type of failure. None of this carries the spreadsheet, its name or the result.

Each guarantee has a test or a lint rule, run in CI on every change. The CSP does not stop a page from taking the browser to another address, and an address can carry data. That is why the linter also rejects this kind of navigation in the code, and the links that lead out are fixed in the HTML. The linter sees direct use, not disguised use; the tests in Chromium, Firefox and WebKit, the engine behind Safari, check that once open the page requests nothing and stays where it is.

## Quick start

1. **Open the page:** [rastrodado.ryanmorais.com.br](https://rastrodado.ryanmorais.com.br/).
2. **Drop the spreadsheet** anywhere on the page or use "Escolher planilhas" (choose spreadsheets). It can be more than one: XLSX, XLSM, CSV, TSV or TXT with separated columns. If you do not have one at hand, use "Ver com uma planilha de exemplo" (see it with a sample spreadsheet).
3. **Read the result:** first the total number of people, then each sheet, with the columns that have data. The rows it lists are the ones you should review.
4. **Copy the summary** or analyze other files.

The page works in Chrome 123, Firefox 120 and Safari 17.5 or newer, and follows the system's light or dark theme.

### From a clone

With [Node](https://nodejs.org/en/download) 26 or newer and Git, the same page runs on your computer, with nothing else to install:

```bash
# Download the repository
git clone https://github.com/ryanvmorais/rastrodado.git
cd rastrodado

# Open the page at http://127.0.0.1:8000, on this computer only
node scripts/servir.mjs
```

If port 8000 is in use, choose another one, as in `node scripts/servir.mjs 8001`. To stop the server, press Ctrl+C in the terminal.

The clone also lets you check that the live page is the one in the repository:

```bash
# Compare each file at the public address with the one in the clone (uses the network)
node scripts/conferir-hospedagem.mjs
```

Update the clone first. Right after a change to `main`, the two differ until its deploy finishes.

### On the command line

If you use the terminal, the same engine analyzes a whole folder or stops a spreadsheet before it is committed. With Node 24 or newer, `npx` downloads the command from npm and runs it. The options and the output are in Portuguese:

```bash
# Analyze a folder and its subfolders
npx rastrodado planilhas/

# Leave a folder out and get the result as JSON
npx rastrodado planilhas/ --ignorar "modelos/" --json

# Analyze the spreadsheets in the commits of this Git repository, including deleted ones
npx rastrodado --historico .
```

Only `npx` uses the network, to download the command; the analysis does not. To call `rastrodado` directly, install it with `npm install --global rastrodado`. In a folder, TXT files are only counted: give each one by name to have it read.

The result uses the same sentences as the page, with the total number of people in the whole set and no value from the spreadsheets. In this one, two people, counted by their different CPFs, are in one of the two spreadsheets:

```text
planilhas/clientes.csv
- 2 pessoas, contadas pelos CPFs diferentes.
- coluna B (CPF): 2 de CPF. Na coluna inteira.
- coluna C (Contato): 2 de E-mail. Na coluna inteira.

2 pessoas, contadas pelos CPFs diferentes.
Quem aparece em mais de um arquivo conta uma vez.

2 planilhas: 1 com algum dos dados procurados, 1 sem nenhum deles.
Procurados: CPF, CNPJ, e-mail e telefone.
Nomes, endereços, datas de nascimento e outros dados não são procurados.
```

| Option               | What it does                                                          |
| -------------------- | --------------------------------------------------------------------- |
| `--ignorar <padrão>` | Does not read whatever matches the pattern                            |
| `--tipos <tipos>`    | Only findings of these types lead to exit code `1`                    |
| `--json`             | Writes the result as JSON                                             |
| `--historico`        | Analyzes the commits of a Git repository, not the files in the folder |
| `--ajuda`, `--help`  | Shows every option, with examples                                     |

| Exit code | When                                                               |
| --------- | ------------------------------------------------------------------ |
| `0`       | Everything was read, and nothing it looks for was found            |
| `1`       | Everything was read, and there is at least one finding             |
| `2`       | Something was not fully read, or the command was misused or failed |
| `130`     | The analysis was interrupted with Ctrl+C                           |

Only the cells are read: a comment or an image produces a warning and does not change the code. With `--tipos`, findings of the other types do not change it either.

To stop a spreadsheet with personal data from being committed, use [pre-commit](https://pre-commit.com/) with this `.pre-commit-config.yaml`:

```yaml
repos:
  - repo: https://github.com/ryanvmorais/rastrodado
    # The Rastrodado version; `pre-commit autoupdate` replaces it with the latest one
    rev: v1.0.0
    hooks:
      - id: rastrodado
```

Deleting a spreadsheet from a repository does not remove it from the commits it was in. `--historico`, which also needs Git 2.39 or newer, analyzes each version of it and tells you which commit it came in with. An incomplete clone, such as the shallow one many CIs make, ends with `2`. The command only reads: it does not remove anything from the history, and the documentation explains [what to do about a finding](docs/linha-de-comando.md#o-que-fazer-com-um-achado) (in Portuguese).

The command is not made for code or logs, and does not include the ANPD support text, which stays on the page. The patterns, hand-written hooks, what the history covers and the JSON format are described in [docs/linha-de-comando.md](docs/linha-de-comando.md) (in Portuguese).

## Rastrodado and other tools

|                        | Rastrodado                                                    | [lgpd-lint](https://github.com/LuisHSalvadori/lgpd-lint)                       | [anonimizador-lgpd](https://github.com/pauloftcamargo/anonimizador-lgpd)      |
| ---------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| How you use it         | A page in the browser; terminal, through npm, and pre-commit  | Terminal, pre-commit and GitHub Action                                         | A page in the browser                                                         |
| Made for               | Spreadsheets                                                  | Code, logs and data files                                                      | Documents (PDF, DOCX, text) and CSV                                           |
| Spreadsheets           | XLSX, XLSM, CSV, TSV and TXT                                  | CSV, up to 10 MB per file                                                      | Light to moderate CSV, in UTF-8                                               |
| What it answers        | Which columns have data and how many people it belongs to     | Each occurrence, with the file and the line                                    | The count per category, in a report                                           |
| Data it looks for      | CPF, CNPJ, email and phone number                             | These plus CNH, PIS, payment cards, Pix, tokens and private keys, among others | CPF, email, phone number, RG, CNH, voter registration and names, among others |
| Removes or hides data  | No                                                            | Yes, in CSV, JSON, SQL and logs                                                | Yes: it redacts, masks, removes or replaces it with a code                    |
| Where the file is read | On your computer, with no network request during the analysis | On your computer, offline                                                      | In your browser; the page loads libraries from other sites                    |

_Comparison checked against each tool's documentation and code in December 2026._

Use Rastrodado to find out what is in a spreadsheet and how many people it belongs to, without writing code, or to stop a spreadsheet with this data before it is committed. To stop personal data in code or in a log, use lgpd-lint. To redact a document or replace the values in a CSV, use anonimizador-lgpd.

## Scope and limitations

Rastrodado points out where four types of data are. For each limit, here is what to use instead.

- **It looks only for CPFs, CNPJs, email addresses and phone numbers.** Names, addresses, dates of birth, RG, payment cards, health data and others are not looked for: a spreadsheet where nothing was found may still have personal data. _Instead:_ read the names of the columns where nothing was found, which the result lists, and review the ones that may have this data.
- **It does not change the spreadsheet.** It does not delete, mask or make a copy. _Instead:_ delete the columns in your spreadsheet program and analyze it again, or use a tool that replaces the values.
- **Only cells are read.** Comments, text boxes, images and charts raise a warning, with the sheet. _Instead:_ open the sheet it names and look at these items.
- **It does not open old XLS, XLSB, ODS or password-protected files.** _Instead:_ open the file in your spreadsheet program and save a copy as XLSX, without a password.
- **Huge spreadsheets have a limit.** One with 1 million rows and 7 columns takes about 30 seconds on a laptop with 8 GB of memory. Whatever goes over the reader's limits is read up to that point and marked as incomplete. _Instead:_ split the spreadsheet and analyze the parts together.
- **The total is a count, not a legal opinion.** Someone with two email addresses counts twice if the count is by email, and the page does not say what the law requires. _Instead:_ take the summary to your data protection officer.
- **The support text is neither the report to the ANPD nor legal advice.** It covers part of the form and is only valid if the files you analyzed are the ones the incident affected. Sensitive data, children and teenagers, categories of data subjects, dates, cause, risks and measures are left for you, and it does not say whether you must report or by when. _Instead:_ answer what is missing with your data protection officer and check the rules on the [ANPD page](https://www.gov.br/anpd/pt-br/canais_atendimento/agente-de-tratamento/comunicado-de-incidente-de-seguranca-cis/comunicacao-de-incidentes-de-seguranca) (in Portuguese).

## Development

Requirements: Node 26 or newer and pnpm 12.

```bash
# Install the development tools (also turns on the clone's pre-commit hook)
pnpm install

# Open the page at http://127.0.0.1:8000, on this computer only
pnpm servir
```

The quality gate is the same in the hook and in CI:

```bash
# Check the formatting
pnpm format:check

# Lint, with the privacy guards
pnpm lint

# Type-check the JSDoc
pnpm typecheck

# Tests
pnpm test
```

The tests in the three browsers run separately, in CI too:

```bash
# Download the browsers, the first time
pnpm exec playwright install chromium firefox webkit

# Use the page from end to end in each one
pnpm test:navegadores
```

To fix the formatting, run `pnpm format`.

The engine that reads and analyzes, in [public/js/motor/](public/js/motor/), does not depend on the page: it runs the same way in the browser and in Node, starting from [analisar-planilhas.js](public/js/motor/analise/analisar-planilhas.js). The command line, in [cli/](cli/), uses it unchanged.

Found a bug? Open an issue. If it depends on a spreadsheet, make a small, invented one that reproduces it, and **never attach the real spreadsheet**: the issue is public.

The code, the commits and the technical documentation are in Portuguese; this file is the English version of [README.md](README.md). Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md), which also explains how to turn the hook off. The stack is described in [docs/stack.md](docs/stack.md), the specs are in [specs/](specs/README.md), and the guide for Claude Code users is [CLAUDE.md](CLAUDE.md). To report a vulnerability, see [SECURITY.md](SECURITY.md), never a public issue.

## License

[Apache-2.0](LICENSE).
