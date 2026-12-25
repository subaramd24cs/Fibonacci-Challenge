const LEVELS = [
  { name: 'Easy', count: 8, time: 30, points: 10 },
  { name: 'Hard', count: 8, time: 25, points: 20 }
];

const Questions = {
  shuffled(values) {
    return values.map(v => ({ v, r: Math.random() })).sort((a, b) => a.r - b.r).map(x => x.v);
  },
  makeSequence(level) {
    const hard = level === 1;
    const length = hard ? 9 + Math.floor(Math.random() * 3) : 5 + Math.floor(Math.random() * 2);
    let a = hard ? 8 + Math.floor(Math.random() * 23) : 1 + Math.floor(Math.random() * 3);
    let b = hard ? a + 5 + Math.floor(Math.random() * 16) : a + 1 + Math.floor(Math.random() * 3);
    const seq = [a, b];
    for (let i = 2; i < length; i++) seq.push(seq[i - 1] + seq[i - 2]);
    const missingIndex = 2 + Math.floor(Math.random() * (length - 3));
    const answer = seq[missingIndex];
    const distractors = new Set([answer]);
    while (distractors.size < 4) {
      const spread = hard ? Math.max(8, Math.round(answer * .12)) : 3;
      const delta = -spread + Math.floor(Math.random() * (spread * 2 + 1));
      const candidate = answer + delta;
      if (candidate >= 0 && candidate !== answer) distractors.add(candidate);
    }
    return { sequence: seq, missingIndex, answer, options: this.shuffled([...distractors]), key: `${seq.join('|')}@${missingIndex}` };
  },
};
