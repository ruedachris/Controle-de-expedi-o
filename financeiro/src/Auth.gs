/**
 * Autenticação e gestão de usuários.
 *
 * - Senhas armazenadas como SHA-256(salt + senha), nunca em texto puro.
 * - Sessões via token aleatório guardado no CacheService (validade 6 horas,
 *   renovada a cada requisição).
 * - Cada usuário só enxerga os próprios dados; o perfil "admin" gerencia
 *   usuários (criar, bloquear, redefinir senha), mas NÃO vê os lançamentos
 *   dos demais.
 */

var SESSAO_TTL_SEGUNDOS = 21600; // 6 horas (máximo do CacheService)
var MAX_TENTATIVAS_LOGIN = 5;
var BLOQUEIO_TENTATIVAS_SEGUNDOS = 900; // 15 minutos

// ---------------------------------------------------------------------------
// Utilitários internos
// ---------------------------------------------------------------------------

function hashSenha_(senha, salt) {
  var bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    salt + senha,
    Utilities.Charset.UTF_8
  );
  return Utilities.base64Encode(bytes);
}

function novoSalt_() {
  return Utilities.getUuid().replace(/-/g, '');
}

function normalizarEmail_(email) {
  return String(email || '').trim().toLowerCase();
}

function validarSenhaForte_(senha) {
  if (!senha || String(senha).length < 6) {
    throw new Error('A senha deve ter pelo menos 6 caracteres.');
  }
}

function contarUsuarios_() {
  return lerRegistros_('USUARIOS').length;
}

function buscarUsuario_(email) {
  email = normalizarEmail_(email);
  var usuarios = lerRegistros_('USUARIOS');
  for (var i = 0; i < usuarios.length; i++) {
    if (normalizarEmail_(usuarios[i].Email) === email) return usuarios[i];
  }
  return null;
}

function usuarioPublico_(u) {
  return {
    email: normalizarEmail_(u.Email),
    nome: u.Nome,
    perfil: u.Perfil,
    status: u.Status,
    criadoEm: String(u.CriadoEm)
  };
}

// ---------------------------------------------------------------------------
// Sessões
// ---------------------------------------------------------------------------

function criarSessao_(email) {
  var token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('sessao_' + token, normalizarEmail_(email), SESSAO_TTL_SEGUNDOS);
  return token;
}

function encerrarSessao_(token) {
  if (token) CacheService.getScriptCache().remove('sessao_' + token);
}

/**
 * Valida o token e devolve o usuário autenticado e ativo.
 * Toda função de API protegida deve começar chamando esta função.
 */
function exigirSessao_(token) {
  if (!token) throw new Error('SESSAO_EXPIRADA: faça login novamente.');
  var cache = CacheService.getScriptCache();
  var email = cache.get('sessao_' + token);
  if (!email) throw new Error('SESSAO_EXPIRADA: faça login novamente.');
  var usuario = buscarUsuario_(email);
  if (!usuario) {
    cache.remove('sessao_' + token);
    throw new Error('SESSAO_EXPIRADA: usuário não encontrado.');
  }
  if (usuario.Status !== 'ativo') {
    cache.remove('sessao_' + token);
    throw new Error('ACESSO_BLOQUEADO: seu acesso foi bloqueado pelo administrador.');
  }
  cache.put('sessao_' + token, email, SESSAO_TTL_SEGUNDOS); // renova a validade
  return usuario;
}

function exigirAdmin_(token) {
  var usuario = exigirSessao_(token);
  if (usuario.Perfil !== 'admin') {
    throw new Error('Acesso negado: recurso exclusivo do administrador.');
  }
  return usuario;
}

// ---------------------------------------------------------------------------
// Controle de tentativas de login
// ---------------------------------------------------------------------------

function registrarTentativa_(email) {
  var cache = CacheService.getScriptCache();
  var chave = 'tentativas_' + normalizarEmail_(email);
  var atual = Number(cache.get(chave) || 0) + 1;
  cache.put(chave, String(atual), BLOQUEIO_TENTATIVAS_SEGUNDOS);
  return atual;
}

function tentativasExcedidas_(email) {
  var cache = CacheService.getScriptCache();
  return Number(cache.get('tentativas_' + normalizarEmail_(email)) || 0) >= MAX_TENTATIVAS_LOGIN;
}

function limparTentativas_(email) {
  CacheService.getScriptCache().remove('tentativas_' + normalizarEmail_(email));
}

// ---------------------------------------------------------------------------
// API pública (chamada pelo front-end)
// ---------------------------------------------------------------------------

/**
 * Configuração inicial: cria o primeiro usuário como administrador.
 * Só funciona enquanto não existir nenhum usuário cadastrado.
 */
function api_setupInicial(nome, email, senha) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    if (contarUsuarios_() > 0) {
      throw new Error('A configuração inicial já foi realizada.');
    }
    email = normalizarEmail_(email);
    if (!email || email.indexOf('@') < 1) throw new Error('Informe um e-mail válido.');
    if (!nome || !String(nome).trim()) throw new Error('Informe o nome.');
    validarSenhaForte_(senha);

    var salt = novoSalt_();
    inserirRegistro_('USUARIOS', {
      Email: email,
      Nome: String(nome).trim(),
      SenhaHash: hashSenha_(senha, salt),
      Salt: salt,
      Perfil: 'admin',
      Status: 'ativo',
      CriadoEm: agora_()
    });
    criarCategoriasPadrao_(email);
  } finally {
    lock.releaseLock();
  }
  return api_login(email, senha);
}

/**
 * Autentica o usuário e devolve o token de sessão.
 */
function api_login(email, senha) {
  email = normalizarEmail_(email);
  if (!email || !senha) throw new Error('Informe e-mail e senha.');
  if (tentativasExcedidas_(email)) {
    throw new Error('Muitas tentativas de login. Aguarde 15 minutos e tente novamente.');
  }
  var usuario = buscarUsuario_(email);
  if (!usuario || hashSenha_(senha, usuario.Salt) !== usuario.SenhaHash) {
    registrarTentativa_(email);
    throw new Error('E-mail ou senha inválidos.');
  }
  if (usuario.Status !== 'ativo') {
    throw new Error('Seu acesso está bloqueado. Fale com o administrador.');
  }
  limparTentativas_(email);
  return {
    token: criarSessao_(email),
    usuario: usuarioPublico_(usuario)
  };
}

function api_logout(token) {
  encerrarSessao_(token);
  return true;
}

/**
 * Recupera a sessão (usado ao recarregar a página com token salvo).
 */
function api_getSessao(token) {
  var usuario = exigirSessao_(token);
  return {
    usuario: usuarioPublico_(usuario),
    categorias: listarCategoriasDoUsuario_(normalizarEmail_(usuario.Email))
  };
}

/**
 * Troca a própria senha.
 */
function api_alterarSenha(token, senhaAtual, novaSenha) {
  var usuario = exigirSessao_(token);
  if (hashSenha_(senhaAtual, usuario.Salt) !== usuario.SenhaHash) {
    throw new Error('Senha atual incorreta.');
  }
  validarSenhaForte_(novaSenha);
  var salt = novoSalt_();
  usuario.SenhaHash = hashSenha_(novaSenha, salt);
  usuario.Salt = salt;
  atualizarRegistro_('USUARIOS', usuario._linha, usuario);
  return true;
}

// ---------------------------------------------------------------------------
// Administração de usuários (somente admin)
// ---------------------------------------------------------------------------

function api_listarUsuarios(token) {
  exigirAdmin_(token);
  return lerRegistros_('USUARIOS').map(usuarioPublico_);
}

/**
 * Cria um novo usuário com senha temporária definida pelo admin.
 */
function api_criarUsuario(token, nome, email, senha, perfil) {
  exigirAdmin_(token);
  email = normalizarEmail_(email);
  if (!email || email.indexOf('@') < 1) throw new Error('Informe um e-mail válido.');
  if (!nome || !String(nome).trim()) throw new Error('Informe o nome.');
  validarSenhaForte_(senha);
  if (perfil !== 'admin' && perfil !== 'usuario') perfil = 'usuario';
  if (buscarUsuario_(email)) throw new Error('Já existe um usuário com este e-mail.');

  var salt = novoSalt_();
  inserirRegistro_('USUARIOS', {
    Email: email,
    Nome: String(nome).trim(),
    SenhaHash: hashSenha_(senha, salt),
    Salt: salt,
    Perfil: perfil,
    Status: 'ativo',
    CriadoEm: agora_()
  });
  criarCategoriasPadrao_(email);
  return api_listarUsuarios(token);
}

/**
 * Bloqueia ou reativa um usuário. Usuário bloqueado não consegue entrar
 * e tem a sessão derrubada na próxima requisição.
 */
function api_alterarStatusUsuario(token, email, novoStatus) {
  var admin = exigirAdmin_(token);
  email = normalizarEmail_(email);
  if (novoStatus !== 'ativo' && novoStatus !== 'bloqueado') {
    throw new Error('Status inválido.');
  }
  if (email === normalizarEmail_(admin.Email)) {
    throw new Error('Você não pode bloquear a si mesmo.');
  }
  var usuario = buscarUsuario_(email);
  if (!usuario) throw new Error('Usuário não encontrado.');
  garantirOutroAdminAtivo_(usuario, novoStatus === 'bloqueado');
  usuario.Status = novoStatus;
  atualizarRegistro_('USUARIOS', usuario._linha, usuario);
  return api_listarUsuarios(token);
}

/**
 * Altera o perfil (admin/usuario) de um usuário.
 */
function api_alterarPerfilUsuario(token, email, novoPerfil) {
  var admin = exigirAdmin_(token);
  email = normalizarEmail_(email);
  if (novoPerfil !== 'admin' && novoPerfil !== 'usuario') {
    throw new Error('Perfil inválido.');
  }
  if (email === normalizarEmail_(admin.Email) && novoPerfil !== 'admin') {
    throw new Error('Você não pode remover seu próprio perfil de administrador.');
  }
  var usuario = buscarUsuario_(email);
  if (!usuario) throw new Error('Usuário não encontrado.');
  usuario.Perfil = novoPerfil;
  atualizarRegistro_('USUARIOS', usuario._linha, usuario);
  return api_listarUsuarios(token);
}

/**
 * Redefine a senha de um usuário (senha temporária informada pelo admin).
 */
function api_redefinirSenhaUsuario(token, email, novaSenha) {
  exigirAdmin_(token);
  validarSenhaForte_(novaSenha);
  var usuario = buscarUsuario_(email);
  if (!usuario) throw new Error('Usuário não encontrado.');
  var salt = novoSalt_();
  usuario.SenhaHash = hashSenha_(novaSenha, salt);
  usuario.Salt = salt;
  atualizarRegistro_('USUARIOS', usuario._linha, usuario);
  return true;
}

/**
 * Garante que a operação não deixe o sistema sem nenhum admin ativo.
 */
function garantirOutroAdminAtivo_(usuarioAlvo, seraBloqueado) {
  if (usuarioAlvo.Perfil !== 'admin' || !seraBloqueado) return;
  var usuarios = lerRegistros_('USUARIOS');
  var outrosAdminsAtivos = usuarios.filter(function (u) {
    return u.Perfil === 'admin' && u.Status === 'ativo' &&
      normalizarEmail_(u.Email) !== normalizarEmail_(usuarioAlvo.Email);
  });
  if (outrosAdminsAtivos.length === 0) {
    throw new Error('Não é possível bloquear o único administrador ativo.');
  }
}
