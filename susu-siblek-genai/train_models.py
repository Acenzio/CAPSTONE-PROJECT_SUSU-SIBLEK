import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from imblearn.over_sampling import SMOTE
from imblearn.pipeline import Pipeline as ImbPipeline
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    r2_score,
)
from sklearn.model_selection import GridSearchCV, train_test_split
from sklearn.naive_bayes import MultinomialNB
from sklearn.neural_network import MLPClassifier, MLPRegressor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from src.preprocessing import (
    SALES_FEATURE_COLUMNS,
    preprocess_reviews_dataframe,
    preprocess_sales_dataframe,
)

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
MODELS_DIR = BASE_DIR / "models"
MODELS_DIR.mkdir(parents=True, exist_ok=True)


def train_stock_prediction_models():
    """
    Membandingkan model Machine Learning klasik dan Deep Learning (MLP Neural Network)
    untuk prediksi kebutuhan stok susu (liter) dengan metrik MAE, RMSE, dan R2.
    """
    raw_df = pd.read_csv(DATA_DIR / "susu_siblek_sample.csv")
    df = preprocess_sales_dataframe(raw_df)

    X = df[SALES_FEATURE_COLUMNS]
    y = df["kebutuhan_susu_liter"]

    # Split kronologis 80% train, 20% test
    split_idx = int(len(df) * 0.8)
    X_train, X_test = X.iloc[:split_idx], X.iloc[split_idx:]
    y_train, y_test = y.iloc[:split_idx], y.iloc[split_idx:]

    candidates = {
        "RidgeRegression": Pipeline([
            ("scaler", StandardScaler()),
            ("model", Ridge(alpha=1.0, random_state=42)),
        ]),
        "RandomForest_Default": RandomForestRegressor(
            n_estimators=100, random_state=42
        ),
        "GradientBoosting": GradientBoostingRegressor(
            n_estimators=120, learning_rate=0.05, max_depth=3, random_state=42
        ),
        "DeepLearning_MLPRegressor": Pipeline([
            ("scaler", StandardScaler()),
            ("mlp", MLPRegressor(
                hidden_layer_sizes=(64, 32, 16),
                activation="relu",
                solver="adam",
                max_iter=1500,
                early_stopping=True,
                random_state=42,
            )),
        ]),
    }

    results = []
    trained_models = {}

    for name, model in candidates.items():
        model.fit(X_train, y_train)
        preds = model.predict(X_test)
        mae = float(mean_absolute_error(y_test, preds))
        rmse = float(np.sqrt(mean_squared_error(y_test, preds)))
        r2 = float(r2_score(y_test, preds))
        results.append({
            "model": name,
            "MAE_liter": round(mae, 4),
            "RMSE_liter": round(rmse, 4),
            "R2": round(r2, 4),
        })
        trained_models[name] = model

    # Hyperparameter Tuning pada RandomForestRegressor
    param_grid = {
        "n_estimators": [100, 200],
        "max_depth": [4, 6, None],
        "min_samples_split": [2, 5],
    }
    grid = GridSearchCV(
        RandomForestRegressor(random_state=42),
        param_grid=param_grid,
        cv=3,
        scoring="neg_mean_absolute_error",
        n_jobs=-1,
    )
    grid.fit(X_train, y_train)
    best_rf = grid.best_estimator_
    rf_tuned_preds = best_rf.predict(X_test)
    tuned_metrics = {
        "model": "RandomForest_Tuned",
        "MAE_liter": round(float(mean_absolute_error(y_test, rf_tuned_preds)), 4),
        "RMSE_liter": round(float(np.sqrt(mean_squared_error(y_test, rf_tuned_preds))), 4),
        "R2": round(float(r2_score(y_test, rf_tuned_preds)), 4),
        "best_params": grid.best_params_,
    }
    results.append(tuned_metrics)
    trained_models["RandomForest_Tuned"] = best_rf

    best_entry = min(results, key=lambda r: r["MAE_liter"])
    best_model = trained_models[best_entry["model"]]
    joblib.dump(best_model, MODELS_DIR / "stock_model.joblib")

    return {
        "best_model": best_entry["model"],
        "comparison": results,
    }


def train_sentiment_models():
    """
    Klasifikasi sentimen ulasan pelanggan (positif vs negatif) dengan SMOTE
    dan perbandingan model ML klasik + Deep Learning (MLPClassifier).
    """
    raw_df = pd.read_csv(DATA_DIR / "ulasan_pelanggan_sample.csv")
    df = preprocess_reviews_dataframe(raw_df)

    class_dist = df["sentimen"].value_counts().to_dict()
    X_train, X_test, y_train, y_test = train_test_split(
        df["ulasan_clean"],
        df["label"],
        test_size=0.2,
        stratify=df["label"],
        random_state=42,
    )

    candidates = {
        "LogisticRegression_SMOTE": ImbPipeline([
            ("tfidf", TfidfVectorizer(ngram_range=(1, 2), max_features=2000)),
            ("smote", SMOTE(random_state=42)),
            ("clf", LogisticRegression(max_iter=1000, random_state=42)),
        ]),
        "MultinomialNB_SMOTE": ImbPipeline([
            ("tfidf", TfidfVectorizer(ngram_range=(1, 2), max_features=2000)),
            ("smote", SMOTE(random_state=42)),
            ("clf", MultinomialNB(alpha=0.5)),
        ]),
        "DeepLearning_MLPClassifier_SMOTE": ImbPipeline([
            ("tfidf", TfidfVectorizer(ngram_range=(1, 2), max_features=2000)),
            ("smote", SMOTE(random_state=42)),
            ("clf", MLPClassifier(
                hidden_layer_sizes=(64, 32),
                activation="relu",
                solver="adam",
                max_iter=500,
                random_state=42,
            )),
        ]),
    }

    results = []
    trained = {}
    for name, pipe in candidates.items():
        pipe.fit(X_train, y_train)
        preds = pipe.predict(X_test)
        results.append({
            "model": name,
            "accuracy": round(float(accuracy_score(y_test, preds)), 4),
            "f1_macro": round(float(f1_score(y_test, preds, average="macro")), 4),
            "f1_weighted": round(float(f1_score(y_test, preds, average="weighted")), 4),
            "report": classification_report(
                y_test, preds, target_names=["negatif", "positif"], output_dict=True
            ),
        })
        trained[name] = pipe

    best_entry = max(results, key=lambda r: r["f1_macro"])
    joblib.dump(trained[best_entry["model"]], MODELS_DIR / "sentiment_model.joblib")

    return {
        "class_distribution": class_dist,
        "best_model": best_entry["model"],
        "comparison": results,
    }


if __name__ == "__main__":
    stock_report = train_stock_prediction_models()
    sentiment_report = train_sentiment_models()

    summary = {
        "stock_prediction": stock_report,
        "sentiment_classification": sentiment_report,
    }
    report_path = MODELS_DIR / "model_comparison_results.json"
    report_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(f"Training selesai! Ringkasan tersimpan di {report_path}")
    print(json.dumps(summary, indent=2))
