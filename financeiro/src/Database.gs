/**
 * Camada de acesso a dados.
 *
 * O banco de dados é uma planilha Google criada automaticamente na primeira
 * execução. O ID fica salvo nas Propriedades do Script, e a planilha pertence
 * ao proprietário do script — os usuários finais nunca a acessam diretamente.
 */

var NOME_PLANILHA_DB = 'Controle Financeiro - Banco de Dados';

var ABAS = {
  USUARIOS: {
    nome: 'Usuarios',
    cabecalho: ['Email', 'Nome', 'SenhaHash', 'Salt', 'Perfil', 'Status', 'CriadoEm']
  },
  CATEGORIAS: {
    nome: 'Categorias',
    cabecalho: ['ID', 'Email', 'Nome', 'Tipo', 'Cor', 'Ativa']
  },
  TRANSACOES: {
    nome: 'Transacoes',
    cabecalho: ['ID', 'Email', 'Data', 'Tipo', 'CategoriaID', 'Descricao', 'Valor', 'FormaPagamento', 'Status', 'CriadoEm', 'AtualizadoEm']
  }
};

/**
 * Retorna a planilha do banco de dados, criando-a se necessário.
 */
function getPlanilha_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('SPREADSHEET_ID');
  if (id) {
    try {
      return SpreadsheetApp.openById(id);
    } catch (e) {
      // Planilha foi excluída; cria outra abaixo.
    }
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    id = props.getProperty('SPREADSHEET_ID');
    if (id) {
      try { return SpreadsheetApp.openById(id); } catch (e) {}
    }
    var ss = SpreadsheetApp.create(NOME_PLANILHA_DB);
    props.setProperty('SPREADSHEET_ID', ss.getId());
    return ss;
  } finally {
    lock.releaseLock();
  }
}

/**
 * Retorna uma aba pelo identificador em ABAS, criando-a com cabeçalho se necessário.
 */
function getAba_(chave) {
  var cfg = ABAS[chave];
  if (!cfg) throw new Error('Aba desconhecida: ' + chave);
  var ss = getPlanilha_();
  var aba = ss.getSheetByName(cfg.nome);
  if (!aba) {
    aba = ss.insertSheet(cfg.nome);
    aba.getRange(1, 1, 1, cfg.cabecalho.length).setValues([cfg.cabecalho]).setFontWeight('bold');
    aba.setFrozenRows(1);
  }
  return aba;
}

/**
 * Lê todos os registros de uma aba como objetos.
 * Cada objeto recebe a propriedade interna _linha (número da linha na planilha).
 */
function lerRegistros_(chave) {
  var aba = getAba_(chave);
  var cabecalho = ABAS[chave].cabecalho;
  var ultimaLinha = aba.getLastRow();
  if (ultimaLinha < 2) return [];
  var valores = aba.getRange(2, 1, ultimaLinha - 1, cabecalho.length).getValues();
  var registros = [];
  for (var i = 0; i < valores.length; i++) {
    if (valores[i].join('') === '') continue; // ignora linhas vazias
    var obj = { _linha: i + 2 };
    for (var c = 0; c < cabecalho.length; c++) {
      obj[cabecalho[c]] = valores[i][c];
    }
    registros.push(obj);
  }
  return registros;
}

/**
 * Insere um registro (objeto com chaves iguais ao cabeçalho).
 */
function inserirRegistro_(chave, obj) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var aba = getAba_(chave);
    var cabecalho = ABAS[chave].cabecalho;
    var linha = cabecalho.map(function (col) {
      return obj[col] !== undefined && obj[col] !== null ? obj[col] : '';
    });
    aba.appendRow(linha);
  } finally {
    lock.releaseLock();
  }
}

/**
 * Atualiza uma linha existente com os valores do objeto.
 */
function atualizarRegistro_(chave, numeroLinha, obj) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var aba = getAba_(chave);
    var cabecalho = ABAS[chave].cabecalho;
    var linha = cabecalho.map(function (col) {
      return obj[col] !== undefined && obj[col] !== null ? obj[col] : '';
    });
    aba.getRange(numeroLinha, 1, 1, cabecalho.length).setValues([linha]);
  } finally {
    lock.releaseLock();
  }
}

/**
 * Exclui uma linha da aba.
 */
function excluirLinha_(chave, numeroLinha) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    getAba_(chave).deleteRow(numeroLinha);
  } finally {
    lock.releaseLock();
  }
}

/**
 * Gera um identificador único.
 */
function novoId_() {
  return Utilities.getUuid();
}

/**
 * Data/hora atual em formato ISO legível.
 */
function agora_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
}
