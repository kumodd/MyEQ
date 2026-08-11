let capturingTabId = null;
let offscreenCreating = null;
let eqState = {
  enabled: true,
  bands: {
    bass: 0,
    lowMid: 0,
    mid: 0,
    highMid: 0,
    treble: 0
  },
  masterGain: 0
};

// Load state from storage on startup
chrome.storage.local.get(['eqState'], (result) => {
  if (result.eqState) {
    eqState = { ...eqState, ...result.eqState };
  }
});

// Save state to storage
function saveState() {
  chrome.storage.local.set({ eqState });
}

// Ensure offscreen document exists
async function setupOffscreenDocument(path) {
  if (await chrome.offscreen.hasDocument()) return;
  
  if (offscreenCreating) {
    await offscreenCreating;
  } else {
    offscreenCreating = chrome.offscreen.createDocument({
      url: path,
      reasons: [chrome.offscreen.Reason.USER_MEDIA],
      justification: 'To process tab audio using Web Audio API'
    });
    await offscreenCreating;
    offscreenCreating = null;
  }
}

// Clean up accurately when Chrome destroys the capture stream (e.g., tab refreshed or closed)
chrome.tabCapture.onStatusChanged.addListener(async (info) => {
  if (info.status === 'stopped' || info.status === 'error') {
    if (info.tabId === capturingTabId) {
      capturingTabId = null;
      if (await chrome.offscreen.hasDocument()) {
        await chrome.offscreen.closeDocument();
      }
    }
  }
});

async function stopCapture() {
  if (capturingTabId !== null) {
    chrome.runtime.sendMessage({ type: 'STOP_CAPTURE' }).catch(() => {});
    capturingTabId = null;
  }
  if (await chrome.offscreen.hasDocument()) {
    await chrome.offscreen.closeDocument();
  }
}

// Message handler
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'GET_STATE') {
    sendResponse({ eqState, capturingTabId });
    return true; // async response not needed but fine
  }
  
  if (message.type === 'START_CAPTURE') {
    (async () => {
      try {
        // First get the active tab
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab) {
          sendResponse({ success: false, error: 'No active tab found' });
          return;
        }
        
        if (capturingTabId === tab.id) {
          sendResponse({ success: true, tabId: tab.id });
          return;
        }

        if (capturingTabId !== null) {
          await stopCapture();
        }

        // Get stream ID for the tab
        const streamId = await new Promise((resolve, reject) => {
          chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id }, (id) => {
            if (chrome.runtime.lastError) {
              reject(chrome.runtime.lastError);
            } else {
              resolve(id);
            }
          });
        });

        await setupOffscreenDocument('offscreen.html');
        
        capturingTabId = tab.id;
        
        // Tell offscreen to start processing with this stream ID and initial state
        chrome.runtime.sendMessage({ 
          type: 'START_OFFSCREEN_CAPTURE', 
          streamId, 
          initialState: eqState 
        });

        sendResponse({ success: true, tabId: tab.id });
      } catch (err) {
        console.error('Capture failed:', err);
        sendResponse({ success: false, error: err.message });
      }
    })();
    return true; // Keep message channel open for async response
  }
  
  if (message.type === 'STOP_CAPTURE') {
    stopCapture();
    sendResponse({ success: true });
    return false;
  }
  
  // Forward these messages to offscreen and update local state
  if (['SET_EQ', 'SET_MASTER_GAIN', 'SET_ENABLED', 'RESET_EQ'].includes(message.type)) {
    if (message.type === 'SET_EQ') {
      eqState.bands[message.band] = message.gain;
    } else if (message.type === 'SET_MASTER_GAIN') {
      eqState.masterGain = message.gain;
    } else if (message.type === 'SET_ENABLED') {
      eqState.enabled = message.enabled;
    } else if (message.type === 'RESET_EQ') {
      eqState.bands = { bass: 0, lowMid: 0, mid: 0, highMid: 0, treble: 0 };
      eqState.masterGain = 0;
    }
    
    saveState();
    
    // Forward to offscreen if it exists
    chrome.offscreen.hasDocument().then(hasDoc => {
      if (hasDoc) {
        chrome.runtime.sendMessage(message).catch(() => {});
      }
    });
  }
});
