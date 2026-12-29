# ライブチャット翻訳ツール

[English](README.md) | [한국어](README.ko.md) | 日本語 | [简体中文](README.zh-CN.md) | [Español](README.es.md) | [Bahasa Indonesia](README.id.md)

配信のチャットを自分の言語で読み、相手の言語で声に出して返事ができます。TikTok、YouTube、Twitch、CHZZK のチャットを 1 つの画面にまとめて翻訳し、短い返事を 3 つ、読み方つきで表示します。

![デモチャットを日本語に翻訳し、返事の候補を表示する画面](docs/demo-ja.gif)

画面のチャットと名前は架空のものです。翻訳は Mac 上で動く `translategemma:4b` の実際の出力です。

> **先に知っておいてください。** 実際の配信で確認できているのは TikTok のチャットだけです。YouTube、Twitch、CHZZK と、すべてのギフトは模擬データでのみテストしています。詳しくは[未確認のこと](#未確認のこと)をご覧ください。

## まず画面だけ見る

アカウントも翻訳モデルも不要です。Node 22.13 以上だけ用意してください。

```
git clone https://github.com/Joonsense/livechat-translator.git
cd livechat-translator
npm ci
npm run demo
```

http://localhost:4871 を開きます。最初は韓国語で表示されるので、`설정`(最後のタブ)の `내 언어` を日本語に変えてください。デモの翻訳はあらかじめ用意したものです。

## できること

- 自分のパソコン上のモデルでチャットを翻訳します。有料 API も API キーも使いません。
- メッセージごとに返事を 3 つ、意味、原文、読み方つきで表示します。`1` `2` `3` で大きく表示し、声に出して読みます。チャットへの自動投稿はしません。
- ギフトを大きく表示し、一覧に残します。
- チャット履歴と統計を手元のファイルに保存します。
- 14 言語に翻訳できます。画面の表示は韓国語、英語、日本語、中国語、スペイン語、インドネシア語に対応しています。

| 統計 | ギフト |
|---|---|
| ![デモデータの統計画面](docs/stats.png) | ![デモデータのギフト一覧](docs/gifts.png) |

## 配信で使う

起動用ファイルは macOS 向けです。

1. [Ollama](https://ollama.com/download) を入れ、`ollama pull translategemma:4b` を実行します。自分のプロフィールに合わせた返事も使うなら `ollama pull qwen3:4b` も実行します。
2. `라이브채팅.command` をダブルクリックします。または Ollama を起動した状態で `npm start` を実行し、http://localhost:4871 を開きます。
3. チャット画面を読み取る別のブラウザ拡張 [Social Stream Ninja](https://socialstream.ninja) を入れ、設定で `Send chat messages to API server` をオンにします。
4. 配信のチャット画面を開き、Social Stream のセッション ID を `チャット接続` に貼り付けて接続します。

## データの扱い

- チャットは Social Stream Ninja の中継サーバーを通って届きます。翻訳と返事の作成は手元のパソコンで行います。
- 履歴、プロフィール、設定は `data/` と `config.local.json` に保存され、git の対象外です。
- セッション ID はパスワードと同じように扱い、`config.local.json` や `data/` を Issue に添付しないでください。

## 未確認のこと

- YouTube、Twitch、CHZZK の実際のチャットと、すべてのプラットフォームの実際のギフト。
- 表示した読み方がネイティブに通じるか。アラビア語、タイ語、ヒンディー語は特に不正確なことがあります。
- 配信中も速度が安定するか。配信外のテストでは翻訳は平均約 0.6 秒、プロフィールに合わせた返事は 5〜17 秒でした。誤訳もありました。
- フィリピン語のチャット。実際の配信で別の言語と誤判定されました。

## ライセンス

[AGPL-3.0](LICENSE)。改変版をサービスとして提供する場合は、変更したコードの公開が必要です。素材の出典は [THIRD_PARTY.md](THIRD_PARTY.md) にあります。各プラットフォームとは提携していません。

この文書はネイティブの確認を受けていません。おかしな表現があれば Issue で教えてください。
