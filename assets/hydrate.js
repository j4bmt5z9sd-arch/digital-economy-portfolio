/* ---------------------------------------------------------
   内容水合：后端可用时用 API 数据覆盖静态文案；不可用时保持原样
   （纯原生 DOM API，无框架；所有文本走 textContent，避免注入）
   --------------------------------------------------------- */
(function () {
  'use strict';

  // 平台要求带 sharecode 才能访问；把当前页面的查询串原样带给 API
  var SHARE = (function () {
    var m = /[?&]sharecode=([^&]+)/.exec(location.search);
    return m ? 'sharecode=' + m[1] : '';
  })();
  function withShare(url) {
    if (!SHARE) return url;
    return url + (url.indexOf('?') < 0 ? '?' : '&') + SHARE;
  }

  var api = {
    get: function (url) {
      return fetch(withShare(url), { headers: { Accept: 'application/json' } }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      });
    },
    post: function (url, body) {
      return fetch(withShare(url), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      }).then(function (r) {
        return r.json().then(function (data) {
          if (!r.ok) throw new Error(data.error || 'HTTP ' + r.status);
          return data;
        });
      });
    }
  };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  /* ---------------- 站点文案 ---------------- */
  function renderHero(site) {
    var name = document.querySelector('[data-h="name"]');
    if (name && site.name) name.textContent = site.name;

    var lede = document.querySelector('[data-h="lede"]');
    if (lede && site.ledePre) {
      clear(lede);
      lede.appendChild(document.createTextNode(site.ledePre));
      if (site.ledeEm) lede.appendChild(el('em', null, site.ledeEm));
      if (site.ledePost) lede.appendChild(document.createTextNode(site.ledePost));
    }

    var meta = document.querySelector('[data-h="meta"]');
    if (meta && site.meta && site.meta.length) {
      clear(meta);
      site.meta.forEach(function (t) { meta.appendChild(el('li', null, t)); });
    }

    var figs = document.querySelector('[data-h="figures"]');
    if (figs && site.figures && site.figures.length) {
      clear(figs);
      site.figures.forEach(function (f) {
        var box = el('div', 'fig');
        box.appendChild(el('b', null, f.n));
        box.appendChild(el('span', null, f.label));
        figs.appendChild(box);
      });
    }
  }

  function renderWorks(works) {
    var box = document.querySelector('[data-h="works"]');
    if (!box || !Array.isArray(works) || !works.length) return;
    clear(box);

    works.forEach(function (w) {
      var card = el('article', 'card' + (w.img ? '' : ' card--text'));
      if (w.img && w.tall) card.setAttribute('data-tall', '');

      if (w.img) {
        var btn = el('button', 'card__media');
        btn.type = 'button';
        btn.setAttribute('data-full', w.img);
        btn.setAttribute('data-cap', w.title || '');
        var pic = el('picture');
        var src = el('source');
        src.setAttribute('type', 'image/webp');
        src.setAttribute('srcset', w.img.replace(/\.(jpg|jpeg|png)$/i, '.webp'));
        var img = el('img');
        img.src = w.img;
        img.alt = w.alt || w.title || '';
        img.loading = 'lazy';
        img.decoding = 'async';
        pic.appendChild(src);
        pic.appendChild(img);
        btn.appendChild(pic);
        card.appendChild(btn);
      }

      var metaRow = el('div', 'card__meta');
      (w.meta || []).forEach(function (t) { metaRow.appendChild(el('span', null, t)); });
      card.appendChild(metaRow);

      card.appendChild(el('h3', null, w.title || ''));
      card.appendChild(el('p', null, w.desc || ''));
      if (w.note) card.appendChild(el('p', 'card__note', w.note));
      if (w.tag) card.appendChild(el('span', 'tag', w.tag));

      box.appendChild(card);
    });
  }

  function renderHonors(list) {
    var box = document.querySelector('[data-h="honors"]');
    if (!box || !Array.isArray(list) || !list.length) return;
    clear(box);
    list.forEach(function (h) {
      var li = el('li');
      li.appendChild(el('span', 'h-year', h.year || ''));
      li.appendChild(el('b', null, h.title || ''));
      li.appendChild(el('span', null, h.text || ''));
      box.appendChild(li);
    });
  }

  function renderContact(c) {
    if (!c) return;
    var line = document.querySelector('[data-h="contact-line"]');
    if (line && c.line) line.textContent = c.line;

    var dl = document.querySelector('[data-h="contact"]');
    if (dl && c.items) {
      clear(dl);
      c.items.forEach(function (it) {
        var row = el('div');
        row.appendChild(el('dt', null, it.k));
        var dd = el('dd');
        // 邮箱自动变成可点击的 mailto 链接
        if (/^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(it.v || '')) {
          var a = el('a', null, it.v);
          a.href = 'mailto:' + it.v;
          dd.appendChild(a);
        } else {
          dd.textContent = it.v || '';
        }
        row.appendChild(dd);
        dl.appendChild(row);
      });
    }
  }

  /* ---------------- 留言板 ---------------- */
  function timeAgo(iso) {
    var d = new Date(iso);
    var diff = (Date.now() - d.getTime()) / 1000;
    if (diff < 60) return '刚刚';
    if (diff < 3600) return Math.floor(diff / 60) + ' 分钟前';
    if (diff < 86400) return Math.floor(diff / 3600) + ' 小时前';
    return d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0');
  }

  function renderMessages(items) {
    var list = document.getElementById('gbList');
    if (!list) return;
    clear(list);
    if (!items.length) {
      list.appendChild(el('li', 'gb__empty', '还没有留言，欢迎做第一个。'));
      return;
    }
    items.forEach(function (m) {
      var li = el('li', 'gb__item');
      var head = el('div', 'gb__meta');
      head.appendChild(el('b', null, m.name || '匿名'));
      head.appendChild(el('span', null, timeAgo(m.ts)));
      li.appendChild(head);
      li.appendChild(el('p', null, m.text));
      list.appendChild(li);
    });
  }

  function initGuestbook() {
    var box = document.getElementById('gb');
    var form = document.getElementById('gbForm');
    if (!box || !form) return;

    api.get('/api/messages').then(function (data) {
      renderMessages(data.items || []);
      box.hidden = false;
    }).catch(function () {
      box.hidden = true; // 无后端时不显示留言区，保持纯静态形态
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var hint = document.getElementById('gbHint');
      var btn = form.querySelector('button');
      var body = {
        name: form.elements.name.value,
        text: form.elements.text.value
      };
      btn.disabled = true;
      if (hint) hint.textContent = '发送中…';
      api.post('/api/messages', body).then(function () {
        if (hint) hint.textContent = '已收到，谢谢留言。';
        form.elements.text.value = '';
        return api.get('/api/messages');
      }).then(function (data) {
        renderMessages(data.items || []);
      }).catch(function (err) {
        if (hint) hint.textContent = err.message || '发送失败，稍后再试';
      }).then(function () {
        btn.disabled = false;
      });
    });
  }

  /* ---------------- 访问统计 ---------------- */
  function initStats() {
    var slot = document.querySelector('[data-h="visits"]');
    if (!slot) return;
    api.get('/api/stats').then(function (s) {
      if (s && s.visits) slot.textContent = '第 ' + s.visits + ' 次访问';
    }).catch(function () {});
  }

  /* ---------------- 启动 ---------------- */
  function applyContent(content) {
    if (!content || !content.site) return;
    renderHero(content.site);
    renderWorks(content.works);
    renderHonors(content.honors);
    renderContact(content.contact);
    document.documentElement.setAttribute('data-cms', 'on');
  }

  // 优先走 Node 后端；纯静态托管（GitHub Pages）时直接读取仓库里的 data/content.json
  api.get('/api/content').then(applyContent).catch(function () {
    fetch('data/content.json', { headers: { Accept: 'application/json' }, cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(applyContent).catch(function () {
      /* 既无后端也无 JSON 时保持静态文案 */
    });
  });

  initGuestbook();
  initStats();
})();
