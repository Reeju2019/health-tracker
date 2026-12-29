# Health tracker

[![Check](https://github.com/Reeju2019/health-tracker/actions/workflows/check.yml/badge.svg)](https://github.com/Reeju2019/health-tracker/actions/workflows/check.yml)

A free Android app that turns fitness goals into small daily targets and keeps your training PDFs at hand. It works fully offline: the app does not even ask Android for internet access.

<p>
  <img src="docs/images/today.png" width="200" alt="Today screen: a mountain trail above four exercises from a PDF, each with a video button" />
  <img src="docs/images/plan.png" width="200" alt="A training plan that the app found in a PDF, with its days, exercises, sets and reps" />
  <img src="docs/images/pdfs.png" width="200" alt="PDFs screen: two added PDFs, one of them in use as the training plan" />
  <img src="docs/images/reader.png" width="200" alt="A training table open in the PDF reader" />
</p>

## What it does

- **Goals:** reach an amount in one day, reach a total by a date, be active some days a week, or reach a body weight. Several can run at once.
- **Daily targets:** they start from what you can do now. A met target rises a little next time, a missed one eases, and missed work is never added on top.
- **Training plans:** if one of your PDFs has a table or list with sets and reps, the app finds its training days and your daily targets follow them. You check the plan before it is used. Without a PDF, you pick your own exercises.
- **Videos:** each exercise of a plan has a video button. It opens the YouTube video that your PDF links to, or a search when there is no link. This is the only thing that needs internet, and it happens in YouTube, not in the app.
- **PDFs:** add your own programs from the phone or from Google Drive. They are copied into the app, and it remembers your page. Pinch or double-tap to zoom, swipe to turn pages. Files of around 100 MB work.
- **Your data:** it stays on the phone. There is no account, server, tracking or advertising. Setup can save a backup file to Downloads and load it again. Backups do not include PDFs.

The app contains no training programs. Add only PDFs that you have the right to use.

## Requirements

Android 8.0 or later, with Android System WebView 120 or later. Phones update WebView through Google Play. If it is too old, the app says so. Tested on Android 16 and 17.

## Build it

You need Node.js 22 or later, JDK 21, and the Android SDK with platform 37. Set `JAVA_HOME` and `ANDROID_HOME`.

    npm install
    npm run android                  # builds the screens and copies them into the Android project
    cd android
    ./gradlew assembleRelease        # gradlew.bat in the Windows command prompt

The app is then at `android/app/build/outputs/apk/release/app-release.apk`. With USB or wireless debugging on, install it with:

    adb install -r app/build/outputs/apk/release/app-release.apk

Release builds are signed with your computer's Android debug key, which is fine for your own phone. Android accepts an update only if it has the same key, so keep `~/.android/debug.keystore`. Use a private key of your own before you publish the app anywhere.

## Work on it

    npm run dev      # opens the app in a browser, for quick changes
    npm test         # target rules, backups and the PDF list
    npm run lint
    npm run build    # type check and production build
    npm run test:phone   # uses the test app on a connected phone like a person would

New here? [AGENTS.md](AGENTS.md) brings people and AI tools up to speed: how the app works, the rules, and how to get a change into `main`. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains how the parts fit together.

## Help wanted

Help is welcome, also from people who are new to open source. Start with a [good first issue](https://github.com/Reeju2019/health-tracker/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) and read [CONTRIBUTING.md](CONTRIBUTING.md). Found a bug, or missing something? [Open an issue](https://github.com/Reeju2019/health-tracker/issues/new/choose).

## Built with

React, TypeScript, Vite, [Capacitor](https://capacitorjs.com) (MIT), [PDF.js](https://mozilla.github.io/pdf.js/) (Apache 2.0) and the Overpass font (SIL Open Font License 1.1).

## License

[MIT](LICENSE). The libraries and font above keep their own licenses.
