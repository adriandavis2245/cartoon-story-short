"""timing.py — word + phrase timings for the voiceover, so the picture can be keyed to words.

  python tools/timing.py voice.mp3 script.txt [--out work] [--method auto|stable|whisper|silence]

Writes work/words.json, work/phrases.json and web/timing.js (read by web/timing_lib.js).
Methods, best first (auto picks the first one available):
  asr      work/asr.json from `node tools/transcribe.mjs voice.mp3` (Whisper.cpp, no Python install)  exact
  stable   stable-ts forced alignment of YOUR script to the audio (pip install stable-ts)      most exact
  whisper  faster-whisper word timestamps, matched back to your script (pip install faster-whisper)
  silence  no install: aligns script phrases to the pauses in the audio with a dynamic program
"""
import argparse, json, os, re, sys, difflib
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from _audio import load, duration

FPS = 30
ASR_PATH = os.path.join('work', 'asr.json')
P_SPLIT = re.compile(r'(?<=[.!?;:,—–])\s+|\s+(?=[—–])')


def norm(w):
    return re.sub(r"[^a-z0-9']", '', w.lower())


def syllables(word):
    w = norm(word)
    if not w:
        return 0
    if w.isdigit():
        return 2 * len(w)
    groups = re.findall(r'[aeiouy]+', w)
    n = len(groups)
    if w.endswith('e') and not w.endswith(('le', 'ee', 'ye')) and n > 1:
        n -= 1
    return max(1, n)


def parse_script(text):
    text = chr(10).join(l for l in text.splitlines() if not l.strip().startswith('#'))   # '# Chapter' headings aren't spoken
    text = re.sub(r'\s+', ' ', text.strip())
    phrases = []
    for p in P_SPLIT.split(text):
        p = p.strip()
        if not norm(p):
            continue
        words = [w for w in p.split(' ') if norm(w)]
        phrases.append({'text': p, 'words': words, 'end': 'sentence' if re.search(r'[.!?]["\')\]]*$', p) else 'comma',
                        'syl': sum(syllables(w) for w in words) + 0.4 * len(words)})
    return phrases


# ---------------------------------------------------------------- method: silence DP
def speech_map(a, sr):
    hop = int(0.01 * sr)
    n = len(a) // hop
    env = np.array([np.sqrt(np.mean(a[i * hop:(i + 1) * hop] ** 2) + 1e-12) for i in range(n)])
    edb = 20 * np.log10(env)
    floor = np.percentile(edb, 10)
    thr = max(floor + 8, np.max(edb) - 38)
    sp = edb > thr
    # close tiny gaps (stops / plosives) under 70 ms
    i = 0
    while i < n:
        if not sp[i]:
            j = i
            while j < n and not sp[j]:
                j += 1
            if j - i < 7 and i > 0 and j < n:
                sp[i:j] = True
            i = j
        else:
            i += 1
    idx = np.where(sp)[0]
    if len(idx) == 0:
        sys.exit('no speech found in the audio')
    s0, s1 = idx[0] * 0.01, (idx[-1] + 1) * 0.01
    pauses = []
    i = idx[0]
    while i < idx[-1]:
        if not sp[i]:
            j = i
            while j < n and not sp[j]:
                j += 1
            if (j - i) * 0.01 >= 0.12:
                pauses.append((i * 0.01, j * 0.01))
            i = j
        else:
            i += 1
    return s0, s1, pauses


def align_silence(audio, phrases):
    a = load(audio, sr=16000)
    s0, s1, pauses = speech_map(a, 16000)
    P, K = len(phrases), len(pauses)
    syl = [p['syl'] for p in phrases]
    total_pause = sum(e - s for s, e in pauses)
    rate = max(0.05, (s1 - s0 - total_pause * 0.7) / sum(syl))
    # nodes: -1 = speech start, 0..K-1 pauses, K = speech end
    t_end = lambda k: s0 if k == -1 else (s1 if k == K else pauses[k][1])
    t_start = lambda k: s1 if k == K else pauses[k][0]
    pdur = [e - s for s, e in pauses]
    cum_pd = np.concatenate([[0], np.cumsum(pdur)])
    pen_unassigned = [2.5 if p['end'] == 'sentence' else 0.5 for p in phrases]
    INF = 1e18
    best = {(0, -1): (0.0, None)}
    for b in range(P):
        for k in range(-1, K):
            if (b, k) not in best:
                continue
            base = best[(b, k)][0]
            for b2 in range(b + 1, P + 1):
                exp = sum(syl[b:b2]) * rate
                inner_pen = sum(pen_unassigned[b:b2 - 1])
                k2_range = [K] if b2 == P else range(k + 1, K)
                for k2 in k2_range:
                    start, end = t_end(k), t_start(k2)
                    if end <= start:
                        continue
                    skipped = cum_pd[k2] - cum_pd[k + 1] if k2 > k + 1 else 0.0
                    actual = end - start - skipped
                    cost = ((actual - exp) / (0.22 * exp + 0.15)) ** 2 + inner_pen + 2.5 * skipped
                    if b2 < P and phrases[b2 - 1]['end'] == 'comma' and pdur[k2] > 0.6:
                        cost += 0.5
                    key = (b2, k2)
                    if base + cost < best.get(key, (INF,))[0]:
                        best[key] = (base + cost, (b, k))
    end_key = (P, K)
    if end_key not in best:
        sys.exit('alignment failed — check that script.txt matches the recording')
    chain, key = [], end_key
    while key is not None:
        chain.append(key)
        key = best[key][1]
    chain.reverse()
    out = []
    for (b, k), (b2, k2) in zip(chain, chain[1:]):
        start, end = t_end(k), t_start(k2)
        inner = [p for p in pauses[k + 1:k2]] if k2 > k + 1 else []
        block = phrases[b:b2]
        tot = sum(p['syl'] for p in block)
        speech = end - start - sum(e - s for s, e in inner)
        # walk through the block placing phrase boundaries by syllables, snapping to inner pauses
        t, acc = start, 0.0
        for j, p in enumerate(block):
            acc += p['syl']
            target = speech * acc / tot
            # convert speech-time target to wall time across inner pauses
            wall, sp_left = start, target
            for ps, pe in inner + [(end, end)]:
                if ps - wall >= sp_left:
                    wall += sp_left
                    sp_left = 0
                    break
                sp_left -= ps - wall
                wall = pe
            pe_ = wall if j < len(block) - 1 else end
            ns = t
            # snap to a nearby inner pause
            for ps, pe in inner:
                if abs(ps - pe_) < 0.3 and j < len(block) - 1:
                    pe_ = ps
            out.append((p, ns, pe_))
            nxt = [pe for ps, pe in inner if ps == pe_]
            t = nxt[0] if nxt else pe_
    return out, 'silence'


def words_in_phrase(p, s, e):
    ws = p['words']
    wts = [syllables(w) + 0.4 for w in ws]
    tot = sum(wts)
    res, t = [], s
    for w, wt in zip(ws, wts):
        d = (e - s) * wt / tot
        res.append({'w': w, 's': round(t, 3), 'e': round(t + d, 3)})
        t += d
    return res


# ---------------------------------------------------------------- methods: ASR
def match_words(script_words, rec):
    """rec: list of (word, s, e) from ASR. Returns script words with times (interpolating misses)."""
    a = [norm(w) for w in script_words]
    b = [norm(w) for w, _, _ in rec]
    sm = difflib.SequenceMatcher(a=a, b=b, autojunk=False)
    times = [None] * len(a)
    for op, i1, i2, j1, j2 in sm.get_opcodes():
        if op == 'equal' or (op == 'replace' and i2 - i1 == j2 - j1):      # misheard words: same count -> pair them
            for k in range(i2 - i1):
                times[i1 + k] = (rec[j1 + k][1], rec[j1 + k][2])
        elif op == 'replace':                                              # different count: spread over the heard span
            s0, e0 = rec[j1][1], rec[j2 - 1][2]; n = i2 - i1
            wts = [syllables(script_words[i1 + k]) + 0.4 for k in range(n)]; tot = sum(wts); t = s0
            for k in range(n):
                d = (e0 - s0) * wts[k] / tot; times[i1 + k] = (t, t + d); t += d
    known = [i for i, t in enumerate(times) if t]
    if not known:
        return None
    for i in range(len(times)):
        if times[i] is None:
            prev = max([k for k in known if k < i], default=None)
            nxt = min([k for k in known if k > i], default=None)
            if prev is None:
                s = max(0, times[nxt][0] - 0.3 * (nxt - i)); e = s + 0.25
            elif nxt is None:
                s = times[prev][1] + 0.25 * (i - prev - 1); e = s + 0.25
            else:
                span = times[nxt][0] - times[prev][1]; step = span / (nxt - prev)
                s = times[prev][1] + step * (i - prev - 1); e = s + step
            times[i] = (s, e)
    return times


def fit_to_pauses(audio, phrases, times):
    """Whisper.cpp smears words over pauses (e.g. a word 'starts' 1 s early, stretched across the silence before it).
    Snap each phrase boundary to the real pause nearby, then re-spread the phrase's words with over-long words capped."""
    try:
        a = load(audio, sr=16000)
        _, _, pauses = speech_map(a, 16000)
    except Exception:
        return times
    orig = [tuple(t) for t in times]
    times = [list(t) for t in times]
    starts, k = [], 0
    for p in phrases:
        starts.append(k); k += len(p['words'])
    ends = starts[1:] + [k]
    used = set()
    for i in range(len(phrases) - 1):                       # boundary after phrase i
        a_end, b_start = times[ends[i] - 1][1], times[starts[i + 1]][0]
        best, bs = None, -1e9
        for j, (ps, pe) in enumerate(pauses):
            if j in used:
                continue
            dist = max(0.0, ps - b_start, a_end - pe)        # 0 if the pause overlaps the gap Whisper reported
            if dist > 1.2 or ps <= times[starts[i]][0] + 0.1 or pe >= times[ends[i + 1] - 1][1] - 0.1:
                continue
            score = (pe - ps) - 0.8 * dist
            if score > bs:
                best, bs = j, score
        if best is not None:
            used.add(best)
            ps, pe = pauses[best]
            times[ends[i] - 1][1] = ps
            times[starts[i + 1]][0] = pe
    out = []
    for i, p in enumerate(phrases):
        tt = times[starts[i]:ends[i]]
        S, E = tt[0][0], tt[-1][1]
        if E - S < 0.05 * len(tt):
            out += tt; continue
        dur = []
        for w, (s, e) in zip(p['words'], orig[starts[i]:ends[i]]):   # durations from Whisper, before snapping
            cap = 0.12 + 0.3 * syllables(w)
            dur.append(min(max(e - s, 0.04), cap))
        # keep Whisper's proportions, but a word can't swallow a pause or a neighbour
        raw_span = sum(dur)
        t = S
        for d in dur:
            dd = d * (E - S) / raw_span
            out.append([t, t + dd]); t += dd
    return [tuple(x) for x in out]


def align_asr(audio, phrases, method):
    script_words = [w for p in phrases for w in p['words']]
    if method == 'asr':                                   # work/asr.json from tools/transcribe.mjs (Whisper.cpp)
        rec = [(w['w'], w['s'], w['e']) for w in json.load(open(ASR_PATH, encoding='utf-8'))]
    elif method == 'stable':
        import stable_whisper
        model = stable_whisper.load_model('base')
        res = model.align(audio, ' '.join(script_words), language='en')
        rec = [(w.word.strip(), w.start, w.end) for seg in res.segments for w in seg.words]
    else:
        from faster_whisper import WhisperModel
        model = WhisperModel('base.en', device='cpu', compute_type='int8')
        segs, _ = model.transcribe(audio, word_timestamps=True, initial_prompt=' '.join(script_words)[:800])
        rec = [(w.word.strip(), w.start, w.end) for sg in segs for w in sg.words]
    times = match_words(script_words, rec)
    if times is None:
        return None
    times = fit_to_pauses(audio, phrases, times)
    out, k = [], 0
    for p in phrases:
        n = len(p['words'])
        tt = times[k:k + n]; k += n
        out.append((p, tt[0][0], tt[-1][1], [{'w': w, 's': round(s, 3), 'e': round(e, 3)} for w, (s, e) in zip(p['words'], tt)]))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('voice'); ap.add_argument('script')
    ap.add_argument('--out', default='work'); ap.add_argument('--web', default='web')
    ap.add_argument('--method', default='auto', choices=['auto', 'asr', 'stable', 'whisper', 'silence'])
    a = ap.parse_args()
    global ASR_PATH
    ASR_PATH = os.path.join(a.out, 'asr.json')
    phrases = parse_script(open(a.script, encoding='utf-8').read())
    dur = duration(a.voice)
    frames = round(dur * FPS)
    asr_fresh = os.path.exists(ASR_PATH) and os.path.getmtime(ASR_PATH) >= os.path.getmtime(a.voice) - 1
    order = {'auto': (['asr'] if asr_fresh else []) + ['stable', 'whisper', 'silence'], 'asr': ['asr'], 'stable': ['stable'], 'whisper': ['whisper'], 'silence': ['silence']}[a.method]
    result, used = None, None
    for m in order:
        try:
            if m == 'silence':
                res, used = align_silence(a.voice, phrases)
                result = [(p, s, e, words_in_phrase(p, s, e)) for p, s, e in res]
            else:
                result = align_asr(a.voice, phrases, m); used = m
            if result:
                break
        except ImportError:
            continue
        except Exception as ex:
            print(f'[{m}] failed: {ex}; trying next method')
    if not result:
        sys.exit('could not align. Check script.txt matches the recording.')
    words = [w for r in result for w in r[3]]
    phr = [{'text': p['text'], 's': round(s, 3), 'e': round(e, 3), 'end': p['end']} for p, s, e, _ in result]
    os.makedirs(a.out, exist_ok=True)
    json.dump(words, open(os.path.join(a.out, 'words.json'), 'w'), indent=1)
    json.dump(phr, open(os.path.join(a.out, 'phrases.json'), 'w'), indent=1)
    os.makedirs(a.web, exist_ok=True)
    with open(os.path.join(a.web, 'timing.js'), 'w', encoding='utf-8') as f:
        f.write('// written by tools/timing.py — do not edit by hand (re-run timing.py)\n')
        f.write('export default ' + json.dumps({'duration': dur, 'frames': frames, 'method': used, 'phrases': phr, 'words': words}) + ';\n')
    print(f'method: {used} | duration {dur:.2f} s = {frames} frames @ {FPS} fps | {len(phr)} phrases, {len(words)} words')
    for i, p in enumerate(phr):
        print(f'  {i:2d}  f{round(p["s"] * FPS):4d}-{round(p["e"] * FPS):4d}  {p["s"]:6.2f}-{p["e"]:6.2f}  {p["text"]}')
    if used == 'silence':
        print('note: silence alignment: phrase starts are accurate (~0.1 s), words inside a phrase are estimated (~0.2 s). Key big hits to phrase starts (ph(i).fs) and ease mid-phrase moves. Exact words: node tools/transcribe.mjs (Whisper.cpp) or pip install faster-whisper')


if __name__ == '__main__':
    main()
