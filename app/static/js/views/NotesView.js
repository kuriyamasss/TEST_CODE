// 笔记视图（项目板内嵌）：左列表 + Markdown 分屏编辑/预览，Ctrl+S 保存
window.AppComponents = window.AppComponents || {};

window.AppComponents.NotesView = {
  props: { project: Object },
  template: `
    <div class="flex gap-4" style="height:calc(100vh - 260px)">
      <div style="width:230px" class="flex-shrink-0 flex flex-col">
        <button @click="createNote" class="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center justify-center gap-1.5 mb-3">
          <i-plus :size="14"/>{{ t.newNote }}
        </button>
        <div class="flex-1 overflow-y-auto space-y-1.5">
          <div v-for="n in notes" :key="n.id" @click="openNote(n.id)"
               :class="'p-2.5 rounded-lg cursor-pointer border transition-colors '+(current && current.id===n.id ? 'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800' : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 hover:border-blue-300')">
            <div class="font-medium text-sm truncate text-gray-800 dark:text-gray-200">{{ n.title }}</div>
            <div class="text-xs text-gray-400 mt-0.5">{{ n.updated_at }}</div>
          </div>
          <div v-if="notes.length===0" class="text-center py-10 text-gray-400 text-sm">{{ t.noNotes }}</div>
        </div>
      </div>

      <div v-if="current" class="flex-1 flex flex-col bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 min-w-0">
        <div class="flex gap-2 mb-3">
          <input class="flex-1 border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white font-medium focus:ring-2 focus:ring-blue-500 outline-none"
                 :placeholder="t.noteTitle" v-model="current.title"/>
          <button @click="save" :disabled="!dirty"
                  :class="'px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 '+(dirty?'bg-blue-600 hover:bg-blue-700 text-white':'bg-gray-100 dark:bg-gray-700 text-gray-400')">
            <i-save :size="14"/>{{ t.save }}
          </button>
          <button @click="remove" class="px-3 py-2 rounded-lg text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center gap-1"><i-trash :size="14"/></button>
        </div>
        <div class="flex-1 flex gap-3 min-h-0">
          <textarea class="flex-1 border border-gray-200 dark:border-gray-600 rounded-lg p-3 text-sm bg-white dark:bg-gray-700 dark:text-white font-mono resize-none focus:ring-2 focus:ring-blue-500 outline-none"
                    :placeholder="t.mdPlaceholder" v-model="current.content_md"></textarea>
          <div class="flex-1 border border-gray-200 dark:border-gray-600 rounded-lg p-3 overflow-y-auto md-preview text-sm dark:text-gray-200" v-html="rendered"></div>
        </div>
        <div class="text-xs text-gray-400 mt-2">
          {{ dirty ? t.unsaved : t.saved }} · {{ t.updatedAt }} {{ current.updated_at }}
        </div>
      </div>
      <div v-else class="flex-1 flex items-center justify-center text-gray-400 text-sm bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
        {{ t.noNotes }}
      </div>
    </div>
  `,
  setup(props) {
    const { ref, computed, onMounted, onBeforeUnmount } = Vue;
    const t = computed(() => cfg.t);
    const notes = ref([]);
    const current = ref(null);
    const snapshot = ref('');

    const dirty = computed(() =>
      current.value && JSON.stringify([current.value.title, current.value.content_md]) !== snapshot.value);
    const rendered = computed(() =>
      current.value ? DOMPurify.sanitize(marked.parse(current.value.content_md || '')) : '');

    async function load() {
      notes.value = await api.get(`/api/projects/${props.project.id}/notes`);
    }
    async function openNote(id) {
      if (dirty.value) await save();
      current.value = await api.get(`/api/notes/${id}`);
      snapshot.value = JSON.stringify([current.value.title, current.value.content_md]);
    }
    async function createNote() {
      const n = await api.post(`/api/projects/${props.project.id}/notes`, { title: t.value.newNote });
      await load();
      await openNote(n.id);
    }
    async function save() {
      if (!current.value) return;
      const updated = await api.patch(`/api/notes/${current.value.id}`, {
        title: current.value.title, content_md: current.value.content_md,
      });
      current.value.updated_at = updated.updated_at;
      snapshot.value = JSON.stringify([current.value.title, current.value.content_md]);
      await load();
    }
    async function remove() {
      if (!confirm(t.value.confirmDel)) return;
      await api.del(`/api/notes/${current.value.id}`);
      current.value = null;
      await load();
    }

    function onKeydown(e) {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); save(); }
    }
    onMounted(() => { load(); document.addEventListener('keydown', onKeydown); });
    onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown));

    return { t, notes, current, dirty, rendered, openNote, createNote, save, remove };
  },
};
