# M01 Windows 浏览器验收

[English](README.md)

安装锁定的后端环境并构建前端后运行此套件。从仓库根目录在 PowerShell 中执行：

~~~powershell
npm --prefix tests/browser ci --ignore-scripts
npm --prefix tests/browser run m01 -- <full-python-exe> <full-edge-exe> <evidence-directory>
~~~

将占位符替换为已安装的 Python 环境、Edge 浏览器的完整路径及专用证据目录。测试程序在本机回环地址上依次启动两个独立的 FastAPI 进程，并复用同一个临时实例目录。程序通过界面创建两个合成项目，重启后以新的浏览器会话准确比对保存的名称。程序验证导航、键盘焦点和关闭操作、项目选择、主题及重新加载后的本地化内容。截图保存到指定的证据目录。

测试程序拦截两个浏览器上下文发起的非预期来源请求及 WebSocket，检查所测流程中的响应与页面错误。覆盖范围限于这些流程的页面请求。操作系统、浏览器后台流量以及服务端请求超出该拦截范围。使用已安装的 Edge 即可运行。

## M02 验收

使用同一个已安装的运行时及已构建的前端。各命令均顺序启动两个 FastAPI 进程，创建临时数据库，并在运行结束后移除该数据库。

~~~powershell
npm --prefix tests/browser run m02:api -- <full-python-exe> <evidence-directory>
npm --prefix tests/browser run m02 -- <full-python-exe> <full-edge-exe> <evidence-directory>
~~~

HTTP 套件验证生命周期变更、同一项目内的可见性、跨项目利益相关方读写被拒绝、修订冲突、归档保留及重启后的数据一致性。浏览器套件创建两个客户与两个项目，使用不同的项目范围和利益相关方，检查独立的项目详情，并验证浏览器与服务重启后的归档可见性。同时为代表性的英文和简体中文界面保存截图与 SHA-256。使用独立的证据目录运行 M01 套件，检查回归。

## M03 验收

~~~powershell
npm --prefix tests/browser run m03:api -- <full-python-exe> <evidence-directory>
npm --prefix tests/browser run m03 -- <full-python-exe> <full-edge-exe> <evidence-directory>
~~~

HTTP 套件验证不可变的来源修订、稳定的证据定位、项目范围内的读写、未知与不适用答案的计分，以及更改量表权重后评估快照保持不变。浏览器套件在本机回环地址创建调研与成熟度记录，检查项目隔离和重启后的持久化，并截图记录来源及成熟度页面。

## M05 验收

~~~powershell
npm --prefix tests/browser run m05:api -- <full-python-exe> <evidence-directory>
npm --prefix tests/browser run m05 -- <full-python-exe> <full-edge-exe> <evidence-directory>
~~~

HTTP 套件端到端运行合成 Fixture A。浏览器套件创建财务测算及其计算修订，查看历史结果，批准报告，并逐个核对浏览器下载文件的字节数和 SHA-256 与记录一致。套件也验证草稿过期状态与简体中文标签。两套测试均使用临时回环实例。浏览器套件保存截图并拒绝非同源页面请求及 WebSocket。
