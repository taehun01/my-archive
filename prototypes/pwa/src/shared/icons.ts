/** 새 버전들이 함께 쓰는 lucide 아이콘. */
import {
  ArrowDownUp, ArrowLeft, ArrowUp, CalendarDays, Camera, Check, ChevronDown, ChevronLeft, ChevronRight, createElement,
  GripVertical, ImageOff, LayoutGrid, Library, Pencil, Plus, RotateCcw, Search, Settings2, Shuffle, Star, Trash2, X,
  type IconNode,
} from 'lucide';
import { categoryIconNodes } from './categoryIcons';

const icons = {
  back: ArrowLeft, up: ArrowUp, left: ChevronLeft, right: ChevronRight, down: ChevronDown, close: X, check: Check, plus: Plus,
  edit: Pencil, trash: Trash2, search: Search, settings: Settings2, sort: ArrowDownUp, again: RotateCcw,
  shuffle: Shuffle, grid: LayoutGrid, calendar: CalendarDays, camera: Camera, grip: GripVertical, noImage: ImageOff,
  library: Library, star: Star,
} satisfies Record<string, IconNode>;

export type IconName = keyof typeof icons;

export function icon(name: IconName): SVGElement {
  return createElement(icons[name], { 'aria-hidden': 'true', class: 'icon' });
}

export function categoryIcon(emoji: string): SVGElement {
  return createElement(categoryIconNodes[emoji] ?? Star, { 'aria-hidden': 'true', class: 'icon' });
}
