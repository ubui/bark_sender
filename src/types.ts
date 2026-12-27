export interface Device {
  alias: string;
  url: string;
}

export type ArchiveOption = 'default' | 'never' | 'always';

export interface SyncStore {
  isAutoCopy: boolean;
  archiveOption: ArchiveOption;
  pushSound: string;
  shouldNotify: boolean;
  rememberGroup: boolean;
  deviceList: Device[];
  defaultDevice: Device['url'];
  msgGroups: string[];
}

export interface LocalStore {
  currentSelect: Device['url'];
  currentGroup: string;
}

/** 推送链路所需的全部设置。调用方已在内存中持有时传入，可跳过存储往返、点击后立即发起请求 */
export type PushCache = Pick<
  SyncStore,
  'defaultDevice' | 'rememberGroup' | 'archiveOption' | 'pushSound' | 'isAutoCopy' | 'shouldNotify'
> & { currentGroup: string };

export interface ContentToPush {
  text: string;
  url?: string;
}
