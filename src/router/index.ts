import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/menu/:restaurantSlug',
      name: 'customer',
      component: () => import('@/views/CustomerExperience.vue'),
    },
    {
      path: '/admin',
      name: 'admin',
      component: () => import('@/views/AdminView.vue'),
    },
    {
      path: '/',
      redirect: '/menu/noir-table',
    },
  ],
})

export default router
