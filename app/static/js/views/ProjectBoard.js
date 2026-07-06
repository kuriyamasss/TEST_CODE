// 项目板：面包屑 + 搜索/筛选 + 视图切换（看板/甘特/表格/成本/笔记）+ 任务弹窗 + 项目设置
window.AppViews = window.AppViews || {};
window.AppComponents = window.AppComponents || {};

/* ── 看板（HTML5 原生拖拽，与设计稿一致） ── */
window.AppComponents.KanbanBoard = {
  props: { columns: Array },
  emits: ['add-task', 'edit-task', 'moved'],
  template: `
    <div class="flex gap-4 overflow-x-auto pb-4 items-start">
      <div v-for="col in columns" :key="col.id" style="width:288px;min-width:288px"
           class="flex flex-col bg-gray-100/60 dark:bg-gray-800/60 rounded-xl border border-gray-200 dark:border-gray-700"
           @dragover.prevent @drop="onDrop(col)">
        <div class="p-3 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
          <h3 class="font-semibold text-sm text-gray-700 dark:text-gray-200 flex items-center gap-2">
            {{ col.name }}
            <span class="text-xs bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 px-2 py-0.5 rounded-full text-gray-500 dark:text-gray-300">{{ col.tasks.length }}</span>
          </h3>
          <i-more :size="15" class="text-gray-400"/>
        </div>
        <div class="p-2 space-y-2 overflow-y-auto" style="min-height:160px;max-height:calc(100vh - 290px)">
          <div v-for="task in col.tasks" :key="task.id" draggable="true"
               @dragstart="dragged={task, colId: col.id}" @click="$emit('edit-task', task)"
               class="bg-white dark:bg-gray-700 p-3 rounded-lg border border-gray-200 dark:border-gray-600 shadow-sm hover:shadow-md hover:border-blue-300 dark:hover:border-blue-500 transition-all cursor-pointer">
            <div class="flex justify-between items-start mb-2">
              <ui-ptag :p="task.priority"/>
              <div class="flex items-center gap-1">
                <span v-if="warn(task)==='overdue'" class="text-[10px] bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400 px-1.5 py-0.5 rounded font-medium">{{ t.overdue }}</span>
                <span v-if="warn(task)==='soon'" class="text-[10px] bg-amber-100 text-amber-600 px-1.5 py-0.5 rounded font-medium">{{ t.dueSoon }}</span>
                <span v-if="task.parent_id" class="text-[10px] text-gray-400">{{ t.subTask }}</span>
              </div>
            </div>
            <p class="text-sm font-medium text-gray-800 dark:text-gray-100 mb-2 leading-snug">{{ task.title }}</p>
            <div class="mb-2">
              <div class="h-1.5 rounded-full bg-gray-100 dark:bg-gray-600 overflow-hidden">
                <div class="h-full rounded-full transition-all"
                     :class="task.progress>=100?'bg-emerald-500':task.progress>0?'bg-blue-500':'bg-gray-300'"
                     :style="{width: task.progress+'%'}"></div>
              </div>
            </div>
            <div class="flex justify-between items-center pt-2 border-t border-gray-50 dark:border-gray-600">
              <span class="flex items-center gap-1 text-xs text-gray-400"><i-clock :size="11"/>{{ fmtDate(task.end_date) }}</span>
              <ui-avatar :name="task.assignee"/>
            </div>
          </div>
        </div>
        <button @click="$emit('add-task', col.id)"
                class="m-2 py-2 flex items-center justify-center gap-1.5 text-xs font-medium text-gray-500 dark:text-gray-400 hover:bg-gray-200/50 dark:hover:bg-gray-700 rounded-lg border border-dashed border-gray-300 dark:border-gray-600 transition-colors">
          <i-plus :size="13"/> {{ t.createTask }}
        </button>
      </div>
    </div>
  `,
  setup(props, { emit }) {
    const { ref, computed } = Vue;
    const dragged = ref(null);
    function warn(task) {
      if (task.progress >= 100 || !task.end_date) return null;
      const diff = Math.ceil((new Date(task.end_date).getTime() - Date.now()) / 86400000);
      return diff < 0 ? 'overdue' : diff <= 2 ? 'soon' : null;
    }
    async function onDrop(col) {
      if (!dragged.value || dragged.value.colId === col.id) { dragged.value = null; return; }
      const taskId = dragged.value.task.id;
      dragged.value = null;
      await api.post(`/api/tasks/${taskId}/move`, { column_id: col.id });
      emit('moved');
    }
    const t = computed(() => cfg.t);
    return { t, dragged, warn, onDrop, fmtDate };
  },
};

/* ── 项目板主视图 ── */
window.AppViews.ProjectBoard = {
  template: `
    <div v-if="board" class="flex flex-col" style="min-height:calc(100vh - 130px)">
      <div class="flex flex-wrap justify-between items-center gap-4 mb-6">
        <div>
          <div class="flex items-center gap-1 text-xs text-gray-400 mb-1">
            <button @click="goBack" class="hover:text-blue-600">{{ t.dashboard }}</button>
            <i-chev-r :size="12"/><span class="text-gray-600 dark:text-gray-300">{{ board.project.name }}</span>
          </div>
          <h1 class="text-2xl font-bold text-gray-900 dark:text-gray-100">{{ board.project.name }}</h1>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <label class="relative">
            <i-search :size="14" class="absolute left-3 top-2.5 text-gray-400"/>
            <input class="pl-9 pr-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 dark:text-white text-sm w-44 focus:ring-2 focus:ring-blue-500 outline-none"
                   :placeholder="t.searchTasks" v-model="search"/>
          </label>
          <select class="py-2 px-3 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 dark:text-white text-sm" v-model="filterP">
            <option value="all">{{ t.priority }}</option>
            <option value="high">{{ t.hi }}</option>
            <option value="medium">{{ t.mi }}</option>
            <option value="low">{{ t.lo }}</option>
          </select>
          <button @click="openSettings" class="p-2 rounded-md text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800">
            <i-settings :size="18"/>
          </button>
          <div class="flex bg-gray-100 dark:bg-gray-800 p-1 rounded-lg border border-gray-200 dark:border-gray-700">
            <button v-for="v in views" :key="v.id" @click="view=v.id"
                    :class="'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all '+(view===v.id?'bg-white dark:bg-gray-600 text-gray-900 dark:text-white shadow-sm':'text-gray-500 dark:text-gray-400')">
              <component :is="v.icon" :size="14"/>{{ v.label }}
            </button>
          </div>
          <button @click="openCreate()" class="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 shadow-md shadow-blue-500/20 transition-all">
            <i-plus :size="14"/>{{ t.createTask }}
          </button>
        </div>
      </div>

      <div class="flex-1 min-h-0">
        <kanban-board v-if="view==='kanban'" :columns="filteredColumns"
                      @add-task="openCreate" @edit-task="openEdit" @moved="load"/>
        <gantt-view v-else-if="view==='gantt'" :tasks="filteredTasks" @edit-task="openEdit" @changed="load"/>
        <table-view v-else-if="view==='table'" :tasks="filteredTasks" @edit-task="openEdit" @changed="load"/>
        <costs-view v-else-if="view==='costs'" :project="board.project"/>
        <notes-view v-else-if="view==='notes'" :project="board.project"/>
      </div>

      <!-- 项目设置 -->
      <ui-modal v-if="showSettings" @close="showSettings=false">
        <template #title><i-settings :size="18"/>{{ t.settings }}</template>
        <form @submit.prevent="saveSettings" class="space-y-4">
          <div>
            <label class="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">{{ t.projectName }}</label>
            <input class="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none" v-model="ps.name" required/>
          </div>
          <div>
            <label class="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">{{ t.description }}</label>
            <textarea class="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none" rows="2" v-model="ps.description"></textarea>
          </div>
          <div>
            <label class="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">{{ t.status }}</label>
            <select class="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white" v-model="ps.status">
              <option value="active">{{ t.active }}</option>
              <option value="archived">{{ t.inactive }}</option>
            </select>
            <p class="text-xs text-gray-400 mt-1">{{ t.archiveHint }}</p>
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" @click="showSettings=false" class="px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">{{ t.cancel }}</button>
            <button type="submit" class="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium">{{ t.save }}</button>
          </div>
        </form>
      </ui-modal>

      <!-- 创建任务 -->
      <ui-modal v-if="showCreate" @close="showCreate=false" width="max-w-lg">
        <template #title>{{ t.createTask }}</template>
        <form @submit.prevent="submitCreate" class="space-y-4">
          <input class="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-4 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                 :placeholder="t.taskTitle" v-model="form.title" required/>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs text-gray-500 dark:text-gray-400 mb-1">{{ t.priority }}</label>
              <select class="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white" v-model="form.priority">
                <option value="high">{{ t.hi }}</option><option value="medium">{{ t.mi }}</option><option value="low">{{ t.lo }}</option>
              </select>
            </div>
            <div>
              <label class="block text-xs text-gray-500 dark:text-gray-400 mb-1">{{ t.assignee }}</label>
              <input class="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                     :placeholder="t.unassigned" v-model="form.assignee"/>
            </div>
            <div>
              <label class="block text-xs text-gray-500 dark:text-gray-400 mb-1">{{ t.planStart }}</label>
              <input type="date" class="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white" v-model="form.start_date"/>
            </div>
            <div>
              <label class="block text-xs text-gray-500 dark:text-gray-400 mb-1">{{ t.planEnd }}</label>
              <input type="date" class="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white" v-model="form.end_date"/>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3 p-3 bg-blue-50/50 dark:bg-blue-900/10 rounded-lg border border-blue-100 dark:border-blue-900">
            <div>
              <label class="block text-xs text-blue-600 dark:text-blue-400 mb-1">{{ t.actStart }}</label>
              <input type="date" class="w-full border border-blue-200 dark:border-blue-800 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800 dark:text-white" v-model="form.actual_start_date"/>
            </div>
            <div>
              <label class="block text-xs text-blue-600 dark:text-blue-400 mb-1">{{ t.actEnd }}</label>
              <input type="date" class="w-full border border-blue-200 dark:border-blue-800 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800 dark:text-white" v-model="form.actual_end_date"/>
            </div>
          </div>
          <div>
            <label class="block text-xs text-gray-500 dark:text-gray-400 mb-1">{{ t.parentTask }}</label>
            <select class="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white" v-model="form.parent_id">
              <option value="">{{ t.none }}</option>
              <option v-for="task in allTasks" :key="task.id" :value="task.id">{{ task.title }}</option>
            </select>
          </div>
          <textarea class="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-4 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                    :placeholder="t.description" rows="2" v-model="form.description"></textarea>
          <div class="flex justify-end gap-2 pt-1">
            <button type="button" @click="showCreate=false" class="px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">{{ t.cancel }}</button>
            <button type="submit" class="px-5 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium">{{ t.createTask }}</button>
          </div>
        </form>
      </ui-modal>

      <!-- 编辑任务 -->
      <ui-modal v-if="editTask" @close="editTask=null" width="max-w-2xl">
        <template #title>
          <div class="flex-1 mr-4">
            <span class="text-xs font-bold text-gray-400 uppercase tracking-wider">Task #{{ editTask.id }}</span>
            <input class="block text-xl font-bold text-gray-900 dark:text-white border-b border-transparent hover:border-gray-300 dark:hover:border-gray-600 focus:border-blue-500 outline-none w-full bg-transparent mt-1"
                   v-model="editTask.title"/>
          </div>
        </template>
        <form @submit.prevent="submitEdit" class="space-y-5">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div class="space-y-4">
              <div>
                <label class="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1">{{ t.description }}</label>
                <textarea class="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                          style="min-height:80px" v-model="editTask.description"></textarea>
              </div>
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1">{{ t.priority }}</label>
                  <select class="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white" v-model="editTask.priority">
                    <option value="high">{{ t.hi }}</option><option value="medium">{{ t.mi }}</option><option value="low">{{ t.lo }}</option>
                  </select>
                </div>
                <div>
                  <label class="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1">{{ t.assignee }}</label>
                  <input class="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                         v-model="editTask.assignee" :placeholder="t.unassigned"/>
                </div>
              </div>
              <div>
                <label class="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1">{{ t.progress }}</label>
                <div class="flex items-center gap-3">
                  <input type="range" min="0" max="100" step="5" class="flex-1 accent-blue-600" v-model.number="editTask.progress"/>
                  <span class="text-sm font-bold" :class="editTask.progress>=100?'text-emerald-600':editTask.progress>0?'text-blue-600':'text-gray-400'">{{ editTask.progress }}%</span>
                </div>
                <div class="h-2 rounded-full bg-gray-100 dark:bg-gray-700 mt-1 overflow-hidden">
                  <div class="h-full rounded-full transition-all" :class="editTask.progress>=100?'bg-emerald-500':'bg-blue-500'" :style="{width: editTask.progress+'%'}"></div>
                </div>
              </div>
              <div>
                <label class="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1">{{ t.remarks }}</label>
                <input class="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                       v-model="editTask.remarks" placeholder="..."/>
              </div>
              <div>
                <label class="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1">{{ t.parentTask }}</label>
                <select class="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white" v-model="editTask.parent_id">
                  <option :value="null">{{ t.none }}</option>
                  <option v-for="task in allTasks.filter(x => x.id !== editTask.id)" :key="task.id" :value="task.id">{{ task.title }}</option>
                </select>
              </div>
            </div>
            <div class="space-y-4">
              <div class="bg-gray-50 dark:bg-gray-900/50 p-4 rounded-xl border border-gray-100 dark:border-gray-700">
                <h4 class="text-xs font-bold text-gray-700 dark:text-gray-300 mb-3 flex items-center gap-1.5"><i-cal :size="13"/> {{ t.planned }} / {{ t.actual }}</h4>
                <div class="grid grid-cols-2 gap-2 mb-2">
                  <div>
                    <label class="block text-[10px] text-gray-500 mb-1">{{ t.planStart }}</label>
                    <input type="date" class="w-full border border-gray-200 dark:border-gray-600 rounded px-2 py-1.5 text-xs bg-white dark:bg-gray-700 dark:text-white" v-model="editTask.start_date"/>
                  </div>
                  <div>
                    <label class="block text-[10px] text-gray-500 mb-1">{{ t.planEnd }}</label>
                    <input type="date" class="w-full border border-gray-200 dark:border-gray-600 rounded px-2 py-1.5 text-xs bg-white dark:bg-gray-700 dark:text-white" v-model="editTask.end_date"/>
                  </div>
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <div>
                    <label class="block text-[10px] text-blue-500 mb-1">{{ t.actStart }}</label>
                    <input type="date" class="w-full border border-blue-200 dark:border-blue-900 rounded px-2 py-1.5 text-xs bg-white dark:bg-gray-700 dark:text-white" v-model="editTask.actual_start_date"/>
                  </div>
                  <div>
                    <label class="block text-[10px] text-blue-500 mb-1">{{ t.actEnd }}</label>
                    <input type="date" class="w-full border border-blue-200 dark:border-blue-900 rounded px-2 py-1.5 text-xs bg-white dark:bg-gray-700 dark:text-white" v-model="editTask.actual_end_date"/>
                  </div>
                </div>
              </div>
              <div class="bg-gray-50 dark:bg-gray-900/50 p-4 rounded-xl border border-gray-100 dark:border-gray-700">
                <h4 class="text-xs font-bold text-gray-700 dark:text-gray-300 mb-2 flex items-center gap-1.5"><i-clip :size="13"/>{{ t.attachments }}</h4>
                <div v-if="editTask.attachments && editTask.attachments.length" class="flex flex-wrap gap-1.5 mb-2">
                  <button type="button" v-for="f in editTask.attachments" :key="f.id" @click="preview=f"
                          class="flex items-center gap-1.5 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 px-2 py-1 rounded-md text-xs text-gray-700 dark:text-gray-300 hover:border-blue-400">
                    <i-file-text :size="11" class="text-blue-400"/>{{ f.original_name }}
                    <span class="text-gray-300 hover:text-red-400" @click.stop="removeAttachment(f)">×</span>
                  </button>
                </div>
                <p v-else class="text-xs text-gray-400 mb-2">{{ t.noAttach }}</p>
                <label class="text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer w-fit">
                  <i-plus :size="11"/>{{ t.upload }}
                  <input type="file" class="hidden" multiple @change="uploadAttachments"/>
                </label>
              </div>
            </div>
          </div>
          <div class="flex justify-between pt-3 border-t border-gray-100 dark:border-gray-700">
            <button type="button" @click="deleteTask" class="flex items-center gap-1.5 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 px-4 py-2 rounded-lg">
              <i-trash :size="15"/>{{ t.delete }}
            </button>
            <div class="flex gap-2">
              <button type="button" @click="editTask=null" class="px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">{{ t.cancel }}</button>
              <button type="submit" class="px-5 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium">{{ t.save }}</button>
            </div>
          </div>
        </form>
      </ui-modal>

      <ui-file-modal :file="preview" @close="preview=null"/>
    </div>
  `,
  setup() {
    const { ref, reactive, computed, watch } = Vue;
    const route = VueRouter.useRoute();
    const router = VueRouter.useRouter();
    const board = ref(null);
    const view = ref(['kanban', 'gantt', 'table', 'costs', 'notes'].includes(route.query.v) ? route.query.v : 'kanban');
    const search = ref('');
    const filterP = ref('all');
    const showSettings = ref(false);
    const showCreate = ref(false);
    const targetCol = ref(null);
    const editTask = ref(null);
    const preview = ref(null);
    const ps = reactive({ name: '', description: '', status: 'active' });
    const emptyForm = { title: '', description: '', priority: 'medium', assignee: '',
                        start_date: '', end_date: '', actual_start_date: '', actual_end_date: '', parent_id: '' };
    const form = reactive({ ...emptyForm });

    const t = computed(() => cfg.t);
    const views = computed(() => [
      { id: 'kanban', icon: 'i-kanban', label: t.value.board },
      { id: 'gantt', icon: 'i-cal', label: t.value.gantt },
      { id: 'table', icon: 'i-table', label: t.value.table },
      { id: 'costs', icon: 'i-money', label: t.value.costs },
      { id: 'notes', icon: 'i-note', label: t.value.notes },
    ]);

    const allTasks = computed(() =>
      board.value ? board.value.columns.flatMap(c => c.tasks) : []);

    function matches(task) {
      const q = search.value.toLowerCase().trim();
      if (filterP.value !== 'all' && task.priority !== filterP.value) return false;
      if (q && !task.title.toLowerCase().includes(q) && !(task.assignee || '').toLowerCase().includes(q)) return false;
      return true;
    }
    const filteredColumns = computed(() =>
      board.value ? board.value.columns.map(c => ({ ...c, tasks: c.tasks.filter(matches) })) : []);
    const filteredTasks = computed(() => allTasks.value.filter(matches));

    async function load() {
      board.value = await api.get(`/api/projects/${route.params.id}/board`);
    }
    watch(() => route.params.id, () => { if (route.params.id) load(); }, { immediate: true });

    function goBack() {
      router.push(board.value && board.value.project.status === 'active' ? '/' : '/archives');
    }

    function openSettings() {
      Object.assign(ps, {
        name: board.value.project.name,
        description: board.value.project.description,
        status: board.value.project.status,
      });
      showSettings.value = true;
    }
    async function saveSettings() {
      await api.patch(`/api/projects/${board.value.project.id}`, { ...ps });
      showSettings.value = false;
      toast.success(t.value.savedOk);
      await store.loadProjects();
      if (ps.status === 'archived') { router.push('/archives'); return; }
      await load();
    }

    function openCreate(colId) {
      targetCol.value = colId || (board.value.columns[0] && board.value.columns[0].id);
      Object.assign(form, emptyForm);
      showCreate.value = true;
    }
    async function submitCreate() {
      await api.post(`/api/projects/${board.value.project.id}/tasks`, {
        ...form, column_id: targetCol.value,
        parent_id: form.parent_id || null,
      });
      showCreate.value = false;
      toast.success(t.value.createTask + ' ✓');
      await load();
    }

    function openEdit(task) {
      editTask.value = JSON.parse(JSON.stringify(task));
    }
    async function submitEdit() {
      const e = editTask.value;
      await api.patch(`/api/tasks/${e.id}`, {
        title: e.title, description: e.description, priority: e.priority,
        assignee: e.assignee, remarks: e.remarks, progress: e.progress,
        start_date: e.start_date, end_date: e.end_date,
        actual_start_date: e.actual_start_date, actual_end_date: e.actual_end_date,
        parent_id: e.parent_id || null,
      });
      editTask.value = null;
      toast.success(t.value.savedOk);
      await load();
    }
    async function deleteTask() {
      if (!confirm(t.value.confirmDel)) return;
      await api.del(`/api/tasks/${editTask.value.id}`);
      editTask.value = null;
      toast.success(t.value.deletedOk);
      await load();
    }

    async function uploadAttachments(e) {
      for (const file of e.target.files) {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('task_id', editTask.value.id);
        const created = await api.post(`/api/projects/${board.value.project.id}/files`, fd);
        editTask.value.attachments.push({ id: created.id, original_name: created.original_name });
      }
      e.target.value = '';
      await load();
    }
    async function removeAttachment(f) {
      if (!confirm(t.value.confirmDelFile)) return;
      await api.del(`/api/files/${f.id}`);
      editTask.value.attachments = editTask.value.attachments.filter(x => x.id !== f.id);
      await load();
    }

    return { t, board, view, views, search, filterP, showSettings, showCreate, editTask, preview,
             ps, form, allTasks, filteredColumns, filteredTasks,
             load, goBack, openSettings, saveSettings, openCreate, submitCreate,
             openEdit, submitEdit, deleteTask, uploadAttachments, removeAttachment };
  },
};
