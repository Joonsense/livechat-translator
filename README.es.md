# Traductor de chat en vivo

[English](README.md) | [한국어](README.ko.md) | [日本語](README.ja.md) | [简体中文](README.zh-CN.md) | Español | [Bahasa Indonesia](README.id.md)

Lee el chat de tu directo en tu idioma y responde en voz alta en el suyo. Los chats de TikTok, YouTube, Twitch y CHZZK llegan traducidos a una sola pantalla, con tres respuestas cortas y cómo se pronuncian.

![Chat de demostración traducido al español con respuestas sugeridas](docs/demo-es.gif)

El chat y los nombres son inventados. Las traducciones son resultados reales de `translategemma:4b` en un Mac.

> **Antes de empezar.** En un directo real solo se ha comprobado el chat de TikTok. YouTube, Twitch, CHZZK y todos los regalos se han probado únicamente con datos simulados. Más detalles en [Lo que falta por comprobar](#lo-que-falta-por-comprobar).

## Pruébalo sin configurar nada

No hace falta cuenta ni modelo, solo Node 22.13 o superior.

```
git clone https://github.com/Joonsense/livechat-translator.git
cd livechat-translator
npm ci
npm run demo
```

Abre http://localhost:4871. La aplicación empieza en coreano: entra en `설정` (la última pestaña) y cambia `내 언어` a español. Las traducciones de la demostración están escritas de antemano.

## Qué hace

- Traduce el chat con un modelo en tu propio ordenador. Sin API de pago ni clave de API.
- Muestra tres respuestas por mensaje, con el significado, el texto original y la pronunciación. Pulsa `1`, `2` o `3` para verla en grande y léela en voz alta. Nunca escribe en el chat.
- Muestra los regalos en grande y guarda una lista.
- Guarda el historial y las estadísticas en un archivo local.
- Traduce a 14 idiomas. La interfaz está en coreano, inglés, japonés, chino, español e indonesio.

| Datos | Regalos |
|---|---|
| ![Estadísticas con datos de demostración](docs/stats.png) | ![Lista de regalos con datos de demostración](docs/gifts.png) |

## Úsalo en un directo

El archivo de inicio está pensado para macOS.

1. Instala [Ollama](https://ollama.com/download) y ejecuta `ollama pull translategemma:4b`. Si también quieres respuestas basadas en tu perfil, ejecuta `ollama pull qwen3:4b`.
2. Haz doble clic en `라이브채팅.command`, o ejecuta `npm start` con Ollama abierto y entra en http://localhost:4871.
3. Instala [Social Stream Ninja](https://socialstream.ninja), una extensión de navegador independiente que lee la ventana del chat. Activa `Send chat messages to API server` en sus ajustes.
4. Abre la ventana del chat, pega el ID de sesión de Social Stream en `Conectar chat` y conecta.

## Adónde van tus datos

- El chat llega a través del servidor de retransmisión de Social Stream Ninja. Las traducciones y respuestas se generan en tu ordenador.
- El historial, tu perfil y los ajustes se guardan en `data/` y `config.local.json`. Git ignora ambos.
- Trata el ID de sesión como una contraseña y no adjuntes `config.local.json` ni `data/` a un issue.

## Lo que falta por comprobar

- El chat real de YouTube, Twitch y CHZZK, y los regalos reales de cualquier plataforma.
- Si un hablante nativo entiende la pronunciación indicada. El árabe, el tailandés y el hindi son los menos fiables.
- Si la velocidad se mantiene en un directo. Fuera de directo, una traducción tardó unos 0,6 segundos de media y una respuesta basada en el perfil, entre 5 y 17. Hubo traducciones incorrectas.
- El chat en filipino, que en un directo real se confundió con otros idiomas.

## Licencia

[AGPL-3.0](LICENSE). Si ofreces una versión modificada como servicio, debes publicar tus cambios. Las fuentes del material están en [THIRD_PARTY.md](THIRD_PARTY.md). Sin relación con las plataformas mencionadas.

Ningún hablante nativo ha revisado este texto. Si algo suena raro, abre un issue.
