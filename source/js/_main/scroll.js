function updateScrollPercent (currentTop) {
  const percent = btf.getScrollPercent(currentTop, document.body)
  const goUp = document.getElementById('go-up')
  goUp.classList.toggle('show-percent', percent < 95)
  if (percent < 95) goUp.querySelector('.scroll-percent').textContent = percent
}

export function initScroll (nav, rightside, showPercent) {
  const header = document.getElementById('page-header')
  const threshold = 56
  const isShortPage = () => document.body.scrollHeight <= window.innerHeight + threshold
  if (isShortPage()) {
    rightside.classList.add('rightside-show')
    return
  }

  let previousTop = 0
  const onScroll = btf.throttle(() => {
    const top = window.scrollY || document.documentElement.scrollTop
    const pastHeader = top > threshold
    rightside.classList.toggle('rightside-show', pastHeader || isShortPage())

    if (pastHeader) {
      header.classList.add('nav-fixed')
      header.classList.toggle('nav-visible', top <= previousTop)
    } else {
      if (top === 0) header.classList.remove('nav-fixed', 'nav-visible')
      if (rightside.parentNode === nav) {
        document.getElementById('card-toc')?.classList.remove('open')
        document.getElementById('rightside-config-hide')?.classList.remove('show')
      }
    }

    previousTop = top
    if (showPercent) updateScrollPercent(top)
  }, 300)

  window.addEventListener('scroll', onScroll, { passive: true })
}
