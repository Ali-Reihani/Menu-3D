<script setup lang="ts">
import { ref } from 'vue'
import { menuItems } from '@/data/demo'

const active = ref('dashboard')
const nav: [string, string][] = [
  ['dashboard', 'Overview'],
  ['menu', 'Menu'],
  ['orders', 'Orders'],
  ['tables', 'Tables'],
  ['theme', '3D Environment'],
]
</script>

<template>
  <main class="admin-shell">
    <aside class="admin-sidebar">
      <div class="admin-brand"><span><img src="/sia-wais-logo.png" alt="SIAWAIS" /></span><strong>SIAWAIS</strong></div>
      <nav>
        <button v-for="[id, label] in nav" :key="id" :class="{ active: active === id }" @click="active = id">
          {{ label }}
        </button>
      </nav>
      <a href="/menu/noir-table" class="preview-link">Open customer view</a>
    </aside>

    <section class="admin-content">
      <header class="admin-header">
        <div><p>RESTAURANT OS</p><h1>{{ nav.find((item) => item[0] === active)?.[1] ?? 'Overview' }}</h1></div>
        <button class="admin-avatar"><img src="/sia-wais-logo.png" alt="SIAWAIS" /></button>
      </header>

      <template v-if="active === 'dashboard'">
        <div class="metric-grid">
          <article><p>Orders today</p><strong>38</strong><small>+12.4%</small></article>
          <article><p>Revenue</p><strong>18,640 TRY</strong><small>+8.7%</small></article>
          <article><p>Average ticket</p><strong>490 TRY</strong><small>+3.2%</small></article>
          <article><p>Table activity</p><strong>87%</strong><small>Live</small></article>
        </div>
        <div class="admin-grid">
          <article class="chart-card">
            <header><p>Revenue</p><strong>Last 7 days</strong></header>
            <div class="chart-bars">
              <i v-for="(height, index) in [38, 52, 44, 72, 61, 88, 78]" :key="index" :style="{ height: `${height}%` }"></i>
            </div>
          </article>
          <article class="recent-card">
            <header><p>Recent orders</p><strong>Live</strong></header>
            <div v-for="(order, index) in [' · 4 items', 'Table 04 · 2 items', 'Table 09 · 6 items']" :key="order">
              <span>#NT-{{ 124 - index }}</span><strong>{{ order }}</strong><small>{{ ['Preparing', 'Pending', 'Ready'][index] }}</small>
            </div>
          </article>
        </div>
      </template>

      <template v-else-if="active === 'menu'">
        <div class="admin-toolbar"><p>{{ menuItems.length }} dishes</p><button>+ Add dish</button></div>
        <div class="admin-table">
          <div class="table-head"><span>Dish</span><span>Category</span><span>Price</span><span>Status</span></div>
          <div v-for="item in menuItems" :key="item.id" class="table-row">
            <span><img :src="item.image" alt="" /><strong>{{ item.name.en }}</strong></span>
            <span>{{ item.categoryId }}</span>
            <span>{{ item.price }} TRY</span>
            <span class="status">Available</span>
          </div>
        </div>
      </template>

      <template v-else-if="active === 'tables'">
        <div class="table-manager">
          <article v-for="table in ['01','02','03','04','05','06','09','12']" :key="table">
            <span>TABLE</span><strong>{{ table }}</strong><small>Active QR</small><button>Download QR</button>
          </article>
        </div>
      </template>

      <template v-else-if="active === 'orders'">
        <div class="orders-list">
          <article v-for="n in 6" :key="n"><span>#NT-{{ 124 - n }}</span><strong>Table {{ n + 3 }}</strong><p>{{ n + 1 }} items · {{ n * 140 + 250 }} TRY</p><button>Preparing</button></article>
        </div>
      </template>

      <template v-else>
        <div class="theme-editor">
          <div class="theme-preview"><img src="/sia-wais-logo.png" alt="SIAWAIS" /><button>Preview customer experience</button></div>
          <fieldset><legend>Environment preset</legend><label><input type="radio" checked /> Dark luxury</label><label><input type="radio" /> Infinite space</label><label><input type="radio" /> Real dining</label></fieldset>
        </div>
      </template>
    </section>
  </main>
</template>
