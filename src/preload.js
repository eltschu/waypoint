'use strict';

// Bridge between Waypoint's own views (src/ui: chrome, page loader, Claude button) and the
// main process. Web pages in tabs and the Claude panel never get this preload; the main
// process also checks which view each message comes from.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('waypoint', {
  onState: (callback) => ipcRenderer.on('state', (_e, state) => callback(state)),
  onEvent: (callback) => ipcRenderer.on('ui-event', (_e, name, data) => callback(name, data)),
  send: (command, ...args) => ipcRenderer.send('cmd', command, ...args),
  suggest: (query) => ipcRenderer.invoke('suggest', query),
  toggleClaude: () => ipcRenderer.send('claude-button'),
});
