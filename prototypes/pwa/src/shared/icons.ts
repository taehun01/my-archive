/** 화면에서 쓰는 lucide 아이콘. */
import {
  ArrowLeft, Bookmark, BookmarkCheck, BookmarkMinus, CalendarDays, CalendarHeart, Check, ChevronDown, ChevronLeft, ChevronRight, CirclePlay, createElement,
  Grid2x2, Grid3x3, GripVertical, HardDrive, Library, List, Pencil, Plus, RotateCcw, Search, Settings2, Shuffle, Star, Trash2, X,
  type IconNode,
} from 'lucide';
import { categoryIconNodes } from './categoryIcons';

const icons = {
  back: ArrowLeft, right: ChevronRight, close: X, plus: Plus,
  edit: Pencil, trash: Trash2, search: Search, settings: Settings2, again: RotateCcw,
  shuffle: Shuffle, calendar: CalendarDays, grip: GripVertical, library: Library, star: Star,
  previous: ChevronLeft, down: ChevronDown, check: Check,
  grid: Grid3x3, large: Grid2x2, list: List,
  bookmark: Bookmark, bookmarked: BookmarkCheck, unbookmark: BookmarkMinus, watching: CirclePlay, recap: CalendarHeart, file: HardDrive,
} satisfies Record<string, IconNode>;

export type IconName = keyof typeof icons;

export function icon(name: IconName): SVGElement {
  return createElement(icons[name], { 'aria-hidden': 'true', class: 'icon' });
}

export function categoryIcon(emoji: string): SVGElement {
  return createElement(categoryIconNodes[emoji] ?? Star, { 'aria-hidden': 'true', class: 'icon' });
}
