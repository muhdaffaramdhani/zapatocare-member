import './styles/tokens.css';
import './styles/components.css';
import { type RouteMatch, matchRoute, subscribeRouter } from './lib/router.js';
import {
  renderCustomerAccount,
  renderCustomerCard,
  renderCustomerHistory,
  renderCustomerLogin,
} from './pages/customer.js';
import { renderOwnerHome, renderOwnerLogin, renderOwnerScan } from './pages/owner-auth-home.js';
import {
  renderOwnerMemberDetail,
  renderOwnerMemberNew,
  renderOwnerMembersList,
  renderOwnerReminders,
  renderOwnerSettings,
  renderOwnerTransaksi,
} from './pages/owner-members.js';

let cleanupActiveScreen: (() => void) | null = null;

function renderApp(route: RouteMatch): void {
  const app = document.querySelector<HTMLDivElement>('#app');
  if (!app) return;

  if (cleanupActiveScreen) {
    cleanupActiveScreen();
    cleanupActiveScreen = null;
  }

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
      renderOwnerLogin(app);
      break;
    case 'owner-home':
      void renderOwnerHome(app);
      break;
    case 'owner-scan':
      cleanupActiveScreen = renderOwnerScan(app);
      break;
    case 'owner-members':
      void renderOwnerMembersList(app);
      break;
    case 'owner-member-new':
      renderOwnerMemberNew(app);
      break;
    case 'owner-member-detail':
      void renderOwnerMemberDetail(app, route.params.kode ?? '');
      break;
    case 'owner-transaksi':
      void renderOwnerTransaksi(app, route.params.kode ?? '');
      break;
    case 'owner-pengingat':
      void renderOwnerReminders(app);
      break;
    case 'owner-pengaturan':
      void renderOwnerSettings(app);
      break;
  }
}

subscribeRouter((route) => renderApp(route));
renderApp(matchRoute());
