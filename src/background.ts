import { syncStore, pushContent } from './utils';
import type { SyncStore, ContentToPush } from './types';

const enum PushType {
  TEXT = 'bark/text',
  LINK = 'bark/link',
  PAGE = 'bark/page',
}

// Storage 初始化
chrome.runtime.onInstalled.addListener(() => {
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
    syncStore.set(initStore);
  });
});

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

chrome.runtime.onInstalled.addListener(() => {
  if (!chrome.contextMenus) {
    return;
  }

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
