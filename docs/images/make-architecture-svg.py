# Regenerates docs/images/frontend-architecture.svg.
# Builds the slide figure as SVG: exact control over the band layout, the slide's
# own indigo palette, and type sizes that stay legible when projected.
W, H = 2400, 1080
INK, MUTED = '#1E1B4B', '#4C51BF'
LINE, BORDER, FILL = '#A5B4FC', '#4F46E5', '#EEF2FF'
BAND_BG, BAND_BORDER, LABEL = '#FBFBFE', '#DDE3FF', '#5A52E0'
FONT = "Inter, 'Segoe UI', Helvetica, Arial, sans-serif"
out = []

def esc(t):
    return t.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')

def rect(x, y, w, h, fill, stroke, r=14, sw=2):
    out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" '
               f'fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>')

def text(x, y, s, size=30, fill=INK, weight='400', anchor='middle', spacing=None):
    ls = f' letter-spacing="{spacing}"' if spacing else ''
    out.append(f'<text x="{x}" y="{y}" font-family="{FONT}" font-size="{size}" '
               f'font-weight="{weight}" fill="{fill}" text-anchor="{anchor}"{ls}>{esc(s)}</text>')

def band(y, h, label):
    rect(40, y, W - 80, h, BAND_BG, BAND_BORDER, r=18, sw=2)
    text(70, y - 16, label.upper(), size=25, fill=LABEL, weight='700', anchor='start', spacing='2.4')

def arrow(y1, y2):
    x = W // 2
    out.append(f'<path d="M {x} {y1} L {x} {y2 - 14}" stroke="{LINE}" stroke-width="4" '
               f'stroke-linecap="round"/>')
    out.append(f'<path d="M {x - 11} {y2 - 16} L {x} {y2 - 2} L {x + 11} {y2 - 16} Z" fill="{LINE}"/>')

def card(x, y, w, h, title, lines, fill=FILL, stroke=BORDER, tsize=32, lsize=26, tfill=INK):
    rect(x, y, w, h, fill, stroke)
    cx = x + w / 2
    text(cx, y + (52 if lines else h / 2 + 11), title, size=tsize, weight='700', fill=tfill)
    for i, ln in enumerate(lines):
        text(cx, y + 96 + i * 36, ln, size=lsize, fill=MUTED if fill != BORDER else '#E0E7FF')

out.append(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">')
out.append(f'<rect width="{W}" height="{H}" fill="#FFFFFF"/>')

def pill(x, y, w, h, title, sub, fill=FILL, stroke=BORDER):
    rect(x, y, w, h, fill, stroke)
    text(x + w / 2, y + 42, title, size=30, weight='700')
    text(x + w / 2, y + 78, sub, size=25, fill=MUTED)

# 1 — app shell
band(58, 150, 'App shell  ·  React 19  ·  React Router 7')
pill(140, 82, 1000, 102, 'Route guards', 'public pages vs signed-in app')
pill(1260, 82, 1000, 102, 'DashboardLayout', 'sidebar · toasts · notification bell')
arrow(208, 268)

# 2 — features
band(268, 232, 'Feature modules  ·  each owns its pages, components, hooks, utils and services')
feats = [
    ('Auth', ['register · login', 'OTP reset']),
    ('Applications', ['list · Kanban board', 'filters · inactivity']),
    ('Interviews', ['schedule · calendar', 'reminders']),
    ('Follow-ups', ['tasks · due dates', 'calendar']),
    ('Insights', ['KPIs · momentum', 'breakdown columns']),
    ('Workspace', ['daily landing', 'page']),
    ('Settings', ['profile · appearance', 'notifications']),
]
cw, gap = 310, 25
x0 = (W - (len(feats) * cw + (len(feats) - 1) * gap)) // 2
for i, (t, ls) in enumerate(feats):
    card(x0 + i * (cw + gap), 296, cw, 176, t, ls)
arrow(500, 560)

# 3 — shared
band(560, 150, 'Shared platform  ·  promoted once used by two or more features')
shared = [
    ('Notification centre', 'interviews · inactivity'),
    ('API client', 'token · refresh · errors'),
    ('Design tokens', 'light & dark themes'),
]
sw_, sgap = 680, 30
sx = (W - (3 * sw_ + 2 * sgap)) // 2
for i, (t, sub) in enumerate(shared):
    pill(sx + i * (sw_ + sgap), 584, sw_, 102, t, sub)
arrow(710, 770)

# 4 — data access
band(770, 150, 'Data access  ·  one switch: VITE_USE_MOCK')
modes = [('Mock mode', 'browser storage · default'), ('Real mode', 'REST  /api')]
mw, mgap = 900, 60
mx = (W - (2 * mw + mgap)) // 2
for i, (t, sub) in enumerate(modes):
    pill(mx + i * (mw + mgap), 794, mw, 102, t, sub, fill='#FFFFFF')

# Real mode is the only path that leaves the browser.
real_cx = mx + mw + mgap + mw / 2
out.append(f'<path d="M {real_cx} 896 L {real_cx} 946" stroke="{LINE}" stroke-width="4" '
           f'stroke-linecap="round"/>')
out.append(f'<path d="M {real_cx - 11} 944 L {real_cx} 958 L {real_cx + 11} 944 Z" fill="{LINE}"/>')

# Bottom row: the backend under Real mode, the toolchain beside it. Both labels
# sit above their box, where nothing else competes for the width.
bx = mx + mw + mgap
text(bx, 948, 'BACKEND', size=25, fill=LABEL, weight='700', anchor='start', spacing='2.4')
rect(bx, 966, mw, 74, BORDER, BORDER)
text(bx + mw / 2, 1013, 'Express  ·  Prisma  ·  PostgreSQL', size=30, weight='700', fill='#FFFFFF')

text(mx, 948, 'BUILD & QUALITY', size=25, fill=LABEL, weight='700', anchor='start', spacing='2.4')
rect(mx, 966, mw, 74, '#F8FAFC', '#D9DEE8')
text(mx + mw / 2, 999, 'Vite 8  ·  Vitest 5 + Testing Library  ·  ESLint 10', size=25, fill='#475569')
text(mx + mw / 2, 1029, 'plain CSS, no UI framework  ·  lucide-react', size=25, fill='#475569')

out.append('</svg>')
import os
target = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'frontend-architecture.svg')
with open(target, 'w') as fh:
    fh.write('\n'.join(out))
print('wrote', target)
