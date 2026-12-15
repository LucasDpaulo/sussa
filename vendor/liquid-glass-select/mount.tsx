export { mountTabLens } from './glass-lens';
export { MENU, MORPH, stepSpring, smooth } from './engine';
export { mountSlider } from './controls/slider';
import { createPortal } from 'react-dom';
import { GlassPopupAnchor, GlassPopupSurface, useGlassPopup } from './glass-popup';
import { createRoot } from 'react-dom/client';
import { GlassLayer } from './glass-layer';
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

export function mountWorkspaceButton(button: HTMLButtonElement, live: boolean) {
  const layer = document.createElement('span');
  layer.className = 'workspace-button-lens';
  layer.dataset.glassSkip = '';
  layer.setAttribute('aria-hidden', 'true');
  button.dataset.glassHost = '';
  button.prepend(layer);
  const root = createRoot(layer);
  const render = () => root.render(<GlassLayer live={live} tint={0.12} disabled={button.disabled} />);
  render();
  // Alguns controles reescrevem seu texto ou ícone quando a ação muda.
  const observer = new MutationObserver(records => {
    if (layer.parentElement !== button) button.prepend(layer);
    if (records.some(record => record.type === 'attributes')) render();
  });
  observer.observe(button, { childList: true, attributes: true, attributeFilter: ['disabled'] });
  return () => {
    observer.disconnect();
    root.unmount();
    layer.remove();
    delete button.dataset.glassHost;
  };
}

const workspaceGlass = { tint: 0.30, blur: 7, frostEdge: 3 / 7 };

export function mountWorkspaceCard(panel: HTMLElement, live = false) {
  const host = document.createElement('div');
  host.className = 'workspace-card-surface';
  host.setAttribute('aria-hidden', 'true');
  host.dataset.glassSkip = '';
  const { tint, blur, frostEdge } = workspaceGlass;
  host.style.setProperty('--glass-card-tint-dark', `${tint * 100}%`);
  host.style.setProperty('--glass-card-blur', `${blur}px`);
  panel.prepend(host);
  const root = createRoot(host);
  root.render(
    <GlassCard live={live} className="workspace-card" tint={tint} blur={blur}
      optics={{ frostEdge }} />
  );
  return () => {
    root.unmount();
    host.remove();
  };
}

function TimerPopup({ panel }: { panel: HTMLElement }) {
  const popup = useGlassPopup({ opening: 'morph', from: 'top', cardStyle: workspaceGlass });
  return <>
    <GlassPopupAnchor popup={popup} />
    <span aria-hidden="true">⚙</span>
    {createPortal(<GlassPopupSurface popup={popup} />, panel)}
  </>;
}

export function mountTimerPopup(trigger: HTMLButtonElement, panel: HTMLElement) {
  trigger.dataset.glassHost = '';
  panel.dataset.glassPopup = '';
  panel.dataset.glassSkip = '';
  createRoot(trigger).render(<TimerPopup panel={panel} />);
}
