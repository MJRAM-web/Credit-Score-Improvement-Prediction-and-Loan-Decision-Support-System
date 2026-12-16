"""Run a fictional example using the trained model artifact."""
import argparse
import json

from pathlib import Path

from models.credit_model import predict

EXAMPLES = Path(__file__).resolve().parents[1] / 'studio/examples.json'


def main():
    examples = json.loads(EXAMPLES.read_text())
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", choices=examples, nargs="?", default="core")
    selected = parser.parse_args().model
    example = examples[selected]
    print(json.dumps({
        "model": selected,
        "target": example["target"],
        "probabilities": predict(selected, example["x"]),
    }, indent=2))


if __name__ == "__main__":
    main()
