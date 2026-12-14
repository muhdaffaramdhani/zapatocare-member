import { navigate } from '../lib/router.js';

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 11) return 'Selamat pagi';
  if (hour < 15) return 'Selamat siang';
  if (hour < 18) return 'Selamat sore';
  return 'Selamat malam';
}

export function renderLogoLockup(subtitle = 'Sneaker & shoe laundry'): string {
  return `
    <div class="flex items-center gap-3">
      <img src="/assets/logo.png" alt="Zapatocare" class="w-10 h-10 rounded-full object-cover shrink-0" />
      <div class="leading-tight">
        <div class="text-base font-semibold tracking-tight">
          <span class="text-[var(--color-neutral-900)]">Zapato</span><span class="text-[var(--color-primary-500)]">care</span>
        </div>
        <div class="text-xs font-medium text-[var(--color-primary-600)]">${escapeHtml(subtitle)}</div>
      </div>
    </div>
  `;
}

export function renderCustomerTabBar(active: 'kartu' | 'riwayat' | 'akun'): string {
  const items: Array<{ id: 'kartu' | 'riwayat' | 'akun'; label: string; path: string; icon: string }> = [
    {
      id: 'kartu',
      label: 'Kartu',
      path: '/kartu',
      icon: `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18"/></svg>`,
    },
    {
      id: 'riwayat',
      label: 'Riwayat',
      path: '/riwayat',
      icon: `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M12 8v4l3 3"/><circle cx="12" cy="12" r="9"/></svg>`,
    },
    {
      id: 'akun',
      label: 'Akun',
      path: '/akun',
      icon: `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-4 14.5-4 16 0"/></svg>`,
    },
  ];

  return `
    <nav aria-label="Navigasi Pelanggan" class="fixed bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-32px)] max-w-[390px] z-30">
      <div class="glass-blur elevation-3 border border-[var(--color-neutral-100)] rounded-[var(--radius-full)] px-2 py-1.5 flex items-center justify-around">
        ${items
          .map((item) => {
            const isActive = item.id === active;
            return `
              <button
                type="button"
                data-nav="${item.path}"
                class="min-h-[44px] flex-1 flex flex-col items-center justify-center gap-0.5 rounded-[var(--radius-full)] text-[11px] font-semibold transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[var(--color-primary-50)] text-[var(--color-primary-600)]'
                    : 'text-[var(--color-neutral-500)] hover:text-[var(--color-neutral-900)]'
                }"
              >
                ${item.icon}
                <span>${item.label}</span>
              </button>
            `;
          })
          .join('')}
      </div>
    </nav>
  `;
}

export function bindNavButtons(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('[data-nav]').forEach((el) => {
    el.addEventListener('click', () => {
      const target = el.getAttribute('data-nav');
      if (target) navigate(target);
    });
  });
}

/**
 * Merender input PIN 6 digit (1 input tersembunyi/aksesibel dengan 6 kotak visual agar nyaman di mobile & desktop).
 */
export function renderPinBoxesHtml(inputId: string, label: string): string {
  return `
    <div class="space-y-2">
      <label for="${inputId}" class="block text-xs font-semibold text-[var(--color-neutral-900)]">${escapeHtml(label)}</label>
      <div class="relative">
        <input
          id="${inputId}"
          type="password"
          inputmode="numeric"
          pattern="[0-9]*"
          maxlength="6"
          autocomplete="one-time-code"
          class="peer absolute inset-0 w-full h-14 opacity-0 cursor-pointer z-10"
        />
        <div class="grid grid-cols-6 gap-2" data-pin-boxes="${inputId}">
          ${Array.from({ length: 6 })
            .map(
              () =>
                `<div class="h-14 rounded-[var(--radius-md)] border border-[var(--color-neutral-200)] bg-[var(--color-neutral-0)] flex items-center justify-center text-lg font-bold font-mono-tabular shadow-xs transition-all"></div>`
            )
            .join('')}
        </div>
      </div>
    </div>
  `;
}

export function wirePinBoxes(root: HTMLElement, inputId: string, onChange?: (val: string) => void): HTMLInputElement | null {
  const input = root.querySelector<HTMLInputElement>(`#${inputId}`);
  const boxesWrap = root.querySelector<HTMLElement>(`[data-pin-boxes="${inputId}"]`);
  if (!input || !boxesWrap) return null;

  const boxes = Array.from(boxesWrap.children) as HTMLElement[];

  const sync = () => {
    const clean = input.value.replace(/\D/g, '').slice(0, 6);
    if (input.value !== clean) input.value = clean;
    const focused = document.activeElement === input;
    boxes.forEach((box, idx) => {
      const filled = idx < clean.length;
      const isCurrent = focused && idx === Math.min(clean.length, 5);
      box.textContent = filled ? '●' : '';
      box.className = `h-14 rounded-[var(--radius-md)] border flex items-center justify-center text-lg font-bold font-mono-tabular shadow-xs transition-all ${
        isCurrent
          ? 'border-[var(--color-primary-500)] ring-2 ring-[var(--color-primary-100)] bg-[var(--color-neutral-0)]'
          : filled
            ? 'border-[var(--color-neutral-900)] bg-[var(--color-neutral-0)]'
            : 'border-[var(--color-neutral-200)] bg-[var(--color-neutral-0)]'
      }`;
    });
    onChange?.(clean);
  };

  input.addEventListener('input', sync);
  input.addEventListener('focus', sync);
  input.addEventListener('blur', sync);
  sync();
  return input;
}
