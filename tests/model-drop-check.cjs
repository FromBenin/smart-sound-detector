const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
function element() {
  return { listeners: {}, files: [], disabled: false, textContent: '', classList: { add() {}, remove() {} },
    addEventListener(type, fn) { this.listeners[type] = fn; },
    dispatchEvent(event) { this.listeners[event.type]?.(event); } };
}
const panel = element(), input = element(), status = element(), document = element();
document.getElementById = id => ({modelSetup: panel, modelFiles: input, modelDropStatus: status})[id];
let selected = '';
class DataTransfer { constructor() { this.files = []; this.items = {add: file => this.files.push(file)}; } }
const context = {document, Event, DataTransfer, source: value => { selected = value; }};
vm.runInNewContext(fs.readFileSync('dist/model-drop.js', 'utf8'), context);
async function drop(names, items = []) {
  const event = {dataTransfer: {types: ['Files'], files: names.map(name => ({name})), items}, preventDefault() { this.prevented = true; }};
  await panel.listeners.drop(event);
  assert(event.prevented);
}
(async () => {
await drop(['model.json', 'weights.bin']);
assert.equal(selected, 'files'); assert.equal(input.files.length, 2); assert.match(status.textContent, /Connect model/);
const previous = input.files;
await drop(['notes.txt']); assert.equal(input.files, previous); assert.match(status.textContent, /Unsupported/);
await drop([], [{webkitGetAsEntry: () => ({isDirectory: true, createReader() { throw Error('Unreadable folder'); }})}]); assert.equal(input.files, previous); assert.match(status.textContent, /folder/);
input.disabled = true; await drop(['new.onnx']); assert.equal(input.files, previous);
input.disabled = false; context.libraryOperation = true; drop(['new.onnx']); assert.equal(input.files, previous);
context.libraryOperation = false; await drop(['backup.ZIP']); assert.equal(input.files[0].name, 'backup.ZIP');
await drop([]); assert.match(status.textContent, /No files/);
const outside = {dataTransfer: {types: ['Files']}, preventDefault() { this.prevented = true; }};
document.listeners.drop(outside); assert(outside.prevented);
const textDrop = {dataTransfer: {types: ['text/plain']}, preventDefault() { throw Error('Text drag intercepted'); }};
document.listeners.drop(textDrop);
input.files = [{name: 'picked.onnx'}]; input.dispatchEvent(new Event('change')); assert.match(status.textContent, /picked.onnx/);
console.log('PASS: model drops, picker feedback, invalid files, folders, busy guards, and missed drops');

function file(name) { return {name, isFile: true, file(resolve) { resolve({name}); }}; }
function folder(name, batches) { return {name, isDirectory: true, createReader() { let index=0; return {readEntries(resolve) { resolve(batches[index++] || []); }}; }}; }
await drop([], [{webkitGetAsEntry: () => folder('export', [[file('model.json')], [folder('weights', [[file('part.bin'), file('readme.txt')]])]])}]);
assert.equal(input.files.length, 2);
assert.equal(input.files[1].webkitRelativePath, 'export/weights/part.bin');
const folderSelection = input.files;
await drop([], [{webkitGetAsEntry: () => folder('many', [[folder('a', [[file('model.json')]]), folder('b', [[file('model.json')]])]])}]);
assert.equal(input.files, folderSelection); assert.match(status.textContent, /multiple models/);
console.log('PASS: recursive folder drops, batched directory reads, relative paths, unrelated files and multiple-model guard');
})().catch(error => { console.error(error); process.exitCode = 1; });
