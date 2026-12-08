import { registeredAsset } from './registry';

export const assets = {
  cat: registeredAsset('cats_header'),
  heart: registeredAsset('heart_pink_outline'),
  flower: registeredAsset('flower_pink'),
  cherries: registeredAsset('cherries_simple'),
  taskBook: registeredAsset('task_book'),
  taskStretch: registeredAsset('task_stretch'),
  work: registeredAsset('pencil_cup'),
  study: registeredAsset('books_upright'),
  home: registeredAsset('sprout'),
  originalPeekingCat: registeredAsset('original_peeking_cat'),
} as const;
export type AssetName = keyof typeof assets;

