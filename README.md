# 微圣经 WeBible v2.0（跨平台 iOS / Android / Web 重构版）

基于 `webible.apk` 完整重构的跨平台圣经研读应用，采用 **React Native + Expo (TypeScript)** 架构，原生支持 **iOS** 与 **Android** 离线运行，同时支持 Web 预览。

## 核心特性

- **全量离线数据库**（从 `webible.apk` 提取并去冗余重建索引，由原 150 MB 精简至 95 MB）：
  - `assets/db/bible_core.db`（26 MB）：圣经恢复本（66 卷经文、主题、书介、3,137 条纲目、26,283 条串珠、16,657 条注解）+ 和合本简体 + KJV + Darby + 文理和合本
  - `assets/db/bible_original.db`（69 MB）：信望爱旧约希伯来文 / 新约希腊文逐字形态分析（48 万+词条）、14,771 条 Strong's 原文词典及带编码和合本，配套专用原文字体 `cobsh.ttf` / `cobsg.ttf`
- **完整功能覆盖**：
  - 恢复本研读：主题、书介、层级纲目、注解与串珠弹窗（自动解析文中引经并点击直达）、原注版拼音标注、上下半节拆分显示
  - 多译本对照：5 大译本自由组合对照 + Strong's 原文词典行内对照
  - 5 套经典阅读主题：灰白、浅黄、米黄、深灰、黑夜；支持字号（14–28pt）与加粗切换
  - 经节互动：单选/多选、复制、系统原生分享、6 色字符级重点高亮画笔、个人灵修笔记、收藏夹与阅读历史
  - 全文搜索：支持按范围（全部/经文/注解）、5 大译本及书卷筛选
  - 原文逐字分析与词典：逐节希伯来/希腊原文显示、词性/原型/形态分析、Strong's 词典检索与「相关经文」反查
  - 一年读经计划：内置 4 套计划（旧约/新约 × 精读 364 天 / 泛读 365 天）、早起吗哪三色打卡（早 4-8 点绿 / 8-18 点黄 / 其他红）与评分统计
  - 9 张高清圣经图表（支持缩放与平移浏览）
  - 离线章节语音朗读（系统 TTS，支持调速与顺序/循环切换）
  - 跨设备数据备份与迁移（iOS / Android 通用 JSON 文件导出与导入，零第三方追踪 SDK）

## 开发与运行

### 1. 安装依赖
```bash
cd webible-app
npm install --legacy-peer-deps
```

### 2. 重新从 APK 提取资源（可选，资源已预生成）
```bash
npm run extract-assets
```

### 3. 运行 iOS / Android 原生应用
> 首次在 iOS/Android 运行时，需构建 Expo Dev Client 或通过 `expo prebuild` 生成原生工程：
```bash
# 生成原生 iOS / Android 工程（需已配置 Xcode / Android SDK）
npx expo prebuild

# 启动 iOS 模拟器（如本机仅选了 CommandLineTools，先执行 sudo xcode-select -s /Applications/Xcode.app/Contents/Developer）
npx expo run:ios

# 启动 Android 模拟器或真机
npx expo run:android
```

### 4. 启动 Web 快速预览
Web 预览通过本地轻量 SQLite 桥接脚本即时查询 95 MB 离线库（无需浏览器下载大文件）：
```bash
python3 scripts/web_db_bridge.py &
npx expo start --web
```

### 5. 类型检查与测试
```bash
npm run typecheck
npm test
```
