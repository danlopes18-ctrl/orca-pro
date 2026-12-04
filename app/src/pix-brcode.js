/**
 * ORÇA.PRO — Motor Oficial de Pix BR Code (EMV QRCPS-MPM BACEN)
 * Zero dependências externas. 100% conforme Manual de Padrões para Iniciação do Pix.
 */

const UTF8_ENCODER = new TextEncoder();

/**
 * Calcula o CRC16-CCITT (CRC-16/CCITT-FALSE: polinômio 0x1021, init 0xFFFF, xorOut 0x0000).
 * Vetor de teste oficial: crc16Ccitt('123456789') === '29B1'.
 * @param {string} payload
 * @returns {string} 4 dígitos hexadecimais MAIÚSCULOS
 */
export function crc16Ccitt(payload) {
  const bytes = UTF8_ENCODER.encode(String(payload ?? ''));
  let crc = 0xffff;

  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }

  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Remove acentos, caracteres fora da faixa ASCII EMV segura e trunca no tamanho máximo.
 * @param {string} text
 * @param {number} maxLength
 * @param {{ uppercase?: boolean }} [options]
 * @returns {string}
 */
export function sanitizeEmvText(text, maxLength = 25, options = {}) {
  const { uppercase = true } = options;
  const normalized = String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 .,/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const cased = uppercase ? normalized.toUpperCase() : normalized;
  return cased.slice(0, Math.max(0, maxLength)).trim();
}

/**
 * Sanitiza o identificador da transação (txid) para padrão alfanumérico EMV (<= 25 chars).
 * Se vazio após sanitização, retorna '***' conforme especificação BACEN para Pix estático.
 * @param {string} txid
 * @returns {string}
 */
export function sanitizeTxid(txid) {
  const cleaned = String(txid ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(0, 25);
  return cleaned.length > 0 ? cleaned : '***';
}

/**
 * Valida dígitos verificadores de CPF (11 dígitos).
 * @param {string} digits
 * @returns {boolean}
 */
export function isValidCpf(digits) {
  const clean = String(digits ?? '').replace(/\D/g, '');
  if (clean.length !== 11 || /^(\d)\1{10}$/.test(clean)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(clean[i]) * (10 - i);
  }
  let check1 = (sum * 10) % 11;
  if (check1 === 10) check1 = 0;
  if (check1 !== Number(clean[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += Number(clean[i]) * (11 - i);
  }
  let check2 = (sum * 10) % 11;
  if (check2 === 10) check2 = 0;
  return check2 === Number(clean[10]);
}

/**
 * Valida dígitos verificadores de CNPJ (14 dígitos).
 * @param {string} digits
 * @returns {boolean}
 */
export function isValidCnpj(digits) {
  const clean = String(digits ?? '').replace(/\D/g, '');
  if (clean.length !== 14 || /^(\d)\1{13}$/.test(clean)) return false;

  const calcDigit = (base, weights) => {
    let total = 0;
    for (let i = 0; i < weights.length; i++) {
      total += Number(base[i]) * weights[i];
    }
    const rem = total % 11;
    return rem < 2 ? 0 : 11 - rem;
  };

  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const d1 = calcDigit(clean, w1);
  if (d1 !== Number(clean[12])) return false;
  const d2 = calcDigit(clean, w2);
  return d2 === Number(clean[13]);
}

const EMAIL_RE = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;
const EVP_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_DDD_RE = /^[1-9]{2}$/;

/**
 * Detecta automaticamente o tipo de chave Pix com heurística brasileira inteligente.
 * @param {string} rawKey
 * @returns {'cpf'|'cnpj'|'phone'|'email'|'evp'|'invalid'}
 */
export function detectPixKeyType(rawKey) {
  const trimmed = String(rawKey ?? '').trim();
  if (!trimmed) return 'invalid';

  if (EVP_RE.test(trimmed)) return 'evp';
  if (trimmed.includes('@')) {
    return EMAIL_RE.test(trimmed) && trimmed.length <= 77 ? 'email' : 'invalid';
  }

  const digits = trimmed.replace(/\D/g, '');

  // Telefone explícito com +55 ou formatação típica (11) 9....
  if (trimmed.startsWith('+')) {
    if (digits.length === 13 && digits.startsWith('55') && VALID_DDD_RE.test(digits.slice(2, 4)) && digits[4] === '9') {
      return 'phone';
    }
    return 'invalid';
  }

  if (/[()]/.test(trimmed)) {
    if (digits.length === 11 && VALID_DDD_RE.test(digits.slice(0, 2)) && digits[2] === '9') {
      return 'phone';
    }
    if (digits.length === 13 && digits.startsWith('55') && VALID_DDD_RE.test(digits.slice(2, 4)) && digits[4] === '9') {
      return 'phone';
    }
    return 'invalid';
  }

  if (digits.length === 14 && isValidCnpj(digits)) return 'cnpj';
  if (digits.length === 13 && digits.startsWith('55') && VALID_DDD_RE.test(digits.slice(2, 4)) && digits[4] === '9') {
    return 'phone';
  }
  if (digits.length === 11) {
    // Se tiver pontos/hífen típico de CPF (000.000.000-00)
    if (trimmed.includes('.')) {
      return isValidCpf(digits) ? 'cpf' : 'invalid';
    }
    if (isValidCpf(digits)) return 'cpf';
    if (VALID_DDD_RE.test(digits.slice(0, 2)) && digits[2] === '9') return 'phone';
    return 'invalid';
  }

  return 'invalid';
}

/**
 * Normaliza a chave Pix para o formato exato exigido pelo BACEN no campo 26.01.
 * @param {string} rawKey
 * @param {'auto'|'cpf'|'cnpj'|'phone'|'email'|'evp'} [keyType='auto']
 * @returns {string}
 */
export function normalizePixKey(rawKey, keyType = 'auto') {
  const trimmed = String(rawKey ?? '').trim();
  if (!trimmed) return '';

  const resolvedType = keyType === 'auto' ? detectPixKeyType(trimmed) : keyType;
  const digits = trimmed.replace(/\D/g, '');

  switch (resolvedType) {
    case 'cpf':
      return digits;
    case 'cnpj':
      return digits;
    case 'phone': {
      if (digits.length === 11) {
        return `+55${digits}`;
      }
      if (digits.length === 13 && digits.startsWith('55')) {
        return `+${digits}`;
      }
      if (trimmed.startsWith('+')) {
        return `+${digits}`;
      }
      return digits ? `+55${digits}` : '';
    }
    case 'email':
      return trimmed.toLowerCase();
    case 'evp':
      return trimmed.toLowerCase();
    default:
      return trimmed;
  }
}

/**
 * Formata a chave Pix para exibição humana legível no PDF/UI.
 * @param {string} normalized
 * @param {string} type
 * @returns {string}
 */
export function formatPixKeyDisplay(normalized, type) {
  if (!normalized) return '';
  if (type === 'cpf' && normalized.length === 11) {
    return `${normalized.slice(0, 3)}.${normalized.slice(3, 6)}.${normalized.slice(6, 9)}-${normalized.slice(9)}`;
  }
  if (type === 'cnpj' && normalized.length === 14) {
    return `${normalized.slice(0, 2)}.${normalized.slice(2, 5)}.${normalized.slice(5, 8)}/${normalized.slice(8, 12)}-${normalized.slice(12)}`;
  }
  if (type === 'phone' && /^\+55\d{11}$/.test(normalized)) {
    const ddd = normalized.slice(3, 5);
    const p1 = normalized.slice(5, 10);
    const p2 = normalized.slice(10, 14);
    return `+55 (${ddd}) ${p1}-${p2}`;
  }
  return normalized;
}

/**
 * Valida e normaliza uma chave Pix nos 5 formatos oficiais do BACEN.
 * @param {string} rawKey
 * @param {'auto'|'cpf'|'cnpj'|'phone'|'email'|'evp'} [keyType='auto']
 * @returns {{ valid: boolean, type: string, normalized: string, formatted: string, label: string, error?: string }}
 */
export function validatePixKey(rawKey, keyType = 'auto') {
  const trimmed = String(rawKey ?? '').trim();
  if (!trimmed) {
    return {
      valid: false,
      type: 'invalid',
      normalized: '',
      formatted: '',
      label: 'Chave vazia',
      error: 'Informe uma chave Pix válida (CPF, CNPJ, Celular, E-mail ou Aleatória).'
    };
  }

  const resolvedType = keyType === 'auto' ? detectPixKeyType(trimmed) : keyType;
  const normalized = normalizePixKey(trimmed, resolvedType);

  switch (resolvedType) {
    case 'cpf':
      if (!isValidCpf(normalized)) {
        return {
          valid: false,
          type: 'cpf',
          normalized,
          formatted: normalized,
          label: 'CPF',
          error: 'CPF inválido. Verifique os 11 dígitos.'
        };
      }
      return {
        valid: true,
        type: 'cpf',
        normalized,
        formatted: formatPixKeyDisplay(normalized, 'cpf'),
        label: 'CPF'
      };

    case 'cnpj':
      if (!isValidCnpj(normalized)) {
        return {
          valid: false,
          type: 'cnpj',
          normalized,
          formatted: normalized,
          label: 'CNPJ',
          error: 'CNPJ inválido. Verifique os 14 dígitos.'
        };
      }
      return {
        valid: true,
        type: 'cnpj',
        normalized,
        formatted: formatPixKeyDisplay(normalized, 'cnpj'),
        label: 'CNPJ'
      };

    case 'phone': {
      const validPhone = /^\+55[1-9]{2}9\d{8}$/.test(normalized);
      if (!validPhone) {
        return {
          valid: false,
          type: 'phone',
          normalized,
          formatted: normalized,
          label: 'Telefone',
          error: 'Telefone inválido. Use DDD + 9 dígitos (ex.: (11) 98765-4321).'
        };
      }
      return {
        valid: true,
        type: 'phone',
        normalized,
        formatted: formatPixKeyDisplay(normalized, 'phone'),
        label: 'Celular'
      };
    }

    case 'email': {
      const validEmail = EMAIL_RE.test(normalized) && normalized.length <= 77;
      if (!validEmail) {
        return {
          valid: false,
          type: 'email',
          normalized,
          formatted: normalized,
          label: 'E-mail',
          error: 'E-mail inválido ou acima de 77 caracteres.'
        };
      }
      return {
        valid: true,
        type: 'email',
        normalized,
        formatted: normalized,
        label: 'E-mail'
      };
    }

    case 'evp': {
      const validEvp = EVP_RE.test(normalized);
      if (!validEvp) {
        return {
          valid: false,
          type: 'evp',
          normalized,
          formatted: normalized,
          label: 'Chave Aleatória (EVP)',
          error: 'Chave aleatória deve seguir o padrão UUID (36 caracteres).'
        };
      }
      return {
        valid: true,
        type: 'evp',
        normalized,
        formatted: normalized,
        label: 'Chave Aleatória'
      };
    }

    default:
      return {
        valid: false,
        type: 'invalid',
        normalized: trimmed,
        formatted: trimmed,
        label: 'Desconhecido',
        error: 'Formato de chave Pix não reconhecido. Selecione o tipo ou verifique a digitação.'
      };
  }
}

/**
 * Monta um campo TLV (Tag-Length-Value) no padrão EMVCo.
 * @param {string} id 2 dígitos
 * @param {string} value
 * @returns {string}
 */
export function formatTlv(id, value) {
  const str = String(value ?? '');
  const byteLength = UTF8_ENCODER.encode(str).length;
  if (byteLength > 99) {
    throw new Error(`Campo EMV "${id}" excedeu o limite máximo de 99 bytes (${byteLength}).`);
  }
  return `${id}${String(byteLength).padStart(2, '0')}${str}`;
}

/**
 * Faz o parse de um payload EMV TLV de nível superior para inspeção e testes.
 * @param {string} payload
 * @returns {Array<{ id: string, length: number, value: string }>}
 */
export function parseEmvTlv(payload) {
  const str = String(payload ?? '');
  const fields = [];
  let offset = 0;

  while (offset < str.length) {
    if (offset + 4 > str.length) {
      throw new Error(`Payload EMV truncado no offset ${offset}.`);
    }
    const id = str.slice(offset, offset + 2);
    const lenStr = str.slice(offset + 2, offset + 4);
    if (!/^\d{2}$/.test(lenStr)) {
      throw new Error(`Tamanho TLV inválido "${lenStr}" na tag ${id}.`);
    }
    const length = Number(lenStr);
    const start = offset + 4;
    const end = start + length;
    if (end > str.length) {
      throw new Error(`Valor da tag ${id} excede tamanho do payload.`);
    }
    fields.push({ id, length, value: str.slice(start, end) });
    offset = end;
  }

  return fields;
}

/**
 * Gera o código Pix BR Code (Copia e Cola / conteúdo do QR Code) oficial do BACEN.
 *
 * @param {object} params
 * @param {string} params.key Chave Pix (CPF, CNPJ, Telefone, E-mail ou EVP)
 * @param {'auto'|'cpf'|'cnpj'|'phone'|'email'|'evp'} [params.keyType='auto']
 * @param {string} params.merchantName Nome do recebedor (será sanitizado para <= 25 chars)
 * @param {string} params.merchantCity Cidade do recebedor (será sanitizada para <= 15 chars)
 * @param {number|null|undefined} [params.amount] Valor opcional em BRL (> 0)
 * @param {string} [params.txid='***'] Identificador alfanumérico (<= 25 chars)
 * @param {string} [params.description=''] Descrição opcional no campo 26.02
 * @returns {string} Payload BR Code completo com CRC16-CCITT válido
 */
export function generatePixBrCode({
  key,
  keyType = 'auto',
  merchantName = 'RECEBEDOR',
  merchantCity = 'BRASIL',
  amount = null,
  txid = '***',
  description = ''
}) {
  const keyCheck = validatePixKey(key, keyType);
  if (!keyCheck.valid) {
    throw new Error(keyCheck.error || 'Chave Pix inválida.');
  }

  // Campo 26: Merchant Account Information (GUI + Chave + Descrição opcional)
  const guiField = formatTlv('00', 'br.gov.bcb.pix');
  const keyField = formatTlv('01', keyCheck.normalized);
  let descField = '';
  const cleanDesc = sanitizeEmvText(description, 72, { uppercase: false });
  if (cleanDesc) {
    // Tag 26 total máximo é 99 bytes
    const availableForDesc = 99 - guiField.length - keyField.length - 4;
    if (availableForDesc >= 1) {
      descField = formatTlv('02', cleanDesc.slice(0, availableForDesc).trim());
    }
  }
  const merchantAccountInfo = formatTlv('26', `${guiField}${keyField}${descField}`);

  const cleanName = sanitizeEmvText(merchantName, 25) || 'RECEBEDOR';
  const cleanCity = sanitizeEmvText(merchantCity, 15) || 'BRASIL';
  const cleanTxid = sanitizeTxid(txid);

  const parts = [
    formatTlv('00', '01'), // Payload Format Indicator
    merchantAccountInfo, // Merchant Account Information (Pix)
    formatTlv('52', '0000'), // Merchant Category Code
    formatTlv('53', '986') // Transaction Currency (BRL)
  ];

  const numericAmount = amount === null || amount === undefined || amount === '' ? 0 : Number(amount);
  if (Number.isFinite(numericAmount) && numericAmount > 0) {
    parts.push(formatTlv('54', numericAmount.toFixed(2)));
  }

  parts.push(
    formatTlv('58', 'BR'), // Country Code
    formatTlv('59', cleanName), // Merchant Name
    formatTlv('60', cleanCity), // Merchant City
    formatTlv('62', formatTlv('05', cleanTxid)) // Additional Data Field Template (txid)
  );

  const payloadWithoutCrc = `${parts.join('')}6304`;
  const crc = crc16Ccitt(payloadWithoutCrc);
  return `${payloadWithoutCrc}${crc}`;
}
