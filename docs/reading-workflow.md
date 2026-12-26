# Cerebr 阅读功能的维护与回归检查

本地功能分支为 `feature/reading-workflow`，起点为官方 `v2.6.78`（`fc3956b`）。`upstream` 指向官方仓库，`origin` 指向个人仓库。

## 使用方式

- 在普通网页上右键选择“用 Cerebr 总结此页”。选中文字后可以右键总结选区，也可以在划词工具的更多操作中选择总结或翻译。上述操作立即在独立对话中发送。只想先编辑时，选择“添加到对话”。
- 网页来源在提问下方显示，点击链接可回到原文。输入框上的标签控制后续提问。消息记录保存网页标题和网址，不复制整篇正文。来源相同时只在第一次展示。没有记录来源的旧消息不做推断。
- 普通对话默认在首轮回答后通过同一 API 额外请求一次标题。仅发送首轮问答的文本片段，每条最多 350 个 UTF-16 代码单元。偏好设置可关闭自动命名、指定同一连接下的标题模型，以及选择是否保留网页原题。手动改名优先。对话列表右键可以显式请求重新命名。
- 新建连接时自行填写服务商地址。模型列表读取失败时可以重试，或在高级设置中手动填入模型名。

## 同步上游

工作区干净时，先执行 `git fetch upstream`，然后在功能分支执行 `git merge upstream/main`。合并冲突时检查下表中的调用点。项目源码和两份清单是修改入口，`dist/` 由构建生成。

| 功能 | 独立实现 | 上游接入点 |
| --- | --- | --- |
| 右键总结 | `src/host/background/reading-menu.js`、`src/app/reading-commands.js` | 两份 manifest 的 contextMenus 权限、后台注册、内容脚本打开浮窗、session 启动及划词操作 |
| 标题 | `src/runtime/chat/ai-title.js` | chat-pipeline 首轮成功回调、session、对话列表菜单、偏好设置 |
| 来源 | `src/runtime/chat/reading-sources.js` | chat-pipeline 接受发送时写入，Messages 展示。选区消息重新生成时也跳过整页提取 |
| 窄屏与浮窗 | `src/app/components/ReadingTools.jsx`、`styles/components/reading.css` | App、sidebar-drag、useComposerDraft、styles/main.css |
| API 连接 | `src/app/state/api-configs.js` | ApiSettings 的空地址和模型重试 |
| 界面文案 | `_locales/{en,zh_CN,zh_TW}/messages.json` | 搜索 `reading_` 以及 `base_url_placeholder` |

## 验证

1. 执行 `git submodule update --init --recursive`、`npm ci`、`npm run check`。单独验证阅读功能可运行 `npm test -- tests/reading-workflow.test.js tests/chat-pipeline.test.js tests/chat-navigation.test.jsx tests/session-shortcuts.test.js`。
2. 执行 `npm run build` 后重新加载原扩展目录并刷新测试网页。验证第一次唤起、浮窗已打开、浏览器原生侧栏三种状态。先写一份草稿，再右键总结，验证返回原对话仍能继续编辑。
3. 在正文和选区中放入不同的测试标记。确认整页总结包含正文，选区总结和翻译只带选区，重新生成也遵守同样规则。检查历史来源、多来源展开、点击回原文。
4. 用普通对话检查标题的开关、指定模型、生成中手动改名、切换对话、失败回退及刷新后保留。检查 360px、430px 的明暗主题、输入换行、拖动和关闭。
