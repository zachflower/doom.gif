"""Keep nonprinting movement events from resetting typed cheat sequences."""
from pathlib import Path
p = Path('.cache/doomgeneric/doomgeneric/st_stuff.c')
s = p.read_text()
old = 'else if (ev->type == ev_keydown)'
new = 'else if (ev->type == ev_keydown && ev->data2 > 0 && ev->data2 < 128)'
assert s.count(old) == 1 or new in s
p.write_text(s.replace(old, new))
