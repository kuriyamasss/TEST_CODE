/** Tailwind standalone CLI 配置（scripts/build_css.bat 使用，无需 Node） */
module.exports = {
  darkMode: 'class',
  content: [
    './app/static/index.html',
    './app/static/js/**/*.js',
    './app/templates/**/*.html',
  ],
  theme: { extend: {} },
  corePlugins: { preflight: true },
};
