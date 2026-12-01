# 臻言咨询 · 多导师 SaaS 平台版 PC 交付后台

本目录为「臻言咨询」多导师 SaaS 平台桌面端工作台，与 `dev_saas` 分支微信小程序（`AppID: wx3aa3136395317b1f`）共享微信云开发多租户数据库，支持 **「🏛️ 平台总控台」** 与 **「🧭 导师工作室交付后台（10 步运营线 + 12 板块 42 节点驾驶舱）」** 双角色体系。

---

## 一、本地启动与快速预览

```bash
node pc-web/server.js
```

浏览器打开：`http://127.0.0.1:3280`

默认演示 / 初始化账号：
- **平台超级管理员（总控台）**：账号 `platform`，口令 `9999`
- **岩姐咨询工作室主理人**：手机号 `13800000001`，密码 `8888`
- **卓远财税战略 · 周远山**：手机号 `13800000002`，密码 `8888`
- **东方奢美增长院 · 苏婉清**：手机号 `13800000003`，密码 `8888`

---

## 二、连接 `dev_saas` 小程序微信云开发（体验版免费直连）

1. 在微信开发者工具中确认当前环境，并右键 `cloudfunctions/consultApi` → **「上传并部署：云端安装依赖」**。
2. 打开 `pc-web/.env.local`，填写与 `wx3aa3136395317b1f` 对应的密钥与环境 ID：
   ```env
   WX_APP_ID=wx3aa3136395317b1f
   WX_APP_SECRET=你的AppSecret
   WX_CLOUD_ENV=你的云开发环境ID
   WX_CLOUD_FUNCTION=consultApi
   PORT=3280
   ```
3. 重启 `node pc-web/server.js`，终端显示 `☁️ 微信云开发官方 API 代理已就绪` 后刷新浏览器即可实时互通。

---

## 三、正式上线加固清单

1. 将 `pc-web/js/app.js` 顶部的 `PRODUCTION_MODE` 设为 `true`，隐藏登录页演示账号快捷填充按钮；
2. 在微信云开发控制台为 `consultApi` 配置环境变量 `PC_TOKEN_SECRET`（随机长字符串）与正式的 `PLATFORM_PASSCODE`；
3. 如升级 CloudBase 付费环境，可开启 `consultApi` HTTP 访问服务，并将 `pc-web/` 静态文件上传至云开发「静态网站托管」。
