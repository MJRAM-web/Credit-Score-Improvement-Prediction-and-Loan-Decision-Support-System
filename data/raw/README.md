# Raw datasets

Download the datasets under their original terms and place the ZIPs here, or pass another directory to the training command.

| ZIP | Source |
|---|---|
| `archive.zip` | [Credit Score Classification](https://www.kaggle.com/datasets/parisrohan/credit-score-classification) |
| `default+of+credit+card+clients.zip` | [UCI Default of Credit Card Clients](https://archive.ics.uci.edu/dataset/350/defaultofcreditcardclients) |
| `application_train.csv.zip` and `application_test.csv.zip` | [Home Credit Default Risk](https://www.kaggle.com/competitions/home-credit-default-risk/data) |

The pipeline checks the original files against [the source manifest](../../research/M02/sources.json). It writes cleaned records to `research/M02/data/` and feature tables to `research/M04/tables/`. These files stay local.
