import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { jsPDF } from 'jspdf';

import {
  crc16Ccitt,
  sanitizeEmvText,
  sanitizeTxid,
  normalizePixKey,
  validatePixKey,
  generatePixBrCode,
  parseEmvTlv
} from '../app/src/pix-brcode.js';

import {
  createQrMatrix,
  generateQrSvg,
  generateQrSvgDataUrl
} from '../app/src/qrcode-svg.js';

import {
  calculateDocumentTotals,
  calculateDashboardKpis,
  convertQuoteToReceipt,
  escapeHtml,
  formatBRL,
  getSeedState,
  nextDocumentNumber,
  parseLocaleNumber,
  sanitizeDataImageUrl,
  validateBackupPayload,
  verifyVipCode
} from '../app/src/core.js';

import { generateDocumentPdf } from '../app/src/pdf-generator.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');

// ============================================================================
// 1. CRC16-CCITT OFICIAL BACEN / EMVCo
// ============================================================================
test('crc16Ccitt bate com o vetor de teste oficial "123456789" === "29B1"', () => {
  assert.equal(crc16Ccitt('123456789'), '29B1');
  assert.match(crc16Ccitt(''), /^[0-9A-F]{4}$/);
  assert.equal(crc16Ccitt(''), 'FFFF');
});

// ============================================================================
// 2. SANITIZAÇÃO, CHAVES PIX (5 TIPOS) E PAYLOAD EMV TLV COMPLETO
// ============================================================================
test('sanitizeEmvText remove acentos e trunca respeitando limites BACEN', () => {
  assert.equal(sanitizeEmvText('São Paulo', 15), 'SAO PAULO');
  assert.equal(sanitizeEmvText('Ação & Climatização Elétrica Ltda — ME', 25).length <= 25, true);
  assert.equal(sanitizeEmvText('Conceição do Araguaia', 15), 'CONCEICAO DO AR');
  assert.equal(sanitizeTxid('ORC-2026-001'), 'ORC2026001');
  assert.equal(sanitizeTxid('   '), '***');
});

test('validatePixKey e normalizePixKey validam todos os 5 tipos oficiais de chave Pix', () => {
  // 1. CPF (válido)
  const cpf = validatePixKey('529.982.247-25', 'auto');
  assert.equal(cpf.valid, true);
  assert.equal(cpf.type, 'cpf');
  assert.equal(cpf.normalized, '52998224725');
  assert.equal(normalizePixKey('529.982.247-25', 'cpf'), '52998224725');

  // CPF inválido
  assert.equal(validatePixKey('111.111.111-11', 'cpf').valid, false);
  assert.equal(validatePixKey('529.982.247-00', 'cpf').valid, false);

  // 2. CNPJ (válido)
  const cnpj = validatePixKey('11.222.333/0001-81', 'auto');
  assert.equal(cnpj.valid, true);
  assert.equal(cnpj.type, 'cnpj');
  assert.equal(cnpj.normalized, '11222333000181');
  assert.equal(validatePixKey('11.222.333/0001-99', 'cnpj').valid, false);

  // 3. Telefone (+55 + DDD + 9 dígitos)
  const phone1 = validatePixKey('(11) 98765-4321', 'auto');
  assert.equal(phone1.valid, true);
  assert.equal(phone1.type, 'phone');
  assert.equal(phone1.normalized, '+5511987654321');

  const phone2 = validatePixKey('+5521998877665', 'auto');
  assert.equal(phone2.valid, true);
  assert.equal(phone2.type, 'phone');
  assert.equal(phone2.normalized, '+5521998877665');

  // 4. E-mail
  const email = validatePixKey('  Financeiro@Vertice.COM.br ', 'auto');
  assert.equal(email.valid, true);
  assert.equal(email.type, 'email');
  assert.equal(email.normalized, 'financeiro@vertice.com.br');

  // 5. Chave Aleatória (EVP / UUID)
  const evp = validatePixKey('123E4567-E89B-12D3-A456-426614174000', 'auto');
  assert.equal(evp.valid, true);
  assert.equal(evp.type, 'evp');
  assert.equal(evp.normalized, '123e4567-e89b-12d3-a456-426614174000');
});

test('generatePixBrCode produz TLV EMV exato com valor, sem valor e CRC16-CCITT válido', () => {
  const cases = [
    { key: '529.982.247-25', keyType: 'cpf', expectedKey: '52998224725', amount: 150.5, txid: 'ORC-2026-001' },
    { key: '11.222.333/0001-81', keyType: 'cnpj', expectedKey: '11222333000181', amount: 2499.9, txid: 'REC-2026-009' },
    { key: '(11) 98765-4321', keyType: 'phone', expectedKey: '+5511987654321', amount: null, txid: '' },
    { key: 'pagamentos@vertice.com.br', keyType: 'email', expectedKey: 'pagamentos@vertice.com.br', amount: 890, txid: 'PIX77' },
    { key: '123e4567-e89b-12d3-a456-426614174000', keyType: 'evp', expectedKey: '123e4567-e89b-12d3-a456-426614174000', amount: 0, txid: 'EVP01' }
  ];

  for (const c of cases) {
    const payload = generatePixBrCode({
      key: c.key,
      keyType: c.keyType,
      merchantName: 'Vértice Engenharia & Climatização Ltda',
      merchantCity: 'São Paulo',
      amount: c.amount,
      txid: c.txid
    });

    // Verifica integridade estrutural TLV completa
    const fields = parseEmvTlv(payload);
    const byId = Object.fromEntries(fields.map((f) => [f.id, f]));

    assert.equal(byId['00']?.value, '01');
    assert.equal(byId['52']?.value, '0000');
    assert.equal(byId['53']?.value, '986');
    assert.equal(byId['58']?.value, 'BR');
    assert.equal(byId['59']?.value.length <= 25, true);
    assert.equal(byId['59']?.value, 'VERTICE ENGENHARIA CLIMAT');
    assert.equal(byId['59']?.value.length, 25);
    assert.equal(byId['60']?.value, 'SAO PAULO');

    // Subtags do campo 26 (Merchant Account Info)
    const sub26 = Object.fromEntries(parseEmvTlv(byId['26'].value).map((f) => [f.id, f]));
    assert.equal(sub26['00']?.value, 'br.gov.bcb.pix');
    assert.equal(sub26['01']?.value, c.expectedKey);

    // Campo 54 (Amount) apenas quando > 0
    if (c.amount && c.amount > 0) {
      assert.equal(byId['54']?.value, c.amount.toFixed(2));
    } else {
      assert.equal(byId['54'], undefined);
    }

    // Campo 62 (txid)
    const sub62 = Object.fromEntries(parseEmvTlv(byId['62'].value).map((f) => [f.id, f]));
    assert.equal(sub62['05']?.value, sanitizeTxid(c.txid));

    // Último campo deve ser 63 com CRC16-CCITT exato
    const lastField = fields[fields.length - 1];
    assert.equal(lastField.id, '63');
    assert.equal(lastField.length, 4);
    assert.equal(payload.slice(-8, -4), '6304');
    const recomputedCrc = crc16Ccitt(payload.slice(0, -4));
    assert.equal(lastField.value, recomputedCrc);
  }
});

// ============================================================================
// 3. QR CODE ISO/IEC 18004 OFFLINE (app/vendor/qrcode.min.js)
// ============================================================================
test('qrcode-svg gera matriz ISO/IEC 18004 e SVG vetorial nítido 100% offline', () => {
  const pixPayload = generatePixBrCode({
    key: 'contato@verticeengenharia.com.br',
    merchantName: 'Vertice Engenharia',
    merchantCity: 'Sao Paulo',
    amount: 1250,
    txid: 'ORC2026001'
  });

  const matrix = createQrMatrix(pixPayload, 'M');
  assert.ok(matrix.size >= 29 && matrix.size <= 177);
  // Finder pattern no canto superior esquerdo (0,0) é sempre escuro no padrão ISO/IEC 18004
  assert.equal(matrix.isDark(0, 0), true);
  assert.equal(matrix.isDark(0, 6), true);

  const svg = generateQrSvg(pixPayload, { size: 220, margin: 4 });
  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(svg.includes('shape-rendering="crispEdges"'));
  assert.ok(svg.includes('<path fill="#0B1120" d="M'));

  const dataUrl = generateQrSvgDataUrl(pixPayload);
  assert.ok(dataUrl.startsWith('data:image/svg+xml;charset=utf-8,'));
});

// ============================================================================
// 4. MOTOR FINANCEIRO, KPIs E CONVERSÃO PARA RECIBO
// ============================================================================
test('calculateDocumentTotals calcula subtotal, desconto (% e R$), sinal e impede total negativo', () => {
  // Desconto percentual + sinal 40%
  const t1 = calculateDocumentTotals({
    items: [
      { name: 'Serviço A', qty: 2, unit: 'serv', unitPrice: 500 },
      { name: 'Peça B', qty: 3, unit: 'un', unitPrice: 100 }
    ],
    discountType: 'percent',
    discountValue: 10,
    depositPercent: 40,
    pixTarget: 'deposit'
  });

  assert.equal(t1.subtotal, 1300);
  assert.equal(t1.discountAmount, 130);
  assert.equal(t1.total, 1170);
  assert.equal(t1.depositAmount, 468);
  assert.equal(t1.remainingAmount, 702);
  assert.equal(t1.pixAmount, 468);

  // Desconto fixo maior que o subtotal -> total NUNCA pode ser negativo!
  const t2 = calculateDocumentTotals({
    items: [{ name: 'Item único', qty: 1, unit: 'un', unitPrice: 200 }],
    discountType: 'fixed',
    discountValue: 9999,
    depositPercent: 0
  });
  assert.equal(t2.subtotal, 200);
  assert.equal(t2.discountAmount, 200);
  assert.equal(t2.total, 0);
  assert.equal(t2.pixAmount, 0);

  // Formatação BRL e parse numérico pt-BR
  assert.equal(formatBRL(1250.5), 'R$ 1.250,50');
  assert.equal(formatBRL(0), 'R$ 0,00');
  assert.equal(parseLocaleNumber('1.250,75'), 1250.75);
});

test('nextDocumentNumber, convertQuoteToReceipt e calculateDashboardKpis operam com consistência', () => {
  const seed = getSeedState();
  const year = new Date().getFullYear();

  assert.equal(nextDocumentNumber(seed.documents, 'orcamento', year), `ORC-${year}-002`);
  assert.equal(nextDocumentNumber(seed.documents, 'recibo', year), `REC-${year}-002`);

  const receipt = convertQuoteToReceipt(seed.documents[0], seed.documents);
  assert.equal(receipt.type, 'recibo');
  assert.equal(receipt.status, 'pago');
  assert.equal(receipt.number, `REC-${year}-002`);
  assert.equal(receipt.sourceQuoteNumber, seed.documents[0].number);

  const kpis = calculateDashboardKpis(seed.documents);
  assert.ok(kpis.monthlyRevenue > 0);
  assert.ok(kpis.openAmount > 0);
  assert.equal(kpis.counts.all, 2);
  assert.equal(kpis.counts.pago, 1);
  assert.equal(kpis.counts.pendente, 1);
});

// ============================================================================
// 5. SEGURANÇA OWASP (ANTI-XSS, SANITIZAÇÃO, BACKUP E VIP SHA-256)
// ============================================================================
test('escapeHtml neutraliza payloads XSS clássicos e atributos maliciosos', () => {
  const xss1 = '<script>alert("xss")</script>';
  const escaped1 = escapeHtml(xss1);
  assert.equal(escaped1.includes('<script>'), false);
  assert.equal(escaped1, '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');

  const xss2 = '"><img src=x onerror=alert(1)>';
  const escaped2 = escapeHtml(xss2);
  assert.equal(escaped2.includes('<img'), false);
  assert.ok(escaped2.startsWith('&quot;&gt;&lt;img'));
});

test('sanitizeDataImageUrl e validateBackupPayload bloqueiam payloads perigosos', () => {
  assert.equal(sanitizeDataImageUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeDataImageUrl('data:image/svg+xml;base64,PHN2Zz4='), '');
  assert.equal(
    sanitizeDataImageUrl('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=').startsWith('data:image/png;base64,'),
    true
  );

  assert.equal(validateBackupPayload('não é json').ok, false);
  assert.equal(validateBackupPayload('{}').ok, false);

  const seed = getSeedState();
  const validBackup = validateBackupPayload(JSON.stringify({ app: 'ORÇA.PRO', data: seed }));
  assert.equal(validBackup.ok, true);
  assert.equal(validBackup.data.documents.length, seed.documents.length);
});

test('verifyVipCode valida chaves via SHA-256 sem expor strings puras em core.js', async () => {
  assert.equal((await verifyVipCode('ORCAPRO-2026-VIP')).valid, true);
  assert.equal((await verifyVipCode('  orcapro-vitalicio  ')).valid, true);
  assert.equal((await verifyVipCode('ELON-ORCAPRO-2026')).valid, true);
  assert.equal((await verifyVipCode('CHAVE-FALSA-123')).valid, false);
  assert.equal((await verifyVipCode('')).valid, false);

  // Garante que nenhuma chave pura está hardcoded no código-fonte de produção
  const coreSource = fs.readFileSync(path.join(PROJECT_ROOT, 'app', 'src', 'core.js'), 'utf8');
  assert.equal(coreSource.includes('ORCAPRO-2026-VIP'), false);
  assert.equal(coreSource.includes('ORCAPRO-VITALICIO'), false);
  assert.equal(coreSource.includes('ELON-ORCAPRO-2026'), false);
});

// ============================================================================
// 6. GERADOR DE PDF A4 VETORIAL REAL (3 TEMAS + VIP VS DEMO)
// ============================================================================
test('generateDocumentPdf gera PDF A4 vetorial válido nos 3 temas e respeita marca d\'água VIP/Demo', () => {
  const seed = getSeedState();
  const baseDoc = seed.documents[0];

  for (const theme of ['obsidian', 'swiss', 'emerald']) {
    const resVip = generateDocumentPdf(
      { ...baseDoc, theme },
      seed.company,
      { isVip: true, jsPDFClass: jsPDF }
    );
    const pdfBufferVip = Buffer.from(resVip.pdf.output('arraybuffer'));
    assert.ok(pdfBufferVip.subarray(0, 5).toString('ascii') === '%PDF-', `PDF inválido no tema ${theme}`);
    assert.ok(pdfBufferVip.length > 1500, `PDF muito pequeno no tema ${theme}`);
    assert.ok(resVip.pixCode.startsWith('000201'), 'Pix BR Code deve ser gerado junto ao PDF');
  }

  // Modo demonstração vs VIP
  const resDemo = generateDocumentPdf(baseDoc, seed.company, { isVip: false, jsPDFClass: jsPDF });
  const resVip = generateDocumentPdf(baseDoc, seed.company, { isVip: true, jsPDFClass: jsPDF });
  assert.ok(resDemo.pdf.output('arraybuffer').byteLength > 1500);
  assert.ok(resVip.pdf.output('arraybuffer').byteLength > 1500);
  assert.notEqual(
    resDemo.pdf.output('arraybuffer').byteLength,
    resVip.pdf.output('arraybuffer').byteLength,
    'PDF em modo demo deve incluir faixa/marca d\'água diferenciando-se do PDF VIP limpo'
  );
});
