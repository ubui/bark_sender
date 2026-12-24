import resolve from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';
import typescript from '@rollup/plugin-typescript';

import { chromeExtension, simpleReloader } from 'rollup-plugin-chrome-extension';
import svelte from 'rollup-plugin-svelte';
import autoPreprocess from 'svelte-preprocess';
import postcss from 'rollup-plugin-postcss';
import copy from 'rollup-plugin-copy';
import { terser } from 'rollup-plugin-terser';

const isProduction = process.env.NODE_ENV === 'production';
// TARGET=safari 时输出 dist/safari，并额外把后台脚本打包成单文件 IIFE
const isSafari = process.env.TARGET === 'safari';
const outDir = isSafari ? 'dist/safari' : 'dist/chrome';

const BOM = '\ufeff';

// Safari 已知缺陷（Apple Feedback FB23657149）：加载扩展脚本时，无 UTF-8 BOM 的文件
// 会被按系统遗留编码（简体中文系统为 GB18030）误解码，中文字符串变乱码。
// 双保险：非 ASCII 字符全部转成 \uXXXX 转义（纯 ASCII 不受任何编码影响），并补 UTF-8 BOM。
const escapeNonAscii = (code) =>
  code.replace(/[\u0080-\uFFFF]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`);

const safariEncodingFix = () => ({
  name: 'safari-encoding-fix',
  // 放在 terser 之后执行，保证压缩不会把转义还原成原始字符
  renderChunk(code) {
    return { code: `${BOM}${escapeNonAscii(code)}`, map: null };
  },
  generateBundle(_options, bundle) {
    for (const file of Object.values(bundle)) {
      // manifest.json 保持原样（BOM 会让部分 JSON 解析器报错）；css / html 只补 BOM
      if (file.type === 'asset' && /\.(css|html)$/.test(file.fileName)) {
        const source = typeof file.source === 'string' ? file.source : Buffer.from(file.source).toString('utf8');
        if (!source.startsWith(BOM)) {
          file.source = `${BOM}${source}`;
        }
      }
    }
  },
});

export default [
  {
    input: 'src/manifest.json',
    output: {
      dir: outDir,
      format: 'esm',
    },
    plugins: [
      // always put chromeExtension() before other plugins
      chromeExtension(),
      // 开发监听模式的热重载器：仅开发构建注入，生产包不携带其监听代码，减少常驻开销
      !isProduction && simpleReloader(),
      svelte({
        preprocess: autoPreprocess(),
      }),
      postcss({
        minimize: isProduction,
      }),
      resolve(),
      commonjs(),
      typescript(),
      copy({ targets: [{ src: 'src/assets/iconfont.woff2', dest: `${outDir}/assets` }] }),
      isProduction && terser(),
      ...(isSafari ? [safariEncodingFix()] : []),
    ],
  },
  // Safari 的 MV3 后台改用非持久 background page（background.scripts）更可靠：
  // Safari 不保证启动 service worker，且 scripts 不支持 ESM，
  // 因此把后台代码连同其依赖打成单文件 IIFE，覆盖上面产出的 background.js
  ...(isSafari
    ? [
        {
          input: 'src/background.ts',
          output: {
            file: `${outDir}/background.js`,
            format: 'iife',
          },
          plugins: [resolve(), commonjs(), typescript(), isProduction && terser(), safariEncodingFix()],
        },
      ]
    : []),
];
