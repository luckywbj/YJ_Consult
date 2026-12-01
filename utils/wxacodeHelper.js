// utils/wxacodeHelper.js
// 工作室专属太阳码生成与保存到相册复用逻辑
const consultStore = require('./consultStore');

function fetchStudioWxacode(tenantId, page, envVersion) {
  return consultStore.generateStudioWxacode(tenantId, {
    page: page || 'pages/index/index',
    envVersion: envVersion || 'trial',
    width: 430
  });
}

function saveBase64WxacodeToAlbum(base64Uri) {
  return new Promise((resolve) => {
    if (!base64Uri) {
      resolve({ ok: false, msg: '太阳码尚未生成' });
      return;
    }
    const base64Body = base64Uri.includes(',') ? base64Uri.split(',')[1] : base64Uri;
    const fs = wx.getFileSystemManager();
    const filePath = `${wx.env.USER_DATA_PATH}/wxacode_${Date.now()}.png`;
    fs.writeFile({
      filePath,
      data: base64Body,
      encoding: 'base64',
      success: () => {
        wx.saveImageToPhotosAlbum({
          filePath,
          success: () => resolve({ ok: true }),
          fail: (err) => {
            if (err && err.errMsg && err.errMsg.includes('auth deny')) {
              wx.showModal({
                title: '需要相册写入权限',
                content: '请在设置中允许保存到相册后再试',
                confirmText: '去设置',
                confirmColor: '#8D6238',
                success: (r) => {
                  if (r.confirm) wx.openSetting();
                }
              });
              resolve({ ok: false, msg: '未开启相册权限' });
            } else {
              resolve({ ok: false, msg: '保存相册失败' });
            }
          }
        });
      },
      fail: () => resolve({ ok: false, msg: '写入临时图片失败' })
    });
  });
}

module.exports = {
  fetchStudioWxacode,
  saveBase64WxacodeToAlbum
};
