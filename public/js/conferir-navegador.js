/**
 * @file Diz se o navegador tem o que a página precisa e, se tem, mostra o começo dela.
 *
 * O HTML traz o começo e a mensagem de que a página não funciona ali, e o `site.css` mostra a
 * mensagem enquanto o `<html>` não tem a classe `serve`. Assim, ela aparece também com o JavaScript
 * desligado, sem outra regra (RF-16).
 *
 * É um script comum, de sintaxe antiga, porque quem precisa da resposta é o navegador que não
 * entende um módulo. Fica no `<head>`, sem `defer`: a escolha vem antes do primeiro desenho.
 */

// @ts-check

(function () {
  // As cores da página inteira. É o recurso mais novo dos três: quem o tem já cria um worker de
  // módulo, que não dá para conferir sem criar um.
  var temAsCores =
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("color", "light-dark(#000, #fff)");
  // Onde a planilha é lida, e o que descompacta o XLSX. O `Worker` vai como texto porque o lint só
  // deixa o `leitura.js` usá-lo.
  var temOWorker = "Worker" in window;
  var temADescompactacao = typeof DecompressionStream === "function";

  if (temAsCores && temOWorker && temADescompactacao) {
    document.documentElement.classList.add("serve");
  }
})();
