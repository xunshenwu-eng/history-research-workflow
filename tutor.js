(function (global) {
  const Adapter = global.DeepTutorAdapter;
  const STORAGE_KEY = "shiyanliu-tutor-v1";
  const MODES = {
    diagnose: { label: "研究问题诊断", hint: "检查问题边界、证据链、反例与可验证性" },
    source: { label: "史料解读", hint: "检查来源、语境、互证与史实／推断边界" },
    design: { label: "教学方案迭代", hint: "检查目标—任务—评价一致性与分层支架" },
    review: { label: "成果评审预检", hint: "检查完整性、可追溯、可复现与推广边界" }
  };

  let api = null;
  let state = {
    projectId: null,
    mode: "diagnose",
    source: "deeptutor",
    kbName: "",
    searchQuery: "",
    searchResults: [],
    searching: false,
    messages: [],
    sessionId: null,
    sending: false,
    draft: "",
    context: { resourceIds: [], questionIds: [], designId: "", stageId: "" },
    status: { deeptutor: null, bridge: null },
    knowledgeBases: []
  };

  function loadLocal() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      if (saved && typeof saved === "object") {
        state.mode = MODES[saved.mode] ? saved.mode : "diagnose";
        state.projectId = saved.projectId || null;
        state.source = ["deeptutor", "obsidian", "project"].includes(saved.source) ? saved.source : "deeptutor";
        state.kbName = saved.kbName || "";
        state.messages = Array.isArray(saved.messages) ? saved.messages.slice(-40) : [];
        state.sessionId = saved.sessionId || null;
        state.draft = saved.draft || "";
        state.context = Object.assign({ resourceIds: [], questionIds: [], designId: "", stageId: "" }, saved.context || {});
      }
    } catch (error) {}
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        projectId: state.projectId,
        mode: state.mode,
        source: state.source,
        kbName: state.kbName,
        messages: state.messages.slice(-40),
        sessionId: state.sessionId,
        draft: state.draft,
        context: state.context
      }));
    } catch (error) {}
  }

  function esc(value) {
    return api ? api.esc(value) : String(value == null ? "" : value);
  }

  function getProject(projectId) {
    return api && api.getProject(projectId || state.projectId);
  }

  function currentProject() {
    return getProject(state.projectId);
  }

  function currentContext() {
    const project = currentProject();
    if (!project) return { project: null, stage: null, resources: [], questions: [], design: null };
    const stage = global.HRWF.STAGES.find((item) => item.id === state.context.stageId) || null;
    let resources = api.projectResources(project.id);
    let questions = api.projectQuestions(project.id);
    if (state.context.resourceIds && state.context.resourceIds.length) {
      resources = resources.filter((item) => state.context.resourceIds.includes(item.id));
    }
    if (state.context.questionIds && state.context.questionIds.length) {
      questions = questions.filter((item) => state.context.questionIds.includes(item.id));
    }
    const design = api.projectDesigns(project.id).find((item) => item.id === state.context.designId) || null;
    return { project, stage, resources, questions, design };
  }

  function statusBadge(label, online, unknown) {
    const tone = unknown ? "slate" : online ? "green" : "red";
    const text = unknown ? "待检测" : online ? label : "离线";
    return `<span class="badge ${tone}">${esc(text)}</span>`;
  }

  function renderDashboardCard() {
    const dt = state.status.deeptutor;
    const bridge = state.status.bridge;
    return `
      <section class="panel tutor-dashboard-card" style="margin-top:18px">
        <div class="panel-head">
          <div><div class="panel-title">DeepTutor 本地智能辅导</div><div class="panel-sub">项目上下文 + 知识库检索 + 流式辅导；离线时自动降级</div></div>
          <div>${statusBadge("在线", dt && dt.online, !dt)} ${statusBadge("知识桥接", bridge && bridge.online, !bridge)}</div>
        </div>
        <div class="panel-body tutor-dashboard-body">
          <div>
            <strong>把研究问题、史料与教学方案带入同一场辅导</strong>
            <p class="muted">在线通道调用 DeepTutor RAG 与 WebSocket；离线通道检索 Obsidian 并生成规则式检查单。所有 AI 输出均需人工核验。</p>
          </div>
          <div class="page-actions">
            <button class="btn" data-action="tutor-refresh" type="button">检测服务</button>
            <button class="btn primary" data-action="nav" data-view="tutor" type="button">进入智能辅导</button>
          </div>
        </div>
      </section>
    `;
  }

  function renderStatusCards() {
    const dt = state.status.deeptutor;
    const bridge = state.status.bridge;
    const context = currentContext();
    return `
      <section class="tutor-status-grid">
        <div class="panel tutor-status-card">
          <div class="tutor-status-top"><span class="tutor-status-icon">DT</span><div><strong>DeepTutor</strong><div class="panel-sub">RAG + WebSocket 辅导</div></div>${statusBadge("在线", dt && dt.online, !dt)}</div>
          <p class="muted">${dt ? esc(dt.message) : "尚未检测本地 8001 服务"}</p>
          ${dt && dt.online ? `<div class="tutor-inline-meta">模型：${esc(dt.model || "未返回")} · Embedding：${esc(dt.embedding || "未返回")}</div>` : ""}
        </div>
        <div class="panel tutor-status-card">
          <div class="tutor-status-top"><span class="tutor-status-icon">KB</span><div><strong>本地知识库桥接</strong><div class="panel-sub">只读检索 Obsidian Markdown</div></div>${statusBadge("在线", bridge && bridge.online, !bridge)}</div>
          <p class="muted">${bridge ? esc(bridge.message) : "尚未检测本地 8766 服务"}</p>
          ${bridge && bridge.online && bridge.data ? `<div class="tutor-inline-meta">已索引 ${esc(bridge.data.notes || 0)} 篇笔记 · ${esc((bridge.data.sources || []).length)} 个来源</div>` : ""}
        </div>
        <div class="panel tutor-status-card">
          <div class="tutor-status-top"><span class="tutor-status-icon">CTX</span><div><strong>当前研究上下文</strong><div class="panel-sub">项目 / 阶段 / 资料 / 问题 / 方案</div></div>${badgePlain(context.project ? "已关联" : "未关联")}</div>
          <p class="muted">${context.project ? esc(context.project.title) : "选择项目后，辅导会自动携带对应研究材料。"}</p>
          ${context.project ? `<div class="tutor-inline-meta">${context.resources.length} 份资料 · ${context.questions.length} 个问题${context.design ? " · 1 个方案" : ""}</div>` : ""}
        </div>
      </section>
    `;
  }

  function badgePlain(text) {
    return `<span class="badge plain">${esc(text)}</span>`;
  }

  function renderKnowledgePanel() {
    const sources = state.status.bridge && state.status.bridge.online && state.status.bridge.data
      ? (state.status.bridge.data.sources || [])
      : [];
    return `
      <aside class="panel tutor-kb-panel">
        <div class="panel-head"><div><div class="panel-title">知识库检索</div><div class="panel-sub">结果可加入提示词或收录到项目</div></div></div>
        <div class="panel-body">
          <div class="form-field">
            <label for="tutorSource">检索来源</label>
            <select id="tutorSource">
              <option value="deeptutor" ${state.source === "deeptutor" ? "selected" : ""}>DeepTutor 知识库</option>
              <option value="obsidian" ${state.source === "obsidian" ? "selected" : ""}>Obsidian 本地知识库</option>
              <option value="project" ${state.source === "project" ? "selected" : ""}>当前项目资料</option>
            </select>
          </div>
          ${state.source === "deeptutor" ? `
            <div class="form-field" style="margin-top:10px">
              <label for="tutorKb">知识库</label>
              <select id="tutorKb">
                <option value="">${state.knowledgeBases.length ? "请选择知识库" : "暂无已注册知识库"}</option>
                ${state.knowledgeBases.map((kb) => `<option value="${esc(kb.name)}" ${state.kbName === kb.name ? "selected" : ""}>${esc(kb.name)}${kb.statistics && kb.statistics.rag_initialized ? " · 已索引" : ""}</option>`).join("")}
              </select>
            </div>` : state.source === "obsidian" ? `
            <div class="form-field" style="margin-top:10px">
              <label for="tutorObsidianSource">知识库范围</label>
              <select id="tutorObsidianSource">
                <option value="">全部来源</option>
                ${sources.map((source) => `<option value="${esc(source.id)}">${esc(source.label || source.id)} · ${esc(source.count || 0)} 篇</option>`).join("")}
              </select>
            </div>` : ""}
          <div class="tutor-search-row">
            <input id="tutorSearch" type="search" value="${esc(state.searchQuery)}" placeholder="输入关键词，如：史料实证">
            <button class="btn primary" data-action="tutor-search" type="button">检索</button>
          </div>
          <div class="tutor-search-meta">${state.searching ? "检索中…" : `共 ${state.searchResults.length} 条结果`}</div>
          <div class="tutor-results">
            ${renderSearchResults()}
          </div>
        </div>
      </aside>
    `;
  }

  function renderSearchResults() {
    if (!state.searchResults.length) {
      return `<div class="empty-state">尚无检索结果。可先检索“史料实证”“乡土史”“材料题”等主题。</div>`;
    }
    return state.searchResults.map((item, index) => `
      <article class="tutor-result">
        <div class="tutor-result-title">${esc(item.title || item.path || "未命名结果")}</div>
        <div class="tutor-result-meta">${esc(item.sourceLabel || item.source || "项目资料")}${item.page ? " · 第 " + esc(item.page) + " 页" : ""}</div>
        <p>${esc(item.snippet || item.content || item.note || "")}</p>
        <div class="row-actions">
          <button class="btn small ghost" data-action="tutor-view-result" data-index="${index}" type="button">查看</button>
          <button class="btn small" data-action="tutor-use-result" data-index="${index}" type="button">加入提示词</button>
          <button class="btn small ghost" data-action="tutor-save-result" data-index="${index}" type="button">收录到项目</button>
        </div>
      </article>
    `).join("");
  }

  function renderChatPanel() {
    const context = currentContext();
    return `
      <section class="panel tutor-chat-panel">
        <div class="panel-head">
          <div><div class="panel-title">研究辅导对话</div><div class="panel-sub">${esc((MODES[state.mode] || MODES.diagnose).hint)}</div></div>
          <div class="row-actions">
            <select id="tutorMode" aria-label="辅导模式">${Object.entries(MODES).map(([key, meta]) => `<option value="${key}" ${state.mode === key ? "selected" : ""}>${meta.label}</option>`).join("")}</select>
            <button class="btn small ghost" data-action="tutor-clear" type="button">清空</button>
          </div>
        </div>
        <div class="tutor-messages" id="tutorMessages">
          ${renderMessages()}
        </div>
        <div class="tutor-composer">
          <div class="tutor-context-strip">
            <span>${badgePlain(context.project ? context.project.id : "未选择项目")}</span>
            ${context.stage ? `<span>${badgePlain(context.stage.name)}</span>` : ""}
            <span>${badgePlain(context.resources.length + " 份资料")}</span>
            <span>${badgePlain(context.questions.length + " 个问题")}</span>
            ${context.design ? `<span>${badgePlain(context.design.title)}</span>` : ""}
          </div>
          <textarea id="tutorPrompt" placeholder="输入研究问题，或从左侧知识库加入线索…">${esc(state.draft)}</textarea>
          <div class="tutor-composer-foot">
            <span class="muted">${state.status.deeptutor && state.status.deeptutor.online ? "在线：DeepTutor 生成" : "离线：规则辅助 + 本地检索"} · 输出须人工核验</span>
            <button class="btn primary" data-action="tutor-send" type="button" ${state.sending ? "disabled" : ""}>${state.sending ? "辅导中…" : "发送辅导"}</button>
          </div>
        </div>
      </section>
    `;
  }

  function renderMessages() {
    if (!state.messages.length) {
      return `<div class="tutor-empty">
        <div class="tutor-empty-mark">史</div>
        <h3>从当前项目开始一场研究辅导</h3>
        <p>可先诊断研究问题，也可解读一份史料、迭代教学方案或预检成果。左侧检索结果可加入提示词。</p>
        <div class="tutor-quick-grid">
          ${Object.entries(MODES).map(([key, meta]) => `<button class="btn" data-action="tutor-quick" data-mode="${key}" type="button">${meta.label}</button>`).join("")}
        </div>
      </div>`;
    }
    return state.messages.map((message, index) => {
      if (message.role === "user") {
        return `<article class="tutor-message user"><div class="tutor-message-label">你</div><div class="tutor-message-body">${formatMessage(message.content)}</div></article>`;
      }
      return `<article class="tutor-message assistant">
        <div class="tutor-message-label">${message.engine === "deeptutor" ? "DeepTutor" : message.engine === "offline" ? "离线辅助" : "研究助手"}${message.pending ? " · 处理中" : ""}</div>
        <div class="tutor-message-body">${message.pending ? `<div class="tutor-pending"><span class="tutor-spinner"></span><span id="tutorPendingLabel">${esc(message.pendingLabel || "正在组织研究上下文…")}</span></div>` : formatMessage(message.content || "")}</div>
        ${message.sources && message.sources.length ? renderMessageSources(message.sources) : ""}
        ${!message.pending && message.content ? `<div class="row-actions" style="margin-top:8px"><button class="btn small ghost" data-action="tutor-copy" data-index="${index}" type="button">复制回答</button></div>` : ""}
      </article>`;
    }).join("");
  }

  function renderMessageSources(sources) {
    return `<div class="tutor-message-sources"><strong>引用线索</strong>${sources.slice(0, 6).map((source) => `<div>· ${esc(source.title || source.source || source.path || "未命名来源")}${source.page ? "（第 " + esc(source.page) + " 页）" : ""}</div>`).join("")}</div>`;
  }

  function renderContextPanel() {
    const context = currentContext();
    return `
      <aside class="panel tutor-context-panel">
        <div class="panel-head"><div><div class="panel-title">项目上下文</div><div class="panel-sub">只携带当前项目的研究材料</div></div></div>
        <div class="panel-body">
          <div class="form-field">
            <label for="tutorProject">关联项目</label>
            <select id="tutorProject">
              <option value="">不关联项目</option>
              ${api.getState().projects.map((project) => `<option value="${esc(project.id)}" ${state.projectId === project.id ? "selected" : ""}>${esc(project.title)}</option>`).join("")}
            </select>
          </div>
          ${context.project ? `
            <div class="tutor-context-block">
              <div class="tutor-context-title">${esc(context.project.title)}</div>
              <p class="muted">${esc(context.project.summary || "")}</p>
              <div class="kv">
                <dt>当前阶段</dt><dd>${esc(state.context.stageId ? (global.HRWF.STAGES.find((s) => s.id === state.context.stageId) || {}).name : "自动判断")}</dd>
                <dt>资料</dt><dd>${context.resources.length} 份</dd>
                <dt>研究问题</dt><dd>${context.questions.length} 个</dd>
                <dt>教学方案</dt><dd>${esc(context.design ? context.design.title : "未指定")}</dd>
              </div>
            </div>
            <div class="tutor-context-actions">
              <button class="btn small" data-action="tutor-quick" data-mode="diagnose" type="button">诊断问题</button>
              <button class="btn small" data-action="tutor-quick" data-mode="source" type="button">解读史料</button>
              <button class="btn small" data-action="tutor-quick" data-mode="design" type="button">迭代方案</button>
              <button class="btn small" data-action="tutor-quick" data-mode="review" type="button">评审预检</button>
            </div>
          ` : `<div class="empty-state">选择项目后显示研究上下文。</div>`}
          <div class="divider"></div>
          <div class="tutor-safety">
            <strong>使用边界</strong>
            <p>AI 输出是研究辅助，不是史料事实本身。涉及出处、年代、引文与政策表述时，必须回到原始资料核验。</p>
            <p>Obsidian 桥接只读；凭据、密码、封存目录等默认排除。DeepTutor 当前是否完全离线，以其模型配置为准。</p>
          </div>
          <button class="btn ghost small" data-action="tutor-settings" type="button" style="width:100%;justify-content:center;margin-top:10px">接入设置</button>
        </div>
      </aside>
    `;
  }

  function renderView() {
    if (!api) return `<div class="empty-state">智能辅导模块尚未初始化。</div>`;
    return `
      <section class="page-head">
        <div><h1>DeepTutor 本地智能辅导</h1><p>把课题、史料、研究问题与教学方案放进同一上下文；在线调用本地 DeepTutor，离线使用知识库检索与规则式辅助。</p></div>
        <div class="page-actions">
          <button class="btn" data-action="tutor-refresh" type="button">刷新服务状态</button>
          <button class="btn" data-action="tutor-settings" type="button">接入设置</button>
        </div>
      </section>
      ${renderStatusCards()}
      <section class="tutor-layout">
        ${renderKnowledgePanel()}
        ${renderChatPanel()}
        ${renderContextPanel()}
      </section>
    `;
  }

  function formatMessage(text) {
    const lines = String(text || "").split("\n");
    return lines.map((line) => {
      const escaped = esc(line);
      if (/^###\s+/.test(line)) return `<h4>${inlineMarkdown(escaped.replace(/^###\s+/, ""))}</h4>`;
      if (/^##\s+/.test(line)) return `<h4>${inlineMarkdown(escaped.replace(/^##\s+/, ""))}</h4>`;
      if (/^>\s?/.test(line)) return `<blockquote>${inlineMarkdown(escaped.replace(/^>\s?/, ""))}</blockquote>`;
      if (/^-\s+/.test(line)) return `<div class="tutor-bullet">• ${inlineMarkdown(escaped.replace(/^-\s+/, ""))}</div>`;
      if (!line.trim()) return "<div class='tutor-line-space'>&nbsp;</div>";
      return `<div>${inlineMarkdown(escaped)}</div>`;
    }).join("");
  }

  function inlineMarkdown(text) {
    return text
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/`([^`]+)`/g, "<code>$1</code>");
  }

  async function refreshStatus(renderAfter) {
    const tasks = [Adapter.health(), Adapter.bridgeHealth()];
    const [deeptutor, bridge] = await Promise.all(tasks);
    state.status.deeptutor = deeptutor;
    state.status.bridge = bridge;
    if (deeptutor.online) {
      try {
        state.knowledgeBases = await Adapter.listKnowledgeBases();
        if (!state.kbName && state.knowledgeBases.length) state.kbName = state.knowledgeBases[0].name;
      } catch (error) {
        state.knowledgeBases = [];
      }
    } else {
      state.knowledgeBases = [];
    }
    if (renderAfter !== false && api) api.render();
    return { deeptutor, bridge };
  }

  async function searchKnowledge() {
    const input = document.getElementById("tutorSearch");
    state.searchQuery = input ? input.value : state.searchQuery;
    const sourceSelect = document.getElementById("tutorSource");
    if (sourceSelect) state.source = sourceSelect.value;
    const kbSelect = document.getElementById("tutorKb");
    if (kbSelect) state.kbName = kbSelect.value;
    const obsidianSelect = document.getElementById("tutorObsidianSource");
    const sourceId = obsidianSelect ? obsidianSelect.value : "";
    if (!state.searchQuery.trim()) {
      api.toast("请输入检索关键词");
      return;
    }
    state.searching = true;
    if (api) api.render();
    try {
      if (state.source === "deeptutor") {
        if (!state.status.deeptutor || !state.status.deeptutor.online) throw new Error("DeepTutor 离线，请切换 Obsidian 或项目资料检索");
        if (!state.kbName) throw new Error("DeepTutor 当前没有可用知识库");
        const result = await Adapter.ragSearch(state.searchQuery, state.kbName);
        state.searchResults = (result.sources || []).map((item) => ({
          title: item.title || item.source || state.searchQuery,
          snippet: item.content || result.answer || "",
          sourceLabel: "DeepTutor · " + (item.kb_name || state.kbName),
          source: item.source || "",
          page: item.page || "",
          path: item.source || "",
          raw: item
        }));
      } else if (state.source === "obsidian") {
        if (!state.status.bridge || !state.status.bridge.online) throw new Error("知识库桥接离线，请先启动 knowledge-bridge.py");
        state.searchResults = await Adapter.searchLocalKnowledge(state.searchQuery, sourceId);
      } else {
        const project = currentProject();
        const pool = project ? api.projectResources(project.id) : api.getState().resources;
        const query = state.searchQuery.toLowerCase();
        state.searchResults = pool.filter((item) => [item.title, item.source, item.note, (item.tags || []).join(" ")].join(" ").toLowerCase().includes(query)).map((item) => ({
          title: item.title,
          snippet: item.note || item.source || "",
          sourceLabel: "项目资料 · " + (item.type || "其他"),
          source: item.source || "",
          path: item.id,
          resourceId: item.id
        }));
      }
    } catch (error) {
      state.searchResults = [];
      api.toast(error.message, true);
    } finally {
      state.searching = false;
      persist();
      if (api) api.render();
    }
  }

  function resultAt(index) {
    return state.searchResults[Number(index)];
  }

  function useResult(index) {
    const item = resultAt(index);
    if (!item) return;
    const block = [
      "【检索线索】",
      item.title || item.path || "未命名结果",
      item.snippet || item.note || "",
      item.path ? "来源路径：" + item.path : "",
      ""
    ].filter(Boolean).join("\n");
    state.draft = (state.draft ? state.draft + "\n\n" : "") + block;
    persist();
    api.render();
    const prompt = document.getElementById("tutorPrompt");
    if (prompt) {
      prompt.focus();
      prompt.setSelectionRange(prompt.value.length, prompt.value.length);
    }
    api.toast("检索线索已加入提示词");
  }

  async function viewResult(index) {
    const item = resultAt(index);
    if (!item) return;
    let content = item.snippet || item.note || item.content || "暂无摘要";
    let title = item.title || "检索结果";
    if (state.source === "obsidian" && item.path) {
      try {
        const note = await Adapter.readLocalNote(item.path);
        content = note.content || content;
        title = note.title || title;
      } catch (error) {
        api.toast("读取笔记失败：" + error.message, true);
        return;
      }
    }
    api.openModal(title, `<div class="hint-box" style="margin-bottom:12px">${esc(item.sourceLabel || item.source || "本地来源")}${item.path ? "<br>" + esc(item.path) : ""}</div><div class="tutor-note-preview">${formatMessage(content)}</div>`, () => api.closeModal());
  }

  function saveResult(index) {
    const item = resultAt(index);
    const project = currentProject();
    if (!item || !project) {
      api.toast("请先选择项目，再收录检索结果", true);
      return;
    }
    api.getState().resources.unshift({
      id: api.uid("R"),
      projectId: project.id,
      title: item.title || "知识库检索结果",
      type: "其他",
      category: "教学理论",
      source: item.path || item.source || item.sourceLabel || "本地知识库",
      credibility: "中",
      status: "verified",
      addedAt: api.today(),
      tags: item.tags || ["知识库检索"],
      note: (item.snippet || "").slice(0, 500)
    });
    api.addActivity(project.id, "从智能辅导知识库收录“" + (item.title || "检索结果") + "”");
    api.saveState();
    api.render();
    api.toast("已收录到当前项目资料库");
  }

  function quickPrompt(mode) {
    const context = currentContext();
    const project = context.project;
    const templates = {
      diagnose: project
        ? `请围绕项目“${project.title}”中的研究问题进行诊断：\n1. 问题边界是否清楚；\n2. 现有证据是否足够；\n3. 还缺哪些反例、样本或文献；\n4. 下一步最小可执行研究动作是什么。`
        : "请诊断我提出的研究问题是否可验证，并列出证据缺口与下一步动作。",
      source: project
        ? `请解读本项目资料“${(context.resources[0] || {}).title || project.title + "相关史料"}”：\n1. 来源与语境；\n2. 可直接陈述的史实；\n3. 需要互证的内容；\n4. 适合转化为哪些历史教学任务。`
        : "请按来源、语境、互证、推断边界四个维度解读一份史料。",
      design: project
        ? `请迭代本项目教学方案“${(context.design || {}).title || "未命名方案"}”：\n1. 目标—任务—评价一致性；\n2. 史料难度与支架；\n3. 分层设计；\n4. 可收集的学习证据。`
        : "请检查教学方案的目标、任务、评价与证据链，并给出修订顺序。",
      review: project
        ? `请对项目“${project.title}”的阶段性成果进行评审预检：\n1. 完整性；\n2. 结论可追溯性；\n3. 研究可复现性；\n4. 推广边界与局限。`
        : "请从完整性、可追溯、可复现、推广边界四方面预检研究成果。"
    };
    return templates[mode] || templates.diagnose;
  }

  function setMode(mode, replaceDraft) {
    if (!MODES[mode]) return;
    state.mode = mode;
    if (replaceDraft) state.draft = quickPrompt(mode);
    persist();
    api.render();
  }

  function buildPrompt() {
    const context = currentContext();
    const modeLabel = (MODES[state.mode] || MODES.diagnose).label;
    const lines = [
      `【辅导模式】${modeLabel}`,
      `【用户问题】${state.draft.trim() || quickPrompt(state.mode)}`,
      ""
    ];
    if (context.project) {
      lines.push("【项目上下文】");
      lines.push(`项目：${context.project.title}`);
      lines.push(`摘要：${context.project.summary || ""}`);
      if (context.stage) lines.push(`阶段：${context.stage.name}；阶段产出：${context.stage.output}`);
      if (context.resources.length) {
        lines.push("资料：" + context.resources.map((item) => `《${item.title}》（${item.source || item.type}）`).join("；"));
      }
      if (context.questions.length) {
        lines.push("研究问题：" + context.questions.map((item) => item.text).join("；"));
      }
      if (context.design) lines.push(`教学方案：${context.design.title}；${context.design.content || ""}`);
      lines.push("");
    }
    lines.push("请输出：关键判断、依据或引用线索、风险与待核验事项、下一步动作。不要编造史料出处；无法确认的内容明确标注。");
    return lines.join("\n");
  }

  async function sendMessage() {
    if (state.sending) return;
    const promptEl = document.getElementById("tutorPrompt");
    const draft = promptEl ? promptEl.value : state.draft;
    if (!draft.trim()) {
      api.toast("请输入辅导问题");
      return;
    }
    state.draft = draft.trim();
    state.messages.push({ role: "user", content: state.draft, time: Date.now() });
    const assistant = { role: "assistant", content: "", engine: "pending", pending: true, pendingLabel: "正在组织研究上下文…", sources: [], time: Date.now() };
    state.messages.push(assistant);
    state.sending = true;
    state.draft = "";
    persist();
    api.render();

    const fullPrompt = buildPrompt();
    if (state.status.deeptutor && state.status.deeptutor.online) {
      try {
        const result = await Adapter.chat({
          content: fullPrompt,
          kbName: state.source === "deeptutor" ? state.kbName : "",
          sessionId: state.sessionId,
          onEvent: (event) => {
            if (event.type === "tool_call") assistant.pendingLabel = "正在检索知识库…";
            else if (event.type === "content") assistant.pendingLabel = "正在生成辅导回答…";
            const label = document.getElementById("tutorPendingLabel");
            if (label) label.textContent = assistant.pendingLabel;
          }
        });
        assistant.content = result.answer || "DeepTutor 未返回文本内容。";
        assistant.sources = result.sources || [];
        assistant.engine = "deeptutor";
        assistant.pending = false;
        state.sessionId = result.sessionId || state.sessionId;
      } catch (error) {
        await runOfflineFallback(fullPrompt, "DeepTutor 调用失败：" + error.message);
      }
    } else {
      await runOfflineFallback(fullPrompt, "DeepTutor 当前离线");
    }

    assistant.pending = false;
    state.sending = false;
    persist();
    api.render();
    const messages = document.getElementById("tutorMessages");
    if (messages) messages.scrollTop = messages.scrollHeight;
  }

  async function runOfflineFallback(prompt, reason) {
    const assistant = state.messages[state.messages.length - 1];
    assistant.pendingLabel = "正在检索本地知识库…";
    const label = document.getElementById("tutorPendingLabel");
    if (label) label.textContent = assistant.pendingLabel;
    let localResults = [];
    if (state.status.bridge && state.status.bridge.online) {
      try {
        const terms = prompt.replace(/【[\s\S]*?】/g, " ").split(/\s+/).filter((term) => term.length >= 2).slice(0, 4).join(" ");
        localResults = await Adapter.searchLocalKnowledge(terms || "历史教学", "", 5);
      } catch (error) {}
    }
    assistant.content = "> 降级原因：" + reason + "\n\n" + Adapter.offlineAssist({
      mode: state.mode,
      prompt: state.draft || prompt,
      context: currentContext(),
      localResults
    });
    assistant.sources = localResults.map((item) => ({ title: item.title, path: item.path, source: item.sourceLabel }));
    assistant.engine = "offline";
  }

  function clearMessages() {
    state.messages = [];
    state.sessionId = null;
    persist();
    api.render();
  }

  async function copyMessage(index) {
    const message = state.messages[Number(index)];
    if (!message) return;
    try {
      await navigator.clipboard.writeText(message.content || "");
      api.toast("回答已复制");
    } catch (error) {
      api.toast("复制失败，请手动选择文本", true);
    }
  }

  function openSettings() {
    const config = Adapter.getConfig();
    api.openModal("智能辅导接入设置", `
      <div class="form-grid">
        <div class="form-field"><label>DeepTutor 启用</label><select name="deeptutorEnabled"><option value="true" ${config.deeptutor.enabled ? "selected" : ""}>启用</option><option value="false" ${!config.deeptutor.enabled ? "selected" : ""}>关闭</option></select></div>
        <div class="form-field"><label>知识库桥接启用</label><select name="bridgeEnabled"><option value="true" ${config.bridge.enabled ? "selected" : ""}>启用</option><option value="false" ${!config.bridge.enabled ? "selected" : ""}>关闭</option></select></div>
        <div class="form-field full"><label>DeepTutor HTTP 地址</label><input name="httpBase" value="${esc(config.deeptutor.httpBase)}" required></div>
        <div class="form-field full"><label>DeepTutor WebSocket 地址</label><input name="wsBase" value="${esc(config.deeptutor.wsBase)}" required></div>
        <div class="form-field full"><label>知识库桥接地址</label><input name="bridgeBase" value="${esc(config.bridge.base)}" required></div>
      </div>
      <div class="hint-box" style="margin-top:14px">DeepTutor 默认：HTTP 8001 / WebSocket 8001；知识库桥接默认：8766。修改后会立即重新检测服务。</div>
    `, (data) => {
      const next = {
        deeptutor: {
          enabled: data.deeptutorEnabled === "true",
          httpBase: data.httpBase.trim(),
          wsBase: data.wsBase.trim(),
          timeoutMs: config.deeptutor.timeoutMs
        },
        bridge: {
          enabled: data.bridgeEnabled === "true",
          base: data.bridgeBase.trim(),
          timeoutMs: config.bridge.timeoutMs
        },
        tutor: config.tutor
      };
      global.HRWF_INTEGRATION.save(next);
      api.closeModal();
      api.toast("接入设置已保存");
      refreshStatus(true);
    });
  }

  function openWithContext(options) {
    const input = options || {};
    if (input.projectId) {
      state.projectId = input.projectId;
      state.context = { resourceIds: [], questionIds: [], designId: "", stageId: input.stageId || "" };
    }
    if (input.mode && MODES[input.mode]) state.mode = input.mode;
    if (input.resourceId) state.context.resourceIds = [input.resourceId];
    if (input.questionId) state.context.questionIds = [input.questionId];
    if (input.designId) state.context.designId = input.designId;
    state.draft = input.prompt || quickPrompt(state.mode);
    persist();
    api.navigate("tutor");
    if (!state.status.deeptutor || !state.status.bridge) refreshStatus(false);
  }

  function syncProject(projectId) {
    state.projectId = projectId || null;
    state.context = { resourceIds: [], questionIds: [], designId: "", stageId: "" };
    persist();
    api.render();
  }

  function init(appApi) {
    api = appApi;
    loadLocal();
    document.addEventListener("click", (event) => {
      const el = event.target.closest("[data-action]");
      if (!el) return;
      const action = el.dataset.action;
      if (action === "tutor-refresh") refreshStatus(true);
      else if (action === "tutor-search") searchKnowledge();
      else if (action === "tutor-send") sendMessage();
      else if (action === "tutor-clear") clearMessages();
      else if (action === "tutor-settings") openSettings();
      else if (action === "tutor-quick") setMode(el.dataset.mode, true);
      else if (action === "tutor-use-result") useResult(el.dataset.index);
      else if (action === "tutor-view-result") viewResult(el.dataset.index);
      else if (action === "tutor-save-result") saveResult(el.dataset.index);
      else if (action === "tutor-copy") copyMessage(el.dataset.index);
      else if (action === "tutor-context") openWithContext({
        projectId: el.dataset.project,
        mode: el.dataset.mode,
        resourceId: el.dataset.resource,
        questionId: el.dataset.question,
        designId: el.dataset.design,
        stageId: el.dataset.stage,
        prompt: el.dataset.prompt
      });
    });
    document.addEventListener("change", (event) => {
      const id = event.target.id;
      if (id === "tutorSource") { state.source = event.target.value; state.searchResults = []; persist(); api.render(); }
      else if (id === "tutorKb") { state.kbName = event.target.value; persist(); }
      else if (id === "tutorMode") { state.mode = event.target.value; persist(); api.render(); }
      else if (id === "tutorProject") syncProject(event.target.value);
      else if (id === "tutorObsidianSource") { /* used on next search */ }
    });
    document.addEventListener("input", (event) => {
      if (event.target.id === "tutorPrompt") state.draft = event.target.value;
      if (event.target.id === "tutorSearch") state.searchQuery = event.target.value;
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && event.target.id === "tutorSearch") {
        event.preventDefault();
        searchKnowledge();
      }
      if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && event.target.id === "tutorPrompt") {
        event.preventDefault();
        sendMessage();
      }
    });
    refreshStatus(false);
  }

  global.HRTutor = {
    init,
    renderView,
    renderDashboardCard,
    refreshStatus,
    openWithContext,
    getState: () => state
  };
})(window);
