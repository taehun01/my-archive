/** 저장된 카테고리 이모지 → lucide 아이콘. 저장된 값과 이어지므로 이모지를 바꾸지 않는다. */
import {
  BookOpen, Camera, Clapperboard, Gamepad2, Music, Palette, Plane, RadioTower, Star, Theater, Trophy, Tv,
  type IconNode,
} from 'lucide';

export const categoryIconNodes: Record<string, IconNode> = {
  '🎬': Clapperboard, '📺': Tv, '🎨': Palette, '📚': BookOpen, '🎮': Gamepad2,
  '📡': RadioTower, '🎵': Music, '🎭': Theater, '🏆': Trophy, '📷': Camera,
  '✈️': Plane, '⭐': Star,
};
