---
title: 演练备份与恢复
description: 备份包含合成附件的 SQLite 项目，并在新目录中验证项目数据与附件均能恢复。
---

在已安装的源码目录下，使用新的合成数据库和未占用的端口。以下命令要求数据目录 `./recovery-lab-data`、恢复目录 `./recovery-lab-restored` 和备份文件名可用。

## 创建带附件的项目

1. 在 PowerShell 7 中运行 `./scripts/start-windows.ps1 -DataDir ./recovery-lab-data -Port 8765`，然后[打开应用](http://127.0.0.1:8765/)。打开**项目**，创建并进入名为 **Recovery drill** 的项目。
2. 在同一源码目录打开第二个 PowerShell，创建下列可信合成文本文件：

   ```powershell
   Set-Content -LiteralPath ./recovery-drill.txt -Value 'The stockroom uses a blue marker for open receiving discrepancies.' -Encoding utf8NoBOM
   ```

3. 在项目中打开**知识库**，选择**上传文档**。文档标题填 **Recovery note**，选择 `recovery-drill.txt`，保持模型授权未勾选。搜索 `stockroom`，确认结果指向 **Recovery note** 并包含示例句。按 Ctrl+C 停止服务，保留源数据。

## 备份并核对散列

从源码根目录运行以下命令。

```powershell
$python = './.runtime/python/python.exe'
& $python -B -m apps.api check --data-dir ./recovery-lab-data
& $python -B -m apps.api backup --data-dir ./recovery-lab-data --destination ./recovery-lab-backups/drill.sqlite3
$declared = (Get-Content -Raw -LiteralPath ./recovery-lab-backups/drill.sqlite3.sha256).Trim()
$measured = (Get-FileHash -LiteralPath ./recovery-lab-backups/drill.sqlite3 -Algorithm SHA256).Hash
if ($declared -ne $measured) { throw 'Backup digest mismatch' }
```

SQLite 副本包含上传文档、索引及已保存的版本化导出原始字节。将 `drill.sqlite3` 与对应的 `.sha256` 文件一起私下保存。原始本地文件和另存的导出文件需各自保管。旁车文件用于检查文件完整性。

## 恢复到新目录

```powershell
& $python -B -m apps.api restore --source ./recovery-lab-backups/drill.sqlite3 --data-dir ./recovery-lab-restored
& $python -B -m apps.api check --data-dir ./recovery-lab-restored
./scripts/start-windows.ps1 -DataDir ./recovery-lab-restored -Port 8766
```

备份和恢复验证的 `integrity` 与 `foreign_keys` 都应显示 `ok`。[打开恢复后的应用](http://127.0.0.1:8766/)，选择 **Recovery drill**，在**知识库**中重新搜索 `stockroom`。对照文档标题、文本与版本。练习完成后停止服务。日常操作可参考[备份和恢复数据](../../guides/recovery/)。

<img src="../../product/retailforge/backup-recovery.webp" alt="恢复后的 08J 工作区项目列表显示合成的收货项目" width="1360" height="907" loading="lazy">

截图来自另一次使用合成数据的原版至 08J 迁移检查。已核验的兼容范围见[版本对照](../../project/versions/)。

验证见[附件存储迁移](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0012_knowledge.sql) · [备份和恢复实现](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/backup.py)。
