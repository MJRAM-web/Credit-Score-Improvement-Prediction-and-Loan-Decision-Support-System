"""Export trusted trained estimators with feature order and missing directions."""
import sys,json
from pathlib import Path
base=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(base.parent/'M08'))
sys.path.insert(0,str(base.parent/'M07'))
from explain import plans,get,partition,np
def export(m):
    def tree(t):
        assert not t.nodes['is_categorical'].any()
        return [float(n['value']) if n['is_leaf'] else [int(n['feature_idx']),float(np.nan_to_num(n['num_threshold'])),int(n['left']),int(n['right']),int(n['missing_go_to_left'])] for n in t.nodes]
    return dict(bias=m._baseline_prediction.ravel().tolist(),trees=[[tree(t) for t in level] for level in m._predictors])
result={}
for k,plan in plans.items():
    spec=result[k]=dict(fields=plan['fields'],groups=partition(k))
    for v in ['original','candidate']:
        models,T,cut=get(k,v)
        [(m,w)]=models
        assert np.all(w==1) and list(m.feature_names_in_)==plan['fields']
        assert list(m.classes_)==([-1,0,1] if k=='score' else [0,1])
        spec[v]=dict(**export(m),T=T,cut=cut)
(base/'lib/assets/models.json').write_text(json.dumps(result,allow_nan=False,separators=(',',':')))
