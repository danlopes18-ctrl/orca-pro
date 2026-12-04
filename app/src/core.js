/**
 * ORÇA.PRO — Motor Financeiro, Segurança OWASP, Licenciamento VIP (SHA-256) e Seed
 */

export const STORAGE_KEY = 'orcapro_state_v1';
export const VIP_STORAGE_KEY = 'orcapro_vip_license_v1';
export const KIWIFY_CHECKOUT_URL = 'https://pay.kiwify.com.br/orca-pro';

// Hashes SHA-256 das licenças vitalícias oficiais (chaves nunca expostas em texto puro)
export const VIP_KEY_HASHES = Object.freeze([
  '8145ab7270bdf3b8cbc027b77db0e43302ebea7c9242e27d7fad58778918e3f4',
  '9953844c11525bffeda54d171cdd1306c79b23678aec33b0317f8d5d26980ff8',
  '1123614c3cdbe45925c2f6b7be5271c405ebcff3feb555ecaac1c6a76a01a1cd'
]);

export const DOCUMENT_UNITS = Object.freeze([
  { value: 'un', label: 'un' },
  { value: 'serv', label: 'serv' },
  { value: 'h', label: 'h' },
  { value: 'm²', label: 'm²' },
  { value: 'm', label: 'm' },
  { value: 'dia', label: 'dia' },
  { value: 'kg', label: 'kg' },
  { value: 'kit', label: 'kit' }
]);

export const PDF_THEMES = Object.freeze([
  {
    id: 'obsidian',
    name: 'Obsidian Executive',
    subtitle: 'Grafite + Champagne + Esmeralda',
    swatch: ['#0B1120', '#D97706', '#10B981']
  },
  {
    id: 'swiss',
    name: 'Swiss Clean Light',
    subtitle: 'Minimalismo Suíço de Alto Contraste',
    swatch: ['#FFFFFF', '#0F172A', '#10B981']
  },
  {
    id: 'emerald',
    name: 'Emerald Corporate',
    subtitle: 'Esmeralda Profundo + Cards Claros',
    swatch: ['#064E3B', '#10B981', '#F59E0B']
  }
]);

const BRL_FORMATTER = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

/**
 * Escapa rigorosamente HTML para prevenção de XSS (OWASP).
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/`/g, '&#96;');
}

/**
 * Valida se uma data URL de imagem é segura (PNG/JPEG/WebP em base64 apenas, sem SVG/HTML).
 * @param {unknown} url
 * @param {number} [maxChars=750000]
 * @returns {string}
 */
export function sanitizeDataImageUrl(url, maxChars = 750000) {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > maxChars) return '';
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  return '';
}

/**
 * Arredonda valores monetários para 2 casas decimais evitando erros de ponto flutuante.
 * @param {number} value
 * @returns {number}
 */
export function round2(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

/**
 * Limita um número entre min e max.
 */
export function clamp(value, min, max) {
  const num = Number(value);
  if (!Number.isFinite(num)) return min;
  return Math.min(max, Math.max(min, num));
}

/**
 * Converte entradas de texto em formato brasileiro ("1.250,50") ou americano ("1250.50") para número.
 * @param {string|number} raw
 * @returns {number}
 */
export function parseLocaleNumber(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  const str = String(raw ?? '').trim().replace(/[R$\s]/g, '');
  if (!str) return 0;

  let normalized = str;
  if (str.includes(',') && str.includes('.')) {
    if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
      normalized = str.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = str.replace(/,/g, '');
    }
  } else if (str.includes(',')) {
    normalized = str.replace(',', '.');
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Formata valor monetário em Real Brasileiro (R$ 1.250,00).
 * @param {number} value
 * @returns {string}
 */
export function formatBRL(value) {
  const num = round2(Number.isFinite(Number(value)) ? Number(value) : 0);
  // Substitui NBSP por espaço padrão para consistência visual e de cópia/PDF
  return BRL_FORMATTER.format(num).replace(/\u00a0/g, ' ');
}

/**
 * Formata quantidade sem zeros desnecessários (ex.: 1, 2,5, 12,75).
 * @param {number} qty
 * @returns {string}
 */
export function formatQtyBR(qty) {
  const num = Number(qty);
  if (!Number.isFinite(num)) return '0';
  return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 }).format(num);
}

/**
 * Formata data ISO (YYYY-MM-DD) para DD/MM/AAAA.
 * @param {string} isoDate
 * @returns {string}
 */
export function formatDateBR(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return '—';
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/**
 * Retorna a data de hoje no fuso local como YYYY-MM-DD.
 * @param {Date} [date=new Date()]
 * @returns {string}
 */
export function getTodayISO(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Calcula todos os totais financeiros de um orçamento ou recibo.
 * Garante total nunca negativo e arredondamento exato em centavos.
 *
 * @param {object} doc
 * @returns {{
 *   items: Array<{ id: string, name: string, description: string, qty: number, unit: string, unitPrice: number, lineTotal: number }>,
 *   subtotal: number,
 *   discountType: 'fixed'|'percent',
 *   discountValue: number,
 *   discountAmount: number,
 *   total: number,
 *   depositPercent: number,
 *   depositAmount: number,
 *   remainingAmount: number,
 *   pixAmount: number
 * }}
 */
export function calculateDocumentTotals(doc = {}) {
  const rawItems = Array.isArray(doc.items) ? doc.items : [];
  const items = rawItems.map((item, idx) => {
    const qty = Math.max(0, Number(item?.qty) || 0);
    const unitPrice = Math.max(0, Number(item?.unitPrice) || 0);
    const lineTotal = round2(qty * unitPrice);
    return {
      id: String(item?.id || `item-${idx + 1}`),
      name: String(item?.name ?? ''),
      description: String(item?.description ?? ''),
      qty,
      unit: String(item?.unit || 'un'),
      unitPrice: round2(unitPrice),
      lineTotal
    };
  });

  const subtotal = round2(items.reduce((acc, it) => acc + it.lineTotal, 0));
  const discountType = doc.discountType === 'percent' ? 'percent' : 'fixed';
  const rawDiscountVal = Math.max(0, Number(doc.discountValue) || 0);

  let discountAmount = 0;
  let effectiveDiscountValue = rawDiscountVal;
  if (discountType === 'percent') {
    effectiveDiscountValue = clamp(rawDiscountVal, 0, 100);
    discountAmount = round2((subtotal * effectiveDiscountValue) / 100);
  } else {
    discountAmount = round2(clamp(rawDiscountVal, 0, subtotal));
  }

  const total = round2(Math.max(0, subtotal - discountAmount));
  const depositPercent = clamp(Number(doc.depositPercent) || 0, 0, 100);
  const depositAmount = depositPercent > 0 ? round2((total * depositPercent) / 100) : 0;
  const remainingAmount = round2(Math.max(0, total - depositAmount));

  const pixTarget = doc.pixTarget === 'deposit' && depositAmount > 0 ? 'deposit' : 'total';
  const pixAmount = pixTarget === 'deposit' ? depositAmount : total;

  return {
    items,
    subtotal,
    discountType,
    discountValue: effectiveDiscountValue,
    discountAmount,
    total,
    depositPercent,
    depositAmount,
    remainingAmount,
    pixAmount
  };
}

/**
 * Calcula KPIs do Painel "Meu Caixa".
 * @param {Array<object>} documents
 * @param {Date} [referenceDate=new Date()]
 */
export function calculateDashboardKpis(documents = [], referenceDate = new Date()) {
  const docs = Array.isArray(documents) ? documents : [];
  const targetYear = referenceDate.getFullYear();
  const targetMonth = referenceDate.getMonth() + 1;

  let monthlyRevenue = 0;
  let totalPaidAllTime = 0;
  let openAmount = 0;
  let quoteCount = 0;
  let closedQuoteCount = 0;
  let paidCount = 0;
  let approvedCount = 0;
  let pendingCount = 0;
  const closedTotals = [];
  const allTotals = [];

  for (const doc of docs) {
    const totals = calculateDocumentTotals(doc);
    allTotals.push(totals.total);

    const status = doc.status || (doc.type === 'recibo' ? 'pago' : 'pendente');
    const dateStr = doc.paidAt || doc.date || '';
    const match = dateStr.match(/^(\d{4})-(\d{2})/);
    const isSameMonth = match && Number(match[1]) === targetYear && Number(match[2]) === targetMonth;

    if (status === 'pago') {
      paidCount++;
      totalPaidAllTime += totals.total;
      closedTotals.push(totals.total);
      if (isSameMonth) {
        monthlyRevenue += totals.total;
      }
    } else if (status === 'aprovado') {
      approvedCount++;
      if (!doc.convertedToReceipt) openAmount += totals.total;
      closedTotals.push(totals.total);
    } else {
      pendingCount++;
      if (!doc.convertedToReceipt) openAmount += totals.total;
    }

    // Conta oportunidades únicas sem duplicar orçamentos que já viraram recibo
    if (!(doc.type === 'orcamento' && doc.convertedToReceipt)) {
      quoteCount++;
      if (status === 'aprovado' || status === 'pago') {
        closedQuoteCount++;
      }
    }
  }

  const denominator = quoteCount > 0 ? quoteCount : docs.length;
  const numerator = quoteCount > 0 ? closedQuoteCount : paidCount + approvedCount;
  const closingRate = denominator > 0 ? round2((numerator / denominator) * 100) : 0;

  const ticketBase = closedTotals.length > 0 ? closedTotals : allTotals;
  const averageTicket =
    ticketBase.length > 0
      ? round2(ticketBase.reduce((a, b) => a + b, 0) / ticketBase.length)
      : 0;

  return {
    monthlyRevenue: round2(monthlyRevenue),
    totalPaidAllTime: round2(totalPaidAllTime),
    openAmount: round2(openAmount),
    closingRate,
    averageTicket,
    counts: {
      all: docs.length,
      pendente: pendingCount,
      aprovado: approvedCount,
      pago: paidCount
    }
  };
}

/**
 * Gera próximo número sequencial (ex.: ORC-2026-001 ou REC-2026-001).
 * @param {Array<object>} documents
 * @param {'orcamento'|'recibo'} [type='orcamento']
 * @param {number} [year]
 * @returns {string}
 */
export function nextDocumentNumber(documents = [], type = 'orcamento', year = new Date().getFullYear()) {
  const prefix = type === 'recibo' ? 'REC' : 'ORC';
  const regex = new RegExp(`^${prefix}-${year}-(\\d+)$`);
  let maxSeq = 0;

  for (const doc of documents || []) {
    const m = String(doc?.number || '').match(regex);
    if (m) {
      const seq = Number(m[1]);
      if (seq > maxSeq) maxSeq = seq;
    }
  }

  return `${prefix}-${year}-${String(maxSeq + 1).padStart(3, '0')}`;
}

/**
 * Gera um ID único seguro offline.
 * @param {string} [prefix='id']
 * @returns {string}
 */
export function createId(prefix = 'id') {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return `${prefix}_${globalThis.crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Converte um orçamento em um Recibo Pago com novo número REC-YYYY-NNN.
 * @param {object} quoteDoc
 * @param {Array<object>} existingDocs
 * @returns {object}
 */
export function convertQuoteToReceipt(quoteDoc, existingDocs = []) {
  const today = getTodayISO();
  const clonedItems = (quoteDoc.items || []).map((item) => ({
    ...item,
    id: createId('itm')
  }));

  return {
    ...quoteDoc,
    id: createId('doc'),
    type: 'recibo',
    number: nextDocumentNumber(existingDocs, 'recibo'),
    status: 'pago',
    date: today,
    paidAt: today,
    sourceQuoteNumber: quoteDoc.number || '',
    items: clonedItems,
    updatedAt: new Date().toISOString()
  };
}

/**
 * Implementação SHA-256 pura JS (fallback para contextos HTTP sem crypto.subtle).
 * @param {Uint8Array} messageBytes
 * @returns {string}
 */
function sha256PureJs(messageBytes) {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);

  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ]);

  const bitLen = messageBytes.length * 8;
  const paddedLen = Math.ceil((messageBytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(messageBytes);
  padded[messageBytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const W = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      W[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H)
    .map((x) => x.toString(16).padStart(8, '0'))
    .join('');
}

/**
 * Calcula SHA-256 em hexadecimal (usa Web Crypto API com fallback puro JS para contextos offline/HTTP).
 * @param {string} text
 * @returns {Promise<string>}
 */
export async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(String(text ?? ''));
  if (globalThis.crypto && globalThis.crypto.subtle && typeof globalThis.crypto.subtle.digest === 'function') {
    const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return sha256PureJs(bytes);
}

/**
 * Verifica se o código VIP informado corresponde a um dos hashes oficiais autorizados.
 * @param {string} rawCode
 * @returns {Promise<{ valid: boolean, hash: string }>}
 */
export async function verifyVipCode(rawCode) {
  const normalized = String(rawCode ?? '').trim().toUpperCase();
  if (!normalized) return { valid: false, hash: '' };
  const hash = await sha256Hex(normalized);
  return {
    valid: VIP_KEY_HASHES.includes(hash),
    hash
  };
}

/**
 * Monta mensagem comercial otimizada para fechamento no WhatsApp.
 */
export function buildWhatsAppMessage(doc, company, pixCode, totals) {
  const isRecibo = doc.type === 'recibo';
  const greeting = doc.clientName ? `Olá, ${doc.clientName}! Tudo bem?` : 'Olá! Tudo bem?';
  const docLabel = isRecibo ? 'Recibo de Pagamento' : 'Orçamento Executivo';
  const lines = [
    greeting,
    '',
    `Segue seu *${docLabel} ${doc.number}* enviado por *${company.name || 'ORÇA.PRO'}*.`,
    `• *Valor total:* ${formatBRL(totals.total)}`
  ];

  if (!isRecibo && totals.depositAmount > 0) {
    lines.push(`• *Sinal (${totals.depositPercent}%):* ${formatBRL(totals.depositAmount)}`);
  }
  if (!isRecibo && doc.validity) {
    lines.push(`• *Validade:* ${doc.validity}`);
  }
  if (doc.deliveryTime) {
    lines.push(`• *Prazo:* ${doc.deliveryTime}`);
  }

  if (pixCode && doc.includePix !== false) {
    lines.push(
      '',
      `💳 *Pix Copia e Cola (${formatBRL(totals.pixAmount)}):*`,
      pixCode,
      '',
      '_Basta copiar o código acima e colar no app do seu banco na opção Pix Copia e Cola._'
    );
  }

  lines.push('', 'Qualquer dúvida, estou à disposição por aqui!');
  return lines.join('\n');
}

/**
 * Monta URL oficial wa.me respeitando DDI Brasil (+55).
 * @param {string} rawPhone
 * @param {string} message
 * @returns {string}
 */
export function buildWhatsAppUrl(rawPhone, message) {
  const digits = String(rawPhone ?? '').replace(/\D/g, '');
  let target = '';
  if (digits.length === 10 || digits.length === 11) {
    target = `55${digits}`;
  } else if (digits.length >= 12) {
    target = digits;
  }
  const encoded = encodeURIComponent(String(message ?? ''));
  return target ? `https://wa.me/${target}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

/**
 * Valida e sanitiza JSON de backup importado (proteção contra arquivos corrompidos ou payloads maliciosos).
 * @param {string} rawJson
 * @returns {{ ok: boolean, data?: object, error?: string }}
 */
export function validateBackupPayload(rawJson) {
  if (typeof rawJson !== 'string' || rawJson.length === 0) {
    return { ok: false, error: 'Arquivo de backup vazio.' };
  }
  if (rawJson.length > 2_500_000) {
    return { ok: false, error: 'Arquivo excede o limite de segurança (2,5 MB).' };
  }

  let parsed;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'O arquivo selecionado não é um JSON válido.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Estrutura de backup inválida.' };
  }

  const root = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
  if (!root.company || !Array.isArray(root.documents)) {
    return { ok: false, error: 'Backup incompatível: campos "company" e "documents" são obrigatórios.' };
  }

  const str = (v, max = 300) => String(v ?? '').slice(0, max);
  const num = (v, fallback = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };

  const company = {
    name: str(root.company.name, 120),
    specialty: str(root.company.specialty, 120),
    document: str(root.company.document, 30),
    phone: str(root.company.phone, 30),
    city: str(root.company.city, 60),
    state: str(root.company.state, 4),
    pixKey: str(root.company.pixKey, 90),
    pixKeyType: ['auto', 'cpf', 'cnpj', 'phone', 'email', 'evp'].includes(root.company.pixKeyType)
      ? root.company.pixKeyType
      : 'auto',
    defaultValidity: str(root.company.defaultValidity || '10 dias corridos', 60),
    defaultDelivery: str(root.company.defaultDelivery || 'A combinar após aprovação', 80),
    defaultWarranty: str(root.company.defaultWarranty || '90 dias sobre os serviços prestados', 120),
    defaultNotes: str(root.company.defaultNotes, 1000),
    logoDataUrl: sanitizeDataImageUrl(root.company.logoDataUrl)
  };

  const documents = root.documents.slice(0, 500).map((d) => ({
    id: str(d?.id || createId('doc'), 40),
    type: d?.type === 'recibo' ? 'recibo' : 'orcamento',
    number: str(d?.number || 'ORC-2026-001', 30),
    status: ['pendente', 'aprovado', 'pago'].includes(d?.status) ? d.status : 'pendente',
    theme: ['obsidian', 'swiss', 'emerald'].includes(d?.theme) ? d.theme : 'obsidian',
    date: str(d?.date || getTodayISO(), 20),
    paidAt: str(d?.paidAt || '', 20),
    sourceQuoteNumber: str(d?.sourceQuoteNumber || '', 30),
    convertedToReceipt: str(d?.convertedToReceipt || '', 30),
    clientId: str(d?.clientId || '', 40),
    clientName: str(d?.clientName || '', 120),
    clientDocument: str(d?.clientDocument || '', 30),
    clientPhone: str(d?.clientPhone || '', 30),
    clientAddress: str(d?.clientAddress || '', 220),
    items: (Array.isArray(d?.items) ? d.items : []).slice(0, 100).map((it) => ({
      id: str(it?.id || createId('itm'), 40),
      name: str(it?.name || '', 140),
      description: str(it?.description || '', 260),
      qty: Math.max(0, num(it?.qty, 1)),
      unit: str(it?.unit || 'un', 12),
      unitPrice: Math.max(0, num(it?.unitPrice, 0))
    })),
    discountType: d?.discountType === 'percent' ? 'percent' : 'fixed',
    discountValue: Math.max(0, num(d?.discountValue, 0)),
    depositPercent: clamp(num(d?.depositPercent, 0), 0, 100),
    validity: str(d?.validity || '', 60),
    deliveryTime: str(d?.deliveryTime || '', 80),
    warranty: str(d?.warranty || '', 140),
    notes: str(d?.notes || '', 1200),
    includePix: d?.includePix !== false,
    pixTarget: d?.pixTarget === 'deposit' ? 'deposit' : 'total',
    signatureDataUrl: sanitizeDataImageUrl(d?.signatureDataUrl),
    updatedAt: str(d?.updatedAt || new Date().toISOString(), 40)
  }));

  const catalog = (Array.isArray(root.catalog) ? root.catalog : []).slice(0, 300).map((c) => ({
    id: str(c?.id || createId('cat'), 40),
    name: str(c?.name || '', 140),
    description: str(c?.description || '', 260),
    unit: str(c?.unit || 'serv', 12),
    unitPrice: Math.max(0, num(c?.unitPrice, 0)),
    category: str(c?.category || 'Serviços', 60)
  }));

  const clients = (Array.isArray(root.clients) ? root.clients : []).slice(0, 500).map((cl) => ({
    id: str(cl?.id || createId('cli'), 40),
    name: str(cl?.name || '', 120),
    phone: str(cl?.phone || '', 30),
    document: str(cl?.document || '', 30),
    address: str(cl?.address || '', 220),
    notes: str(cl?.notes || '', 400)
  }));

  return {
    ok: true,
    data: {
      company,
      documents,
      catalog,
      clients,
      uiTheme: root.uiTheme === 'light' ? 'light' : 'dark'
    }
  };
}

/**
 * Estado inicial brasileiro ultra-realista para demonstração imediata (100% editável).
 */
export function getSeedState() {
  const today = getTodayISO();
  const year = new Date().getFullYear();

  return {
    uiTheme: 'dark',
    company: {
      name: 'Vértice Engenharia & Climatização',
      specialty: 'Instalação, Elétrica Residencial e Manutenção Premium',
      document: '45.821.930/0001-12',
      phone: '(11) 98765-4321',
      city: 'São Paulo',
      state: 'SP',
      pixKey: 'contato@verticeengenharia.com.br',
      pixKeyType: 'email',
      defaultValidity: '10 dias corridos',
      defaultDelivery: '3 dias úteis após aprovação',
      defaultWarranty: '12 meses de garantia técnica na instalação',
      defaultNotes: 'Serviço executado conforme normas técnicas ABNT NBR 5410. Pagamento facilitado via Pix com confirmação imediata.',
      logoDataUrl: ''
    },
    clients: [
      {
        id: 'cli_01',
        name: 'Clínica Odontológica Sorriso Pleno Ltda',
        phone: '(11) 99412-8830',
        document: '32.145.678/0001-90',
        address: 'Av. Paulista, 1842 — Conj. 94, Bela Vista, São Paulo/SP',
        notes: 'Cliente recorrente — prefere atendimento aos sábados pela manhã.'
      },
      {
        id: 'cli_02',
        name: 'Ricardo Almeida Arquitetura',
        phone: '(11) 98120-5541',
        document: '389.452.198-04',
        address: 'Rua Oscar Freire, 715 — Jardins, São Paulo/SP',
        notes: 'Indicações mensais de obras residenciais de alto padrão.'
      },
      {
        id: 'cli_03',
        name: 'Marina Duarte — Residencial Jardins',
        phone: '(11) 97654-1129',
        document: '412.889.301-22',
        address: 'Alameda Lorena, 1290 — Apto 112, São Paulo/SP',
        notes: 'Solicitou orçamento de revisão geral do quadro elétrico.'
      }
    ],
    catalog: [
      {
        id: 'cat_01',
        name: 'Instalação Split Inverter até 18.000 BTUs',
        description: 'Inclui tubulação de cobre até 3m, isolamento térmico elastomérico, vácuo com vacuômetro digital e testes.',
        unit: 'serv',
        unitPrice: 890,
        category: 'Climatização'
      },
      {
        id: 'cat_02',
        name: 'Manutenção Preventiva & Higienização Completa',
        description: 'Desmontagem da carenagem, bactericida hospitalar, limpeza de turbina, serpentina e medição de pressão.',
        unit: 'un',
        unitPrice: 280,
        category: 'Climatização'
      },
      {
        id: 'cat_03',
        name: 'Modernização de Quadro Elétrico (QDC) com DPS e IDR',
        description: 'Reorganização de circuitos, identificação profissional, barramentos pente e proteção contra surtos.',
        unit: 'serv',
        unitPrice: 1450,
        category: 'Elétrica'
      },
      {
        id: 'cat_04',
        name: 'Visita Técnica & Diagnóstico Especializado',
        description: 'Avaliação presencial com laudo fotográfico e dimensionamento de carga térmica ou elétrica.',
        unit: 'h',
        unitPrice: 190,
        category: 'Consultoria'
      },
      {
        id: 'cat_05',
        name: 'Infraestrutura Embutida em Cobre (Metro Adicional)',
        description: 'Tubulação de cobre flexível 1/4" e 1/2", cabo PP 4 vias e dreno rígido isolado.',
        unit: 'm',
        unitPrice: 145,
        category: 'Materiais'
      }
    ],
    documents: [
      {
        id: 'doc_seed_01',
        type: 'orcamento',
        number: `ORC-${year}-001`,
        status: 'pendente',
        theme: 'obsidian',
        date: today,
        paidAt: '',
        sourceQuoteNumber: '',
        clientId: 'cli_01',
        clientName: 'Clínica Odontológica Sorriso Pleno Ltda',
        clientDocument: '32.145.678/0001-90',
        clientPhone: '(11) 99412-8830',
        clientAddress: 'Av. Paulista, 1842 — Conj. 94, Bela Vista, São Paulo/SP',
        items: [
          {
            id: 'itm_s1',
            name: 'Instalação Split Inverter até 18.000 BTUs',
            description: 'Consultórios 01 e 02 — com vácuo digital e suporte reforçado em inox.',
            qty: 2,
            unit: 'serv',
            unitPrice: 890
          },
          {
            id: 'itm_s2',
            name: 'Infraestrutura Embutida em Cobre (Metro Adicional)',
            description: 'Trecho complementar entre evaporadora e área técnica.',
            qty: 4,
            unit: 'm',
            unitPrice: 145
          },
          {
            id: 'itm_s3',
            name: 'Manutenção Preventiva & Higienização Completa',
            description: 'Aparelho já existente na recepção principal.',
            qty: 1,
            unit: 'un',
            unitPrice: 280
          }
        ],
        discountType: 'percent',
        discountValue: 5,
        depositPercent: 40,
        validity: '10 dias corridos',
        deliveryTime: '2 dias úteis após aprovação do sinal',
        warranty: '12 meses de garantia técnica na instalação e vedação',
        notes: 'Inclui limpeza técnica do local ao término. Sinal de 40% via Pix para reserva de agenda e saldo na entrega com teste final.',
        includePix: true,
        pixTarget: 'deposit',
        signatureDataUrl: '',
        updatedAt: new Date().toISOString()
      },
      {
        id: 'doc_seed_02',
        type: 'recibo',
        number: `REC-${year}-001`,
        status: 'pago',
        theme: 'emerald',
        date: today,
        paidAt: today,
        sourceQuoteNumber: `ORC-${year}-000`,
        clientId: 'cli_02',
        clientName: 'Ricardo Almeida Arquitetura',
        clientDocument: '389.452.198-04',
        clientPhone: '(11) 98120-5541',
        clientAddress: 'Rua Oscar Freire, 715 — Jardins, São Paulo/SP',
        items: [
          {
            id: 'itm_s4',
            name: 'Modernização de Quadro Elétrico (QDC) com DPS e IDR',
            description: 'Substituição completa dos disjuntores DIN, barramento blindado e etiquetagem a laser.',
            qty: 1,
            unit: 'serv',
            unitPrice: 1450
          },
          {
            id: 'itm_s5',
            name: 'Visita Técnica & Diagnóstico Especializado',
            description: 'Balanceamento de fases e termografia final do painel.',
            qty: 2,
            unit: 'h',
            unitPrice: 190
          }
        ],
        discountType: 'fixed',
        discountValue: 80,
        depositPercent: 0,
        validity: 'Documento quitado',
        deliveryTime: 'Concluído',
        warranty: '12 meses de garantia nos componentes instalados',
        notes: 'Recebemos integralmente via Pix a importância acima, dando plena e geral quitação pelos serviços executados.',
        includePix: false,
        pixTarget: 'total',
        signatureDataUrl: '',
        updatedAt: new Date().toISOString()
      }
    ]
  };
}
