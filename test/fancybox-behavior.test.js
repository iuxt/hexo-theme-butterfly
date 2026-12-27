'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const vm = require('node:vm')
const { JSDOM } = require('jsdom')

const utilsPath = path.join(__dirname, '..', 'source/js/utils.js')
const utilsSource = fs.readFileSync(utilsPath, 'utf8')

const createImage = ({ src = 'image.jpg', lazySrc, title = '', alt = '', linked = false, noLightbox = false } = {}) => {
  const parent = {
    inserted: [],
    insertBefore: (element, reference) => {
      assert.equal(reference, image)
      element.parentNode = parent
      parent.inserted.push(element)
    }
  }
  const image = {
    src,
    dataset: lazySrc ? { lazySrc } : {},
    title,
    alt,
    parentNode: parent,
    closest: selector => {
      assert.equal(selector, 'a')
      return linked ? { tagName: 'A' } : null
    },
    classList: {
      contains: className => className === 'no-lightbox' && noLightbox
    }
  }

  return { image, parent }
}

const createHarness = () => {
  const bindCalls = []
  const sandbox = {
    GLOBAL_CONFIG: { lightbox: 'fancybox' },
    document: {
      createElement: tagName => ({
        tagName: tagName.toUpperCase(),
        attributes: {},
        setAttribute (name, value) {
          this.attributes[name] = value
        },
        appendChild (child) {
          this.child = child
          child.parentNode = this
        }
      })
    },
    Fancybox: {
      bind: (selector, options) => bindCalls.push({ selector, options })
    }
  }
  sandbox.window = sandbox

  vm.runInNewContext(utilsSource, sandbox, { filename: utilsPath })

  return { bindCalls, loadLightbox: sandbox.btf.loadLightbox }
}

test('loadLightbox wraps eligible images with lazy URLs and title/alt captions', () => {
  const { bindCalls, loadLightbox } = createHarness()
  const lazy = createImage({
    src: 'placeholder.jpg',
    lazySrc: 'lazy.jpg',
    title: 'Title caption',
    alt: 'Ignored alt'
  })
  const altOnly = createImage({ src: 'alt.jpg', alt: 'Alt caption' })

  loadLightbox([lazy.image, altOnly.image])

  assert.deepEqual(lazy.image.parentNode.attributes, {
    href: 'lazy.jpg',
    'data-fancybox': 'gallery',
    'data-caption': 'Title caption',
    'data-thumb': 'lazy.jpg'
  })
  assert.equal(lazy.image.parentNode.child, lazy.image)
  assert.equal(altOnly.image.parentNode.attributes['data-caption'], 'Alt caption')
  assert.equal(bindCalls.length, 1)
  assert.equal(bindCalls[0].selector, '[data-fancybox="gallery"]')
  assert.equal(bindCalls[0].options.Hash, false)
})

test('loadLightbox leaves linked and no-lightbox images unchanged', () => {
  const { loadLightbox } = createHarness()
  const linked = createImage({ linked: true })
  const noLightbox = createImage({ noLightbox: true })

  loadLightbox([linked.image, noLightbox.image])

  assert.equal(linked.parent.inserted.length, 0)
  assert.equal(noLightbox.parent.inserted.length, 0)
  assert.equal(linked.image.parentNode, linked.parent)
  assert.equal(noLightbox.image.parentNode, noLightbox.parent)
})

test('loadLightbox wraps new images on later calls and binds Fancybox once', () => {
  const { bindCalls, loadLightbox } = createHarness()
  const first = createImage({ src: 'first.jpg' })
  const second = createImage({ src: 'second.jpg' })

  loadLightbox([first.image])
  loadLightbox([second.image])

  assert.equal(first.image.parentNode.attributes.href, 'first.jpg')
  assert.equal(second.image.parentNode.attributes.href, 'second.jpg')
  assert.equal(bindCalls.length, 1)
})

function lazyLightbox (t, body) {
  const { window } = new JSDOM(body, { runScripts: 'outside-only' })
  t.after(() => window.close())
  const requests = []
  const binds = []
  window.GLOBAL_CONFIG = { lightbox: 'fancybox', fancybox: { js: '/lib.js', css: '/lib.css' } }
  window.btf = {
    getScript: async url => {
      requests.push(url)
      window.Fancybox = { bind: selector => binds.push(selector) }
    },
    getCSS: async url => { requests.push(url) }
  }
  window.eval(utilsSource)
  return { window, requests, binds }
}

test('pages without previewable images skip both Fancybox requests', async t => {
  const { window, requests } = lazyLightbox(t, '<a href="/"><img></a><img class="no-lightbox">')
  await window.btf.loadLightbox(window.document.querySelectorAll('img'))
  assert.deepEqual(requests, [])
})

test('article and dynamic gallery images share one load and bind after both assets arrive', async t => {
  const { window, requests, binds } = lazyLightbox(t, '<img src="article.jpg">')
  const { document, btf } = window
  let finishCSS
  btf.getCSS = url => new Promise(resolve => {
    requests.push(url)
    finishCSS = resolve
  })
  const loading = btf.loadLightbox(document.querySelectorAll('img'))
  document.body.insertAdjacentHTML('beforeend', '<img src="gallery.jpg">')
  const gallery = btf.loadLightbox(document.querySelectorAll('img'))
  assert.equal(document.querySelectorAll('a[data-fancybox]').length, 2)
  assert.deepEqual(binds, [])
  finishCSS()
  await Promise.all([loading, gallery])
  await btf.loadLightbox([])
  assert.deepEqual(requests.sort(), ['/lib.css', '/lib.js'])
  assert.deepEqual(binds, ['[data-fancybox="gallery"]'])
})

test('custom gallery links load Fancybox on list pages only when enabled', async t => {
  const { window, requests, binds } = lazyLightbox(t, '<a data-fancybox="gallery" href="photo.jpg"></a>')
  window.GLOBAL_CONFIG.lightbox = 'null'
  await window.btf.loadLightbox([])
  assert.deepEqual(requests, [])
  window.GLOBAL_CONFIG.lightbox = 'fancybox'
  await window.btf.loadLightbox([])
  assert.deepEqual(binds, ['[data-fancybox="gallery"]'])
})

test('failed Fancybox assets leave usable links to the original images', async t => {
  const { window, binds } = lazyLightbox(t, '<img src="photo.jpg">')
  const errors = []
  window.console.error = (message, error) => errors.push(error.message)
  window.btf.getCSS = async () => { throw new Error('offline') }
  await window.btf.loadLightbox(window.document.querySelectorAll('img'))
  assert.deepEqual(errors, ['offline'])
  assert.deepEqual(binds, [])
  assert.equal(window.document.querySelector('a').getAttribute('href'), 'photo.jpg')
})
