# Bark Sender

> 把网页内容一键推送到 iOS 的浏览器扩展，支持 Chrome 与 Safari。
>
> Push web content to iOS via the [Bark](https://github.com/Finb/Bark) app.

![version](https://img.shields.io/badge/version-1.0.0-blue) ![license](https://img.shields.io/badge/license-MIT-green) ![chrome](https://img.shields.io/badge/Chrome-MV3-4285F4?logo=googlechrome&logoColor=white) ![safari](https://img.shields.io/badge/Safari-15.4%2B-000000?logo=safari&logoColor=white)

---

## 功能

- **多种推送内容**：当前页面网址、选中文本、链接、剪贴板内容、自定义文字
- **多设备管理**：添加多个设备，设置默认设备，随时切换
- **推送分组**：支持 Bark 的分组（group），可记忆上次使用的分组
- **可定制推送**：推送铃声、是否保存推送历史、是否自动复制到 iOS 剪贴板
- **右键菜单快捷推送**（macOS）：链接 / 选中文字 / 当前页面一键直达
- **一次构建，双端使用**：同一套源码产出 Chrome（MV3）与 Safari（macOS / iOS）两个版本

---

## 安装

成品已构建在仓库 [`dist/`](./dist) 目录，无需自行编译。

### Chrome / Edge

1. 获取本仓库：[仓库页面](https://github.com/ubui/bark_sender) → **Code → Download ZIP**，或 `git clone git@github.com:ubui/bark_sender.git`
2. 打开 `chrome://extensions`，启用右上角的**开发者模式**
3. 点击「加载已解压的扩展程序」，选择仓库中的 `dist/chrome` 目录

> 需要 `.crx` 时可在开发者模式下点击「打包扩展程序」自行生成。

### Safari

**方式一：临时扩展（Safari 18.4+，无需 Xcode）**

1. 菜单栏 **Safari → 开发 → 扩展程序 → 添加临时扩展…**，选择 `dist/safari` 目录
   - 若无「开发」菜单：Safari 设置 → 高级 → 勾选「在菜单栏中显示“开发”菜单」
2. 在 Safari 设置 → 扩展程序中勾选启用

**方式二：macOS App（推荐，长期使用）**

```bash
npm run build:safari:app
```

一条命令生成 Safari Web Extension 容器 App（内部调用 Xcode 的 `safari-web-extension-packager` + `xcodebuild`，ad-hoc 签名，无需开发者账号），并自动清理 iCloud 残留的扩展属性（`FinderInfo` 等会让签名校验失败、Safari 不认扩展）、校验签名。

直接安装到「应用程序」：

```bash
bash scripts/build-safari-app.sh --install
```

或手动：把产出的 **`Bark Sender.app`**（`safari-app/Bark Sender/build/Build/Products/Release/`）拖入「应用程序」并运行一次，再在 Safari 设置 → 扩展程序中勾选启用。需要 iOS 版或自行分发时，可打开生成的 Xcode 工程（`safari-app/Bark Sender/`）继续配置。

> **签名与 Safari 的关系**：Safari 只会把「正式签名」App 的扩展列进 设置 → 扩展程序。
> ad-hoc 构建（默认，无需账号）需要先开 Safari 设置 → 开发者 →「允许未签名的扩展」（Allow Unsigned Extensions，需密码/Touch ID）扩展才可见，
> **且该开关每次退出 Safari 都会重置**。要长期稳定使用，请用 Apple Development 证书签名（免费 Apple ID 即可）：
> 在 Xcode → Settings → Accounts 登录 Apple ID，然后 `DEVELOPMENT_TEAM=你的团队ID npm run build:safari:app` 重新构建安装，
> 之后扩展在 Safari 重启后依然有效。分发给他人则需 Developer ID 证书签名 + 公证。

> 临时扩展在 Safari 重启后会失效，长期使用请走方式二。
>
> ⚠️ 若项目放在 iCloud 同步的「文稿 / 桌面」目录，构建产物可能被 iCloud 塞入「xxx 2.js」冲突副本（过期的旧文件）。`npm run build:safari` 会检测并报错，`npm run build:safari:app` 会自动清理。

---

## 使用

1. 在 iOS 的 [Bark](https://apps.apple.com/cn/app/id1403753865) 中获取你的推送 URL
2. 点击工具栏图标 → 底部「设置」，在**设备列表**中添加设备并填入推送 URL
3. 开始推送：
   - **工具栏图标**：发送当前页面网址、剪贴板内容或自定义文字
   - **右键菜单**（macOS）：链接上右击推链接，选中文字右击推文字，其余情况推当前页面

---

## Safari 与 Chrome 的差异

| 功能 | Safari 表现 |
|---|---|
| 右键菜单推送 | macOS 正常；iOS 的 Safari 不提供 `contextMenus`，仅可用弹窗推送 |
| 发送剪贴板内容 | 走 Clipboard API，首次使用会弹出系统「粘贴」确认 |
| 推送完成通知 | 旧版 Safari 无 `chrome.notifications`，自动降级为 Web Notification（或静默忽略） |
| 设置同步 | `storage.sync` 在 Safari 只是本地存储，不会跨设备同步 |

Safari 版构建时会自动完成这些适配（详见 `scripts/build-safari.js`）：

- 后台改用非持久 background page（`background.scripts` + `persistent: false`），并打包成单文件 IIFE
- 移除 Safari 不支持的 `clipboardRead` 权限
- 修复 Safari 脚本编码缺陷（Apple Feedback FB23657149）：无 UTF-8 BOM 的扩展 JS 会被按系统遗留编码误解码，中文变乱码。构建时把非 ASCII 字符全部转成 `\uXXXX` 转义并补 BOM，构建后还有编码校验兜底
- 通知与剪贴板做了跨浏览器降级，右键菜单注册做了判空与逐项容错

---

## 开发

```bash
npm install             # 国内可先 npm config set registry https://registry.npmmirror.com
npm run build:all       # 构建两个版本 → dist/chrome、dist/safari
npm run build           # 只构建 Chrome 版
npm run build:safari    # 只构建 Safari 版
npm run build:safari:app  # 把 Safari 版打成 macOS App（需 Xcode）
npm run start           # Chrome 开发模式（监听重建）
npm run start:safari    # Safari 开发模式（监听重建）
```

### 目录结构

```
src/
├── background.ts       # 右键菜单与推送触发
├── popup/              # 工具栏弹窗（Svelte）
├── options/            # 设置页：设备、分组、偏好（Svelte）
├── utils.ts            # 存储封装与推送链路
└── manifest.json       # 扩展清单（Chrome 版）
scripts/
├── build-safari.js       # Safari 版 manifest 改写 + 编码校验
└── build-safari-app.sh   # 打包 macOS App（Safari Web Extension 容器）
dist/
├── chrome/               # Chrome 成品
└── safari/               # Safari 成品
safari-app/               # 生成的 Xcode 工程（build:safari:app 产出，不入库）
```

技术栈：Svelte + TypeScript + Rollup。

---

## 致谢与许可

- 本项目基于 [Mongkii/Bark-Pusher](https://github.com/Mongkii/Bark-Pusher) 开发，感谢原作者 **Mongkii**
- 扩展图标中所使用的 Bark 元素，已得到 [Bark](https://github.com/Finb/Bark) 作者授权
- 项目使用的 iconfont 来自[阿里巴巴矢量图标库](https://www.iconfont.cn)的「淘票票官方图标库」和「千牛图标库」
- 本项目以 [MIT](./LICENSE) 许可发布
