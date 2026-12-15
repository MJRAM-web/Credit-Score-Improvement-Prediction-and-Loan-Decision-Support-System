"""Run from any directory with Python 3.12. Only load models trained here."""
import os, shutil, subprocess, sys, hashlib
from pathlib import Path
root = Path(__file__).resolve().parent
if not __debug__:
    raise RuntimeError("Keep assertions enabled for the integrity checks")
os.environ.update(OMP_NUM_THREADS="1", OPENBLAS_NUM_THREADS="1", MKL_NUM_THREADS="1")
def run(path, *args):
    subprocess.run([sys.executable, root/path, *args], cwd=root, check=True)
tables = root/'M04/tables'
if sys.argv[1:] != ['--finish']:
    run('M02/prepare.py', Path(sys.argv[1]).resolve())
    run('M04/build.py', root/'M02/data')
    run('M05/experiment.py', tables)
    run('M06/train.py', tables)
old = root/'M07/baseline'
old.mkdir(exist_ok=True)
for name in ('evaluation.json','model.joblib'):
    shutil.copyfile(root/'M05/results'/name,old/name.replace('model.', 'score.'))
for name in ('selected.json','test.json','core.joblib','expanded.joblib','external.joblib','card.joblib','card_ratio.joblib'):
    shutil.copyfile(root/'M06/results'/name,old/name)
run('M07/optimise.py', tables)
run('M07/evaluate.py', tables)
(root/'M12/lib/assets').mkdir(parents=True, exist_ok=True)
run('M12/tools/export.py')
exported=(root/'M12/lib/assets/models.json').read_bytes()
print('Export SHA256',hashlib.sha256(exported).hexdigest())
if exported != (root.parent/'lib/assets/models.json').read_bytes():
    raise RuntimeError('Export differs from deployed models. Review before promotion.')
print('Exact match for the six deployed model pairs.')
run('summary.py')
