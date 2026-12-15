"""Summarise locked operating points without choosing models on holdout."""
import json
from pathlib import Path
root = Path(__file__).resolve().parent
rows = {}
for key in ('score','core','expanded','external','card','card_ratio'):
    block=json.loads((root/'M07/results'/f'{key}_eval.json').read_text())['holdout']
    rows[key]={v:{m:block[v][m] for m in ('n','f1','auc','loss','precision','recall','cm')} for v in ('before','after')}
    rows[key]['paired_f1_change_95pct']=block['ci']
(root/'holdout.json').write_text(json.dumps(rows,indent=2)+'\n')
