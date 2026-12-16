# Ship It Studio

Ship It Studio is a clip editor for streamers: bring in your videos, trim them, arrange them into a
reel and export the finished video.

## Download

**The current build is [`v1.2.18`](https://github.com/slopenintercept/ship-it-preview/releases/tag/v1.2.18).**
If a newer build is listed on the [Releases page](../../releases), take that one instead.

- **[Download for Windows](https://github.com/slopenintercept/ship-it-preview/releases/download/v1.2.18/ShipItStudio-1.2.18-Setup.exe)**:
  `ShipItStudio-1.2.18-Setup.exe`, about 285 MB, for Windows 10 or 11, 64-bit.
- **[Download for Mac](https://github.com/slopenintercept/ship-it-preview/releases/download/v1.2.18/ShipItStudio-1.2.18-mac-arm64.dmg)**:
  `ShipItStudio-1.2.18-mac-arm64.dmg`, about 299 MB, for Macs with Apple Silicon, macOS 13 or later.

The release page also has `ShipItStudio-1.2.18-mac-arm64.zip`. That one is for the Studio's own
updater; you don't need it.

## Install

### Windows

1. Open the [Releases page](../../releases) and download `ShipItStudio-1.2.18-Setup.exe`.
2. Run it. Windows SmartScreen will show a blue **"Windows protected your PC"** box. Click
   **More info**, then **Run anyway**. This is expected: the installer isn't code-signed yet, and
   SmartScreen warns about anything it hasn't seen signed.
3. Let it finish, then launch Ship It Studio from the Start menu.

Some antivirus tools do the same on the first launch of an unsigned app: hold it back, quarantine
it, or ask you what to do. Allow it, and it should stop asking after that.

### Mac

1. Open the [Releases page](../../releases), download `ShipItStudio-1.2.18-mac-arm64.dmg` and open it.
2. Drag **Ship It Studio** to **Applications**, then open it from there.
3. The first time, macOS will block it. This is expected: the app isn't signed by Apple yet. Click
   **Done**, open **System Settings**, **Privacy & Security**, click **Open Anyway**, then confirm
   with your password. After that it opens normally.

## Upgrading

On Windows, run the new installer straight over your old one. On a Mac, drag the new app to
Applications and replace the old one. There's nothing to uninstall first, and your settings, clips
and projects are kept.

From 1.2.10 on, the Studio updates itself: it offers each new version when it opens, and
**Settings → About → Check for updates** checks any time.
