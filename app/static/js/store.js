// 全局共享状态
window.store = Vue.reactive({
  projects: [],        // 全部项目（含归档），各页自行过滤
  loaded: false,

  async loadProjects() {
    this.projects = await api.get("/api/projects?status=all");
    this.loaded = true;
  },
});
