/* Local setup guidance and user-reviewed predictions. No remote AI or audio capture. */
(() => {
  const byId = id => document.getElementById(id);
  const key = 'ssd_v2_feedback';
  let current = null, latest = null, enabled = false;
  const guides = {
    tm: 'Paste your Teachable Machine audio model link under Hosted URL. Or drop its exported model.json, metadata.json and weight files together. Connect model first, then Start listening.',
    tfjs: 'Drop the model folder containing model.json and every referenced weight file. Include metadata.json if supplied. Other than supported speech FFT models, the model must accept one mono float32 waveform input. Supply labels, sample rate and input shape in Model settings.',
    onnx: 'Drop one .onnx model, plus metadata.json if available. It must accept a single mono float32 waveform input and include its weights in the file. Set labels, sample rate and input shape to match its training settings.',
    other: 'Files such as .pt, .h5 and .tflite cannot run directly here. Ask the model author for a compatible TensorFlow.js or single-file ONNX classifier export and its audio settings. Renaming the file will not convert it.'
  };
  function advice(message) {
    if (!message) return '';
    if (/permission|denied/i.test(message)) return 'Allow microphone access in your browser’s site settings, check that the intended microphone is selected, then try Start listening again.';
    if (/missing model file/i.test(message)) return 'Drop the complete exported model folder, including all weight shards. Keep its subfolders intact.';
    if (/fetch|cors|http|timed out/i.test(message)) return 'Check that the model link is accessible and permits browser access. If you have the export, try dropping its files locally instead.';
    if (/label|class|score|shape|sample rate|preprocess|configuration|settings|json/i.test(message)) return 'Check Model settings against the model’s export documentation: labels in training order, input shape, sample rate and preprocessing must match. These values cannot be reliably guessed.';
    return 'Check the supported formats in Model settings & compatibility. Keep the original error above when asking the model author for help.';
  }
  function read() {
    const rows = JSON.parse(localStorage.getItem(key) || '[]');
    if (!Array.isArray(rows)) throw Error('Invalid feedback storage');
    return rows.filter(row => row && typeof row.id === 'string' && typeof row.predicted === 'string' && typeof row.actual === 'string' && typeof row.correct === 'boolean').slice(0,500);
  }
  function render() {
    byId('feedbackControls').hidden = !enabled || !current;
    byId('feedbackPrompt').textContent = enabled && current
      ? `Was “${current.predicted}” correct? ${Math.round(current.confidence * 100)}% confidence · ${new Date(current.time).toLocaleTimeString()}. This result stays fixed while you review it.`
      : 'Connect a model and recognize a sound to leave feedback. Demo predictions cannot be reviewed.';
  }
  function advance() { current = latest && latest.id !== current?.id ? latest : null; latest = null; byId('feedbackActual').value = ''; render(); }
  function save(correct) {
    if (!enabled || !current) return;
    const actual = correct ? current.predicted : byId('feedbackActual').value.trim();
    if (!actual) { byId('feedbackStatus').textContent = 'Enter the sound you actually made, or “silence”.'; return; }
    try {
      const rows = read().filter(row => row.id !== current.id);
      rows.unshift({...current, correct, actual: actual.slice(0,120), reviewedAt: Date.now()});
      localStorage.setItem(key, JSON.stringify(rows.slice(0,500)));
      byId('feedbackStatus').textContent = `Feedback saved on this device (${Math.min(rows.length,500)} reviews, newest 500 retained). Download it before clearing browser data. This has not changed the model.`;
      advance();
    } catch { byId('feedbackStatus').textContent = 'Feedback could not be saved. Browser storage may be unavailable, full or damaged. Your review is still here; try again.'; }
  }
  globalThis.SoundCoach = {
    advice,
    explain(message) { byId('setupFix').textContent = advice(message); byId('setupFix').hidden = !message; },
    sync(demo, connected) { enabled = !demo && connected; if (!enabled) { current = null; latest = null; } render(); },
    offer(entry, labels, pkg) {
      if (!enabled) return;
      const review = {id: entry.id, time: entry.time, predicted: entry.name, confidence: entry.confidence, mode: entry.mode,
        model: {format: pkg?.format || 'unknown', labels: [...labels], preprocessing: pkg?.config?.preprocessing || 'unknown'}};
      if (!current) current = review; else latest = review;
      render();
    }
  };
  byId('setupKind').onchange = () => { byId('setupAdvice').textContent = guides[byId('setupKind').value] || guides.other; };
  byId('setupKind').onchange();
  byId('feedbackYes').onclick = () => save(true);
  byId('feedbackNo').onclick = () => save(false);
  byId('feedbackSkip').onclick = advance;
  byId('feedbackExport').onclick = () => {
    try {
      const reviews = read();
      if (!reviews.length) { byId('feedbackStatus').textContent = 'No saved feedback to download yet.'; return; }
      const url = URL.createObjectURL(new Blob([JSON.stringify({version:1, app:'Smart Sound Detector', reviews}, null, 2)], {type:'application/json'}));
      const link = document.createElement('a'); link.href = url; link.download = 'sound-model-feedback.json'; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { byId('feedbackStatus').textContent = 'Could not export feedback. Browser storage may be unavailable or damaged.'; }
  };
  render();
})();
