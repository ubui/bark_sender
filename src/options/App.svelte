<script lang="ts">
  import OptionList from './OptionList.svelte';
  import DeviceList from './DeviceList.svelte';
  import MsgGroupList from './MsgGroupList.svelte';

  const isFromPopup = location.hash === '#fromPopup';
</script>

<OptionList />
<DeviceList />
<MsgGroupList />
<div class="footer" class:hidden={!isFromPopup}>
  <a href="/popup/index.html"><i class="iconfont icon-undo" />返回</a>
</div>

<style lang="scss">
  :global(body) {
    width: 350px;
    margin: 12px;
  }

  .footer {
    &.hidden {
      visibility: hidden;
    }
    a .iconfont {
      transform: scale(1.3);
    }
  }
</style>
