# Roughbook with Haru

A voice-first Hinglish maths POC for Class 5–6. The starter screen opens with Doraemon. Choose Haru in **Apna buddy chuno** for her activities.

## Run locally

Use Node.js 22 or newer. Open a terminal in the extracted folder that contains this README and run:

```sh
npm run dev
```

Open **http://localhost:5173** in Chrome. The project has no npm dependencies to install. To use a different port, run `npm run dev -- --port 5174`. Stop the server with Ctrl+C.

## Try Haru

- **Mithai ka dabba · Play with Haru** opens a voiced puzzle without API keys. Start the scene, interrupt her with **Ruko**, ask for a hint, and pick how many laddoos are in the box. The optional microphone detects speech to pause the scene. Number buttons submit the guess. Back to buddies closes the scene and releases its microphone.
- **Type a question or try a challenge → Play a buddy challenge** opens two rounds on the whiteboard. Use the two-dabba round to see whether the student can transfer the idea to equal groups.
- **Call Haru** starts a free-form tutoring call. In **Connect keys**, use your Mistral Studio key with access to the DeepSeek model shown in the connection check. Add your ElevenLabs API key for streaming transcription and narration. Other supported connections are available in the same dialog. Allow microphone access on localhost. Try “Mujhe x samajh nahi aaya” and interrupt with “Ruko, pehle dabba dikhao.” Typed input is available under **Type instead**.
- The no-key puzzle includes its own recorded Hindi lines. The live call uses the configured provider voice and can sound different. To audition or override it, use **Tutor settings** while Haru is selected. API keys entered in the UI last for the tab session.

## Where to edit

| File | What it controls |
| --- | --- |
| `web/cast.js` | Haru’s live persona, greeting, voice and room |
| `web/challenges.js` | Two-turn whiteboard puzzles and answer-specific feedback |
| `web/haru-room/app.js`, `audio/` under that folder | Interactive laddoo scene, script, recorded speech and interrupt handling |
| `web/haru-call.js`, `web/haru-room/actor.js` | Live-call audio level, posture and turn transitions |
| `web/haru-room/rig.js`, `software.js` | Live2D animation and Canvas fallback |
| `server/call.js`, `server/quality.js` | Spoken maths and structured lesson generation |

Run `npm test` for automated tests and `npm run build` to regenerate the deployable Worker. Provider tests use fixtures. The local demo runs without hosted infrastructure. The optional Excalidraw renderer and paid live providers use the network. The laddoo scene bundles its own model, art, runtime and audio.

## Asset credits

Haru and the authored motions are the Live2D sample character, © Live2D Inc. The [Haru sample listing](https://www.live2d.com/en/learn/sample/haru/) and the [Live2D material terms](https://www.live2d.com/eula/live2d-sample-data-terms_en.html) cover the sample assets. Cubism Core carries its original licence notice in `web/haru-room/lib/core.min.js`. PixiJS, pixi-live2d-display and the Hindi Priyamvada audio credits are in `web/haru-room/credits/`. This package is for working through the private prototype. Review each asset’s terms before public or commercial reuse.
