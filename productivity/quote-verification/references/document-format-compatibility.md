# 文档格式处理经验

## 格式兼容性速查

| 格式 | 工具 | 直接可读 | 变通方案 |
|------|------|:---:|------|
| PDF 文字版 | pymupdf | ✅ | — |
| PDF 扫描版 | marker-pdf OCR | ❌ 需OCR | 约10-30分钟(262页)，markdown输出 |
| .docx | python-docx | ✅ | — |
| .doc (老版) | python-docx | ❌ | 用户另存为 .docx |
| .docx 损坏 | python-docx | ❌ | Word打开 → 另存PDF → pymupdf |
| .xlsx | openpyxl | ✅ | — |
| 图片/截图 | vision_analyze | ✅ | — |

## OCR 稳定性

- marker-pdf 在 Windows 上可能因控制台窗口关闭而崩溃（exit code 3221225786 = STATUS_CONTROL_C_EXIT）
- 解决方案：重试，或改用 `marker` 命令（多文件批处理）
- 模型缓存在 `~/.cache/huggingface/`，失败后重试会断点续传
