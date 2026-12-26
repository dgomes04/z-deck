// Ponte da janelinha do relatório: só lê os números.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('rel', { dados: () => ipcRenderer.invoke('relatorio:dados') });
