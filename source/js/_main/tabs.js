import { initGalleries } from './grid.js'

export function initTabs (article, signal) {
  for (const tab of article.querySelectorAll('.tabs')) {
    const nav = tab.firstElementChild
    nav.addEventListener('click', event => {
      const button = event.target.closest('button')
      if (!button || button.classList.contains('active')) return
      activateTab(nav, [...nav.children].indexOf(button))
    }, { signal })

    tab.lastElementChild.addEventListener('click', event => {
      if (event.target.closest('button')) btf.scrollToDest(btf.getEleTop(tab), 300)
    }, { signal })
  }
}

export function revealTabTarget (target) {
  const panels = []
  const selector = '#article-container .tabs > .tab-contents > .tab-item-content'
  for (let panel = target.closest(selector); panel; panel = panel.parentElement.closest(selector)) {
    panels.unshift(panel)
  }
  if (!panels.length) return false

  // Reveal outer panels first so nested galleries can measure their layout.
  for (const panel of panels) {
    if (panel.classList.contains('active')) continue
    const contents = panel.parentElement
    activateTab(contents.previousElementSibling, [...contents.children].indexOf(panel))
  }

  // Both entrance animations translate the heading away from its final position.
  for (const element of [target.closest('#content-inner'), ...panels]) {
    element?.getAnimations?.().forEach(animation => {
      if (animation.animationName === 'bottom-top' || animation.animationName === 'tabshow') animation.finish()
    })
  }
  return true
}

function activateTab (nav, index) {
  const buttons = [...nav.children]
  const panels = [...nav.nextElementSibling.children]
  if (!buttons[index] || !panels[index]) return

  buttons.forEach((button, i) => button.classList.toggle('active', i === index))
  nav.classList.remove('no-default')
  panels.forEach((panel, i) => panel.classList.toggle('active', i === index))
  initGalleries(panels[index], true)
}
