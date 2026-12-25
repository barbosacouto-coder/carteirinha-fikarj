// Cartao novo (azul = faixa preta, verde = 10o a 1o kyu).
// As logomarcas ficam em assets/logos/ (um arquivo por sigla): cada atleta baixa so a da propria associacao.
const CARTAO_HTML = "<div id=\"printArea\" class=\"cartoes\">\n<div class=\"slot\"><span class=\"text-xs uppercase font-bold tracking-widest text-gray-400 mb-2\">Frente da Carteirinha</span>\n<div class=\"cardwrap\"><div class=\"cardscale\"><div id=\"cardFront\" class=\"card\"><div class=\"fundo\"></div>\n  <div class=\"band\"><i></i><i></i><i></i></div>\n  <div class=\"topo\">\n    <div class=\"marca\"><div class=\"circ\"><svg viewBox=\"0 0 300 300\" style=\"width:100%;height:100%\" xmlns=\"http://www.w3.org/2000/svg\">\n                <circle cx=\"150\" cy=\"150\" r=\"146\" fill=\"#FFFFFF\" stroke=\"#000000\" stroke-width=\"5\"/>\n                <circle cx=\"150\" cy=\"150\" r=\"108\" fill=\"none\" stroke=\"#000000\" stroke-width=\"6\"/>\n                <circle cx=\"150\" cy=\"150\" r=\"97\" fill=\"none\" stroke=\"#000000\" stroke-width=\"5\"/>\n                <circle cx=\"150\" cy=\"150\" r=\"87\" fill=\"none\" stroke=\"#000000\" stroke-width=\"4\"/>\n                <path d=\"M 72 115 A 82 82 0 0 1 228 115 Z\" fill=\"#009FE3\"/>\n                <g fill=\"#FFFFFF\" stroke=\"#000000\" stroke-width=\"2.5\">\n                  <rect x=\"126\" y=\"75\" width=\"48\" height=\"28\" rx=\"8\"/>\n                  <line x1=\"138\" y1=\"75\" x2=\"138\" y2=\"98\"/>\n                  <line x1=\"150\" y1=\"75\" x2=\"150\" y2=\"98\"/>\n                  <line x1=\"162\" y1=\"75\" x2=\"162\" y2=\"98\"/>\n                  <path d=\"M 132 98 Q 152 108 172 96 L 172 106 Q 150 114 132 104 Z\"/>\n                </g>\n                <path d=\"M 75 186 L 145 186 L 145 228 A 82 82 0 0 1 75 186 Z\" fill=\"#009640\"/>\n                <path d=\"M 155 186 L 225 186 A 82 82 0 0 1 155 228 Z\" fill=\"#BE1622\"/>\n                <rect x=\"35\" y=\"116\" width=\"230\" height=\"68\" fill=\"#FFFFFF\"/>\n                <text x=\"150\" y=\"169\" font-family=\"Impact, Arial Black, sans-serif\" font-size=\"64\" font-weight=\"900\" fill=\"#000000\" text-anchor=\"middle\" letter-spacing=\"3\">FIKARJ</text>\n                <path id=\"topTextArc\" d=\"M 32 145 A 118 118 0 0 1 268 145\" fill=\"none\"/>\n                <path id=\"bottomTextArc\" d=\"M 272 158 A 122 122 0 0 1 28 158\" fill=\"none\"/>\n                <text font-family=\"Arial, sans-serif\" font-size=\"16.5\" font-weight=\"900\" fill=\"#000000\" letter-spacing=\"1\">\n                  <textPath href=\"#topTextArc\" startOffset=\"50%\" text-anchor=\"middle\">FEDERA\u00c7\u00c3O INTERESTILOS DE</textPath>\n                </text>\n                <text font-family=\"Arial, sans-serif\" font-size=\"16\" font-weight=\"900\" fill=\"#000000\" letter-spacing=\"1\">\n                  <textPath href=\"#bottomTextArc\" startOffset=\"50%\" text-anchor=\"middle\">KARATE DO RIO DE JANEIRO</textPath>\n                </text>\n              </svg></div>\n      <div><div class=\"t1\">FIKARJ</div><div class=\"t2\">Federa\u00e7\u00e3o Interestilos de Karate</div><div class=\"t3\">Estado do Rio de Janeiro</div><div class=\"t3 cnpj\">CNPJ: 47.669.249/0001-58</div></div></div>\n    <div class=\"dir\"><div><span id=\"cardTarja\" class=\"tarja\"></span><div class=\"reg\" id=\"cardReg\"></div></div><div id=\"assocLogoBox\" class=\"circ assoc\"></div></div>\n  </div>\n  <div class=\"titulo\" id=\"cardTitulo\"></div>\n  <div class=\"corpo\">\n    <div class=\"fotoBox\" id=\"fotoBox\"><img id=\"fotoImg\" alt=\"\"></div>\n    <div class=\"lab\">Filiado Oficial</div>\n    <div class=\"nomeb\" id=\"cardNome\"></div>\n    <span class=\"cargo\" id=\"boxCargoDiretoria\"><span id=\"cardCargo\"></span></span> <span class=\"cargo presid\" id=\"boxPresidencia\"><span id=\"cardPresidencia\"></span></span>\n    <div class=\"g2\"><div class=\"box\"><div class=\"lab\">Gradua\u00e7\u00e3o</div><div class=\"val\" id=\"cardGrad\"></div></div><div class=\"box\"><div class=\"lab\">Estilo de Karat\u00ea</div><div class=\"val\" id=\"cardEstilo\"></div></div></div>\n    <div class=\"g3\"><div class=\"box\"><div class=\"lab\">Associa\u00e7\u00e3o de Origem</div><div class=\"val\" id=\"cardEntidade\"></div></div>\n      <div class=\"box ouro\"><div class=\"lab\" style=\"color:#fde68a\">Registro CNKB</div><div class=\"val mono\" id=\"cardCNKB\"></div></div>\n      <div class=\"box\"><div class=\"lab\">Validade Oficial</div><div class=\"val ok\" id=\"cardValidade\">31/01/2027</div></div></div>\n  </div>\n  <div><div class=\"rodape\"><span>Filiada \u00e0 Confedera\u00e7\u00e3o Nacional de Karate do Brasil (CNKB)</span><b>Gest\u00e3o 2026 / 2029</b></div><div class=\"band inv\"><i></i><i></i><i></i></div></div>\n</div></div></div></div>\n<div class=\"slot\"><span class=\"text-xs uppercase font-bold tracking-widest text-gray-400 mb-2\">Verso da Carteirinha</span>\n<div class=\"cardwrap\"><div class=\"cardscale\"><div id=\"cardBack\" class=\"card\"><div class=\"fundo\"></div>\n  <div class=\"band\"><i></i><i></i><i></i></div>\n  <div class=\"v-topo\"><span>Autenticidade e F\u00e9 P\u00fablica Desportiva</span><span id=\"authHash\"></span></div>\n  <div class=\"v-corpo\">\n    <div class=\"v-lin\"><div class=\"qrb\"><div id=\"qrcode\"></div></div>\n      <div class=\"v-txt\"><p>Aponte a c\u00e2mera para autenticar o registro e v\u00ednculo no banco de dados da FIKARJ/CNKB.</p>\n        <div class=\"v-leg\"><b>Embasamento Legal:</b> Autonomia Desportiva (Art. 217, CF/88 e Lei n\u00ba 14.597/2023 - Lei Geral do Esporte).\n          <em>* V\u00e1lida em todo o territ\u00f3rio nacional exclusivamente no Sistema Desportivo, mediante apresenta\u00e7\u00e3o conjunta de documento oficial de identidade com foto.</em></div></div></div>\n    <div class=\"v-logos\"><div><img class=\"wka\" src=\"assets/logos/WKA.png\" alt=\"WKA\"></div><div><img class=\"cnkb\" src=\"assets/logos/CNKB.png\" alt=\"CNKB\"></div></div>\n  </div>\n  <div><div class=\"rodape\"><span>Federa\u00e7\u00e3o Interestilos de Karate do Estado do Rio de Janeiro</span><b>Valida\u00e7\u00e3o Digital Ativa</b></div><div class=\"band inv\"><i></i><i></i><i></i></div></div>\n</div></div></div></div>\n</div>";
function montarCartao(idDestino) { document.getElementById(idDestino).innerHTML = CARTAO_HTML; ajustarEscalaCartoes(); }

// Escala os cartoes (500x316) para caber em qualquer tela: celular, tablet, desktop, retrato ou paisagem.
function definirEscalaCartoes(s) {
  document.querySelectorAll('#printArea .cardwrap').forEach(w => {
    w.style.width = (500 * s) + 'px';
    w.style.height = (316 * s) + 'px';
    w.firstElementChild.style.transform = s === 1 ? 'none' : 'scale(' + s + ')';
  });
}
function ajustarEscalaCartoes() {
  const area = document.getElementById('printArea');
  if (!area) return;
  const pai = area.parentElement;
  let largura = pai.getBoundingClientRect().width;
  if (!largura) largura = window.innerWidth - 20;
  largura = Math.min(largura, window.innerWidth) - 4;
  const sLado = (largura - 28) / 1000;                // escala para frente e verso lado a lado
  const paisagem = window.innerWidth > window.innerHeight;
  let s;
  if (sLado >= 1) s = 1;                              // tela larga: lado a lado, tamanho real
  else if (paisagem && sLado >= 0.7) s = sLado;       // celular/tablet deitado: lado a lado, tudo visivel de uma vez
  else s = Math.max(0.5, Math.min(1.5, largura / 500));   // retrato: um embaixo do outro, largura total
  definirEscalaCartoes(s);
}
window.addEventListener('resize', ajustarEscalaCartoes);
window.addEventListener('orientationchange', () => setTimeout(ajustarEscalaCartoes, 200));

// Reduz a letra ate o texto caber na caixa (nada fica cortado, nem na tela nem no PDF).
function ajustarTextoCartao(el, larguraMax) {
  if (!el) return;
  el.style.fontSize = '';
  let tam = parseFloat(getComputedStyle(el).fontSize);
  const lim = larguraMax || el.clientWidth;
  while (el.scrollWidth > lim + 0.5 && tam > 6) { tam -= 0.5; el.style.fontSize = tam + 'px'; }
}
// Mostra o QR Code em tela cheia, grande, para facilitar a leitura pela camera de outro celular.
function ampliarQR(url) {
  const ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:16px;cursor:zoom-out;';
  const caixa = document.createElement('div');
  caixa.style.cssText = 'background:#fff;padding:20px;';
  ov.appendChild(caixa);
  const tam = Math.max(148, Math.min(444, Math.floor((Math.min(window.innerWidth, window.innerHeight) - 120) / 37) * 37));
  new QRCode(caixa, { text: url, width: tam, height: tam, colorDark: '#000000', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.L });
  const t = document.createElement('div');
  t.style.cssText = 'color:#111;font:600 14px Montserrat,sans-serif;text-align:center;';
  t.textContent = 'Aponte a câmera para o QR Code. Toque na tela para fechar.';
  ov.appendChild(t);
  ov.onclick = () => ov.remove();
  document.body.appendChild(ov);
}

function ajustarTodosTextos() {
  ['cardNome', 'cardGrad', 'cardEstilo', 'cardEntidade', 'cardCNKB'].forEach(id => ajustarTextoCartao(document.getElementById(id)));
  ['cardCargo', 'cardPresidencia'].forEach(id => {
    const cg = document.getElementById(id);
    if (cg) { cg.style.fontSize = ''; let t = parseFloat(getComputedStyle(cg).fontSize); while (cg.parentElement.scrollWidth > 440 && t > 6) { t -= 0.5; cg.style.fontSize = t + 'px'; } }
  });
}
function regTxt(r) { return (r === null || r === undefined) ? '----' : String(r).padStart(4, '0'); }
// Presidente de associação (lista da aba Presidentes): a função aparece num campo próprio da carteirinha,
// separado do cargo na Federação; não repete quando o cargo já cita a presidência da própria associação.
function presidenciaAssociacao(cargo, sigla) {
  if (!sigla) return '';
  const titulo = 'PRESIDENTE DA ' + String(sigla).trim().toUpperCase();
  return String(cargo || '').toUpperCase().includes(titulo) ? '' : titulo;
}
function linhaParaAtleta(l) { return { r: l.registro, n: l.nome, g: l.graduacao, e: l.estilo, d: l.associacao, dn: l.associacao_nome, s: l.anuidade, cnkb: l.cnkb, cargo: l.cargo, presidencia: presidenciaAssociacao(l.cargo, l.presidente_de), tok: l.qr_token, foto: l.foto_status === 'aprovada' ? l.foto_url : null }; }

const _fotoBase64Cache = {};
async function carregarFotoBase64(caminho) {
  if (_fotoBase64Cache[caminho]) return _fotoBase64Cache[caminho];
  try {
    const url = await obterUrlFoto(caminho);
    if (!url) return null;
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    const b64 = await new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = rej;
      r.readAsDataURL(blob);
    });
    _fotoBase64Cache[caminho] = b64;
    return b64;
  } catch (e) {
    return null;
  }
}
// Estudo de Katas: só 1º Kyu e faixas pretas (Dan) veem o botão no portal.
function podeEstudoKatas(grad) { const g = String(grad || '').toUpperCase().trim(); return /^PRETA\b/.test(g) || /\bDAN\b/.test(g) || /(^|\D)1\s*[º°ª]?\s*KYU\b/.test(g); }
function atletaAtivo(l) { return /202[67]/.test(String(l.anuidade || l.s || '')); }
const NOMES_ASSOCIACOES = {
      "AFC": "Projeto Forma-se um Campeão (AFC)",
      "ASKAF": "Associação de Karate Fluminense (ASKAF)",
      "GOJUKAN": "Projeto Escola de Vida / Academia Goju Kan (GOJUKAN)",
      "GKDK": "Goju Ryu Karate-do Danketsu Kyokai (GKDK)",
      "FTDK": "Falcão's Team Dojo Karate (FTDK)",
      "LIONS": "Associação Lions Karate Team (LIONS)",
      "MFT": "Escola Menkyo Kai Fight Team (MFT)",
      "PETRVM": "Associação Pé na Trilha da Região das Agulhas Negras (PETRVM)",
      "OSKW": "Associação Old School Karate-do (Wado Ryu) (OSKW)",
      "AVKS": "Associação Village de Karate Shotokan (AVKS)",
      "PECAMPEOES": "Projeto Escola de Campeões (PECAMPEOES)",
      "GOSHIKAN": "Academia Goshi Kan (GOSHIKAN)",
      "KGK": "Associação KGK de Valença-RJ (KGK)",
      "AMKT": "Associação Minamihara de Karate Tradicional (AMKT)",
      "CHKS": "Dojo Chimu Honorato Karate Shotokan (CHKS)",
      "AKATSUKI": "Associação Dojo Akatzuki de Karate (AKATSUKI)",
      "PSKP": "Associação Sul Matogrossense de Cultura e Artes Marciais (Projeto Social Karate Pantaneiro) (PSKP)"
    };

    // Logomarcas oficiais embutidas, por sigla da associação
    const LOGOS_ASSOCIACOES = {"AFC": "assets/logos/AFC.png", "ASKAF": "assets/logos/ASKAF.png", "GOJUKAN": "assets/logos/GOJUKAN.png", "GKDK": "assets/logos/GKDK.png", "FTDK": "assets/logos/FTDK.png", "LIONS": "assets/logos/LIONS.png", "MFT": "assets/logos/MFT.png", "PETRVM": "assets/logos/PETRVM.png", "OSKW": "assets/logos/OSKW.png", "AVKS": "assets/logos/AVKS.png", "PECAMPEOES": "assets/logos/PECAMPEOES.png", "GOSHIKAN": "assets/logos/GOSHIKAN.png", "KGK": "assets/logos/KGK.png", "AMKT": "assets/logos/AMKT.png", "CHKS": "assets/logos/CHKS.png", "AKATSUKI": "assets/logos/AKATSUKI.png", "PSKP": "assets/logos/PSKP.png"};

    // Gera automaticamente um brasão vetorizado específico e elegante para cada associação
    function gerarLogoAssociacaoSVG(sigla) {
      const cores = {
        "AFC": { borda: "#BE1622", fundo: "#FEF2F2", texto: "#991B1B", detalhe: "#DC2626" },
        "ASKAF": { borda: "#009FE3", fundo: "#F0F9FF", texto: "#0369A1", detalhe: "#0284C7" },
        "GOJUKAN": { borda: "#009640", fundo: "#F0FDF4", texto: "#166534", detalhe: "#15803D" },
        "PETRVM": { borda: "#D4AF37", fundo: "#FFFBEB", texto: "#78350F", detalhe: "#B45309" },
        "MFT": { borda: "#111827", fundo: "#F9FAFB", texto: "#111827", detalhe: "#374151" },
        "LIONS": { borda: "#EA580C", fundo: "#FFF7ED", texto: "#9A3412", detalhe: "#C2410C" },
        "GKDK": { borda: "#4F46E5", fundo: "#EEF2FF", texto: "#3730A3", detalhe: "#4338CA" },
        "FTDK": { borda: "#DC2626", fundo: "#FEF2F2", texto: "#991B1B", detalhe: "#B91C1C" },
        "OSKW": { borda: "#0D9488", fundo: "#F0FDFA", texto: "#115E59", detalhe: "#0F766E" },
        "AVKS": { borda: "#2563EB", fundo: "#EFF6FF", texto: "#1E40AF", detalhe: "#1D4ED8" },
        "PSKP": { borda: "#059669", fundo: "#ECFDF5", texto: "#065F46", detalhe: "#047857" },
        "AKATSUKI": { borda: "#991B1B", fundo: "#FEF2F2", texto: "#7F1D1D", detalhe: "#DC2626" }
      };

      const c = cores[sigla] || { borda: "#009FE3", fundo: "#F8FAFC", texto: "#0F172A", detalhe: "#334155" };

      return `
        <svg viewBox="0 0 100 100" class="w-full h-full" xmlns="http://www.w3.org/2000/svg">
          <circle cx="50" cy="50" r="46" fill="${c.fundo}" stroke="${c.borda}" stroke-width="4"/>
          <circle cx="50" cy="50" r="38" fill="none" stroke="${c.detalhe}" stroke-width="1.5" stroke-dasharray="3,2"/>
          <text x="50" y="55" font-family="'Cinzel', Impact, sans-serif" font-size="21" font-weight="900" fill="${c.texto}" text-anchor="middle" letter-spacing="0.5">${sigla}</text>
          <path d="M 30 70 Q 50 78 70 70" fill="none" stroke="${c.borda}" stroke-width="2"/>
        </svg>
      `;
    }

    
function fundoCartao(verde) {
  const L = verde ? '150,240,180' : '120,190,255', D = verde ? '0,45,20' : '0,15,90', M = verde ? '90,220,140' : '70,140,255';
  return '<svg class="bg" viewBox="0 0 500 316" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">' +
    '<polygon points="0,316 0,150 190,316" fill="rgba(255,255,255,0.08)"/>' +
    '<polygon points="40,0 210,0 0,190 0,60" fill="rgba(' + L + ',0.14)"/>' +
    '<polygon points="500,0 500,170 330,0" fill="rgba(' + D + ',0.25)"/>' +
    '<polygon points="500,316 500,120 250,316" fill="rgba(' + M + ',0.18)"/>' +
    '<polygon points="0,0 140,0 0,95" fill="rgba(' + D + ',0.25)"/></svg>';
}

async function renderizarCartao(atleta) {
  window.atletaAtual = atleta;
  const $ = id => document.getElementById(id);
  const grad = String(atleta.g || '').toUpperCase();
  const isPreta = grad.includes('PRETA') || grad.includes('DAN');
  const verde = !isPreta;           // faixa preta = azul; 10o a 1o kyu = verde

  const corpoEl = $('cardFront').querySelector('.corpo');
  const fotoBox = $('fotoBox'), fotoImg = $('fotoImg');
  if (atleta.foto) {
    const b64 = await carregarFotoBase64(atleta.foto);
    if (b64) {
      fotoImg.src = b64;
      corpoEl.classList.add('com-foto');
      fotoBox.style.display = 'block';
    } else {
      corpoEl.classList.remove('com-foto');
      fotoBox.style.display = 'none';
      fotoImg.removeAttribute('src');
    }
  } else {
    corpoEl.classList.remove('com-foto');
    fotoBox.style.display = 'none';
    fotoImg.removeAttribute('src');
  }

  ['cardFront', 'cardBack'].forEach(id => {
    $(id).classList.toggle('verde', verde);
    $(id).querySelector('.fundo').innerHTML = fundoCartao(verde);
  });

  $('cardReg').innerHTML = 'REG FIKARJ: <b>' + regTxt(atleta.r) + '</b>';
  $('cardNome').innerText = atleta.n;
  $('cardGrad').innerText = atleta.g || '';
  $('cardEstilo').innerText = String(atleta.e || '').replace(/^GOJU\s*RYU\s+SEIGOKAN(\s+II)?$/i, 'GOJU RYU SEIGOKAN');
  $('cardEntidade').innerText = atleta.d;           // so a sigla da associacao
  $('authHash').innerText = 'HASH: FIK-' + regTxt(atleta.r) + '-AUT';
  $('cardTitulo').innerText = isPreta ? 'CARTEIRA DO PROFESSOR' : 'CARTEIRA DO ESTUDANTE';

  const box = $('assocLogoBox');
  box.innerHTML = LOGOS_ASSOCIACOES[atleta.d]
    ? '<img src="' + LOGOS_ASSOCIACOES[atleta.d] + '" alt="' + atleta.d + '">'
    : gerarLogoAssociacaoSVG(atleta.d);

  const cargo = (atleta.cargo || '').trim();
  const tarja = $('cardTarja');
  // a tarja reflete só o cargo na Federação; a presidência da associação tem campo próprio
  const presidencia = (atleta.presidencia || '').trim();
  $('cardCargo').innerText = cargo;
  $('boxCargoDiretoria').style.display = cargo ? 'inline-block' : 'none';
  $('cardPresidencia').innerText = presidencia;
  $('boxPresidencia').style.display = presidencia ? 'inline-block' : 'none';
  if (cargo) {
    const pres = cargo.includes('PRESIDENTE') && !cargo.includes('VICE');
    tarja.innerText = pres ? 'PRESIDENTE' : 'DIRETORIA';
    tarja.className = 'tarja ouro';
  } else {
    tarja.innerText = isPreta ? 'PROFESSOR' : 'ESTUDANTE';
    tarja.className = 'tarja ' + (isPreta ? 'prof' : 'est');
  }

  $('cardCNKB').innerText = atleta.cnkb || (isPreta ? 'FILIADO CNKB' : 'NÃO APLICÁVEL');

  const qr = $('qrcode');
  qr.innerHTML = '';
  const urlValidacao = new URL('validar.html', window.location.href).href + '?t=' + atleta.tok;
  new QRCode(qr, { text: urlValidacao, width: 111, height: 111, colorDark: '#000000', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.L });
  qr.parentElement.style.cursor = 'zoom-in';
  qr.parentElement.title = 'Toque para ampliar';
  qr.parentElement.onclick = () => ampliarQR(urlValidacao);
  await esperarImagensCartao();
  ajustarEscalaCartoes();
  ajustarTodosTextos();
}

// As logomarcas sao arquivos: antes de desenhar o PDF, espera cada imagem do cartao terminar de carregar.
function esperarImagensCartao(limiteMs) {
  const imgs = ['cardFront', 'cardBack'].flatMap(id => {
    const el = document.getElementById(id);
    return el ? Array.from(el.querySelectorAll('img')) : [];
  }).filter(img => img.getAttribute('src') && !img.complete);
  if (!imgs.length) return Promise.resolve();
  const espera = Promise.all(imgs.map(img => new Promise(ok => {
    img.addEventListener('load', ok, { once: true });
    img.addEventListener('error', ok, { once: true });
  })));
  return Promise.race([espera, new Promise(ok => setTimeout(ok, limiteMs || 6000))]);
}

// html2canvas e jsPDF so sao baixados quando o atleta pede o PDF (a pagina abre mais rapido).
const BIBLIOTECAS_PDF = [
  ['html2canvas', 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js'],
  ['jspdf', 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'],
];
let _bibliotecasPDF = null;
function carregarBibliotecasPDF() {
  if (BIBLIOTECAS_PDF.every(([nome]) => window[nome])) return Promise.resolve();
  if (!_bibliotecasPDF) {
    _bibliotecasPDF = Promise.all(BIBLIOTECAS_PDF.filter(([nome]) => !window[nome]).map(([, src]) => new Promise((ok, falha) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = ok;
      s.onerror = () => falha(new Error('Nao foi possivel carregar o gerador de PDF. Verifique a internet e tente de novo.'));
      document.head.appendChild(s);
    }))).catch(erro => { _bibliotecasPDF = null; throw erro; });
  }
  return _bibliotecasPDF;
}

// O html2canvas desenha o texto mais baixo que o navegador; este ajuste vale so na copia usada para o PDF.
const AJUSTE_TEXTO_PDF = '.nomeb{padding:0 9px 6px!important}.cargo{padding:0 9px 4px!important}.tarja{padding:1px 11px 5px!important}.val{position:relative;top:-3px}.lab{position:relative;top:-1px}.t1,.t2,.t3,.reg,.titulo{position:relative;top:-1px}';
function aoClonarParaPDF(doc) { const st = doc.createElement('style'); st.textContent = AJUSTE_TEXTO_PDF; doc.head.appendChild(st); }

// PDF para impressao em PVC / grafica: paginas do tamanho exato do cartao (85,6 x 54 mm, padrao CR-80),
// frente e verso em paginas seguidas (pagina impar = frente, par = verso). Divide em arquivos de 'porArquivo' atletas.
async function gerarPDFCartoesPVC(lista, nomeBase, aoProgredir, porArquivo) {
  porArquivo = porArquivo || 40;
  await carregarBibliotecasPDF();
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  definirEscalaCartoes(1);
  const partes = Math.ceil(lista.length / porArquivo);
  let feitos = 0;
  for (let p = 0; p < partes; p++) {
    const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: [85.6, 54], orientation: 'landscape' });
    const fatia = lista.slice(p * porArquivo, (p + 1) * porArquivo);
    for (let i = 0; i < fatia.length; i++) {
      if (aoProgredir) aoProgredir(++feitos, lista.length);
      await renderizarCartao(fatia[i]);
      await new Promise(r => setTimeout(r, 200));
      const opc = { scale: 4, useCORS: true, backgroundColor: '#ffffff', windowWidth: 1300, onclone: aoClonarParaPDF };
      const frente = await html2canvas(document.getElementById('cardFront'), opc);
      const verso = await html2canvas(document.getElementById('cardBack'), opc);
      if (i > 0) pdf.addPage([85.6, 54], 'landscape');
      pdf.addImage(frente.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, 85.6, 54);
      pdf.addPage([85.6, 54], 'landscape');
      pdf.addImage(verso.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, 85.6, 54);
    }
    pdf.save(partes > 1 ? nomeBase + '_parte' + (p + 1) + 'de' + partes + '.pdf' : nomeBase + '.pdf');
    await new Promise(r => setTimeout(r, 800));
  }
  ajustarEscalaCartoes();
}

async function gerarPDFCartoes(lista, nomeArquivo, aoProgredir) {
  // lista: atletas no formato do cartao; um por pagina A4 paisagem, frente e verso lado a lado
  await carregarBibliotecasPDF();
  const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  definirEscalaCartoes(1);
  for (let i = 0; i < lista.length; i++) {
    if (aoProgredir) aoProgredir(i + 1, lista.length);
    await renderizarCartao(lista[i]);
    await new Promise(r => setTimeout(r, 200));
    const frente = await html2canvas(document.getElementById('cardFront'), { scale: 3, useCORS: true, backgroundColor: '#ffffff', windowWidth: 1300, onclone: aoClonarParaPDF });
    const verso = await html2canvas(document.getElementById('cardBack'), { scale: 3, useCORS: true, backgroundColor: '#ffffff', windowWidth: 1300, onclone: aoClonarParaPDF });
    if (i > 0) pdf.addPage('a4', 'landscape');
    pdf.addImage(frente.toDataURL('image/jpeg', 0.95), 'JPEG', 13, 50, 130, 82.1);
    pdf.addImage(verso.toDataURL('image/jpeg', 0.95), 'JPEG', 154, 50, 130, 82.1);
  }
  pdf.save(nomeArquivo);
  ajustarEscalaCartoes();
}
