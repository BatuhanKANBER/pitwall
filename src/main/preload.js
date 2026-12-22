const { contextBridge, ipcRenderer, webUtils } = require('electron');
const on = (channel) => (fn) => ipcRenderer.on(channel, (_e, ...args) => fn(...args));

contextBridge.exposeInMainWorld('pw', {
  load: () => ipcRenderer.invoke('load'),
  save: (state) => ipcRenderer.send('save', state),
  spawn: (opts) => ipcRenderer.invoke('spawn', opts),
  write: (id, data) => ipcRenderer.send('write', id, data),
  resize: (id, cols, rows) => ipcRenderer.send('resize', id, cols, rows),
  kill: (id) => ipcRenderer.send('kill', id),
  pickFolder: (from) => ipcRenderer.invoke('pick-folder', from),
  confirm: (opts) => ipcRenderer.invoke('confirm', opts),
  branch: (cwd) => ipcRenderer.invoke('branch', cwd),
  usage: (sessions) => ipcRenderer.invoke('usage', sessions),
  notify: (n) => ipcRenderer.send('notify', n),
  status: (s) => ipcRenderer.send('status', s),
  openExternal: (url) => ipcRenderer.send('open-external', url),
  filePath: (file) => webUtils.getPathForFile(file),
  onData: on('data'), onExit: on('exit'), onHook: on('hook'), onLimits: on('limits'), onCommand: on('command'), onVisible: on('visible'),
});
