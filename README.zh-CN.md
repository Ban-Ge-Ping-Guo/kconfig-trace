# Kconfig Trace · 从请求追到最终配置

下载并解压完整仓库后，用浏览器在本地打开[新版工作区](studio/index.html)。调高示例里的 BUS 上限，对照模型与原构建记录。真实 Kconfig 重算请使用 Python 命令行。也可打开[原版界面](index.html)或在本地查看[架构图](studio/architecture.html)。

[English](README.md)　当 defconfig、板级片段和最终 .config 对同一配置项给出不同结果时，先保留每次显式写入的文件名、行号和顺序，再利用同一份 Kconfig 做反事实重算。可用于驱动集成、配置评审和构建日志附件。

![kconfig-trace in the browser](docs/preview.jpg)

## 本地试用

双击 `index.html`，依次选择「依赖限制」「片段覆盖」「只有最终文件」。前两例最终都是 m，第一例请求 y 但依赖最多到 m，第二例是后续片段直接改写成 m。点击第二例最后一次写入，可以看到只撤掉这行后会得到 y。仅有最终结果时不推断唯一原因。

浏览器能读取自己的片段并调整顺序，只跟踪显式写入。真实重算使用 Python 3.8 以上的命令行，在可信源码树下运行。可选依赖写在 `requirements-optional.txt` 中。安装在独立环境后试试下面的例子，再将输出导入网页。

```sh
python3 kconfig_trace.py SCOPE examples/base.config examples/limit.config --tree examples/Kconfig --kconfiglib --final examples/limited-final.config --output limited.json
```

显式传入空白或仅有注释的 defconfig 时，重算引擎会采用源码树的默认值。此时没有显式写入，重算结果仍可能为 y。若只提供 `--final`，程序只记录观察值，不进行重算或归因。源码树缺少被引用的文件时，命令行会报告错误。

浏览器支持 LF、CRLF 与 CR 行尾。导入报告时会检查写入顺序、最后请求与重算字段是否一致，不能验证报告的来源或补全构建环境。单个文件中的重复赋值与多个片段之间的改写分别提示。

若使用 Linux 内核原生工具，按英文文档提供同版已编译的 conf、源树入口、基准配置、按序片段与实际结果，保留构建所需的 ARCH、SRCARCH 等环境。重算时使用临时目录，不能替代厂商构建脚本。仅对可信源码和工具启用，Kconfig 可能调用外部命令。Buildroot BR2_ 前缀只支持文本追踪。

## 维护

`kconfig_trace.py` 处理文本、按最后出现的顺序合并并逐行省略重算。`replay.py` 管理 Kconfiglib 和原生 conf，`src/app.js` 提供时间线与报告查看器。重算最多支持目标符号 32 次写入。报告可能含文件名、符号和配置值，分享前检查。

运行 `python3 -m unittest -v`。安装可选依赖后可运行 8 项测试，覆盖空基准、缺失源码、32 次写入上限、互斥选择、带引号字符串和两条同终值路径。不装 Kconfiglib 时跳过相应 3 项。将 `KCONFIG_TRACE_CONF` 设为可信的 conf 可执行文件绝对路径后，可运行第 9 项原生集成测试。两个示例已在 WSL Ubuntu 20.04 上用内核 5.4.0-26 的 conf 复核。后续可加入环境清单、不同内核版本原生回放对照和单独的 Buildroot 求值适配。
