// 색 고르는 창. 색 칸(input type="color")을 누르면 브라우저의 창 대신 이것을 연다.
// 고른 색은 그 칸에 넣고 input과 change를 보내므로, 색 칸을 쓰는 쪽은 브라우저의 창을 쓸 때와 같다.
const colorUi = {
  panel: document.getElementById('colorPicker'),
  area: document.getElementById('colorArea'),
  hue: document.getElementById('colorHue'),
  swatch: document.getElementById('colorSwatch'),
  dropper: document.getElementById('colorDropper'),
  tabs: [...document.querySelectorAll('#colorTabs [role="tab"]')],
  groups: [...document.querySelectorAll('.color-fields')],
};
const COLOR_TAB_KEY = 'card-maker-color-tab';

let colorInput = null; // 색을 고르고 있는 칸
let pressedInput = null; // 창이 열린 채로 누른 그 색 칸. 다시 누르면 닫히게 한다
let hsv = { h: 0, s: 0, v: 0 }; // h는 0~360, s와 v는 0~1. 회색을 지나도 색조를 잃지 않도록 따로 들고 있다

/* ---------- 색 변환 ---------- */

const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const rgbToHex = (rgb) => `#${rgb.map((value) => Math.round(value).toString(16).padStart(2, '0')).join('')}`;

function hsvToRgb({ h, s, v }) {
  return [5, 3, 1].map((n) => {
    const k = (n + h / 60) % 6;
    return (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255;
  });
}

// 회색은 색조가 없으므로 쓰던 색조를 그대로 둔다
function rgbToHsv(rgb, oldHue) {
  const [r, g, b] = rgb.map((value) => value / 255);
  const v = Math.max(r, g, b);
  const range = v - Math.min(r, g, b);
  if (!range) return { h: oldHue, s: 0, v };
  const h = v === r ? (g - b) / range : v === g ? 2 + (b - r) / range : 4 + (r - g) / range;
  return { h: (h * 60 + 360) % 360, s: range / v, v };
}

function hsvToHsl({ h, s, v }) {
  const l = v * (1 - s / 2);
  return [h, l === 0 || l === 1 ? 0 : (v - l) / Math.min(l, 1 - l), l];
}

function hslToHsv([h, s, l]) {
  const v = l + s * Math.min(l, 1 - l);
  return { h, s: v ? 2 * (1 - l / v) : 0, v };
}

/* ---------- 표시 ---------- */

const colorFields = (tab) => [...document.querySelectorAll(`#colorFields-${tab} input`)];

function renderColorPicker() {
  const rgb = hsvToRgb(hsv);
  const hex = rgbToHex(rgb);
  const [h, s, l] = hsvToHsl(hsv);
  colorUi.panel.style.setProperty('--hue', hsv.h);
  colorUi.area.style.setProperty('--x', `${hsv.s * 100}%`);
  colorUi.area.style.setProperty('--y', `${(1 - hsv.v) * 100}%`);
  colorUi.area.style.setProperty('--color', hex);
  colorUi.area.setAttribute('aria-valuenow', Math.round(hsv.s * 100));
  colorUi.area.setAttribute('aria-valuetext', `채도 ${Math.round(hsv.s * 100)}%, 밝기 ${Math.round(hsv.v * 100)}%`);
  colorUi.hue.value = hsv.h;
  colorUi.swatch.style.background = hex;
  const values = { hex: [hex.toUpperCase()], rgb: rgb.map(Math.round), hsl: [h, s * 100, l * 100].map(Math.round) };
  for (const [tab, list] of Object.entries(values)) {
    // 쓰고 있는 칸은 입력하는 도중에 바뀌지 않게 둔다
    colorFields(tab).forEach((field, i) => { if (field !== document.activeElement) field.value = list[i]; });
  }
}

function showColorTab(name) {
  for (const tab of colorUi.tabs) {
    const selected = tab.dataset.tab === name;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
  }
  for (const group of colorUi.groups) group.hidden = group.id !== `colorFields-${name}`;
}

function placeColorPicker() {
  const box = colorInput.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = colorUi.panel;
  const below = box.bottom + 6;
  const top = below + height <= innerHeight - 8 ? below : box.top - height - 6;
  colorUi.panel.style.left = `${clamp(box.left, 8, Math.max(8, document.documentElement.clientWidth - width - 8))}px`;
  colorUi.panel.style.top = `${clamp(top, 8, Math.max(8, innerHeight - height - 8))}px`;
}

function openColorPicker(input) {
  // 대화 상자 밖의 요소는 대화 상자가 열린 동안 누를 수 없으므로 그 안으로 옮긴다
  const parent = input.closest('dialog') || document.body;
  if (colorUi.panel.parentElement !== parent) parent.append(colorUi.panel);
  colorInput = input;
  hsv = rgbToHsv(hexToRgb(input.value), 0);
  if (!colorUi.panel.matches(':popover-open')) colorUi.panel.showPopover();
  colorUi.area.focus({ preventScroll: true }); // 쓰던 칸에서 벗어나야 모든 칸이 지금 색으로 채워진다
  renderColorPicker();
  placeColorPicker();
}

function closeColorPicker() {
  if (colorUi.panel.matches(':popover-open')) colorUi.panel.hidePopover();
}

// 되돌리기 등으로 색이 바뀌면 맞춘다. 고르던 색 칸이 없어졌으면 닫는다
function syncColorPicker() {
  if (!colorInput) return;
  if (!colorInput.isConnected) {
    closeColorPicker();
    return;
  }
  hsv = rgbToHsv(hexToRgb(colorInput.value), hsv.h);
  document.activeElement.closest('.color-fields')?.querySelectorAll('input').forEach((field) => field.blur());
  renderColorPicker();
}

/* ---------- 고르기 ---------- */

function pickColor(next) {
  hsv = next;
  renderColorPicker();
  const hex = rgbToHex(hsvToRgb(hsv));
  if (hex === colorInput.value) return;
  colorInput.value = hex;
  colorInput.dispatchEvent(new Event('input', { bubbles: true }));
}

const finishColor = () => colorInput?.dispatchEvent(new Event('change', { bubbles: true }));

function pickFromArea(e) {
  const box = colorUi.area.getBoundingClientRect();
  pickColor({
    ...hsv,
    s: clamp((e.clientX - box.left) / box.width, 0, 1),
    v: 1 - clamp((e.clientY - box.top) / box.height, 0, 1),
  });
}

colorUi.area.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  colorUi.area.setPointerCapture(e.pointerId);
  pickFromArea(e);
});
colorUi.area.addEventListener('pointermove', (e) => {
  if (colorUi.area.hasPointerCapture(e.pointerId)) pickFromArea(e);
});
colorUi.area.addEventListener('lostpointercapture', finishColor);
colorUi.area.addEventListener('keydown', (e) => {
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
  if (!step) return;
  e.preventDefault();
  const size = e.shiftKey ? 0.1 : 0.01;
  pickColor({ ...hsv, s: clamp(hsv.s + step[0] * size, 0, 1), v: clamp(hsv.v + step[1] * size, 0, 1) });
  finishColor();
});

colorUi.hue.addEventListener('input', () => pickColor({ ...hsv, h: Number(colorUi.hue.value) }));
colorUi.hue.addEventListener('change', finishColor);

// 다 쓰지 않았거나 범위를 벗어난 값이면 null
function readColorFields(tab) {
  const fields = colorFields(tab);
  if (tab === 'hex') {
    let text = fields[0].value.trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(text)) text = text.replace(/./g, '$&$&');
    return isColor(`#${text}`) ? rgbToHsv(hexToRgb(`#${text}`), hsv.h) : null;
  }
  if (fields.some((field) => field.value === '' || !field.validity.valid)) return null;
  const values = fields.map((field) => Number(field.value));
  return tab === 'rgb' ? rgbToHsv(values, hsv.h) : hslToHsv([values[0], values[1] / 100, values[2] / 100]);
}

for (const group of colorUi.groups) {
  group.addEventListener('input', () => {
    const next = readColorFields(group.id.replace('colorFields-', ''));
    if (next) pickColor(next);
  });
  group.addEventListener('change', finishColor);
  group.addEventListener('focusin', (e) => e.target.select());
  // 잘못 쓴 값은 칸을 벗어날 때 지금 색으로 되돌린다
  group.addEventListener('focusout', () => setTimeout(renderColorPicker));
  group.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    closeColorPicker();
  });
}

/* ---------- 탭 ---------- */

function chooseColorTab(name) {
  showColorTab(name);
  try { localStorage.setItem(COLOR_TAB_KEY, name); } catch { /* 저장소 사용 불가 */ }
}

for (const [i, tab] of colorUi.tabs.entries()) {
  tab.addEventListener('click', () => chooseColorTab(tab.dataset.tab));
  tab.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = colorUi.tabs[(i + step + colorUi.tabs.length) % colorUi.tabs.length];
    chooseColorTab(next.dataset.tab);
    next.focus();
  });
}

let savedColorTab = null;
try { savedColorTab = localStorage.getItem(COLOR_TAB_KEY); } catch { /* 저장소 사용 불가 */ }
showColorTab(colorUi.tabs.some((tab) => tab.dataset.tab === savedColorTab) ? savedColorTab : 'hex');

/* ---------- 화면에서 색 뽑기 ---------- */

colorUi.dropper.hidden = !window.EyeDropper;
colorUi.dropper.addEventListener('click', async () => {
  const input = colorInput;
  try {
    const { sRGBHex } = await new EyeDropper().open();
    if (!input.isConnected) return;
    if (colorInput !== input) openColorPicker(input);
    pickColor(rgbToHsv(hexToRgb(sRGBHex), hsv.h));
    finishColor();
  } catch { /* 고르지 않고 취소함 */ }
});

/* ---------- 열고 닫기 ---------- */

const colorInputOf = (target) => {
  const input = target.closest?.('label')?.control || target;
  return input.matches?.('input[type="color"]') ? input : null;
};

// popover를 지원하지 않는 브라우저에서는 브라우저의 색 창을 그대로 쓴다
if (colorUi.panel.showPopover) {
  document.addEventListener('pointerdown', (e) => {
    pressedInput = colorInput && colorInputOf(e.target) === colorInput ? colorInput : null;
  }, true);
  document.addEventListener('click', (e) => {
    if (!e.target.matches?.('input[type="color"]')) return;
    e.preventDefault();
    const again = e.target === pressedInput;
    pressedInput = null;
    if (again) closeColorPicker();
    else openColorPicker(e.target);
  });
  colorUi.panel.addEventListener('beforetoggle', (e) => {
    if (e.newState !== 'closed') return;
    finishColor();
    colorInput = null;
  });
  window.addEventListener('scroll', () => { if (colorInput) placeColorPicker(); }, { capture: true, passive: true });
  window.addEventListener('resize', () => { if (colorInput) placeColorPicker(); });
}
