/*
 * @Description: Safari 版收尾处理。rollup（TARGET=safari）产出 dist/safari 后运行，
 * 改写 manifest：后台改用非持久 background page、去掉 Safari 不支持的权限、声明最低 Safari 版本
 */

const fs = require('fs');
const path = require('path');

const MANIFEST_PATH = path.join(__dirname, '../dist/safari/manifest.json');

if (!fs.existsSync(MANIFEST_PATH)) {
  console.error('未找到 dist/safari/manifest.json，请先执行 npm run build:safari（rollup 阶段）！');
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));

// 1. 后台脚本：Safari 不保证运行 MV3 service worker（iOS 更是要求后台页非持久），
//    改用非持久 background page；rollup 已把 background.js 打成单文件 IIFE，可直接作为经典脚本加载
manifest.background = {
  scripts: ['background.js'],
  persistent: false,
};

// 2. Safari 不支持 clipboardRead 权限（读取剪贴板走 Clipboard API），保留只会触发转换器告警
manifest.permissions = (manifest.permissions || []).filter((perm) => perm !== 'clipboardRead');

// 3. 声明最低 Safari 版本
manifest.browser_specific_settings = {
  safari: { strict_min_version: '15.4' },
};

fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`);
console.log('已生成 Safari manifest（background.scripts + persistent: false）');

// 4. 校验编码安全：Safari 会把无 BOM 的扩展脚本按系统遗留编码误解码（FB23657149），
//    构建时已把 js 的非 ASCII 转成 \uXXXX 并补 BOM，这里兜底检查防止回归
const BOM = '\ufeff';
const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(fullPath) : [fullPath];
  });

const distRoot = path.join(__dirname, '../dist/safari');
for (const filePath of walk(distRoot)) {
  // iCloud 同步可能往目录里塞「xxx 2.js」之类的冲突副本（旧版本文件），直接判失败
  if (/ \d+\.\w+$/.test(filePath)) {
    console.error(`发现 iCloud 冲突副本：${path.relative(distRoot, filePath)}，请删除后重新构建`);
    process.exit(1);
  }
  const ext = path.extname(filePath);
  if (!['.js', '.css', '.html', '.json'].includes(ext)) {
    continue; // 图片、字体等二进制文件跳过
  }
  const content = fs.readFileSync(filePath, 'utf8');
  if (ext === '.js') {
    // BOM 之外不允许出现任何非 ASCII 字符（源码中的中文必须是 \uXXXX 转义）
    const hasRawNonAscii = /[\u0080-\uFFFF]/.test(content.replace(/^\ufeff/, ''));
    if (hasRawNonAscii) {
      console.error(`编码校验失败：${path.relative(distRoot, filePath)} 含未转义的非 ASCII 字符`);
      process.exit(1);
    }
  } else if (ext === '.css' || ext === '.html') {
    if (!content.startsWith(BOM)) {
      console.error(`编码校验失败：${path.relative(distRoot, filePath)} 缺少 UTF-8 BOM`);
      process.exit(1);
    }
  }
}
console.log('编码校验通过：js 全为 ASCII 转义，css/html 均带 UTF-8 BOM');
