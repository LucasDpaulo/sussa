import { createRoot } from 'react-dom/client';
import { GlassSelect } from './glass-select';

export function mountCycleSelect(host: HTMLElement, select: HTMLSelectElement) {
  const root = createRoot(host);
  const options = Array.from(select.options, option => ({
    value: option.value,
    label: option.textContent,
    disabled: option.disabled
  }));
  function sync() {
    root.render(
      <GlassSelect
        label="Avanço do ciclo"
        options={options}
        value={select.value}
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
  form?.addEventListener('settings:open', sync);
  const observer = new MutationObserver(sync);
  observer.observe(select, { attributes: true, attributeFilter: ['disabled'] });
  sync();
  return () => {
    observer.disconnect();
    select.removeEventListener('change', sync);
    form?.removeEventListener('settings:open', sync);
    root.unmount();
  };
}
