# @sophiadata-ai/dsh-native-cli

DSH Web 的实验性原生 CLI 终端预览（Windows x64）。在空白 Session 的官方预设名册中选择“Claude / Codex / Agy · 原生终端（实验）”，中央内容区会打开该会话对应的真实本机 CLI TUI。

这是独立的终端工作台预览，**不是 DSH Agent 运行时**：它不替换 DSH 的 `agent/request`，不提供 DSH 工具、模型路由、共享历史或审批审计。Claude Code、Codex 或 Agy 继续拥有自己的循环、工具、设置与本机登录态。

## 安装

要求：Windows x64、Node.js 22 或更高、DSH 版本提供本预览使用的公开插件 API，并已安装并登录至少一个受支持的 CLI（`claude`、`codex` 或 `agy`）。

```sh
dsh plugin --profile desktop add @sophiadata-ai/dsh-native-cli
```

按 DSH 的提示完成必要的重启或刷新后，新建空白会话，在官方预设选择器中选择对应 CLI 的“原生终端（实验）”条目。只会在该空白会话中为该可用 CLI 启动真实 PTY；不会接管已有非空会话或其他同名预设。

卸载：

```sh
dsh plugin --profile desktop remove @sophiadata-ai/dsh-native-cli
```

## 功能

- 通过 DSH 官方预设名册进入真实本机 CLI TUI，保留原生键盘输入、输出与确认后的终端尺寸调整。
- 高频输入的首键立即发送；上一笔写入未确认期间的后续按键按原顺序合批，减少连续敲键、长按退格时的往返排队。单次超过 64K 字符的输入同样按序切片，每批不越界且不拆开 UTF-16 代理对；整次输入在最后一批写入确认后才完成。终端输出通过直连订阅交给 xterm 拉取，不再为每个输出块触发 React 重渲染；旧订阅消费者仍可回退接收输出通知。
- 当前会话归属、切换/回收确认、按会话保存的失败提示与显式重试；健康界面不添加永久工具栏。
- 原生终端会话接入 DSH 官方右侧文件栏：进入原生会话时通过 DSH 自己的 `files` 页打开目录树/搜索/预览侧栏，切回普通 Agent 会话时恢复官方对话；不新增或替代 DSH 的文件管理界面。官方 `files` 页本身是只读浏览/预览，不提供新建、重命名、编辑或删除文件。
- 找回被隐藏的原生会话：DSH 只显示当前一条空白新会话，所以切走或关闭原生终端视图后，原会话不会出现在常规列表里。插件发现同一账号仍有非当前、未归档的 `native-cli-*` 空白会话时，才在官方侧栏底部显示“原生终端会话”入口；无隐藏会话时不渲染。仅当 DSH 公开的会话清单、导航与归档服务均可用时注册；归档服务不可用时不显示入口，避免把可能已归档的会话重新列出。入口与官方底部其他动作共享宽度：有足够容量时显示标签，入口较多或侧栏折叠为轨道时自动收为带数量角标的终端图标。点选通过 DSH 公开的 `uiWorkspace.openSession` 回到精确的 Session：Host 仍保留该终端时继续显示同一个真实运行中终端；终端已结束或宿主重启后则按该会话的原生预设启动本机 CLI。入口只读取公开会话清单的预设、目录、时间与 Host 终端状态，不读取或展示终端内容，不伪造 DSH 消息、标题或非空状态。
- 原生终端剪贴板：`Ctrl+Shift+C` / `Ctrl+Insert`（macOS `⌘C`）复制选区，`Ctrl+Shift+V` / `Shift+Insert`（macOS `⌘V`）粘贴；`Ctrl+C` 仍交给 CLI 中断。
- 本地查找：`Ctrl+Shift+F`（macOS `⌘F`）打开，支持自动折行与中文宽字符，`Enter` / `Shift+Enter` 前后跳转，`Esc` 关闭并归还终端焦点。查找只操作本地 xterm 选区，不向 PTY 发送查询。

## 边界与限制

- 本包是实验、非生产预览；云 CI 和 jsdom+xterm 回归不等于真实 DSH Desktop、真实 CLI 输出、输入法、焦点或像素验收。
- 当前只加载 Windows 原生 PTY 适配；其他平台的交互适配尚未验证。
- 不读取、复制或输出 CLI 凭据，不写入真实凭据测试数据；沿用各 CLI 自己的本机配置与权限策略。
- 不是把 DSH Agent 的执行循环换成 CLI；这类会话运行时接管需要额外的上游公开接口。
- native-cli 会话在 DSH 中始终是 blank、无标题的终端容器，真正对话在 CLI 自己的本机历史里；找回入口只是让该容器会话重新可见和打开，不会把原 CLI 对话文本导入 DSH，也不自动续接已结束的 CLI 对话。不要在插件仍持有运行中终端时反复重装/热重载，更新会释放旧终端进程。

完整验证范围与已知未实机项目见仓库中的 [verification.md](https://github.com/SophiaData/dsh-native-cli/blob/main/docs/verification.md)（分支构建可能对应相应提交的文档）。
