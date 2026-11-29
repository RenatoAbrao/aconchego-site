/* Modo claro / escuro do site e da área interna.
   Carregado no <head> para a página já abrir na cor certa, sem piscar.
   Sem escolha salva, segue o celular/computador. O botão [data-theme-toggle] troca e guarda a escolha. */
(function () {
  var KEY = 'tema';
  var root = document.documentElement;
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  var ICO = function (d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  var MOON = ICO('<path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7z"/>');
  var SUN = ICO('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>');

  function saved() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function isDark() { var s = saved(); return s ? s === 'escuro' : !!(mq && mq.matches); }
  function apply() {
    var dark = isDark();
    root.setAttribute('data-theme', dark ? 'dark' : 'light');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      if (!meta.getAttribute('data-light')) meta.setAttribute('data-light', meta.getAttribute('content'));
      meta.setAttribute('content', dark ? '#191714' : meta.getAttribute('data-light'));
    }
    var bs = document.querySelectorAll('[data-theme-toggle]');
    for (var i = 0; i < bs.length; i++) {
      bs[i].innerHTML = (dark ? SUN : MOON) + (bs[i].hasAttribute('data-theme-label') ? '<span>' + (dark ? 'Modo claro' : 'Modo escuro') + '</span>' : '');
      bs[i].setAttribute('aria-label', dark ? 'Usar modo claro' : 'Usar modo escuro');
      bs[i].setAttribute('title', dark ? 'Modo claro' : 'Modo escuro');
      bs[i].setAttribute('aria-pressed', dark ? 'true' : 'false');
    }
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-theme-toggle]');
    if (!b) return;
    e.preventDefault();
    try { localStorage.setItem(KEY, isDark() ? 'claro' : 'escuro'); } catch (x) { /* navegador sem localStorage: segue o sistema */ }
    root.classList.add('theme-anim');
    apply();
    setTimeout(function () { root.classList.remove('theme-anim'); }, 600);
  });
  if (mq) {
    var onSys = function () { if (!saved()) apply(); };
    if (mq.addEventListener) mq.addEventListener('change', onSys); else if (mq.addListener) mq.addListener(onSys);
  }
  apply();
  document.addEventListener('DOMContentLoaded', apply);
  window.temaAtualizar = apply; // a área interna chama depois de desenhar o topo
})();
