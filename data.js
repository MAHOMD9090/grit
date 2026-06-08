// ============================================================
// GRIT — Data Layer
// All storage, state, and data manipulation lives here.
// Uses localStorage so the app works on GitHub Pages.
// ============================================================

const DB_KEY = 'grit_v1';

const DEFAULT_STATE = {
  profile: {
    name: 'You',
    streak: 0,
    lastActiveDate: null,
    xp: 0,
    level: 1,
    joinedDate: new Date().toISOString(),
  },
  goals: [],
  tasks: [],
  achievements: [],
  settings: {
    theme: 'dark',
    accentColor: '#ff6b35',
    notifications: true,
  },
};

// Seeded achievements definition
const ACHIEVEMENT_DEFS = [
  { id: 'first_task',    icon: '🌱', title: 'First Step',      desc: 'Complete your first task',           xp: 50  },
  { id: 'streak_3',     icon: '🔥', title: 'On Fire',         desc: 'Maintain a 3-day streak',            xp: 100 },
  { id: 'streak_7',     icon: '⚡', title: 'Week Warrior',    desc: 'Maintain a 7-day streak',            xp: 250 },
  { id: 'streak_30',    icon: '💎', title: 'Diamond Mind',    desc: 'Maintain a 30-day streak',           xp: 1000},
  { id: 'goals_1',      icon: '🎯', title: 'Goal Setter',     desc: 'Create your first goal',             xp: 50  },
  { id: 'goals_5',      icon: '🏆', title: 'Overachiever',    desc: 'Complete 5 goals',                   xp: 500 },
  { id: 'tasks_10',     icon: '✅', title: 'Task Master',     desc: 'Complete 10 tasks',                  xp: 150 },
  { id: 'tasks_50',     icon: '🚀', title: 'Momentum',        desc: 'Complete 50 tasks',                  xp: 400 },
  { id: 'tasks_100',    icon: '👑', title: 'Century Club',    desc: 'Complete 100 tasks',                 xp: 750 },
  { id: 'early_bird',   icon: '🌅', title: 'Early Bird',      desc: 'Complete a task before 8 AM',        xp: 75  },
  { id: 'night_owl',    icon: '🦉', title: 'Night Owl',       desc: 'Complete a task after 10 PM',        xp: 75  },
  { id: 'perfect_day',  icon: '⭐', title: 'Perfect Day',     desc: 'Complete all tasks in a single day', xp: 200 },
];

// XP thresholds per level (level N requires sum of first N entries)
const LEVEL_XP = [0, 100, 250, 500, 900, 1500, 2400, 3600, 5200, 7200, 10000];

// ── Helpers ──────────────────────────────────────────────────
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function isoNow() {
  return new Date().toISOString();
}

function xpForLevel(level) {
  return LEVEL_XP[Math.min(level, LEVEL_XP.length - 1)];
}

// ── Storage ──────────────────────────────────────────────────
const Storage = {
  load() {
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (!raw) return structuredClone(DEFAULT_STATE);
      const parsed = JSON.parse(raw);
      // Merge with defaults to handle schema upgrades
      return {
        ...DEFAULT_STATE,
        ...parsed,
        profile:  { ...DEFAULT_STATE.profile,  ...parsed.profile  },
        settings: { ...DEFAULT_STATE.settings, ...parsed.settings },
      };
    } catch {
      return structuredClone(DEFAULT_STATE);
    }
  },

  save(state) {
    try {
      localStorage.setItem(DB_KEY, JSON.stringify(state));
    } catch (e) {
      console.error('Storage save failed:', e);
    }
  },

  reset() {
    localStorage.removeItem(DB_KEY);
    return structuredClone(DEFAULT_STATE);
  },
};

// ── App State ────────────────────────────────────────────────
class AppState {
  constructor() {
    this._state = Storage.load();
    this._listeners = [];
    this._checkStreak();
    this._ensureAchievements();
  }

  // Subscribe to state changes
  subscribe(fn) {
    this._listeners.push(fn);
    return () => { this._listeners = this._listeners.filter(l => l !== fn); };
  }

  _emit(event, data) {
    this._listeners.forEach(fn => fn(event, data));
  }

  _persist() {
    Storage.save(this._state);
  }

  // ── Streak logic ───────────────────────────────────────────
  _checkStreak() {
    const { lastActiveDate, streak } = this._state.profile;
    if (!lastActiveDate) return;
    const diff = Math.floor(
      (new Date(today()) - new Date(lastActiveDate)) / 86400000
    );
    if (diff === 1) return; // yesterday — streak ongoing
    if (diff > 1) {
      // Missed a day — reset
      this._state.profile.streak = 0;
      this._persist();
    }
  }

  _touchStreak() {
    const t = today();
    const { lastActiveDate } = this._state.profile;
    if (lastActiveDate === t) return; // already counted today
    const diff = lastActiveDate
      ? Math.floor((new Date(t) - new Date(lastActiveDate)) / 86400000)
      : 1;
    this._state.profile.streak = diff === 1
      ? this._state.profile.streak + 1
      : 1;
    this._state.profile.lastActiveDate = t;
    this._checkStreakAchievements();
  }

  _checkStreakAchievements() {
    const { streak } = this._state.profile;
    if (streak >= 3)  this._unlockAchievement('streak_3');
    if (streak >= 7)  this._unlockAchievement('streak_7');
    if (streak >= 30) this._unlockAchievement('streak_30');
  }

  // ── XP / Level ────────────────────────────────────────────
  _addXP(amount) {
    this._state.profile.xp += amount;
    const newLevel = this._calculateLevel(this._state.profile.xp);
    if (newLevel > this._state.profile.level) {
      this._state.profile.level = newLevel;
      this._emit('level_up', { level: newLevel });
    }
  }

  _calculateLevel(xp) {
    let level = 1;
    let cumulative = 0;
    for (let i = 1; i < LEVEL_XP.length; i++) {
      cumulative += LEVEL_XP[i];
      if (xp >= cumulative) level = i + 1;
      else break;
    }
    return level;
  }

  xpProgressInLevel() {
    const { xp, level } = this._state.profile;
    const current = LEVEL_XP[Math.min(level - 1, LEVEL_XP.length - 1)];
    const next    = LEVEL_XP[Math.min(level,     LEVEL_XP.length - 1)];
    let cumBefore = 0;
    for (let i = 1; i < level; i++) cumBefore += LEVEL_XP[i];
    const inLevel = xp - cumBefore;
    const needed  = next;
    return { inLevel: Math.max(0, inLevel), needed, pct: needed ? Math.min(100, (inLevel / needed) * 100) : 100 };
  }

  // ── Achievements ──────────────────────────────────────────
  _ensureAchievements() {
    const existingIds = new Set(this._state.achievements.map(a => a.id));
    ACHIEVEMENT_DEFS.forEach(def => {
      if (!existingIds.has(def.id)) {
        this._state.achievements.push({ ...def, unlocked: false, unlockedAt: null });
      }
    });
  }

  _unlockAchievement(id) {
    const ach = this._state.achievements.find(a => a.id === id);
    if (!ach || ach.unlocked) return;
    ach.unlocked   = true;
    ach.unlockedAt = isoNow();
    this._addXP(ach.xp);
    this._persist();
    this._emit('achievement_unlocked', ach);
  }

  _checkTaskAchievements() {
    const done = this._state.tasks.filter(t => t.done).length;
    if (done >= 1)   this._unlockAchievement('first_task');
    if (done >= 10)  this._unlockAchievement('tasks_10');
    if (done >= 50)  this._unlockAchievement('tasks_50');
    if (done >= 100) this._unlockAchievement('tasks_100');

    // Time-based
    const hour = new Date().getHours();
    if (hour < 8)  this._unlockAchievement('early_bird');
    if (hour >= 22) this._unlockAchievement('night_owl');

    // Perfect day — all tasks today done
    const todayTasks = this._state.tasks.filter(t => t.date === today());
    if (todayTasks.length > 0 && todayTasks.every(t => t.done)) {
      this._unlockAchievement('perfect_day');
    }
  }

  // ── Getters ───────────────────────────────────────────────
  get profile()      { return this._state.profile; }
  get goals()        { return this._state.goals; }
  get tasks()        { return this._state.tasks; }
  get achievements() { return this._state.achievements; }
  get settings()     { return this._state.settings; }

  // ── Tasks ─────────────────────────────────────────────────
  addTask({ title, goalId = null, priority = 'medium', dueDate = null }) {
    const task = {
      id:        uid(),
      title,
      goalId,
      priority,
      dueDate,
      done:      false,
      createdAt: isoNow(),
      doneAt:    null,
      date:      today(),
    };
    this._state.tasks.unshift(task);
    this._persist();
    this._emit('task_added', task);
    return task;
  }

  toggleTask(id) {
    const task = this._state.tasks.find(t => t.id === id);
    if (!task) return;
    task.done   = !task.done;
    task.doneAt = task.done ? isoNow() : null;
    if (task.done) {
      this._touchStreak();
      this._addXP(task.priority === 'high' ? 30 : task.priority === 'low' ? 10 : 20);
      this._checkTaskAchievements();
      this._updateGoalProgress(task.goalId);
    }
    this._persist();
    this._emit('task_updated', task);
    return task;
  }

  deleteTask(id) {
    this._state.tasks = this._state.tasks.filter(t => t.id !== id);
    this._persist();
    this._emit('task_deleted', { id });
  }

  editTask(id, updates) {
    const task = this._state.tasks.find(t => t.id === id);
    if (!task) return;
    Object.assign(task, updates);
    this._persist();
    this._emit('task_updated', task);
    return task;
  }

  // ── Goals ─────────────────────────────────────────────────
  addGoal({ title, description = '', color = '#ff6b35', targetDate = null, category = 'personal' }) {
    const goal = {
      id:          uid(),
      title,
      description,
      color,
      targetDate,
      category,
      progress:    0,
      completed:   false,
      createdAt:   isoNow(),
      completedAt: null,
    };
    this._state.goals.unshift(goal);
    this._unlockAchievement('goals_1');
    this._persist();
    this._emit('goal_added', goal);
    return goal;
  }

  updateGoal(id, updates) {
    const goal = this._state.goals.find(g => g.id === id);
    if (!goal) return;
    Object.assign(goal, updates);
    if (goal.progress >= 100 && !goal.completed) {
      goal.completed   = true;
      goal.completedAt = isoNow();
      this._addXP(200);
      const completedCount = this._state.goals.filter(g => g.completed).length;
      if (completedCount >= 5) this._unlockAchievement('goals_5');
      this._emit('goal_completed', goal);
    }
    this._persist();
    this._emit('goal_updated', goal);
    return goal;
  }

  deleteGoal(id) {
    this._state.goals    = this._state.goals.filter(g => g.id !== id);
    this._state.tasks    = this._state.tasks.map(t => t.goalId === id ? { ...t, goalId: null } : t);
    this._persist();
    this._emit('goal_deleted', { id });
  }

  _updateGoalProgress(goalId) {
    if (!goalId) return;
    const goal  = this._state.goals.find(g => g.id === goalId);
    if (!goal) return;
    const all   = this._state.tasks.filter(t => t.goalId === goalId);
    const done  = all.filter(t => t.done).length;
    const pct   = all.length ? Math.round((done / all.length) * 100) : 0;
    this.updateGoal(goalId, { progress: pct });
  }

  // ── Stats ─────────────────────────────────────────────────
  getStats() {
    const tasks       = this._state.tasks;
    const goals       = this._state.goals;
    const totalDone   = tasks.filter(t => t.done).length;
    const totalTasks  = tasks.length;
    const todayTasks  = tasks.filter(t => t.date === today());
    const todayDone   = todayTasks.filter(t => t.done).length;

    // Last 7 days completion
    const weekData = Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      const dateStr = d.toISOString().slice(0, 10);
      const dayTasks = tasks.filter(t => t.date === dateStr);
      return {
        date:  dateStr,
        label: d.toLocaleDateString('en', { weekday: 'short' }),
        total: dayTasks.length,
        done:  dayTasks.filter(t => t.done).length,
      };
    });

    // Category breakdown
    const categories = {};
    goals.forEach(g => {
      categories[g.category] = (categories[g.category] || 0) + 1;
    });

    return {
      totalDone,
      totalTasks,
      completionRate: totalTasks ? Math.round((totalDone / totalTasks) * 100) : 0,
      todayDone,
      todayTotal: todayTasks.length,
      activeGoals:    goals.filter(g => !g.completed).length,
      completedGoals: goals.filter(g => g.completed).length,
      streak:         this._state.profile.streak,
      weekData,
      categories,
      achievementsUnlocked: this._state.achievements.filter(a => a.unlocked).length,
      achievementsTotal:    this._state.achievements.length,
    };
  }

  // ── Profile ───────────────────────────────────────────────
  updateProfile(updates) {
    Object.assign(this._state.profile, updates);
    this._persist();
    this._emit('profile_updated', this._state.profile);
  }

  updateSettings(updates) {
    Object.assign(this._state.settings, updates);
    this._persist();
    this._emit('settings_updated', this._state.settings);
  }
}

// ── Exports ───────────────────────────────────────────────────
// Single shared instance
const state = new AppState();

// Named exports for convenience
const ACHIEVEMENTS = ACHIEVEMENT_DEFS;

export { state, ACHIEVEMENTS, today, isoNow, uid };
