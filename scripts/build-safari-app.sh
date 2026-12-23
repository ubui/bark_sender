#!/usr/bin/env bash
#
# 把 dist/safari 打包成 macOS App（Safari Web Extension 容器 App）。
# 装进 /Applications 并运行一次后，扩展即由 App 持久安装，Safari 重启不再失效。
#
# 用法：bash scripts/build-safari-app.sh
# 依赖：Xcode（safari-web-extension-packager + xcodebuild）
# 可选：DEVELOPER_DIR 指向 Xcode 的 Contents/Developer（未跑 sudo xcode-select 时用）
#
set -euo pipefail

REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
EXT_DIR="$REPO_DIR/dist/safari"
APP_NAME="Bark Sender"
BUNDLE_ID="com.ubui.bark-sender"
PROJECT_ROOT="$REPO_DIR/safari-app"
PROJECT_DIR="$PROJECT_ROOT/$APP_NAME"
PROJECT_FILE="$PROJECT_DIR/$APP_NAME.xcodeproj"

# ---- 定位 Xcode ----
find_developer_dir() {
  if [[ -n "${DEVELOPER_DIR:-}" ]]; then
    echo "$DEVELOPER_DIR"
    return
  fi
  local tool tool_dir
  if tool="$(xcrun --find safari-web-extension-packager 2>/dev/null)"; then
    tool_dir="$(dirname "$tool")"
    echo "$(cd "$tool_dir/../.." && pwd)"
    return
  fi
  # /Applications/Xcode.app 可能只是启动器存根，真实路径写在 real_app_path.txt 里
  local real_path
  if real_path="$(cat /Applications/Xcode.app/Contents/Resources/real_app_path.txt 2>/dev/null)" && [[ -x "$real_path/Contents/Developer/usr/bin/safari-web-extension-packager" ]]; then
    echo "$real_path/Contents/Developer"
    return
  fi
  echo "未找到 Xcode（safari-web-extension-packager），请安装 Xcode 或设置 DEVELOPER_DIR" >&2
  exit 1
}

DEV_DIR="$(find_developer_dir)"
PACKAGER="$DEV_DIR/usr/bin/safari-web-extension-packager"
echo "使用 Xcode: $DEV_DIR"

# ---- 前置检查 ----
if [[ ! -f "$EXT_DIR/manifest.json" ]]; then
  echo "未找到 $EXT_DIR，请先执行 npm run build:safari" >&2
  exit 1
fi

# iCloud 同步会往目录里塞「xxx 2.js」这样的冲突副本，先清掉再打包
dupes="$(find "$EXT_DIR" -name '* [0-9].*' -print)"
if [[ -n "$dupes" ]]; then
  echo "发现 iCloud 冲突副本，已清理："
  echo "$dupes"
  find "$EXT_DIR" -name '* [0-9].*' -delete
fi

# ---- 生成 / 更新 Xcode 工程 ----
"$PACKAGER" \
  --macos-only --copy-resources --swift \
  --no-open --no-prompt --force \
  --project-location "$PROJECT_ROOT" \
  --app-name "$APP_NAME" \
  --bundle-identifier "$BUNDLE_ID" \
  "$EXT_DIR"

# packager 会把 app 包名首字母改大写（com.ubui.Bark-Sender），导致扩展包名
#（com.ubui.bark-sender.Extension）不满足「嵌套包名必须是父包名前缀」的校验，统一改回小写
sed -i '' "s/PRODUCT_BUNDLE_IDENTIFIER\": \"com.ubui.Bark-Sender\"/PRODUCT_BUNDLE_IDENTIFIER\": \"$BUNDLE_ID\"/" \
  "$PROJECT_FILE/project.xcproj"
grep -q "PRODUCT_BUNDLE_IDENTIFIER\": \"$BUNDLE_ID\"" "$PROJECT_FILE/project.xcproj" \
  || { echo "bundle id 修正失败" >&2; exit 1; }

# ---- 构建 ----
# 有 DEVELOPMENT_TEAM 时用 Apple Development 证书签名：Safari 视为已签名扩展，重启不掉；
# 否则 ad-hoc 签名：Safari 需开启「允许未签名的扩展」，且该开关每次退出 Safari 会重置
if [[ -n "${DEVELOPMENT_TEAM:-}" ]]; then
  SIGN_ARGS=(CODE_SIGN_STYLE=Automatic CODE_SIGN_IDENTITY="Apple Development" DEVELOPMENT_TEAM="$DEVELOPMENT_TEAM")
else
  SIGN_ARGS=(CODE_SIGN_IDENTITY="-" CODE_SIGN_STYLE=Manual DEVELOPMENT_TEAM="")
fi

DEVELOPER_DIR="$DEV_DIR" xcodebuild \
  -project "$PROJECT_FILE" \
  -scheme "$APP_NAME" \
  -configuration Release \
  -derivedDataPath "$PROJECT_DIR/build" \
  "${SIGN_ARGS[@]}" \
  build | tail -3

APP_BUNDLE="$PROJECT_DIR/build/Build/Products/Release/$APP_NAME.app"
[[ -d "$APP_BUNDLE" ]] || { echo "构建产物缺失：$APP_BUNDLE" >&2; exit 1; }

# 清理扩展属性：iCloud 同步会把 FinderInfo / provenance 等 xattr 附到文件上，
# codesign --strict 会判「detritus not allowed」，签名校验不过 Safari 就不认这个扩展
find "$APP_BUNDLE" -exec xattr -c {} + 2>/dev/null || true
codesign --verify --deep --strict "$APP_BUNDLE" || { echo "签名校验失败" >&2; exit 1; }

# xcodebuild 构建时会把编译目录里的 App 注册进 LaunchServices，与 /Applications 的安装版
# 同 bundle ID，Safari 会列出两个扩展条目——构建完立即注销构建产物，只保留安装版
LSREGISTER="/System/Library/Frameworks/CoreServices.framework/Versions/Current/Frameworks/LaunchServices.framework/Versions/Current/Support/lsregister"
"$LSREGISTER" -u "$APP_BUNDLE" 2>/dev/null || true

if [[ "${1:-}" == "--install" ]]; then
  rm -rf "/Applications/$APP_NAME.app"
  cp -R "$APP_BUNDLE" /Applications/
  find "/Applications/$APP_NAME.app" -exec xattr -c {} + 2>/dev/null || true
  "$LSREGISTER" -f -R "/Applications/$APP_NAME.app"
  open -a "/Applications/$APP_NAME.app"
  echo
  echo "已安装到 /Applications/$APP_NAME.app 并启动，去 Safari 设置 → 扩展程序勾选启用即可。"
else
  echo
  echo "构建完成：$APP_BUNDLE"
  echo "安装方式：加 --install 参数可直接装进「应用程序」，或手动把「$APP_NAME.app」拖入后运行一次，"
  echo "再在 Safari 设置 → 扩展程序中启用。"
fi

if [[ -z "${DEVELOPMENT_TEAM:-}" ]]; then
  echo
  echo "⚠️ 当前为 ad-hoc 签名：Safari 需开启 设置 → 开发者 →「允许未签名的扩展」才会显示本扩展，"
  echo "   且该开关每次退出 Safari 会重置。长期使用请用 Apple Development 证书签名："
  echo "   在 Xcode → Settings → Accounts 登录 Apple ID 后，运行 DEVELOPMENT_TEAM=团队ID npm run build:safari:app"
fi
