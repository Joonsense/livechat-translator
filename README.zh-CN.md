# 直播聊天翻译器

[English](README.md) | [한국어](README.ko.md) | [日本語](README.ja.md) | 简体中文 | [Español](README.es.md) | [Bahasa Indonesia](README.id.md)

用自己的语言看直播聊天，再用对方的语言开口回应。把 TikTok、YouTube、Twitch 和 CHZZK 的聊天集中到一个画面并翻译，每条消息给出三句简短回复，并标出读法。

![把演示聊天翻译成中文并显示回复的画面](docs/demo-zh.gif)

画面中的聊天和名字都是虚构的。翻译是在 Mac 上运行的 `translategemma:4b` 的真实输出。

> **请先了解。** 在真实直播中验证过的只有 TikTok 聊天。YouTube、Twitch、CHZZK 以及所有礼物都只用模拟数据测试过。详见[尚未验证的部分](#尚未验证的部分)。

## 先看看效果

不需要账号，也不需要翻译模型，只要 Node 22.13 或更高版本。

```
git clone https://github.com/Joonsense/livechat-translator.git
cd livechat-translator
npm ci
npm run demo
```

打开 http://localhost:4871 。界面一开始是韩语，请到 `설정`（最后一个标签）把 `내 언어` 改成中文。演示模式的翻译是预先写好的。

## 功能

- 用你自己电脑上的模型翻译聊天，没有付费 API，也不需要 API 密钥。
- 每条消息显示三句回复，附意思、原文和读法。按 `1` `2` `3` 放大后自己读出来。不会自动往聊天里发消息。
- 放大显示礼物，并保留列表。
- 聊天记录和统计保存在本地文件中。
- 可翻译成 14 种语言。界面支持韩语、英语、日语、简体中文、西班牙语和印尼语。

| 统计 | 礼物 |
|---|---|
| ![演示数据的统计画面](docs/stats.png) | ![演示数据的礼物列表](docs/gifts.png) |

## 在直播中使用

启动文件是为 macOS 准备的。

1. 安装 [Ollama](https://ollama.com/download)，运行 `ollama pull translategemma:4b`。如果还想要根据个人资料生成的回复，再运行 `ollama pull qwen3:4b`。
2. 双击 `라이브채팅.command`。或者在 Ollama 运行时执行 `npm start`，然后打开 http://localhost:4871 。
3. 安装 [Social Stream Ninja](https://socialstream.ninja)，这是一个读取聊天窗口的独立浏览器扩展。在它的设置中打开 `Send chat messages to API server`。
4. 打开直播的聊天窗口，把 Social Stream 的会话 ID 粘贴到 `连接聊天` 并连接。

## 数据去向

- 聊天通过 Social Stream Ninja 的中转服务器到达本应用。翻译和回复在你的电脑上生成。
- 记录、个人资料和设置保存在 `data/` 和 `config.local.json`，git 会忽略它们。
- 请像对待密码一样对待会话 ID，不要把 `config.local.json` 或 `data/` 附到 Issue 中。

## 尚未验证的部分

- YouTube、Twitch、CHZZK 的真实聊天，以及所有平台的真实礼物。
- 母语者能否听懂标出的读法。阿拉伯语、泰语和印地语最不可靠。
- 真实直播中速度是否稳定。在非直播测试中，翻译平均约 0.6 秒，根据个人资料生成的回复需要 5 到 17 秒，也出现过错误翻译。
- 菲律宾语聊天，在真实直播中曾被识别成其他语言。

## 许可证

[AGPL-3.0](LICENSE)。如果把修改后的版本作为服务提供，必须公开你的改动。素材来源见 [THIRD_PARTY.md](THIRD_PARTY.md)。本项目与上述平台没有关联。

本文档尚未经母语者审阅，如有不通顺之处，欢迎提交 Issue。
