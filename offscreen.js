let audioCtx;
let sourceNode;
let mediaStream;

const filters = {
  bass: null,
  lowMid: null,
  mid: null,
  highMid: null,
  treble: null
};

let masterGainNode;

let currentState = {
  enabled: true,
  bands: { bass: 0, lowMid: 0, mid: 0, highMid: 0, treble: 0 },
  masterGain: 0
};

// Listen for messages from background
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'START_OFFSCREEN_CAPTURE') {
    currentState = message.initialState;
    startCapture(message.streamId).then(() => {
      sendResponse({ success: true });
    }).catch(err => {
      sendResponse({ success: false, error: err.message });
    });
    return true; // async
  }
  
  if (message.type === 'STOP_CAPTURE') {
    stopCapture();
    return;
  }
  
  if (message.type === 'SET_EQ') {
    currentState.bands[message.band] = message.gain;
    applyState();
  } else if (message.type === 'SET_MASTER_GAIN') {
    currentState.masterGain = message.gain;
    applyState();
  } else if (message.type === 'SET_ENABLED') {
    currentState.enabled = message.enabled;
    applyState();
  } else if (message.type === 'RESET_EQ') {
    currentState.bands = { bass: 0, lowMid: 0, mid: 0, highMid: 0, treble: 0 };
    currentState.masterGain = 0;
    applyState();
  }
});

async function startCapture(streamId) {
  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        mandatory: {
          chromeMediaSource: 'tab',
          chromeMediaSourceId: streamId
        }
      }
    });

    audioCtx = new AudioContext();
    sourceNode = audioCtx.createMediaStreamSource(mediaStream);

    // Create filters
    const createFilter = (freq) => {
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'peaking';
      filter.frequency.value = freq;
      filter.Q.value = 1; // 1 octave bandwidth
      filter.gain.value = 0;
      return filter;
    };

    filters.bass = createFilter(60);
    filters.lowMid = createFilter(250);
    filters.mid = createFilter(1000);
    filters.highMid = createFilter(4000);
    filters.treble = createFilter(12000);

    masterGainNode = audioCtx.createGain();
    masterGainNode.gain.value = 1;

    // Connect chain: Source -> Bass -> LowMid -> Mid -> HighMid -> Treble -> MasterGain -> Destination
    sourceNode.connect(filters.bass);
    filters.bass.connect(filters.lowMid);
    filters.lowMid.connect(filters.mid);
    filters.mid.connect(filters.highMid);
    filters.highMid.connect(filters.treble);
    filters.treble.connect(masterGainNode);
    masterGainNode.connect(audioCtx.destination);

    // Apply initial state
    applyState();
    
    // Play audio through the pipeline
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  } catch (err) {
    console.error('Failed to initialize audio pipeline:', err);
    throw err;
  }
}

function applyState() {
  if (!audioCtx) return;

  const t = audioCtx.currentTime;
  
  if (currentState.enabled) {
    // Apply actual EQ values (smooth transition over 0.1s to avoid pops)
    filters.bass.gain.setTargetAtTime(currentState.bands.bass, t, 0.05);
    filters.lowMid.gain.setTargetAtTime(currentState.bands.lowMid, t, 0.05);
    filters.mid.gain.setTargetAtTime(currentState.bands.mid, t, 0.05);
    filters.highMid.gain.setTargetAtTime(currentState.bands.highMid, t, 0.05);
    filters.treble.gain.setTargetAtTime(currentState.bands.treble, t, 0.05);
  } else {
    // Bypass: set all filter gains to 0 dB
    filters.bass.gain.setTargetAtTime(0, t, 0.05);
    filters.lowMid.gain.setTargetAtTime(0, t, 0.05);
    filters.mid.gain.setTargetAtTime(0, t, 0.05);
    filters.highMid.gain.setTargetAtTime(0, t, 0.05);
    filters.treble.gain.setTargetAtTime(0, t, 0.05);
  }

  // Convert dB to linear gain for the master gain node
  // formula: linear = 10 ^ (dB / 20)
  const masterGainDb = currentState.masterGain;
  const masterGainLinear = Math.pow(10, masterGainDb / 20);
  masterGainNode.gain.setTargetAtTime(masterGainLinear, t, 0.05);
}

function stopCapture() {
  if (audioCtx) {
    audioCtx.close();
    audioCtx = null;
  }
  if (mediaStream) {
    mediaStream.getTracks().forEach(track => track.stop());
    mediaStream = null;
  }
}
