// The only bridge between the app's own local screens (this folder) and the main process. ERP pages get no preload.
'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('trigon', {
  state: () => ipcRenderer.invoke('state'),
  chooseFolder: () => ipcRenderer.invoke('choose-folder'),
  save: c => ipcRenderer.invoke('save', c),
  retry: () => ipcRenderer.invoke('retry'),
  settings: () => ipcRenderer.invoke('settings'),
  openLog: () => ipcRenderer.invoke('open-log'),
  onState: fn => ipcRenderer.on('state', (e, s) => fn(s)),
});
