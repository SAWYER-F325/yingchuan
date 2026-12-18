/*
 * Fire Design 七状态火焰
 *
 * 一团火贯穿七个状态。切换状态时所有参数从当前值弹向新目标，不是换图标。
 * 普通脚本，挂在 window.FireFlame 上，不依赖框架，双击打开本地页面也能用。
 * 参数和动画数学逐字取自 playground/flame.html 第七版（用户认可的版本）。
 * 用法见 flame/README.md。
 */
(function (global) {
  'use strict';

  // ---------- 形状 ----------

  // 火身：一个起点 + 7 段三次贝塞尔，共 44 个数。
  var FN = [12.2,2,12.7,5.6,14.6,7.3,16.4,9.3,18,11.1,19.2,13,19.2,15.4,19.2,19.4,16,22,12,22,8,22,4.8,19.4,4.8,15.4,4.8,13,6,11.2,7.5,9.7,7.9,11.2,8.6,12.1,9.6,12.6,9.2,8.9,10.4,4.8,12.2,2];
  // 火芯：同样 44 个数。
  var CN = [12.1,12.2,12.4,14,13.4,14.9,14.3,15.9,15.1,16.8,15.6,17.7,15.6,18.6,15.6,20.4,14,21.4,12,21.4,10,21.4,8.4,20.4,8.4,18.6,8.4,17.2,9.4,16.2,10.2,15.5,10.4,16.2,10.7,16.6,11.2,16.9,11,15.2,11.3,13.6,12.1,12.2];
  // “等你”的菱形：和火身同样 44 个数，每个点都有对应点，所以能连续变形。
  var A = [[12,1.5],[17,6.5],[22.5,12],[12,22.5],[1.5,12],[5,8.5],[8.5,5],[12,1.5]], DN = [12,1.5];
  for (var i = 0; i < 7; i++) {
    var a = A[i], b = A[i + 1];
    DN.push(a[0] + (b[0] - a[0]) / 3, a[1] + (b[1] - a[1]) / 3, a[0] + 2 * (b[0] - a[0]) / 3, a[1] + 2 * (b[1] - a[1]) / 3, b[0], b[1]);
  }
  // 火身的静态路径，用于菱形中间镂空的小火苗。
  var F = 'M12.2 2C12.7 5.6 14.6 7.3 16.4 9.3C18 11.1 19.2 13 19.2 15.4C19.2 19.4 16 22 12 22C8 22 4.8 19.4 4.8 15.4C4.8 13 6 11.2 7.5 9.7C7.9 11.2 8.6 12.1 9.6 12.6C9.2 8.9 10.4 4.8 12.2 2Z';
  var CHECK = 'M8.2 15.6L11 18.4L16 12.9';

  // ---------- 颜色 ----------

  // run 运行（火身） wait 等你（菱形） emb 余烬（完成） ash 灰烬（中断） core 火芯 bg 曜石底
  var P = {
    dark:  {run: [152,162,253], wait: [255,74,63],   emb: [255,196,72],  ash: [154,154,148], core: [228,230,255], bg: [20,20,19]},
    light: {run: [90,97,216],   wait: [212,42,31],    emb: [184,116,16],  ash: [118,117,110], core: [223,225,255], bg: [250,249,245]}
  };

  // ---------- 七个状态 ----------

  // s 大小  amp 明灭幅度  freq 节奏（每秒周期）  skew 摆动角度  core 火芯
  // back 新火  dia 菱形  cut 菱形中的小火苗  check 对勾  fill 实心
  // stroke 虚线轮廓  lick 火尖舔动  wv 内外层交错摆动
  function st(k, name, desc, c, s, amp, freq, skew, core, back, dia, cut, check, fill, stroke, lick, wv) {
    return {k: k, name: name, desc: desc, c: c, s: s, amp: amp, freq: freq, skew: skew, core: core, back: back, dia: dia, cut: cut, check: check, fill: fill, stroke: stroke, lick: lick, wv: wv};
  }
  var S = [
    st('requesting', '点火', '火星亮起',                   'run',  .62, .07, 1.1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0),
    st('thinking',   '蓄火', '火苗长大',                   'run',  1,   .12, .67, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0),
    st('tool-use',   '添柴', '火芯升起，火身缓缓摆动',       'run',  1,   .06, .85, 3, 1, 0, 0, 0, 0, 1, 0, .3, 0),
    st('responding', '燃烧', '新火从火芯穿出，成为最外层',   'run',  1,   .03, .75, 0, 1, 1, 0, 0, 0, 1, 0, 0, 1),
    st('waiting',    '等你', '火苗收成菱形',               'wait', 1,   0,   .5,  0, 0, 0, 1, 1, 0, 1, 0, 0, 0),
    st('done',       '余烬', '收缩成余烬，写出对勾',         'emb',  1,   0,   .5,  0, 0, 0, 0, 0, 1, 1, 0, 0, 0),
    st('stopped',    '熄灭', '火苗缩小，轮廓散开',           'ash',  .8,  0,   .5,  0, 0, 0, 0, 0, 0, 0, 1, 0, 0)
  ];
  var BY = {};
  S.forEach(function (s) { BY[s.k] = s; });

  // 参与弹簧插值的参数，r g b 是火身颜色。
  // 颜色按 OKLCH（明度 L、彩度 C、色相 H）插值：蓝切到红时沿色相走，经过紫和玫红，不会穿过发灰发白的中间色。
  var K = ['s','amp','freq','skew','core','back','dia','cut','check','fill','stroke','lick','wv','L','C','H'];

  // ---------- 动效 ----------

  var SPRING = {
    size:       {w: 12,  z: .62},  // 大小：约 0.45 秒稳定，略有回弹
    backGrow:   {w: 7.5, z: 1},    // 新火生长：约 0.8 秒
    backShrink: {w: 10,  z: 1},    // 新火收回：约 0.5 秒，边退边淡出，菱形先撑开接住轮廓
    shape:      {w: 22,  z: .95},  // 变成菱形这类形状变化：约 0.2 秒，火和菱形之间的圆团一闪而过，比新火收回快，接住轮廓
    other:      {w: 11,  z: .85}   // 其他参数
  };
  var SQUASH = {k: 196, c: 14, kick: -6}; // 余烬的压扁回弹：初速度 -6，刚度 196，阻尼 14
  var CHECK_DELAY = 200;                 // 压扁后多久开始写对勾（毫秒）
  var STATIC_PHASE = 1.2;                // 静态绘制时取的相位
  var MAX_DT = 1 / 30;                   // 单帧最长步长（秒），切后台回来不会跳

  // ---------- 数学 ----------

  function clamp(x) { return Math.max(0, Math.min(1, x)); }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function rgb(c) { return 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ')'; }
  // sRGB（0-255）和 OKLCH 互转。
  function lin(v) { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }
  function gam(v) { v = v <= .0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - .055; return Math.max(0, Math.min(255, v * 255)); }
  function toLch(c) {
    var r = lin(c[0]), g = lin(c[1]), b = lin(c[2]);
    var l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b),
        m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b),
        q = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
    var L = .2104542553 * l + .7936177850 * m - .0040720468 * q,
        A = 1.9779984951 * l - 2.4285922050 * m + .4505937099 * q,
        B = .0259040371 * l + .7827717662 * m - .8086757660 * q;
    return [L, Math.sqrt(A * A + B * B), Math.atan2(B, A) * 180 / Math.PI];
  }
  function fromLch(L, C, H) {
    var h = H * Math.PI / 180, A = C * Math.cos(h), B = C * Math.sin(h);
    var l = Math.pow(L + .3963377774 * A + .2158037573 * B, 3),
        m = Math.pow(L - .1055613458 * A - .0638541728 * B, 3),
        q = Math.pow(L - .0894841775 * A - 1.2914855480 * B, 3);
    return [gam(4.0767416621 * l - 3.3077115913 * m + .2309699292 * q),
            gam(-1.2684380046 * l + 2.6097574011 * m - .3413193965 * q),
            gam(-.0041960863 * l - .7034186147 * m + 1.7076147010 * q)];
  }
  // cur: 当前值。色相取离当前最近的那一圈；灰色（彩度很低）不带色相，沿用另一端的色相，不会原地转圈。
  // _hs: 这次要转过的色相跨度，_h0: 出发时的色相。跨度大时（蓝到红、金到蓝）途中会经过紫、粉，绘制时用 hueDip 压低彩度。
  function target(s, o, mode, cur) {
    K.forEach(function (k) { if (k !== 'L' && k !== 'C' && k !== 'H') o[k] = s[k]; });
    var c = toLch(P[mode][s.c]); o.L = c[0]; o.C = c[1]; o.H = c[2]; o._hs = 0;
    if (cur && cur.H != null) {
      if (o.C < .03) o.H = cur.H;
      else if (cur.C < .03) cur.H = o.H;
      else o.H += 360 * Math.round((cur.H - o.H) / 360);
      var span = Math.abs(o.H - cur.H);
      if (span > 45) { o._hs = span; o._h0 = cur.H; }
    }
    return o;
  }
  // 换色途中色相落进紫粉段（OKLCH 275° 到 25°，跨过 0°）时，彩度压到 15%，近乎灰，像火先冷一下再在新颜色上烧起来。
  // 只压途中：离出发色和目标色 12° 以内不压，所以起步不会先变灰，停下来一定是调色板里的原色（深色的蓝在 278°，就在这一段边上）。
  // 红到金这类不经过这一段的换色照常走橙色。返回的是想要的系数，实际用的系数在 _tick 里平滑跟过去，中途改目标也不会一帧跳色。
  function hueDip(p, t) {
    if (!t || !t._hs) return 1;
    var h = ((p.H % 360) + 360) % 360; if (h < 30) h += 360;
    var k = clamp(Math.min(h - 275, 385 - h) / 10) * clamp(Math.min(Math.abs(p.H - t.H), Math.abs(p.H - t._h0)) / 12);
    return 1 - .85 * k * k * (3 - 2 * k);
  }
  // 越往上摆得越多的横向波动。
  function wave(p, phase, a) {
    if (a < .001) return p;
    var o = p.slice();
    for (var i = 0; i < o.length; i += 2) {
      var y = p[i + 1], k = Math.pow(Math.max(0, (22 - y) / 20), 1.3);
      o[i] += a * k * Math.sin(phase * 1.3 - y * .42);
      o[i + 1] -= a * .25 * k * (.5 + .5 * Math.sin(phase * .9));
    }
    return o;
  }
  function xf(p, sx, sy, ax, ay) {
    var o = p.slice();
    for (var i = 0; i < o.length; i += 2) { o[i] = ax + (p[i] - ax) * sx; o[i + 1] = ay + (p[i + 1] - ay) * sy; }
    return o;
  }
  function str(v) {
    var s = 'M' + v[0].toFixed(2) + ' ' + v[1].toFixed(2);
    for (var i = 2; i < 44; i += 6) s += 'C' + v.slice(i, i + 6).map(function (x) { return x.toFixed(2); }).join(' ');
    return s + 'Z';
  }
  // 火身：在火苗和菱形之间插值，再叠加火尖舔动（licked）和交错摆动（wave）。
  function body(t, l, phase, w) {
    var v = [], i;
    for (i = 0; i < 44; i++) v.push(FN[i] + (DN[i] - FN[i]) * t);
    if (l > .001) {
      var a = Math.sin(phase * .62) * l, b = Math.sin(phase * .62 + 1.2) * l, h = (.5 + .5 * Math.sin(phase * .9)) * l;
      v[0] += 1.7 * a; v[42] += 1.7 * a; v[1] -= 1.2 * h; v[43] -= 1.2 * h; v[2] += .9 * a; v[40] += .9 * a; v[3] -= .4 * h; v[41] -= .4 * h;
      v[36] += .5 * b; v[34] += .35 * b; v[38] += .35 * b; v[6] += .35 * b; v[4] += .3 * b; v[8] += .3 * b;
    }
    return wave(v, phase, .9 * w);
  }
  // 外层新火的颜色：深色模式 RGB 乘 0.61、0.61、0.745，浅色模式向白色混合 45%。
  function deep(c, mode) {
    if (mode === 'dark') return [c[0] * .61, c[1] * .61, c[2] * .745];
    return [c[0] + (255 - c[0]) * .45, c[1] + (255 - c[1]) * .45, c[2] + (255 - c[2]) * .45];
  }

  // ---------- 绘制 ----------

  // 表面质感：同一条火身路径上叠几层，不改形状和动画。
  // body 火身不透明度，inner 火芯透出的光，gloss 左上高光，shade 底部压暗，rim 边缘亮线，bloom 外发光（相对尺寸）。
  var FINISH = {
    flat:  null,
    glow:  {body: 1,   inner: .7,  gloss: .22, shade: .12, rim: 0,   bloom: .16},
    gloss: {body: 1,   inner: .5,  gloss: .8,  shade: .32, rim: .55, bloom: .1},
    glass: {body: .74, inner: .75, gloss: .95, shade: .18, rim: .9,  bloom: .07}
  };
  var uidN = 0;

  function finishDefs(id) {
    return '<defs>' +
      '<radialGradient id="fg' + id + '" cx=".36" cy=".3" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset=".45" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="fs' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></linearGradient>' +
      '<radialGradient id="fi' + id + '" cx=".5" cy=".86" r=".62"><stop data-ic offset="0" stop-opacity=".95"/><stop data-ic offset="1" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="fr' + id + '" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".5" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#fff" stop-opacity=".35"/></linearGradient>' +
      '</defs>';
  }

  function markup(z, fin) {
    var id = fin ? ++uidN : 0;
    var layers = fin
      ? '<path data-i fill="url(#fi' + id + ')"/><path data-s fill="url(#fs' + id + ')"/><path data-g fill="url(#fg' + id + ')"/>' +
        '<path data-e style="fill:none" stroke="url(#fr' + id + ')" stroke-width=".45"/>'
      : '';
    return '<svg viewBox="0 0 24 24" width="' + z + '" height="' + z + '" style="overflow:visible" aria-hidden="true">' +
      (fin ? finishDefs(id) : '') +
      '<g data-f>' +
        '<path data-h/>' +
        '<path data-a/>' + layers +
        '<path data-b style="fill:none" stroke-width="1.4" stroke-dasharray="2 2.2" stroke-linecap="round"/>' +
        '<path data-r fill-rule="evenodd"/>' +
        '<g data-c><path data-p/></g>' +
        '<path data-k d="' + CHECK + '" pathLength="1" style="fill:none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1"/>' +
        '<g data-u><path data-v d="' + F + '"/></g>' +
      '</g></svg>';
  }
  function view(el, z, finish) {
    var fin = FINISH[finish] || null;
    el.innerHTML = markup(z, fin);
    var q = function (s) { return el.querySelector(s); };
    return {el: el, z: z, fin: fin, svg: el.firstChild, f: q('[data-f]'), h: q('[data-h]'), a: q('[data-a]'), b: q('[data-b]'), rg: q('[data-r]'), c: q('[data-c]'), p: q('[data-p]'), k: q('[data-k]'), u: q('[data-u]'), v: q('[data-v]'),
      i: q('[data-i]'), s: q('[data-s]'), g: q('[data-g]'), e: q('[data-e]'), ic: el.querySelectorAll('[data-ic]')};
  }
  // 不随状态变化的颜色：火芯，以及对勾和菱形镂空用的底色。
  function paintFixed(r, mode, surface) {
    var bg = surface || rgb(P[mode].bg);
    r.p.style.fill = rgb(P[mode].core);
    r.k.style.stroke = bg;
    r.v.style.fill = bg;
    r.icC = null;
  }
  // grow: 新火正在长出（只有这时才画那圈亮环；收回时不画，免得残留一圈白光）。
  // t: 目标值。离开余烬、等你时，对勾和菱形里的小火苗用淡出退场，不倒着收回，免得深色的线压在新火上像个缺口。
  function draw(r, p, phase, q, mode, grow, t, dip) {
    var B = Math.sin(phase) * p.amp,
        kw = (Math.sin(phase * .5) * .7 + Math.sin(phase * .83 + 1) * .3) * p.skew,
        bk = clamp(p.back),
        // 新火收回时，火身的放大集中在前段完成，和菱形、对勾一起到位，不会成形后还慢慢往外挪。
        base = p.s * (1 - .12 * (grow ? bk : bk * bk * bk)),
        sy = base * (1 + B) * (1 + q),
        sx = base * (1 - B * .4) * (1 - q * .6),
        w = Math.min(Math.max(0, p.wv), bk);
    r.f.setAttribute('transform', 'translate(12 22) scale(' + sx.toFixed(3) + ' ' + sy.toFixed(3) + ') skewX(' + kw.toFixed(2) + ') translate(-12 -22)');

    var v = body(clamp(p.dia), Math.max(0, p.lick), phase, w), d = str(v), c0 = fromLch(Math.max(0, p.L), Math.max(0, p.C) * (dip == null ? 1 : dip), p.H), col = rgb(c0);
    r.a.setAttribute('d', d); r.b.setAttribute('d', d);
    r.a.style.fill = col; r.a.style.opacity = clamp(p.fill) * (r.fin ? r.fin.body : 1);
    r.b.style.stroke = col; r.b.style.opacity = clamp(p.stroke);

    if (r.fin) {
      var fo = clamp(p.fill), fn = r.fin;
      r.i.setAttribute('d', d); r.i.style.opacity = (fo * fn.inner).toFixed(3);
      r.s.setAttribute('d', d); r.s.style.opacity = (fo * fn.shade).toFixed(3);
      r.g.setAttribute('d', d); r.g.style.opacity = (fo * fn.gloss).toFixed(3);
      r.e.setAttribute('d', d); r.e.style.opacity = (fo * fn.rim).toFixed(3);
      // 火身里透出来的光跟着火的颜色走：蓝火透冷白，等你透橙白，余烬透暖白，不再统一用偏蓝的火芯色，免得暖色发灰偏色。
      var glowC = rgb(mix(c0, [255, 255, 255], .55));
      if (r.icC !== glowC) { r.icC = glowC; for (var ii = 0; ii < r.ic.length; ii++) r.ic[ii].setAttribute('stop-color', glowC); }
      var bl = fn.bloom * r.z * (.5 + .5 * fo);
      r.svg.style.filter = bl > .3 ? 'drop-shadow(0 0 ' + bl.toFixed(1) + 'px rgba(' + Math.round(c0[0]) + ',' + Math.round(c0[1]) + ',' + Math.round(c0[2]) + ',.55))' : '';
    }

    // 新火：镜像的火身从火芯处长出，穿过原火苗成为最外层；生长途中是一圈亮环。
    if (bk > .003) {
      var m = wave(FN, phase + 2.4, 1.3 * w).slice();
      for (var i = 0; i < m.length; i += 2) m[i] = 24 - m[i];
      var nx = .46 + .6 * bk, ny = .46 + .71 * bk, N = xf(m, nx, ny, 12, 22),
          hr = .55 + .3 * bk, H = xf(N, hr, hr, 12, 22 - 10 * ny),
          dk = deep(c0, mode), sm = Math.min(1, bk / .75);
      sm = sm * sm * (3 - 2 * sm);
      var nd = str(N);
      // 收回时外层新火边退边淡出，不在菱形、对勾后面拖一团暗影。
      // 变菱形时外层跟着菱形成形一起淡出（轮廓先由外层撑着，不会先矮一截）；变余烬这类没有菱形的，按收回进度淡出。
      var ho = grow ? 1 : p.dia > .02 ? clamp(1 - p.dia * 1.15) : Math.pow(clamp((bk - .2) / .8), 1.6);
      r.h.setAttribute('d', nd); r.h.style.fill = rgb(dk); r.h.style.opacity = ho.toFixed(3);
      var op = bk < .55 ? 1 : Math.max(0, 1 - (bk - .55) / .3);
      r.rg.setAttribute('d', nd + str(H)); r.rg.style.fill = rgb(mix(P[mode].core, dk, sm));
      r.rg.style.opacity = grow ? (op * Math.min(1, bk * 6)).toFixed(3) : 0;
    } else {
      r.h.style.opacity = 0; r.rg.style.opacity = 0;
    }

    r.p.setAttribute('d', str(wave(CN, phase + .6, .7 * w)));
    var c = Math.max(0, p.core), cb = c * (1 + .08 * Math.sin(phase * .7) * clamp(c));
    r.c.setAttribute('transform', 'translate(12 21.4) scale(' + cb.toFixed(3) + ') translate(-12 -21.4)');
    r.c.style.opacity = Math.min(1, c * 2.5);

    var u = Math.max(0, p.cut);
    r.u.setAttribute('transform', 'translate(12 12.3) scale(' + (u * .46).toFixed(3) + ') translate(-12 -12)');
    var cutOut = t && t.cut < p.cut;
    r.u.style.opacity = cutOut ? Math.pow(clamp(u * 1.4), 2).toFixed(3) : Math.min(1, u * 3);

    var chkOut = t && t.check < .5 && p.check > .01;
    r.k.style.strokeDashoffset = chkOut ? 0 : (1 - clamp(p.check)).toFixed(3);
    r.k.style.opacity = chkOut ? Math.pow(clamp(p.check), 2).toFixed(3) : p.check > .01 ? 1 : 0;
  }

  // ---------- 共用的动画循环 ----------

  var all = [], live = [], raf = 0, last = 0;
  var mqReduce = global.matchMedia ? global.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function reduced() { return !!(mqReduce && mqReduce.matches); }
  // 没指定 mode 时用深色：Fire Design 默认深色，不跟随系统（2026-11-22）
  function systemMode() { return 'dark'; }

  function tick(now) {
    var dt = Math.max(0, Math.min((now - last) / 1000, MAX_DT)), red = reduced();
    last = now;
    for (var i = 0; i < live.length; i++) live[i]._tick(dt, red);
    raf = live.length ? global.requestAnimationFrame(tick) : 0;
  }
  function startLoop() {
    if (raf) return;
    last = global.performance.now();
    raf = global.requestAnimationFrame(tick);
  }

  // ---------- 实例 ----------

  function find(k) {
    var s = BY[k];
    if (!s) throw new Error('FireFlame: 没有这个状态 ' + k + '，可用的有 ' + S.map(function (x) { return x.k; }).join('、'));
    return s;
  }

  function Flame(el, o) {
    o = o || {};
    this.mode = o.mode === 'light' || o.mode === 'dark' ? o.mode : systemMode();
    this.speed = o.speed > 0 ? o.speed : 1;
    this.surface = o.surface || null;
    this.finish = FINISH[o.finish] ? o.finish : 'flat';
    this.animated = !o.static;
    this.state = find(o.state || 'thinking').k;
    this.cur = {}; this.vel = {}; this.tgt = {};
    this.ph = 0; this.sq = 0; this.sqV = 0; this._chk = null; this.dip = 1;
    this.views = [];
    target(BY[this.state], this.tgt, this.mode);
    var self = this;
    K.forEach(function (k) { self.cur[k] = self.tgt[k]; self.vel[k] = 0; });
    this.mirror(el, o.size || 24);
    all.push(this);
    if (this.animated) { live.push(this); startLoop(); }
  }

  Flame.prototype = {
    // 建图。会动的火单独放一层：它每帧都在变，带着一圈发光；不单独放，每帧都会连累它周围的页面一起重画，整页滚动掉帧。
    _view: function (el, size) {
      var r = view(el, size, this.finish);
      if (this.animated && !reduced()) r.svg.style.willChange = 'transform';
      return r;
    },

    // 在另一个元素里同步显示同一团火，比如大图旁边的实际大小。
    mirror: function (el, size) {
      var r = this._view(el, size || 24);
      paintFixed(r, this.mode, this.surface);
      this.views.push(r);
      this._drawOne(r);
      return this;
    },

    // 切换状态：所有参数从当前值弹向新状态。切到 done 时先压扁回弹，再写对勾。
    set: function (k) {
      var s = find(k), self = this;
      this.state = s.k;
      target(s, this.tgt, this.mode, this.cur);
      if (this._chk) { global.clearTimeout(this._chk); this._chk = null; }
      if (!this.animated) { this._snap(); return this; }
      if (s.k === 'done') {
        this.tgt.check = 0;
        // 从菱形（等你）过来时压扁得轻一些：菱形被压扁像被拍了一下，不像火在收拢。
        this.sqV = SQUASH.kick * (1 - .75 * clamp(this.cur.dia));
        this._chk = global.setTimeout(function () { self._chk = null; if (self.state === 'done') self.tgt.check = 1; }, CHECK_DELAY / this.speed);
      }
      return this;
    },

    // 切换深浅色，颜色同样连续过渡。
    setMode: function (mode) {
      if (mode !== 'light' && mode !== 'dark') return this;
      this.mode = mode;
      var self = this;
      this.views.forEach(function (r) { paintFixed(r, mode, self.surface); });
      target(BY[this.state], this.tgt, mode, this.cur);
      if (this.state === 'done' && this.cur.check > .5) this.tgt.check = 1;
      if (!this.animated) this._snap();
      return this;
    },

    // 表面质感：flat（默认）、glow、gloss、glass。重建图形，状态和动画进度不变。
    setFinish: function (finish) {
      this.finish = FINISH[finish] ? finish : 'flat';
      var self = this;
      this.views = this.views.map(function (r) {
        var n = self._view(r.el, r.z);
        paintFixed(n, self.mode, self.surface);
        self._drawOne(n);
        return n;
      });
      return this;
    },

    // 动画速度倍数，慢放用 0.25。
    setSpeed: function (x) { if (x > 0) this.speed = x; return this; },

    // 对勾和菱形镂空用的底色，传 null 回到调色板的曜石底。
    setSurface: function (color) {
      this.surface = color || null;
      var self = this;
      this.views.forEach(function (r) { paintFixed(r, self.mode, self.surface); });
      return this;
    },

    destroy: function () {
      if (this._chk) { global.clearTimeout(this._chk); this._chk = null; }
      var self = this;
      live = live.filter(function (x) { return x !== self; });
      all = all.filter(function (x) { return x !== self; });
      if (!live.length && raf) { global.cancelAnimationFrame(raf); raf = 0; }
      this.views.forEach(function (r) { if (r.svg && r.svg.parentNode === r.el) r.el.removeChild(r.svg); });
      this.views = [];
    },

    _snap: function () {
      var self = this;
      K.forEach(function (k) { self.cur[k] = self.tgt[k]; self.vel[k] = 0; });
      this.dip = 1;
      this.views.forEach(function (r) { self._drawOne(r); });
    },
    _drawOne: function (r) {
      if (this.animated) draw(r, this.cur, this.ph, this.sq, this.mode, this.tgt.back > this.cur.back, this.tgt, this.dip);
      else draw(r, this.cur, STATIC_PHASE, 0, this.mode, true, null);
    },
    _tick: function (raw, red) {
      var dt = raw * this.speed, cur = this.cur, vel = this.vel, tgt = this.tgt;
      K.forEach(function (k) {
        if (red) { cur[k] = tgt[k]; return; }
        var sp = k === 's' ? SPRING.size : (k === 'dia' || k === 'cut') ? SPRING.shape : SPRING.other;
        if (k === 'check' && tgt.check < cur.check) sp = SPRING.shape;  // 对勾退场快
        if (k === 'back') sp = tgt.back > cur.back ? SPRING.backGrow : SPRING.backShrink;
        vel[k] += (sp.w * sp.w * (tgt[k] - cur[k]) - 2 * sp.z * sp.w * vel[k]) * dt;
        cur[k] += vel[k] * dt;
      });
      this.sqV += (-SQUASH.k * this.sq - SQUASH.c * this.sqV) * dt;
      this.sq += this.sqV * dt;
      if (red) this.sq = 0;
      this.ph += red ? 0 : cur.freq * Math.PI * 2 * dt;
      var grow = tgt.back > cur.back, want = hueDip(cur, tgt);
      this.dip = red ? want : this.dip + (want - this.dip) * (1 - Math.exp(-dt * 20));
      for (var i = 0; i < this.views.length; i++) draw(this.views[i], cur, this.ph, this.sq, this.mode, grow, tgt, this.dip);
    }
  };

  // ---------- 对外接口 ----------

  global.FireFlame = {
    // 改调色板里的颜色，比如方向稿里并排比较几套状态色：palette('dark', {wait: [255,118,80]})。
    // 已经挂载的火会弹向新颜色。不传 colors 时返回当前调色板的副本。
    palette: function (mode, colors) {
      if (!P[mode]) return null;
      if (!colors) return JSON.parse(JSON.stringify(P[mode]));
      Object.keys(colors).forEach(function (k) { if (P[mode][k] && colors[k] && colors[k].length === 3) P[mode][k] = colors[k].slice(); });
      all.forEach(function (f) {
        if (f.mode !== mode) return;
        f.views.forEach(function (r) { paintFixed(r, mode, f.surface); });
        target(BY[f.state], f.tgt, mode, f.cur);
        if (!f.animated) f._snap();
      });
      return this;
    },
    // 挂载一团会动的火。o: {size, state, mode, speed, surface, static}
    mount: function (el, o) { return new Flame(el, o); },
    // 静态绘制某个状态（给状态按钮、图例用），不进动画循环。
    paint: function (el, state, o) {
      o = o || {};
      return new Flame(el, {size: o.size, state: state, mode: o.mode, surface: o.surface, finish: o.finish, static: true});
    },
    FINISHES: Object.keys(FINISH),
    // 一次切换页面上所有火焰的深浅色。
    setMode: function (mode) { all.slice().forEach(function (f) { f.setMode(mode); }); },
    // 调色板里某个颜色，返回 'rgb(r,g,b)'。name: run wait emb ash core bg
    color: function (name, mode) { return rgb(P[mode === 'light' ? 'light' : 'dark'][name]); },
    state: find,
    reducedMotion: reduced,
    STATES: S,
    PALETTE: P,
    SPRING: SPRING,
    SQUASH: SQUASH,
    CHECK_DELAY: CHECK_DELAY,
    PATHS: {flame: FN, core: CN, diamond: DN, flameD: F, check: CHECK}
  };
})(window);
