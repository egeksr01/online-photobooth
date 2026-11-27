export type PhotoboothMode = 'solo' | 'duo';

export type StripLayout = 'film8' | 'strip8' | 'film' | 'strip' | 'grid2x2';

export type FrameColor = 'black' | 'white' | 'cream' | 'pink' | 'navy';

export type PhotoFilter = 'normal' | 'bw' | 'vintage' | 'warm' | 'cool' | 'soft';

export type FaceEffectId =
  | 'none'
  | 'dog'
  | 'rainbow'
  | 'butterfly'
  | 'laser'
  | 'hearteyes'
  | 'glasses'
  | 'crown'
  | 'devil';

export interface FaceEffectOption {
  id: FaceEffectId;
  label: string;
  emoji: string;
}

export interface StickerItem {
  id: string;
  emoji: string;
  x: number; // percentage 0-100
  y: number; // percentage 0-100
  size: number;
}

export interface PhotoboothConfig {
  layout: StripLayout;
  frameColor: FrameColor;
  filter: PhotoFilter;
  headerText: string;
  footerText: string;
  showDate: boolean;
  stickers: StickerItem[];
}

export type WebRTCMessage =
  | { type: 'READY'; peerId: string }
  | { type: 'START_CAPTURE' }
  | { type: 'COUNTDOWN_TICK'; count: number | null; shotIndex: number; status?: string }
  | { type: 'FLASH_TRIGGER'; shotIndex?: number }
  | { type: 'SHOT_TAKEN'; photo: string; shotIndex: number }
  | { type: 'PHOTOS_SYNC'; photos: string[] }
  | { type: 'CANCEL_CAPTURE' }
  | { type: 'CHAT_MESSAGE'; text: string; sender: string };
