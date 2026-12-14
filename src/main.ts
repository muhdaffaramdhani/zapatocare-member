import './styles/tokens.css';
import './styles/components.css';
import { matchRoute, subscribeRouter } from './lib/router.js';

function renderPlaceholder(): void {
  const app = document.querySelector<HTMLDivElement>('#app');
  if (!app) return;
  const route = matchRoute();
  app.innerHTML = `
    <main class="min-h-screen flex items-center justify-center p-6">
      <div class="card-surface p-6 max-w-sm w-full text-center space-y-3">
        <img src="/assets/logo.png" alt="Zapatocare" class="w-14 h-14 mx-auto rounded-full" />
        <h1 class="text-lg font-semibold">Zapatocare Member</h1>
        <p class="text-sm text-[var(--color-neutral-500)]">Rute aktif: <span class="font-mono-tabular">${route.pathname}</span></p>
      </div>
    </main>
  `;
}

subscribeRouter(() => renderPlaceholder());
renderPlaceholder();
