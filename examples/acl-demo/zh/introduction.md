<!-- @block: intro-title -->
### 1 引言 (Introduction)

<!-- @block: intro-p1 -->
筹备 ACL、EMNLP、NeurIPS 等顶会投稿时，作者往往需要在科学论点、实验证据与严格页数限制之间反复权衡。尽管现代大语言模型（Vaswani et al., 2017; Devlin et al., 2019; Brown et al., 2020）已经显著降低了英文润色门槛，但在聊天窗口与 LaTeX 编辑器之间频繁手动复制粘贴，极易导致引用错位、公式宏破坏以及修改记录丢失。

<!-- @block: intro-p2 -->
为解决这一痛点，本示例模板通过轻量级注释标记（Markdown 中使用 `<!-- @block: id -->`，LaTeX 中使用 `% @block: id`）将每一章节拆分为配对的结构化双语块对齐单元。每个块都作为编辑、待同步改动追踪与划词批注的稳定锚点，让作者与 AI 助手都能在不破坏文档结构的前提下确定性地完成双语同步修订。

<!-- @block: intro-p3 -->
具体而言，本示例展示了三项核心实践：（1）维护 `zh/*.md` 与 `sections/*.tex` 之间的 1:1 块级对应关系；（2）利用存储在 `studio/annotations.json` 中的划词高亮批注记录精细修改意见；（3）结合 `latexmk -synctex=1` 编译，实现中文稿、LaTeX 源码与渲染 PDF 之间的三向联动滚动。
