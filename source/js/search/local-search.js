/**
 * Refer to hexo-generator-searchdb
 * https://github.com/next-theme/hexo-generator-searchdb/blob/main/dist/search.js
 * Modified by hexo-theme-butterfly
 */

class LocalSearch {
  constructor ({ path = '', unescape = false, top_n_per_article = 1 }) {
    this.path = path
    this.unescape = unescape
    this.top_n_per_article = top_n_per_article
    this.isfetched = false
    this.datas = []
    this.fetchPromise = null
  }

  static keywords (query) {
    const words = query.trim().split(/\s+/).filter(Boolean)
    return [...new Map(words.map(word => [word.toLowerCase(), word])).values()]
  }

  static escapeHTML (text) {
    const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
    return text.replace(/[&<>"']/g, char => entities[char])
  }

  static articleURL (url) {
    try {
      const resolved = new URL(url, location.origin)
      return ['http:', 'https:'].includes(resolved.protocol) ? resolved : null
    } catch {
      return null
    }
  }

  getIndexByWord (words, text, caseSensitive = false) {
    const index = []
    const included = new Set()
    words.forEach(word => {
      if (!word || word.length > text.length) return
      const pattern = new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), caseSensitive ? 'gu' : 'giu')
      for (const match of text.matchAll(pattern)) {
        index.push({ position: match.index, length: match[0].length, word })
        included.add(word)
      }
    })
    index.sort((left, right) => left.position - right.position || right.length - left.length)
    return [index, included]
  }

  // Merge overlapping matches without removing items from the match array.
  mergeIntoSlice (start, end, index, next = 0) {
    const hits = []
    const count = new Set()
    while (next < index.length) {
      const { position, length, word } = index[next]
      if (position + length > end) break
      count.add(word)
      hits.push({ position, length })
      const wordEnd = position + length
      next++
      while (next < index.length && index[next].position < wordEnd) next++
    }
    return { hits, start, end, count: count.size, next }
  }

  highlightKeyword (val, slice) {
    let result = ''
    let index = slice.start
    for (const { position, length } of slice.hits) {
      result += LocalSearch.escapeHTML(val.substring(index, position))
      index = position + length
      result += `<mark class="search-keyword">${LocalSearch.escapeHTML(val.substring(position, index))}</mark>`
    }
    return result + LocalSearch.escapeHTML(val.substring(index, slice.end))
  }

  getResultItems (keywords) {
    const resultItems = []
    this.datas.forEach(({ title, content, url }) => {
      const [indexOfTitle, keysOfTitle] = this.getIndexByWord(keywords, title)
      const [indexOfContent, keysOfContent] = this.getIndexByWord(keywords, content)
      const includedCount = new Set([...keysOfTitle, ...keysOfContent]).size
      const hitCount = indexOfTitle.length + indexOfContent.length
      if (hitCount === 0) return

      const articleURL = LocalSearch.articleURL(url)
      if (!articleURL) return
      articleURL.searchParams.set('highlight', keywords.join(' '))

      let slicesOfContent = []
      let next = 0
      while (next < indexOfContent.length) {
        const { position, length } = indexOfContent[next]
        const start = Math.max(0, position - 20)
        // Even a keyword longer than the usual excerpt must fit in the first slice.
        const end = Math.min(content.length, Math.max(position + 100, position + length + 20))
        const slice = this.mergeIntoSlice(start, end, indexOfContent, next)
        slicesOfContent.push(slice)
        next = slice.next
      }

      slicesOfContent.sort((left, right) => right.count - left.count || right.hits.length - left.hits.length || left.start - right.start)
      const upperBound = parseInt(this.top_n_per_article, 10)
      if (upperBound >= 0) slicesOfContent = slicesOfContent.slice(0, upperBound)

      const resultTitle = indexOfTitle.length
        ? this.highlightKeyword(title, this.mergeIntoSlice(0, title.length, indexOfTitle))
        : LocalSearch.escapeHTML(title)
      let resultItem = `<li class="local-search-hit-item"><a href="${LocalSearch.escapeHTML(articleURL.href)}"><span class="search-result-title">${resultTitle}</span>`
      slicesOfContent.forEach(slice => {
        const prefix = slice.start > 0 ? '…' : ''
        const suffix = slice.end < content.length ? '…' : ''
        resultItem += `<p class="search-result">${prefix}${this.highlightKeyword(content, slice)}${suffix}</p>`
      })
      resultItem += '</a></li>'
      resultItems.push({ item: resultItem, id: resultItems.length, hitCount, includedCount })
    })
    return resultItems
  }

  decodeEntities (text) {
    if (!this.unescape) return text
    const textarea = document.createElement('textarea')
    textarea.innerHTML = text
    return textarea.textContent
  }

  contentText (content, isXml) {
    // XML contains rendered HTML, while the JSON generator may contain raw Markdown.
    if (isXml || /^\s*<(?:p|div|h[1-6]|figure|pre|ul|ol|table|blockquote)\b/i.test(content)) {
      const template = document.createElement('template')
      template.innerHTML = content.replace(/<br\b[^>]*>|<\/(?:p|div|h[1-6]|li|pre|tr|td|th|figure|blockquote|section)>/gi, '$& ')
      template.content.querySelectorAll('script, style, template, .gutter, .gallery-items').forEach(node => node.remove())
      return template.content.textContent.replace(/\s+/g, ' ').trim()
    }
    return this.decodeEntities(content).replace(/\s+/g, ' ').trim()
  }

  parseData (text, isXml) {
    let entries
    if (isXml) {
      const xml = new DOMParser().parseFromString(text, 'text/xml')
      if (xml.querySelector('parsererror') || xml.documentElement.localName !== 'search') {
        throw new Error('Invalid XML search index')
      }
      entries = Array.from(xml.querySelectorAll('entry'), entry => ({
        title: entry.querySelector('title')?.textContent,
        content: entry.querySelector('content')?.textContent,
        url: entry.querySelector('url')?.textContent || entry.querySelector('link')?.getAttribute('href')
      }))
    } else {
      entries = JSON.parse(text)
      if (!Array.isArray(entries)) throw new Error('Invalid JSON search index')
    }

    const data = []
    for (const entry of entries) {
      if (typeof entry?.title !== 'string' || typeof entry.url !== 'string') continue
      const title = (isXml ? entry.title : this.decodeEntities(entry.title)).trim()
      const url = LocalSearch.articleURL(entry.url.trim())
      if (!title || !entry.url.trim() || !url) continue
      const content = typeof entry.content === 'string' ? this.contentText(entry.content, isXml) : ''
      data.push({ title, content, url: url.href })
    }
    if (entries.length && !data.length) throw new Error('Search index contains no valid entries')
    return data
  }

  fetchData () {
    if (this.isfetched) return Promise.resolve(this.datas)
    if (!this.fetchPromise) {
      this.fetchPromise = (async () => {
        const response = await fetch(this.path)
        if (!response.ok) throw new Error(`Search index HTTP ${response.status}`)
        const pathname = new URL(this.path, location.href).pathname
        const isJson = /\.json$/i.test(pathname) || /application\/json/i.test(response.headers.get('content-type') || '')
        const data = this.parseData(await response.text(), !isJson)
        this.datas = data
        this.isfetched = true
        return data
      })().finally(() => { this.fetchPromise = null })
    }
    return this.fetchPromise
  }

  highlightText (node, slice, className) {
    const val = node.nodeValue
    let index = slice.start
    const fragment = document.createDocumentFragment()
    for (const { position, length } of slice.hits) {
      fragment.appendChild(document.createTextNode(val.substring(index, position)))
      index = position + length
      const mark = document.createElement('mark')
      mark.className = className
      mark.textContent = val.substring(position, index)
      fragment.appendChild(mark)
    }
    fragment.appendChild(document.createTextNode(val.substring(index, slice.end)))
    node.replaceWith(fragment)
  }

  highlightSearchWords (body) {
    const params = new URL(location.href).searchParams.get('highlight')
    const keywords = LocalSearch.keywords(params || '')
    if (!keywords.length || !body) return
    const walk = document.createTreeWalker(body, NodeFilter.SHOW_TEXT)
    const allNodes = []
    while (walk.nextNode()) {
      const node = walk.currentNode
      if (node.nodeValue.trim() && !node.parentElement.closest('script, style, button, select, textarea, .mermaid, .gutter, .gallery-items, .search-keyword')) {
        allNodes.push(node)
      }
    }
    allNodes.forEach(node => {
      const [indexOfNode] = this.getIndexByWord(keywords, node.nodeValue)
      if (indexOfNode.length) this.highlightText(node, this.mergeIntoSlice(0, node.nodeValue.length, indexOfNode), 'search-keyword')
    })
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const { path, preload, top_n_per_article, unescape, languages, pagination } = GLOBAL_CONFIG.localSearch
  const enablePagination = Boolean(pagination?.enable)
  const configuredPageSize = Number(pagination?.hitsPerPage)
  const hitsPerPage = Number.isSafeInteger(configuredPageSize) && configuredPageSize > 0 ? configuredPageSize : 10
  const localSearch = new LocalSearch({ path, top_n_per_article, unescape })
  const root = document.getElementById('local-search')
  const input = root.querySelector('.local-search-input input')
  const results = document.getElementById('local-search-results')
  const statsItem = document.getElementById('local-search-stats')
  const loading = document.getElementById('loading-database')
  const errorStatus = document.getElementById('local-search-error')
  const retry = document.getElementById('local-search-retry')
  const loadingStatus = document.getElementById('loading-status')
  const paginationElement = document.getElementById('local-search-pagination')
  const paginationList = paginationElement.querySelector('.ais-Pagination-list')
  let currentPage = 0
  let currentResultItems = []
  let loadingPromise = null

  const pageLink = (page, text, label) => `<a class="ais-Pagination-link" aria-label="${label}" href="#" data-page="${page}">${text}</a>`
  const pageItem = (className, body) => `<li class="ais-Pagination-item ${className}">${body}</li>`

  const renderPagination = () => {
    const nbPages = Math.ceil(currentResultItems.length / hitsPerPage)
    if (!enablePagination || nbPages <= 1) {
      paginationElement.style.display = 'none'
      paginationList.textContent = ''
      return
    }
    paginationElement.style.display = 'block'
    const maxVisiblePages = window.innerWidth < 768 ? 3 : 5
    const startPage = Math.max(0, Math.min(currentPage - Math.floor(maxVisiblePages / 2), nbPages - maxVisiblePages))
    const endPage = Math.min(nbPages - 1, startPage + maxVisiblePages - 1)
    const numberedPage = page => pageItem('ais-Pagination-item--page', pageLink(page, page + 1, `Page ${page + 1}`))
    const ellipsis = pageItem('ais-Pagination-item--ellipsis', '<span class="ais-Pagination-link">…</span>')
    const arrow = (page, direction, icon, label) => {
      const disabled = page < 0 || page >= nbPages
      const content = `<i class="fas fa-angle-${icon}" aria-hidden="true"></i>`
      const body = disabled
        ? `<span class="ais-Pagination-link ais-Pagination-link--disabled" aria-label="${label}">${content}</span>`
        : pageLink(page, content, label)
      return pageItem(`ais-Pagination-item--${direction} ${disabled ? 'ais-Pagination-item--disabled' : ''}`, body)
    }
    let pagesHTML = arrow(currentPage - 1, 'previousPage', 'left', 'Previous page')
    if (startPage > 0) {
      pagesHTML += numberedPage(0)
      if (startPage > 1) pagesHTML += ellipsis
    }
    for (let page = startPage; page <= endPage; page++) {
      pagesHTML += page === currentPage
        ? pageItem('ais-Pagination-item--page ais-Pagination-item--selected', `<span class="ais-Pagination-link" aria-current="page" tabindex="-1">${page + 1}</span>`)
        : numberedPage(page)
    }
    if (endPage < nbPages - 1) {
      if (endPage < nbPages - 2) pagesHTML += ellipsis
      pagesHTML += numberedPage(nbPages - 1)
    }
    paginationList.innerHTML = pagesHTML + arrow(currentPage + 1, 'nextPage', 'right', 'Next page')
  }

  const setStats = (message, separator = false) => {
    const text = document.createElement('div')
    text.className = 'search-result-stats'
    text.textContent = message
    statsItem.replaceChildren(...(separator ? [document.createElement('hr'), text] : [text]))
  }

  const renderResults = () => {
    const start = enablePagination ? currentPage * hitsPerPage : 0
    const displayed = enablePagination ? currentResultItems.slice(start, start + hitsPerPage) : currentResultItems
    const list = displayed.map(({ item }, index) => item.replace('<li class="local-search-hit-item">', `<li class="local-search-hit-item" value="${start + index + 1}">`))
    results.innerHTML = `<ol class="search-result-list">${list.join('')}</ol>`
    setStats(languages.hits_stats.replace(/\$\{hits}/, currentResultItems.length), true)
    renderPagination()
  }

  const clearSearchResults = () => {
    results.textContent = ''
    statsItem.textContent = ''
    currentResultItems = []
    currentPage = 0
    renderPagination()
  }

  const search = () => {
    if (!localSearch.isfetched) return
    const searchText = input.value.trim()
    const keywords = LocalSearch.keywords(searchText)
    if (!keywords.length) {
      clearSearchResults()
      return
    }
    loadingStatus.hidden = false
    try {
      currentResultItems = localSearch.getResultItems(keywords)
      currentPage = 0
      if (currentResultItems.length) {
        currentResultItems.sort((left, right) => right.includedCount - left.includedCount || right.hitCount - left.hitCount || right.id - left.id)
        renderResults()
      } else {
        clearSearchResults()
        setStats(languages.hits_empty.replace(/\$\{query}/, () => searchText))
      }
    } finally {
      loadingStatus.hidden = true
    }
  }

  const loadSearchData = () => {
    if (localSearch.isfetched || loadingPromise) return loadingPromise
    loading.hidden = false
    errorStatus.hidden = true
    loadingPromise = localSearch.fetchData().then(() => {
      loading.hidden = true
      search()
    }).catch(error => {
      loading.hidden = true
      errorStatus.hidden = false
      console.warn('Search index could not be loaded:', error)
    }).finally(() => { loadingPromise = null })
    return loadingPromise
  }

  const scheduleSearch = btf.debounce(search, 120)
  input.addEventListener('input', event => {
    if (!event.isComposing) scheduleSearch()
  })
  input.addEventListener('compositionend', scheduleSearch)
  retry.addEventListener('click', () => {
    input.focus({ preventScroll: true })
    loadSearchData()
  })

  if (enablePagination) {
    paginationElement.addEventListener('click', event => {
      const link = event.target.closest('a[data-page]')
      if (!link) return
      event.preventDefault()
      const page = Number(link.dataset.page)
      if (Number.isInteger(page) && page >= 0 && page < Math.ceil(currentResultItems.length / hitsPerPage)) {
        currentPage = page
        renderResults()
        paginationList.querySelector('[aria-current="page"]')?.focus({ preventScroll: true })
      }
    })
    window.addEventListener('resize', btf.throttle(renderPagination, 200))
  }

  btf.setupSearchDialog(root, input, loadSearchData)
  if (preload) loadSearchData()
  localSearch.highlightSearchWords(document.getElementById('article-container'))
})
