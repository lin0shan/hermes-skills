# OCR在密集表格上的局限性及对策

> 记录于 2026-05-11，处理苏宁2017装饰企业定额 XMD 截图时发现。

## 场景

未来清单计价软件（FutureSoft）的 `.xmd` 格式为加密二进制（`WLQDDMX`魔数），无法直接解析。用户截图41张定额表格，需要 OCR 提取数据。

## 测试结果

| OCR方案 | 表格识别 | 中文精度 | 数字识别 | 备注 |
|------|:---:|:---:|:---:|------|
| Windows OCR (winsdk) | ⚠️ 一般 | ✅ 好 | ❌ 散乱 | 免费，零配置。字符间有空格，列间数字混在一起 |
| Tesseract (chi_sim) | ✅ 好 | ✅ 好 | ✅ 好 | 已安装软件但缺中文语言包（15MB，所有镜像被墙） |
| marker-pdf | — | — | — | 此机器不可用（16GB内存不足） |
| Vision API | — | — | — | deepseek-v4-pro 不支持图片 |

## 截图质量影响

| 截图方式 | 效果 |
|------|------|
| 全窗口截图（含软件边框/工具栏） | ❌ UI元素严重干扰，标题行比数据行多 |
| 纯表格区域截图 | ⚠️ 明显改善，但密集列仍混在一起 |

## 可行的最终方案

1. **Tesseract + chi_sim** 是此场景最佳选择。需用户手动下载 15MB 文件放到 `C:\Program Files\Tesseract-OCR\tessdata\`。
   - 下载地址：`https://github.com/tesseract-ocr/tessdata/raw/main/chi_sim.traineddata`
2. 如果 Tesseract 不可用，接受 Windows OCR 的局限性，**只提取条目名称**，价格数据由用户人工补全。
3. 截图时用 Win+Shift+S 框选**纯表格区域**，避免窗口边框和工具栏。

## 已尝试过的下载镜像（全部失败）

- raw.githubusercontent.com → 被墙
- raw.gitmirror.com → DNS 解析失败
- ghproxy.com/net/moeyy.xyz → 超时/502
- cdn.jsdelivr.net → 连接超时
- mirrors.tuna.tsinghua.edu.cn → 只有 153 字节错误页面
- gitee.com/soon14/tessdata → 需要 Gitee 登录认证
- gitee.com/richthoffen/tessdata_best → 同上

唯一有效路径：用户手动浏览器下载（GitHub在中国大陆可通过镜像站如ghproxy访问，或用户可能已经配置了代理）。
