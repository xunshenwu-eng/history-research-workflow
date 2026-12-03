# 借鉴与致谢

本项目为独立实现的历史教学研究工作流原型。在设计与实现过程中，参考了以下项目、平台和工作流思路；相关名称、商标与代码分别归其所有者所有。

## 核心借鉴

### DeepTutor

- 项目：https://github.com/HKUDS/DeepTutor
- 借鉴内容：本地智能辅导、RAG 检索、WebSocket 流式对话、会话与来源追踪的整体思路。
- 实现关系：本项目通过 DeepTutor 的 REST 与 WebSocket 接口进行适配，**未复制 DeepTutor 源码**，也不是 DeepTutor 的官方分支或衍生版本。

### Obsidian

- 项目：https://obsidian.md
- 借鉴内容：以本地 Markdown 文件作为知识源、通过双链与标签组织研究资料的思路。
- 实现关系：本项目实现了一个独立的只读 Markdown 桥接服务，不依赖 Obsidian 应用本体，也不读取其私有配置。

### StepThesis 科研助力计划

- 平台：https://platform.stepfun.com/stepthesis
- 借鉴内容：科研助力工作流强调的研究过程拆解、资料组织、阶段推进与成果反馈。
- 实现关系：本项目不是阶跃星辰官方产品，也未使用其私有接口或未公开资料。

## 评估或参考的专项开源项目

| 项目 | 定位 | 与本项目的关系 |
|---|---|---|
| [AnythingLLM](https://github.com/Mintplex-Labs/anything-llm) | 轻量自托管知识库 | 作为简化 RAG 部署的备选方案评估 |
| [RAGFlow](https://github.com/infiniflow/ragflow) | 复杂文档与扫描件理解 | 作为大量史料 PDF 前置解析的补充方案评估 |
| [LightRAG](https://github.com/HKUDS/LightRAG) | 图增强检索 | 作为人物、事件、地点关系检索的补充方案评估 |
| [WeKnora](https://github.com/Tencent/WeKnora) | 知识库与文档理解 | 作为中文资料组织与检索的补充方案评估 |
| [eScriptorium](https://github.com/UB-Mannheim/escriptorium) | 手稿与古籍 HTR | 作为手写史料预处理层的补充方案评估 |

## 声明

- 本项目未打包、复制或分发上述第三方项目的源码。
- 第三方项目的使用应遵守其各自许可证。
- 本项目中的示例数据为演示用途，不代表真实课题、真实师生或真实史料结论。
- 如本声明遗漏了应归属的来源，欢迎通过 Issue 提出补充。
