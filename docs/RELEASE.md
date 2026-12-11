# Release build — Pocket Spend APK for Seeker (sideload)

Builds a **signed** release APK from the template build (Expo dev-client app).
No Expo account is required — local gradle only.

## 0. Prerequisites (already on the PC)

- JDK (bundled JBR: `C:\Program Files\Android\Android Studio\jbr`), Android SDK, `adb`.
- The working app at `C:\a` (all patches applied).
- Backend deployed (see docs/DEPLOY.md) — you need its URL for the bundle-time env.
- Your GitHub account (for the release asset).

## 1. Point the app at the production backend

```powershell
$env:EXPO_PUBLIC_BACKEND_BASE_URL = "https://<you>.alwaysdata.net"
```

This is inlined into the JS bundle at build time. (Omit for emulator dev, where
the default `http://10.0.2.2:8787` is used.)

## 2. Identity edits in `C:\a\app.json`

Set:

```json
"name": "Pocket Spend",
"scheme": "pocketspend",
"android": { "package": "com.pocketspend", "blockedPermissions": ["android.permission.SYSTEM_ALERT_WINDOW"] }
```

(Keep `version: "3.0.0"` and the rest.)

## 3. Create the release keystore (once — keep the file safe)

```powershell
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
& "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -v `
  -keystore "C:\a\pocketspend-release.keystore" `
  -alias pocketspend -keyalg RSA -keysize 2048 -validity 10000 `
  -dname "CN=Pocket Spend, O=Pocket Spend, C=NG"
```

Choose a strong storepass/keypass — you will need it on every rebuild, and it
is **not** committed (`*.keystore` is gitignored). Put it in a password
manager. If you lose it, future updates can't be signed with the same key.

## 4. Prebuild + signing config

```powershell
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
cd C:\a
npx expo prebuild -p android --clean
```

Then edit `C:\a\android\app\build.gradle`:

1. Copy `pocketspend-release.keystore` into `C:\a\android\app\`.
2. Under `android { signingConfigs { … } }` add:

```groovy
release {
    storeFile file('pocketspend-release.keystore')
    storePassword System.getenv("PS_STORE_PASS") ?: 'fallback-not-committed'
    keyAlias 'pocketspend'
    keyPassword System.getenv("PS_KEY_PASS") ?: 'fallback-not-committed'
}
```

…and under `buildTypes { release { … } }`:

```groovy
signingConfig signingConfigs.release
minifyEnabled false
```

Export passwords just for the build (not written to disk):

```powershell
$env:PS_STORE_PASS = "<your storepass>"
$env:PS_KEY_PASS = "<your keypass>"
```

## 5. Build

```powershell
cd C:\a\android
.\gradlew.bat assembleRelease
```

APK lands at `C:\a\android\app\build\outputs\apk\release\app-release.apk`
(~60–90 MB). Sanity check:

```powershell
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
& "$env:JAVA_HOME\bin\apksigner.bat" verify --verbose app-release.apk
```

## 6. Install and verify on the emulator (sideload)

```powershell
adb install -r android\app\build\outputs\apk\release\app-release.apk
```

Launch **Pocket Spend** — it talks to the alwaysdata backend, not your PC.
Fake Wallet session is fresh: connect again, create a $5 request, pay it,
expect **✓ Payment verified on-chain**.

For a Seeker, the same APK installs via `adb install` (or dApp Store later).

## 7. GitHub Release

Tag `v3.0.0`, upload `app-release.apk`, paste the checklist from
docs/DEMO_SCRIPT.md into the release notes, and link the release from the
README (hackathon requirement).

## Honest notes

- `minifyEnabled false` — keeps the build simple and predictable; Hermes bytecode ships as-is.
- The release APK is **unsigned-debug free** but sideloaded; dApp Store distribution would need store packaging + store account.
- Never commit the keystore or passwords. `*.keystore`, `*.jks` are gitignored.
