// Masonry, initially visible galleries and a tab revealed by a hash may all
// request the same library during the first render.
let loading
function loadGrid () {
  if (!loading) {
    loading = btf.getScript(GLOBAL_CONFIG.infinitegrid.js).finally(() => { loading = null })
  }
  return loading
}

export async function initMasonry () {
  if (!document.querySelector('#recent-posts.masonry')) return
  if (!window.InfiniteGrid) await loadGrid()
  const masonry = new InfiniteGrid.MasonryInfiniteGrid('.recent-post-items', {
    gap: { horizontal: 10, vertical: 20 },
    useTransform: true,
    useResizeObserver: true
  })
  masonry.renderItems()
}

export async function initGalleries (root, tabs = false) {
  const elements = root.querySelectorAll('.gallery-container:not(.loaded)')
  if (!elements.length) return
  if (!window.InfiniteGrid) await loadGrid()

  for (const element of elements) {
    if (!element.isConnected || btf.isHidden(element) || element.classList.contains('loaded')) continue

    const { button, limit, first, type } = element.dataset
    const container = element.firstElementChild
    const content = container.textContent
    container.textContent = ''
    element.classList.add('loaded')

    try {
      const data = type === 'url' ? await fetchUrl(content) : JSON.parse(content)
      if (!element.isConnected) continue
      runJustifiedGallery(container, data, {
        isButton: button === 'true',
        limit: parseInt(limit, 10),
        firstLimit: parseInt(first, 10),
        tabs
      })
    } catch (error) {
      console.error('Gallery data parsing failed:', error)
    }
  }
}

const fetchUrl = async url => {
  try {
    const response = await fetch(url)
    return await response.json()
  } catch (error) {
    console.error('Failed to fetch URL:', error)
    return []
  }
}

const runJustifiedGallery = (container, data, config) => {
  const { isButton, limit, firstLimit, tabs } = config

  const dataLength = data.length
  const maxGroupKey = Math.ceil((dataLength - firstLimit) / limit + 1)

  // Gallery configuration
  const igConfig = {
    gap: 5,
    isConstantSize: true,
    sizeRange: [150, 600],
    useTransform: true
  }

  const ig = new InfiniteGrid.JustifiedInfiniteGrid(container, igConfig)
  let isLayoutHidden = false

  // Utility functions
  const sanitizeString = str => (str && str.replace(/"/g, '&quot;')) || ''

  const createImageItem = item => {
    const alt = item.alt ? `alt="${sanitizeString(item.alt)}"` : ''
    const title = item.title ? `title="${sanitizeString(item.title)}"` : ''
    return `<div class="item">
      <img src="${item.url}" data-grid-maintained-target="true" ${alt} ${title} />
    </div>`
  }

  const getItems = (nextGroupKey, count, isFirst = false) => {
    const startIndex = isFirst ? (nextGroupKey - 1) * count : (nextGroupKey - 2) * count + firstLimit
    return data.slice(startIndex, startIndex + count).map(createImageItem)
  }

  // Load more button
  const addLoadMoreButton = container => {
    const button = document.createElement('button')
    button.innerHTML = `${GLOBAL_CONFIG.infinitegrid.buttonText}<i class="fa-solid fa-arrow-down"></i>`

    button.addEventListener('click', () => {
      button.remove()
      btf.setLoading.add(container)
      appendItems(ig.getGroups().length + 1, limit)
    }, { once: true })

    container.insertAdjacentElement('afterend', button)
  }

  const appendItems = (nextGroupKey, count, isFirst) => {
    ig.append(getItems(nextGroupKey, count, isFirst), nextGroupKey)
  }

  // Event handlers
  const handleRenderComplete = e => {
    if (tabs) {
      const parentNode = container.parentNode
      if (isLayoutHidden) {
        parentNode.style.visibility = 'visible'
      }
      if (container.offsetHeight === 0) {
        parentNode.style.visibility = 'hidden'
        isLayoutHidden = true
      }
    }

    const { updated, isResize, mounted } = e
    if (!updated.length || !mounted.length || isResize) return

    btf.loadLightbox(container.querySelectorAll('img:not(.no-lightbox)'))

    if (ig.getGroups().length === maxGroupKey) {
      btf.setLoading.remove(container)
      !tabs && ig.off('renderComplete', handleRenderComplete)
      return
    }

    if (isButton) {
      btf.setLoading.remove(container)
      addLoadMoreButton(container)
    }
  }

  const handleRequestAppend = btf.debounce(e => {
    const nextGroupKey = (+e.groupKey || 0) + 1

    if (nextGroupKey === 1) appendItems(nextGroupKey, firstLimit, true)
    else appendItems(nextGroupKey, limit)

    if (nextGroupKey === maxGroupKey) ig.off('requestAppend', handleRequestAppend)
  }, 300)

  btf.setLoading.add(container)
  ig.on('renderComplete', handleRenderComplete)

  if (isButton) {
    appendItems(1, firstLimit, true)
  } else {
    ig.on('requestAppend', handleRequestAppend)
    ig.renderItems()
  }
}
