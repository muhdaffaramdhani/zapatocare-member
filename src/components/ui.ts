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
      <img src="/assets/logo.png" alt="ZapatoCare" class="w-10 h-10 rounded-full object-cover shrink-0" />
      <div class="leading-tight">
        <div class="text-base font-semibold tracking-tight">
          <span class="text-[var(--color-neutral-900)]">Zapato</span><span class="text-[var(--color-primary-500)]">Care</span>
        </div>
        <div class="text-xs font-medium text-[var(--color-primary-600)]">${escapeHtml(subtitle)}</div>
      </div>
    </div>
  `;
}

let lastCustomerTab: string | null = null;
let lastOwnerTab: string | null = null;

function animateTabThumb(tabbar: HTMLElement | null, lastTab: string | null): string | null {
  if (!tabbar) return lastTab;
  const activeId = tabbar.dataset.activeTab || null;
  if (!activeId) return lastTab;
  const thumb = tabbar.querySelector<HTMLElement>('[data-tab-thumb]');
  const targetBtn = tabbar.querySelector<HTMLElement>(`[data-tab-id="${activeId}"]`);
  const prevBtn = lastTab ? tabbar.querySelector<HTMLElement>(`[data-tab-id="${lastTab}"]`) : null;

  if (!thumb || !targetBtn) return lastTab;

  if (prevBtn && prevBtn !== targetBtn) {
    thumb.style.transition = 'none';
    thumb.style.width = `${prevBtn.offsetWidth}px`;
    thumb.style.transform = `translateX(${prevBtn.offsetLeft}px)`;
    // Force layout before enabling transition so mobile browsers always slide smoothly
    void thumb.offsetWidth;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        thumb.style.transition = '';
        thumb.style.width = `${targetBtn.offsetWidth}px`;
        thumb.style.transform = `translateX(${targetBtn.offsetLeft}px)`;
      });
    });
  } else {
    thumb.style.transition = 'none';
    thumb.style.width = `${targetBtn.offsetWidth}px`;
    thumb.style.transform = `translateX(${targetBtn.offsetLeft}px)`;
    requestAnimationFrame(() => {
      thumb.style.transition = '';
    });
  }

  return activeId;
}

export function renderCustomerTabBar(active: 'kartu' | 'riwayat' | 'akun'): string {
  const activeTab: 'kartu' | 'riwayat' = active === 'riwayat' ? 'riwayat' : 'kartu';
  const items: Array<{ id: 'kartu' | 'riwayat'; label: string; path: string; icon: string }> = [
    {
      id: 'kartu',
      label: 'Kartu Member',
      path: '/kartu',
      icon: `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18"/></svg>`,
    },
    {
      id: 'riwayat',
      label: 'Riwayat',
      path: '/riwayat',
      icon: `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/></svg>`,
    },
  ];

  return `
    <nav aria-label="Navigasi Pelanggan" class="fixed bottom-5 left-1/2 -translate-x-1/2 z-30">
      <div id="customer-tabbar" data-active-tab="${activeTab}" class="relative bg-white/95 backdrop-blur-md border border-[var(--color-neutral-200)] rounded-full p-1.5 shadow-[0_12px_32px_-8px_rgba(24,24,27,0.16)] inline-flex items-center gap-1.5">
        <span data-tab-thumb class="absolute top-1.5 bottom-1.5 left-0 rounded-full bg-[var(--color-primary-600)] shadow-sm transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-none"></span>
        ${items
          .map((item) => {
            const isActive = item.id === activeTab;
            return `
              <button
                type="button"
                data-nav="${item.path}"
                data-tab-id="${item.id}"
                aria-label="${item.label}"
                class="relative z-10 w-14 h-11 rounded-full flex items-center justify-center transition-colors duration-200 cursor-pointer ${
                  isActive
                    ? 'text-white'
                    : 'text-[var(--color-neutral-600)] hover:text-[var(--color-neutral-900)]'
                }"
              >
                ${item.icon}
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

  lastCustomerTab = animateTabThumb(root.querySelector<HTMLElement>('#customer-tabbar'), lastCustomerTab);
  lastOwnerTab = animateTabThumb(root.querySelector<HTMLElement>('#owner-tabbar'), lastOwnerTab);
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

export interface CustomSelectOption {
  value: string;
  label: string;
  tone?: 'neutral' | 'success' | 'danger' | 'amber';
}

export function renderCustomSelectHtml(
  id: string,
  options: CustomSelectOption[],
  selectedValue: string,
  extraAttr = ''
): string {
  const current = options.find((o) => o.value === selectedValue) ?? options[0];
  const dotColor = (tone?: CustomSelectOption['tone']) => {
    if (tone === 'success') return 'bg-emerald-500';
    if (tone === 'danger') return 'bg-red-500';
    if (tone === 'amber') return 'bg-amber-500';
    return 'bg-[var(--color-primary-500)]';
  };

  return `
    <div class="relative inline-block" data-custom-select="${id}" ${extraAttr}>
      <button
        type="button"
        data-cs-trigger
        class="min-h-[38px] pl-3.5 pr-3 py-1.5 rounded-full bg-white border border-[var(--color-neutral-200)] hover:border-[var(--color-neutral-300,#a1a1aa)] text-xs font-semibold text-[var(--color-neutral-900)] flex items-center gap-2 shadow-xs cursor-pointer transition-all"
      >
        <span class="w-2 h-2 rounded-full ${dotColor(current?.tone)}" data-cs-dot></span>
        <span data-cs-label>${escapeHtml(current?.label ?? '')}</span>
        <svg class="w-3.5 h-3.5 text-[var(--color-neutral-500)] transition-transform" data-cs-chevron fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>
      </button>
      <div
        data-cs-menu
        class="hidden absolute right-0 mt-1.5 w-44 rounded-[16px] bg-white border border-[var(--color-neutral-100)] shadow-[0_12px_32px_-4px_rgba(24,24,27,0.12)] p-1.5 z-40"
      >
        ${options
          .map((opt) => {
            const active = opt.value === selectedValue;
            return `
              <button
                type="button"
                data-cs-option="${escapeHtml(opt.value)}"
                class="w-full px-3 py-2 rounded-[10px] text-left text-xs font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--color-primary-50)] text-[var(--color-primary-700)] font-semibold'
                    : 'text-[var(--color-neutral-700,#3f3f46)] hover:bg-[var(--color-neutral-50)]'
                }"
              >
                <span class="flex items-center gap-2">
                  <span class="w-2 h-2 rounded-full ${dotColor(opt.tone)}"></span>
                  <span>${escapeHtml(opt.label)}</span>
                </span>
                ${active ? `<svg class="w-3.5 h-3.5 text-[var(--color-primary-600)]" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path d="M5 13l4 4L19 7"/></svg>` : ''}
              </button>
            `;
          })
          .join('')}
      </div>
    </div>
  `;
}

export function wireCustomSelects(
  root: HTMLElement,
  onSelect: (id: string, value: string, container: HTMLElement) => void
): void {
  const allContainers = Array.from(root.querySelectorAll<HTMLElement>('[data-custom-select]'));

  const closeAll = (except?: HTMLElement) => {
    for (const c of allContainers) {
      if (c === except) continue;
      c.querySelector('[data-cs-menu]')?.classList.add('hidden');
      c.querySelector('[data-cs-chevron]')?.classList.remove('rotate-180');
    }
  };

  for (const container of allContainers) {
    const id = container.getAttribute('data-custom-select') ?? '';
    const trigger = container.querySelector<HTMLButtonElement>('[data-cs-trigger]');
    const menu = container.querySelector<HTMLElement>('[data-cs-menu]');
    const chevron = container.querySelector<SVGElement>('[data-cs-chevron]');

    trigger?.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = menu?.classList.contains('hidden');
      closeAll(container);
      menu?.classList.toggle('hidden', !willOpen);
      chevron?.classList.toggle('rotate-180', Boolean(willOpen));
    });

    container.querySelectorAll<HTMLButtonElement>('[data-cs-option]').forEach((optBtn) => {
      optBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const val = optBtn.getAttribute('data-cs-option') ?? '';
        closeAll();
        onSelect(id, val, container);
      });
    });
  }

  document.addEventListener('click', () => closeAll(), { once: false });
}

export function syncSegmentedThumb(root: HTMLElement, thumbSelector: string): void {
  const thumb = root.querySelector<HTMLElement>(thumbSelector);
  const control = thumb?.parentElement;
  const activeBtn = control?.querySelector<HTMLElement>('.segmented-item.is-active');
  if (!thumb || !activeBtn) return;

  thumb.style.width = `${activeBtn.offsetWidth}px`;
  thumb.style.transform = `translateX(${activeBtn.offsetLeft}px)`;
}

