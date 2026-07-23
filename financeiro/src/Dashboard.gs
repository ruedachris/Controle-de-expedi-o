/**
 * Agregações para o painel (dashboard).
 * Todos os cálculos usam apenas os lançamentos do usuário autenticado.
 */

/**
 * Resumo completo do mês informado.
 * Retorna totais, gastos por categoria, evolução de 6 meses e últimos lançamentos.
 */
function api_dashboard(token, ano, mes) {
  var usuario = exigirSessao_(token);
  var email = normalizarEmail_(usuario.Email);

  ano = Number(ano);
  mes = Number(mes);
  var hoje = new Date();
  if (!ano || ano < 2000 || ano > 2100) ano = hoje.getFullYear();
  if (!mes || mes < 1 || mes > 12) mes = hoje.getMonth() + 1;

  var transacoes = lerTransacoesDoUsuario_(email).map(transacaoPublica_);
  var categorias = listarCategoriasDoUsuario_(email);
  var mapaCategorias = {};
  categorias.forEach(function (c) { mapaCategorias[c.id] = c; });

  var prefixoMes = ano + '-' + ('0' + mes).slice(-2);
  var doMes = transacoes.filter(function (t) { return t.data.indexOf(prefixoMes) === 0; });

  // Totais do mês
  var receitas = 0, despesas = 0, pendentes = 0;
  doMes.forEach(function (t) {
    if (t.tipo === 'receita') receitas += t.valor;
    else despesas += t.valor;
    if (t.status === 'pendente') pendentes += t.valor;
  });

  // Saldo geral (todas as datas, somente pagos)
  var saldoGeral = 0;
  transacoes.forEach(function (t) {
    if (t.status !== 'pago') return;
    saldoGeral += t.tipo === 'receita' ? t.valor : -t.valor;
  });

  // Despesas do mês por categoria
  var porCategoria = {};
  doMes.forEach(function (t) {
    if (t.tipo !== 'despesa') return;
    if (!porCategoria[t.categoriaId]) porCategoria[t.categoriaId] = 0;
    porCategoria[t.categoriaId] += t.valor;
  });
  var despesasPorCategoria = Object.keys(porCategoria).map(function (id) {
    var cat = mapaCategorias[id];
    return {
      categoria: cat ? cat.nome : 'Sem categoria',
      cor: cat ? cat.cor : '#9e9e9e',
      valor: Math.round(porCategoria[id] * 100) / 100
    };
  }).sort(function (a, b) { return b.valor - a.valor; });

  // Evolução: últimos 6 meses (incluindo o selecionado)
  var evolucao = [];
  for (var i = 5; i >= 0; i--) {
    var d = new Date(ano, mes - 1 - i, 1);
    var prefixo = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2);
    var r = 0, g = 0;
    transacoes.forEach(function (t) {
      if (t.data.indexOf(prefixo) !== 0) return;
      if (t.tipo === 'receita') r += t.valor; else g += t.valor;
    });
    evolucao.push({
      rotulo: ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(),
      receitas: Math.round(r * 100) / 100,
      despesas: Math.round(g * 100) / 100
    });
  }

  // Últimos lançamentos do mês selecionado
  var ultimos = doMes
    .sort(function (a, b) { return b.data.localeCompare(a.data); })
    .slice(0, 10)
    .map(function (t) {
      var cat = mapaCategorias[t.categoriaId];
      return {
        id: t.id,
        data: t.data,
        tipo: t.tipo,
        categoria: cat ? cat.nome : 'Sem categoria',
        cor: cat ? cat.cor : '#9e9e9e',
        descricao: t.descricao,
        valor: t.valor,
        status: t.status
      };
    });

  return {
    ano: ano,
    mes: mes,
    receitas: Math.round(receitas * 100) / 100,
    despesas: Math.round(despesas * 100) / 100,
    saldoMes: Math.round((receitas - despesas) * 100) / 100,
    saldoGeral: Math.round(saldoGeral * 100) / 100,
    pendentes: Math.round(pendentes * 100) / 100,
    despesasPorCategoria: despesasPorCategoria,
    evolucao: evolucao,
    ultimosLancamentos: ultimos
  };
}

/**
 * Relatório anual: totais por mês e por categoria no ano.
 */
function api_relatorioAnual(token, ano) {
  var usuario = exigirSessao_(token);
  var email = normalizarEmail_(usuario.Email);

  ano = Number(ano) || new Date().getFullYear();
  var transacoes = lerTransacoesDoUsuario_(email).map(transacaoPublica_)
    .filter(function (t) { return t.data.indexOf(ano + '-') === 0; });
  var categorias = listarCategoriasDoUsuario_(email);
  var mapaCategorias = {};
  categorias.forEach(function (c) { mapaCategorias[c.id] = c; });

  var meses = [];
  for (var m = 1; m <= 12; m++) {
    var prefixo = ano + '-' + ('0' + m).slice(-2);
    var r = 0, g = 0;
    transacoes.forEach(function (t) {
      if (t.data.indexOf(prefixo) !== 0) return;
      if (t.tipo === 'receita') r += t.valor; else g += t.valor;
    });
    meses.push({
      mes: m,
      receitas: Math.round(r * 100) / 100,
      despesas: Math.round(g * 100) / 100,
      saldo: Math.round((r - g) * 100) / 100
    });
  }

  var porCategoria = {};
  transacoes.forEach(function (t) {
    var chave = t.categoriaId;
    if (!porCategoria[chave]) porCategoria[chave] = { receitas: 0, despesas: 0 };
    if (t.tipo === 'receita') porCategoria[chave].receitas += t.valor;
    else porCategoria[chave].despesas += t.valor;
  });
  var categoriasAno = Object.keys(porCategoria).map(function (id) {
    var cat = mapaCategorias[id];
    return {
      categoria: cat ? cat.nome : 'Sem categoria',
      tipo: cat ? cat.tipo : '-',
      cor: cat ? cat.cor : '#9e9e9e',
      total: Math.round((porCategoria[id].receitas + porCategoria[id].despesas) * 100) / 100
    };
  }).sort(function (a, b) { return b.total - a.total; });

  return { ano: ano, meses: meses, categorias: categoriasAno };
}
