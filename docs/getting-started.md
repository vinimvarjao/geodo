# Getting started

Geodo runs as an Android app and as a web app (PWA) on desktop and iOS. Everything works offline once installed; syncing between devices is optional.

## Install on Android

1. On your phone, open the [latest release](https://github.com/vinimvarjao/geodo/releases/latest) and download the signed `.apk` file.
2. Allow installs from that source. Android asks the first time: open **Settings -> Apps -> Special app access -> Install unknown apps** (the exact path varies by manufacturer), choose the browser or file manager you used for the download and turn on **Allow from this source**.
3. Open the downloaded file and tap **Install**.
4. Open Geodo. To update, download the newer APK and install it over the old one: your books and notes are kept, because every release is signed with the same key.

## Install the web app

Open <https://geodo-app.forjacorp.com>.

- **Desktop (Chrome, Edge):** click the install icon in the address bar, or open the browser menu and choose **Install Geodo**.
- **iPhone and iPad (Safari):** tap **Share**, then **Add to Home Screen**.
- **Anything else:** just keep using it in a browser tab.

Reminders are an Android feature; in the browser you can only adjust their preferences.

## Your first loop

1. **Read.** In **Library**, tap **+** (Add books) and pick EPUB, MOBI, AZW3, PDF or CBZ files. Open one, select text to highlight it or add a note.
2. **Crystallize.** Tap the center **Crystallize** button, choose what you read and write or speak what you remember (or explain it as if to a 12-year-old).
3. **Polish with your own AI.** Use the [connector](mcp.md) in Claude, or tap **Crystallize with Claude** (ChatGPT is in the **⋯** menu), copy the prompt and paste the reply back with **Paste reply**. The crystal and its flashcards appear in the app.
4. **Review.** Cards show up in **Review** when they are due (FSRS spaced repetition).

## Sync across devices (optional)

In **Profile -> Account and sync**, enter your server address and create an account or sign in. Books, reading positions, highlights, reflections and cards then follow you across devices. To run your own server, see [self-hosting](self-hosting.md).
