import './style.css';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { sfx } from './audio';
import { GameEngine, type HudSnapshot } from './engine';
import { CANNONS, loadSave, MOB_UNITS, persistSave, upgradeCost } from './storage';
import type { GameResult, SaveState } from './types';

// Configure native status bar on Android
if (Capacitor.isNativePlatform()) {
  void StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
  void StatusBar.setOverlaysWebView({ overlay: true }).catch(() => {});
}

const save: SaveState = loadSave();
sfx.setMuted(save.muted);

// DOM elements
const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const hud = document.getElementById('hud') as HTMLDivElement;
const homeOverlay = document.getElementById('home-overlay') as HTMLDivElement;
const pauseOverlay = document.getElementById('pause-overlay') as HTMLDivElement;
const resultOverlay = document.getElementById('result-overlay') as HTMLDivElement;

const hudLevel = document.getElementById('hud-level') as HTMLSpanElement;
const hudTowerFill = document.getElementById('hud-tower-fill') as HTMLDivElement;
const hudStageLabel = document.getElementById('hud-stage-label') as HTMLDivElement;
const hudCoins = document.getElementById('hud-coins') as HTMLSpanElement;
const hudChampPct = document.getElementById('hud-champ-pct') as HTMLSpanElement;
const hudChampFill = document.getElementById('hud-champ-fill') as HTMLDivElement;
const btnChamp = document.getElementById('btn-champ') as HTMLButtonElement;

const homeCoins = document.getElementById('home-coins') as HTMLSpanElement;
const homeStars = document.getElementById('home-stars') as HTMLSpanElement;
const homeLevel = document.getElementById('home-level') as HTMLSpanElement;
const homeModeTag = document.getElementById('home-mode-tag') as HTMLSpanElement;
const btnPlay = document.getElementById('btn-play') as HTMLButtonElement;
const btnEndless = document.getElementById('btn-endless') as HTMLButtonElement;
const btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
const upgradeList = document.getElementById('upgrade-list') as HTMLDivElement;
const cannonChoices = document.getElementById('cannon-choices') as HTMLDivElement;
const mobChoices = document.getElementById('mob-choices') as HTMLDivElement;

const resultBadge = document.getElementById('result-badge') as HTMLDivElement;
const resultTitle = document.getElementById('result-title') as HTMLHeadingElement;
const resultCoins = document.getElementById('result-coins') as HTMLElement;
const resultMobs = document.getElementById('result-mobs') as HTMLElement;
const resultPeak = document.getElementById('result-peak') as HTMLElement;
const btnNext = document.getElementById('btn-next') as HTMLButtonElement;

let currentEndless = false;

function handleHud(snap: HudSnapshot): void {
  hudLevel.textContent = currentEndless ? '∞' : String(snap.level);
  hudTowerFill.style.width = `${snap.towerPct}%`;
  hudStageLabel.textContent = snap.stageLabel;
  hudCoins.textContent = String(snap.coins);
  hudChampPct.textContent = `${snap.champPct}%`;
  hudChampFill.style.width = `${snap.champPct}%`;
  btnChamp.disabled = !snap.champReady;
}

function handleResult(res: GameResult): void {
  hud.classList.add('hidden');
  save.coins += res.coinsEarned;
  if (res.endless) {
    if (res.score > save.endlessBest) save.endlessBest = res.score;
  } else if (res.won) {
    save.level += 1;
    save.stars += 3;
  }
  persistSave(save);

  resultBadge.textContent = res.endless ? 'ENDLESS RUN' : res.won ? 'VICTORY' : 'DEFEAT';
  resultBadge.classList.toggle('defeat', !res.won && !res.endless);
  resultTitle.textContent = res.endless
    ? `SCORE: ${res.score}`
    : res.won
    ? 'BASE DESTROYED!'
    : 'OVERRUN!';
  resultCoins.textContent = `+${res.coinsEarned}`;
  resultMobs.textContent = String(res.mobsDeployed);
  resultPeak.textContent = `${res.peakMobs} mobs`;
  btnNext.textContent = res.endless
    ? 'RUN AGAIN'
    : res.won
    ? `PLAY LEVEL ${save.level}`
    : 'RETRY LEVEL';

  resultOverlay.classList.remove('hidden');
}

const engine = new GameEngine(canvas, save, handleHud, handleResult);

function renderHome(): void {
  homeCoins.textContent = String(save.coins);
  homeStars.textContent = String(save.stars);
  homeLevel.textContent = String(save.level);
  homeModeTag.textContent = save.level % 5 === 0 ? '• BOSS FORT' : '';
  btnPlay.textContent = `PLAY LEVEL ${save.level}`;
  btnEndless.textContent =
    save.endlessBest > 0 ? `ENDLESS RUSH (BEST ${save.endlessBest})` : 'ENDLESS RUSH';
  btnMute.textContent = save.muted ? '🔇' : '🔊';

  // Upgrades
  const upgradeDefs: {
    key: keyof SaveState['upgrades'];
    name: string;
    desc: string;
  }[] = [
    {
      key: 'fireRate',
      name: 'Fire Rate',
      desc: `Lv.${save.upgrades.fireRate} • +${(save.upgrades.fireRate - 1) * 14}% speed`,
    },
    {
      key: 'mobPower',
      name: 'Mob Strength',
      desc: `Lv.${save.upgrades.mobPower} • +${(save.upgrades.mobPower - 1) * 16}% HP & DMG`,
    },
    {
      key: 'champCharge',
      name: 'Champion Charge',
      desc: `Lv.${save.upgrades.champCharge} • +${(save.upgrades.champCharge - 1) * 15}% faster`,
    },
  ];

  upgradeList.innerHTML = '';
  for (const u of upgradeDefs) {
    const cost = upgradeCost(save.upgrades[u.key]);
    const item = document.createElement('div');
    item.className = 'upgrade-item';
    item.innerHTML = `
      <div class="upgrade-info">
        <h3>${u.name}</h3>
        <p>${u.desc}</p>
      </div>
      <button class="buy-btn" ${save.coins < cost ? 'disabled' : ''}>${cost}</button>
    `;
    const btn = item.querySelector('button')!;
    btn.addEventListener('click', () => {
      if (save.coins < cost) return;
      save.coins -= cost;
      save.upgrades[u.key] += 1;
      persistSave(save);
      engine.setSave(save);
      sfx.upgrade();
      renderHome();
    });
    upgradeList.appendChild(item);
  }

  // Cannons
  cannonChoices.innerHTML = '';
  for (const c of CANNONS) {
    const owned = save.unlockedCannons.includes(c.id);
    const selected = save.selectedCannon === c.id;
    const card = document.createElement('button');
    card.className = `choice-card ${selected ? 'selected' : ''}`;
    card.innerHTML = `
      <div class="choice-name">
        <span>${c.name}</span>
        <span class="choice-tag ${owned ? 'owned' : ''}">${
      selected ? 'ACTIVE' : owned ? 'OWNED' : `${c.cost}`
    }</span>
      </div>
      <div class="choice-desc">${c.desc}</div>
    `;
    card.addEventListener('click', () => {
      if (owned) {
        save.selectedCannon = c.id;
      } else if (save.coins >= c.cost) {
        save.coins -= c.cost;
        save.unlockedCannons.push(c.id);
        save.selectedCannon = c.id;
        sfx.upgrade();
      } else {
        return;
      }
      persistSave(save);
      engine.setSave(save);
      renderHome();
    });
    cannonChoices.appendChild(card);
  }

  // Mob Squads
  mobChoices.innerHTML = '';
  for (const m of MOB_UNITS) {
    const owned = save.unlockedMobs.includes(m.id);
    const selected = save.selectedMob === m.id;
    const card = document.createElement('button');
    card.className = `choice-card ${selected ? 'selected' : ''}`;
    card.innerHTML = `
      <div class="choice-name">
        <span>${m.name}</span>
        <span class="choice-tag ${owned ? 'owned' : ''}">${
      selected ? 'ACTIVE' : owned ? 'OWNED' : `${m.cost}`
    }</span>
      </div>
      <div class="choice-desc">${m.desc}</div>
    `;
    card.addEventListener('click', () => {
      if (owned) {
        save.selectedMob = m.id;
      } else if (save.coins >= m.cost) {
        save.coins -= m.cost;
        save.unlockedMobs.push(m.id);
        save.selectedMob = m.id;
        sfx.upgrade();
      } else {
        return;
      }
      persistSave(save);
      engine.setSave(save);
      renderHome();
    });
    mobChoices.appendChild(card);
  }
}

function startRun(endless: boolean): void {
  currentEndless = endless;
  homeOverlay.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  resultOverlay.classList.add('hidden');
  hud.classList.remove('hidden');
  engine.setSave(save);
  engine.startLevel(save.level, endless);
}

// Tabs
document.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.tab;
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${target}`)?.classList.add('active');
  });
});

// Buttons
btnPlay.addEventListener('click', () => startRun(false));
btnEndless.addEventListener('click', () => startRun(true));
btnChamp.addEventListener('click', () => engine.launchChampion());

btnMute.addEventListener('click', () => {
  save.muted = !save.muted;
  sfx.setMuted(save.muted);
  persistSave(save);
  renderHome();
});

document.getElementById('btn-pause')!.addEventListener('click', () => {
  engine.setPaused(true);
  pauseOverlay.classList.remove('hidden');
});

document.getElementById('btn-resume')!.addEventListener('click', () => {
  pauseOverlay.classList.add('hidden');
  engine.setPaused(false);
});

document.getElementById('btn-restart')!.addEventListener('click', () => {
  startRun(currentEndless);
});

document.getElementById('btn-quit')!.addEventListener('click', () => {
  engine.stop();
  pauseOverlay.classList.add('hidden');
  hud.classList.add('hidden');
  renderHome();
  homeOverlay.classList.remove('hidden');
});

btnNext.addEventListener('click', () => startRun(currentEndless));

document.getElementById('btn-home')!.addEventListener('click', () => {
  resultOverlay.classList.add('hidden');
  renderHome();
  homeOverlay.classList.remove('hidden');
});

renderHome();
