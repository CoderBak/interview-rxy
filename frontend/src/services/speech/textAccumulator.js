export class TextAccumulator {
  constructor() {
    this.accumulatedText = '';
    this.continuousMode = false;
    this.appendMode = false;
    this.textHistory = [];
    this.maxHistorySize = 50;
    this.interimResultCallback = null;
  }

  setMode(continuous, append) {
    this.continuousMode = continuous;
    this.appendMode = append;
    
    if (!append) {
      this.clear();
    }
  }

  addText(text, isFinal = true) {
    if (!text || text.trim() === '') {
      return this.accumulatedText;
    }

    if (this.appendMode && this.accumulatedText) {
      this.accumulatedText += ' ' + text;
    } else {
      this.accumulatedText = text;
    }

    if (isFinal) {
      this.addToHistory(text);
    }

    return this.accumulatedText;
  }

  getText() {
    return this.accumulatedText;
  }

  clear() {
    this.accumulatedText = '';
  }

  addToHistory(text) {
    this.textHistory.push({
      text,
      timestamp: new Date(),
      mode: {
        continuous: this.continuousMode,
        append: this.appendMode
      }
    });

    if (this.textHistory.length > this.maxHistorySize) {
      this.textHistory.shift();
    }
  }

  getHistory() {
    return [...this.textHistory];
  }

  clearHistory() {
    this.textHistory = [];
  }

  getLastEntry() {
    return this.textHistory[this.textHistory.length - 1] || null;
  }

  getMode() {
    return {
      continuous: this.continuousMode,
      append: this.appendMode
    };
  }

  setInterimResultCallback(callback) {
    this.interimResultCallback = callback;
  }

  triggerInterimResult(text) {
    if (this.interimResultCallback && typeof this.interimResultCallback === 'function') {
      this.interimResultCallback(text);
    }
  }
}