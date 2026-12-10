# Structure-Aware Bilingual Drafting for Scientific Writing: An ACL-Style Example Template

在用母语构思论点并撰写英文学术会议论文时，研究者的注意力往往分散在零散的翻译笔记、原始 LaTeX 源码和编译后的 PDF 之间。这篇 ACL 风格的示例论文演示了一种以段落级 `@block` 标识符为核心的结构化双语写作工作流。通过共享的块级锚点将中文 Markdown 对照稿、英文 LaTeX 源码与编译后的 PDF 页面精准对齐，作者可以直接在中文视图中打磨论点、通过划词批注向 AI 助手下达精细修改意见，并借助一键 `latexmk` 编译实时核对最终排版。

### 1 引言 (Introduction)

筹备 ACL、EMNLP、NeurIPS 等顶会投稿时，作者往往需要在科学论点、实验证据与严格页数限制之间反复权衡。尽管现代大语言模型（Vaswani et al., 2017; Devlin et al., 2019; Brown et al., 2020）已经显著降低了英文润色门槛，但在聊天窗口与 LaTeX 编辑器之间频繁手动复制粘贴，极易导致引用错位、公式宏破坏以及修改记录丢失。

为解决这一痛点，本示例模板通过轻量级注释标记（Markdown 中使用 `<!-- @block: id -->`，LaTeX 中使用 `% @block: id`）将每一章节拆分为配对的结构化双语块对齐单元。每个块都作为编辑、待同步改动追踪与划词批注的稳定锚点，让作者与 AI 助手都能在不破坏文档结构的前提下确定性地完成双语同步修订。

具体而言，本示例展示了三项核心实践：（1）维护 `zh/*.md` 与 `sections/*.tex` 之间的 1:1 块级对应关系；（2）利用存储在 `studio/annotations.json` 中的划词高亮批注记录精细修改意见；（3）结合 `latexmk -synctex=1` 编译，实现中文稿、LaTeX 源码与渲染 PDF 之间的三向联动滚动。

### 2 方法 (Method)

在 PaperWriter 项目中，每个章节 $s \in \mathcal{S}$ 均由有序的块序列 $B_s = \{(b_i, z_i, e_i)\}_{i=1}^{n_s}$ 组成，其中 $b_i$ 为唯一块标识，$z_i$ 为 `zh/<s>.md` 中的中文 Markdown 文本，$e_i$ 为 `sections/<s>.tex` 中对应的英文 LaTeX 源码。每当作者在本地编辑 $z_i$ 时，后端会将其与同步基线 $\hat{z}_i$ 比对，并在 $z_i \neq \hat{z}_i$ 时自动将该块标记为「待同步 EN」。

**图 1 (`figures/workflow.png`)**：PaperWriter Studio 块级双语协作闭环示意图——中文编辑与划词批注驱动 AI 确定性同步 LaTeX 源码并重新编译 PDF。

如图 1 所示，作者还可以直接在任意中文段落中划选原文片段并添加结构化批注，记录引用文本、修改意见与处理状态（`open` / `resolved`）。点击顶部「复制 AI 同步指令」按钮，即可将当前项目路径、所有待同步改动和未处理批注打包为一条标准提示词发送给 AI 编程助手。AI 完成双语改写、重新编译 `main.pdf` 并回写 `resolution_note` 后，切回 PaperWriter 窗口即可自动从磁盘刷新最新内容。

### 3 实验 (Experiments)

为展示学术表格与排版效果，表 1 对比了传统零散翻译流程、常规在线 LaTeX 编辑器与 PaperWriter Studio 本地块级双语工作台在核心能力上的差异。

**表 1**：典型学术论文写作方案的能力对比（示例表格，涵盖 1:1 双语块对照、AI 划词批注、本地离线隐私、三向 SyncTeX 联动与零第三方运行依赖）。

由于本地编译采用 `latexmk -pdf -synctex=1 -outdir=build main.tex`，所有中间编译产物都隔离在 `build/` 目录中，生成的 `main.pdf` 通过 HTTP Range 分片流式提供给内置离线 PDF.js 渲染器。即便项目尚未生成 `.synctex.gz`，前端也会自动提取 PDF 页面文本几何位置，实现中文、LaTeX 与 PDF 三栏平滑联动。

### 4 相关工作 (Related Work)

现有科研写作工具涵盖云端协同 LaTeX 平台、本地 IDE 插件及文献管理软件。近年来预训练语言模型（Devlin et al., 2019; Brown et al., 2020）推动了交互式学术润色的发展，但大多数工具仅面向非结构化纯文本，或局限于纯英文 LaTeX 源码内部。PaperWriter Studio 在不改变原有 LaTeX 工具链的前提下，引入显式双语块对齐层与基于本地 JSON 文件的批注协议，使任意外部 AI 编程助手都能稳定参与论文迭代。

### 5 结论 (Conclusion)

本示例项目展示了如何将标准 ACL 风格的 LaTeX 工程与中文 Markdown 分段块配对，实现高效双语写作与 AI 协同修订。你可以自由修改任意段落、尝试划词添加新批注、切换三种视图布局，或随时在左侧「项目库」中新建/关联你自己的真实论文目录。

### 局限性 (Limitations)

本文档仅作为功能演示与入门示例模板，不包含真实实验评测数据。准备正式投稿 ACL Rolling Review (ARR) 或其他会议时，请下载对应年份的官方 `acl.sty` 模板文件并遵循最新的格式规范。
