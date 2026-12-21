# 部署到 GitHub Pages 指南

把 `dlt-tool` 发布成一个可通过 HTTPS 访问、能"添加到手机主屏幕"的 PWA。

> 本项目结构：**纯静态站点，无构建步骤**。仓库根目录即站点根目录，直接放行即可。

---

## 一、准备情况（已就绪，无需操作）

| 项目 | 状态 |
|------|------|
| `.nojekyll` | ✅ 已创建（0 字节，告诉 Pages 不要用 Jekyll 处理） |
| `.gitignore` | ✅ 已创建（忽略系统文件、node_modules、日志等） |
| `manifest.json` | ✅ 已修正：删除了 `id`（原为 `/`，在子路径下会算错 PWA 身份），其余路径全为相对 `./` |
| 资源引用 | ✅ 已全量扫描，无任何 `/` 开头的绝对路径 |
| Service Worker scope | ✅ `sw.js` 与页面同目录，部署到 `/dlt-tool/` 后默认 scope 正好是 `/dlt-tool/`，**无需 `Service-Worker-Allowed`** |
| git 仓库 | ✅ 已 `git init`，默认分支 `main` |

---

## 二、创建 GitHub 仓库

1. 浏览器打开 <https://github.com/new>
2. **Repository name** 填：`dlt-tool`
3. 可见性选 **Public**（⚠️ 见下方说明，私有仓库无法免费使用 Pages）
4. **不要**勾选 "Add a README file" / ".gitignore" / "license"（保持空仓库，避免与本地冲突）
5. 点 **Create repository**

### ⚠️ 关于公开/私有

**GitHub Pages 对私有仓库需要 GitHub Pro / Team 等付费账号**。
免费账号只有**公开仓库**才能开启 Pages。

本项目**不含任何隐私数据**（纯公开的彩票历史数据 + 开源代码），设为 Public 没有风险。

> 如果你坚持要私有：可以只把仓库设为私有**存放在本地/GitHub**，然后把页面部署到别处；
> 或在 GitHub 上设为公开后再开 Pages。如需私有 + Pages，需升级付费账号。

---

## 三、推送代码（三种方式，任选其一）

### 方式 A：命令行推送（你已有 GitHub 凭据）

```bash
cd D:\DeepseekWorkspace\dlt-tool

git add -A
git commit -m "feat: 大乐透统计与趣味选号 PWA（GitHub Pages 版）"
git remote add origin https://github.com/zhanyi31/dlt-tool.git
git push -u origin main
```

> 本机 git 全局身份已是 `zhanyi 30072094 <zhanyi8@h-partners.com>`，
> Windows 凭据管理器中已有 `git:https://github.com` 的凭据（用户名 `zhanyi31`），
> 通常直接就能推送成功。

### 若推送失败（认证问题）

GitHub 自 2021 年起**不再接受账号密码**，必须用 Personal Access Token（PAT）：

1. 打开 <https://github.com/settings/tokens> → **Generate new token (classic)**
2. Note 随意填，Expiration 选 30 天，勾选 **`repo`** 权限
3. 生成后复制 token（只显示一次）
4. 推送时：
   - 用户名填 `zhanyi31`
   - 密码位置**粘贴 token**（不是账号密码）
5. 若之前存了错误凭据，先清除：
   - 控制面板 → 凭据管理器 → Windows 凭据 → 找到 `git:https://github.com` → 删除
   - 然后重新 `git push`，会重新提示输入

或用命令行临时携带 token（token 会留在命令历史里，注意安全）：

```bash
git remote set-url origin https://<TOKEN>@github.com/zhanyi31/dlt-tool.git
git push -u origin main
git remote set-url origin https://github.com/zhanyi31/dlt-tool.git   # 推完还原
```

### 方式 B：网页上传（完全不需要命令行和凭据，最适合新手）

1. 打开刚创建的仓库页 `https://github.com/zhanyi31/dlt-tool`
2. 点 **uploading an existing file**（或 Add file → Upload files）
3. 把 `D:\DeepseekWorkspace\dlt-tool\` 下的**所有文件**拖进去：
   - `index.html`、`app.css`、`app.js`、`core.js`、`data.js`、`sw.js`
   - `manifest.json`、`.nojekyll`、`.gitignore`、`README.md`、`DEPLOY_GITHUB_PAGES.md`
   - 以及整个 `icons/` 文件夹
4. Commit message 随意填，点 **Commit changes**

> ⚠️ 网页上传注意两点：
> 1. **`.nojekyll` 是隐藏文件**，Windows 资源管理器默认不显示，需要先开启"显示隐藏文件"才能拖进去。
>    也可以上传完成后，在仓库页点 **Add file → Create new file**，文件名输入 `.nojekyll`，内容留空，直接提交。
> 2. 一定要保证 `icons/` 目录结构正确（`icons/icon-192.png` 等），不要把所有文件摊平到根目录。

### 方式 C：GitHub Desktop

安装 GitHub Desktop → File → Add local repository → 选 `D:\DeepseekWorkspace\dlt-tool` → Publish repository。

---

## 四、开启 GitHub Pages

1. 进入仓库 → 顶部 **Settings**
2. 左侧菜单找到 **Pages**
3. **Source** 选 **Deploy from a branch**
4. **Branch** 选 `main`，右侧目录选 **`/ (root)`**
5. 点 **Save**
6. 等待约 **1 分钟**（首次部署有时要 1 至 3 分钟），页面上方会出现绿色提示与网址

访问地址：

```
https://zhanyi31.github.io/dlt-tool/
```

> 部署状态可在仓库 **Actions** 标签页或 Settings → Pages 里看到进度。

---

## 五、⚠️ 重要提醒：公司网络可能访问不了 github.io

此前实测，本机在公司网络代理下访问 `github.io` 与 `pages.github.com` 返回
**HTTP 407（代理需要身份验证）**，访问 `github.com` 仓库页则正常。

**这意味着：桌面浏览器可能打不开 `https://zhanyi31.github.io/dlt-tool/`，但手机用移动网络通常可以。**

请务必用**手机 4G/5G 网络**打开该地址实测确认：

- 能正常显示页面 → 继续按下一步「添加到主屏幕」
- 打不开 → 说明网络被拦截。可选方案：
  1. 手机连公司 Wi-Fi 时尝试用无代理网络
  2. 换一个托管：Cloudflare Pages、Netlify（但此前实测 Netlify 也被 407 拦）
  3. 用自己的服务器/对象存储（如阿里云 OSS、腾讯云 COS 静态网站，需备案域名才能 HTTPS）

---

## 六、安装到手机主屏幕

部署成功、手机上能打开后：

| 系统 | 浏览器 | 操作 |
|------|--------|------|
| **安卓** | Chrome / Edge | 菜单 ⋮ →「安装应用」或「添加到主屏幕」 |
| **鸿蒙** | 华为浏览器 | 菜单 →「添加到主屏幕」 |
| **iOS** | **Safari**（必须） | 分享按钮 →「添加到主屏幕」 |

装好后会有独立图标，点开全屏运行、**断网也能用**（Service Worker 已缓存全部资源与数据）。

> 首次打开建议联网一次，让 Service Worker 完整预缓存；之后即可离线。
> 页面「数据」标签页会显示"✅ 已启用离线缓存，断网也能使用"作为确认。

---

## 七、技术说明：GitHub Pages 对 PWA 的支持情况

| 项目 | GitHub Pages | 说明 |
|------|--------------|------|
| **HTTPS** | ✅ 强制启用 | 满足 PWA 安装的硬性要求 |
| **`sw.js` MIME** | ✅ `application/javascript` | Pages 按扩展名返回标准 MIME，SW 可正常注册 |
| **`manifest.json` MIME** | ⚠️ 通常为 `application/json` | 浏览器普遍接受；若控制台有 MIME 警告不影响安装 |
| **`Service-Worker-Allowed`** | ❌ 不支持自定义响应头 | **本项目不需要**：`sw.js` 与页面同目录，默认 scope 恰为 `/dlt-tool/`，覆盖全部资源 |
| **自定义缓存头** | ❌ 不支持 | 无法精细控制缓存；靠 `sw.js` 的 `CACHE_VERSION` 控制版本，改动后手动升版本号 |
| **部署延迟** | ⏱ 推送后约 1 分钟 | 更新后需等部署完成，SW 才会拉到新文件 |

### 如何验证 `sw.js` 的 MIME 是否正确

部署后打开页面，按 F12 → **Application → Service Workers**：

- 若显示 **activated and is running** → MIME 与注册均正常 ✅
- 若显示注册失败 → 在 **Network** 面板找到 `sw.js`，查看 **Response Headers** 的 `Content-Type`；
  理论上应为 `application/javascript`（若异常，可在仓库新建 `.nojekyll` 后重新部署一次）

### 更新后如何让用户拿到新版本

`sw.js` 里的 `CACHE_VERSION` 是缓存版本号。**每次发布功能性更新时，把它改一下**（如 `dlt-tool-v1` → `dlt-tool-v2`），
旧缓存会自动清除，用户下次打开即拿到新版。

---

## 八、更新开奖数据的两种方式

### 方式 1：页面内「联网更新」（推荐，手机即可操作）

打开应用 → 底部 **「数据」** 标签页 → 点 **「联网更新数据」**。

- 从 `raw.githubusercontent.com` 拉取（失败自动降级 `cdn.jsdelivr.net`）
- 数据源：[terry2010/china-lottery-caipiao-data](https://github.com/terry2010/china-lottery-caipiao-data)（每日自动更新）
- 拉取后存入 `localStorage`（约 218KB），下次打开免联网
- 这一步**不需要重新部署**，纯客户端行为

### 方式 2：重新打包内嵌数据后推送（更新"出厂基线"）

想让新用户第一次打开就是最新数据时：

1. 用桌面版 `../dlt/fetch_data.py` 抓取，或在页面点「联网更新」
2. 生成精简的 `data.js`（`window.DLT_DATA = {meta, draws};`）
3. 替换 `dlt-tool/data.js`
4. `git add data.js && git commit -m "chore: 更新开奖数据至 xxxxx 期" && git push`
5. 等 Pages 部署完成（约 1 分钟）

> 也可把 `CACHE_VERSION` 一起加一，确保老用户也强制刷新到新数据。

---

## 九、之前 Vercel 配置的去向

原先的 `vercel.json` **已删除**。原因：GitHub Pages 不支持自定义响应头，
该文件在此环境中永远不会生效，保留只会误导后续维护者。

若将来改回 Vercel，可重建 `vercel.json`，关键内容为：

```json
{
  "headers": [
    { "source": "/sw.js",
      "headers": [
        { "key": "Content-Type", "value": "application/javascript; charset=utf-8" },
        { "key": "Service-Worker-Allowed", "value": "/" },
        { "key": "Cache-Control", "value": "public, max-age=0, must-revalidate" }
      ] }
  ]
}
```

---

## 十、故障排查

| 症状 | 原因与处理 |
|------|-----------|
| 打开是 404 | Pages 未开启，或分支/目录选错；确认 Source = `main` + `/ (root)`，并等够 1 至 2 分钟 |
| 页面能开但样式全无 | 资源路径问题；确认上传时保持了目录结构（`icons/` 是文件夹） |
| 页面正常但装不成 PWA | 必须是 **HTTPS** 且经浏览器访问；`file://` 双击打开无法安装。检查 manifest 是否 200 |
| 「添加到主屏幕」后打开是空白 | 多为 `sw.js` 缓存了旧版；改 `CACHE_VERSION` 重新部署，或清除站点数据后重装 |
| 断网后打不开 | 首次打开时必须联网一次让 SW 完成预缓存；检查 Application → Cache Storage 是否有条目 |
| `github.io` 打不开（407） | 公司代理拦截；换手机流量或其他网络试试 |
| 推送被拒（认证失败） | 用 Personal Access Token 代替密码，见第三章 |
