'use strict'

const assert = require('node:assert/strict')
const path = require('node:path')
const test = require('node:test')
const pug = require('pug')
const defaults = require('../scripts/common/default_config.js')

const compile = name => pug.compileFile(path.join(__dirname, '../layout', name + '.pug'))
const identity = value => value
const empty = () => ''

for (const type of ['archive', 'category', 'tag']) {
  test(`${type} keeps its title, pagination and sidebar settings`, () => {
    const render = compile(type)
    const posts = [{ title: 'Article', path: 'post/', date: '2026', categories: { data: [] } }]
    posts.data = [...posts]
    const page = { posts, total: 2, [type]: 'A & B', aside: true }
    const theme = structuredClone(defaults)
    theme.asset = {}
    theme.structured_data = false
    theme.disable_top_img = true
    theme.aside.display[type] = false
    const locals = {
      page, theme, config: { pretty_urls: {} },
      getPageType: () => type, getHeaderBackground: () => false,
      getArchiveLength: () => posts.length, findArchivesTitle: empty,
      getBrowserPageConfig (title, pageType, showAside) {
        assert.equal(showAside, theme.aside.display[pageType])
        return { isToc: false }
      },
      safeJSON: JSON.stringify, _p: identity, date: identity, date_xml: identity, full_date: identity,
      url_for: identity, full_url_for: identity, open_graph: empty, urlNoIndex: empty,
      favicon_tag: empty, partial: empty, fragment_cache: empty, postDesc: empty, paginator: empty
    }

    const html = render(locals)
    const title = type === 'archive' ? 'page.articles - 1' : `page.${type} - A &amp; B`
    assert.ok(html.includes(`<div id="${type}"><div class="article-sort-title">${title}</div>`))
    assert.match(html, /article-sort-item-title[^>]*>Article/)
    assert.equal(html.match(/id="pagination"/g).length, 1)
    assert.doesNotMatch(html, /id="(?:aside-content|hide-aside-btn|mobile-toc-button)"/)
    assert.equal(page.aside, true)
    assert.doesNotMatch(html, /as="image"/)

    if (type === 'archive') return
    theme[`${type}_ui`] = 'index'
    theme.aside.display[type] = true
    locals.getHeaderBackground = () => ({ image: '/cover.jpg', style: 'background-image: url(/cover.jpg);' })
    const cards = render(locals)
    assert.ok(cards.includes('<link rel="preload" as="image" href="/cover.jpg" fetchpriority="high">'))
    assert.ok(cards.includes('style="background-image: url(/cover.jpg);"'))
    assert.match(cards, /id="recent-posts"/)
    assert.doesNotMatch(cards, /article-sort-title/)
    assert.equal(cards.match(/id="pagination"/g).length, 1)
    assert.match(cards, /id="hide-aside-btn"/)
  })
}

test('only posts can replace the sidebar with the table of contents', () => {
  const render = compile('includes/widget/index')
  const locals = {
    globalPageType: 'post', showToc: true, page: { toc_style_simple: true },
    theme: defaults, partial: identity, toc: () => 'Contents', _p: identity
  }
  const simple = render(locals)
  assert.match(simple, /id="card-toc"/)
  assert.doesNotMatch(simple, /card_author|card_recent_post/)
  const standard = render({ ...locals, page: { toc_style_simple: false } })
  assert.match(standard, /card_author.*card-toc.*card_recent_post/)
  assert.doesNotMatch(standard, /card_categories/)
  const page = render({ ...locals, globalPageType: 'page' })
  assert.match(page, /card_author.*card-toc.*card_recent_post.*card_categories/)
})
