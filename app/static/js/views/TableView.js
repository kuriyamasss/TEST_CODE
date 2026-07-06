// 表格视图：树形 + 排序 + 行内编辑（计划/实际日期、备注）
window.AppComponents = window.AppComponents || {};

window.AppComponents.TableView = {
  props: { tasks: Array },
  emits: ['edit-task', 'changed'],
  template: `
    <div class="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm overflow-hidden flex flex-col" style="height:calc(100vh - 260px)">
      <div class="overflow-auto flex-1">
        <table class="w-full text-sm text-left">
          <thead class="bg-gray-50 dark:bg-gray-700/50 text-gray-500 dark:text-gray-400 text-[10px] uppercase tracking-wider border-b border-gray-200 dark:border-gray-600 sticky top-0">
            <tr>
              <th v-for="c in sortableCols" :key="c.k" class="px-4 py-3 cursor-pointer select-none whitespace-nowrap" @click="toggleSort(c.k)">
                <span class="flex items-center gap-1 hover:text-gray-700 dark:hover:text-gray-200">{{ c.label }}<span v-if="sortKey===c.k" class="text-[10px]">{{ sortDir==='asc'?'▲':'▼' }}</span></span>
              </th>
              <th class="px-4 py-3 text-blue-600 dark:text-blue-400 whitespace-nowrap">{{ t.actStart }}</th>
              <th class="px-4 py-3 text-blue-600 dark:text-blue-400 whitespace-nowrap">{{ t.actEnd }}</th>
              <th class="px-4 py-3 whitespace-nowrap">{{ t.assignee }}</th>
              <th class="px-4 py-3 whitespace-nowrap">{{ t.attachments }}</th>
              <th class="px-4 py-3 whitespace-nowrap">{{ t.remarks }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100 dark:divide-gray-700">
            <tr v-for="task in visible" :key="task.id" class="hover:bg-blue-50/30 dark:hover:bg-blue-900/10 transition-colors">
              <td class="px-4 py-2">
                <div class="flex items-center" :style="{paddingLeft: task.level*16+'px'}">
                  <button @click="toggle(task.id)" :class="'mr-1.5 text-gray-400 hover:text-gray-600 '+(task.children.length?'':'invisible')">
                    <i-chev-d v-if="expanded.has(task.id)" :size="13"/>
                    <i-chev-r v-else :size="13"/>
                  </button>
                  <span class="font-medium text-gray-800 dark:text-gray-200 cursor-pointer hover:text-blue-600" @click="$emit('edit-task', task)">{{ task.title }}</span>
                </div>
              </td>
              <td class="px-4 py-2"><input type="date" class="bg-transparent text-xs font-mono text-gray-600 dark:text-gray-400 border-0 focus:ring-0 p-0"
                                           :value="toDateVal(task.start_date)" @blur="update(task, 'start_date', $event.target.value)"/></td>
              <td class="px-4 py-2"><input type="date" class="bg-transparent text-xs font-mono text-gray-600 dark:text-gray-400 border-0 focus:ring-0 p-0"
                                           :value="toDateVal(task.end_date)" @blur="update(task, 'end_date', $event.target.value)"/></td>
              <td class="px-4 py-2 bg-blue-50/20 dark:bg-blue-900/10"><input type="date" class="bg-transparent text-xs font-mono text-blue-700 dark:text-blue-300 border-0 focus:ring-0 p-0"
                                           :value="toDateVal(task.actual_start_date)" @blur="update(task, 'actual_start_date', $event.target.value)"/></td>
              <td class="px-4 py-2 bg-blue-50/20 dark:bg-blue-900/10"><input type="date" class="bg-transparent text-xs font-mono text-blue-700 dark:text-blue-300 border-0 focus:ring-0 p-0"
                                           :value="toDateVal(task.actual_end_date)" @blur="update(task, 'actual_end_date', $event.target.value)"/></td>
              <td class="px-4 py-2">
                <div class="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-400">
                  <ui-avatar :name="task.assignee"/>{{ task.assignee || t.unassigned }}
                </div>
              </td>
              <td class="px-4 py-2">
                <span v-if="task.attachments && task.attachments.length"
                      class="inline-flex items-center gap-1 text-xs px-2 py-1 rounded bg-gray-100 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300">
                  <i-clip :size="10"/>{{ task.attachments.length }}
                </span>
                <span v-else class="text-gray-300 text-xs">—</span>
              </td>
              <td class="px-4 py-2"><input type="text" class="w-full bg-transparent text-xs text-gray-700 dark:text-gray-300 border-0 focus:ring-0 p-0 placeholder-gray-300"
                                           placeholder="..." :value="task.remarks" @blur="update(task, 'remarks', $event.target.value)"/></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  `,
  setup(props, { emit }) {
    const { ref, computed } = Vue;
    const expanded = ref(new Set());
    const sortKey = ref('');
    const sortDir = ref('asc');
    const t = computed(() => cfg.t);

    const sortableCols = computed(() => [
      { k: 'title', label: t.value.taskTitle },
      { k: 'start_date', label: t.value.planStart },
      { k: 'end_date', label: t.value.planEnd },
    ]);

    const treeFlat = computed(() => {
      const map = {};
      props.tasks.forEach(x => { map[x.id] = { ...x, children: [], level: 0 }; });
      const roots = [];
      props.tasks.forEach(x => {
        if (x.parent_id && map[x.parent_id]) {
          map[x.parent_id].children.push(map[x.id]);
          map[x.id].level = map[x.parent_id].level + 1;
        } else roots.push(map[x.id]);
      });
      const flat = [];
      (function walk(ns) { ns.forEach(n => { flat.push(n); if (n.children.length) walk(n.children); }); })(roots);
      return flat;
    });

    const sorted = computed(() => {
      if (!sortKey.value) return treeFlat.value;
      return [...treeFlat.value].sort((a, b) => {
        const av = a[sortKey.value] || '', bv = b[sortKey.value] || '';
        return sortDir.value === 'asc'
          ? String(av).localeCompare(String(bv))
          : String(bv).localeCompare(String(av));
      });
    });

    const visible = computed(() => sorted.value.filter(x => !x.parent_id || expanded.value.has(x.parent_id)));

    function toggleSort(k) {
      if (sortKey.value === k) sortDir.value = sortDir.value === 'asc' ? 'desc' : 'asc';
      else { sortKey.value = k; sortDir.value = 'asc'; }
    }
    function toggle(id) {
      const s = new Set(expanded.value);
      s.has(id) ? s.delete(id) : s.add(id);
      expanded.value = s;
    }
    async function update(task, field, val) {
      if ((task[field] || '') === (val || '')) return;
      await api.patch(`/api/tasks/${task.id}`, { [field]: val || null });
      emit('changed');
    }

    return { t, expanded, sortKey, sortDir, sortableCols, visible,
             toggleSort, toggle, update, toDateVal };
  },
};
