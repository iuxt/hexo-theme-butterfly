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

const browserHelpers = helpers('scripts/helpers/browser_config.js')
const { safeJSON, getHeaderBackground } = helpers('scripts/helpers/page.js')
const defaultTheme = require('../scripts/common/default_config.js')

test('only image headers expose a preload URL, respecting page and theme overrides', () => {
  const theme = { default_top_img: 'default.svg', index_img: 'home.jpg', tag_per_img: { JS: 'js.png' } }
  const header = (type, page = {}) => getHeaderBackground.call({ theme, page, url_for: path => '/blog/' + path }, type)
  assert.equal(header('home').image, '/blog/home.jpg')
  assert.equal(header('tag', { tag: 'JS' }).image, '/blog/js.png')
  assert.equal(header('post', { cover: 'cover.jpg' }).style, 'background-image: url(/blog/cover.jpg);')
  assert.equal(header('post', { cover: false }).image, '/blog/default.svg')
  assert.equal(header('post', { top_img: false }), false)
  assert.equal(header('post', { top_img: '#fff' }).image, undefined)
  assert.equal(header('page', { top_img: 'linear-gradient(red, blue)' }).image, undefined)
  theme.archive_img = false
  assert.equal(header('archive'), false)
  theme.disable_top_img = true
  assert.equal(header('home'), false)
})

function renderConfig (template, locals, variable) {
  const html = pug.renderFile(path.join(root, 'layout/includes/head', template), {
    safeJSON,
    getBrowserConfig: browserHelpers.getBrowserConfig.bind(locals),
    getBrowserPageConfig: browserHelpers.getBrowserPageConfig.bind(locals),
    ...locals
  })
  assert.equal((html.match(/<\/script>/g) || []).length, 1)
  return vm.runInNewContext(html.slice(8, -9) + '\n' + variable)
}

test('browser config preserves translations, local URLs and optional features', () => {
  const label = "It's ready\n</script>"
  const locals = {
    theme: { ...defaultTheme, asset: { egjs_infinitegrid: 'grid.js', fancybox: 'box.js', fancybox_css: 'box.css' } },
    config: { root: '/blog/', search: { path: 'index.xml' }, author: label, title: 'Blog' },
    _p: key => key === 'copy.success' ? label : key,
    url_for: (file, options) => options?.relative === false ? '/blog/' + file : './' + file
  }
  const render = () => renderConfig('config.pug', locals, 'GLOBAL_CONFIG')
  const disabled = render()
  assert.equal(disabled.localSearch, undefined)
  assert.equal(disabled.copyright, undefined)
  assert.equal(disabled.lightbox, 'null')
  assert.equal(disabled.fancybox, undefined)
  assert.equal(disabled.copy.success, label)
  assert.equal(disabled.infinitegrid.js, './grid.js')

  locals.theme.lightbox = 'fancybox'
  locals.theme.search = { ...defaultTheme.search, use: 'local_search' }
  locals.theme.copy = { enable: true, copyright: { enable: true, limit_count: 30 } }
  const enabled = render()
  assert.equal(enabled.lightbox, 'fancybox')
  assert.equal(enabled.fancybox.js, './box.js')
  assert.equal(enabled.fancybox.css, './box.css')
  assert.equal(enabled.localSearch.path, '/blog/index.xml')
  assert.equal(enabled.localSearch.pagination.hitsPerPage, defaultTheme.search.local_search.pagination.hitsPerPage)
  assert.equal(enabled.copyright.languages.author, 'copy_copyright.author: ' + label)
})

test('page titles are safely serialized in inline JavaScript', () => {
  const title = 'Windows C:\\Users\\\n</script><script>alert(1)</script>'
  const config = renderConfig('config_site.pug', {
    pageTitle: title,
    theme: { code_blocks: { shrink: false } },
    showAside: false,
    page: {},
    globalPageType: 'post'
  }, 'GLOBAL_CONFIG_SITE')
  assert.equal(config.title, title)
})

test('page config respects front matter, hidden sidebars and encrypted content', () => {
  const locals = {
    theme: { ...defaultTheme, code_blocks: { shrink: true } },
    page: { content: 'heading', highlight_shrink: false },
    globalPageType: 'post',
    showAside: true,
    toc: content => content || ''
  }
  const render = () => renderConfig('config_site.pug', locals, 'GLOBAL_CONFIG_SITE')
  assert.equal(render().isToc, true)
  assert.equal(render().isHighlightShrink, false)
  locals.page.toc = false
  assert.equal(render().isToc, false)
  locals.theme.code_blocks.shrink = 'none'
  locals.globalPageType = 'page'
  locals.page = { type: 'shuoshuo', toc: true, encrypt: true, highlight_shrink: true }
  const encrypted = render()
  assert.equal(encrypted.pageType, 'shuoshuo')
  assert.equal(encrypted.isHighlightShrink, undefined)
  assert.equal(encrypted.isToc, true)
  locals.showAside = false
  assert.equal(render().isToc, false)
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
