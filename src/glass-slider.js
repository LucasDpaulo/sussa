// Keep the native range in charge of pointer, keyboard, form and accessibility events.
const renderers = new WeakMap();

export function syncRange(input) {
  const min = Number(input.min), max = Number(input.max || 100);
  const ratio = max > min ? (input.valueAsNumber - min) / (max - min) : 0;
  const fill = (ratio * 100) + '%';
  const shell = input.closest('.glass-slider');
  // The original scene bar also uses --fill in the other appearance modes.
  if (!shell) return;
  if (shell.style.getPropertyValue('--fill') === fill) return;
  shell.style.setProperty('--fill', fill);
  renderers.get(input)?.();
  if (!input.hasAttribute('data-timeline')) input.setAttribute('aria-valuetext', input.value + '%');
}

export function syncTimeline(input, time, duration, end) {
  const stamp = seconds => {
    const whole = Math.floor(seconds);
    return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
  };
  syncRange(input);
  const current = stamp(input.valueAsNumber), total = stamp(duration);
  const description = current + ' / ' + total;
  time.textContent = end ? current : description;
  if (end) end.textContent = total;
  input.setAttribute('aria-valuetext', description);
}

export function syncVolume(input) {
  syncRange(input);
  const output = input.closest('label').querySelector('output');
  const text = input.value + '%';
  if (output.value !== text) output.value = text;
}

export async function initGlassSliders() {
  const inputs = [...document.querySelectorAll('input[type=range]')];
  for (const input of inputs) {
    const shell = document.createElement('span');
    shell.className = 'glass-slider';
    shell.classList.toggle('vertical', input.getAttribute('aria-orientation') === 'vertical');
    input.before(shell);
    shell.append(input);
    syncRange(input);
  }
  try {
    const { mountSlider } = await import('./vendor/liquid-glass-select.js');
    await Promise.all(inputs.map(async input => {
      renderers.set(input, await mountSlider(input, input.parentElement));
    }));
  } catch (error) {
    console.warn('Usando controles nativos de volume e posição.', error);
  }
}
