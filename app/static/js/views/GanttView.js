// 自研甘特图（移植自设计稿）：日/周/月缩放、父子树、计划/实际条、依赖箭头、拖拽端点连线建依赖
window.AppComponents = window.AppComponents || {};

window.AppComponents.GanttView = {
  props: { tasks: Array },
  emits: ['edit-task', 'changed'],
  template: `
    <div class="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm flex flex-col overflow-hidden" style="height:calc(100vh - 260px)">
      <div class="px-4 py-2 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center flex-shrink-0">
        <div class="flex items-center gap-4 text-xs text-gray-500 dark:text-gray-400 font-medium">
          <span class="flex items-center gap-1.5"><span class="w-3 h-4 rounded bg-emerald-400 inline-block"></span><span>{{ t.doneLegend }}</span></span>
          <span class="flex items-center gap-1.5"><span class="w-3 h-4 rounded bg-blue-400 inline-block"></span><span>{{ t.doingLegend }}</span></span>
          <span class="flex items-center gap-1.5"><span class="w-3 h-4 rounded bg-gray-300 dark:bg-gray-600 inline-block"></span><span>{{ t.todoLegend }}</span></span>
          <span class="flex items-center gap-1.5"><span style="display:inline-block;width:14px;height:2px;background:#818cf8;border-radius:1px"></span><span style="color:#818cf8">{{ t.depLegend }}</span></span>
          <span class="text-gray-300 dark:text-gray-600 hidden sm:block">|</span>
          <span class="text-gray-400 dark:text-gray-500 hidden sm:block">{{ t.linkHint }}</span>
        </div>
        <div class="flex bg-gray-100 dark:bg-gray-700 p-1 rounded-lg gap-0.5">
          <button v-for="m in ['day','week','month']" :key="m" @click="zoom=m"
                  :class="'px-3 py-1 text-xs font-medium rounded-md transition-all '+(zoom===m?'bg-white dark:bg-gray-600 text-gray-900 dark:text-white shadow-sm':'text-gray-500 dark:text-gray-400')">
            {{ m==='day'?t.zoomDay:m==='week'?t.zoomWeek:t.zoomMonth }}
          </button>
        </div>
      </div>
      <div class="flex flex-1 overflow-hidden">
        <div style="width:240px;min-width:240px" class="border-r border-gray-200 dark:border-gray-700 flex flex-col flex-shrink-0 bg-white dark:bg-gray-800">
          <div class="h-10 px-4 flex items-center text-[10px] font-bold uppercase tracking-wider text-gray-400 border-b border-gray-100 dark:border-gray-700 bg-gray-50/30 dark:bg-gray-700/30 flex-shrink-0">{{ t.taskName }}</div>
          <div class="overflow-y-auto flex-1">
            <div v-for="task in visible" :key="task.id" :style="{paddingLeft:(16+task.level*14)+'px',paddingRight:'12px'}"
                 @click="$emit('edit-task', task)"
                 class="h-12 flex items-center border-b border-gray-50 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-pointer group transition-colors">
              <button @click.stop="toggle(task.id)"
                      :class="'mr-1.5 text-gray-400 hover:text-gray-600 flex-shrink-0 '+(task.children.length?'':'invisible')">
                <i-chev-d v-if="expanded.has(task.id)" :size="13"/>
                <i-chev-r v-else :size="13"/>
              </button>
              <span class="truncate text-xs text-gray-700 dark:text-gray-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">{{ task.title }}</span>
            </div>
          </div>
        </div>
        <div ref="chartRef" class="flex-1 overflow-auto select-none" :style="{cursor: linking ? 'crosshair' : 'auto'}">
          <div :style="{width: totalW+'px', minWidth: totalW+'px'}">
            <div class="h-10 flex border-b border-gray-200 dark:border-gray-700 sticky top-0 z-10 bg-gray-50/90 dark:bg-gray-800/90 backdrop-blur" :style="{width: totalW+'px'}">
              <div v-for="(d,i) in days" :key="i" :style="{width: geo.colW+'px', minWidth: geo.colW+'px'}"
                   class="flex-shrink-0 border-r border-gray-100 dark:border-gray-700/50 flex items-center justify-center text-[10px] text-gray-400">
                {{ zoom==='day' ? (i%7===0||geo.colW>=30 ? d.getDate() : '') : d.getDate() }}
              </div>
            </div>
            <div style="position:relative">
              <div v-for="(task,rowIdx) in visible" :key="task.id"
                   class="h-12 relative border-b border-gray-50/50 dark:border-gray-700/50 hover:bg-gray-50/50 dark:hover:bg-gray-700/20"
                   :style="{width: totalW+'px'}"
                   @mouseenter="!linking && (hoverRow = task.id)" @mouseleave="!linking && (hoverRow = null)">
                <div v-if="barGeo(task).w > 0" class="absolute rounded border shadow-sm" :class="barCls(task)"
                     :style="{left: barGeo(task).x+'px', width: barGeo(task).w+'px', top:'14px', height:'20px'}">
                  <span v-if="barGeo(task).w > 44" class="text-[9px] text-white/90 flex items-center px-1.5 h-full font-medium truncate">{{ task.title }}</span>
                </div>
                <!-- 连线命中区：必须是行的子元素——若做成行外覆盖层，悬停它会触发行的
                     mouseleave → 手柄销毁重建死循环（光标十字/箭头闪烁、无法按住拖拽） -->
                <div v-if="hoverRow===task.id || (linking && linking.taskId===task.id)"
                     :style="{position:'absolute', left:(handleX(task)-14)+'px', top:'10px',
                              width:'28px', height:'28px', borderRadius:'50%', zIndex:30, cursor:'crosshair'}"
                     @mousedown.prevent.stop="startLink(task, rowIdx)"></div>
              </div>

              <svg :style="{position:'absolute', top:0, left:0, width: totalW+'px', height: svgH+'px', overflow:'visible', pointerEvents:'none', zIndex:20}">
                <defs>
                  <marker id="dep-arr" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                    <path d="M0,1.5 L7,4 L0,6.5 Z" fill="#818cf8"/>
                  </marker>
                  <marker id="dep-live" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                    <path d="M0,1.5 L7,4 L0,6.5 Z" fill="#6366f1"/>
                  </marker>
                </defs>
                <path v-for="a in arrows" :key="a.key" :d="a.d" fill="none" stroke="#818cf8" stroke-width="1.5" marker-end="url(#dep-arr)" opacity="0.85"/>
                <path v-if="linking && linkingPath" :d="linkingPath" fill="none" stroke="#6366f1" stroke-width="1.5" stroke-dasharray="5,3" marker-end="url(#dep-live)"/>
                <template v-for="(task,rowIdx) in visible" :key="task.id+'-h'">
                  <circle v-if="hoverRow===task.id || (linking && linking.taskId===task.id)"
                          :cx="handleX(task)" :cy="rowIdx*48+24" r="5.5"
                          fill="#6366f1" stroke="white" stroke-width="1.5" style="pointer-events:none"/>
                </template>
              </svg>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  setup(props, { emit }) {
    const { ref, computed, watch, onBeforeUnmount } = Vue;
    const zoom = ref('day');
    const expanded = ref(new Set());
    const linking = ref(null);
    const hoverRow = ref(null);
    const chartRef = ref(null);
    const t = computed(() => cfg.t);

    const dated = computed(() => props.tasks.filter(x => x.start_date && x.end_date));

    const tree = computed(() => {
      const map = {};
      dated.value.forEach(x => { map[x.id] = { ...x, children: [], level: 0 }; });
      const roots = [];
      dated.value.forEach(x => {
        if (x.parent_id && map[x.parent_id]) {
          map[x.id].level = map[x.parent_id].level + 1;
          map[x.parent_id].children.push(map[x.id]);
        } else roots.push(map[x.id]);
      });
      const flat = [];
      (function walk(ns) { ns.forEach(n => { flat.push(n); if (n.children.length) walk(n.children); }); })(roots);
      return flat;
    });

    const visible = computed(() => tree.value.filter(x => !x.parent_id || expanded.value.has(x.parent_id)));

    const geo = computed(() => {
      const stamps = [];
      dated.value.forEach(x => {
        [x.start_date, x.end_date, x.actual_start_date, x.actual_end_date].filter(Boolean).forEach(d => {
          const ts = new Date(d).getTime();
          if (isFinite(ts)) stamps.push(ts);
        });
      });
      const now = Date.now();
      const minT = stamps.length ? Math.min(...stamps) : now;
      const maxT = stamps.length ? Math.max(...stamps) : now + 30 * 86400000;
      const base = new Date(minT); base.setDate(base.getDate() - 7);
      const end = new Date(maxT); end.setDate(end.getDate() + 14);
      const totalDays = Math.max(45, Math.ceil((end - base) / 86400000));
      let divider, colW, colCount;
      if (zoom.value === 'week') { divider = 86400000 * 7; colW = 28; colCount = Math.ceil(totalDays / 7); }
      else if (zoom.value === 'month') { divider = 86400000 * 30; colW = 14; colCount = Math.ceil(totalDays / 30); }
      else { divider = 86400000; colW = 34; colCount = totalDays; }
      return { base, divider, colW, colCount };
    });

    const days = computed(() => Array.from({ length: geo.value.colCount }, (_, i) => {
      const d = new Date(geo.value.base);
      d.setDate(d.getDate() + i * (zoom.value === 'week' ? 7 : zoom.value === 'month' ? 30 : 1));
      return d;
    }));

    const totalW = computed(() => geo.value.colCount * geo.value.colW);
    const svgH = computed(() => visible.value.length * 48 + 10);

    function offs(iso) {
      if (!iso) return 0;
      const d = new Date(iso);
      return isNaN(d.getTime()) ? 0 : ((d.getTime() - geo.value.base.getTime()) / geo.value.divider) * geo.value.colW;
    }
    function barW(s, e) {
      if (!s) return 0;
      const sd = new Date(s), ed = e ? new Date(e) : sd;
      return Math.max(geo.value.colW * 0.5,
        ((ed - sd) / geo.value.divider + (zoom.value === 'day' ? 1 : 0)) * geo.value.colW);
    }
    function barGeo(task) {
      const s = task.actual_start_date || task.start_date;
      const e = task.actual_end_date || task.end_date;
      return { x: offs(s), w: Math.max(barW(s, e), 6) };
    }
    function barCls(task) {
      return task.progress >= 100 ? 'bg-emerald-400 border-emerald-500'
        : task.progress > 0 ? 'bg-blue-400 border-blue-500'
        : 'bg-gray-300 dark:bg-gray-600 border-gray-400 dark:border-gray-500';
    }
    function handleX(task) {
      const g = barGeo(task);
      return g.x + g.w;
    }
    function toggle(id) {
      const s = new Set(expanded.value);
      s.has(id) ? s.delete(id) : s.add(id);
      expanded.value = s;
    }

    // 依赖箭头（depends_on: 前置任务 → 本任务）
    const arrows = computed(() => {
      const res = [];
      const idx = {};
      visible.value.forEach((x, i) => { idx[x.id] = i; });
      visible.value.forEach(target => {
        (target.depends_on || []).forEach(depId => {
          const si = idx[depId];
          if (si === undefined) return;
          const src = visible.value[si], ti = idx[target.id];
          const sg = barGeo(src), tg = barGeo(target);
          const sx = sg.x + sg.w, sy = si * 48 + 24;
          const tx = tg.x, ty = ti * 48 + 24;
          let d;
          if (tx > sx + 12) {
            const dx = Math.max((tx - sx) * 0.4, 28);
            d = `M ${sx} ${sy} C ${sx + dx} ${sy},${tx - dx} ${ty},${tx} ${ty}`;
          } else {
            const ey = sy + (sy <= ty ? 18 : -18), ey2 = ty + (sy <= ty ? -18 : 18);
            d = `M ${sx} ${sy} L ${sx + 20} ${sy} Q ${sx + 32} ${sy},${sx + 32} ${ey} L ${sx + 32} ${ey2} Q ${sx + 32} ${ty},${sx + 20} ${ty} L ${tx} ${ty}`;
          }
          res.push({ key: depId + '-' + target.id, d });
        });
      });
      return res;
    });

    const linkingPath = computed(() => {
      if (!linking.value) return null;
      const { startX: sx, startY: sy, curX: tx, curY: ty } = linking.value;
      const dx = Math.max(Math.abs(tx - sx) * 0.4, 20);
      return `M ${sx} ${sy} C ${sx + dx} ${sy},${tx - dx} ${ty},${tx} ${ty}`;
    });

    function startLink(task, rowIdx) {
      const hx = handleX(task), hy = rowIdx * 48 + 24;
      linking.value = { taskId: task.id, startX: hx, startY: hy, curX: hx, curY: hy };
      // 同步注册监听：合成事件（自动化/触摸板快速拖）可能在 Vue watcher 刷新前就发出 mouseup
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    }
    function onMove(e) {
      if (!linking.value || !chartRef.value) return;
      const el = chartRef.value, r = el.getBoundingClientRect();
      linking.value = { ...linking.value,
        curX: e.clientX - r.left + el.scrollLeft,
        curY: e.clientY - r.top + el.scrollTop - 40 };
    }
    async function onUp(e) {
      if (linking.value && chartRef.value) {
        const el = chartRef.value, r = el.getBoundingClientRect();
        const relY = e.clientY - r.top + el.scrollTop - 40;
        const idx = Math.floor(relY / 48);
        if (idx >= 0 && idx < visible.value.length) {
          const tgt = visible.value[idx];
          const srcId = linking.value.taskId;
          if (tgt.id !== srcId) {
            // 连线语义：src 是 tgt 的前置 → tgt.depends_on += src
            const deps = new Set(tgt.depends_on || []);
            deps.add(srcId);
            try {
              await api.put(`/api/tasks/${tgt.id}/dependencies`, { depends_on: [...deps] });
              emit('changed');
            } catch (_) { /* api 已提示（如环） */ }
          }
        }
      }
      linking.value = null;
      hoverRow.value = null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    }
    onBeforeUnmount(() => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    });

    return { t, zoom, expanded, linking, hoverRow, chartRef,
             visible, geo, days, totalW, svgH, arrows, linkingPath,
             barGeo, barCls, handleX, toggle, startLink };
  },
};
