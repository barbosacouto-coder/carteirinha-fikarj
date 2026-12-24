// Segunda verificação (código de 6 números do aplicativo autenticador) para o admin e a Central.
// Usa o MFA por aplicativo (TOTP) do Supabase, que é gratuito e não depende de SMS nem de internet no celular.
// Uso: const ok = await FikarjSegundoFator.garantir(sb);  // true quando a sessão chegou ao nível aal2
(function () {
  'use strict';

  const ESTILO_FUNDO = 'position:fixed;inset:0;z-index:99998;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(3,7,18,.92);font-family:Montserrat,system-ui,sans-serif';
  const ESTILO_CAIXA = 'width:100%;max-width:400px;max-height:100%;overflow:auto;background:#111827;border:1px solid #1f2937;border-radius:16px;padding:22px;color:#f3f4f6;box-shadow:0 20px 50px rgba(0,0,0,.6)';
  const ESTILO_INPUT = 'width:100%;box-sizing:border-box;padding:12px;border-radius:10px;border:1px solid #374151;background:#0f172a;color:#f3f4f6;font:700 22px/1 monospace;letter-spacing:.35em;text-align:center';
  const ESTILO_BOTAO = 'width:100%;margin-top:12px;border:0;border-radius:10px;padding:11px 16px;background:#0ea5e9;color:#fff;font:700 14px Montserrat,system-ui,sans-serif;cursor:pointer';
  const ESTILO_LINK = 'background:none;border:0;color:#9ca3af;font:600 12px Montserrat,system-ui,sans-serif;text-decoration:underline;cursor:pointer;margin-top:12px';

  function el(tag, props, filhos) {
    const n = document.createElement(tag);
    Object.entries(props || {}).forEach(([k, v]) => {
      if (k === 'style') n.style.cssText = v;
      else if (k === 'role') n.setAttribute('role', v);
      else if (k === 'ariaModal') n.setAttribute('aria-modal', v);
      else n[k] = v;
    });
    (filhos || []).forEach(f => n.append(f));
    return n;
  }

  function campoCodigo() {
    return el('input', {
      type: 'text', inputMode: 'numeric', autocomplete: 'one-time-code', maxLength: 6,
      placeholder: '000000', style: ESTILO_INPUT, required: true, pattern: '[0-9]{6}'
    });
  }

  function mensagemErro(erro) {
    const t = String((erro && (erro.message || erro.code)) || '').toLowerCase();
    if (t.includes('invalid') || t.includes('expired') || t.includes('incorrect')) return 'Código incorreto ou vencido. Digite o número que aparece agora no aplicativo.';
    if (t.includes('rate') || t.includes('too many')) return 'Muitas tentativas. Aguarde um minuto e tente de novo.';
    return 'Não foi possível conferir o código agora. Tente de novo em instantes.';
  }

  // Mostra a tela e resolve true (código confirmado) ou false (a pessoa escolheu sair).
  function abrirTela(sb, modo, dados) {
    return new Promise(resolve => {
      const msg = el('p', { style: 'min-height:18px;margin:10px 0 0;font-size:13px;color:#f87171', role: 'alert' });
      const codigo = campoCodigo();
      const botao = el('button', { type: 'submit', textContent: 'Confirmar código', style: ESTILO_BOTAO });
      const sair = el('button', { type: 'button', textContent: 'Sair', style: ESTILO_LINK });
      const form = el('form', {}, [codigo, botao, msg]);
      const caixa = el('div', { style: ESTILO_CAIXA, role: 'dialog', ariaModal: 'true' });

      caixa.append(el('p', { textContent: 'FIKARJ · segurança da conta', style: 'margin:0;font-size:12px;font-weight:700;color:#38bdf8' }));
      if (modo === 'cadastro') {
        caixa.append(
          el('h2', { textContent: 'Ative o código no celular', style: 'margin:4px 0 8px;font-size:19px' }),
          el('p', { style: 'margin:0 0 10px;font-size:13px;color:#d1d5db;line-height:1.5', textContent: 'Feito uma única vez. 1) Instale no celular o Google Authenticator ou o Microsoft Authenticator (gratuitos). 2) No aplicativo, toque em adicionar (+) e leia este QR code. 3) Digite abaixo os 6 números que aparecerem.' })
        );
        const qr = el('img', { src: dados.qr, alt: 'QR code para o aplicativo autenticador', style: 'display:block;width:200px;height:200px;margin:8px auto;background:#fff;padding:8px;border-radius:12px' });
        caixa.append(qr);
        const chave = el('details', { style: 'margin:4px 0 10px;font-size:12px;color:#9ca3af' }, [
          el('summary', { textContent: 'Não consigo ler o QR code', style: 'cursor:pointer' }),
          el('p', { style: 'margin:6px 0 0;line-height:1.5', textContent: 'No aplicativo, escolha digitar a chave e copie esta: ' }),
          el('code', { textContent: dados.segredo, style: 'display:block;margin-top:4px;padding:6px;border-radius:8px;background:#0f172a;color:#e5e7eb;word-break:break-all;user-select:all' })
        ]);
        caixa.append(chave);
        caixa.append(el('p', { style: 'margin:0 0 10px;font-size:12px;color:#fbbf24;line-height:1.5', textContent: 'Dica: leia o mesmo QR code agora também num segundo celular de confiança. Assim você não perde o acesso se ficar sem o primeiro.' }));
      } else {
        caixa.append(
          el('h2', { textContent: 'Digite o código do celular', style: 'margin:4px 0 8px;font-size:19px' }),
          el('p', { style: 'margin:0 0 12px;font-size:13px;color:#d1d5db;line-height:1.5', textContent: 'Abra o aplicativo autenticador (Google ou Microsoft Authenticator) e digite os 6 números da FIKARJ. Funciona mesmo sem sinal no celular.' })
        );
      }
      caixa.append(form, el('div', { style: 'text-align:center' }, [sair]));
      const fundo = el('div', { style: ESTILO_FUNDO }, [caixa]);
      document.body.append(fundo);
      setTimeout(() => codigo.focus(), 50);

      codigo.addEventListener('input', () => { codigo.value = codigo.value.replace(/\D/g, '').slice(0, 6); });

      form.addEventListener('submit', async ev => {
        ev.preventDefault();
        msg.textContent = '';
        if (!/^\d{6}$/.test(codigo.value)) { msg.textContent = 'Digite os 6 números.'; return; }
        botao.disabled = true; botao.textContent = 'Conferindo…';
        try {
          const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: dados.factorId, code: codigo.value });
          if (error) throw error;
          fundo.remove();
          resolve(true);
        } catch (erro) {
          msg.textContent = mensagemErro(erro);
          codigo.value = '';
          codigo.focus();
        } finally {
          botao.disabled = false; botao.textContent = 'Confirmar código';
        }
      });

      sair.addEventListener('click', async () => {
        fundo.remove();
        try { await sb.auth.signOut(); } catch (_) { /* segue */ }
        resolve(false);
      });
    });
  }

  async function garantir(sb) {
    const nivel = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (nivel.error) throw nivel.error;
    if (nivel.data.currentLevel === 'aal2') return true;

    const fatores = await sb.auth.mfa.listFactors();
    if (fatores.error) throw fatores.error;
    const verificado = (fatores.data.totp || []).find(f => f.status === 'verified');
    if (verificado) return abrirTela(sb, 'codigo', { factorId: verificado.id });

    // Sem fator confirmado: remove cadastros que ficaram pela metade e começa um novo.
    const pendentes = (fatores.data.all || []).filter(f => f.factor_type === 'totp' && f.status !== 'verified');
    for (const f of pendentes) await sb.auth.mfa.unenroll({ factorId: f.id });

    const novo = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'FIKARJ ' + new Date().toISOString().slice(0, 10), issuer: 'FIKARJ' });
    if (novo.error) throw novo.error;
    return abrirTela(sb, 'cadastro', { factorId: novo.data.id, qr: novo.data.totp.qr_code, segredo: novo.data.totp.secret });
  }

  window.FikarjSegundoFator = { garantir };
})();
