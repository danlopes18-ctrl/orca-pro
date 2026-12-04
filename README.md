# ORÇA.PRO — Orçamentos Executivos em PDF A4, Recibos Assinados & QR Code Pix (PWA Offline-First)

> **Gerador executivo de orçamentos em PDF A4 vetorial, recibos com assinatura digital e QR Code Pix oficial BACEN (EMV/BR Code + CRC16-CCITT) — 100% offline, privado no navegador e zero mensalidade.**
>
> *Executive A4 PDF quote & signed receipt generator with native Brazilian Pix BR Code (EMV/CRC16-CCITT) QR Code — 100% offline-first PWA, zero backend, privacy-first.*

- **Landing Page:** https://danlopes18-ctrl.github.io/orca-pro/
- **Micro-App PWA (Demo):** https://danlopes18-ctrl.github.io/orca-pro/app/?demo=1

---

## Principais Recursos

- **PDF A4 Vetorial 100% Offline (`jsPDF` embutido em `app/vendor/`):** gera documentos nítidos em 3 temas executivos — **Obsidian Executive**, **Swiss Clean Light** e **Emerald Corporate**.
- **QR Code Pix Oficial Padrão BACEN (`app/src/pix-brcode.js` + `app/src/qrcode-svg.js`):** validação dos 5 tipos de chave Pix (CPF, CNPJ, E-mail, Telefone `+55`, EVP/Aleatória), montagem TLV EMV oficial e checksum **CRC16-CCITT (`0x1021`)**, com opção de cobrar o valor total ou apenas o sinal/entrada.
- **Painel Financeiro "Meu Caixa":** KPIs em tempo real (Faturado no Mês, Em Aberto, Taxa de Fechamento, Ticket Médio), funil de conversão e conversão **Orçamento → Recibo Pago** em 1 clique.
- **Assinatura Digital na Tela (Touch + Mouse):** desenhada no `<canvas>` e incorporada diretamente ao preview ao vivo e ao PDF A4.
- **Catálogo de Serviços & Mini-CRM de Clientes:** inserção em 1 clique, persistência local em `localStorage` com exportação/importação de backup JSON validado.
- **PWA Instalável (`manifest.webmanifest` + `sw.js`):** funciona no iPhone, Android e desktop sem internet e com tema Claro/Escuro.
- **Segurança OWASP Client-Side:** escape estrito de HTML (`escapeHtml`), validação de Data URLs (`sanitizeDataImageUrl` bloqueando SVG/JS), validação estrutural de backups e verificação de licença VIP por hash SHA-256 sem expor chaves em texto puro.

---

## Estrutura do Projeto

```text
orca-pro/
├── index.html                  # Landing page comercial PT-BR (temas PDF + calculadora ROI)
├── landing.css                 # Design system dark mode da landing page
├── manifest.webmanifest        # Manifesto PWA (caminhos relativos para GitHub Pages)
├── sw.js                       # Service Worker offline-first (Stale-While-Revalidate)
├── assets/                     # Ícones PWA (192/512/Apple Touch) e capa OpenGraph
├── app/
│   ├── index.html              # Micro-app PWA completo (5 telas + Bottom Nav mobile)
│   ├── styles.css              # UI fintech responsiva (Dark/Light + impressão @media print)
│   ├── app.js                  # Controlador SPA, editor split-screen, assinatura e backup
│   ├── src/
│   │   ├── core.js             # Motor financeiro, KPIs, OWASP, licença SHA-256 e seed
│   │   ├── pix-brcode.js       # Gerador EMVCo/BACEN BR Code + CRC16-CCITT
│   │   ├── qrcode-svg.js       # Wrapper ISO/IEC 18004 vetorial offline
│   │   └── pdf-generator.js    # Engine vetorial A4 multi-tema (jsPDF)
│   └── vendor/
│       ├── jspdf.umd.min.js    # Bundle local offline do jsPDF
│       └── qrcode.min.js       # Bundle local offline do gerador QR Code
└── tests/
    └── pix-and-core.test.mjs   # Suite de testes unitários (Pix, QR, KPIs, OWASP, PDF)
```

---

## Desenvolvimento & Testes

Requisitos: Node.js 20+.

```bash
# Executar suite de testes unitários (11 testes: Pix CRC16, QR SVG, KPIs, OWASP XSS, PDF A4)
npm test

# Servir localmente (exemplo com Python ou qualquer servidor estático)
python -m http.server 4183
# Acesse: http://127.0.0.1:4183/ e http://127.0.0.1:4183/app/?demo=1
```

---

## Licença

Copyright © 2026 ORÇA.PRO. Todos os direitos reservados.
