// Ponte do menu perto do relógio: lê a situação e diz em que item a pessoa clicou.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('bandeja', {
  dados: () => ipcRenderer.invoke('bandeja:dados'), pronto: (altura) => ipcRenderer.send('bandeja:pronto', altura),
  faz: (item) => ipcRenderer.invoke('bandeja:faz', item), fechar: () => ipcRenderer.send('bandeja:fechar'),
});
