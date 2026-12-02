"""captions.py — punchy 1-2 word captions as an .ass subtitle file, burned in by finish.py (no Remotion needed,
works in the Claude chat sandbox too).

  python tools/captions.py [work/words.json] [work/captions.ass] [--fix "boughs=bows,trapped door=trapdoor"] [--words 1|2] [--hl "word,word"]

Look: Lilita One (OFL, ships in tools/fonts), white with a thick black outline + soft shadow, centred at ~65% height
(y=1250 of 1920 for Shorts; lower third for 16:9), every caption pops from 88% to 100% in 70 ms. Short pairs ("a million",
"him by") stay together; a caption stays until the next starts (gaps < 0.4 s are bridged, so nothing flickers).
Always read the words back and fix mishearings with --fix. Then: python tools/finish.py "Title" --captions work/captions.ass
Adapted from the Ricks Clips Style Kit by @caesarscales (MIT).
"""
import json, os, re, sys

VALUED = ('--fix', '--words', '--hl')      # options that take a value: their value is not a file argument
args = [a for i, a in enumerate(sys.argv[1:], 1) if not a.startswith('--') and sys.argv[i - 1] not in VALUED]
src = args[0] if args else 'work/words.json'
dst = args[1] if len(args) > 1 else 'work/captions.ass'
opt = lambda k, d: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
fixes = {}
for pair in [p for p in opt('--fix', '').split(',') if '=' in p]:
    a, b = pair.split('='); fixes[a.strip().lower()] = b.strip()
per = int(opt('--words', '2'))
W = json.load(open(src, encoding='utf-8'))

# frame size from web/timing.js -> story FORMAT is not known here; read the first rendered frame if present
land = False
for cand in ('frames/f0000.jpg', 'stills/f0000.jpg'):
    if os.path.exists(cand):
        from PIL import Image
        w0, h0 = Image.open(cand).size; land = w0 > h0; break
if '--landscape' in sys.argv:
    land = True
RX, RY = (1920, 1080) if land else (1080, 1920)
SIZE, POS = (88, (960, 905)) if land else (104, (540, 1250))

# fixes (single and two-word)
i = 0
while i < len(W) - 1:
    two = (W[i]['w'] + ' ' + W[i + 1]['w']).lower().strip('.,!?')
    if two in fixes:
        W[i] = {'w': fixes[two], 's': W[i]['s'], 'e': W[i + 1]['e']}; del W[i + 1]
    i += 1
for w in W:
    core = w['w'].strip('.,!?"\'').lower()
    if core in fixes:
        w['w'] = w['w'].lower().replace(core, fixes[core])

# group: up to `per` words, never across punctuation, short function words lean on the next word
SMALL = {'a', 'an', 'the', 'of', 'to', 'in', 'on', 'at', 'by', 'and', 'or', 'but', 'so', 'is', 'it', "it's", 'i', 'you', 'he', 'she', 'we', 'they', 'his', 'her', 'my'}
groups, cur = [], []
for w in W:
    cur.append(w)
    word = re.sub(r"[^\w']", '', w['w'].lower())
    if re.search(r'[.,!?;:]$', w['w']) or len(cur) >= per or (len(cur) == 1 and word not in SMALL and per > 1 and len(word) > 6):
        groups.append(cur); cur = []
if cur:
    groups.append(cur)

ts = lambda t: f'{int(t // 3600)}:{int(t % 3600 // 60):02d}:{t % 60:05.2f}'
head = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {RX}
PlayResY: {RY}

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: W,Lilita One,{SIZE},&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,0,0,0,0,100,100,1,0,1,9,3,5,40,40,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
# Highlight colour (yellow) for the words that carry the punch: numbers, money, percentages, number words, any word you
# wrap in *asterisks* in script.txt (*never*), and words listed with --hl "word,word". Kept rare on purpose so it pops.
NUMW = {'one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','twenty','thirty','forty','fifty',
        'hundred','hundreds','thousand','thousands','million','millions','billion','billions','trillion','half','twice','double','triple','zero'}
HL = {w.strip().lower() for w in opt('--hl', '').split(',') if w.strip()}
def hl(w):
    star = '*' in w
    t = re.sub(r'[",*]', '', w).upper()
    core = re.sub(r"[^a-z0-9$%']", '', w.lower())
    if star or re.search(r'[0-9$%€£]', w) or core in NUMW or core in HL:
        return r'{\c&H40D8FF&}' + t + r'{\c&HFFFFFF&}'
    return t
lines = []
for k, g in enumerate(groups):
    s, e = g[0]['s'], g[-1]['e']
    nxt = groups[k + 1][0]['s'] if k + 1 < len(groups) else None
    end = nxt if nxt is not None and nxt - e < 0.4 else e + 0.1
    text = ' '.join(hl(x['w']) for x in g).strip()
    lines.append(f"Dialogue: 0,{ts(s)},{ts(end)},W,,0,0,0,,{{\\pos({POS[0]},{POS[1]})\\fscx88\\fscy88\\t(0,70,\\fscx100\\fscy100)}}{text}")
os.makedirs(os.path.dirname(dst) or '.', exist_ok=True)
open(dst, 'w', encoding='utf-8').write(head + '\n'.join(lines) + '\n')
print(f'{len(lines)} captions ({"16:9" if land else "9:16"}) -> {dst}   read them back and fix mishearings with --fix')
