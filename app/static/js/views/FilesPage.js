// 项目文件页：项目文件夹（网格/列表）→ 文件表格（多选/批量zip下载/上传/预览/删除）
window.AppViews = window.AppViews || {};

window.AppViews.FilesPage = {
  template: `
    <!-- 打开某个项目：文件表格 -->
    <div v-if="opened" class="max-w-5xl mx-auto">
      <div class="flex items-center gap-4 mb-6">
        <button @click="closeProject" class="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full text-gray-500"><i-arr-l :size="22"/></button>
        <div>
          <div class="text-xs text-gray-400 mb-0.5">
            <span @click="closeProject" class="cursor-pointer hover:underline">{{ t.allProjects }}</span> / {{ opened.name }}
          </div>
          <h1 class="text-2xl font-bold dark:text-white">{{ t.projectFiles }}</h1>
        </div>
        <div class="flex-1 flex justify-end gap-2">
          <label class="flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-sm font-medium hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 cursor-pointer">
            <i-upload :size="16"/>{{ t.upload }}
            <input type="file" class="hidden" multiple @change="upload"/>
          </label>
          <button @click="downloadSelected"
                  :class="'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium '+(selected.size>0?'bg-blue-600 hover:bg-blue-700 text-white shadow':'bg-gray-100 dark:bg-gray-800 text-gray-400 cursor-not-allowed')">
            <i-dl :size="16"/>{{ t.downloadSelected }}({{ selected.size }})
          </button>
        </div>
      </div>
      <div class="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden shadow-sm">
        <table class="w-full text-sm text-left">
          <thead class="bg-gray-50 dark:bg-gray-700/50 text-gray-500 dark:text-gray-400 border-b border-gray-200 dark:border-gray-700 text-xs uppercase tracking-wider">
            <tr>
              <th class="px-5 py-3 w-10">
                <input type="checkbox" class="rounded accent-blue-600" :checked="selected.size===files.length && files.length>0" @change="toggleAll"/>
              </th>
              <th class="px-5 py-3">{{ t.fileName }}</th>
              <th class="px-5 py-3">{{ t.relatedTask }}</th>
              <th class="px-5 py-3">{{ t.date }}</th>
              <th class="px-5 py-3 text-right">{{ t.actions }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100 dark:divide-gray-700">
            <tr v-for="f in files" :key="f.id"
                :class="'hover:bg-blue-50/30 dark:hover:bg-blue-900/10 transition-colors '+(selected.has(f.id)?'bg-blue-50/50 dark:bg-blue-900/10':'')">
              <td class="px-5 py-3">
                <input type="checkbox" class="rounded accent-blue-600" :checked="selected.has(f.id)" @change="toggleSel(f.id)"/>
              </td>
              <td class="px-5 py-3 font-medium dark:text-gray-200">
                <div class="flex items-center gap-2"><i-file-text :size="15" class="text-blue-500 flex-shrink-0"/>{{ f.original_name }}</div>
              </td>
              <td class="px-5 py-3 text-gray-500 dark:text-gray-400 text-xs">{{ f.task_title || '—' }}</td>
              <td class="px-5 py-3 text-gray-400 font-mono text-xs">{{ fmtDate(f.uploaded_at) }}</td>
              <td class="px-5 py-3 text-right">
                <div class="flex justify-end gap-1">
                  <button @click="preview=f" class="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded"><i-eye :size="15"/></button>
                  <button @click="download(f)" class="p-1.5 text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 rounded"><i-dl :size="15"/></button>
                  <button @click="remove(f)" class="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 rounded"><i-trash :size="15"/></button>
                </div>
              </td>
            </tr>
            <tr v-if="files.length===0"><td colspan="5" class="text-center py-12 text-gray-400 text-sm">{{ t.noFiles }}</td></tr>
          </tbody>
        </table>
      </div>
      <ui-file-modal :file="preview" @close="preview=null"/>
    </div>

    <!-- 项目文件夹列表 -->
    <div v-else class="max-w-5xl mx-auto">
      <div class="flex justify-between items-end mb-6">
        <div>
          <h1 class="text-2xl font-bold dark:text-white">{{ t.projectFiles }}</h1>
          <p class="text-sm text-gray-500 dark:text-gray-400 mt-0.5">{{ t.browseByProject }}</p>
        </div>
        <div class="flex items-center gap-2">
          <label class="relative">
            <i-search :size="14" class="absolute left-3 top-2.5 text-gray-400"/>
            <input class="pl-9 pr-3 py-2 border border-gray-200 dark:border-gray-700 rounded-lg text-sm w-52 bg-white dark:bg-gray-800 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                   :placeholder="t.search" v-model="search" @input="page=1"/>
          </label>
          <div class="flex bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-1">
            <button @click="viewMode='grid'" :class="'p-2 rounded-md transition-all '+(viewMode==='grid'?'bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white':'text-gray-400')"><i-grid :size="16"/></button>
            <button @click="viewMode='list'" :class="'p-2 rounded-md transition-all '+(viewMode==='list'?'bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white':'text-gray-400')"><i-list :size="16"/></button>
          </div>
        </div>
      </div>

      <div v-if="filtered.length===0" class="text-center py-16 text-gray-400">{{ t.noFiles }}</div>
      <div v-else-if="viewMode==='grid'" class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5">
        <div v-for="p in paged" :key="p.id" @click="openProject(p)" class="group cursor-pointer">
          <div class="aspect-square bg-blue-50 dark:bg-blue-900/20 rounded-2xl border-2 border-blue-100 dark:border-blue-900 flex items-center justify-center mb-2 group-hover:border-blue-400 group-hover:shadow-lg transition-all">
            <i-folder :size="52" class="text-blue-300 dark:text-blue-700 group-hover:text-blue-500 transition-colors"/>
          </div>
          <p class="text-sm font-semibold text-center truncate text-gray-800 dark:text-gray-200 group-hover:text-blue-600 transition-colors">{{ p.name }}</p>
          <p class="text-xs text-gray-400 text-center">{{ new Date(p.created_at).getFullYear() }}</p>
        </div>
      </div>
      <div v-else class="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden shadow-sm">
        <div v-for="p in paged" :key="p.id" @click="openProject(p)"
             class="flex items-center px-5 py-3.5 border-b border-gray-100 dark:border-gray-700 hover:bg-blue-50/30 dark:hover:bg-blue-900/10 cursor-pointer group transition-colors">
          <i-folder :size="20" class="text-blue-300 mr-3 flex-shrink-0"/>
          <span class="flex-1 font-medium text-gray-800 dark:text-gray-200 text-sm">{{ p.name }}</span>
          <span class="text-xs text-gray-400 mr-4 font-mono">{{ fmtDate(p.created_at) }}</span>
          <i-chev-r :size="15" class="text-gray-300 group-hover:text-blue-500 transition-colors"/>
        </div>
      </div>
      <ui-pager :page="page" :total="totalPages" @update:page="page=$event"/>
    </div>
  `,
  setup() {
    const { ref, computed } = Vue;
    const opened = ref(null);
    const files = ref([]);
    const viewMode = ref('grid');
    const search = ref('');
    const page = ref(1);
    const selected = ref(new Set());
    const preview = ref(null);
    const PER = 12;
    const t = computed(() => cfg.t);

    const filtered = computed(() => store.projects.filter(p =>
      p.name.toLowerCase().includes(search.value.toLowerCase())));
    const paged = computed(() => filtered.value.slice((page.value - 1) * PER, page.value * PER));
    const totalPages = computed(() => Math.ceil(filtered.value.length / PER));

    if (!store.loaded) store.loadProjects();

    async function loadFiles() {
      files.value = await api.get(`/api/projects/${opened.value.id}/files`);
    }
    async function openProject(p) {
      opened.value = p;
      selected.value = new Set();
      await loadFiles();
    }
    function closeProject() { opened.value = null; selected.value = new Set(); }

    function toggleSel(id) {
      const s = new Set(selected.value);
      s.has(id) ? s.delete(id) : s.add(id);
      selected.value = s;
    }
    function toggleAll(e) {
      selected.value = e.target.checked ? new Set(files.value.map(f => f.id)) : new Set();
    }

    async function upload(e) {
      for (const file of e.target.files) {
        const fd = new FormData();
        fd.append('file', file);
        await api.post(`/api/projects/${opened.value.id}/files`, fd);
      }
      e.target.value = '';
      toast.success(t.value.upload + ' ✓');
      await loadFiles();
    }
    function download(f) { window.open(`/api/files/${f.id}/download`); }
    function downloadSelected() {
      if (selected.value.size === 0) return;
      window.open(`/api/files/zip?ids=${[...selected.value].join(',')}`);
      selected.value = new Set();
    }
    async function remove(f) {
      if (!confirm(t.value.confirmDelFile)) return;
      await api.del(`/api/files/${f.id}`);
      toast.success(t.value.deletedOk);
      await loadFiles();
    }

    return { t, opened, files, viewMode, search, page, selected, preview,
             filtered, paged, totalPages, fmtDate,
             openProject, closeProject, toggleSel, toggleAll, upload, download, downloadSelected, remove };
  },
};
