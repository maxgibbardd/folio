'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

const on = (channel) => (fn) => {
  const handler = (_e, data) => fn(data);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
};

contextBridge.exposeInMainWorld('folio', {
  onInit: on('app:init'),
  onLoad: on('doc:load'),
  onCommand: on('menu:command'),
  onTheme: on('app:theme'),
  onDark: on('app:dark'),
  onAutosave: on('app:autosave'),
  onSpellcheck: on('app:spellcheck'),
  save: (payload, saveAs = false, silent = false) => ipcRenderer.invoke('file:save', { payload, saveAs, silent }),
  exportAs: (payload, format) => ipcRenderer.invoke('file:export', { payload, format }),
  pickImage: () => ipcRenderer.invoke('file:pick-image'),
  setState: (patch) => ipcRenderer.send('doc:state', patch),
  writeRecovery: (data) => ipcRenderer.send('doc:recovery', data),
  closeWindow: () => ipcRenderer.send('win:close-force'),
  print: () => ipcRenderer.send('app:print'),
  openExternal: (url) => ipcRenderer.send('app:open-external', url),
  setTheme: (t) => ipcRenderer.send('app:set-theme', t),
  setFocusMode: (on_) => ipcRenderer.send('app:focus-mode', on_),
  openFiles: (files) => ipcRenderer.send('app:open-paths', files.map((f) => webUtils.getPathForFile(f)).filter(Boolean)),
});
