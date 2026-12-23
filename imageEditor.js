// 이미지 올리기와 미리보기에서의 위치·크기 조절
const imageUi = {
  file: document.getElementById('imageFile'),
  pick: document.getElementById('pickImage'),
  status: document.getElementById('imageStatus'),
  controls: document.getElementById('imageControls'),
  zoom: document.getElementById('imageZoom'),
  zoomValue: document.getElementById('imageZoomValue'),
  backdrop: document.getElementById('textBackdrop'),
};
const pointers = new Map(); // 미리보기를 누르고 있는 마우스나 손가락 id → 카드 좌표 (최대 2개)
let gesture = null; // 끌기나 두 손가락 확대를 시작한 때의 { center, distance, zoom, x, y }
const beforeSpread = new Map(); // `카드 id:넓힌 쪽` → 자동으로 채우기 { before, after } 배치. 되돌아올 때 쓴다

Object.assign(imageUi.zoom, { min: IMAGE.minZoom * 100, max: IMAGE.maxZoom * 100, value: 100 });

function setImageStatus(text, isError = false) {
  imageUi.status.textContent = text;
  imageUi.status.classList.toggle('error', isError);
}

function renderImageControls() {
  const card = selectedCard();
  const ready = Boolean(findImage(card));
  imageUi.controls.hidden = !card.image;
  for (const el of imageUi.controls.querySelectorAll('input, [data-fit]')) el.disabled = !ready;
  imageUi.pick.textContent = card.image ? '이미지 바꾸기' : '이미지 선택';
  form.elements.textBackdrop.value = card.textBackdrop;
  if (card.image) {
    const percent = Math.round(card.image.zoom * 100);
    imageUi.zoom.value = percent;
    imageUi.zoomValue.textContent = `${percent}%`;
  }
  canvas.classList.toggle('movable', ready);
  canvas.tabIndex = ready ? 0 : -1;
}

// 카드를 바꿔 고르거나 이미지를 불러온 뒤의 안내 문구
function resetImageStatus() {
  const card = selectedCard();
  if (!card.image) {
    setImageStatus(isTouchDevice ? '' : '미리보기에 끌어다 놓거나 Ctrl+V로 붙여넣어도 됩니다.');
  } else if (findImage(card)) {
    setImageStatus(isTouchDevice
      ? '미리보기에서 한 손가락으로 옮기고, 두 손가락으로 확대합니다.'
      : '미리보기에서 끌어서 옮기고, 휠로 확대합니다.');
  } else {
    setImageStatus('저장된 이미지를 찾을 수 없습니다. 다시 선택해 주세요.', true);
  }
}

async function useImageFile(file) {
  const { id } = selectedCard();
  setImageStatus('이미지를 불러오는 중입니다.');
  try {
    const image = await addImage(file);
    const card = cards[indexOfCard(id)];
    if (!card) return; // 불러오는 사이에 지워진 카드
    card.image = image;
    if (card.textBackdrop !== 'cut') placeImage(card, coverPlacement(card));
    cardEdited(card);
    resetImageStatus();
  } catch (error) {
    if (selectedId === id) setImageStatus(error.message, true);
    else resetImageStatus();
  }
}

async function showImages() {
  await loadImages(cards);
  renderAll();
  renderImageControls();
  resetImageStatus();
}

function changePlacement(placement, { store = true } = {}) {
  const card = selectedCard();
  if (!findImage(card)) return;
  placeImage(card, placement);
  if (store) {
    cardEdited(card);
    return;
  }
  renderPreview();
  renderImageControls();
}

// 이미지가 보이는 범위를 바꾸는 설정을 적용한다.
// 넓어진 자리가 비면 꽉 채우고, 그대로 두었다가 다시 좁히면 원래 배치로 되돌린다.
function changeImageArea(card, side, values) {
  const oldArea = imageAreaOf(card);
  Object.assign(card, values);
  const grown = imageAreaOf(card).height - oldArea.height;
  const image = findImage(card);
  if (!grown || !image) return;

  const key = `${card.id}:${side}`;
  if (grown < 0) {
    const spread = beforeSpread.get(key);
    const untouched = spread && JSON.stringify(spread.after) === JSON.stringify(card.image);
    placeImage(card, untouched ? spread.before : {});
    beforeSpread.delete(key);
    return;
  }
  const rect = imageRect(image, card.image);
  const rectBottom = rect.y + rect.height;
  const oldBottom = oldArea.y + oldArea.height;
  // 소수점 오차로 1px 못 미치는 것은 꽉 찬 것으로 본다
  const filled = rect.x < 1 && rect.x + rect.width > CARD.width - 1 && rect.y < oldArea.y + 1 && rectBottom > oldBottom - 1;
  // 위쪽은 이미지가 라벨에 붙어 있던 경우만, 줄 간격은 꽉 차 있던 경우만 채운다. 여백을 두고 놓은 이미지는 그대로 둔다
  const leavesGap = {
    top: rect.y > 0 && rect.y <= oldArea.y,
    bottom: rectBottom < CARD.height,
    lineGap: filled && rectBottom < oldBottom + grown,
  }[side];
  if (!leavesGap) return;
  const before = { ...card.image };
  placeImage(card, coverPlacement(card));
  // 줄 간격은 조금씩 바뀌므로 되돌리지 않는다. 다시 넓혀도 이미지가 빈자리 없이 덮는다
  if (side !== 'lineGap') beforeSpread.set(key, { before, after: { ...card.image } });
}

// 아래 입력들은 폼의 input 처리(applyForm)보다 먼저 실행되고, 저장과 다시 그리기는 그쪽에서 한다
imageUi.zoom.addEventListener('input', () => {
  const card = selectedCard();
  if (card.image) placeImage(card, { zoom: imageUi.zoom.value / 100 });
});
imageUi.backdrop.addEventListener('input', (e) => {
  changeImageArea(selectedCard(), 'bottom', { textBackdrop: e.target.value });
});
for (const [name, input] of Object.entries(fontUi.lineGaps)) {
  input.addEventListener('input', () => {
    const card = selectedCard();
    changeImageArea(card, 'lineGap', { lineGaps: { ...card.lineGaps, [name]: Number(input.value) } });
  });
}
form.elements.labelOn.addEventListener('input', (e) => {
  changeImageArea(selectedCard(), 'top', { labelOn: e.target.checked });
});

imageUi.pick.addEventListener('click', () => imageUi.file.click());
imageUi.file.addEventListener('change', () => {
  const [file] = imageUi.file.files;
  imageUi.file.value = ''; // 같은 파일을 다시 골라도 반응하도록
  if (file) useImageFile(file);
});

document.getElementById('fitImage').addEventListener('click', () => changePlacement({ zoom: 1, x: 0, y: 0 }));
document.getElementById('coverImage').addEventListener('click', () => {
  changePlacement(coverPlacement(selectedCard()));
});
document.getElementById('removeImage').addEventListener('click', () => {
  const card = selectedCard();
  card.image = null;
  cardEdited(card);
  resetImageStatus();
  imageUi.pick.focus();
});

/* ---------- 미리보기에서 조절 ---------- */

// 미리보기 화면 좌표를 카드 좌표로 바꾼다 (여백을 포함한 그림이 비율을 지켜 가운데에 표시된다)
function toCardPoint(e) {
  const box = canvas.getBoundingClientRect();
  const scale = Math.min(box.width / canvas.width, box.height / canvas.height);
  return {
    x: (e.clientX - box.left - (box.width - canvas.width * scale) / 2) / scale - CARD.margin,
    y: (e.clientY - box.top - (box.height - canvas.height * scale) / 2) / scale - CARD.margin,
  };
}

const fromBoxCenter = ({ x, y }) => ({
  x: x - CARD.imageBox.x - CARD.imageBox.width / 2,
  y: y - CARD.imageBox.y - CARD.imageBox.height / 2,
});

// 이미지의 from 지점이 to 지점에 오도록 확대하면서 옮긴다
function zoomPlacement(start, zoom, from, to = from) {
  zoom = clamp(zoom, IMAGE.minZoom, IMAGE.maxZoom);
  const ratio = zoom / start.zoom;
  return { zoom, x: to.x - (from.x - start.x) * ratio, y: to.y - (from.y - start.y) * ratio };
}

function measurePointers() {
  const [a, b = a] = pointers.values();
  return {
    center: fromBoxCenter({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }),
    distance: Math.hypot(a.x - b.x, a.y - b.y),
  };
}

// 손가락 수가 바뀔 때마다 그때의 배치를 기준으로 다시 시작한다
function startGesture() {
  const { image } = selectedCard();
  gesture = pointers.size && image ? { ...measurePointers(), zoom: image.zoom, x: image.x, y: image.y } : null;
}

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || pointers.size === 2 || !findImage(selectedCard())) return;
  pointers.set(e.pointerId, toCardPoint(e));
  canvas.setPointerCapture(e.pointerId);
  startGesture();
});
canvas.addEventListener('pointermove', (e) => {
  if (!pointers.has(e.pointerId) || !gesture) return;
  pointers.set(e.pointerId, toCardPoint(e));
  const { center, distance } = measurePointers();
  const ratio = gesture.distance ? distance / gesture.distance : 1;
  changePlacement(zoomPlacement(gesture, gesture.zoom * ratio, gesture.center, center), { store: false });
});
for (const type of ['pointerup', 'pointercancel']) {
  canvas.addEventListener(type, (e) => {
    if (!pointers.delete(e.pointerId)) return;
    startGesture();
    if (!pointers.size) cardEdited(selectedCard());
  });
}

// 휠을 돌리면 마우스가 가리키는 곳을 중심으로 확대한다
canvas.addEventListener('wheel', (e) => {
  const card = selectedCard();
  if (!findImage(card)) return;
  e.preventDefault();
  if (gesture) return;
  const zoom = card.image.zoom * Math.exp(-clamp(e.deltaY, -100, 100) * 0.0015);
  changePlacement(zoomPlacement(card.image, zoom, fromBoxCenter(toCardPoint(e))));
}, { passive: false });

canvas.addEventListener('keydown', (e) => {
  const step = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key];
  const card = selectedCard();
  if (!step || !findImage(card)) return;
  e.preventDefault();
  changePlacement({ x: card.image.x + step[0], y: card.image.y + step[1] });
});

/* ---------- 끌어다 놓기와 붙여넣기 ---------- */

const dropZone = document.querySelector('.preview');
const hasFiles = (e) => e.dataTransfer?.types.includes('Files');

// 미리보기를 벗어난 곳에 놓아도 브라우저가 파일을 열어 화면이 바뀌지 않게 한다
window.addEventListener('dragover', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  const inside = dropZone.contains(e.target);
  e.dataTransfer.dropEffect = inside ? 'copy' : 'none';
  dropZone.classList.toggle('drop-target', inside);
});
window.addEventListener('dragleave', (e) => {
  if (!e.relatedTarget) dropZone.classList.remove('drop-target');
});
window.addEventListener('drop', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dropZone.classList.remove('drop-target');
  if (dropZone.contains(e.target) && e.dataTransfer.files[0]) useImageFile(e.dataTransfer.files[0]);
});
document.addEventListener('paste', (e) => {
  const file = [...e.clipboardData.files].find((f) => f.type.startsWith('image/'));
  if (!file || document.querySelector('dialog[open]')) return;
  e.preventDefault();
  useImageFile(file);
});
