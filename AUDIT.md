# Audit and model compatibility update

## Fixed inconsistencies

- Switching from Match to Detect now resets the display, confidence bars, candidates and instructions together.
- Sidebar navigation now updates its selected item; reduced-motion preferences apply to navigation.
- Round-duration controls are disabled in Detect mode. A 60-second option accommodates models with larger audio windows.
- New rounds clear stale confidence bars. Expired prediction streams clear confidence and restart the confirmation hold.
- Detect displays a confirmed class after consecutive confident predictions, rather than showing transient peaks as recognized sounds.
- Models with one playable class must release the target before another match can score.
- Invalid probabilities and output-class mismatches produce errors. Stored history is validated before rendering/exporting.
- The import card uses a full-width file picker on narrow screens instead of squeezing it beside a stretched Connect button.
- Connection information no longer contains a stale microphone-off label while listening; the microphone status lives in the session controls.

## Added model support

- Provider-independent hosted URLs, including localhost; model folder URLs and direct model.json / .onnx URLs.
- Local model imports, optional metadata and JSON configuration overrides.
- TensorFlow.js Layers and Graph waveform classifiers; speech-commands FFT classifiers remain supported.
- Single-file ONNX waveform classifiers executed locally in browser WASM.
- Labels, sample rate, tensor shape, input/output names, normalization and output activation configuration.
- Test inference before microphone permission, validation errors for incompatible exports, and preservation of the previous model on a failed replacement.
- AudioWorklet waveform capture, rolling mono windows, serialized inference, track/context cleanup and cancellation while permission is pending.

## Verification completed

- Browser load and test inference for synthetic TensorFlow.js Layers, TensorFlow.js Graph and ONNX waveform fixtures. These establish runtime compatibility, not trained-model accuracy.
- Browser local-file imports for TensorFlow.js and ONNX.
- Successful load of the original Teachable Machine model, with its five classes.
- Browser demo recognition, mode switching, stopping, light theme and 320-pixel mobile layout without horizontal page overflow.
- Regression checks for scoring, timeouts, duplicate prevention, demo isolation, stale predictions, single-class release, metadata/URL validation, logits conversion, missing weight shards and query propagation.
- Mocked waveform capture/inference checks for stopped tracks, closed AudioContexts and cancellation during a pending microphone permission request.
- JavaScript syntax checks.

Real microphone inference and classification accuracy were not verified in this audit. ONNX emitted a CPU-vendor diagnostic in this environment, but its model loaded and executed successfully.

## Compatibility limits

The app supports the contracts described in README.md. Unsupported operators, custom external feature extractors, multiple inputs, frame-level outputs and incompatible native formats require a compatible export or adapter. It cannot run every trained audio model unchanged.

Implementation follows the official [TensorFlow.js model-loading documentation](https://www.tensorflow.org/js/guide/save_load) and [ONNX Runtime Web preprocessing and inference guidance](https://onnxruntime.ai/docs/tutorials/web/build-web-app.html).
