import { initMasonry } from './grid.js'

export function initPage (config, pageType) {
  initMasonry()
  if (config.copyright) initCopyright(config.copyright)

  if (pageType === 'post') {
    showOutdateNotice()
    if (config.relativeDate.post) displayRelativeDates('#post-meta time')
    return
  }

  if (config.relativeDate.homepage) displayRelativeDates('#recent-posts time')
  initSidebarCards(config.runtime)
  if (pageType === 'home') {
    document.getElementById('scroll-down')?.addEventListener('click', () => {
      btf.scrollToDest(document.getElementById('content-inner').offsetTop, 300)
    })
  }
}

function initCopyright ({ limitCount, languages }) {
  document.body.addEventListener('copy', event => {
    event.preventDefault()
    let text = window.getSelection().toString()
    if (text.length > limitCount) {
      text += `\n\n\n${languages.author}\n${languages.link}${window.location.href}\n${languages.source}\n${languages.info}`
    }
    const clipboard = event.clipboardData || window.clipboardData
    clipboard.setData('text', text)
  })
}

function initSidebarCards (runtimeUnit) {
  const runtime = document.getElementById('runtimeshow')
  if (runtime && runtimeUnit) {
    runtime.textContent = `${btf.diffDate(runtime.getAttribute('data-publishDate'))} ${runtimeUnit}`
  }

  const lastPush = document.getElementById('last-push-date')
  if (lastPush) lastPush.textContent = btf.diffDate(lastPush.getAttribute('data-lastPushDate'), true)

  document.querySelector('#aside-cat-list.expandBtn')?.addEventListener('click', event => {
    if (event.target.nodeName === 'I') {
      event.preventDefault()
      event.target.parentNode.classList.toggle('expand')
    }
  }, true)
}

function showOutdateNotice () {
  const notice = document.getElementById('post-outdate-notice')
  if (!notice) return

  const { limitDay, messagePrev, messageNext, postUpdate } = JSON.parse(notice.getAttribute('data'))
  const diffDay = btf.diffDate(postUpdate)
  if (diffDay >= limitDay) {
    notice.textContent = `${messagePrev} ${diffDay} ${messageNext}`
    notice.hidden = false
  }
}

function displayRelativeDates (selector) {
  document.querySelectorAll(selector).forEach(item => {
    item.textContent = btf.diffDate(item.getAttribute('datetime'), true)
    item.style.display = 'inline'
  })
}
