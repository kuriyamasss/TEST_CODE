// 周报页：列表 + Markdown 编辑/预览 + 定稿 + 打印/Excel（生成入口在仪表盘弹窗）
window.AppViews = window.AppViews || {};

window.AppViews.WeeklyReport = {
  template: `
    <div class="flex gap-4" style="height:calc(100vh - 130px)">
      <div style="width:250px" class="flex-shrink-0 flex flex-col">
        <h1 class="text-xl font-bold dark:text-white mb-3">{{ t.reportList }}</h1>
        <div class="flex-1 overflow-y-auto space-y-1.5">
          <div v-for="r in reports" :key="r.id" @click="openReport(r.id)"
               :class="'p-3 rounded-lg cursor-pointer border transition-colors '+(current && current.id===r.id ? 'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800' : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 hover:border-blue-300')">
            <div class="flex justify-between items-center">
              <span class="font-medium text-sm text-gray-800 dark:text-gray-200">{{ r.week_start }}<template v-if="r.week_end"> ~ {{ r.week_end }}</template></span>
              <span :class="'text-[10px] font-bold px-2 py-0.5 rounded '+(r.status==='final'?'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300':'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400')">
                {{ r.status==='final' ? t.final : t.draft }}
              </span>
            </div>
            <div class="text-xs text-gray-400 mt-1">{{ t.updatedAt }} {{ r.updated_at }}</div>
          </div>
          <div v-if="reports.length===0" class="text-center py-10 text-gray-400 text-sm">{{ t.noReports }}</div>
        </div>
      </div>

      <div v-if="current" class="flex-1 flex flex-col bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 min-w-0">
        <div class="flex flex-wrap items-center gap-2 mb-3">
          <span class="font-bold dark:text-white">{{ current.week_start }}<template v-if="current.week_end"> ~ {{ current.week_end }}</template></span>
          <span :class="'text-[10px] font-bold px-2 py-0.5 rounded '+(current.status==='final'?'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300':'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400')">
            {{ current.status==='final' ? t.final : t.draft }}
          </span>
          <div class="flex-1"></div>
          <button @click="save" :disabled="!dirty"
                  :class="'px-3 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1.5 '+(dirty?'bg-blue-600 hover:bg-blue-700 text-white':'bg-gray-100 dark:bg-gray-700 text-gray-400')">
            <i-save :size="13"/>{{ t.save }}
          </button>
          <button v-if="current.status==='draft'" @click="setStatus('final')"
                  class="px-3 py-1.5 rounded-lg text-sm font-medium bg-emerald-500 hover:bg-emerald-600 text-white flex items-center gap-1.5"><i-check :size="13"/>{{ t.finalize }}</button>
          <button v-else @click="setStatus('draft')"
                  class="px-3 py-1.5 rounded-lg text-sm font-medium border border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700">{{ t.unfinalize }}</button>
          <button @click="print" class="px-3 py-1.5 rounded-lg text-sm border border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 flex items-center gap-1.5">
            <i-printer :size="13"/>{{ t.printPdf }}
          </button>
          <button @click="exportXlsx" class="px-3 py-1.5 rounded-lg text-sm border border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 flex items-center gap-1.5">
            <i-dl :size="13"/>{{ t.exportExcel }}
          </button>
          <button @click="remove" class="px-2.5 py-1.5 rounded-lg text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"><i-trash :size="14"/></button>
        </div>
        <div class="flex-1 flex gap-3 min-h-0">
          <textarea class="flex-1 border border-gray-200 dark:border-gray-600 rounded-lg p-3 text-sm bg-white dark:bg-gray-700 dark:text-white font-mono resize-none focus:ring-2 focus:ring-blue-500 outline-none"
                    :readonly="current.status==='final'" v-model="current.content_md"></textarea>
          <div class="flex-1 border border-gray-200 dark:border-gray-600 rounded-lg p-4 overflow-y-auto md-preview text-sm dark:text-gray-200" v-html="rendered"></div>
        </div>
      </div>
      <div v-else class="flex-1 flex items-center justify-center text-gray-400 text-sm bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
        {{ t.pickReportHint }}
      </div>
    </div>
  `,
  setup() {
    const { ref, computed, onMounted } = Vue;
    const route = VueRouter.useRoute();
    const t = computed(() => cfg.t);
    const reports = ref([]);
    const current = ref(null);
    const snapshot = ref('');

    const dirty = computed(() => current.value && current.value.content_md !== snapshot.value);
    const rendered = computed(() =>
      current.value ? DOMPurify.sanitize(marked.parse(current.value.content_md || '')) : '');

    async function load() {
      reports.value = await api.get('/api/reports/weekly');
    }
    async function openReport(id) {
      if (dirty.value) await save();
      current.value = await api.get(`/api/reports/weekly/${id}`);
      snapshot.value = current.value.content_md;
    }
    async function save() {
      if (!current.value) return;
      const r = await api.patch(`/api/reports/weekly/${current.value.id}`,
                                { content_md: current.value.content_md });
      snapshot.value = r.content_md;
      current.value.updated_at = r.updated_at;
      await load();
    }
    async function setStatus(status) {
      if (dirty.value) await save();
      const r = await api.patch(`/api/reports/weekly/${current.value.id}`, { status });
      current.value.status = r.status;
      await load();
    }
    function print() { window.open(`/print/weekly-report/${current.value.id}`); }
    function exportXlsx() {
      const c = current.value;
      const projects = (c.project_ids || []).join(',');
      window.open(`/api/export/xlsx?type=weekly_report&start=${c.week_start}&end=${c.week_end || c.week_start}&projects=${projects}`);
    }
    async function remove() {
      if (!confirm(t.value.confirmDel)) return;
      await api.del(`/api/reports/weekly/${current.value.id}`);
      current.value = null;
      await load();
    }

    onMounted(async () => {
      await load();
      const openId = Number(route.query.open);
      if (openId) await openReport(openId);
      else if (reports.value.length) await openReport(reports.value[0].id);
    });

    return { t, reports, current, dirty, rendered,
             openReport, save, setStatus, print, exportXlsx, remove };
  },
};
