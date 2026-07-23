/**
 * Lançamentos financeiros (receitas e despesas).
 * Toda leitura e escrita é filtrada pelo e-mail do usuário autenticado —
 * nenhum usuário consegue ler ou alterar lançamentos de outro.
 */

function transacaoPublica_(t) {
  return {
    id: t.ID,
    data: normalizarData_(t.Data),
    tipo: t.Tipo,
    categoriaId: t.CategoriaID,
    descricao: t.Descricao,
    valor: Number(t.Valor) || 0,
    formaPagamento: t.FormaPagamento,
    status: t.Status,
    criadoEm: String(t.CriadoEm),
    atualizadoEm: String(t.AtualizadoEm)
  };
}

/**
 * Converte datas vindas da planilha (Date ou string) para 'yyyy-MM-dd'.
 */
function normalizarData_(valor) {
  if (valor instanceof Date) {
    return Utilities.formatDate(valor, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  var s = String(valor || '').trim();
  var m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[1] + '-' + m[2] + '-' + m[3] : s;
}

function validarDataISO_(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) {
    throw new Error('Data inválida. Use o formato AAAA-MM-DD.');
  }
  return String(s);
}

function lerTransacoesDoUsuario_(email) {
  email = normalizarEmail_(email);
  return lerRegistros_('TRANSACOES').filter(function (t) {
    return normalizarEmail_(t.Email) === email;
  });
}

function buscarTransacaoDoUsuario_(email, id) {
  var transacoes = lerTransacoesDoUsuario_(email);
  for (var i = 0; i < transacoes.length; i++) {
    if (transacoes[i].ID === id) return transacoes[i];
  }
  return null;
}

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------

/**
 * Lista os lançamentos do usuário logado com filtros opcionais.
 * filtros = { ano, mes (1-12), tipo, categoriaId, status, busca }
 */
function api_listarTransacoes(token, filtros) {
  var usuario = exigirSessao_(token);
  filtros = filtros || {};

  var lista = lerTransacoesDoUsuario_(usuario.Email).map(transacaoPublica_);

  if (filtros.ano) {
    var prefixoAno = String(filtros.ano) + '-';
    lista = lista.filter(function (t) { return t.data.indexOf(prefixoAno) === 0; });
  }
  if (filtros.mes) {
    var mm = ('0' + Number(filtros.mes)).slice(-2);
    lista = lista.filter(function (t) { return t.data.substring(5, 7) === mm; });
  }
  if (filtros.tipo === 'receita' || filtros.tipo === 'despesa') {
    lista = lista.filter(function (t) { return t.tipo === filtros.tipo; });
  }
  if (filtros.categoriaId) {
    lista = lista.filter(function (t) { return t.categoriaId === filtros.categoriaId; });
  }
  if (filtros.status === 'pago' || filtros.status === 'pendente') {
    lista = lista.filter(function (t) { return t.status === filtros.status; });
  }
  if (filtros.busca) {
    var termo = String(filtros.busca).toLowerCase();
    lista = lista.filter(function (t) {
      return String(t.descricao).toLowerCase().indexOf(termo) >= 0;
    });
  }

  lista.sort(function (a, b) { return b.data.localeCompare(a.data); });
  return lista;
}

/**
 * Cria ou atualiza um lançamento do usuário logado.
 * dados = { id?, data, tipo, categoriaId, descricao, valor, formaPagamento, status }
 */
function api_salvarTransacao(token, dados) {
  var usuario = exigirSessao_(token);
  var email = normalizarEmail_(usuario.Email);
  dados = dados || {};

  var data = validarDataISO_(dados.data);
  var tipo = dados.tipo;
  if (tipo !== 'receita' && tipo !== 'despesa') throw new Error('Tipo inválido.');

  var valor = Number(dados.valor);
  if (!isFinite(valor) || valor <= 0) throw new Error('Informe um valor maior que zero.');
  valor = Math.round(valor * 100) / 100;

  var descricao = String(dados.descricao || '').trim();
  if (!descricao) throw new Error('Informe a descrição.');

  var categoria = buscarCategoriaDoUsuario_(email, dados.categoriaId);
  if (!categoria) throw new Error('Categoria não encontrada.');
  if (categoria.Tipo !== tipo) {
    throw new Error('A categoria selecionada não é do tipo ' + tipo + '.');
  }

  var status = dados.status === 'pendente' ? 'pendente' : 'pago';
  var formaPagamento = String(dados.formaPagamento || '').trim();

  if (dados.id) {
    var existente = buscarTransacaoDoUsuario_(email, dados.id);
    if (!existente) throw new Error('Lançamento não encontrado.');
    existente.Data = data;
    existente.Tipo = tipo;
    existente.CategoriaID = categoria.ID;
    existente.Descricao = descricao;
    existente.Valor = valor;
    existente.FormaPagamento = formaPagamento;
    existente.Status = status;
    existente.AtualizadoEm = agora_();
    atualizarRegistro_('TRANSACOES', existente._linha, existente);
  } else {
    inserirRegistro_('TRANSACOES', {
      ID: novoId_(),
      Email: email,
      Data: data,
      Tipo: tipo,
      CategoriaID: categoria.ID,
      Descricao: descricao,
      Valor: valor,
      FormaPagamento: formaPagamento,
      Status: status,
      CriadoEm: agora_(),
      AtualizadoEm: agora_()
    });
  }
  return true;
}

/**
 * Exclui um lançamento do usuário logado.
 */
function api_excluirTransacao(token, id) {
  var usuario = exigirSessao_(token);
  var transacao = buscarTransacaoDoUsuario_(normalizarEmail_(usuario.Email), id);
  if (!transacao) throw new Error('Lançamento não encontrado.');
  excluirLinha_('TRANSACOES', transacao._linha);
  return true;
}

/**
 * Alterna o status pago/pendente de um lançamento.
 */
function api_alternarStatusTransacao(token, id) {
  var usuario = exigirSessao_(token);
  var transacao = buscarTransacaoDoUsuario_(normalizarEmail_(usuario.Email), id);
  if (!transacao) throw new Error('Lançamento não encontrado.');
  transacao.Status = transacao.Status === 'pago' ? 'pendente' : 'pago';
  transacao.AtualizadoEm = agora_();
  atualizarRegistro_('TRANSACOES', transacao._linha, transacao);
  return true;
}
