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

export function mountPomodoroCard(panel: HTMLElement) {
  const host = document.createElement('div');
  host.className = 'pomodoro-card-surface';
  host.setAttribute('aria-hidden', 'true');
  panel.prepend(host);
  const root = createRoot(host);
  root.render(<GlassCard className="pomodoro-card" tint={0.14} />);
  return () => {
    root.unmount();
    host.remove();
  };
}
