# Smart Sound Detector

A refreshed, browser-based general sound detector with Detect Sound, Match Sound, stable recognition, timed rounds, confidence meters, local history, CSV export, and light/dark themes. See `AUDIT-2026-10-13.md` for the latest audit, fixes and verification limits.

**[Try the live demo](https://smartsounddetector.netlify.app/)**. Select **Try a demo**, then **Start listening** to see simulated recognition without a microphone or model.

![Smart Sound Detector home page showing the demo and custom model options](docs/sound-studio.jpg)

## Run locally

With Node.js 22 or later, run `npm start` and open http://127.0.0.1:8086/. Run `npm test` for the regression checks. No dependency installation is required.

Alternatively, serve `dist/` through localhost; microphone access requires localhost or HTTPS. For example, with Python installed: `python -m http.server 8080 --directory dist`, then visit http://localhost:8080.

Demo sessions never request microphone access or write practice history or personal bests.

## Session History dashboard

Open **Session history** in the sidebar, or use the mobile page navigation. `history.html` is a separate page with saved-result totals, unique sounds, average confidence, all-time personal best, seven-day activity, sound frequency and a results table. Search, mode and period filters apply to dashboard totals and CSV exports. Clearing history has an Undo action while the page stays open; personal best is preserved. The dashboard reads up to 200 recent results saved by the studio and never generates demo history. It loads without the audio inference libraries.

## Help and recognition feedback

Open **Help** from any page for step-by-step guidance on importing a model and troubleshooting microphone access. The guide also offers an optional example model ZIP trained on generated sounds. Compatible models can recognize different sounds according to their own labels.

After a real detection, **Help improve recognition** lets you confirm or correct the result and download your reviews as JSON. Reviews stay in this browser until you export them. The app saves no audio with the reviews and does not use them to retrain the model.

## Model Library and backups

Model Library has its own page, `library.html`, accessible from desktop and mobile navigation. **Use model** opens the sound studio and loads the selected model. Connected models appear in the Library automatically. The app retains up to 20 recent entries, with temporary file caching for navigation; larger older caches may be removed. **Save on this device** keeps the actual files and configuration out of recent-model cleanup. Saved models can be reopened without their original URL. If an unsaved cache is unavailable, reimport its files or reconnect its hosted URL.

Edit a model's name directly in its library row. **Download backup** exports model topology/ONNX bytes, weights, labels and settings in a standard ZIP. Import that ZIP alone through **Local files** to restore it. Backups use their embedded settings so old form settings cannot change the restored model. Saved model data does not include microphone recordings; source URLs are not included in backups.

Browser storage can be cleared or evicted, and saving can fail when storage is full. The app requests persistent storage when saving, but availability depends on the browser. Download a backup for independent safekeeping. Runtime libraries still load from their CDNs; storing a model does not make the entire app offline-ready. The library is specific to this browser profile and app origin (including its port).

## Models from other training tools

Connect a hosted **model.json** / **.onnx** URL, a model directory URL, or choose **Local files**. Hosted files must allow browser CORS access. Model loading and test inference do not activate the microphone; **Start listening** does.

| Format | Supported audio input |
| --- | --- |
| TensorFlow.js Layers | speech-commands-compatible normalized FFT spectrogram, with class labels in metadata.json |
| TensorFlow.js Layers or Graph | Single mono float32 waveform, with preprocessing built into the model |
| ONNX with browser WASM-compatible operators | Single mono float32 waveform, with preprocessing built into the model |

Teachable Machine audio exports still work. For TFJS file imports, select model.json, all referenced weight shards and optionally metadata.json. For ONNX, select the single-file .onnx model and optionally metadata.json. ONNX external weight files are not supported.

Expand **Model settings & compatibility** to supply JSON matching the model's actual training/export contract. Settings override metadata.json. See `dist/waveform-config.example.json`. Replace the example labels with the model's exact class order. Waveform models need `preprocessing: "waveform"`, `sampleRate`, `inputShape`, and `labels`. Supported input shapes contain one mono window, such as `[16000]`, `[1,16000]` or `[1,16000,1]`. The browser captures at the configured sample rate; unsupported capture rates produce an error rather than feeding incorrect audio.

Optional settings include `inputName`, `outputName` (defaults to the first output), `scale`, `offset`, and `outputActivation`: `probabilities`, `softmax` for mutually exclusive class logits, or `sigmoid` for independent logits. Samples are transformed as `sample * scale + offset`. Output must contain one finite score per label; frame-level scores need pooling built into the model. A test inference checks shapes, labels and activation before microphone access.

Training platforms are unrestricted, but model execution contracts differ. .h5, .pt/.pth, .tflite and SavedModel must first be converted to a supported TensorFlow.js or single-file ONNX export. Custom MFCC/mel features, multiple inputs, generation and non-classification outputs need an adapter. This app does not promise that every audio model can run unchanged. Accuracy depends on training examples, preprocessing and microphone conditions.

The app downloads TensorFlow.js, speech-commands, ONNX Runtime/WASM, hosted model files and optional Google Fonts. Microphone audio and locally imported files stay in the browser. History, theme and personal best are stored locally. Reconnecting fetches metadata and shards with scoped cache-busting, without replacing global fetch or XMLHttpRequest.

Waveform capture uses AudioWorklet, a rolling mono audio window and serialized inference. Recognition requires consecutive confident predictions spanning at least 600 ms; stale gaps reset the hold. Larger model windows affect latency. A single playable class must release before another match can score; a background/noise class helps distinguish silence. The graph visualizes recognition activity, not the microphone waveform. Demo sessions never save history or personal bests.

The original Downloads project was left intact. This version uses plain HTML, CSS and JavaScript and needs no Gemini API key or build step.
