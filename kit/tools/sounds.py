"""sounds.py — search the free CC0 sound library that ships with the kit (1,578 sounds: 1,533 SFX + 45 music tracks).

  python tools/sounds.py whoosh fast            SFX whose id/tags match ALL keywords (best first)
  python tools/sounds.py --music upbeat         music tracks for a mood (upbeat chill calm funk lofi chiptune intro
                                                sad dark horror ambient scifi synthwave hiphop)
  python tools/sounds.py --cats                 list SFX categories with counts
Use the printed id in cues.json: {"sound": "<id>"} or {"music": {"track": "<id>"}}.
Licences: all CC0 (kit/sounds/LICENSE-*.md, CREDITS-alvana.md). Music by HoliznaCC0; SFX by Kenney, rubberduck,
artisticdude, bart, unicaegames, Alvana and wyzowl/sfx-kit.
"""
import json, os, sys, collections

HERE = os.path.dirname(os.path.abspath(__file__))


def root():
    for c in (os.environ.get('CARTOON_SOUNDS'), os.path.join(open('.kit').read().strip(), 'sounds') if os.path.exists('.kit') else None,
              os.path.join(os.path.dirname(HERE), 'sounds')):
        if c and os.path.exists(os.path.join(c, 'catalog.json')):
            return c
    sys.exit('sound library not found')


def main():
    args = [a.lower() for a in sys.argv[1:]]
    cat = json.load(open(os.path.join(root(), 'catalog.json'), encoding='utf-8'))
    if '--cats' in args:
        c = collections.Counter(x['cat'] for x in cat if x['kind'] == 'sfx')
        print('  '.join(f'{k}({v})' for k, v in sorted(c.items()))); return
    if '--music' in args:
        mood = [a for a in args if a != '--music']
        for x in cat:
            if x['kind'] == 'music' and (not mood or x['cat'] in mood or set(mood) & set(x['tags'])):
                print(f"{x['id']:48s} {x['title'][:28]:28s} {x['bpm']:>3} bpm  {x['intensity']:4s} starts {x['start']:7s} {', '.join(x['tags'][:5])}")
        return
    if not args:
        print(__doc__); return
    hits = []
    for x in cat:
        if x['kind'] != 'sfx':
            continue
        hay = (x['id'] + ' ' + ' '.join(x['tags'])).lower()
        if all(k in hay for k in args):
            score = sum(hay.count(k) for k in args) - (x['dur'] or 0) * 0.05
            hits.append((score, x))
    for _, x in sorted(hits, key=lambda h: -h[0])[:40]:
        print(f"{x['id']:52s} {x['dur'] or 0:5.2f}s  {'loop ' if x.get('loop') else ''}{', '.join(x['tags'][:6])}")
    if not hits:
        print('no match — try fewer or broader words, or --cats')


if __name__ == '__main__':
    main()
