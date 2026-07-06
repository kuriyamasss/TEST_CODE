// 仪表盘：活跃项目卡片/列表 + 搜索 + 分页 + 新建项目 + 生成周报弹窗
window.AppViews = window.AppViews || {};

window.AppViews.Dashboard = {
  template: `
    <div>
      <div class="flex flex-wrap justify-between items-end gap-4 mb-7">
        <div>
          <h1 class="text-2xl font-bold text-gray-900 dark:text-white">{{ t.dashboard }}</h1>
          <p class="text-sm text-gray-500 dark:text-gray-400 mt-0.5">{{ t.activeOverview }}</p>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <label class="relative">
            <i-search :size="14" class="absolute left-3 top-2.5 text-gray-400"/>
            <input class="pl-9 pr-3 py-2 border border-gray-200 dark:border-gray-700 rounded-lg text-sm w-52 bg-white dark:bg-gray-800 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                   :placeholder="t.search" v-model="search" @input="page=1"/>
          </label>
          <div class="flex bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-1">
            <button @click="viewMode='grid'" :class="'p-2 rounded-md '+(viewMode==='grid'?'bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white':'text-gray-400')"><i-grid :size="16"/></button>
            <button @click="viewMode='list'" :class="'p-2 rounded-md '+(viewMode==='list'?'bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white':'text-gray-400')"><i-list :size="16"/></button>
          </div>
          <button @click="openReport" class="bg-pink-500 hover:bg-pink-600 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 shadow-md shadow-pink-500/20">
            <i-report :size="16"/>{{ t.weeklyReport }}
          </button>
          <button @click="showCreate=true" class="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 shadow-md shadow-blue-500/20">
            <i-plus :size="16"/>{{ t.newProject }}
          </button>
        </div>
      </div>

      <div v-if="filtered.length===0" class="text-center py-16 text-gray-400 text-sm">{{ t.noActive }}</div>

      <div v-else-if="viewMode==='grid'" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        <div v-for="p in paged" :key="p.id" @click="open(p)"
             class="bg-white dark:bg-gray-800 p-5 rounded-xl border border-gray-200 dark:border-gray-700 hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-xl hover:shadow-blue-500/5 transition-all cursor-pointer group relative overflow-hidden">
          <div class="absolute top-4 right-4 opacity-0 group-hover:opacity-100 transition-all translate-x-2 group-hover:translate-x-0"><i-chev-r :size="18" class="text-blue-500"/></div>
          <div class="w-10 h-10 bg-blue-50 dark:bg-blue-900/20 rounded-xl flex items-center justify-center text-blue-600 dark:text-blue-400 mb-3 group-hover:scale-110 transition-transform"><i-briefcase :size="20"/></div>
          <h3 class="font-bold text-gray-900 dark:text-white mb-1 pr-6">{{ p.name }}</h3>
          <p class="text-gray-500 dark:text-gray-400 text-sm line-clamp-2" style="height:40px">{{ p.description }}</p>
          <div class="mt-4 pt-3 border-t border-gray-100 dark:border-gray-700 text-xs text-gray-400 font-mono">{{ fmtDate(p.created_at) }}</div>
        </div>
      </div>

      <div v-else class="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden shadow-sm">
        <div v-for="p in paged" :key="p.id" @click="open(p)"
             class="flex items-center px-5 py-3.5 border-b border-gray-100 dark:border-gray-700 hover:bg-blue-50/30 dark:hover:bg-blue-900/10 cursor-pointer group transition-colors">
          <div class="w-9 h-9 bg-gray-100 dark:bg-gray-700 rounded-lg flex items-center justify-center text-gray-500 dark:text-gray-400 mr-4 group-hover:bg-blue-100 dark:group-hover:bg-blue-900/30 group-hover:text-blue-600 transition-colors flex-shrink-0"><i-briefcase :size="18"/></div>
          <div class="flex-1 min-w-0">
            <h3 class="font-semibold text-gray-900 dark:text-gray-100 text-sm truncate">{{ p.name }}</h3>
            <p class="text-xs text-gray-500 dark:text-gray-400 truncate">{{ p.description }}</p>
          </div>
          <span class="text-xs text-gray-400 font-mono mr-5 flex-shrink-0">{{ fmtDate(p.created_at) }}</span>
          <i-chev-r :size="16" class="text-gray-300 group-hover:text-blue-500 flex-shrink-0 transition-colors"/>
        </div>
      </div>

      <ui-pager :page="page" :total="totalPages" @update:page="page=$event"/>

      <!-- 新建项目 -->
      <ui-modal v-if="showCreate" @close="showCreate=false">
        <template #title>{{ t.newProject }}</template>
        <form @submit.prevent="create" class="space-y-3">
          <input ref="nameInput" class="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-4 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                 :placeholder="t.projectName" v-model="newProj.name" required/>
          <textarea class="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-4 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                    :placeholder="t.description" rows="3" v-model="newProj.description"></textarea>
          <div class="flex justify-end gap-2 pt-1">
            <button type="button" @click="showCreate=false" class="px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">{{ t.cancel }}</button>
            <button type="submit" class="px-5 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium">{{ t.newProject }}</button>
          </div>
        </form>
      </ui-modal>

      <!-- 生成周报 -->
      <ui-modal v-if="showReport" @close="showReport=false" width="max-w-lg">
        <template #title><i-report :size="20" class="text-pink-500"/>{{ t.weeklyReport }}</template>
        <div class="space-y-4">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">{{ t.startDate }}</label>
              <input type="date" class="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white" v-model="reportCfg.start"/>
            </div>
            <div>
              <label class="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">{{ t.endDate }}</label>
              <input type="date" class="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white" v-model="reportCfg.end"/>
            </div>
          </div>
          <div>
            <div class="flex justify-between items-center mb-2">
              <label class="text-xs font-medium text-gray-500 dark:text-gray-400">{{ t.selectProjects }}</label>
              <button @click="invert" class="text-xs text-blue-600 dark:text-blue-400 hover:underline">{{ t.invertSelection }}</button>
            </div>
            <div class="border border-gray-200 dark:border-gray-600 rounded-lg p-2 space-y-1 overflow-y-auto" style="max-height:176px">
              <label v-for="p in activeProjects" :key="p.id" class="flex items-center gap-2 p-1.5 hover:bg-gray-50 dark:hover:bg-gray-700 rounded cursor-pointer">
                <input type="checkbox" class="rounded accent-blue-600" :checked="reportCfg.selected.has(p.id)" @change="toggleSel(p.id)"/>
                <span class="text-sm text-gray-700 dark:text-gray-300">{{ p.name }}</span>
              </label>
            </div>
          </div>
          <div class="flex justify-end gap-2 pt-2 border-t border-gray-100 dark:border-gray-700">
            <button @click="showReport=false" class="px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">{{ t.cancel }}</button>
            <button @click="generateReport" class="px-5 py-2 text-sm bg-pink-500 hover:bg-pink-600 text-white rounded-lg font-medium flex items-center gap-1.5">
              <i-report :size="15"/>{{ t.generate }}
            </button>
          </div>
        </div>
      </ui-modal>
    </div>
  `,
  setup() {
    const { ref, reactive, computed, nextTick, watch } = Vue;
    const router = VueRouter.useRouter();
    const viewMode = ref('grid');
    const search = ref('');
    const page = ref(1);
    const showCreate = ref(false);
    const showReport = ref(false);
    const newProj = reactive({ name: '', description: '' });
    const PER = 9;

    // 默认区间：上周四 → 本周四（沿用设计稿约定）
    function defDates() {
      const today = new Date(), thu = new Date(today);
      thu.setDate(today.getDate() + (4 + 7 - today.getDay()) % 7);
      if (thu > today) thu.setDate(thu.getDate() - 7);
      const prev = new Date(thu);
      prev.setDate(thu.getDate() - 7);
      return { start: dayjs(prev).format('YYYY-MM-DD'), end: dayjs(thu).format('YYYY-MM-DD') };
    }
    const reportCfg = reactive({ ...defDates(), selected: new Set() });

    const activeProjects = computed(() => store.projects.filter(p => p.status === 'active'));
    const filtered = computed(() =>
      activeProjects.value.filter(p => p.name.toLowerCase().includes(search.value.toLowerCase())));
    const paged = computed(() => filtered.value.slice((page.value - 1) * PER, page.value * PER));
    const totalPages = computed(() => Math.ceil(filtered.value.length / PER));

    if (!store.loaded) store.loadProjects();

    function open(p) { router.push('/p/' + p.id); }

    async function create() {
      if (!newProj.name.trim()) return;
      await api.post('/api/projects', { ...newProj });
      showCreate.value = false;
      newProj.name = ''; newProj.description = '';
      toast.success(cfg.t.newProject + ' ✓');
      await store.loadProjects();
    }

    function openReport() {
      Object.assign(reportCfg, defDates());
      reportCfg.selected = new Set(activeProjects.value.map(p => p.id));
      showReport.value = true;
    }
    function toggleSel(id) {
      const s = new Set(reportCfg.selected);
      s.has(id) ? s.delete(id) : s.add(id);
      reportCfg.selected = s;
    }
    function invert() {
      const s = new Set(reportCfg.selected);
      activeProjects.value.forEach(p => s.has(p.id) ? s.delete(p.id) : s.add(p.id));
      reportCfg.selected = s;
    }
    async function generateReport() {
      if (reportCfg.selected.size === 0) { toast.error(cfg.t.pickProject); return; }
      const r = await api.post('/api/reports/weekly/generate', {
        start: reportCfg.start, end: reportCfg.end,
        project_ids: [...reportCfg.selected],
      });
      showReport.value = false;
      toast.success(cfg.t.generatedOk);
      router.push('/reports?open=' + r.id);
    }

    const t = computed(() => cfg.t);
    return { t, viewMode, search, page, showCreate, showReport, newProj, reportCfg,
             activeProjects, filtered, paged, totalPages, fmtDate,
             open, create, openReport, toggleSel, invert, generateReport };
  },
};
