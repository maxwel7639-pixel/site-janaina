/* Janaína Larré — interações
   Progressive enhancement: se algo falhar aqui, o site continua legível.
   - Reveal on scroll (IntersectionObserver)
   - Marquee arrastável com loop infinito (faixa de stats + depoimentos)
   - Tilt 3D nos cards de serviço
   - Parallax leve nos anéis/blobs do hero
*/
(function () {
  'use strict';

  var reduceMotion = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------------------------------ */
  /* Reveal on scroll                                                    */
  /* ------------------------------------------------------------------ */
  function initReveal() {
    var els = document.querySelectorAll('.reveal');
    if (!els.length) return;

    if (reduceMotion || !('IntersectionObserver' in window)) {
      for (var i = 0; i < els.length; i++) els[i].classList.add('is-visible');
      return;
    }

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });

    els.forEach(function (el) { io.observe(el); });
  }

  /* ------------------------------------------------------------------ */
  /* Marquee arrastável (loop infinito + pausa + arraste manual)         */
  /* ------------------------------------------------------------------ */
  function initMarquee(root) {
    var track = root.querySelector('.marquee__track');
    if (!track) return;

    var duration = parseFloat(root.getAttribute('data-speed')) || 38; // s por loop
    var originals = Array.prototype.slice.call(track.children);
    if (!originals.length) return;

    var setWidth = 0;
    var isHovering = false;
    var dragging = false;
    var moved = false;
    var startX = 0;
    var baseTx = 0;
    var currentTx = 0;
    var resumeTimer = null;

    function clearClones() {
      var clones = track.querySelectorAll('[data-clone]');
      for (var i = 0; i < clones.length; i++) track.removeChild(clones[i]);
    }

    function measure() {
      clearClones();

      var cs = getComputedStyle(track);
      var gap = parseFloat(cs.columnGap || cs.gap) || 0;

      var w = 0;
      originals.forEach(function (el, i) {
        w += el.getBoundingClientRect().width;
        if (i < originals.length - 1) w += gap;
      });
      setWidth = w + gap; // período = 1 conjunto + 1 gap até o próximo

      // clona conjuntos suficientes para preencher (sem costura) mesmo arrastando
      var containerW = root.getBoundingClientRect().width;
      var sets = Math.max(2, Math.ceil(containerW / Math.max(setWidth, 1)) + 1);

      var frag = document.createDocumentFragment();
      for (var s = 1; s < sets; s++) {
        originals.forEach(function (el) {
          var c = el.cloneNode(true);
          c.setAttribute('data-clone', '');
          c.setAttribute('aria-hidden', 'true');
          frag.appendChild(c);
        });
      }
      track.appendChild(frag);

      track.style.setProperty('--marquee-shift', (-setWidth) + 'px');
      track.style.setProperty('--marquee-duration', duration + 's');
    }

    function readTranslateX() {
      var t = getComputedStyle(track).transform;
      if (!t || t === 'none') return 0;
      try {
        return new DOMMatrixReadOnly(t).m41;
      } catch (e) {
        var m = t.match(/matrix.*\((.+)\)/);
        if (m) {
          var p = m[1].split(',').map(parseFloat);
          return p.length === 6 ? p[4] : p[12];
        }
        return 0;
      }
    }

    // mantém tx dentro de (-setWidth, 0] — como os conjuntos são idênticos,
    // deslocar exatamente 1 período é visualmente imperceptível
    function wrap(tx) {
      if (setWidth <= 0) return tx;
      tx = tx % setWidth;
      if (tx > 0) tx -= setWidth;
      return tx;
    }

    function applyAuto() {
      track.classList.remove('marquee__track--drag');
      track.style.transform = '';
      if (reduceMotion) return;
      track.style.animationPlayState = isHovering ? 'paused' : 'running';
    }

    function startDrag(clientX) {
      if (resumeTimer) { clearTimeout(resumeTimer); resumeTimer = null; }
      dragging = true;
      moved = false;
      baseTx = wrap(readTranslateX());
      startX = clientX;
      currentTx = baseTx;
      track.classList.add('marquee__track--drag'); // desliga a animação CSS
      track.style.transform = 'translate3d(' + baseTx + 'px,0,0)';
      root.classList.add('is-dragging');
    }

    function moveDrag(clientX) {
      if (!dragging) return;
      var delta = clientX - startX;
      if (Math.abs(delta) > 2) moved = true;
      var tx = wrap(baseTx + delta);
      currentTx = tx;
      track.style.transform = 'translate3d(' + tx + 'px,0,0)';
    }

    function endDrag() {
      if (!dragging) return;
      dragging = false;
      root.classList.remove('is-dragging');
      if (reduceMotion) return;

      // retoma a animação automática ~2s depois de soltar,
      // re-sincronizada via animation-delay negativo (sem pulo)
      resumeTimer = setTimeout(function () {
        resumeTimer = null;
        var f = 0;
        if (setWidth > 0) {
          f = (-currentTx) / setWidth;
          f = f - Math.floor(f); // parte fracionária [0,1)
        }
        track.style.animationDelay = (-(f * duration)) + 's';
        applyAuto();
      }, 2000);
    }

    /* --- pointer events: unifica mouse + touch --- */
    root.addEventListener('pointerdown', function (e) {
      if (e.button != null && e.button > 0) return; // ignora botões direito/meio
      startDrag(e.clientX);
      try { root.setPointerCapture(e.pointerId); } catch (err) {}
      if (e.pointerType === 'mouse') e.preventDefault(); // evita seleção de texto
    });
    root.addEventListener('pointermove', function (e) {
      moveDrag(e.clientX);
    });
    root.addEventListener('pointerup', function (e) {
      endDrag();
      try { root.releasePointerCapture(e.pointerId); } catch (err) {}
    });
    root.addEventListener('pointercancel', function () { endDrag(); });
    root.addEventListener('dragstart', function (e) { e.preventDefault(); });

    /* --- pausa no hover (mouse) --- */
    root.addEventListener('pointerenter', function (e) {
      if (e.pointerType !== 'mouse') return;
      isHovering = true;
      if (!dragging && !reduceMotion) track.style.animationPlayState = 'paused';
    });
    root.addEventListener('pointerleave', function (e) {
      if (e.pointerType !== 'mouse') return;
      isHovering = false;
      if (!dragging && !resumeTimer && !reduceMotion) {
        track.style.animationPlayState = 'running';
      }
    });

    /* --- build --- */
    measure();
    root.classList.add('is-ready');
    applyAuto();

    // re-mede quando as fontes carregam (largura muda com Cormorant/Mulish)
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        if (!dragging) { measure(); applyAuto(); }
      });
    }

    // re-mede no resize (debounced)
    var rt = null;
    window.addEventListener('resize', function () {
      if (rt) clearTimeout(rt);
      rt = setTimeout(function () {
        if (dragging) return;
        if (resumeTimer) { clearTimeout(resumeTimer); resumeTimer = null; }
        track.style.animationDelay = '';
        measure();
        applyAuto();
      }, 200);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Tilt 3D nos cards de serviço                                        */
  /* ------------------------------------------------------------------ */
  function initTilt() {
    if (reduceMotion) return;
    var cards = document.querySelectorAll('.services__grid .service-card');

    cards.forEach(function (card) {
      var raf = null;
      var lastX = 0, lastY = 0;

      function apply() {
        raf = null;
        var rect = card.getBoundingClientRect();
        var px = (lastX - rect.left) / rect.width - 0.5;
        var py = (lastY - rect.top) / rect.height - 0.5;
        var rx = (-py * 6).toFixed(2);
        var ry = (px * 6).toFixed(2);
        card.style.transform =
          'perspective(800px) rotateX(' + rx + 'deg) rotateY(' + ry + 'deg) scale(1.015)';
      }

      card.addEventListener('pointermove', function (e) {
        if (e.pointerType !== 'mouse') return;
        lastX = e.clientX;
        lastY = e.clientY;
        card.classList.add('is-tilting');
        if (!raf) raf = requestAnimationFrame(apply);
      });

      card.addEventListener('pointerleave', function (e) {
        if (e.pointerType !== 'mouse') return;
        if (raf) { cancelAnimationFrame(raf); raf = null; }
        card.classList.remove('is-tilting');
        card.style.transform = '';
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Parallax leve no hero                                               */
  /* ------------------------------------------------------------------ */
  function initParallax() {
    if (reduceMotion) return;
    var hero = document.querySelector('.hero');
    if (!hero) return;

    var rings = hero.querySelector('.hero__rings');
    var blobTop = hero.querySelector('.hero__blob--top');
    var blobBottom = hero.querySelector('.hero__blob--bottom');
    if (!rings && !blobTop && !blobBottom) return;

    var ticking = false;
    function update() {
      ticking = false;
      var y = window.pageYOffset || document.documentElement.scrollTop || 0;
      if (y > window.innerHeight * 1.3) return; // só perto do hero
      if (rings) rings.style.transform = 'translate3d(14px,' + (-14 + y * 0.12).toFixed(1) + 'px,0)';
      if (blobTop) blobTop.style.transform = 'translate3d(0,' + (y * 0.06).toFixed(1) + 'px,0)';
      if (blobBottom) blobBottom.style.transform = 'translate3d(0,' + (y * -0.05).toFixed(1) + 'px,0)';
    }

    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    update();
  }

  /* ------------------------------------------------------------------ */
  function init() {
    try { initReveal(); } catch (e) {}
    try {
      var marquees = document.querySelectorAll('[data-marquee]');
      for (var i = 0; i < marquees.length; i++) initMarquee(marquees[i]);
    } catch (e) {}
    try { initTilt(); } catch (e) {}
    try { initParallax(); } catch (e) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
