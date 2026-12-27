<script lang="ts">
  import { onMount } from 'svelte';
  import { localStore, syncStore, pushContent, EMPTY_GROUP } from '../utils';
  import type { Device, PushCache } from '../types';

  const EMPTY_GROUP_NAME = '默认';

  let sendTarget: Device['url'] = '';
  let sendGroup = EMPTY_GROUP;

  type PushContent = typeof pushContent;
  type SendStatus = '' | 'sending' | 'sent' | 'failed' | 'emptyClipboard';
  let sendStatus: SendStatus = '';
  $: statusText =
    sendStatus === 'sending'
      ? '发送中…'
      : sendStatus === 'sent'
      ? '已发送'
      : sendStatus === 'failed'
      ? '发送失败'
      : sendStatus === 'emptyClipboard'
      ? '剪贴板为空，或无法读取剪贴板'
      : '';

  // 推送设置在弹窗打开时一次读入内存，点击发送后 0 次存储往返、立即发起请求
  let pushCache: PushCache | undefined;
  const pushMsg = async (msg: Parameters<PushContent>[0]) => {
    sendStatus = 'sending';
    const isPushed = await pushContent(msg, sendTarget, sendGroup, pushCache);
    sendStatus = isPushed ? 'sent' : 'failed';
  };

  const sendCurPage = async () => {
    const [text, url] = await new Promise<[string | undefined, string | undefined]>((resolve) => {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabList) => {
        const tab = tabList[0];
        resolve(tab ? [tab.title, tab.url] : ['', '']);
      });
    });
    if (text && url) {
      pushMsg({ text, url });
    }
  };

  let clipboardTextArea: HTMLTextAreaElement;
  // 读取剪贴板的兼容方案：
  // Chrome 上 execCommand('paste') 依赖 clipboardRead 权限，Safari 不支持该权限，
  // 因此优先走 Clipboard API（点击按钮即用户手势），失败后再退回隐藏 textarea 粘贴
  const readClipboard = async (): Promise<string> => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        return text;
      }
    } catch (e) {
      console.error(e);
    }

    try {
      clipboardTextArea.value = '';
      clipboardTextArea.focus();
      document.execCommand('paste');
      return clipboardTextArea.value;
    } catch (e) {
      console.error(e);
      return '';
    }
  };

  const sendClipboard = async () => {
    const text = (await readClipboard()).trim();
    if (text) {
      pushMsg({ text });
    } else {
      sendStatus = 'emptyClipboard';
    }
  };

  let textAreaValue = '';
  const sendCustomText = () => {
    const text = textAreaValue.trim();
    if (text) {
      pushMsg({ text });
    }
  };

  let deviceList: Device[] = [];
  let msgGroups: string[] = [];

  // 仅在值真正变化时写存储：blur 在每次失焦都会触发，
  // 无脑 set 会反复唤醒 storage 并触发同步，产生无谓的 CPU / 网络开销
  let savedTarget = '';
  let savedGroup = EMPTY_GROUP;
  const persistGroup = () => {
    if (sendGroup !== savedGroup) {
      savedGroup = sendGroup;
      localStore.set({ currentGroup: sendGroup });
      if (pushCache) {
        pushCache.currentGroup = sendGroup;
      }
    }
  };
  const persistTarget = () => {
    if (sendTarget !== savedTarget) {
      savedTarget = sendTarget;
      localStore.set({ currentSelect: sendTarget });
    }
  };

  onMount(async () => {
    // 初始数据两轮并行读取拿齐全部所需设置（sync 批量 + local 批量）
    const [
      {
        deviceList: devices,
        msgGroups: groups,
        rememberGroup,
        defaultDevice,
        isAutoCopy,
        archiveOption,
        pushSound,
        shouldNotify,
      },
      { currentSelect, currentGroup },
    ] = await Promise.all([
      syncStore.get([
        'deviceList',
        'msgGroups',
        'rememberGroup',
        'defaultDevice',
        'isAutoCopy',
        'archiveOption',
        'pushSound',
        'shouldNotify',
      ]),
      localStore.get(['currentSelect', 'currentGroup']),
    ]);

    deviceList = devices;
    sendTarget = currentSelect || devices[0]?.url || '';
    savedTarget = currentSelect || '';

    msgGroups = [EMPTY_GROUP, ...groups];
    sendGroup = rememberGroup ? currentGroup || EMPTY_GROUP : EMPTY_GROUP;
    savedGroup = currentGroup || EMPTY_GROUP;

    pushCache = {
      defaultDevice,
      rememberGroup,
      archiveOption,
      pushSound,
      isAutoCopy,
      shouldNotify,
      currentGroup: currentGroup || EMPTY_GROUP,
    };
  });
</script>

<div class="send-option-wrapper">
  <div class="send-option">
    <span>目标分组</span>
    <span class="select-wrapper">
      <select bind:value={sendGroup} on:blur={persistGroup}>
        {#each msgGroups as group}
          <option value={group}>{group === EMPTY_GROUP ? EMPTY_GROUP_NAME : group}</option>
        {/each}
      </select>
    </span>
  </div>
  <div class="send-option">
    <span>目标设备</span>
    <span class="select-wrapper">
      <select bind:value={sendTarget} on:blur={persistTarget}>
        {#each deviceList as { alias, url }}
          <option value={url}>{alias}</option>
        {/each}
      </select>
    </span>
  </div>
</div>
<div class="shortcuts">
  <button class="send-page" on:click={sendCurPage} disabled={sendStatus === 'sending'}>
    <i class="iconfont icon-computer" />发送页面网址
  </button>
  <button class="send-clipboard" on:click={sendClipboard} disabled={sendStatus === 'sending'}>
    <i class="iconfont icon-task" />发送剪贴板内容
  </button>
  <textarea class="clipboard-area" tabindex="-1" bind:this={clipboardTextArea} />
</div>
<div class="send-custom-area">
  <h3>发送自定义文字</h3>
  <div class="custom-main">
    <textarea placeholder="输入后，点击右下角按钮发送" bind:value={textAreaValue} />
    <button class="send-custom" on:click={sendCustomText} disabled={sendStatus === 'sending'}>
      发送
    </button>
  </div>
</div>
<div class="send-status" class:failed={sendStatus === 'failed' || sendStatus === 'emptyClipboard'}>
  {statusText}
</div>
<div class="footer">
  <a href="/options/index.html#fromPopup"><i class="iconfont icon-setup" />设置</a>
</div>

<style lang="scss">
  :global(body) {
    width: 350px;
    margin: 12px;
  }

  .send-option-wrapper {
    display: flex;
    justify-content: flex-end;
    gap: 12px;
    margin-bottom: 8px;
  }

  .send-option {
    flex: none;
    font-size: 12px;
    color: var(--text-secondary);
    text-align: right;
  }

  .select-wrapper {
    border-bottom: 1px solid var(--text-secondary);
  }
  select {
    max-width: 110px;
    padding: 1px 2px;
    font-size: 12px;
    color: var(--text-primary);
    background-color: transparent;
    border: none;
  }

  .shortcuts {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 8px;

    > button {
      flex: 1;
      height: 30px;
      color: #ffffff;
      font-size: 13px;
      font-weight: 500;
      border-radius: var(--radius-m);
    }
  }

  .send-page {
    background-color: #3d87dc;
  }

  .send-clipboard {
    background-color: #60a604;
  }

  .iconfont {
    display: inline-block;
    margin-right: 5px;
    transform: scale(1.3); /* 使用 transform 放大而非改字号，以使 iconfont 保持垂直居中 */
  }

  .clipboard-area {
    position: absolute;
    z-index: -1;
    opacity: 0;
  }

  .send-custom-area {
    h3 {
      margin: 8px 0 4px 2px;
      font-size: 12px;
      font-weight: 600;
    }
  }

  .custom-main {
    display: flex;
    gap: 8px;
    margin-bottom: 4px;

    textarea {
      flex: 1;
      height: 104px;
      padding: 6px 8px;
      font-size: 12px;
      line-height: 1.5;
      border: 1px solid var(--color-border);
      border-radius: 6px;
      resize: vertical;
    }
  }

  .send-custom {
    align-self: flex-end;
    width: 60px;
    height: 28px;
    color: #ffffff;
    font-size: 13px;
    font-weight: 500;
    background-color: #d92323;
    border-radius: var(--radius-m);
  }

  button:disabled {
    cursor: default;
    opacity: 0.55;
  }

  .send-status {
    min-height: 16px;
    margin-bottom: 2px;
    color: var(--text-secondary);
    font-size: 11px;
    line-height: 16px;
    text-align: center;

    &.failed {
      color: #d92323;
    }
  }
</style>
