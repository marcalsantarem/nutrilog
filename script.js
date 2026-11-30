// NutriLog — Protótipo de interface
// Registro de refeições, cálculo de calorias e macronutrientes
// e gravação dos dados no localStorage do navegador.

// ---------- Armazenamento (localStorage) ----------

const CHAVE_META = 'nutrilog_meta';
const CHAVE_REFEICOES = 'nutrilog_refeicoes';
const CHAVE_RECENTES = 'nutrilog_recentes';
const META_PADRAO = 2000;

function ler(chave, padrao) {
  try {
    const valor = localStorage.getItem(chave);
    return valor === null ? padrao : JSON.parse(valor);
  } catch (e) {
    return padrao;
  }
}

function gravar(chave, valor) {
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
  } catch (e) {
    mostrarAviso('Não foi possível salvar neste navegador.');
  }
}

let meta = ler(CHAVE_META, META_PADRAO);
let refeicoes = ler(CHAVE_REFEICOES, []);   // [{ id, data, tipo, itens: [...] }]
let recentes = ler(CHAVE_RECENTES, []);     // ids dos últimos alimentos usados

// ---------- Utilitários ----------

const TIPOS = [
  { id: 'cafe', nome: 'Café da manhã', icone: '🌅' },
  { id: 'almoco', nome: 'Almoço', icone: '☀️' },
  { id: 'lanche', nome: 'Lanche', icone: '🌤️' },
  { id: 'jantar', nome: 'Jantar', icone: '🌙' },
];

function dataISO(d) {
  const ano = d.getFullYear();
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

function hoje() {
  return dataISO(new Date());
}

function fmt(n, casas = 0) {
  return n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

// remove acentos para a busca encontrar "feijao" e "feijão"
function normalizar(texto) {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

// regra de três: valor por 100 g x quantidade / 100
function calcular(alimento, gramas) {
  const f = gramas / 100;
  return {
    kcal: alimento.kcal * f,
    prot: alimento.prot * f,
    carb: alimento.carb * f,
    gord: alimento.gord * f,
  };
}

function somar(itens) {
  return itens.reduce((t, i) => ({
    kcal: t.kcal + i.kcal, prot: t.prot + i.prot, carb: t.carb + i.carb, gord: t.gord + i.gord,
  }), { kcal: 0, prot: 0, carb: 0, gord: 0 });
}

function itensDoDia(data) {
  return refeicoes.filter(r => r.data === data).flatMap(r => r.itens);
}

function tipoPorHorario() {
  const h = new Date().getHours();
  if (h < 10) return 'cafe';
  if (h < 15) return 'almoco';
  if (h < 18) return 'lanche';
  return 'jantar';
}

function mostrarAviso(texto) {
  const t = document.getElementById('toast');
  t.textContent = texto;
  t.classList.add('show');
  clearTimeout(t.timer);
  t.timer = setTimeout(() => t.classList.remove('show'), 2200);
}

// ---------- Navegação ----------

function showScreen(idx) {
  document.querySelectorAll('.screen').forEach((s, i) => s.classList.toggle('active', i === idx));
  document.querySelectorAll('.screen-nav button').forEach((b, i) => b.classList.toggle('active', i === idx));
  document.querySelectorAll('.nav-item').forEach((b, i) => b.classList.toggle('active', i === idx));
  document.querySelectorAll('.screen')[idx].scrollTop = 0;

  if (idx === 0) renderInicio();
  if (idx === 1) renderRegistrar();
  if (idx === 2) renderProgresso();
  if (idx === 3) document.getElementById('input-meta').value = meta;
}

// ---------- Tela 1: Início ----------

function renderInicio() {
  const agora = new Date();
  const h = agora.getHours();
  document.getElementById('saudacao').textContent = (h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite') + ' 👋';
  const dataTexto = agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  document.getElementById('data-hoje').textContent = dataTexto.charAt(0).toUpperCase() + dataTexto.slice(1);

  const total = somar(itensDoDia(hoje()));
  document.getElementById('kcal-dia').textContent = fmt(total.kcal);
  document.getElementById('kcal-meta').textContent = 'de ' + fmt(meta);
  document.getElementById('prot-dia').textContent = fmt(total.prot) + 'g';
  document.getElementById('gord-dia').textContent = fmt(total.gord) + 'g';
  document.getElementById('carb-dia').textContent = fmt(total.carb) + 'g';

  // anel de progresso (circunferência = 289)
  const proporcao = Math.min(total.kcal / meta, 1);
  const anel = document.getElementById('anel');
  anel.setAttribute('stroke-dashoffset', String(289 - 289 * proporcao));
  anel.setAttribute('stroke', total.kcal > meta ? '#F59E0B' : '#2D7D46');

  // mensagem neutra, sem tom de cobrança
  const status = document.getElementById('status-meta');
  if (total.kcal === 0) {
    status.innerHTML = '<div class="positive-badge">Nenhum registro ainda hoje</div>';
  } else if (total.kcal <= meta) {
    status.innerHTML = `<div class="positive-badge">✅ Faltam ${fmt(meta - total.kcal)} kcal para a meta</div>`;
  } else {
    status.innerHTML = `<div class="neutral-badge">Você passou ${fmt(total.kcal - meta)} kcal da meta hoje</div>`;
  }

  // lista de refeições do dia
  const lista = document.getElementById('lista-refeicoes');
  lista.innerHTML = TIPOS.map(tipo => {
    const ref = refeicoes.find(r => r.data === hoje() && r.tipo === tipo.id);
    const itens = ref ? ref.itens : [];
    const kcal = somar(itens).kcal;
    const vazio = itens.length === 0;
    const detalhes = itens.map((item, i) => `
      <div class="meal-item">
        <span>${item.nome} · ${descreverQuantidade(item)}</span>
        <span>${fmt(item.kcal)} kcal<button class="remove-btn" title="Remover" onclick="removerItem('${ref.id}', ${i})">✕</button></span>
      </div>`).join('');
    return `
      <div class="meal-row" ${vazio ? 'style="opacity:0.5;"' : ''}>
        <div class="meal-left"><div class="meal-icon">${tipo.icone}</div>
          <div><div class="meal-name">${tipo.nome}</div>
          <div class="meal-time">${vazio ? 'Não registrado' : itens.length + (itens.length === 1 ? ' item' : ' itens')}</div></div></div>
        <div class="meal-cal" ${vazio ? 'style="color:var(--text-light);"' : ''}>${vazio ? '—' : fmt(kcal) + ' kcal'}</div>
      </div>
      ${vazio ? '' : '<div class="meal-items">' + detalhes + '</div>'}`;
  }).join('');
}

function removerItem(refId, indice) {
  const ref = refeicoes.find(r => r.id === refId);
  if (!ref) return;
  const removido = ref.itens.splice(indice, 1)[0];
  if (ref.itens.length === 0) refeicoes = refeicoes.filter(r => r.id !== refId);
  gravar(CHAVE_REFEICOES, refeicoes);
  renderInicio();
  mostrarAviso(removido.nome + ' removido');
}

// ---------- Tela 2: Registrar ----------

let tipoSelecionado = tipoPorHorario();
let alimentoSelecionado = null;
let medidaIdx = 0;       // índice da medida caseira escolhida; -1 = gramas
let qtd = 1;             // quantidade de medidas (ex.: 2 colheres de sopa)
let gramasLivre = 100;   // usado quando a opção escolhida é "Gramas"

function renderRegistrar() {
  document.getElementById('tipos').innerHTML = TIPOS.map(t =>
    `<button class="filter-chip ${t.id === tipoSelecionado ? 'active' : ''}" onclick="selecionarTipo('${t.id}')">${t.icone} ${t.nome}</button>`
  ).join('');

  const recentesValidos = recentes.map(id => ALIMENTOS.find(a => a.id === id)).filter(Boolean);
  document.getElementById('bloco-recentes').style.display = recentesValidos.length ? '' : 'none';
  document.getElementById('recentes').innerHTML = recentesValidos.map(a =>
    `<div class="fav-chip" onclick="selecionarAlimento(${a.id})"><span class="emoji">${a.emoji}</span><span class="name">${a.nome}</span><span class="cals">${a.kcal} kcal/100g</span></div>`
  ).join('');

  renderResultados();
  renderPainelQuantidade();
}

function selecionarTipo(id) {
  tipoSelecionado = id;
  renderRegistrar();
}

function renderResultados() {
  const termo = normalizar(document.getElementById('busca').value.trim());
  let lista = ALIMENTOS;
  // cada palavra digitada precisa aparecer no nome, em qualquer ordem
  const palavras = termo.split(/\s+/).filter(Boolean);
  if (palavras.length) lista = ALIMENTOS.filter(a => palavras.every(p => normalizar(a.nome).includes(p)));

  document.getElementById('titulo-resultados').textContent =
    termo ? `🇧🇷 Resultados para "${document.getElementById('busca').value.trim()}"` : '🇧🇷 Alimentos da base TACO';

  const div = document.getElementById('resultados');
  if (lista.length === 0) {
    div.innerHTML = '<p class="empty-msg">Nenhum alimento encontrado. Tente outro nome.</p>';
    return;
  }
  div.innerHTML = lista.slice(0, termo ? 10 : 6).map(a => `
    <div class="food-result ${alimentoSelecionado && alimentoSelecionado.id === a.id ? 'highlighted' : ''}" onclick="selecionarAlimento(${a.id})">
      <div class="food-left"><div class="food-emoji">${a.emoji}</div>
        <div><div class="food-name">${a.nome}</div><div class="food-portion">por 100 g · <span class="suggestion-tag">TACO</span></div></div></div>
      <div class="food-cal-badge">${a.kcal} kcal</div>
    </div>`).join('');
}

function selecionarAlimento(id) {
  alimentoSelecionado = ALIMENTOS.find(a => a.id === id);
  medidaIdx = 0;
  qtd = 1;
  gramasLivre = 100;
  renderResultados();
  renderPainelQuantidade();
  document.getElementById('painel-quantidade').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// peso em gramas da porção escolhida (medida caseira x quantidade, ou gramas)
function gramasAtuais() {
  if (medidaIdx < 0) return gramasLivre;
  return alimentoSelecionado.medidas[medidaIdx][1] * qtd;
}

const ICONES_MEDIDA = [
  ['colher', '🥄'], ['concha', '🥣'], ['escumadeira', '🥄'], ['unidade', '🔢'], ['metade', '½'],
  ['fatia', '🔪'], ['pedaço', '🔪'], ['rodela', '🔪'], ['gomo', '🍊'], ['folha', '🥬'], ['ramo', '🥦'],
  ['pires', '🍽️'], ['prato', '🍽️'], ['copo', '🥛'], ['pote', '🫙'], ['filé', '🥩'], ['bife', '🥩'],
  ['peito', '🍗'], ['coxa', '🍗'], ['ponta', '🔪'],
];
function iconeMedida(nome) {
  const n = nome.toLowerCase();
  const achado = ICONES_MEDIDA.find(([chave]) => n.startsWith(chave));
  return achado ? achado[1] : '🥄';
}

// "colher de sopa" -> "colheres de sopa"; "unidade pequena" -> "unidades pequenas"
function plural(nome) {
  const adjetivos = ['pequena', 'inteiro', 'raso', 'americano'];
  return nome.split(' ').map((palavra, i) => {
    if (i > 0 && !adjetivos.includes(palavra)) return palavra;
    if (palavra.endsWith('r')) return palavra + 'es';
    return palavra + 's';
  }).join(' ');
}

function descreverQuantidade(item) {
  if (!item.medida) return `${fmt(item.gramas)}\u00a0g`;
  const nome = item.qtd > 1 ? plural(item.medida.toLowerCase()) : item.medida.toLowerCase();
  // espaço não separável para não quebrar "100 g" em duas linhas
  return `${fmt(item.qtd, item.qtd % 1 ? 1 : 0)} ${nome} (${fmt(item.gramas)}\u00a0g)`;
}

function renderPainelQuantidade() {
  const painel = document.getElementById('painel-quantidade');
  if (!alimentoSelecionado) {
    painel.innerHTML = '';
    return;
  }
  const a = alimentoSelecionado;
  const g = gramasAtuais();
  const v = calcular(a, g);
  const tipo = TIPOS.find(t => t.id === tipoSelecionado);

  const botoes = a.medidas.map(([nome, peso], i) => `
    <button class="medida-btn ${i === medidaIdx ? 'selected' : ''}" onclick="escolherMedida(${i})">
      <span class="medida-emoji">${iconeMedida(nome)}</span>${nome}<span class="medida-peso">${fmt(peso, peso % 1 ? 1 : 0)} g</span>
    </button>`).join('') + `
    <button class="medida-btn ${medidaIdx < 0 ? 'selected' : ''}" onclick="escolherMedida(-1)">
      <span class="medida-emoji">⚖️</span>Gramas<span class="medida-peso">peso exato</span>
    </button>`;

  const controle = medidaIdx < 0
    ? `<div style="font-size:13px;color:var(--text-sec);">Quantidade (g):</div>
       <div class="qtd-control">
         <button class="qtd-btn" onclick="definirGramas(gramasLivre - 10)">−</button>
         <input class="qtd-input" type="number" min="1" value="${gramasLivre}" onchange="definirGramas(Number(this.value))">
         <button class="qtd-btn" onclick="definirGramas(gramasLivre + 10)">+</button>
       </div>`
    : `<div style="font-size:13px;color:var(--text-sec);">Quantidade:</div>
       <div class="qtd-control">
         <button class="qtd-btn" onclick="definirQtd(qtd - 0.5)">−</button>
         <span class="qtd-valor">${fmt(qtd, qtd % 1 ? 1 : 0)}</span>
         <button class="qtd-btn" onclick="definirQtd(qtd + 0.5)">+</button>
       </div>`;

  const resumo = medidaIdx < 0
    ? `${fmt(g)} g`
    : descreverQuantidade({ medida: a.medidas[medidaIdx][0], qtd, gramas: g });

  painel.innerHTML = `
    <div class="medidas-caseiras" style="margin-top:6px;">
      <div class="medidas-title">${a.emoji} Medidas caseiras — ${a.nome}</div>
      <div class="medidas-grid">${botoes}</div>
      <div class="qtd-row">${controle}</div>
      <div class="preview-box">
        <span class="kcal">${fmt(v.kcal)} kcal</span>
        <span class="macros">${resumo}</span>
        <span class="macros">P ${fmt(v.prot, 1)} g · C ${fmt(v.carb, 1)} g · G ${fmt(v.gord, 1)} g</span>
      </div>
      <button class="btn-primary" onclick="adicionarItem()">Adicionar ao ${tipo.nome.toLowerCase()}</button>
    </div>`;
}

function escolherMedida(i) {
  medidaIdx = i;
  qtd = 1;
  renderPainelQuantidade();
}

function definirQtd(valor) {
  if (valor < 0.5) valor = 0.5;
  if (valor > 20) valor = 20;
  qtd = valor;
  renderPainelQuantidade();
}

function definirGramas(valor) {
  if (!valor || valor < 1) valor = 1;
  if (valor > 2000) valor = 2000;
  gramasLivre = Math.round(valor);
  renderPainelQuantidade();
}

function adicionarItem() {
  const a = alimentoSelecionado;
  const gramas = gramasAtuais();
  const v = calcular(a, gramas);
  const item = {
    alimentoId: a.id, nome: a.nome,
    medida: medidaIdx < 0 ? null : a.medidas[medidaIdx][0],
    qtd: medidaIdx < 0 ? null : qtd,
    gramas, kcal: v.kcal, prot: v.prot, carb: v.carb, gord: v.gord,
  };

  let ref = refeicoes.find(r => r.data === hoje() && r.tipo === tipoSelecionado);
  if (!ref) {
    ref = { id: String(Date.now()), data: hoje(), tipo: tipoSelecionado, itens: [] };
    refeicoes.push(ref);
  }
  ref.itens.push(item);
  gravar(CHAVE_REFEICOES, refeicoes);

  recentes = [a.id, ...recentes.filter(id => id !== a.id)].slice(0, 6);
  gravar(CHAVE_RECENTES, recentes);

  const tipo = TIPOS.find(t => t.id === tipoSelecionado);
  mostrarAviso(`${a.nome} adicionado ao ${tipo.nome.toLowerCase()} (${fmt(v.kcal)} kcal)`);

  alimentoSelecionado = null;
  document.getElementById('busca').value = '';
  renderRegistrar();
}

document.getElementById('busca').addEventListener('input', renderResultados);

// ---------- Tela 3: Progresso ----------

function renderProgresso() {
  const dias = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const kcal = somar(itensDoDia(dataISO(d))).kcal;
    dias.push({ data: d, kcal, hoje: i === 0 });
  }

  const maior = Math.max(meta, ...dias.map(d => d.kcal));
  document.getElementById('grafico').innerHTML = dias.map(d => {
    const nomeDia = d.data.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
    const altura = d.kcal ? Math.max(4, (d.kcal / maior) * 100) : 0;
    const classe = d.kcal === 0 ? 'empty' : d.kcal > meta ? 'over' : 'green';
    return `<div class="bar-wrap" title="${fmt(d.kcal)} kcal">
      <div class="bar ${classe}" style="height:${altura}%;"></div>
      <div class="${d.hoje ? 'bar-today-label' : 'bar-day'}">${d.hoje ? 'Hoje' : nomeDia}</div></div>`;
  }).join('');

  const comRegistro = dias.filter(d => d.kcal > 0);
  const media = comRegistro.length ? comRegistro.reduce((s, d) => s + d.kcal, 0) / comRegistro.length : 0;
  const resumo = document.getElementById('resumo-semana');

  if (comRegistro.length === 0) {
    resumo.innerHTML = `<div class="insight-card info"><div class="insight-icon">📝</div>
      <div class="insight-text"><h4>Sem registros nesta semana</h4><p>Registre uma refeição para começar a ver seu histórico aqui.</p></div></div>`;
    return;
  }
  resumo.innerHTML = `
    <div class="insight-card positive"><div class="insight-icon">📅</div>
      <div class="insight-text"><h4>${comRegistro.length} de 7 dias com registro</h4><p>Os dias sem registro aparecem em cinza no gráfico.</p></div></div>
    <div class="insight-card info"><div class="insight-icon">📊</div>
      <div class="insight-text"><h4>Média de ${fmt(media)} kcal</h4><p>Considerando apenas os dias com registro. Sua meta atual é ${fmt(meta)} kcal.</p></div></div>`;
}

// ---------- Tela 4: Ajustes ----------

function salvarMeta() {
  const valor = Number(document.getElementById('input-meta').value);
  if (!valor || valor < 800 || valor > 6000) {
    mostrarAviso('Informe uma meta entre 800 e 6.000 kcal.');
    return;
  }
  meta = Math.round(valor);
  gravar(CHAVE_META, meta);
  mostrarAviso('Meta atualizada para ' + fmt(meta) + ' kcal');
}

function apagarDados() {
  if (!confirm('Apagar todos os registros deste navegador?')) return;
  try {
    localStorage.removeItem(CHAVE_META);
    localStorage.removeItem(CHAVE_REFEICOES);
    localStorage.removeItem(CHAVE_RECENTES);
  } catch (e) { /* sem acesso ao armazenamento */ }
  meta = META_PADRAO;
  refeicoes = [];
  recentes = [];
  document.getElementById('input-meta').value = meta;
  mostrarAviso('Registros apagados');
}

// ---------- Início ----------

function atualizarRelogio() {
  document.getElementById('relogio').textContent =
    new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

atualizarRelogio();
setInterval(atualizarRelogio, 30000);
renderInicio();
