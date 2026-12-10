<!-- @block: exp-title -->
### 3 实验 (Experiments)

<!-- @block: exp-p1 -->
为展示学术表格与排版效果，表 1 对比了传统零散翻译流程、常规在线 LaTeX 编辑器与 PaperWriter Studio 本地块级双语工作台在核心能力上的差异。

<!-- @block: exp-table -->
**表 1**：典型学术论文写作方案的能力对比（示例表格，涵盖 1:1 双语块对照、AI 划词批注、本地离线隐私、三向 SyncTeX 联动与零第三方运行依赖）。

<!-- @block: exp-p2 -->
由于本地编译采用 `latexmk -pdf -synctex=1 -outdir=build main.tex`，所有中间编译产物都隔离在 `build/` 目录中，生成的 `main.pdf` 通过 HTTP Range 分片流式提供给内置离线 PDF.js 渲染器。即便项目尚未生成 `.synctex.gz`，前端也会自动提取 PDF 页面文本几何位置，实现中文、LaTeX 与 PDF 三栏平滑联动。
