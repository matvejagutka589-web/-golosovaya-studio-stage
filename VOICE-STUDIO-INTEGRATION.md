# Original voice app integration

Copy the module into the original voice site's own source tree. This repository does not control that published site. The November 18 source snapshot uses `renderedAudio || mergedTrack(take)` with `{rate, samples: Int16Array}`.

Import `installVoiceStudioBridge` from `./voice-studio-bridge.mjs`. After the editor's draft/default initialization:

```js
const studioBridge=installVoiceStudioBridge({
 setScript:text=>{script.value=text;script.dispatchEvent(new Event('input',{bubbles:true}));},
 note:text=>montageStatus(text)
});
```

In the successful generation/mastering completion path, after the final take is committed:

```js
if(studioBridge.state==='ready' && take)
 await studioBridge.transfer(renderedAudio || mergedTrack(take));
```

Only run after the user initiates generation in this handoff session, never upload a previous saved take during initialization. Keep WAV download and an explicit retry. If the current editor differs, adapt these hooks instead of replacing it. If CSP applies, allow the Studio origin in connect-src. The server validates one-time tickets and origin; do not expose the owner code.

Test: node voice-studio-bridge.test.mjs. A fresh real voice generation on the published original site is still necessary for acceptance.
