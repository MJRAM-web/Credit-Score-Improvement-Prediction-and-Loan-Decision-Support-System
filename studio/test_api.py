from fastapi.testclient import TestClient
from api import app,examples,models,catalog
import math
client=TestClient(app)
for key,e in examples.items():
    url='/api/predict/'+key
    fields=catalog()[key]['features']
    for variant,expected in e['expected'].items():
        response=client.post(url,json=dict(variant=variant,features=fields))
        assert response.status_code==200,response.text
        result=response.json()
        for field in ('reference','estimate','residual'):
            assert abs(result[field]-expected[field])<1e-10,(key,variant,field)
        for group,value in expected['contributions'].items():
            assert abs(result['contributions'][group]-value)<1e-10
        assert abs(result['residual'])<1e-10
    assert client.post(url,json={'features':{}}).status_code==422
    assert client.post(url,json={'features':fields,'email':'invalid'}).status_code==422
assert len(client.get('/api/metrics').json()['series'])==12
assert len(client.get('/api/comparison').json())==36
print('12 model outputs and all grouped SHAP contributions match Node. Validation and monitoring passed.')
