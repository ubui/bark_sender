import { syncStore, pushContent } from './utils';
import type { SyncStore, ContentToPush } from './types';

const enum PushType {
  TEXT = 'bark/text',
  LINK = 'bark/link',
  PAGE = 'bark/page',
}

// Storage 初始化
// 仅回写缺失 / 过期的键：onInstalled 在安装、扩展更新、浏览器更新时都会触发，
// 无条件整包 set 会白白唤醒 storage.sync 云同步（网络、CPU、能耗）
const initStorage = (): void => {
  chrome.storage.sync.get((storage) => {
    const thisStorage = storage as SyncStore;

    const hasDeviceList = (thisStorage.deviceList?.length || 0) > 0;

    const initStore: SyncStore = {
      isAutoCopy: thisStorage.isAutoCopy ?? true,
      archiveOption: thisStorage.archiveOption ?? 'default',
      pushSound: thisStorage.pushSound ?? '',
      shouldNotify: thisStorage.shouldNotify ?? true,
      rememberGroup: thisStorage.rememberGroup ?? false,
      deviceList: hasDeviceList ? thisStorage.deviceList : [],
      defaultDevice: hasDeviceList
        ? thisStorage.defaultDevice ?? (thisStorage.deviceList[0]?.url || '')
        : '',
      msgGroups: thisStorage.msgGroups || [],
    };

    const changedKeys = (Object.keys(initStore) as (keyof SyncStore)[]).filter(
      (key) => JSON.stringify(thisStorage[key]) !== JSON.stringify(initStore[key])
    );
    if (changedKeys.length === 0) {
      return;
    }
    const patch = changedKeys.reduce(
      (partial, key) => ({ ...partial, [key]: initStore[key] }),
      {}
    ) as Partial<SyncStore>;
    syncStore.set(patch);
  });
};

// 右键菜单相关
// 兼容说明：Safari 在 iOS 上不提供 contextMenus；macOS 上 create 抛错会中断后续菜单项的创建，
// 因此这里整体判空 + 逐项捕获，保证任一项失败不影响其余项
const createContextMenu = (item: Parameters<typeof chrome.contextMenus.create>[0]): void => {
  try {
    chrome.contextMenus.create(item);
  } catch (e) {
    console.error(e);
  }
};

const initContextMenus = (): void => {
  if (!chrome.contextMenus) {
    return;
  }

  const createAll = (): void => {
    createContextMenu({
      id: PushType.TEXT,
      title: '推送所选文字至 Bark',
      contexts: ['selection'],
    });
    createContextMenu({
      id: PushType.PAGE,
      title: '推送当前页面至 Bark',
      contexts: ['page'],
    });
    createContextMenu({
      id: PushType.LINK,
      title: '推送此链接至 Bark',
      contexts: ['link'],
    });
  };

  // 先清空再重建：菜单项在扩展 / 浏览器更新后仍然保留，直接重复 create 会抛
  // 「duplicate id」异常——异常构造与 console 落盘在每次更新时都白白消耗 CPU
  try {
    chrome.contextMenus.removeAll(createAll);
  } catch (e) {
    console.error(e);
    createAll();
  }
};

// 合并为单个 onInstalled 监听器：一次唤醒完成存储初始化与菜单重建，减少后台启动开销
chrome.runtime.onInstalled.addListener(() => {
  initStorage();
  initContextMenus();
});

chrome.contextMenus?.onClicked?.addListener((event, tab) => {
  let content: ContentToPush = { text: '' };
  switch (event.menuItemId) {
    case PushType.TEXT:
      content.text = event.selectionText || '';
      break;
    case PushType.PAGE:
      content.text = tab?.title || '';
      content.url = event.pageUrl;
      break;
    case PushType.LINK:
      content.text = event.selectionText || event.linkUrl || '';
      content.url = event.linkUrl;
      break;
    default:
      break;
  }
  pushContent(content);
});
