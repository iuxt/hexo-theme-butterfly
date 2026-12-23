'use strict'

const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const { JSDOM } = require('jsdom')

const main = readFileSync(path.join(__dirname, '../source/js/main.js'), 'utf8')

const tabs = (first, second) => `
  <div class="tabs">
    <div class="nav-tabs"><button class="tab active">A</button><button class="tab">B</button></div>
    <div class="tab-contents">
      <div class="tab-item-content active">${first}</div>
      <div class="tab-item-content">${second}</div>
    </div>
    <div class="tab-to-top"></div>
  </div>`

async function article (t, hash = '') {
  const { window } = new JSDOM(`
    <div id="nav"><div id="blog-info"><a></a></div><div id="menus"></div></div>
    <div id="rightside"></div>
    <div id="card-toc"><div class="toc-content">
      <a class="toc-link" href="#安装-Docker"><span>Docker</span></a>
      <a class="toc-link" href="#配置">配置</a>
    </div></div>
    <article id="article-container">
      ${tabs('<h3 id="配置"></h3>', tabs('Other', '<h3 id="安装-Docker"></h3>'))}
      ${tabs('Unrelated', 'Other')}
    </article>`, { runScripts: 'outside-only', url: 'https://example.org/' + hash })
  t.after(() => window.close())
  const { document } = window
  const active = () => [...document.querySelectorAll('.nav-tabs .active')].map(button => button.textContent)
  const scrolled = []
  function record (el) {
    scrolled.push([el.id, active(), !!el.closest('.tab-item-content:not(.active)')])
  }
  window.HTMLElement.prototype.scrollIntoView = function () { record(this) }
  window.GLOBAL_CONFIG = { percent: {}, relativeDate: {} }
  window.GLOBAL_CONFIG_SITE = { pageType: 'post', isToc: !hash }
  window.btf = { throttle: fn => fn, loadLightbox () {}, getEleTop: record, scrollToDest () {} }
  window.eval(main)
  await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve))
  return { window, document, scrolled, active }
}

test('TOC reveals nested panels before measuring the heading and can switch back', async t => {
  const { document, scrolled } = await article(t)
  document.querySelector('.toc-link span').click()
  document.querySelector('.toc-link:last-child').click()
  assert.deepEqual(scrolled, [
    ['安装-Docker', ['B', 'B', 'A'], false],
    ['配置', ['A', 'B', 'A'], false]
  ])
})

test('initial and changed hashes reveal tab targets even without a TOC', async t => {
  const { window, scrolled, active } = await article(t, '#安装-Docker')
  assert.deepEqual(scrolled, [['安装-Docker', ['B', 'B', 'A'], false]])
  for (const hash of ['#配置', '#%invalid']) {
    const changed = new Promise(resolve => window.addEventListener('hashchange', resolve, { once: true }))
    window.location.hash = hash
    await changed
  }
  assert.deepEqual(active(), ['A', 'B', 'A'])
  assert.deepEqual(scrolled.slice(1), [['配置', ['A', 'B', 'A'], false]])
})
