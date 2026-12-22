---
title: Install
description: Install and update Comic Scroller from GitHub Releases.
---

## Steps

1. Download `comic-scroller-<version>.zip` from [Releases](https://github.com/lemon0417/comic-scroller/releases/latest).
2. Extract it to a folder you will keep. Chrome loads the extension from this folder every time.
3. Go to `chrome://extensions` in Chrome.
4. Turn on **Developer mode** in the top right corner.
5. Click **Load unpacked** and select the extracted folder, the one that contains `manifest.json`.

After that, open any chapter on a supported site and it loads in the Comic Scroller reader.

## Updating

Updates are manual for now. The popup and library show a notice when there is a new version.

1. Download the new zip.
2. Extract it and replace the contents of your existing folder with the new files.
3. Go back to `chrome://extensions` and click the reload button on Comic Scroller.

Your follows and reading history are kept as long as the folder stays in the same place. You can export a backup first from 選項 (Options) in the library.

## About the `.crx` file

Releases also include a `.crx` file, but the zip is the recommended way to install.
