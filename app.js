(function () {
  const { STAGES, ROLES, TASK_STATUS, RESOURCE_STATUS, QUESTION_STATUS, DESIGN_STATUS, seedState } = window.HRWF;
  const STORAGE_KEY = "shiyanliu-workflow-v1";

  const NAV_ITEMS = [
    { id: "dashboard", label: "工作台", index: "01" },
    { id: "projects", label: "项目与任务", index: "02" },
    { id: "resources", label: "资料库", index: "03" },
    { id: "questions", label: "研究问题", index: "04" },
    { id: "designs", label: "教学方案", index: "05" },
    { id: "reviews", label: "评审迭代", index: "06" },
    { id: "flow", label: "流程与角色", index: "07" },
    { id: "tutor", label: "智能辅导", index: "08" }
  ];

  const STAGE_STATUS = {
    completed: { label: "已完成", tone: "green" },
    rework: { label: "需返工", tone: "red" },
    review: { label: "待评审", tone: "amber" },
    doing: { label: "进行中", tone: "blue" },
    todo: { label: "未开始", tone: "slate" }
  };

  const PRIORITY_TONE = { "高": "red", "中": "amber", "低": "slate" };
  const CREDIBILITY_TONE = { "高": "green", "中": "amber", "低": "red" };

  let state = loadState();
  let currentProjectId = null;
  let ui = {
    view: "dashboard",
    projectFilter: "all",
    taskStatus: "all",
    taskSearch: "",
    resourceProject: "all",
    resourceType: "all",
    resourceCategory: "all",
    resourceStatus: "all",
    resourceSearch: "",
    questionProject: "all",
    questionSearch: "",
    designProject: "all",
    designStatus: "all",
    designSearch: "",
    reviewProject: "all"
  };

  const content = document.getElementById("content");
  const drawerRoot = document.getElementById("drawerRoot");
  const modalRoot = document.getElementById("modalRoot");
  const toastStack = document.getElementById("toastStack");
  const globalSearch = document.getElementById("globalSearch");
  const searchPanel = document.getElementById("searchPanel");

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return seedState();
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.projects)) return seedState();
      return parsed;
    } catch (error) {
      return seedState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      toast("本地保存失败，请导出数据备份", true);
    }
  }

  function uid(prefix) {
    return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
  }

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function today() {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }

  function getProject(id) {
    return state.projects.find((p) => p.id === id);
  }

  function projectTasks(projectId) {
    return state.tasks.filter((t) => t.projectId === projectId);
  }

  function projectResources(projectId) {
    return state.resources.filter((r) => r.projectId === projectId);
  }

  function projectQuestions(projectId) {
    return state.questions.filter((q) => q.projectId === projectId);
  }

  function projectDesigns(projectId) {
    return state.designs.filter((d) => d.projectId === projectId);
  }

  function projectReviews(projectId) {
    return state.reviews.filter((r) => r.projectId === projectId);
  }

  function projectProgress(project) {
    const tasks = projectTasks(project.id);
    if (!tasks.length) return project.approvedStages ? Math.round((project.approvedStages.length / STAGES.length) * 100) : 0;
    const done = tasks.filter((t) => t.status === "done").length;
    return Math.round((done / tasks.length) * 100);
  }

  function stageStatus(project, stageId) {
    if (!project) return "todo";
    if (project.approvedStages && project.approvedStages.includes(stageId)) return "completed";
    const tasks = projectTasks(project.id).filter((t) => t.stageId === stageId);
    if (tasks.some((t) => t.status === "rework")) return "rework";
    if (tasks.some((t) => t.status === "review")) return "review";
    if (tasks.length && tasks.every((t) => t.status === "done")) return "review";
    if (tasks.some((t) => t.status === "doing")) return "doing";
    return "todo";
  }

  function currentStage(project) {
    return STAGES.find((s) => stageStatus(project, s.id) !== "completed") || STAGES[STAGES.length - 1];
  }

  function badge(text, tone, plain) {
    return `<span class="badge ${plain ? "plain" : esc(tone || "slate")}">${esc(text)}</span>`;
  }

  function taskBadge(status) {
    const meta = TASK_STATUS[status] || TASK_STATUS.todo;
    return badge(meta.label, meta.tone);
  }

  function stageBadge(status) {
    const meta = STAGE_STATUS[status] || STAGE_STATUS.todo;
    return badge(meta.label, meta.tone);
  }

  function resourceBadge(status) {
    const meta = RESOURCE_STATUS[status] || RESOURCE_STATUS.pending;
    return badge(meta.label, meta.tone);
  }

  function questionBadge(status) {
    const meta = QUESTION_STATUS[status] || QUESTION_STATUS.open;
    return badge(meta.label, meta.tone);
  }

  function designBadge(status) {
    const meta = DESIGN_STATUS[status] || DESIGN_STATUS.draft;
    return badge(meta.label, meta.tone);
  }

  function priorityBadge(priority) {
    return badge(priority + "优先级", PRIORITY_TONE[priority] || "slate");
  }

  function credibilityBadge(level) {
    return badge("可信度 " + level, CREDIBILITY_TONE[level] || "slate");
  }

  function tagsHtml(tags) {
    if (!tags || !tags.length) return `<span class="muted">—</span>`;
    return `<div class="tag-list">${tags.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>`;
  }

  function projectOptions(selected, allLabel) {
    return `<option value="all">${esc(allLabel || "全部项目")}</option>` + state.projects.map((p) =>
      `<option value="${esc(p.id)}" ${selected === p.id ? "selected" : ""}>${esc(p.title)}</option>`
    ).join("");
  }

  function stageOptions(selected, allLabel) {
    return `<option value="all">${esc(allLabel || "全部阶段")}</option>` + STAGES.map((s) =>
      `<option value="${esc(s.id)}" ${selected === s.id ? "selected" : ""}>${esc(s.name)}</option>`
    ).join("");
  }

  function addActivity(projectId, text) {
    state.activities.unshift({ id: uid("A"), projectId, time: today() + " " + new Date().toTimeString().slice(0, 5), text });
    state.activities = state.activities.slice(0, 60);
  }

  function toast(message, isError) {
    const el = document.createElement("div");
    el.className = "toast" + (isError ? " error" : "");
    el.textContent = message;
    toastStack.appendChild(el);
    setTimeout(() => el.remove(), 2800);
  }

  function renderNav() {
    document.getElementById("mainNav").innerHTML = NAV_ITEMS.map((item) => `
      <button class="nav-item ${ui.view === item.id ? "active" : ""}" data-action="nav" data-view="${item.id}" type="button">
        <span class="nav-index">${item.index}</span><span class="nav-label">${item.label}</span>
      </button>
    `).join("");
    const active = NAV_ITEMS.find((n) => n.id === ui.view);
    document.getElementById("topbarCrumb").textContent = active ? active.label : "工作台";
  }

  function render() {
    renderNav();
    if (ui.view === "tutor" && window.HRTutor) {
      content.innerHTML = window.HRTutor.renderView();
      return;
    }
    const renderers = {
      dashboard: renderDashboard,
      projects: renderProjects,
      resources: renderResources,
      questions: renderQuestions,
      designs: renderDesigns,
      reviews: renderReviews,
      flow: renderFlow
    };
    content.innerHTML = (renderers[ui.view] || renderDashboard)();
  }

  function navigate(view) {
    ui.view = view;
    searchPanel.hidden = true;
    if (drawerRoot.innerHTML) closeDrawer();
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderDashboard() {
    const activeTasks = state.tasks.filter((t) => ["doing", "review", "rework"].includes(t.status)).length;
    const avgProgress = state.projects.length ? Math.round(state.projects.reduce((sum, p) => sum + projectProgress(p), 0) / state.projects.length) : 0;
    const dueSoon = state.tasks.filter((t) => t.status !== "done" && t.dueDate && t.dueDate <= "2026-12-20").length;
    const stageCounts = STAGES.map((s) => state.projects.filter((p) => currentStage(p).id === s.id).length);
    const maxCount = Math.max(1, ...stageCounts);

    return `
      <section class="page-head">
        <div>
          <h1>把教学问题，推进成可评审的研究成果</h1>
          <p>面向历史教师与教研人员的六阶段研究工作流原型。示例数据已预置，可自由筛选、推进任务、标注资料与记录评审。</p>
        </div>
        <div class="page-actions">
          <button class="btn" data-action="nav" data-view="flow" type="button">查看流程定义</button>
          <button class="btn primary" data-action="new-project" type="button">＋ 新建项目</button>
        </div>
      </section>

      <section class="metric-grid">
        ${metricCard("在研项目", state.projects.length, "覆盖校本、区级教研与教学改进")}
        ${metricCard("活跃任务", activeTasks, "进行中 / 待评审 / 需返工")}
        ${metricCard("资料条目", state.resources.length, "教材、课标、文献、史料与学生样本")}
        ${metricCard("平均完成度", avgProgress + "%", "近期到期任务 " + dueSoon + " 项")}
      </section>

      ${window.HRTutor ? window.HRTutor.renderDashboardCard() : ""}

      <section class="dashboard-grid">
        <div class="panel">
          <div class="panel-head">
            <div><div class="panel-title">六阶段推进总览</div><div class="panel-sub">按项目当前所处阶段统计</div></div>
            <button class="btn small ghost" data-action="nav" data-view="projects" type="button">进入任务看板</button>
          </div>
          <div class="panel-body">
            <div class="pipeline">
              ${STAGES.map((s, i) => {
                const count = stageCounts[i];
                return `<div class="stage-card ${count ? "current" : ""}">
                  <div class="stage-no">0${i + 1}</div>
                  <div class="stage-name">${esc(s.name)}</div>
                  <div class="stage-desc">${esc(s.description)}</div>
                  <div class="stage-count">${count} 个项目 · 强度 ${Math.round((count / maxCount) * 100)}%</div>
                </div>`;
              }).join("")}
            </div>
          </div>
        </div>
        <div class="panel">
          <div class="panel-head"><div><div class="panel-title">最近动态</div><div class="panel-sub">任务、资料与评审变更</div></div></div>
          <div class="panel-body">
            <div class="activity-list">
              ${state.activities.slice(0, 6).map((a) => `
                <div class="activity-item">
                  <span class="activity-dot"></span>
                  <div><div class="activity-text">${esc(a.text)}</div><div class="activity-time">${esc(a.time)}</div></div>
                </div>
              `).join("")}
            </div>
          </div>
        </div>
      </section>

      <section class="panel" style="margin-top:18px">
        <div class="panel-head"><div><div class="panel-title">项目进度</div><div class="panel-sub">点击项目查看阶段、任务、资料与评审详情</div></div></div>
        <div class="project-list">
          ${state.projects.map((p) => {
            const stage = currentStage(p);
            const status = stageStatus(p, stage.id);
            return `<div class="project-row">
              <div>
                <a href="#" class="project-name" data-action="open-project" data-id="${esc(p.id)}">${esc(p.title)}</a>
                <div class="project-meta">${esc(p.id)} · ${esc(p.level)} · 负责人 ${esc(p.owner)}</div>
              </div>
              <div class="hide-sm">${stageBadge(status)} <span class="project-meta">${esc(stage.name)}</span></div>
              <div class="progress-wrap hide-md">
                <div class="progress-label"><span>完成度</span><span>${projectProgress(p)}%</span></div>
                <div class="progress"><span style="width:${projectProgress(p)}%"></span></div>
              </div>
              <div class="hide-md">${priorityBadge(p.priority)}</div>
              <button class="icon-btn" data-action="open-project" data-id="${esc(p.id)}" type="button" aria-label="打开项目">→</button>
            </div>`;
          }).join("")}
        </div>
      </section>
    `;
  }

  function metricCard(label, value, note) {
    return `<div class="metric-card"><div class="metric-label">${esc(label)}</div><div class="metric-value">${esc(value)}</div><div class="metric-note">${esc(note)}</div></div>`;
  }

  function renderProjects() {
    const query = ui.taskSearch.trim().toLowerCase();
    const filtered = state.tasks.filter((t) => {
      const p = getProject(t.projectId);
      const matchProject = ui.projectFilter === "all" || t.projectId === ui.projectFilter;
      const matchStatus = ui.taskStatus === "all" || t.status === ui.taskStatus;
      const haystack = [t.title, t.owner, t.output, p ? p.title : ""].join(" ").toLowerCase();
      return matchProject && matchStatus && (!query || haystack.includes(query));
    });

    return `
      <section class="page-head">
        <div><h1>项目与任务看板</h1><p>任务状态按“未开始 → 进行中 → 待评审 → 已完成”流转；评审返工后回到“需返工”，重新开始后回到“进行中”。</p></div>
        <div class="page-actions">
          <button class="btn" data-action="new-task" type="button">＋ 新建任务</button>
          <button class="btn primary" data-action="new-project" type="button">＋ 新建项目</button>
        </div>
      </section>

      <section class="filter-bar">
        <select id="taskProjectFilter" aria-label="按项目筛选">${projectOptions(ui.projectFilter)}</select>
        <select id="taskStatusFilter" aria-label="按状态筛选">
          <option value="all">全部状态</option>
          ${Object.entries(TASK_STATUS).map(([key, meta]) => `<option value="${key}" ${ui.taskStatus === key ? "selected" : ""}>${meta.label}</option>`).join("")}
        </select>
        <input id="taskSearch" type="search" value="${esc(ui.taskSearch)}" placeholder="搜索任务、负责人、产出或项目">
        <span class="filter-count">共 ${filtered.length} 项任务</span>
      </section>

      <section class="board">
        ${STAGES.map((stage) => {
          const items = filtered.filter((t) => t.stageId === stage.id);
          return `<div class="board-column">
            <div class="board-head"><strong>${esc(stage.name)}</strong><span class="board-count">${items.length}</span></div>
            <div class="board-body">
              ${items.length ? items.map((t) => {
                const p = getProject(t.projectId);
                return `<article class="task-card" data-action="open-project" data-id="${esc(t.projectId)}">
                  <div class="task-title">${esc(t.title)}</div>
                  <div class="task-foot"><span class="task-owner">${esc(t.owner)} · ${esc(p ? p.id : "")}</span>${taskBadge(t.status)}</div>
                  <div class="task-foot" style="margin-top:8px"><span class="task-date">截止 ${esc(t.dueDate || "未设")}</span>${taskNextAction(t)}</div>
                </article>`;
              }).join("") : `<div class="empty-state">暂无任务</div>`}
            </div>
          </div>`;
        }).join("")}
      </section>
    `;
  }

  function taskNextAction(task) {
    const map = {
      todo: ["开始", "start-task"],
      doing: ["提交评审", "submit-task"],
      review: ["通过", "approve-task"],
      rework: ["重新开始", "restart-task"],
      done: ["已完成", ""]
    };
    const item = map[task.status] || map.todo;
    if (!item[1]) return `<span class="task-date">已归档</span>`;
    return `<button class="btn small ghost" data-action="${item[1]}" data-id="${esc(task.id)}" type="button">${item[0]}</button>`;
  }

  function renderResources() {
    const query = ui.resourceSearch.trim().toLowerCase();
    const filtered = state.resources.filter((r) => {
      const p = getProject(r.projectId);
      const haystack = [r.title, r.source, r.note, (r.tags || []).join(" "), p ? p.title : ""].join(" ").toLowerCase();
      return (ui.resourceProject === "all" || r.projectId === ui.resourceProject)
        && (ui.resourceType === "all" || r.type === ui.resourceType)
        && (ui.resourceCategory === "all" || r.category === ui.resourceCategory)
        && (ui.resourceStatus === "all" || r.status === ui.resourceStatus)
        && (!query || haystack.includes(query));
    });
    const types = Array.from(new Set(state.resources.map((r) => r.type)));
    const categories = Array.from(new Set(state.resources.map((r) => r.category)));

    return `
      <section class="page-head">
        <div><h1>史料与文献资料库</h1><p>统一管理来源、类型、主题标签、可信度与核验状态。所有示例题录均为原型数据，正式研究时需补全并核验。</p></div>
        <div class="page-actions"><button class="btn primary" data-action="new-resource" type="button">＋ 新增资料</button></div>
      </section>

      <section class="filter-bar">
        <input id="resourceSearch" type="search" value="${esc(ui.resourceSearch)}" placeholder="搜索标题、来源、标签或备注">
        <select id="resourceProjectFilter">${projectOptions(ui.resourceProject)}</select>
        <select id="resourceTypeFilter"><option value="all">全部类型</option>${types.map((t) => `<option ${ui.resourceType === t ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>
        <select id="resourceCategoryFilter"><option value="all">全部分类</option>${categories.map((c) => `<option ${ui.resourceCategory === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
        <select id="resourceStatusFilter"><option value="all">全部状态</option>${Object.entries(RESOURCE_STATUS).map(([key, meta]) => `<option value="${key}" ${ui.resourceStatus === key ? "selected" : ""}>${meta.label}</option>`).join("")}</select>
        <span class="filter-count">共 ${filtered.length} 条</span>
      </section>

      <section class="panel">
        <div class="table-wrap">
          <table>
            <thead><tr><th>资料</th><th>项目</th><th>类型 / 分类</th><th>标签</th><th>可信度</th><th>状态</th><th>操作</th></tr></thead>
            <tbody>
              ${filtered.length ? filtered.map((r) => {
                const p = getProject(r.projectId);
                return `<tr>
                  <td style="min-width:240px"><div class="cell-title">${esc(r.title)}</div><div class="cell-sub">${esc(r.source)} · ${esc(r.addedAt)}</div></td>
                  <td style="min-width:150px"><div class="cell-sub">${esc(p ? p.title : "未关联")}</div></td>
                  <td><div>${esc(r.type)}</div><div class="cell-sub">${esc(r.category)}</div></td>
                  <td style="min-width:150px">${tagsHtml(r.tags)}</td>
                  <td>${credibilityBadge(r.credibility)}</td>
                  <td>${resourceBadge(r.status)}</td>
                  <td><div class="row-actions">
                    ${r.status === "pending" ? `<button class="btn small" data-action="verify-resource" data-id="${esc(r.id)}" type="button">核验</button>` : ""}
                    ${r.status === "verified" ? `<button class="btn small" data-action="annotate-resource" data-id="${esc(r.id)}" type="button">完成标注</button>` : ""}
                    <button class="btn small" data-action="tutor-context" data-project="${esc(r.projectId)}" data-mode="source" data-resource="${esc(r.id)}" type="button">AI 解读</button>
                    <button class="btn small ghost" data-action="open-project" data-id="${esc(r.projectId)}" type="button">项目</button>
                    <button class="btn small danger" data-action="delete-resource" data-id="${esc(r.id)}" type="button">删除</button>
                  </div></td>
                </tr>`;
              }).join("") : `<tr><td colspan="7"><div class="empty-state">没有匹配的资料，请调整筛选条件。</div></td></tr>`}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function renderQuestions() {
    const query = ui.questionSearch.trim().toLowerCase();
    const filtered = state.questions.filter((q) => {
      const p = getProject(q.projectId);
      const haystack = [q.text, q.dimension, q.conclusion, p ? p.title : ""].join(" ").toLowerCase();
      return (ui.questionProject === "all" || q.projectId === ui.questionProject) && (!query || haystack.includes(query));
    });

    return `
      <section class="page-head">
        <div><h1>研究问题分析</h1><p>把资料标注转化为可验证的问题、证据链与阶段结论。问题可沿“待验证 → 分析中 → 已形成结论”推进。</p></div>
        <div class="page-actions"><button class="btn primary" data-action="new-question" type="button">＋ 新增问题</button></div>
      </section>

      <section class="filter-bar">
        <input id="questionSearch" type="search" value="${esc(ui.questionSearch)}" placeholder="搜索问题、维度或结论">
        <select id="questionProjectFilter">${projectOptions(ui.questionProject)}</select>
        <span class="filter-count">共 ${filtered.length} 个问题</span>
      </section>

      <section class="panel">
        <div class="table-wrap">
          <table>
            <thead><tr><th>研究问题</th><th>项目</th><th>维度</th><th>证据</th><th>状态</th><th>阶段结论</th><th>操作</th></tr></thead>
            <tbody>
              ${filtered.length ? filtered.map((q) => {
                const p = getProject(q.projectId);
                return `<tr>
                  <td style="min-width:260px"><div class="cell-title">${esc(q.text)}</div><div class="cell-sub">${priorityBadge(q.priority)}</div></td>
                  <td style="min-width:150px"><div class="cell-sub">${esc(p ? p.title : "未关联")}</div></td>
                  <td>${esc(q.dimension)}</td>
                  <td>${(q.evidenceIds || []).length} 条资料</td>
                  <td>${questionBadge(q.status)}</td>
                  <td style="min-width:230px"><div class="cell-sub">${esc(q.conclusion || "尚未形成结论")}</div></td>
                  <td><div class="row-actions">
                    ${q.status !== "concluded" ? `<button class="btn small" data-action="advance-question" data-id="${esc(q.id)}" type="button">推进</button>` : ""}
                    <button class="btn small" data-action="tutor-context" data-project="${esc(q.projectId)}" data-mode="diagnose" data-question="${esc(q.id)}" type="button">AI 诊断</button>
                    <button class="btn small ghost" data-action="open-project" data-id="${esc(q.projectId)}" type="button">项目</button>
                  </div></td>
                </tr>`;
              }).join("") : `<tr><td colspan="7"><div class="empty-state">没有匹配的研究问题。</div></td></tr>`}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function renderDesigns() {
    const query = ui.designSearch.trim().toLowerCase();
    const filtered = state.designs.filter((d) => {
      const p = getProject(d.projectId);
      const haystack = [d.title, d.type, d.content, p ? p.title : ""].join(" ").toLowerCase();
      return (ui.designProject === "all" || d.projectId === ui.designProject)
        && (ui.designStatus === "all" || d.status === ui.designStatus)
        && (!query || haystack.includes(query));
    });

    return `
      <section class="page-head">
        <div><h1>教学方案转化</h1><p>将研究结论转化为教案、任务单、量规与命题，并保留与研究问题、证据资料的关联。</p></div>
        <div class="page-actions"><button class="btn primary" data-action="new-design" type="button">＋ 新增方案</button></div>
      </section>

      <section class="filter-bar">
        <input id="designSearch" type="search" value="${esc(ui.designSearch)}" placeholder="搜索方案、类型或内容">
        <select id="designProjectFilter">${projectOptions(ui.designProject)}</select>
        <select id="designStatusFilter"><option value="all">全部状态</option>${Object.entries(DESIGN_STATUS).map(([key, meta]) => `<option value="${key}" ${ui.designStatus === key ? "selected" : ""}>${meta.label}</option>`).join("")}</select>
        <span class="filter-count">共 ${filtered.length} 项方案</span>
      </section>

      <section class="panel">
        <div class="table-wrap">
          <table>
            <thead><tr><th>方案</th><th>项目</th><th>类型</th><th>关联</th><th>状态</th><th>更新时间</th><th>操作</th></tr></thead>
            <tbody>
              ${filtered.length ? filtered.map((d) => {
                const p = getProject(d.projectId);
                return `<tr>
                  <td style="min-width:250px"><div class="cell-title">${esc(d.title)}</div><div class="cell-sub">${esc(d.content)}</div></td>
                  <td style="min-width:150px"><div class="cell-sub">${esc(p ? p.title : "未关联")}</div></td>
                  <td>${esc(d.type)}</td>
                  <td><div class="cell-sub">${(d.questionIds || []).length} 个问题<br>${(d.resourceIds || []).length} 份资料</div></td>
                  <td>${designBadge(d.status)}</td>
                  <td>${esc(d.updatedAt)}</td>
                  <td><div class="row-actions">
                    ${d.status !== "adopted" ? `<button class="btn small" data-action="advance-design" data-id="${esc(d.id)}" type="button">推进</button>` : ""}
                    <button class="btn small" data-action="tutor-context" data-project="${esc(d.projectId)}" data-mode="design" data-design="${esc(d.id)}" type="button">AI 迭代</button>
                    <button class="btn small ghost" data-action="open-project" data-id="${esc(d.projectId)}" type="button">项目</button>
                  </div></td>
                </tr>`;
              }).join("") : `<tr><td colspan="7"><div class="empty-state">没有匹配的教学方案。</div></td></tr>`}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function renderReviews() {
    const filtered = state.reviews.filter((r) => ui.reviewProject === "all" || r.projectId === ui.reviewProject);
    const decisionTone = { "通过": "green", "返工": "red", "待评审": "amber" };

    return `
      <section class="page-head">
        <div><h1>成果评审与迭代</h1><p>评审不仅记录分数，更驱动阶段闸门：通过则完成本阶段，返工则把该阶段任务退回重做。</p></div>
        <div class="page-actions"><button class="btn primary" data-action="new-review" type="button">＋ 新增评审</button></div>
      </section>

      <section class="filter-bar">
        <select id="reviewProjectFilter">${projectOptions(ui.reviewProject)}</select>
        <span class="filter-count">共 ${filtered.length} 条评审记录</span>
      </section>

      <section class="dashboard-grid" style="margin-bottom:18px">
        ${state.projects.filter((p) => ui.reviewProject === "all" || p.id === ui.reviewProject).map((p) => `
          <div class="panel">
            <div class="panel-head"><div><div class="panel-title">${esc(p.title)}</div><div class="panel-sub">${esc(p.id)} · 阶段闸门状态</div></div></div>
            <div class="panel-body"><div class="tag-list">
              ${STAGES.map((s) => `<span class="tag">${esc(s.short)} · ${stageBadge(stageStatus(p, s.id)).replace(/^<span[^>]*>|<\/span>$/g, "")}</span>`).join("")}
            </div></div>
          </div>
        `).join("")}
      </section>

      <section class="panel">
        <div class="panel-head"><div><div class="panel-title">评审记录</div><div class="panel-sub">通过 / 返工 / 待评审</div></div></div>
        <div class="panel-body">
          <div class="detail-list">
            ${filtered.length ? filtered.map((r) => {
              const p = getProject(r.projectId);
              const stage = STAGES.find((s) => s.id === r.stageId);
              return `<div class="detail-item">
                <div class="detail-item-top">
                  <div><div class="detail-item-title">${esc(stage ? stage.name : r.stageId)} · ${esc(r.reviewer)}</div><div class="detail-item-meta">${esc(p ? p.title : "")} · ${esc(r.date)}</div></div>
                  <div>${badge(r.decision, decisionTone[r.decision] || "amber")} <strong>${esc(r.score)}</strong><span class="muted"> 分</span></div>
                </div>
                <div class="cell-sub" style="margin-top:8px">${esc(r.comment)}</div>
              </div>`;
            }).join("") : `<div class="empty-state">暂无评审记录。</div>`}
          </div>
        </div>
      </section>
    `;
  }

  function renderFlow() {
    return `
      <section class="page-head">
        <div><h1>流程、状态与角色定义</h1><p>六阶段不是六个文件夹，而是一条带闸门的研究链。每一阶段都有明确输入、输出、责任角色与返工路径。</p></div>
        <div class="page-actions"><button class="btn danger" data-action="reset-data" type="button">重置示例数据</button></div>
      </section>

      <div class="hint-box" style="margin-bottom:16px">最小原型采用浏览器本地存储，不包含账号、权限与多人协作。角色字段用于分工演示；后续可扩展为真正的多用户权限与审计日志。</div>

      <section class="flow-grid">
        ${STAGES.map((s, i) => `
          <article class="panel flow-card">
            <div class="flow-top"><div class="flow-no">0${i + 1}</div><div><h3>${esc(s.name)}</h3><p>${esc(s.description)}</p></div></div>
            <div class="io-grid">
              <div class="io-box"><div class="io-label">输入</div><div class="io-text">${esc(s.input)}</div></div>
              <div class="io-box"><div class="io-label">输出</div><div class="io-text">${esc(s.output)}</div></div>
            </div>
            <div class="role-chips">${s.roles.map((r) => `<span class="role-chip">${esc(r)}</span>`).join("")}</div>
            <div class="transition-rule"><strong>闸门：</strong>${esc(s.gate)}。阶段任务全部完成后进入“待评审”；评审通过标记“已完成”，返工则回到“需返工”。</div>
          </article>
        `).join("")}
      </section>

      <section class="panel" style="margin-top:18px">
        <div class="panel-head"><div><div class="panel-title">角色分工</div><div class="panel-sub">一个项目可多人协作，任务只保留一个主责任人</div></div></div>
        <div class="panel-body">
          <div class="role-grid">
            ${ROLES.map((r) => `<div class="panel role-card"><div class="role-dot" style="background:${r.color}"></div><div class="role-name">${esc(r.name)}</div><div class="role-duty">${esc(r.duty)}</div></div>`).join("")}
          </div>
        </div>
      </section>

      <section class="panel" style="margin-top:18px">
        <div class="panel-head"><div><div class="panel-title">后续扩展点</div><div class="panel-sub">从原型走向真实教研协作系统</div></div></div>
        <div class="panel-body">
          <div class="table-wrap"><table>
            <thead><tr><th>方向</th><th>可扩展能力</th><th>价值</th></tr></thead>
            <tbody>
              <tr><td>账号与权限</td><td>教师、教研员、管理员分级权限；项目成员与评审权限</td><td>支持真实团队协作与责任追溯</td></tr>
              <tr><td>文件与 OCR</td><td>上传 PDF、图片、扫描史料；OCR 与原文定位</td><td>把资料收集从题录升级为全文证据</td></tr>
              <tr><td>AI 辅助标注</td><td>主题、观点、素养、史料类型自动建议；人工确认</td><td>降低编码成本，保留人工判断</td></tr>
              <tr><td>证据图谱</td><td>研究问题—资料—结论—教学方案的可视化关系</td><td>快速发现证据缺口与逻辑断点</td></tr>
              <tr><td>进度与提醒</td><td>截止日期、逾期任务、评审待办、周报</td><td>让项目推进可监控</td></tr>
              <tr><td>成果导出</td><td>导出开题报告、教案、量规、评审记录与结题材料</td><td>对接现有文档生产链</td></tr>
              <tr><td>数据接口</td><td>开放 API、Webhook、与 OB / 文献库 / 云盘同步</td><td>嵌入既有教研工作流</td></tr>
            </tbody>
          </table></div>
        </div>
      </section>
    `;
  }

  function openProject(projectId) {
    const p = getProject(projectId);
    if (!p) return;
    currentProjectId = projectId;
    const tasks = projectTasks(projectId);
    const resources = projectResources(projectId);
    const questions = projectQuestions(projectId);
    const designs = projectDesigns(projectId);
    const reviews = projectReviews(projectId);
    const progress = projectProgress(p);
    const stage = currentStage(p);

    drawerRoot.innerHTML = `
      <div class="drawer-backdrop" data-action="close-drawer">
        <aside class="drawer" role="dialog" aria-modal="true" aria-label="${esc(p.title)}" onclick="event.stopPropagation()">
          <div class="drawer-head">
            <div><div class="drawer-title">${esc(p.title)}</div><div class="project-meta">${esc(p.id)} · ${esc(p.level)} · 负责人 ${esc(p.owner)} · 截止 ${esc(p.dueDate)}</div></div>
            <button class="icon-btn" data-action="close-drawer" type="button" aria-label="关闭">×</button>
          </div>
          <div class="drawer-body">
            <div>${priorityBadge(p.priority)} ${stageBadge(stageStatus(p, stage.id))} <span class="muted">当前阶段：${esc(stage.name)}</span></div>
            <p class="muted" style="margin:12px 0 16px">${esc(p.summary)}</p>
            <div class="detail-metrics">
              <div class="detail-metric"><b>${progress}%</b><span>任务完成度</span></div>
              <div class="detail-metric"><b>${tasks.length}</b><span>任务总数</span></div>
              <div class="detail-metric"><b>${resources.length}</b><span>资料条目</span></div>
              <div class="detail-metric"><b>${questions.length}</b><span>研究问题</span></div>
            </div>

            <section class="detail-section">
              <div class="detail-section-head"><h3 style="margin:0">AI 研究助手</h3><span class="muted">自动携带当前项目上下文</span></div>
              <div class="tutor-project-actions">
                <button class="btn" data-action="tutor-context" data-project="${esc(p.id)}" data-mode="diagnose" type="button">诊断研究问题</button>
                <button class="btn" data-action="tutor-context" data-project="${esc(p.id)}" data-mode="source" type="button">解读项目史料</button>
                <button class="btn" data-action="tutor-context" data-project="${esc(p.id)}" data-mode="design" type="button">迭代教学方案</button>
                <button class="btn" data-action="tutor-context" data-project="${esc(p.id)}" data-mode="review" type="button">评审预检</button>
              </div>
            </section>

            <section class="detail-section">
              <div class="detail-section-head"><h3 style="margin:0">阶段推进</h3><button class="btn small" data-action="new-task" data-id="${esc(p.id)}" type="button">＋ 添加任务</button></div>
              <div class="stage-timeline">
                ${STAGES.map((s) => {
                  const status = stageStatus(p, s.id);
                  const cls = status === "completed" ? "done" : status === "rework" ? "rework" : currentStage(p).id === s.id ? "current" : "";
                  return `<div class="timeline-item ${cls}">
                    <span class="timeline-dot"></span>
                    <div><div class="timeline-name">${esc(s.name)}</div><div class="timeline-desc">${esc(s.output)}</div></div>
                    <div>${stageBadge(status)} ${status === "review" ? `<button class="btn small" data-action="approve-stage" data-id="${esc(p.id)}" data-stage="${esc(s.id)}" type="button">通过阶段评审</button>` : ""}</div>
                  </div>`;
                }).join("")}
              </div>
            </section>

            <section class="detail-section">
              <div class="detail-section-head"><h3 style="margin:0">任务清单</h3><span class="muted">${tasks.filter((t) => t.status === "done").length}/${tasks.length} 已完成</span></div>
              <div class="detail-list">
                ${tasks.length ? tasks.map((t) => `<div class="detail-item">
                  <div class="detail-item-top"><div><div class="detail-item-title">${esc(t.title)}</div><div class="detail-item-meta">${esc(STAGES.find((s) => s.id === t.stageId)?.name || t.stageId)} · ${esc(t.owner)} · 截止 ${esc(t.dueDate || "未设")} · 产出：${esc(t.output || "未填")}</div></div><div class="row-actions">${taskBadge(t.status)} ${taskNextAction(t)}</div></div>
                </div>`).join("") : `<div class="empty-state">暂无任务</div>`}
              </div>
            </section>

            <section class="detail-section">
              <div class="detail-section-head"><h3 style="margin:0">资料与证据</h3><button class="btn small ghost" data-action="nav" data-view="resources" type="button">打开资料库</button></div>
              <div class="detail-list">
                ${resources.length ? resources.slice(0, 6).map((r) => `<div class="detail-item"><div class="detail-item-top"><div><div class="detail-item-title">${esc(r.title)}</div><div class="detail-item-meta">${esc(r.type)} · ${esc(r.category)} · ${esc(r.source)}</div></div>${resourceBadge(r.status)}</div></div>`).join("") : `<div class="empty-state">暂无资料</div>`}
              </div>
            </section>

            <section class="detail-section">
              <div class="detail-section-head"><h3 style="margin:0">研究问题</h3><button class="btn small ghost" data-action="nav" data-view="questions" type="button">打开问题分析</button></div>
              <div class="detail-list">
                ${questions.length ? questions.map((q) => `<div class="detail-item"><div class="detail-item-top"><div><div class="detail-item-title">${esc(q.text)}</div><div class="detail-item-meta">${esc(q.dimension)} · ${q.evidenceIds.length} 条证据</div></div>${questionBadge(q.status)}</div><div class="cell-sub" style="margin-top:7px">${esc(q.conclusion || "尚未形成结论")}</div></div>`).join("") : `<div class="empty-state">暂无研究问题</div>`}
              </div>
            </section>

            <section class="detail-section">
              <div class="detail-section-head"><h3 style="margin:0">教学方案</h3><button class="btn small ghost" data-action="nav" data-view="designs" type="button">打开方案库</button></div>
              <div class="detail-list">
                ${designs.length ? designs.map((d) => `<div class="detail-item"><div class="detail-item-top"><div><div class="detail-item-title">${esc(d.title)}</div><div class="detail-item-meta">${esc(d.type)} · 更新于 ${esc(d.updatedAt)}</div></div>${designBadge(d.status)}</div><div class="cell-sub" style="margin-top:7px">${esc(d.content)}</div></div>`).join("") : `<div class="empty-state">暂无教学方案</div>`}
              </div>
            </section>

            <section class="detail-section">
              <div class="detail-section-head"><h3 style="margin:0">评审记录</h3><button class="btn small" data-action="new-review" data-id="${esc(p.id)}" type="button">＋ 新增评审</button></div>
              <div class="detail-list">
                ${reviews.length ? reviews.map((r) => `<div class="detail-item"><div class="detail-item-top"><div><div class="detail-item-title">${esc(STAGES.find((s) => s.id === r.stageId)?.name || r.stageId)} · ${esc(r.reviewer)}</div><div class="detail-item-meta">${esc(r.date)} · ${esc(r.score)} 分</div></div>${badge(r.decision, r.decision === "通过" ? "green" : r.decision === "返工" ? "red" : "amber")}</div><div class="cell-sub" style="margin-top:7px">${esc(r.comment)}</div></div>`).join("") : `<div class="empty-state">暂无评审记录</div>`}
              </div>
            </section>
          </div>
        </aside>
      </div>
    `;
  }

  function closeDrawer() {
    drawerRoot.innerHTML = "";
    currentProjectId = null;
  }

  function openModal(title, bodyHtml, onSubmit) {
    modalRoot.innerHTML = `
      <div class="modal-backdrop" data-action="close-modal">
        <section class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}" onclick="event.stopPropagation()">
          <div class="modal-head"><h2 style="margin:0">${esc(title)}</h2><button class="icon-btn" data-action="close-modal" type="button" aria-label="关闭">×</button></div>
          <div class="modal-body">
            <form id="modalForm">
              ${bodyHtml}
              <div class="form-actions"><button class="btn" data-action="close-modal" type="button">取消</button><button class="btn primary" type="submit">保存</button></div>
            </form>
          </div>
        </section>
      </div>
    `;
    const form = document.getElementById("modalForm");
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(form).entries());
      onSubmit(data, form);
    });
  }

  function closeModal() {
    modalRoot.innerHTML = "";
  }

  function openNewProjectModal() {
    openModal("新建研究项目", `
      <div class="form-grid">
        <div class="form-field full"><label>项目名称</label><input name="title" required placeholder="例如：统编初中历史“史料实证”素养的教学转化研究"></div>
        <div class="form-field"><label>研究方向</label><input name="field" required placeholder="历史教学 / 乡土史 / 评价命题"></div>
        <div class="form-field"><label>项目级别</label><select name="level"><option>校本课题</option><option>区级教研</option><option>市级课题</option><option>教学改进</option><option>个人研究</option></select></div>
        <div class="form-field"><label>负责人</label><input name="owner" required value="陈老师"></div>
        <div class="form-field"><label>截止日期</label><input name="dueDate" type="date" required value="2027-01-31"></div>
        <div class="form-field"><label>优先级</label><select name="priority"><option>高</option><option selected>中</option><option>低</option></select></div>
        <div class="form-field"><label>标签（逗号分隔）</label><input name="tags" placeholder="史料实证, 统编教材"></div>
        <div class="form-field full"><label>项目摘要</label><textarea name="summary" required placeholder="研究什么问题、为什么做、预期形成什么成果"></textarea></div>
      </div>
    `, (data) => {
      const id = uid("P");
      const project = {
        id,
        title: data.title.trim(),
        field: data.field.trim(),
        level: data.level,
        owner: data.owner.trim(),
        members: [data.owner.trim()],
        createdAt: today(),
        dueDate: data.dueDate,
        priority: data.priority,
        summary: data.summary.trim(),
        tags: data.tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean),
        approvedStages: []
      };
      state.projects.unshift(project);
      STAGES.forEach((s, index) => {
        state.tasks.push({
          id: uid("T"), projectId: id, stageId: s.id,
          title: "完成“" + s.name + "”阶段任务",
          owner: project.owner,
          dueDate: data.dueDate,
          status: "todo",
          priority: index < 2 ? "高" : "中",
          output: s.output
        });
      });
      addActivity(id, project.owner + " 创建项目“" + project.title + "”");
      saveState();
      closeModal();
      render();
      openProject(id);
      toast("项目已创建，并生成六阶段默认任务");
    });
  }

  function openNewTaskModal(projectId) {
    const selectedProject = projectId || (ui.projectFilter !== "all" ? ui.projectFilter : state.projects[0]?.id);
    openModal("新建任务", `
      <div class="form-grid">
        <div class="form-field full"><label>所属项目</label><select name="projectId" required>${projectOptions(selectedProject, "请选择项目").replace('<option value="all">请选择项目</option>', '')}</select></div>
        <div class="form-field full"><label>任务名称</label><input name="title" required placeholder="例如：完成首批史料标注"></div>
        <div class="form-field"><label>所属阶段</label><select name="stageId">${stageOptions("all", "请选择阶段").replace('<option value="all">请选择阶段</option>', '')}</select></div>
        <div class="form-field"><label>责任人</label><input name="owner" required value="陈老师"></div>
        <div class="form-field"><label>截止日期</label><input name="dueDate" type="date" required value="2026-12-31"></div>
        <div class="form-field"><label>优先级</label><select name="priority"><option>高</option><option selected>中</option><option>低</option></select></div>
        <div class="form-field full"><label>预期产出</label><input name="output" placeholder="例如：标注集 v1.0、分析矩阵、评审意见"></div>
      </div>
    `, (data) => {
      state.tasks.unshift({
        id: uid("T"), projectId: data.projectId, stageId: data.stageId,
        title: data.title.trim(), owner: data.owner.trim(), dueDate: data.dueDate,
        status: "todo", priority: data.priority, output: data.output.trim()
      });
      addActivity(data.projectId, data.owner + " 新增任务“" + data.title.trim() + "”");
      saveState();
      closeModal();
      render();
      if (currentProjectId) openProject(currentProjectId);
      toast("任务已添加");
    });
  }

  function openNewResourceModal() {
    const selectedProject = ui.resourceProject !== "all" ? ui.resourceProject : state.projects[0]?.id;
    openModal("新增资料", `
      <div class="form-grid">
        <div class="form-field full"><label>资料名称</label><input name="title" required placeholder="教材、课标、文献、史料、学生样本等"></div>
        <div class="form-field full"><label>所属项目</label><select name="projectId" required>${projectOptions(selectedProject, "请选择项目").replace('<option value="all">请选择项目</option>', '')}</select></div>
        <div class="form-field"><label>资料类型</label><select name="type"><option>教材</option><option>课标</option><option>文献</option><option>史料</option><option>图像</option><option>数据</option><option>教案</option><option>其他</option></select></div>
        <div class="form-field"><label>主题分类</label><select name="category"><option>课程教材</option><option>教学理论</option><option>史料实证</option><option>乡土史</option><option>学生学情</option><option>评价命题</option></select></div>
        <div class="form-field"><label>来源</label><input name="source" required placeholder="作者 / 机构 / 数据库 / 档案馆"></div>
        <div class="form-field"><label>可信度</label><select name="credibility"><option>高</option><option selected>中</option><option>低</option></select></div>
        <div class="form-field"><label>初始状态</label><select name="status"><option value="pending">待核验</option><option value="verified">已核验</option><option value="annotated">已标注</option></select></div>
        <div class="form-field"><label>标签（逗号分隔）</label><input name="tags" placeholder="史料实证, 初中历史"></div>
        <div class="form-field full"><label>备注</label><textarea name="note" placeholder="用途、核验事项、与哪个研究问题相关"></textarea></div>
      </div>
    `, (data) => {
      state.resources.unshift({
        id: uid("R"), projectId: data.projectId, title: data.title.trim(),
        type: data.type, category: data.category, source: data.source.trim(),
        credibility: data.credibility, status: data.status, addedAt: today(),
        tags: data.tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean),
        note: data.note.trim()
      });
      addActivity(data.projectId, "新增资料“" + data.title.trim() + "”");
      saveState(); closeModal(); render(); toast("资料已入库");
    });
  }

  function openNewQuestionModal() {
    const selectedProject = ui.questionProject !== "all" ? ui.questionProject : state.projects[0]?.id;
    openModal("新增研究问题", `
      <div class="form-grid">
        <div class="form-field full"><label>所属项目</label><select name="projectId" required>${projectOptions(selectedProject, "请选择项目").replace('<option value="all">请选择项目</option>', '')}</select></div>
        <div class="form-field full"><label>研究问题</label><textarea name="text" required placeholder="用可验证的问句表述，例如：任务支架是否影响学生历史解释的完整性？"></textarea></div>
        <div class="form-field"><label>分析维度</label><input name="dimension" required placeholder="史料实证 / 历史解释 / 评价设计"></div>
        <div class="form-field"><label>优先级</label><select name="priority"><option>高</option><option selected>中</option><option>低</option></select></div>
      </div>
    `, (data) => {
      state.questions.unshift({
        id: uid("Q"), projectId: data.projectId, text: data.text.trim(),
        dimension: data.dimension.trim(), status: "open", evidenceIds: [],
        priority: data.priority, conclusion: ""
      });
      addActivity(data.projectId, "新增研究问题“" + data.text.trim() + "”");
      saveState(); closeModal(); render(); toast("研究问题已添加");
    });
  }

  function openNewDesignModal() {
    const selectedProject = ui.designProject !== "all" ? ui.designProject : state.projects[0]?.id;
    const questions = state.questions.filter((q) => q.projectId === selectedProject);
    openModal("新增教学方案", `
      <div class="form-grid">
        <div class="form-field full"><label>所属项目</label><select name="projectId" required>${projectOptions(selectedProject, "请选择项目").replace('<option value="all">请选择项目</option>', '')}</select></div>
        <div class="form-field full"><label>方案名称</label><input name="title" required placeholder="例如：《洋务运动》史料实证任务单"></div>
        <div class="form-field"><label>方案类型</label><select name="type"><option>教案</option><option>学习任务单</option><option>评价量规</option><option>课件脚本</option><option>命题</option></select></div>
        <div class="form-field"><label>关联研究问题</label><select name="questionId"><option value="">暂不关联</option>${questions.map((q) => `<option value="${esc(q.id)}">${esc(q.text)}</option>`).join("")}</select></div>
        <div class="form-field full"><label>方案说明</label><textarea name="content" required placeholder="方案目标、任务安排、评价方式与使用场景"></textarea></div>
      </div>
    `, (data) => {
      state.designs.unshift({
        id: uid("D"), projectId: data.projectId, title: data.title.trim(), type: data.type,
        questionIds: data.questionId ? [data.questionId] : [], resourceIds: [],
        status: "draft", content: data.content.trim(), updatedAt: today()
      });
      addActivity(data.projectId, "新增教学方案“" + data.title.trim() + "”");
      saveState(); closeModal(); render(); toast("教学方案已添加");
    });
  }

  function openNewReviewModal(projectId) {
    const selectedProject = projectId || (ui.reviewProject !== "all" ? ui.reviewProject : state.projects[0]?.id);
    openModal("新增评审记录", `
      <div class="form-grid">
        <div class="form-field full"><label>所属项目</label><select name="projectId" required>${projectOptions(selectedProject, "请选择项目").replace('<option value="all">请选择项目</option>', '')}</select></div>
        <div class="form-field"><label>评审阶段</label><select name="stageId">${stageOptions("all", "请选择阶段").replace('<option value="all">请选择阶段</option>', '')}</select></div>
        <div class="form-field"><label>评审人</label><input name="reviewer" required value="教研员"></div>
        <div class="form-field"><label>评审结论</label><select name="decision"><option>通过</option><option>返工</option><option>待评审</option></select></div>
        <div class="form-field"><label>评分（0—100）</label><input name="score" type="number" min="0" max="100" required value="80"></div>
        <div class="form-field full"><label>评审意见</label><textarea name="comment" required placeholder="指出优点、问题与下一步修改建议"></textarea></div>
      </div>
    `, (data) => {
      state.reviews.unshift({
        id: uid("V"), projectId: data.projectId, stageId: data.stageId,
        reviewer: data.reviewer.trim(), date: today(), decision: data.decision,
        score: Number(data.score), comment: data.comment.trim()
      });
      const project = getProject(data.projectId);
      if (data.decision === "通过") {
        project.approvedStages = Array.from(new Set([...(project.approvedStages || []), data.stageId]));
      } else if (data.decision === "返工") {
        state.tasks.filter((t) => t.projectId === data.projectId && t.stageId === data.stageId).forEach((t) => {
          t.status = "rework";
        });
        project.approvedStages = (project.approvedStages || []).filter((id) => id !== data.stageId);
      }
      const stage = STAGES.find((s) => s.id === data.stageId);
      addActivity(data.projectId, data.reviewer + " 对“" + (stage ? stage.name : data.stageId) + "”作出“" + data.decision + "”评审");
      saveState(); closeModal(); render();
      if (currentProjectId) openProject(currentProjectId);
      toast(data.decision === "通过" ? "评审已通过，阶段闸门已更新" : data.decision === "返工" ? "已退回返工，相关任务状态已更新" : "评审记录已保存");
    });
  }

  function updateTaskStatus(taskId, nextStatus) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return;
    task.status = nextStatus;
    const labels = { doing: "开始", review: "提交评审", done: "通过", rework: "退回返工" };
    addActivity(task.projectId, task.owner + " 将任务“" + task.title + "”" + (labels[nextStatus] || "更新为 " + TASK_STATUS[nextStatus].label));
    saveState(); render();
    if (currentProjectId) openProject(currentProjectId);
    toast("任务状态已更新为“" + TASK_STATUS[nextStatus].label + "”");
  }

  function advanceQuestion(questionId) {
    const q = state.questions.find((item) => item.id === questionId);
    if (!q) return;
    q.status = q.status === "open" ? "analyzing" : "concluded";
    if (q.status === "concluded" && !q.conclusion) q.conclusion = "已形成阶段结论，待补充完整表述。";
    addActivity(q.projectId, "研究问题“" + q.text + "”推进为“" + QUESTION_STATUS[q.status].label + "”");
    saveState(); render(); toast("研究问题状态已推进");
  }

  function advanceDesign(designId) {
    const d = state.designs.find((item) => item.id === designId);
    if (!d) return;
    const order = ["draft", "review", "adopted"];
    const current = order.indexOf(d.status);
    d.status = order[Math.min(order.length - 1, current + 1)] || "review";
    d.updatedAt = today();
    addActivity(d.projectId, "教学方案“" + d.title + "”推进为“" + DESIGN_STATUS[d.status].label + "”");
    saveState(); render(); toast("方案状态已更新为“" + DESIGN_STATUS[d.status].label + "”");
  }

  function approveStage(projectId, stageId) {
    const p = getProject(projectId);
    if (!p) return;
    p.approvedStages = Array.from(new Set([...(p.approvedStages || []), stageId]));
    const stage = STAGES.find((s) => s.id === stageId);
    addActivity(projectId, "“" + (stage ? stage.name : stageId) + "”阶段评审通过");
    saveState(); render(); openProject(projectId); toast("阶段已标记为完成");
  }

  function exportData() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "史研流-工作流数据-" + today() + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast("数据已导出为 JSON");
  }

  function resetData() {
    if (!window.confirm("确定重置为示例数据吗？当前浏览器中的修改会被覆盖。")) return;
    state = seedState();
    saveState();
    ui.view = "dashboard";
    render();
    toast("已恢复示例数据");
  }

  function runGlobalSearch(query) {
    const q = query.trim().toLowerCase();
    if (!q) {
      searchPanel.hidden = true;
      searchPanel.innerHTML = "";
      return;
    }
    const results = [];
    state.projects.forEach((p) => {
      if ([p.title, p.id, p.summary, (p.tags || []).join(" ")].join(" ").toLowerCase().includes(q)) {
        results.push({ type: "项目", id: p.id, title: p.title, meta: p.id + " · " + p.level, view: "project" });
      }
    });
    state.tasks.forEach((t) => {
      if ([t.title, t.owner, t.output].join(" ").toLowerCase().includes(q)) {
        results.push({ type: "任务", id: t.id, title: t.title, meta: t.owner + " · " + TASK_STATUS[t.status].label, view: "project", projectId: t.projectId });
      }
    });
    state.resources.forEach((r) => {
      if ([r.title, r.source, r.note, (r.tags || []).join(" ")].join(" ").toLowerCase().includes(q)) {
        results.push({ type: "资料", id: r.id, title: r.title, meta: r.type + " · " + r.category, view: "project", projectId: r.projectId });
      }
    });
    state.questions.forEach((item) => {
      if ([item.text, item.dimension, item.conclusion].join(" ").toLowerCase().includes(q)) {
        results.push({ type: "问题", id: item.id, title: item.text, meta: item.dimension + " · " + QUESTION_STATUS[item.status].label, view: "project", projectId: item.projectId });
      }
    });
    state.designs.forEach((d) => {
      if ([d.title, d.type, d.content].join(" ").toLowerCase().includes(q)) {
        results.push({ type: "方案", id: d.id, title: d.title, meta: d.type + " · " + DESIGN_STATUS[d.status].label, view: "project", projectId: d.projectId });
      }
    });

    searchPanel.innerHTML = `<div class="search-panel-head">找到 ${results.length} 条结果</div>` + (results.length
      ? results.slice(0, 9).map((r) => `<div class="search-result" data-action="search-result" data-view="${r.view}" data-id="${esc(r.id)}" data-project="${esc(r.projectId || r.id)}"><div class="search-result-title">${esc(r.title)}</div><div class="search-result-meta">${esc(r.type)} · ${esc(r.meta)}</div></div>`).join("")
      : `<div class="search-empty">没有匹配结果</div>`);
    searchPanel.hidden = false;
  }

  function preserveFocusRender(id) {
    const el = document.getElementById(id);
    const start = el ? el.selectionStart : null;
    const end = el ? el.selectionEnd : null;
    render();
    const next = document.getElementById(id);
    if (next) {
      next.focus();
      if (start != null && next.setSelectionRange) {
        try { next.setSelectionRange(start, end); } catch (error) {}
      }
    }
  }

  document.addEventListener("click", (event) => {
    const actionEl = event.target.closest("[data-action]");
    if (!actionEl) {
      if (!event.target.closest(".global-search")) {
        searchPanel.hidden = true;
      }
      return;
    }
    const action = actionEl.dataset.action;

    if (action === "nav") {
      navigate(actionEl.dataset.view);
    } else if (action === "open-project") {
      event.preventDefault();
      openProject(actionEl.dataset.id);
    } else if (action === "close-drawer") {
      closeDrawer();
    } else if (action === "close-modal") {
      closeModal();
    } else if (action === "new-project") {
      openNewProjectModal();
    } else if (action === "new-task") {
      openNewTaskModal(actionEl.dataset.id);
    } else if (action === "new-resource") {
      openNewResourceModal();
    } else if (action === "new-question") {
      openNewQuestionModal();
    } else if (action === "new-design") {
      openNewDesignModal();
    } else if (action === "new-review") {
      openNewReviewModal(actionEl.dataset.id);
    } else if (action === "start-task") {
      updateTaskStatus(actionEl.dataset.id, "doing");
    } else if (action === "submit-task") {
      updateTaskStatus(actionEl.dataset.id, "review");
    } else if (action === "approve-task") {
      updateTaskStatus(actionEl.dataset.id, "done");
    } else if (action === "restart-task") {
      updateTaskStatus(actionEl.dataset.id, "doing");
    } else if (action === "approve-stage") {
      approveStage(actionEl.dataset.id, actionEl.dataset.stage);
    } else if (action === "verify-resource") {
      const r = state.resources.find((item) => item.id === actionEl.dataset.id);
      if (r) { r.status = "verified"; addActivity(r.projectId, "资料“" + r.title + "”完成核验"); saveState(); render(); toast("资料已标记为已核验"); }
    } else if (action === "annotate-resource") {
      const r = state.resources.find((item) => item.id === actionEl.dataset.id);
      if (r) { r.status = "annotated"; addActivity(r.projectId, "资料“" + r.title + "”完成标注"); saveState(); render(); toast("资料已标记为已标注"); }
    } else if (action === "delete-resource") {
      const r = state.resources.find((item) => item.id === actionEl.dataset.id);
      if (r && window.confirm("确定删除资料“" + r.title + "”吗？")) {
        state.resources = state.resources.filter((item) => item.id !== r.id);
        addActivity(r.projectId, "删除资料“" + r.title + "”");
        saveState(); render(); toast("资料已删除");
      }
    } else if (action === "advance-question") {
      advanceQuestion(actionEl.dataset.id);
    } else if (action === "advance-design") {
      advanceDesign(actionEl.dataset.id);
    } else if (action === "reset-data") {
      resetData();
    } else if (action === "search-result") {
      searchPanel.hidden = true;
      globalSearch.value = "";
      if (actionEl.dataset.view === "project") openProject(actionEl.dataset.project);
    }
  });

  document.addEventListener("change", (event) => {
    const id = event.target.id;
    const value = event.target.value;
    if (id === "taskProjectFilter") { ui.projectFilter = value; render(); }
    else if (id === "taskStatusFilter") { ui.taskStatus = value; render(); }
    else if (id === "resourceProjectFilter") { ui.resourceProject = value; render(); }
    else if (id === "resourceTypeFilter") { ui.resourceType = value; render(); }
    else if (id === "resourceCategoryFilter") { ui.resourceCategory = value; render(); }
    else if (id === "resourceStatusFilter") { ui.resourceStatus = value; render(); }
    else if (id === "questionProjectFilter") { ui.questionProject = value; render(); }
    else if (id === "designProjectFilter") { ui.designProject = value; render(); }
    else if (id === "designStatusFilter") { ui.designStatus = value; render(); }
    else if (id === "reviewProjectFilter") { ui.reviewProject = value; render(); }
  });

  document.addEventListener("input", (event) => {
    const id = event.target.id;
    if (id === "taskSearch") { ui.taskSearch = event.target.value; preserveFocusRender(id); }
    else if (id === "resourceSearch") { ui.resourceSearch = event.target.value; preserveFocusRender(id); }
    else if (id === "questionSearch") { ui.questionSearch = event.target.value; preserveFocusRender(id); }
    else if (id === "designSearch") { ui.designSearch = event.target.value; preserveFocusRender(id); }
    else if (id === "globalSearch") { runGlobalSearch(event.target.value); }
  });

  document.getElementById("exportBtn").addEventListener("click", exportData);

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (modalRoot.innerHTML) closeModal();
      else if (drawerRoot.innerHTML) closeDrawer();
      else searchPanel.hidden = true;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      globalSearch.focus();
    }
  });

  window.HRWF_APP = {
    getState: () => state,
    getProject,
    projectTasks,
    projectResources,
    projectQuestions,
    projectDesigns,
    projectReviews,
    currentStage,
    stageStatus,
    addActivity,
    saveState,
    render,
    navigate,
    toast,
    openModal,
    closeModal,
    esc,
    uid,
    today
  };

  if (window.HRTutor) window.HRTutor.init(window.HRWF_APP);
  render();
})();
