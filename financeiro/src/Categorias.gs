/**
 * Categorias de receitas e despesas.
 * Cada usuário possui o próprio conjunto de categorias (segregação total).
 */

var CATEGORIAS_PADRAO = [
  { nome: 'Salário', tipo: 'receita', cor: '#2e7d32' },
  { nome: 'Investimentos', tipo: 'receita', cor: '#00897b' },
  { nome: 'Outras receitas', tipo: 'receita', cor: '#7cb342' },
  { nome: 'Alimentação', tipo: 'despesa', cor: '#e53935' },
  { nome: 'Moradia', tipo: 'despesa', cor: '#8e24aa' },
  { nome: 'Transporte', tipo: 'despesa', cor: '#fb8c00' },
  { nome: 'Saúde', tipo: 'despesa', cor: '#d81b60' },
  { nome: 'Educação', tipo: 'despesa', cor: '#3949ab' },
  { nome: 'Lazer', tipo: 'despesa', cor: '#00acc1' },
  { nome: 'Contas e serviços', tipo: 'despesa', cor: '#6d4c41' },
  { nome: 'Outras despesas', tipo: 'despesa', cor: '#757575' }
];

/**
 * Cria as categorias padrão para um usuário recém-cadastrado.
 */
function criarCategoriasPadrao_(email) {
  email = normalizarEmail_(email);
  CATEGORIAS_PADRAO.forEach(function (cat) {
    inserirRegistro_('CATEGORIAS', {
      ID: novoId_(),
      Email: email,
      Nome: cat.nome,
      Tipo: cat.tipo,
      Cor: cat.cor,
      Ativa: 'sim'
    });
  });
}

function categoriaPublica_(c) {
  return {
    id: c.ID,
    nome: c.Nome,
    tipo: c.Tipo,
    cor: c.Cor,
    ativa: c.Ativa === 'sim'
  };
}

function listarCategoriasDoUsuario_(email) {
  email = normalizarEmail_(email);
  return lerRegistros_('CATEGORIAS')
    .filter(function (c) { return normalizarEmail_(c.Email) === email; })
    .map(categoriaPublica_)
    .sort(function (a, b) {
      if (a.tipo !== b.tipo) return a.tipo === 'receita' ? -1 : 1;
      return a.nome.localeCompare(b.nome);
    });
}

function buscarCategoriaDoUsuario_(email, id) {
  email = normalizarEmail_(email);
  var categorias = lerRegistros_('CATEGORIAS');
  for (var i = 0; i < categorias.length; i++) {
    if (categorias[i].ID === id && normalizarEmail_(categorias[i].Email) === email) {
      return categorias[i];
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------

function api_listarCategorias(token) {
  var usuario = exigirSessao_(token);
  return listarCategoriasDoUsuario_(usuario.Email);
}

/**
 * Cria ou atualiza uma categoria do usuário logado.
 * dados = { id?, nome, tipo, cor }
 */
function api_salvarCategoria(token, dados) {
  var usuario = exigirSessao_(token);
  var email = normalizarEmail_(usuario.Email);

  var nome = String(dados && dados.nome || '').trim();
  var tipo = dados && dados.tipo;
  var cor = String(dados && dados.cor || '#607d8b');
  if (!nome) throw new Error('Informe o nome da categoria.');
  if (tipo !== 'receita' && tipo !== 'despesa') throw new Error('Tipo inválido.');
  if (!/^#[0-9a-fA-F]{6}$/.test(cor)) cor = '#607d8b';

  var duplicada = listarCategoriasDoUsuario_(email).some(function (c) {
    return c.nome.toLowerCase() === nome.toLowerCase() &&
      c.tipo === tipo &&
      c.id !== (dados.id || '');
  });
  if (duplicada) throw new Error('Já existe uma categoria com este nome e tipo.');

  if (dados.id) {
    var existente = buscarCategoriaDoUsuario_(email, dados.id);
    if (!existente) throw new Error('Categoria não encontrada.');
    existente.Nome = nome;
    existente.Tipo = tipo;
    existente.Cor = cor;
    atualizarRegistro_('CATEGORIAS', existente._linha, existente);
  } else {
    inserirRegistro_('CATEGORIAS', {
      ID: novoId_(),
      Email: email,
      Nome: nome,
      Tipo: tipo,
      Cor: cor,
      Ativa: 'sim'
    });
  }
  return listarCategoriasDoUsuario_(email);
}

/**
 * Exclui uma categoria. Se houver lançamentos vinculados, ela é apenas
 * desativada (some das listas, mas o histórico continua íntegro).
 */
function api_excluirCategoria(token, id) {
  var usuario = exigirSessao_(token);
  var email = normalizarEmail_(usuario.Email);
  var categoria = buscarCategoriaDoUsuario_(email, id);
  if (!categoria) throw new Error('Categoria não encontrada.');

  var emUso = lerRegistros_('TRANSACOES').some(function (t) {
    return normalizarEmail_(t.Email) === email && t.CategoriaID === id;
  });

  if (emUso) {
    categoria.Ativa = 'nao';
    atualizarRegistro_('CATEGORIAS', categoria._linha, categoria);
  } else {
    excluirLinha_('CATEGORIAS', categoria._linha);
  }
  return listarCategoriasDoUsuario_(email);
}

/**
 * Reativa uma categoria desativada.
 */
function api_reativarCategoria(token, id) {
  var usuario = exigirSessao_(token);
  var email = normalizarEmail_(usuario.Email);
  var categoria = buscarCategoriaDoUsuario_(email, id);
  if (!categoria) throw new Error('Categoria não encontrada.');
  categoria.Ativa = 'sim';
  atualizarRegistro_('CATEGORIAS', categoria._linha, categoria);
  return listarCategoriasDoUsuario_(email);
}
