// pc-web/server.js
// 臻言咨询多导师 SaaS 平台：零依赖静态服务 + 微信官方云函数代理（tcb/invokecloudfunction）
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const ROOT_DIR = __dirname;
const ENV_LOCAL_PATH = path.join(ROOT_DIR, '.env.local');

function loadEnvLocal() {
  const parsed = {};
  if (!fs.existsSync(ENV_LOCAL_PATH)) return parsed;
  const lines = fs.readFileSync(ENV_LOCAL_PATH, 'utf8').split(/\r?\n/);
  lines.forEach(line => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) return;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    parsed[key] = val;
  });
  return parsed;
}

const fileEnv = loadEnvLocal();
function getConfigValue(key, fallback) {
  if (process.env[key] !== undefined && String(process.env[key]).trim() !== '') {
    return String(process.env[key]).trim();
  }
  if (fileEnv[key] !== undefined && String(fileEnv[key]).trim() !== '') {
    return String(fileEnv[key]).trim();
  }
  return fallback;
}

const WX_APP_ID = getConfigValue('WX_APP_ID', 'wx3aa3136395317b1f');
const WX_APP_SECRET = getConfigValue('WX_APP_SECRET', '');
const WX_CLOUD_ENV = getConfigValue('WX_CLOUD_ENV', 'cloud1-d7gf2c2g59cc2a156');
const WX_CLOUD_FUNCTION = getConfigValue('WX_CLOUD_FUNCTION', 'consultApi');
const PORT = Number(process.argv[2] || getConfigValue('PORT', '3280'));
const PUBLIC_BASE_URL = getConfigValue('PUBLIC_BASE_URL', '').replace(/\/+$/, '');

function isProxyConfigured() {
  if (!WX_APP_ID || !WX_APP_SECRET || !WX_CLOUD_ENV) return false;
  if (WX_APP_SECRET.includes('请替换') || WX_APP_SECRET.includes('AppSecret')) return false;
  return true;
}

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
};

const API_CORS_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
};

let cachedAccessToken = '';
let cachedTokenExpiresAt = 0;

function httpsRawRequest(url, method = 'GET', headers = {}, bodyBuffer = null) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const opts = {
      hostname: parsed.hostname,
      port: parsed.port || 443,
      path: parsed.pathname + parsed.search,
      method,
      headers: { ...headers }
    };
    if (bodyBuffer) {
      opts.headers['Content-Length'] = bodyBuffer.length;
    }

    const req = https.request(opts, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode || 200,
          headers: res.headers || {},
          buffer: Buffer.concat(chunks)
        });
      });
    });
    req.on('error', reject);
    if (bodyBuffer) req.write(bodyBuffer);
    req.end();
  });
}

function httpsJsonRequest(url, method = 'GET', bodyObj = null) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const bodyStr = bodyObj ? JSON.stringify(bodyObj) : '';
    const opts = {
      hostname: parsed.hostname,
      port: parsed.port || 443,
      path: parsed.pathname + parsed.search,
      method,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    };
    if (bodyStr) opts.headers['Content-Length'] = Buffer.byteLength(bodyStr);

    const req = https.request(opts, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        try {
          resolve(JSON.parse(text));
        } catch (err) {
          reject(new Error(`微信接口返回非 JSON (${res.statusCode}): ${text.slice(0, 120)}`));
        }
      });
    });
    req.on('error', reject);
    if (bodyStr) req.write(bodyStr);
    req.end();
  });
}

function buildCosMultipartBody(fields, fileObj) {
  const boundary = '----ZyCosFormBoundary' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const parts = [];
  Object.keys(fields).forEach(name => {
    parts.push(Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${fields[name]}\r\n`,
      'utf8'
    ));
  });
  parts.push(Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${fileObj.filename}"\r\nContent-Type: ${fileObj.contentType || 'application/octet-stream'}\r\n\r\n`,
    'utf8'
  ));
  parts.push(fileObj.buffer);
  parts.push(Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8'));
  return {
    contentType: `multipart/form-data; boundary=${boundary}`,
    body: Buffer.concat(parts)
  };
}

function translateWxError(errcode, errmsg) {
  if (errcode === 40125) return 'AppSecret 不正确，请确认 pc-web/.env.local 中的 WX_APP_ID 与 WX_APP_SECRET 属于同一小程序';
  if (errcode === 40164) return `本机公网 IP 未加入小程序后台 IP 白名单，请在 mp.weixin.qq.com -> 开发设置 -> IP白名单中添加当前 IP（${errmsg}）`;
  if (errcode === 41030) return `该版本小程序尚未发布对应页面，请在太阳码面板切换「体验版」或「开发版」后再生成（${errmsg}）`;
  if (errcode === -501001 || errcode === 47001) return `云开发环境 (${WX_CLOUD_ENV}) 或云函数 (${WX_CLOUD_FUNCTION}) 异常：${errmsg}`;
  return `微信云开发调用失败 (${errcode}): ${errmsg || '未知错误'}`;
}

async function fetchAccessToken(forceRefresh = false) {
  if (!forceRefresh && cachedAccessToken && Date.now() < cachedTokenExpiresAt) {
    return cachedAccessToken;
  }
  const url = `https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${encodeURIComponent(WX_APP_ID)}&secret=${encodeURIComponent(WX_APP_SECRET)}`;
  const res = await httpsJsonRequest(url, 'GET');
  if (!res || !res.access_token) {
    throw new Error(translateWxError(res && res.errcode, res && res.errmsg));
  }
  const expiresIn = Number(res.expires_in) || 7200;
  cachedAccessToken = res.access_token;
  cachedTokenExpiresAt = Date.now() + Math.max(60, expiresIn - 300) * 1000;
  return cachedAccessToken;
}

async function generateWxacodeViaApi({ tenantId, page, envVersion, width }) {
  const cleanTid = String(tenantId || '').trim();
  if (!cleanTid) {
    return { ok: false, statusCode: 400, msg: '缺少工作室 tenantId' };
  }
  const scene = cleanTid.slice(0, 32);
  const cleanPage = String(page || 'pages/index/index').replace(/^\/+/, '').split('?')[0];
  const validEnv = ['release', 'trial', 'develop'].includes(envVersion) ? envVersion : 'trial';
  const cleanWidth = Math.min(1280, Math.max(280, Number(width) || 430));
  const reqBody = Buffer.from(JSON.stringify({
    scene,
    page: cleanPage,
    check_path: false,
    env_version: validEnv,
    width: cleanWidth
  }), 'utf8');

  let token = await fetchAccessToken(false);
  let url = `https://api.weixin.qq.com/wxa/getwxacodeunlimit?access_token=${encodeURIComponent(token)}`;
  let resp = await httpsRawRequest(url, 'POST', { 'Content-Type': 'application/json; charset=utf-8' }, reqBody);

  const ctype = String(resp.headers['content-type'] || '').toLowerCase();
  if (!ctype.startsWith('image/')) {
    let errJson = null;
    try { errJson = JSON.parse(resp.buffer.toString('utf8')); } catch (e) {}
    if (errJson && (errJson.errcode === 40001 || errJson.errcode === 42001)) {
      token = await fetchAccessToken(true);
      url = `https://api.weixin.qq.com/wxa/getwxacodeunlimit?access_token=${encodeURIComponent(token)}`;
      resp = await httpsRawRequest(url, 'POST', { 'Content-Type': 'application/json; charset=utf-8' }, reqBody);
    }
  }

  const finalCtype = String(resp.headers['content-type'] || '').toLowerCase();
  if (!finalCtype.startsWith('image/')) {
    let errJson = null;
    try { errJson = JSON.parse(resp.buffer.toString('utf8')); } catch (e) {}
    const errcode = errJson && errJson.errcode;
    const errmsg = (errJson && errJson.errmsg) || resp.buffer.toString('utf8').slice(0, 120);
    return {
      ok: false,
      statusCode: 400,
      msg: translateWxError(errcode, errmsg)
    };
  }

  return {
    ok: true,
    scene,
    page: cleanPage,
    envVersion: validEnv,
    contentType: 'image/png',
    base64: `data:image/png;base64,${resp.buffer.toString('base64')}`
  };
}

async function uploadDeliverableToCloud({ tenantId, projectId, fileName, contentType, buffer }) {
  const safeName = path.basename(String(fileName || 'deliverable.pdf')).replace(/[^\w.\-\u4e00-\u9fa5]/g, '_') || 'deliverable.pdf';
  const safeTid = String(tenantId || 'studio').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safePid = String(projectId || 'proj').replace(/[^a-zA-Z0-9_-]/g, '_');
  const cloudPath = `deliverables/${safeTid}/${safePid}/${Date.now()}_${safeName}`;

  let token = await fetchAccessToken(false);
  let ticketRes = await httpsJsonRequest(
    `https://api.weixin.qq.com/tcb/uploadfile?access_token=${encodeURIComponent(token)}`,
    'POST',
    { env: WX_CLOUD_ENV, path: cloudPath }
  );

  if (ticketRes && (ticketRes.errcode === 40001 || ticketRes.errcode === 42001)) {
    token = await fetchAccessToken(true);
    ticketRes = await httpsJsonRequest(
      `https://api.weixin.qq.com/tcb/uploadfile?access_token=${encodeURIComponent(token)}`,
      'POST',
      { env: WX_CLOUD_ENV, path: cloudPath }
    );
  }

  if (!ticketRes || ticketRes.errcode !== 0 || !ticketRes.url || !ticketRes.file_id) {
    throw new Error(translateWxError(ticketRes && ticketRes.errcode, (ticketRes && ticketRes.errmsg) || '获取云存储上传凭证失败'));
  }

  const mp = buildCosMultipartBody(
    {
      key: cloudPath,
      Signature: ticketRes.authorization,
      'x-cos-security-token': ticketRes.token,
      'x-cos-meta-fileid': ticketRes.cos_file_id
    },
    {
      filename: safeName,
      contentType: contentType || 'application/octet-stream',
      buffer
    }
  );

  const cosRes = await httpsRawRequest(ticketRes.url, 'POST', { 'Content-Type': mp.contentType }, mp.body);
  if (cosRes.statusCode < 200 || cosRes.statusCode >= 300) {
    throw new Error(`云存储 COS 上传失败 (HTTP ${cosRes.statusCode}): ${cosRes.buffer.toString('utf8').slice(0, 160)}`);
  }

  let fileUrl = '';
  try {
    const dlRes = await httpsJsonRequest(
      `https://api.weixin.qq.com/tcb/batchdownloadfile?access_token=${encodeURIComponent(token)}`,
      'POST',
      { env: WX_CLOUD_ENV, file_list: [{ fileid: ticketRes.file_id, max_age: 7200 }] }
    );
    if (dlRes && Array.isArray(dlRes.file_list) && dlRes.file_list[0] && dlRes.file_list[0].download_url) {
      fileUrl = dlRes.file_list[0].download_url;
    }
  } catch (e) {}

  return {
    ok: true,
    mode: 'cloud',
    fileId: ticketRes.file_id,
    fileName: safeName,
    fileSize: buffer.length,
    fileUrl
  };
}

async function invokeWxCloudFunction(payload) {
  let token = await fetchAccessToken(false);
  let invokeUrl = `https://api.weixin.qq.com/tcb/invokecloudfunction?access_token=${encodeURIComponent(token)}&env=${encodeURIComponent(WX_CLOUD_ENV)}&name=${encodeURIComponent(WX_CLOUD_FUNCTION)}`;
  let wxRes = await httpsJsonRequest(invokeUrl, 'POST', payload);

  if (wxRes && (wxRes.errcode === 40001 || wxRes.errcode === 42001)) {
    token = await fetchAccessToken(true);
    invokeUrl = `https://api.weixin.qq.com/tcb/invokecloudfunction?access_token=${encodeURIComponent(token)}&env=${encodeURIComponent(WX_CLOUD_ENV)}&name=${encodeURIComponent(WX_CLOUD_FUNCTION)}`;
    wxRes = await httpsJsonRequest(invokeUrl, 'POST', payload);
  }

  if (!wxRes || (wxRes.errcode !== undefined && wxRes.errcode !== 0)) {
    throw new Error(translateWxError(wxRes && wxRes.errcode, wxRes && wxRes.errmsg));
  }

  if (typeof wxRes.resp_data === 'string' && wxRes.resp_data.trim()) {
    return JSON.parse(wxRes.resp_data);
  }
  if (wxRes.resp_data && typeof wxRes.resp_data === 'object') {
    return wxRes.resp_data;
  }
  return {};
}

function readRequestBody(req, maxBytes = 25 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', c => {
      total += c.length;
      if (total > maxBytes) {
        reject(new Error('上传文件超过 15MB 限制，请压缩后重试'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, API_CORS_HEADERS);
  res.end(JSON.stringify(payload));
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const method = (req.method || 'GET').toUpperCase();

  if (urlPath === '/api/proxy-status') {
    return sendJson(res, 200, {
      ok: true,
      configured: isProxyConfigured(),
      appId: WX_APP_ID,
      cloudEnv: WX_CLOUD_ENV,
      functionName: WX_CLOUD_FUNCTION,
      endpoint: '/api/cloud',
      publicBaseUrl: PUBLIC_BASE_URL
    });
  }

  if (urlPath === '/api/upload-deliverable') {
    if (method === 'OPTIONS') {
      res.writeHead(204, API_CORS_HEADERS);
      return res.end('');
    }
    if (method !== 'POST') {
      return sendJson(res, 405, { ok: false, msg: '仅支持 POST 上传' });
    }
    try {
      const raw = await readRequestBody(req);
      const bodyPayload = raw ? JSON.parse(raw) : {};
      const authHeader = String(req.headers.authorization || '');
      const token = (authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '') || String(bodyPayload.token || '').trim();
      const base64Raw = String(bodyPayload.base64 || '');
      const base64Clean = base64Raw.includes(',') ? base64Raw.split(',')[1] : base64Raw;
      if (!base64Clean) {
        return sendJson(res, 400, { ok: false, msg: '文件内容不能为空' });
      }
      const fileBuffer = Buffer.from(base64Clean, 'base64');
      if (!fileBuffer.length) {
        return sendJson(res, 400, { ok: false, msg: '文件内容解析为空' });
      }
      if (fileBuffer.length > 15 * 1024 * 1024) {
        return sendJson(res, 413, { ok: false, msg: '单文件大小不能超过 15MB' });
      }

      const fileName = String(bodyPayload.fileName || 'deliverable.pdf').trim();
      const contentType = String(bodyPayload.contentType || 'application/octet-stream').trim();
      const reqTenantId = String(bodyPayload.tenantId || '').trim();
      const projectId = String(bodyPayload.projectId || '').trim();

      if (isProxyConfigured() && !bodyPayload.demoMode) {
        const verified = await invokeWxCloudFunction({ action: 'pcVerifyToken', _token: token });
        if (!verified || !verified.ok || !verified.auth) {
          return sendJson(res, 401, { ok: false, msg: (verified && verified.msg) || '登录凭证无效或已过期' });
        }
        const auth = verified.auth;
        if (auth.role !== 'platform' && reqTenantId && reqTenantId !== auth.tenantId) {
          return sendJson(res, 403, { ok: false, msg: '越权拦截：禁止上传文件到其他工作室' });
        }
        const effectiveTid = auth.role === 'platform' ? (reqTenantId || 'platform') : auth.tenantId;
        const uploaded = await uploadDeliverableToCloud({
          tenantId: effectiveTid,
          projectId,
          fileName,
          contentType,
          buffer: fileBuffer
        });
        return sendJson(res, 200, uploaded);
      }

      // 本地演示模式：保存到 pc-web/uploads/ 下，支持浏览器直接打开预览
      const safeTid = (reqTenantId || 'demo').replace(/[^a-zA-Z0-9_-]/g, '_');
      const safeName = path.basename(fileName).replace(/[^\w.\-\u4e00-\u9fa5]/g, '_') || 'deliverable.pdf';
      const relUpload = path.join('uploads', safeTid, `${Date.now()}_${safeName}`);
      const absUpload = path.join(ROOT_DIR, relUpload);
      fs.mkdirSync(path.dirname(absUpload), { recursive: true });
      fs.writeFileSync(absUpload, fileBuffer);
      return sendJson(res, 200, {
        ok: true,
        mode: 'demo',
        fileId: '',
        fileName: safeName,
        fileSize: fileBuffer.length,
        fileUrl: '/' + relUpload.replace(/\\/g, '/')
      });
    } catch (err) {
      return sendJson(res, 502, { ok: false, msg: err.message || '交付文档上传失败' });
    }
  }

  if (urlPath === '/api/cloud') {
    if (method === 'OPTIONS') {
      res.writeHead(204, API_CORS_HEADERS);
      return res.end('');
    }
    if (!isProxyConfigured()) {
      return sendJson(res, 400, {
        ok: false,
        msg: '尚未在 pc-web/.env.local 中配置 WX_APP_SECRET，请填写后重启 node pc-web/server.js'
      });
    }
    try {
      const raw = await readRequestBody(req);
      const bodyPayload = raw ? JSON.parse(raw) : {};
      const authHeader = String(req.headers.authorization || '');
      if (authHeader && authHeader.toLowerCase().startsWith('bearer ') && !bodyPayload.token) {
        bodyPayload.token = authHeader.slice(7).trim();
      }
      if (bodyPayload.action === 'pcGenerateWxacode') {
        const verified = await invokeWxCloudFunction({ action: 'pcVerifyToken', _token: bodyPayload.token });
        if (!verified || !verified.ok || !verified.auth) {
          return sendJson(res, 401, { ok: false, msg: (verified && verified.msg) || '未登录或登录失效' });
        }
        const auth = verified.auth;
        if (auth.role !== 'platform' && bodyPayload.targetTenantId && bodyPayload.targetTenantId !== auth.tenantId) {
          return sendJson(res, 403, { ok: false, msg: '越权拦截：禁止生成其他工作室太阳码' });
        }
        const targetTid = auth.role === 'platform'
          ? (bodyPayload.targetTenantId || bodyPayload.tenantId || '')
          : auth.tenantId;
        const qrRes = await generateWxacodeViaApi({
          tenantId: targetTid,
          page: bodyPayload.page,
          envVersion: bodyPayload.envVersion,
          width: bodyPayload.width
        });
        return sendJson(res, qrRes.statusCode || 200, qrRes);
      }
      const fnData = await invokeWxCloudFunction(bodyPayload);
      let status = Number(fnData && fnData.statusCode) || 200;
      if (fnData && !fnData.ok && !fnData.statusCode) {
        const msg = String(fnData.msg || '');
        if (msg.includes('未登录') || msg.includes('过期') || msg.includes('凭证') || msg.includes('停用')) {
          status = 401;
        }
      }
      return sendJson(res, status, fnData);
    } catch (err) {
      return sendJson(res, 502, { ok: false, msg: err.message || '微信云函数代理转发失败' });
    }
  }

  let relPath = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  relPath = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
  let filePath = path.join(ROOT_DIR, relPath);

  if (!filePath.startsWith(ROOT_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Forbidden');
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      filePath = path.join(ROOT_DIR, 'index.html');
    }
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_MAP[ext] || 'application/octet-stream';
    fs.readFile(filePath, (readErr, buf) => {
      if (readErr) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Server Error');
      }
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': 'no-store, no-cache, must-revalidate'
      });
      res.end(buf);
    });
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`臻言咨询 SaaS 平台 PC 端已启动: http://127.0.0.1:${PORT}`);
  if (isProxyConfigured()) {
    console.log(`☁️ 微信云开发官方 API 代理已就绪 (/api/cloud -> AppID ${WX_APP_ID} / Env ${WX_CLOUD_ENV})`);
  } else {
    console.log(`🧪 当前运行多租户演示模式。如需连接云端，请在 ${ENV_LOCAL_PATH} 填好 WX_APP_ID / WX_APP_SECRET / WX_CLOUD_ENV 后重启。`);
  }
});
