/** 카테고리 아이콘 색. id는 저장된 카테고리에 쓰이므로 바꾸지 않는다. */
export interface IconColor {
  readonly id: string;
  readonly name: string;
  /** #rrggbb */
  readonly color: string;
}

export const iconColors: readonly IconColor[] = [
  { id: 'rose', name: '네온 로즈', color: '#ff6b81' },
  { id: 'terracotta', name: '네온 코랄', color: '#ff8552' },
  { id: 'apricot', name: '네온 앰버', color: '#ffb454' },
  { id: 'amber', name: '네온 레몬', color: '#ffe066' },
  { id: 'olive', name: '네온 라임', color: '#b9f05a' },
  { id: 'sage', name: '네온 민트', color: '#4be3a3' },
  { id: 'teal', name: '네온 시안', color: '#45e6e6' },
  { id: 'mist', name: '네온 스카이', color: '#5cc4ff' },
  { id: 'lavender', name: '네온 바이올렛', color: '#b193ff' },
  { id: 'plum', name: '네온 핑크', color: '#ff7ed1' },
];

const defaultIconColors: Record<string, string> = {
  '🎬': 'rose', '📺': 'lavender', '🎨': 'apricot', '📚': 'sage', '🎮': 'mist', '📡': 'plum',
  '🎵': 'teal', '🎭': 'terracotta', '🏆': 'amber', '📷': 'olive', '✈️': 'teal', '⭐': 'amber',
};

export function getIconColor(icon: string, colorId?: string): IconColor {
  const find = (id: string | undefined): IconColor | undefined => iconColors.find((color) => color.id === id);
  return find(colorId) ?? find(defaultIconColors[icon]) ?? iconColors[0];
}
