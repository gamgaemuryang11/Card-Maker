// 카드 이미지. 파일은 용량이 커서 IndexedDB에 두고, 카드에는 { id, zoom, x, y }만 저장한다.
// zoom 1은 여백을 두고 전체가 보이는 크기, x와 y는 가운데에서 옮긴 거리(카드 기준 px)다.
const IMAGE = {
  maxSide: 1600, // 이보다 크면 줄여서 보관한다
  minZoom: 0.2,
  maxZoom: 5,
  keepVisible: 40, // 이미지가 영역 밖으로 완전히 나가지 않도록 남기는 폭
  unusedDays: 1, // 쓰지 않는 이미지는 이 기간이 지나면 지운다
};

const loadedImages = new Map(); // id → HTMLImageElement
let imageDb = null;

const findImage = (card) => (card.image && loadedImages.get(card.image.id)) || null;

function requestDone(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function openImageDb() {
  imageDb ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('card-maker', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('images', { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  imageDb.catch(() => { imageDb = null; });
  return imageDb;
}

async function imageStore(mode) {
  return (await openImageDb()).transaction('images', mode).objectStore('images');
}

async function decodeImage(blob) {
  const image = new Image();
  image.src = URL.createObjectURL(blob);
  try {
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('크기를 알 수 없는 이미지');
    return image;
  } catch (error) {
    URL.revokeObjectURL(image.src);
    throw error;
  }
}

// 큰 이미지는 줄이고, SVG는 픽셀 이미지로 바꾼다. 나머지는 원본 그대로 둔다.
async function prepareImage(file) {
  const image = await decodeImage(file);
  const { naturalWidth: w, naturalHeight: h } = image;
  const isSvg = file.type === 'image/svg+xml';
  const scale = isSvg ? IMAGE.maxSide / Math.max(w, h) : Math.min(1, IMAGE.maxSide / Math.max(w, h));
  if (scale === 1 && !isSvg) return { blob: file, image };

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  URL.revokeObjectURL(image.src);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.92));
  if (!blob) throw new Error('이미지를 변환하지 못함');
  return { blob, image: await decodeImage(blob) };
}

// 파일을 보관하고 카드에 넣을 값을 돌려준다
async function addImage(file) {
  let prepared;
  try {
    prepared = await prepareImage(file);
  } catch {
    throw new Error('이 파일은 이미지로 열 수 없습니다. PNG, JPG, WebP 파일을 사용해 주세요.');
  }
  const id = newId();
  try {
    await requestDone((await imageStore('readwrite')).put({ id, blob: prepared.blob, added: Date.now() }));
  } catch {
    URL.revokeObjectURL(prepared.image.src);
    throw new Error('이미지를 저장하지 못했습니다. 브라우저의 저장 공간이나 시크릿 모드를 확인하세요.');
  }
  loadedImages.set(id, prepared.image);
  return { id, zoom: 1, x: 0, y: 0 };
}

// 카드에 쓰인 이미지 중 아직 읽지 않은 것을 불러온다
async function loadImages(cards) {
  const ids = new Set(cards.map((card) => card.image?.id).filter((id) => id && !loadedImages.has(id)));
  await Promise.all([...ids].map(async (id) => {
    try {
      const record = await requestDone((await imageStore('readonly')).get(id));
      if (record) loadedImages.set(id, await decodeImage(record.blob));
    } catch { /* 화면에서 '찾을 수 없음'으로 안내한다 */ }
  }));
}

async function removeUnusedImages(cards) {
  try {
    const used = new Set(cards.map((card) => card.image?.id));
    const limit = Date.now() - IMAGE.unusedDays * 24 * 60 * 60 * 1000;
    const store = await imageStore('readwrite');
    store.openCursor().onsuccess = (e) => {
      const cursor = e.target.result;
      if (!cursor) return;
      if (!used.has(cursor.value.id) && cursor.value.added < limit) cursor.delete();
      cursor.continue();
    };
  } catch { /* 다음에 열 때 다시 시도한다 */ }
}

/* ---------- 위치와 크기 ---------- */

// 이미지가 보이는 범위: 라벨 아래(라벨이 없으면 카드 위 끝)부터 글씨 위(cut) 또는 카드 아래 끝까지
function imageAreaOf(card) {
  const top = card.labelOn ? CARD.labelHeight : 0;
  const bottom = card.textBackdrop === 'cut' ? CARD.cutBottom : CARD.height;
  return { x: 0, y: top, width: CARD.width, height: bottom - top };
}

// 이미지 위치의 기준점(imageBox의 가운데)에서 보이는 범위의 가운데까지의 세로 거리
function areaOffsetY(card) {
  const area = imageAreaOf(card);
  return area.y + area.height / 2 - (CARD.imageBox.y + CARD.imageBox.height / 2);
}

// 카드 안에서 이미지가 그려질 자리
function imageRect(image, { zoom, x, y }) {
  const box = CARD.imageBox;
  const scale = Math.min(box.width / image.naturalWidth, box.height / image.naturalHeight) * zoom;
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  return {
    x: box.x + (box.width - width) / 2 + x,
    y: box.y + (box.height - height) / 2 + y,
    width,
    height,
  };
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function placeImage(card, { zoom = card.image.zoom, x = card.image.x, y = card.image.y }) {
  const image = findImage(card);
  if (!image) return;
  zoom = clamp(zoom, IMAGE.minZoom, IMAGE.maxZoom);
  const { width, height } = imageRect(image, { zoom, x, y });
  const area = imageAreaOf(card);
  const centerY = areaOffsetY(card);
  const limitX = Math.max(0, (area.width + width) / 2 - IMAGE.keepVisible);
  const limitY = Math.max(0, (area.height + height) / 2 - IMAGE.keepVisible);
  Object.assign(card.image, { zoom, x: clamp(x, -limitX, limitX), y: clamp(y, centerY - limitY, centerY + limitY) });
}

// 보이는 범위가 빈틈없이 덮이는 크기와 위치
function coverPlacement(card) {
  const { width, height } = imageRect(findImage(card), { zoom: 1, x: 0, y: 0 });
  const area = imageAreaOf(card);
  return { zoom: Math.max(area.width / width, area.height / height), x: 0, y: areaOffsetY(card) };
}

function drawImageArea(ctx, card) {
  const image = findImage(card);
  if (!image) return;
  const area = imageAreaOf(card);
  const rect = imageRect(image, card.image);
  // 카드 끝에 닿는 쪽은 카드의 둥근 모서리에 맞춘다
  const topRadius = card.labelOn ? 0 : CARD.radius;
  const bottomRadius = card.textBackdrop === 'cut' ? 0 : CARD.radius;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(area.x, area.y, area.width, area.height, [topRadius, topRadius, bottomRadius, bottomRadius]);
  ctx.clip();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, rect.x, rect.y, rect.width, rect.height);
  if (card.textBackdrop === 'gradient') drawTextGradient(ctx, card);
  ctx.restore();
}

// 시작과 끝이 완만한 곡선(smoothstep)으로 진해지게 해 경계선이 보이지 않게 한다
function drawTextGradient(ctx, card) {
  const { top, bottom } = CARD.backdropFade;
  const steps = 24;
  const gradient = ctx.createLinearGradient(0, top, 0, bottom);
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const alpha = Math.round(t * t * (3 - 2 * t) * 255);
    gradient.addColorStop(t, card.backgroundColor + alpha.toString(16).padStart(2, '0'));
  }
  ctx.fillStyle = gradient;
  ctx.fillRect(0, top, CARD.width, CARD.height - top);
}
