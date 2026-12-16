# Trained models

[`models.json`](models.json) contains exported histogram gradient boosting trees, feature names and model settings for the six prediction variants. Each has an original and a tuned version.

[`credit_model.py`](credit_model.py) is the Python inference module used by FastAPI and the command line. The offline demo uses the same artifact through JavaScript. Rebuilding the models also produces local `.joblib` checkpoints in the research results directories. See the [reproduction guide](../research/README.md).
