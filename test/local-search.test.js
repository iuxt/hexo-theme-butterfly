'use strict'

const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const test = require('node:test')

const source = readFileSync(path.join(__dirname, '../source/js/search/local-search.js'), 'utf8')

const createSearch = (options = {}, fetch) => {
  const context = vm.createContext({
    URL,
    location: { origin: 'https://example.com', href: 'https://example.com/posts/example/' },
    document: { addEventListener () {} },
    fetch
  })
  const LocalSearch = vm.runInContext(`${source}\nLocalSearch`, context)
  const search = new LocalSearch(options)
  context.search = search
  return { LocalSearch, search, context }
}

test('long literal search terms always advance the excerpt cursor', () => {
  const { search, context } = createSearch({ top_n_per_article: -1 })
  const keyword = 'a'.repeat(160)
  search.datas = [{ title: 'Example', content: `${keyword} ${keyword}`, url: '/example/' }]
  context.keyword = keyword
  const results = vm.runInContext('search.getResultItems([keyword])', context, { timeout: 500 })
  assert.equal(results.length, 1)
  assert.equal(results[0].hitCount, 2)
  assert.match(results[0].item, new RegExp(`<mark class="search-keyword">${keyword}</mark>`))
})

test('technical punctuation and markup-like text survive matching and escaping', () => {
  const { LocalSearch, search } = createSearch()
  search.datas = [{ title: '<img src=x> KUBE-APISERVER', content: 'Use --flag and <tag> with C++.', url: '/posts/a%23b/?x=%2F#example' }]
  const terms = Array.from(LocalSearch.keywords('kube-apiserver --flag <tag> C++ KUBE-APISERVER'))
  assert.equal(terms.length, 4)
  const [result] = search.getResultItems(terms)
  assert.equal(result.includedCount, 4)
  assert.match(result.item, /&lt;img src=x&gt;/)
  assert.match(result.item, /<mark class="search-keyword">KUBE-APISERVER<\/mark>/)
  assert.match(result.item, /<mark class="search-keyword">&lt;tag&gt;<\/mark>/)
  assert.match(result.item, /a%23b\/\?x=%2F&amp;highlight=/)
  assert.match(result.item, /#example"/)
  assert.doesNotMatch(result.item, /<img/)
})

test('overlapping keywords highlight a single non-overlapping match', () => {
  const { search } = createSearch()
  const [index] = search.getIndexByWord(['linux', 'lin', 'ux'], 'Linux')
  const slice = search.mergeIntoSlice(0, 5, index)
  assert.equal(slice.next, index.length)
  assert.equal(slice.hits.length, 1)
  assert.equal(search.highlightKeyword('Linux', slice), '<mark class="search-keyword">Linux</mark>')
})

test('JSON index accepts title-only entries and rejects unsafe URLs', () => {
  const { search } = createSearch()
  const entries = [
    { title: 'Useful title', url: '/post/%E4%B8%AD/' },
    { title: 'Unsafe', url: 'javascript:alert(1)', content: 'content' },
    { title: '', url: '/empty/' },
    null
  ]
  const data = search.parseData(JSON.stringify(entries), false)
  assert.equal(data.length, 1)
  assert.equal(data[0].content, '')
  assert.equal(data[0].url, 'https://example.com/post/%E4%B8%AD/')
  assert.throws(() => search.parseData('{}', false), /Invalid JSON/)
})

test('concurrent index requests share one fetch and failed loads can be retried', async () => {
  let requests = 0
  const { search } = createSearch({ path: '/search.json?v=2' }, async () => {
    requests++
    if (requests === 1) return new Response('Unavailable', { status: 503 })
    if (requests === 2) return new Response('invalid JSON')
    return new Response(JSON.stringify([{ title: 'Example', url: '/example/' }]))
  })
  const first = search.fetchData()
  assert.equal(first, search.fetchData())
  await assert.rejects(first, /HTTP 503/)
  assert.equal(search.isfetched, false)
  await assert.rejects(search.fetchData(), /JSON/)
  assert.equal(search.isfetched, false)
  const articles = await search.fetchData()
  assert.equal(articles.length, 1)
  assert.equal(search.isfetched, true)
  await search.fetchData()
  assert.equal(requests, 3)
})
