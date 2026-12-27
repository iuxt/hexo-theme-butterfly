'use strict'

const path = require('node:path')

// Hexo skips _main as a static asset directory. Resolve imports from the theme
// so that site builds, theme tests and watch mode use the same entry point.
module.exports = async function buildMain () {
  // Hexo logs plugin load errors and continues. Fail during generation instead.
  const { build } = require('esbuild')
  const result = await build({
    absWorkingDir: path.join(__dirname, '..'),
    entryPoints: ['source/js/_main/index.js'],
    bundle: true,
    minify: true,
    format: 'iife',
    target: 'es2020',
    write: false
  })
  return result.outputFiles[0].text
}
