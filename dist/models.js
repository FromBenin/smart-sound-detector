'use strict';
// Provider-independent model loading. Metadata is data only; never executable code.
const AudioModels = (() => {
  function labelsFrom(meta) {
    const labels = meta.labels ?? meta.wordLabels;
    if (!Array.isArray(labels) || !labels.length || labels.length > 10000 ||
        !labels.every(x => typeof x === 'string' && x.trim()) || new Set(labels).size !== labels.length) {
      throw new Error('Provide unique, nonempty labels in metadata.json or the model settings. Their order must match the output classes.');
    }
    return labels;
  }
  function safeUrl(raw) {
    let url;
    try { url = new URL(raw.trim()); } catch { throw new Error('Enter a complete HTTPS model URL or a localhost URL.'); }
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) throw new Error('Models must use HTTPS, or HTTP on localhost.');
    if (url.username || url.password) throw new Error('Model URLs cannot contain login credentials.');
    url.hash = '';
    return url;
  }
  function configuration(meta, format) {
    const labels = labelsFrom(meta);
    const preprocessing = meta.preprocessing ?? (format === 'onnx' ? 'waveform' : 'speech-fft');
    if (!['speech-fft', 'waveform'].includes(preprocessing)) throw new Error('This model needs a custom audio adapter. Supported inputs are speech-commands FFT or mono float32 waveform; MFCC and mel-spectrogram inputs need conversion or preprocessing built into the model.');
    if (format === 'onnx' && preprocessing !== 'waveform') throw new Error('ONNX models must accept mono waveform audio with preprocessing built into the model.');
    if (preprocessing === 'speech-fft') return {labels, preprocessing};
    const {sampleRate, inputShape} = meta;
    if (!Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 96000) throw new Error('Waveform models need a sampleRate between 8000 and 96000 in model settings.');
    if (!Array.isArray(inputShape) || !inputShape.length || inputShape.length > 4 || !inputShape.every(x => Number.isInteger(x) && x > 0)) throw new Error('Waveform models need a fixed inputShape, for example [1, 16000].');
    const samples = inputShape.reduce((a,b) => a*b, 1);
    if (samples < 128 || samples > sampleRate*30 || inputShape.filter(x=>x>1).length !== 1) throw new Error('Use one mono audio window per inference, for example [16000], [1, 16000] or [1, 16000, 1] (maximum 30 seconds).');
    const activation = meta.outputActivation ?? 'probabilities';
    if (!['probabilities','softmax','sigmoid'].includes(activation)) throw new Error('outputActivation must be probabilities, softmax or sigmoid.');
    const scale = meta.scale ?? 1, offset = meta.offset ?? 0;
    if (!Number.isFinite(scale) || !Number.isFinite(offset)) throw new Error('Audio scale and offset must be finite numbers.');
    for (const key of ['inputName','outputName']) if (meta[key] !== undefined && (typeof meta[key] !== 'string' || !meta[key])) throw new Error(key+' must be a nonempty tensor name.');
    return {labels, preprocessing, sampleRate, inputShape, samples, activation, scale, offset, inputName:meta.inputName, outputName:meta.outputName};
  }
  function scoresFrom(values, config) {
    const scores = Array.from(values, Number);
    if (scores.length !== config.labels.length || scores.some(x => !Number.isFinite(x))) throw new Error('Model output must contain one finite score per label. Check the output tensor and label order.');
    if (config.activation === 'softmax') {
      const max = Math.max(...scores), exp = scores.map(x=>Math.exp(x-max)), sum = exp.reduce((a,b)=>a+b,0);
      return exp.map(x=>x/sum);
    }
    if (config.activation === 'sigmoid') return scores.map(x=>x>=0?1/(1+Math.exp(-x)):Math.exp(x)/(1+Math.exp(x)));
    if (scores.some(x=>x<0 || x>1)) throw new Error('Model returns logits or non-probability values. Set outputActivation to softmax or sigmoid as appropriate for its training.');
    return scores;
  }
  async function readPackage({url, files, settings, signal}) {
    if(files?.length===1&&/\.zip$/i.test(files[0].name)){files=await ModelLibrary.unpack(files[0]);settings='';}
    let custom;
    try { custom = settings.trim() ? JSON.parse(settings) : {}; } catch { throw new Error('Model settings must be valid JSON.'); }
    if (!custom || typeof custom !== 'object' || Array.isArray(custom)) throw new Error('Model settings must be a JSON object.');
    if (files && !files.length) throw new Error('Select model files before connecting.');
    const local = files?.length ? Array.from(files) : null;
    let entry, base, filename, format;
    const token = Date.now();
    if (local) {
      const entries = local.filter(f => /\.(onnx|json)$/i.test(f.name) && !/^(metadata|labels|config)\.json$/i.test(f.name));
      entry = local.find(f=>f.name === 'model.json') ?? (entries.length === 1 ? entries[0] : null);
      if (!entry) throw new Error('Select one model.json or one .onnx file, plus metadata.json and any weight shards.');
      filename = entry.name;
    } else {
      entry = safeUrl(url);
      if (!/\.(json|onnx)$/i.test(entry.pathname)) entry.pathname = entry.pathname.replace(/\/?$/, '/')+'model.json';
      base = new URL('.', entry); base.search = entry.search;
      filename = entry.pathname.split('/').pop();
    }
    format = /\.onnx$/i.test(filename) ? 'onnx' : 'tfjs';
    async function read(path, json=false, optional=false) {
      if (signal.aborted) throw new DOMException('Aborted','AbortError');
      if (local) {
        const folder = entry.webkitRelativePath?.slice(0, -entry.name.length) || '';
        const relative = new URL(path, 'https://model.local/' + folder).pathname.slice(1);
        const exact = local.find(f=>(f.webkitRelativePath || f.name) === decodeURIComponent(relative));
        const matches = local.filter(f=>f.name === path.split('/').pop());
        const f = exact ?? (matches.length === 1 ? matches[0] : null);
        if (!f) { if(optional) return {}; throw new Error('Missing model file: '+path); }
        if (f.size > 256*1024*1024) throw new Error('Model files must be smaller than 256 MB each.');
        const value=json ? JSON.parse(await f.text()) : await f.arrayBuffer();
        if(signal.aborted)throw new DOMException('Aborted','AbortError');
        return value;
      }
      const target = path === filename ? new URL(entry) : new URL(path, base);
      safeUrl(target.href);
      // Keep query tokens on relative shard and metadata URLs.
      if (path !== filename && target.origin === entry.origin && !/^https?:/i.test(path)) for (const [k,v] of entry.searchParams) if (!target.searchParams.has(k)) target.searchParams.set(k,v);
      target.searchParams.set('_ssd',token);
      let response;
      try { response = await fetch(target,{cache:'no-store',signal}); } catch(e) { if(e.name==='AbortError')throw e; throw new Error('Could not fetch '+path+'. Check the URL, network access and the host’s CORS settings. You can also import local model files.'); }
      if (optional && response.status===404) return {};
      if (!response.ok) throw new Error('Could not load '+path+' (HTTP '+response.status+').');
      const size=Number(response.headers.get('content-length'));
      if(size>256*1024*1024)throw new Error('Model files must be smaller than 256 MB each.');
      const value=json ? await response.json() : await response.arrayBuffer();
      if(!json&&value.byteLength>256*1024*1024)throw new Error('Model files must be smaller than 256 MB each.');
      if(signal.aborted)throw new DOMException('Aborted','AbortError');
      return value;
    }
    // Complete explicit settings do not require a companion metadata request.
    let explicitConfig = null;
    if (custom.preprocessing) { try { explicitConfig = configuration(custom, format); } catch {} }
    const metadata = explicitConfig ? custom : {...await read('metadata.json', true, true), ...custom};
    const config = configuration(metadata, format);
    if (format === 'onnx') return {format, config, bytes:await read(filename)};
    const model = await read(filename,true);
    if (!model || typeof model !== 'object' || !model.modelTopology || !Array.isArray(model.weightsManifest)) throw new Error('Expected a TensorFlow.js model.json with modelTopology and weightsManifest. Convert .h5, SavedModel, .pt and .tflite models to a supported browser format first.');
    if(config.preprocessing==='speech-fft' && model.format==='graph-model') throw new Error('Speech FFT requires a speech-commands-compatible Layers model. Use waveform settings for a graph model with audio preprocessing built in.');
    const specs=[], buffers=[];
    let totalBytes=0;
    for (const group of model.weightsManifest) {
      if(!Array.isArray(group.weights)||!Array.isArray(group.paths))throw new Error('Invalid model weight manifest.');
      specs.push(...group.weights);
      for(const path of group.paths){const buffer=await read(path);totalBytes+=buffer.byteLength;if(totalBytes>512*1024*1024)throw new Error('Total model weights must be smaller than 512 MB.');buffers.push(buffer);}
    }
    const bytes=new Uint8Array(totalBytes);let offset=0;
    for (const buffer of buffers) {bytes.set(new Uint8Array(buffer),offset);offset+=buffer.byteLength;}
    return {format, config, graph:model.format==='graph-model', artifacts:{...model, weightSpecs:specs, weightData:bytes.buffer}};
  }
  class WaveformRecognizer {
    constructor(config, predict, dispose) {this.config=config;this.predict=predict;this.release=dispose;this.active=false;this.version=0;this.pending=null;this.starting=false;}
    wordLabels(){return this.config.labels;}
    isListening(){return this.active;}
    async listen(callback) {
      if (this.active || this.starting) throw new Error('A microphone request is already active. Finish or dismiss the previous permission request before trying again.');
      this.starting=true;
      const version=++this.version;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
        if(version!==this.version){stream.getTracks().forEach(t=>t.stop());return;}
        this.stream=stream;
        stream.getTracks().forEach(track=>{track.onended=()=>{if(version===this.version&&this.active){this.cleanup();this.onError?.(new Error('Microphone disconnected or permission was revoked. Start listening again to reconnect.'));}};});
        this.context=new AudioContext({sampleRate:this.config.sampleRate});
        if(this.context.sampleRate!==this.config.sampleRate) throw new Error('Browser cannot capture at this model’s sample rate ('+this.config.sampleRate+' Hz).');
        const workletUrl=URL.createObjectURL(new Blob([`class Capture extends AudioWorkletProcessor { constructor(){super();this.buffer=new Float32Array(2048);this.index=0;} process(inputs){const channels=inputs[0];if(channels?.length){for(let i=0;i<channels[0].length;i++){let sample=0;for(const ch of channels)sample+=ch[i];this.buffer[this.index++]=sample/channels.length;if(this.index===2048){this.port.postMessage(this.buffer);this.buffer=new Float32Array(2048);this.index=0;}}}return true;}} registerProcessor('ssd-capture',Capture);`],{type:'text/javascript'}));
        try {await this.context.audioWorklet.addModule(workletUrl);} finally {URL.revokeObjectURL(workletUrl);}
        if(version!==this.version)return;
        this.source=this.context.createMediaStreamSource(stream);
        this.node=new AudioWorkletNode(this.context,'ssd-capture');
        this.mute=this.context.createGain();this.mute.gain.value=0;
        this.source.connect(this.node);this.node.connect(this.mute);this.mute.connect(this.context.destination);
        const ring=new Float32Array(this.config.samples);let cursor=0,filled=0,last=0;
        this.active=true;
        this.node.port.onmessage=event=>{
          if(!this.active||version!==this.version)return;
          for(const value of event.data){ring[cursor]=value*this.config.scale+this.config.offset;cursor=(cursor+1)%ring.length;filled=Math.min(filled+1,ring.length);}
          const now=performance.now();
          if(filled<ring.length||this.pending||now-last<250)return;
          last=now;
          const input=new Float32Array(ring.length);input.set(ring.subarray(cursor));input.set(ring.subarray(0,cursor),ring.length-cursor);
          this.pending=this.predict(input).then(scores=>{if(this.active&&version===this.version)callback({scores});}).catch(e=>{if(this.active&&version===this.version){this.active=false;this.cleanup();this.onError?.(e);}}).finally(()=>{this.pending=null;});
        };
        await this.context.resume();
      } catch(e) {if(version===this.version)await this.cleanup();throw e;} finally {this.starting=false;}
    }
    async cleanup(){this.active=false;this.stream?.getTracks().forEach(t=>t.stop());this.stream=null;if(this.node)this.node.port.onmessage=null;this.node?.disconnect();this.source?.disconnect();this.mute?.disconnect();const context=this.context;this.context=null;if(context&&context.state!=='closed')await context.close().catch(()=>{});}
    async stopListening(){this.version++;await this.cleanup();await this.pending;}
    async dispose(){await this.stopListening();await this.release();}
  }
  async function create(pkg) {
    const config=pkg.config;
    if(config.preprocessing==='speech-fft'){
      if(!window.tf||!window.speechCommands)throw new Error('TensorFlow audio libraries did not load. Check your internet connection.');
      const recognizer=speechCommands.create('BROWSER_FFT',undefined,pkg.artifacts,{wordLabels:config.labels});
      try{await recognizer.ensureModelLoaded();}catch(e){recognizer.model?.dispose();throw new Error('Model is not compatible with speech-commands FFT: '+e.message);}
      return recognizer;
    }
    let predict, release;
    if(pkg.format==='onnx'){
      if(!window.ort)throw new Error('ONNX Runtime did not load. Check your internet connection.');
      ort.env.wasm.wasmPaths='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.23.2/dist/';
      ort.env.wasm.numThreads=1;
      const session=await ort.InferenceSession.create(pkg.bytes,{executionProviders:['wasm']});
      if(session.inputNames.length!==1){await session.release();throw new Error('This model has multiple inputs and needs a custom adapter. Export a single waveform input.');}
      const input=config.inputName??session.inputNames[0],output=config.outputName??session.outputNames[0];
      if(!session.inputNames.includes(input)||!session.outputNames.includes(output)){await session.release();throw new Error('Configured tensor names do not exist in the ONNX model.');}
      predict=async values=>{const outputs=await session.run({[input]:new ort.Tensor('float32',values,config.inputShape)});const result=outputs[output];try{return scoresFrom(result.data,config);}finally{Object.values(outputs).forEach(t=>t.dispose?.());}};
      release=()=>session.release();
    }else{
      if(!window.tf)throw new Error('TensorFlow.js did not load. Check your internet connection.');
      const model=pkg.graph?await tf.loadGraphModel({load:async()=>pkg.artifacts}):await tf.loadLayersModel(tf.io.fromMemory(pkg.artifacts));
      if(model.inputs.length!==1){model.dispose();throw new Error('This model has multiple inputs and needs a custom adapter. Export a single waveform input.');}
      if(config.inputName&&!model.inputs.some(x=>x.name===config.inputName)){model.dispose();throw new Error('Configured inputName does not exist in the model.');}
      if(config.outputName&&!model.outputs.some(x=>x.name===config.outputName)){model.dispose();throw new Error('Configured outputName does not exist in the model.');}
      predict=async values=>{
        const input=tf.tensor(values,config.inputShape,'float32');let outputs;
        try {
          outputs=pkg.graph?await model.executeAsync(config.inputName?{[config.inputName]:input}:input,config.outputName):model.predict(input);
          const list=Array.isArray(outputs)?outputs:[outputs];
          const selected=pkg.graph?list[0]:list[config.outputName?model.outputs.findIndex(x=>x.name===config.outputName):0];
          return scoresFrom(await selected.data(),config);
        }finally{input.dispose();if(outputs)tf.dispose(outputs);}
      };
      release=()=>model.dispose();
    }
    // Verify labels, tensor shape and activation before asking for microphone access.
    try {await predict(new Float32Array(config.samples));} catch(e){await release();throw new Error('Model compatibility check failed: '+e.message);}
    return new WaveformRecognizer(config,predict,release);
  }
  return {readPackage,create,configuration,scoresFrom,safeUrl};
})();
