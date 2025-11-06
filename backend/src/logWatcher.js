const fs = require('fs');
const events = require('events');

const DEFAULT_NUM_LINES = 10;
const READ_CHUNK_SIZE = 4096;

class LogFileWatcher extends events.EventEmitter {
  constructor(logFilePath) {
    super();
    this.logFilePath = logFilePath;
    this.lastLogLineSeen = null;
    this.cachedRecentLines = null;
    this.previousFileSize = null;
  }

  async getLastNLinesFromLog(numLines = DEFAULT_NUM_LINES) {
    if (this.cachedRecentLines !== null) {
      return this.cachedRecentLines.slice(-numLines);
    }

    try {
      const fileStats = await fs.promises.stat(this.logFilePath);
      let fileSize = fileStats.size;
      let currentPosition = fileSize;
      let collectedLines = [];

      const fileHandle = await fs.promises.open(this.logFilePath, 'r');

      while (collectedLines.length < numLines && currentPosition > 0) {
        const bytesToRead = Math.min(READ_CHUNK_SIZE, currentPosition);
        currentPosition -= bytesToRead;
        const buffer = Buffer.alloc(bytesToRead);

        await fileHandle.read(buffer, 0, bytesToRead, currentPosition);
        const chunkLines = buffer.toString('utf8').trim().split('\n');
        collectedLines = [...chunkLines, ...collectedLines];
      }

      await fileHandle.close();

      const finalLines = collectedLines.slice(-numLines);
      this.cachedRecentLines = finalLines;
      return finalLines;
    } catch (err) {
      console.error('Error reading last lines:', err);
      return [];
    }
  }

  async startWatchingFile() {
    try {
      const initialStats = await fs.promises.stat(this.logFilePath);
      this.previousFileSize = initialStats.size;
    } catch (err) {
      console.error('Error getting initial file size:', err);
      this.previousFileSize = 0;
    }

    fs.watch(this.logFilePath, async (eventType) => {
      if (eventType !== 'change') return;

      try {
        const currentStats = await fs.promises.stat(this.logFilePath);
        if (currentStats.size <= this.previousFileSize) return;

        const newDataSize = currentStats.size - this.previousFileSize;
        const buffer = Buffer.alloc(newDataSize);

        const fileHandle = await fs.promises.open(this.logFilePath, 'r');
        const { bytesRead } = await fileHandle.read(
          buffer,
          0,
          buffer.length,
          this.previousFileSize
        );

        if (bytesRead > 0) {
          const newLogLines = buffer
            .toString('utf8')
            .split('\n')
            .filter((line) => line.trim() !== '');

          if (newLogLines.length > 0) {
            if (this.lastLogLineSeen !== newLogLines[0]) {
              newLogLines.forEach((logLine) => {
                this.emit('log-line-added', logLine);
                if (this.cachedRecentLines !== null) {
                  this.cachedRecentLines.push(logLine);
                  if (this.cachedRecentLines.length > DEFAULT_NUM_LINES) {
                    this.cachedRecentLines.shift();
                  }
                }
              });
            }

            this.lastLogLineSeen = newLogLines[newLogLines.length - 1];
          }
        }

        this.previousFileSize = currentStats.size;
        await fileHandle.close();
      } catch (err) {
        console.error('Error reading file changes:', err);
      }
    });
  }
}

module.exports = LogFileWatcher;
