'use strict'

const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const { JSDOM } = require('jsdom')
const buildMain = require('../lib/build-main')

const utils = readFileSync(path.join(__dirname, '../source/js/utils.js'), 'utf8')

async function render (t, body, setup) {
  const main = await buildMain()
  const { window } = new JSDOM(`
    <div id="nav"><div id="blog-info"><a></a></div><div id="menus"></div></div>
    <div id="rightside"></div>
    ${body}`, { runScripts: 'outside-only', url: 'https://example.org/' })
  const errors = []
  window.addEventListener('error', event => errors.push(event.message))
  t.after(() => {
    window.close()
    assert.deepEqual(errors, [])
  })

  window.GLOBAL_CONFIG = {
    percent: {}, relativeDate: {}, lightbox: 'fancybox', isPhotoFigcaption: true,
    highlight: { plugin: 'highlight.js', highlightLang: true, highlightFullpage: true },
    infinitegrid: { js: '/grid.js' }
  }
  window.GLOBAL_CONFIG_SITE = { pageType: 'post', isHighlightShrink: false }
  window.eval(utils)
  setup(window)
  window.eval(main)
  await new Promise(resolve => window.document.addEventListener('DOMContentLoaded', resolve))
  return window
}

test('decrypt enhances new content once and preserves existing controls and captions', async t => {
  let binds = 0
  const window = await render(t, `
    <article id="article-container">
      <img src="image.jpg" alt="Caption"><img class="no-lightbox" src="inline.jpg">
      <figure class="highlight bash"><table></table></figure>
      <table></table>
    </article>`, window => {
    window.Fancybox = { bind: () => { binds++ } }
  })

  const { document } = window
  const article = document.querySelector('article')
  assert.equal(article.querySelector('.code-lang').textContent, 'bash')
  assert.equal(article.querySelector('[data-fancybox]').dataset.caption, 'Caption')
  assert.equal(article.querySelector('.no-lightbox').parentElement, article)
  const toolbar = article.querySelector('.highlight-tools')
  toolbar.querySelector('.expand').click()
  assert.ok(toolbar.classList.contains('closed'))

  const callbacks = []
  window.globalFn = { encrypt: { images: () => callbacks.push(article.querySelectorAll('[data-fancybox]').length) } }
  article.insertAdjacentHTML('beforeend', '<img src="new.jpg" alt="New"><table></table>')
  for (let i = 0; i < 2; i++) window.dispatchEvent(new window.Event('hexo-blog-decrypt'))

  assert.deepEqual(callbacks, [2, 2])
  assert.equal(binds, 1)
  assert.equal(article.querySelectorAll('.img-alt').length, 2)
  assert.equal(article.querySelectorAll('.table-wrap').length, 2)
  assert.equal(article.querySelectorAll('.highlight-tools').length, 1)
  toolbar.querySelector('.expand').click()
  assert.ok(!toolbar.classList.contains('closed'))
  toolbar.querySelector('.fullpage-button').click()
  assert.ok(article.querySelector('figure').classList.contains('code-fullpage'))
})

test('gallery and masonry share the script request and newly rendered images get a lightbox', async t => {
  const requests = []
  let onAppend
  const appended = new Promise(resolve => { onAppend = resolve })
  let masonryRenders = 0
  const window = await render(t, `
    <div id="recent-posts" class="masonry"></div>
    <article id="article-container"><div class="gallery-container" data-button="true" data-first="1" data-limit="1">
      <div class="gallery-items">[{"url":"gallery.jpg","title":"Gallery"}]</div>
    </div></article>`, window => {
    window.Fancybox = { bind () {} }
    window.btf.isHidden = () => false
    window.btf.getScript = async url => {
      requests.push(url)
      await Promise.resolve()
      window.InfiniteGrid = {
        MasonryInfiniteGrid: class { renderItems () { masonryRenders++ } },
        JustifiedInfiniteGrid: class {
          constructor (container) { this.container = container }
          on (event, callback) { if (event === 'renderComplete') this.complete = callback }
          off () {}
          getGroups () { return [1] }
          append (items) {
            onAppend(() => {
              this.container.innerHTML = items.join('')
              this.complete({ updated: items, mounted: items })
            })
          }
        }
      }
    }
  })

  assert.deepEqual(requests, ['/grid.js'])
  const renderImages = await appended
  renderImages()
  assert.equal(masonryRenders, 1)
  const link = window.document.querySelector('.gallery-items [data-fancybox]')
  assert.equal(link.href, 'https://example.org/gallery.jpg')
  assert.equal(link.dataset.caption, 'Gallery')
})

test('custom gallery links still bind when there is no article container', async t => {
  const selectors = []
  await render(t, '<a data-fancybox="gallery" href="photo.jpg"></a>', window => {
    window.GLOBAL_CONFIG_SITE.pageType = 'home'
    window.Fancybox = { bind: selector => selectors.push(selector) }
  })
  assert.deepEqual(selectors, ['[data-fancybox="gallery"]'])
})
