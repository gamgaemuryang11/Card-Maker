// 여러 파일이 함께 쓰는 작은 함수와 값
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const isColor = (value) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

// 손가락으로 쓰는 기기인지. 안내 문구와 초점 위치를 정할 때 쓴다
const isTouchDevice = matchMedia('(pointer: coarse)').matches;
