// 归档页：已归档项目灰度卡片
window.AppViews = window.AppViews || {};

window.AppViews.Archives = {
  template: `
    <div>
      <div class="flex justify-between items-end mb-7">
        <div>
          <h1 class="text-2xl font-bold flex items-center gap-2 dark:text-white"><i-archive :size="22" class="text-gray-400"/>{{ t.archives }}</h1>
          <p class="text-sm text-gray-500 dark:text-gray-400 mt-0.5">{{ t.archivedDesc }}</p>
        </div>
        <label class="relative">
          <i-search :size="14" class="absolute left-3 top-2.5 text-gray-400"/>
          <input class="pl-9 pr-3 py-2 border border-gray-200 dark:border-gray-700 rounded-lg text-sm w-52 bg-white dark:bg-gray-800 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                 :placeholder="t.search" v-model="search" @input="page=1"/>
        </label>
      </div>

      <div v-if="filtered.length===0" class="text-center py-16 text-gray-400 text-sm">{{ t.noArchived }}</div>
      <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        <div v-for="p in paged" :key="p.id" @click="open(p)"
             class="bg-gray-50 dark:bg-gray-800 p-5 rounded-xl border border-gray-200 dark:border-gray-700 hover:border-gray-400 hover:shadow-md transition-all cursor-pointer grayscale hover:grayscale-0 group">
          <div class="w-10 h-10 bg-gray-200 dark:bg-gray-700 rounded-xl flex items-center justify-center text-gray-400 mb-3"><i-briefcase :size="20"/></div>
          <h3 class="font-bold text-gray-600 dark:text-gray-400 mb-1 group-hover:text-gray-800 dark:group-hover:text-gray-200 transition-colors">{{ p.name }}</h3>
          <p class="text-gray-400 text-sm overflow-hidden" style="height:40px">{{ p.description }}</p>
          <div class="mt-4 pt-3 border-t border-gray-200 dark:border-gray-700 text-xs text-gray-400 font-mono">{{ fmtDate(p.created_at) }}</div>
        </div>
      </div>
      <ui-pager :page="page" :total="totalPages" @update:page="page=$event"/>
    </div>
  `,
  setup() {
    const { ref, computed } = Vue;
    const router = VueRouter.useRouter();
    const search = ref('');
    const page = ref(1);
    const PER = 9;

    const filtered = computed(() => store.projects.filter(p =>
      p.status === 'archived' && p.name.toLowerCase().includes(search.value.toLowerCase())));
    const paged = computed(() => filtered.value.slice((page.value - 1) * PER, page.value * PER));
    const totalPages = computed(() => Math.ceil(filtered.value.length / PER));

    if (!store.loaded) store.loadProjects();
    function open(p) { router.push('/p/' + p.id); }

    const t = computed(() => cfg.t);
    return { t, search, page, filtered, paged, totalPages, fmtDate, open };
  },
};
