/**
 * ORÇA.PRO — Gerador Vetorial de QR Code ISO/IEC 18004 (100% Offline)
 * Usa o bundle local app/vendor/qrcode.min.js (zero CDN, zero dependência externa).
 */

import QRCodeCore from '../vendor/qrcode.min.js';

function escapeAttr(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Cria a matriz binária oficial ISO/IEC 18004 do QR Code.
 * @param {string} text
 * @param {'L'|'M'|'Q'|'H'} [errorCorrectionLevel='M']
 * @returns {{ size: number, isDark: (row: number, col: number) => boolean }}
 */
export function createQrMatrix(text, errorCorrectionLevel = 'M') {
  const payload = String(text ?? '').trim();
  if (!payload) {
    throw new Error('Conteúdo vazio para geração do QR Code.');
  }

  const qr = QRCodeCore.create(payload, { errorCorrectionLevel });
  const modules = qr.modules;
  const size = modules.size;

  return {
    size,
    isDark(row, col) {
      if (row < 0 || col < 0 || row >= size || col >= size) return false;
      return Boolean(modules.get(row, col));
    }
  };
}

/**
 * Gera um SVG vetorial nítido (path otimizado por run-length horizontal, quiet zone padrão 4 módulos).
 * 100% legível por todos os aplicativos bancários brasileiros.
 *
 * @param {string} text
 * @param {object} [options]
 * @param {number} [options.margin=4] Quiet zone em módulos (ISO recomenda >= 4)
 * @param {string} [options.darkColor='#0B1120']
 * @param {string} [options.lightColor='#FFFFFF']
 * @param {number} [options.size=220]
 * @param {'L'|'M'|'Q'|'H'} [options.errorCorrectionLevel='M']
 * @param {string} [options.className='']
 * @param {string} [options.ariaLabel='QR Code Pix']
 * @returns {string}
 */
export function generateQrSvg(text, options = {}) {
  const {
    margin = 4,
    darkColor = '#0B1120',
    lightColor = '#FFFFFF',
    size = 220,
    errorCorrectionLevel = 'M',
    className = '',
    ariaLabel = 'QR Code Pix'
  } = options;

  const matrix = createQrMatrix(text, errorCorrectionLevel);
  const quiet = Math.max(2, Math.floor(margin));
  const total = matrix.size + quiet * 2;

  const pathCommands = [];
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
      const runLen = col - startCol;
      pathCommands.push(`M${startCol + quiet} ${row + quiet}h${runLen}v1h-${runLen}z`);
    }
  }

  const classAttr = className ? ` class="${escapeAttr(className)}"` : '';
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${Number(size) || 220}" height="${Number(size) || 220}" role="img" aria-label="${escapeAttr(ariaLabel)}" shape-rendering="crispEdges"${classAttr}>`,
    `<rect width="${total}" height="${total}" fill="${escapeAttr(lightColor)}"/>`,
    `<path fill="${escapeAttr(darkColor)}" d="${pathCommands.join('')}"/>`,
    `</svg>`
  ].join('');
}

/**
 * Retorna um Data URL SVG pronto para uso em <img> ou previews offline.
 * @param {string} text
 * @param {object} [options]
 * @returns {string}
 */
export function generateQrSvgDataUrl(text, options = {}) {
  const svg = generateQrSvg(text, options);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
