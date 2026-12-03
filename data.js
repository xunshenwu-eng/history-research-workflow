(function (global) {
  const STAGES = [
    {
      id: "proposal",
      name: "课题立项",
      short: "立项",
      description: "把教学困惑收敛为可研究、可评价的课题。",
      input: "教学问题、学情观察、课标要求、已有实践",
      output: "课题申报书、研究问题清单、研究边界与计划",
      roles: ["项目负责人", "教研员"],
      gate: "立项评审"
    },
    {
      id: "collection",
      name: "史料与文献收集",
      short: "收集",
      description: "建立可追溯的史料、课标、教材与文献资料库。",
      input: "关键词、史料来源、文献数据库、课题问题",
      output: "资料目录、题录、来源链接、初步可信度标记",
      roles: ["史料文献专员", "项目负责人"],
      gate: "资料完整性检查"
    },
    {
      id: "annotation",
      name: "资料分类标注",
      short: "标注",
      description: "对资料进行主题、类型、观点、素养与用法标注。",
      input: "已收集资料、分类框架、编码规则",
      output: "标注集、主题聚类、证据—问题映射表",
      roles: ["史料文献专员", "研究助理"],
      gate: "标注一致性复核"
    },
    {
      id: "analysis",
      name: "研究问题分析",
      short: "分析",
      description: "围绕研究问题比较证据、形成假设并识别研究空白。",
      input: "标注资料、证据映射、课堂观察或学生作品",
      output: "问题分析矩阵、阶段结论、待验证假设",
      roles: ["项目负责人", "教研员"],
      gate: "研究结论评审"
    },
    {
      id: "design",
      name: "教学方案转化",
      short: "转化",
      description: "把研究结论转化为教案、任务单、量规与命题。",
      input: "阶段结论、教材位置、学情、评价要求",
      output: "教学方案、学习任务单、评价量规、命题草案",
      roles: ["教学设计师", "项目负责人"],
      gate: "方案可用性评审"
    },
    {
      id: "review",
      name: "成果评审与迭代",
      short: "迭代",
      description: "通过试教、评审与反馈持续修订研究成果。",
      input: "教学方案、课堂记录、学生反馈、评审意见",
      output: "评审记录、修订版本、结题材料、推广建议",
      roles: ["教研员", "项目负责人", "教学设计师"],
      gate: "成果结题评审"
    }
  ];

  const ROLES = [
    { id: "lead", name: "项目负责人", duty: "界定问题、统筹进度、对研究质量负责", color: "#315a7d" },
    { id: "researcher", name: "史料文献专员", duty: "检索、核验、分类标注与证据溯源", color: "#9a6b3f" },
    { id: "designer", name: "教学设计师", duty: "把研究结论转化为教案、任务与评价", color: "#6f5a8a" },
    { id: "reviewer", name: "教研员", duty: "立项评审、方案评审、成果评审与返工决策", color: "#a34f4f" },
    { id: "assistant", name: "研究助理", duty: "整理材料、录入数据、维护台账", color: "#4f7a6a" }
  ];

  const TASK_STATUS = {
    todo: { label: "未开始", tone: "slate" },
    doing: { label: "进行中", tone: "blue" },
    review: { label: "待评审", tone: "amber" },
    rework: { label: "需返工", tone: "red" },
    done: { label: "已完成", tone: "green" }
  };

  const RESOURCE_STATUS = {
    pending: { label: "待核验", tone: "amber" },
    verified: { label: "已核验", tone: "blue" },
    annotated: { label: "已标注", tone: "green" }
  };

  const QUESTION_STATUS = {
    open: { label: "待验证", tone: "slate" },
    analyzing: { label: "分析中", tone: "blue" },
    concluded: { label: "已形成结论", tone: "green" }
  };

  const DESIGN_STATUS = {
    draft: { label: "草稿", tone: "slate" },
    review: { label: "待评审", tone: "amber" },
    adopted: { label: "已采用", tone: "green" },
    revise: { label: "需修改", tone: "red" }
  };

  function seedState() {
    const projects = [
      {
        id: "P-2026-001",
        title: "统编初中历史“史料实证”素养的教学转化研究",
        field: "历史教学",
        level: "校本课题",
        owner: "陈老师",
        members: ["陈老师", "王老师", "李同学"],
        createdAt: "2026-11-02",
        dueDate: "2027-01-15",
        priority: "高",
        summary: "以八年级上册为范围，研究不同史料类型与任务设计如何促进学生史料实证素养发展。",
        tags: ["史料实证", "统编教材", "初中历史"],
        approvedStages: ["proposal", "collection", "annotation"]
      },
      {
        id: "P-2026-002",
        title: "乡土史资源融入初中历史课堂的路径研究",
        field: "乡土史教育",
        level: "区级教研",
        owner: "王老师",
        members: ["王老师", "陈老师", "张老师"],
        createdAt: "2026-11-10",
        dueDate: "2027-03-01",
        priority: "中",
        summary: "围绕开平煤矿、唐胥铁路等乡土史料，探索资源筛选、问题设计与课堂实施路径。",
        tags: ["乡土史", "地方史", "资源开发"],
        approvedStages: ["proposal"]
      },
      {
        id: "P-2026-003",
        title: "初中历史材料题错题归因与分层训练研究",
        field: "评价与命题",
        level: "教学改进",
        owner: "李老师",
        members: ["李老师", "陈老师"],
        createdAt: "2026-11-18",
        dueDate: "2027-02-20",
        priority: "中",
        summary: "基于学生材料题作答样本，识别概括、比较、解释与论证中的典型问题并设计分层训练。",
        tags: ["材料题", "错题分析", "分层教学"],
        approvedStages: []
      }
    ];

    const tasks = [
      { id: "T-001", projectId: "P-2026-001", stageId: "proposal", title: "整理教学问题与研究边界", owner: "陈老师", dueDate: "2026-11-05", status: "done", priority: "高", output: "立项申报书 v1.0" },
      { id: "T-002", projectId: "P-2026-001", stageId: "proposal", title: "完成立项评审", owner: "教研员", dueDate: "2026-11-08", status: "done", priority: "高", output: "立项评审意见" },
      { id: "T-003", projectId: "P-2026-001", stageId: "collection", title: "检索史料实证相关文献", owner: "李同学", dueDate: "2026-11-16", status: "done", priority: "高", output: "文献题录 18 条" },
      { id: "T-004", projectId: "P-2026-001", stageId: "collection", title: "整理教材中的史料栏目", owner: "陈老师", dueDate: "2026-11-18", status: "done", priority: "中", output: "教材史料清单" },
      { id: "T-005", projectId: "P-2026-001", stageId: "annotation", title: "建立资料分类与编码规则", owner: "李同学", dueDate: "2026-11-22", status: "done", priority: "高", output: "编码手册 v1.0" },
      { id: "T-006", projectId: "P-2026-001", stageId: "annotation", title: "完成首批资料标注", owner: "李同学", dueDate: "2026-11-28", status: "done", priority: "中", output: "标注集 A" },
      { id: "T-007", projectId: "P-2026-001", stageId: "analysis", title: "比较不同史料任务的学生表现", owner: "陈老师", dueDate: "2026-12-12", status: "doing", priority: "高", output: "对比分析表" },
      { id: "T-008", projectId: "P-2026-001", stageId: "analysis", title: "形成研究问题分析矩阵", owner: "王老师", dueDate: "2026-12-18", status: "todo", priority: "高", output: "分析矩阵 v1.0" },
      { id: "T-009", projectId: "P-2026-001", stageId: "design", title: "设计《洋务运动》史料实证任务单", owner: "陈老师", dueDate: "2026-12-25", status: "todo", priority: "中", output: "学习任务单" },
      { id: "T-010", projectId: "P-2026-001", stageId: "review", title: "开展第一次试教与反馈收集", owner: "王老师", dueDate: "2027-01-08", status: "todo", priority: "中", output: "课堂观察记录" },

      { id: "T-011", projectId: "P-2026-002", stageId: "proposal", title: "梳理乡土史教学问题", owner: "王老师", dueDate: "2026-11-15", status: "done", priority: "高", output: "问题清单" },
      { id: "T-012", projectId: "P-2026-002", stageId: "proposal", title: "提交区级教研立项书", owner: "王老师", dueDate: "2026-11-20", status: "done", priority: "高", output: "立项书" },
      { id: "T-013", projectId: "P-2026-002", stageId: "collection", title: "收集地方工业遗产史料", owner: "陈老师", dueDate: "2026-12-10", status: "doing", priority: "高", output: "乡土史料包" },
      { id: "T-014", projectId: "P-2026-002", stageId: "collection", title: "联系地方档案馆与博物馆", owner: "张老师", dueDate: "2026-12-15", status: "todo", priority: "中", output: "来源登记表" },
      { id: "T-015", projectId: "P-2026-002", stageId: "annotation", title: "制定乡土史料标注维度", owner: "陈老师", dueDate: "2026-12-20", status: "todo", priority: "中", output: "标注维度表" },

      { id: "T-016", projectId: "P-2026-003", stageId: "proposal", title: "收集学生材料题作答样本", owner: "李老师", dueDate: "2026-11-25", status: "done", priority: "高", output: "脱敏样本 46 份" },
      { id: "T-017", projectId: "P-2026-003", stageId: "proposal", title: "界定错题归因编码框架", owner: "陈老师", dueDate: "2026-12-02", status: "review", priority: "高", output: "归因编码表" },
      { id: "T-018", projectId: "P-2026-003", stageId: "collection", title: "整理近三年河北中考材料题", owner: "李老师", dueDate: "2026-12-08", status: "doing", priority: "中", output: "真题库" },
      { id: "T-019", projectId: "P-2026-003", stageId: "analysis", title: "完成样本初步编码", owner: "陈老师", dueDate: "2026-12-16", status: "todo", priority: "高", output: "编码结果" }
    ];

    const resources = [
      { id: "R-001", projectId: "P-2026-001", title: "义务教育历史课程标准（2022年版）", type: "课标", category: "课程教材", tags: ["课标", "素养", "史料实证"], source: "中华人民共和国教育部", credibility: "高", status: "annotated", addedAt: "2026-11-03", note: "重点标注史料实证、历史解释与学业质量要求。" },
      { id: "R-002", projectId: "P-2026-001", title: "统编《中国历史》八年级上册（2024修订版）", type: "教材", category: "课程教材", tags: ["统编教材", "八年级", "史料栏目"], source: "人民教育出版社", credibility: "高", status: "annotated", addedAt: "2026-11-03", note: "按课目整理“材料研读”“课后活动”等栏目。" },
      { id: "R-003", projectId: "P-2026-001", title: "史料实证素养培养的教学策略综述", type: "文献", category: "教学理论", tags: ["史料实证", "策略", "综述"], source: "示例期刊·待核验", credibility: "中", status: "verified", addedAt: "2026-11-10", note: "示例题录，正式使用前需补全作者、年份、卷期与页码。" },
      { id: "R-004", projectId: "P-2026-001", title: "洋务运动时期企业广告与报纸材料", type: "史料", category: "史料实证", tags: ["洋务运动", "图像史料", "一手史料"], source: "示例档案馆·待核验", credibility: "中", status: "pending", addedAt: "2026-11-12", note: "需核验原件来源、年代与使用权限。" },
      { id: "R-005", projectId: "P-2026-001", title: "学生《洋务运动》史料分析任务单样本", type: "数据", category: "学生学情", tags: ["学生作品", "史料分析", "样例"], source: "课堂样例·已脱敏", credibility: "高", status: "annotated", addedAt: "2026-11-21", note: "按“信息提取—比较—解释—论证”四级编码。" },
      { id: "R-006", projectId: "P-2026-001", title: "初中历史课堂观察记录表", type: "其他", category: "评价命题", tags: ["课堂观察", "评价", "模板"], source: "课题组自编", credibility: "高", status: "verified", addedAt: "2026-11-22", note: "记录学生发言、任务完成度与教师追问。" },
      { id: "R-007", projectId: "P-2026-002", title: "地方工业遗产历史照片与厂区档案", type: "图像", category: "乡土史", tags: ["工业遗产", "地方档案"], source: "地方档案馆·待联系", credibility: "中", status: "pending", addedAt: "2026-11-14", note: "需确认授权、出处与图片分辨率。" },
      { id: "R-008", projectId: "P-2026-002", title: "唐胥铁路修筑史料摘编", type: "史料", category: "乡土史", tags: ["唐胥铁路", "洋务运动", "一手史料"], source: "地方志示例·待核验", credibility: "中", status: "verified", addedAt: "2026-11-16", note: "与教材“洋务运动”内容建立映射。" },
      { id: "R-009", projectId: "P-2026-002", title: "乡土史资源融入中学历史课堂的研究现状", type: "文献", category: "教学理论", tags: ["乡土史", "课程资源", "研究现状"], source: "示例数据库检索", credibility: "中", status: "verified", addedAt: "2026-11-18", note: "后续补充近五年核心期刊与学位论文。" },
      { id: "R-010", projectId: "P-2026-003", title: "2024—2026 某省中考历史材料题真题", type: "数据", category: "评价命题", tags: ["中考", "材料题", "真题"], source: "省级教育考试院公开资料", credibility: "高", status: "verified", addedAt: "2026-11-20", note: "按题型、设问动词与能力层级编码。" },
      { id: "R-011", projectId: "P-2026-003", title: "材料题学生作答样本（脱敏）", type: "数据", category: "学生学情", tags: ["错题", "材料题", "脱敏"], source: "课堂测试", credibility: "高", status: "annotated", addedAt: "2026-11-25", note: "仅用于教学研究，不包含学生身份信息。" },
      { id: "R-012", projectId: "P-2026-003", title: "历史材料题分层训练设计框架", type: "其他", category: "教学理论", tags: ["分层教学", "材料题", "框架"], source: "课题组自编", credibility: "中", status: "pending", addedAt: "2026-12-01", note: "待文献支撑与教研员评审。" }
    ];

    const questions = [
      { id: "Q-001", projectId: "P-2026-001", text: "不同史料类型与实证能力层级之间如何匹配？", dimension: "史料实证", status: "analyzing", evidenceIds: ["R-001", "R-002", "R-003", "R-005"], priority: "高", conclusion: "初步假设：图像史料适合训练信息提取与比较，文字史料更适合训练解释与论证。" },
      { id: "Q-002", projectId: "P-2026-001", text: "任务支架是否会影响学生历史解释的完整性？", dimension: "历史解释", status: "open", evidenceIds: ["R-005", "R-006"], priority: "高", conclusion: "待比较有无支架两组学生作品。" },
      { id: "Q-003", projectId: "P-2026-001", text: "如何设计可评价的史料实证学习任务？", dimension: "评价设计", status: "analyzing", evidenceIds: ["R-001", "R-002", "R-006"], priority: "中", conclusion: "拟从目标、任务、证据、量规四要素形成设计框架。" },
      { id: "Q-004", projectId: "P-2026-002", text: "乡土史料在课堂中的最佳介入时机是什么？", dimension: "资源开发", status: "open", evidenceIds: ["R-007", "R-008", "R-009"], priority: "高", conclusion: "待比较导入、探究、总结三种位置。" },
      { id: "Q-005", projectId: "P-2026-003", text: "学生材料题失分主要集中在哪些能力环节？", dimension: "错题归因", status: "analyzing", evidenceIds: ["R-010", "R-011"], priority: "高", conclusion: "初步发现：概括缺要素、比较缺维度、认识缺史实支撑。" }
    ];

    const designs = [
      { id: "D-001", projectId: "P-2026-001", title: "《洋务运动》史料实证任务单", type: "学习任务单", questionIds: ["Q-001", "Q-003"], resourceIds: ["R-002", "R-004", "R-005"], status: "draft", content: "以企业广告、报纸材料与教材栏目为材料，设置信息提取、比较、解释、论证四层任务。", updatedAt: "2026-11-28" },
      { id: "D-002", projectId: "P-2026-001", title: "史料实证素养课堂评价量规", type: "评价量规", questionIds: ["Q-003"], resourceIds: ["R-001", "R-006"], status: "review", content: "从史料来源、信息提取、证据运用、历史解释四个维度设置四级表现描述。", updatedAt: "2026-12-01" },
      { id: "D-003", projectId: "P-2026-002", title: "地方工业遗产乡土史料包", type: "课件脚本", questionIds: ["Q-004"], resourceIds: ["R-007", "R-008"], status: "draft", content: "围绕地方工业遗产设计乡土史探究课件脚本。", updatedAt: "2026-11-30" },
      { id: "D-004", projectId: "P-2026-003", title: "材料题分层训练命题草案", type: "命题", questionIds: ["Q-005"], resourceIds: ["R-010", "R-011", "R-012"], status: "revise", content: "按概括、比较、认识三层设置训练题，需补充评分标准与难度说明。", updatedAt: "2026-12-02" }
    ];

    const reviews = [
      { id: "V-001", projectId: "P-2026-001", stageId: "proposal", reviewer: "教研员", date: "2026-11-08", decision: "通过", score: 88, comment: "问题边界清楚，建议补充学生样本采集方案。" },
      { id: "V-002", projectId: "P-2026-001", stageId: "collection", reviewer: "王老师", date: "2026-11-19", decision: "通过", score: 84, comment: "资料基本齐全，部分文献题录待补全。" },
      { id: "V-003", projectId: "P-2026-001", stageId: "annotation", reviewer: "王老师", date: "2026-11-29", decision: "通过", score: 86, comment: "编码规则可用，注意双人复核一致性。" },
      { id: "V-004", projectId: "P-2026-002", stageId: "proposal", reviewer: "教研员", date: "2026-11-21", decision: "通过", score: 82, comment: "选题有地方特色，需明确资料授权与来源。" },
      { id: "V-005", projectId: "P-2026-003", stageId: "design", reviewer: "李老师", date: "2026-12-02", decision: "返工", score: 72, comment: "分层思路清楚，但评分标准与难度说明不足。" }
    ];

    const activities = [
      { id: "A-001", projectId: "P-2026-001", time: "2026-12-01 09:20", text: "陈老师 将“史料实证素养课堂评价量规”提交评审" },
      { id: "A-002", projectId: "P-2026-002", time: "2026-11-30 16:10", text: "陈老师 更新资料“地方工业遗产历史照片与厂区档案”" },
      { id: "A-003", projectId: "P-2026-003", time: "2026-11-29 11:05", text: "李老师 对“材料题分层训练命题草案”提出返工意见" },
      { id: "A-004", projectId: "P-2026-001", time: "2026-11-29 10:12", text: "王老师 通过资料分类标注阶段评审" }
    ];

    return { version: 1, projects, tasks, resources, questions, designs, reviews, activities };
  }

  global.HRWF = {
    STAGES,
    ROLES,
    TASK_STATUS,
    RESOURCE_STATUS,
    QUESTION_STATUS,
    DESIGN_STATUS,
    seedState
  };
})(window);
