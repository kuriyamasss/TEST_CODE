// 应用入口：顶部导航布局（设计稿）+ 路由 + 全局组件注册
(function () {
  dayjs.locale(cfg.lang === 'vi' ? 'vi' : 'zh-cn');
  dayjs.extend(window.dayjs_plugin_isoWeek);

  const routes = [
    { path: '/', component: AppViews.Dashboard },
    { path: '/archives', component: AppViews.Archives },
    { path: '/files', component: AppViews.FilesPage },
    { path: '/reports', component: AppViews.WeeklyReport },
    { path: '/settings', component: AppViews.Settings },
    { path: '/p/:id', component: AppViews.ProjectBoard },
  ];

  const router = VueRouter.createRouter({
    history: VueRouter.createWebHashHistory(),
    routes,
  });

  const App = {
    template: `
      <div class="min-h-screen bg-gray-50 dark:bg-gray-900 flex flex-col transition-colors duration-200">
        <header class="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 sticky top-0 z-40">
          <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex justify-between h-16 items-center">
            <div class="flex items-center gap-8">
              <div class="flex items-center gap-2 cursor-pointer" @click="$router.push('/')">
                <div class="bg-blue-600 p-1.5 rounded-lg"><i-layout :size="18" class="text-white"/></div>
                <span class="font-bold text-gray-900 dark:text-white tracking-tight hidden sm:block">{{ t.appName }}</span>
              </div>
              <nav class="hidden sm:flex gap-6">
                <button :class="navCls('/')" @click="$router.push('/')">{{ t.dashboard }}</button>
                <button :class="navCls('/files')" @click="$router.push('/files')">{{ t.projectFiles }}</button>
                <button :class="navCls('/reports')" @click="$router.push('/reports')">{{ t.reports }}</button>
                <button :class="navCls('/archives')" @click="$router.push('/archives')">{{ t.archives }}</button>
              </nav>
            </div>
            <div class="flex items-center gap-2">
              <button @click="cfg.toggleTheme()" class="p-2 rounded-full text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">
                <i-moon v-if="cfg.theme==='light'" :size="18"/>
                <i-sun v-else :size="18"/>
              </button>
              <button @click="cfg.setLang(cfg.lang==='zh'?'vi':'zh')"
                      class="flex items-center gap-1 px-2 py-1.5 rounded-md text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 text-xs font-bold">
                <i-globe :size="15"/> {{ cfg.lang==='zh' ? '中文' : 'VN' }}
              </button>
              <div class="w-px h-5 bg-gray-200 dark:bg-gray-700 mx-1"></div>
              <button @click="$router.push('/settings')"
                      :class="'p-2 rounded-full transition-colors '+($route.path==='/settings'?'text-blue-600 bg-blue-50 dark:bg-blue-900/30':'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700')">
                <i-settings :size="18"/>
              </button>
            </div>
          </div>
        </header>
        <main class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <router-view/>
        </main>
        <ui-toasts/>
      </div>
    `,
    setup() {
      const route = VueRouter.useRoute();
      function navCls(path) {
        const active = path === '/' ? route.path === '/' : route.path.startsWith(path);
        return 'inline-flex items-center px-1 pt-1 border-b-2 text-sm font-medium transition-colors ' +
          (active
            ? 'border-blue-500 text-gray-900 dark:text-white'
            : 'border-transparent text-gray-500 dark:text-gray-400 hover:border-gray-300 hover:text-gray-700 dark:hover:text-gray-200');
      }
      const t = Vue.computed(() => cfg.t);
      return { t, cfg, navCls };
    },
  };

  const app = Vue.createApp(App);
  app.use(router);

  // 图标
  for (const [name, comp] of Object.entries(AppIcons)) app.component(name, comp);
  // 基础 UI
  app.component('ui-toasts', AppUI.Toasts);
  app.component('ui-modal', AppUI.Modal);
  app.component('ui-ptag', AppUI.PTag);
  app.component('ui-avatar', AppUI.Avatar);
  app.component('ui-pager', AppUI.Pager);
  app.component('ui-file-modal', AppUI.FileModal);
  // 项目板子视图
  app.component('kanban-board', AppComponents.KanbanBoard);
  app.component('gantt-view', AppComponents.GanttView);
  app.component('table-view', AppComponents.TableView);
  app.component('costs-view', AppComponents.CostsView);
  app.component('notes-view', AppComponents.NotesView);

  app.mount('#app');
})();
