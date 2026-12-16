const { app, BrowserWindow } = require('electron');
const path = require('path');
app.whenReady().then(() => {
  const w = new BrowserWindow({ width: 640, height: 420, x: 300, y: 200, title: '目标窗口' });
  w.loadFile(path.join(__dirname, 'fake-target.html'));
});
