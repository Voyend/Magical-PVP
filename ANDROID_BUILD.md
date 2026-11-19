# Building the Shattered Sanctum Android APK

This project is pre-configured with **Capacitor** (`capacitor.config.ts`) and a complete native Android project in `/android`.

## Option 1: Build a Downloadable APK in the Cloud (No Android Studio Needed)
1. Push or export this project to a GitHub repository.
2. Open the **Actions** tab in GitHub and select **Build Android APK** (`.github/workflows/build-apk.yml`).
3. Click **Run workflow** (or push to `main`).
4. Once finished (~2 minutes), download **`ShatteredSanctum-Android-APK`** from the workflow run's **Artifacts** section and install `app-debug.apk` on your Android phone and your friend's phone.

## Option 2: Build the APK Locally (Android Studio / Gradle)
Prerequisites: Node.js 20+, Java 21 (JDK), and Android SDK.

```bash
npm install
npm run android:apk
```

The compiled APK will be generated at:
`android/app/build/outputs/apk/debug/app-debug.apk`

To open directly in Android Studio:
```bash
npm run android:sync
npx cap open android
```
Then choose **Build → Build Bundle(s) / APK(s) → Build APK(s)**.

## Playing PvP With a Friend From the APK
- **Solo Duel** works 100% offline directly inside the APK.
- **Online PvP**: Open **LAN PvP Arena** inside the APK — it defaults to the hosted server so you and your friend can immediately create/join a 4-letter Room Code.
- **Local Wi-Fi / LAN PvP**: Run `npm run dev` on any laptop on your Wi-Fi network, enter `http://<laptop-lan-ip>:3000` in the **Arena Server / Wi-Fi LAN Host** field inside the APK's LAN Lobby, tap **Connect**, and duel over your local network!
