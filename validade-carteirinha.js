// Validade oficial da carteirinha: anuidade FIKARJ 2027 em dia = 31/01/2028; demais casos = 31/01/2027.
window.validadeOficial = function (a) { return String((a && a.s) || '').trim() === '2027' ? '31/01/2028' : '31/01/2027'; };
window.renderizarCartao = (function (original) { return async function (a) { const r = await original(a); const el = document.getElementById('cardValidade'); if (el) el.innerText = window.validadeOficial(a); return r; }; })(window.renderizarCartao);
