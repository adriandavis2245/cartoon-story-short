"""Rebuild create-cartoon-plugin.zip from the repo's SKILL.md (run from anywhere)."""
import os, shutil, zipfile
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
shutil.copy2(os.path.join(ROOT, 'SKILL.md'), os.path.join(HERE, 'skills', 'create-cartoon', 'SKILL.md'))
out = os.path.join(HERE, 'create-cartoon-plugin.zip')
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    for rel in ('.claude-plugin/plugin.json', 'skills/create-cartoon/SKILL.md'):
        z.write(os.path.join(HERE, rel), rel)
print('wrote', out)
