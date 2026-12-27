import { revealTabTarget } from './tabs.js'

function getHeadingId (link) {
  const hash = link.hash.slice(1)
  try { return decodeURIComponent(hash) } catch { return hash }
}

function revealHashTarget () {
  if (!window.location.hash) return
  const target = document.getElementById(getHeadingId(window.location))
  if (target && revealTabTarget(target)) target.scrollIntoView()
}

function initToc (card, signal) {
  const toc = card.querySelector('.toc-content')
  const links = new Map(Array.from(toc.querySelectorAll('.toc-link'), link => [getHeadingId(link), link]))
  const percentage = card.querySelector('.toc-percentage')
  const expanded = toc.classList.contains('is-expand')
  toc.style.display = 'block'

  toc.addEventListener('click', event => {
    const link = event.target.closest('.toc-link')
    if (!link) return
    const heading = document.getElementById(getHeadingId(link))
    if (!heading) return
    event.preventDefault()
    revealTabTarget(heading)
    btf.scrollToDest(btf.getEleTop(heading), 300)
    if (window.innerWidth <= 900) card.classList.remove('open')
  }, { signal })

  function activate (id) {
    toc.querySelectorAll('.active').forEach(item => item.classList.remove('active'))
    const link = links.get(id)
    if (!link) return

    link.classList.add('active')
    if (!expanded) {
      for (let parent = link.parentElement; parent && !parent.matches('.toc'); parent = parent.parentElement) {
        if (parent.matches('li')) parent.classList.add('active')
      }
    }

    // Measure the link after expanding its parent list.
    setTimeout(() => {
      if (!signal.aborted) toc.scrollTop = link.offsetTop - (toc.clientHeight - link.clientHeight) / 2
    }, 0)
  }

  return { links, percentage, activate }
}

function currentHeading (headings, top, toc) {
  if (top <= 0) return ''
  // Images, fonts, tabs and expanded code blocks can move headings at any time.
  let id = ''
  for (const heading of headings) {
    if (!heading.getClientRects().length) continue
    if (heading.getBoundingClientRect().top > 80) break
    if (!toc || toc.links.has(heading.id)) id = heading.id
  }
  return id
}

export function initHeadings (article, { isToc, isAnchor, showPercent }, signal) {
  // A hash can point inside hidden tabs even on pages with no TOC.
  revealHashTarget()
  window.addEventListener('hashchange', revealHashTarget, { signal })

  const card = isToc && document.getElementById('card-toc')
  if (!card && !isAnchor) return
  const toc = card && initToc(card, signal)
  const headings = article.querySelectorAll('h1[id],h2[id],h3[id],h4[id],h5[id],h6[id]')
  let activeHeading = ''

  const update = btf.throttle(() => {
    if (signal.aborted) return
    const top = window.scrollY || document.documentElement.scrollTop
    const id = currentHeading(headings, top, toc)
    if (toc && showPercent) {
      const percent = String(btf.getScrollPercent(top, article))
      if (toc.percentage.textContent !== percent) toc.percentage.textContent = percent
    }

    if (activeHeading === id) return
    activeHeading = id
    if (isAnchor) btf.updateAnchor(id ? '#' + encodeURIComponent(id) : '')
    if (toc) toc.activate(id)
  }, 100)

  window.addEventListener('scroll', update, { passive: true, signal })
  window.addEventListener('resize', update, { signal })
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(update)
    observer.observe(article)
    signal.addEventListener('abort', () => observer.disconnect(), { once: true })
  }
  update()
}
