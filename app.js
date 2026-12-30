(() => {
  const LS_FILES = 'antigem_web_files_v1';
  const LS_CFG = 'antigem_web_cfg_v1';

  const DEFAULT_FILES = {
    'index.html': `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { margin: 0; font-family: sans-serif; background: #0f1115; color: #eef1f6; display: grid; place-items: center; min-height: 100vh; text-align: center; }
    .card { padding: 24px; border-radius: 16px; background: #171a21; border: 1px solid #2b303b; max-width: 320px; }
    h1 { margin: 0 0 8px; font-size: 20px; }
    p { color: #98a2b3; font-size: 14px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>AntiGem Web IDE</h1>
    <p>Ask the AI in Chat to build a game, app, or website. Your live preview will appear here!</p>
  </div>
</body>
</html>`
  };

  let files = loadJSON(LS_FILES, { ...DEFAULT_FILES });
  let cfg = loadJSON(LS_CFG, {
    provider: 'pollinations',
    geminiKey: '',
    groqKey: '',
    openrouterKey: '',
    agent: 'agy'
  });

  if (cfg.geminiKey && cfg.provider === 'pollinations') cfg.provider = 'gemini';

  let chatHistory = [];
  let abortController = null;

  const AGENT_LABELS = {
    agy: 'Antigravity',
    claude: 'Claude Code',
    opencode: 'OpenCode',
    codex: 'Codex',
    dsh: 'DeepSeek Harness'
  };

  // Elements
  const $ = (id) => document.getElementById(id);
  const chatMessages = $('chatMessages');
  const emptyHero = $('emptyHero');
  const promptInput = $('promptInput');
  const btnSend = $('btnSend');
  const btnStop = $('btnStop');
  const providerBadge = $('providerBadge');
  const agentName = $('agentName');
  const agentMenu = $('agentMenu');
  const filesDrawer = $('filesDrawer');
  const drawerFileList = $('drawerFileList');
  const editorFileSelect = $('editorFileSelect');
  const codeEditor = $('codeEditor');
  const previewEntrySelect = $('previewEntrySelect');
  const previewFrame = $('previewFrame');
  const settingsModal = $('settingsModal');

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }
  function saveFiles() {
    localStorage.setItem(LS_FILES, JSON.stringify(files));
    refreshFileSelectors();
  }
  function saveCfg() {
    localStorage.setItem(LS_CFG, JSON.stringify(cfg));
    updateProviderBadge();
  }

  function activeProvider() {
    if (cfg.provider === 'gemini' && cfg.geminiKey.trim()) return 'gemini';
    if (cfg.provider === 'groq' && cfg.groqKey.trim()) return 'groq';
    if (cfg.provider === 'openrouter' && cfg.openrouterKey.trim()) return 'openrouter';
    if (cfg.geminiKey.trim()) return 'gemini';
    if (cfg.groqKey.trim()) return 'groq';
    if (cfg.openrouterKey.trim()) return 'openrouter';
    return 'pollinations';
  }

  function updateProviderBadge() {
    const p = activeProvider();
    const map = {
      gemini: '⚡ Google AI Studio · Gemini 2.5 Flash (Fast & Free)',
      groq: '⚡ Groq · Llama 3.3 70B (Fast & Free)',
      openrouter: '⚡ OpenRouter Connected',
      pollinations: '☁️ Zero-Key Free Cloud (Add Gemini Key in ⚙ for instant speed)'
    };
    providerBadge.textContent = map[p];
    agentName.textContent = AGENT_LABELS[cfg.agent] || 'Antigravity';
  }

  // Tabs
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
      btn.classList.add('active');
      const tab = btn.dataset.tab;
      if (tab === 'chat') $('viewChat').classList.add('active');
      if (tab === 'editor') { $('viewEditor').classList.add('active'); loadEditorFile(); }
      if (tab === 'preview') { $('viewPreview').classList.add('active'); renderPreview(); }
    });
  });

  // Agent Picker
  $('btnAgentPicker').addEventListener('click', (e) => {
    e.stopPropagation();
    agentMenu.classList.toggle('hidden');
  });
  document.addEventListener('click', () => agentMenu.classList.add('hidden'));
  document.querySelectorAll('.agent-opt').forEach(opt => {
    opt.addEventListener('click', () => {
      cfg.agent = opt.dataset.agent;
      saveCfg();
      agentMenu.classList.add('hidden');
    });
  });

  // Quick prompts
  document.querySelectorAll('.chip').forEach(ch => {
    ch.addEventListener('click', () => {
      promptInput.value = ch.dataset.prompt;
      sendPrompt();
    });
  });

  // Drawer
  $('btnFilesDrawer').addEventListener('click', () => { refreshFileSelectors(); filesDrawer.classList.remove('hidden'); });
  $('btnCloseDrawer').addEventListener('click', () => filesDrawer.classList.add('hidden'));
  $('btnResetWorkspace').addEventListener('click', () => {
    files = { ...DEFAULT_FILES };
    saveFiles();
    loadEditorFile();
    renderPreview();
    filesDrawer.classList.add('hidden');
  });

  // Settings Modal
  $('btnSettings').addEventListener('click', () => {
    $('providerSelect').value = cfg.provider;
    $('geminiKeyInput').value = cfg.geminiKey;
    $('groqKeyInput').value = cfg.groqKey;
    $('openrouterKeyInput').value = cfg.openrouterKey;
    settingsModal.classList.remove('hidden');
  });
  $('btnCloseSettings').addEventListener('click', () => settingsModal.classList.add('hidden'));
  $('btnSaveSettings').addEventListener('click', () => {
    cfg.provider = $('providerSelect').value;
    cfg.geminiKey = $('geminiKeyInput').value.trim();
    cfg.groqKey = $('groqKeyInput').value.trim();
    cfg.openrouterKey = $('openrouterKeyInput').value.trim();
    saveCfg();
    settingsModal.classList.add('hidden');
  });

  // New Chat
  $('btnNewChat').addEventListener('click', () => {
    if (abortController) abortController.abort();
    chatHistory = [];
    chatMessages.innerHTML = '';
    chatMessages.appendChild(emptyHero);
    emptyHero.classList.remove('hidden');
  });

  // Editor
  function refreshFileSelectors() {
    const names = Object.keys(files).sort();
    const curEd = editorFileSelect.value;
    editorFileSelect.innerHTML = names.map(n => `<option value="${escHtml(n)}">${escHtml(n)}</option>`).join('');
    if (curEd && files[curEd] !== undefined) editorFileSelect.value = curEd;

    const htmls = names.filter(n => n.endsWith('.html') || n.endsWith('.htm'));
    const curPrev = previewEntrySelect.value;
    previewEntrySelect.innerHTML = (htmls.length ? htmls : names).map(n => `<option value="${escHtml(n)}">${escHtml(n)}</option>`).join('');
    if (curPrev && files[curPrev] !== undefined) previewEntrySelect.value = curPrev;

    drawerFileList.innerHTML = '';
    names.forEach(n => {
      const b = document.createElement('button');
      b.className = 'drawer-item';
      b.textContent = `${n} (${files[n].length} B)`;
      b.onclick = () => {
        editorFileSelect.value = n;
        loadEditorFile();
        filesDrawer.classList.add('hidden');
        document.querySelector('[data-tab="editor"]').click();
      };
      drawerFileList.appendChild(b);
    });
  }

  function loadEditorFile() {
    const name = editorFileSelect.value || Object.keys(files)[0];
    codeEditor.value = name ? (files[name] ?? '') : '';
  }
  editorFileSelect.addEventListener('change', loadEditorFile);
  $('btnSaveFile').addEventListener('click', () => {
    const name = editorFileSelect.value;
    if (!name) return;
    files[name] = codeEditor.value;
    saveFiles();
    renderPreview();
  });
  $('btnNewFile').addEventListener('click', () => {
    const name = prompt('New file name (e.g. app.js, style.css):');
    if (!name || !name.trim()) return;
    files[name.trim()] = '';
    saveFiles();
    editorFileSelect.value = name.trim();
    loadEditorFile();
  });
  $('btnDeleteFile').addEventListener('click', () => {
    const name = editorFileSelect.value;
    if (!name) return;
    delete files[name];
    if (Object.keys(files).length === 0) files = { ...DEFAULT_FILES };
    saveFiles();
    loadEditorFile();
  });

  // Preview
  function buildBundledHtml(entryName) {
    let html = files[entryName] || '';
    // Inline local CSS/JS references if they exist in workspace
    html = html.replace(/<link[^>]+href=["']([^"']+)["'][^>]*>/gi, (m, href) => {
      const clean = href.replace(/^\.\//, '');
      return files[clean] ? `<style>\n${files[clean]}\n</style>` : m;
    });
    html = html.replace(/<script[^>]+src=["']([^"']+)["'][^>]*><\/script>/gi, (m, src) => {
      const clean = src.replace(/^\.\//, '');
      return files[clean] ? `<script>\n${files[clean]}\n<\/script>` : m;
    });
    return html;
  }

  function renderPreview() {
    const entry = previewEntrySelect.value || Object.keys(files).find(f => f.endsWith('.html')) || Object.keys(files)[0];
    if (!entry) return;
    previewFrame.srcdoc = buildBundledHtml(entry);
  }
  $('btnRefreshPreview').addEventListener('click', renderPreview);
  previewEntrySelect.addEventListener('change', renderPreview);
  $('btnOpenNewTab').addEventListener('click', () => {
    const entry = previewEntrySelect.value || 'index.html';
    const blob = new Blob([buildBundledHtml(entry)], { type: 'text/html' });
    window.open(URL.createObjectURL(blob), '_blank');
  });

  // Messaging & Tools
  promptInput.addEventListener('input', () => {
    promptInput.style.height = 'auto';
    promptInput.style.height = Math.min(promptInput.scrollHeight, 130) + 'px';
  });
  promptInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendPrompt(); }
  });
  btnSend.addEventListener('click', sendPrompt);
  btnStop.addEventListener('click', () => { if (abortController) abortController.abort(); });

  function escHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function formatMarkdown(text) {
    let html = escHtml(text);
    html = html.replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => `<pre><code>${code}</code></pre>`);
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\n/g, '<br>');
    return html;
  }

  function appendMsg(role, text = '') {
    emptyHero.classList.add('hidden');
    const div = document.createElement('div');
    div.className = `msg ${role}`;
    div.innerHTML = role === 'user' ? escHtml(text) : formatMarkdown(text);
    chatMessages.appendChild(div);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    return div;
  }

  function setStreaming(on) {
    btnSend.classList.toggle('hidden', on);
    btnStop.classList.toggle('hidden', !on);
  }

  function execTool(name, args) {
    if (name === 'write_file') {
      const p = String(args.path || 'index.html').replace(/^\.\//, '');
      files[p] = String(args.content ?? '');
      saveFiles();
      return { ok: true, label: `Wrote ${p} (${files[p].length} B)`, result: `Successfully wrote ${p}` };
    }
    if (name === 'read_file') {
      const p = String(args.path || '').replace(/^\.\//, '');
      if (files[p] === undefined) return { ok: false, label: `Missing ${p}`, result: `File not found: ${p}` };
      return { ok: true, label: `Read ${p}`, result: files[p] };
    }
    if (name === 'list_files') {
      const list = Object.keys(files).map(k => `${k} (${files[k].length} B)`).join('\n');
      return { ok: true, label: 'Listed workspace', result: list || '(empty)' };
    }
    if (name === 'delete_file') {
      const p = String(args.path || '').replace(/^\.\//, '');
      delete files[p];
      saveFiles();
      return { ok: true, label: `Deleted ${p}`, result: `Deleted ${p}` };
    }
    return { ok: false, label: name, result: `Unknown tool: ${name}` };
  }

  const OPENAI_TOOLS = [
    {
      type: 'function',
      function: {
        name: 'write_file',
        description: 'Create or overwrite a file in the browser workspace.',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'File name like index.html, style.css, app.js' },
            content: { type: 'string', description: 'Complete file content' }
          },
          required: ['path', 'content']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'read_file',
        description: 'Read a file from the workspace.',
        parameters: {
          type: 'object',
          properties: { path: { type: 'string' } },
          required: ['path']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'list_files',
        description: 'List all files in the workspace.',
        parameters: { type: 'object', properties: {} }
      }
    }
  ];

  function systemInstruction() {
    const fileList = Object.keys(files).join(', ') || '(empty)';
    return `You are ${AGENT_LABELS[cfg.agent] || 'Antigravity'} inside AntiGem Web IDE. ` +
      `Workspace files: ${fileList}. ` +
      `Use write_file to create complete, playable, mobile-friendly HTML/CSS/JS apps in index.html (or separate files). ` +
      `After writing files, tell the user to tap the Preview tab to run it.`;
  }

  async function sendPrompt() {
    const text = promptInput.value.trim();
    if (!text) return;
    promptInput.value = '';
    promptInput.style.height = 'auto';

    appendMsg('user', text);
    chatHistory.push({ role: 'user', content: text });

    const assistantDiv = appendMsg('assistant', 'Thinking...');
    setStreaming(true);
    abortController = new AbortController();

    try {
      const prov = activeProvider();
      if (prov === 'gemini') {
        await runGeminiLoop(assistantDiv, abortController.signal);
      } else {
        await runOpenAILoop(prov, assistantDiv, abortController.signal);
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        assistantDiv.innerHTML += '<br><em>Stopped.</em>';
      } else {
        assistantDiv.innerHTML = formatMarkdown(`Error: ${err.message || err}`);
      }
    } finally {
      setStreaming(false);
      abortController = null;
      renderPreview();
    }
  }

  async function runGeminiLoop(assistantDiv, signal) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(cfg.geminiKey.trim())}`;
    const contents = chatHistory.slice(-14).map(m => ({
      role: m.role === 'user' ? 'user' : 'model',
      parts: [{ text: m.content }]
    }));

    const toolCardsHtml = [];
    for (let round = 0; round < 8; round++) {
      const body = {
        systemInstruction: { parts: [{ text: systemInstruction() }] },
        contents,
        tools: [{
          functionDeclarations: OPENAI_TOOLS.map(t => ({
            name: t.function.name,
            description: t.function.description,
            parameters: t.function.parameters
          }))
        }]
      };

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || `Gemini HTTP ${res.status}`);

      const cand = data.candidates?.[0]?.content;
      if (!cand?.parts?.length) throw new Error('Empty response from Gemini');
      contents.push(cand);

      const fnCalls = cand.parts.filter(p => p.functionCall);
      const texts = cand.parts.filter(p => p.text).map(p => p.text).join('\n');

      if (!fnCalls.length) {
        chatHistory.push({ role: 'assistant', content: texts });
        assistantDiv.innerHTML = toolCardsHtml.join('') + formatMarkdown(texts || 'Done.');
        return;
      }

      const fnResponses = [];
      for (const p of fnCalls) {
        const { name, args } = p.functionCall;
        const out = execTool(name, args || {});
        toolCardsHtml.push(`<div class="tool-card"><span>${escHtml(out.label)}</span><span class="${out.ok ? 'ok' : 'danger'}">${out.ok ? 'OK' : 'ERR'}</span></div>`);
        assistantDiv.innerHTML = toolCardsHtml.join('') + (texts ? formatMarkdown(texts) : '<em>Working...</em>');
        fnResponses.push({ functionResponse: { name, response: { result: out.result } } });
      }
      contents.push({ role: 'user', parts: fnResponses });
    }
  }

  async function runOpenAILoop(prov, assistantDiv, signal) {
    const endpoint = prov === 'groq'
      ? 'https://api.groq.com/openai/v1/chat/completions'
      : prov === 'openrouter'
      ? 'https://openrouter.ai/api/v1/chat/completions'
      : 'https://text.pollinations.ai/openai';

    const model = prov === 'groq'
      ? 'llama-3.3-70b-versatile'
      : prov === 'openrouter'
      ? 'google/gemini-2.0-flash-exp:free'
      : 'openai-fast';

    const headers = { 'Content-Type': 'application/json' };
    if (prov === 'groq') headers['Authorization'] = `Bearer ${cfg.groqKey.trim()}`;
    if (prov === 'openrouter') headers['Authorization'] = `Bearer ${cfg.openrouterKey.trim()}`;

    const messages = [
      { role: 'system', content: systemInstruction() },
      ...chatHistory.slice(-14)
    ];

    const toolCardsHtml = [];
    for (let round = 0; round < 6; round++) {
      let data = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify({ model, messages, tools: OPENAI_TOOLS, tool_choice: 'auto' }),
          signal
        });
        if (res.status === 402 || res.status === 429) {
          const raw = await res.text();
          const sec = Math.min(55, Math.max(5, parseInt((raw.match(/(\d+)\s*s/i) || [])[1] || '45', 10)));
          for (let s = sec; s > 0; s--) {
            assistantDiv.innerHTML = toolCardsHtml.join('') + `<em>Free rate limit — retrying in ${s}s... (Add a free Google AI Studio key in ⚙ for instant replies)</em>`;
            await new Promise(r => setTimeout(r, 1000));
            if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
          }
          continue;
        }
        data = await res.json();
        if (!res.ok) throw new Error(data?.error?.message || `HTTP ${res.status}`);
        break;
      }

      const msg = data?.choices?.[0]?.message;
      if (!msg) throw new Error('Empty response from model');
      messages.push(msg);

      if (!msg.tool_calls?.length) {
        const reply = msg.content || 'Done.';
        chatHistory.push({ role: 'assistant', content: reply });
        assistantDiv.innerHTML = toolCardsHtml.join('') + formatMarkdown(reply);
        return;
      }

      for (const tc of msg.tool_calls) {
        const args = (() => { try { return JSON.parse(tc.function.arguments || '{}'); } catch { return {}; } })();
        const out = execTool(tc.function.name, args);
        toolCardsHtml.push(`<div class="tool-card"><span>${escHtml(out.label)}</span><span class="${out.ok ? 'ok' : 'danger'}">${out.ok ? 'OK' : 'ERR'}</span></div>`);
        assistantDiv.innerHTML = toolCardsHtml.join('') + '<em>Working...</em>';
        messages.push({ role: 'tool', tool_call_id: tc.id, content: out.result });
      }
    }
  }

  refreshFileSelectors();
  updateProviderBadge();
})();
