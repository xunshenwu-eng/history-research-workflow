(function (global) {
  const configStore = global.HRWF_INTEGRATION;

  function getConfig() {
    return configStore ? configStore.load() : configStore.defaults;
  }

  async function fetchJson(url, options) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options && options.timeoutMs || 3500);
    try {
      const response = await fetch(url, {
        ...(options || {}),
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          ...((options && options.headers) || {})
        }
      });
      const text = await response.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch (error) { data = { raw: text }; }
      if (!response.ok) {
        const message = data && (data.detail || data.message || data.error) || ("HTTP " + response.status);
        throw new Error(String(message));
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  async function health() {
    const config = getConfig();
    if (!config.deeptutor.enabled) {
      return { online: false, enabled: false, message: "DeepTutor 接入已在设置中关闭" };
    }
    try {
      const status = await fetchJson(config.deeptutor.httpBase + "/api/v1/system/status", { timeoutMs: config.deeptutor.timeoutMs });
      return {
        online: true,
        enabled: true,
        status,
        model: status.llm && status.llm.model,
        embedding: status.embeddings && status.embeddings.model,
        message: "服务在线；configured 仅代表配置存在，仍需实际调用验证"
      };
    } catch (error) {
      return { online: false, enabled: true, message: error.name === "AbortError" ? "连接超时" : error.message };
    }
  }

  async function listKnowledgeBases() {
    const config = getConfig();
    const data = await fetchJson(config.deeptutor.httpBase + "/api/v1/knowledge/list", { timeoutMs: config.deeptutor.timeoutMs });
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data.knowledge_bases)) return data.knowledge_bases;
    if (data && Array.isArray(data.items)) return data.items;
    return [];
  }

  function normalizeSources(input) {
    if (!input) return [];
    if (Array.isArray(input)) return input.filter((item) => item && typeof item === "object");
    if (typeof input === "object") {
      return ["rag", "web", "sources"].flatMap((key) => Array.isArray(input[key]) ? input[key] : []);
    }
    return [];
  }

  async function ragSearch(query, kbName) {
    const config = getConfig();
    if (!kbName) throw new Error("请先选择 DeepTutor 知识库");
    const data = await fetchJson(config.deeptutor.httpBase + "/api/v1/plugins/tools/rag/execute", {
      method: "POST",
      timeoutMs: 30000,
      body: JSON.stringify({ params: { query: String(query || "").trim(), kb_name: kbName } })
    });
    return {
      answer: data.content || (data.metadata && (data.metadata.answer || data.metadata.content)) || "",
      sources: normalizeSources(data.sources),
      metadata: data.metadata || {}
    };
  }

  function chat(options) {
    const settings = options || {};
    const config = getConfig();
    if (!config.deeptutor.enabled) return Promise.reject(new Error("DeepTutor 接入已在设置中关闭"));
    if (!settings.content || !String(settings.content).trim()) return Promise.reject(new Error("请输入辅导问题"));

    const knowledgeBases = settings.kbName ? [settings.kbName] : [];
    const tools = settings.kbName ? ["rag"] : [];

    return new Promise((resolve, reject) => {
      let socket = null;
      let settled = false;
      let answer = "";
      let sources = [];
      let sessionId = settings.sessionId || null;
      let turnId = null;
      let lastSeq = 0;
      let heartbeat = null;
      let lastReceivedAt = Date.now();
      const startedAt = Date.now();
      // DeepTutor 首次对话需要同步加载 Agent/工具链，实测冷启动约 40 秒。
      // 心跳只用于保活，不能在模型首事件前过早判定失败。
      const maxDuration = settings.timeoutMs || 180000;
      const idleTimeoutMs = settings.idleTimeoutMs || 90000;

      function cleanup() {
        if (heartbeat) clearInterval(heartbeat);
        heartbeat = null;
        if (socket) {
          socket.onopen = null;
          socket.onmessage = null;
          socket.onerror = null;
          socket.onclose = null;
          try { socket.close(); } catch (error) {}
        }
      }

      function finish(error, result) {
        if (settled) return;
        settled = true;
        cleanup();
        if (error) reject(error);
        else resolve(result);
      }

      function fail(message) {
        finish(new Error(message || "DeepTutor 连接失败"));
      }

      try {
        socket = new WebSocket(config.deeptutor.wsBase + "/api/v1/ws");
      } catch (error) {
        finish(error);
        return;
      }

      socket.onopen = () => {
        lastReceivedAt = Date.now();
        socket.send(JSON.stringify({
          type: "start_turn",
          content: String(settings.content).trim(),
          capability: "chat",
          tools,
          knowledge_bases: knowledgeBases,
          language: "zh",
          session_id: sessionId
        }));
        heartbeat = setInterval(() => {
          if (!socket || socket.readyState !== WebSocket.OPEN) return;
          if (Date.now() - lastReceivedAt > idleTimeoutMs) {
            fail("DeepTutor 长时间无响应，请检查后端日志");
            return;
          }
          try { socket.send(JSON.stringify({ type: "ping" })); } catch (error) {}
        }, 20000);
      };

      socket.onmessage = (message) => {
        lastReceivedAt = Date.now();
        let event;
        try { event = JSON.parse(message.data); } catch (error) { return; }
        if (!event || typeof event !== "object") return;
        if (event.session_id) sessionId = event.session_id;
        if (event.turn_id) turnId = event.turn_id;
        if (typeof event.seq === "number") lastSeq = event.seq;
        if (typeof settings.onEvent === "function") {
          try { settings.onEvent(event); } catch (error) {}
        }

        if (event.type === "content" && event.content) {
          answer += event.content;
        } else if (event.type === "sources") {
          sources = sources.concat(normalizeSources(event.sources || (event.metadata && event.metadata.sources)));
        } else if (event.type === "result") {
          const metadata = event.metadata || {};
          if (!answer && typeof metadata.answer === "string") answer = metadata.answer;
          if (!answer && typeof metadata.content === "string") answer = metadata.content;
          if (!answer && typeof metadata.response === "string") answer = metadata.response;
          sources = sources.concat(normalizeSources(event.sources || metadata.sources));
        } else if (event.type === "error") {
          fail(event.content || metadataMessage(event) || "DeepTutor 辅导失败");
          return;
        } else if (event.type === "done") {
          const metadata = event.metadata || {};
          if (metadata.status === "failed" || metadata.status === "cancelled") {
            fail(metadata.error || (metadata.status === "cancelled" ? "DeepTutor 辅导已取消" : "DeepTutor 辅导失败"));
            return;
          }
          finish(null, { answer: answer.trim(), sources, sessionId, turnId, lastSeq, durationMs: Date.now() - startedAt });
        }
      };

      socket.onerror = () => fail("无法连接 DeepTutor WebSocket，请确认 8001 端口与 CORS 配置");
      socket.onclose = () => {
        if (!settled) fail(answer.trim() ? "连接提前关闭，已保留部分回答" : "DeepTutor 连接提前关闭");
      };

      setTimeout(() => {
        if (!settled && Date.now() - startedAt >= maxDuration) fail("DeepTutor 辅导超时，请检查模型服务");
      }, maxDuration);
    });
  }

  function metadataMessage(event) {
    if (!event || !event.metadata) return "";
    return String(event.metadata.message || event.metadata.error || "");
  }

  async function bridgeHealth() {
    const config = getConfig();
    if (!config.bridge.enabled) return { online: false, enabled: false, message: "知识库桥接已在设置中关闭" };
    try {
      const data = await fetchJson(config.bridge.base + "/api/health", { timeoutMs: config.bridge.timeoutMs });
      return { online: true, enabled: true, data, message: "本地知识库桥接在线" };
    } catch (error) {
      return { online: false, enabled: true, message: error.name === "AbortError" ? "连接超时" : error.message };
    }
  }

  async function searchLocalKnowledge(query, sourceId, limit) {
    const config = getConfig();
    const params = new URLSearchParams({
      q: String(query || "").trim(),
      limit: String(limit || config.tutor.maxLocalResults || 8)
    });
    if (sourceId) params.set("source", sourceId);
    const data = await fetchJson(config.bridge.base + "/api/kb/search?" + params.toString(), { timeoutMs: config.bridge.timeoutMs });
    return data && Array.isArray(data.results) ? data.results : [];
  }

  async function readLocalNote(path) {
    const config = getConfig();
    const params = new URLSearchParams({ path: String(path || "") });
    return fetchJson(config.bridge.base + "/api/kb/note?" + params.toString(), { timeoutMs: config.bridge.timeoutMs });
  }

  function offlineAssist(options) {
    const input = options || {};
    const mode = input.mode || "diagnose";
    const prompt = String(input.prompt || "").trim();
    const context = input.context || {};
    const results = Array.isArray(input.localResults) ? input.localResults : [];
    const resourceCount = Array.isArray(context.resources) ? context.resources.length : 0;
    const questionCount = Array.isArray(context.questions) ? context.questions.length : 0;
    const sourceLines = results.length
      ? results.slice(0, 5).map((item, index) => `${index + 1}. ${item.title || item.path || "未命名笔记"}（${item.sourceLabel || item.source || "本地知识库"}）`).join("\n")
      : "本次未检索到可直接引用的本地笔记。";

    const panels = {
      diagnose: {
        title: "研究问题诊断",
        checks: [
          "问题是否能用“是否／如何／为何”表述，并对应可观察的学生表现或作品？",
          "结论是否需要至少两类证据相互印证，而非仅凭单份史料或单次测验？",
          "是否明确样本范围、编码维度、反例与结论边界？"
        ],
        next: "建议先列出“问题—证据—反例—结论”四列表，再决定是否需要补充检索。"
      },
      source: {
        title: "史料解读检查单",
        checks: [
          "来源：作者、机构、年代、载体、版本与收藏位置是否可追溯？",
          "语境：史料生成于何种事件、制度与受众背景，是否适合回答当前问题？",
          "互证：是否有同时期或后续材料可以印证、补充或反驳？",
          "边界：哪些是史料直接陈述，哪些是研究者推断？"
        ],
        next: "建议把原文摘录、页码／段落位置与解释分开记录，再写入资料备注。"
      },
      design: {
        title: "教学方案迭代建议",
        checks: [
          "目标：方案是否明确对应历史核心素养与可评价的学习表现？",
          "任务：任务是否提供必要史料与支架，同时保留学生解释空间？",
          "评价：量规是否能区分信息提取、比较、解释与论证等层级？",
          "证据：方案能否收集到足以检验研究假设的学生作品或课堂记录？"
        ],
        next: "建议先修订目标—任务—评价一致性，再补充材料难度与分层说明。"
      },
      review: {
        title: "成果评审预检",
        checks: [
          "完整性：研究问题、证据链、结论、教学转化与反思是否齐全？",
          "可追溯：关键结论能否回到具体资料、页码或学生作品？",
          "可复现：编码规则、样本范围、版本与修改记录是否足以让他人复核？",
          "可推广：是否说明适用学段、教材版本、实施条件与局限？"
        ],
        next: "建议优先修复“结论无证据”和“评价无量规”两类高风险问题。"
      }
    };
    const panel = panels[mode] || panels.diagnose;
    const projectLine = context.project ? `当前项目：${context.project.title}` : "当前项目：未选择";
    const stageLine = context.stage ? `当前阶段：${context.stage.name}` : "当前阶段：未指定";
    return [
      `### ${panel.title}（离线规则辅助，非大模型回答）`,
      "",
      `> ${projectLine}；${stageLine}。已接入 ${resourceCount} 份项目资料、${questionCount} 个研究问题。`,
      "",
      "**输入问题**",
      prompt || "未填写具体问题。",
      "",
      "**建议检查**",
      ...panel.checks.map((item) => "- " + item),
      "",
      "**本地知识库线索**",
      sourceLines,
      "",
      "**下一步**",
      panel.next,
      "",
      "启动 DeepTutor 后，可切换到在线辅导获得基于模型与知识库的生成式回答。"
    ].join("\n");
  }

  global.DeepTutorAdapter = {
    getConfig,
    health,
    listKnowledgeBases,
    ragSearch,
    chat,
    bridgeHealth,
    searchLocalKnowledge,
    readLocalNote,
    normalizeSources,
    offlineAssist
  };
})(window);
