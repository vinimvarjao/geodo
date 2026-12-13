# Frequently asked questions

## What is Geodo?

Geodo is a free, open-source reading companion for Android and the web. You read books, news and videos, then crystallize what you learned by writing or speaking it, and a daily habit with Bolota the armadillo keeps you coming back.

## Is Geodo free?

Yes. There are no ads, no paid tier and no subscription. The code is licensed under GPL-3.0-or-later. You pay only for the AI assistant you already use, if you use one.

## Which book formats does it read?

EPUB, MOBI, AZW3, PDF and CBZ. You can highlight, add notes, switch between light, dark and sepia themes, use hyphenation, and pinch or double-tap to zoom PDFs.

## How does the AI part work without an API key?

Geodo never calls a model for you. After you write or speak what you remember, your own assistant turns it into a crystal (summary, feedback, misconceptions, gaps, connections, questions and flashcards). You can connect Claude with a [custom MCP connector](mcp.md) (OAuth, no key) or copy a ready-made prompt to Claude or ChatGPT and paste the reply back. It uses your own subscription.

## Does it work offline?

Yes. Geodo is offline-first: reading, highlighting, writing crystallizations and reviewing cards work without a connection, and everything syncs when you are back online.

## How does sync work?

Like Kindle: books, reading positions, highlights, reflections and cards sync across your devices through your own server. You sign in under Profile, Account and sync. Sync is optional.

## Can I self-host it?

Yes. A Docker Compose file starts the database, API, web app and site. See the [self-hosting guide](self-hosting.md), which also covers Coolify.

## How does the anti-bubble feed work?

You add RSS/Atom news portals and YouTube channels. The server ranks items by mixing your affinity with guaranteed serendipity, offers an "other lens" (the same story from a source with a different editorial lean, clearly labeled) and random picks. Source-lean estimates are editable, and a bubble index shows how narrow your reading diet is, with a "take me out of the bubble" button.

## How do streaks work?

A full day is 10 minutes of reading plus a 40-word crystallization; a minimum day (3 minutes and one crystallization) still counts. Freezes, a weekly rest day, pauses and a 48-hour repair protect your streak. See the [rules](gamification.md).

## Is there an iOS app?

There is no App Store app. On iPhone and iPad, open the web app in Safari and use **Add to Home Screen** to install it as a PWA. Android has a signed APK.

## What about my privacy?

No ads and no tracking. Your data lives on your device and on the server you choose. See the [privacy page](privacy.md).

## What license is it under?

GPL-3.0-or-later. The Geodo name and the Bolota artwork are not covered by the code license, so forks must use another name and mascot.
