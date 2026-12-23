'use strict'

const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { createRequire } = require('node:module')
const path = require('node:path')
const vm = require('node:vm')
const test = require('node:test')
const pug = require('pug')

const root = path.join(__dirname, '..')
const read = file => readFileSync(path.join(root, file), 'utf8')

const helpers = (file, theme = {}) => {
  const registry = {}
  vm.runInNewContext(read(file), {
    require: createRequire(path.join(root, file)),
    hexo: { theme: { config: theme }, extend: { helper: { register: (name, helper) => { registry[name] = helper } } } }
  })
  return registry
}

test('system dark mode changes use the actual media event', () => {
  const theme = { darkmode: { enable: true, autoChangeMode: 1 }, aside: { enable: false } }
  const html = helpers('scripts/helpers/inject_head_js.js', theme).inject_head_js.call({ theme })
  let changeListener
  let currentTheme
  const window = {
    matchMedia: query => ({ matches: query.includes('light'), addEventListener: (_, listener) => { changeListener = listener } })
  }
  const context = {
    window,
    localStorage: { getItem: () => null },
    document: { documentElement: { setAttribute: (_, value) => { currentTheme = value }, classList: { add () {} } }, querySelector: () => null },
    navigator: { userAgent: 'test' }
  }
  Object.defineProperty(context, 'btf', { get: () => window.btf })
  vm.runInNewContext(html.replace(/^<script>|<\/script>$/g, ''), context)
  assert.equal(currentTheme, 'light')
  changeListener({ matches: true })
  assert.equal(currentTheme, 'dark')
  changeListener({ matches: false })
  assert.equal(currentTheme, 'light')
})

test('page titles are safely serialized in inline JavaScript', () => {
  const { safeJSON } = helpers('scripts/helpers/page.js')
  const title = 'Windows C:\\Users\\\n</script><script>alert(1)</script>'
  const html = pug.renderFile(path.join(root, 'layout/includes/head/config_site.pug'), {
    pageTitle: title,
    theme: { code_blocks: { shrink: false }, aside: { enable: false } },
    page: {},
    globalPageType: 'post',
    safeJSON
  })
  assert.equal((html.match(/<\/script>/g) || []).length, 1)
  const config = vm.runInNewContext(html.slice(8, -9) + '\nGLOBAL_CONFIG_SITE')
  assert.equal(config.title, title)
})

test('scroll lock works without a traditional scrollbar and restores original styles', () => {
  const html = { clientWidth: 390, style: { overflow: '' } }
  const body = { style: { overflow: 'auto', paddingRight: '4px' } }
  const window = { innerWidth: 390 }
  vm.runInNewContext(read('source/js/utils.js'), {
    window,
    document: { documentElement: html, body, querySelector: () => null }
  })
  const lock = window.btf.overflowPaddingR
  lock.add('search')
  lock.add('menu')
  assert.equal(html.style.overflow, 'hidden')
  assert.equal(body.style.overflow, 'hidden')
  lock.remove('search')
  assert.equal(body.style.overflow, 'hidden')
  lock.remove('menu')
  assert.equal(html.style.overflow, '')
  assert.equal(body.style.overflow, 'auto')
  assert.equal(body.style.paddingRight, '4px')
})
