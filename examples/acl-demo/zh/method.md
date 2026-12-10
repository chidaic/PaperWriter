<!-- @block: method-title -->
### 2 方法 (Method)

<!-- @block: method-p1 -->
在 PaperWriter 项目中，每个章节 $s \in \mathcal{S}$ 均由有序的块序列 $B_s = \{(b_i, z_i, e_i)\}_{i=1}^{n_s}$ 组成，其中 $b_i$ 为唯一块标识，$z_i$ 为 `zh/<s>.md` 中的中文 Markdown 文本，$e_i$ 为 `sections/<s>.tex` 中对应的英文 LaTeX 源码。每当作者在本地编辑 $z_i$ 时，后端会将其与同步基线 $\hat{z}_i$ 比对，并在 $z_i \neq \hat{z}_i$ 时自动将该块标记为「待同步 EN」。

<!-- @block: method-fig -->
**图 1 (`figures/workflow.png`)**：PaperWriter Studio 块级双语协作闭环示意图——中文编辑与划词批注驱动 AI 确定性同步 LaTeX 源码并重新编译 PDF。

<!-- @block: method-p2 -->
如图 1 所示，作者还可以直接在任意中文段落中划选原文片段并添加结构化批注，记录引用文本、修改意见与处理状态（`open` / `resolved`）。点击顶部「复制 AI 同步指令」按钮，即可将当前项目路径、所有待同步改动和未处理批注打包为一条标准提示词发送给 AI 编程助手。AI 完成双语改写、重新编译 `main.pdf` 并回写 `resolution_note` 后，切回 PaperWriter 窗口即可自动从磁盘刷新最新内容。
