const express = require('express');
const router = express.Router();
const path = require('path');
const LogFileWatcher = require('./logWatcher');

const logFilePath = path.join(__dirname, '../sample.log');
const logFileWatcher = new LogFileWatcher(logFilePath);
logFileWatcher.startWatchingFile();

const connectedClients = new Set();

// Send message to all connected clients
const sendLogToAllClients = (logLine) => {
  connectedClients.forEach((res) => {
    res.write(`data: ${logLine}\n\n`);
  });
};

// Watch for new log lines and send them
logFileWatcher.on('log-line-added', (logLine) => {
  sendLogToAllClients(logLine);
});

// SSE endpoint
router.get('/logs', async (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive'
  });

  connectedClients.add(res);

  try {
    const lastLines = await logFileWatcher.getLastNLinesFromLog();
    lastLines.forEach((line) => res.write(`data: ${line}\n\n`));
  } catch (err) {
    console.error('Error reading initial logs:', err);
    res.write(`data: [Error reading logs]\n\n`);
  }

  req.on('close', () => {
    connectedClients.delete(res);
    res.end();
  });
});

module.exports = router;
