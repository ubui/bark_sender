<script lang="ts">
  import { onMount } from 'svelte';
  import { localStore, syncStore, pushContent, EMPTY_GROUP } from '../utils';
  import type { Device } from '../types';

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
  const pushMsg = async (msg: Parameters<PushContent>[0]) => {
    sendStatus = 'sending';
    const isPushed = await pushContent(msg, sendTarget, sendGroup);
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
    }
  };
  const persistTarget = () => {
    if (sendTarget !== savedTarget) {
      savedTarget = sendTarget;
      localStore.set({ currentSelect: sendTarget });
    }
  };

  onMount(async () => {
    // 初始数据并行读取：一次批量 sync + 两次并行 local，替代原来的 5 次串行等待
    const [{ deviceList: devices, msgGroups: groups, rememberGroup }, currentSelect, currentGroup] =
      await Promise.all([
        syncStore.get(['deviceList', 'msgGroups', 'rememberGroup']),
        localStore.get('currentSelect'),
        localStore.get('currentGroup'),
      ]);

    deviceList = devices;
    sendTarget = currentSelect || devices[0]?.url || '';
    savedTarget = currentSelect || '';

    msgGroups = [EMPTY_GROUP, ...groups];
    sendGroup = rememberGroup ? currentGroup || EMPTY_GROUP : EMPTY_GROUP;
    savedGroup = currentGroup || EMPTY_GROUP;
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
  <button class="send-page" on:click={sendCurPage}>
    <i class="iconfont icon-computer" />发送页面网址
  </button>
  <button class="send-clipboard" on:click={sendClipboard}>
    <i class="iconfont icon-task" />发送剪贴板内容
  </button>
  <textarea class="clipboard-area" tabindex="-1" bind:this={clipboardTextArea} />
</div>
<div class="send-custom-area">
  <h3>发送自定义文字</h3>
  <div class="custom-main">
    <textarea placeholder="输入后，点击右下角按钮发送" bind:value={textAreaValue} />
    <button class="send-custom" on:click={sendCustomText}>发送</button>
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
    margin: 15px 10px 10px;
  }

  .send-status {
    height: 18px;
    margin-bottom: 4px;
    color: #666666;
    text-align: center;
    font-size: 12px;
    line-height: 18px;

    &.failed {
      color: #d92323;
    }
  }

  button {
    height: 35px;
    border-radius: 8px;
  }

  .iconfont {
    display: inline-block;
    margin-right: 6px;
    transform: scale(1.5); /* 使用 transform 放大而非改字号，以使 iconfont 保持垂直居中 */
  }

  .send-option-wrapper {
    display: flex;
    justify-content: flex-end;
    margin-bottom: 10px;
  }

  .send-option {
    flex: none;
    text-align: right;

    + * {
      margin-left: 10px;
    }
  }

  .select-wrapper {
    border-bottom: 1px solid #000000;
  }
  select {
    background-color: transparent;
    border: none;
  }

  .shortcuts {
    display: flex;
    justify-content: space-between;
    margin-bottom: 10px;

    > button {
      flex: none;
      width: 170px;
      color: #ffffff;
    }
  }

  .send-page {
    background-color: #3d87dc;
  }

  .send-clipboard {
    background-color: #60a604;
  }

  .clipboard-area {
    position: absolute;
    z-index: -1;
    opacity: 0;
  }

  .send-custom-area {
    h3 {
      margin: 10px 0 6px 2px; /* 2px 的 margin-left 起到视觉对齐效果 */
      font-size: 1.3em;
    }
  }

  .custom-main {
    display: flex;
    margin-bottom: 10px;

    textarea {
      flex: 1;
      height: 150px;
      padding: 5px;
      resize: vertical;
      /* overflow-y: scroll; 默认样式似乎更自然*/
    }
  }

  .send-custom {
    align-self: flex-end;
    width: 70px;
    margin-left: 10px;
    background-color: #d92323;
    color: #ffffff;
  }
</style>
