"""Frames with the most blank, with timestamps. Usage: peaks.py video [n]"""
import subprocess, sys
import numpy as np
W, H = 108, 234
Y0, Y1 = int(0.20 * H), int(0.85 * H)
path = sys.argv[1]; n = int(sys.argv[2]) if len(sys.argv) > 2 else 6
ts = [float(t) for t in subprocess.run(["ffprobe","-v","error","-select_streams","v:0","-show_entries","frame=pts_time","-of","csv=p=0",path],capture_output=True,text=True).stdout.split() if t.strip()]
p = subprocess.Popen(["ffmpeg","-loglevel","error","-i",path,"-vf",f"scale={W}:{H}:flags=area","-fps_mode","passthrough","-f","rawvideo","-pix_fmt","rgb24","-"],stdout=subprocess.PIPE)
size = W*H*3; i = 0; res = []; prev = None
while True:
    b = p.stdout.read(size)
    if len(b) < size: break
    f = np.frombuffer(b, np.uint8).reshape(H, W, 3)
    roi = f[Y0:Y1].astype(int)
    mag = (roi[...,0] > 180) & (roi[...,2] > 180) & (roi[...,1] < 110)
    line = mag.mean(axis=1) > 0.9
    # same rule as blank.py: runs shorter than 3 lines are separators
    blank = 0; run = 0
    for v in list(line) + [False]:
        if v: run += 1
        else:
            if run >= 3: blank += run
            run = 0
    share = blank / len(line)
    # where the blank is: top (start of viewport) or bottom
    rows = np.where(line)[0]
    where = 'top' if len(rows) and rows.mean() < len(line)/2 else 'bottom'
    if share > 0: res.append((share, ts[i] if i < len(ts) else -1, where, i))
    i += 1
res.sort(reverse=True)
for s, t, w, idx in res[:n]: print(f"{s*100:5.1f}% at t={t:6.2f}s frame={idx} blank at {w}")
print("frames with blank:", len(res), "of", i)
