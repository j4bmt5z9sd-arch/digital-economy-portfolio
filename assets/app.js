/* 个人主页交互：进度线 / 入场 / 索引高亮 / 图片放大 */
(function () {
  'use strict';

  /* 顶部进度线 */
  var bar = document.getElementById('bar');
  function onScroll() {
    var h = document.documentElement;
    var max = h.scrollHeight - h.clientHeight;
    var p = max > 0 ? (h.scrollTop || document.body.scrollTop) / max : 0;
    bar.style.width = (p * 100).toFixed(2) + '%';
  }
  document.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* 入场动画 */
  var revealTargets = document.querySelectorAll('.sec, .hero-figures');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.06 });
    revealTargets.forEach(function (el) { io.observe(el); });
  } else {
    revealTargets.forEach(function (el) { el.classList.add('in'); });
  }

  /* 索引高亮 */
  var links = Array.prototype.slice.call(document.querySelectorAll('#railnav a'));
  var map = {};
  links.forEach(function (a) {
    var id = a.getAttribute('href').slice(1);
    var sec = document.getElementById(id);
    if (sec) map[id] = a;
  });
  if ('IntersectionObserver' in window) {
    var io2 = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          links.forEach(function (l) { l.classList.remove('on'); });
          var a = map[e.target.id];
          if (a) a.classList.add('on');
        }
      });
    }, { rootMargin: '-42% 0px -52% 0px' });
    Object.keys(map).forEach(function (id) { io2.observe(document.getElementById(id)); });
  }

  /* 图片放大 */
  var lb = document.getElementById('lb');
  var lbImg = lb.querySelector('img');
  var lbCap = lb.querySelector('figcaption');
  var lastFocus = null;

  function open(src, cap) {
    lastFocus = document.activeElement;
    lbImg.src = src;
    lbImg.alt = cap || '';
    lbCap.textContent = cap || '';
    lb.hidden = false;
    document.body.style.overflow = 'hidden';
    lb.querySelector('.lb__close').focus();
  }
  function close() {
    lb.hidden = true;
    lbImg.removeAttribute('src');
    document.body.style.overflow = '';
    if (lastFocus) lastFocus.focus();
  }

  /* 图片放大（事件委托：支持后台动态渲染出来的卡片） */
  document.addEventListener('click', function (e) {
    var trigger = e.target.closest && e.target.closest('[data-full]');
    if (!trigger) return;
    open(trigger.getAttribute('data-full'), trigger.getAttribute('data-cap'));
  });
  lb.addEventListener('click', function (e) {
    if (e.target === lb || e.target.classList.contains('lb__close')) close();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !lb.hidden) close();
  });

  /* 年份自动更新（页脚） */
  var y = new Date().getFullYear();
  document.querySelectorAll('.foot span').forEach(function (s) {
    if (s.textContent.indexOf('©') === 0) s.textContent = '© ' + y + ' 瞿同学';
  });
})();

/* ---------------------------------------------------------
   散步的猫：位置随滚动进度移动
   --------------------------------------------------------- */
(function () {
  var walker = document.getElementById('walker');
  if (!walker) return;
  var ticking = false;
  function place() {
    ticking = false;
    var h = document.documentElement;
    var max = h.scrollHeight - h.clientHeight;
    var p = max > 0 ? Math.min(1, Math.max(0, (h.scrollTop || document.body.scrollTop) / max)) : 0;
    var vw = window.innerWidth;
    var x = 14 + p * (vw - walker.offsetWidth - 90);
    walker.style.transform = 'translateX(' + x.toFixed(1) + 'px) scaleX(' + (p > 0.001 ? 1 : 1) + ')';
  }
  document.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; requestAnimationFrame(place); }
  }, { passive: true });
  window.addEventListener('resize', place);
  place();
})();

/* ---------------------------------------------------------
   背景音乐：Web Audio 实时合成的氛围乐（无音频文件）
   --------------------------------------------------------- */
(function () {
  var btn = document.getElementById('music');
  if (!btn) return;
  var ctx = null, master = null, playing = false, bellTimer = null, nodes = [];

  function impulse(seconds, decay) {
    var rate = ctx.sampleRate, len = Math.floor(rate * seconds);
    var buf = ctx.createBuffer(2, len, rate);
    for (var c = 0; c < 2; c++) {
      var d = buf.getChannelData(c);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.0001;
    var conv = ctx.createConvolver(); conv.buffer = impulse(2.6, 2.4);
    var wet = ctx.createGain(); wet.gain.value = 0.5;
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
    lp.connect(conv); conv.connect(wet); wet.connect(master);
    var dry = ctx.createGain(); dry.gain.value = 0.55;
    lp.connect(dry); dry.connect(master);
    master.connect(ctx.destination);

    // 缓慢的 pad（A 小调五声）
    var pad = [110, 164.81, 220, 261.63];
    pad.forEach(function (f, i) {
      var osc = ctx.createOscillator();
      osc.type = i % 2 ? 'triangle' : 'sine';
      osc.frequency.value = f;
      osc.detune.value = (i - 1.5) * 4;
      var g = ctx.createGain(); g.gain.value = 0.05;
      var lfo = ctx.createOscillator(); lfo.frequency.value = 0.05 + i * 0.017;
      var lg = ctx.createGain(); lg.gain.value = 0.03;
      lfo.connect(lg); lg.connect(g.gain);
      osc.connect(g); g.connect(lp);
      osc.start(); lfo.start();
      nodes.push(osc, lfo);
    });
  }

  function bell() {
    if (!playing) return;
    var scale = [440, 523.25, 587.33, 659.25, 783.99, 880];
    var f = scale[Math.floor(Math.random() * scale.length)];
    var o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    var g = ctx.createGain();
    var t = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
    o.connect(g); g.connect(master ? master : ctx.destination);
    o.start(t); o.stop(t + 2.4);
    bellTimer = setTimeout(bell, 2200 + Math.random() * 3800);
  }

  function start() {
    if (!ctx) build();
    if (ctx.state === 'suspended') ctx.resume();
    playing = true;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(0.9, ctx.currentTime, 0.8);
    bell();
  }
  function stop() {
    playing = false;
    clearTimeout(bellTimer);
    if (master) master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4);
  }
  function toggle() {
    playing ? stop() : start();
    btn.setAttribute('aria-pressed', playing ? 'true' : 'false');
    btn.querySelector('.music__txt').textContent = playing ? '暂停' : '播放';
  }
  btn.addEventListener('click', toggle);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'm' || e.key === 'M') {
      if (document.activeElement && /input|textarea/i.test(document.activeElement.tagName)) return;
      toggle();
    }
  });
})();

/* ---------------------------------------------------------
   移动端目录：浮层索引 + 当前位置高亮 + 回到顶部
   --------------------------------------------------------- */
(function () {
  var btn = document.getElementById('tocBtn');
  var panel = document.getElementById('toc');
  var closeBtn = document.getElementById('tocClose');
  if (!btn || !panel) return;

  var timer = null;

  function open() {
    clearTimeout(timer);
    panel.hidden = false;
    requestAnimationFrame(function () { panel.classList.add('on'); });
    btn.setAttribute('aria-expanded', 'true');
  }
  function shut() {
    panel.classList.remove('on');
    btn.setAttribute('aria-expanded', 'false');
    timer = setTimeout(function () { panel.hidden = true; }, 340);
  }

  btn.addEventListener('click', function () {
    panel.classList.contains('on') ? shut() : open();
  });
  if (closeBtn) closeBtn.addEventListener('click', shut);
  panel.querySelectorAll('a').forEach(function (a) {
    a.addEventListener('click', shut);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !panel.hidden) shut();
  });
  document.addEventListener('click', function (e) {
    if (panel.hidden || !panel.classList.contains('on')) return;
    if (panel.contains(e.target) || btn.contains(e.target)) return;
    shut();
  });

  /* 当前章节高亮 */
  var links = Array.prototype.slice.call(panel.querySelectorAll('.toc__list a'));
  var map = {};
  links.forEach(function (a) {
    var id = a.getAttribute('href').replace('#', '');
    if (id && id !== 'top') map[id] = a;
  });
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        links.forEach(function (l) { l.classList.remove('on'); });
        if (map[e.target.id]) map[e.target.id].classList.add('on');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(map).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) io.observe(el);
    });
  }
})();

/* ---------------------------------------------------------
   站内链接自动带上 sharecode（如页脚的后台入口）
   --------------------------------------------------------- */
(function () {
  var m = /[?&]sharecode=([^&]+)/.exec(location.search);
  if (!m) return;
  var qs = 'sharecode=' + m[1];
  document.querySelectorAll('a[data-share]').forEach(function (a) {
    var href = a.getAttribute('href') || '';
    if (href.charAt(0) !== '/') return;
    a.setAttribute('href', href + (href.indexOf('?') < 0 ? '?' : '&') + qs);
  });
})();
