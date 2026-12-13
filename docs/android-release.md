# Suryakranti Android release

The Android project opens the deployed Suryakranti PWA as a Trusted Web Activity using Google’s Android Browser Helper. The same web release serves browser and Android users. The app targets Android 16 (API 36) and supports Android 7.0 (API 24) and newer. A compatible browser and verified HTTPS origin are required for the app window without an address bar. [Trusted Web Activity integration](https://developer.chrome.com/docs/android/trusted-web-activity/integration-guide/) · [Google Play target API requirements](https://developer.android.com/google/play/requirements/target-sdk)

## Build and preview

Install JDK 17 and use the Android SDK Manager to install Android SDK Platform 36, Build Tools 35.0.0 and Platform Tools. Set `JAVA_HOME` and `ANDROID_HOME` to their installation locations. The Gradle wrapper pins Gradle 8.13 and verifies the download checksum. Android Studio can open the `android` directory directly. [Android Gradle Plugin compatibility](https://developer.android.com/build/releases/agp-8-13-0-release-notes)

Run the debug build from the repository root on Windows.

```powershell
.\android\gradlew.bat -p android lintDebug assembleDebug
```

Use the shell wrapper on macOS or Linux.

```sh
sh ./android/gradlew -p android lintDebug assembleDebug
```

The debug APK is under `android/build/outputs/apk/debug/`. With no origin configured it points to the reserved `suryakranti.invalid` domain so a compilation check can run without a deployed app. Set `SURYAKRANTI_ANDROID_WEB_ORIGIN` to your reachable staging HTTPS origin and rebuild for device tests. Debug builds append `.debug` to the application ID. Associate that debug ID and `gradlew signingReport`’s debug certificate only on the staging domain.

The [Verify Android workflow](../.github/workflows/android.yml) runs the same lint and debug compilation checks on GitHub's Ubuntu Android SDK image. The run publishes a debug APK artifact for three days. Builds triggered by source changes use the reserved preview origin and can be checked for packaging. Once the workflow is on the repository's default branch, start it manually with the staging HTTPS origin to get an APK for handset testing. The debug build needs its own site association for a full-screen Trusted Web Activity.

## Build a signed App Bundle

Deploy the web app to a stable, owned HTTPS origin with the production configuration and monitored contact details in the [hosted deployment guide](hosted-deployment.md). Choose the permanent Android application ID before registering the app. Set the following in the release process. Keep the upload keystore and passwords in an authorized secret store or outside the checkout.

| Environment variable | Value |
| --- | --- |
| `SURYAKRANTI_ANDROID_WEB_ORIGIN` | The production HTTPS origin alone, as users will open it |
| `SURYAKRANTI_ANDROID_APPLICATION_ID` | The permanent Android application ID registered for this app |
| `SURYAKRANTI_ANDROID_VERSION_CODE` | An integer greater than the previous Play release’s version code |
| `SURYAKRANTI_ANDROID_VERSION_NAME` | The display version, for example `1.0.0` |
| `SURYAKRANTI_ANDROID_KEYSTORE` | Absolute path to the upload keystore |
| `SURYAKRANTI_ANDROID_STORE_PASSWORD` | Upload keystore password |
| `SURYAKRANTI_ANDROID_KEY_ALIAS` | Upload key alias |
| `SURYAKRANTI_ANDROID_KEY_PASSWORD` | Upload key password |

Run `.\android\gradlew.bat -p android bundleRelease` on Windows or `sh ./android/gradlew -p android bundleRelease` on macOS or Linux. The signed `.aab` is under `android/build/outputs/bundle/release/`. Upload it to Play Console’s internal test track and enroll in Play App Signing. Google Play uses a separate app signing certificate for installs. [Play App Signing](https://developer.android.com/studio/publish/app-signing)

## Associate the Android app with the site

1. Copy the [Asset Links template](../android/assetlinks.example.json) to `public/.well-known/assetlinks.json` or publish the equivalent JSON through your production host.
2. Enter the permanent application ID and the SHA-256 fingerprint from the **App signing key certificate** in Play Console. A Play-installed build uses that certificate. A locally installed debug build uses the certificate for its `.debug` application ID.
3. Deploy and confirm the exact origin from `SURYAKRANTI_ANDROID_WEB_ORIGIN` serves `/.well-known/assetlinks.json` over HTTPS with HTTP 200, `application/json`, and no redirect or sign-in requirement. The app provides the reverse website association in its compiled manifest. [Configure website associations](https://developer.android.com/training/app-links/configure-assetlinks)

The verifier checks the deployed response against the public release values.

```text
node android/verify-assetlinks.mjs <https-origin> <application-id> <Play-app-signing-SHA-256>
```

After installing from the internal test track on Android 12 or later, run `adb shell pm verify-app-links --re-verify <application-id>` and `adb shell pm get-app-links <application-id>`. Allow time for verification, then check for the `verified` state. Launch from the app icon and open a link to `/map` from outside the app. If a browser address bar appears for the app’s own domain, check origin, signing fingerprint and browser support before promotion. [Troubleshoot App Links](https://developer.android.com/training/app-links/troubleshoot)

## Device and Play Console checks

- Install the Play-signed build on real Android devices. Test first launch, back and gesture navigation, external maps and dialler links, camera and microphone permissions, GPS permission denial, large fonts and TalkBack. Exercise the rider flows with weak connectivity, then test offline sync and a web update while signed in.
- Prepare the app title, short and full descriptions, app icon, feature graphic and screenshots from the tested release. Give reviewers working access to any required sign-in or staff-only flows using dedicated review identities. [Store listing](https://support.google.com/googleplay/android-developer/answer/9859152) · [Preview assets](https://support.google.com/googleplay/android-developer/answer/9866151) · [Review access and app content](https://support.google.com/googleplay/android-developer/answer/9859455)
- Publish the reviewed privacy policy and website account-deletion URL and complete Data safety based on deployed behavior, including maps, voice, sign-in and fulfilment providers. Account for browser URL handoffs by Android Browser Helper. Test the deletion process with a disposable account. [Google Play user data policy](https://support.google.com/googleplay/android-developer/answer/18265346) · [Account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111) · [Android Browser Helper data disclosure](https://github.com/GoogleChrome/android-browser-helper#information-for-google-plays-data-disclosure-requirements)
- Check the Console’s testing requirements for your account. Personal accounts created after 13 November 2023 need a closed test with at least 12 testers opted in continuously for 14 days before they can apply for production access. Review the Play pre-launch report before moving to production. [Testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465)
