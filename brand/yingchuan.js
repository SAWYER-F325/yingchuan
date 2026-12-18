/* 映川品牌层的脚本。
   前半是图形：首屏水里的倒影（reflect），三个章节开场的川流线（chapters：理想流体绕圆柱的流线，和 PPT 出片脚本同一个算法）。
   后半是官网的交互：目录浮岛、首屏日月切换、内容依次浮上来、数字滚动、AI 演示、作品放大。动效的曲线和时长沿用 Fire Ring：
   展开用回弹、收起用快收；系统开了“减少动态效果”时都不动。 */
(function () {
  function flowY(cx, cy, r, y0, x) {
    var h = y0 - cy, sg = h >= 0 ? 1 : -1, X = x - cx, lo, hi, m, f, i;
    h = Math.abs(h);
    lo = Math.sqrt(Math.max(r * r - X * X, 0)); hi = h + r + 1;
    for (i = 0; i < 40; i++) {
      m = (lo + hi) / 2; f = m * (1 - r * r / Math.max(X * X + m * m, 1e-9));
      if (f < h) lo = m; else hi = m;
    }
    return cy + sg * (lo + hi) / 2;
  }

  /* 倒影：<div class="yc-reflect" data-yc-reflect> 放在水面那一块里，按同一块里 .yc-sun 的宽度画一道道横向的光。
     水面横线是一张不动的 SVG；光条是一个个 <i>，铺开和摇晃只动 scale、translate、opacity，由显卡合成，
     页面刚打开、主线程还在忙着加载时也不卡（画在 SVG 里的话每一帧都要主线程重画）。
     每次画的样子都一样（固定的随机数）；尺寸没变就不重画，免得动画从头再来。 */
  function reflect(el) {
    var box = el.parentElement, sun = box && box.querySelector('.yc-sun');
    if (!sun) return;
    var W = el.clientWidth, H = el.clientHeight, bb = box.getBoundingClientRect(), sb = sun.getBoundingClientRect();
    if (!W || !H) return;
    var cx = sb.left - bb.left + sb.width / 2, r = sb.width / 2, top = sb.top - bb.top + sb.height / 2;
    var key = [W, H, cx, r, top].map(Math.round).concat([el.dataset.stripes, el.dataset.seed, el.dataset.water]).join(',');
    if (el.__ycKey === key) return;
    el.__ycKey = key;
    var n = parseInt(el.dataset.stripes || 15, 10), seed = parseInt(el.dataset.seed || 7, 10), out = [], k, y = top + r * 0.07, gap, w, h, x, a;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    // 水面：一道道横线，离地平线越远（越近观者）越疏
    if (el.dataset.water !== 'off') {
      var lines = [], yy = 10, g = 7;
      while (yy < H) { lines.push('<line x1="0" x2="' + W + '" y1="' + yy.toFixed(1) + '" y2="' + yy.toFixed(1) + '"/>'); g *= 1.16; yy += g; }
      out.push('<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">' + lines.join('') + '</svg>');
    }
    for (k = 0; k < n; k++) {
      gap = r * (0.055 + k * 0.012); h = Math.max(1.5, r * (0.022 - k * 0.0006));
      w = 2 * r * (0.92 - k * 0.045) * (0.72 + 0.5 * rnd());
      x = cx - w / 2 + (rnd() - 0.5) * r * 0.22;
      a = Math.max(0.12, 0.92 - k * 0.055);
      if (y > H) break;
      out.push('<i style="left:' + x.toFixed(1) + 'px;top:' + y.toFixed(1) + 'px;width:' + w.toFixed(1) + 'px;height:' + h.toFixed(1) + 'px;--a:' + a.toFixed(2) +
        ';--k:' + k + ';--dx:' + (2 + k * 0.5 + rnd() * 3).toFixed(1) + 'px;--t:' + (3.2 + rnd() * 2.6).toFixed(2) + 's"></i>');
      y += gap + h;
    }
    el.innerHTML = out.join('');
  }

  function init(root) {
    var rs = (root || document).querySelectorAll('[data-yc-reflect]');
    Array.prototype.forEach.call(rs, function (el) {
      if (el.__ycReflect) return;
      el.__ycReflect = true; reflect(el);
      if ('ResizeObserver' in window) new ResizeObserver(function () { reflect(el); }).observe(el.parentElement);
    });
  }

  var calm = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var raf = window.requestAnimationFrame || function (f) { return setTimeout(f, 16); };

  /* 往上浮：data-yc-rise 的子元素进入视野时依次浮上来 */
  function rise(root) {
    var els = (root || document).querySelectorAll('[data-yc-rise]');
    if (!('IntersectionObserver' in window) || calm.matches) { Array.prototype.forEach.call(els, function (el) { el.classList.add('is-in'); }); return; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    Array.prototype.forEach.call(els, function (el) {
      Array.prototype.forEach.call(el.children, function (c, i) { c.style.setProperty('--i', Math.min(i, 8)); });
      io.observe(el);
    });
  }

  /* 数字滚动：data-yc-count 的数字进入视野时从 0 数到原值（保留 + 这类后缀） */
  function count(root) {
    var els = (root || document).querySelectorAll('[data-yc-count]');
    if (!('IntersectionObserver' in window) || calm.matches) return;
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        var el = e.target, m = el.textContent.match(/^(\d+)(.*)$/);
        if (!m) return;
        var to = +m[1], tail = m[2], t0 = 0, dur = 1100 + Math.min(to, 80) * 6;
        el.style.minWidth = el.offsetWidth + 'px';
        (function step(t) {
          if (!t0) t0 = t;
          var k = Math.min(1, (t - t0) / dur), v = Math.round(to * (1 - Math.pow(1 - k, 4)));
          el.textContent = v + tail;
          if (k < 1) raf(step); else el.style.minWidth = '';
        })(0);
        raf(function (t) { t0 = t; });
      });
    }, { threshold: 0.6 });
    Array.prototype.forEach.call(els, function (el) { io.observe(el); });
  }

  /* 首屏：往下滚日慢慢沉进水里；指针左右移动时日和倒影跟着挪一点 */
  function dusk(el) {
    if (calm.matches) return;
    var pending = false;
    function onScroll() {
      if (pending) return; pending = true;
      raf(function () {
        pending = false;
        var h = el.offsetHeight || 1, p = Math.max(0, Math.min(1, window.scrollY / (h * 0.85)));
        el.style.setProperty('--p', p.toFixed(3));
      });
    }
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
    // 指针跟随：每帧朝目标位置走一段（按帧间隔折算，高刷屏一样快），直接写日、月和倒影的 translate
    var movers = [].slice.call(el.querySelectorAll('.yc-dusk__sky .yc-sun, .yc-reflect'));
    var aim = 0, at = 0, last = 0, running = false, box = null;
    function tick(t) {
      var dt = last ? Math.min(64, t - last) : 16.7; last = t;
      at += (aim - at) * (1 - Math.pow(0.9, dt / 16.7));
      if (Math.abs(aim - at) < 0.05) at = aim;
      var v = at ? at.toFixed(2) + 'px 0' : '';
      movers.forEach(function (m) { m.style.translate = v; });
      if (at !== aim) raf(tick); else { running = false; last = 0; }
    }
    function go(x) { aim = x; if (!running) { running = true; raf(tick); } }
    el.addEventListener('pointerenter', function () { box = el.getBoundingClientRect(); });
    el.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      if (!box) box = el.getBoundingClientRect();
      go((((e.clientX - box.left) / box.width) * 2 - 1) * 12);
    });
    el.addEventListener('pointerleave', function () { box = null; go(0); });
    window.addEventListener('resize', function () { box = null; }, { passive: true });
  }

  /* 首屏的日月切换：副标题里“影视制作”“AI 业务”两颗按钮。切到月，整页跟着换成 AI 业务的视角：
     页面底的暖光退下去、亮起月光；[data-yc-arrange] 里标了 data-yc-line="moon" 的排到前面（业务范围、作品章节、
     目录、页脚），章节编号重排；合作方式切到 AI 那条线；[data-yc-by-mode] 换成 data-moon 的字和 data-moon-href 的地址。
     切回日，全部按原来的顺序放回去 */
  function modes(el) {
    var btns = [].slice.call(el.querySelectorAll('[data-yc-mode]')), root = document.documentElement;
    var boxes = [].map.call(document.querySelectorAll('[data-yc-arrange]'), function (box) {
      var kids = [].filter.call(box.children, function (k) { return k.hasAttribute('data-yc-line'); });
      return { box: box, kids: kids, end: kids.length ? kids[kids.length - 1].nextSibling : null };   // 标了的几块是挨着的，排好放回这个位置之前
    });
    function seen(x) { var r = x.getBoundingClientRect(); return r.bottom > 0 && r.top < window.innerHeight; }
    function apply(m) {
      boxes.forEach(function (b) {
        var first = b.kids.filter(function (k) { return k.getAttribute('data-yc-line') === m; });
        first.concat(b.kids.filter(function (k) { return first.indexOf(k) < 0; })).forEach(function (k) { b.box.insertBefore(k, b.end); });
      });
      [].forEach.call(document.querySelectorAll('.yc-ch__no'), function (n, i) { n.textContent = 'CHAPTER ' + ('0' + (i + 1)).slice(-2); });
      [].forEach.call(document.querySelectorAll('[data-yc-by-mode]'), function (x) {
        var t = x.getAttribute('data-' + m), h = x.getAttribute('data-' + m + '-href');
        if (h) x.setAttribute('href', h);
        if (t === null || t === x.textContent) return;
        x.textContent = t;
        if (seen(x) && !calm.matches) { x.classList.remove('is-swap'); void x.offsetWidth; x.classList.add('is-swap'); }   // 看得见的才跳一下换字；看不见的直接换好
      });
      var tab = document.querySelector('[data-yc-process] [role="tab"][data-yc-line="' + m + '"]');
      if (tab && tab.getAttribute('aria-selected') !== 'true') tab.click();
    }
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        var m = b.getAttribute('data-yc-mode');
        el.classList.add('is-tried');
        if (el.getAttribute('data-mode') === m || (!el.hasAttribute('data-mode') && m === 'sun')) return;
        if (m === 'sun') el.removeAttribute('data-mode'); else el.setAttribute('data-mode', m);
        root.setAttribute('data-yc-mode', m);
        btns.forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        apply(m);
        document.dispatchEvent(new CustomEvent('yc-arrange'));
      });
    });
  }

  /* 目录浮岛：平时写着现在看到哪一节；点一下（或鼠标停一会儿）像刘海一样长成目录，Esc 或点别处收起 */
  function island(nav) {
    var body = nav.querySelector('.yc-island__body');
    var pill = nav.querySelector('.yc-island__pill'), now = nav.querySelector('.yc-island__now'), glyph = pill.querySelector('.yc-glyph');
    var menu = nav.querySelector('.yc-island__menu'), links = [].slice.call(menu.querySelectorAll('a[href^="#"]:not(.fd-btn)'));
    var secs = [].slice.call(document.querySelectorAll('[data-yc-sec]'));
    var hoverT = 0, leaveT = 0, current = null;
    [].forEach.call(menu.children, function (c, i) { c.style.setProperty('--i', i); });

    function fit() {   // 胶囊宽度跟着字走，展开的尺寸按目录内容量
      var cs = getComputedStyle(pill), gap = parseFloat(cs.columnGap) || 0, w = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 2;
      [].forEach.call(pill.children, function (c, i) { w += c.getBoundingClientRect().width + (i ? gap : 0); });
      w = Math.ceil(w);
      nav.style.setProperty('--yc-island-w', Math.max(196, w) + 'px');
      var open = Math.min(560, window.innerWidth - 24);
      nav.style.setProperty('--yc-island-open', open + 'px');
      menu.style.width = open + 'px';
      nav.style.setProperty('--yc-island-h', (40 + menu.scrollHeight) + 'px');
    }
    function set(open, focusFirst) {
      clearTimeout(hoverT); clearTimeout(leaveT);
      if (open === nav.hasAttribute('data-open')) return;
      nav.toggleAttribute('data-open', open);
      pill.setAttribute('aria-expanded', String(open));
      menu.inert = !open;
      if (open && focusFirst && links[0]) setTimeout(function () { links[0].focus(); }, 100);   // 第一组 80ms 后才显示出来，显示前聚焦不上
    }
    menu.inert = true;
    pill.addEventListener('click', function () { set(!nav.hasAttribute('data-open'), false); });
    pill.addEventListener('keydown', function (e) { if ((e.key === 'ArrowDown') && !nav.hasAttribute('data-open')) { e.preventDefault(); set(true, true); } });
    nav.addEventListener('keydown', function (e) { if (e.key === 'Escape' && nav.hasAttribute('data-open')) { set(false); pill.focus(); } });
    nav.addEventListener('focusout', function (e) { if (!nav.contains(e.relatedTarget)) set(false); });
    document.addEventListener('pointerdown', function (e) { if (!nav.contains(e.target)) set(false); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a')) set(false); });
    nav.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'mouse') return; clearTimeout(leaveT); hoverT = setTimeout(function () { set(true); }, 140); });
    nav.addEventListener('pointerleave', function (e) { if (e.pointerType !== 'mouse') return; clearTimeout(hoverT); leaveT = setTimeout(function () { if (!menu.querySelector(':focus-visible')) set(false); }, 320); });

    function track() {   // 现在看到哪一节：顶边过了窗口 40% 的里面最靠下的那个（切到 AI 时章节会换顺序，不能按写的先后取）
      var y = window.innerHeight * 0.4, sec = secs[0], low = -Infinity;
      secs.forEach(function (s) { var t = s.getBoundingClientRect().top; if (t <= y && t > low) { low = t; sec = s; } });
      if (!sec || sec === current) return;
      current = sec;
      var label = sec.getAttribute('data-yc-sec');
      now.textContent = label === '首页' ? '目录' : label;
      now.classList.remove('is-swap'); void now.offsetWidth; now.classList.add('is-swap');
      var tone = sec.getAttribute('data-tone') || 'cream';
      glyph.setAttribute('data-tone', tone);
      glyph.firstElementChild.setAttribute('href', '#yc-g-' + ({ sun: 'sun', dusk: 'sun', moon: 'moon' }[tone] || 'river'));
      var id = sec.id || '';
      links.forEach(function (a) { a.toggleAttribute('aria-current', a.getAttribute('href') === '#' + id); if (a.hasAttribute('aria-current')) a.setAttribute('aria-current', 'true'); });
      fit();
    }
    var pending = false;
    window.addEventListener('scroll', function () { if (pending) return; pending = true; raf(function () { pending = false; track(); }); }, { passive: true });
    window.addEventListener('resize', function () { track(); fit(); });
    document.addEventListener('yc-arrange', track);   // 首屏切换重排了章节
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    track(); fit();
  }

  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, calm.matches ? 0 : ms); }); };
  function paintFlame(tag, state, label) {   // 状态标签换状态：颜色、火苗和文字一起换
    tag.setAttribute('data-state', state);
    var f = tag.querySelector('.fd-flame'); f.setAttribute('data-flame', state);
    if (window.FireUI && FireUI.paint) FireUI.paint(f, state);
    var t = tag.querySelector('.fd-flame + span'); if (t && label) t.textContent = label;
  }
  function seen(el, fn, threshold) {   // 进入视野一次就执行
    if (!('IntersectionObserver' in window)) { fn(); return; }
    var io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); fn(); } }, { threshold: threshold || 0.3 });
    io.observe(el);
  }

  /* 逐个浮上来：data-yc-rise-each 的每个子元素自己进入视野时才浮上来；同一行里靠右的晚一点 */
  function riseEach(root) {
    var lists = (root || document).querySelectorAll('[data-yc-rise-each]');
    var all = [];
    Array.prototype.forEach.call(lists, function (l) { all = all.concat([].slice.call(l.children)); });
    if (!('IntersectionObserver' in window) || calm.matches) { all.forEach(function (c) { c.classList.add('is-in'); }); return; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        var c = e.target, box = c.parentElement.getBoundingClientRect(), r = e.boundingClientRect;
        c.style.setProperty('--i', Math.round(Math.max(0, r.left - box.left) / Math.max(1, box.width) * 3));
        c.classList.add('is-in'); io.unobserve(c);
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
    all.forEach(function (c) { io.observe(c); });
  }

  /* 一、内容生成台：切换成品类型，原图 → 三步流程依次点亮 → 状态从“生成中”到“已生成” → 成品浮上来 */
  function studio(el) {
    var tabs = [].slice.call(el.querySelectorAll('[role="tab"]')), cur = 0, token = 0;
    function run(panel) {
      var my = ++token, steps = [].slice.call(panel.querySelectorAll('.yc-studio__steps li'));
      var tag = panel.querySelector('.yc-studio__state'), out = panel.querySelector('.yc-studio__out');
      steps.forEach(function (li) { li.classList.remove('is-on'); });
      paintFlame(tag, 'tool-use', panel.id === 'st-p3' ? '制作中' : '生成中');
      if (out) out.classList.add('is-wait');
      var p = wait(200);
      steps.forEach(function (li) { p = p.then(function () { if (my === token) li.classList.add('is-on'); return wait(420); }); });
      p.then(function () {
        if (my !== token) return;
        paintFlame(tag, 'done', panel.id === 'st-p3' ? '流程示意' : '已生成');
        if (out) { out.classList.remove('is-wait'); var m = out.querySelector('.yc-studio__main'); if (m) { m.classList.remove('is-swap'); void m.offsetWidth; m.classList.add('is-swap'); } }
      });
    }
    function show(i, dir) {
      var prev = tabs[cur], next = tabs[i];
      if (i !== cur) {
        doc(prev.getAttribute('aria-controls')).hidden = true;
        prev.setAttribute('aria-selected', 'false');
      }
      next.setAttribute('aria-selected', 'true');
      var panel = doc(next.getAttribute('aria-controls'));
      panel.hidden = false;
      [].forEach.call(panel.children, function (c, k) { c.style.setProperty('--i', k); });
      panel.style.setProperty('--dir', dir || 1);
      panel.classList.remove('is-enter'); void panel.offsetWidth; if (!calm.matches) panel.classList.add('is-enter');
      cur = i; run(panel);
    }
    // 胶囊页签的切换由设计包脚本处理；这里只接它的结果，跑一遍生成过程
    tabs.forEach(function (t, i) {
      new MutationObserver(function () { if (t.getAttribute('aria-selected') === 'true' && i !== cur) show(i, i > cur ? 1 : -1); }).observe(t, { attributes: true, attributeFilter: ['aria-selected'] });
    });
    // 成品缩略图：点一下换成主图
    [].forEach.call(el.querySelectorAll('.yc-studio__out'), function (out) {
      var main = out.querySelector('.yc-studio__main'), img = main && main.querySelector('img'), cap = main && main.querySelector('figcaption');
      [].forEach.call(out.querySelectorAll('.yc-studio__thumbs button'), function (b, k, all) {
        b.addEventListener('click', function () {
          [].forEach.call(all, function (x) { x.setAttribute('aria-pressed', String(x === b)); });
          img.src = b.getAttribute('data-src'); img.alt = b.getAttribute('data-alt'); cap.textContent = b.getAttribute('data-cap');
          main.classList.remove('is-swap'); void main.offsetWidth; main.classList.add('is-swap');
        });
      });
    });
    seen(el, function () { run(doc(tabs[cur].getAttribute('aria-controls'))); }, 0.35);
  }
  function doc(id) { return document.getElementById(id); }

  /* 二、业务 Agent：运营组发来装箱单 → 三次工具调用依次完成 → 货件草稿；“修改”能换箱数，“确认创建”后任务中心多一条 */
  function desk(el) {
    var thread = el.querySelector('#agent-thread'), tpl = el.querySelector('#agent-draft'), tasks = el.querySelector('[data-yc-tasks]');
    if (!thread || !tpl || !window.FireUI || !FireUI.chatMessage) return;
    var summary = el.querySelector('#agent-summary'); if (summary) summary.remove();
    var token = 0;
    function play() {
      var my = ++token;
      thread.innerHTML = '';
      var added = tasks.querySelector('.is-new'); if (added) added.remove();
      var ask = FireUI.chatMessage({ role: 'user', name: '运营组', text: '店铺 A 美国站发一票货，6 个 SKU 共 120 箱，装箱单在附件', actions: false, announce: false });
      thread.appendChild(ask.el); ask.refresh();
      var reply, tools = [['read_sheet', '读取装箱单', 640], ['check_stock', '核对 ERP 库存', 1180], ['check_rules', '校验发货规则', 420]];
      var p = wait(600).then(function () {
        if (my !== token) return;
        reply = FireUI.chatMessage({ name: '业务 Agent', status: 'thinking', html: '', actions: false, announce: false });
        thread.appendChild(reply.el); reply.refresh();
      });
      tools.forEach(function (t) {
        var tool;
        p = p.then(function () { return wait(500); }).then(function () { if (my === token) tool = reply.addTool({ name: t[0], title: t[1], status: 'running' }); return wait(t[2] * 0.6 + 300); })
             .then(function () { if (my === token && tool) tool.set({ status: 'done', duration: t[2] }); });
      });
      p.then(function () { return wait(400); }).then(function () {
        if (my !== token) return;
        var body = reply.el.querySelector('.fd-msg__body');
        body.innerHTML = tpl.innerHTML;
        reply.set('done');
        FireUI.init(body);
        wireDraft(body);
      });
    }
    function wireDraft(body) {
      var draft = body.querySelector('.yc-draft'), edit = draft.querySelector('.yc-draft__edit'), boxes = draft.querySelector('[data-yc-boxes]');
      var bEdit = draft.querySelector('[data-yc-edit]'), bOk = draft.querySelector('[data-yc-confirm]'), tag = draft.querySelector('[data-yc-draft-state]');
      bEdit.addEventListener('click', function () {
        edit.hidden = !edit.hidden; bEdit.textContent = edit.hidden ? '修改' : '收起';
        if (!edit.hidden) { var on = edit.querySelector('[aria-checked="true"]') || edit.querySelector('button'); on.focus(); }
      });
      var seg = edit.querySelector('.fd-seg');   // 点、方向键、拖动都会发 fd-change
      if (seg) seg.addEventListener('fd-change', function (e) { boxes.textContent = parseInt(e.detail.value, 10); });
      bOk.addEventListener('click', function () {
        paintFlame(tag, 'done', '已创建');
        edit.hidden = true;
        var act = draft.querySelector('.yc-draft__actions');
        act.innerHTML = '<p class="yc-draft__done" role="status" tabindex="-1">已创建货件，操作记录已保存。</p>';
        act.firstChild.focus({ preventScroll: true });
        draft.classList.add('is-done');
        var li = document.createElement('li');
        li.className = 'yc-task is-new';
        li.innerHTML = '<button type="button" class="yc-task__row" aria-expanded="false"><span><b>店铺 A 美国站货件</b><span class="yc-task__sub">6 个 SKU，' + boxes.textContent + ' 箱</span></span>' +
          '<span class="fd-tag" data-state="done"><span class="fd-flame" data-flame="done"></span><span>已创建</span></span></button>' +
          '<div class="yc-task__more" hidden>刚刚由运营组确认创建，操作记录已保存。</div>';
        tasks.insertBefore(li, tasks.firstChild);
        FireUI.init(li); wireTask(li);
      });
    }
    function wireTask(li) {
      var b = li.querySelector('.yc-task__row'), more = li.querySelector('.yc-task__more');
      if (!b || !more || b.__yc) return; b.__yc = true;
      var id = 'yc-task-' + Math.random().toString(36).slice(2, 8); more.id = id; b.setAttribute('aria-controls', id);
      b.addEventListener('click', function () { var open = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', String(open)); more.hidden = !open; });
    }
    [].forEach.call(tasks.children, wireTask);
    var replay = el.querySelector('[data-yc-replay]'); if (replay) replay.addEventListener('click', play);
    seen(el, play, 0.3);
  }

  /* 大图查看：作品图和产品界面点一下，从原位置长到屏幕中间；左右键换图，Esc 收回原位 */
  var viewer = null;
  function openViewer(item, info, from) {
    if (!viewer) {
      viewer = document.createElement('div');
      viewer.className = 'yc-viewer'; viewer.hidden = true;
      viewer.setAttribute('role', 'dialog'); viewer.setAttribute('aria-modal', 'true'); viewer.setAttribute('aria-labelledby', 'yc-viewer-title');
      viewer.innerHTML = '<div class="yc-viewer__scrim" data-close></div>' +
        '<div class="yc-viewer__top"><button class="fd-btn fd-btn--sm" type="button" data-close>关闭</button></div>' +
        '<div class="yc-viewer__stage" data-close><img class="yc-viewer__img" alt=""></div>' +
        '<div class="yc-viewer__info"><h2 id="yc-viewer-title"></h2><p class="yc-viewer__text"></p></div>';
      document.body.appendChild(viewer);
    }
    var img = viewer.querySelector('.yc-viewer__img'), back = from || document.activeElement, closing = false;
    img.src = item.src; img.alt = item.alt || '';
    viewer.querySelector('#yc-viewer-title').textContent = info.title || '';
    viewer.querySelector('.yc-viewer__text').textContent = info.text || '';
    viewer.classList.remove('is-out'); viewer.hidden = false; document.documentElement.style.overflow = 'hidden';
    // 从原位置长出来：先把大图摆在原图的位置和大小，再用回弹放回中间
    function fly(from, reverse, done) {
      if (!from || calm.matches || !img.animate) { if (done) done(); return; }
      var to = img.getBoundingClientRect();
      if (!to.width) { if (done) done(); return; }
      var dx = from.left + from.width / 2 - (to.left + to.width / 2), dy = from.top + from.height / 2 - (to.top + to.height / 2), sc = Math.max(from.width / to.width, from.height / to.height);
      var a = { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sc + ')', borderRadius: '18px' }, b = { transform: 'none', borderRadius: '14px' };
      var anim = img.animate(reverse ? [b, a] : [a, b], reverse ? { duration: 340, easing: 'cubic-bezier(.32,.72,0,1)' } : { duration: 620, easing: 'linear(0, 0.058, 0.194, 0.361, 0.529, 0.679, 0.802, 0.897, 0.964, 1.007, 1.032, 1.044, 1.046, 1.042, 1.035, 1.028, 1.02, 1.013, 1.008, 1)' });
      if (done) anim.onfinish = done;
    }
    var ready = img.complete && img.naturalWidth ? Promise.resolve() : new Promise(function (r) { img.onload = r; img.onerror = r; });
    ready.then(function () { if (!closing) fly(item.el.getBoundingClientRect(), false); });
    var stop = window.FireUI && FireUI.util && FireUI.util.trap ? FireUI.util.trap(viewer) : null;
    viewer.querySelector('.yc-viewer__top [data-close]').focus();
    function close() {
      if (closing) return; closing = true;
      viewer.classList.add('is-out');
      var from = item.el.getBoundingClientRect();
      fly(from.width ? from : null, true, function () {
        viewer.hidden = true; document.documentElement.style.overflow = '';
        if (typeof stop === 'function') stop();
        document.removeEventListener('keydown', key);
        viewer.onclick = null;
        if (back && back.focus) back.focus({ preventScroll: true });
      });
    }
    function key(e) { if (e.key === 'Escape') { e.preventDefault(); close(); } }
    document.addEventListener('keydown', key);
    viewer.onclick = function (e) { if (e.target.hasAttribute('data-close')) close(); };
  }

  /* 自有产品的界面可以点开放大看；作品剧照只在悬停时在框里放大（样式里做），不点开 */
  function zoomables() {
    [].forEach.call(document.querySelectorAll('[data-yc-view]'), function (f) {
      var im = f.querySelector('img');
      f.tabIndex = 0; f.setAttribute('role', 'button'); f.setAttribute('aria-label', '放大查看' + f.getAttribute('data-title') + '界面');
      function go() { openViewer({ el: im, src: im.currentSrc || im.src, alt: im.alt }, { title: f.getAttribute('data-title'), text: f.getAttribute('data-caption') }, f); }
      f.addEventListener('click', go);
      f.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
  }

  /* 合作方式：切换两条线；四个阶段沿着线依次点亮 */
  function process(el) {
    var tabs = [].slice.call(el.querySelectorAll('[role="tab"]')), token = 0, STEP = 640;
    // 亮线停在第 k 个圆点上：按圆点的实际位置折算成线长的比例（手机上四步竖排，各步高度不一）；k 等于步数时走到线的尽头
    function frac(list, k) {
      var items = list.children, li = items[k];
      if (k >= items.length) return 1;
      if (!li || !k) return 0;
      var vert = items.length > 1 && items[1].offsetTop > items[0].offsetTop;
      return Math.max(0, Math.min(1, vert ? li.offsetTop / Math.max(1, list.clientHeight - 15) : li.offsetLeft / Math.max(1, list.clientWidth - 7)));
    }
    function place(list, k) { list.style.setProperty('--fill', frac(list, k).toFixed(4)); }
    // 切换时先一下子全部变灰，停一会儿，再让亮线一段段走到下一个圆点，走到了圆点才亮
    function light(panel) {
      var my = ++token, list = panel.querySelector('.yc-steps'), items = [].slice.call(list.children);
      list.classList.add('is-reset');
      items.forEach(function (li) { li.classList.remove('is-on'); });
      list.style.setProperty('--fill', 0); delete list.dataset.at;
      void list.offsetWidth;
      list.classList.remove('is-reset');
      if (calm.matches) { items.forEach(function (li) { li.classList.add('is-on'); }); list.dataset.at = items.length; place(list, items.length); return; }
      var p = wait(320);
      items.forEach(function (li, k) {
        p = p.then(function () { if (my !== token) return; list.dataset.at = k; place(list, k); return wait(k ? STEP : 0); })
             .then(function () { if (my !== token) return; li.classList.add('is-on'); return wait(180); });
      });
      p.then(function () { if (my !== token) return; list.dataset.at = items.length; place(list, items.length); });   // 四个点都亮了，线接着走满
    }
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function (es) {
        // 按亮线正要去（或已经停在）的那个点重算；看不见的面板不管，切过去时会从头点亮
        es.forEach(function (e) { var list = e.target; if (list.dataset.at && list.clientWidth) { list.classList.add('is-reset'); place(list, +list.dataset.at); void list.offsetWidth; list.classList.remove('is-reset'); } });
      });
      [].forEach.call(el.querySelectorAll('.yc-steps'), function (l) { ro.observe(l); });
    }
    tabs.forEach(function (t) {
      new MutationObserver(function () { if (t.getAttribute('aria-selected') === 'true') light(document.getElementById(t.getAttribute('aria-controls'))); })
        .observe(t, { attributes: true, attributeFilter: ['aria-selected'] });
    });
    seen(el, function () { var t = tabs.filter(function (x) { return x.getAttribute('aria-selected') === 'true'; })[0] || tabs[0]; light(document.getElementById(t.getAttribute('aria-controls'))); }, 0.35);
  }

  /* ---------- 章节开场：川流线 ----------
     <div class="yc-ch" data-tone="sun|dusk|moon"> 里放一个空的 .yc-ch__art，这里往里放 canvas。
     日（商业影像）、半日落在地平线上（人文影像，流线只在水里）、弯月（AI 业务）。沿线有光往前流，离主体越近越快、越亮；
     指针附近的线和流光会亮起来，线不变形。只在看得见时动；减少动态效果时只画一帧，指针移动时直接重画。
     颜色取自 CSS：--tone、--tone-hi、--fd-ink、--fd-ink-3。 */
  var CH_SPRING = [0, 0.058, 0.194, 0.361, 0.529, 0.679, 0.802, 0.897, 0.964, 1.007, 1.032, 1.044, 1.046, 1.042, 1.035, 1.028, 1.02, 1.013, 1.008, 1];
  function chClamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function chLerp(a, b, t) { return a + (b - a) * t; }
  function chSpring(t) { t = chClamp(t, 0, 1) * (CH_SPRING.length - 1); var i = Math.floor(t), f = t - i; return i >= CH_SPRING.length - 1 ? 1 : CH_SPRING[i] + (CH_SPRING[i + 1] - CH_SPRING[i]) * f; }
  function chEase(x) {   // cubic-bezier(.2, .8, .2, 1)，和 --yc-liquid 一样
    if (x <= 0) return 0; if (x >= 1) return 1;
    function c(a, b, t) { return 3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t; }
    var lo = 0, hi = 1, m, i;
    for (i = 0; i < 24; i++) { m = (lo + hi) / 2; if (c(0.2, 0.2, m) < x) lo = m; else hi = m; }
    return c(0.8, 1, (lo + hi) / 2);
  }
  function chRgb(s) {
    s = (s || '').trim();
    var m = s.match(/^#([0-9a-f]{6})$/i);
    if (m) return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4), 16)];
    m = s.match(/rgba?\(([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/);
    return m ? [+m[1], +m[2], +m[3]] : [200, 200, 200];
  }
  function chCss(c, a) { return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + chClamp(a, 0, 1).toFixed(3) + ')'; }
  function chMix(a, b, t) { return [chLerp(a[0], b[0], t), chLerp(a[1], b[1], t), chLerp(a[2], b[2], t)]; }
  function chDisc(ctx, x, y, r, col, a) {   // 边缘有一像素软边的圆
    var g = ctx.createRadialGradient(x, y, Math.max(0, r - 0.6), x, y, r + 0.6);
    g.addColorStop(0, chCss(col, a)); g.addColorStop(1, chCss(col, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r + 0.6, 0, Math.PI * 2); ctx.fill();
  }
  function chGlow(ctx, x, y, r, col, a, k) {
    var g = ctx.createRadialGradient(x, y, r * 0.9, x, y, r * k);
    g.addColorStop(0, chCss(col, a)); g.addColorStop(1, chCss(col, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * k, 0, Math.PI * 2); ctx.fill();
  }
  var chLayer = document.createElement('canvas');
  function chBody(ctx, st, r, a) {
    var C = st.col, x = st.cx, y = st.cy;
    if (st.kind === 'sun') { chGlow(ctx, x, y, r, C.tone, 0.22 * a, 3.2); chDisc(ctx, x, y, r, C.tone, a); return; }
    if (st.kind === 'half') {
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, st.W, y); ctx.clip();
      chGlow(ctx, x, y, r, C.tone, 0.24 * a, 3.4); chDisc(ctx, x, y, r, C.tone, a);
      ctx.restore();
      var yy = y + r * 0.1, k, w, h, rr, x0;   // 倒影：几道横向的光，越往下越短越淡
      for (k = 0; k < 7; k++) {
        h = Math.max(1.2, r * (0.05 - k * 0.004)); w = 2 * r * (0.94 - k * 0.11) * (k % 2 ? 0.86 : 1); rr = h / 2; x0 = x - w / 2 + (k % 3 - 1) * r * 0.05;
        ctx.fillStyle = chCss(C.tone, a * Math.max(0.1, 0.62 - k * 0.08));
        ctx.beginPath(); ctx.moveTo(x0 + rr, yy); ctx.arcTo(x0 + w, yy, x0 + w, yy + h, rr); ctx.arcTo(x0 + w, yy + h, x0, yy + h, rr); ctx.arcTo(x0, yy + h, x0, yy, rr); ctx.arcTo(x0, yy, x0 + w, yy, rr); ctx.fill();
        yy += h + r * (0.07 + k * 0.022);
      }
      return;
    }
    chGlow(ctx, x, y, r, C.tone, 0.16 * a, 3);   // 弯月：先画整个圆，再挖掉左上方一个圆
    var d = st.dpr, s = Math.ceil(r * 2 + 6), key = r.toFixed(2) + '|' + d + '|' + C.hi.join();
    if (chLayer.key !== key) {   // 只有大小变了（进场回弹、换屏）才重画
      chLayer.key = key; chLayer.width = s * d; chLayer.height = s * d;
      var l = chLayer.getContext('2d'); l.setTransform(d, 0, 0, d, 0, 0);
      chDisc(l, s / 2, s / 2, r, C.hi, 1);
      l.globalCompositeOperation = 'destination-out';
      chDisc(l, s / 2 - r * 0.46, s / 2 - r * 0.16, r * 0.98, [0, 0, 0], 1);
    }
    ctx.globalAlpha = a; ctx.drawImage(chLayer, x - s / 2, y - s / 2, s, s); ctx.globalAlpha = 1;
  }
  function chLayout(st) {
    var W = st.W, H = st.H, mob = W < 760, gap = mob ? 11 : 14, step = 6, lines = [], y0, x, ys, len, top, R, near;
    if (mob) { st.cx = W * 0.6; st.cy = 165; st.r = Math.min(W * 0.17, 66); }   // 165 是 --art-h（330）的一半
    else { st.cx = W * 0.72; st.cy = H * 0.5; st.r = Math.min(H * 0.19, W * 0.1, 150); }
    R = st.r + gap * 1.6;
    top = st.kind === 'half' ? st.cy + 2 : -gap * 2;
    for (y0 = st.cy + gap * 0.5 - Math.ceil((st.cy - top) / gap) * gap; y0 < H + gap * 3; y0 += gap) {
      if (y0 < top) continue;
      ys = []; len = 0;
      for (x = 0; x <= W + step; x += step) {
        var y = flowY(st.cx, st.cy, R, y0, Math.min(x, W));
        if (st.kind === 'half' && y < top) y = top;
        if (ys.length) len += Math.hypot(step, y - ys[ys.length - 1]);
        ys.push(y);
      }
      near = Math.exp(-Math.pow((y0 - st.cy) / (st.r * 1.7), 2));
      lines.push({ ys: ys, len: len, near: near, ph: (Math.sin(y0 * 12.9898) * 43758.5453 % 1 + 1) % 1 });
    }
    st.lines = lines; st.step = step; st.from = mob ? 0 : W * 0.28;
  }
  function chDraw(ctx, st, now) {
    var C = st.col, W = st.W, H = st.H, k = st.calm ? 1 : 0.07;
    st.s = chLerp(st.s || 0, st.ptr.on ? 1 : 0, k);
    if (st.ptr.on) {   // 指针位置也缓一下，移动不跳
      st.fx = st.fx == null || st.calm ? st.ptr.x : chLerp(st.fx, st.ptr.x, 0.14);
      st.fy = st.fy == null || st.calm ? st.ptr.y : chLerp(st.fy, st.ptr.y, 0.14);
    }
    var s = st.s, px = st.fx, py = st.fy, t = (st.calm ? 0 : now) / 1000;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, chEase(chClamp(st.age / 1500, 0, 1)) * (W + 40), H); ctx.clip();   // 进场：从左往右铺开
    if (s > 0.001) {   // 指针靠近主体时光晕亮一点
      var up = s * Math.exp(-(Math.pow(px - st.cx, 2) + Math.pow(py - st.cy, 2)) / (2 * Math.pow(st.r * 2.2, 2)));
      if (up > 0.01) chGlow(ctx, st.cx, st.cy, st.r, C.tone, 0.2 * up, 3.6);
    }
    chBody(ctx, st, st.r * (0.85 + 0.15 * chSpring(st.age / 900)), chClamp(st.age / 500, 0, 1));
    var span = W - st.from, NS = 18;
    st.lines.forEach(function (L) {
      var col = chMix(C.ink3, C.tone, L.near * 0.85), a = 0.16 + 0.42 * L.near;
      var hi = chMix(C.ink, C.hi, 0.4 + 0.6 * L.near), a2 = 0.12 + 0.6 * L.near;
      var still = s <= 0.001, g = still && L.g, g2 = still && L.g2, j, x, f, bo, fade, yl, i;
      if (!L.path) {   // 线形只在尺寸变时重算（chLayout 换一批新线）
        L.path = new Path2D();
        for (i = 0; i < L.ys.length; i++) { x = Math.min(i * st.step, W); if (i) L.path.lineTo(x, L.ys[i]); else L.path.moveTo(x, L.ys[i]); }
      }
      if (!g) { g = ctx.createLinearGradient(st.from, 0, W, 0); g2 = ctx.createLinearGradient(st.from, 0, W, 0); }
      for (j = 0; j <= NS && !(still && L.g); j++) {   // 左边淡入；指针附近亮起来。指针不在时渐变不变，存下来复用
        f = j / NS; x = st.from + span * f; fade = chClamp((x - st.from) / (W * 0.2), 0, 1); bo = 0;
        if (s > 0.001) {
          yl = L.ys[chClamp(Math.round(x / st.step), 0, L.ys.length - 1)];
          bo = s * Math.exp(-Math.pow(x - px, 2) / (2 * 170 * 170)) * Math.exp(-Math.pow(yl - py, 2) / (2 * 64 * 64));
        }
        g.addColorStop(f, chCss(chMix(col, C.tone, bo * 0.8), fade * (a + 0.5 * bo)));
        g2.addColorStop(f, chCss(chMix(hi, C.hi, bo), fade * (a2 + 0.5 * bo)));
      }
      if (still) { L.g = g; L.g2 = g2; }
      ctx.lineWidth = 1; ctx.strokeStyle = g; ctx.setLineDash([]); ctx.stroke(L.path);
      // 沿线流动的光。偏移按一整段花纹的长度循环，回到起点时不会跳
      var dash = st.kind === 'moon' ? [L.len * 0.018, L.len * 0.16] : [L.len * 0.11, L.len * 0.89], P = dash[0] + dash[1];
      var v = st.kind === 'moon' ? 46 + 70 * L.near : (0.035 + 0.05 * L.near) * L.len;
      ctx.setLineDash(dash); ctx.lineDashOffset = -((L.ph * P + t * v) % P);
      ctx.lineWidth = 1.4; ctx.strokeStyle = g2; ctx.stroke(L.path);
    });
    ctx.setLineDash([]);
    if (st.kind === 'half') {   // 地平线
      var hg = ctx.createLinearGradient(st.from, 0, W, 0);
      hg.addColorStop(0, chCss(C.ink3, 0)); hg.addColorStop(0.3, chCss(C.ink3, 0.6)); hg.addColorStop(1, chCss(C.ink3, 0.6));
      ctx.strokeStyle = hg; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(st.from, st.cy + 0.5); ctx.lineTo(W, st.cy + 0.5); ctx.stroke();
    }
    ctx.restore();
  }
  function chapter(sec) {
    var art = sec.querySelector('.yc-ch__art'); if (!art) return;
    var cv = document.createElement('canvas'), ctx = cv.getContext('2d'); if (!ctx) return;
    art.appendChild(cv);
    var cs = getComputedStyle(sec);
    var st = {
      kind: { sun: 'sun', dusk: 'half', moon: 'moon' }[sec.dataset.tone] || 'sun',
      col: { tone: chRgb(cs.getPropertyValue('--tone')), hi: chRgb(cs.getPropertyValue('--tone-hi')), ink: chRgb(cs.getPropertyValue('--fd-ink')), ink3: chRgb(cs.getPropertyValue('--fd-ink-3')) },
      ptr: { x: -999, y: -999, on: false }, calm: calm.matches, age: 0
    };
    var started = 0, visible = false, entered = false, id = 0, touchT;
    function paint(now) {
      if (!st.W) return;
      st.age = st.calm ? 1e5 : entered ? now - started : 0;
      ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0); ctx.clearRect(0, 0, st.W, st.H);
      if (entered || st.calm) chDraw(ctx, st, now);
    }
    function loop(now) { id = 0; paint(now); if (visible && !st.calm) id = raf(loop); }
    function kick() { if (st.calm) paint(performance.now()); else if (!id) id = raf(loop); }
    function size() {
      var b = art.getBoundingClientRect(); st.dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (!b.width || !b.height) return;
      st.W = b.width; st.H = b.height; cv.width = Math.round(st.W * st.dpr); cv.height = Math.round(st.H * st.dpr);
      chLayout(st); paint(performance.now());
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          visible = e.isIntersecting;
          if (visible && !entered && e.intersectionRatio >= 0.2) { entered = true; started = performance.now(); }
          if (visible) kick();
        });
      }, { threshold: [0, 0.2] }).observe(sec);
    } else { entered = visible = true; }
    function at(e) { var b = art.getBoundingClientRect(); st.ptr.x = e.clientX - b.left; st.ptr.y = e.clientY - b.top; }
    sec.addEventListener('pointermove', function (e) { if (e.pointerType === 'touch') return; at(e); st.ptr.on = true; kick(); });
    sec.addEventListener('pointerleave', function (e) { if (e.pointerType === 'touch') return; st.ptr.on = false; kick(); });
    sec.addEventListener('pointerdown', function (e) {   // 手机：点一下画面亮一会儿
      if (e.pointerType !== 'touch' || e.target.closest('a, button')) return;
      at(e); st.ptr.on = true; kick(); clearTimeout(touchT); touchT = setTimeout(function () { st.ptr.on = false; kick(); }, 1800);
    });
    if (calm.addEventListener) calm.addEventListener('change', function () { st.calm = calm.matches; kick(); });
    if ('ResizeObserver' in window) new ResizeObserver(size).observe(art);
    size(); kick();
  }

  function step(fn) { try { fn(); return true; } catch (err) { if (window.console) console.error(err); return false; } }
  function boot() {
    // 先注册入场；注册不成功就不藏内容（页首的兜底只在脚本整个没跑起来时生效）
    if (!step(function () { rise(); riseEach(); })) document.documentElement.classList.remove('yc-js');
    window.YC = { reflect: reflect, rise: rise, count: count };
    step(function () { var nav = document.querySelector('[data-yc-island]'); if (nav) island(nav); });
    step(function () { var d = document.querySelector('[data-yc-dusk]'); if (d) { modes(d); dusk(d); } });
    step(count); step(zoomables);
    [].forEach.call(document.querySelectorAll('.yc-ch'), function (c) { step(function () { chapter(c); }); });
    step(function () { var st = document.querySelector('[data-yc-studio]'); if (st) studio(st); });
    step(function () { var dk = document.querySelector('[data-yc-desk]'); if (dk) desk(dk); });
    step(function () { var pr = document.querySelector('[data-yc-process]'); if (pr) process(pr); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { init(); });
  else init();
})();
