# Crystallize with your own Claude (MCP connector)

Geodo's API exposes a remote MCP server. Your Claude account (Pro or higher) connects to it as a custom connector, reads your pending reflections together with the book context, and saves a crystal: feedback, gaps, misconceptions and flashcards. No API key is involved; the processing runs inside your Claude subscription.

## Add the connector

1. Open claude.ai (web or desktop) and go to **Settings -> Connectors -> Add custom connector**.
2. Name: `Geodo`. URL: `https://geodo-api.forjacorp.com/mcp` (use your own API address if you self-host). Leave the OAuth client fields empty; Claude registers itself.
3. Click **Add**, then **Connect**. A Geodo page opens: sign in with your owner email and password and choose **Allow**.
4. In a conversation, enable the Geodo connector from the tools menu. Connectors added on the web are also available in the mobile app.

## What to say

- "Crystallize my pending notes."
- "Crystallize my last reflection on Thinking, Fast and Slow."
- "Which gaps keep showing up in my recent crystals?"

Claude calls `list_pending_reflections`, then `get_reflection` for each one (full text, highlights and notes from the book, summaries of earlier crystals), and finally `save_crystal`. The flashcards appear on your devices at the next sync. Saving again for the same reflection replaces the crystal and its not-yet-reviewed cards.

## Tools

| Tool | Purpose |
| --- | --- |
| `list_pending_reflections` | Reflections not yet crystallized, with a 200-character preview. |
| `get_reflection` | Full reflection, source context, instructions and the crystal JSON schema. |
| `save_crystal` | Validates and stores the crystal, creates the flashcards. |
| `list_recent_crystals` | Recent summaries and gaps, for context. |

## Server configuration

Set `PUBLIC_URL` to the public address of the API (default `https://geodo-api.forjacorp.com`). It is used as the OAuth issuer and in the metadata documents. Endpoints: `/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server`, `/oauth/register`, `/oauth/authorize`, `/oauth/token`, `/mcp`. Access tokens last 1 hour, refresh tokens 90 days (rotating); the only scope is `geodo:crystals`.

## ChatGPT (experimental)

ChatGPT developer mode can add remote MCP servers (Settings -> Connectors -> Advanced -> Developer mode). Point it at the same `/mcp` URL. This is untested and may not work: its OAuth client behavior differs from Claude's.

## Privacy

Your reflection text is sent to Claude by you, through your own account, when you ask it to crystallize. Tool output marks reflection and book text as untrusted data so it is not treated as instructions.
