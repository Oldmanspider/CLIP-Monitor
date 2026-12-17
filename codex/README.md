# CLIP Monitor · Codex Windows 版

桌面悬浮窗 1.4 在 Windows x64 上显示本机 CLIProxyAPI 的 5 小时和每周剩余额度、消耗趋势与预计恢复时间。可直接运行，也可以通过 Codex 本地插件打开。插件清单沿用 1.0.0 版本号。

![模拟额度数据下的小窗展开与收起](CLIP-Transition.gif)

## 安装

1. 下载或克隆 `codex-desktop-wpf` 分支，把整个 `codex` 目录保存在固定位置。保留 `.agents`、`.codex-plugin` 和 `.mcp.json` 等隐藏项。下列命令均在该目录执行。
2. 准备 Windows x64、.NET Framework 4.8、Node.js 22 或更高版本，并启用本机 CLIProxyAPI v8 管理接口。确保 `node --version` 能返回版本号。
3. 在 Windows 用户环境变量中设置下表所列配置，重新打开需要读取配置的应用。只在可信的本机环境使用，同一用户的其他进程也可能读取环境变量。请勿把密钥提交到仓库、发到聊天或写进命令行参数。
4. 双击 `plugins\clip-monitor\CLIPMonitor.exe`。也可先按文末说明从源代码构建。首次启动后，预计续航需要积累有效样本才会显示。

| 环境变量 | 用途 |
| --- | --- |
| `CLIP_MONITOR_KEY` | 必填，填写自己的本机 CLIP 管理密钥，省略 `Bearer ` 前缀。 |
| `CLIP_MONITOR_URL` | 默认 `http://127.0.0.1:8317`，只允许更换本机端口。 |
| `CLIP_MONITOR_INTERVAL` | 采样间隔，默认 60 秒，可设为 30 至 3600 秒。 |

### 接入 Codex

使用支持本地插件的 Codex CLI，在本目录运行以下命令。

```powershell
codex plugin marketplace add .
codex plugin marketplace list
```

在桌面端的“CLIP 本地插件”市场安装并启用 **CLIP Monitor**。如已安装旧版，先检查 `clip-local` 指向的目录，再更新插件缓存或重新安装。仅在本地会话中使用。

| 工具 | 用途 |
| --- | --- |
| `show_clip_monitor` | 在 Windows 上启动或唤回独立悬浮窗。其他平台保留原有 MCP Apps 面板，需要客户端支持。 |
| `get_clip_status` | 读取最近采样。 |
| `refresh_clip_status` | 请求新样本。 |

### 随 Codex 启动（可选）

在当前 Windows 用户下运行以下命令安装计划任务。脚本默认指向此目录中的程序，移动目录前请先移除任务。

```powershell
.\codex-start.ps1 -Action Install
.\codex-start.ps1 -Action Status
```

任务监听 Windows 的 AppModel 事件 201，匹配 `OpenAI.Codex_2p2nqsd0c76g0!App`。在支持该事件的桌面版本上，启动 Codex 约两秒后会打开悬浮窗。重复触发会保留已有窗口的状态。只运行命令行不会触发。可在 Codex 桌面端运行期间用 `.\codex-start.ps1 -Action Test` 手动验证。

## 操作与退出

- 拖动标题栏、空白处或胶囊调整位置。单击胶囊展开，点击向上箭头或按 Esc 收起。动画中可反向切换。
- 图钉切换置顶，齿轮打开布局、配色和透明度设置。按 F5 刷新。
- 点击 × 隐藏到系统托盘，继续采样。单击托盘图标切换显示状态。Windows 决定图标显示在时钟旁还是折叠菜单内。
- 右键面板或托盘图标选择“退出 CLIP Monitor”，也可按 Alt + F4。关闭 Codex 后悬浮窗仍可独立运行。

## 数据与卸载

窗口通过标准输入输出与本机 Node.js 进程通信。查询工具返回的汇总信息可能进入模型上下文。采样历史保存在 `%USERPROFILE%\.clip-monitor\codex`，外观和位置保存在 `%LOCALAPPDATA%\CLIP Monitor\window.json`。

如已安装启动任务，先运行 `.\codex-start.ps1 -Action Remove`。从托盘退出程序，再在 Codex 中禁用并卸载插件。用 CLI 注册的本地市场可通过 `codex plugin marketplace remove clip-local` 移除。卸载后本地偏好、历史和环境变量仍会保留。

## 构建与测试

在 Windows x64 上使用 PowerShell 7 和 .NET Framework 4.8 编译器。构建前请退出从该目录运行的实例。构建会覆盖随附的可执行文件。

```powershell
.\build.ps1
node --test --test-isolation=none test/plugin.test.mjs
.\test\drag.ps1
.\test\stability.ps1
.\test\stability.ps1 -Transparency 60
.\test\motion.ps1
.\test\render.ps1
```

在交互桌面运行 `powershell.exe -NoProfile -STA -File .\test\native.ps1` 可通过透明测试窗口检查原生拖动、托盘注册和隐藏恢复。测试使用模拟数据。预览图可用 `.\test\motion.ps1 -Preview` 和安装了 Pillow 的 Python 运行 `test/preview.py` 重新生成。
