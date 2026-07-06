// 设置页：单价库（机台/线体/原料/人工）+ 数据目录/备份
window.AppViews = window.AppViews || {};

window.AppViews.Settings = {
  template: `
    <div class="max-w-3xl mx-auto">
      <h1 class="text-2xl font-bold dark:text-white mb-6">{{ t.settings }}</h1>

      <div class="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5 mb-5">
        <div class="flex justify-between items-center mb-4 flex-wrap gap-2">
          <h2 class="font-bold text-gray-800 dark:text-gray-200">{{ t.priceLibrary }}</h2>
          <div class="flex items-center gap-3">
            <label class="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400 cursor-pointer">
              <input type="checkbox" class="rounded accent-blue-600" v-model="showInactive" @change="load"/>{{ t.showInactive }}
            </label>
            <button @click="openAdd" class="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1">
              <i-plus :size="13"/>{{ t.addPriceItem }}
            </button>
          </div>
        </div>

        <div class="flex gap-2 mb-3">
          <button v-for="k in kinds" :key="k" @click="kind = k"
                  :class="'px-3.5 py-1.5 rounded-lg text-sm font-medium '+(kind===k?'bg-blue-600 text-white':'bg-gray-50 dark:bg-gray-700 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-600')">
            {{ kindLabel(k) }}
          </button>
        </div>

        <table class="w-full text-sm text-left">
          <thead class="text-gray-500 dark:text-gray-400 text-xs uppercase border-b border-gray-200 dark:border-gray-700">
            <tr>
              <th class="py-2">{{ t.name }}</th>
              <th class="py-2" v-if="kind==='material'">{{ t.unitLabel }}</th>
              <th class="py-2">{{ t.currency }}</th>
              <th class="py-2">{{ priceHeader }}</th>
              <th class="py-2 w-28"></th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100 dark:divide-gray-700">
            <tr v-for="p in filtered" :key="p.id" :class="p.active ? '' : 'opacity-50'">
              <td class="py-2.5 dark:text-gray-200">
                {{ p.name }}
                <span v-if="!p.active" class="ml-1 text-[10px] bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400 px-1.5 py-0.5 rounded">{{ t.inactiveTag }}</span>
              </td>
              <td class="py-2.5" v-if="kind==='material'">
                <input class="w-16 border border-gray-200 dark:border-gray-600 rounded-lg px-2 py-1 text-sm bg-white dark:bg-gray-700 dark:text-white"
                       v-model="p.unit" @change="saveItem(p)"/>
              </td>
              <td class="py-2.5">
                <select class="border border-gray-200 dark:border-gray-600 rounded-lg px-2 py-1 text-sm bg-white dark:bg-gray-700 dark:text-white"
                        v-model="p.currency" @change="saveItem(p)">
                  <option value="VND">₫ VND</option>
                  <option value="USD">$ USD</option>
                </select>
              </td>
              <td class="py-2.5">
                <input type="number" min="0" step="0.01"
                       class="w-28 border border-gray-200 dark:border-gray-600 rounded-lg px-2 py-1 text-sm bg-white dark:bg-gray-700 dark:text-white"
                       v-model.number="p.unit_price" @change="saveItem(p)"/>
              </td>
              <td class="py-2.5 text-right whitespace-nowrap">
                <button @click="toggleActive(p)" class="text-xs text-blue-600 dark:text-blue-400 hover:underline mr-2">
                  {{ p.active ? t.deactivate : t.activate }}
                </button>
                <button @click="removeItem(p)" class="text-xs text-red-500 hover:underline">{{ t.delete }}</button>
              </td>
            </tr>
            <tr v-if="filtered.length===0"><td colspan="4" class="text-center py-8 text-gray-400 text-sm">{{ t.noEntries }}</td></tr>
          </tbody>
        </table>
        <p class="text-xs text-gray-400 mt-3">{{ t.priceHint }}</p>
      </div>

      <div class="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
        <div class="flex justify-between items-center mb-3">
          <h2 class="font-bold text-gray-800 dark:text-gray-200">{{ t.dataSection }}</h2>
          <button @click="backup" class="px-3 py-1.5 rounded-lg text-sm border border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 flex items-center gap-1.5">
            <i-save :size="13"/>{{ t.backupNow }}
          </button>
        </div>
        <p class="text-sm text-gray-600 dark:text-gray-400 mb-1">{{ t.dataDir }}: <code class="text-xs bg-gray-100 dark:bg-gray-700 px-1.5 py-0.5 rounded">{{ dataDir }}</code></p>
        <p class="text-xs text-gray-400">{{ t.backupHint }}</p>
      </div>

      <ui-modal v-if="addDialog" @close="addDialog=false" width="max-w-sm">
        <template #title>{{ t.addPriceItem }} · {{ kindLabel(newItem.kind) }}</template>
        <form @submit.prevent="addItem" class="space-y-3">
          <div>
            <label class="block text-xs text-gray-500 dark:text-gray-400 mb-1">{{ t.name }}</label>
            <input class="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white" v-model="newItem.name" required/>
          </div>
          <div v-if="newItem.kind==='material'">
            <label class="block text-xs text-gray-500 dark:text-gray-400 mb-1">{{ t.unitLabel }}（kg/个/L…）</label>
            <input class="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white" v-model="newItem.unit"/>
          </div>
          <div>
            <label class="block text-xs text-gray-500 dark:text-gray-400 mb-1">{{ t.currency }}</label>
            <div class="flex bg-gray-100 dark:bg-gray-700 p-1 rounded-lg gap-0.5 w-fit">
              <button v-for="c in ['VND','USD']" :key="c" type="button" @click="newItem.currency = c"
                      :class="'px-4 py-1 text-xs font-bold rounded-md transition-all '+(newItem.currency===c?'bg-white dark:bg-gray-600 text-gray-900 dark:text-white shadow-sm':'text-gray-500 dark:text-gray-400')">
                {{ c === 'USD' ? '$ USD' : '₫ VND' }}
              </button>
            </div>
          </div>
          <div>
            <label class="block text-xs text-gray-500 dark:text-gray-400 mb-1">{{ priceHeaderFor(newItem.kind) }}</label>
            <input type="number" min="0" step="0.01" class="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white" v-model.number="newItem.unit_price"/>
          </div>
          <div class="flex justify-end gap-2 pt-1">
            <button type="button" @click="addDialog=false" class="px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">{{ t.cancel }}</button>
            <button type="submit" class="px-5 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium">{{ t.addPriceItem }}</button>
          </div>
        </form>
      </ui-modal>
    </div>
  `,
  setup() {
    const { ref, reactive, computed, onMounted } = Vue;
    const t = computed(() => cfg.t);
    const kinds = ['machine', 'line', 'material', 'labor'];
    const kind = ref('machine');
    const items = ref([]);
    const showInactive = ref(false);
    const dataDir = ref('');
    const addDialog = ref(false);
    const newItem = reactive({ kind: 'machine', name: '', unit: '', unit_price: 0, currency: 'VND' });

    const filtered = computed(() => items.value.filter(p => p.kind === kind.value));
    const priceHeader = computed(() => priceHeaderFor(kind.value));

    function kindLabel(k) {
      return { machine: t.value.kindMachine, line: t.value.kindLine,
               material: t.value.kindMaterial, labor: t.value.kindLabor }[k];
    }
    function priceHeaderFor(k) {
      if (k === 'material') return t.value.pricePerUnit;
      if (k === 'labor') return t.value.laborRateUnit;
      return t.value.ratePerHour;
    }

    async function load() {
      items.value = await api.get('/api/prices' + (showInactive.value ? '?all=1' : ''));
      dataDir.value = (await api.get('/api/health')).data_dir;
    }
    function openAdd() {
      Object.assign(newItem, { kind: kind.value, name: '', unit: '', unit_price: 0, currency: 'VND' });
      addDialog.value = true;
    }
    async function addItem() {
      if (!newItem.name.trim()) { toast.error(t.value.nameRequired); return; }
      await api.post('/api/prices', { ...newItem });
      addDialog.value = false;
      await load();
    }
    async function saveItem(p) {
      await api.patch(`/api/prices/${p.id}`, { name: p.name, unit: p.unit, unit_price: p.unit_price, currency: p.currency });
      toast.success(t.value.savedOk);
    }
    async function toggleActive(p) {
      await api.patch(`/api/prices/${p.id}`, { active: !p.active });
      await load();
    }
    async function removeItem(p) {
      if (!confirm(t.value.confirmDelEntry)) return;
      try {
        await api.del(`/api/prices/${p.id}`);
        toast.success(t.value.deletedOk);
      } catch (_) { /* 被引用时 api 已提示只能停用 */ }
      await load();
    }
    async function backup() {
      const r = await api.post('/api/backup');
      toast.success(t.value.backupDone + ' ' + r.path);
    }

    onMounted(load);
    return { t, kinds, kind, filtered, showInactive, dataDir, addDialog, newItem, priceHeader,
             kindLabel, priceHeaderFor, load, openAdd, addItem, saveItem, toggleActive, removeItem, backup };
  },
};
