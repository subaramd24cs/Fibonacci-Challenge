const STORAGE_KEY = 'fibonacciChallenge';

const Storage = {
  defaults() {
    return {
      totalScore: 0, bestScore: 0, gamesPlayed: 0, currentLevel: 0,
      history: [], settings: { sound: false, music: false, timer: true, theme: 'light' },
      unlocked: 1, dailyDate: '', dailyStreak: 0, achievements: []
    };
  },
  load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return saved ? { ...this.defaults(), ...saved, settings: { ...this.defaults().settings, ...(saved.settings || {}) } } : this.defaults();
    } catch (_) {
      return this.defaults();
    }
  },
  save(data) { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); },
  clearHistory(data) { data.history = []; this.save(data); }
};
