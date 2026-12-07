# 33_AI_news プロジェクト仕様書（旧 17-ainews）

> 最終更新: 2026-12-07

## 運用の全体像（2026-12-07 時点）

| 場所 | 役割 |
|---|---|
| **GitHub Actions**（リポジトリ `tetsuziro830/ai-news`、Public） | **本番**。4時間ごと＋ main への push のたびに `update_news.py` を実行し、HTML をコミット・push する |
| **GitHub Pages** → Cloudflare | https://git-news.tepisan.com/ で公開（CNAME） |
| **tebuntu** `~/projects/33_AI_news` | **開発用**。ソースを編集して push する。24 時間動かす必要はない |
| tepi5 `~/projects/17-ainews` | 旧作業場所。cron（毎日 0 時の実行、push なし）は 2026-12-07 に停止（コメントアウト）。crontab のバックアップ: `~/backups/crontab_20261207_173601.bak` |

- 公開は GitHub だけで完結しており、tebuntu や tepi5 の電源には依存しない
- Gemini API キーは GitHub Secrets の `GEMINI_API_KEY`（本番）と、ローカルの `.env`（開発用、git の対象外）

## ローカルでの実行（動作確認）

```bash
cd ~/projects/33_AI_news
python3 -m venv venv && venv/bin/pip install -r requirements.txt   # 初回のみ
mkdir -p logs
env -u GOOGLE_API_KEY venv/bin/python update_news.py > logs/run_$(date +%Y%m%d_%H%M%S).log 2>&1
```

- ローカル実行は `ai.html` などを書き換えるだけで、git 操作はしない（push しない限り公開サイトは変わらない）
- ログは `logs/`（`.git/info/exclude` で git の対象外）に出力する
- **注意**: `~/.bashrc` に `GOOGLE_API_KEY` が設定されていると、google-genai はそちらを優先して使う。`.env` のキーを使うため `env -u GOOGLE_API_KEY` を付ける
- tebuntu の Python は 3.10（GitHub Actions は 3.11）。requirements.txt はどちらでも入る
- Gemini が混雑していると `503 UNAVAILABLE` で失敗する（時間をおいて再実行）

## 概要

**17-ainews** は、海外の主要ニュースソース（RSS）からAI・テクノロジー・政治・金融の記事を自動収集し、Google Gemini API を使って日本語サマリーを生成する、完全自動化ニュース集約システムです。

- 出力形式: GitHub Pages でホスティングされる静的 HTML（4カテゴリ）
- 更新頻度: 4時間ごと（GitHub Actions による自動実行）
- 対象言語: 日本語

---

## プロジェクト構造

```
33_AI_news/
├── update_news.py          # メインスクリプト（327行）
├── feeds.json              # RSSフィード設定
├── requirements.txt        # Python依存ライブラリ
├── deploy.sh               # 手動デプロイスクリプト
├── .env                    # APIキー（gitignore対象）
├── .gitignore
├── .github/
│   └── workflows/
│       └── update_news.yml # GitHub Actions ワークフロー
├── index.html              # ポータルページ
├── ai.html                 # AIニュースページ
├── politics.html           # 政治ニュースページ
├── technology.html         # テクノロジーニュースページ（2026-12-07 追加）
├── financial.html          # 金融ニュースページ
├── style.css               # 共通スタイル（ダーク/ライトの配色を含む）
├── theme.js                # ダーク/ライト切り替え・ページ先頭へボタン（全ページ共通）
├── CNAME                   # GitHub Pages カスタムドメイン設定
├── cron_log.txt            # tepi5 時代の実行ログ（git 管理。今後は更新しない）
├── source_texts/           # テキストバックアップ（git の対象外。tepi5 から 218 件をコピー）
├── logs/                   # ローカル実行のログ（git の対象外）
└── venv/                   # ローカルの Python 環境（git の対象外）
```

---

## ニュースカテゴリとRSSフィード

### AI ニュース（6フィード）
| ソース | URL |
|---|---|
| TechCrunch | AI カテゴリ |
| The Verge | AI / Artificial Intelligence |
| VentureBeat | AI カテゴリ |
| MIT Technology Review | AI トピック |
| The Guardian | Technology AI |
| AI News (artificialintelligence-news.com) | - |

### テクノロジーニュース（5フィード、2026-12-07 追加）
AI の話題は AI ニュースと重なるため、AI 以外の技術（ガジェット・製品、半導体、宇宙、セキュリティ、通信、ソフトウェア、テック企業の動向など）を中心にするよう Gemini に指示している。

| ソース | URL |
|---|---|
| Ars Technica | https://feeds.arstechnica.com/arstechnica/index |
| Engadget | https://www.engadget.com/rss.xml |
| Wired | https://www.wired.com/feed/rss |
| BBC Technology | https://feeds.bbci.co.uk/news/technology/rss.xml |
| The Guardian Technology | https://www.theguardian.com/uk/technology/rss |

### 政治ニュース（5フィード）
| ソース |
|---|
| The Guardian Politics |
| BBC News Politics |
| New York Times Politics |
| Reuters Politics |
| Global News Politics |

### 金融ニュース（5フィード）
| ソース |
|---|
| CNBC |
| Financial Times |
| France 24 Business |
| The Economic Times（インド）|
| Al Jazeera Business |

各フィードの最大取得件数は 5件。

---

## データフロー

```
1. スケジュール実行
   GitHub Actions が4時間ごとにトリガー
   ↓
2. RSS取得
   feedparser で各フィードから最大5件取得
   タイトル・サマリー・URL・公開日時を抽出
   ↓
3. カテゴリ別集約
   ai / technology / politics / financial を独立して処理（1つが失敗しても他は続ける）
   各カテゴリ約30件の記事
   ↓
4. AI処理（Gemini 2.5 Flash）
   20件のニュース項目 + 3〜5件のサマリーをJSON形式で生成
   出力言語: 日本語
   ↓
5. HTML生成
   テンプレートに日付・カード・サマリーを埋め込み
   ↓
6. 保存
   HTML: ai.html / politics.html / financial.html
   テキスト: source_texts/YYYYMMDD_HHMMSS_[category].txt
   ↓
7. Gitコミット・プッシュ
   変更があれば自動コミットして main ブランチへプッシュ
   ↓
8. GitHub Pages で公開
```

---

## スクリプト詳細（update_news.py）

### 主要な関数

| 関数 | 役割 |
|---|---|
| `load_feeds_config()` | feeds.json からRSSフィード設定を読み込む |
| `fetch_articles(category)` | 対象カテゴリのRSSを取得・パース |
| `generate_news_with_gemini(articles, category)` | Gemini API を呼び出して日本語ニュースJSON生成 |
| `get_html_template(title)` | HTMLテンプレート（プレースホルダー付き）生成 |
| `build_html()` | テンプレートにカード・サマリーを埋め込み最終HTML生成 |
| `build_txt()` | バックアップ用テキスト出力 |
| `process_category()` | 1カテゴリの全処理をオーケストレーション |
| `main()` | 全カテゴリをループ処理 |

### Gemini APIの使い方

- モデル: `gemini-2.5-flash`
- 入力: カテゴリ別の記事リスト（タイトル・サマリー・URL・日時）
- 出力: JSON配列（20件のニュース + サマリーオブジェクト）。`response_mime_type="application/json"` で JSON 出力を指定する
- 再試行: 503 / 429 / 500 / 502 / 504 と JSON の読み取り失敗は、15 秒・45 秒待って最大 3 回まで実行する
- カテゴリの失敗: そのカテゴリだけ飛ばし（HTML は前回のまま）、ほかのカテゴリは続ける。**全カテゴリ失敗のときだけ終了コード 1**（1つでも成功すれば GitHub Actions はコミットして公開する）。失敗したカテゴリは Actions の結果に警告（`::warning::`）として表示する
- 各ニュース項目のフィールド: `number`, `title`, `points[]`（2〜3項目）, `url`, `published`

---

## HTML構造

### 共通
- **ダーク / ライトの切り替え**（2026-12-07 追加）
  - 色は `style.css` の CSS 変数で定義（`:root` がダーク、`:root[data-theme="light"]` がライト）。ダークは GitHub 風（背景 `#0d1117`）、ライトは背景 `#f6f8fa`・カード白
  - `theme.js`（全ページ共通、`<head>` で読み込み）が `<html data-theme>` を設定する。最初は端末の設定（prefers-color-scheme）に合わせ、右上のボタン（☀️/🌙）で選ぶと localStorage（キー `news-theme`）に保存する
  - `theme.js` を読み込んでいないページはダークで表示される
- **ページの先頭へ戻るボタン**：400px 以上スクロールすると右下に「↑」を表示（`theme.js` が追加）
- レスポンシブグリッドレイアウト（最大幅 860px）
- 日本語設定（`lang="ja"`、UTF-8）

### 各カテゴリページの構成
0. **トップへ戻るリンク**: 左上の「← トップへ」で index.html に戻る
1. **ヘッダー**: タイトル・日付（YYYY年MM月DD日（曜））・最終更新時刻
2. **サマリーセクション（まとめ）**: 3〜5段落の総括（2026-11-22 にグリッド下からヘッダー直下へ移動）
3. **ニュースグリッド**: `.card` ×20件
   - カードヘッダー: 番号バッジ（01〜20）+ タイトル
   - 箇条書きポイント（2〜3項目）
   - ソース行: 公開時刻・サイト名・元記事リンク

### index.html（ポータル）
4カテゴリ（AI・テクノロジー・政治・金融）へのリンクカードを表示するトップページ。

---

## 自動化（GitHub Actions）

**ファイル**: `.github/workflows/update_news.yml`

| 項目 | 内容 |
|---|---|
| トリガー | push to main / スケジュール（4時間ごと）/ 手動 |
| スケジュール | `0 */4 * * *`（UTC: 0,4,8,12,16,20時） |
| 実行環境 | Ubuntu latest, Python 3.11 |
| ステップ | checkout → Python設定 → 依存インストール → スクリプト実行 → 変更があれば自動コミット＆プッシュ |
| コミット対象 | `ai.html technology.html politics.html financial.html`（**カテゴリを追加したら、ここにも HTML を追加する**） |
| シークレット | `GEMINI_API_KEY`（GitHub Secrets で管理） |

---

## 依存ライブラリ

| ライブラリ | 用途 |
|---|---|
| feedparser | RSS/Atomフィードのパース |
| google-genai | Gemini API クライアント |
| anthropic | Claude API（現在未使用）|
| python-dotenv | .env からの環境変数読み込み |
| Flask | Webフレームワーク（ローカルテスト用と思われる）|

---

## 環境変数

| 変数名 | 用途 |
|---|---|
| `GEMINI_API_KEY` | Google Gemini API キー |

`.env` ファイルに記載。`.gitignore` 対象。GitHub Actions では Secrets から注入。

---

## デプロイ

- **ホスティング**: GitHub Pages
- **ドメイン**: CNAME ファイルによるカスタムドメイン設定
- **手動デプロイ**: `deploy.sh`（`git add . && git commit && git pull --rebase && git push`）

---

## 開発経緯（履歴）

| 時期 | 内容 |
|---|---|
| 2026-02-25 | 初期構築（Anthropic Claude API 使用）|
| 2026-02-25〜03-09 | AIカテゴリのみ処理 |
| 2026-03-10 | 政治カテゴリを追加 |
| 2026-03-26 | 金融カテゴリを追加（3カテゴリ体制）|
| 2026-05-10 | 最後に成功した3カテゴリ更新 |
| 2026-05-14〜16 | Gemini API 503 エラーが続き更新失敗中 |
| 2026-12-07 | tebuntu `~/projects/33_AI_news` に移行、tepi5 の cron を停止。テクノロジーカテゴリを追加（4カテゴリ体制）。Gemini の再試行・JSON 出力指定・カテゴリごとの失敗の切り分けを追加 |

---

## 既知の問題・課題

| 問題 | 詳細 |
|---|---|
| Gemini API 503 エラー | 高負荷時に断続的に発生。2026-12 時点で Actions の約 4 分の 1 が失敗していたため、2026-12-07 に再試行とカテゴリごとの切り分けを追加 |
| API切り替えの経緯 | 当初 Anthropic Claude を使用していたがクレジット不足でGeminiへ移行 |
| anthropic ライブラリ残存 | requirements.txt に残っているが現在未使用 |
