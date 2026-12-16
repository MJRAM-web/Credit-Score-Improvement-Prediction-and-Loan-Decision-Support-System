# Python commands

Run these commands from the repository root using Python 3.12.

```sh
python -m pip install -r requirements.txt
python -m src.train
python -m src.predict core
```

The training command reads `data/raw/` by default and accepts an alternative ZIP directory. The prediction command runs the selected variant on its fictional example and prints both probability vectors.

| Stage | Source |
|---|---|
| Data preparation | [research/M02/prepare.py](../research/M02/prepare.py) |
| Feature engineering | [research/M04/features.py](../research/M04/features.py) |
| Credit category model training | [research/M05/experiment.py](../research/M05/experiment.py) |
| Loan and card model training | [research/M06/train.py](../research/M06/train.py) |
| Model tuning and evaluation | [research/M07/optimise.py](../research/M07/optimise.py), [research/M07/evaluate.py](../research/M07/evaluate.py) |
| Prediction service | [studio/api.py](../studio/api.py) |
