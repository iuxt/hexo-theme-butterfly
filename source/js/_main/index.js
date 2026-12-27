import { initScroll } from './scroll.js'
import { initNavigation } from './navigation.js'
import { initRightside } from './rightside.js'
import { initPage } from './page.js'
import { initArticle } from './article.js'

document.addEventListener('DOMContentLoaded', () => {
  const nav = document.getElementById('nav')
  const rightside = document.getElementById('rightside')

  initNavigation(nav, rightside)
  initRightside(nav, rightside, GLOBAL_CONFIG.autoDarkmode)
  initPage(GLOBAL_CONFIG, GLOBAL_CONFIG_SITE.pageType)
  initScroll(nav, rightside, GLOBAL_CONFIG.percent.rightside)
  initArticle(GLOBAL_CONFIG, GLOBAL_CONFIG_SITE)
})
