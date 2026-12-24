#!/usr/bin/env python3
"""Run an interactive CLI in a pty and answer prompts. Usage: ptyrun.py 'regex=>keys' ... -- cmd args
keys: 'ENTER', 'DOWN', 'UP', 'y', 'n', joined with ',' (e.g. 'DOWN,ENTER'). Each rule fires once per match of its regex in new output.
Prints the full output (ANSI stripped) and exits with the child's code. Timeout 90 s."""
import os, pty, re, select, sys, time

KEYS = {"ENTER": b"\r", "DOWN": b"\x1b[B", "UP": b"\x1b[A", "y": b"y", "n": b"n", "SPACE": b" "}
i = sys.argv.index("--")
rules = [(re.compile(r.split("=>")[0]), r.split("=>")[1].split(",")) for r in sys.argv[1:i]]
cmd = sys.argv[i + 1:]
pid, fd = pty.fork()
if pid == 0:
    os.execvp(cmd[0], cmd)
buf = b""; fired = [0] * len(rules); t0 = time.time(); out = b""
ANSI = re.compile(rb"\x1b\[[0-9;?]*[A-Za-z]")
while time.time() - t0 < 90:
    r, _, _ = select.select([fd], [], [], 0.5)
    if r:
        try:
            d = os.read(fd, 4096)
        except OSError:
            break
        if not d:
            break
        out += d; buf += d
        clean = ANSI.sub(b"", buf).decode("utf8", "replace")
        for k, (rx, keys) in enumerate(rules):
            n = len(rx.findall(clean))
            while fired[k] < n:
                fired[k] += 1
                time.sleep(0.3)
                for key in keys:
                    try: os.write(fd, KEYS[key])
                    except OSError: break
                    time.sleep(0.2)
    else:
        try:
            p, st = os.waitpid(pid, os.WNOHANG)
            if p:
                break
        except ChildProcessError:
            break
try:
    _, st = os.waitpid(pid, 0)
    code = os.waitstatus_to_exitcode(st)
except ChildProcessError:
    code = 0
txt = ANSI.sub(b"", out).decode("utf8", "replace").replace("\r", "\n")
print("\n".join(l for l in txt.split("\n") if l.strip()))
sys.exit(code)
