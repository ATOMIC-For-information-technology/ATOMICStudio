/**
 * Vite plugin wrapper for the source-stamping Babel plugin.
 *
 * Runs with enforce:'pre' so it stamps JSX/TSX BEFORE the project's own React
 * plugin compiles it. It only ADDS data-canvas-* attributes and re-emits JSX
 * (types preserved), so the project's normal transform still runs afterward.
 * Dev-only; injected by ATOMIC Studio when it launches a project's dev server —
 * the project's own files are never modified.
 */
const babel = require('@babel/core')
const stampPlugin = require('./babel-plugin.cjs')
const { transformAngular, isAngularProject } = require('./angular-template-plugin.cjs')

module.exports = function inspectorVitePlugin(opts = {}) {
  const projectRoot = opts.projectRoot || process.cwd()
  const angular = isAngularProject(projectRoot)
  return {
    name: 'atomic-studio-inspector',
    enforce: 'pre',
    apply: 'serve', // dev only
    /* enforce:'pre' is not enough: @vitejs/plugin-react is 'pre' too, comes first (config-file plugins
       precede ours) and adds ~19 lines on top, so every stamp pointed 19 lines too low. */
    configResolved(config) {
      const at = config.plugins.findIndex((p) => p.name === 'atomic-studio-inspector')
      if (at > 0) config.plugins.unshift(...config.plugins.splice(at, 1))
    },
    async transform(code, id) {
      const clean = id.split('?')[0]
      if (clean.includes('node_modules')) return null

      // 1. Angular templates: *.component.html, and inline ones in .ts components
      if (/\.(?:component\.html|ts)$/i.test(clean)) {
        try {
          const stamped = transformAngular(code, id, projectRoot, angular)
          return stamped ? { code: stamped, map: null } : null
        } catch {
          return null // e.g. a half-typed file: let the project's own transform report it
        }
      }

      // 2. React / JSX / TSX
      if (!/\.[jt]sx$/.test(clean)) return null
      try {
        const result = await babel.transformAsync(code, {
          filename: clean,
          babelrc: false,
          configFile: false,
          sourceMaps: true,
          retainLines: true,
          parserOpts: { plugins: ['jsx', 'typescript'] },
          generatorOpts: { retainLines: true },
          plugins: [[stampPlugin, { projectRoot }]]
        })
        if (!result || !result.code) return null
        return { code: result.code, map: result.map }
      } catch {
        // If our pre-transform ever fails, fall through to the project's own transform untouched.
        return null
      }
    }
  }
}
