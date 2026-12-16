"""Run a fictional example using the trained model artifact."""
import argparse
import json

from studio.api import examples, inference


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", choices=examples, nargs="?", default="core")
    selected = parser.parse_args().model
    example = examples[selected]
    print(json.dumps({
        "model": selected,
        "target": example["target"],
        "probabilities": inference(selected, example["x"]),
    }, indent=2))


if __name__ == "__main__":
    main()
