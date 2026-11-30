document.documentElement.classList.add('js-ready');
/* Марина Чатыева · Движок анимаций (v9 · Финал). Чистый Vanilla JS, без зависимостей. */
(function () {
  'use strict';

  var d = document;
  var root = d.documentElement;
  var body = d.body;
  if (!body) return;

  /* ---------- Утилиты ---------- */
  var $ = function (s, c) { return (c || d).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); };
  var clamp = function (v, a, b) { a = a === undefined ? 0 : a; b = b === undefined ? 1 : b; return v < a ? a : v > b ? b : v; };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var easeOutExpo = function (t) { return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t); };
  var norm = function (s) { return String(s || '').replace(/\s+/g, ' ').trim(); };
  var el = function (tag, cls) { var n = d.createElement(tag); if (cls) n.className = cls; return n; };
  var debounce = function (fn, ms) {
    var t = 0;
    return function () { clearTimeout(t); t = setTimeout(fn, ms); };
  };
  var raf2 = function (fn) { requestAnimationFrame(function () { requestAnimationFrame(fn); }); };
  var mq = function (q) { try { return window.matchMedia(q); } catch (e) { return { matches: false }; } };

  var RM = mq('(prefers-reduced-motion: reduce)').matches;
  var FINE = mq('(hover: hover) and (pointer: fine)').matches;
  var EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
  var EASE_IO = 'cubic-bezier(0.65, 0, 0.35, 1)';
  var PASSIVE = { passive: true };
  var HAS_TRANSLATE = !!(window.CSS && CSS.supports && CSS.supports('translate', '1px 1px'));

  var setXY = function (node, x, y) {
    if (HAS_TRANSLATE) node.style.translate = (x || y) ? x.toFixed(2) + 'px ' + y.toFixed(2) + 'px' : '';
    else node.style.transform = (x || y) ? 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0)' : '';
  };

  /* ---------- Единый rAF-цикл ---------- */
  var loop = { raf: 0, last: 0, tasks: [] };
  function tick(now) {
    loop.raf = -1;
    var dt = Math.min(64, Math.max(1, now - loop.last));
    loop.last = now;
    var list = loop.tasks;
    loop.tasks = [];
    for (var i = 0; i < list.length; i++) {
      var keep = false;
      try { keep = list[i](now, dt); } catch (e) { if (window.console) console.error(e); }
      if (keep && loop.tasks.indexOf(list[i]) < 0) loop.tasks.push(list[i]);
    }
    loop.raf = loop.tasks.length ? requestAnimationFrame(tick) : 0;
  }
  function addTask(fn) {
    if (loop.tasks.indexOf(fn) < 0) loop.tasks.push(fn);
    if (!loop.raf) { loop.last = performance.now(); loop.raf = requestAnimationFrame(tick); }
  }

  /* ---------- Разбивка текста для [data-split] и [data-reveal="mask"] ---------- */
  var BREAK = /([ \t\n\r\f]+)/;
  var IS_BREAK = /^[ \t\n\r\f]+$/;
  var SKIP_TAGS = /^(svg|br|img|picture|video|canvas|script|style|template)$/i;
  var LABEL_OK = /^(H[1-6]|A|BUTTON|SUMMARY)$/;

  function splitWords(node, mk) {
    var idx = 0;
    (function walk(n) {
      Array.prototype.slice.call(n.childNodes).forEach(function (ch) {
        if (ch.nodeType === 3) {
          var parts = ch.nodeValue.split(BREAK);
          var frag = d.createDocumentFragment();
          for (var i = 0; i < parts.length; i++) {
            var p = parts[i];
            if (!p) continue;
            frag.appendChild(IS_BREAK.test(p) ? d.createTextNode(p) : mk(p, idx++));
          }
          n.replaceChild(frag, ch);
        } else if (ch.nodeType === 1 && !SKIP_TAGS.test(ch.tagName) && ch.getAttribute('aria-hidden') !== 'true') {
          walk(ch);
        }
      });
    })(node);
    return idx;
  }

  function spaceBetween(a, b) {
    var r = d.createRange();
    r.setStartAfter(a);
    r.setEndBefore(b);
    var txt = r.toString();
    return /[ \t\n\r\f]/.test(txt) || !!(r.cloneContents().querySelector && r.cloneContents().querySelector('br'));
  }

  /* 1. [data-roll] — перекатывание текста */
  if (!RM) {
    $$('[data-roll]').forEach(function (host) {
      if (host.querySelector('.roll')) return;
      var roll = el('span', 'roll');
      var ra = el('span', 'roll__a');
      while (host.firstChild) ra.appendChild(host.firstChild);
      var rb = ra.cloneNode(true);
      rb.className = 'roll__b';
      rb.setAttribute('aria-hidden', 'true');
      $$('[id]', rb).forEach(function (n) { n.removeAttribute('id'); });
      roll.appendChild(ra);
      roll.appendChild(rb);
      host.appendChild(roll);
    });
  }

  /* 2. [data-split] — слова в H1 из маски */
  if (!RM) {
    $$('[data-split]').forEach(function (node) {
      if (node.querySelector('.word')) return;
      var label = norm(node.textContent);
      var canLabel = LABEL_OK.test(node.tagName);
      splitWords(node, function (t, i) {
        var w = el('span', 'word');
        var inner = el('span', 'word__inner');
        inner.textContent = t;
        w.style.setProperty('--i', i);
        if (canLabel) w.setAttribute('aria-hidden', 'true');
        w.appendChild(inner);
        return w;
      });
      if (canLabel && label) node.setAttribute('aria-label', label);
    });
  }

  /* 3. [data-reveal="mask"] — строки заголовков секций по реальному переносу */
  var maskEls = RM ? [] : $$('[data-reveal="mask"]');
  function buildMask(node) {
    if (node.__src === undefined) {
      node.__src = node.innerHTML;
      node.__label = norm(node.textContent);
    } else {
      node.innerHTML = node.__src;
    }
    node.__w = node.clientWidth;
    splitWords(node, function (t) {
      var s = el('span', 'mw');
      s.textContent = t;
      return s;
    });
    var words = $$('.mw', node);
    if (!words.length) return;

    var lines = [];
    var cur = null;
    var curTop = -1e9;
    words.forEach(function (w, i) {
      w.__sp = i > 0 && spaceBetween(words[i - 1], w);
      var t = w.offsetTop;
      if (!cur || t > curTop + Math.max(4, w.offsetHeight * 0.5)) {
        cur = [];
        lines.push(cur);
        curTop = t;
      }
      cur.push(w);
    });

    var canLabel = LABEL_OK.test(node.tagName);
    var frag = d.createDocumentFragment();
    lines.forEach(function (ws, li) {
      var line = el('span', 'line');
      var inner = el('span', 'line__inner');
      line.style.setProperty('--i', li);
      if (canLabel) line.setAttribute('aria-hidden', 'true');
      line.appendChild(inner);

      var clones = new Map();
      ws.forEach(function (w, wi) {
        var chain = [];
        var p = w.parentNode;
        while (p && p !== node) { chain.unshift(p); p = p.parentNode; }
        var need = wi > 0 && w.__sp;
        var host = inner;
        for (var k = 0; k < chain.length; k++) {
          var c = clones.get(chain[k]);
          if (!c) {
            if (need) { host.appendChild(d.createTextNode(' ')); need = false; }
            c = chain[k].cloneNode(false);
            if (c.removeAttribute) c.removeAttribute('id');
            host.appendChild(c);
            clones.set(chain[k], c);
          }
          host = c;
        }
        if (need) host.appendChild(d.createTextNode(' '));
        host.appendChild(w);
      });
      frag.appendChild(line);
    });

    node.innerHTML = '';
    node.appendChild(frag);
    if (canLabel && node.__label) node.setAttribute('aria-label', node.__label);
  }
  maskEls.forEach(buildMask);

  /* 4. Прорисовка SVG-линий [data-draw] */
  var drawGroups = new Map();
  function drawLen(s) {
    var len = 0;
    try { len = s.hasAttribute('pathLength') ? parseFloat(s.getAttribute('pathLength')) : s.getTotalLength(); } catch (e) { len = 0; }
    return len && isFinite(len) ? Math.ceil(len) + 1 : 0;
  }
  if (!RM) {
    $$('path[data-draw], line[data-draw], circle[data-draw], rect[data-draw], polyline[data-draw], polygon[data-draw], ellipse[data-draw]').forEach(function (s) {
      var len = drawLen(s);
      if (!len) return;
      var svg = s.ownerSVGElement || s.closest('svg') || s;
      var group = drawGroups.get(svg);
      if (!group) { group = []; drawGroups.set(svg, group); }
      s.__len = len;
      s.__delay = group.length * 115;
      s.style.strokeDasharray = String(len);
      s.style.strokeDashoffset = String(len);
      group.push(s);
    });
  }
  function drawIn(s, extra) {
    if (!s.__len) return;
    s.style.transition = 'stroke-dashoffset 1.3s ' + EASE + ' ' + (s.__delay + (extra || 0)) + 'ms';
    s.style.strokeDashoffset = '0';
    s.__drawn = true;
  }
  function redraw(s) {
    if (!s.__len || !s.__drawn) return;
    s.style.transition = 'none';
    s.style.strokeDashoffset = String(s.__len);
    s.getBoundingClientRect();
    s.style.transition = 'stroke-dashoffset 1.15s ' + EASE + ' ' + Math.round(s.__delay * 0.7) + 'ms';
    s.style.strokeDashoffset = '0';
  }
  if (FINE && !RM) {
    $$('.pillar').forEach(function (card) {
      var last = 0;
      var iconWrap = $('.pillar__icon', card);
      card.addEventListener('pointerenter', function (e) {
        if (e.pointerType !== 'mouse') return;
        if (!iconWrap || !iconWrap.classList.contains('is-in')) return;
        var now = performance.now();
        if (now - last < 700) return;
        last = now;
        iconWrap.style.transitionDelay = '';
        iconWrap.classList.remove('is-replaying');
        iconWrap.getBoundingClientRect();
        iconWrap.classList.add('is-replaying');
        drawGroups.forEach(function (shapes, svg) {
          if (card.contains(svg)) shapes.forEach(redraw);
        });
      }, PASSIVE);
      if (iconWrap) {
        iconWrap.addEventListener('animationend', function (e) {
          if (e.animationName === 'pillar-icon-replay') {
            iconWrap.classList.remove('is-replaying');
          }
        });
      }
    });
  }


  /* 5. Счётчики цифр [data-count] */
  var counters = [];
  if (!RM) {
    $$('[data-count]').forEach(function (node) {
      var orig = node.textContent;
      if (/\d[.,]\d/.test(orig)) return;
      var digits = orig.replace(/\D/g, '');
      if (!digits) return;
      var target = parseInt(digits, 10);
      if (!isFinite(target)) return;
      var sepM = orig.match(/\d([\s\u00a0\u202f])\d/);
      var sep = sepM ? sepM[1] : '';
      var pre = (orig.match(/^\D*/) || [''])[0];
      var post = (orig.match(/\D*$/) || [''])[0];
      var fmt = function (n) {
        var s = String(n);
        if (sep) s = s.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
        return pre + s + post;
      };
      var c = { el: node, orig: orig, target: target, fmt: fmt, done: false, queued: false };
      node.textContent = fmt(0);
      counters.push(c);
    });
  }
  function runCount(c, delay) {
    if (c.done) return;
    c.done = true;
    var start = performance.now() + (delay || 0);
    addTask(function (now) {
      var p = clamp((now - start) / 1450);
      c.el.textContent = p >= 1 ? c.orig : c.fmt(Math.round(c.target * easeOutExpo(p)));
      return p < 1;
    });
  }

  /* 6. Заставка (.intro) + старт Hero */
  var intro = $('.intro');
  var showIntro = !!intro && !RM && !root.classList.contains('no-intro');
  var loadedDone = false;

  function markLoaded() {
    if (loadedDone) return;
    loadedDone = true;
    root.classList.add('is-loaded');
    if (intro && intro.parentNode) intro.parentNode.removeChild(intro);
    counters.forEach(function (c, idx) {
      if (c.queued && !c.done) runCount(c, 180 + idx * 80);
    });
  }

  function soon(fn, ms) {
    var done = false;
    var go = function () { if (!done) { done = true; fn(); } };
    raf2(go);
    setTimeout(go, ms || 50);
  }

  if (!showIntro) {
    if (intro && intro.parentNode) intro.parentNode.removeChild(intro);
    root.classList.add('no-intro');
    soon(markLoaded);
  } else {
    var OUT = 'intro-out';
    var outAnim = null;
    try {
      if (intro.getAnimations) {
        intro.getAnimations().forEach(function (a) { if (a.animationName === OUT) outAnim = a; });
      }
    } catch (e) { outAnim = null; }
    var introHidden = getComputedStyle(intro).display === 'none';
    if (introHidden || (outAnim && outAnim.playState === 'finished')) {
      soon(markLoaded);
    } else {
      intro.addEventListener('animationend', function (e) {
        if (e.target === intro && e.animationName === OUT) markLoaded();
      });
      if (outAnim && outAnim.finished && outAnim.finished.then) {
        outAnim.finished.then(markLoaded).catch(function () {});
      }
      setTimeout(markLoaded, 2300);
    }
  }

  /* 7. IntersectionObserver для появлений, счётчиков и SVG-линий */
  var revealNodes = $$('[data-reveal], [data-clip]');
  var scrollOpenAccs = $$('details[data-scroll-open]');
  var reviewCards = $$('[data-review-card]');
  if (RM || !('IntersectionObserver' in window)) {
    revealNodes.forEach(function (n) { n.classList.add('is-in'); });
    $$('.pillar__icon').forEach(function (n) { n.classList.add('is-in'); });
    scrollOpenAccs.forEach(function (n) { n.classList.add('is-revealed'); });
    reviewCards.forEach(function (n) { n.classList.add('is-in'); });
    counters.forEach(function (c) { c.el.textContent = c.orig; c.done = true; });
    drawGroups.forEach(function (shapes) { shapes.forEach(function (s) { s.style.strokeDashoffset = '0'; s.__drawn = true; }); });
  } else {
    var io = new IntersectionObserver(function (entries, observer) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var elNode = entry.target;
        var delay = elNode.getAttribute('data-delay');
        if (delay) elNode.style.setProperty('--reveal-delay', delay + 'ms');
        elNode.classList.add('is-in');
        observer.unobserve(elNode);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });

    revealNodes.forEach(function (n) {
      if (n.closest('.hero') && n.hasAttribute('data-clip')) return;
      io.observe(n);
    });

    var countIO = new IntersectionObserver(function (entries, observer) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var targetEl = entry.target;
        for (var i = 0; i < counters.length; i++) {
          if (counters[i].el === targetEl) {
            if (loadedDone) runCount(counters[i], 180 + i * 70);
            else counters[i].queued = true;
            break;
          }
        }
        observer.unobserve(targetEl);
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.1 });

    counters.forEach(function (c) { countIO.observe(c.el); });

    /* Поочерёдное однократное появление 4 значков опор (1 -> 2 -> 3 -> 4, не циклично) */
    var pillarsWrap = $('.pillars');
    var pillarIcons = pillarsWrap ? $$('.pillar__icon', pillarsWrap) : [];
    var pillarSvgs = new Set();
    pillarIcons.forEach(function (iconWrap) {
      var svg = $('svg', iconWrap);
      if (svg) pillarSvgs.add(svg);
    });

    if (pillarsWrap && pillarIcons.length) {
      var pillarsIO = new IntersectionObserver(function (entries, observer) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          pillarIcons.forEach(function (iconWrap, idx) {
            var delay = 140 + idx * 360;
            iconWrap.style.transitionDelay = delay + 'ms';
            iconWrap.classList.add('is-in');
            var svg = $('svg', iconWrap);
            var shapes = svg ? drawGroups.get(svg) : null;
            if (shapes) shapes.forEach(function (s) { drawIn(s, delay + 40); });
          });
          observer.unobserve(entry.target);
        });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.15 });
      pillarsIO.observe(pillarsWrap);
    }

    var drawIO = new IntersectionObserver(function (entries, observer) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var shapes = drawGroups.get(entry.target);
        if (shapes) shapes.forEach(function (s) { drawIn(s, 140); });
        observer.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.15 });

    drawGroups.forEach(function (shapes, svg) {
      if (!pillarSvgs.has(svg)) drawIO.observe(svg);
    });

    /* Открытый раздел опыта ФИТМОСТ («Что вела»): плавный старт строго при доскролле */
    if (scrollOpenAccs.length) {
      var scrollAccIO = new IntersectionObserver(function (entries, observer) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var det = entry.target.closest ? entry.target.closest('details[data-scroll-open]') : entry.target;
          if (det) det.classList.add('is-revealed');
          observer.unobserve(entry.target);
        });
      }, { rootMargin: '0px 0px -12% 0px', threshold: 0.08 });

      scrollOpenAccs.forEach(function (det) {
        var watchEl = $('.acc__inner', det) || det;
        scrollAccIO.observe(watchEl);
      });
    }

    /* Отзывы (Вариант Г): 2 главных с шагом 240 мс -> каскад 3 нижних + золотое проявление цитат */
    if (reviewCards.length) {
      var row1TriggeredAt = 0;
      var reviewIO = new IntersectionObserver(function (entries, observer) {
        var now = performance.now();
        var isSingleCol = window.innerWidth <= 640;

        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var card = entry.target;
          var row = card.getAttribute('data-review-row');
          var idx = parseInt(card.getAttribute('data-review-idx') || '0', 10);
          var delay = 0;

          if (!isSingleCol) {
            if (row === '1') {
              if (!row1TriggeredAt) row1TriggeredAt = now;
              delay = 40 + idx * 240;
            } else {
              /* Если 2-й ряд появился сразу вместе с 1-м — ждём окончания 1-го ряда; если доскроллили позже — стартуем мягко сразу */
              var elapsed = row1TriggeredAt ? (now - row1TriggeredAt) : 9999;
              var base = elapsed < 420 ? 480 : 60;
              delay = base + idx * 190;
            }
          }

          card.style.setProperty('--rev-delay', delay + 'ms');
          card.classList.add('is-in');
          observer.unobserve(card);
        });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });

      reviewCards.forEach(function (card) { reviewIO.observe(card); });
    }
  }

  /* Пересборка масок заголовков после загрузки шрифтов и ресайза ширины */
  var lastW = window.innerWidth;
  window.addEventListener('resize', debounce(function () {
    if (window.innerWidth !== lastW) {
      lastW = window.innerWidth;
      maskEls.forEach(function (m) { if (m.clientWidth !== m.__w) buildMask(m); });
    }
    updateScrollGradients();
  }, 180), PASSIVE);

  if (d.fonts && d.fonts.ready) {
    d.fonts.ready.then(function () {
      maskEls.forEach(function (m) { if (!m.classList.contains('is-in')) buildMask(m); });
    }).catch(function () {});
  }

  /* 8. Плавные аккордеоны [data-acc] через Web Animations API */
  $$('details[data-acc]').forEach(function (det) {
    var sum = null;
    var bodyEl = null;
    for (var i = 0; i < det.children.length; i++) {
      var ch = det.children[i];
      if (!sum && ch.tagName === 'SUMMARY') sum = ch;
      else if (!bodyEl && ch.classList && ch.classList.contains('acc__body')) bodyEl = ch;
    }
    if (!bodyEl) bodyEl = $('.acc__body', det);

    var anim = null;
    var state = det.open ? 'open' : 'closed';
    det.classList.toggle('is-open', det.open);

    det.addEventListener('toggle', function () {
      if (anim) return;
      state = det.open ? 'open' : 'closed';
      det.classList.toggle('is-open', det.open);
    });

    if (RM || !sum || !bodyEl || !bodyEl.animate) return;

    var clean = function () {
      bodyEl.style.overflow = '';
      anim = null;
    };

    sum.addEventListener('click', function (e) {
      e.preventDefault();
      var opening = !(state === 'open' || state === 'opening');
      var cs = getComputedStyle(bodyEl);
      var from = {
        height: (det.open ? bodyEl.getBoundingClientRect().height : 0) + 'px',
        opacity: det.open ? cs.opacity : '0'
      };
      if (anim) { anim.cancel(); anim = null; }
      bodyEl.style.overflow = 'hidden';

      var to;
      if (opening) {
        det.open = true;
        det.classList.add('is-open');
        if (det.hasAttribute('data-scroll-open')) det.classList.add('is-revealed');
        state = 'opening';
        to = { height: bodyEl.scrollHeight + 'px', opacity: 1 };
      } else {
        det.classList.remove('is-open');
        state = 'closing';
        to = { height: '0px', opacity: 0 };
      }

      var dist = Math.abs(parseFloat(to.height) - parseFloat(from.height));
      var a = bodyEl.animate([from, to], {
        duration: Math.round(clamp(340 + dist * 0.42, 380, 780)),
        easing: opening ? EASE : EASE_IO
      });
      anim = a;
      a.onfinish = function () {
        if (anim !== a) return;
        if (!opening) det.open = false;
        state = opening ? 'open' : 'closed';
        clean();
      };
      a.oncancel = function () {
        if (anim === a) clean();
      };
    });
  });

  /* 8.5. Градиент цвета по тексту при скроллинге [data-scroll-gradient] */
  var scrollGradients = [];
  if (!RM) {
    $$('[data-scroll-gradient]').forEach(function (node) {
      if (!node.querySelector('.sg-word')) {
        splitWords(node, function (t) {
          var s = el('span', 'sg-word');
          s.textContent = t;
          return s;
        });
      }
      var words = $$('.sg-word', node);
      if (!words.length) return;
      words.forEach(function (w) {
        w.style.color = 'rgb(68,58,50)';
        w.__c = 'rgb(68,58,50)';
      });
      scrollGradients.push({ el: node, words: words });
    });
  }

  function updateScrollGradients() {
    if (!scrollGradients.length) return;
    var vh = window.innerHeight || 800;
    /* Палитра (приглушённая тёмная): тёмная бронза -> античное золото -> сдержанный градиент тёплого камня и матового золота */
    var c0 = [68, 58, 50];
    var cMid = [172, 132, 72];
    var cEndA = [180, 168, 152];
    var cEndB = [196, 160, 104];

    for (var i = 0; i < scrollGradients.length; i++) {
      var item = scrollGradients[i];
      var rect = item.el.getBoundingClientRect();
      if (rect.bottom < -120 || rect.top > vh + 120) continue;

      var p = clamp((vh * 0.88 - rect.top) / (vh * 0.54 + rect.height * 0.35), 0, 1);
      var words = item.words;
      var n = words.length;
      var span = 5.5;

      for (var w = 0; w < n; w++) {
        var t = clamp((p * (n + span) - w) / span, 0, 1);
        var r, g, b;
        if (t <= 0.5) {
          var u1 = t * 2;
          r = Math.round(lerp(c0[0], cMid[0], u1));
          g = Math.round(lerp(c0[1], cMid[1], u1));
          b = Math.round(lerp(c0[2], cMid[2], u1));
        } else {
          var u2 = (t - 0.5) * 2;
          var frac = n > 1 ? w / (n - 1) : 0;
          var er = lerp(cEndA[0], cEndB[0], frac);
          var eg = lerp(cEndA[1], cEndB[1], frac);
          var eb = lerp(cEndA[2], cEndB[2], frac);
          r = Math.round(lerp(cMid[0], er, u2));
          g = Math.round(lerp(cMid[1], eg, u2));
          b = Math.round(lerp(cMid[2], eb, u2));
        }
        var col = 'rgb(' + r + ',' + g + ',' + b + ')';
        if (col !== words[w].__c) {
          words[w].__c = col;
          words[w].style.color = col;
        }
      }
    }
  }

  /* 9. Умная шапка + прогресс прокрутки */
  var header = $('#header');
  var progressBar = $('#scroll-progress-bar');
  var scrollState = { y: window.scrollY || 0, acc: 0 };
  var scrollScheduled = false;

  function updateScrollUI() {
    updateScrollGradients();
    var y = window.scrollY || window.pageYOffset || 0;
    var dy = y - scrollState.y;
    scrollState.y = y;

    if (progressBar) {
      var docHeight = root.scrollHeight - window.innerHeight;
      var ratio = docHeight > 0 ? clamp(y / docHeight, 0, 1) : 0;
      progressBar.style.setProperty('--progress', ratio.toFixed(4));
    }

    if (header) {
      header.classList.toggle('is-scrolled', y > 40);
      if (!root.classList.contains('menu-open')) {
        if ((scrollState.acc > 0) !== (dy > 0) && dy) scrollState.acc = 0;
        scrollState.acc += dy;
        var hideFrom = Math.max(150, header.offsetHeight * 2);
        if (y <= hideFrom || scrollState.acc < -6) {
          header.classList.remove('is-hidden');
        } else if (scrollState.acc > 14 && !header.contains(d.activeElement)) {
          header.classList.add('is-hidden');
        }
      }
    }
    scrollScheduled = false;
  }

  window.addEventListener('scroll', function () {
    if (!scrollScheduled) {
      scrollScheduled = true;
      requestAnimationFrame(updateScrollUI);
    }
  }, PASSIVE);
  if (header) {
    header.addEventListener('focusin', function () { header.classList.remove('is-hidden'); });
  }
  updateScrollUI();

  /* 10. Мобильное меню */
  var burger = $('#burger');
  var mobileMenu = $('#mobile-menu');

  function setMenuOpen(isOpen) {
    if (!burger || !mobileMenu) return;
    burger.setAttribute('aria-expanded', String(isOpen));
    mobileMenu.hidden = !isOpen;
    root.classList.toggle('menu-open', isOpen);
    if (isOpen && header) header.classList.remove('is-hidden');
  }

  if (burger && mobileMenu) {
    burger.addEventListener('click', function () {
      setMenuOpen(burger.getAttribute('aria-expanded') !== 'true');
    });
    mobileMenu.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', function () { setMenuOpen(false); });
    });
    d.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && burger.getAttribute('aria-expanded') === 'true') {
        setMenuOpen(false);
        burger.focus();
      }
    });
  }

  /* 11. Магнит [data-magnetic] (6px) и деликатный 3D-наклон кейсов [data-tilt] (3°) — только мышь */
  if (FINE && !RM) {
    $$('[data-magnetic]').forEach(function (m) {
      var st = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0 };
      var task = function () {
        st.vx = (st.vx + (st.tx - st.x) * 0.16) * 0.74;
        st.vy = (st.vy + (st.ty - st.y) * 0.16) * 0.74;
        st.x += st.vx;
        st.y += st.vy;
        var moving =
          Math.abs(st.vx) > 0.01 ||
          Math.abs(st.vy) > 0.01 ||
          Math.abs(st.tx - st.x) > 0.05 ||
          Math.abs(st.ty - st.y) > 0.05;
        if (!moving) { st.x = st.tx; st.y = st.ty; }
        setXY(m, st.x, st.y);
        return moving;
      };
      m.addEventListener('pointermove', function (e) {
        if (e.pointerType !== 'mouse') return;
        var r = m.getBoundingClientRect();
        var cx = r.left + r.width / 2 - st.x;
        var cy = r.top + r.height / 2 - st.y;
        st.tx = clamp((e.clientX - cx) / (r.width / 2), -1, 1) * 6;
        st.ty = clamp((e.clientY - cy) / (r.height / 2), -1, 1) * 6;
        addTask(task);
      }, PASSIVE);
      m.addEventListener('pointerleave', function () {
        st.tx = 0;
        st.ty = 0;
        addTask(task);
      }, PASSIVE);
    });

    $$('[data-tilt]').forEach(function (card) {
      var st = { rx: 0, ry: 0, tx: 0, ty: 0, on: false };
      var apply = function () {
        if (Math.abs(st.rx) < 0.01 && Math.abs(st.ry) < 0.01) {
          card.style.transform = '';
          return;
        }
        card.style.transform = 'perspective(1100px) rotateX(' + st.rx.toFixed(3) + 'deg) rotateY(' + st.ry.toFixed(3) + 'deg)';
      };
      var task = function () {
        st.rx = lerp(st.rx, st.tx, 0.12);
        st.ry = lerp(st.ry, st.ty, 0.12);
        var active = Math.abs(st.rx - st.tx) > 0.01 || Math.abs(st.ry - st.ty) > 0.01;
        if (!active && !st.on) { st.rx = 0; st.ry = 0; }
        apply();
        return active;
      };
      card.addEventListener('pointerenter', function (e) {
        if (e.pointerType !== 'mouse') return;
        st.on = true;
      }, PASSIVE);
      card.addEventListener('pointermove', function (e) {
        if (e.pointerType !== 'mouse') return;
        var r = card.getBoundingClientRect();
        var nx = clamp((e.clientX - r.left) / r.width, 0, 1);
        var ny = clamp((e.clientY - r.top) / r.height, 0, 1);
        st.tx = (0.5 - ny) * 6; // сдержанные ±3°
        st.ty = (nx - 0.5) * 6;
        card.style.setProperty('--mx', (nx * 100).toFixed(1) + '%');
        card.style.setProperty('--my', (ny * 100).toFixed(1) + '%');
        addTask(task);
      }, PASSIVE);
      card.addEventListener('pointerleave', function () {
        st.on = false;
        st.tx = 0;
        st.ty = 0;
        addTask(task);
      }, PASSIVE);
    });
  }

  /* 12. Подсветка активного пункта навигации при скролле */
  var navLinks = $$('.nav__link');
  var trackedSections = navLinks
    .map(function (link) {
      var id = link.getAttribute('href');
      return id && id.charAt(0) === '#' ? d.querySelector(id) : null;
    })
    .filter(Boolean);

  if ('IntersectionObserver' in window && trackedSections.length) {
    var navObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var id = '#' + entry.target.id;
        navLinks.forEach(function (link) {
          link.classList.toggle('is-active', link.getAttribute('href') === id);
        });
      });
    }, { rootMargin: '-30% 0px -55% 0px', threshold: 0 });
    trackedSections.forEach(function (sec) { navObserver.observe(sec); });
  }

  /* 13. Плавная прокрутка по якорям с учётом шапки и доступным фокусом */
  function focusTarget(t) {
    if (!t) return;
    if (!t.matches('a[href], button, input, select, textarea, [tabindex]')) t.setAttribute('tabindex', '-1');
    try { t.focus({ preventScroll: true }); } catch (e) { t.focus(); }
  }
  d.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest ? e.target.closest('a[href^="#"]') : null;
    if (!a) return;
    var id = a.getAttribute('href').slice(1);
    if (!id) return;
    var target = d.getElementById(decodeURIComponent(id));
    if (!target) return;
    e.preventDefault();
    var y = id === 'top' ? 0 : Math.max(0, target.getBoundingClientRect().top + window.scrollY - (header ? header.offsetHeight : 0));
    try { window.scrollTo({ top: y, behavior: RM ? 'auto' : 'smooth' }); } catch (x) { window.scrollTo(0, y); }
    focusTarget(target);
    if (history.pushState) { try { history.pushState(null, '', '#' + id); } catch (x) {} }
  });

  /* 14. Фильтр кейсов */
  var filterBtns = $$('.filter-btn');
  var caseItems = $$('#cases-grid .case');

  filterBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var filter = btn.getAttribute('data-filter');
      filterBtns.forEach(function (b) {
        var active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
      caseItems.forEach(function (item) {
        var cat = item.getAttribute('data-category');
        var show = filter === 'all' || cat === filter;
        item.classList.toggle('is-hidden', !show);
        if (show) item.classList.add('is-in');
      });
    });
  });

  /* 15. Циклическая подсветка узлов схемы «1С -> ИИ -> Отчёт» */
  var flowNodes = $$('[data-flow-step]');
  if (!RM && flowNodes.length === 3) {
    var activeStep = 0;
    var flowTimer = null;

    function tickFlow() {
      flowNodes.forEach(function (node, idx) {
        node.classList.toggle('is-lit', idx === activeStep);
      });
      activeStep = (activeStep + 1) % flowNodes.length;
    }

    var flowWrap = $('.ai-flow');
    if ('IntersectionObserver' in window && flowWrap) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            if (!flowTimer) {
              tickFlow();
              flowTimer = window.setInterval(tickFlow, 1600);
            }
          } else if (flowTimer) {
            window.clearInterval(flowTimer);
            flowTimer = null;
            flowNodes.forEach(function (n) { n.classList.remove('is-lit'); });
          }
        });
      }, { threshold: 0.4 }).observe(flowWrap);
    }
  }

  /* 16. Копирование email в 1 клик + Toast */
  var toast = $('#toast');
  var toastTimer = null;

  function showToast(message) {
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    requestAnimationFrame(function () { toast.classList.add('is-visible'); });
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toast.classList.remove('is-visible');
      window.setTimeout(function () { toast.hidden = true; }, 260);
    }, 2400);
  }

  $$('[data-copy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var text = btn.getAttribute('data-copy');
      if (!text) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          showToast('Email скопирован: ' + text);
        }).catch(function () { fallbackCopy(text); });
      } else {
        fallbackCopy(text);
      }
    });
  });

  function fallbackCopy(text) {
    var area = d.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    body.appendChild(area);
    area.select();
    try {
      d.execCommand('copy');
      showToast('Email скопирован: ' + text);
    } catch (e) {
      showToast('Скопируйте вручную: ' + text);
    }
    body.removeChild(area);
  }
})();
