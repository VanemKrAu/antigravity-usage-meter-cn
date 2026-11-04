/**
 * usage-meter 汉化构建脚本
 * 输入：upstream/usage-meter（上游原版）
 * 输出：src/usage-meter（汉化后，仓库主体）
 *
 * 只替换「用户可见文案」，不改标识符 / 选择器 / API 字段 / 类名。
 * 额外：补上后端已算好但前端未渲染的 TTFT（首字延迟）与合计 token，
 *       并修掉 2.29.0 改版导致的侧边面板选择器失效。
 *
 * 约定：单行用 '...' 或 "..."；多行一律用 [..].join('\n')，避免模板字符串嵌套踩坑。
 */
import { readFileSync, writeFileSync, cpSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..');
const SRC = join(REPO, 'upstream', 'usage-meter');
const DST = join(REPO, 'src', 'usage-meter');

if (!existsSync(SRC)) {
  console.error('');
  console.error('[错误] 找不到上游原版：' + SRC);
  console.error('');
  console.error('准备步骤：');
  console.error('  1. 下载 https://github.com/olcanaskar/antigravity-usage-meter 的最新 release');
  console.error('  2. 解压，把里面的 usage-meter/ 整个目录放到 ' + join(REPO, 'upstream') + '\\');
  console.error('  3. 确认存在 ' + SRC);
  console.error('');
  process.exit(1);
}

if (existsSync(DST)) rmSync(DST, { recursive: true, force: true });
cpSync(SRC, DST, { recursive: true });
console.log('[copy] ok');

let totalReps = 0;
const problems = [];

function patch(relPath, pairs) {
  const file = join(DST, relPath);
  let text = readFileSync(file, 'utf8');
  for (const [from, to, expect] of pairs) {
    const n = expect === undefined ? 1 : expect;
    const hits = text.split(from).length - 1;
    if (hits !== n) {
      problems.push(relPath + ': 期望 ' + n + ' 次，实际 ' + hits + ' 次 → ' + JSON.stringify(from).slice(0, 90));
      continue;
    }
    text = text.split(from).join(to);
    totalReps += hits;
  }
  writeFileSync(file, text, 'utf8');
}

// ============================================================ index.html
patch('sidecars/usage-meter/index.html', [
  ['<html lang="en">', '<html lang="zh-CN">'],
  ['<title>Usage Meter</title>', '<title>用量面板</title>'],
  ['aria-label="Refresh" title="Refresh"', 'aria-label="刷新" title="刷新"'],
  ['<h1>Usage Meter</h1>', '<h1>用量面板</h1>'],
  ['<p id="model">Loading…</p>', '<p id="model">加载中…</p>'],
  ['<label for="conversation-select">Conversation</label>', '<label for="conversation-select">会话</label>'],
  ['aria-label="Conversation to display"', 'aria-label="要显示的会话"'],
  ['aria-label="Context usage summary"', 'aria-label="上下文用量概览"'],
  ['aria-label="Context usage percentage"', 'aria-label="上下文用量百分比"'],
  ['<span>used</span>', '<span>已用</span>'],
  ['<span class="stat-label">Used</span>', '<span class="stat-label">已用</span>'],
  ['<span class="stat-label">Remaining</span>', '<span class="stat-label">剩余</span>'],
  ['aria-label="Context usage"', 'aria-label="上下文用量"'],
  ['<span>Last input</span>', '<span>上次输入</span>'],
  ['<small>may exclude cached tokens</small>', '<small>可能不含缓存 token</small>'],
  ['<span>Last output</span>', '<span>上次输出</span>'],
  ['<small>response tokens</small>', '<small>回复 token</small>'],
  ['<span>Thinking</span>', '<span>思考</span>'],
  ['<span>Step</span>', '<span>步数</span>'],
  ['<small id="generation-count">– generations</small>', '<small id="generation-count">– 次生成</small>'],
  ['<h2>Context history</h2>', '<h2>上下文历史</h2>'],
  ['aria-label="Context usage history chart"', 'aria-label="上下文用量历史曲线"'],
  ['<div class="spark-empty">Not enough data yet.</div>', '<div class="spark-empty">数据还不够。</div>'],
  ['<h2>Usage limits</h2>', '<h2>用量限额</h2>'],
  ['<div class="usage-empty">Loading usage limits…</div>', '<div class="usage-empty">正在加载用量限额…</div>'],
  [
    [
      "        Values are Antigravity's local context-window estimate and refresh after each",
      '        model request.',
      '',
    ].join('\n'),
    '        数值来自 Antigravity 本地的上下文窗口估算，每次模型请求后刷新。\n',
  ],
  ['<h2 id="state-title">Loading…</h2>', '<h2 id="state-title">加载中…</h2>'],
  ['<p id="state-message">Fetching context data.</p>', '<p id="state-message">正在获取上下文数据。</p>'],
  ['>Retry</button>', '>重试</button>'],
  ['aria-label="Latest generation statistics"', 'aria-label="最近一次生成统计"'],
  ['aria-label="Context usage history"', 'aria-label="上下文用量历史"'],
  ['aria-label="Usage limits"', 'aria-label="用量限额"'],
  // 追加 TTFT + 合计 token 两张卡（2 列布局 → 2x3 整齐）
  [
    [
      '          <small id="generation-count">– 次生成</small>',
      '        </div>',
      '      </section>',
    ].join('\n'),
    [
      '          <small id="generation-count">– 次生成</small>',
      '        </div>',
      '        <div class="card mini">',
      '          <span>首字延迟</span>',
      '          <strong id="usage-ttft" class="mono">–</strong>',
      '          <small>秒 · 越短越快</small>',
      '        </div>',
      '        <div class="card mini">',
      '          <span>合计</span>',
      '          <strong id="usage-total" class="mono">–</strong>',
      '          <small>输入 + 输出 + 思考</small>',
      '        </div>',
      '      </section>',
    ].join('\n'),
  ],
]);

// ============================================================== app.js
patch('sidecars/usage-meter/app.js', [
  [
    "    usageThinking: document.getElementById('usage-thinking'),",
    [
      "    usageThinking: document.getElementById('usage-thinking'),",
      "    usageTtft: document.getElementById('usage-ttft'),",
      "    usageTotal: document.getElementById('usage-total'),",
    ].join('\n'),
  ],
  ["date.toLocaleTimeString('en-US', {", "date.toLocaleTimeString('zh-CN', {"],
  ["if (!date || Number.isNaN(date.getTime())) return 'Reset time unavailable';",
   "if (!date || Number.isNaN(date.getTime())) return '重置时间未知';"],
  ["if (remainingMs <= 0) return 'Resetting now';", "if (remainingMs <= 0) return '正在重置';"],
  ['if (days > 0) return `Resets in ${days}d ${hours}h`;', 'if (days > 0) return `${days} 天 ${hours} 小时后重置`;'],
  ['if (hours > 0) return `Resets in ${hours}h ${minutes}m`;', 'if (hours > 0) return `${hours} 小时 ${minutes} 分钟后重置`;'],
  ['return `Resets in ${minutes}m`;', 'return `${minutes} 分钟后重置`;'],
  ["      ok: 'Context usage normal',", "      ok: '上下文用量正常',"],
  ["      warn: 'Context usage elevated',", "      warn: '上下文用量偏高',"],
  ["      danger: 'Context nearly full',", "      danger: '上下文接近写满',"],
  ["      error: 'Connection error',", "      error: '连接错误',"],
  ["      idle: 'Idle',", "      idle: '空闲',"],
  ["container.innerHTML = '<div class=\"spark-empty\">Not enough data yet.</div>';",
   "container.innerHTML = '<div class=\"spark-empty\">数据还不够。</div>';"],
  ['const stepLabel = Number(point.step) >= 0 ? `Step ${formatInt(point.step)}` : `Generation ${nearest + 1}`;',
   'const stepLabel = Number(point.step) >= 0 ? `第 ${formatInt(point.step)} 步` : `第 ${nearest + 1} 次生成`;'],
  ["option.title = `${item.title || item.id} · ${formatInt(item.stepCount)} steps`;",
   "option.title = `${item.title || item.id} · ${formatInt(item.stepCount)} 步`;"],
  ["option.textContent = 'Current conversation';", "option.textContent = '当前会话';"],
  ["empty.textContent = 'Usage limits unavailable.';", "empty.textContent = '用量限额不可用。';"],
  ["els.usageMeta.textContent = `${groups.length} ${groups.length === 1 ? 'group' : 'groups'}`;",
   "els.usageMeta.textContent = `${groups.length} 组`;"],
  ["name.textContent = group.name || 'Usage group';", "name.textContent = group.name || '用量分组';"],
  ["empty.textContent = 'No limits reported.';", "empty.textContent = '未上报任何限额。';"],
  ["label.textContent = bucket.windowTitle || 'Usage limit';", "label.textContent = bucket.windowTitle || '用量限额';"],
  ['value.textContent = `${formatPercent(bucket.remainingPercent)} left`;',
   'value.textContent = `剩余 ${formatPercent(bucket.remainingPercent)}`;'],
  ["        ? 'This panel is not bound to a conversation; showing the most recently used one.'",
   "        ? '此面板未绑定会话，正在显示最近使用的那个。'", 2],
  ['`Context is ${formatPercent(percent)} full. Consider starting a new conversation or summarizing history.`',
   '`上下文已用 ${formatPercent(percent)}。建议开个新会话，或先总结历史。`'],
  ['`Context is ${formatPercent(percent)} full. Keep an eye on it in long conversations.`',
   '`上下文已用 ${formatPercent(percent)}。长对话里留意一下。`'],
  ["els.model.textContent = context.model || 'Unknown model';", "els.model.textContent = context.model || '未知模型';"],
  ['els.capacityNote.textContent = `${formatPercent(percent)} used`;',
   'els.capacityNote.textContent = `已用 ${formatPercent(percent)}`;'],
  ['els.generationCount.textContent = `${formatInt(context.generationCount)} generations`;',
   'els.generationCount.textContent = `${formatInt(context.generationCount)} 次生成`;'],
  ["els.conversationTitle.textContent = conversation.title || 'Conversation';",
   "els.conversationTitle.textContent = conversation.title || '会话';"],
  ['els.updated.textContent = `Last updated ${formatTime(payload.fetchedAt)}`;',
   'els.updated.textContent = `更新于 ${formatTime(payload.fetchedAt)}`;'],
  ['els.historyMeta.textContent = `${formatInt(context.generationCount)} generations · peak ${formatCompact(peak)}`;',
   'els.historyMeta.textContent = `${formatInt(context.generationCount)} 次生成 · 峰值 ${formatCompact(peak)}`;'],
  ['document.title = `${formatPercent(percent)} · Usage Meter`;',
   'document.title = `${formatPercent(percent)} · 用量面板`;'],
  ["els.model.textContent = 'Waiting for measurement';", "els.model.textContent = '等待测量';"],
  ["        ? 'No open conversation found. Open a conversation and try again.'",
   "        ? '没找到打开的会话。打开一个会话再试。'"],
  ["          ? 'No completed model response in this conversation yet. The measurement will appear after the first response.'",
   "          ? '这个会话还没有完成的模型回复。第一次回复完成后就会显示测量结果。'"],
  ["          : 'No context measurement found for this conversation.';",
   "          : '这个会话没有找到上下文测量数据。';"],
  ["      title: 'No context data yet',", "      title: '还没有上下文数据',"],
  ["els.model.textContent = 'Connection error';", "els.model.textContent = '连接错误';"],
  ["      title: 'Could not load context data',", "      title: '加载上下文数据失败',"],
  ["      message: message || 'Could not reach the Antigravity language server.',",
   "      message: message || '连不上 Antigravity 的语言服务器。',"],
  ['els.updated.textContent = `Update failed · ${formatTime()}`;',
   'els.updated.textContent = `更新失败 · ${formatTime()}`;'],
  ['setBinding(`Last refresh failed: ${message}`);', 'setBinding(`上次刷新失败：${message}`);'],
  ["        title: 'Fetching context data…',", "        title: '正在获取上下文数据…',"],
  ["        message: 'Requesting the latest measurement from the Antigravity language server.',",
   "        message: '正在向 Antigravity 语言服务器请求最新测量值。',"],
  ["        const message = payload.error || 'Unknown error';", "        const message = payload.error || '未知错误';"],
  // 新增：TTFT 与合计渲染
  [
    '    els.usageThinking.textContent = formatInt(context.usage ? context.usage.thinking : 0);',
    [
      '    els.usageThinking.textContent = formatInt(context.usage ? context.usage.thinking : 0);',
      '    els.usageTotal.textContent = formatInt(context.usage ? context.usage.total : 0);',
      '    const ttft = Number(context.timeToFirstTokenSec);',
      '    els.usageTtft.textContent =',
      "      Number.isFinite(ttft) && ttft > 0 ? `${ttft.toFixed(1)}s` : '–';",
    ].join('\n'),
  ],
]);

// ============================================================= main.mjs
patch('sidecars/usage-meter/main.mjs', [
  ["return 'Could not connect to the Antigravity language server (connection refused). Is Antigravity running?';",
   "return '连不上 Antigravity 语言服务器（连接被拒绝）。Antigravity 开着吗？';"],
  ["return 'The Antigravity language server did not respond in time.';",
   "return 'Antigravity 语言服务器响应超时。';"],
  ["return 'Could not establish a secure connection to the language server.';",
   "return '无法与语言服务器建立安全连接。';"],
  ["return 'Conversation not found. It may have been deleted or not loaded yet.';",
   "return '没找到这个会话，可能已被删除或还没加载。';"],
  ["const message = String(error?.message || error || 'Unknown error');",
   "const message = String(error?.message || error || '未知错误');"],
  ["title: summary?.title || summary?.summary || 'Untitled conversation',",
   "title: summary?.title || summary?.summary || '未命名会话',"],
  ["if (value.includes('week')) return 'Weekly limit';", "if (value.includes('week')) return '每周限额';"],
  ["if (value.includes('5') && value.includes('hour')) return '5-hour limit';",
   "if (value.includes('5') && value.includes('hour')) return '5 小时限额';"],
  ["if (value.includes('month')) return 'Monthly limit';", "if (value.includes('month')) return '每月限额';"],
  ["if (value.includes('day')) return 'Daily limit';", "if (value.includes('day')) return '每日限额';"],
  ["  return 'Usage limit';\n}", "  return '用量限额';\n}"],
  ["name: group.displayName || 'Usage group',", "name: group.displayName || '用量分组',"],
  ["name: bucket.displayName || 'Limit',", "name: bucket.displayName || '限额',"],
  ["model: chatModel.modelDisplayName || latestPoint.model || 'Unknown model',",
   "model: chatModel.modelDisplayName || latestPoint.model || '未知模型',"],
  ["    : { id: conversationId, title: 'Conversation', selected };",
   "    : { id: conversationId, title: '会话', selected };"],
  // 增强：TTFT 解析兼容 protobuf Duration 对象（原版只认数字和 "1.2s" 字符串）
  [
    [
      'function parseDurationSeconds(value) {',
      "  if (typeof value === 'number') return Number.isFinite(value) ? value : null;",
      '  const match = /^([\\d.]+)s$/.exec(String(value || \'\').trim());',
      '  return match ? Number(match[1]) : null;',
      '}',
    ].join('\n'),
    [
      'function parseDurationSeconds(value) {',
      "  if (typeof value === 'number') return Number.isFinite(value) ? value : null;",
      '  if (value && typeof value === \'object\') {',
      '    const total = toNumber(value.seconds) + toNumber(value.nanos) / 1e9;',
      '    return total > 0 ? total : null;',
      '  }',
      '  const match = /^([\\d.]+)s$/.exec(String(value || \'\').trim());',
      '  return match ? Number(match[1]) : null;',
      '}',
    ].join('\n'),
  ],
]);

// ====================================================== header-widget.mjs
patch('sidecars/usage-meter/header-widget.mjs', [
  ["if (!date || Number.isNaN(date.getTime())) return 'reset time unavailable';",
   "if (!date || Number.isNaN(date.getTime())) return '重置时间未知';"],
  ["if (remainingMs <= 0) return 'resetting now';", "if (remainingMs <= 0) return '正在重置';"],
  ['if (days > 0) return `Resets in ${days}d ${hours}h`;', 'if (days > 0) return `${days} 天 ${hours} 小时后重置`;'],
  ['if (hours > 0) return `Resets in ${hours}h ${minutes}m`;', 'if (hours > 0) return `${hours} 小时 ${minutes} 分钟后重置`;'],
  ['return `Resets in ${minutes}m`;', 'return `${minutes} 分钟后重置`;'],
  ["    context.model || 'Unknown model',", "    context.model || '未知模型',"],
  ['`${percentText} used`', '`已用 ${percentText}`'],
  ["    tooltip.push('', 'Usage limits');", "    tooltip.push('', '用量限额');"],
  ['`${group.name} · ${bucket.windowTitle || bucket.windowAbbrev}: ` +', '`${group.name} · ${bucket.windowTitle || bucket.windowAbbrev}：` +'],
  ['`${percentFormatter.format(bucket.remainingPercent)}% left · ${formatReset(bucket.resetTime)}`',
   '`剩 ${percentFormatter.format(bucket.remainingPercent)}% · ${formatReset(bucket.resetTime)}`'],
  ["  tooltip.push('Click to open or close the Usage Meter panel.');", "  tooltip.push('点击打开或关闭用量面板。');"],
  ["    detailSuffix: weeklyBucket ? 'left' : '',", "    detailSuffix: weeklyBucket ? '剩余' : '',"],
  ["    label: 'Usage',", "    label: '用量',"],
  ["    host.setAttribute('aria-label', 'Toggle the Usage Meter panel');", "    host.setAttribute('aria-label', '打开或关闭用量面板');"],
  ["      label.textContent = d.label || 'Usage';", "      label.textContent = d.label || '用量';"],
  ['\'<span data-agcm="label" style="color:#9ca3af">Usage</span>\'',
   '\'<span data-agcm="label" style="color:#9ca3af">用量</span>\''],
  // 兼容被汉化的 App：DOM 选择器同时认中英文
  [
    "      const toggle = document.querySelector('button[aria-label=\"Toggle Auxiliary Pane\"]');",
    [
      "      const toggle = [...document.querySelectorAll('button[aria-label]')].find((b) => {",
      "        const l = (b.getAttribute('aria-label') || '').toLowerCase();",
      "        return l.includes('toggle auxiliary pane') || l.includes('切换辅助') || l.includes('辅助面板');",
      '      });',
    ].join('\n'),
  ],
  [
    "        const tabs = [...document.querySelectorAll('button[title=\"Usage Meter\"]')];",
    [
      "        const tabs = [...document.querySelectorAll('button[title]')].filter((b) => {",
      "          const t = (b.getAttribute('title') || '').trim().toLowerCase();",
      "          return t === 'usage meter' || t === '用量面板';",
      '        });',
    ].join('\n'),
  ],
  [
    [
      "      const more = document.querySelector('button[aria-label=\"More actions\"]');",
      "      const openIde = [...document.querySelectorAll('button')].find(",
      "        (button) => (button.textContent || '').trim() === 'Open IDE'",
      '      );',
    ].join('\n'),
    [
      "      const more = [...document.querySelectorAll('button[aria-label]')].find((b) => {",
      "        const l = (b.getAttribute('aria-label') || '').trim().toLowerCase();",
      "        return l === 'more actions' || l === '更多操作';",
      '      });',
      "      const openIde = [...document.querySelectorAll('button')].find((button) => {",
      "        const t = (button.textContent || '').trim().toLowerCase();",
      "        return t === 'open ide' || t === '打开 ide' || t === '打开ide';",
      '      });',
    ].join('\n'),
  ],
  [
    [
      "        const more = document.querySelector('button[aria-label=\"More actions\"]');",
      "        const openIde = [...document.querySelectorAll('button')].find(",
      "          (button) => (button.textContent || '').trim() === 'Open IDE'",
      '        );',
    ].join('\n'),
    [
      "        const more = [...document.querySelectorAll('button[aria-label]')].find((b) => {",
      "          const l = (b.getAttribute('aria-label') || '').trim().toLowerCase();",
      "          return l === 'more actions' || l === '更多操作';",
      '        });',
      "        const openIde = [...document.querySelectorAll('button')].find((button) => {",
      "          const t = (button.textContent || '').trim().toLowerCase();",
      "          return t === 'open ide' || t === '打开 ide' || t === '打开ide';",
      '        });',
    ].join('\n'),
  ],
]);

// =========================================================== plugin.json
patch('plugin.json', [
  ['  "displayName": "Usage Meter",', '  "displayName": "用量面板",'],
  ['  "description": "Shows live context-window token usage and weekly usage limits for the active Antigravity conversation in the chat header and side panel.",',
   '  "description": "在聊天顶栏和侧边栏实时显示当前会话的上下文窗口 token 用量与每周限额。",'],
  ['    "Open the Usage Meter panel",', '    "打开用量面板",'],
  ['    "How full is the context in this conversation?",', '    "这个会话的上下文用掉多少了？",'],
  ['    "How much weekly usage do I have left?"', '    "我这周还剩多少用量？"'],
]);

// =========================================================== sidecar.json
patch('sidecars/usage-meter/sidecar.json', [
  ['  "display_name": "Usage Meter",', '  "display_name": "用量面板",', 2],
  ['  "description": "Shows live context-window token usage and weekly usage limits for the active conversation.",',
   '  "description": "实时显示当前会话的上下文窗口 token 用量与每周限额。",'],
  ['        "title": "Usage Meter"', '        "title": "用量面板"'],
]);

// ============================================================== SKILL.md
patch('skills/usage-meter/SKILL.md', [
  [
    [
      'description: >-',
      '  Show the live context-window token usage for the current Antigravity',
      '  conversation. Use when the user asks how full the context is, how many tokens',
      '  are used or left, whether they are close to the context limit, or asks to open',
      '  the Usage Meter panel. Also use for /usage-meter.',
    ].join('\n'),
    [
      'description: >-',
      '  Show the live context-window token usage for the current Antigravity',
      '  conversation. Use when the user asks how full the context is, how many tokens',
      '  are used or left, whether they are close to the context limit, or asks to open',
      '  the Usage Meter panel. Also use for /usage-meter.',
      '  中文触发场景：用户问「上下文用了多少」「还剩多少 token」「快满了吗」',
      '  「打开用量面板」「看看用量」「还剩多少额度」「首字延迟多少」，',
      '  或输入 /usage-meter 时使用。',
    ].join('\n'),
  ],
]);

console.log('\n=== 构建完成 ===');
console.log('总替换次数: ' + totalReps);
if (problems.length) {
  console.log('\n!!! 问题 ' + problems.length + ' 条 !!!');
  for (const p of problems) console.log('  - ' + p);
  process.exitCode = 1;
} else {
  console.log('全部替换项命中次数符合预期');
}
