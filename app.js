/**
 * 课堂随机点名 - 主逻辑
 * 支持：班级管理、随机点名、不重复模式、权重机制、活跃记录
 */

const STORAGE_KEYS = {
  STUDENTS: 'classroom_students',
  STATS: 'classroom_stats',
  WEEK_STATS: 'classroom_week_stats',
  LAST_RESET_WEEK: 'classroom_last_reset_week',
  WEIGHTED_MODE: 'classroom_weighted_mode',
  NAME_HISTORY: 'classroom_name_history',
};

const MAX_HISTORY = 50;

const DEFAULT_STUDENTS = [
  '张小明', '李小红', '王小华', '刘小强', '陈小丽',
  '杨小军', '黄小芳', '赵小伟', '周小杰', '吴小娟',
  '徐小林', '孙小敏', '马小辉', '朱小燕', '胡小刚',
  '郭小静', '何小鹏', '高小慧', '林小勇', '罗小娜',
];

const ROLL_DURATION = 3000;
const ROLL_INTERVAL = 80;

// 状态
let students = [];
let stats = {};
let weekStats = {};
let calledThisRound = new Set();
let lastResult = null;
let rollTimer = null;
let rollInterval = null;

// DOM
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

// ========== 数据持久化 ==========
function loadStudents() {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.STUDENTS);
    if (saved) {
      const arr = JSON.parse(saved);
      return Array.isArray(arr) && arr.length > 0 ? arr : [...DEFAULT_STUDENTS];
    }
  } catch (e) {}
  return [...DEFAULT_STUDENTS];
}

function saveStudents() {
  localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(students));
}

function loadStats() {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.STATS);
    return saved ? JSON.parse(saved) : {};
  } catch (e) {}
  return {};
}

function saveStats() {
  localStorage.setItem(STORAGE_KEYS.STATS, JSON.stringify(stats));
}

function loadWeekStats() {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.WEEK_STATS);
    return saved ? JSON.parse(saved) : {};
  } catch (e) {}
  return {};
}

function saveWeekStats() {
  localStorage.setItem(STORAGE_KEYS.WEEK_STATS, JSON.stringify(weekStats));
}

function getWeekKey() {
  const now = new Date();
  const start = new Date(now);
  start.setDate(now.getDate() - now.getDay());
  return start.toISOString().slice(0, 10);
}

function maybeResetWeekStats() {
  const week = getWeekKey();
  const last = localStorage.getItem(STORAGE_KEYS.LAST_RESET_WEEK);
  if (last !== week) {
    weekStats = {};
    saveWeekStats();
    localStorage.setItem(STORAGE_KEYS.LAST_RESET_WEEK, week);
  }
}

// ========== 权重选择 ==========
function isWeightedMode() {
  const el = $('#weightedMode');
  if (!el) return false;
  return el.checked;
}

function selectWithWeights() {
  if (students.length === 0) return null;

  const noRepeat = $('#noRepeatMode')?.checked;
  let pool = students;

  if (noRepeat) {
    const available = students.filter((s) => !calledThisRound.has(s));
    if (available.length === 0) {
      calledThisRound.clear();
      pool = students;
    } else {
      pool = available;
    }
  }

  // 未开启权重：完全随机
  if (!isWeightedMode()) {
    return pool[Math.floor(Math.random() * pool.length)];
  }

  const totalCalls = Object.values(stats).reduce((a, b) => a + b, 0);
  const weekTotal = Object.values(weekStats).reduce((a, b) => a + b, 0);

  const weights = pool.map((name) => {
    let w = 100;
    const cnt = stats[name] || 0;
    const weekCnt = weekStats[name] || 0;
    // 总次数少 → 概率略高
    if (totalCalls > 0) {
      const avg = totalCalls / students.length;
      if (cnt < avg) w += 25;
    }
    // 本周未发言优先
    if (weekTotal > 0 && weekCnt === 0) w += 30;
    return w;
  });

  const sum = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * sum;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

// ========== 点名动画 ==========
function startRolling() {
  if (students.length === 0) {
    alert('请先在「班级管理」中添加学生');
    return;
  }

  const display = $('#currentName');
  const startBtn = $('#startBtn');
  const stopBtn = $('#stopBtn');

  display.classList.remove('result');
  display.classList.add('rolling');

  startBtn.classList.add('hidden');
  stopBtn.classList.remove('hidden');

  let elapsed = 0;

  function tick() {
    display.textContent = selectWithWeights() || '...';
  }

  tick();
  rollInterval = setInterval(tick, ROLL_INTERVAL);

  rollTimer = setTimeout(() => stopRolling(), ROLL_DURATION);
}

function stopRolling() {
  if (rollTimer) {
    clearTimeout(rollTimer);
    rollTimer = null;
  }
  if (rollInterval) {
    clearInterval(rollInterval);
    rollInterval = null;
  }

  const display = $('#currentName');
  const startBtn = $('#startBtn');
  const stopBtn = $('#stopBtn');

  const name = selectWithWeights();
  if (!name) {
    display.textContent = '暂无学生';
    display.classList.remove('rolling', 'result');
    startBtn.classList.remove('hidden');
    stopBtn.classList.add('hidden');
    return;
  }

  display.textContent = name;
  display.classList.remove('rolling');
  display.classList.add('result');

  startBtn.classList.remove('hidden');
  stopBtn.classList.add('hidden');

  lastResult = name;
  stats[name] = (stats[name] || 0) + 1;
  weekStats[name] = (weekStats[name] || 0) + 1;
  calledThisRound.add(name);
  saveStats();
  saveWeekStats();

  renderStats();
  highlightStudent(name);
}

function undoLast() {
  if (!lastResult) return;
  const cnt = stats[lastResult] || 0;
  if (cnt > 0) {
    stats[lastResult] = cnt - 1;
    weekStats[lastResult] = Math.max(0, (weekStats[lastResult] || 0) - 1);
    calledThisRound.delete(lastResult);
    saveStats();
    saveWeekStats();
  }
  lastResult = null;
  $('#currentName').textContent = '点击开始';
  $('#currentName').classList.remove('result');
  renderStats();
  clearHighlights();
}

function highlightStudent(name) {
  $$('.student-item, .stats-item').forEach((el) => {
    const n = el.querySelector('.name')?.textContent;
    el.classList.toggle('highlight', n === name);
  });
}

function clearHighlights() {
  $$('.student-item, .stats-item').forEach((el) => el.classList.remove('highlight'));
}

// ========== 班级管理 ==========
function addToHistory(name) {
  let history = loadNameHistory();
  history = history.filter((n) => n !== name);
  history.unshift(name);
  history = history.slice(0, MAX_HISTORY);
  localStorage.setItem(STORAGE_KEYS.NAME_HISTORY, JSON.stringify(history));
}

function loadNameHistory() {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.NAME_HISTORY);
    return saved ? JSON.parse(saved) : [];
  } catch (e) {}
  return [];
}

function parseBatchInput(text) {
  return text
    .split(/[\n\r,，、\s]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function addStudent(name) {
  const n = (name || '').trim();
  if (!n) return false;
  if (students.includes(n)) return false;
  students.push(n);
  addToHistory(n);
  saveStudents();
  renderStudents();
  renderNameHistory();
  return true;
}

function addStudentsBatch() {
  const input = $('#batchInput');
  const names = parseBatchInput(input.value || '');
  if (names.length === 0) {
    alert('请输入要添加的姓名');
    return;
  }
  let added = 0;
  let skipped = 0;
  for (const name of names) {
    if (students.includes(name)) {
      skipped++;
    } else {
      students.push(name);
      addToHistory(name);
      added++;
    }
  }
  input.value = '';
  saveStudents();
  renderStudents();
  renderNameHistory();
  if (added > 0) {
    alert(`成功添加 ${added} 人${skipped > 0 ? `，跳过 ${skipped} 个重复` : ''}`);
  } else if (skipped > 0) {
    alert('名单中的学生均已存在');
  }
}

function renderNameHistory() {
  const container = $('#historyTags');
  const section = $('#nameHistorySection');
  if (!container || !section) return;
  const history = loadNameHistory();
  if (history.length === 0) {
    section.style.display = 'none';
    return;
  }
  section.style.display = 'block';
  container.innerHTML = history
    .map(
      (name) => {
        const inClass = students.includes(name);
        return `<span class="history-tag ${inClass ? 'in-class' : ''}" data-name="${escapeHtml(name)}">${escapeHtml(name)}</span>`;
      }
    )
    .join('');
  container.querySelectorAll('.history-tag:not(.in-class)').forEach((el) => {
    el.addEventListener('click', () => {
      addStudent(el.dataset.name);
      $('#newStudentInput').value = '';
    });
  });
}

function removeStudent(name) {
  students = students.filter((s) => s !== name);
  saveStudents();
  renderStudents();
  renderStats();
  renderNameHistory();
}

function renderStudents() {
  const list = $('#studentList');
  if (!list) return;
  if (students.length === 0) {
    list.innerHTML = '<li class="empty-hint">暂无学生，请添加</li>';
    return;
  }
  list.innerHTML = students
    .map(
      (name) => `
    <li class="student-item" data-name="${escapeHtml(name)}">
      <span class="name">${escapeHtml(name)}</span>
      <button class="btn-remove" data-remove="${escapeHtml(name)}">删除</button>
    </li>
  `
    )
    .join('');

  list.querySelectorAll('.btn-remove').forEach((btn) => {
    btn.addEventListener('click', () => removeStudent(btn.dataset.remove));
  });
}

function escapeHtml(s) {
  const div = document.createElement('div');
  div.textContent = s;
  return div.innerHTML;
}

// ========== 活跃记录 ==========
function renderStats() {
  const list = $('#statsList');
  if (!list) return;
  const items = students
    .map((name) => ({
      name,
      count: stats[name] || 0,
    }))
    .sort((a, b) => b.count - a.count);

  if (items.length === 0) {
    list.innerHTML = '<li class="empty-hint">暂无记录</li>';
    return;
  }
  list.innerHTML = items
    .map(
      (item) => `
    <li class="stats-item" data-name="${escapeHtml(item.name)}">
      <span class="name">${escapeHtml(item.name)}</span>
      <span class="count">${item.count} 次</span>
    </li>
  `
    )
    .join('');
}

function resetStats() {
  if (!confirm('确定要重置所有点名统计吗？')) return;
  stats = {};
  weekStats = {};
  calledThisRound.clear();
  lastResult = null;
  saveStats();
  saveWeekStats();
  renderStats();
  $('#currentName').textContent = '点击开始';
  $('#currentName').classList.remove('result');
  clearHighlights();
}

// ========== 标签切换 ==========
function switchTab(tabId) {
  $$('.tab-panel').forEach((p) => p.classList.remove('active'));
  $$('.tab-btn').forEach((b) => b.classList.remove('active'));

  const panel = $(`#tab-${tabId}`);
  const btn = $(`.tab-btn[data-tab="${tabId}"]`);
  if (panel) panel.classList.add('active');
  if (btn) btn.classList.add('active');
}

// ========== 权重设置持久化 ==========
function loadWeightedMode() {
  try {
    return localStorage.getItem(STORAGE_KEYS.WEIGHTED_MODE) === '1';
  } catch (e) {}
  return false;
}

function saveWeightedMode(checked) {
  localStorage.setItem(STORAGE_KEYS.WEIGHTED_MODE, checked ? '1' : '0');
}

// ========== 初始化 ==========
function init() {
  students = loadStudents();
  stats = loadStats();
  weekStats = loadWeekStats();
  maybeResetWeekStats();

  const weightedEl = $('#weightedMode');
  if (weightedEl) {
    weightedEl.checked = loadWeightedMode();
    weightedEl.addEventListener('change', () => saveWeightedMode(weightedEl.checked));
  }

  $('#startBtn')?.addEventListener('click', startRolling);
  $('#stopBtn')?.addEventListener('click', stopRolling);
  $('#undoBtn')?.addEventListener('click', undoLast);

  $('#addStudentBtn')?.addEventListener('click', () => {
    const input = $('#newStudentInput');
    addStudent(input.value);
    input.value = '';
  });
  $('#newStudentInput')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const input = $('#newStudentInput');
      addStudent(input.value);
      input.value = '';
    }
  });
  $('#batchAddBtn')?.addEventListener('click', addStudentsBatch);

  $('#resetStatsBtn')?.addEventListener('click', resetStats);

  $$('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  renderStudents();
  renderStats();
  seedHistoryFromStudents();
  renderNameHistory();
}

function seedHistoryFromStudents() {
  const history = loadNameHistory();
  if (history.length === 0 && students.length > 0) {
    students.forEach((name) => addToHistory(name));
  }
}

init();
