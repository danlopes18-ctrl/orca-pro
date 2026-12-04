/**
 * ORÇA.PRO — Gerador Executivo de PDF A4 Vetorial Real (jsPDF local 100% offline)
 * Suporta 3 temas de luxo (Obsidian, Swiss, Emerald), QR Code Pix vetorial puro,
 * assinatura digital, paginação automática e compartilhamento nativo WhatsApp.
 */

import {
  buildWhatsAppMessage,
  buildWhatsAppUrl,
  calculateDocumentTotals,
  formatBRL,
  formatDateBR,
  formatQtyBR,
  sanitizeDataImageUrl
} from './core.js';
import { formatPixKeyDisplay, generatePixBrCode, validatePixKey } from './pix-brcode.js';
import { createQrMatrix } from './qrcode-svg.js';

const THEME_PALETTES = {
  obsidian: {
    id: 'obsidian',
    headerBg: [11, 17, 32],
    headerAccent: [217, 119, 6], // Champagne Gold
    headerText: [255, 255, 255],
    headerMuted: [203, 213, 225],
    primary: [15, 23, 42],
    accent: [16, 185, 129], // Emerald
    gold: [217, 119, 6],
    tableHeaderBg: [15, 23, 42],
    tableHeaderText: [255, 255, 255],
    zebraBg: [248, 250, 252],
    cardBg: [248, 250, 252],
    cardBorder: [226, 232, 240],
    totalBoxBg: [11, 17, 32],
    totalBoxText: [255, 255, 255],
    totalValueColor: [52, 211, 153],
    textDark: [15, 23, 42],
    textMuted: [100, 116, 139],
    darkHeader: true
  },
  swiss: {
    id: 'swiss',
    headerBg: [255, 255, 255],
    headerAccent: [15, 23, 42],
    headerText: [15, 23, 42],
    headerMuted: [71, 85, 105],
    primary: [15, 23, 42],
    accent: [16, 185, 129],
    gold: [15, 23, 42],
    tableHeaderBg: [241, 245, 249],
    tableHeaderText: [15, 23, 42],
    zebraBg: [250, 251, 252],
    cardBg: [248, 250, 252],
    cardBorder: [203, 213, 225],
    totalBoxBg: [248, 250, 252],
    totalBoxText: [15, 23, 42],
    totalValueColor: [15, 23, 42],
    textDark: [15, 23, 42],
    textMuted: [100, 116, 139],
    darkHeader: false
  },
  emerald: {
    id: 'emerald',
    headerBg: [6, 78, 59], // Deep Emerald #064E3B
    headerAccent: [245, 158, 11], // Warm Gold
    headerText: [255, 255, 255],
    headerMuted: [209, 250, 229],
    primary: [6, 78, 59],
    accent: [16, 185, 129],
    gold: [245, 158, 11],
    tableHeaderBg: [6, 95, 70],
    tableHeaderText: [255, 255, 255],
    zebraBg: [240, 253, 244],
    cardBg: [236, 253, 245],
    cardBorder: [167, 243, 208],
    totalBoxBg: [6, 78, 59],
    totalBoxText: [255, 255, 255],
    totalValueColor: [110, 231, 183],
    textDark: [15, 23, 42],
    textMuted: [71, 85, 105],
    darkHeader: true
  }
};

const STATUS_STYLES = {
  pendente: { label: 'AGUARDANDO APROVAÇÃO', bg: [254, 243, 199], text: [180, 83, 9] },
  aprovado: { label: 'APROVADO', bg: [219, 234, 254], text: [29, 78, 216] },
  pago: { label: 'PAGO / QUITADO', bg: [209, 250, 229], text: [4, 120, 87] }
};

/**
 * Converte texto para WinAnsi seguro para fontes nativas jsPDF (remove emojis não suportados,
 * preservando 100% da acentuação pt-BR, símbolos monetários e pontuação).
 * @param {unknown} text
 * @returns {string}
 */
export function pdfSafeText(text) {
  return String(text ?? '')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2022/g, '-')
    .replace(/\u00a0/g, ' ')
    // Mantém ASCII + Latin-1 Supplement (acentos pt-BR, ², °, ç, etc.)
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '')
    .trim();
}

function getJsPdfConstructor(injected) {
  if (injected) return injected;
  if (typeof globalThis !== 'undefined' && globalThis.jspdf && globalThis.jspdf.jsPDF) {
    return globalThis.jspdf.jsPDF;
  }
  throw new Error('Biblioteca jsPDF local não encontrada. Verifique app/vendor/jspdf.umd.min.js.');
}

function detectImageFormat(dataUrl) {
  if (/^data:image\/jpe?g/i.test(dataUrl)) return 'JPEG';
  if (/^data:image\/webp/i.test(dataUrl)) return 'WEBP';
  return 'PNG';
}

function drawRoundedRect(doc, x, y, w, h, r, style = 'F') {
  if (typeof doc.roundedRect === 'function') {
    doc.roundedRect(x, y, w, h, r, r, style);
  } else {
    doc.rect(x, y, w, h, style);
  }
}

/**
 * Desenha o QR Code Pix VETORIALMENTE no documento jsPDF (infinitamente nítido em qualquer zoom).
 */
function drawVectorQrCode(doc, payload, x, y, boxSizeMm) {
  const matrix = createQrMatrix(payload, 'M');
  const quiet = 2; // quiet zone interno + margem branca do cartão
  const totalModules = matrix.size + quiet * 2;
  const cell = boxSizeMm / totalModules;

  // Fundo branco puro obrigatório ISO/IEC 18004
  doc.setFillColor(255, 255, 255);
  doc.rect(x, y, boxSizeMm, boxSizeMm, 'F');

  // Módulos escuros em preto/grafite absoluto para máximo contraste de leitura
  doc.setFillColor(11, 17, 32);
  const overlap = Math.min(0.05, cell * 0.08);

  for (let row = 0; row < matrix.size; row++) {
    let col = 0;
    while (col < matrix.size) {
      if (!matrix.isDark(row, col)) {
        col++;
        continue;
      }
      const startCol = col;
      while (col < matrix.size && matrix.isDark(row, col)) {
        col++;
      }
      const runWidth = (col - startCol) * cell + overlap;
      doc.rect(
        x + (startCol + quiet) * cell,
        y + (row + quiet) * cell,
        runWidth,
        cell + overlap,
        'F'
      );
    }
  }
}

/**
 * Monta nome de arquivo limpo e profissional (ex.: ORCA-PRO_ORC-2026-001_Clinica-Sorriso.pdf).
 */
export function buildPdfFilename(docData) {
  const num = String(docData?.number || 'DOCUMENTO')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9-_]/g, '');
  const client = String(docData?.clientName || 'Cliente')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  return `${num}${client ? `_${client}` : ''}.pdf`;
}

/**
 * Gera o PDF A4 executivo vetorial real.
 *
 * @param {object} docData Documento (orçamento ou recibo)
 * @param {object} company Dados da empresa e chave Pix
 * @param {object} [options]
 * @param {boolean} [options.isVip=false] Se false, aplica marca d'água sutil MODO DEMONSTRAÇÃO
 * @param {Function} [options.jsPDFClass] Injeção opcional para testes em Node
 * @returns {{ pdf: object, blob: Blob|null, filename: string, file: File|null, pixCode: string, totals: object }}
 */
export function generateDocumentPdf(docData, company = {}, options = {}) {
  const { isVip = false, jsPDFClass = null } = options;
  const JsPDF = getJsPdfConstructor(jsPDFClass);

  const palette = THEME_PALETTES[docData?.theme] || THEME_PALETTES.obsidian;
  const totals = calculateDocumentTotals(docData);
  const isRecibo = docData?.type === 'recibo';
  const statusKey = docData?.status || (isRecibo ? 'pago' : 'pendente');
  const statusInfo = STATUS_STYLES[statusKey] || STATUS_STYLES.pendente;

  // Gera Pix BR Code se habilitado e chave válida
  let pixCode = '';
  let pixKeyInfo = null;
  if (docData?.includePix !== false && company?.pixKey) {
    const check = validatePixKey(company.pixKey, company.pixKeyType || 'auto');
    if (check.valid) {
      pixKeyInfo = check;
      try {
        pixCode = generatePixBrCode({
          key: check.normalized,
          keyType: check.type,
          merchantName: company.name || 'RECEBEDOR',
          merchantCity: company.city || 'BRASIL',
          amount: totals.pixAmount > 0 ? totals.pixAmount : null,
          txid: docData.number || '***'
        });
      } catch {
        pixCode = '';
      }
    }
  }

  const doc = new JsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true
  });

  const PAGE_W = 210;
  const PAGE_H = 297;
  const MARGIN = 14;
  const CONTENT_W = PAGE_W - MARGIN * 2; // 182mm

  // ==========================
  // 1. CABEÇALHO EXECUTIVO
  // ==========================
  const HEADER_H = palette.darkHeader ? 42 : 38;

  if (palette.darkHeader) {
    doc.setFillColor(...palette.headerBg);
    doc.rect(0, 0, PAGE_W, HEADER_H, 'F');
    // Filete de luxo na base do cabeçalho
    doc.setFillColor(...palette.headerAccent);
    doc.rect(0, HEADER_H, PAGE_W, 1.4, 'F');
    // Detalhe sutil à direita
    doc.setFillColor(...palette.accent);
    doc.rect(PAGE_W - 46, HEADER_H, 46, 1.4, 'F');
  } else {
    // Swiss Clean Light
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, PAGE_W, HEADER_H, 'F');
    doc.setFillColor(...palette.headerAccent);
    doc.rect(0, 0, PAGE_W, 2.2, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.4);
    doc.line(MARGIN, HEADER_H, PAGE_W - MARGIN, HEADER_H);
  }

  let leftTextX = MARGIN;
  const safeLogo = sanitizeDataImageUrl(company?.logoDataUrl);
  if (safeLogo) {
    try {
      const format = detectImageFormat(safeLogo);
      const props = doc.getImageProperties(safeLogo);
      const maxW = 22;
      const maxH = 20;
      const ratio = props.width && props.height ? props.width / props.height : 1;
      let drawW = maxW;
      let drawH = drawW / ratio;
      if (drawH > maxH) {
        drawH = maxH;
        drawW = drawH * ratio;
      }
      const boxY = (HEADER_H - 22) / 2 + (palette.darkHeader ? 0 : 1);
      if (palette.darkHeader) {
        doc.setFillColor(255, 255, 255);
        drawRoundedRect(doc, MARGIN, boxY, 24, 22, 2.5, 'F');
      }
      const imgX = MARGIN + (24 - drawW) / 2;
      const imgY = boxY + (22 - drawH) / 2;
      doc.addImage(safeLogo, format, imgX, imgY, drawW, drawH, undefined, 'FAST');
      leftTextX = MARGIN + 28;
    } catch {
      leftTextX = MARGIN;
    }
  }

  // Nome da Empresa & Metadados (Esquerda)
  const companyTitleY = palette.darkHeader ? 14 : 13;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  doc.setTextColor(...palette.headerText);
  const companyNameLines = doc.splitTextToSize(pdfSafeText(company?.name || 'Sua Empresa'), 96);
  doc.text(companyNameLines.slice(0, 2), leftTextX, companyTitleY);

  let infoY = companyTitleY + Math.min(companyNameLines.length, 2) * 5.2;
  if (company?.specialty) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...palette.headerMuted);
    doc.text(pdfSafeText(company.specialty).slice(0, 62), leftTextX, infoY);
    infoY += 4.4;
  }

  const companyDetails = [
    company?.document ? `CPF/CNPJ: ${pdfSafeText(company.document)}` : '',
    company?.phone ? `WhatsApp: ${pdfSafeText(company.phone)}` : '',
    company?.city ? `${pdfSafeText(company.city)}${company?.state ? `/${pdfSafeText(company.state)}` : ''}` : ''
  ].filter(Boolean);

  if (companyDetails.length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...palette.headerMuted);
    const detailLine = companyDetails.join('  |  ');
    const detailWrapped = doc.splitTextToSize(detailLine, 102);
    doc.text(detailWrapped.slice(0, 2), leftTextX, infoY + 0.5);
  }

  // Bloco do Número do Documento & Status (Direita)
  const rightX = PAGE_W - MARGIN;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...(palette.darkHeader ? palette.headerAccent : palette.accent));
  doc.text(isRecibo ? 'RECIBO DE PAGAMENTO' : 'PROPOSTA / ORÇAMENTO', rightX, 12.5, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(...palette.headerText);
  doc.text(pdfSafeText(docData?.number || 'ORC-2026-001'), rightX, 19.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...palette.headerMuted);
  doc.text(`Emissão: ${formatDateBR(docData?.date)}`, rightX, 25, { align: 'right' });

  // Badge de status vetorial
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  const badgeText = statusInfo.label;
  const badgeW = doc.getTextWidth(badgeText) + 7;
  const badgeX = rightX - badgeW;
  const badgeY = 28.2;
  doc.setFillColor(...statusInfo.bg);
  drawRoundedRect(doc, badgeX, badgeY, badgeW, 5.8, 1.8, 'F');
  doc.setTextColor(...statusInfo.text);
  doc.text(badgeText, badgeX + badgeW / 2, badgeY + 4, { align: 'center' });

  let y = HEADER_H + 8;

  // ==========================
  // 2. CARTÃO DO CLIENTE
  // ==========================
  const clientLines = [];
  if (docData?.clientDocument) clientLines.push(`CPF/CNPJ: ${pdfSafeText(docData.clientDocument)}`);
  if (docData?.clientPhone) clientLines.push(`WhatsApp: ${pdfSafeText(docData.clientPhone)}`);
  const metaClientStr = clientLines.join('   |   ');
  const addressWrapped = docData?.clientAddress
    ? doc.splitTextToSize(`Endereço: ${pdfSafeText(docData.clientAddress)}`, CONTENT_W - 14)
    : [];

  const clientCardH = 14 + (metaClientStr ? 4.5 : 0) + addressWrapped.length * 4;
  doc.setFillColor(...palette.cardBg);
  doc.setDrawColor(...palette.cardBorder);
  doc.setLineWidth(0.3);
  drawRoundedRect(doc, MARGIN, y, CONTENT_W, clientCardH, 2.5, 'FD');

  // Barra de acento à esquerda do card do cliente
  doc.setFillColor(...palette.accent);
  drawRoundedRect(doc, MARGIN, y, 1.8, clientCardH, 0.9, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...palette.textMuted);
  doc.text(isRecibo ? 'RECEBEMOS DE (CLIENTE)' : 'PREPARADO PARA (CLIENTE)', MARGIN + 5.5, y + 5.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...palette.textDark);
  doc.text(pdfSafeText(docData?.clientName || 'Cliente não informado'), MARGIN + 5.5, y + 10.6);

  let cy = y + 14.8;
  if (metaClientStr) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...palette.textMuted);
    doc.text(metaClientStr, MARGIN + 5.5, cy);
    cy += 4.4;
  }
  if (addressWrapped.length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...palette.textMuted);
    doc.text(addressWrapped, MARGIN + 5.5, cy);
  }

  y += clientCardH + 7;

  // Se for Recibo, insere declaração formal de quitação logo acima da tabela
  if (isRecibo) {
    const quitacaoText = pdfSafeText(
      `Declaramos ter recebido de ${docData?.clientName || 'Cliente'} a importância líquida de ${formatBRL(totals.total)}, referente aos serviços/itens discriminados abaixo${docData?.sourceQuoteNumber ? ` (origem: ${docData.sourceQuoteNumber})` : ''}, dando plena quitação.`
    );
    const qLines = doc.splitTextToSize(quitacaoText, CONTENT_W - 10);
    const qH = qLines.length * 4.2 + 6;
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(167, 243, 208);
    drawRoundedRect(doc, MARGIN, y, CONTENT_W, qH, 2, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.4);
    doc.setTextColor(6, 78, 59);
    doc.text(qLines, MARGIN + 5, y + 5.2);
    y += qH + 6;
  }

  // ==========================
  // 3. TABELA DE ITENS VETORIAL
  // ==========================
  const cols = {
    idx: { x: MARGIN, w: 9 },
    desc: { x: MARGIN + 9, w: 91 },
    qty: { x: MARGIN + 100, w: 16 },
    unit: { x: MARGIN + 116, w: 14 },
    price: { x: MARGIN + 130, w: 26 },
    total: { x: MARGIN + 156, w: 26 }
  };

  const drawTableHeader = (topY) => {
    doc.setFillColor(...palette.tableHeaderBg);
    drawRoundedRect(doc, MARGIN, topY, CONTENT_W, 8.2, 1.5, 'F');
    if (!palette.darkHeader) {
      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.45);
      doc.line(MARGIN, topY + 8.2, MARGIN + CONTENT_W, topY + 8.2);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...palette.tableHeaderText);
    const textY = topY + 5.4;
    doc.text('#', cols.idx.x + 2.5, textY);
    doc.text('DESCRIÇÃO DO SERVIÇO / ITEM', cols.desc.x + 1, textY);
    doc.text('QTD', cols.qty.x + cols.qty.w - 1, textY, { align: 'right' });
    doc.text('UN', cols.unit.x + cols.unit.w / 2, textY, { align: 'center' });
    doc.text('VALOR UNIT.', cols.price.x + cols.price.w - 1.5, textY, { align: 'right' });
    doc.text('SUBTOTAL', cols.total.x + cols.total.w - 2.5, textY, { align: 'right' });
    return topY + 9.2;
  };

  const ensureSpace = (neededMm, repeatTableHeader = false) => {
    if (y + neededMm <= PAGE_H - 18) return;
    doc.addPage();
    // Mini faixa de continuação no topo da nova página
    doc.setFillColor(...(palette.darkHeader ? palette.headerBg : [241, 245, 249]));
    doc.rect(0, 0, PAGE_W, 12, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...(palette.darkHeader ? [255, 255, 255] : [15, 23, 42]));
    doc.text(pdfSafeText(company?.name || 'ORÇA.PRO'), MARGIN, 7.6);
    doc.text(`${pdfSafeText(docData?.number || '')} (Continuação)`, PAGE_W - MARGIN, 7.6, { align: 'right' });
    y = 18;
    if (repeatTableHeader) {
      y = drawTableHeader(y);
    }
  };

  y = drawTableHeader(y);

  const itemsToRender = totals.items.length > 0 ? totals.items : [
    { name: 'Nenhum item informado', description: '', qty: 0, unit: 'un', unitPrice: 0, lineTotal: 0 }
  ];

  itemsToRender.forEach((item, index) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    const nameLines = doc.splitTextToSize(pdfSafeText(item.name || 'Serviço'), cols.desc.w - 3);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    const descLines = item.description
      ? doc.splitTextToSize(pdfSafeText(item.description), cols.desc.w - 3)
      : [];

    const textBlockH = nameLines.length * 4.1 + (descLines.length > 0 ? descLines.length * 3.5 + 1.2 : 0);
    const rowH = Math.max(9.5, textBlockH + 4.4);

    ensureSpace(rowH + 2, true);

    if (index % 2 === 1) {
      doc.setFillColor(...palette.zebraBg);
      doc.rect(MARGIN, y, CONTENT_W, rowH, 'F');
    }

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(MARGIN, y + rowH, MARGIN + CONTENT_W, y + rowH);

    const baseLineY = y + 5.2;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...palette.textMuted);
    doc.text(String(index + 1).padStart(2, '0'), cols.idx.x + 2.5, baseLineY);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(...palette.textDark);
    doc.text(nameLines, cols.desc.x + 1, baseLineY);

    if (descLines.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(...palette.textMuted);
      doc.text(descLines, cols.desc.x + 1, baseLineY + nameLines.length * 4.1 + 0.6);
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.4);
    doc.setTextColor(...palette.textDark);
    doc.text(formatQtyBR(item.qty), cols.qty.x + cols.qty.w - 1, baseLineY, { align: 'right' });

    doc.setTextColor(...palette.textMuted);
    doc.text(pdfSafeText(item.unit || 'un'), cols.unit.x + cols.unit.w / 2, baseLineY, { align: 'center' });

    doc.setTextColor(...palette.textDark);
    doc.text(formatBRL(item.unitPrice), cols.price.x + cols.price.w - 1.5, baseLineY, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.text(formatBRL(item.lineTotal), cols.total.x + cols.total.w - 2.5, baseLineY, { align: 'right' });

    y += rowH;
  });

  y += 6;

  // ==========================
  // 4. CONDIÇÕES COMERCIAIS + RESUMO FINANCEIRO (2 COLUNAS)
  // ==========================
  const leftColW = 104;
  const rightColW = 72;
  const rightColX = MARGIN + leftColW + 6;

  const conditions = [];
  if (!isRecibo && docData?.validity) conditions.push({ k: 'Validade:', v: pdfSafeText(docData.validity) });
  if (docData?.deliveryTime) conditions.push({ k: 'Prazo:', v: pdfSafeText(docData.deliveryTime) });
  if (docData?.warranty) conditions.push({ k: 'Garantia:', v: pdfSafeText(docData.warranty) });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  const notesWrapped = docData?.notes
    ? doc.splitTextToSize(pdfSafeText(docData.notes), leftColW - 6)
    : [];

  const leftEstimatedH = 8 + conditions.length * 4.8 + (notesWrapped.length > 0 ? 5 + notesWrapped.length * 3.7 : 0);
  const rightEstimatedH = 26 + (totals.discountAmount > 0 ? 5.5 : 0) + (totals.depositAmount > 0 ? 15 : 0);
  const summaryBlockH = Math.max(leftEstimatedH, rightEstimatedH, 28);

  ensureSpace(summaryBlockH + 8, false);
  const summaryStartY = y;

  // Coluna Esquerda: Condições & Observações
  let ly = summaryStartY;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...palette.textMuted);
  doc.text('CONDIÇÕES & OBSERVAÇÕES', MARGIN, ly + 3.5);
  ly += 7;

  conditions.forEach((row) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...palette.textDark);
    doc.text(row.k, MARGIN, ly);
    const kw = doc.getTextWidth(row.k) + 1.8;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...palette.textMuted);
    const valLines = doc.splitTextToSize(row.v, leftColW - kw - 2);
    doc.text(valLines[0] || '', MARGIN + kw, ly);
    ly += 4.8;
  });

  if (notesWrapped.length > 0) {
    ly += 1.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.9);
    doc.setTextColor(...palette.textMuted);
    doc.text(notesWrapped.slice(0, 8), MARGIN, ly);
    ly += Math.min(notesWrapped.length, 8) * 3.7;
  }

  // Coluna Direita: Resumo Financeiro
  let ry = summaryStartY;
  doc.setFillColor(...palette.cardBg);
  doc.setDrawColor(...palette.cardBorder);
  doc.setLineWidth(0.3);
  const topMetricsH = totals.discountAmount > 0 ? 13.5 : 8.2;
  drawRoundedRect(doc, rightColX, ry, rightColW, topMetricsH, 2, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...palette.textMuted);
  doc.text('Subtotal', rightColX + 4, ry + 5.2);
  doc.setTextColor(...palette.textDark);
  doc.text(formatBRL(totals.subtotal), rightColX + rightColW - 4, ry + 5.2, { align: 'right' });

  if (totals.discountAmount > 0) {
    const discLabel =
      totals.discountType === 'percent'
        ? `Desconto (${formatQtyBR(totals.discountValue)}%)`
        : 'Desconto';
    doc.setTextColor(...palette.textMuted);
    doc.text(discLabel, rightColX + 4, ry + 10.6);
    doc.setTextColor(180, 83, 9);
    doc.text(`- ${formatBRL(totals.discountAmount)}`, rightColX + rightColW - 4, ry + 10.6, { align: 'right' });
  }

  ry += topMetricsH + 2.5;

  // Box Total em Destaque
  doc.setFillColor(...palette.totalBoxBg);
  if (!palette.darkHeader) {
    doc.setDrawColor(...palette.cardBorder);
    drawRoundedRect(doc, rightColX, ry, rightColW, 14.5, 2.2, 'FD');
    doc.setFillColor(...palette.accent);
    drawRoundedRect(doc, rightColX, ry, 2, 14.5, 1, 'F');
  } else {
    drawRoundedRect(doc, rightColX, ry, rightColW, 14.5, 2.2, 'F');
    doc.setFillColor(...palette.headerAccent);
    doc.rect(rightColX + 2, ry + 13.5, rightColW - 4, 1, 'F');
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...(palette.darkHeader ? [203, 213, 225] : palette.textMuted));
  doc.text(isRecibo ? 'VALOR TOTAL RECEBIDO' : 'INVESTIMENTO TOTAL', rightColX + 4.5, ry + 5.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.2);
  doc.setTextColor(...palette.totalValueColor);
  doc.text(formatBRL(totals.total), rightColX + rightColW - 4, ry + 11.4, { align: 'right' });

  ry += 16.5;

  // Sinal / Entrada (se configurado)
  if (!isRecibo && totals.depositAmount > 0) {
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(167, 243, 208);
    drawRoundedRect(doc, rightColX, ry, rightColW, 13.2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(6, 78, 59);
    doc.text(`Sinal / Entrada (${formatQtyBR(totals.depositPercent)}%)`, rightColX + 4, ry + 5.1);
    doc.text(formatBRL(totals.depositAmount), rightColX + rightColW - 4, ry + 5.1, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(71, 85, 105);
    doc.text('Saldo na entrega:', rightColX + 4, ry + 10.2);
    doc.text(formatBRL(totals.remainingAmount), rightColX + rightColW - 4, ry + 10.2, { align: 'right' });
    ry += 15;
  }

  y = Math.max(ly, ry) + 6;

  // ==========================
  // 5. CARTÃO PIX VETORIAL OFICIAL (QR CODE ESCANEÁVEL + COPIA E COLA)
  // ==========================
  if (pixCode) {
    const qrBoxSize = 33;
    const pixCardH = 44;
    ensureSpace(pixCardH + 8, false);

    doc.setFillColor(...palette.cardBg);
    doc.setDrawColor(...palette.accent);
    doc.setLineWidth(0.45);
    drawRoundedRect(doc, MARGIN, y, CONTENT_W, pixCardH, 2.8, 'FD');

    // QR Code Vetorial à esquerda
    const qrX = MARGIN + 4.5;
    const qrY = y + 5.5;
    drawVectorQrCode(doc, pixCode, qrX, qrY, qrBoxSize);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.rect(qrX, qrY, qrBoxSize, qrBoxSize, 'S');

    // Textos Pix à direita
    const px = qrX + qrBoxSize + 6;
    const pw = CONTENT_W - (px - MARGIN) - 5;

    // Pill "PIX INSTANTÂNEO"
    doc.setFillColor(16, 185, 129);
    drawRoundedRect(doc, px, y + 5, 31, 4.8, 1.4, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(255, 255, 255);
    doc.text('PIX INSTANTÂNEO', px + 15.5, y + 8.3, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...palette.textDark);
    const pixValueLabel =
      docData?.pixTarget === 'deposit' && totals.depositAmount > 0
        ? `Pague o sinal (${formatBRL(totals.pixAmount)}) apontando a câmera`
        : `Pague ${totals.pixAmount > 0 ? formatBRL(totals.pixAmount) : 'agora'} apontando a câmera do seu banco`;
    doc.text(pdfSafeText(pixValueLabel), px + 33.5, y + 8.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...palette.textMuted);
    const keyDisplay = pixKeyInfo
      ? `${pixKeyInfo.label}: ${formatPixKeyDisplay(pixKeyInfo.normalized, pixKeyInfo.type)}`
      : company.pixKey;
    doc.text(
      pdfSafeText(`Favorecido: ${company?.name || 'Recebedor'}   |   Chave ${keyDisplay}`).slice(0, 86),
      px,
      y + 14.5
    );

    // Caixa Copia e Cola
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...palette.textMuted);
    doc.text('PIX COPIA E COLA (EMV BACEN):', px, y + 20);

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.2);
    drawRoundedRect(doc, px, y + 21.5, pw, 16.5, 1.5, 'FD');

    doc.setFont('courier', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(30, 41, 59);
    const codeLines = doc.splitTextToSize(pixCode, pw - 4);
    doc.text(codeLines.slice(0, 5), px + 2, y + 25.2);

    y += pixCardH + 7;
  }

  // ==========================
  // 6. ASSINATURA DIGITAL DO PRESTADOR
  // ==========================
  const safeSig = sanitizeDataImageUrl(docData?.signatureDataUrl);
  const sigBlockH = safeSig ? 30 : 18;
  ensureSpace(sigBlockH + 8, false);

  const sigCenterX = PAGE_W - MARGIN - 42;
  const sigLineY = y + (safeSig ? 17 : 8);

  if (safeSig) {
    try {
      doc.addImage(safeSig, detectImageFormat(safeSig), sigCenterX - 28, y + 1, 56, 15.5, undefined, 'FAST');
    } catch {
      // ignora assinatura inválida
    }
  }

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.line(sigCenterX - 36, sigLineY, sigCenterX + 36, sigLineY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...palette.textDark);
  doc.text(pdfSafeText(company?.name || 'Responsável Técnico'), sigCenterX, sigLineY + 4.4, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...palette.textMuted);
  doc.text(
    pdfSafeText(company?.document ? `CPF/CNPJ: ${company.document}` : 'Assinatura Digital'),
    sigCenterX,
    sigLineY + 8.2,
    { align: 'center' }
  );

  // ==========================
  // 7. RODAPÉ & MARCA D'ÁGUA DEMO (0 MARCA D'ÁGUA SE VIP!)
  // ==========================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);

    if (!isVip) {
      // Marca d'água sutil apenas no modo demonstração
      try {
        if (typeof doc.GState === 'function') {
          doc.saveGraphicsState();
          doc.setGState(new doc.GState({ opacity: 0.08 }));
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(34);
        doc.setTextColor(100, 116, 139);
        doc.text('MODO DEMONSTRACAO', PAGE_W / 2, PAGE_H / 2 + 12, {
          align: 'center',
          angle: 35
        });
        if (typeof doc.GState === 'function') {
          doc.restoreGraphicsState();
        }
      } catch {
        // Fallback sem opacidade se ambiente mock não suportar GState
      }

      doc.setFillColor(254, 243, 199);
      doc.rect(0, PAGE_H - 13.5, PAGE_W, 5.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(146, 64, 14);
      doc.text(
        'MODO DEMONSTRACAO - ATIVE SUA LICENCA VITALICIA NO ORCA.PRO PARA REMOVER ESTA FAIXA',
        PAGE_W / 2,
        PAGE_H - 9.8,
        { align: 'center' }
      );
    }

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(MARGIN, PAGE_H - 7.5, PAGE_W - MARGIN, PAGE_H - 7.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(148, 163, 184);
    doc.text(
      pdfSafeText(`${company?.name || 'ORÇA.PRO'}  |  ${docData?.number || ''}`),
      MARGIN,
      PAGE_H - 3.8
    );
    doc.text(`Página ${p} de ${totalPages}`, PAGE_W - MARGIN, PAGE_H - 3.8, { align: 'right' });
  }

  const filename = buildPdfFilename(docData);
  let blob = null;
  let file = null;

  try {
    blob = doc.output('blob');
    if (typeof File === 'function' && blob) {
      file = new File([blob], filename, { type: 'application/pdf' });
    }
  } catch {
    blob = null;
    file = null;
  }

  return {
    pdf: doc,
    blob,
    filename,
    file,
    pixCode,
    totals
  };
}

/**
 * Baixa diretamente o arquivo .pdf A4 no dispositivo do usuário.
 */
export function downloadDocumentPdf(docData, company, options = {}) {
  const result = generateDocumentPdf(docData, company, options);
  result.pdf.save(result.filename);
  return result;
}

/**
 * Compartilha o PDF nativamente no WhatsApp mobile via Web Share API (com fallback elegante
 * para download + abertura do link wa.me com mensagem e Pix Copia e Cola).
 */
export async function shareDocumentPdfWhatsApp(docData, company, options = {}) {
  const result = generateDocumentPdf(docData, company, options);
  const message = buildWhatsAppMessage(docData, company, result.pixCode, result.totals);
  const waUrl = buildWhatsAppUrl(docData?.clientPhone || '', message);

  const canUseNativeShare =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    result.file &&
    navigator.canShare({ files: [result.file] });

  if (canUseNativeShare) {
    try {
      await navigator.share({
        files: [result.file],
        title: `${docData?.type === 'recibo' ? 'Recibo' : 'Orçamento'} ${docData?.number || ''}`,
        text: message
      });
      return { method: 'native-share', filename: result.filename, waUrl, pixCode: result.pixCode };
    } catch (err) {
      if (err && err.name === 'AbortError') {
        return { method: 'cancelled', filename: result.filename, waUrl, pixCode: result.pixCode };
      }
      // Continua para fallback abaixo
    }
  }

  // Fallback elegante: baixa o PDF + retorna link wa.me pronto
  result.pdf.save(result.filename);
  return { method: 'fallback', filename: result.filename, waUrl, pixCode: result.pixCode, message };
}
