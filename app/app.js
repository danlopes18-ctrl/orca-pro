/**
 * ORÇA.PRO — Controlador Principal do Micro-App PWA (100% Offline-First)
 */

import {
  DOCUMENT_UNITS,
  PDF_THEMES,
  STORAGE_KEY,
  VIP_KEY_HASHES,
  VIP_STORAGE_KEY,
  calculateDashboardKpis,
  calculateDocumentTotals,
  convertQuoteToReceipt,
  createId,
  escapeHtml,
  formatBRL,
  formatDateBR,
  formatQtyBR,
  getSeedState,
  getTodayISO,
  nextDocumentNumber,
  sanitizeDataImageUrl,
  validateBackupPayload,
  verifyVipCode
} from './src/core.js';
import { formatPixKeyDisplay, generatePixBrCode, validatePixKey } from './src/pix-brcode.js';
import { generateQrSvg } from './src/qrcode-svg.js';
import { downloadDocumentPdf, shareDocumentPdfWhatsApp } from './src/pdf-generator.js';

// ============================================================================
// ESTADO GLOBAL
// ============================================================================
let state = loadState();
let isVip = false;
let currentView = 'dashboard';
let dashboardFilter = 'all';
let dashboardSearch = '';
let catalogSearch = '';
let clientSearch = '';
let activeDoc = null;
let deferredInstallPrompt = null;

// Signature canvas state
let sigDrawing = false;
let sigHasStrokes = false;

const $ = (id) => document.getElementById(id);

// ============================================================================
// PERSISTÊNCIA LOCALSTORAGE & SEGURANÇA
// ============================================================================
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const check = validateBackupPayload(raw);
      if (check.ok && check.data) {
        return check.data;
      }
    }
  } catch {
    // Fallback para seed
  }
  const seed = getSeedState();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
  } catch {
    // Modo privado restrito
  }
  return seed;
}

function persistState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    showToast('Espaço local cheio. Remova logos muito grandes ou faça backup.', 'error');
  }
}

function readStoredVipState() {
  try {
    const raw = localStorage.getItem(VIP_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return Boolean(parsed && parsed.active && VIP_KEY_HASHES.includes(parsed.hash));
  } catch {
    return false;
  }
}

function saveVipState(hash) {
  isVip = true;
  try {
    localStorage.setItem(
      VIP_STORAGE_KEY,
      JSON.stringify({ active: true, hash, activatedAt: new Date().toISOString() })
    );
  } catch {
    // ignora erro de quota
  }
  updateLicenseUi();
  if (currentView === 'editor') renderLiveA4Preview();
}

// ============================================================================
// TOASTS & TEMA CLARO/ESCURO
// ============================================================================
function showToast(message, type = 'success') {
  const container = $('toastContainer');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  const icon = type === 'error' ? '⚠' : type === 'gold' ? '★' : '✓';
  el.innerHTML = `<span>${icon}</span><span>${escapeHtml(message)}</span>`;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(-6px)';
    el.style.transition = 'all 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, 3400);
}

function applyUiTheme(theme) {
  const resolved = theme === 'light' ? 'light' : 'dark';
  state.uiTheme = resolved;
  document.documentElement.dataset.theme = resolved;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', resolved === 'light' ? '#F3F6FA' : '#070B14');

  const label = $('themeToggleLabel');
  if (label) label.textContent = resolved === 'light' ? 'Modo Escuro' : 'Modo Claro';
  const mobBtn = $('themeToggleMobile');
  if (mobBtn) mobBtn.textContent = resolved === 'light' ? '☾' : '☀';
  const deskIcon = document.querySelector('#themeToggleDesktop .theme-icon');
  if (deskIcon) deskIcon.textContent = resolved === 'light' ? '☾' : '☀';

  persistState();
}

// ============================================================================
// LICENÇA VIP KIWIFY (SHA-256 + URL MÁGICA ?vip= + ?demo=1)
// ============================================================================
async function initVipFlow() {
  isVip = readStoredVipState();
  const params = new URLSearchParams(window.location.search);
  const urlVip = params.get('vip');
  const urlDemo = params.get('demo');

  if (urlVip) {
    const check = await verifyVipCode(urlVip);
    // Limpa a query ?vip= da URL para segurança e estética
    params.delete('vip');
    const cleanSearch = params.toString();
    const cleanUrl = `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}${window.location.hash}`;
    try {
      window.history.replaceState({}, '', cleanUrl);
    } catch {
      // ignora em file://
    }

    if (check.valid) {
      saveVipState(check.hash);
      showToast('Acesso Vitalício ORÇA.PRO ativado! Zero marca d\'água nos seus PDFs.', 'gold');
      return;
    } else {
      updateLicenseUi();
      openVipModal('Código VIP da URL inválido. Digite seu código Kiwify abaixo ou explore o modo demo.');
      return;
    }
  }

  if (urlDemo === '1' || urlDemo === 'true') {
    try {
      sessionStorage.setItem('orcapro_demo_ack', '1');
    } catch {
      // ignora
    }
    updateLicenseUi();
    return;
  }

  updateLicenseUi();

  const alreadyAck = (() => {
    try {
      return sessionStorage.getItem('orcapro_demo_ack') === '1';
    } catch {
      return false;
    }
  })();

  if (!isVip && !alreadyAck) {
    openVipModal();
  }
}

function updateLicenseUi() {
  const sBtn = $('sidebarLicenseBtn');
  const sTxt = $('sidebarLicenseText');
  const mBtn = $('mobileLicenseBtn');
  const mTxt = $('mobileLicenseText');
  const floatBar = $('demoFloatingBar');

  if (isVip) {
    sBtn?.classList.add('is-vip');
    mBtn?.classList.add('is-vip');
    if (sTxt) sTxt.textContent = 'ACESSO VITALÍCIO';
    if (mTxt) mTxt.textContent = 'VITALÍCIO';
    floatBar?.classList.add('hidden');
  } else {
    sBtn?.classList.remove('is-vip');
    mBtn?.classList.remove('is-vip');
    if (sTxt) sTxt.textContent = 'MODO DEMO • ATIVAR';
    if (mTxt) mTxt.textContent = 'DEMO';
    floatBar?.classList.remove('hidden');
  }

  renderCompanyVipPanel();
}

function openVipModal(errorText = '') {
  const modal = $('vipModal');
  const errEl = $('vipCodeError');
  const input = $('vipCodeInput');
  if (errEl) {
    if (errorText) {
      errEl.textContent = errorText;
      errEl.classList.remove('hidden');
    } else {
      errEl.classList.add('hidden');
    }
  }
  if (input) input.value = '';
  modal?.classList.remove('hidden');
}

function closeVipModal() {
  $('vipModal')?.classList.add('hidden');
  try {
    sessionStorage.setItem('orcapro_demo_ack', '1');
  } catch {
    // ignora
  }
}

// ============================================================================
// NAVEGAÇÃO ENTRE AS 5 TELAS
// ============================================================================
function navigateTo(view) {
  currentView = view;
  document.querySelectorAll('.view-section').forEach((sec) => {
    sec.classList.toggle('is-active', sec.id === `view-${view}`);
  });
  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.nav === view);
  });

  if (view === 'dashboard') renderDashboard();
  if (view === 'editor') {
    if (!activeDoc) {
      activeDoc = state.documents[0] ? cloneDocument(state.documents[0]) : createBlankDocument('orcamento');
    }
    populateEditorForm();
    renderLiveA4Preview();
  }
  if (view === 'catalog') renderCatalogView();
  if (view === 'clients') renderClientsView();
  if (view === 'company') populateCompanyForm();

  updateNavCounters();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function updateNavCounters() {
  const setTxt = (id, val) => {
    const el = $(id);
    if (el) el.textContent = String(val);
  };
  setTxt('navCountDocs', state.documents.length);
  setTxt('navCountCatalog', state.catalog.length);
  setTxt('navCountClients', state.clients.length);
}

// ============================================================================
// HELPERS DE DOCUMENTO
// ============================================================================
function cloneDocument(doc) {
  return {
    ...doc,
    items: (doc.items || []).map((it) => ({ ...it }))
  };
}

function createBlankDocument(type = 'orcamento', clientOverride = null) {
  const isRecibo = type === 'recibo';
  return {
    id: createId('doc'),
    type,
    number: nextDocumentNumber(state.documents, type),
    status: isRecibo ? 'pago' : 'pendente',
    theme: 'obsidian',
    date: getTodayISO(),
    paidAt: isRecibo ? getTodayISO() : '',
    sourceQuoteNumber: '',
    clientId: clientOverride?.id || '',
    clientName: clientOverride?.name || '',
    clientDocument: clientOverride?.document || '',
    clientPhone: clientOverride?.phone || '',
    clientAddress: clientOverride?.address || '',
    items: [
      {
        id: createId('itm'),
        name: '',
        description: '',
        qty: 1,
        unit: 'serv',
        unitPrice: 0
      }
    ],
    discountType: 'fixed',
    discountValue: 0,
    depositPercent: 0,
    validity: state.company.defaultValidity || '10 dias corridos',
    deliveryTime: state.company.defaultDelivery || '3 dias úteis após aprovação',
    warranty: state.company.defaultWarranty || '90 dias sobre os serviços',
    notes: state.company.defaultNotes || '',
    includePix: !isRecibo,
    pixTarget: 'total',
    signatureDataUrl: '',
    updatedAt: new Date().toISOString()
  };
}

function upsertDocument(docToSave) {
  const cleanDoc = cloneDocument(docToSave);
  cleanDoc.updatedAt = new Date().toISOString();
  if (cleanDoc.status === 'pago' && !cleanDoc.paidAt) {
    cleanDoc.paidAt = getTodayISO();
  }
  const idx = state.documents.findIndex((d) => d.id === cleanDoc.id);
  if (idx >= 0) {
    state.documents[idx] = cleanDoc;
  } else {
    state.documents.unshift(cleanDoc);
  }
  persistState();
  updateNavCounters();
}

function generateDocPix(doc, totals) {
  if (!doc || doc.includePix === false || !state.company.pixKey) return { code: '', valid: false, keyInfo: null };
  const keyInfo = validatePixKey(state.company.pixKey, state.company.pixKeyType || 'auto');
  if (!keyInfo.valid) return { code: '', valid: false, keyInfo };
  try {
    const code = generatePixBrCode({
      key: keyInfo.normalized,
      keyType: keyInfo.type,
      merchantName: state.company.name || 'RECEBEDOR',
      merchantCity: state.company.city || 'BRASIL',
      amount: totals.pixAmount > 0 ? totals.pixAmount : null,
      txid: doc.number || '***'
    });
    return { code, valid: true, keyInfo };
  } catch {
    return { code: '', valid: false, keyInfo };
  }
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fallback abaixo
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

// ============================================================================
// TELA 1: PAINEL (MEU CAIXA)
// ============================================================================
function renderDashboard() {
  const kpis = calculateDashboardKpis(state.documents);

  $('kpiMonthlyRevenue').textContent = formatBRL(kpis.monthlyRevenue);
  $('kpiOpenAmount').textContent = formatBRL(kpis.openAmount);
  $('kpiClosingRate').textContent = `${formatQtyBR(kpis.closingRate)}%`;
  $('kpiAvgTicket').textContent = formatBRL(kpis.averageTicket);

  $('kpiMonthlySub').textContent = `${kpis.counts.pago} documento(s) pago(s) no histórico`;
  $('kpiOpenSub').textContent = `${kpis.counts.pendente + kpis.counts.aprovado} em acompanhamento`;

  $('countAll').textContent = String(kpis.counts.all);
  $('countPendente').textContent = String(kpis.counts.pendente);
  $('countAprovado').textContent = String(kpis.counts.aprovado);
  $('countPago').textContent = String(kpis.counts.pago);

  // Barra visual de conversão
  const totalCount = Math.max(1, kpis.counts.all);
  const pPago = Math.round((kpis.counts.pago / totalCount) * 100);
  const pAprov = Math.round((kpis.counts.aprovado / totalCount) * 100);
  const pPend = Math.max(0, 100 - pPago - pAprov);

  $('conversionLegend').innerHTML = `
    <span class="legend-item"><i class="legend-dot" style="background:#10B981"></i> Pagos (${kpis.counts.pago})</span>
    <span class="legend-item"><i class="legend-dot" style="background:#3B82F6"></i> Aprovados (${kpis.counts.aprovado})</span>
    <span class="legend-item"><i class="legend-dot" style="background:#F59E0B"></i> Pendentes (${kpis.counts.pendente})</span>
  `;

  $('conversionBar').innerHTML =
    kpis.counts.all === 0
      ? ''
      : `
        <div class="conv-seg-pago" style="width:${pPago}%" title="Pagos: ${pPago}%"></div>
        <div class="conv-seg-aprovado" style="width:${pAprov}%" title="Aprovados: ${pAprov}%"></div>
        <div class="conv-seg-pendente" style="width:${pPend}%" title="Pendentes: ${pPend}%"></div>
      `;

  // Filtragem
  const q = dashboardSearch.trim().toLowerCase();
  const filtered = state.documents.filter((doc) => {
    const status = doc.status || (doc.type === 'recibo' ? 'pago' : 'pendente');
    if (dashboardFilter !== 'all' && status !== dashboardFilter) return false;
    if (!q) return true;
    const hay = [
      doc.number,
      doc.clientName,
      doc.clientDocument,
      ...(doc.items || []).map((i) => `${i.name} ${i.description}`)
    ]
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });

  const listEl = $('dashboardDocList');
  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="glass-card empty-state">
        <h3>Nenhum documento encontrado</h3>
        <p class="muted-text">Crie um novo orçamento executivo ou limpe os filtros de busca.</p>
      </div>
    `;
    return;
  }

  const statusLabels = {
    pendente: 'Pendente',
    aprovado: 'Aprovado',
    pago: 'Pago'
  };

  listEl.innerHTML = filtered
    .map((doc) => {
      const totals = calculateDocumentTotals(doc);
      const status = doc.status || (doc.type === 'recibo' ? 'pago' : 'pendente');
      const isRecibo = doc.type === 'recibo';
      const itemCount = (doc.items || []).length;
      const firstItem = doc.items?.[0]?.name || 'Sem itens';

      return `
        <article class="glass-card doc-card">
          <div class="doc-card-top">
            <div>
              <div class="doc-card-meta">
                <span class="mono-tag">${escapeHtml(doc.number)}</span>
                <span class="type-badge ${isRecibo ? 'type-recibo' : 'type-orcamento'}">${isRecibo ? 'Recibo' : 'Orçamento'}</span>
                <span class="status-badge status-${escapeHtml(status)}">${escapeHtml(statusLabels[status] || status)}</span>
                ${doc.convertedToReceipt ? `<span class="mono-tag">Recibo: ${escapeHtml(doc.convertedToReceipt)}</span>` : ''}
              </div>
              <h3 class="doc-client-name">${escapeHtml(doc.clientName || 'Cliente não informado')}</h3>
              <div class="doc-summary-line">
                ${escapeHtml(formatDateBR(doc.date))} • ${itemCount} ${itemCount === 1 ? 'item' : 'itens'} (${escapeHtml(firstItem)})
              </div>
            </div>
            <div class="doc-card-price">
              <div class="doc-price-value tabular">${escapeHtml(formatBRL(totals.total))}</div>
              ${!isRecibo && totals.depositAmount > 0 ? `<div class="doc-price-sub tabular">Sinal ${formatQtyBR(totals.depositPercent)}%: ${escapeHtml(formatBRL(totals.depositAmount))}</div>` : ''}
            </div>
          </div>

          <div class="doc-card-actions">
            <button type="button" class="btn btn-secondary btn-xs" data-doc-action="edit" data-doc-id="${escapeHtml(doc.id)}">Editar</button>
            <button type="button" class="btn btn-ghost btn-xs" data-doc-action="duplicate" data-doc-id="${escapeHtml(doc.id)}">Duplicar</button>
            ${!isRecibo && status === 'pendente' ? `<button type="button" class="btn btn-ghost btn-xs" data-doc-action="approve" data-doc-id="${escapeHtml(doc.id)}">Aprovar</button>` : ''}
            ${!isRecibo ? `<button type="button" class="btn btn-primary btn-xs" data-doc-action="to-receipt" data-doc-id="${escapeHtml(doc.id)}">Virar Recibo Pago</button>` : ''}
            <button type="button" class="btn btn-secondary btn-xs" data-doc-action="whatsapp" data-doc-id="${escapeHtml(doc.id)}">WhatsApp</button>
            <button type="button" class="btn btn-gold btn-xs" data-doc-action="pdf" data-doc-id="${escapeHtml(doc.id)}">PDF</button>
            <button type="button" class="btn btn-danger-ghost btn-xs" data-doc-action="delete" data-doc-id="${escapeHtml(doc.id)}">Excluir</button>
          </div>
        </article>
      `;
    })
    .join('');
}

async function handleDashboardAction(action, docId) {
  const doc = state.documents.find((d) => d.id === docId);
  if (!doc) return;

  if (action === 'edit') {
    activeDoc = cloneDocument(doc);
    navigateTo('editor');
    return;
  }

  if (action === 'duplicate') {
    const copy = cloneDocument(doc);
    copy.id = createId('doc');
    copy.number = nextDocumentNumber(state.documents, copy.type);
    copy.date = getTodayISO();
    copy.status = copy.type === 'recibo' ? 'pago' : 'pendente';
    copy.convertedToReceipt = '';
    copy.items = copy.items.map((it) => ({ ...it, id: createId('itm') }));
    upsertDocument(copy);
    activeDoc = cloneDocument(copy);
    showToast(`Documento duplicado como ${copy.number}.`);
    navigateTo('editor');
    return;
  }

  if (action === 'approve') {
    doc.status = 'aprovado';
    doc.updatedAt = new Date().toISOString();
    persistState();
    renderDashboard();
    showToast(`${doc.number} marcado como Aprovado!`);
    return;
  }

  if (action === 'to-receipt') {
    const receipt = convertQuoteToReceipt(doc, state.documents);
    doc.status = 'aprovado';
    doc.convertedToReceipt = receipt.number;
    doc.updatedAt = new Date().toISOString();
    state.documents.unshift(receipt);
    persistState();
    activeDoc = cloneDocument(receipt);
    updateNavCounters();
    showToast(`Recibo Pago ${receipt.number} gerado com 1 clique!`, 'gold');
    navigateTo('editor');
    return;
  }

  if (action === 'pdf') {
    try {
      const res = downloadDocumentPdf(doc, state.company, { isVip });
      showToast(`PDF ${res.filename} baixado com sucesso!`);
    } catch (err) {
      showToast(err.message || 'Erro ao gerar PDF.', 'error');
    }
    return;
  }

  if (action === 'whatsapp') {
    await triggerWhatsAppShare(doc);
    return;
  }

  if (action === 'delete') {
    if (!window.confirm(`Deseja excluir o documento ${doc.number}? Esta ação não pode ser desfeita.`)) return;
    state.documents = state.documents.filter((d) => d.id !== docId);
    if (activeDoc && activeDoc.id === docId) activeDoc = null;
    persistState();
    renderDashboard();
    updateNavCounters();
    showToast(`${doc.number} removido.`);
  }
}

async function triggerWhatsAppShare(doc) {
  try {
    const res = await shareDocumentPdfWhatsApp(doc, state.company, { isVip });
    if (res.method === 'native-share') {
      showToast('PDF compartilhado diretamente!');
    } else if (res.method === 'fallback') {
      showToast(`PDF ${res.filename} baixado! Abrindo WhatsApp — anexe o arquivo na conversa.`, 'gold');
      window.open(res.waUrl, '_blank', 'noopener,noreferrer');
    }
  } catch (err) {
    showToast(err.message || 'Não foi possível preparar o envio.', 'error');
  }
}

// ============================================================================
// TELA 2: EDITOR A4 SPLIT-SCREEN AO VIVO
// ============================================================================
function populateEditorForm() {
  if (!activeDoc) return;

  // Toggle Orçamento / Recibo
  document.querySelectorAll('#docTypeToggle [data-doc-type]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.docType === activeDoc.type);
  });

  $('editorNumberBadge').textContent = activeDoc.number || 'ORC-2026-001';
  $('edStatus').value = activeDoc.status || 'pendente';
  $('edNumber').value = activeDoc.number || '';
  $('edDate').value = activeDoc.date || getTodayISO();

  // Tema visual A4
  document.querySelectorAll('#pdfThemePicker [data-pdf-theme]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.pdfTheme === (activeDoc.theme || 'obsidian'));
  });

  // Seletor rápido de clientes
  const cliSelect = $('edClientQuickPick');
  cliSelect.innerHTML =
    `<option value="">Selecionar cliente salvo (${state.clients.length})...</option>` +
    state.clients
      .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`)
      .join('');
  cliSelect.value = activeDoc.clientId || '';

  $('edClientName').value = activeDoc.clientName || '';
  $('edClientPhone').value = activeDoc.clientPhone || '';
  $('edClientDoc').value = activeDoc.clientDocument || '';
  $('edClientAddress').value = activeDoc.clientAddress || '';

  // Seletor rápido de catálogo
  const catSelect = $('edCatalogQuickPick');
  catSelect.innerHTML =
    `<option value="">Inserir 1-clique do Catálogo (${state.catalog.length} itens)...</option>` +
    state.catalog
      .map(
        (c) =>
          `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)} — ${escapeHtml(formatBRL(c.unitPrice))}/${escapeHtml(c.unit)}</option>`
      )
      .join('');

  // Render itens
  renderEditorItemsList();

  // Desconto, sinal, Pix
  $('edDiscountValue').value = activeDoc.discountValue || '';
  document.querySelectorAll('#edDiscountTypeToggle [data-disc-type]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.discType === (activeDoc.discountType || 'fixed'));
  });
  $('edDepositPercent').value = activeDoc.depositPercent || '';
  $('edIncludePix').checked = activeDoc.includePix !== false;
  document.querySelectorAll('#edPixTargetToggle [data-pix-target]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.pixTarget === (activeDoc.pixTarget || 'total'));
  });
  updatePixEditorHint();

  // Condições
  $('edValidity').value = activeDoc.validity || '';
  $('edDelivery').value = activeDoc.deliveryTime || '';
  $('edWarranty').value = activeDoc.warranty || '';
  $('edNotes').value = activeDoc.notes || '';

  // Assinatura
  loadSignatureToCanvas(activeDoc.signatureDataUrl || '');
}

function updatePixEditorHint() {
  const hint = $('edPixStatusHint');
  const targetRow = $('edPixTargetRow');
  const includePix = activeDoc?.includePix !== false;
  targetRow?.classList.toggle('hidden', !includePix);

  const check = validatePixKey(state.company.pixKey, state.company.pixKeyType || 'auto');
  if (!hint) return;
  if (check.valid) {
    hint.textContent = `Chave ${check.label} pronta: ${check.formatted}`;
    hint.style.color = '';
  } else {
    hint.textContent = 'Configure sua chave Pix na aba "Empresa & Pix" para ativar o QR Code.';
    hint.style.color = '#F59E0B';
  }
}

function renderEditorItemsList() {
  const container = $('edItemsList');
  if (!activeDoc || !container) return;

  const unitOptionsHtml = (selected) =>
    DOCUMENT_UNITS.map(
      (u) => `<option value="${escapeHtml(u.value)}"${u.value === selected ? ' selected' : ''}>${escapeHtml(u.label)}</option>`
    ).join('');

  container.innerHTML = (activeDoc.items || [])
    .map((item, idx) => {
      const lineTotal = (Math.max(0, Number(item.qty) || 0) * Math.max(0, Number(item.unitPrice) || 0));
      return `
        <div class="item-editor-row" data-item-index="${idx}">
          <div class="item-row-top">
            <input type="text" data-item-field="name" maxlength="140" value="${escapeHtml(item.name)}" placeholder="Nome do serviço ou produto">
            <button type="button" class="btn btn-danger-ghost btn-xs" data-remove-item="${idx}" title="Remover item">✕</button>
          </div>
          <input type="text" class="item-row-desc" data-item-field="description" maxlength="260" value="${escapeHtml(item.description || '')}" placeholder="Detalhamento técnico opcional (aparece abaixo do nome no PDF)">
          <div class="item-row-metrics">
            <input type="number" data-item-field="qty" min="0" step="any" value="${escapeHtml(item.qty)}" aria-label="Quantidade" placeholder="Qtd">
            <select data-item-field="unit" aria-label="Unidade">${unitOptionsHtml(item.unit || 'un')}</select>
            <input type="number" data-item-field="unitPrice" min="0" step="0.01" value="${escapeHtml(item.unitPrice)}" aria-label="Valor unitário" placeholder="Valor R$">
            <div class="item-line-total tabular" data-line-total="${idx}">${escapeHtml(formatBRL(lineTotal))}</div>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderLiveA4Preview() {
  if (!activeDoc) return;
  const paper = $('liveA4Preview');
  if (!paper) return;

  const totals = calculateDocumentTotals(activeDoc);
  const themeId = activeDoc.theme || 'obsidian';
  paper.dataset.a4Theme = themeId;

  const themeObj = PDF_THEMES.find((t) => t.id === themeId) || PDF_THEMES[0];
  $('previewThemeName').textContent = themeObj.name;
  $('edLiveTotalPill').textContent = formatBRL(totals.total);
  $('editorNumberBadge').textContent = activeDoc.number || 'ORC-2026-001';

  const isRecibo = activeDoc.type === 'recibo';
  const status = activeDoc.status || (isRecibo ? 'pago' : 'pendente');
  const statusTextMap = {
    pendente: 'AGUARDANDO APROVAÇÃO',
    aprovado: 'APROVADO',
    pago: 'PAGO / QUITADO'
  };

  const companyMeta = [
    state.company.document ? `CPF/CNPJ: ${state.company.document}` : '',
    state.company.phone ? `WhatsApp: ${state.company.phone}` : '',
    state.company.city ? `${state.company.city}${state.company.state ? `/${state.company.state}` : ''}` : ''
  ]
    .filter(Boolean)
    .join('  •  ');

  const safeLogo = sanitizeDataImageUrl(state.company.logoDataUrl);
  const safeSig = sanitizeDataImageUrl(activeDoc.signatureDataUrl);

  // Pix ao vivo
  const pixRes = generateDocPix(activeDoc, totals);
  let pixCardHtml = '';
  if (pixRes.valid && pixRes.code) {
    const qrSvg = generateQrSvg(pixRes.code, { size: 110, margin: 2, darkColor: '#0B1120', lightColor: '#FFFFFF' });
    const keyDisplay = formatPixKeyDisplay(pixRes.keyInfo.normalized, pixRes.keyInfo.type);
    const pixHeading =
      activeDoc.pixTarget === 'deposit' && totals.depositAmount > 0
        ? `Pague o sinal (${formatBRL(totals.pixAmount)}) com a câmera do banco`
        : `Pague ${totals.pixAmount > 0 ? formatBRL(totals.pixAmount) : 'agora'} com a câmera do banco`;

    pixCardHtml = `
      <div class="a4-pix-card">
        <div class="a4-qr-wrap">${qrSvg}</div>
        <div class="a4-pix-info">
          <span class="a4-pix-pill">PIX INSTANTÂNEO • BACEN</span>
          <div class="a4-pix-title">${escapeHtml(pixHeading)}</div>
          <div class="a4-pix-key">Favorecido: <strong>${escapeHtml(state.company.name || 'Recebedor')}</strong> • Chave ${escapeHtml(pixRes.keyInfo.label)}: ${escapeHtml(keyDisplay)}</div>
          <div class="a4-pix-code">${escapeHtml(pixRes.code)}</div>
        </div>
      </div>
    `;
  }

  const itemsRowsHtml =
    totals.items.length > 0
      ? totals.items
          .map(
            (item, idx) => `
          <tr>
            <td>${String(idx + 1).padStart(2, '0')}</td>
            <td>
              <strong>${escapeHtml(item.name || 'Serviço sem título')}</strong>
              ${item.description ? `<span class="a4-item-desc">${escapeHtml(item.description)}</span>` : ''}
            </td>
            <td class="num">${escapeHtml(formatQtyBR(item.qty))}</td>
            <td class="center">${escapeHtml(item.unit)}</td>
            <td class="num">${escapeHtml(formatBRL(item.unitPrice))}</td>
            <td class="num"><strong>${escapeHtml(formatBRL(item.lineTotal))}</strong></td>
          </tr>
        `
          )
          .join('')
      : `<tr><td colspan="6" style="text-align:center;color:#94A3B8;padding:16px">Adicione itens ou serviços no formulário ao lado.</td></tr>`;

  const clientDetails = [
    activeDoc.clientDocument ? `CPF/CNPJ: ${activeDoc.clientDocument}` : '',
    activeDoc.clientPhone ? `WhatsApp: ${activeDoc.clientPhone}` : ''
  ]
    .filter(Boolean)
    .join('  •  ');

  paper.innerHTML = `
    ${!isVip ? `<div class="a4-demo-watermark" aria-hidden="true"><span>MODO DEMONSTRAÇÃO</span></div>` : ''}
    <div class="a4-header">
      <div class="a4-company-side">
        ${safeLogo ? `<div class="a4-logo-box"><img src="${safeLogo}" alt="Logo da empresa"></div>` : ''}
        <div>
          <div class="a4-company-name">${escapeHtml(state.company.name || 'Sua Empresa')}</div>
          ${state.company.specialty ? `<div class="a4-company-spec">${escapeHtml(state.company.specialty)}</div>` : ''}
          ${companyMeta ? `<div class="a4-company-meta">${escapeHtml(companyMeta)}</div>` : ''}
        </div>
      </div>
      <div class="a4-doc-side">
        <div class="a4-doc-label">${isRecibo ? 'RECIBO DE PAGAMENTO' : 'PROPOSTA / ORÇAMENTO'}</div>
        <div class="a4-doc-number">${escapeHtml(activeDoc.number || 'ORC-2026-001')}</div>
        <div class="a4-doc-date">Emissão: ${escapeHtml(formatDateBR(activeDoc.date))}</div>
        <span class="a4-status-pill a4-status-${escapeHtml(status)}">${escapeHtml(statusTextMap[status] || 'PENDENTE')}</span>
      </div>
    </div>

    <div class="a4-body">
      <div class="a4-client-card">
        <div class="a4-section-kicker">${isRecibo ? 'Recebemos de (Cliente)' : 'Preparado para (Cliente)'}</div>
        <div class="a4-client-name">${escapeHtml(activeDoc.clientName || 'Nome do cliente')}</div>
        ${clientDetails ? `<div class="a4-client-details">${escapeHtml(clientDetails)}</div>` : ''}
        ${activeDoc.clientAddress ? `<div class="a4-client-details">Endereço: ${escapeHtml(activeDoc.clientAddress)}</div>` : ''}
      </div>

      ${
        isRecibo
          ? `<div class="a4-receipt-banner">Declaramos ter recebido de <strong>${escapeHtml(activeDoc.clientName || 'Cliente')}</strong> a importância líquida de <strong>${escapeHtml(formatBRL(totals.total))}</strong>, referente aos itens discriminados abaixo${activeDoc.sourceQuoteNumber ? ` (origem: ${escapeHtml(activeDoc.sourceQuoteNumber)})` : ''}, dando plena e geral quitação.</div>`
          : ''
      }

      <div class="a4-table-wrap">
        <table class="a4-table">
          <thead>
            <tr>
              <th style="width:24px">#</th>
              <th>Descrição do Serviço / Item</th>
              <th class="num">Qtd</th>
              <th class="center">Un</th>
              <th class="num">Unitário</th>
              <th class="num">Subtotal</th>
            </tr>
          </thead>
          <tbody>${itemsRowsHtml}</tbody>
        </table>
      </div>

      <div class="a4-summary-grid">
        <div>
          <div class="a4-section-kicker">Condições &amp; Observações</div>
          <div class="a4-cond-list">
            ${!isRecibo && activeDoc.validity ? `<div><strong>Validade:</strong> ${escapeHtml(activeDoc.validity)}</div>` : ''}
            ${activeDoc.deliveryTime ? `<div><strong>Prazo:</strong> ${escapeHtml(activeDoc.deliveryTime)}</div>` : ''}
            ${activeDoc.warranty ? `<div><strong>Garantia:</strong> ${escapeHtml(activeDoc.warranty)}</div>` : ''}
          </div>
          ${activeDoc.notes ? `<div class="a4-notes-text">${escapeHtml(activeDoc.notes)}</div>` : ''}
        </div>

        <div class="a4-totals-box">
          <div class="a4-subtotals">
            <div class="a4-subtotals-row">
              <span>Subtotal</span>
              <strong class="tabular">${escapeHtml(formatBRL(totals.subtotal))}</strong>
            </div>
            ${
              totals.discountAmount > 0
                ? `<div class="a4-subtotals-row" style="color:#B45309">
                    <span>Desconto${totals.discountType === 'percent' ? ` (${formatQtyBR(totals.discountValue)}%)` : ''}</span>
                    <strong class="tabular">- ${escapeHtml(formatBRL(totals.discountAmount))}</strong>
                  </div>`
                : ''
            }
          </div>

          <div class="a4-total-highlight">
            <span class="a4-total-label">${isRecibo ? 'VALOR TOTAL RECEBIDO' : 'INVESTIMENTO TOTAL'}</span>
            <span class="a4-total-amount">${escapeHtml(formatBRL(totals.total))}</span>
          </div>

          ${
            !isRecibo && totals.depositAmount > 0
              ? `<div class="a4-deposit-box">
                  <div class="a4-subtotals-row">
                    <strong>Sinal / Entrada (${formatQtyBR(totals.depositPercent)}%)</strong>
                    <strong class="tabular">${escapeHtml(formatBRL(totals.depositAmount))}</strong>
                  </div>
                  <div class="a4-subtotals-row" style="opacity:0.82">
                    <span>Saldo na entrega</span>
                    <span class="tabular">${escapeHtml(formatBRL(totals.remainingAmount))}</span>
                  </div>
                </div>`
              : ''
          }
        </div>
      </div>

      ${pixCardHtml}

      <div class="a4-signature-row">
        <div class="a4-signature-box">
          ${safeSig ? `<img class="a4-signature-img" src="${safeSig}" alt="Assinatura digital">` : '<div style="height:26px"></div>'}
          <div class="a4-signature-line">${escapeHtml(state.company.name || 'Responsável Técnico')}</div>
          <div class="a4-signature-sub">${escapeHtml(state.company.document ? `CPF/CNPJ: ${state.company.document}` : 'Assinatura Digital')}</div>
        </div>
      </div>
    </div>

    ${!isVip ? `<div class="a4-demo-footer-strip">MODO DEMONSTRAÇÃO — ADQUIRA O ACESSO VITALÍCIO PARA REMOVER ESTA FAIXA</div>` : ''}
  `;
}

// ============================================================================
// CANVAS DE ASSINATURA DIGITAL (TOUCH + MOUSE)
// ============================================================================
function initSignaturePad() {
  const canvas = $('signatureCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  const getCoords = (evt) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (evt.clientX - rect.left) * scaleX,
      y: (evt.clientY - rect.top) * scaleY
    };
  };

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    sigDrawing = true;
    sigHasStrokes = true;
    $('signaturePlaceholder')?.classList.add('hidden');
    const pt = getCoords(e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.strokeStyle = '#0B1120';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!sigDrawing) return;
    e.preventDefault();
    const pt = getCoords(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  });

  const finishStroke = () => {
    if (!sigDrawing) return;
    sigDrawing = false;
    ctx.closePath();
    if (activeDoc && sigHasStrokes) {
      activeDoc.signatureDataUrl = canvas.toDataURL('image/png');
      renderLiveA4Preview();
    }
  };

  canvas.addEventListener('pointerup', finishStroke);
  canvas.addEventListener('pointercancel', finishStroke);
}

function clearSignatureCanvas() {
  const canvas = $('signatureCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  sigHasStrokes = false;
  $('signaturePlaceholder')?.classList.remove('hidden');
  if (activeDoc) {
    activeDoc.signatureDataUrl = '';
    renderLiveA4Preview();
  }
}

function loadSignatureToCanvas(dataUrl) {
  const canvas = $('signatureCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const safe = sanitizeDataImageUrl(dataUrl);
  if (!safe) {
    sigHasStrokes = false;
    $('signaturePlaceholder')?.classList.remove('hidden');
    return;
  }
  const img = new Image();
  img.onload = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    sigHasStrokes = true;
    $('signaturePlaceholder')?.classList.add('hidden');
  };
  img.src = safe;
}

// ============================================================================
// TELA 3: CATÁLOGO CRUD
// ============================================================================
function renderCatalogView() {
  const q = catalogSearch.trim().toLowerCase();
  const list = state.catalog.filter((item) => {
    if (!q) return true;
    return `${item.name} ${item.description} ${item.category}`.toLowerCase().includes(q);
  });

  const el = $('catalogList');
  if (list.length === 0) {
    el.innerHTML = `<div class="glass-card empty-state"><h3>Nenhum serviço encontrado</h3><p class="muted-text">Cadastre seus serviços frequentes no formulário ao lado.</p></div>`;
    return;
  }

  el.innerHTML = list
    .map(
      (item) => `
      <article class="glass-card entity-card">
        <div style="flex:1;min-width:200px">
          <div class="doc-card-meta">
            <span class="mono-tag">${escapeHtml(item.category || 'Serviços')}</span>
            <span class="type-badge type-orcamento">${escapeHtml(item.unit)}</span>
          </div>
          <h3 class="entity-title">${escapeHtml(item.name)}</h3>
          ${item.description ? `<div class="entity-meta">${escapeHtml(item.description)}</div>` : ''}
        </div>
        <div class="entity-right">
          <div class="entity-price tabular">${escapeHtml(formatBRL(item.unitPrice))}</div>
          <div class="inline-actions">
            <button type="button" class="btn btn-primary btn-xs" data-cat-action="use" data-cat-id="${escapeHtml(item.id)}">+ Usar no Orçamento</button>
            <button type="button" class="btn btn-secondary btn-xs" data-cat-action="edit" data-cat-id="${escapeHtml(item.id)}">Editar</button>
            <button type="button" class="btn btn-danger-ghost btn-xs" data-cat-action="delete" data-cat-id="${escapeHtml(item.id)}">Excluir</button>
          </div>
        </div>
      </article>
    `
    )
    .join('');
}

function resetCatalogForm() {
  $('catId').value = '';
  $('catName').value = '';
  $('catDesc').value = '';
  $('catCategory').value = 'Serviços';
  $('catUnit').value = 'serv';
  $('catPrice').value = '';
  $('catalogFormTitle').textContent = 'Cadastrar Item no Catálogo';
  $('catSubmitBtn').textContent = 'Salvar no Catálogo';
  $('btnCancelCatalogEdit').classList.add('hidden');
}

// ============================================================================
// TELA 4: CLIENTES MINI-CRM
// ============================================================================
function renderClientsView() {
  const q = clientSearch.trim().toLowerCase();
  const list = state.clients.filter((c) => {
    if (!q) return true;
    return `${c.name} ${c.phone} ${c.document} ${c.address}`.toLowerCase().includes(q);
  });

  const el = $('clientsList');
  if (list.length === 0) {
    el.innerHTML = `<div class="glass-card empty-state"><h3>Nenhum cliente encontrado</h3><p class="muted-text">Cadastre seus clientes para preencher orçamentos em 1 clique.</p></div>`;
    return;
  }

  el.innerHTML = list
    .map((cli) => {
      const clientDocs = state.documents.filter(
        (d) => d.clientId === cli.id || (d.clientName && d.clientName.trim().toLowerCase() === cli.name.trim().toLowerCase())
      );
      const closedValue = clientDocs.reduce((acc, d) => {
        if (d.status === 'pago' || d.status === 'aprovado') {
          return acc + calculateDocumentTotals(d).total;
        }
        return acc;
      }, 0);

      return `
        <article class="glass-card entity-card">
          <div style="flex:1;min-width:210px">
            <h3 class="entity-title">${escapeHtml(cli.name)}</h3>
            <div class="entity-meta">
              ${escapeHtml([cli.phone, cli.document].filter(Boolean).join('  •  ') || 'Sem contato cadastrado')}
            </div>
            ${cli.address ? `<div class="entity-meta">${escapeHtml(cli.address)}</div>` : ''}
            ${cli.notes ? `<div class="entity-meta" style="margin-top:4px;opacity:0.85">Nota: ${escapeHtml(cli.notes)}</div>` : ''}
          </div>
          <div class="entity-right">
            <div class="entity-price tabular">${escapeHtml(formatBRL(closedValue))}</div>
            <div class="entity-meta">${clientDocs.length} documento(s)</div>
            <div class="inline-actions">
              <button type="button" class="btn btn-primary btn-xs" data-cli-action="quote" data-cli-id="${escapeHtml(cli.id)}">Novo Orçamento</button>
              <button type="button" class="btn btn-secondary btn-xs" data-cli-action="edit" data-cli-id="${escapeHtml(cli.id)}">Editar</button>
              <button type="button" class="btn btn-danger-ghost btn-xs" data-cli-action="delete" data-cli-id="${escapeHtml(cli.id)}">Excluir</button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');
}

function resetClientForm() {
  $('cliId').value = '';
  $('cliName').value = '';
  $('cliPhone').value = '';
  $('cliDoc').value = '';
  $('cliAddress').value = '';
  $('cliNotes').value = '';
  $('clientFormTitle').textContent = 'Cadastrar Cliente';
  $('cliSubmitBtn').textContent = 'Salvar Cliente';
  $('btnCancelClientEdit').classList.add('hidden');
}

// ============================================================================
// TELA 5: EMPRESA & PIX + LOGO RESIZE + BACKUP
// ============================================================================
function populateCompanyForm() {
  const c = state.company;
  $('compName').value = c.name || '';
  $('compSpecialty').value = c.specialty || '';
  $('compDoc').value = c.document || '';
  $('compPhone').value = c.phone || '';
  $('compCity').value = c.city || '';
  $('compState').value = c.state || '';
  $('compPixType').value = c.pixKeyType || 'auto';
  $('compPixKey').value = c.pixKey || '';
  $('compDefValidity').value = c.defaultValidity || '';
  $('compDefDelivery').value = c.defaultDelivery || '';
  $('compDefWarranty').value = c.defaultWarranty || '';
  $('compDefNotes').value = c.defaultNotes || '';

  renderCompanyLogoPreview();
  renderCompanyPixValidator();
  renderCompanyVipPanel();
}

function renderCompanyLogoPreview() {
  const box = $('companyLogoPreview');
  if (!box) return;
  const safeLogo = sanitizeDataImageUrl(state.company.logoDataUrl);
  box.innerHTML = safeLogo
    ? `<img src="${safeLogo}" alt="Logo da empresa">`
    : `<span class="logo-empty-text">LOGO</span>`;
}

function renderCompanyPixValidator() {
  const key = $('compPixKey')?.value || '';
  const type = $('compPixType')?.value || 'auto';
  const badge = $('compPixValidationBadge');
  const box = $('compPixPreviewBox');
  if (!badge || !box) return;

  const check = validatePixKey(key, type);
  if (check.valid) {
    badge.textContent = `✓ Válida (${check.label})`;
    badge.classList.remove('is-invalid');
    try {
      const sampleCode = generatePixBrCode({
        key: check.normalized,
        keyType: check.type,
        merchantName: $('compName')?.value || state.company.name || 'RECEBEDOR',
        merchantCity: $('compCity')?.value || state.company.city || 'BRASIL',
        amount: 100,
        txid: 'TESTEORCA'
      });
      const miniSvg = generateQrSvg(sampleCode, { size: 80, margin: 2 });
      box.innerHTML = `
        <div class="pix-mini-qr">${miniSvg}</div>
        <div style="min-width:0">
          <strong style="display:block;font-size:0.86rem;color:var(--emerald)">Pix BACEN Pronto para Receber</strong>
          <div class="muted-text">Chave normalizada: <code style="word-break:break-all">${escapeHtml(check.formatted)}</code></div>
          <div class="muted-text" style="font-size:0.74rem;margin-top:4px">QR Code de teste (R$ 100,00) com CRC16-CCITT validado.</div>
        </div>
      `;
    } catch (err) {
      box.innerHTML = `<div class="muted-text">${escapeHtml(err.message)}</div>`;
    }
  } else {
    badge.textContent = 'Chave inválida / vazia';
    badge.classList.add('is-invalid');
    box.innerHTML = `<div class="muted-text">${escapeHtml(check.error || 'Digite uma chave Pix válida para ativar o QR Code nos orçamentos.')}</div>`;
  }
}

function renderCompanyVipPanel() {
  const panel = $('companyVipStatusPanel');
  if (!panel) return;
  if (isVip) {
    panel.innerHTML = `
      <div>
        <strong style="color:var(--emerald);display:block;font-size:0.98rem">★ Licença Vitalícia ORÇA.PRO Ativa</strong>
        <p class="muted-text">Todos os seus PDFs A4 são gerados 100% limpos com a sua marca e zero marca d'água.</p>
      </div>
    `;
  } else {
    panel.innerHTML = `
      <div>
        <strong style="color:var(--gold);display:block;font-size:0.96rem">Modo Demonstração Ativo</strong>
        <p class="muted-text">Todas as telas funcionam 100%. Ative seu código Kiwify para remover a faixa de demonstração dos PDFs.</p>
      </div>
      <div class="inline-actions">
        <button type="button" class="btn btn-gold btn-sm" id="btnCompanyOpenVip">Inserir Código VIP</button>
        <a class="btn btn-secondary btn-sm" href="../index.html#oferta">Adquirir Acesso Vitalício</a>
      </div>
    `;
    $('btnCompanyOpenVip')?.addEventListener('click', () => openVipModal());
  }
}

function saveCompanyFromForm(silent = false) {
  state.company.name = $('compName').value.trim();
  state.company.specialty = $('compSpecialty').value.trim();
  state.company.document = $('compDoc').value.trim();
  state.company.phone = $('compPhone').value.trim();
  state.company.city = $('compCity').value.trim();
  state.company.state = $('compState').value.trim().toUpperCase();
  state.company.pixKeyType = $('compPixType').value;
  state.company.pixKey = $('compPixKey').value.trim();
  state.company.defaultValidity = $('compDefValidity').value.trim();
  state.company.defaultDelivery = $('compDefDelivery').value.trim();
  state.company.defaultWarranty = $('compDefWarranty').value.trim();
  state.company.defaultNotes = $('compDefNotes').value.trim();
  persistState();
  renderCompanyPixValidator();
  if (!silent) showToast('Configurações da empresa e chave Pix salvas!');
}

function handleLogoUpload(file) {
  if (!file) return;
  if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
    showToast('Envie uma imagem PNG, JPG ou WebP.', 'error');
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const MAX_DIM = 320;
      let w = img.width;
      let h = img.height;
      if (w > MAX_DIM || h > MAX_DIM) {
        const scale = Math.min(MAX_DIM / w, MAX_DIM / h);
        w = Math.max(1, Math.round(w * scale));
        h = Math.max(1, Math.round(h * scale));
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);

      // Mantém PNG se transparente/pequeno, ou JPEG 0.88 se ficar grande
      let dataUrl = canvas.toDataURL('image/png');
      if (dataUrl.length > 180_000) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.88);
      }
      state.company.logoDataUrl = dataUrl;
      persistState();
      renderCompanyLogoPreview();
      showToast('Logo otimizada e salva com sucesso!');
    };
    img.onerror = () => showToast('Não foi possível ler a imagem selecionada.', 'error');
    img.src = String(reader.result || '');
  };
  reader.readAsDataURL(file);
}

// ============================================================================
// REGISTRO DE EVENTOS & BOOTSTRAP
// ============================================================================
function bindEvents() {
  // Navegação sidebar + bottom bar
  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.nav));
  });

  // Novo orçamento (atalhos)
  const startNewQuote = () => {
    activeDoc = createBlankDocument('orcamento');
    navigateTo('editor');
  };
  $('sidebarNewQuoteBtn')?.addEventListener('click', startNewQuote);
  $('mobileNewQuoteBtn')?.addEventListener('click', startNewQuote);
  $('dashNewQuoteBtn')?.addEventListener('click', startNewQuote);

  // Toggle tema Claro / Escuro
  const toggleTheme = () => applyUiTheme(state.uiTheme === 'dark' ? 'light' : 'dark');
  $('themeToggleDesktop')?.addEventListener('click', toggleTheme);
  $('themeToggleMobile')?.addEventListener('click', toggleTheme);

  // Botões licença VIP
  $('sidebarLicenseBtn')?.addEventListener('click', () => {
    if (isVip) {
      showToast('Sua Licença Vitalícia ORÇA.PRO está ativa neste dispositivo!', 'gold');
    } else {
      openVipModal();
    }
  });
  $('mobileLicenseBtn')?.addEventListener('click', () => {
    if (isVip) showToast('Acesso Vitalício ativo!', 'gold');
    else openVipModal();
  });
  $('btnOpenVipFromBar')?.addEventListener('click', () => openVipModal());

  // Modal VIP
  $('vipModalClose')?.addEventListener('click', closeVipModal);
  $('btnContinueDemo')?.addEventListener('click', () => {
    closeVipModal();
    showToast('Modo Demonstração liberado — explore todas as 5 telas!');
  });
  $('vipActivationForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = $('vipCodeInput').value;
    const errEl = $('vipCodeError');
    const check = await verifyVipCode(code);
    if (check.valid) {
      errEl.classList.add('hidden');
      saveVipState(check.hash);
      closeVipModal();
      showToast('Licença Vitalícia ativada! Todos os PDFs agora saem 100% sem marca d\'água.', 'gold');
    } else {
      errEl.textContent = 'Código não reconhecido. Confira o código recebido no e-mail da Kiwify.';
      errEl.classList.remove('hidden');
    }
  });

  // Modal de instalação PWA
  const openInstallModal = () => $('installModal')?.classList.remove('hidden');
  const closeInstallModal = () => $('installModal')?.classList.add('hidden');
  $('dashInstallHintBtn')?.addEventListener('click', openInstallModal);
  $('installModalClose')?.addEventListener('click', closeInstallModal);
  $('btnCloseInstallModal')?.addEventListener('click', closeInstallModal);
  const triggerNativeInstall = async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    if (choice?.outcome === 'accepted') {
      showToast('ORÇA.PRO instalado na sua tela inicial!', 'gold');
    }
    deferredInstallPrompt = null;
    $('installPwaBtn')?.classList.add('hidden');
    $('btnTriggerNativeInstall')?.classList.add('hidden');
    closeInstallModal();
  };
  $('installPwaBtn')?.addEventListener('click', triggerNativeInstall);
  $('btnTriggerNativeInstall')?.addEventListener('click', triggerNativeInstall);

  // Dashboard busca, filtros e delegação de ações
  $('docSearchInput')?.addEventListener('input', (e) => {
    dashboardSearch = e.target.value;
    renderDashboard();
  });
  $('docFilterPills')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-filter]');
    if (!btn) return;
    dashboardFilter = btn.dataset.filter;
    document.querySelectorAll('#docFilterPills [data-filter]').forEach((b) => {
      b.classList.toggle('is-active', b === btn);
    });
    renderDashboard();
  });
  $('dashboardDocList')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-doc-action]');
    if (!btn) return;
    handleDashboardAction(btn.dataset.docAction, btn.dataset.docId);
  });

  // Editor: Alternador mobile Editar / Ver PDF
  $('mobileEditorModeToggle')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-editor-pane]');
    if (!btn) return;
    const pane = btn.dataset.editorPane;
    $('editorSplit').dataset.mobilePane = pane;
    document.querySelectorAll('#mobileEditorModeToggle [data-editor-pane]').forEach((b) => {
      b.classList.toggle('is-active', b === btn);
    });
  });

  // Editor: Toggle Orçamento / Recibo
  $('docTypeToggle')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-doc-type]');
    if (!btn || !activeDoc) return;
    const nextType = btn.dataset.docType;
    if (activeDoc.type === nextType) return;
    activeDoc.type = nextType;
    if (nextType === 'recibo') {
      if (String(activeDoc.number).startsWith('ORC-')) {
        activeDoc.number = nextDocumentNumber(state.documents, 'recibo');
      }
      activeDoc.status = 'pago';
    } else {
      if (String(activeDoc.number).startsWith('REC-')) {
        activeDoc.number = nextDocumentNumber(state.documents, 'orcamento');
      }
      if (activeDoc.status === 'pago') activeDoc.status = 'pendente';
    }
    populateEditorForm();
    renderLiveA4Preview();
  });

  // Editor: Tema visual A4
  $('pdfThemePicker')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pdf-theme]');
    if (!btn || !activeDoc) return;
    activeDoc.theme = btn.dataset.pdfTheme;
    document.querySelectorAll('#pdfThemePicker [data-pdf-theme]').forEach((b) => {
      b.classList.toggle('is-active', b === btn);
    });
    renderLiveA4Preview();
  });

  // Editor: Campos simples em tempo real
  const bindDocField = (id, key, transform = (v) => v) => {
    const el = $(id);
    if (!el) return;
    const handler = () => {
      if (!activeDoc) return;
      activeDoc[key] = transform(el.value);
      renderLiveA4Preview();
    };
    el.addEventListener('input', handler);
    el.addEventListener('change', handler);
  };

  bindDocField('edNumber', 'number');
  bindDocField('edDate', 'date');
  bindDocField('edStatus', 'status');
  bindDocField('edClientName', 'clientName');
  bindDocField('edClientPhone', 'clientPhone');
  bindDocField('edClientDoc', 'clientDocument');
  bindDocField('edClientAddress', 'clientAddress');
  bindDocField('edDiscountValue', 'discountValue', (v) => Math.max(0, Number(v) || 0));
  bindDocField('edDepositPercent', 'depositPercent', (v) => Math.min(100, Math.max(0, Number(v) || 0)));
  bindDocField('edValidity', 'validity');
  bindDocField('edDelivery', 'deliveryTime');
  bindDocField('edWarranty', 'warranty');
  bindDocField('edNotes', 'notes');

  // Editor: Selecionar cliente salvo
  $('edClientQuickPick')?.addEventListener('change', (e) => {
    if (!activeDoc) return;
    const cli = state.clients.find((c) => c.id === e.target.value);
    if (!cli) return;
    activeDoc.clientId = cli.id;
    activeDoc.clientName = cli.name;
    activeDoc.clientPhone = cli.phone;
    activeDoc.clientDocument = cli.document;
    activeDoc.clientAddress = cli.address;
    $('edClientName').value = cli.name;
    $('edClientPhone').value = cli.phone;
    $('edClientDoc').value = cli.document;
    $('edClientAddress').value = cli.address;
    renderLiveA4Preview();
  });

  // Editor: Salvar cliente atual no CRM
  $('btnSaveClientFromEditor')?.addEventListener('click', () => {
    if (!activeDoc || !activeDoc.clientName.trim()) {
      showToast('Preencha o nome do cliente antes de salvar no CRM.', 'error');
      return;
    }
    const existing = state.clients.find(
      (c) => c.id === activeDoc.clientId || c.name.trim().toLowerCase() === activeDoc.clientName.trim().toLowerCase()
    );
    if (existing) {
      existing.name = activeDoc.clientName.trim();
      existing.phone = activeDoc.clientPhone.trim();
      existing.document = activeDoc.clientDocument.trim();
      existing.address = activeDoc.clientAddress.trim();
      activeDoc.clientId = existing.id;
    } else {
      const created = {
        id: createId('cli'),
        name: activeDoc.clientName.trim(),
        phone: activeDoc.clientPhone.trim(),
        document: activeDoc.clientDocument.trim(),
        address: activeDoc.clientAddress.trim(),
        notes: ''
      };
      state.clients.unshift(created);
      activeDoc.clientId = created.id;
    }
    persistState();
    updateNavCounters();
    populateEditorForm();
    showToast('Cliente salvo na sua carteira CRM!');
  });

  // Editor: Itens dinâmicos
  $('btnAddItemRow')?.addEventListener('click', () => {
    if (!activeDoc) return;
    activeDoc.items.push({ id: createId('itm'), name: '', description: '', qty: 1, unit: 'serv', unitPrice: 0 });
    renderEditorItemsList();
    renderLiveA4Preview();
  });

  $('btnInsertCatalogItem')?.addEventListener('click', () => {
    if (!activeDoc) return;
    const catId = $('edCatalogQuickPick').value;
    const catItem = state.catalog.find((c) => c.id === catId);
    if (!catItem) {
      showToast('Selecione um serviço no menu do catálogo primeiro.', 'error');
      return;
    }
    // Se houver apenas 1 item vazio inicial, substitui ele
    if (activeDoc.items.length === 1 && !activeDoc.items[0].name.trim() && Number(activeDoc.items[0].unitPrice) === 0) {
      activeDoc.items[0] = {
        id: createId('itm'),
        name: catItem.name,
        description: catItem.description || '',
        qty: 1,
        unit: catItem.unit || 'serv',
        unitPrice: Number(catItem.unitPrice) || 0
      };
    } else {
      activeDoc.items.push({
        id: createId('itm'),
        name: catItem.name,
        description: catItem.description || '',
        qty: 1,
        unit: catItem.unit || 'serv',
        unitPrice: Number(catItem.unitPrice) || 0
      });
    }
    $('edCatalogQuickPick').value = '';
    renderEditorItemsList();
    renderLiveA4Preview();
    showToast(`"${catItem.name}" adicionado ao orçamento.`);
  });

  $('edItemsList')?.addEventListener('input', (e) => {
    if (!activeDoc) return;
    const row = e.target.closest('.item-editor-row');
    const field = e.target.dataset.itemField;
    if (!row || !field) return;
    const idx = Number(row.dataset.itemIndex);
    const item = activeDoc.items[idx];
    if (!item) return;

    if (field === 'qty' || field === 'unitPrice') {
      item[field] = Math.max(0, Number(e.target.value) || 0);
    } else {
      item[field] = e.target.value;
    }

    const lineTotalEl = row.querySelector(`[data-line-total="${idx}"]`);
    if (lineTotalEl) {
      lineTotalEl.textContent = formatBRL((Number(item.qty) || 0) * (Number(item.unitPrice) || 0));
    }
    renderLiveA4Preview();
  });

  $('edItemsList')?.addEventListener('change', (e) => {
    if (!activeDoc) return;
    const row = e.target.closest('.item-editor-row');
    const field = e.target.dataset.itemField;
    if (!row || field !== 'unit') return;
    const idx = Number(row.dataset.itemIndex);
    if (activeDoc.items[idx]) {
      activeDoc.items[idx].unit = e.target.value;
      renderLiveA4Preview();
    }
  });

  $('edItemsList')?.addEventListener('click', (e) => {
    const removeBtn = e.target.closest('[data-remove-item]');
    if (!removeBtn || !activeDoc) return;
    const idx = Number(removeBtn.dataset.removeItem);
    if (activeDoc.items.length <= 1) {
      activeDoc.items[0] = { id: createId('itm'), name: '', description: '', qty: 1, unit: 'serv', unitPrice: 0 };
    } else {
      activeDoc.items.splice(idx, 1);
    }
    renderEditorItemsList();
    renderLiveA4Preview();
  });

  // Editor: Desconto R$/%, Sinal rápido, Pix toggle
  $('edDiscountTypeToggle')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-disc-type]');
    if (!btn || !activeDoc) return;
    activeDoc.discountType = btn.dataset.discType;
    document.querySelectorAll('#edDiscountTypeToggle [data-disc-type]').forEach((b) => {
      b.classList.toggle('is-active', b === btn);
    });
    renderLiveA4Preview();
  });

  document.querySelectorAll('[data-deposit]').forEach((chip) => {
    chip.addEventListener('click', () => {
      if (!activeDoc) return;
      const pct = Number(chip.dataset.deposit) || 0;
      activeDoc.depositPercent = pct;
      $('edDepositPercent').value = pct || '';
      if (pct > 0) activeDoc.pixTarget = 'deposit';
      else activeDoc.pixTarget = 'total';
      document.querySelectorAll('#edPixTargetToggle [data-pix-target]').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.pixTarget === activeDoc.pixTarget);
      });
      renderLiveA4Preview();
    });
  });

  $('edIncludePix')?.addEventListener('change', (e) => {
    if (!activeDoc) return;
    activeDoc.includePix = e.target.checked;
    updatePixEditorHint();
    renderLiveA4Preview();
  });

  $('edPixTargetToggle')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pix-target]');
    if (!btn || !activeDoc) return;
    activeDoc.pixTarget = btn.dataset.pixTarget;
    document.querySelectorAll('#edPixTargetToggle [data-pix-target]').forEach((b) => {
      b.classList.toggle('is-active', b === btn);
    });
    renderLiveA4Preview();
  });

  $('btnClearSignature')?.addEventListener('click', clearSignatureCanvas);

  // Editor: Ações principais (Salvar, PDF, WhatsApp, Copiar Pix, Imprimir)
  const saveCurrentEditor = () => {
    if (!activeDoc) return;
    upsertDocument(activeDoc);
    showToast(`${activeDoc.number} salvo no seu painel!`);
  };
  $('btnSaveDoc')?.addEventListener('click', saveCurrentEditor);
  $('btnSaveDocBottom')?.addEventListener('click', saveCurrentEditor);

  const downloadCurrentPdf = () => {
    if (!activeDoc) return;
    upsertDocument(activeDoc);
    try {
      const res = downloadDocumentPdf(activeDoc, state.company, { isVip });
      showToast(`PDF A4 ${res.filename} gerado e baixado!`);
    } catch (err) {
      showToast(err.message || 'Erro ao gerar PDF.', 'error');
    }
  };
  $('btnDownloadPdf')?.addEventListener('click', downloadCurrentPdf);
  $('btnDownloadPdfBottom')?.addEventListener('click', downloadCurrentPdf);

  const shareCurrentWhatsApp = async () => {
    if (!activeDoc) return;
    upsertDocument(activeDoc);
    await triggerWhatsAppShare(activeDoc);
  };
  $('btnSendWhatsApp')?.addEventListener('click', shareCurrentWhatsApp);
  $('btnSendWhatsAppBottom')?.addEventListener('click', shareCurrentWhatsApp);

  $('btnCopyPixEditor')?.addEventListener('click', async () => {
    if (!activeDoc) return;
    const totals = calculateDocumentTotals(activeDoc);
    const pix = generateDocPix({ ...activeDoc, includePix: true }, totals);
    if (!pix.valid || !pix.code) {
      showToast('Configure uma chave Pix válida em "Empresa & Pix" primeiro.', 'error');
      return;
    }
    const ok = await copyTextToClipboard(pix.code);
    showToast(ok ? `Pix Copia e Cola (${formatBRL(totals.pixAmount)}) copiado!` : 'Não foi possível copiar.', ok ? 'success' : 'error');
  });

  $('btnPrintA4')?.addEventListener('click', () => {
    if (!activeDoc) return;
    upsertDocument(activeDoc);
    window.print();
  });

  // Catálogo eventos
  $('btnOpenNewCatalog')?.addEventListener('click', () => {
    resetCatalogForm();
    $('catName')?.focus();
  });
  $('btnCancelCatalogEdit')?.addEventListener('click', resetCatalogForm);
  $('catalogSearchInput')?.addEventListener('input', (e) => {
    catalogSearch = e.target.value;
    renderCatalogView();
  });
  $('catalogForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = $('catId').value;
    const payload = {
      id: id || createId('cat'),
      name: $('catName').value.trim(),
      description: $('catDesc').value.trim(),
      category: $('catCategory').value.trim() || 'Serviços',
      unit: $('catUnit').value || 'serv',
      unitPrice: Math.max(0, Number($('catPrice').value) || 0)
    };
    if (!payload.name) return;

    if (id) {
      const idx = state.catalog.findIndex((c) => c.id === id);
      if (idx >= 0) state.catalog[idx] = payload;
      showToast('Item do catálogo atualizado!');
    } else {
      state.catalog.unshift(payload);
      showToast('Item adicionado ao catálogo!');
    }
    persistState();
    resetCatalogForm();
    renderCatalogView();
    updateNavCounters();
  });
  $('catalogList')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cat-action]');
    if (!btn) return;
    const item = state.catalog.find((c) => c.id === btn.dataset.catId);
    if (!item) return;

    if (btn.dataset.catAction === 'use') {
      if (!activeDoc) activeDoc = createBlankDocument('orcamento');
      if (activeDoc.items.length === 1 && !activeDoc.items[0].name.trim() && Number(activeDoc.items[0].unitPrice) === 0) {
        activeDoc.items[0] = {
          id: createId('itm'),
          name: item.name,
          description: item.description || '',
          qty: 1,
          unit: item.unit || 'serv',
          unitPrice: Number(item.unitPrice) || 0
        };
      } else {
        activeDoc.items.push({
          id: createId('itm'),
          name: item.name,
          description: item.description || '',
          qty: 1,
          unit: item.unit || 'serv',
          unitPrice: Number(item.unitPrice) || 0
        });
      }
      showToast(`"${item.name}" inserido no orçamento!`);
      navigateTo('editor');
    } else if (btn.dataset.catAction === 'edit') {
      $('catId').value = item.id;
      $('catName').value = item.name;
      $('catDesc').value = item.description || '';
      $('catCategory').value = item.category || 'Serviços';
      $('catUnit').value = item.unit || 'serv';
      $('catPrice').value = item.unitPrice;
      $('catalogFormTitle').textContent = 'Editando Item do Catálogo';
      $('catSubmitBtn').textContent = 'Salvar Alterações';
      $('btnCancelCatalogEdit').classList.remove('hidden');
      $('catName').focus();
    } else if (btn.dataset.catAction === 'delete') {
      if (!window.confirm(`Remover "${item.name}" do catálogo?`)) return;
      state.catalog = state.catalog.filter((c) => c.id !== item.id);
      persistState();
      renderCatalogView();
      updateNavCounters();
      showToast('Item removido do catálogo.');
    }
  });

  // Clientes eventos
  $('btnFocusNewClient')?.addEventListener('click', () => {
    resetClientForm();
    $('cliName')?.focus();
  });
  $('btnCancelClientEdit')?.addEventListener('click', resetClientForm);
  $('clientSearchInput')?.addEventListener('input', (e) => {
    clientSearch = e.target.value;
    renderClientsView();
  });
  $('clientForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = $('cliId').value;
    const payload = {
      id: id || createId('cli'),
      name: $('cliName').value.trim(),
      phone: $('cliPhone').value.trim(),
      document: $('cliDoc').value.trim(),
      address: $('cliAddress').value.trim(),
      notes: $('cliNotes').value.trim()
    };
    if (!payload.name) return;

    if (id) {
      const idx = state.clients.findIndex((c) => c.id === id);
      if (idx >= 0) state.clients[idx] = payload;
      showToast('Cliente atualizado!');
    } else {
      state.clients.unshift(payload);
      showToast('Cliente cadastrado no CRM!');
    }
    persistState();
    resetClientForm();
    renderClientsView();
    updateNavCounters();
  });
  $('clientsList')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cli-action]');
    if (!btn) return;
    const cli = state.clients.find((c) => c.id === btn.dataset.cliId);
    if (!cli) return;

    if (btn.dataset.cliAction === 'quote') {
      activeDoc = createBlankDocument('orcamento', cli);
      navigateTo('editor');
      showToast(`Novo orçamento iniciado para ${cli.name}.`);
    } else if (btn.dataset.cliAction === 'edit') {
      $('cliId').value = cli.id;
      $('cliName').value = cli.name;
      $('cliPhone').value = cli.phone || '';
      $('cliDoc').value = cli.document || '';
      $('cliAddress').value = cli.address || '';
      $('cliNotes').value = cli.notes || '';
      $('clientFormTitle').textContent = 'Editando Cliente';
      $('cliSubmitBtn').textContent = 'Salvar Alterações';
      $('btnCancelClientEdit').classList.remove('hidden');
      $('cliName').focus();
    } else if (btn.dataset.cliAction === 'delete') {
      if (!window.confirm(`Remover cliente "${cli.name}"?`)) return;
      state.clients = state.clients.filter((c) => c.id !== cli.id);
      persistState();
      renderClientsView();
      updateNavCounters();
      showToast('Cliente removido.');
    }
  });

  // Empresa & Pix eventos
  $('btnSaveCompanyTop')?.addEventListener('click', () => saveCompanyFromForm(false));
  ['compName', 'compSpecialty', 'compDoc', 'compPhone', 'compCity', 'compState', 'compPixKey', 'compDefValidity', 'compDefDelivery', 'compDefWarranty', 'compDefNotes'].forEach((id) => {
    $(id)?.addEventListener('input', () => saveCompanyFromForm(true));
  });
  $('compPixType')?.addEventListener('change', () => saveCompanyFromForm(true));

  $('companyLogoInput')?.addEventListener('change', (e) => {
    handleLogoUpload(e.target.files?.[0]);
    e.target.value = '';
  });
  $('btnRemoveLogo')?.addEventListener('click', () => {
    state.company.logoDataUrl = '';
    persistState();
    renderCompanyLogoPreview();
    showToast('Logo removida.');
  });

  // Exportar / Importar Backup JSON
  $('btnExportBackup')?.addEventListener('click', () => {
    const payload = {
      app: 'ORÇA.PRO',
      version: 1,
      exportedAt: new Date().toISOString(),
      data: state
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `orca-pro-backup-${getTodayISO()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Backup .json exportado com segurança!');
  });

  $('importBackupInput')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const check = validateBackupPayload(String(reader.result || ''));
      if (!check.ok) {
        showToast(check.error || 'Backup inválido.', 'error');
        return;
      }
      state = check.data;
      activeDoc = null;
      persistState();
      applyUiTheme(state.uiTheme);
      populateCompanyForm();
      updateNavCounters();
      showToast(`Backup restaurado com ${state.documents.length} documentos e ${state.clients.length} clientes!`, 'gold');
    };
    reader.readAsText(file);
  });

  $('btnResetDemoData')?.addEventListener('click', () => {
    if (!window.confirm('Restaurar os dados iniciais de demonstração? Recomendamos exportar seu backup antes.')) return;
    state = getSeedState();
    activeDoc = null;
    persistState();
    applyUiTheme(state.uiTheme);
    populateCompanyForm();
    updateNavCounters();
    showToast('Dados de demonstração restaurados.');
  });

  // PWA beforeinstallprompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    $('installPwaBtn')?.classList.remove('hidden');
    $('btnTriggerNativeInstall')?.classList.remove('hidden');
  });
}

// ============================================================================
// REGISTRO DO SERVICE WORKER OFFLINE
// ============================================================================
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const isSecure =
    window.location.protocol === 'https:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';
  if (!isSecure) return;

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('../sw.js', { scope: '../' }).catch(() => {
      // Falha silenciosa se servido de subcaminho restrito
    });
  });
}

// ============================================================================
// INICIALIZAÇÃO
// ============================================================================
document.addEventListener('DOMContentLoaded', async () => {
  applyUiTheme(state.uiTheme || 'dark');
  initSignaturePad();
  bindEvents();
  updateNavCounters();
  renderDashboard();
  registerServiceWorker();
  await initVipFlow();
});
