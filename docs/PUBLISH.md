# 发布到插件市场

插件市场（「发现」标签页）读取的是**独立托管的索引 JSON**，索引里列出的每个版本再指向 npm 包或 Git 仓库。因此上线分两步：发布包 → 托管索引。

> 当前环境状态：代码与发布物已就绪，但本机网络无法访问 `registry.npmjs.org`，也没有 npm 凭据，因此实际发布需要在联网环境中完成。

## 第一步：发布 npm 包

1. 登录 npm（任选其一）：
   ```sh
   npm login
   # 或写入 token 到 ~/.npmrc：
   # //registry.npmjs.org/:_authToken=你的token
   ```
2. 在插件目录执行：
   ```sh
   pnpm publish --access public
   ```
3. 确认包名 `dsh-quick-phrases` 未被占用；如被占用，改 `package.json` 的 `name` 与索引里的 `name`。
4. 发布后确认版本 `0.2.0` 可安装：
   ```sh
   pnpm view dsh-quick-phrases@0.2.0 version
   ```

## 第二步：托管索引

1. 把 `market/` 目录整体上传到任意静态主机，例如 GitHub Pages、GitLab Pages 或对象存储：
   ```
   market/
   ├── index.json
   └── icons/icon.svg
   ```
2. 确认索引 URL 匿名可访问、返回 2xx 且不重定向，例如：
   ```
   https://your-host.example/dsh-quick-phrases/index.json
   ```
3. 索引里的 `icon` 是相对路径 `icons/icon.svg`，会相对索引 URL 解析，因此不要改动目录结构。

## 第三步：在 DSH 中添加索引源

1. 打开 **插件**，在「实验性插件」下启用「自定义插件索引」。
2. 切到 **发现**，点击 **添加索引源**，填入索引 URL。
3. 搜索「快捷短语」，确认来源后安装。

## 索引格式要点

- `format` 必须为 `1`。
- `title`、`description` 的本地化对象必须包含 `en`。
- `versions[].publishTimestamp` 是 Unix 秒。
- `source.type` 为 `npm`（可带 `registry`）或 `git`（需要公开仓库 URL + 40 位 commit）。
- `engines.dsh` 应和 `package.json` 一致；本包为 `>=0.2.0 <0.3.0`。

## 备选：不发布 npm

如果暂时不想发 npm，可以：

- 把插件推送到公开 Git 仓库，索引版本改用：
  ```json
  { "type": "git", "url": "https://github.com/you/dsh-quick-phrases", "commit": "<40位SHA>", "path": "" }
  ```
  或直接让用户本地安装：`dsh plugin --profile desktop add github:you/dsh-quick-phrases`。
- 注意 Git 发布需要保证仓库内 `package.json` 的非私有、`dsh.bundle` 声明完整；TypeScript 包还需 `prepare` 构建脚本。

## 发布前检查清单

- [ ] `package.json` 版本与索引一致（0.2.0）
- [ ] `dsh.bundle.patch` 指向存在的文件
- [ ] `files` 包含运行所需全部文件
- [ ] `engines.dsh` 与索引一致
- [ ] 图标可访问且不超过 32 KiB
- [ ] `README.md`、`CHANGELOG.md`、`docs/` 已更新
