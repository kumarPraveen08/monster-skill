import React from 'react';
import { Audio, Sequence, staticFile, useVideoConfig } from 'remotion';
import { musicVolume } from './lib/audio.js';

const src = (s) => (/^https:\/\//.test(s) ? s : staticFile(s));

// Voice, music and sound effects. Volumes are functions of the frame only.
export const AudioTracks = ({ audio }) => {
  const { fps } = useVideoConfig();
  if (!audio) return null;
  const f = (sec) => Math.round(sec * fps);
  return (
    <>
      {audio.voice.map((v) => (
        <Sequence key={v.id} from={f(v.start)} durationInFrames={v.duration ? Math.max(1, f(v.duration)) : undefined} layout="none">
          <Audio src={src(v.src)} volume={v.volume} />
        </Sequence>
      ))}
      {audio.music.map((m) => (
        <Sequence key={m.id} from={f(m.start)} layout="none">
          <Audio src={src(m.src)} loop={m.loop} volume={(frame) => musicVolume(m.start + frame / fps, m, audio.voice, audio.total)} />
        </Sequence>
      ))}
      {audio.sfx.map((s) => (
        <Sequence key={s.id} from={f(s.start)} layout="none">
          <Audio src={src(s.src)} volume={s.volume} />
        </Sequence>
      ))}
    </>
  );
};
