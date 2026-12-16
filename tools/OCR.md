# 本地扫描件 OCR（可选）

适用于 Apple Silicon Mac、英文单栏印刷体扫描件。需要 Xcode Command Line Tools（可先运行 `xcode-select -p`）和主 Notebook 环境里的 PyMuPDF。工具通过 [Apple Vision](https://developer.apple.com/documentation/vision/recognizing-text-in-images) 在设备上识别图像。安装完依赖后可断网运行，无需额外下载 OCR 权重。

在项目根目录的 Notebook 中使用。请把文件放在本机 private 目录，选择尚未占用的输出名。

```python
from tools.scan_ocr import ocr_pdf
from engine.reader import analyse, highlight

source = "private/input.pdf"
searchable = "private/input.searchable.pdf"
report = ocr_pdf(source, searchable)
print(report["ocr_pages"])
result = analyse(searchable)  # 使用本机已安装的 MLX 模型
assert result["sha256"] == report["output_sha256"]
# 查看证据时用 highlight(searchable, result, "notice")，前提是该字段有命中。
```

也可单独运行。以下命令仅检查第 3–7 页，保留整本页序。

```bash
python tools/scan_ocr.py private/input.pdf private/input.searchable.pdf --start 3 --end 7
python -m unittest -v tools.test_scan_ocr
```

- 默认检查每页可提取文字，合并空白后不足 60 个字符才以 216 dpi 识别。仅单页图像经内存管道送给本地 Swift 程序。PDF 原件不会覆盖，输出保留全部页面。若输出 PDF 或同名报告已存在，请换新文件名。可通过 `min_chars` 调整阈值。
- `input.searchable.ocr.json` 保存原件和衍生件 SHA-256、从 1 开始的页码映射、页旋转、行框、识别分数和异常字符标记。行框按衍生页可见方向、左上角起算，单位为 PDF 点。旋转的稀疏页会先校正页面方向。分数来自 [Vision 的候选文本](https://developer.apple.com/documentation/vision/vnrecognizedtext)，不能当作字段正确率。
- 每行以 PDF 隐形文字模式 3 叠加。定位是近似的。模型命中只能证明引用与 OCR 文字层一致。**日期、货币、数字、否定词和各项条件必须回到原件图像人工核对**，包括高分行。扫描件生成的文字层不传递原文件的电子签名效力。
- 手写、双栏、复杂表格、混合文字和图片、字符较多但内容残缺的页可能漏识别或重复。无新增文本时状态为 `no_new_text_review`。加密文件、超 4,000 万像素页面或识别失败应由人工处理。不要把原件、搜索副本或审计文件加入公开网站。
