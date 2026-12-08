// pc-web/js/qrcode.js
// 零依赖二维码生成器（ISO/IEC 18004，字节模式，纠错等级 M，版本 1~10，最多 213 字节 UTF-8）
// + 「销售邀请海报」Canvas 绘制（票券样式：蓝色圆角描边 + 缺口虚线 + 二维码 + 防拦截提示）
// 浏览器：window.SimpleQRCode；Node：require('./qrcode')
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SimpleQRCode = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // 纠错等级 M：每块纠错码字数 + 分组 [块数, 每块数据码字数]
  var EC_M = {
    1: { ec: 10, groups: [[1, 16]] },
    2: { ec: 16, groups: [[1, 28]] },
    3: { ec: 26, groups: [[1, 44]] },
    4: { ec: 18, groups: [[2, 32]] },
    5: { ec: 24, groups: [[2, 43]] },
    6: { ec: 16, groups: [[4, 27]] },
    7: { ec: 18, groups: [[4, 31]] },
    8: { ec: 22, groups: [[2, 38], [2, 39]] },
    9: { ec: 22, groups: [[3, 36], [2, 37]] },
    10: { ec: 26, groups: [[4, 43], [1, 44]] }
  };

  var ALIGN_POS = {
    1: [],
    2: [6, 18],
    3: [6, 22],
    4: [6, 26],
    5: [6, 30],
    6: [6, 34],
    7: [6, 22, 38],
    8: [6, 24, 42],
    9: [6, 26, 46],
    10: [6, 28, 50]
  };

  var MAX_VERSION = 10;

  function totalDataCodewords(info) {
    var n = 0;
    info.groups.forEach(function (g) { n += g[0] * g[1]; });
    return n;
  }

  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return Array.prototype.slice.call(new TextEncoder().encode(str));
    }
    var s = unescape(encodeURIComponent(str));
    var out = [];
    for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
    return out;
  }

  // ---------- GF(256) / Reed-Solomon ----------
  function gfMultiply(x, y) {
    var z = 0;
    for (var i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11d);
      z ^= ((y >>> i) & 1) * x;
    }
    return z;
  }

  function rsDivisor(degree) {
    var result = [];
    for (var i = 0; i < degree - 1; i++) result.push(0);
    result.push(1);
    var rootV = 1;
    for (var r = 0; r < degree; r++) {
      for (var j = 0; j < result.length; j++) {
        result[j] = gfMultiply(result[j], rootV);
        if (j + 1 < result.length) result[j] ^= result[j + 1];
      }
      rootV = gfMultiply(rootV, 0x02);
    }
    return result;
  }

  function rsRemainder(data, divisor) {
    var result = divisor.map(function () { return 0; });
    data.forEach(function (b) {
      var factor = b ^ result.shift();
      result.push(0);
      divisor.forEach(function (coef, i) {
        result[i] ^= gfMultiply(coef, factor);
      });
    });
    return result;
  }

  // ---------- 数据编码 ----------
  function buildDataCodewords(bytes, version) {
    var info = EC_M[version];
    var dataCw = totalDataCodewords(info);
    var bits = [];
    function put(val, len) {
      for (var i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    }
    put(0x4, 4); // 字节模式
    put(bytes.length, version <= 9 ? 8 : 16);
    bytes.forEach(function (b) { put(b, 8); });
    var cap = dataCw * 8;
    put(0, Math.min(4, cap - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);
    var out = [];
    for (var i = 0; i < bits.length; i += 8) {
      var v = 0;
      for (var k = 0; k < 8; k++) v = (v << 1) | bits[i + k];
      out.push(v);
    }
    var pad = 0xec;
    while (out.length < dataCw) {
      out.push(pad);
      pad = pad === 0xec ? 0x11 : 0xec;
    }
    return out;
  }

  function addEccAndInterleave(data, version) {
    var info = EC_M[version];
    var divisor = rsDivisor(info.ec);
    var blocks = [];
    var pos = 0;
    info.groups.forEach(function (g) {
      for (var c = 0; c < g[0]; c++) {
        var d = data.slice(pos, pos + g[1]);
        pos += g[1];
        blocks.push({ data: d, ec: rsRemainder(d, divisor) });
      }
    });
    var result = [];
    var maxLen = 0;
    blocks.forEach(function (b) { maxLen = Math.max(maxLen, b.data.length); });
    for (var i = 0; i < maxLen; i++) {
      blocks.forEach(function (b) { if (i < b.data.length) result.push(b.data[i]); });
    }
    for (var e = 0; e < info.ec; e++) {
      blocks.forEach(function (b) { result.push(b.ec[e]); });
    }
    return result;
  }

  // ---------- 矩阵绘制 ----------
  function getBit(x, i) {
    return ((x >>> i) & 1) !== 0;
  }

  function createMatrix(version) {
    var size = 17 + 4 * version;
    var modules = [];
    var isFunction = [];
    for (var y = 0; y < size; y++) {
      var row = [];
      var frow = [];
      for (var x = 0; x < size; x++) { row.push(false); frow.push(false); }
      modules.push(row);
      isFunction.push(frow);
    }

    function setFn(x, y, dark) {
      modules[y][x] = dark;
      isFunction[y][x] = true;
    }

    function drawFinder(cx, cy) {
      for (var dy = -4; dy <= 4; dy++) {
        for (var dx = -4; dx <= 4; dx++) {
          var dist = Math.max(Math.abs(dx), Math.abs(dy));
          var xx = cx + dx;
          var yy = cy + dy;
          if (xx >= 0 && xx < size && yy >= 0 && yy < size) {
            setFn(xx, yy, dist !== 2 && dist !== 4);
          }
        }
      }
    }

    function drawAlignment(cx, cy) {
      for (var dy = -2; dy <= 2; dy++) {
        for (var dx = -2; dx <= 2; dx++) {
          setFn(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }

    function drawFormatBits(mask) {
      var data = (0 << 3) | mask; // 纠错等级 M 的格式位为 00
      var rem = data;
      for (var i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      var bits = ((data << 10) | rem) ^ 0x5412;
      for (var a = 0; a <= 5; a++) setFn(8, a, getBit(bits, a));
      setFn(8, 7, getBit(bits, 6));
      setFn(8, 8, getBit(bits, 7));
      setFn(7, 8, getBit(bits, 8));
      for (var b = 9; b < 15; b++) setFn(14 - b, 8, getBit(bits, b));
      for (var c = 0; c < 8; c++) setFn(size - 1 - c, 8, getBit(bits, c));
      for (var d = 8; d < 15; d++) setFn(8, size - 15 + d, getBit(bits, d));
      setFn(8, size - 8, true); // 固定暗模块
    }

    function drawVersion() {
      if (version < 7) return;
      var rem = version;
      for (var i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      var bits = (version << 12) | rem;
      for (var k = 0; k < 18; k++) {
        var color = getBit(bits, k);
        var a = size - 11 + (k % 3);
        var b = Math.floor(k / 3);
        setFn(a, b, color);
        setFn(b, a, color);
      }
    }

    // 定位 / 校正 / 定时图案
    for (var t = 0; t < size; t++) {
      setFn(6, t, t % 2 === 0);
      setFn(t, 6, t % 2 === 0);
    }
    drawFinder(3, 3);
    drawFinder(size - 4, 3);
    drawFinder(3, size - 4);
    var align = ALIGN_POS[version];
    var n = align.length;
    for (var i = 0; i < n; i++) {
      for (var j = 0; j < n; j++) {
        if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) continue;
        drawAlignment(align[i], align[j]);
      }
    }
    drawFormatBits(0);
    drawVersion();

    return {
      size: size,
      modules: modules,
      isFunction: isFunction,
      drawFormatBits: drawFormatBits
    };
  }

  function drawCodewords(m, codewords) {
    var size = m.size;
    var i = 0;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) {
        for (var j = 0; j < 2; j++) {
          var x = right - j;
          var upward = ((right + 1) & 2) === 0;
          var y = upward ? size - 1 - vert : vert;
          if (!m.isFunction[y][x] && i < codewords.length * 8) {
            m.modules[y][x] = getBit(codewords[i >>> 3], 7 - (i & 7));
            i++;
          }
        }
      }
    }
  }

  function applyMask(m, mask) {
    var size = m.size;
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        var invert;
        switch (mask) {
          case 0: invert = (x + y) % 2 === 0; break;
          case 1: invert = y % 2 === 0; break;
          case 2: invert = x % 3 === 0; break;
          case 3: invert = (x + y) % 3 === 0; break;
          case 4: invert = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
          case 5: invert = ((x * y) % 2) + ((x * y) % 3) === 0; break;
          case 6: invert = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0; break;
          default: invert = ((((x + y) % 2) + ((x * y) % 3)) % 2) === 0; break;
        }
        if (!m.isFunction[y][x] && invert) m.modules[y][x] = !m.modules[y][x];
      }
    }
  }

  var PATTERN_A = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
  var PATTERN_B = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];

  function matchAt(line, start, pattern) {
    for (var i = 0; i < pattern.length; i++) {
      if (line[start + i] !== pattern[i]) return false;
    }
    return true;
  }

  function penaltyScore(m) {
    var size = m.size;
    var modules = m.modules;
    var result = 0;

    for (var pass = 0; pass < 2; pass++) {
      for (var a = 0; a < size; a++) {
        var line = [];
        for (var b = 0; b < size; b++) {
          line.push((pass === 0 ? modules[a][b] : modules[b][a]) ? 1 : 0);
        }
        var run = 1;
        for (var i = 1; i < size; i++) {
          if (line[i] === line[i - 1]) {
            run++;
          } else {
            if (run >= 5) result += 3 + (run - 5);
            run = 1;
          }
        }
        if (run >= 5) result += 3 + (run - 5);
        for (var s = 0; s + 11 <= size; s++) {
          if (matchAt(line, s, PATTERN_A) || matchAt(line, s, PATTERN_B)) result += 40;
        }
      }
    }

    for (var y = 0; y < size - 1; y++) {
      for (var x = 0; x < size - 1; x++) {
        var c = modules[y][x];
        if (c === modules[y][x + 1] && c === modules[y + 1][x] && c === modules[y + 1][x + 1]) result += 3;
      }
    }

    var dark = 0;
    for (var yy = 0; yy < size; yy++) {
      for (var xx = 0; xx < size; xx++) if (modules[yy][xx]) dark++;
    }
    var total = size * size;
    var k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
    result += Math.max(0, k) * 10;
    return result;
  }

  // ---------- 对外：编码 ----------
  function encode(text) {
    var bytes = utf8Bytes(String(text));
    var version = 0;
    for (var v = 1; v <= MAX_VERSION; v++) {
      var cc = v <= 9 ? 8 : 16;
      if (4 + cc + 8 * bytes.length <= totalDataCodewords(EC_M[v]) * 8) {
        version = v;
        break;
      }
    }
    if (!version) {
      throw new Error('二维码内容过长（最多约 213 字节），请缩短链接');
    }

    var data = buildDataCodewords(bytes, version);
    var all = addEccAndInterleave(data, version);
    var m = createMatrix(version);
    drawCodewords(m, all);

    var bestMask = 0;
    var bestScore = Infinity;
    for (var mask = 0; mask < 8; mask++) {
      applyMask(m, mask);
      m.drawFormatBits(mask);
      var score = penaltyScore(m);
      if (score < bestScore) {
        bestScore = score;
        bestMask = mask;
      }
      applyMask(m, mask); // 还原
    }
    applyMask(m, bestMask);
    m.drawFormatBits(bestMask);

    var freeModules = 0;
    for (var y = 0; y < m.size; y++) {
      for (var x = 0; x < m.size; x++) if (!m.isFunction[y][x]) freeModules++;
    }

    return {
      version: version,
      size: m.size,
      mask: bestMask,
      modules: m.modules,
      dataModules: freeModules,
      codewordCount: all.length
    };
  }

  // ---------- Canvas 绘制 ----------
  function drawMatrixDevice(ctx, qr, x, y, cell, dark) {
    ctx.fillStyle = dark || '#000000';
    for (var r = 0; r < qr.size; r++) {
      for (var c = 0; c < qr.size; c++) {
        if (qr.modules[r][c]) ctx.fillRect(x + c * cell, y + r * cell, cell, cell);
      }
    }
  }

  function drawToCanvas(canvas, text, opts) {
    opts = opts || {};
    var qr = encode(text);
    var margin = opts.margin === undefined ? 4 : opts.margin;
    var target = opts.size || 280;
    var cell = Math.max(2, Math.floor(target / (qr.size + margin * 2)));
    var px = cell * (qr.size + margin * 2);
    canvas.width = px;
    canvas.height = px;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = opts.light || '#ffffff';
    ctx.fillRect(0, 0, px, px);
    drawMatrixDevice(ctx, qr, margin * cell, margin * cell, cell, opts.dark || '#000000');
    return qr;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  function fitFont(ctx, text, maxWidth, startSize, weight, family) {
    var size = startSize;
    while (size > 10) {
      ctx.font = weight + ' ' + size + 'px ' + family;
      if (ctx.measureText(text).width <= maxWidth) break;
      size -= 1;
    }
    return size;
  }

  // 票券式「邀请入驻」海报：品牌标识 + 邀请语 + 虚线 + 二维码 + 防拦截提示
  function renderInvitePoster(canvas, opts) {
    opts = opts || {};
    var scale = opts.scale || 2;
    var W = 420;
    var H = 480;
    var FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
    var BLUE = '#7b97dc';
    var brandTitle = opts.brandTitle || '臻言咨询';
    var productTitle = opts.productTitle || 'CEO驾驶舱';
    var inviteUrl = opts.inviteUrl || '';

    var qr = encode(inviteUrl);

    canvas.width = W * scale;
    canvas.height = H * scale;
    var ctx = canvas.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    // 外层背景
    ctx.fillStyle = '#eceef2';
    ctx.fillRect(0, 0, W, H);

    // 蓝色描边卡片 + 白色内卡
    roundRectPath(ctx, 10, 10, W - 20, H - 20, 16);
    ctx.fillStyle = BLUE;
    ctx.fill();
    roundRectPath(ctx, 16, 16, W - 32, H - 32, 12);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // 左右缺口 + 虚线
    var dashY = 112;
    ctx.fillStyle = BLUE;
    ctx.beginPath(); ctx.arc(16, dashY, 8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(W - 16, dashY, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d5d9e0';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(30, dashY); ctx.lineTo(W - 30, dashY); ctx.stroke();
    ctx.setLineDash([]);

    // 品牌徽标（蓝底金环 + 白色 V + 星）
    var cx = 66;
    var cy = 64;
    ctx.fillStyle = '#1f4e9e';
    ctx.beginPath(); ctx.arc(cx, cy, 26, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d9b45a';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, 22, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx - 13, cy - 11); ctx.lineTo(cx - 5, cy - 11); ctx.lineTo(cx, cy + 6);
    ctx.lineTo(cx + 5, cy - 11); ctx.lineTo(cx + 13, cy - 11); ctx.lineTo(cx + 4, cy + 14);
    ctx.lineTo(cx - 4, cy + 14); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d9b45a';
    ctx.beginPath();
    for (var s = 0; s < 10; s++) {
      var rad = s % 2 === 0 ? 5 : 2.2;
      var ang = -Math.PI / 2 + (s * Math.PI) / 5;
      var px = cx + Math.cos(ang) * rad;
      var py = cy - 15 + Math.sin(ang) * rad;
      if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();

    // 标题与邀请语
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#2b2f36';
    fitFont(ctx, brandTitle, 250, 16, '700', FONT);
    ctx.fillText(brandTitle, 104, 58);
    ctx.fillStyle = '#8b919c';
    var sub = opts.subtitleText || ('邀请您加入【' + productTitle + '】');
    fitFont(ctx, sub, 250, 14, '400', FONT);
    ctx.fillText(sub, 104, 82);

    // 二维码（按设备像素取整，保证清晰可扫）
    var qrBox = 224;
    var cell = Math.max(2, Math.floor((qrBox * scale) / qr.size));
    var qrPx = cell * qr.size;
    var qrX = Math.round((W * scale - qrPx) / 2);
    var qrY = Math.round(142 * scale);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(qrX - cell * 2, qrY - cell * 2, qrPx + cell * 4, qrPx + cell * 4);
    drawMatrixDevice(ctx, qr, qrX, qrY, cell, '#000000');
    ctx.restore();

    // 防拦截提示
    var tipY = 142 + qrPx / scale + 40;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9aa0aa';
    ctx.font = '400 13px ' + FONT;
    ctx.fillText('若微信识别二维码被拦截', W / 2, tipY);
    ctx.fillText('请尝试复制链接通过浏览器打开', W / 2, tipY + 22);

    // 页脚：邀请码 / 销售或自定义页脚
    var footerStr = opts.footerText ? String(opts.footerText) : '';
    if (!footerStr) {
      var footer = [];
      if (opts.inviteCode) footer.push('邀请码 ' + opts.inviteCode);
      if (opts.salesName) footer.push('专属销售：' + opts.salesName);
      footerStr = footer.join('  ·  ');
    }
    if (footerStr) {
      ctx.fillStyle = '#c0c5cd';
      ctx.font = '400 11px ' + FONT;
      ctx.fillText(footerStr, W / 2, H - 34);
    }

    return qr;
  }

  return {
    encode: encode,
    drawToCanvas: drawToCanvas,
    renderInvitePoster: renderInvitePoster,
    MAX_BYTES: 213
  };
});
