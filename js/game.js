let data = Storage.load();
let state = {};
let timerId = null;
let soundContext = null;
let musicNodes = null;

const $ = id => document.getElementById(id);
const screens = ['dashboardScreen', 'levelSelectionScreen', 'gameScreen', 'resultScreen'];
const levelNames = LEVELS.map(level => level.name);

function showScreen(name) {
  screens.forEach(id => $(id).classList.toggle('active', id === name));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function beep(type = 'success') {
  if (!data.settings.sound) return;
  try {
    soundContext = soundContext || new (window.AudioContext || window.webkitAudioContext)();
    const osc = soundContext.createOscillator();
    const gain = soundContext.createGain();
    osc.frequency.value = type === 'success' ? 620 : 220;
    gain.gain.setValueAtTime(.05, soundContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001, soundContext.currentTime + .18);
    osc.connect(gain).connect(soundContext.destination);
    osc.start(); osc.stop(soundContext.currentTime + .18);
  } catch (_) {}
}

function startMusic() {
  if (musicNodes || !data.settings.music) return;
  try {
    soundContext = soundContext || new (window.AudioContext || window.webkitAudioContext)();
    const osc = soundContext.createOscillator();
    const gain = soundContext.createGain();
    osc.type = 'sine';
    osc.frequency.value = 174;
    gain.gain.value = .012;
    osc.connect(gain).connect(soundContext.destination);
    osc.start();
    musicNodes = { osc, gain };
  } catch (_) {}
}

function stopMusic() {
  if (!musicNodes) return;
  try { musicNodes.osc.stop(); } catch (_) {}
  musicNodes = null;
}

function renderDashboard() {
  $('totalScore').textContent = data.totalScore;
  $('bestScore').textContent = data.bestScore;
  $('gamesPlayed').textContent = data.gamesPlayed;
  $('currentLevel').textContent = levelNames[data.currentLevel] || levelNames[0];
  $('dailyStreak').textContent = data.dailyStreak;
  const now = new Date();
  $('dailyDate').textContent = now.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }).toUpperCase();
  renderLevels();
  renderHistory();
  renderAchievements();
  applyTheme();
}

function renderAchievements() {
  const badges = [
    { name: 'First Steps', icon: '🌱', earned: data.gamesPlayed >= 1 },
    { name: 'Score Hunter', icon: '⭐', earned: data.bestScore >= 100 },
    { name: 'Fibonacci Fan', icon: '🧮', earned: data.gamesPlayed >= 5 },
    { name: 'Daily Regular', icon: '🔥', earned: data.dailyStreak >= 3 }
  ];
  $('achievementList').innerHTML = badges.map(badge =>
    `<div class="badge ${badge.earned ? '' : 'locked'}"><span>${badge.icon}</span><strong>${badge.name}</strong></div>`
  ).join('');
}

function renderLevels() {
  $('levelList').innerHTML = levelNames.map((name, i) => {
    const locked = i > data.unlocked;
    return `<button class="level-row ${locked ? 'locked' : ''}" data-level="${i}" ${locked ? 'disabled' : ''}>
      <span>${i + 1}</span><strong>${name}</strong><span>${locked ? '🔒' : '→'}</span>
    </button>`;
  }).join('');
  document.querySelectorAll('.level-row:not(.locked)').forEach(btn => btn.addEventListener('click', () => startGame(+btn.dataset.level)));
}

function renderHistory() {
  if (!data.history.length) {
    $('historyList').innerHTML = '<div class="history-item"><span>No games yet. Your first challenge awaits!</span></div>';
    return;
  }
  $('historyList').innerHTML = data.history.slice(0, 5).map(item =>
    `<div class="history-item"><span>${item.level}</span><strong>${item.score} pts</strong><span>${item.accuracy}%</span><span>${item.date}</span></div>`
  ).join('');
}

function startGame(level = data.currentLevel, daily = false) {
  clearInterval(timerId);
  clearTimeout(state.advanceTimeout);
  level = level === 1 ? 1 : 0;
  state = {
    level, daily: false, seen: new Set(), question: null,
    index: 0, score: 0, correct: 0, wrong: 0, streak: 0, startedAt: Date.now(), paused: false,
    remaining: LEVELS[level].time, questions: []
  };
  for (let i = 0; i < LEVELS[level].count; i++) {
    let question;
    do { question = Questions.makeSequence(level); } while (state.seen.has(question.key));
    state.seen.add(question.key);
    state.questions.push(question);
  }
  showScreen('gameScreen');
  $('gameLevelBadge').textContent = LEVELS[level].name;
  $('gameScore').textContent = '0';
  $('gameStreak').textContent = '0 🔥';
  $('gameAccuracy').textContent = '0%';
  renderQuestion();
}

function renderQuestion() {
  clearInterval(timerId);
  clearTimeout(state.advanceTimeout);
  if (state.index >= 8) return finishGame();
  const difficulty = state.level;
  const question = state.questions[state.index];
  state.question = question;
  state.levelInPlay = difficulty;
  state.remaining = data.settings.timer ? LEVELS[difficulty].time : 999;
  state.answered = false;
  $('questionCount').textContent = `Round ${state.index + 1}/8`;
  $('progressBar').style.width = `${((state.index + 1) / 8) * 100}%`;
  $('gameLevelBadge').textContent = LEVELS[difficulty].name;
  $('sequence').innerHTML = question.sequence.map((number, i) =>
    i === question.missingIndex ? '<span class="missing">?</span>' : `<span>${number}</span>`
  ).join('');
  $('options').innerHTML = question.options.map((option, i) =>
    `<button class="option-btn" data-answer="${option}"><small>${String.fromCharCode(65 + i)}</small> &nbsp; ${option}</button>`
  ).join('');
  document.querySelectorAll('.option-btn').forEach(btn => btn.addEventListener('click', () => answer(+btn.dataset.answer, btn)));
  $('feedback').textContent = '';
  $('nextBtn').hidden = true;
  updateTimer();
  if (data.settings.timer) timerId = setInterval(tickTimer, 1000);
}

function tickTimer() {
  if (state.paused) return;
  state.remaining--;
  updateTimer();
  if (state.remaining <= 0) {
    clearInterval(timerId);
    if (!state.answered) answer(null, null);
  }
}

function updateTimer() {
  const max = LEVELS[state.levelInPlay].time;
  if (!data.settings.timer) {
    $('timerText').textContent = 'Off';
    $('timerBar').style.width = '100%';
    return;
  }
  $('timerText').textContent = `${state.remaining}s`;
  $('timerBar').style.width = `${Math.max(0, state.remaining / max * 100)}%`;
}

function answer(value, selectedBtn) {
  if (state.answered) return;
  state.answered = true;
  clearInterval(timerId);
  const question = state.question;
  const correct = value === question.answer;
  document.querySelectorAll('.option-btn').forEach(btn => {
    btn.disabled = true;
    if (+btn.dataset.answer === question.answer) btn.classList.add('correct');
  });
  if (correct) {
    state.correct++;
    state.streak++;
    state.score += LEVELS[state.level].points;
    $('feedback').textContent = `Correct! +${LEVELS[state.level].points} points`;
    beep('success');
  } else {
    state.wrong++;
    state.streak = 0;
    if (selectedBtn) selectedBtn.classList.add('incorrect');
    $('feedback').textContent = value === null ? `Time’s up! The answer was ${question.answer}.` : `Not quite — the answer was ${question.answer}.`;
    beep('wrong');
  }
  $('gameScore').textContent = state.score;
  $('gameStreak').textContent = `${state.streak} 🔥`;
  const answered = state.correct + state.wrong;
  $('gameAccuracy').textContent = `${Math.round(state.correct / answered * 100)}%`;
  state.index++;
  state.advanceTimeout = setTimeout(renderQuestion, 1500);
}

function finishGame() {
  clearInterval(timerId);
  clearTimeout(state.advanceTimeout);
  if (state.index === 0) {
    showScreen('levelSelectionScreen');
    return;
  }
  const total = state.correct + state.wrong;
  const accuracy = total ? Math.round(state.correct / total * 100) : 0;
  const elapsed = Math.round((Date.now() - state.startedAt) / 1000);
  data.totalScore += state.score;
  data.bestScore = Math.max(data.bestScore, state.score);
  data.gamesPlayed++;
  data.history.unshift({ level: LEVELS[state.level].name, score: state.score, accuracy, date: new Date().toLocaleDateString() });
  data.history = data.history.slice(0, 20);
  data.currentLevel = state.level;
  Storage.save(data);
  $('finalScore').textContent = state.score;
  $('correctCount').textContent = state.correct;
  $('wrongCount').textContent = state.wrong;
  $('accuracy').textContent = `${accuracy}%`;
  $('timeTaken').textContent = `${elapsed}s`;
  const won = state.correct === 8 && state.wrong === 0;
  $('resultTitle').textContent = won ? 'YOU WIN!' : 'TRY AGAIN!';
  $('resultMessage').textContent = won ? 'Congratulations! You Won!' : 'Good Try! Practice and Try Again!';
  $('resultIcon').textContent = won ? '🏆' : '↻';
  document.querySelector('.result-card').classList.toggle('winner', won);
  $('nextLevelBtn').hidden = true;
  showScreen('resultScreen');
  if (won) launchConfetti();
  renderDashboard();
}

function launchConfetti() {
  const box = $('confetti');
  box.innerHTML = '';
  for (let i = 0; i < 32; i++) {
    const piece = document.createElement('i');
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = ['#ff8fb8','#dcc6ff','#8bcfad','#ffe08a'][i % 4];
    piece.style.animationDelay = `${Math.random() * .7}s`;
    box.appendChild(piece);
  }
}

function applyTheme() {
  document.body.classList.toggle('dark', data.settings.theme === 'dark');
  $('themeBtn').textContent = data.settings.theme === 'dark' ? '☀' : '🌙';
}

function togglePause() {
  state.paused = true;
  clearInterval(timerId);
  $('pauseOverlay').hidden = false;
}

function resume() {
  state.paused = false;
  $('pauseOverlay').hidden = true;
  if (data.settings.timer) timerId = setInterval(tickTimer, 1000);
}

function openDialog(id) { $(id).showModal(); }

$('playBtn').addEventListener('click', () => showScreen('levelSelectionScreen'));
$('levelBackDashboard').addEventListener('click', () => showScreen('dashboardScreen'));
document.querySelectorAll('[data-start-level]').forEach(card => card.addEventListener('click', () => startGame(+card.dataset.startLevel)));
$('dailyBtn').addEventListener('click', () => startGame(0, true));
$('howBtn').addEventListener('click', () => openDialog('howModal'));
$('settingsBtn').addEventListener('click', () => {
  $('soundToggle').checked = data.settings.sound;
  $('musicToggle').checked = data.settings.music;
  $('timerToggle').checked = data.settings.timer;
  openDialog('settingsModal');
});
$('saveSettings').addEventListener('click', () => {
  data.settings.sound = $('soundToggle').checked;
  data.settings.music = $('musicToggle').checked;
  data.settings.timer = $('timerToggle').checked;
  Storage.save(data);
  if (data.settings.music) startMusic(); else stopMusic();
});
$('themeBtn').addEventListener('click', () => {
  data.settings.theme = data.settings.theme === 'dark' ? 'light' : 'dark';
  Storage.save(data); applyTheme();
});
document.querySelectorAll('[data-close]').forEach(btn => btn.addEventListener('click', () => $(btn.dataset.close).close()));
$('backDashboard').addEventListener('click', () => { clearInterval(timerId); clearTimeout(state.advanceTimeout); showScreen('levelSelectionScreen'); });
$('pauseBtn').addEventListener('click', togglePause);
$('resumeBtn').addEventListener('click', resume);
$('restartBtn').addEventListener('click', () => startGame(state.level, state.daily));
$('dashboardBtn').addEventListener('click', () => showScreen('levelSelectionScreen'));
$('playAgainBtn').addEventListener('click', () => startGame(state.level, state.daily));
$('clearHistory').addEventListener('click', () => { Storage.clearHistory(data); renderHistory(); });
document.querySelectorAll('[data-screen]').forEach(btn => btn.addEventListener('click', () => showScreen(`${btn.dataset.screen}Screen`)));

renderDashboard();
