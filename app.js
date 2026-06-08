// ============================================================
// GRIT — App Controller
// Handles all UI rendering, events, and state subscriptions.
// ============================================================

import { state, today } from './data.js';

// ── DOM helpers ───────────────────────────────────────────────
const $ = id => document.getElementById(id);
const $$ = sel => document.querySelectorAll(sel);
const el = (tag, cls, html = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};

// ── Current UI state ──────────────────────────────────────────
let currentView        = 'dashboard';
let taskFilter         = 'today';
let goalFilter         = 'active';
let taskSearchQuery    = '';
let editingTaskId      = null;
let editingGoalId      = null;
let pendingGoalColor   = '#ff6b35';
let pendingDeleteFn    = null;
let pendingNotifications = 0;

// ── Navigation ────────────────────────────────────────────────
function showView(name) {
  currentView = name;
  $$('.view').forEach(v => v.classList.remove('active'));
  $$('.nav-item').forEach(b => b.classList.remove('active'));
  const view = $(`view-${name}`);
  if (view) view.classList.add('active');
  $$(`[data-view="${name}"]`).forEach(b => b.classList.add('active'));
  $('viewTitle').textContent = name.charAt(0).toUpperCase() + name.slice(1);
  closeSidebar();
  renderCurrentView();
}

// ── Sidebar ───────────────────────────────────────────────────
function openSidebar() {
  $('sidebar').classList.add('open');
  $('overlay').classList.add('active');
}

function closeSidebar() {
  $('sidebar').classList.remove('open');
  $('overlay').classList.remove('active');
}

$('menuBtn').addEventListener('click', openSidebar);
$('sidebarClose').addEventListener('click', closeSidebar);
$('overlay').addEventListener('click', closeSidebar);

// Nav clicks
$$('.nav-item').forEach(btn => {
  btn.addEventListener('click', () => {
    const v = btn.dataset.view;
    if (v) showView(v);
  });
});

// btn-text "See all →" delegation
document.addEventListener('click', e => {
  const btn = e.target.closest('[data-view]');
  if (btn && !btn.classList.contains('nav-item')) showView(btn.dataset.view);
});

// ── Toast ──────────────────────────────────────────────────────
function toast(msg, type = 'info') {
  const t = el('div', `toast ${type}`, `<span>${msg}</span>`);
  $('toastContainer').appendChild(t);
  setTimeout(() => t.remove(), 3200);
}

// ── Achievement popup ─────────────────────────────────────────
function showAchievementPopup(ach) {
  $('achPopupIcon').textContent  = ach.icon;
  $('achPopupTitle').textContent = ach.title;
  $('achPopupXP').textContent    = `+${ach.xp} XP`;
  const popup = $('achPopup');
  popup.classList.remove('hidden');
  clearTimeout(popup._timer);
  popup._timer = setTimeout(() => popup.classList.add('hidden'), 4000);
  pendingNotifications++;
  updateNotifBadge();
}

// ── Level-up popup ────────────────────────────────────────────
function showLevelUp(level) {
  $('levelPopupValue').textContent = `Level ${level}`;
  const popup = $('levelPopup');
  popup.classList.remove('hidden');
  popup.addEventListener('click', () => popup.classList.add('hidden'), { once: true });
  setTimeout(() => popup.classList.add('hidden'), 4000);
}

// ── Notif badge ───────────────────────────────────────────────
function updateNotifBadge() {
  const badge = $('notifBadge');
  if (pendingNotifications > 0) {
    badge.textContent = pendingNotifications;
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }
}

$('notifBtn').addEventListener('click', () => {
  pendingNotifications = 0;
  updateNotifBadge();
});

// ── State subscriptions ───────────────────────────────────────
state.subscribe((event, data) => {
  if (event === 'achievement_unlocked') showAchievementPopup(data);
  if (event === 'level_up') showLevelUp(data.level);
  renderNav();
  renderCurrentView();
});

// ── Render nav profile ────────────────────────────────────────
function renderNav() {
  const { profile } = state;
  const { inLevel, needed, pct } = state.xpProgressInLevel();
  $('navName').textContent    = profile.name;
  $('navLevel').textContent   = `Lv ${profile.level}`;
  $('navXpBar').style.width   = `${pct}%`;
  $('navAvatar').textContent  = profile.name.charAt(0).toUpperCase();
  $('streakCount').textContent = profile.streak;
  $('topStreak').textContent  = profile.streak;
  $('sidebarStreak').querySelector('#streakCount').textContent = profile.streak;

  // Accent color
  document.documentElement.style.setProperty('--accent', state.settings.accentColor);
  document.documentElement.style.setProperty('--accent-dim', state.settings.accentColor + '30');
  document.documentElement.style.setProperty('--accent-glow', `0 0 20px ${state.settings.accentColor}50`);
}

// ── Greeting ──────────────────────────────────────────────────
function getTimeOfDay() {
  const h = new Date().getHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}

// ── Dashboard ─────────────────────────────────────────────────
function renderDashboard() {
  const stats = state.getStats();
  const { profile } = state;

  // Greeting
  $('timeOfDay').textContent  = getTimeOfDay();
  $('greetingName').textContent = profile.name;

  // Today ring
  const pct    = stats.todayTotal ? stats.todayDone / stats.todayTotal : 0;
  const circ   = 163.4;
  $('ringFill').style.strokeDashoffset = circ - (pct * circ);
  $('ringDone').textContent  = stats.todayDone;
  $('ringTotal').textContent = stats.todayTotal;

  // Quick stats
  $('dashStreak').textContent = profile.streak;
  $('dashGoals').textContent  = stats.activeGoals;
  $('dashDone').textContent   = stats.todayDone;
  $('dashAch').textContent    = stats.achievementsUnlocked;

  // Today's tasks
  const todayTasks = state.tasks
    .filter(t => t.date === today())
    .slice(0, 5);

  const dashTaskEl = $('dashTasks');
  if (todayTasks.length === 0) {
    dashTaskEl.innerHTML = `
      <div class="empty-state">
        <p>No tasks for today.<br>Add one and get moving.</p>
        <button class="btn btn-primary" id="dashAddTask">+ Add Task</button>
      </div>`;
    $('dashAddTask').addEventListener('click', openAddTask);
  } else {
    dashTaskEl.innerHTML = '';
    todayTasks.forEach(t => dashTaskEl.appendChild(buildTaskItem(t)));
  }

  // Goals preview
  const activeGoals = state.goals.filter(g => !g.completed).slice(0, 4);
  const dashGoalsEl = $('dashGoalsList');
  if (activeGoals.length === 0) {
    dashGoalsEl.innerHTML = `
      <div class="empty-state">
        <p>No active goals.<br>Set one and start working.</p>
        <button class="btn btn-primary" id="dashAddGoal">+ Add Goal</button>
      </div>`;
    $('dashAddGoal').addEventListener('click', openAddGoal);
  } else {
    dashGoalsEl.innerHTML = '';
    activeGoals.forEach(g => dashGoalsEl.appendChild(buildGoalPreview(g)));
  }
}

function buildGoalPreview(goal) {
  const card = el('div', 'goal-preview-card');
  card.style.setProperty('--goal-color', goal.color);
  card.innerHTML = `
    <div class="goal-preview-top">
      <span class="goal-preview-title">${escHtml(goal.title)}</span>
      <span class="goal-preview-pct">${goal.progress}%</span>
    </div>
    <div class="goal-bar-wrap">
      <div class="goal-bar" style="width:${goal.progress}%"></div>
    </div>`;
  card.addEventListener('click', () => openGoalDetail(goal.id));
  return card;
}

// ── Tasks ─────────────────────────────────────────────────────
function renderTasks() {
  let tasks = [...state.tasks];

  // Filter
  if (taskFilter === 'today')   tasks = tasks.filter(t => t.date === today());
  if (taskFilter === 'pending') tasks = tasks.filter(t => !t.done);
  if (taskFilter === 'done')    tasks = tasks.filter(t => t.done);

  // Search
  if (taskSearchQuery) {
    const q = taskSearchQuery.toLowerCase();
    tasks = tasks.filter(t => t.title.toLowerCase().includes(q));
  }

  const list = $('mainTaskList');
  list.innerHTML = '';

  if (tasks.length === 0) {
    list.innerHTML = `<div class="empty-state"><p>No tasks found.</p></div>`;
    return;
  }

  tasks.forEach(t => list.appendChild(buildTaskItem(t)));
}

function buildTaskItem(task) {
  const item = el('div', `task-item${task.done ? ' done' : ''}`);
  item.dataset.id = task.id;

  const goalName = task.goalId
    ? (state.goals.find(g => g.id === task.goalId)?.title || '')
    : '';

  const dueLabel = task.dueDate
    ? `<span class="task-tag">📅 ${task.dueDate}</span>`
    : '';

  const goalLabel = goalName
    ? `<span class="task-tag">◎ ${escHtml(goalName)}</span>`
    : '';

  item.innerHTML = `
    <div class="task-check">${task.done ? '✓' : ''}</div>
    <div class="task-body">
      <div class="task-title">${escHtml(task.title)}</div>
      <div class="task-meta">
        <span class="task-tag priority-${task.priority}">${task.priority}</span>
        ${dueLabel}${goalLabel}
      </div>
    </div>
    <div class="task-actions">
      <button class="task-action-btn edit" title="Edit">✎</button>
      <button class="task-action-btn del" title="Delete">✕</button>
    </div>`;

  item.querySelector('.task-check').addEventListener('click', e => {
    e.stopPropagation();
    state.toggleTask(task.id);
    const t = state.tasks.find(t => t.id === task.id);
    if (t?.done) toast('Task complete! 🎉', 'success');
  });

  item.querySelector('.edit').addEventListener('click', e => {
    e.stopPropagation();
    openEditTask(task.id);
  });

  item.querySelector('.del').addEventListener('click', e => {
    e.stopPropagation();
    openConfirm('Delete this task?', () => {
      state.deleteTask(task.id);
      toast('Task deleted', 'info');
    });
  });

  return item;
}

// Task filter tabs
$$('#taskFilterTabs .filter-tab').forEach(btn => {
  btn.addEventListener('click', () => {
    taskFilter = btn.dataset.filter;
    $$('#taskFilterTabs .filter-tab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    renderTasks();
  });
});

// Task search
$('taskSearch').addEventListener('input', e => {
  taskSearchQuery = e.target.value.trim();
  renderTasks();
});

// ── Add/Edit Task Modal ────────────────────────────────────────
function openAddTask() {
  editingTaskId = null;
  $('taskModalTitle').textContent = 'Add Task';
  $('taskEditId').value   = '';
  $('taskTitleInput').value = '';
  $('taskPriorityInput').value = 'medium';
  $('taskDueInput').value = '';
  populateGoalSelect($('taskGoalInput'), null);
  showModal('taskModalOverlay');
  setTimeout(() => $('taskTitleInput').focus(), 100);
}

function openEditTask(id) {
  const task = state.tasks.find(t => t.id === id);
  if (!task) return;
  editingTaskId = id;
  $('taskModalTitle').textContent = 'Edit Task';
  $('taskEditId').value    = id;
  $('taskTitleInput').value  = task.title;
  $('taskPriorityInput').value = task.priority;
  $('taskDueInput').value  = task.dueDate || '';
  populateGoalSelect($('taskGoalInput'), task.goalId);
  showModal('taskModalOverlay');
  setTimeout(() => $('taskTitleInput').focus(), 100);
}

function populateGoalSelect(select, selectedGoalId) {
  select.innerHTML = '<option value="">— No Goal —</option>';
  state.goals.filter(g => !g.completed).forEach(g => {
    const opt = document.createElement('option');
    opt.value       = g.id;
    opt.textContent = g.title;
    opt.selected    = g.id === selectedGoalId;
    select.appendChild(opt);
  });
}

$('openAddTask').addEventListener('click', openAddTask);
$('dashAddTask')?.addEventListener('click', openAddTask);

$('saveTask').addEventListener('click', () => {
  const title = $('taskTitleInput').value.trim();
  if (!title) { toast('Please enter a task title', 'error'); return; }

  const data = {
    title,
    priority: $('taskPriorityInput').value,
    dueDate:  $('taskDueInput').value || null,
    goalId:   $('taskGoalInput').value || null,
  };

  if (editingTaskId) {
    state.editTask(editingTaskId, data);
    toast('Task updated ✓', 'success');
  } else {
    state.addTask(data);
    toast('Task added! Let\'s go 🚀', 'success');
  }
  hideModal('taskModalOverlay');
});

$('closeTaskModal').addEventListener('click', () => hideModal('taskModalOverlay'));
$('cancelTaskModal').addEventListener('click', () => hideModal('taskModalOverlay'));

// Enter to save
$('taskTitleInput').addEventListener('keydown', e => {
  if (e.key === 'Enter') $('saveTask').click();
});

// ── Goals ─────────────────────────────────────────────────────
function renderGoals() {
  let goals = [...state.goals];

  if (goalFilter === 'active')    goals = goals.filter(g => !g.completed);
  if (goalFilter === 'completed') goals = goals.filter(g => g.completed);

  const list = $('mainGoalsList');
  list.innerHTML = '';

  if (goals.length === 0) {
    list.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><p>No goals here yet.</p></div>`;
    return;
  }

  goals.forEach(g => list.appendChild(buildGoalCard(g)));
}

function buildGoalCard(goal) {
  const card = el('div', `goal-card${goal.completed ? ' completed' : ''}`);
  card.style.setProperty('--goal-color', goal.color);
  card.dataset.id = goal.id;

  const relatedTasks = state.tasks.filter(t => t.goalId === goal.id);
  const doneTasks    = relatedTasks.filter(t => t.done).length;

  card.innerHTML = `
    <div class="goal-card-top">
      <div class="goal-card-title">${escHtml(goal.title)}</div>
      <div class="goal-card-actions">
        <button class="goal-card-action edit" title="Edit">✎</button>
        <button class="goal-card-action del" title="Delete">✕</button>
      </div>
    </div>
    ${goal.description ? `<div class="goal-card-desc">${escHtml(goal.description)}</div>` : ''}
    <div class="goal-card-progress">
      <div class="goal-card-progress-header">
        <span>${doneTasks}/${relatedTasks.length} tasks</span>
        <span class="goal-card-pct">${goal.progress}%</span>
      </div>
      <div class="goal-card-bar-wrap">
        <div class="goal-card-bar" style="width:${goal.progress}%"></div>
      </div>
    </div>
    <div class="goal-card-meta">
      <span class="goal-cat-badge">${goal.category}</span>
      ${goal.targetDate ? `<span>📅 ${goal.targetDate}</span>` : ''}
      ${goal.completed ? '<span>✓ Completed</span>' : ''}
    </div>`;

  card.addEventListener('click', e => {
    if (!e.target.closest('.goal-card-action')) openGoalDetail(goal.id);
  });

  card.querySelector('.edit').addEventListener('click', e => {
    e.stopPropagation();
    openEditGoal(goal.id);
  });

  card.querySelector('.del').addEventListener('click', e => {
    e.stopPropagation();
    openConfirm('Delete this goal and unlink its tasks?', () => {
      state.deleteGoal(goal.id);
      toast('Goal deleted', 'info');
    });
  });

  return card;
}

// Goal filter tabs
$$('#goalFilterTabs .filter-tab').forEach(btn => {
  btn.addEventListener('click', () => {
    goalFilter = btn.dataset.filter;
    $$('#goalFilterTabs .filter-tab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    renderGoals();
  });
});

// ── Add/Edit Goal Modal ────────────────────────────────────────
function openAddGoal() {
  editingGoalId = null;
  pendingGoalColor = state.settings.accentColor || '#ff6b35';
  $('goalModalTitle').textContent = 'Add Goal';
  $('goalEditId').value    = '';
  $('goalTitleInput').value  = '';
  $('goalDescInput').value   = '';
  $('goalCategoryInput').value = 'personal';
  $('goalDateInput').value   = '';
  syncGoalColorSwatches(pendingGoalColor);
  showModal('goalModalOverlay');
  setTimeout(() => $('goalTitleInput').focus(), 100);
}

function openEditGoal(id) {
  const goal = state.goals.find(g => g.id === id);
  if (!goal) return;
  editingGoalId = id;
  pendingGoalColor = goal.color;
  $('goalModalTitle').textContent = 'Edit Goal';
  $('goalEditId').value    = id;
  $('goalTitleInput').value  = goal.title;
  $('goalDescInput').value   = goal.description;
  $('goalCategoryInput').value = goal.category;
  $('goalDateInput').value   = goal.targetDate || '';
  syncGoalColorSwatches(goal.color);
  showModal('goalModalOverlay');
  setTimeout(() => $('goalTitleInput').focus(), 100);
}

$('openAddGoal').addEventListener('click', openAddGoal);

$('saveGoal').addEventListener('click', () => {
  const title = $('goalTitleInput').value.trim();
  if (!title) { toast('Please enter a goal title', 'error'); return; }

  const data = {
    title,
    description: $('goalDescInput').value.trim(),
    category:    $('goalCategoryInput').value,
    targetDate:  $('goalDateInput').value || null,
    color:       pendingGoalColor,
  };

  if (editingGoalId) {
    state.updateGoal(editingGoalId, data);
    toast('Goal updated ✓', 'success');
  } else {
    state.addGoal(data);
    toast('Goal created! 🎯', 'success');
  }
  hideModal('goalModalOverlay');
});

$('closeGoalModal').addEventListener('click', () => hideModal('goalModalOverlay'));
$('cancelGoalModal').addEventListener('click', () => hideModal('goalModalOverlay'));

// Goal color swatches inside modal
$$('#goalColorSwatches .swatch').forEach(s => {
  s.addEventListener('click', () => {
    pendingGoalColor = s.dataset.color;
    syncGoalColorSwatches(pendingGoalColor);
  });
});

function syncGoalColorSwatches(color) {
  $$('#goalColorSwatches .swatch').forEach(s => {
    s.classList.toggle('active', s.dataset.color === color);
  });
}

// ── Goal Detail Modal ─────────────────────────────────────────
function openGoalDetail(id) {
  const goal = state.goals.find(g => g.id === id);
  if (!goal) return;

  $('goalDetailTitle').textContent = goal.title;

  const relTasks = state.tasks.filter(t => t.goalId === id);
  const doneTasks = relTasks.filter(t => t.done).length;

  const body = $('goalDetailBody');
  body.innerHTML = `
    <div class="goal-detail-progress" style="--goal-color:${goal.color}">
      <div style="display:flex;justify-content:space-between;margin-bottom:.4rem;font-size:.8rem;color:var(--text-2)">
        <span>Progress</span>
        <span style="color:${goal.color};font-family:var(--font-mono)">${goal.progress}%</span>
      </div>
      <div class="goal-card-bar-wrap" style="height:10px">
        <div class="goal-card-bar" style="width:${goal.progress}%;background:${goal.color}"></div>
      </div>
    </div>
    <div class="goal-detail-stat-row">
      <div class="goal-detail-stat">
        <div class="goal-detail-stat-val" style="color:${goal.color}">${relTasks.length}</div>
        <div class="goal-detail-stat-label">Total Tasks</div>
      </div>
      <div class="goal-detail-stat">
        <div class="goal-detail-stat-val" style="color:${goal.color}">${doneTasks}</div>
        <div class="goal-detail-stat-label">Done</div>
      </div>
      <div class="goal-detail-stat">
        <div class="goal-detail-stat-val" style="color:${goal.color}">${relTasks.length - doneTasks}</div>
        <div class="goal-detail-stat-label">Remaining</div>
      </div>
    </div>
    ${goal.description ? `<p style="font-size:.88rem;color:var(--text-2);line-height:1.6">${escHtml(goal.description)}</p>` : ''}
    <div>
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:.5rem">
        <span style="font-weight:600;font-size:.9rem">Tasks</span>
        <button class="btn btn-primary btn-sm" id="detailAddTask">+ Add Task</button>
      </div>
      <div id="detailTaskList" class="task-list"></div>
    </div>`;

  // Task list in detail
  const detailList = body.querySelector('#detailTaskList');
  if (relTasks.length === 0) {
    detailList.innerHTML = `<div class="empty-state" style="padding:1.5rem"><p>No tasks linked to this goal yet.</p></div>`;
  } else {
    relTasks.forEach(t => detailList.appendChild(buildTaskItem(t)));
  }

  // Add task linked to this goal
  body.querySelector('#detailAddTask').addEventListener('click', () => {
    hideModal('goalDetailOverlay');
    openAddTask();
    setTimeout(() => {
      $('taskGoalInput').value = id;
    }, 150);
  });

  showModal('goalDetailOverlay');
}

$('closeGoalDetail').addEventListener('click', () => hideModal('goalDetailOverlay'));

// ── Stats ─────────────────────────────────────────────────────
function renderStats() {
  const stats   = state.getStats();
  const profile = state.profile;
  const xpProg  = state.xpProgressInLevel();

  $('statsTotalDone').textContent = stats.totalDone;
  $('statsRate').textContent      = `${stats.completionRate}%`;
  $('statsStreak').textContent    = stats.streak;
  $('statsLevel').textContent     = `Level ${profile.level}`;
  $('statsXpBar').style.width     = `${xpProg.pct}%`;
  $('statsXpCurrent').textContent = `${profile.xp} XP`;
  $('statsXpNext').textContent    = `Next: +${xpProg.needed} XP`;

  // Week chart
  const chartEl  = $('weekChart');
  const maxDone  = Math.max(...stats.weekData.map(d => d.total), 1);
  chartEl.innerHTML = '';
  const todayStr = today();
  stats.weekData.forEach(d => {
    const pct  = (d.done / maxDone) * 100;
    const wrap = el('div', 'week-bar-wrap');
    const isToday = d.date === todayStr;
    wrap.innerHTML = `
      <div class="week-bar-track">
        <div class="week-bar-fill${isToday ? ' today' : ''}" style="height:${pct}%"></div>
      </div>
      <span class="week-bar-label" title="${d.date}">${d.label}</span>`;
    chartEl.appendChild(wrap);
  });

  // Categories
  const catEl  = $('categoryBars');
  catEl.innerHTML = '';
  const cats   = stats.categories;
  const maxCat = Math.max(...Object.values(cats), 1);
  Object.entries(cats).forEach(([name, count]) => {
    const row = el('div', 'category-row');
    row.innerHTML = `
      <span class="category-name">${name}</span>
      <div class="category-track">
        <div class="category-fill" style="width:${(count / maxCat) * 100}%"></div>
      </div>
      <span class="category-count">${count}</span>`;
    catEl.appendChild(row);
  });

  if (Object.keys(cats).length === 0) {
    catEl.innerHTML = `<p style="color:var(--text-3);font-size:.85rem">No goals yet.</p>`;
  }
}

// ── Achievements ──────────────────────────────────────────────
function renderAchievements() {
  const achs   = state.achievements;
  const done   = achs.filter(a => a.unlocked).length;
  $('achSubtitle').textContent = `${done} of ${achs.length} unlocked`;

  const grid = $('achGrid');
  grid.innerHTML = '';

  // Sort: unlocked first
  const sorted = [...achs].sort((a, b) => {
    if (a.unlocked === b.unlocked) return 0;
    return a.unlocked ? -1 : 1;
  });

  sorted.forEach(ach => {
    const card = el('div', `ach-card${ach.unlocked ? ' unlocked' : ' locked'}`);
    card.innerHTML = `
      <div class="ach-icon">${ach.icon}</div>
      <div class="ach-title">${ach.title}</div>
      <div class="ach-desc">${ach.desc}</div>
      <div class="ach-xp">+${ach.xp} XP</div>
      ${ach.unlocked && ach.unlockedAt
        ? `<div style="font-size:.65rem;color:var(--text-3);margin-top:.35rem;font-family:var(--font-mono)">${new Date(ach.unlockedAt).toLocaleDateString()}</div>`
        : ''}`;
    grid.appendChild(card);
  });
}

// ── Settings ──────────────────────────────────────────────────
function renderSettings() {
  $('settingName').value = state.profile.name;

  // Accent swatches
  $$('#colorSwatches .swatch').forEach(s => {
    s.classList.toggle('active', s.dataset.color === state.settings.accentColor);
  });
}

$('saveName').addEventListener('click', () => {
  const name = $('settingName').value.trim();
  if (!name) return;
  state.updateProfile({ name });
  toast('Profile updated ✓', 'success');
});

$$('#colorSwatches .swatch').forEach(s => {
  s.addEventListener('click', () => {
    state.updateSettings({ accentColor: s.dataset.color });
    $$('#colorSwatches .swatch').forEach(b => b.classList.remove('active'));
    s.classList.add('active');
    renderNav();
  });
});

$('resetBtn').addEventListener('click', () => {
  openConfirm('This will erase ALL your data permanently. Continue?', () => {
    localStorage.clear();
    location.reload();
  });
});

// ── Confirm dialog ────────────────────────────────────────────
function openConfirm(message, onOk) {
  $('confirmText').textContent = message;
  pendingDeleteFn = onOk;
  showModal('confirmOverlay');
}

$('confirmOk').addEventListener('click', () => {
  if (pendingDeleteFn) pendingDeleteFn();
  pendingDeleteFn = null;
  hideModal('confirmOverlay');
});

$('confirmCancel').addEventListener('click', () => {
  pendingDeleteFn = null;
  hideModal('confirmOverlay');
});

// ── Modal helpers ─────────────────────────────────────────────
function showModal(id) {
  $(id).classList.remove('hidden');
}

function hideModal(id) {
  $(id).classList.add('hidden');
}

// Close modals on overlay click
$$('.modal-overlay').forEach(overlay => {
  overlay.addEventListener('click', e => {
    if (e.target === overlay) overlay.classList.add('hidden');
  });
});

// ── Router ────────────────────────────────────────────────────
function renderCurrentView() {
  switch (currentView) {
    case 'dashboard':   renderDashboard();   break;
    case 'tasks':       renderTasks();       break;
    case 'goals':       renderGoals();       break;
    case 'stats':       renderStats();       break;
    case 'achievements': renderAchievements(); break;
    case 'settings':    renderSettings();    break;
  }
}

// ── Escape HTML ───────────────────────────────────────────────
function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ── Keyboard shortcuts ────────────────────────────────────────
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    $$('.modal-overlay:not(.hidden)').forEach(m => m.classList.add('hidden'));
  }
  // Cmd/Ctrl+K = add task
  if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
    e.preventDefault();
    openAddTask();
  }
});

// ── Init ──────────────────────────────────────────────────────
(function init() {
  renderNav();
  renderDashboard();

  // Seed some sample data on first run
  if (state.tasks.length === 0 && state.goals.length === 0) {
    const g1 = state.addGoal({
      title:       'Get Fit & Healthy',
      description: 'Build consistent exercise and nutrition habits.',
      color:       '#06d6a0',
      category:    'health',
      targetDate:  new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
    });
    const g2 = state.addGoal({
      title:       'Learn a New Skill',
      description: 'Dedicate time to learning something meaningful.',
      color:       '#3a86ff',
      category:    'learning',
      targetDate:  new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10),
    });
    state.addTask({ title: 'Morning workout — 30 min',     goalId: g1.id, priority: 'high' });
    state.addTask({ title: 'Drink 8 glasses of water',     goalId: g1.id, priority: 'medium' });
    state.addTask({ title: 'Read for 20 minutes',          goalId: g2.id, priority: 'medium' });
    state.addTask({ title: 'Complete one practice project', goalId: g2.id, priority: 'high' });
    state.addTask({ title: 'Plan tomorrow\'s schedule',    priority: 'low' });
    renderDashboard();
  }
})();
