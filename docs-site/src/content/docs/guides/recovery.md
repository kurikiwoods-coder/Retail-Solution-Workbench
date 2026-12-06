---
title: 备份与恢复数据
description: 创建并核验 SQLite 快照，将备份恢复到新的数据目录。
---

完成 [Windows 安装](../../start/installation/)后，在应用源码根目录运行命令。选用私有备份位置和新的恢复数据目录。可先用合成文档跟做[备份与恢复教程](../../tutorial/backup-recovery/)。

数据库命令默认使用简体中文显示操作错误。添加 `--locale en-US` 可以切换为英文。成功输出的 JSON 字段在两种语言下相同。

## 创建并检查备份

```powershell
$python = './.runtime/python/python.exe'
& $python -B -m apps.api check --data-dir ./workbench-data
& $python -B -m apps.api backup --data-dir ./workbench-data --destination ./backups/pilot.sqlite3
```

将 `pilot.sqlite3` 与 `pilot.sqlite3.sha256` 放在一起。命令通过 SQLite 备份 API 创建快照，检查快照并计算摘要。命令先发布旁车，再发布数据库，并拒绝覆盖任一文件。若中断后只有旁车，下次备份请选择新的文件名。摘要用于核验文件完整性，无法证明备份创建者身份。两份文件的隐私保护级别与原数据相同。快照包含 SQLite 中已上传的知识附件和已保存的工件字节，另存的源文件与下载文件需要单独备份。

## 恢复并检查副本

```powershell
& $python -B -m apps.api restore --source ./backups/pilot.sqlite3 --data-dir ./restored-pilot
& $python -B -m apps.api check --data-dir ./restored-pilot
./scripts/start-windows.ps1 -DataDir ./restored-pilot -Port 8766
```

恢复命令对旁车执行有界读取，将数据库复制到暂存区，校验 SHA-256，检查并迁移暂存库，再写入正式恢复路径。目标数据目录必须不存在。打开 [http://127.0.0.1:8766/](http://127.0.0.1:8766/) 检查项目和记录。若上传过知识附件，重跑已知查询并核对文档和修订。恢复失败时先阅读 CLI 错误，核对备份与旁车是否配对。

核验：[备份和恢复源码](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/backup.py) · [数据库检查](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/database.py) · [摘要回归](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/test_backup_sidecar.py) · [方案与恢复用例](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/test_m08_solutions.py)
