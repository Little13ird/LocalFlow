<script setup lang="ts">
import type { ScanAnalysisResult, ScanInsight } from '../../shared/types'
import AppIcon from './AppIcon.vue'

defineProps<{
  status: 'idle' | 'analyzing' | 'ready' | 'error'
  analysis: ScanAnalysisResult | null
  errorMessage?: string
}>()

const insightIcons: Record<ScanInsight['type'], string> = {
  duplicate: 'copy',
  large: 'grid',
  stale: 'clock',
  structure: 'folder',
  healthy: 'check'
}

const formatBytes = (value: number) => {
  if (value <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1)
  const amount = value / 1024 ** index
  return `${amount >= 10 || index === 0 ? amount.toFixed(0) : amount.toFixed(1)} ${units[index]}`
}
</script>

<template>
  <section class="scan-insight surface-panel">
    <header class="scan-insight-head">
      <span class="scan-insight-avatar"><AppIcon name="sparkles" :size="20"/></span>
      <div>
        <span>LOCALFLOW AI</span>
        <h2>扫描分析</h2>
      </div>
      <em :class="status">
        <i/>
        {{ status === 'analyzing' ? '分析中' : status === 'ready' ? '分析完成' : '分析失败' }}
      </em>
    </header>

    <div v-if="status === 'analyzing'" class="insight-loading">
      <div class="insight-orb"><AppIcon name="sparkles" :size="24"/></div>
      <div>
        <strong>正在理解你的文件结构</strong>
        <p>分析文件类型、空间占用、旧文件与疑似重复内容…</p>
        <span><i/><i/><i/></span>
      </div>
    </div>

    <div v-else-if="status === 'error'" class="insight-error">
      <AppIcon name="x" :size="18"/>
      <div><strong>暂时无法生成分析</strong><p>{{ errorMessage || '请稍后重新扫描' }}</p></div>
    </div>

    <template v-else-if="analysis">
      <p class="insight-summary">{{ analysis.summary }}</p>

      <div class="insight-metrics">
        <div><span>文件总量</span><strong>{{ analysis.totalFiles.toLocaleString() }}</strong></div>
        <div><span>占用空间</span><strong>{{ formatBytes(analysis.totalSize) }}</strong></div>
        <div><span>可释放空间</span><strong>{{ formatBytes(analysis.reclaimableSize) }}</strong></div>
      </div>

      <div class="insight-content">
        <div class="insight-list">
          <article v-for="insight in analysis.insights" :key="insight.type">
            <span :class="['insight-icon', insight.type]">
              <AppIcon :name="insightIcons[insight.type]" :size="17"/>
            </span>
            <div><strong>{{ insight.title }}</strong><p>{{ insight.description }}</p></div>
            <b>{{ insight.value }}</b>
          </article>
        </div>
        <aside>
          <span>AI 建议</span>
          <ul>
            <li v-for="recommendation in analysis.recommendations" :key="recommendation">
              <AppIcon name="check" :size="14"/>
              {{ recommendation }}
            </li>
          </ul>
        </aside>
      </div>
    </template>
  </section>
</template>

<style scoped lang="scss">
.scan-insight {
  padding: var(--space-6);
  overflow: hidden;
}

.scan-insight-head {
  display: flex;
  align-items: center;
  gap: var(--space-3);

  > div {
    flex: 1;

    span {
      display: block;
      margin-bottom: 3px;
      color: var(--color-primary-500);
      font-size: 10px;
      font-weight: var(--weight-bold);
      letter-spacing: .13em;
    }
  }

  h2 {
    margin: 0;
    color: var(--color-text-strong);
    font-size: var(--text-title-sm);
  }

  em {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    border-radius: 999px;
    background: rgba(79, 154, 115, .1);
    color: var(--color-success);
    font-size: 11px;
    font-style: normal;
    font-weight: var(--weight-semibold);

    i {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: currentColor;
    }

    &.analyzing {
      background: var(--color-primary-50);
      color: var(--color-primary-600);
    }

    &.error {
      background: rgba(201, 101, 101, .1);
      color: var(--color-danger);
    }
  }
}

.scan-insight-avatar {
  width: 42px;
  height: 42px;
  display: grid;
  place-items: center;
  border-radius: 14px;
  background: linear-gradient(145deg, var(--color-primary-600), var(--color-primary-400));
  color: #fff;
  box-shadow: 0 8px 18px rgba(91, 77, 184, .2);
}

.insight-loading {
  min-height: 138px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-5);

  strong {
    color: var(--color-text-strong);
    font-size: var(--text-label);
  }

  p {
    margin: 6px 0 12px;
    color: var(--color-text-secondary);
    font-size: var(--text-body-sm);
  }

  div > span {
    display: flex;
    gap: 5px;

    i {
      width: 5px;
      height: 5px;
      border-radius: 50%;
      background: var(--color-primary-400);
      animation: insight-dot 1.1s ease-in-out infinite;

      &:nth-child(2) { animation-delay: .14s; }
      &:nth-child(3) { animation-delay: .28s; }
    }
  }
}

.insight-orb {
  width: 58px;
  height: 58px;
  display: grid;
  place-items: center;
  border-radius: 20px;
  background: var(--color-primary-50);
  color: var(--color-primary-600);
  animation: insight-float 2s ease-in-out infinite;
}

.insight-error {
  min-height: 100px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-3);
  color: var(--color-danger);

  strong { font-size: var(--text-body); }
  p { margin: 4px 0 0; color: var(--color-text-secondary); font-size: var(--text-caption); }
}

.insight-summary {
  margin: var(--space-5) 0 var(--space-4);
  color: var(--color-text);
  font-size: var(--text-body);
  line-height: var(--line-relaxed);
}

.insight-metrics {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--space-3);
  margin-bottom: var(--space-4);

  div {
    padding: 14px 16px;
    border-radius: var(--radius-small);
    background: var(--color-surface-muted);
  }

  span {
    display: block;
    color: var(--color-text-tertiary);
    font-size: 11px;
  }

  strong {
    display: block;
    margin-top: 5px;
    color: var(--color-text-strong);
    font-size: var(--text-title-sm);
  }
}

.insight-content {
  display: grid;
  grid-template-columns: minmax(0, 1.65fr) minmax(220px, .75fr);
  gap: var(--space-4);
}

.insight-list {
  display: grid;
  gap: 8px;

  article {
    min-height: 54px;
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: 10px 12px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-small);
    background: rgba(255, 255, 255, .5);

    > div { flex: 1; min-width: 0; }
    strong { color: var(--color-text-strong); font-size: var(--text-body-sm); }
    p { margin: 3px 0 0; color: var(--color-text-secondary); font-size: 11px; }
    > b { color: var(--color-text); font-size: var(--text-caption); white-space: nowrap; }
  }
}

.insight-icon {
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  border-radius: 10px;
  background: var(--color-primary-50);
  color: var(--color-primary-600);

  &.duplicate { background: rgba(196, 138, 69, .1); color: var(--color-warning); }
  &.large { background: rgba(201, 101, 101, .1); color: var(--color-danger); }
  &.stale { background: rgba(86, 136, 184, .1); color: var(--color-info); }
  &.healthy { background: rgba(79, 154, 115, .1); color: var(--color-success); }
}

aside {
  padding: var(--space-4);
  border-radius: var(--radius-card);
  background: linear-gradient(145deg, var(--color-primary-50), rgba(232, 228, 255, .54));

  > span {
    color: var(--color-primary-700);
    font-size: 11px;
    font-weight: var(--weight-bold);
    letter-spacing: .08em;
  }

  ul {
    display: grid;
    gap: var(--space-3);
    margin: var(--space-3) 0 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    color: var(--color-text);
    font-size: var(--text-caption);
    line-height: var(--line-normal);

    svg {
      flex: none;
      margin-top: 2px;
      color: var(--color-primary-600);
    }
  }
}

@keyframes insight-dot {
  50% { opacity: .35; transform: translateY(-3px); }
}

@keyframes insight-float {
  50% { transform: translateY(-4px) rotate(3deg); }
}

@media (max-width: 1100px) {
  .insight-content { grid-template-columns: 1fr; }
}
</style>
