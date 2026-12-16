"""Evaluate the fitted histogram gradient boosting trees exported from scikit-learn."""
import hashlib
import json
import math
from pathlib import Path
from typing import Literal, Sequence

Variant = Literal["original", "candidate"]

artifact = Path(__file__).with_name("models.json").read_bytes()
version = hashlib.sha256(artifact).hexdigest()[:12]
models = json.loads(artifact)

MISSING_FLAG_ALIASES = {
    "credit_annuity": "annuity_income",
    "delay_change": "util_change",
    "band_change": "util_change",
    "delay_sd": "util_change",
}


def distribution(key: str, variant: Variant, features: Sequence[float]) -> list[float]:
    """Return class probabilities in the order stored by the model."""
    spec = models[key]
    model = spec[variant]
    row = dict(zip(spec["fields"], features, strict=True))
    inputs = list(features)
    if variant == "candidate":
        inputs = [
            math.nan if row.get(MISSING_FLAG_ALIASES.get(field, field) + "_na") == 1
            else row[field]
            for field in spec["fields"]
        ]

    scores = model["bias"].copy()
    for level in model["trees"]:
        for index, tree in enumerate(level):
            node = tree[0]
            while isinstance(node, list):
                feature_index, cutoff, left, right, missing_goes_left = node
                value = inputs[feature_index]
                goes_left = missing_goes_left if math.isnan(value) else value <= cutoff
                node = tree[left if goes_left else right]
            scores[index] += node

    temperature = model["T"]
    if len(scores) == 1:
        probability = 1 / (1 + math.exp(-scores[0] / temperature))
        return [1 - probability, probability]

    peak = max(scores)
    weights = [math.exp(score - peak) for score in scores]
    total = sum(weights)
    probabilities = [max(1e-10, weight / total) ** (1 / temperature) for weight in weights]
    # The lowest category cannot decline, and the highest category cannot improve.
    if inputs[0] == 0:
        probabilities[0] = 0
    if inputs[0] == 2:
        probabilities[2] = 0
    total = sum(probabilities)
    return [value / total for value in probabilities]


def predict(key: str, features: Sequence[float]) -> dict[str, list[float]]:
    """Validate an engineered feature vector and evaluate both versions."""
    if key not in models or len(features) != len(models[key]["fields"]):
        raise ValueError("Invalid model or feature count")
    if not all(map(math.isfinite, features)):
        raise ValueError("Model features must be finite")
    return {
        "original": distribution(key, "original", features),
        "candidate": distribution(key, "candidate", features),
    }
