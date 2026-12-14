import './styles/tokens.css';
import './styles/components.css';
import { type RouteMatch, matchRoute, subscribeRouter } from './lib/router.js';
import {
  renderCustomerAccount,
  renderCustomerCard,
  renderCustomerHistory,
  renderCustomerLogin,
} from './pages/customer.js';

function renderApp(route: RouteMatch): void {
  const app = document.querySelector<HTMLDivElement>('#app');
  if (!app) return;

  switch (route.name) {
    case 'customer-login':
      renderCustomerLogin(app, route);
      break;
    case 'customer-kartu':
      void renderCustomerCard(app);
      break;
    case 'customer-riwayat':
      void renderCustomerHistory(app);
      break;
    case 'customer-akun':
      void renderCustomerAccount(app);
      break;
    default:
      app.innerHTML = `
        <main class="min-h-screen flex items-center justify-center p-6">
          <div class="card-surface p-6 max-w-sm w-full text-center space-y-2">
            <img src="/assets/logo.png" alt="Zapatocare" class="w-12 h-12 mx-auto rounded-full" />
            <h1 class="text-base font-semibold">Halaman Owner &amp; Admin</h1>
            <p class="text-xs text-[var(--color-neutral-500)]">Akan diimplementasikan pada Task 13–14 (${route.pathname}).</p>
          </div>
        </main>
      `;
  }
}

subscribeRouter((route) => renderApp(route));
renderApp(matchRoute());
