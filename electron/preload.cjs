const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('susuDesktop', {
  loadData: () => ipcRenderer.invoke('data:load'),
  saveData: (data) => ipcRenderer.invoke('data:save', data),
  getConfig: () => ipcRenderer.invoke('config:get'),
  saveConfig: (config) => ipcRenderer.invoke('config:save', config),
  testConnection: (config) => ipcRenderer.invoke('api:test', config),
  pushReports: (config, records) => ipcRenderer.invoke('api:push', config, records),
  pullReports: (config, startDate, endDate) => ipcRenderer.invoke('api:pull', config, startDate, endDate),
  auth: {
    startCallback: () => ipcRenderer.invoke('auth:start-callback'),
    waitCallback: () => ipcRenderer.invoke('auth:wait-callback'),
    cancelCallback: () => ipcRenderer.invoke('auth:cancel-callback'),
    openExternal: (url) => ipcRenderer.invoke('auth:open-external', url)
  },
  platform: process.platform
});
