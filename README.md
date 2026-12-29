# Live Chat Translator

English | [한국어](README.ko.md) | [日本語](README.ja.md) | [简体中文](README.zh-CN.md) | [Español](README.es.md) | [Bahasa Indonesia](README.id.md)

Read live chat in your language, then answer out loud in theirs. Chat from TikTok, YouTube, Twitch and CHZZK lands on one screen, translated, with three short replies spelled out so you can say them.

![Demo chat being translated into English, with replies shown in Latin letters](docs/demo-en.gif)

The chat and names above are made up. The translations are real output from `translategemma:4b` running on a Mac.

> **Know this first.** Only TikTok chat has been checked on a real stream. YouTube, Twitch, CHZZK and all gifts have only been tested with simulated input. See [What is not verified](#what-is-not-verified).

## Look at it in a minute

No account and no model needed, only Node 22.13 or newer.

```
git clone https://github.com/Joonsense/livechat-translator.git
cd livechat-translator
npm ci
npm run demo
```

Open http://localhost:4871. The app starts in Korean: go to `설정` (the last tab) and change `내 언어` to English. Demo mode uses prewritten translations.

## What it does

- Translates chat with a model on your own computer. There is no paid API and no API key.
- Shows three replies per message, with the meaning, the original script and how to say it. Press `1`, `2` or `3` to blow one up and read it aloud. It never posts to chat.
- Shows gifts large and keeps a list.
- Keeps chat history and stats in a local file.
- Translates into 14 languages. The interface itself comes in Korean, English, Japanese, Chinese, Spanish and Indonesian.

| Stats | Gifts |
|---|---|
| ![Stats screen with demo data](docs/stats.png) | ![Gift list with demo data](docs/gifts.png) |

Three designs:

| Night | World |
|---|---|
| ![Night design](docs/design-2.png) | ![World design, one column per language](docs/design-3.png) |

## Use it on a stream

The launcher is made for macOS.

1. Install [Ollama](https://ollama.com/download) and run `ollama pull translategemma:4b`. For replies based on your own profile, also run `ollama pull qwen3:4b`.
2. Double-click `라이브채팅.command`, or run `npm start` with Ollama running and open http://localhost:4871.
3. Install [Social Stream Ninja](https://socialstream.ninja), a separate browser extension that reads the chat window. Turn on `Send chat messages to API server` in its settings.
4. Open your chat window, paste the Social Stream session ID into `Connect chat` and connect.

| Key | Action |
|---|---|
| `1` `2` `3` | Pick a reply |
| `↑` `↓` | Move between messages |
| `E` | Switch between their language and easy English |
| `M` | Switch between ready replies and replies from your profile |
| `Esc` | Back to the newest message |

## Where your data goes

- Chat reaches the app through Social Stream Ninja's relay server. Translation and replies are made on your computer.
- History, your profile and settings stay in `data/` and `config.local.json`. Both are ignored by git.
- Treat the session ID like a password, and never attach `config.local.json` or `data/` to an issue.

## What is not verified

- Real chat from YouTube, Twitch and CHZZK, and real gifts on any platform.
- Whether native speakers understand the spelled-out pronunciation. Arabic, Thai and Hindi are the least reliable.
- Steady speed during a real stream. Off stream, a translation took about 0.6 seconds on average and a profile-based reply took 5 to 17 seconds. Some translations were wrong.
- Filipino chat, which was misdetected on a real stream.
- Reading chat from a screen region, which is macOS only and tested with saved images.

## Development

```
npm test
node tools/record.mjs docs/demo-en.gif en
```

The second command records the demo GIF and needs Chrome and ffmpeg. Code comments are in Korean.

## License

[AGPL-3.0](LICENSE). If you run a modified version as a service, you must publish your changes. Sources for the font, flags and icons are in [THIRD_PARTY.md](THIRD_PARTY.md). Not affiliated with any of the platforms named here.
