'use strict'

const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const vm = require('node:vm')
const { JSDOM } = require('jsdom')
const buildMain = require('../lib/build-main')

const read = file => readFileSync(path.join(__dirname, '..', file), 'utf8')

function headScript () {
  const theme = { darkmode: { enable: true }, aside: { enable: false } }
  const helpers = {}
  vm.runInNewContext(read('scripts/helpers/inject_head_js.js'), {
    hexo: { theme: { config: theme }, extend: { helper: { register: (name, fn) => { helpers[name] = fn } } } }
  })
  return helpers.inject_head_js.call({ theme }).replace(/^<script>|<\/script>$/g, '')
}

async function mobilePage (t) {
  const main = await buildMain()
  const { window } = new JSDOM(`
    <html data-theme="light"><body style="overflow: auto">
      <div id="menu-mask"></div>
      <div id="sidebar-menus" inert><button id="close-mobile-menu"></button></div>
      <div id="body-wrap">
        <header id="page-header" class="fixed"><nav id="nav">
          <div id="blog-info"><a href="/">Blog</a></div>
          <div id="menus"><button id="toggle-menu" aria-expanded="false"></button></div>
        </nav></header>
      </div>
      <div id="rightside"><button id="darkmode"><i></i></button></div>
    </body></html>`, { runScripts: 'outside-only', url: 'https://example.org/' })
  const errors = []
  window.addEventListener('error', event => errors.push(event.message))
  t.after(() => {
    window.close()
    assert.deepEqual(errors, [])
  })
  const { document } = window
  window.innerWidth = 390
  window.GLOBAL_CONFIG = { percent: {}, relativeDate: {} }
  window.GLOBAL_CONFIG_SITE = { pageType: 'home' }
  window.eval(headScript())
  window.eval(read('source/js/utils.js'))
  window.eval(main)
  await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve))
  return window
}

test('opening and escaping the mobile menu transfers focus and restores scrolling', async t => {
  const window = await mobilePage(t)
  const { document } = window
  const trigger = document.getElementById('toggle-menu')
  const menu = document.getElementById('sidebar-menus')
  // JSDOM has no layout, so give the visible trigger a width for focus restoration.
  Object.defineProperty(trigger, 'offsetWidth', { value: 32 })

  trigger.click()
  assert.equal(trigger.getAttribute('aria-expanded'), 'true')
  assert.equal(menu.inert, false)
  assert.equal(document.activeElement, document.getElementById('close-mobile-menu'))
  assert.equal(document.body.style.overflow, 'hidden')

  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape' }))
  assert.equal(trigger.getAttribute('aria-expanded'), 'false')
  assert.equal(menu.inert, true)
  assert.equal(document.activeElement, trigger)
  assert.equal(document.body.style.overflow, 'auto')
  assert.equal(document.documentElement.style.overflow, '')
})

test('after resizing, the same toolbar saves the theme and notifies listeners once per click', async t => {
  const window = await mobilePage(t)
  const { document, btf } = window
  const toolbar = document.getElementById('rightside')
  const modes = []
  btf.addGlobalFn('themeChange', mode => modes.push(mode))
  assert.equal(toolbar.parentElement, document.getElementById('nav'))

  for (const [width, mode] of [[1200, 'dark'], [900, 'light']]) {
    window.innerWidth = width
    window.dispatchEvent(new window.Event('resize'))
    assert.equal(toolbar.parentElement, width > 900 ? document.body : document.getElementById('nav'))
    toolbar.querySelector('#darkmode i').click()
    assert.equal(document.documentElement.dataset.theme, mode)
    assert.equal(btf.saveToLocal.get('theme'), mode)
  }
  assert.deepEqual(modes, ['dark', 'light'])
})
