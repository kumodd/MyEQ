// DOM Elements
const eqToggle = document.getElementById('eqToggle');
const toggleLabel = document.getElementById('toggleLabel');
const eqControls = document.getElementById('eqControls');
const errorMsg = document.getElementById('errorMsg');
const statusMsg = document.getElementById('statusMsg');
const resetBtn = document.getElementById('resetBtn');
const presetBtns = document.querySelectorAll('.preset-btn');

const bands = ['bass', 'lowMid', 'mid', 'highMid', 'treble'];
const sliders = {};
const valDisplays = {};

bands.forEach(band => {
  sliders[band] = document.getElementById(`slider-${band}`);
  valDisplays[band] = document.getElementById(`val-${band}`);
});
sliders.masterGain = document.getElementById('slider-masterGain');
valDisplays.masterGain = document.getElementById('val-masterGain');

// Presets Definition
const presets = {
  flat: { bass: 0, lowMid: 0, mid: 0, highMid: 0, treble: 0, masterGain: 0 },
  bassBoost: { bass: 6, lowMid: 3, mid: 0, highMid: 0, treble: -1, masterGain: 0 },
  vocal: { bass: -3, lowMid: -2, mid: 3, highMid: 4, treble: 2, masterGain: 0 },
  treble: { bass: -2, lowMid: 0, mid: 1, highMid: 4, treble: 6, masterGain: 0 },
  kumod: { bass: 10, lowMid: 0, mid: 0, highMid: 4, treble: 11, masterGain: 0 }
};

// State
let currentState = {
  enabled: true,
  bands: { bass: 0, lowMid: 0, mid: 0, highMid: 0, treble: 0 },
  masterGain: 0
};

// Initialize
chrome.runtime.sendMessage({ type: 'GET_STATE' }, (response) => {
  if (response && response.eqState) {
    currentState = response.eqState;
    updateUIFromState();
    
    // Auto-start capture for active tab if enabled
    if (currentState.enabled) {
      startCapture();
    }
  }
});

function updateUIFromState() {
  eqToggle.checked = currentState.enabled;
  updateToggleLabel();
  
  bands.forEach(band => {
    sliders[band].value = currentState.bands[band];
    updateValDisplay(band, currentState.bands[band]);
  });
  
  sliders.masterGain.value = currentState.masterGain;
  updateValDisplay('masterGain', currentState.masterGain);
  
  if (currentState.enabled) {
    eqControls.classList.remove('disabled-state');
    presetBtns.forEach(btn => btn.classList.remove('disabled-state'));
    resetBtn.classList.remove('disabled-state');
  } else {
    eqControls.classList.add('disabled-state');
    presetBtns.forEach(btn => btn.classList.add('disabled-state'));
    resetBtn.classList.add('disabled-state');
  }
}

function updateValDisplay(band, val) {
  const sign = val > 0 ? '+' : '';
  valDisplays[band].textContent = `${sign}${val}`;
}

function updateToggleLabel() {
  if (eqToggle.checked) {
    toggleLabel.textContent = 'ON';
    toggleLabel.classList.add('active');
  } else {
    toggleLabel.textContent = 'OFF';
    toggleLabel.classList.remove('active');
  }
}

function showError(msg) {
  errorMsg.textContent = msg;
  errorMsg.style.display = 'block';
  statusMsg.style.display = 'none';
}

function hideError() {
  errorMsg.style.display = 'none';
}

function startCapture() {
  statusMsg.style.display = 'block';
  statusMsg.textContent = 'Starting audio capture...';
  hideError();
  
  chrome.runtime.sendMessage({ type: 'START_CAPTURE' }, (response) => {
    if (!response || !response.success) {
      showError(response?.error || 'Failed to capture tab audio. This page might not be supported.');
      // Auto-turn off toggle if capture fails
      eqToggle.checked = false;
      currentState.enabled = false;
      updateUIFromState();
      chrome.runtime.sendMessage({ type: 'SET_ENABLED', enabled: false });
    } else {
      statusMsg.textContent = 'Audio processing active';
      setTimeout(() => {
        statusMsg.style.display = 'none';
      }, 2000);
    }
  });
}

function stopCapture() {
  chrome.runtime.sendMessage({ type: 'STOP_CAPTURE' });
}

// Event Listeners

eqToggle.addEventListener('change', (e) => {
  const enabled = e.target.checked;
  currentState.enabled = enabled;
  updateUIFromState();
  
  chrome.runtime.sendMessage({ type: 'SET_ENABLED', enabled });
  
  if (enabled) {
    startCapture();
  } else {
    stopCapture();
  }
});

// Slider inputs
bands.forEach(band => {
  sliders[band].addEventListener('input', (e) => {
    const val = parseInt(e.target.value, 10);
    currentState.bands[band] = val;
    updateValDisplay(band, val);
    chrome.runtime.sendMessage({ type: 'SET_EQ', band, gain: val });
  });
});

sliders.masterGain.addEventListener('input', (e) => {
  const val = parseInt(e.target.value, 10);
  currentState.masterGain = val;
  updateValDisplay('masterGain', val);
  chrome.runtime.sendMessage({ type: 'SET_MASTER_GAIN', gain: val });
});

// Presets
presetBtns.forEach(btn => {
  btn.addEventListener('click', (e) => {
    const presetKey = e.target.getAttribute('data-preset');
    const presetVals = presets[presetKey];
    
    if (presetVals) {
      bands.forEach(band => {
        currentState.bands[band] = presetVals[band];
        chrome.runtime.sendMessage({ type: 'SET_EQ', band, gain: presetVals[band] });
      });
      currentState.masterGain = presetVals.masterGain;
      chrome.runtime.sendMessage({ type: 'SET_MASTER_GAIN', gain: presetVals.masterGain });
      
      updateUIFromState();
    }
  });
});

// Reset
resetBtn.addEventListener('click', () => {
  currentState.bands = { bass: 0, lowMid: 0, mid: 0, highMid: 0, treble: 0 };
  currentState.masterGain = 0;
  
  chrome.runtime.sendMessage({ type: 'RESET_EQ' });
  updateUIFromState();
});
