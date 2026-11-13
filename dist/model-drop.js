/* Keep dropped files on the native input so picker and drop use the same loader. */
(() => {
  const panel = document.getElementById('modelSetup');
  const input = document.getElementById('modelFiles');
  const status = document.getElementById('modelDropStatus');
  let depth = 0;
  let selection = 0;
  const supported = file => /\.(json|bin|onnx|zip)$/i.test(file.name);
  const blocked = () => input.disabled || !!globalThis.libraryOperation;
  const isFiles = event => Array.from(event.dataTransfer?.types || []).includes('Files');
  const reset = () => { depth = 0; panel.classList.remove('drag-over'); };
  const describe = () => {
    const files = Array.from(input.files || []);
    status.textContent = files.length
      ? `${files.length} file${files.length === 1 ? '' : 's'} selected: ${files.map(file => file.name).join(', ')}. Choose Connect model to load them.`
      : 'Drop files here, or use Browse to select model files.';
  };
  input.addEventListener('change', () => { selection++; describe(); });
  async function collect(entries) {
    const files = [];
    let visited = 0;
    async function walk(entry, prefix = '') {
      if (++visited > 2000) throw new Error('This folder contains too many entries. Drop only the model folder (up to 2,000 entries).');
      if (entry.isFile) {
        const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
        if (supported(file)) {
          Object.defineProperty(file, 'webkitRelativePath', {value: prefix + file.name, configurable: true});
          files.push(file);
        }
      } else if (entry.isDirectory) {
        const reader = entry.createReader();
        while (true) {
          const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
          if (!batch.length) break;
          for (const child of batch) await walk(child, prefix + entry.name + '/');
        }
      }
    }
    for (const entry of entries) await walk(entry);
    return files;
  }
  panel.addEventListener('dragenter', event => {
    if (!isFiles(event)) return;
    event.preventDefault();
    if (!blocked() && ++depth === 1) panel.classList.add('drag-over');
  });
  panel.addEventListener('dragover', event => {
    if (!isFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = blocked() ? 'none' : 'copy';
  });
  panel.addEventListener('dragleave', event => {
    if (isFiles(event) && --depth <= 0) reset();
  });
  panel.addEventListener('drop', async event => {
    if (!isFiles(event)) return;
    event.preventDefault();
    reset();
    if (blocked()) { status.textContent = 'Please wait for the current operation to finish before selecting files.'; return; }
    const ticket = ++selection;
    const items = Array.from(event.dataTransfer.items || []);
    const entries = items.map(item => item.webkitGetAsEntry?.()).filter(Boolean);
    let files = Array.from(event.dataTransfer.files || []);
    let fileList = event.dataTransfer.files;
    if (entries.some(entry => entry.isDirectory)) {
      status.textContent = 'Reading model folder…';
      try {
        files = await collect(entries);
        if (ticket !== selection) return;
        if (blocked()) { status.textContent = 'An operation started while reading the folder. Drop it again when finished.'; return; }
        const transfer = new DataTransfer();
        for (const file of files) transfer.items.add(file);
        fileList = transfer.files;
      } catch (err) {
        if (ticket === selection) status.textContent = 'Could not read the folder. ' + err.message + ' You can also select the files with Browse.';
        return;
      }
    }
    if (!files.length) { status.textContent = 'No files received. Use Browse to select model files.'; return; }
    if (files.some(file => !supported(file))) {
      status.textContent = 'Unsupported file type. Select .json and .bin model files, an .onnx model, or a model backup .zip. Your previous selection is unchanged.';
      return;
    }
    if (files.filter(file => file.name === 'model.json').length > 1 || files.filter(file => /\.onnx$/i.test(file.name)).length > 1 || (files.some(file => /\.onnx$/i.test(file.name)) && files.some(file => file.name === 'model.json'))) {
      status.textContent = 'This selection contains multiple models. Drop one model folder at a time.';
      return;
    }
    try { input.files = fileList; }
    catch { status.textContent = 'This browser could not select the dropped files. Use Browse instead.'; return; }
    source('files');
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  // A missed drop must not navigate away from the app and discard the session.
  for (const type of ['dragover', 'drop']) document.addEventListener(type, event => {
    if (!isFiles(event)) return;
    event.preventDefault();
    if (type === 'drop') reset();
  });
  document.addEventListener('dragend', reset);
})();
