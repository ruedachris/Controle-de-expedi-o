/**
 * Controle Financeiro - Ponto de entrada do Web App.
 *
 * Publicação recomendada:
 *   Executar como: Eu (proprietário do script)
 *   Quem pode acessar: Qualquer pessoa
 *
 * A autenticação é feita pelo próprio aplicativo (e-mail + senha),
 * portanto a planilha de dados permanece privada na conta do proprietário
 * e cada usuário enxerga somente os próprios dados.
 */

var APP_NOME = 'Controle Financeiro';
var APP_VERSAO = '1.0.0';

/**
 * Serve a página principal do aplicativo.
 */
function doGet() {
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle(APP_NOME)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * Inclui um arquivo HTML dentro de outro (CSS/JS).
 * Uso no template: <?!= include('CSS'); ?>
 */
function include(nomeArquivo) {
  return HtmlService.createHtmlOutputFromFile(nomeArquivo).getContent();
}

/**
 * Informações básicas do aplicativo (usado na tela de login).
 */
function api_infoApp() {
  return {
    nome: APP_NOME,
    versao: APP_VERSAO,
    precisaSetup: contarUsuarios_() === 0
  };
}
