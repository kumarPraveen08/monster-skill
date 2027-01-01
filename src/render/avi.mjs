// A minimal uncompressed AVI stream (RGBA frames, top to bottom), the one raw input the
// FFmpeg that ships with Remotion reads from a pipe. The fast engine writes it into FFmpeg.

export function aviHeader(width, height, fps, frames) {
  const frameBytes = width * height * 4;
  const moviSize = 4 + frames * (8 + frameBytes);
  const chunk = (id, data) => {
    const h = Buffer.alloc(8);
    h.write(id, 0, 'latin1');
    h.writeUInt32LE(data.length, 4);
    return Buffer.concat([h, data]);
  };
  const list = (type, data) => {
    const h = Buffer.alloc(12);
    h.write('LIST', 0, 'latin1');
    h.writeUInt32LE(4 + data.length, 4);
    h.write(type, 8, 'latin1');
    return Buffer.concat([h, data]);
  };
  const avih = Buffer.alloc(56);
  avih.writeUInt32LE(Math.round(1e6 / fps), 0);
  avih.writeUInt32LE(frames, 16);
  avih.writeUInt32LE(1, 24);
  avih.writeUInt32LE(frameBytes, 28);
  avih.writeUInt32LE(width, 32);
  avih.writeUInt32LE(height, 36);
  const strh = Buffer.alloc(56);
  strh.write('vids', 0, 'latin1');
  strh.write('RGBA', 4, 'latin1');
  strh.writeUInt32LE(1, 20); // scale
  strh.writeUInt32LE(fps, 24); // rate
  strh.writeUInt32LE(frames, 32);
  strh.writeUInt32LE(frameBytes, 36);
  strh.writeInt32LE(-1, 40);
  strh.writeInt16LE(width, 52);
  strh.writeInt16LE(height, 54);
  const strf = Buffer.alloc(40);
  strf.writeUInt32LE(40, 0);
  strf.writeInt32LE(width, 4);
  strf.writeInt32LE(-height, 8); // negative: rows run top to bottom
  strf.writeUInt16LE(1, 12);
  strf.writeUInt16LE(32, 14);
  strf.write('RGBA', 16, 'latin1');
  strf.writeUInt32LE(frameBytes, 20);
  const hdrl = list('hdrl', Buffer.concat([chunk('avih', avih), list('strl', Buffer.concat([chunk('strh', strh), chunk('strf', strf)]))]));
  const movi = Buffer.alloc(12);
  movi.write('LIST', 0, 'latin1');
  movi.writeUInt32LE(moviSize, 4);
  movi.write('movi', 8, 'latin1');
  const riff = Buffer.alloc(12);
  riff.write('RIFF', 0, 'latin1');
  riff.writeUInt32LE(4 + hdrl.length + 8 + moviSize, 4);
  riff.write('AVI ', 8, 'latin1');
  return Buffer.concat([riff, hdrl, movi]);
}

export function frameHeader(bytes) {
  const h = Buffer.alloc(8);
  h.write('00db', 0, 'latin1');
  h.writeUInt32LE(bytes, 4);
  return h;
}
