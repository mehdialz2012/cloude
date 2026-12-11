/* The only bridge between the app window and the main process. */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  load: () => ipcRenderer.invoke('db:load'),
  save: db => ipcRenderer.invoke('db:save', db),
  sign: d => ipcRenderer.invoke('sign', d),
  print: o => ipcRenderer.invoke('print', o),
  pdf: o => ipcRenderer.invoke('pdf', o),
  printers: () => ipcRenderer.invoke('printers'),
  backup: () => ipcRenderer.invoke('backup:save'),
  restore: () => ipcRenderer.invoke('backup:restore'),
  csv: o => ipcRenderer.invoke('csv:save', o),
  openData: () => ipcRenderer.invoke('open:data'),
  pricesRestart: () => ipcRenderer.invoke('prices:restart'),
  pricesTest: c => ipcRenderer.invoke('prices:test', c),
  onPrices: cb => ipcRenderer.on('prices', (_e, v) => cb(v)),
  pinCheck: pin => ipcRenderer.invoke('pin:check', pin),
  pinSet: o => ipcRenderer.invoke('pin:set', o),
  backup2Pick: () => ipcRenderer.invoke('backup2:pick'),
  backup2Run: () => ipcRenderer.invoke('backup2:run'),
  sms: o => ipcRenderer.invoke('sms:send', o),
  scaleAsk: on => ipcRenderer.invoke('scale:ask', on),
  onScalePort: cb => ipcRenderer.on('scale:port', (_e, v) => cb(v))
});
