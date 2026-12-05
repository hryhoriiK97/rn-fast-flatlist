"""Blank area in a list screen recording: share of the list viewport showing the magenta background.

Usage: venv/bin/python -I blank.py <video.mp4> [...]
Each frame is decoded at 108x234 (the recording is 540x1170). A pixel is blank when it is magenta.
A scanline is blank when over 90% of it is magenta. Runs shorter than 3 lines (~30 px) are row
separators, not blank. Only frames that differ from the previous frame (moving) count.
"""
import subprocess
import sys

import numpy as np

W, H = 108, 234
# The list viewport common to every variant and phone: 20%..85% of the screen height.
Y0, Y1 = int(0.20 * H), int(0.85 * H)


def frames(path):
    p = subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-i", path, "-vf", f"scale={W}:{H}:flags=area", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
        capture_output=True, check=True,
    )
    return np.frombuffer(p.stdout, np.uint8).reshape(-1, H, W, 3)


def blank_share(f):
    r, g, b = (f[Y0:Y1, :, i].astype(int) for i in range(3))
    mag = (r > 180) & (b > 180) & (g < 110)
    line = mag.mean(axis=1) > 0.9
    blank = 0
    run = 0
    for v in list(line) + [False]:
        if v:
            run += 1
        else:
            if run >= 3:
                blank += run
            run = 0
    return blank / len(line)


for path in sys.argv[1:]:
    fr = frames(path)
    moving = [i for i in range(1, len(fr)) if np.abs(fr[i].astype(int) - fr[i - 1]).mean() > 0.5]
    shares = np.array([blank_share(fr[i]) for i in moving])
    if len(shares) == 0:
        print(path, "no moving frames")
        continue
    print(
        f"{path.split('/')[-1]}: moving frames={len(shares)} mean blank={shares.mean() * 100:.2f}% "
        f"p95={np.percentile(shares, 95) * 100:.1f}% max={shares.max() * 100:.1f}% "
        f"frames>10% blank={(shares > 0.10).mean() * 100:.1f}% frames>50%={(shares > 0.5).mean() * 100:.1f}%"
    )
