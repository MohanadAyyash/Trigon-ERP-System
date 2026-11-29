// Trigon Assistant on Claude (Anthropic Messages API): the tool-use loop. Plain HTTPS through the Node standard library (no runtime
// dependency, see CLAUDE.md): the model asks for tools by name, the caller's `execute` runs each one on the server with the signed-in
// user's ERP permissions, and the results go back to the model until it answers. The model never reaches the database, SQL, files or
// URLs itself, and nothing here writes ERP records (drafts are returned to the screen for the user to review and save).
const API_VERSION = '2026-10-21', DEFAULT_MODEL = 'claude-opus-5-5', MAX_ROUNDS = 15, RESPONSE_LIMIT = 4 * 1024 * 1024;
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
const loopback = h => ['localhost', '127.0.0.1', '::1', '[::1]'].includes(String(h).toLowerCase());

module.exports = function createClaudeAgent({ fail, timeoutMs }) {
  function config() {
    const env = process.env, key = String(env.COPILOT_ANTHROPIC_API_KEY || '').trim();
    const model = String(env.COPILOT_ANTHROPIC_MODEL || DEFAULT_MODEL).trim();
    const effort = EFFORTS.includes(env.COPILOT_ANTHROPIC_EFFORT) ? env.COPILOT_ANTHROPIC_EFFORT : 'high';   // deeper reasoning by default (analysis over several pages)
    let base = 'https://api.anthropic.com';
    if (env.COPILOT_ANTHROPIC_BASE_URL) {                         // tests only: a local mock of the API
      let u; try { u = new URL(env.COPILOT_ANTHROPIC_BASE_URL); } catch { throw fail(503, 'Assistant endpoint configuration is invalid'); }
      if (!(env.NODE_ENV === 'test' && u.protocol === 'http:' && loopback(u.hostname)) || u.username || u.password || u.search || u.hash) throw fail(503, 'Assistant endpoint configuration is invalid');
      base = u.origin;
    }
    if (!key || !/^[\w.-]{1,128}$/.test(model)) throw fail(503, 'Assistant API key and model must be configured');
    return { key, model, effort, url: `${base}/v1/messages` };
  }
  function configured() { try { config(); return true; } catch (e) { if (e.status === 503) return false; throw e; } }

  async function call(cfg, body, deadline) {
    const left = deadline - Date.now();
    if (left <= 0) throw fail(504, 'The assistant took too long; try a narrower question');
    let response;
    try {
      response = await fetch(cfg.url, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(left),
        headers: { 'content-type': 'application/json', 'x-api-key': cfg.key, 'anthropic-version': API_VERSION,
          // a request the model declines for safety is re-run on a fallback model inside the same call
          'anthropic-beta': 'server-side-fallback-2026-07-01' },
        body: JSON.stringify(body),
      });
    } catch (e) {
      throw fail(e && e.name === 'TimeoutError' ? 504 : 502, e && e.name === 'TimeoutError' ? 'The assistant took too long; try a narrower question' : 'The assistant service could not be reached');
    }
    const reader = response.body?.getReader(); const chunks = []; let bytes = 0;
    if (reader) for (;;) {
      const part = await reader.read(); if (part.done) break;
      bytes += part.value.byteLength;
      if (bytes > RESPONSE_LIMIT) { reader.cancel().catch(() => {}); throw fail(502, 'The assistant response is too large'); }
      chunks.push(Buffer.from(part.value));
    }
    let json = null; try { json = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { /* handled below */ }
    if (!response.ok) {
      // the provider's own message is never shown or stored (it can echo request details); only a category
      const status = response.status;
      throw fail(status === 429 || status === 529 ? 503 : 502, status === 401 || status === 403 ? 'The assistant API key was refused; an administrator should check it'
        : status === 429 || status === 529 ? 'The assistant service is busy; try again in a minute' : 'The assistant service returned an error');
    }
    if (!json || !Array.isArray(json.content)) throw fail(502, 'The assistant service returned an unreadable answer');
    return json;
  }

  // system: stable text · messages: the conversation so far (the new question last) · tools: definitions · execute(name, input) → result
  async function run({ system, messages, tools, execute, budgetMs }) {
    const cfg = config(), deadline = Date.now() + (budgetMs || timeoutMs());
    const convo = messages.slice(); let rounds = 0;
    for (;;) {
      const res = await call(cfg, {
        model: cfg.model, max_tokens: 16000, system, tools, messages: convo,
        output_config: { effort: cfg.effort }, fallbacks: 'default',
        cache_control: { type: 'ephemeral' },                     // the system text and tools repeat on every round and question
      }, deadline);
      if (res.stop_reason === 'refusal') return { text: '', refused: true };
      const uses = res.content.filter(b => b.type === 'tool_use');
      if (res.stop_reason !== 'tool_use' || !uses.length) {
        return { text: res.content.filter(b => b.type === 'text').map(b => b.text).join('\n\n').trim(), truncated: res.stop_reason === 'max_tokens' };
      }
      if (++rounds > MAX_ROUNDS) throw fail(504, 'The assistant needed too many steps; try a narrower question');
      convo.push({ role: 'assistant', content: res.content });  // whole content (thinking blocks included), unchanged
      const results = [];
      for (const u of uses) {
        let out, isError = false;
        try { out = await execute(u.name, u.input && typeof u.input === 'object' ? u.input : {}); }
        catch (e) { isError = true; out = { error: e && e.status ? e.message : 'The tool failed' }; }
        results.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(out).slice(0, 60000), ...(isError ? { is_error: true } : {}) });
      }
      convo.push({ role: 'user', content: results });             // all results of one round in one message
    }
  }
  return { config, configured, run, DEFAULT_MODEL };
};
