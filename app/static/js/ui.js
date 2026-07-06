// 基础 UI：toast、模态框、优先级标签、头像、分页、文件预览
window.toast = (function () {
  const store = Vue.reactive({ items: [] });
  function add(msg, type) {
    const id = Date.now() + Math.random();
    store.items.push({ id, msg, type });
    setTimeout(() => { store.items = store.items.filter(t => t.id !== id); }, 3500);
  }
  return {
    store,
    success: m => add(m, 'success'),
    error: m => add(m, 'error'),
    info: m => add(m, 'info'),
  };
})();

window.AppUI = {
  // 右下角 toast 容器
  Toasts: {
    template: `
      <div class="fixed bottom-4 right-4 z-[300] flex flex-col gap-2 pointer-events-none">
        <div v-for="t in store.items" :key="t.id"
             class="toast-anim text-white text-sm font-medium px-4 py-2.5 rounded-lg shadow-lg max-w-sm"
             :class="{ 'bg-emerald-500': t.type==='success', 'bg-red-500': t.type==='error', 'bg-blue-500': t.type==='info' }">
          {{ t.msg }}
        </div>
      </div>`,
    setup() { return { store: toast.store }; },
  },

  // 模态框壳：<ui-modal @close="..." width="max-w-md"><template #title>..</template>内容</ui-modal>
  Modal: {
    props: { width: { type: String, default: 'max-w-md' } },
    emits: ['close'],
    template: `
      <div class="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4" @mousedown.self="$emit('close')">
        <div :class="'bg-white dark:bg-gray-800 p-6 rounded-xl w-full shadow-2xl modal-anim overflow-y-auto '+width" style="max-height:90vh">
          <div class="flex justify-between items-center mb-4">
            <h2 class="text-lg font-bold flex items-center gap-2 dark:text-white"><slot name="title"></slot></h2>
            <button @click="$emit('close')"><i-x :size="18" class="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"/></button>
          </div>
          <slot></slot>
        </div>
      </div>`,
  },

  // 优先级标签
  PTag: {
    props: { p: { type: String, default: 'medium' } },
    template: `
      <span class="text-[10px] uppercase font-bold px-2 py-0.5 rounded border" :class="cls">{{ label }}</span>`,
    computed: {
      cls() {
        return {
          high: 'bg-red-50 text-red-700 border-red-100 dark:bg-red-900/30 dark:text-red-300 dark:border-red-800',
          medium: 'bg-orange-50 text-orange-700 border-orange-100 dark:bg-orange-900/30 dark:text-orange-300 dark:border-orange-800',
          low: 'bg-emerald-50 text-emerald-700 border-emerald-100 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800',
        }[this.p] || '';
      },
      label() {
        const t = cfg.t;
        return { high: t.hi, medium: t.mi, low: t.lo }[this.p] || this.p;
      },
    },
  },

  // 负责人头像（首字母）
  Avatar: {
    props: { name: String },
    template: `
      <div class="w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-900 dark:text-indigo-200 flex items-center justify-center text-[10px] font-bold shrink-0">
        <template v-if="name">{{ name[0].toUpperCase() }}</template>
        <i-user v-else :size="12"/>
      </div>`,
  },

  // 分页条
  Pager: {
    props: { page: Number, total: Number },
    emits: ['update:page'],
    template: `
      <div v-if="total > 1" class="flex justify-center mt-6 gap-2">
        <button :disabled="page===1" @click="$emit('update:page', page-1)"
                class="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-sm text-gray-600 dark:text-gray-400 disabled:opacity-40">{{ cfg.t.prev }}</button>
        <span class="px-3 py-1.5 text-sm text-gray-500 dark:text-gray-400">{{ page }}/{{ total }}</span>
        <button :disabled="page===total" @click="$emit('update:page', page+1)"
                class="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-sm text-gray-600 dark:text-gray-400 disabled:opacity-40">{{ cfg.t.next }}</button>
      </div>`,
    setup() { return { cfg }; },
  },

  // 文件预览模态：图片/PDF/文本/Markdown/Word/Excel 内联预览，其余占位+下载
  // docx/xlsx 解析库懒加载（首次预览时才注入，不拖慢首屏）
  FileModal: {
    props: { file: Object },   // {id, original_name, size_bytes?} 或 null
    emits: ['close'],
    template: `
      <div v-if="file" class="fixed inset-0 bg-black/60 backdrop-blur-sm z-[200] flex items-center justify-center p-4" @mousedown.self="$emit('close')">
        <div class="bg-white dark:bg-gray-800 rounded-xl w-full max-w-4xl h-[82vh] flex flex-col shadow-2xl modal-anim">
          <div class="flex justify-between items-center p-4 border-b border-gray-200 dark:border-gray-700">
            <div class="flex items-center gap-2 min-w-0">
              <i-file-text :size="18" class="text-blue-500 flex-shrink-0"/>
              <span class="font-semibold text-sm dark:text-white truncate">{{ file.original_name }}</span>
              <span class="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400 flex-shrink-0">{{ ext || '?' }}</span>
            </div>
            <div class="flex items-center gap-1 flex-shrink-0">
              <button v-if="file.id" @click="download" class="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700"><i-dl :size="16" class="dark:text-gray-300"/></button>
              <button @click="$emit('close')" class="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700"><i-x :size="16" class="dark:text-gray-300"/></button>
            </div>
          </div>
          <div class="flex-1 bg-gray-100 dark:bg-gray-900 overflow-auto rounded-b-xl relative">

            <!-- 加载中 -->
            <div v-if="state==='loading'" class="absolute inset-0 flex flex-col items-center justify-center text-gray-400">
              <div class="animate-spin w-8 h-8 border-2 border-blue-500/30 border-t-blue-500 rounded-full mb-3"></div>
              <p class="text-sm">{{ cfg.t.previewLoading }}</p>
            </div>

            <!-- 图片 -->
            <div v-else-if="state==='image'" class="w-full h-full flex items-center justify-center p-2">
              <img :src="previewUrl" class="max-w-full max-h-full object-contain"/>
            </div>

            <!-- PDF：浏览器内置查看器 -->
            <iframe v-else-if="state==='pdf'" :src="previewUrl" class="w-full h-full border-0"></iframe>

            <!-- 纯文本/代码/CSV -->
            <pre v-else-if="state==='text'" class="p-4 text-xs leading-relaxed whitespace-pre-wrap break-all font-mono text-gray-800 dark:text-gray-200">{{ content }}</pre>

            <!-- Markdown / Word（均为消毒后的 HTML） -->
            <div v-else-if="state==='html'" class="p-6 md-preview text-sm bg-white dark:bg-gray-800 min-h-full dark:text-gray-200" v-html="content"></div>

            <!-- Excel 表格 -->
            <div v-else-if="state==='sheet'" class="p-4 min-h-full bg-white dark:bg-gray-800">
              <div v-if="sheetNames.length > 1" class="flex gap-1.5 mb-3 flex-wrap">
                <button v-for="(n, i) in sheetNames" :key="n" @click="pickSheet(i)"
                        :class="'px-3 py-1 text-xs font-medium rounded-md '+(i===sheetIdx?'bg-blue-600 text-white':'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300')">{{ n }}</button>
              </div>
              <div class="sheet-preview overflow-auto" v-html="content"></div>
            </div>

            <!-- 不支持 / 过大 / 失败：占位 + 下载 -->
            <div v-else class="w-full h-full flex flex-col items-center justify-center text-gray-400">
              <i-file :size="56" class="mb-3 text-gray-300 dark:text-gray-600"/>
              <p class="text-sm">{{ stateMsg }}</p>
              <button v-if="file.id" @click="download" class="mt-3 text-xs text-blue-600 dark:text-blue-400 hover:underline">{{ cfg.t.download }}</button>
            </div>
          </div>
        </div>
      </div>`,
    setup(props, { emit }) {
      const { ref, computed, watch } = Vue;
      const state = ref('none');       // loading|image|pdf|text|html|sheet|unsupported|toolarge|failed
      const content = ref('');
      const sheetNames = ref([]);
      const sheetIdx = ref(0);
      let workbook = null;             // SheetJS 工作簿缓存（切 sheet 用）

      const IMAGE_EXT = /^(png|jpe?g|gif|webp|bmp|svg|ico)$/;
      const TEXT_EXT = /^(txt|log|csv|tsv|json|js|ts|py|html?|css|xml|ya?ml|sql|ini|conf|cfg|bat|sh|c|h|cpp|java)$/;
      const TEXT_MAX = 2 * 1024 * 1024;   // 文本类超过 2MB 不内联，防弱机卡死

      const ext = computed(() => {
        const name = props.file && props.file.original_name || '';
        const m = name.match(/\.([^.]+)$/);
        return m ? m[1].toLowerCase() : '';
      });
      const previewUrl = computed(() => props.file ? `/api/files/${props.file.id}/preview` : '');
      const stateMsg = computed(() => ({
        toolarge: cfg.t.previewTooLarge,
        failed: cfg.t.previewFailed,
      }[state.value] || cfg.t.previewUnsupported));

      async function open() {
        content.value = '';
        sheetNames.value = [];
        workbook = null;
        const e = ext.value;
        if (!props.file || !props.file.id) { state.value = 'unsupported'; return; }
        try {
          if (IMAGE_EXT.test(e)) { state.value = 'image'; return; }
          if (e === 'pdf') { state.value = 'pdf'; return; }

          if (e === 'md' || e === 'markdown') {
            state.value = 'loading';
            const text = await fetchText();
            content.value = DOMPurify.sanitize(marked.parse(text));
            state.value = 'html';
            return;
          }
          if (TEXT_EXT.test(e)) {
            if ((props.file.size_bytes || 0) > TEXT_MAX) { state.value = 'toolarge'; return; }
            state.value = 'loading';
            content.value = await fetchText();
            state.value = 'text';
            return;
          }
          if (e === 'docx') {
            state.value = 'loading';
            await loadScript('/static/vendor/mammoth.browser.min.js');
            const buf = await fetchBuffer();
            const result = await mammoth.convertToHtml({ arrayBuffer: buf });
            content.value = DOMPurify.sanitize(result.value);
            state.value = 'html';
            return;
          }
          if (e === 'xlsx' || e === 'xls') {
            state.value = 'loading';
            await loadScript('/static/vendor/xlsx.full.min.js');
            const buf = await fetchBuffer();
            workbook = XLSX.read(buf, { type: 'array' });
            sheetNames.value = workbook.SheetNames;
            pickSheet(0);
            return;
          }
          state.value = 'unsupported';
        } catch (err) {
          state.value = 'failed';
        }
      }

      function pickSheet(i) {
        sheetIdx.value = i;
        const ws = workbook.Sheets[workbook.SheetNames[i]];
        // SheetJS 生成的表格 HTML 只含数据单元格，消毒后展示
        content.value = DOMPurify.sanitize(XLSX.utils.sheet_to_html(ws, { header: '', footer: '' }));
        state.value = 'sheet';
      }

      async function fetchText() {
        const resp = await fetch(previewUrl.value);
        if (!resp.ok) throw new Error('fetch failed');
        return resp.text();
      }
      async function fetchBuffer() {
        const resp = await fetch(previewUrl.value);
        if (!resp.ok) throw new Error('fetch failed');
        return resp.arrayBuffer();
      }
      function download() { window.open('/api/files/' + props.file.id + '/download'); }

      watch(() => props.file, f => { if (f) open(); }, { immediate: true });

      return { cfg, state, content, sheetNames, sheetIdx, ext, previewUrl, stateMsg,
               pickSheet, download };
    },
  },
};

// 动态脚本加载（懒加载 Office 解析库用），同一 src 只加载一次
window.loadScript = (function () {
  const cache = {};
  return function (src) {
    if (!cache[src]) {
      cache[src] = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = src;
        s.onload = resolve;
        s.onerror = () => { delete cache[src]; reject(new Error('load failed: ' + src)); };
        document.head.appendChild(s);
      });
    }
    return cache[src];
  };
})();

// 金额格式化：USD $1,234.56（两位小数）；VND ₫1,234,568（无小数）
// 与后端 services/entry_calc.py 的 fmt_money 保持一致，改格式要两边同步
window.fmtMoney = function (amount, currency) {
  const n = Number(amount) || 0;
  if (currency === 'USD') {
    return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  return '₫' + Math.round(n).toLocaleString('en-US');
};

// 工具函数
window.fmtDate = function (v) {
  if (!v) return '--';
  const d = new Date(v);
  return isNaN(d.getTime()) ? '--' : dayjs(d).format('YYYY/M/D');
};
window.toDateVal = v => (v ? String(v).slice(0, 10) : '');
