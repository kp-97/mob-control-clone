# Mob Rush — Ad-Free Mob Control Clone

An offline, 100% ad-free Mob Control clone built with TypeScript, HTML5 Canvas, and Capacitor for Android.

## Features
- **Zero ads, zero timers, zero paywalls**
- Drag-to-aim auto-firing cannon with chargeable **Champion** giant
- Static & moving multiplier gates (`×2`, `×3`, `×4`, `+N`, and hazard gates)
- Moving obstacles, speed-boost pads, multi-tower arenas, Boss Forts, and **Endless Rush** mode
- Local progression: upgrade **Fire Rate**, **Mob Strength**, and **Champion Charge**, and unlock Cannons (**Classic**, **Gatling**, **Twin Barrel**, **Titan**) & Mob Squads (**Trooper**, **Sprinter**, **Vanguard**)

## Download Android APK
Go to the **Releases** tab on GitHub and download `mob-rush-v*.apk` directly to your Android phone.

## Local Development
```bash
npm install
npm run dev
```

## Cutting a New APK Release
Tag and push any `v*` tag (or trigger the **Build & Release Android APK** workflow manually in GitHub Actions):
```bash
git tag v1.0.1
git push origin v1.0.1
```
