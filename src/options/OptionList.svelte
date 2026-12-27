<script lang="ts">
  import { onMount } from 'svelte';
  import { syncStore } from '../utils';
  import type { SyncStore } from '../types';

  type Options = Pick<
    SyncStore,
    'isAutoCopy' | 'shouldNotify' | 'archiveOption' | 'pushSound' | 'rememberGroup'
  >;
  let options: Options = {
    isAutoCopy: true,
    shouldNotify: true,
    archiveOption: 'default',
    pushSound: '',
    rememberGroup: false,
  };

  // 已持久化的值快照，用于变化检测
  let savedOptions: Options = { ...options };

  const updateOption = (optionKey: keyof Options) => {
    // 仅在值真正变化时写存储：select 的 blur 等事件每次都会触发，
    // 重复 set 会唤醒 storage 同步，产生无谓的 CPU / 网络开销
    if (options[optionKey] === savedOptions[optionKey]) {
      return;
    }
    (savedOptions as Record<string, unknown>)[optionKey] = options[optionKey];
    syncStore.set({ [optionKey]: options[optionKey] });
  };

  onMount(async () => {
    options = await syncStore.get([
      'isAutoCopy',
      'shouldNotify',
      'archiveOption',
      'pushSound',
      'rememberGroup',
    ]);
    savedOptions = { ...options };
  });
</script>

<div class="option-list">
  <h2 class="option-title">通用设置</h2>
  <div class="option-item">
    <label>
      推送文字时，自动复制到 iOS 剪贴板
      <input
        type="checkbox"
        bind:checked={options.isAutoCopy}
        on:change={() => updateOption('isAutoCopy')}
      />
    </label>
  </div>
  <div class="option-item">
    <span>iOS 端是否保存推送历史</span>
    <span class="select-wrapper">
      <select bind:value={options.archiveOption} on:blur={() => updateOption('archiveOption')}>
        <option value="default">跟随手机设置</option>
        <option value="always">始终保存</option>
        <option value="never">永不保存</option>
      </select>
    </span>
  </div>
  <div class="option-item">
    <label>
      iOS 端推送铃声
      <input
        type="text"
        placeholder="默认铃声"
        bind:value={options.pushSound}
        on:blur={() => updateOption('pushSound')}
      />
    </label>
  </div>
  <div class="option-item">
    <label>
      推送完成后发送通知
      <input
        type="checkbox"
        bind:checked={options.shouldNotify}
        on:change={() => updateOption('shouldNotify')}
      />
    </label>
  </div>
  <div class="option-item">
    <label>
      右键菜单及弹窗推送时，自动选择上一次的分组
      <input
        type="checkbox"
        bind:checked={options.rememberGroup}
        on:change={() => updateOption('rememberGroup')}
      />
    </label>
  </div>
</div>

<style lang="scss">
  .option-title {
    margin: 2px 0 6px;
    font-size: 13px;
    font-weight: 600;
  }

  .option-item {
    margin-bottom: 5px;
    font-size: 12px;

    select,
    input {
      margin: 0 0 0 6px;
      font-size: 12px;
    }

    .select-wrapper {
      border-bottom: 1px solid var(--text-secondary);
    }
    select {
      color: var(--text-primary);
      background-color: transparent;
      border: none;
    }

    input[type='text'] {
      border: none;
      border-bottom: 1px solid var(--text-secondary);
    }
    input[type='checkbox'] {
      vertical-align: middle;
    }
  }
</style>
