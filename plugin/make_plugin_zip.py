"""Rebuild the two zips from the repo (run from anywhere):
  create-cartoon-plugin.zip  plugin for Claude Code / Claude app plugin upload
  create-cartoon-skill.zip   skill folder for Claude chat skill upload (Settings > Capabilities > Skills)
Both carry SKILL.md plus the references, so Claude has the rules even before the kit downloads."""
import os, re, shutil, zipfile, json
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
SK = os.path.join(HERE, 'skills', 'create-cartoon')
shutil.copy2(os.path.join(ROOT, 'SKILL.md'), os.path.join(SK, 'SKILL.md'))
os.makedirs(os.path.join(SK, 'references'), exist_ok=True)
for f in ('STORY_API.md', 'CRAFT.md'):
    shutil.copy2(os.path.join(ROOT, 'references', f), os.path.join(SK, 'references', f))
# sanity: frontmatter present, manifest valid
head = open(os.path.join(SK, 'SKILL.md'), encoding='utf-8').read(400)
assert re.match(r'---\nname: create-cartoon\ndescription: .+\n---', head), 'SKILL.md frontmatter broken'
man = json.load(open(os.path.join(HERE, '.claude-plugin', 'plugin.json'), encoding='utf-8'))
skill_files = ['SKILL.md', 'references/STORY_API.md', 'references/CRAFT.md']
out = os.path.join(HERE, 'create-cartoon-plugin.zip')
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    z.write(os.path.join(HERE, '.claude-plugin', 'plugin.json'), '.claude-plugin/plugin.json')
    z.write(os.path.join(HERE, 'README.md'), 'README.md')
    for rel in skill_files: z.write(os.path.join(SK, rel), 'skills/create-cartoon/' + rel)
out2 = os.path.join(HERE, 'create-cartoon-skill.zip')
with zipfile.ZipFile(out2, 'w', zipfile.ZIP_DEFLATED) as z:
    for rel in skill_files: z.write(os.path.join(SK, rel), 'create-cartoon/' + rel)
print('wrote', out, '\nwrote', out2, '\nversion', man['version'])
