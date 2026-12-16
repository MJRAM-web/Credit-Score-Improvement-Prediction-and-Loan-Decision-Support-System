# Reproduce the credit experiments

Use a clean checkout and a Python 3.12 environment. Keep the original ZIPs in one directory outside the repository. Obtain them under their dataset terms. The required inner file names and SHA-256 digests are in [sources.json](M02/sources.json).

| Input ZIP | Dataset | Prediction target |
|---|---|---|
| archive.zip | Credit Score Classification, train.csv and test.csv | Next observed category movement |
| default+of+credit+card+clients.zip | UCI Default of Credit Card Clients | Next-month default |
| application_train.csv.zip and application_test.csv.zip | Kaggle Home Credit Default Risk | Repayment difficulty |

From the repository root run

    python -m pip install -r research/requirements.txt
    python -m src.train /absolute/path/to/zips

Run with assertions enabled. Use trusted local inputs only. The script regenerates the tracked validation tables and holdout summary. Generated model binaries and record-level tables remain local. Never load downloaded joblib files from untrusted sources.

1. M02 verifies raw file digests, defines splits and fits cleaning on training data. M04 checks the cleaned CSV digests, constructs features and emits 13 tables including group identifiers. The training scripts verify input hashes.
2. M05 compares category models using validation macro F1. M06 compares binary classifiers by feature set. The two validation CSVs have 36 rows in total, including repeated models under different inputs. Parallel forest calculations can differ in the last decimals.
3. M07 uses grouped folds and time-ordered credit movement folds. Candidate settings are locked before evaluation. The baseline experiments have previously examined the same holdout, so this is a retrospective benchmark. An independent future cohort would be needed for external validation.
4. M12 exports six original and six candidate classifiers into research/M12/lib/assets/models.json and checks byte equality against the application asset at [`models/models.json`](../models/models.json). It does not replace the live model. The target SHA-256 is 72f5e5526097c9b3f6b8008cd526bea81c345b00659fcca878ad54c068f4fdd0.
5. For the optional background-sample explanation study, see [the grouped SHAP and permutation summary](M08/explanation-study.json), then run `python research/M08/explain.py research/M04/tables` after retraining to regenerate the six model reports. It uses 64 training references, which differ from the studio’s single fictional reference.

## Holdout comparison

| Model | Rows | Original F1 | Candidate F1 | Original ROC AUC | Candidate ROC AUC |
|---|---:|---:|---:|---:|---:|
| Category movement | 1,875 | .4459 | .5336 | .8087 | .8102 |
| Application | 46,127 | .2283 | .2317 | .6705 | .6745 |
| Expanded | 46,127 | .2299 | .2309 | .6755 | .6792 |
| External scores | 46,127 | .2866 | .2930 | .7406 | .7431 |
| Card | 4,283 | .5561 | .5552 | .7908 | .7905 |
| Card ratios | 4,283 | .5500 | .5483 | .7816 | .7833 |

Category movement uses macro F1 at the weighted alert rule and macro one-vs-rest AUC. Other tasks use positive-class F1 and binary AUC. Variants of a task share rows. Both card candidates had slightly lower F1. The small changes and modest loan F1 warrant caution. See [holdout.json](holdout.json) for the paired bootstrap intervals. No outputs represent official CIBIL scores or lender decisions.
