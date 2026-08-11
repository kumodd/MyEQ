# My EQ Developer Guide

Welcome to the My EQ Chrome Extension codebase! This guide will help you understand the architecture, test your changes locally, and distribute the extension at no cost.

---

## 1. Architecture & Data Flow

My EQ uses Chrome's **Manifest V3** architecture. Because Manifest V3 service workers cannot access the DOM or the Web Audio API directly, the extension uses an **Offscreen Document** to process the audio.

### Component Overview

*   **`manifest.json`**: The configuration file that defines permissions (`tabCapture`, `offscreen`, `storage`), icons, and background scripts.
*   **Popup (`popup.html`, `popup.css`, `popup.js`)**: The user interface. It sends messages to the background script when sliders or toggles are changed.
*   **Background Service Worker (`background.js`)**: The central brain. It maintains the EQ state (persisted via `chrome.storage`), handles the `tabCapture` API to get the active tab's audio stream ID, and routes messages between the Popup and the Offscreen Document.
*   **Offscreen Document (`offscreen.html`, `offscreen.js`)**: A hidden HTML page that runs the Web Audio API. It receives the audio stream ID, builds the BiquadFilter chain, and applies real-time EQ changes.

### Typical Data Flow (Adjusting the Bass)

1.  User moves the Bass slider in the **Popup**.
2.  `popup.js` sends a message: `{ type: 'SET_EQ', band: 'bass', gain: 5 }`.
3.  `background.js` receives the message, updates its internal state, saves it to `chrome.storage`, and forwards the message to the **Offscreen Document**.
4.  `offscreen.js` receives the message and updates the `gain.value` of the Bass `BiquadFilterNode` using `setTargetAtTime` for a smooth, pop-free transition.

### Tab Capture Lifecycle

1.  User clicks the toggle to **ON**.
2.  Popup sends `START_CAPTURE`.
3.  Background queries the active tab and calls `chrome.tabCapture.getMediaStreamId()`.
4.  Background creates the Offscreen Document (if it doesn't exist).
5.  Background sends the `streamId` to the Offscreen Document.
6.  Offscreen calls `navigator.mediaDevices.getUserMedia()` using the provided `streamId` and routes it through the audio graph.

---

## 2. Testing & Debugging Locally

You can run and test the extension directly in Chrome without publishing it.

### Loading the Extension

1.  Open Google Chrome and navigate to `chrome://extensions/`.
2.  Toggle **Developer mode** ON (top right corner).
3.  Click the **Load unpacked** button (top left).
4.  Select the directory containing this project (`MajdoorEQ`).
5.  The My EQ icon will appear in your extensions list. Pin it to your toolbar for easy access.

### Debugging

Because the extension consists of three distinct contexts, you must inspect them separately:

*   **Debugging the Popup**: 
    *   Right-click the My EQ icon in the Chrome toolbar and select **Inspect popup**. This opens DevTools for `popup.js` and `popup.html`.
*   **Debugging the Background Script**:
    *   Go to `chrome://extensions/`.
    *   Find My EQ and click the **service worker** link next to "Inspect views". This opens DevTools for `background.js`.
*   **Debugging the Offscreen Document**:
    *   Navigate to `chrome://inspect/#other` in a new tab.
    *   Look for `offscreen.html` under the extension's ID.
    *   Click **inspect** to view the Web Audio pipeline logs and console.

> **Tip**: If you make changes to `manifest.json` or `background.js`, click the **Refresh** icon (⟳) on the extension card in `chrome://extensions/` to reload it. If you only change the popup UI, closing and reopening the popup is sufficient.

---

## 3. Deployment & Distribution (At No Cost)

Publishing an extension to the official Chrome Web Store requires a one-time $5 developer registration fee. If you want to distribute the extension for **free** without paying the fee, you have a few options:

### Option A: Open Source Distribution (Recommended)

The easiest, safest, and most transparent way to share your extension for free is to host the source code on a platform like GitHub. This allows anyone to review the code and install the extension directly in "Developer mode."

#### Step 1: Prepare Your Code for GitHub
1. Make sure your project directory (`MajdoorEQ`) is clean and doesn't contain any unnecessary files (like `.DS_Store` or `.git` if you're starting fresh).
2. Create a `README.md` file in the root folder. You will use this file to explain what the extension does and provide installation instructions for your users.

#### Step 2: Publish the Repository
1. Go to [GitHub.com](https://github.com/) and create an account if you don't have one.
2. Click the **New** button to create a new repository. Name it something like `my-eq-extension`.
3. Keep the repository **Public**.
4. Upload all the files from your `MajdoorEQ` folder to this new repository (you can drag and drop them directly via the web interface or use Git from your terminal).
5. Click **Commit changes**.

#### Step 3: Provide Installation Instructions for Users
Because the extension isn't on the official Chrome Web Store, your users will need to install it manually. Copy and paste the following instructions into your GitHub `README.md` file so users know exactly what to do:

> **How to Install My EQ:**
> 1. Go to the top of this GitHub page and click the green **Code** button.
> 2. Select **Download ZIP** from the dropdown menu.
> 3. Locate the downloaded ZIP file on your computer and **extract/unzip** it to a folder.
> 4. Open Google Chrome and type `chrome://extensions/` in the URL bar, then hit Enter.
> 5. Look at the top right corner of the page and turn on the **Developer mode** toggle.
> 6. A new menu bar will appear. Click the **Load unpacked** button.
> 7. A file dialog will open. Select the *extracted folder* (make sure you select the folder that contains the `manifest.json` file) and click **Select/Open**.
> 8. My EQ is now installed! You can click the puzzle piece icon in your Chrome toolbar to pin it for easy access.

**Pros of this method:**
* Completely free forever.
* Extremely transparent—users can read your source code, building trust that the extension isn't doing anything malicious.
* Easy to push updates (you just commit new code, and users can redownload or use `git pull`).

**Cons of this method:**
* Users have to perform a manual installation.
* The extension won't automatically update for users when you release a new version; they must repeat the ZIP download process.

### Option B: Pack Extension into a `.crx` File

Chrome allows developers to pack their extensions into a single `.crx` installer file.

1.  Go to `chrome://extensions/`.
2.  Click **Pack extension**.
3.  Select your project directory. Chrome will generate a `.crx` file and a `.pem` (private key) file.
4.  You can send the `.crx` file to friends.
5.  **Important Limitation**: Modern Chrome versions block the installation of `.crx` files dragged and dropped from outside the Chrome Web Store for security reasons. Users will still need to turn on Developer Mode, drag the `.crx` onto the `chrome://extensions/` page, and accept warning prompts.

### Option C: Enterprise / Policy Deployment

If you are distributing this within an organization or school, administrators can forcefully install the extension on managed devices via Google Workspace or Active Directory Group Policies without going through the Web Store.

### Summary Recommendation

If you want to reach general consumers effortlessly, the $5 Chrome Web Store fee is highly recommended. However, for a strictly zero-cost approach, **Option A (GitHub Distribution)** is the standard practice for open-source developer tools and side projects.
