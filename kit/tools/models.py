"""models.py — search the free CC0 3D models that ship with the kit (762 KayKit models in 7 packs).

  python tools/models.py tree                 models whose name matches ALL keywords, with native size (x, y, z)
  python tools/models.py medieval house       ...restricted to a pack
  python tools/models.py --packs              packs with counts
Use the name in story.js:  lib.model('<name>', {x, z, ry, height: 6})   (height/width in metres; or s = scale)
Packs: medieval (towns, castles, nature, hex tiles) · city (modern buildings, roads, cars) · dungeon (castle interiors,
barrels, chests, torches, banners) · furniture (homes) · restaurant (kitchens, food) · halloween (graves, pumpkins,
spooky trees) · space (sci-fi base, rovers). All CC0 by Kay Lousberg (KayKit) — credit optional.
"""
import json, os, sys, collections

KIT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def catalog():
    for c in (os.path.join('web', 'assets', 'models', 'catalog.json'), os.path.join(KIT, 'web', 'assets', 'models', 'catalog.json')):
        if os.path.exists(c):
            return json.load(open(c, encoding='utf-8'))
    sys.exit('models catalog not found')


def main():
    args = [a.lower() for a in sys.argv[1:]]
    cat = catalog()
    if not args:
        print(__doc__); return
    if '--packs' in args:
        print('  '.join(f'{k}({len(v)})' for k, v in cat.items())); return
    hits = []
    for pack, items in cat.items():
        for x in items:
            n = x['n'].lower()
            if all(k in n for k in args):
                hits.append(x)
    for x in hits[:60]:
        sz = x['size'] or ['?'] * 3
        print(f"{x['n']:64s} size {sz[0]} x {sz[1]} x {sz[2]}")
    print(f'{len(hits)} match(es)' + (' (first 60 shown)' if len(hits) > 60 else ''))


if __name__ == '__main__':
    main()
