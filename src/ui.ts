import type { Upgrade } from './upgrades';

export interface RunSummary {
  time: string;
  level: number;
  kills: number;
  best: string;
  newBest: boolean;
}

/** DOM overlays (title, level-up cards, pause, game over) drawn above the canvas. */
export class Overlay {
  private onAction: ((action: string, index: number) => void) | null = null;

  constructor(private readonly root: HTMLElement) {
    root.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
      if (!el || !this.onAction) return;
      this.onAction(el.dataset.action ?? '', Number(el.dataset.index ?? -1));
    });
  }

  hide(): void {
    this.root.hidden = true;
    this.root.replaceChildren();
    this.onAction = null;
  }

  title(best: string | null, onStart: () => void): void {
    this.show(
      `<div class="panel">
        <h1>Progressive Overload</h1>
        <p class="tag">Survive the set. Every minute gets heavier.</p>
        <ul class="controls">
          <li><kbd>WASD</kbd> or arrows to move &middot; drag anywhere on touch screens</li>
          <li>You throw plates at the nearest threat automatically</li>
          <li>Grab protein to level up, then pick an upgrade</li>
          <li><kbd>P</kbd> pause &middot; <kbd>M</kbd> mute</li>
        </ul>
        ${best ? `<p class="best">Best set: <strong>${best}</strong></p>` : ''}
        <button class="primary" data-action="start" autofocus>Start set</button>
      </div>`,
      (action) => { if (action === 'start') onStart(); },
    );
  }

  levelUp(choices: readonly Upgrade[], levels: Readonly<Record<string, number>>, onPick: (index: number) => void): void {
    const cards = choices
      .map((c, i) => {
        const next = (levels[c.id] ?? 0) + 1;
        return `<button class="card" data-action="pick" data-index="${i}">
          <span class="key">${i + 1}</span>
          <strong>${escapeHtml(c.name)}</strong>
          <span class="lvl">Lv ${next} / ${c.maxLevel}</span>
          <span class="desc">${escapeHtml(c.describe(next))}</span>
        </button>`;
      })
      .join('');
    this.show(
      `<div class="panel wide">
        <h2>Level up</h2>
        <p class="tag">Pick one &middot; press 1&ndash;${choices.length} or tap</p>
        <div class="cards">${cards}</div>
      </div>`,
      (action, index) => { if (action === 'pick') onPick(index); },
    );
  }

  paused(onResume: () => void): void {
    this.show(
      `<div class="panel">
        <h2>Paused</h2>
        <button class="primary" data-action="resume">Resume</button>
      </div>`,
      (action) => { if (action === 'resume') onResume(); },
    );
  }

  gameOver(s: RunSummary, onRestart: () => void): void {
    this.show(
      `<div class="panel">
        <h2>Set failed</h2>
        <div class="stats">
          <div><span>Time</span><strong>${s.time}</strong></div>
          <div><span>Level</span><strong>${s.level}</strong></div>
          <div><span>KOs</span><strong>${s.kills}</strong></div>
        </div>
        <p class="best">${s.newBest ? 'New personal record!' : `Best set: <strong>${s.best}</strong>`}</p>
        <button class="primary" data-action="restart">Go again</button>
      </div>`,
      (action) => { if (action === 'restart') onRestart(); },
    );
  }

  private show(html: string, onAction: (action: string, index: number) => void): void {
    this.root.innerHTML = html;
    this.root.hidden = false;
    this.onAction = onAction;
    this.root.querySelector<HTMLElement>('[autofocus], button')?.focus();
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
