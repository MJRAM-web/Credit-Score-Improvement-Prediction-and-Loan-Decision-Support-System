# Trained models

[`models.json`](models.json) contains exported histogram gradient boosting trees, feature names and model settings for the six prediction variants. Each has an original and a tuned version.

FastAPI and the offline demo load this artifact. Rebuilding the models also produces local `.joblib` checkpoints in the research results directories. See the [reproduction guide](../research/README.md).
