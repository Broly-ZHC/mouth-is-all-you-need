const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('voicehub', {
  getConfig: () => ipcRenderer.invoke('config:get'),
  recognize: (b64) => ipcRenderer.invoke('asr:recognize', b64),
  deliver: (appId, text, target, opts) => ipcRenderer.invoke('app:deliver', { appId, text, target, opts }),
  newChat: (appId, opts) => ipcRenderer.invoke('chat:new', { appId, opts }),
  parseNewChat: (text) => ipcRenderer.invoke('chat:parse', { text }),
  pickWorkspaceFolder: () => ipcRenderer.invoke('workspace:pick'),
  closeAll: () => ipcRenderer.invoke('apps:close-all'),
  listSessions: (appId) => ipcRenderer.invoke('sessions:list', { appId }),
  matchSession: (appId, text, sessions) => ipcRenderer.invoke('sessions:match', { appId, text, sessions }),
  parseSelection: (appId, text) => ipcRenderer.invoke('sessions:prefix', { appId, text }),
  getAliases: () => ipcRenderer.invoke('aliases:get'),
  getTargets: () => ipcRenderer.invoke('targets:get'),
  setTarget: (appId, target) => ipcRenderer.invoke('target:set', { appId, target }),
  setPickerOpen: (open) => ipcRenderer.send('ui:picker', open),
  onHealth: (cb) => ipcRenderer.on('apps:health', (e, data) => cb(data)),
  // 语音识别模型
  listModels: () => ipcRenderer.invoke('models:list'),
  downloadModel: (id) => ipcRenderer.invoke('models:download', { id }),
  cancelModelDownload: (id) => ipcRenderer.invoke('models:cancel', { id }),
  selectModel: (id) => ipcRenderer.invoke('models:select', { id }),
  openModelsDir: () => ipcRenderer.invoke('models:open-dir'),
  onModelProgress: (cb) => ipcRenderer.on('models:progress', (e, ev) => cb(ev)),
  onAsrStatus: (cb) => ipcRenderer.on('asr:status', (e, st) => cb(st)),
  minimize: () => ipcRenderer.send('win:minimize'),
  quit: () => ipcRenderer.send('win:quit'),
  openConfig: () => ipcRenderer.send('app:open-config')
});
