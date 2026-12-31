// Caption grouping and music ducking, shared by the renderer and the composition.

/** Group caption words into short cues: at most 7 words or 42 characters, breaking after sentence ends. */
export function captionCues(words, { maxWords = 7, maxChars = 42 } = {}) {
  const cues = [];
  let cur = [];
  const flush = () => {
    if (cur.length) cues.push({ start: cur[0].start, end: cur[cur.length - 1].end, words: cur, text: cur.map((w) => w.text).join(' ') });
    cur = [];
  };
  // Words left in the current sentence from index i; a cue doesn't leave one or two of them dangling.
  const leftInSentence = (i) => {
    let n = 0;
    for (let j = i; j < words.length; j++) {
      n++;
      if (/[.!?।]$/.test(words[j].text)) break;
    }
    return n;
  };
  for (const [i, w] of words.entries()) {
    const len = cur.map((x) => x.text).join(' ').length + w.text.length + 1;
    const gap = cur.length ? w.start - cur[cur.length - 1].end : 0;
    const full = cur.length >= maxWords || len > maxChars;
    const nearlyDone = leftInSentence(i) <= 2 && cur.length < maxWords + 2 && len <= maxChars + 12;
    if (cur.length && ((full && !nearlyDone) || gap > 0.8 || cur[0].scene !== w.scene)) flush();
    cur.push(w);
    if (/[.!?।]$/.test(w.text)) flush();
  }
  flush();
  return cues;
}

/**
 * Music volume at time t: dips to `dip` while any voice plays, with short
 * ramps, and fades in and out. Pure, so every frame and sample agree.
 */
export function musicVolume(t, track, voice, total, { dip = 0.22, ramp = 0.3 } = {}) {
  let v = track.volume;
  const local = t - track.start;
  if (local < 0) return 0;
  if (track.fadeIn > 0) v *= Math.min(1, local / track.fadeIn);
  if (track.fadeOut > 0) v *= Math.min(1, Math.max(0, (total - t) / track.fadeOut));
  if (track.duck) {
    let k = 1;
    for (const s of voice) {
      const end = s.start + (s.duration ?? 0);
      let d = 1;
      if (t >= s.start && t <= end) d = dip;
      else if (t > s.start - ramp && t < s.start) d = 1 - (1 - dip) * ((t - (s.start - ramp)) / ramp);
      else if (t > end && t < end + ramp) d = dip + (1 - dip) * ((t - end) / ramp);
      k = Math.min(k, d);
    }
    v *= k;
  }
  return Math.max(0, v);
}
