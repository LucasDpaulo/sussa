import { createRoot } from 'react-dom/client';
import { GlassCard } from './glass-card';
import { GlassSelect } from './glass-select';

export function mountGlassSelect(host: HTMLElement, select: HTMLSelectElement, label: string) {
  const root = createRoot(host);
  const placeholder = Array.from(select.options).find(option => option.hidden && !option.value);
  const options = Array.from(select.options).filter(option => !option.hidden).map(option => ({
    value: option.value,
    label: option.textContent,
    disabled: option.disabled
  }));
  function sync() {
    root.render(
      <GlassSelect
        label={label}
        popupId={select.id}
        container={select.closest('dialog') ?? undefined}
        options={options}
        placeholder={placeholder?.textContent ?? undefined}
        value={select.value || null}
        disabled={select.disabled}
        onValueChange={value => {
          if (value === null || value === select.value) return;
          select.value = value;
          select.dispatchEvent(new Event('change', { bubbles: true }));
        }}
      />
    );
  }
  const form = select.form;
  select.addEventListener('change', sync);
  select.addEventListener('selection:sync', sync);
  form?.addEventListener('settings:open', sync);
  const observer = new MutationObserver(sync);
  observer.observe(select, { attributes: true, attributeFilter: ['disabled'] });
  sync();
  return () => {
    observer.disconnect();
    select.removeEventListener('change', sync);
    select.removeEventListener('selection:sync', sync);
    form?.removeEventListener('settings:open', sync);
    root.unmount();
  };
}

export function mountWorkspaceCard(panel: HTMLElement, live = false) {
  const host = document.createElement('div');
  host.className = 'workspace-card-surface';
  host.setAttribute('aria-hidden', 'true');
  host.dataset.glassSkip = '';
  const tint = 0.30;
  const blur = 7;
  host.style.setProperty('--glass-card-tint-dark', `${tint * 100}%`);
  host.style.setProperty('--glass-card-blur', `${blur}px`);
  panel.prepend(host);
  const root = createRoot(host);
  root.render(
    <GlassCard live={live} className="workspace-card" tint={tint} blur={blur}
      optics={{ frostEdge: 3 / blur }} />
  );
  return () => {
    root.unmount();
    host.remove();
  };
}
