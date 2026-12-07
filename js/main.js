(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var canHover = window.matchMedia('(hover: hover)').matches;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  document.getElementById('year').textContent = new Date().getFullYear();

  /* ---------- navegación ---------- */
  var nav = $('#nav');
  function onScroll() { nav.classList.toggle('solid', window.scrollY > 40); }
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  $('#burger').addEventListener('click', function () { nav.classList.toggle('open'); });
  $$('#navLinks a').forEach(function (a) { a.addEventListener('click', function () { nav.classList.remove('open'); }); });

  /* ---------- título letra a letra ---------- */
  var delay = 0.35;
  $$('.split').forEach(function (el) {
    var t = el.textContent; el.textContent = '';
    for (var i = 0; i < t.length; i++) {
      var s = document.createElement('span'); s.className = 'ch';
      s.textContent = t[i] === ' ' ? ' ' : t[i];
      s.style.animationDelay = (delay += 0.035).toFixed(3) + 's';
      el.appendChild(s);
    }
  });

  /* ---------- palabra rotatoria ---------- */
  var words = ['paletizado.', 'envasado.', 'producción.', 'fábrica.', 'proceso.'];
  var rot = $('#rotator'), wi = 0;
  if (!reduce) setInterval(function () {
    var cur = rot.firstElementChild; cur.classList.add('out');
    wi = (wi + 1) % words.length;
    var n = document.createElement('span'); n.className = 'pre'; n.textContent = words[wi];
    setTimeout(function () {
      rot.innerHTML = ''; rot.appendChild(n);
      void n.offsetWidth; n.classList.remove('pre');
    }, 450);
  }, 2600);

  /* ---------- YouTube ---------- */
  function ytSrc(id, bg) {
    var p = 'autoplay=1&mute=' + (bg ? 1 : 0) + '&playsinline=1&rel=0&modestbranding=1&iv_load_policy=3';
    if (bg) p += '&controls=0&loop=1&disablekb=1&playlist=' + id;
    return 'https://www.youtube-nocookie.com/embed/' + id + '?' + p;
  }
  function makeFrame(id, bg) {
    var f = document.createElement('iframe');
    f.src = ytSrc(id, bg);
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.setAttribute('allowfullscreen', '');
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    f.title = 'Vídeo de Coveless';
    if (bg) { f.tabIndex = -1; f.setAttribute('aria-hidden', 'true'); }
    return f;
  }
  // vídeo de fondo del hero (si hay Internet; si no, queda la imagen animada)
  var heroBg = $('.yt-bg');
  if (heroBg && !reduce && navigator.onLine !== false) {
    window.addEventListener('load', function () {
      var f = makeFrame(heroBg.dataset.yt, true);
      f.addEventListener('load', function () { setTimeout(function () { heroBg.classList.add('on'); }, 1800); });
      heroBg.appendChild(f);
    });
  }
  // vídeo al pasar el ratón por las soluciones
  if (canHover && !reduce) $$('.sol').forEach(function (card) {
    var box = $('.yt-hover', card), timer;
    card.addEventListener('mouseenter', function () {
      timer = setTimeout(function () {
        if (box.firstChild) return;
        var f = makeFrame(box.dataset.yt, true);
        f.addEventListener('load', function () { setTimeout(function () { box.classList.add('on'); }, 1200); });
        box.appendChild(f);
      }, 250);
    });
    card.addEventListener('mouseleave', function () {
      clearTimeout(timer); box.classList.remove('on');
      setTimeout(function () { if (!box.classList.contains('on')) box.innerHTML = ''; }, 700);
    });
  });

  /* ---------- ventana de vídeo ---------- */
  var modal = $('#modal'), frame = $('#modalFrame');
  function openVideo(id) {
    frame.innerHTML = ''; frame.appendChild(makeFrame(id, false));
    modal.classList.add('open'); modal.setAttribute('aria-hidden', 'false');
  }
  function closeVideo() {
    modal.classList.remove('open'); modal.setAttribute('aria-hidden', 'true');
    setTimeout(function () { frame.innerHTML = ''; }, 400);
  }
  $$('[data-video]').forEach(function (el) {
    el.addEventListener('click', function () { openVideo(el.dataset.video); });
    if (el.tagName === 'ARTICLE') { el.tabIndex = 0; el.addEventListener('keydown', function (e) { if (e.key === 'Enter') openVideo(el.dataset.video); }); }
  });
  $('#modalClose').addEventListener('click', closeVideo);
  modal.addEventListener('click', function (e) { if (e.target === modal) closeVideo(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeVideo(); });

  /* ---------- aparición al hacer scroll ---------- */
  function countUp(el) {
    if (el.dataset.done) return; el.dataset.done = 1;
    var to = +el.dataset.to, from = +(el.dataset.from || 0), t0 = performance.now(), dur = 1800;
    var fmt = function (v) { return el.dataset.sep ? String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.') : String(v); };
    if (reduce) { el.textContent = fmt(to); return; }
    (function tick(t) {
      var k = Math.min(1, (t - t0) / dur); k = 1 - Math.pow(1 - k, 4);
      el.textContent = fmt(Math.round(from + (to - from) * k));
      if (k < 1) requestAnimationFrame(tick);
    })(t0);
  }
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.add('in');
      $$('.count', e.target).forEach(countUp);
      if (e.target.classList.contains('count')) countUp(e.target);
      io.unobserve(e.target);
    });
  }, { threshold: 0.18, rootMargin: '0px 0px -40px 0px' });
  $$('.reveal').forEach(function (el, i) {
    var sib = el.parentElement ? Array.prototype.indexOf.call(el.parentElement.children, el) : 0;
    el.style.transitionDelay = Math.min(sib, 6) * 0.08 + 's';
    io.observe(el);
  });
  $$('.cell .count').forEach(function (el) { io.observe(el); });

  /* ---------- línea del proceso ---------- */
  var flow = $('#flow'), path = $('#flowPath'), steps = $$('.step', flow);
  function drawFlow() {
    var r = flow.getBoundingClientRect(), vh = window.innerHeight;
    var k = Math.max(0, Math.min(1, (vh * 0.85 - r.top) / (r.height + vh * 0.35)));
    path.style.strokeDashoffset = 1000 * (1 - k);
    steps.forEach(function (s, i) { s.classList.toggle('lit', k >= i / (steps.length - 1) - 0.02 && k > 0.02); });
  }
  window.addEventListener('scroll', drawFlow, { passive: true }); drawFlow();

  /* ---------- logos: duplicar para el bucle ---------- */
  var lt = $('#logosTrack'); lt.innerHTML += lt.innerHTML;
})();
