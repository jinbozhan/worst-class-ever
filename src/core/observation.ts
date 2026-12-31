import type { Vec3 } from './vec.ts';

export type SnackId = 'chips' | 'cola' | 'burger';
export type ItemId = 'smoke' | 'dart' | 'banana';
/** 抽屉里零食之外的惊喜：道具，或能吹的泡泡糖 */
export type OfferId = ItemId | 'gum';

/**
 * 旁人能看到的身体状态。不含身份，也不含“是否在作案”：
 * 手举到嘴边可能是偷吃，也可能只是喝水。
 */
export interface Pose {
  body: 'seated' | 'standing' | 'crawling' | 'stunned' | 'escorted' | 'detained';
  action: 'none' | 'handToMouth' | 'lookDown' | 'write' | 'peek' | 'raiseHand' | 'whisper' | 'bend';
  bookUp: boolean;
  drawerOpen: boolean;
}

export type TeacherMotion = 'idle' | 'walk' | 'run' | 'write';

export interface TeacherObservation {
  self: {
    pos: Vec3;
    yaw: number;
    stamina: number;
    chalkReady: boolean;
    writing: boolean;
    stunned: boolean;
    /** 正在押送时的目的地 */
    escortTo: { x: number; z: number } | null;
  };
  students: {
    id: string;
    /** 看不见时为最后一次看到的位置 */
    pos: Vec3;
    /** 看不见时为 null */
    pose: Pose | null;
    suspicion: number;
  }[];
  heard: { pos: Vec3; loudness: number }[];
}

export interface PranksterObservation {
  self: {
    id: string;
    pos: Vec3;
    pose: Pose;
    suspicion: number;
    seat: { x: number; z: number };
    snacks: { id: SnackId; ready: boolean; yaw: number; pitch: number }[];
    /** 抽屉里有道具或泡泡糖时，看向它的视角 */
    offer: { yaw: number; pitch: number } | null;
    /** 手里的道具 */
    item: ItemId | null;
    /** 当前作案进度 0–1，做完归零 */
    progress: number;
  };
  mates: { id: string; pos: Vec3; body: Pose['body']; playerControlled: boolean }[];
  canPassNote: boolean;
  /** 还没做的跑腿任务所在位置 */
  errands: { x: number; z: number; standing: boolean }[];
  teacher: { pos: Vec3; yaw: number; motion: TeacherMotion };
  /** 此刻作案会不会被老师看见 */
  exposed: boolean;
}
