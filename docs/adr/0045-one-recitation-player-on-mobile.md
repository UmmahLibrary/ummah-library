# 0045 — One recitation player on mobile, and a patch to expo-audio

- **Status:** Accepted
- **Date:** 2026-12-26

## Context

Each mobile reader screen owned its own audio player. A recitation that carried
on in the background could not be seen or reached from elsewhere in the app, a
second reader could start a second recitation over it, and only the latest one
had notification controls.

`expo-audio` 1.1.1 also leaves gaps on Android: a recitation paused by another
app is resumed when that app lets go even if the listener has since paused it;
JavaScript is not told when play or pause is pressed outside the app; the
notification has no close action and can only open the app's front page; and
unplugging headphones does not pause.

## Decision

- **One player, above navigation.** `PlayerProvider` owns the only recitation
  player. Reader screens read the part of it that is theirs. Leaving a reader no
  longer stops the recitation; a mini player above the tab bar pauses, closes or
  returns to it. This stays in `apps/mobile`: it is platform wiring, not domain
  logic.
- **Patch, not fork.** `patches/expo-audio@1.1.1.patch` changes the Android code
  only: play-intent changes are reported to JavaScript, a listener's pause wins
  over a later audio-focus gain, headphone removal pauses, and the notification
  gains a close action, a deep link and a 10-minute limit on staying paused.
- **A recitation takes the audio over.** It asks for full (not transient) audio
  focus, so other players do not come back over it, and keeps that focus while
  loading the next āyah, so an interruption arriving there is not missed. A
  single tapped word only ducks other audio.
- **Build expo-audio from source** (`expo.autolinking.android.buildFromSource`
  in the mobile `package.json`), because the package ships a prebuilt library
  that a patch cannot reach.

## Consequences

- An `expo-audio` upgrade means re-checking the patch; pnpm fails the install if
  it no longer applies. Drop each part the library comes to cover itself.
- The media service stays in the foreground while paused, for at most ten
  minutes.
- On Android 14, swiping the media card away hides it without telling the app.
  Closing for certain is the close button, the mini player or the time limit.
- iOS is unpatched: the app behaves there as the library does.
