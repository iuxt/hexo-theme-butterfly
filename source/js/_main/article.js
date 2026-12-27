import { initGalleries } from './grid.js'
import { initHeadings } from './headings.js'
import { initCodeBlocks } from './highlight.js'
import { initTabs } from './tabs.js'

const captionedImages = new WeakSet()

function addCaptions (article) {
  for (const image of article.querySelectorAll('img')) {
    const text = image.title || image.alt
    if (!text || captionedImages.has(image)) continue
    const caption = document.createElement('div')
    caption.className = 'img-alt text-center'
    caption.textContent = text
    image.after(caption)
    captionedImages.add(image)
  }
}

function initHiddenContent (article, signal) {
  for (const button of article.querySelectorAll('.hide-button:not(.open)')) {
    button.addEventListener('click', () => {
      button.classList.add('open')
      initGalleries(button.nextElementSibling)
    }, { once: true, signal })
  }
}

export function initArticle (config, page) {
  let bindings

  // Decryption can replace the article or update its contents in place.
  // Release listeners and observers before binding to the current DOM.
  function refresh () {
    bindings?.abort()
    initCodeBlocks(config.highlight, page.isHighlightShrink, config.copy)

    const article = document.getElementById('article-container')
    // Register the delegated lightbox for custom gallery links on list pages too.
    if (!article) return btf.loadLightbox([])
    bindings = new AbortController()
    const { signal } = bindings

    if (config.isPhotoFigcaption) addCaptions(article)
    initGalleries(article)
    btf.loadLightbox(article.querySelectorAll('img:not(.no-lightbox)'))
    for (const table of article.querySelectorAll('table')) {
      if (!table.closest('.highlight, .table-wrap')) btf.wrap(table, 'div', { class: 'table-wrap' })
    }

    initHiddenContent(article, signal)
    initTabs(article, signal)
    initHeadings(article, {
      isToc: page.isToc,
      isAnchor: config.isAnchor,
      showPercent: config.percent.toc
    }, signal)
  }

  refresh()
  window.addEventListener('hexo-blog-decrypt', () => {
    refresh()
    for (const listener of Object.values(window.globalFn?.encrypt || {})) listener()
  })
}
