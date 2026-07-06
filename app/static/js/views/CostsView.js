// 成本视图：五类业务单据（试模/印刷喷漆/采购/送样/其他）
// 金额 = 单价库自动计算 + 可手改（手改显示"手动"徽章）；所有单价录单时快照
window.AppComponents = window.AppComponents || {};

/* ── 原料明细行编辑器 ── */
window.AppComponents.MaterialRows = {
  // rows: [{material_id, qty}]（可变）；materials: 单价库原料（已按单据币种过滤）
  props: { rows: Array, materials: Array, currency: { type: String, default: 'VND' } },
  emits: ['changed'],
  template: `
    <div>
      <label class="block text-xs text-gray-500 dark:text-gray-400 mb-1">{{ t.materials }}</label>
      <div v-for="(row, i) in rows" :key="i" class="flex items-center gap-2 mb-1.5">
        <select class="flex-1 border border-gray-300 dark:border-gray-600 rounded-lg px-2 py-1.5 text-sm bg-white dark:bg-gray-700 dark:text-white"
                v-model="row.material_id" @change="$emit('changed')">
          <option :value="null" disabled>{{ t.materialCol }}</option>
          <option v-for="m in materials" :key="m.id" :value="m.id">{{ m.name }}（{{ fmtMoney(m.unit_price, m.currency) }}/{{ m.unit || '-' }}）</option>
        </select>
        <input type="number" min="0" step="0.01" class="w-24 border border-gray-300 dark:border-gray-600 rounded-lg px-2 py-1.5 text-sm bg-white dark:bg-gray-700 dark:text-white"
               :placeholder="t.qty" v-model.number="row.qty" @input="$emit('changed')"/>
        <span class="w-10 text-xs text-gray-400">{{ unitOf(row) }}</span>
        <span class="w-24 text-right text-xs text-gray-600 dark:text-gray-300">{{ fmtMoney(lineCost(row), currency) }}</span>
        <button type="button" @click="rows.splice(i,1); $emit('changed')" class="text-gray-300 hover:text-red-500"><i-x :size="14"/></button>
      </div>
      <button type="button" @click="rows.push({material_id: null, qty: 0})"
              class="text-xs text-blue-600 dark:text-blue-400 hover:underline">{{ t.addMaterialRow }}</button>
    </div>
  `,
  setup(props) {
    const t = Vue.computed(() => cfg.t);
    function item(row) { return props.materials.find(m => m.id === row.material_id); }
    function unitOf(row) { const m = item(row); return m ? m.unit : ''; }
    function lineCost(row) { const m = item(row); return m ? (row.qty || 0) * m.unit_price : 0; }
    return { t, unitOf, lineCost, fmtMoney };
  },
};

/* ── 成本主视图 ── */
window.AppComponents.CostsView = {
  props: { project: Object },
  components: { MaterialRows: window.AppComponents.MaterialRows },
  template: `
    <div>
      <div class="flex flex-wrap gap-2 items-center mb-4">
        <input type="date" class="border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800 dark:text-white" v-model="from" @change="load"/>
        <span class="text-gray-400">→</span>
        <input type="date" class="border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800 dark:text-white" v-model="to" @change="load"/>
        <div class="flex-1"></div>
        <button @click="exportXlsx" class="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-sm font-medium hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200">
          <i-dl :size="15"/>{{ t.exportExcel }}
        </button>
        <button @click="printPage" class="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-sm font-medium hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200">
          <i-printer :size="15"/>{{ t.printPdf }}
        </button>
      </div>

      <!-- 汇总卡片（分币种，不折算） -->
      <div v-if="summary" class="grid grid-cols-2 md:grid-cols-6 gap-3 mb-5">
        <div class="bg-blue-600 text-white p-4 rounded-xl">
          <div class="text-xs opacity-80 mb-1">{{ t.totalCost }}</div>
          <div class="text-lg font-bold leading-snug">{{ fmtMoney(summary.totals.usd, 'USD') }}</div>
          <div class="text-lg font-bold leading-snug">{{ fmtMoney(summary.totals.vnd, 'VND') }}</div>
        </div>
        <div v-for="row in summary.by_type" :key="row.entry_type"
             class="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700 cursor-pointer hover:border-blue-400"
             @click="tab = row.entry_type">
          <div class="text-xs text-gray-400 mb-1">{{ typeLabel(row.entry_type) }}（{{ row.count }} {{ t.countUnit }}）</div>
          <div v-if="row.usd" class="text-base font-bold text-gray-800 dark:text-gray-100 leading-snug">{{ fmtMoney(row.usd, 'USD') }}</div>
          <div v-if="row.vnd || !row.usd" class="text-base font-bold text-gray-800 dark:text-gray-100 leading-snug">{{ fmtMoney(row.vnd, 'VND') }}</div>
        </div>
      </div>

      <!-- 类型 tab + 新增 -->
      <div class="flex gap-2 mb-3 flex-wrap">
        <button v-for="tp in types" :key="tp" @click="tab = tp"
                :class="'px-4 py-1.5 rounded-lg text-sm font-medium '+(tab===tp?'bg-blue-600 text-white':'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700')">
          {{ typeLabel(tp) }}
        </button>
        <div class="flex-1"></div>
        <button @click="openCreate" class="bg-blue-600 hover:bg-blue-700 text-white px-4 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1.5">
          <i-plus :size="13"/>{{ t.newEntry }}
        </button>
      </div>

      <!-- 明细表 -->
      <div class="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl overflow-x-auto">
        <table class="w-full text-sm text-left">
          <thead class="bg-gray-50 dark:bg-gray-700/50 text-gray-500 dark:text-gray-400 text-xs uppercase border-b border-gray-200 dark:border-gray-700">
            <tr>
              <th class="px-4 py-3">{{ t.entryDate }}</th>
              <template v-if="tab==='trial' || tab==='line'">
                <th class="px-4 py-3">{{ tab==='trial' ? t.machine : t.linePos }}</th>
                <th class="px-4 py-3">{{ t.duration }}</th>
                <th class="px-4 py-3">{{ t.laborCount }}</th>
                <th class="px-4 py-3">{{ t.materials }}</th>
              </template>
              <template v-else-if="tab==='purchase'">
                <th class="px-4 py-3">{{ t.materials }}</th>
              </template>
              <template v-else-if="tab==='sample'">
                <th class="px-4 py-3">{{ t.sampleCategory }}</th>
                <th class="px-4 py-3">{{ t.sampleQty }}</th>
                <th class="px-4 py-3">{{ t.sampleTarget }}</th>
              </template>
              <th class="px-4 py-3">{{ t.amount }}</th>
              <th class="px-4 py-3">{{ t.description }}</th>
              <th class="px-4 py-3 w-20"></th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100 dark:divide-gray-700">
            <tr v-for="e in entries" :key="e.id" class="hover:bg-blue-50/30 dark:hover:bg-blue-900/10">
              <td class="px-4 py-2.5 font-mono text-xs whitespace-nowrap">{{ e.entry_date }}</td>
              <template v-if="tab==='trial' || tab==='line'">
                <td class="px-4 py-2.5">{{ e.resource_name || '—' }}</td>
                <td class="px-4 py-2.5">{{ e.duration_hours }}</td>
                <td class="px-4 py-2.5">{{ e.labor_count }}</td>
                <td class="px-4 py-2.5 text-xs text-gray-500 dark:text-gray-400">{{ matText(e) }}</td>
              </template>
              <template v-else-if="tab==='purchase'">
                <td class="px-4 py-2.5 text-xs text-gray-500 dark:text-gray-400">{{ matText(e) }}</td>
              </template>
              <template v-else-if="tab==='sample'">
                <td class="px-4 py-2.5">{{ e.sample_category }}</td>
                <td class="px-4 py-2.5">{{ e.sample_qty }}</td>
                <td class="px-4 py-2.5">{{ e.sample_target }}</td>
              </template>
              <td class="px-4 py-2.5 whitespace-nowrap">
                {{ fmtMoney(e.amount, e.currency) }}
                <span v-if="e.amount_overridden" class="ml-1 text-[10px] bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300 px-1.5 py-0.5 rounded font-medium">{{ t.manualBadge }}</span>
              </td>
              <td class="px-4 py-2.5 text-xs text-gray-500 dark:text-gray-400">{{ e.description }}</td>
              <td class="px-4 py-2.5 text-right whitespace-nowrap">
                <button @click="openEdit(e)" class="text-gray-400 hover:text-blue-600 mr-1"><i-settings :size="14"/></button>
                <button @click="remove(e)" class="text-gray-300 hover:text-red-500"><i-trash :size="14"/></button>
              </td>
            </tr>
            <tr v-if="entries.length===0"><td colspan="9" class="text-center py-10 text-gray-400 text-sm">{{ t.noEntries }}</td></tr>
          </tbody>
        </table>
      </div>

      <!-- 录单弹窗 -->
      <ui-modal v-if="dialog" @close="dialog=false" width="max-w-xl">
        <template #title>{{ typeLabel(form.entry_type) }} · {{ editingId ? t.editTask : t.newEntry }}</template>
        <form @submit.prevent="save" class="space-y-4">
          <!-- 币种：单据内限制同币种，切换后下拉只显示同币种条目 -->
          <div class="flex items-center gap-3">
            <label class="text-xs text-gray-500 dark:text-gray-400">{{ t.currency }}</label>
            <div class="flex bg-gray-100 dark:bg-gray-700 p-1 rounded-lg gap-0.5">
              <button v-for="c in ['USD','VND']" :key="c" type="button" @click="setCurrency(c)"
                      :class="'px-4 py-1 text-xs font-bold rounded-md transition-all '+(form.currency===c?'bg-white dark:bg-gray-600 text-gray-900 dark:text-white shadow-sm':'text-gray-500 dark:text-gray-400')">
                {{ c === 'USD' ? '$ USD' : '₫ VND' }}
              </button>
            </div>
            <span v-if="isTrialLine || form.entry_type==='purchase'" class="text-[11px] text-gray-400">{{ t.currencyMismatchHint }}</span>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs text-gray-500 dark:text-gray-400 mb-1">{{ t.entryDate }}</label>
              <input type="date" required class="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white" v-model="form.entry_date"/>
            </div>

            <!-- 试模/印刷：资源 + 时长 + 人工 -->
            <template v-if="isTrialLine">
              <div>
                <label class="block text-xs text-gray-500 dark:text-gray-400 mb-1">{{ form.entry_type==='trial' ? t.machine : t.linePos }}</label>
                <select class="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white" v-model="form.resource_id">
                  <option :value="null">—</option>
                  <option v-for="r in resourceItems" :key="r.id" :value="r.id">{{ r.name }}（{{ fmtMoney(r.unit_price, r.currency) }}/h）</option>
                </select>
              </div>
              <div>
                <label class="block text-xs text-gray-500 dark:text-gray-400 mb-1">{{ t.duration }}</label>
                <input type="number" min="0" step="0.5" class="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white" v-model.number="form.duration_hours"/>
              </div>
              <div>
                <label class="block text-xs text-gray-500 dark:text-gray-400 mb-1">{{ t.laborCount }}</label>
                <input type="number" min="0" step="1" class="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white" v-model.number="form.labor_count"/>
              </div>
              <div>
                <label class="block text-xs text-gray-500 dark:text-gray-400 mb-1">{{ t.laborKind }}</label>
                <select class="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white" v-model="form.labor_item_id">
                  <option :value="null">—</option>
                  <option v-for="l in laborItems" :key="l.id" :value="l.id">{{ l.name }}（{{ fmtMoney(l.unit_price, l.currency) }}/人·时）</option>
                </select>
              </div>
            </template>

            <!-- 送样 -->
            <template v-if="form.entry_type==='sample'">
              <div>
                <label class="block text-xs text-gray-500 dark:text-gray-400 mb-1">{{ t.sampleCategory }}</label>
                <input class="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white" v-model="form.sample_category"/>
              </div>
              <div>
                <label class="block text-xs text-gray-500 dark:text-gray-400 mb-1">{{ t.sampleQty }}</label>
                <input type="number" min="0" step="1" class="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white" v-model.number="form.sample_qty"/>
              </div>
              <div>
                <label class="block text-xs text-gray-500 dark:text-gray-400 mb-1">{{ t.sampleTarget }}</label>
                <input class="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white" v-model="form.sample_target"/>
              </div>
            </template>
          </div>

          <!-- 原料明细 -->
          <material-rows v-if="isTrialLine || form.entry_type==='purchase'"
                         :rows="form.materials" :materials="materialItems" :currency="form.currency" @changed="() => {}"/>

          <div>
            <label class="block text-xs text-gray-500 dark:text-gray-400 mb-1">{{ t.description }}</label>
            <input class="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white" v-model="form.description"/>
          </div>

          <!-- 金额：自动计算 + 可手改 -->
          <div class="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-900/50 rounded-lg border border-gray-100 dark:border-gray-700">
            <div class="text-xs text-gray-500 dark:text-gray-400">
              {{ t.autoCalc }}：<span class="font-bold text-gray-800 dark:text-gray-100">{{ fmtMoney(autoAmount, form.currency) }}</span>
            </div>
            <div class="flex-1"></div>
            <label class="text-xs text-gray-500 dark:text-gray-400">{{ t.amount }}</label>
            <input type="number" min="0" step="0.01" class="w-32 border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-white"
                   v-model.number="form.amount"/>
            <span v-if="isOverridden" class="text-[10px] bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300 px-1.5 py-0.5 rounded font-medium">{{ t.manualBadge }}</span>
            <button v-if="isOverridden" type="button" @click="form.amount = autoAmount"
                    class="text-xs text-blue-600 dark:text-blue-400 hover:underline">{{ t.resetAuto }}</button>
          </div>

          <div class="flex justify-end gap-2 pt-1">
            <button type="button" @click="dialog=false" class="px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">{{ t.cancel }}</button>
            <button type="submit" class="px-5 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium">{{ t.save }}</button>
          </div>
        </form>
      </ui-modal>
    </div>
  `,
  setup(props) {
    const { ref, reactive, computed, watch, onMounted } = Vue;
    const t = computed(() => cfg.t);
    const types = ['trial', 'line', 'purchase', 'sample', 'other'];
    const from = ref('');
    const to = ref('');
    const tab = ref('trial');
    const summary = ref(null);
    const entries = ref([]);
    const prices = ref([]);
    const dialog = ref(false);
    const editingId = ref(null);
    const form = reactive({
      entry_type: 'trial', entry_date: dayjs().format('YYYY-MM-DD'), currency: 'VND',
      resource_id: null, duration_hours: 0, labor_count: 0, labor_item_id: null,
      sample_category: '', sample_qty: 0, sample_target: '',
      description: '', amount: 0, materials: [],
    });

    const isTrialLine = computed(() => form.entry_type === 'trial' || form.entry_type === 'line');
    // 单据内限制同币种：下拉只出同币种条目
    const resourceItems = computed(() =>
      prices.value.filter(p => p.kind === (form.entry_type === 'trial' ? 'machine' : 'line')
                               && p.currency === form.currency));
    const laborItems = computed(() =>
      prices.value.filter(p => p.kind === 'labor' && p.currency === form.currency));
    const materialItems = computed(() =>
      prices.value.filter(p => p.kind === 'material' && p.currency === form.currency));

    function setCurrency(c) {
      if (form.currency === c) return;
      form.currency = c;
      // 清掉不同币种的已选条目和原料行
      const ok = id => { const p = priceOf(id); return p && p.currency === c; };
      if (!ok(form.resource_id)) form.resource_id = null;
      if (!ok(form.labor_item_id)) {
        const labs = prices.value.filter(p => p.kind === 'labor' && p.currency === c && p.active);
        form.labor_item_id = labs.length ? labs[0].id : null;
      }
      form.materials = form.materials.filter(r => ok(r.material_id));
    }

    function priceOf(id) { return prices.value.find(p => p.id === id); }

    // 前端实时预览的自动金额（与后端 entry_calc 同一公式）
    const autoAmount = computed(() => {
      const matTotal = form.materials.reduce((s, r) => {
        const m = priceOf(r.material_id);
        return s + (m ? (r.qty || 0) * m.unit_price : 0);
      }, 0);
      if (isTrialLine.value) {
        const res = priceOf(form.resource_id);
        const lab = priceOf(form.labor_item_id);
        return Math.round(((res ? res.unit_price : 0) * (form.duration_hours || 0)
          + (form.labor_count || 0) * (form.duration_hours || 0) * (lab ? lab.unit_price : 0)
          + matTotal) * 100) / 100;
      }
      if (form.entry_type === 'purchase') return Math.round(matTotal * 100) / 100;
      return 0;
    });
    const isOverridden = computed(() => Number(form.amount || 0) !== autoAmount.value);
    // 自动金额变化时，若未手改则跟随
    watch(autoAmount, (nv, ov) => { if (Number(form.amount || 0) === ov) form.amount = nv; });

    function typeLabel(tp) {
      return { trial: t.value.entryTrial, line: t.value.entryLine, purchase: t.value.entryPurchase,
               sample: t.value.entrySample, other: t.value.entryOther }[tp];
    }
    function matText(e) {
      return (e.materials || []).map(m => `${m.material_name}×${m.qty}${m.unit}`).join('、');
    }
    function qs(sep = '?') {
      const parts = [];
      if (from.value) parts.push('from=' + from.value);
      if (to.value) parts.push('to=' + to.value);
      return parts.length ? sep + parts.join('&') : '';
    }

    async function load() {
      const pid = props.project.id;
      [summary.value, prices.value] = await Promise.all([
        api.get(`/api/projects/${pid}/costs/summary${qs()}`),
        api.get('/api/prices'),
      ]);
      await loadEntries();
    }
    async function loadEntries() {
      entries.value = await api.get(
        `/api/projects/${props.project.id}/entries?type=${tab.value}${qs('&')}`);
    }
    watch(tab, loadEntries);

    function openCreate() {
      editingId.value = null;
      Object.assign(form, {
        entry_type: tab.value, entry_date: dayjs().format('YYYY-MM-DD'), currency: 'VND',
        resource_id: null, duration_hours: 0, labor_count: 0,
        labor_item_id: null,
        sample_category: '', sample_qty: 0, sample_target: '',
        description: '', amount: 0, materials: [],
      });
      const labs = laborItems.value;
      form.labor_item_id = labs.length ? labs[0].id : null;
      dialog.value = true;
    }
    function openEdit(e) {
      editingId.value = e.id;
      Object.assign(form, {
        entry_type: e.entry_type, entry_date: e.entry_date, currency: e.currency || 'VND',
        resource_id: e.resource_id, duration_hours: e.duration_hours,
        labor_count: e.labor_count, labor_item_id: e.labor_item_id,
        sample_category: e.sample_category, sample_qty: e.sample_qty, sample_target: e.sample_target,
        description: e.description, amount: e.amount,
        materials: (e.materials || []).map(m => ({ material_id: m.material_id, qty: m.qty })),
      });
      dialog.value = true;
    }

    async function save() {
      const payload = {
        ...form,
        materials: form.materials.filter(r => r.material_id && r.qty > 0),
      };
      if (editingId.value) {
        await api.patch(`/api/entries/${editingId.value}`, payload);
      } else {
        await api.post(`/api/projects/${props.project.id}/entries`, payload);
      }
      dialog.value = false;
      toast.success(t.value.savedOk);
      await load();
    }
    async function remove(e) {
      if (!confirm(t.value.confirmDelEntry)) return;
      await api.del(`/api/entries/${e.id}`);
      toast.success(t.value.deletedOk);
      await load();
    }

    function exportXlsx() {
      window.open(`/api/export/xlsx?type=cost_summary&project_id=${props.project.id}${qs('&')}`);
    }
    function printPage() {
      window.open(`/print/cost-summary/${props.project.id}${qs()}`);
    }

    onMounted(load);
    return { t, types, from, to, tab, summary, entries, dialog, editingId, form,
             isTrialLine, resourceItems, laborItems, materialItems, autoAmount, isOverridden,
             typeLabel, matText, fmtMoney, setCurrency,
             load, openCreate, openEdit, save, remove, exportXlsx, printPage };
  },
};
