"""Blank area from raw screencap samples (16-byte header + RGBA). Usage: blank_raw.py <dir> [...]"""
import glob, struct, sys
import numpy as np
for d in sys.argv[1:]:
    shares = []
    files = sorted(glob.glob(d + '/*.raw'), key=lambda p: int(p.split('/')[-1].split('.')[0]))
    prev = None; moving = 0
    for p in files:
        b = open(p, 'rb').read()
        w, h = struct.unpack('<II', b[:8])
        img = np.frombuffer(b[16:16 + w * h * 4], np.uint8).reshape(h, w, 4)[int(0.2 * h):int(0.85 * h)]
        small = img[::4, ::4, :3].astype(int)
        if prev is not None and np.abs(small - prev).mean() < 0.5:
            prev = small; continue
        prev = small; moving += 1
        r, g, bl = small[..., 0], small[..., 1], small[..., 2]
        line = ((r > 180) & (bl > 180) & (g < 110)).mean(axis=1) > 0.9
        blank = run = 0
        for v in list(line) + [False]:
            if v: run += 1
            else:
                if run >= 3: blank += run
                run = 0
        shares.append(blank / len(line))
    s = np.array(shares)
    print(f"{d.split('/')[-1]}: samples={len(files)} moving={moving} mean blank={s.mean()*100:.2f}% max={s.max()*100:.1f}% samples>10%={(s>0.1).mean()*100:.1f}%")
