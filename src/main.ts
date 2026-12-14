import './styles/tokens.css';
import './styles/components.css';
import { type RouteMatch, isDesktopViewport, matchRoute, subscribeRouter } from './lib/router.js';
import {
  renderCustomerAccount,
  renderCustomerCard,
  renderCustomerHistory,
  renderCustomerLogin,
} from './pages/customer.js';
import { renderOwnerHome, renderOwnerLogin, renderOwnerScan } from './pages/owner-auth-home.js';
import {
  renderDesktopDashboard,
  renderDesktopLogin,
  renderDesktopMemberDetail,
  renderDesktopMembers,
  renderDesktopReminders,
  renderDesktopSettings,
} from './pages/owner-desktop.js';
import {
  renderOwnerMemberDetail,
  renderOwnerMemberNew,
  renderOwnerMembersList,
  renderOwnerReminders,
  renderOwnerSettings,
  renderOwnerTransaksi,
} from './pages/owner-members.js';

let cleanupActiveScreen: (() => void) | null = null;
let lastDesktopMode = isDesktopViewport();

function renderApp(route: RouteMatch): void {
  const app = document.querySelector<HTMLDivElement>('#app');
  if (!app) return;

  if (cleanupActiveScreen) {
    cleanupActiveScreen();
    cleanupActiveScreen = null;
  }

  const desktop = isDesktopViewport();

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
    case 'owner-login':
      if (desktop) renderDesktopLogin(app);
      else renderOwnerLogin(app);
      break;
    case 'owner-home':
      if (desktop) void renderDesktopDashboard(app);
      else void renderOwnerHome(app);
      break;
    case 'owner-scan':
      cleanupActiveScreen = renderOwnerScan(app);
      break;
    case 'owner-members':
      if (desktop) void renderDesktopMembers(app);
      else void renderOwnerMembersList(app);
      break;
    case 'owner-member-new':
      if (desktop) void renderDesktopMembers(app);
      else renderOwnerMemberNew(app);
      break;
    case 'owner-member-detail':
      if (desktop) void renderDesktopMemberDetail(app, route.params.kode ?? '');
      else void renderOwnerMemberDetail(app, route.params.kode ?? '');
      break;
    case 'owner-transaksi':
      if (desktop) void renderDesktopMemberDetail(app, route.params.kode ?? '', true);
      else void renderOwnerTransaksi(app, route.params.kode ?? '');
      break;
    case 'owner-pengingat':
      if (desktop) void renderDesktopReminders(app);
      else void renderOwnerReminders(app);
      break;
    case 'owner-pengaturan':
      if (desktop) void renderDesktopSettings(app);
      else void renderOwnerSettings(app);
      break;
  }
}

window.addEventListener('resize', () => {
  const nextDesktop = isDesktopViewport();
  if (nextDesktop !== lastDesktopMode) {
    lastDesktopMode = nextDesktop;
    renderApp(matchRoute());
  }
});

subscribeRouter((route) => renderApp(route));
renderApp(matchRoute());

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}
